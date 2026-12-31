// SPDX-License-Identifier: MIT
/**
 * An app that sells in four ways, as four real ones do: a till, a shop, a
 * kitchen whose guests pay the rest at the door, and visits with a deposit.
 * And books it is connected to, on a clock the test moves.
 */
import { BOOKS_FLOOR, BOOKS_RATES_FLOOR, CREDIT_NOTES_FLOOR } from '@adminium/manifest';
import { booksRepo, manifestsRepo, outsideSendsRepo, paymentAttemptsRepo, type OutsideChannel, type OutsideSend } from '@adminium/meta';
import { sql } from 'kysely';
import { expect, vi } from 'vitest';

import type { AppDocument, BooksSources } from '../src/books/sources.js';
import { createAppSources } from '../src/books/takings/app-sources.js';
import { placeOfApp } from '../src/books/takings/places.js';
import { addOnManifest, CRYPTO } from './app-add-ons.helpers.js';
import { META_ENGINES } from './meta-dialects.js';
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

type Table = { ref: string; columns: Record<string, unknown>[] };
type Entry = { id: string; parts: Record<string, unknown>[]; refunds: Record<string, unknown> };

/** The same app with up to three tax rates on a ticket and two on an order, and nothing else in its days. */
export const SEVERAL = (): Record<string, unknown> => {
  const manifest = JSON.parse(JSON.stringify(SELLER())) as { compatibility: Record<string, unknown>; requiredSchema: { tables: Table[] }; books: { takings: Entry[] } };
  manifest.compatibility['minAdminiumVersion'] = BOOKS_RATES_FLOOR;
  // Empty where there is no such rate.
  const more = (ref: string, ...columns: { ref: string; default: number }[]) => manifest.requiredSchema.tables.find((one) => one.ref === ref)!.columns.push(...columns.map(({ default: _, ...one }) => ({ ...one, nullable: true })));
  more('tickets', ...['net_2', 'tax_2', 'net_3', 'tax_3'].map(money), rate('rate_2'), rate('rate_3'));
  more('till_refunds', ...['net_1', 'tax_1', 'net_2', 'tax_2', 'net_3', 'tax_3'].map(money));
  more('orders', money('net_2'), money('tax_2'), rate('rate_2'));
  more('shop_returns', money('books_back'));
  manifest.books.takings = manifest.books.takings.filter((one) => one.id === 'tickets' || one.id === 'orders');
  const [till, web] = manifest.books.takings as [Entry, Entry];
  till.parts = [
    { ...till.parts[0], back: { net: 'net_1', tax: 'tax_1' } },
    { as: 'sales', net: 'net_2', tax: 'tax_2', rate: 'rate_2', back: { net: 'net_2', tax: 'tax_2' } },
    { as: 'sales', net: 'net_3', tax: 'tax_3', rate: 'rate_3', back: { net: 'net_3', tax: 'tax_3' } },
    till.parts[1]!,
  ];
  till.refunds = { at: 'made_at', way: 'method', only: ['sales'] };
  web.parts = [
    { as: 'sales', net: 'net', tax: 'tax', rate: 'books_rate', place: 'state_code', back: { amount: 'goods_back' } },
    { as: 'sales', net: 'net_2', tax: 'tax_2', rate: 'rate_2', place: 'state_code', back: { amount: 'books_back' } },
    { as: 'delivery', amount: 'delivery', tax: 'none', back: { amount: 'delivery_back' } },
  ];
  web.refunds = { at: 'made_at', way: 'method', via: 'back_id' };
  return manifest as unknown as Record<string, unknown>;
};

/** An invoice as an add-on's shape has it, with what the books need of it said once. */
const SHAPE = {
  document: [text('number'), state('draft', 'sent', 'void'), { ref: 'issued_on', type: 'date', nullable: true }, { ref: 'due_on', type: 'date', nullable: true }, text('currency', 3), text('tax_note'), text('tax_by'), ...['net', 'tax', 'total', 'paid', 'balance'].map(money)],
  lines: [{ ref: 'document_id', type: 'fk', references: 'document' }, ...['net', 'tax'].map(money), rate('tax_rate'), text('exempt_reason')],
  payments: [{ ref: 'document_id', type: 'fk', references: 'document' }, ...['amount', 'given_back'].map(money), { ref: 'method', type: 'enum', enum: ['bank-transfer', 'cash', 'online'], default: 'cash' }, text('provider'), { ref: 'paid_on', type: 'date', nullable: true }, { ref: 'voided', type: 'bool', default: false }],
  credits: [{ ref: 'document_id', type: 'fk', references: 'document' }, text('number'), { ref: 'issued_on', type: 'date', nullable: true }, money('amount'), { ...rate('tax_rate'), default: undefined, nullable: true }],
} as Record<string, Record<string, unknown>[]>;

