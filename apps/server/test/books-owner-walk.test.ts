// SPDX-License-Identifier: MIT
/**
 * An owner who does what the check says. Payments, minus payments and credit
 * notes are given every short row of changes there is: a day of today, a day
 * from before the books, another sum, void and not void. After each of them
 * two things hold: where the books and the app do not have the same money, a
 * line says so; and whoever follows the lines ends with books that are right,
 * and a check that says Equal. One owner follows at every step, one only at
 * the end.
 */
import { outsideSendsRepo } from '@adminium/meta';
import { describe, expect, it, vi } from 'vitest';

import { BILLER, INVOICES_ADD_ON, openShop, type Shop } from './books-days.helpers.js';
import { LEGS } from './whole-server.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).BOOKS_FLOOR }));

const MARCH = { from: '2026-03-01', to: '2026-03-31' };
const [OLD, NEW] = ['2026-02-20', '2026-03-04'];
type Edit = 'today' | 'old' | 'sum' | 'void';
interface Walked {
  name: string;
  ref: string;
  key: number;
  edits: readonly Edit[];
  each: boolean;
  day: string;
  amount: number;
  other: number;
  void: boolean;
  /** What the owner did in the books by hand. */
  hand: number;
}
const rowsOf = (edits: readonly Edit[], long: number): Edit[][] => (long === 0 ? [[]] : rowsOf(edits, long - 1).flatMap((row) => edits.map((edit) => [...row, edit])));
/** A little later: so many requests in one moment are refused. */
const soon = (): unknown => vi.setSystemTime(Date.now() + 300);
const money = (cents: number): string => (cents / 100).toFixed(2);

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`an owner who follows the check, on ${dialect}`, () => {
    /** `columns`: the row's day and sum, as its table has them. `sentOf`: what the books have of a row by themselves. */
    async function walk(shop: Shop, of: 'days' | 'invoices', walked: Walked[], columns: (one: Walked) => Record<string, unknown>, sentOf: (some: readonly Walked[]) => Promise<ReadonlyMap<Walked, number>>): Promise<string[]> {
      const wrong: string[] = [];
      let day = Date.parse('2026-03-05T00:00:00Z');
      const on = (hour: string): Promise<void> => shop.at(`${new Date(day).toISOString().slice(0, 10)}T${hour}:00Z`);
      const check = async () => {
        const proof = (await shop.sources.proof!(shop.channel, MARCH)).find((one) => one.of === of)!;
        const res = await shop.s.send('owner', 'GET', `/api/v1/books/company/${shop.channel.id}/proof?from=${MARCH.from}&to=${MARCH.to}`);
        expect(res.statusCode, res.body).toBe(200);
        expect((res.json() as { apps: { of: string; equal: boolean }[] }).apps.find((one) => one.of === of)!.equal).toBe(proof.equal);
        return proof;
      };
      for (let step = 0; step < 3; step += 1) {
        for (const one of walked) {
          const edit = one.edits[step];
          if (edit === undefined) continue;
          if (edit === 'today') one.day = NEW;
          if (edit === 'old') one.day = OLD;
          if (edit === 'sum') [one.amount, one.other] = [one.other, one.amount];
          if (edit === 'void') one.void = !one.void;
          soon();
          await shop.set(one.ref, one.key, columns(one));
        }
        let proof = await check();
        for (let i = 0; i < 4 && (i === 0 || proof.waiting.length > 0); i += 1) {
          for (const hour of ['03:10', '10:00', '10:20', '12:00', '12:20']) await on(hour);
          day += 86_400_000;
          proof = await check();
        }
        expect(proof.waiting).toEqual([]);
        const sent = await sentOf(walked);
        const linesOf = (one: Walked) => proof.differ.filter((row) => row.tableName === shop.s.t(one.ref) && row.rowKey === String(one.key));
        const seen: { connectionId: string; tableName: string; rowKey: string; seen: string }[] = [];
        for (const one of walked) {
          const app = one.void || one.day < '2026-03-02' ? 0 : one.amount;
          const said = linesOf(one);
          const whys = said.map((row) => row.why);
          const at = `${one.name}, ${one.edits.slice(0, step + 1).join(' ')}, ${one.each ? 'each' : 'at the end'}`;
          if (sent.get(one)! + one.hand !== app && whys.length === 0) wrong.push(`${at}: the books have ${String(sent.get(one)! + one.hand)}, the app ${String(app)}, and nothing says so`);
          if (whys.includes('changed') && whys.includes('before-start')) wrong.push(`${at}: two lines that say two things`);
          if (!one.each && step < 2) continue;
          // "Put it right in the books by hand": they have what the app has then. The other sentences ask for nothing here but to be seen to.
          if (whys.some((why) => why === 'changed' || why === 'by-hand' || why === 'not-as-then')) one.hand = app - sent.get(one)!;
          seen.push(...said.map(({ connectionId, tableName, rowKey, seen: digest }) => ({ connectionId, tableName, rowKey, seen: digest })));
          if (sent.get(one)! + one.hand !== app) wrong.push(`${at}: the owner followed ${whys.join(', ')}, and the books have ${String(sent.get(one)! + one.hand)}, the app ${String(app)}`);
        }
        for (let i = 0; i < seen.length; i += 200) {
          await on(`13:${String(10 + i / 200)}`);
          const saw = await shop.s.send('owner', 'POST', `/api/v1/books/company/${shop.channel.id}/seen`, { span: MARCH, rows: seen.slice(i, i + 200), note: 'Followed' });
          expect(saw.statusCode, saw.body).toBeLessThan(300);
        }
        day += 86_400_000;
        proof = await check();
        for (const one of walked) if ((one.each || step === 2) && linesOf(one).length > 0) wrong.push(`${one.name}, ${one.edits.slice(0, step + 1).join(' ')}: still named once it was seen to`);
        if (step === 2 && !proof.equal) wrong.push('not Equal at the end');
      }
      return wrong;
    }
    const all = (name: string, ref: string, amount: number, other: number, rows: readonly Edit[][]): Omit<Walked, 'key'>[] =>
      rows.flatMap((edits) => [OLD, NEW].flatMap((day) => [true, false].map((each) => ({ name: `${name} ${day === OLD ? 'from before' : 'of today'}`, ref, edits, each, day, amount, other, void: false, hand: 0 }))));

    it('ends with books that are right: payments, minus payments and credit notes of invoices', async () => {
      const shop = await openShop(dialect, '2026-03-02', BILLER(), { key: 'biller', addOns: [INVOICES_ADD_ON()] });
      try {
        const client = await shop.put('clients', { company: 'Nordlicht GmbH', address: 'Hafenstr. 1', tax_number: 'DE1' });
        const bill = await shop.put('bills', { number: 'R-1', status: 'draft', issued_on: OLD, due_on: OLD, currency: 'EUR', client_id: client, net: '100000.00', tax: '19000.00', total: '119000.00' });
        await shop.put('bill_lines', { document_id: bill, net: '100000.00', tax: '19000.00', tax_rate: '19' });
        await shop.set('bills', bill, { status: 'sent' });
        shop.s.books.demo!.type('acme', { kind: 'invoice', number: 'R-1', day: OLD, currency: 'EUR', total: 11_900_000, tax: 1_900_000, party: 'Nordlicht GmbH' });
        const wanted = [
          ...all('payment', 'bill_payments', 5000, 6000, rowsOf(['today', 'old', 'sum', 'void'], 3)),
          ...all('minus', 'bill_payments', -700, -900, rowsOf(['today', 'old', 'void'], 2)),
          ...all('credit', 'bill_credits', 1900, 1500, rowsOf(['today', 'old', 'sum'], 2)),
        ];
        const columns = (one: Omit<Walked, 'key'>): Record<string, unknown> => (one.ref === 'bill_credits' ? { issued_on: one.day, amount: money(one.amount) } : { paid_on: one.day, amount: money(one.amount), voided: one.void });
        const walked: Walked[] = [];
        const make = async (day: string): Promise<void> => {
          for (const one of wanted) if (one.day === day && soon() !== null) walked.push({ ...one, key: await shop.put(one.ref, { document_id: bill, ...(one.ref === 'bill_credits' ? { number: `G-${String(walked.length)}` } : { method: 'cash' }), ...columns(one) }) });
        };
        await make(OLD);
        await shop.gear('invoices', 'self');
        await shop.gear('corrections', 'self');
        for (const hour of ['10:00', '10:20', '12:00', '12:20']) await shop.at(`2026-03-02T${hour}:00Z`);
        await make(NEW);
        for (const hour of ['10:00', '10:20', '10:40', '12:00', '12:20']) await shop.at(`2026-03-04T${hour}:00Z`);
        const repo = outsideSendsRepo(shop.s.meta);
        expect(await walk(shop, 'invoices', walked, columns, async (some) => {
          const out = new Map<Walked, number>();
          for (const one of some) {
            const source = `${shop.place}~${String(one.key)}`;
            const send = one.ref === 'bill_credits' ? await repo.bySource(shop.channel.id, 'credit', source) : one.amount < 0 ? await repo.bySource(shop.channel.id, 'refund', `${source}~0`) : await repo.bySource(shop.channel.id, 'payment', source);
            out.set(one, send?.state !== 'sent' ? 0 : send.kind === 'refund' ? -send.total : send.total);
          }
          return out;
        })).toEqual([]);
      } finally {
        await shop.close();
      }
    }, 900_000);

    it('ends with books that are right: deposits of orders', async () => {
      const shop = await openShop(dialect, '2026-03-02');
      try {
        await shop.answer(`one-rate:${shop.place}`, 'yes');
        await shop.gear('corrections', 'self');
        const wanted = all('deposit', 'desk_payments', 2000, 2500, rowsOf(['today', 'old', 'sum'], 3));
        const columns = (one: Omit<Walked, 'key'>): Record<string, unknown> => ({ paid_at: `${one.day}T10:00:00.000Z`, amount: money(one.amount), took: money(one.amount) });
        const walked: Walked[] = [];
        const make = async (day: string): Promise<void> => {
          for (const one of wanted) {
            if (one.day !== day) continue;
            soon();
            const visit = await shop.put('visits', { number: `V-${String(walked.length)}`, status: 'booked', total: '40.00', paid: '0.00' });
            // Another deposit of it that nobody touches: an order without any is another matter.
            await shop.put('desk_payments', { order_id: visit, method: 'card', amount: '1.00', took: '1.00', paid_at: `${NEW}T10:00:00.000Z` });
            walked.push({ ...one, key: await shop.put('desk_payments', { order_id: visit, method: 'cash', ...columns(one) }) });
          }
        };
        await make(OLD);
        await shop.gear(`days:${shop.place}`, 'self');
        await shop.at('2026-03-02T10:00:00Z');
        for (const time of ['03T03:10', '03T12:00', '04T03:10', '04T12:00']) await shop.at(`2026-03-${time}:00Z`);
        await make(NEW);
        const repo = outsideSendsRepo(shop.s.meta);
        expect(await walk(shop, 'days', walked, columns, async (some) => {
          const parts = await repo.booked(shop.channel.id, shop.s.connectionId, shop.s.t('desk_payments'), some.map((one) => String(one.key)));
          return new Map(some.map((one) => [one, parts.filter((part) => part.rowKey === String(one.key) && part.state === 'sent').reduce((sum, part) => sum + Number((part.figures as Record<string, unknown>)['m.cash'] ?? 0), 0)]));
        })).toEqual([]);
      } finally {
        await shop.close();
      }
    }, 900_000);
  });
}
