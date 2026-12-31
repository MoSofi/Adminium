// SPDX-License-Identifier: MIT
/**
 * A CUSTOMER SAYS YES ON THE PUBLIC PAGE, AND THE PART IS ORDERED.
 *
 * A stranger's own save never makes a business order goods: asked by one,
 * `hold-item` leaves `wait` aside and refuses what is not there. What
 * Adminium does after that save is its own: a row the app's `issues` makes,
 * a row a rule makes, a row of the stranger's a rule moves on. Those wait,
 * and are ordered. Through the whole server: the app's public page, its jobs
 * and Inventory's own code.
 *
 * And the job hears what became of its part: waiting, ordered and for which
 * day, how much is here, set aside, let go by a manager.
 */
import { rolesRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ADMIN_PASSWORD, adminPasswordHash, sessionCookie } from '../../auth-helpers.js';
import { solveProof } from '../../../src/public-api/proof.js';
import { addOnHarness } from '../../app-add-ons.helpers.js';
import { LEGS } from '../../invoicing-install.helpers.js';
import { servePublic, type Served } from '../../public-lane.helpers.js';
import { builtAddOn, writing, type Installed, type Writing } from '../harness.js';
import { inDays, item, n, opening, place, pointOf } from './world.js';

const inventory = builtAddOn('inventory');
type Doc = Record<string, unknown>;
const pk = { ref: 'id', type: 'int', role: 'pk' };
const en = (text: string) => ({ 'en-US': text });

const partColumns = () => [
  pk,
  { ref: 'item', type: 'int', nullable: true, rules: { addOnLink: { addOn: 'inventory', table: 'items' } } },
  // Given by whoever makes the row: a quantity left to the database's default is not there yet when the rule reads it.
  { ref: 'qty', type: 'int' },
  { ref: 'job', type: 'text', maxLength: 40, nullable: true },
];
const posting = { id: 'part', into: { addOn: 'inventory', ledger: 'stock', action: 'hold-item' }, reserve: { on: { column: 'status', in: ['wanted'] } }, post: { on: { column: 'status', in: ['fitted'] } }, reverse: { on: { column: 'status', in: ['back'] } }, map: { item: 'item', quantity: 'qty', for: 'job', wait: { value: true } } };
/** What the job hears of its part. */
const HEARD = [
  { ref: 'part_state', type: 'enum', enum: ['waiting', 'ordered', 'held', 'fulfilled', 'released'], nullable: true },
  { ref: 'part_got', type: 'decimal', scale: 3, nullable: true },
  { ref: 'part_due', type: 'date', nullable: true },
  { ref: 'part_receipt', type: 'int', nullable: true },
];
const hearing = { ...posting, only: { column: 'item', set: true }, hears: { part_state: 'state', part_got: 'got', part_due: 'expected_on' }, receipt: 'part_receipt' };
const rule = (key: string, table: string, field: string, is: string, action: Doc) => ({
  key,
  name: en(key),
  enabled: true,
  trigger: { kind: 'record', event: 'created', table },
  graph: { version: 1, nodes: [{ id: 'when', kind: 'trigger', title: key }, { id: 'if', kind: 'condition', title: key, condition: { left: { field }, op: 'is', right: is } }, { id: 'do', kind: 'action', title: key, action }] },
});