/** `newer`: with what the books read since CREDIT_NOTES_FLOOR, a credit note's own rate and a tax worked out by rate. */
export const INVOICES_ADD_ON = (newer = false): Record<string, unknown> =>
  addOnManifest('invoices', {
    compatibility: { minAdminiumVersion: newer ? CREDIT_NOTES_FLOOR : BOOKS_FLOOR, requires: [] },
    addOn: {
      slots: [],
      shapes: [
        {
          name: 'invoice',
          version: 3,
          parts: Object.fromEntries(Object.entries(SHAPE).map(([part, columns]) => [part, { columns: [id, ...columns] }])),
          books: {
            document: { number: 'number', day: 'issued_on', due: 'due_on', currency: 'currency', when: { column: 'status', in: ['sent'] }, void: { column: 'status', in: ['void'] }, net: 'net', tax: 'tax', total: 'total', lines: { part: 'lines', net: 'net', tax: 'tax', rate: 'tax_rate', exempt: 'exempt_reason', ...(newer ? { taxBy: 'tax_by' } : {}) }, note: 'tax_note' },
            payments: { part: 'payments', day: 'paid_on', amount: 'amount', less: ['given_back'], method: 'method', provider: 'provider', unless: 'voided' },
            credits: { part: 'credits', number: 'number', day: 'issued_on', amount: 'amount', ...(newer ? { rate: 'tax_rate' } : {}) },
          },
        },
      ],
    },
  });

/** An app built on that shape. It says nothing of the books itself: only who an invoice is for. */
export const BILLER = (): Record<string, unknown> => {
  const own = (part: string) => SHAPE[part]!.map((column) => (column['references'] === 'document' ? { ...column, references: 'bills' } : column));
  return {
    ...SELLER(),
    key: 'biller',
    name: 'Biller',
    books: undefined,
    payments: undefined,
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'clients', keyField: 'company', columns: [id, text('company', 120), text('address', 400), text('tax_number')] },
        { ref: 'bills', keyField: 'number', builtOn: 'invoices/invoice@3', part: 'document', columns: [id, ...own('document'), link('client_id', 'clients')] },
        ...['lines', 'payments', 'credits'].map((part) => ({ ref: `bill_${part}`, builtOn: 'invoices/invoice@3', part, columns: [id, ...own(part)] })),
      ],
    },
    addOns: { requires: [{ key: 'invoices', range: '>=1.0.0', reason: { 'en-US': 'Draws the invoices.' } }] },
    documents: [{ kind: 'invoice', addOn: 'invoices', table: 'bills', name: { 'en-US': 'Bill' }, mapping: { customerName: { via: 'client_id', column: 'company' }, customerLines: { via: 'client_id', column: 'address' }, customerTaxNumber: { via: 'client_id', column: 'tax_number' } } }],
    roles: [{ key: 'clerk', name: 'Clerk', permissions: ['table:@bills:read', 'page:@staff-bills:view'] }],
    pages: [{ ref: 'staff-bills', template: 'page-crud', title: { key: 't', fallback: 'Bills' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'bills' } }],
  };
};

let taken = 0;
/** A payment taken online, as Adminium leaves it: the app's row naming it, and Adminium's own of the same money. `mode: 'test'`: only a try. `stopped`: the server stopped before it wrote down where its row is. */
export async function paidOnline(shop: Shop, on: { orders: string; order: number; payments: string; link?: string; provider?: boolean; stopped?: boolean }, values: Record<string, unknown> & { amount: string }, mode: 'live' | 'test' = 'live'): Promise<{ row: number; ref: string }> {
  taken += 1;
  const { s } = shop;
  const row = await shop.put(on.payments, { [on.link ?? 'order_id']: on.order, method: 'online', ...values });
  const attempts = paymentAttemptsRepo(s.meta);
  const ref = `pi_${String(taken)}`;
  const { amount } = values;
  const made = (await attempts.create({ provider: 'stripe', mode, accountId: 'acct', payable: { kind: 'profile', connectionId: s.connectionId, tableName: s.t(on.orders), rowKey: String(on.order) }, payableLabel: `${on.orders} ${String(on.order)}`, amount, currency: 'EUR', linkId: null, nonce: `books-${String(taken)}`.padEnd(22, 'x'), createdBy: null }))!;
  // Only Adminium names a payment taken online: written here as it would.
  const { db } = await s.manager.data(s.connectionId);
  if (on.payments !== 'bill_payments') await sql`update ${sql.table(s.t(on.payments))} set payment_ref = ${made.id} where id = ${row}`.execute(db);
  if (on.provider !== false) await sql`update ${sql.table(s.t(on.payments))} set provider = 'stripe' where id = ${row}`.execute(db);
  await attempts.move(made.id, 'open', { providerRef: `cs_${made.id}` });
  await attempts.move(made.id, 'succeeded', { takenAmount: amount, takenCurrency: 'EUR', paymentRef: ref, paidWith: { method: 'card', label: 'Visa', delayed: false } });
  await attempts.move(made.id, 'recording', {});
  if (on.stopped !== true) await attempts.move(made.id, 'recorded', { recordedKey: `row:${s.t(on.payments)}:${String(row)}`, recordedAt: Date.now() });
  return { row, ref };
}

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
  /** Without the hidden list of old money, one of each month (`listed`). */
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
  ...['sales.1900', 'sales.700', 'reverse-charge'].map((line) => [`biller:${line}`, 'acc-sales', 1900] as const),
  ...['open.1900'].map((line) => [line, 'acc-cards', 1900] as const),
  ...[['tips', 'acc-tips'], ['cards', 'acc-cards'], ['open', 'acc-cards'], ['over', 'acc-sales'], ['rounding', 'acc-sales'], ['cash', 'acc-cash'], ['card', 'acc-card'], ['transfer', 'acc-card'], ['online', 'acc-online'], ['online:stripe', 'acc-online']].map(([line, account]) => [line!, account!, null] as const),
];

