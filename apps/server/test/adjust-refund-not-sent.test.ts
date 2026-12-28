// SPDX-License-Identifier: MIT
/**
 * A REFUND THAT WAS NEVER SENT GAVE NOTHING BACK. An order whose price an
 * add-on decides, paid by card; the money asked back online could not be
 * sent, and Adminium stamped the app's refund row so. The same things are then
 * given back in cash: that comes to what the first one would have, and only
 * once. While a refund is on its way, or done, it counts.
 */
import { payableProfilesRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { WriteContext } from '../src/crud/write-context.js';
import { priceWorld, seedOffers, type PriceWorld } from './adjust.helpers.js';
import { refused, saveWorld, sentLine, STAFF, type SaveWorld } from './adjust-save.helpers.js';
import { MARKET_ADJUST, marketManifest } from './fixtures/price-kit/index.js';
import { LEGS } from './invoicing-install.helpers.js';

type Doc = Record<string, unknown>;
const money = (value: unknown): string => Number(value).toFixed(2);

/** The market whose refunds name how they go back, with the columns Adminium stamps. */
const market = (): Doc => {
  const manifest = marketManifest({}, MARKET_ADJUST, { refunds: true }) as { requiredSchema: { tables: { ref: string; columns: Doc[] }[] } };
  const add = (ref: string, ...columns: string[]) => manifest.requiredSchema.tables.find((one) => one.ref === ref)!.columns.push(...columns.map((column) => ({ ref: column, type: 'text', maxLength: 80, nullable: true })));
  add('payments', 'payment_ref');
  add('refunds', 'method', 'refund_ref', 'refund_state');
  return manifest as unknown as Doc;
};
/** Adminium's own hand, as the payment's job stamps a row. */
const PAYMENT: WriteContext = { origin: 'payment', hops: 0, actor: { kind: 'system', id: null, label: 'Refund' }, request: null };
/** Somebody who may send money back. */
const CARA: WriteContext = { ...STAFF, request: { can: async (permission: string) => permission === 'system:payments:refund' } as never };

describe.each(LEGS)('a refund that was never sent — %s', (dialect, available) => {
  let w: PriceWorld;
  let s: SaveWorld;

  const paid = async (): Promise<{ id: unknown; mug: unknown; card: unknown }> => {
    const made = await s.tree({ table: 'market_orders', values: {}, lists: { order_lines: { table: 'market_order_lines', via: 'order_id', rows: [sentLine(w, 'Mug, speckled', 2)] } } });
    const id = made.root['id'];
    const [row] = await w.rows(`SELECT total FROM market_orders WHERE id = ${String(id)}`);
    const card = (await s.create('market_payments', { order_id: id, method: 'online', amount: money(row!['total']) }))['id'];
    await s.update('market_orders', id, { status: 'placed' });
    await s.update('market_orders', id, { status: 'paid' });
    return { id, card, mug: (await w.rows(`SELECT id FROM market_order_lines WHERE order_id = ${String(id)}`))[0]!['id'] };
  };
  const back = async (of: { id: unknown; mug: unknown; card: unknown }, method: 'online' | 'cash', qty = 2, mode?: 'dry') => {
    const made = await s.tree(
      { table: 'market_refunds', values: { order_id: of.id, payment_id: of.card, method }, lists: { refund_lines: { table: 'market_refund_lines', via: 'refund_id', rows: [{ line_id: of.mug, qty }] } } },
      { context: CARA, ...(mode === undefined ? {} : { mode }) },
    );
    return { id: made.root['id'], amount: money(made.root['amount']), tax: money(made.root['tax']), told: made.adjusted?.[0]?.refund };
  };
  const stamp = (id: unknown, state: string) => s.update('market_refunds', id, { refund_state: state }, { context: PAYMENT });

  beforeAll(async () => {
    if (!available) return;
    w = await priceWorld(dialect, { market: market() });
    s = saveWorld(w);
    await seedOffers(w, { timeless: true });
    const made = await payableProfilesRepo(w.h.meta).create({
      connectionId: w.h.connectionId,
      tableName: w.table('market_orders').id,
      mapping: {
        label: null,
        amount: { column: 'total', unit: null },
        currency: { connection: true },
        due: { column: 'due' },
        payments: { kind: 'table', table: w.table('market_payments').id, link: 'order_id', amount: 'amount', date: null, method: { column: 'method', values: { online: 'online' } }, note: null, voided: null, reference: 'payment_ref', amountUnit: 'units' },
        status: null,
        customerEmail: null,
        customerCountry: null,
        pageFields: [],
        refunds: { model: 'rows', table: w.table('market_refunds').id, payment: 'payment_id', amount: 'amount', when: [{ column: 'method', eq: 'online' }], providerRef: 'refund_ref', state: 'refund_state' },
      },
      ownerApp: null,
      createdBy: null,
    });
    expect(made).not.toBeNull();
  }, 240_000);
  afterAll(async () => {
    if (available) await w.close();
  });

  it.skipIf(!available)('gives the same back in cash, all of it, and no more after that', async () => {
    const order = await paid();
    const first = await back(order, 'online');
    expect(Number(first.amount)).toBeGreaterThan(0);
    // On its way, it counts: neither the things nor the money can go back twice.
    for (const state of ['asked', 'pending']) {
      await stamp(first.id, state);
      expect(await refused(back(order, 'cash'))).toMatchObject({ code: 'ADJUST_REFUSED', details: { reason: 'refund-over' } });
    }
    await stamp(first.id, 'not-sent');
    // The quote at the counter says what the save gives.
    const quoted = await back(order, 'cash', 2, 'dry');
    const second = await back(order, 'cash');
    expect([quoted.amount, second.amount, second.tax]).toEqual([first.amount, first.amount, first.tax]);
    expect(second.told?.payments).toMatchObject([{ key: String(order.card), givenBack: '0.00' }]);
    expect(await refused(back(order, 'cash', 1))).toMatchObject({ code: 'ADJUST_REFUSED', details: { reason: 'refund-over' } });
  });

  it.skipIf(!available)('counts what was done beside it, and nobody but Adminium says that one was not sent', async () => {
    const order = await paid();
    const one = await back(order, 'online', 1);
    await stamp(one.id, 'done');
    const other = await back(order, 'online', 1);
    expect(await refused(s.update('market_refunds', one.id, { refund_state: 'not-sent' }, { context: CARA }))).toMatchObject({ details: { reason: 'payment-column' } });
    await stamp(other.id, 'not-sent');
    const again = await back(order, 'cash', 1);
    expect(again.amount).toBe(other.amount);
    expect(again.told?.payments).toMatchObject([{ givenBack: one.amount }]);
    expect(await refused(back(order, 'cash', 1))).toMatchObject({ code: 'ADJUST_REFUSED', details: { reason: 'refund-over' } });
  });
});
