// SPDX-License-Identifier: MIT
/**
 * AN ORDER WHEN OFFERS GIVES NO ANSWER.
 *
 * Offers never says its rows may stand without it, so an order whose card
 * cannot be asked is refused, whatever kept the answer away, and leaves nothing
 * behind; saved again it takes the card's money once. What was taken is always
 * given back, though, and what the giving back writes is worked out afterwards:
 * once, also when two servers and an operator do it together.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { loadDecider } from '../../../src/add-ons/decide.js';
import { runCatchUp } from '../../../src/ledgers/catch-up.js';
import { STAFF, refused } from '../../adjust-save.helpers.js';
import { LEGS } from '../../invoicing-install.helpers.js';
import { money2, offers, offersWorld, type OffersWorld } from './world.js';

const ENDLESS = loadDecider({ key: 'offers', version: offers?.version ?? '0.0.0', path: 'dist/server.js', bytes: Buffer.from('module.exports = { rows: function () { for (;;) {} } };') });

describe.each(LEGS)('orders while Offers gives no answer — %s', (dialect, available) => {
  const run = available && offers !== null;
  let w: OffersWorld;
  const book = async (card: number) => (await w.all('offers_card_ledger', `card_id = ${String(card)}`)).map((row) => `${String(row['kind'])} ${money2(row['amount'])}`);
  const waiting = async () => (await w.all('offers_postings', `state = 'unplanned'`)).length;

  beforeAll(async () => {
    if (run) w = await offersWorld(dialect);
  }, 240_000);
  afterAll(async () => {
    if (run) await w.close();
  });

  it.skipIf(!run)('refuses a card payment and keeps nothing of it; saved again it is taken once; given back unasked it comes back once', async () => {
    const card = await w.card('40.00');
    const thing = await w.insert('shop_items', { name: 'Mug', price: '10.00', tag: null });
    const order = Number((await w.tree({ table: 'shop_orders', values: {}, lists: { lines: { table: 'shop_order_lines', via: 'order_id', rows: [{ item_id: thing, unit_price: '10.00', qty: 1 }] } } })).root['id']);
    const receipts = (await w.all('offers_postings')).length;
    const payment = { order_id: order, method: 'gift_card', card_code: card.code };
    const looped = await refused(w.create('shop_payments', payment, STAFF, w.service(w.runtimeWith({ decider: () => ENDLESS }))));
    expect(looped).toMatchObject({ code: 'POSTING_REFUSED', details: { reason: 'planner-failed' } });
    const away = w.service(w.runtimeWith({ decider: () => null }));
    expect(await refused(w.create('shop_payments', payment, STAFF, away))).toMatchObject({ code: 'POSTING_REFUSED', details: { reason: 'add-on-unavailable' } });
    expect(await w.all('shop_payments')).toEqual([]);
    expect(await w.all('offers_postings')).toHaveLength(receipts);
    expect(await book(card.id)).toEqual(['issue 40.00']);

    const paid = await w.create('shop_payments', payment);
    expect(await book(card.id)).toEqual(['issue 40.00', 'spend -10.80']);

    await w.update('shop_payments', paid['id'], { voided_at: '2026-10-01T12:00:00.000Z' }, { service: away });
    expect([await book(card.id), await waiting()]).toEqual([['issue 40.00', 'spend -10.80'], 1]);
    const one = () => runCatchUp({ meta: w.h.meta, manager: w.h.manager, viewFor: async () => w.target('shop_payments').view, ledgers: w.runtime, writes: w.writes }, w.h.connectionId);
    await Promise.all([one(), one(), one()]);
    for (let again = 0; again < 4; again += 1) await one();
    expect([await book(card.id), await waiting()]).toEqual([['issue 40.00', 'spend -10.80', 'refund 10.80'], 0]);
    expect(money2((await w.row('offers_gift_cards', card.id))['balance'])).toBe('40.00');
  }, 120_000);
});