/** `start`: the first day of the books. */
export async function openShop(dialect: Dialect, start: string, manifest: Record<string, unknown> = SELLER(), more: { key?: string; files?: Record<string, string>; addOns?: readonly Record<string, unknown>[]; byFile?: boolean | { addOn: string; company: string; settings: Record<string, unknown> } } = {}): Promise<Shop> {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse(`${start}T06:00:00Z`) });
  const handle = await META_ENGINES[0]!.make();
  // An app built on an add-on's shape is refused without it.
  for (const document of more.addOns ?? []) await manifestsRepo(handle.meta, CRYPTO).install({ manifestKey: String(document['key']), version: String(document['version']), kind: 'add-on', source: 'file', document: document as never });
  const s = await wholeServer(dialect, JSON.parse(JSON.stringify(manifest)) as Record<string, unknown>, { meta: handle.meta, ...(more.files === undefined ? {} : { files: more.files }) });
  await s.meta.db.updateTable('adminium_connections').set({ timezone: 'UTC', currency: 'EUR' }).where('id', '=', s.connectionId).execute();
  const key = more.key ?? 'seller';
  const install = (await s.meta.db.selectFrom('adminium_manifests').select('id').where('manifestKey', '=', key).executeTakeFirstOrThrow()).id;
  const by = async (method: 'POST' | 'PUT', path: string, body: unknown): Promise<Record<string, string>> => {
    const res = await s.send('owner', method, `/api/v1/books${path}`, body);
    expect(said(res), res.body).toBe('ok');
    return res.body === '' ? {} : (res.json() as Record<string, string>);
  };
  const company = async () => ({ accountId: (await by('POST', '/demo', { install, company: 'acme', name: 'Acme Ltd' }))['accountId'], company: 'acme', name: 'Acme Ltd' });
  const file = more.byFile === true ? { addOn: 'demo-file', company: 'Practice books', settings: null } : typeof more.byFile === 'object' ? more.byFile : null;
  if (file !== null && file.settings !== null) {
    const saved = await s.send('owner', 'PUT', `/api/v1/add-ons/${file.addOn}/settings`, { values: file.settings });
    expect(saved.statusCode, saved.body).toBe(200);
  }
  const { id: channelId } = await by('POST', '/company', { ...(file !== null ? { addOn: file.addOn, company: file.company } : await company()), startDay: start });
  const repo = outsideSendsRepo(s.meta);
  const store = booksRepo(s.meta);
  const sources = createAppSources({ meta: s.meta, manager: s.manager });
  const channel = (await repo.channel(channelId!))!;
  for (const [line, account, bp] of MATCHED) await store.setMatch(channel.id, { line, account, taxCode: bp === null ? null : 'tax-20', rateBp: bp }, 'test', Date.now());
  const place = placeOfApp(key, s.connectionId);
  const partsOf = async (send: OutsideSend) => (await repo.partsOf(send.id)).map((part) => part.figures as Record<string, unknown>);
  const sends = async () => (await repo.list(channel.id, { states: ['prepared', 'approved', 'looking', 'putting', 'unsure', 'sent', 'needs-you', 'closed-month', 'left-out'], after: null, limit: 500 })).filter((one) => one.kind !== 'listed').sort((a, b) => (a.source < b.source ? -1 : 1));
  const shop: Shop = {
    s,
    sources,
    channel,
    place,
    async at(time) {
      vi.setSystemTime(Date.parse(time));
      // Whoever works here was not away all that time: only the clock was moved.
      await s.meta.db.updateTable('adminium_sessions').set({ lastSeenAt: Date.now(), expiresAt: Date.now() + 86_400_000 }).execute();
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
      for (const send of await sends()) if (send.kind === 'takings' && send.code !== 'gone' && send.code !== 'test-payment') for (const figures of await partsOf(send)) add(sum, figures);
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
      await handle.destroy();
      vi.useRealTimers();
    },
  };
  return shop;
}
