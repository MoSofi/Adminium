// SPDX-License-Identifier: MIT
/**
 * AN ADD-ON THAT LOWERS PRICES, SWITCHED OFF FOR A WHILE AND STILL CONNECTED.
 *
 * The owner switches it off on the add-on's page. The shop goes on selling:
 * an order that has nothing of the add-on is saved as if it were not
 * connected; one that has a code or an offer keeps it and can be paid;
 * nothing new is put on; and what an order used in that time is counted once
 * when the add-on is on again. Saved here through a real write service, and
 * through the whole server as somebody at the desk who is no admin, and as a
 * guest.
 */
import { permissionsRepo, publicKeysRepo, rolesRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { WriteContext } from '../src/crud/write-context.js';
import { priceWorld, seedOffers } from './adjust.helpers.js';
import { GUEST, refused, saveWorld, sentLine, type SaveWorld } from './adjust-save.helpers.js';
import { ADMIN_PASSWORD, adminPasswordHash, sessionCookie } from './auth-helpers.js';
import { CATEGORY, MARKET, MARKET_ADJUST, PRICE_KIT, PRICES, marketManifest, type Item } from './fixtures/price-kit/index.js';
import { LEGS } from './invoicing-install.helpers.js';
import { guest } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

type Doc = Record<string, unknown>;
type Reply = { statusCode: number; body: string; json: () => Doc };

const OFF = { reason: 'add-on-off' };
const KEEPS = { reason: 'add-on-keeps' };
const SYSTEM: WriteContext = { origin: 'automation', hops: 0, actor: { kind: 'system', id: null, label: 'Catch up' }, request: null };

const threeLines = (w: SaveWorld) => [sentLine(w, 'Mug, speckled', 2), sentLine(w, 'Canvas tote, natural', 2), sentLine(w, 'Notebook, A5', 1)];
const basket = (w: SaveWorld, codes: readonly string[] = [], order: Doc = {}, lines = threeLines(w)) => ({
  table: 'market_orders',
  values: order,
  lists: {
    order_lines: { table: 'market_order_lines', via: 'order_id', rows: lines },
    ...(codes.length === 0 ? {} : { order_codes: { table: 'market_order_codes', via: 'order_id', rows: codes.map((typed) => ({ typed })) } }),
  },
});

/** The owner's switch on the add-on's page. */
async function switched(w: Pick<SaveWorld, 'h' | 'reload'>, enabled: boolean): Promise<void> {
  const res = await w.h.inject({ method: 'PATCH', url: `/add-ons/${PRICE_KIT}`, payload: { attachedTo: MARKET, enabled } });
  expect(res.statusCode, res.body).toBe(200);
  await w.reload();
}

describe.each(LEGS)('orders while the add-on is switched off — %s', (dialect, available) => {
  let w: SaveWorld;
  let ada = 0;
  let bea = 0;
  let seeded: Awaited<ReturnType<typeof seedOffers>>;
  const usesOf = async (name: string) => Number((await w.rows(`SELECT uses FROM price_kit_offers WHERE id = ${String(seeded.offers[name])}`))[0]!['uses']);
  const receipts = async (order: unknown) => (await w.rows(`SELECT phase, state FROM price_kit_postings WHERE source_row = '${String(order)}' ORDER BY id`)).map((row) => `${String(row['phase'])} ${String(row['state'])}`);
  const recorded = async (order: unknown) => (await w.rows(`SELECT state, amount FROM price_kit_redemptions WHERE source_row = '${String(order)}' ORDER BY id`)).map((row) => `${String(row['state'])} ${Number(row['amount']).toFixed(2)}`);
  const move = (order: unknown, status: string, context?: WriteContext) => w.update('market_orders', order, { status }, context === undefined ? {} : { context });
  const linesOf = async (order: unknown) => (await w.rows(`SELECT id FROM market_order_lines WHERE order_id = ${String(order)} ORDER BY id`)).map((row) => row['id']);
  /** What "Record them now" does for one order. */
  const recordNow = (order: unknown) => w.writes.post({ target: w.target('market_orders'), pk: { id: order }, posting: 'redeem', phase: 'post', context: SYSTEM, catchUp: true, announce: async () => undefined } as never);
  /** Runs with the add-on switched off, and switches it on again whatever happens. */
  const whileOff = async <T>(run: () => Promise<T>): Promise<T> => {
    await switched(w, false);
    try {
      return await run();
    } finally {
      await switched(w, true);
    }
  };

  beforeAll(async () => {
    if (!available) return;
    w = saveWorld(await priceWorld(dialect, { market: marketManifest({}, MARKET_ADJUST, { uncapped: true, uses: 'paid', refunds: true }) }));
    seeded = await seedOffers(w, { timeless: true });
    ada = await w.insert('market_customers', { name: 'Ada', email: 'ada@example.com' });
    bea = await w.insert('market_customers', { name: 'Bea', email: 'bea@example.com' });
  }, 240_000);
  afterAll(async () => {
    if (available) await w.close();
  });

  it.skipIf(!available)('an order with nothing of the add-on is saved, changed, paid and cancelled at its own price, and leaves nothing behind', async () => {
    await whileOff(async () => {
      for (const context of [undefined, GUEST]) {
        const made = await w.tree(basket(w), context === undefined ? {} : { context });
        const id = made.root['id'];
        // Two totes: the second is not free while the offers are switched off.
        expect(await w.figures(id)).toEqual({ subtotal: '64.50', discount: '0.00', net: '64.50', tax: '5.16', total: '69.66' });
        const [mugs, , book] = await linesOf(id);
        await w.create('market_order_lines', { order_id: id, ...sentLine(w, 'Greeting card', 1) }, context);
        await w.update('market_order_lines', mugs, { qty: 1 }, context === undefined ? {} : { context });
        await w.remove('market_order_lines', book, context);
        await w.update('market_orders', id, { customer_id: ada, note: 'at the door' });
        await w.update('market_orders', id, { customer_id: bea });
        expect(await w.figures(id)).toMatchObject({ subtotal: '47.50', discount: '0.00', total: '51.30' });
        await w.create('market_payments', { order_id: id, amount: '51.30' });
        await move(id, 'placed', context);
        await move(id, 'paid', context);
        await w.update('market_orders', id, { note: 'paid' });
        expect(await receipts(id)).toEqual([]);
        await move(id, 'cancelled');
        expect(await receipts(id)).toEqual([]);
        expect(await w.applied(id)).toEqual([]);
      }
    });
  });

  it.skipIf(!available)('nothing new is put on: a code, a reduction by hand — each refused in a sentence, on its own field', async () => {
    const before = await w.tree(basket(w, [], {}, [sentLine(w, 'Mug, speckled', 1)]));
    const id = before.root['id'];
    await whileOff(async () => {
      const typed = await refused(w.tree(basket(w, ['AUTUMN5'])));
      expect([typed.code, typed.details, typed.at]).toEqual(['POSTING_REFUSED', { ...OFF, column: 'typed' }, ['order_codes', 0]]);
      expect(typed.message).toContain('switched off');
      expect((await refused(w.create('market_order_codes', { order_id: id, typed: 'NOT-A-CODE' }))).details).toEqual({ ...OFF, column: 'typed' });
      // Which code it is, is Adminium's to say, as ever: a writer's word for it is not kept.
      const said = await w.create('market_order_codes', { order_id: id, code_id: seeded.codes['AUTUMN5'] });
      expect((await w.rows(`SELECT code_id FROM market_order_codes WHERE id = ${String(said['id'])}`))[0]!['code_id']).toBeNull();
      // Nor is a line paid by a voucher.
      expect((await refused(w.create('market_order_lines', { order_id: id, ...sentLine(w, 'Mug, white', 1, { paid_by: 1 }) }))).details).toEqual({ ...OFF, column: 'paid_by' });
      expect((await refused(w.update('market_orders', id, { staff_kind: 'percent', staff_value: '5' }))).details).toEqual({ ...OFF, column: 'staff_value' });
      expect((await refused(w.tree(basket(w, [], { staff_kind: 'comp', staff_reason: 'Spilled' })))).details).toEqual({ ...OFF, column: 'staff_value' });
      // What is asked before saving says the same.
      expect((await refused(w.tree(basket(w, ['AUTUMN5']), { mode: 'dry' }))).details).toEqual({ ...OFF, column: 'typed' });
      expect((await w.tree(basket(w), { mode: 'dry' })).root).toMatchObject({});
      // A row of codes with nothing typed is nothing new.
      await w.create('market_order_codes', { order_id: id });
      expect(await w.figures(id)).toMatchObject({ discount: '0.00', total: '15.12' });
    });
  });

  it.skipIf(!available)('an order that has a code keeps it: it grows, is paid, and what it used is counted once when the add-on is on again', async () => {
    const made = await w.tree(basket(w, ['AUTUMN5']));
    const id = made.root['id'];
    const [mugs, totes] = await linesOf(id);
    const uses = await usesOf('Autumn 5');
    const applied = await w.applied(id);
    expect(applied.length).toBeGreaterThan(1);
    await whileOff(async () => {
      // One thing more, at its own price; and one more of a thing it has.
      await w.create('market_order_lines', { order_id: id, ...sentLine(w, 'Greeting card', 1) });
      await w.update('market_order_lines', mugs, { qty: 3 });
      expect(await w.figures(id)).toEqual({ subtotal: '82.00', discount: '20.00', net: '62.00', tax: '4.96', total: '66.96' });
      expect(await w.reductions(id)).toHaveLength(4);
      // What would need the reduction worked out again is refused, and nothing of it is lost.
      expect((await refused(w.update('market_order_lines', totes, { qty: 1 }))).details).toEqual({ ...KEEPS, column: 'qty' });
      expect((await refused(w.update('market_order_lines', totes, { unit_price: '1.00' }))).details).toEqual({ ...KEEPS, column: 'unit_price' });
      const gone = await refused(w.remove('market_order_lines', totes));
      expect(gone.details).toEqual(KEEPS);
      expect(gone.message).toContain('can still be paid');
      const [code] = await w.rows(`SELECT id FROM market_order_codes WHERE order_id = ${String(id)}`);
      expect((await refused(w.update('market_order_codes', code!['id'], { removed_at: '2026-10-01T10:00:00.000Z' }))).details).toEqual({ ...KEEPS, column: 'typed' });
      expect((await refused(w.create('market_order_codes', { order_id: id, typed: 'WELCOME10' }))).details).toEqual({ ...OFF, column: 'typed' });
      expect((await refused(w.update('market_orders', id, { staff_kind: 'percent', staff_value: '5' }))).details).toEqual({ ...OFF, column: 'staff_value' });
      // Who it is for, named for the first time, is no new reduction; changed to somebody else, it might be another one.
      await w.update('market_orders', id, { customer_id: ada });
      expect((await refused(w.update('market_orders', id, { customer_id: bea }))).details).toEqual({ ...KEEPS, column: 'customer_id' });
      await move(id, 'placed');
      await move(id, 'paid');
      expect(await w.applied(id)).toEqual(applied);
      expect(await receipts(id)).toEqual(['post unplanned']);
      expect(await recorded(id)).toEqual([]);
      expect(await usesOf('Autumn 5')).toBe(uses);
    });
    const figures = await w.figures(id);
    await recordNow(id);
    expect(await recorded(id)).toEqual(['counted 15.00', 'counted 5.00']);
    expect(await usesOf('Autumn 5')).toBe(uses + 1);
    await recordNow(id);
    expect(await usesOf('Autumn 5')).toBe(uses + 1);
    expect(await w.figures(id)).toEqual(figures);
    await move(id, 'cancelled');
    expect(await usesOf('Autumn 5')).toBe(uses);
  });

  it.skipIf(!available)('a reduction staff gave by hand stays as it was given, and is not changed', async () => {
    const id = (await w.tree(basket(w, [], { staff_kind: 'percent', staff_value: '10', staff_reason: 'Regular' }, [sentLine(w, 'Mug, speckled', 2)]))).root['id'];
    const figures = await w.figures(id);
    expect(figures['discount']).toBe('2.80');
    await whileOff(async () => {
      expect((await refused(w.update('market_orders', id, { staff_value: '20' }))).details).toEqual({ ...KEEPS, column: 'staff_value' });
      expect((await refused(w.update('market_orders', id, { staff_kind: 'none', staff_value: null }))).details).toEqual({ ...KEEPS, column: 'staff_value' });
      await w.update('market_orders', id, { staff_kind: 'percent', staff_value: '10.00', note: 'the whole form sent back' });
      expect(await w.figures(id)).toEqual(figures);
    });
  });

  it.skipIf(!available)('cancelled while it is off, an order paid before gives its uses back once', async () => {
    const id = (await w.tree(basket(w, ['AUTUMN5']))).root['id'];
    const uses = await usesOf('Autumn 5');
    await move(id, 'placed');
    await move(id, 'paid');
    expect(await usesOf('Autumn 5')).toBe(uses + 1);
    await whileOff(() => move(id, 'cancelled'));
    const waiting = (await receipts(id)).includes('reverse unplanned');
    if (waiting) await w.writes.post({ target: w.target('market_orders'), pk: { id }, posting: 'redeem', phase: 'reverse', context: SYSTEM, catchUp: true, announce: async () => undefined } as never);
    expect(await recorded(id)).toEqual(['back 15.00', 'back 5.00']);
    expect(await usesOf('Autumn 5')).toBe(uses);
  });

  it.skipIf(!available)('paid and cancelled while it is off, an order leaves no use to count', async () => {
    const id = (await w.tree(basket(w, ['AUTUMN5']))).root['id'];
    const uses = await usesOf('Autumn 5');
    await whileOff(async () => {
      await move(id, 'placed');
      await move(id, 'paid');
      await move(id, 'cancelled');
    });
    await recordNow(id).catch(() => undefined);
    expect(await usesOf('Autumn 5')).toBe(uses);
    expect((await recorded(id)).filter((one) => one.startsWith('counted'))).toEqual([]);
  });

  it.skipIf(!available)('money given back: all of a reduced order, any part of one with no reduction — and part of a reduced one is refused, not guessed', async () => {
    const paid = async (codes: readonly string[], lines?: Doc[]) => {
      const id = (await w.tree(basket(w, codes, {}, lines as never))).root['id'];
      const total = (await w.figures(id))['total'];
      const pay = (await w.create('market_payments', { order_id: id, amount: total }))['id'];
      await move(id, 'placed');
      await move(id, 'paid');
      return { id, pay, lines: await linesOf(id), total };
    };
    const reduced = await paid(['AUTUMN5']);
    const plain = await paid([], [sentLine(w, 'Mug, speckled', 2)]);
    const back = (of: { id: unknown; pay: unknown }, rows: readonly (readonly [unknown, number])[]) =>
      w.tree({ table: 'market_refunds', values: { order_id: of.id, payment_id: of.pay }, lists: { refund_lines: { table: 'market_refund_lines', via: 'refund_id', rows: rows.map(([line_id, qty]) => ({ line_id, qty })) } } });
    const amount = async (of: { id: unknown }) => (await w.rows(`SELECT amount FROM market_refunds WHERE order_id = ${String(of.id)} ORDER BY id`)).map((row) => Number(row['amount']).toFixed(2));
    await whileOff(async () => {
      await back(plain, [[plain.lines[0], 1]]);
      expect(await amount(plain)).toEqual(['15.12']);
      expect((await refused(back(reduced, [[reduced.lines[0], 1]]))).details).toMatchObject(KEEPS);
      await back(reduced, [[reduced.lines[0], 2], [reduced.lines[1], 2], [reduced.lines[2], 1]]);
      expect(await amount(reduced)).toEqual([reduced.total]);
    });
  });

  it.skipIf(!available)('rows brought in from a file keep what they bring, as while it is on; a change of a price from a file is still made one row at a time', async () => {
    const id = (await w.tree(basket(w))).root['id'];
    const importing: WriteContext = { origin: 'import', hops: 0, actor: { kind: 'user', id: 'usr_ivy', label: 'Ivy' }, request: null };
    const both = async () => {
      const lines = w.target('market_order_lines');
      const history = await w.writes.check('create', lines, importing, [{ order_id: id, unit_price: '9.00', qty: 1, discount: '2.50' }], { capacity: 'unchecked' });
      expect(history.issues).toEqual([null]);
      expect(Number(history.rows[0]!['discount'])).toBe(2.5);
      await expect(w.writes.check('create', w.target('market_orders'), importing, [{ note: 'last year', discount: '4.00' }], { capacity: 'unchecked' })).resolves.toMatchObject({ issues: [null] });
      await expect(w.writes.check('update', lines, importing, [{ qty: 4 }])).resolves.toMatchObject({ issues: [{ qty: { code: 'one-at-a-time' } }] });
      await expect(w.writes.check('update', lines, importing, [{ note: 'no onions' }])).resolves.toMatchObject({ issues: [null] });
    };
    await both();
    await whileOff(both);
  });

  it.skipIf(!available)('an order made while it is off is priced with the offers again when it is next changed, once', async () => {
    const id = await whileOff(async () => (await w.tree(basket(w))).root['id']);
    expect((await w.figures(id))['discount']).toBe('0.00');
    await w.create('market_order_lines', { order_id: id, ...sentLine(w, 'Greeting card', 1) });
    expect((await w.figures(id))['discount']).toBe('15.00');
    await w.create('market_order_codes', { order_id: id, typed: 'AUTUMN5' });
    expect((await w.figures(id))['discount']).toBe('20.00');
  });
});

/** The shop with a page for its guests. */
const publicMarket = (): Doc =>
  marketManifest({
    frontends: [{ side: 'staff', kind: 'none' }, { side: 'customer', kind: 'none' }],
    publicAccess: [
      { table: 'items', methods: ['GET'], select: ['id', 'name', 'price'] },
      { table: 'categories', methods: ['GET'], select: ['id', 'name'] },
      {
        table: 'orders',
        methods: ['POST'],
        select: ['id', 'subtotal', 'discount', 'net', 'tax', 'total'],
        writable: ['note'],
        children: {
          order_lines: { via: 'order_id', writable: ['item_id', 'category_id', 'unit_price', 'qty'], select: ['id', 'amount', 'discount'], min: 1, max: 20 },
          order_codes: { via: 'order_id', writable: ['typed'], select: ['typed'], max: 4 },
        },
        humanCheck: true,
        dryRun: true,
        expect: 'total',
      },
    ],
  });

describe.each(LEGS)('at the desk and at the shop\'s own door while the add-on is switched off — %s', (dialect, available) => {
  let w: SaveWorld;
  let served: Served;
  let g: ReturnType<typeof guest>;
  let cookie = '';
  const trusted = process.env['ADMINIUM_ADD_ON_DEV_TRUST'];
  const line = (item: Item, qty: number): Doc => ({ values: { item_id: w.items[item], category_id: w.categories[CATEGORY[item]], unit_price: PRICES[item], qty } });
  const cart = (codes: readonly string[] = []): Doc => ({ values: {}, children: { order_lines: [line('Mug, speckled', 2), line('Canvas tote, natural', 2)], ...(codes.length === 0 ? {} : { order_codes: codes.map((typed) => ({ values: { typed } })) }) } });
  const save = (body: Doc): Promise<Reply> => g.request('POST', '/records/market_orders', { payload: body, proof: 'write' }) as never;
  const quote = (body: Doc): Promise<Reply> => g.request('POST', '/records/market_orders/dry-run', { payload: body }) as never;
  const desk = (method: string, table: string, payload: Doc, id?: unknown): Promise<Reply> =>
    served.composed.app.inject({ method: method as 'POST', url: `/api/v1/data/${w.h.connectionId}/${encodeURIComponent(w.table(table).id)}${id === undefined ? '' : `/${String(id)}`}`, headers: { cookie }, payload: payload as never }) as never;

  beforeAll(async () => {
    if (!available) return;
    w = saveWorld(await priceWorld(dialect, { market: publicMarket() }));
    await seedOffers(w, { timeless: true });
    const [key] = (await publicKeysRepo(w.h.meta).listManagedBy(MARKET)).filter((one) => one.revokedAt === null);
    process.env['ADMINIUM_ADD_ON_DEV_TRUST'] = PRICE_KIT;
    served = await servePublic(w.h as never, key!.id, { ADMINIUM_DATA_DIR: w.h.dataDir });
    g = guest(served, w.h as never);
    // Somebody at the desk: the shop's own tables, and none of the add-on's.
    const role = await rolesRepo(w.h.meta).create({ slug: 'desk', name: 'Desk' } as never);
    for (const name of ['market_orders', 'market_order_lines', 'market_order_codes', 'market_payments', 'market_items', 'market_categories', 'market_customers']) {
      await permissionsRepo(w.h.meta).grant(role.id, 'table', `${w.h.connectionId}/${w.table(name).id}`, { read: true, create: true, update: true, delete: true, export: false, import: false } as never);
    }
    const user = await usersRepo(w.h.meta).create({ email: 'desk@market.example', name: 'Desk', passwordHash: await adminPasswordHash(), status: 'active' });
    await rolesRepo(w.h.meta).assignToUser(user.id, role.id);
    const login = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'desk@market.example', password: ADMIN_PASSWORD } });
    cookie = sessionCookie(login.headers['set-cookie']);
  }, 240_000);
  afterAll(async () => {
    if (trusted === undefined) delete process.env['ADMINIUM_ADD_ON_DEV_TRUST'];
    else process.env['ADMINIUM_ADD_ON_DEV_TRUST'] = trusted;
    await served?.close();
    if (available) await w.close();
  });

  it.skipIf(!available)('a guest buys at the plain price, and is told in a sentence that codes are switched off, whatever is typed', async () => {
    const before = await save(cart(['AUTUMN5']));
    expect(before.statusCode, before.body).toBe(201);
    const id = (before.json()['data'] as Doc)['id'];
    await switched(w, false);
    const quoted = await quote(cart());
    expect(quoted.statusCode, quoted.body).toBe(200);
    expect(Number((quoted.json()['data'] as Doc)['total'])).toBe(62.64);
    const bought = await save({ ...cart(), expect: { total: '62.64' } });
    expect(bought.statusCode, bought.body).toBe(201);
    for (const code of ['AUTUMN5', 'NO-SUCH-CODE']) {
      for (const send of [quote, save]) {
        const res = await send(cart([code]));
        expect(res.statusCode, res.body).toBe(400);
        expect(res.json()['error']).toMatchObject({ code: 'PUBLIC_WRITE_REFUSED', message: expect.stringContaining('switched off right now') as string, params: OFF });
      }
    }

    // At the desk, by somebody who is no admin: an order made and changed; the one from before paid with its code still on it.
    const made = await desk('POST', 'market_orders', { values: { note: 'by phone' } });
    expect(made.statusCode, made.body).toBe(201);
    const order = (made.json()['data'] as Doc)['id'];
    const added = await desk('POST', 'market_order_lines', { values: sentLine(w, 'Mug, speckled', 1, { order_id: order }) });
    expect(added.statusCode, added.body).toBe(201);
    const typed = await desk('POST', 'market_order_codes', { values: { order_id: order, typed: 'AUTUMN5' } });
    expect([typed.statusCode, (typed.json()['error'] as Doc)['code'], (typed.json()['error'] as Doc)['details']]).toMatchObject([409, 'POSTING_REFUSED', OFF]);
    const figures = await w.figures(id);
    expect(figures['discount']).toBe('20.00');
    for (const status of ['placed', 'paid']) {
      const moved = await desk('PATCH', 'market_orders', { values: { status } }, id);
      expect(moved.statusCode, moved.body).toBe(200);
    }
    expect(await w.figures(id)).toEqual(figures);
    await switched(w, true);
    const again = await save(cart(['AUTUMN5']));
    expect(again.statusCode, again.body).toBe(201);
  });
});
