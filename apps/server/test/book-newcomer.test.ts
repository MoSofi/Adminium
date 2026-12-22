// SPDX-License-Identifier: MIT
/** An intro offer: sold once, to somebody new, whoever sells it and however many tabs are open. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { newcomerOf } from '../src/book/sheet.js';
import type { Row } from '../src/crud/mask.js';
import type { WriteContext } from '../src/crud/write-context.js';
import { openStudio, type Studio } from './book-studio.helpers.js';
import { LEGS } from './invoicing-install.helpers.js';

// The release that reads the rule.
vi.mock('../src/version.js', async (load) => ({ ...(await load<typeof import('../src/version.js')>()), APP_VERSION: '0.4.9' }));

describe.each(LEGS)('an offer for newcomers — %s', (dialect, available) => {
  let s: Studio;
  let intro: Row;
  let ten: Row;
  const page = (): WriteContext => ({ ...s.w.desk, origin: 'public', actor: null });
  /** An order with its lines, in one save. */
  const sell = async (buyer: Row, lines: Row[], context: WriteContext = page(), state = 'open') => {
    const outcome = await s.deps.writes.createTree({
      root: { name: 'orders', target: s.w.targetOf('orders'), values: { person_id: buyer['id'], state }, at: [], children: lines.map((values, index) => ({ name: 'order_lines', target: s.w.targetOf('order_lines'), values, via: { column: 'order_id', parentKey: 'id' }, at: ['order_lines', index], children: [] })) },
      context,
      mode: 'save',
      mapError: (error) => {
        throw error;
      },
      announce: async () => undefined,
    });
    return outcome.root;
  };
  const said = (run: Promise<unknown>) => run.then(() => 'ok', (error: { code?: string; details?: { fields?: Record<string, { code: string }> } }) => error.details?.fields?.['product_id']?.code ?? error.code ?? String(error));
  const isNew = (who: Row) => newcomerOf(s.at, s.w.targetOf('bookings').db, s.keyOf(who));

  beforeAll(async () => {
    if (!available) return;
    s = await openStudio(dialect);
    intro = await s.w.create('products', { name: 'Three for 39', intro: true });
    ten = await s.w.create('products', { name: 'Ten Classes', intro: false });
  }, 180_000);
  afterAll(async () => {
    if (available) await s.h.close();
  });

  it.skipIf(!available)('is sold once, whatever is pressed at once', async () => {
    const who = await s.person();
    expect(await isNew(who)).toBe(true);
    const out = await Promise.all(Array.from({ length: 6 }, () => said(sell(who, [{ product_id: intro['id'] }]))));
    expect(s.tally(out)).toEqual({ 'newcomers-only': 5, ok: 1 });
    expect(await isNew(who)).toBe(false);
    // Two in one order are one too many; an ordinary pack beside it is not.
    const other = await s.person();
    expect(await said(sell(other, [{ product_id: intro['id'] }, { product_id: intro['id'] }]))).toBe('newcomers-only');
    expect(await said(sell(other, [{ product_id: ten['id'] }, { product_id: intro['id'] }]))).toBe('ok');
  }, 60_000);

  it.skipIf(!available)('is not for who bought, came or joined before; an order that lapsed and a class given back in time are nothing', async () => {
    const [bought, came, member, back, lapsed] = [await s.person(), await s.person(), await s.person(), await s.person(), await s.person()];
    await sell(bought, [{ product_id: ten['id'] }]);
    const session = await s.klass({ free: true });
    await s.book(session, came);
    await s.member(member, s.plan);
    await s.book(session, back);
    await s.cancel(session, back, 'free');
    await sell(lapsed, [{ product_id: intro['id'] }], page(), 'lapsed');
    for (const who of [bought, came, member]) expect(await said(sell(who, [{ product_id: intro['id'] }]))).toBe('newcomers-only');
    for (const who of [back, lapsed]) expect(await said(sell(who, [{ product_id: intro['id'] }]))).toBe('ok');
  }, 60_000);

  it.skipIf(!available)('is judged for whom it is, not for who pays', async () => {
    const [mum, child] = [await s.person(), await s.person()];
    await sell(mum, [{ product_id: ten['id'] }]);
    expect(await said(sell(mum, [{ product_id: intro['id'], for_person_id: child['id'] }]))).toBe('ok');
    expect(await said(sell(mum, [{ product_id: intro['id'], for_person_id: child['id'] }]))).toBe('newcomers-only');
    // …and what was bought for the child makes nobody else a customer.
    const dad = await s.person();
    await sell(dad, [{ product_id: ten['id'], for_person_id: child['id'] }]);
    expect(await isNew(dad)).toBe(true);
  }, 60_000);

  it.skipIf(!available)('is sold by staff all the same with a reason, never by a page that sends one', async () => {
    const who = await s.person();
    await sell(who, [{ product_id: ten['id'] }]);
    const line = { product_id: intro['id'], intro_reason: 'came back after years' };
    expect(await said(sell(who, [line]))).toBe('newcomers-only');
    expect(await said(sell(who, [{ product_id: intro['id'] }], s.w.desk))).toBe('newcomers-only');
    expect(await said(sell(who, [line], s.w.desk))).toBe('ok');
  }, 60_000);

  it.skipIf(!available)('is sold with its order alone, and nothing becomes one later', async () => {
    const who = await s.person();
    const order = await sell(who, [{ product_id: ten['id'] }]);
    expect(await said(s.w.create('order_lines', { order_id: order['id'], product_id: intro['id'] }))).toBe('sold-with-order');
    // In a list of lines, as a file or a form of an order that stands sends them.
    expect(await said(s.deps.writes.check('create', s.w.targetOf('order_lines'), s.w.desk, [{ order_id: order['id'], product_id: intro['id'] }]))).toBe('sold-with-order');
    const [line] = await s.h.rows(`SELECT id FROM ${s.h.real('order_lines')} WHERE order_id = ${s.keyOf(order)}`);
    expect(await said(s.w.update('order_lines', line!['id'], { intro: true }))).toBe('sold-with-order');
    expect(await said(s.w.update('order_lines', line!['id'], { intro_reason: 'a note' }))).toBe('ok');
  }, 60_000);

  it.skipIf(!available)('a booking and an intro sale at the same moment are not both the first', async () => {
    for (let i = 0; i < 4; i += 1) {
      const who = await s.person();
      const session = await s.klass({ free: true });
      const [sold] = await Promise.all([said(sell(who, [{ product_id: intro['id'] }])), s.said(s.book(session, who))]);
      // Whichever came first: a sale before the booking stands, one after it is refused.
      expect(['ok', 'newcomers-only']).toContain(sold);
      expect(await isNew(who)).toBe(false);
    }
  }, 60_000);
});