function mending(): Doc {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'mending',
    name: 'Mending',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'd', fallback: 'd' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: '0.4.15' },
    addOns: { requires: [{ key: 'inventory', range: '>=1.0.0', reason: en('Keeps the parts.') }] },
    requiredSchema: {
      prefixed: true,
      tables: [
        // What a customer says on the public page.
        { ref: 'answers', columns: [pk, { ref: 'item', type: 'int', nullable: true }, { ref: 'qty', type: 'int', default: 1 }, { ref: 'job', type: 'text', maxLength: 40, nullable: true }, { ref: 'said', type: 'enum', enum: ['no', 'issue', 'rule'], default: 'no' }] },
        { ref: 'job_parts', columns: [...partColumns(), { ref: 'answer_id', type: 'fk', references: 'answers', nullable: true }, { ref: 'status', type: 'enum', enum: ['asked', 'wanted', 'fitted', 'back'], default: 'wanted' }, ...HEARD], postings: [hearing] },
        // A table the stranger writes into itself, with the very same rule.
        { ref: 'own_parts', columns: [...partColumns(), { ref: 'status', type: 'enum', enum: ['asked', 'wanted', 'fitted', 'back'], default: 'asked' }], postings: [posting] },
      ],
    },
    issues: [{ key: 'part', when: { table: 'answers', column: 'said', to: ['issue'] }, make: 'job_parts', link: 'answer_id', values: { item: { from: 'item' }, qty: { from: 'qty' }, job: { from: 'job' } } }],
    automations: [
      rule('yes-by-rule', 'answers', 'said', 'rule', { kind: 'record.create', table: 'job_parts', values: { item: '{{record.item}}', qty: '{{record.qty}}', job: '{{record.job}}' } }),
      rule('asked-is-wanted', 'own_parts', 'status', 'asked', { kind: 'record.update', values: { status: 'wanted' } }),
    ],
    pages: [{ ref: 'answers', template: 'page-crud', title: { key: 't', fallback: 'Answers' }, nav: { group: 'manage', icon: 'list', order: 1 }, bindings: { main: 'answers' } }],
    frontends: [
      { side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } },
      { side: 'customer', kind: 'spa', entry: 'index.html', routes: { home: '/' } },
    ],
    publicAccess: [
      { table: 'answers', methods: ['POST'], writable: ['item', 'job', 'said'], humanCheck: true, select: ['id'] },
      { table: 'own_parts', methods: ['POST'], writable: ['item', 'qty', 'job', 'status'], humanCheck: true, select: ['id'] },
    ],
  };
}

