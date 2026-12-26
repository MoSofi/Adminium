// SPDX-License-Identifier: MIT
/**
 * A MOMENT HANDED TO AN ADD-ON'S CODE IS THE SAME TEXT ON EVERY DATABASE AND
 * ON EVERY SERVER: the instant, in UTC, with its zone.
 *
 * SQLite keeps a moment as the server's own wall clock and names no zone. It
 * used to be handed over as it lay there: an add-on reading `09:00` in Berlin
 * took it for nine in London, and hours counted from it to the save's own
 * clock were one or two out. Postgres and MySQL hand over the instant, and
 * now all three do, whatever zone the server runs in.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const asked: { kind: string; input: Record<string, unknown> }[] = [];
vi.mock('../src/add-ons/decide.js', async (original) => {
  const real = await original<typeof import('../src/add-ons/decide.js')>();
  return {
    ...real,
    callDecider: (...args: Parameters<typeof real.callDecider>) => {
      asked.push({ kind: args[0], input: structuredClone(args[2]) as Record<string, unknown> });
      return real.callDecider(...args);
    },
  };
});

import { runReads, scalarOf } from '../src/crud/ledger-reads.js';
import { bindWriteValue } from '../src/crud/write-values.js';
import { priceWorld, seedOffers, type PriceWorld } from './adjust.helpers.js';
import { saveWorld, sentLine, type SaveWorld } from './adjust-save.helpers.js';
import { ledgerKitManifest } from './fixtures/ledger-kit/index.js';
import { MARKET_ADJUST, marketManifest } from './fixtures/price-kit/index.js';
import { LEGS } from './invoicing-install.helpers.js';
import { ledgerWorld, type LedgerWorld } from './ledger.helpers.js';

const INTO = { addOn: 'ledger-kit', ledger: 'units', action: 'count' };
const TAPPED = { id: 'tapped', into: INTO, map: { account: 'account_id', quantity: { value: '1' }, on: 'came_at' }, post: { on: { create: true } } };

/** The kit's count, taking its moment as text. */
function manifest() {
  const kit = ledgerKitManifest() as ReturnType<typeof ledgerKitManifest> & { addOn: { ledgers: [{ actions: Record<string, { inputs: Record<string, string> }> }] } };
  const count = kit.addOn.ledgers[0].actions['count']!;
  count.inputs['on'] = 'text?';
  return kit;
}

/** A winter morning, a summer night past midnight in Berlin, and a moment with a fraction of a second. */
const MOMENTS = ['2026-01-15T08:30:00.000Z', '2026-06-30T22:30:00.000Z', '2026-07-01T04:15:30.250Z'];

