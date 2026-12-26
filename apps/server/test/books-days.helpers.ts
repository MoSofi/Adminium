// SPDX-License-Identifier: MIT
/**
 * An app that sells in four ways, as four real ones do: a till, a shop, a
 * kitchen whose guests pay the rest at the door, and visits with a deposit.
 * And books it is connected to, on a clock the test moves.
 */
import { BOOKS_FLOOR } from '@adminium/manifest';
import { booksRepo, outsideSendsRepo, type OutsideChannel, type OutsideSend } from '@adminium/meta';
import { sql } from 'kysely';
import { expect, vi } from 'vitest';

import type { AppDocument, BooksSources } from '../src/books/sources.js';
import { createAppSources } from '../src/books/takings/app-sources.js';
import { placeOfApp } from '../src/books/takings/places.js';
import { said, wholeServer, type Dialect, type WholeServer } from './whole-server.helpers.js';

const money = (ref: string) => ({ ref, type: 'decimal', scale: 2, default: 0 });
const rate = (ref: string) => ({ ref, type: 'decimal', scale: 3, default: 0 });
const moment = (ref: string) => ({ ref, type: 'timestamptz', nullable: true });
const text = (ref: string, maxLength = 40) => ({ ref, type: 'text', maxLength, nullable: true });
const id = { ref: 'id', type: 'int', role: 'pk' };
const state = (...all: string[]) => ({ ref: 'status', type: 'enum', enum: all, default: all[0] });
const STATES = ['asked', 'pending', 'done', 'not-sent'];
const METHODS = ['cash', 'card', 'gift_card', 'transfer', 'online'];
const link = (ref: string, references: string) => ({ ref, type: 'fk', references, nullable: true });

/** The payments of one kind of order, and its refunds. */
const paidBy = (name: string, of: string) => [
  { ref: `${name}_payments`, columns: [id, link('order_id', of), { ref: 'method', type: 'enum', enum: METHODS, default: 'cash' }, ...['amount', 'took', 'tip', 'elsewhere'].map(money), { ...text('payment_ref', 64), unique: true }, text('provider'), moment('paid_at')] },
  { ref: `${name}_refunds`, columns: [id, { ref: 'payment_id', type: 'fk', references: `${name}_payments` }, ...(name === 'shop' ? [link('back_id', 'shop_returns')] : []), { ref: 'method', type: 'enum', enum: METHODS, default: 'cash' }, ...['amount', 'tax'].map(money), text('refund_ref', 64), { ref: 'refund_state', type: 'enum', enum: STATES, nullable: true }, moment('made_at')] },
];
const payable = (name: string, table: string) => ({
  table,
  label: 'number',
  amount: { column: 'total' },
  due: { column: 'due' },
  currency: { connection: true },
  payments: { kind: 'table', table: `${name}_payments`, link: 'order_id', amount: 'amount', paidAt: 'paid_at', method: { column: 'method', values: { '*': 'online' } }, reference: 'payment_ref', provider: 'provider' },
  refunds: { model: 'rows', table: `${name}_refunds`, payment: 'payment_id', amount: 'amount', when: [{ column: 'method', eq: 'online' }], providerRef: 'refund_ref', state: 'refund_state' },
  receipt: 'engine',
});

