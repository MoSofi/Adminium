// SPDX-License-Identifier: MIT
/** Orders of any size by every way in: what nobody could judge is refused, what was taken can be given back, and nobody holds others up. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DECIDER_OUTSIDE_MAX } from '../../../src/add-ons/decide.js';
import type { WriteContext } from '../../../src/crud/write-context.js';
import { LEGS } from '../../invoicing-install.helpers.js';
import { BUYER, DESK, builtAddOn, installBuilt, writing, type Writing } from '../harness.js';
import { item, n, opening, place } from './world.js';

const inventory = builtAddOn('inventory');
const LINES = 'order_id INT NOT NULL, product_id INT NOT NULL, qty INT NOT NULL';
const line = (orders: string) => `${LINES}, FOREIGN KEY (order_id) REFERENCES ${orders}(id), FOREIGN KEY (product_id) REFERENCES shop_products(id)`;
const rule = (id: string, action: string, more: Record<string, unknown>) => ({ id, into: { addOn: 'inventory', ledger: 'stock', action }, via: 'order_id', map: { what: 'product_id', quantity: 'qty' }, ...more });
const at = (...status: string[]) => ({ on: { column: 'status', in: status } });
const HOSTS = {
  shop_products: { columns: 'name VARCHAR(80) NOT NULL', postings: [] },
  shop_orders: { columns: "status VARCHAR(20) NOT NULL DEFAULT 'basket'", postings: [] },
  shop_lines: { columns: line('shop_orders'), postings: [rule('stock', 'hold', { reserve: at('paying'), post: at('packed'), reverse: at('cancelled') })] },
  // As a menu's dishes and what is added to them: two rules of one order.
  shop_extras: { columns: line('shop_orders'), postings: [rule('extra', 'hold', { reserve: at('paying'), post: at('packed'), reverse: at('cancelled') })] },
  // An app that takes its stock only once an order is paid.
  late_orders: { columns: "status VARCHAR(20) NOT NULL DEFAULT 'new'", postings: [] },
  late_lines: { columns: line('late_orders'), postings: [rule('late', 'use', { post: at('paid'), reverse: at('cancelled') })] },
};
const by = (origin: string, kind = 'system'): WriteContext => ({ origin, hops: 0, actor: { kind, id: null, label: kind }, request: null }) as unknown as WriteContext;
const WAYS: [string, WriteContext][] = [['guest', BUYER], ['payment', by('payment')], ['automation', by('automation')], ['api key', { origin: 'dashboard', hops: 0, actor: { kind: 'api-key', id: 'key_1', label: 'Website' }, request: null } as WriteContext], ['import', by('import', 'user')]];
const FOODS = 160;

/** What is handed to an add-on's code, call by call. */
const handed: number[] = [];
const stringify = JSON.stringify;
JSON.stringify = ((value: unknown, ...rest: []) => {
  const text = stringify(value, ...rest);
  if (typeof value === 'object' && value !== null && (value as { contract?: string }).contract === 'posting-rows@1') handed.push(text.length);
  return text;
}) as typeof JSON.stringify;

