// SPDX-License-Identifier: MIT
/**
 * A SHOP WHOSE OWNER SWITCHED OFFERS OFF FOR A WHILE.
 *
 * The built add-on beside an app that takes gift cards, sells them and gives
 * money back to them. While it is off, everything that is no card's business
 * goes on; a card is neither taken nor sold; and what was begun before goes
 * through and is worked out once when the add-on is on again.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { WriteContext } from '../../../src/crud/write-context.js';
import { GUEST, refused } from '../../adjust-save.helpers.js';
import { LEGS } from '../../invoicing-install.helpers.js';
import { money2, OFFERS, offers, offersWorld, SHOP, type OffersWorld } from './world.js';

type Doc = Record<string, unknown>;

const SYSTEM: WriteContext = { origin: 'automation', hops: 0, actor: { kind: 'system', id: null, label: 'Catch up' }, request: null };

describe.each(LEGS)('gift cards while Offers is switched off — %s', (dialect, available) => {
  const run = available && offers !== null;
  let w: OffersWorld;
  let mug = 0;
  beforeAll(async () => {
    if (!run) return;
    w = await offersWorld(dialect);
    mug = await w.insert('shop_items', { name: 'Mug, speckled', price: '14.00', tag: 'mugs' });
  }, 240_000);
  afterAll(async () => {
    if (run) await w.close();
  });

  const switched = async (enabled: boolean): Promise<void> => {
    const res = await w.h.inject({ method: 'PATCH', url: `/add-ons/${OFFERS}`, payload: { attachedTo: SHOP, enabled } });
    expect(res.statusCode, res.body).toBe(200);
    await w.reload();
  };
  const whileOff = async (run: () => Promise<void>): Promise<void> => {
    await switched(false);
    try {
      await run();
    } finally {
      await switched(true);
    }
  };
  const order = async (mugs: number, more: Doc[] = []): Promise<number> => {
    const made = await w.tree({ table: 'shop_orders', values: {}, lists: { lines: { table: 'shop_order_lines', via: 'order_id', rows: [{ item_id: mug, tag: 'mugs', unit_price: '14.00', qty: mugs }, ...more] } } });
    return Number(made.root['id']);
  };
  const balance = async (card: number) => money2((await w.row('offers_gift_cards', card))['balance']);
  const receipts = async (posting: string) => (await w.all('offers_postings', `posting = '${posting}'`)).map((row) => `${String(row['phase'])} ${String(row['state'])}`);
  /** What "Record them now" does: every receipt that waits, worked out from the row it names. */
  const recordNow = async (): Promise<void> => {
    for (const receipt of await w.all('offers_postings', `state = 'unplanned'`)) {
      const table = String(receipt['source_table']).replace(':', '_');
      await w.writes.post({ target: w.target(table), pk: { id: receipt['source_row'] }, posting: receipt['posting'], phase: receipt['phase'], context: SYSTEM, catchUp: true, announce: async () => undefined } as never);
    }
  };

  it.skipIf(!run)('cash is taken and given back as if no add-on were there; a card is refused in a sentence, for staff and for a guest', async () => {
    const card = await w.card('50.00');
    const before = await w.all('offers_postings');
    await whileOff(async () => {
      for (const context of [undefined, GUEST]) {
        const id = await order(2);
        const refusal = await refused(w.create('shop_payments', { order_id: id, method: 'gift_card', card_code: card.code }, context));
        expect(refusal.details).toMatchObject({ reason: 'add-on-off' });
        expect(refusal.message).toContain('switched off');
        expect((await refused(w.create('shop_order_lines', { order_id: id, unit_price: '20.00', qty: 1, gift_card_id: card.id }, context))).details).toEqual({ reason: 'add-on-off', column: 'gift_card_id' });
        const cash = await w.create('shop_payments', { order_id: id, method: 'cash', amount: '30.24' }, context);
        await w.update('shop_orders', id, { status: 'paid' });
        await w.create('shop_refunds', { order_id: id, payment_id: cash['id'], amount: '15.12' });
        await w.update('shop_orders', id, { status: 'cancelled' });
      }
      expect(await w.all('offers_postings')).toHaveLength(before.length);
    });
    expect(await balance(card.id)).toBe('50.00');
  });

  it.skipIf(!run)('an order that loads a card, made before, is paid; the card gets its value once, when the add-on is on again', async () => {
    const card = await w.card('10.00');
    const id = await order(1, [{ unit_price: '25.00', qty: 1, gift_card_id: card.id, label: 'A card' }]);
    const count = (await receipts('card-load')).length;
    await whileOff(async () => {
      await w.update('shop_orders', id, { status: 'paid' });
      expect(await balance(card.id)).toBe('10.00');
      // One line of the two is a card's business.
      expect((await receipts('card-load')).slice(count)).toEqual(['post unplanned']);
    });
    await recordNow();
    expect(await balance(card.id)).toBe('35.00');
    await recordNow();
    expect(await balance(card.id)).toBe('35.00');
  });

  it.skipIf(!run)('money given back to the card that paid is kept, and reaches the card once', async () => {
    const card = await w.card('40.00');
    const id = await order(1);
    const paid = await w.create('shop_payments', { order_id: id, method: 'gift_card', card_code: card.code });
    expect(await balance(card.id)).toBe('24.88');
    let refund: unknown;
    await whileOff(async () => {
      refund = (await w.create('shop_refunds', { order_id: id, payment_id: paid['id'], amount: '5.00' }))['id'];
      // The payment itself, its form sent back with the card on it as it is.
      await w.update('shop_payments', paid['id'], { card_id: card.id, method: 'gift_card' });
      expect(await balance(card.id)).toBe('24.88');
    });
    await recordNow();
    expect(await balance(card.id)).toBe('29.88');
    await recordNow();
    expect(await balance(card.id)).toBe('29.88');
  });

  it.skipIf(!run)('a payment by card voided while it is off gives the card its money back once', async () => {
    const card = await w.card('40.00');
    const id = await order(1);
    const paid = await w.create('shop_payments', { order_id: id, method: 'gift_card', card_code: card.code });
    await whileOff(async () => {
      await w.update('shop_payments', paid['id'], { voided_at: '2026-10-01T12:00:00.000Z' });
      expect(money2((await w.row('shop_orders', id))['due'])).toBe('15.12');
    });
    await recordNow();
    expect(await balance(card.id)).toBe('40.00');
    await recordNow();
    expect(await balance(card.id)).toBe('40.00');
  });
});
