// SPDX-License-Identifier: MIT
/**
 * AN ADD-ON'S TABLE ONLY A ROLE NAMING IT REACHES (`access: 'named'`).
 *
 * Deliveries runs here with every table open to a role on every table. Its
 * next version closes three of them. Nobody loses one without the owner being
 * told: the check lists each table with the roles in use that lose it, and
 * the update waits for the word that this was seen. Then no way leads to such
 * a table by a role on every table, and no such role lifts another's limit:
 * lists, one row, search, an export, the activity log, the assistant.
 *
 *   Mara  plans her team's runs and stops, and is an Admin besides
 *   Omar  drives (his own stops), and is a Viewer besides
 *   Lena  is the office: the add-on's own role, which names every table
 */
import { overridesRepo, rolesRepo } from '@adminium/meta';
import { WORD_FLOORS } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('../src/version.js', async (load) => ({ ...(await load<typeof import('../src/version.js')>()), APP_VERSION: '0.4.17' }));

import { ADD_ON, deliveriesManifest, rowsWorld, shop, type Person, type RowsWorld } from './add-on-rows.helpers.js';
import { LEGS } from './invoicing-install.helpers.js';

type Doc = Record<string, unknown>;
type Closed = { addOn: string; table: string; name: string; roles: { name: string; actions: string[]; people: number; keys: number }[] };

const NAMED = { access: 'named' } as const;
const next = (version: string, tables: readonly string[]): Doc => {
  const doc = deliveriesManifest({}, { version, compatibility: { minAdminiumVersion: WORD_FLOORS['addOn.access'] } }) as Doc & { requiredSchema: { tables: Doc[] } };
  return { ...doc, requiredSchema: { ...doc.requiredSchema, tables: doc.requiredSchema.tables.map((table) => (tables.includes(String(table['ref'])) ? { ...table, ...NAMED } : table)) } };
};
const CLOSES = ['people', 'shifts', 'stops'];