const ZONES = ['UTC', 'Europe/Berlin', 'America/New_York'] as const;
for (const zone of ZONES) {
  describe.each(LEGS)(`a moment handed over with the server in ${zone} — %s`, (dialect, available) => {
    let w: LedgerWorld;
    const before = process.env['TZ'];
    const moment = dialect === 'postgres' ? 'TIMESTAMPTZ' : dialect === 'mysql' ? 'DATETIME(3)' : 'TIMESTAMP';
    beforeAll(async () => {
      process.env['TZ'] = zone;
      if (!available) return;
      w = await ledgerWorld(dialect, { taps: { columns: `account_id INT NULL, came_at ${moment} NULL`, postings: [TAPPED] } }, manifest());
      await w.h.rows(`INSERT INTO ledger_kit_accounts (id, name, opening, taken, balance, allow_below, reorder_at) VALUES (1, 'Flour', 10, 0, 10, ${w.flag(true)}, 2)`);
    }, 180_000);
    afterAll(async () => {
      if (available) await w.close();
      if (before === undefined) delete process.env['TZ'];
      else process.env['TZ'] = before;
    });

    it.skipIf(!available)('from the row that posts, as the instant', async () => {
      for (const at of MOMENTS) {
        asked.length = 0;
        await w.create('taps', { account_id: 1, came_at: at });
        const lines = asked.at(-1)!.input['lines'] as { inputs: Record<string, unknown> }[];
        expect(lines[0]!.inputs['on']).toBe(at);
        // The save's own clock is spelled the same way, so the two can be compared.
        expect(String(asked.at(-1)!.input['now'])).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
      }
    });

    it.skipIf(!available)("from the add-on's own table, as the instant, and found again by it", async () => {
      const db = w.target('taps').db;
      const taps = w.target('taps').table;
      const ledger = { table: () => taps };
      const read = (by: { column: string; from: string }) => runReads(db as never, { ledger, action: { reads: [{ as: 'rows', table: 'taps', by: [by] }] } as never, lines: [{ line: '', inputs: { account: 1, at: MOMENTS[1]! } }], source: { table: 'taps', row: '1' }, settings: {} });
      expect((await read({ column: 'account_id', from: 'input.account' }))['rows']!.map((row) => row['came_at'])).toEqual(MOMENTS);
      expect((await read({ column: 'came_at', from: 'input.at' }))['rows']!.map((row) => row['came_at'])).toEqual([MOMENTS[1]]);
    });
  });

  describe.each(LEGS)(`what an order had, asked again with the server in ${zone} — %s`, (dialect, available) => {
    let w: PriceWorld;
    let s: SaveWorld;
    let ada: number;
    const before = process.env['TZ'];
    beforeAll(async () => {
      process.env['TZ'] = zone;
      if (!available) return;
      w = await priceWorld(dialect, { market: marketManifest({}, MARKET_ADJUST, { refunds: true }) });
      s = saveWorld(w);
      await seedOffers(w, { timeless: true });
      ada = await w.insert('market_customers', { name: 'Ada', email: 'ada@example.com' });
    }, 240_000);
    afterAll(async () => {
      if (available) await w.close();
      if (before === undefined) delete process.env['TZ'];
      else process.env['TZ'] = before;
    });

    it.skipIf(!available)('a return is priced as of the moment its offers were applied', async () => {
      const made = await s.tree({
        table: 'market_orders',
        values: { customer_id: ada },
        lists: { order_lines: { table: 'market_order_lines', via: 'order_id', rows: [sentLine(w, 'Mug, speckled', 2), sentLine(w, 'Notebook, A5', 1)] }, order_codes: { table: 'market_order_codes', via: 'order_id', rows: [{ typed: 'WELCOME10' }] } },
      });
      const id = made.root['id'];
      const placed = Date.now();
      await s.create('market_payments', { order_id: id, method: 'cash', amount: String((await s.figures(id))['total']) });
      await s.update('market_orders', id, { status: 'placed' });
      await s.update('market_orders', id, { status: 'paid' });
      const [line] = await w.rows(`SELECT id FROM market_order_lines WHERE order_id = ${String(id)} ORDER BY id`);
      asked.length = 0;
      await s.tree({ table: 'market_refunds', values: { order_id: id }, lists: { refund_lines: { table: 'market_refund_lines', via: 'refund_id', rows: [{ line_id: line!['id'], qty: 1 }] } } });
      const refund = asked.find((one) => one.kind === 'adjust')!;
      expect(Math.abs(Date.parse(String(refund.input['now'])) - placed)).toBeLessThan(60_000);
    });
  });
}

describe('a moment as it lies in a column', () => {
  const at = (value: unknown, logicalType = 'timestamp') => scalarOf({ logicalType } as never, value);
  it('is the instant whatever its spelling, and what is no moment stays as it is', () => {
    const instant = '2026-07-27T21:00:00.000Z';
    const kept = bindWriteValue({ name: 'at', logicalType: 'timestamp' } as never, instant, 'sqlite');
    expect(at(kept)).toBe(instant);
    expect(at(instant)).toBe(instant);
    expect(at('2026-07-27 23:00:00+02:00')).toBe(instant);
    expect(at(new Date(instant))).toBe(instant);
    expect([at('2026-07-27'), at('soon'), at(''), at(null), at(1_785_186_000)]).toEqual(['2026-07-27', 'soon', '', null, 1_785_186_000]);
    // A text column that happens to hold a time is a text.
    expect(at('2026-07-27 23:00:00', 'text')).toBe('2026-07-27 23:00:00');
    expect(at('2026-07-27 23:00:00', 'date')).toBe('2026-07-27');
  });
});