describe.each(LEGS)('parts asked for after a customer\'s yes — %s', (dialect, available) => {
  const run = available && inventory !== null;
  let w: Writing;
  let served: Served;
  let back: number;
  let supplier: number;
  let ip = 0;
  const trusted = process.env['ADMINIUM_ADD_ON_DEV_TRUST'];

  /** A save on the app's public page, as a stranger's browser sends it. */
  const stranger = async (ref: string, values: Doc) => {
    const address = `10.12.0.${String((ip += 1))}`;
    const asked = await served.composed.app.inject({ method: 'GET', url: '/api/v1/public/challenge?purpose=write', remoteAddress: address, headers: served.headers() });
    const c = (asked.json() as { data: { id: string; salt: string; difficulty: number } }).data;
    return served.composed.app.inject({ method: 'POST', url: `/api/v1/public/records/mending_${ref}`, remoteAddress: address, headers: served.headers(undefined, { 'x-adminium-proof': `${c.id}.${solveProof(c.salt, c.difficulty)}` }), payload: { values } });
  };
  /** Everything Adminium still has to do, waits included. */
  const jobs = async () => {
    for (let round = 0; round < 40; round += 1) {
      await w.h.meta.db.updateTable('adminium_jobs').set({ runAt: 0 } as never).where('status', '=', 'pending' as never).execute();
      if ((await served.composed.jobs.worker.runOnce()) === 0) return;
    }
  };
  /** A save by the stock manager, signed in, as the screens send it. */
  let cookie = '';
  const staff = async (method: 'POST' | 'PATCH', ref: string, values: Doc, id?: number) => {
    const res = await served.composed.app.inject({ method, url: `/api/v1/data/${w.h.connectionId}/${encodeURIComponent(w.target(ref).table.id)}${id === undefined ? '' : `/${String(id)}`}`, headers: { cookie }, payload: { values } });
    expect(res.statusCode, `${ref} ${JSON.stringify(values)}: ${res.body.slice(0, 400)}`).toBeLessThan(300);
    const body = res.json() as { data?: Doc; row?: Doc };
    return n((body.data ?? body.row ?? (body as Doc))['id']);
  };
  /** What a job's part says of itself. */
  const heard = async (job: string) => {
    await jobs();
    const [row] = await w.h.rows(`select * from mending_job_parts where job = '${job}'`);
    const due = row?.['part_due'] ?? null;
    return [row?.['part_state'] ?? null, row?.['part_got'] == null ? null : n(row['part_got']), due === null ? null : due instanceof Date ? inLocal(due) : String(due).slice(0, 10)];
  };
  const inLocal = (at: Date) => `${String(at.getFullYear())}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
  const part = async (name: string) => {
    const id = await item(w, name);
    await w.create('item_suppliers', { item_id: id, supplier_id: supplier, pack_size: 1, price: '12.00', rank: 'preferred' });
    return id;
  };
  const yes = (value: unknown) => value === true || Number(value) === 1;
  /** It waits as staff's own would, and stands on a draft for the supplier with the job's number. */
  const ordered = async (of: number, job: string) => {
    const [hold, ...more] = await w.rowsOf('reservations', `item_id = ${String(of)}`);
    expect(more).toEqual([]);
    expect([hold?.['state'], yes(hold?.['waits']), hold?.['for_label'], n(hold?.['wanted'])]).toEqual(['waiting', true, job, 1]);
    expect((await w.rowsOf('po_lines', `item_id = ${String(of)}`)).map((row) => [n(row['packs']), row['waiting_for']])).toEqual([[1, job]]);
  };

  beforeAll(async () => {
    if (!run) return;
    process.env['ADMINIUM_ADD_ON_DEV_TRUST'] = 'inventory';
    const h = await addOnHarness(dialect, { unbuiltWords: {} });
    await h.stageAddOn(inventory.manifest, { bundled: true, files: inventory.files });
    await h.stageApp(mending());
    const installed = await h.install('mending', '0.1.0', { addOns: [{ key: 'inventory', version: inventory.version }], publicAccess: true });
    expect(installed.statusCode, installed.body).toBe(200);
    const real = (ref: string) => `inventory_${ref}`;
    const as: Installed = { h, addOn: inventory, reply: installed.json() as Doc, real, rowsOf: (ref, where) => h.rows(`select * from ${real(ref)}${where === undefined ? '' : ` where ${where}`}`), hosts: [] };
    w = await writing(as);
    back = await place(w, 'Back room');
    await w.update('settings', n((await w.rowsOf('settings'))[0]?.['id']), { default_place_id: back });
    supplier = n((await w.create('suppliers', { name: 'Northgate Wholesale', lead_days: 3 })).row['id']);
    served = await servePublic(h as never, (installed.json() as { publicAccess: { keyId: string } }).publicAccess.keyId, { ADMINIUM_DATA_DIR: h.dataDir });
    const roles = rolesRepo(h.meta);
    const max = await usersRepo(h.meta).create({ email: 'max@stock.dev', name: 'Max', passwordHash: await adminPasswordHash() });
    await roles.assignToUser(max.id, (await roles.findBySlug('inventory-manager'))!.id);
    const login = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: '10.4.0.9', payload: { email: 'max@stock.dev', password: ADMIN_PASSWORD } });
    cookie = sessionCookie(login.headers['set-cookie']);
  }, 300_000);
  afterAll(async () => {
    if (!run) return;
    await served?.close();
    await w?.h.close();
    if (trusted === undefined) delete process.env['ADMINIUM_ADD_ON_DEV_TRUST'];
    else process.env['ADMINIUM_ADD_ON_DEV_TRUST'] = trusted;
  });

  it.skipIf(!run)('the stranger\'s own save waits for nothing: refused, no row, nothing to order', async () => {
    const pump = await part('Pump');
    const res = await stranger('own_parts', { item: pump, qty: 1, job: 'J-1', status: 'wanted' });
    // A stranger is told no more than that it was refused, unless the app's page words it.
    expect(res.statusCode, res.body).toBeGreaterThanOrEqual(400);
    // The same row with nothing asked of the shelf is taken: it is the part that was refused.
    expect((await stranger('own_parts', { item: pump, qty: 1, job: 'J-1', status: 'back' })).statusCode).toBe(201);
    await jobs();
    expect(await w.rowsOf('reservations', `item_id = ${String(pump)}`)).toEqual([]);
    expect(await w.rowsOf('po_lines', `item_id = ${String(pump)}`)).toEqual([]);
    expect(await w.h.rows("select id from mending_own_parts where status = 'wanted'")).toEqual([]);
  }, 120_000);

  it.skipIf(!run)('a row Adminium issues after the yes waits and is ordered', async () => {
    const motor = await part('Motor');
    const res = await stranger('answers', { item: motor, job: 'J-2', said: 'issue' });
    expect(res.statusCode, res.body).toBe(201);
    await jobs();
    await ordered(motor, 'J-2');
  }, 120_000);

  it.skipIf(!run)('a row a rule makes after the yes waits and is ordered', async () => {
    const screen = await part('Screen');
    const res = await stranger('answers', { item: screen, job: 'J-3', said: 'rule' });
    expect(res.statusCode, res.body).toBe(201);
    await jobs();
    await ordered(screen, 'J-3');
  }, 120_000);

  it.skipIf(!run)('the stranger\'s own row, moved on by a rule, waits and is ordered', async () => {
    const lamp = await part('Lamp');
    const res = await stranger('own_parts', { item: lamp, qty: 1, job: 'J-4', status: 'asked' });
    expect(res.statusCode, res.body).toBe(201);
    expect(await w.rowsOf('reservations', `item_id = ${String(lamp)}`)).toEqual([]);
    await jobs();
    await ordered(lamp, 'J-4');
    expect(n((await pointOf(w, lamp, back))['waiting'])).toBe(1);
  }, 120_000);

  it.skipIf(!run)('the job hears: waiting, ordered and for which day, a part of it here, all of it here', async () => {
    const fan = await part('Fan');
    expect((await stranger('answers', { item: fan, job: 'J-5', said: 'issue' })).statusCode).toBe(201);
    expect(await heard('J-5')).toEqual(['waiting', 0, null]);
    const [line] = await w.rowsOf('po_lines', `item_id = ${String(fan)}`);
    const order = n(line?.['po_id']);
    await staff('PATCH', 'purchase_orders', { status: 'sent', sent_how: 'none' }, order);
    expect(await heard('J-5')).toEqual(['ordered', 0, inDays(3)]);
    // The supplier says no: the job waits again, for no day.
    await staff('PATCH', 'purchase_orders', { status: 'cancelled' }, order);
    expect(await heard('J-5')).toEqual(['waiting', 0, null]);
    const receipt = await staff('POST', 'receipts', { place_id: back });
    const came = await staff('POST', 'receipt_lines', { receipt_id: receipt, item_id: fan, qty_typed: 1, unit_cost: 2 });
    await staff('PATCH', 'receipts', { status: 'posting' }, receipt);
    await staff('PATCH', 'receipt_lines', { status: 'posted' }, came);
    await staff('PATCH', 'receipts', { status: 'posted' }, receipt);
    expect(await heard('J-5')).toEqual(['held', 1, null]);
  }, 180_000);

  it.skipIf(!run)('a manager lets it go: the job hears that, and the next in line hears that it has the part', async () => {
    const lens = await part('Lens');
    await opening(w, back, [{ item_id: lens, qty_typed: 1, unit_cost: 2 }]);
    for (const job of ['J-6', 'J-7']) expect((await stranger('answers', { item: lens, job, said: 'issue' })).statusCode).toBe(201);
    const states = async () => [await heard('J-6'), await heard('J-7')].map((one) => one[0]);
    const first = await states();
    expect([...first].sort()).toEqual(['held', 'waiting']);
    const [held] = await w.rowsOf('reservations', `item_id = ${String(lens)} and state = 'held'`);
    await staff('PATCH', 'reservations', { state: 'released' }, n(held?.['id']));
    expect(await states()).toEqual(first.map((state) => (state === 'held' ? 'released' : 'held')));
    expect(n((await pointOf(w, lens, back))['to_order'])).toBe(0);
  }, 180_000);

  it.skipIf(!run)('a part that is no item of Inventory\'s is the app\'s own affair: nothing is asked, nothing is heard', async () => {
    expect((await stranger('answers', { job: 'J-8', said: 'issue' })).statusCode).toBe(201);
    expect(await heard('J-8')).toEqual([null, null, null]);
    expect(await w.h.rows("select id from mending_job_parts where job = 'J-8'")).toHaveLength(1);
  }, 120_000);
});