describe.each(LEGS)('an add-on\'s tables only named roles read — %s', (dialect, available) => {
  let w: RowsWorld;
  const json = <T = Doc>(res: { body: string }): T => JSON.parse(res.body) as T;
  const ids = (res: { statusCode: number; body: string }): number[] => {
    expect(res.statusCode, res.body).toBe(200);
    return json<{ data: Doc[] }>(res).data.map((row) => Number(row['id'])).sort((a, b) => a - b);
  };
  const post = (url: string, payload: unknown) => w.h.inject({ method: 'POST', url, payload });
  const running = async (): Promise<string> => ((await w.h.inject({ method: 'GET', url: '/add-ons' })).json().addOns as { key: string; version: string }[]).find((one) => one.key === ADD_ON)!.version;
  const marks = async (): Promise<string[]> => (await overridesRepo(w.h.meta).listForConnection(w.h.connectionId, { status: 'active' })).filter((rule) => rule.op === 'table.access').map((rule) => rule.tableName.replace(/^.*deliveries_/, '')).sort();
  const give = async (who: Person, slug: string) => rolesRepo(w.h.meta).assignToUser(w.people[who], (await rolesRepo(w.h.meta).findBySlug(slug))!.id);

  beforeAll(async () => {
    if (!available) return;
    w = await rowsWorld(dialect);
    await give('mara', 'admin');
    await give('omar', 'viewer');
  }, 240_000);
  afterAll(async () => {
    if (available) await w?.close();
  });

  it.skipIf(!available)('until then a role on every table reads them', async () => {
    expect(ids(await w.data('mara', 'GET', 'shifts'))).toEqual([1, 2, 3, 4, 5]);
    expect(ids(await w.data('omar', 'GET', 'stops'))).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it.skipIf(!available)('the check says who loses what, and the update waits until that was seen', async () => {
    await w.h.stageAddOn(next('1.1.0', CLOSES));
    const plan = await post(`/add-ons/${ADD_ON}/update/plan`, {});
    expect(plan.statusCode, plan.body).toBe(200);
    const closed = plan.json().tablesClosed as Closed[];
    expect(closed.map((entry) => entry.table).sort()).toEqual(CLOSES);
    const stops = closed.find((entry) => entry.table === 'stops')!;
    expect(stops).toMatchObject({ addOn: ADD_ON, addOnName: 'Deliveries', name: 'deliveries_stops' });
    // Editor is held by nobody; the add-on's and the shop's own roles name the table.
    expect(stops.roles.map((role) => [role.name, role.people, role.keys]).sort()).toEqual([['Admin', 1, 0], ['Viewer', 1, 0]]);
    expect(stops.roles.find((role) => role.name === 'Viewer')!.actions).toContain('read');
    expect(stops.roles.find((role) => role.name === 'Viewer')!.actions).not.toContain('update');
    expect(stops.roles.find((role) => role.name === 'Admin')!.actions).toEqual(expect.arrayContaining(['read', 'update', 'delete']));

    // Unasked, or with the yes to some other list.
    for (const [door, body] of [['update', {}], ['upgrade', {}], ['update', { tablesClosed: 'another-list' }]] as const) {
      const refused = await post(`/add-ons/${ADD_ON}/${door}`, body);
      expect(refused.statusCode, `${door} ${refused.body}`).toBe(422);
      expect(refused.json().error.details).toMatchObject({ reason: 'TABLES_CLOSED' });
      expect((refused.json().error.details.tablesClosed as Closed[]).map((entry) => entry.table).sort()).toEqual(CLOSES);
      expect(refused.json().error.message).toMatch(/"deliveries_stops" \((Admin, Viewer|Viewer, Admin)\)/);
    }
    expect(await running()).toBe('1.0.0');
    expect(await marks()).toEqual([]);
    expect(ids(await w.data('omar', 'GET', 'stops'))).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it.skipIf(!available)('an app\'s update that brings the version along asks the same', async () => {
    await w.h.stageApp(shop({ version: '1.1.0', addOns: { requires: [{ key: ADD_ON, range: '^1.1.0', reason: { 'en-US': 'Brings orders to the door.' } }] } }));
    const plan = await post('/apps/plan', { key: 'shop', version: '1.1.0', connectionId: w.h.connectionId });
    expect(plan.statusCode, plan.body).toBe(200);
    expect((plan.json().plan.tablesClosed as Closed[]).map((entry) => entry.table).sort()).toEqual(CLOSES);
    const refused = await post('/apps/shop/update', { addOns: [{ key: ADD_ON, version: '1.1.0', update: true }] });
    expect(refused.statusCode, refused.body).toBe(422);
    expect(refused.json().error.details).toMatchObject({ reason: 'TABLES_CLOSED' });
    expect(await running()).toBe('1.0.0');

    const done = await post('/apps/shop/update', { addOns: [{ key: ADD_ON, version: '1.1.0', update: true }], tablesClosed: plan.json().plan.tablesClosedMark });
    expect(done.statusCode, done.body).toBe(200);
    expect(await running()).toBe('1.1.0');
    expect(await marks()).toEqual(CLOSES);
  });

  it.skipIf(!available)('no role on every table reads one, nor lifts the limit of a role that names it', async () => {
    for (const path of ['shifts', 'shifts/1', 'people', 'people/1/history']) expect((await w.data('mara', 'GET', path)).statusCode, path).toBe(403);
    expect((await w.data('mara', 'PATCH', 'shifts/1', { values: { state: 'open' } })).statusCode).toBe(403);
    // Her team's stops, by the planner's role; his own, by the driver's.
    expect(ids(await w.data('mara', 'GET', 'stops'))).toEqual([1, 2]);
    expect(ids(await w.data('omar', 'GET', 'stops'))).toEqual([3]);
    // What the version left open is as it was; who names the table, and the owner, read on.
    expect(ids(await w.data('mara', 'GET', 'proofs'))).toEqual([1, 2, 3, 4, 5, 6]);
    expect(ids(await w.data('lena', 'GET', 'shifts'))).toEqual([1, 2, 3, 4, 5]);
    expect(ids(await w.data('owner', 'GET', 'shifts'))).toEqual([1, 2, 3, 4, 5]);
  });

  it.skipIf(!available)('nor by search, an export, a dashboard card or the activity log', async () => {
    const found = async (who: Person, q: string) => (await w.call(who, 'GET', `search?q=${q}&types=record&limit=10`)).body;
    expect(await found('lena', 'Stop')).toContain('Stop 6');
    expect(await found('mara', 'Stop')).not.toContain('Stop 6');
    expect(await found('omar', 'Stop')).not.toContain('Stop 6');

    const file = async (who: Person, ref: string) => (await w.call(who, 'POST', 'exports', { connectionId: w.h.connectionId, source: { kind: 'table', table: await w.id(ref) }, format: 'csv' })).statusCode;
    expect(await file('mara', 'shifts')).toBe(403);
    expect(await file('mara', 'proofs')).toBe(202);

    const card = async (who: Person) =>
      w.call(who, 'POST', 'widget-data/query', { descriptor: { connectionId: w.h.connectionId, source: { name: 'deliveries_shifts', ...(dialect === 'postgres' ? { schema: 'public' } : {}) }, shape: 'record-list', select: ['id', 'state'] } });
    expect((await card('mara')).statusCode).toBe(403);
    expect((await card('lena')).statusCode).toBe(200);

    expect((await w.data('lena', 'PATCH', 'shifts/1', { values: { state: 'open' } })).statusCode).toBe(200);
    const log = async (who: Person | 'owner') => (await w.call(who, 'GET', 'audit?category=data&limit=100')).body;
    expect(await log('owner')).toContain('deliveries_shifts');
    expect(await log('mara')).not.toContain('deliveries_shifts');
  });

  it.skipIf(!available)('the assistant neither lists nor reads one for them', async () => {
    const { readRowsTool } = await import('../src/assistant/tools/rows.js');
    const { permissionSetAllows, resolvePermissionSet } = await import('../src/rbac/resolver.js');
    const read = async (who: Person): Promise<string> => {
      const set = await resolvePermissionSet(w.h.meta, { kind: 'user', id: w.people[who], label: who });
      const deps = {
        meta: w.h.meta, manager: w.h.manager, userId: w.people[who], rowData: true, locale: 'en_US', t: (key: string) => key, context: 'general', host: 'dashboard',
        can: async (permission: string) => permissionSetAllows(set, permission),
        canReadTable: async (connectionId: string) => async (tableId: string) => permissionSetAllows(set, `table:${connectionId}:${tableId}:read`),
      } as never;
      const table = await w.id('people');
      return readRowsTool.run({ connectionId: w.h.connectionId, table, columns: ['id', 'name'] }, deps).then((answer) => JSON.stringify(answer), (error: unknown) => String(error));
    };
    expect(await read('lena')).toContain('pat');
    expect(await read('mara')).not.toContain('pat');
  });

  it.skipIf(!available)('a later version closes nothing twice: it asks about the one table it adds, and of nobody when none is held', async () => {
    await w.h.stageAddOn(next('1.2.0', CLOSES));
    const same = await post(`/add-ons/${ADD_ON}/update/plan`, {});
    expect(same.statusCode, same.body).toBe(200);
    expect(same.json()).not.toHaveProperty('tablesClosed');
    const moved = await post(`/add-ons/${ADD_ON}/update`, {});
    expect(moved.statusCode, moved.body).toBe(200);
    expect(await marks()).toEqual(CLOSES);

    await w.h.stageAddOn(next('1.3.0', [...CLOSES, 'proofs']));
    const more = await post(`/add-ons/${ADD_ON}/update/plan`, {});
    expect((more.json().tablesClosed as Closed[]).map((entry) => entry.table)).toEqual(['proofs']);
    for (const [who, slug] of [['mara', 'admin'], ['omar', 'viewer']] as const) await rolesRepo(w.h.meta).removeFromUser(w.people[who], (await rolesRepo(w.h.meta).findBySlug(slug))!.id);
    expect((await post(`/add-ons/${ADD_ON}/update/plan`, {})).json()).not.toHaveProperty('tablesClosed');
    const done = await post(`/add-ons/${ADD_ON}/update`, {});
    expect(done.statusCode, done.body).toBe(200);
    expect(await marks()).toEqual(['people', 'proofs', 'shifts', 'stops']);
  });

  it.skipIf(!available)('a yes is for the list it was given for: a newer version, or a role given since, is asked about anew', async () => {
    const seen = async () => (await post(`/add-ons/${ADD_ON}/update/plan`, {})).json() as { tablesClosed?: Closed[]; tablesClosedMark?: string };
    await give('mara', 'admin');
    await w.h.stageAddOn(next('1.4.0', [...CLOSES, 'proofs', 'tips']));
    const first = await seen();
    expect(first.tablesClosed!.map((entry) => entry.table)).toEqual(['tips']);
    // While the owner reads it, a newer version arrives that closes another table, and somebody is made a Viewer.
    await w.h.stageAddOn(next('1.5.0', [...CLOSES, 'proofs', 'runs', 'tips']));
    const newer = await post(`/add-ons/${ADD_ON}/update`, { tablesClosed: first.tablesClosedMark });
    expect(newer.statusCode, newer.body).toBe(422);
    expect((newer.json().error.details.tablesClosed as Closed[]).map((entry) => entry.table).sort()).toEqual(['runs', 'tips']);
    const second = await seen();
    expect(newer.json().error.details.tablesClosedMark).toBe(second.tablesClosedMark);
    await give('omar', 'viewer');
    expect((await post(`/add-ons/${ADD_ON}/update`, { tablesClosed: second.tablesClosedMark })).statusCode).toBe(422);
    expect(await marks()).toEqual(['people', 'proofs', 'shifts', 'stops']);
    const done = await post(`/add-ons/${ADD_ON}/update`, { tablesClosed: (await seen()).tablesClosedMark });
    expect(done.statusCode, done.body).toBe(200);
    expect(await marks()).toEqual(['people', 'proofs', 'runs', 'shifts', 'stops', 'tips']);
  });

  it.skipIf(!available)('a version that drops the word opens the table only once that was seen; what the owner closed stays closed', async () => {
    await w.h.stageAddOn(next('1.6.0', ['people', 'proofs', 'runs', 'stops']));
    const plan = (await post(`/add-ons/${ADD_ON}/update/plan`, {})).json() as { tablesClosed: (Closed & { opens?: true })[]; tablesClosedMark: string };
    expect(plan.tablesClosed.map((entry) => [entry.table, entry.opens]).sort()).toEqual([['shifts', true], ['tips', true]]);
    expect(plan.tablesClosed[0]!.roles.map((role) => role.name).sort()).toEqual(['Admin', 'Viewer']);
    const refused = await post(`/add-ons/${ADD_ON}/update`, {});
    expect(refused.statusCode, refused.body).toBe(422);
    expect(refused.json().error.message).toMatch(/opens these to every role on all tables: "deliveries_/);
    expect((await w.data('mara', 'GET', 'shifts')).statusCode).toBe(403);
    // The owner closes one of them: it is no longer the version's to open.
    const rule = (await overridesRepo(w.h.meta).listForConnection(w.h.connectionId, { status: 'active' })).find((one) => one.op === 'table.access' && one.tableName.endsWith('deliveries_tips'))!;
    await overridesRepo(w.h.meta).delete(rule.id);
    await overridesRepo(w.h.meta).create({ connectionId: w.h.connectionId, op: 'table.access', tableName: rule.tableName, columnName: null, value: rule.value, origin: 'user' } as never);
    const own = (await post(`/add-ons/${ADD_ON}/update/plan`, {})).json() as { tablesClosed: Closed[]; tablesClosedMark: string };
    expect(own.tablesClosed.map((entry) => entry.table)).toEqual(['shifts']);
    const done = await post(`/add-ons/${ADD_ON}/update`, { tablesClosed: own.tablesClosedMark });
    expect(done.statusCode, done.body).toBe(200);
    expect(await marks()).toEqual(['people', 'proofs', 'runs', 'stops', 'tips']);
    expect(ids(await w.data('mara', 'GET', 'shifts'))).toEqual([1, 2, 3, 4, 5]);
    await w.h.stageAddOn(next('1.7.0', ['people', 'proofs', 'shifts', 'stops']));
    const last = (await post(`/add-ons/${ADD_ON}/update/plan`, {})).json() as { tablesClosedMark: string };
    expect((await post(`/add-ons/${ADD_ON}/update`, { tablesClosed: last.tablesClosedMark })).statusCode).toBe(200);
    expect(await marks()).toEqual(['people', 'proofs', 'shifts', 'stops', 'tips']);
  });

  it.skipIf(!available)('a version that keeps back who changed a row, or tells it again, is asked about the same way', async () => {
    const CLOSED = ['people', 'proofs', 'shifts', 'stops'];
    const quiet = (version: string, tables: readonly string[]): Doc => {
      const doc = next(version, CLOSED) as Doc & { requiredSchema: { tables: Doc[] } };
      return { ...doc, requiredSchema: { ...doc.requiredSchema, tables: doc.requiredSchema.tables.map((table) => (tables.includes(String(table['ref'])) ? { ...table, history: 'named' } : table)) } };
    };
    const look = async () => (await post(`/add-ons/${ADD_ON}/update/plan`, {})).json() as { tablesClosed?: (Closed & { opens?: true })[]; tablesClosedMark?: string };
    await give('mara', 'admin');
    // Mara reads the runs as an Admin; the stops only by the planner's role.
    await w.h.stageAddOn(quiet('1.8.0', ['runs']));
    const plan = await look();
    expect(plan.tablesClosed!.map((entry) => [entry.table, entry.opens])).toEqual([['runs', undefined]]);
    const admin = plan.tablesClosed![0]!.roles.find((role) => role.name === 'Admin')!;
    expect(admin).toMatchObject({ actions: ['history'], people: 1 });
    const refused = await post(`/add-ons/${ADD_ON}/update`, {});
    expect(refused.statusCode, refused.body).toBe(422);
    expect(refused.json().error.message).toMatch(/keeps the history of these .*"deliveries_runs" \(/);
    // Another table's history is another list.
    await w.h.stageAddOn(quiet('1.8.1', ['runs', 'tips']));
    expect((await post(`/add-ons/${ADD_ON}/update`, { tablesClosed: plan.tablesClosedMark })).statusCode).toBe(422);
    const done = await post(`/add-ons/${ADD_ON}/update`, { tablesClosed: (await look()).tablesClosedMark });
    expect(done.statusCode, done.body).toBe(200);
    expect((await w.data('mara', 'GET', 'runs/1/history')).statusCode).toBe(403);

    await w.h.stageAddOn(quiet('1.8.2', ['tips']));
    const back = await look();
    expect(back.tablesClosed!.map((entry) => [entry.table, entry.opens, entry.roles.every((role) => role.actions.join() === 'history')])).toEqual([['runs', true, true]]);
    expect((await post(`/add-ons/${ADD_ON}/update`, {})).json().error.message).toMatch(/tells the history of these .*"deliveries_runs"/);
    const told = await post(`/add-ons/${ADD_ON}/update`, { tablesClosed: back.tablesClosedMark });
    expect(told.statusCode, told.body).toBe(200);
    expect((await w.data('mara', 'GET', 'runs/1/history')).statusCode).toBe(200);
    await rolesRepo(w.h.meta).removeFromUser(w.people.mara, (await rolesRepo(w.h.meta).findBySlug('admin'))!.id);
  });

  it.skipIf(!available)('the mark stays with the tables the add-on leaves behind', async () => {
    await give('mara', 'admin');
    // The shop needs the add-on by now: it goes first.
    const shopGone = await w.h.inject({ method: 'DELETE', url: '/apps/shop', payload: { dropTables: false } });
    expect(shopGone.statusCode, shopGone.body).toBe(200);
    const gone = await w.h.inject({ method: 'DELETE', url: `/add-ons/${ADD_ON}`, payload: {} });
    expect(gone.statusCode, gone.body).toBeLessThan(300);
    expect(await marks()).toEqual(['people', 'proofs', 'shifts', 'stops', 'tips']);
    expect((await w.data('mara', 'GET', 'shifts')).statusCode).toBe(403);
    expect(ids(await w.data('owner', 'GET', 'shifts'))).toEqual([1, 2, 3, 4, 5]);
  });
});