describe.each(LEGS)('orders of any size, by every way in — %s', (dialect, available) => {
  const run = available && inventory !== null;
  let w: Writing;
  let shelf: number;
  const food: number[] = [];
  const p: Record<string, number> = {};
  const product = async (name: string) => {
    await w.h.rows(`INSERT INTO shop_products (name) VALUES ('${name}')`);
    return (p[name] = n((await w.h.rows(`select id from shop_products where name = '${name}'`))[0]!['id']));
  };
  const link = async (name: string, more: Record<string, unknown>) => w.create('links', { source_table: w.storedName('shop_products'), source_row: String(await product(name)), qty: 1, ...more });
  const kit = async (name: string, items: number[]) => {
    const id = n((await w.create('kits', { name })).row['id']);
    for (const one of items) await w.create('kit_lines', { kit_id: id, item_id: one, qty: 1 });
    await link(name, { kind: 'kit', kit_id: id });
  };
  const said = async (work: Promise<{ posted: { state: string }[] }>): Promise<string> => work.then((saved) => `saved ${saved.posted.map((one) => one.state).join()}`, (error: { code?: string; message?: string; details?: { reason?: string } }) => `refused ${String(error.details?.reason ?? error.code ?? error.message)}`);
  const order = async (table: 'shop' | 'late', lines: string[], extras: string[] = []): Promise<number> => {
    const id = n((await w.create(`${table}_orders`, {})).row['id']);
    const values = (of: string[]) => of.map((name) => `(${String(id)}, ${String(p[name])}, 1)`).join(', ');
    await w.h.rows(`INSERT INTO ${table}_lines (order_id, product_id, qty) VALUES ${values(lines)}`);
    if (extras.length > 0) await w.h.rows(`INSERT INTO shop_extras (order_id, product_id, qty) VALUES ${values(extras)}`);
    return id;
  };
  const deliver = async (batch: string) => opening(w, shelf, food.map((one) => ({ item_id: one, qty_typed: 500, unit_cost: 1, batch_code: `${batch}${String(one)}` })));

  beforeAll(async () => {
    if (!run) return;
    w = await writing(await installBuilt(dialect, inventory, {}, HOSTS));
    shelf = await place(w, 'Shelf');
    const things: number[] = [];
    for (let i = 0; i < 13; i += 1) things.push(await item(w, `Thing ${String(i)}`));
    await kit('box', things);
    await link('tote', { kind: 'item', item_id: await item(w, 'Tote') });
    await link('strict', { kind: 'item', item_id: await item(w, 'Strict', { when_out: 'stop' }) });
    for (let i = 0; i < FOODS; i += 1) food.push(await item(w, `Food ${String(i)}`, { tracks_batches: true }));
    await deliver('A');
    await deliver('B');
    for (let i = 0; i < 40; i += 1) await kit(`dish${String(i)}`, Array.from({ length: 20 }, (_, k) => food[(i * 7 + k) % FOODS]!));
    for (let i = 0; i < 20; i += 1) await link(`extra${String(i)}`, { kind: 'item', item_id: food[i * 8]! });
  }, 900_000);
  afterAll(async () => {
    if (run) await w.h.close();
  }, 60_000);

  it.skipIf(!run)('one sold-out box, then forty lines of it, by every way in', async () => {
    const out: string[] = [];
    for (const [name, context] of WAYS) {
      const answers: string[] = [];
      for (const [table, to] of [['shop', 'paying'], ['late', 'paid']] as const) {
        for (const lines of [1, 40]) {
          const id = await order(table, Array.from({ length: lines }, () => 'box'));
          answers.push(`${table} x${String(lines)}: ${await said(w.update(`${table}_orders`, id, { status: to }, context))}`);
        }
      }
      out.push(`${name}: ${answers.join('; ')}`);
    }
    expect(out[0]).not.toContain('saved');
  }, 240_000);

  it.skipIf(!run)("the owner's settings say that staff may not hold what is not there either: one box and forty of it, by every way in", async () => {
    const settings = n((await w.rowsOf('settings'))[0]!['id']);
    await w.update('settings', settings, { when_out_staff: 'stop' });
    const out: string[] = [];
    for (const [name, context] of [...WAYS, ['staff', DESK] as [string, WriteContext]]) {
      const answers: string[] = [];
      for (const lines of [1, 40]) answers.push(`x${String(lines)}: ${await said(w.update('shop_orders', await order('shop', Array.from({ length: lines }, () => 'box')), { status: 'paying' }, context))}`);
      out.push(`${name} ${answers.join(', ')}`);
    }
    await w.update('settings', settings, { when_out_staff: 'allow' });
    // Forty of it are no way round what one of it is refused for, whoever saves.
    expect(out.filter((one) => !one.includes('x1: refused') || !one.includes('x40: refused'))).toEqual([]);
  }, 240_000);

  it.skipIf(!run)('while the add-on is away: what a guest and staff get', async () => {
    const away = w.answering(null).writes;
    const out: string[] = [];
    for (const [name, context] of [WAYS[0]!, ['staff', DESK] as const]) {
      for (const thing of ['tote', 'strict']) {
        const id = await order('shop', [thing]);
        let state = '';
        await away.update({ target: w.target('shop_orders'), pk: { id }, values: { status: 'paying' }, context, announce: async (outcome) => void (state = (outcome.postings ?? []).map((one) => one.state).join()) }).then(() => out.push(`${name} ${thing}: saved ${state}`), (error: { details?: { reason?: string } }) => out.push(`${name} ${thing}: refused ${String(error.details?.reason)}`));
      }
    }
    expect(out[1]).toContain('refused');
  }, 60_000);

  it.skipIf(!run)('a menu order: what it hands over, taken and cancelled by its guest, with more and more deliveries', async () => {
    const failed: string[] = [];
    let largest = 0;
    for (let deliveries = 2; deliveries <= 5; deliveries += 1) {
      if (deliveries > 2) await deliver(String.fromCharCode(64 + deliveries));
      for (const dishes of [10, 20, 40]) {
        const lines = Array.from({ length: dishes }, (_, k) => `dish${String(k)}`);
        const extras = Array.from({ length: Math.min(dishes, 20) }, (_, k) => `extra${String(k)}`);
        for (const [name, context] of [['staff', DESK], ['guest', BUYER]] as const) {
          const about = `${name}, ${String(dishes)} dishes, ${String(deliveries)} deliveries`;
          const id = await order('shop', lines, extras);
          handed.length = 0;
          const taken = await said(w.update('shop_orders', id, { status: 'paying' }, context));
          const bytes = handed.reduce((sum, one) => sum + one, 0);
          if (dishes <= 20) largest = Math.max(largest, bytes);
          // Twenty dishes are always answered: neither too much to hand over nor, on a slow computer, too much to work out in time.
          if (dishes <= 20 && taken !== 'saved planned,planned') failed.push(`${about}: ${taken}`);
          // What was taken can be given back, whatever became of it.
          if (taken.startsWith('saved') && !(await said(w.update('shop_orders', id, { status: 'cancelled' }, context))).startsWith('saved')) failed.push(`${about}: taken, cannot be cancelled`);
        }
      }
    }
    expect(failed).toEqual([]);
    // The largest of these fits with room to spare: were the limit near it, one more delivery would refuse the next guest.
    expect(largest).toBeGreaterThan(300 * 1024);
    expect(largest).toBeLessThan(DECIDER_OUTSIDE_MAX * 0.75);
  }, 900_000);

  it.skipIf(!run)('eight guests at once with large orders: staff go on being answered', async () => {
    const lines = Array.from({ length: 20 }, (_, k) => `dish${String(k)}`);
    const orders: number[] = [];
    for (let i = 0; i < 8; i += 1) orders.push(await order('shop', lines));
    const mine = await order('shop', ['extra1']);
    const guests = orders.map((id) => said(w.update('shop_orders', id, { status: 'paying' }, BUYER)));
    const staff = said(w.update('shop_orders', mine, { status: 'paying' }, DESK));
    // They want the same goods, so they are worked out one after another. On a slow computer the last ones wait for longer than a save waits, and are told to try again.
    const told = await Promise.all(guests);
    for (const one of told) expect(one).toMatch(/^saved planned|too-much|planner-failed|^refused CAPACITY_BUSY/);
    expect(await staff).toMatch(/^saved planned/);
    // Told so, nothing of theirs was taken: the same order goes through once it is quiet.
    for (const [i, one] of told.entries()) if (one.startsWith('refused CAPACITY_BUSY')) expect(await said(w.update('shop_orders', orders[i], { status: 'paying' }, BUYER))).toMatch(/^saved planned/);
  }, 240_000);

  it.skipIf(!run)('three large orders of guests, taken by their payments or by an automation: the next ones are still judged', async () => {
    const out: string[] = [];
    for (const [name, context] of [WAYS[1]!, WAYS[2]!]) {
      const large: string[] = [];
      for (let i = 0; i < 3; i += 1) large.push(await said(w.update('late_orders', await order('late', Array.from({ length: 40 }, (_, k) => `dish${String(k)}`)), { status: 'paid' }, context)));
      const guest = await said(w.update('late_orders', await order('late', ['extra2']), { status: 'paid' }, BUYER));
      const strict = await said(w.update('late_orders', await order('late', ['strict']), { status: 'paid' }, DESK));
      out.push(`${name}: ${large.join(', ')}; then a guest's one thing in stock: ${guest}; staff, sold out and strict: ${strict}`);
    }
    expect(out.every((one) => one.includes('in stock: saved planned'))).toBe(true);
  }, 240_000);

  // Last, for the names stay: what the owner writes may not bring an order to the limit either. A name stands in most rows that are read.
  it.skipIf(!run)('a menu order whose ingredients have the longest names there can be is answered', async () => {
    for (const [k, id] of food.entries()) await w.update('items', id, { name: `Food ${String(k)} `.padEnd(160, 'n') });
    const id = await order('shop', Array.from({ length: 20 }, (_, k) => `dish${String(k)}`), Array.from({ length: 20 }, (_, k) => `extra${String(k)}`));
    handed.length = 0;
    expect(await said(w.update('shop_orders', id, { status: 'paying' }, BUYER))).toBe('saved planned,planned');
    // Large on purpose: less than this and the names were not in it. (It was 600 KiB while whole rows were read, not the columns that are used.)
    expect(handed.reduce((sum, one) => sum + one, 0)).toBeGreaterThan(400 * 1024);
  }, 300_000);
});