export const SELLER = (): Record<string, unknown> => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'seller',
  name: 'Seller',
  version: '1.0.0',
  publisher: { id: 'local', name: 'Made here' },
  license: 'MIT',
  description: { key: 'd', fallback: 'Sells in four ways.' },
  categories: ['commerce'],
  compatibility: { minAdminiumVersion: BOOKS_FLOOR },
  requiredSchema: {
    prefixed: true,
    tables: [
      { ref: 'tickets', keyField: 'number', columns: [id, text('number'), state('open', 'paid', 'void'), ...['total', 'net', 'tax', 'cards_sold', 'tip', 'paid', 'due'].map(money), rate('books_rate'), moment('closed_at')] },
      ...paidBy('till', 'tickets'),
      { ref: 'shifts', columns: [id, money('over_short'), moment('ended_at')] },
      { ref: 'orders', keyField: 'number', columns: [id, text('number'), state('paying', 'paid', 'shipped', 'cancelled'), ...['total', 'net', 'tax', 'delivery', 'paid', 'due'].map(money), rate('books_rate'), text('state_code', 2), moment('paid_at')] },
      { ref: 'shop_returns', columns: [id, money('goods_back'), money('delivery_back')] },
      ...paidBy('shop', 'orders'),
      { ref: 'pickups', keyField: 'number', columns: [id, text('number'), state('placed', 'picked_up', 'cancelled'), ...['total', 'net', 'tax', 'paid', 'due', 'rest_taken'].map(money), rate('tax_rate'), text('rest_paid_by'), moment('picked_up_at')] },
      ...paidBy('kitchen', 'pickups'),
      { ref: 'visits', keyField: 'number', columns: [id, text('number'), state('booked', 'done', 'no_show', 'cancelled'), ...['total', 'paid', 'due'].map(money), moment('done_at')] },
      ...paidBy('desk', 'visits'),
    ],
  },
  payments: { payables: [payable('till', 'tickets'), payable('shop', 'orders'), payable('kitchen', 'pickups'), payable('desk', 'visits')] },
  books: {
    takings: [
      {
        id: 'tickets',
        table: 'tickets',
        number: 'number',
        sold: { when: { column: 'status', in: ['paid'] }, at: 'closed_at' },
        kept: ['void'],
        none: ['open'],
        total: 'total',
        parts: [{ as: 'sales', net: 'net', tax: 'tax', rate: 'books_rate' }, { as: 'cards', amount: 'cards_sold' }],
        money: { amount: 'took', tips: 'tip', tipNow: 'tip', less: ['elsewhere'], undone: { method: ['gift_card'], when: { column: 'status', in: ['void'] } } },
        paid: { column: 'paid', refunds: 'left-in' },
        refunds: { at: 'made_at', way: 'method', tax: 'tax', only: ['sales'] },
      },
      {
        id: 'orders',
        table: 'orders',
        number: 'number',
        sold: { when: { column: 'status', in: ['paid', 'shipped'] }, at: 'paid_at' },
        kept: ['cancelled'],
        none: ['paying'],
        total: 'total',
        parts: [{ as: 'sales', net: 'net', tax: 'tax', rate: 'books_rate', place: 'state_code' }, { as: 'delivery', amount: 'delivery', tax: 'none' }],
        money: { less: ['elsewhere'], undone: { method: ['gift_card'], when: { column: 'status', in: ['cancelled'] } } },
        paid: { column: 'paid', refunds: 'taken-off' },
        refunds: { at: 'made_at', way: 'method', via: 'back_id', parts: { sales: 'goods_back', delivery: 'delivery_back' } },
      },
      {
        id: 'pickups',
        table: 'pickups',
        number: 'number',
        sold: { when: { column: 'status', in: ['picked_up'] }, at: 'picked_up_at' },
        kept: ['cancelled'],
        none: ['placed'],
        total: 'total',
        parts: [{ as: 'sales', net: 'net', tax: 'tax', rate: 'tax_rate' }],
        paid: { column: 'paid', refunds: 'taken-off' },
        rest: { amount: 'rest_taken', way: ['rest_paid_by'], at: 'picked_up_at' },
        refunds: { at: 'made_at', way: 'method' },
      },
      {
        id: 'visits',
        table: 'visits',
        number: 'number',
        sold: { when: { column: 'status', in: ['done'] }, at: 'done_at' },
        kept: ['no_show', 'cancelled'],
        none: ['booked'],
        total: 'total',
        parts: [{ as: 'memberships', amount: 'total', tax: 'inside' }],
        refunds: { at: 'made_at', way: 'method' },
      },
    ],
    drawers: [{ table: 'shifts', amount: 'over_short', at: 'ended_at' }],
  },
  roles: [{ key: 'clerk', name: 'Clerk', permissions: ['table:@tickets:read', 'page:@staff-tickets:view'] }],
  pages: [{ ref: 'staff-tickets', template: 'page-crud', title: { key: 't', fallback: 'Tickets' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'tickets' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
});

/** A day of the books as people would write it down: both sides, line by line, in cents. */
export const both = (document: AppDocument) => ({ sales: Object.fromEntries(document.lines.map((one) => [one.line, [one.net, one.tax]])), money: Object.fromEntries(document.money.map((one) => [one.line, one.amount])), both: document.total });

export interface Shop {
  s: WholeServer;
  sources: BooksSources;
  channel: OutsideChannel;
  place: string;
  /** Moves the clock and lets the books' sender run. */
  at(time: string): Promise<void>;
  /** Writes a row and gives its key. */
  put(table: string, values: Record<string, unknown>): Promise<number>;
  set(table: string, key: number, values: Record<string, unknown>): Promise<void>;
  sends(): Promise<OutsideSend[]>;
  /** The one entry of a day, whatever has become of it. */
  day(day: string, nth?: number): Promise<OutsideSend | undefined>;
  /** What stands in an entry, added up from the rows written down with it. */
  booked(send: OutsideSend): Promise<Record<string, number | [number, number]>>;
  /** Every figure in the books of this place, of every entry that counts. */
  allBooked(): Promise<Record<string, number | [number, number]>>;
  document(day: string, nth?: number): Promise<AppDocument>;
  answer(question: string, answer: string): Promise<void>;
  gear(rule: string, gear: 'off' | 'first' | 'self'): Promise<void>;
  close(): Promise<void>;
}

const add = (sum: Record<string, number | [number, number]>, figures: Record<string, unknown>): void => {
  for (const [line, one] of Object.entries(figures)) {
    if (line.startsWith('r.')) continue;
    if (typeof one === 'number') sum[line] = ((sum[line] as number | undefined) ?? 0) + one;
    else {
      const [n, t] = (sum[line] as [number, number] | undefined) ?? [0, 0];
      const [a, b] = one as [number, number];
      sum[line] = [n + a, t + b];
    }
  }
};
const some = (sum: Record<string, number | [number, number]>) => Object.fromEntries(Object.entries(sum).filter(([, one]) => (typeof one === 'number' ? one !== 0 : one[0] !== 0 || one[1] !== 0)).sort(([a], [b]) => (a < b ? -1 : 1)));

/** Every line that any case has, each with an account of the practice books. */
const MATCHED = [
  ...['sales.1900', 'sales.825.tx', 'delivery', 'memberships'].map((line) => [`seller:${line}`, 'acc-sales', line === 'delivery' ? null : 1900] as const),
  ...['open.1900'].map((line) => [line, 'acc-cards', 1900] as const),
  ...[['tips', 'acc-tips'], ['cards', 'acc-cards'], ['open', 'acc-cards'], ['over', 'acc-sales'], ['rounding', 'acc-sales'], ['cash', 'acc-cash'], ['card', 'acc-card'], ['transfer', 'acc-card'], ['online', 'acc-online'], ['online:stripe', 'acc-online']].map(([line, account]) => [line!, account!, null] as const),
];

/** `start`: the first day of the books. */
export async function openShop(dialect: Dialect, start: string, manifest: Record<string, unknown> = SELLER(), more: { key?: string; files?: Record<string, string> } = {}): Promise<Shop> {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse(`${start}T06:00:00Z`) });
  const s = await wholeServer(dialect, manifest, { ...(more.files === undefined ? {} : { files: more.files }) });
  await s.meta.db.updateTable('adminium_connections').set({ timezone: 'UTC', currency: 'EUR' }).where('id', '=', s.connectionId).execute();
  const key = more.key ?? 'seller';
  const install = (await s.meta.db.selectFrom('adminium_manifests').select('id').where('manifestKey', '=', key).executeTakeFirstOrThrow()).id;
  const by = async (method: 'POST' | 'PUT', path: string, body: unknown): Promise<Record<string, string>> => {
    const res = await s.send('owner', method, `/api/v1/books${path}`, body);
    expect(said(res), res.body).toBe('ok');
    return res.body === '' ? {} : (res.json() as Record<string, string>);
  };
  const { accountId } = await by('POST', '/demo', { install, company: 'acme', name: 'Acme Ltd' });
  const { id: channelId } = await by('POST', '/company', { accountId, company: 'acme', name: 'Acme Ltd', startDay: start });
  const repo = outsideSendsRepo(s.meta);
  const store = booksRepo(s.meta);
  const sources = createAppSources({ meta: s.meta, manager: s.manager });
  const channel = (await repo.channel(channelId!))!;
  for (const [line, account, bp] of MATCHED) await store.setMatch(channel.id, { line, account, taxCode: bp === null ? null : 'tax-20', rateBp: bp }, 'test', Date.now());
  const place = placeOfApp(key, s.connectionId);
  const partsOf = async (send: OutsideSend) => (await repo.partsOf(send.id)).map((part) => part.figures as Record<string, unknown>);
  const sends = async () => (await repo.list(channel.id, { states: ['prepared', 'approved', 'looking', 'putting', 'unsure', 'sent', 'needs-you', 'closed-month', 'left-out'], after: null, limit: 500 })).sort((a, b) => (a.source < b.source ? -1 : 1));
  const shop: Shop = {
    s,
    sources,
    channel,
    place,
    async at(time) {
      vi.setSystemTime(Date.parse(time));
      await s.books.sends.tick();
      await s.jobs();
    },
    async put(ref, values) {
      // Where an online refund stands is Adminium's to write: here it is written as Adminium would.
      const { refund_state: stands, ...rest } = values;
      const made = await s.make('owner', ref, rest);
      expect(made.statusCode, made.body).toBeLessThan(300);
      const body = made.json() as { row?: { id: number }; data?: { id: number }; id?: number };
      const key = (body.row?.id ?? body.data?.id ?? body.id)!;
      if (stands === undefined) return key;
      // Its own answer comes first: nothing was taken online here, so it would say that nothing was sent.
      await s.jobs();
      await sql`update ${sql.table(s.t(ref))} set refund_state = ${stands} where id = ${key}`.execute((await s.manager.data(s.connectionId)).db);
      return key;
    },
    async set(ref, rowKey, values) {
      const res = await s.change('owner', ref, rowKey, values);
      expect(res.statusCode, res.body).toBeLessThan(300);
    },
    sends,
    day: async (day, nth = 1) => (await sends()).find((one) => one.kind === 'takings' && one.source === `${place}~${day}~EUR${nth === 1 ? '' : `#${String(nth)}`}`),
    async booked(send) {
      const sum = {};
      for (const figures of await partsOf(send)) add(sum, figures);
      return some(sum);
    },
    async allBooked() {
      const sum = {};
      for (const send of await sends()) if (send.kind === 'takings' && send.code !== 'gone') for (const figures of await partsOf(send)) add(sum, figures);
      return some(sum);
    },
    async document(day, nth = 1) {
      const source = `${place}~${day}~EUR${nth === 1 ? '' : `#${String(nth)}`}`;
      const send = await repo.bySource(channel.id, 'takings', source);
      const answers = new Map((await store.answers(channel.id)).flatMap((one) => (one.answer === null ? [] : [[one.question, one.answer] as const])));
      const answer = await sources.document(channel, { kind: 'takings', source, asDay: null, id: send?.id ?? null }, answers);
      if (!answer.ok) throw new Error(`${day}: ${JSON.stringify(answer)}`);
      return answer.document;
    },
    async answer(question, answer) {
      const about = (await sources.questions(channel)).find((one) => one.question === question)!.about;
      await by('PUT', `/company/${channel.id}/answers/${question}`, { answer, about });
    },
    async gear(rule, gear) {
      await by('PUT', `/company/${channel.id}/switches/${rule}`, { gear });
    },
    async close() {
      await s.close();
      vi.useRealTimers();
    },
  };
  return shop;
}
