// SPDX-License-Identifier: MIT
/**
 * AN ADD-ON WHOSE ROWS ARE PEOPLE'S, INSTALLED FOR REAL on a database of each
 * engine: Deliveries, whose runs name a driver, whose stops hang off a run and
 * whose proofs hang off a stop; and a shop whose own role, the courier, is
 * held to the person's rows of it. Everybody here signs in and asks through
 * the whole server; nobody is an admin but the owner.
 *
 *   runs    1 Dana   2 Omar   3 nobody   4 Kim   5 Lou
 *   stops   1, 2 → run 1   3 → run 2   4 → run 3   5 → run 4   6 → run 5
 *   proofs  one a stop, by the same number; tips the same, whose rows name nobody
 *   shifts  1 Dana   2 Omar   3 nobody   4 Kim   5 Pat, who has no account
 *
 * Dana and Omar are drivers (the add-on's role), Kim and Lou couriers (the
 * shop's), Mara plans (the add-on's role, her team's rows) and leads Dana
 * alone, Lena is the office and reads everything.
 */
import { permissionsRepo, rolesRepo, teamsRepo, usersRepo } from '@adminium/meta';
import { parseDatabaseModel } from '@adminium/engine';
import { snapshotsRepo } from '@adminium/meta';
import { expect } from 'vitest';

import { deliveries, DELIVERY_TABLES } from '../../../packages/manifest/test/deliveries-fixture.js';
import { addOnHarness, type Dialect, type Harness } from './app-add-ons.helpers.js';
import { ADMIN_PASSWORD, adminPasswordHash, sessionCookie } from './auth-helpers.js';
import { shopManifest } from './fixtures/cards-kit/index.js';
import { servePublic, type Served } from './public-lane.helpers.js';

type Doc = Record<string, unknown>;

export const ADD_ON = 'deliveries';
export const FLOOR = '0.4.11';
const own = { reach: 'own' };
const team = { reach: 'team' };

/** A row somebody hangs off a stop, whose table says of no row whose it is. */
const TIPS: Doc = { ref: 'tips', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'stop_id', type: 'fk', references: 'stops' }, { ref: 'cents', type: 'int', default: 0 }] };

const grants = (table: string, ...actions: string[]): string[] => actions.map((action) => `table:@${table}:${action}`);

/** The add-on's own roles: each held by whose the rows are, but the office. */
export const ROLES: readonly Doc[] = [
  {
    key: 'driver',
    name: 'Driver',
    permissions: [...grants('runs', 'read', 'update'), ...grants('stops', 'read', 'create', 'update', 'delete', 'export', 'import'), ...grants('proofs', 'read', 'create'), ...grants('shifts', 'read', 'update'), ...grants('people', 'read'), ...grants('tips', 'read', 'create'), 'page:@deliveries-stops:view'],
    limits: { runs: { rows: { read: own, update: own } }, stops: { rows: { read: own, update: own, delete: own } }, proofs: { rows: { read: own } }, shifts: { rows: { read: { reach: 'own', unowned: true }, update: { reach: 'own', unowned: true } } } },
  },
  {
    key: 'planner',
    name: 'Planner',
    permissions: [...grants('runs', 'read', 'update'), ...grants('stops', 'read', 'update')],
    limits: { runs: { rows: { read: team, update: team } }, stops: { rows: { read: team, update: team } } },
  },
  { key: 'office', name: 'Office', permissions: [...['runs', 'stops', 'proofs', 'shifts', 'people', 'tips'].flatMap((table) => grants(table, 'read', 'create', 'update', 'delete')), ...grants('stops', 'export'), 'page:@deliveries-stops:view'] },
];

/** The add-on as this world installs it; `over` changes a table, `more` the manifest. */
export function deliveriesManifest(over: Record<string, Doc> = {}, more: Doc = {}): Doc {
  const doc = deliveries(over, { roles: structuredClone(ROLES), ...more });
  const schema = doc['requiredSchema'] as { tables: Doc[] };
  return { ...doc, requiredSchema: { ...schema, tables: [...schema.tables, structuredClone(TIPS)] } };
}

/** What the shop's courier holds of the add-on's tables. */
export const COURIER_TABLES: readonly Doc[] = [
  { addOn: ADD_ON, table: 'runs', actions: ['read'], limit: { rows: { read: own } } },
  { addOn: ADD_ON, table: 'stops', actions: ['read', 'create', 'update', 'delete'], limit: { rows: { read: own, update: own, delete: own } } },
  { addOn: ADD_ON, table: 'proofs', actions: ['read', 'create'], limit: { rows: { read: own } } },
  // Takes an open shift, and gives one back only while it is open.
  { addOn: ADD_ON, table: 'shifts', actions: ['read', 'update'], limit: { rows: { read: { reach: 'own', unowned: true }, update: [{ reach: 'own' }, { reach: 'own', unowned: true, while: { column: 'state', in: ['open'] } }] } } },
  { addOn: ADD_ON, table: 'people', actions: ['read'] },
  { addOn: ADD_ON, table: 'tips', actions: ['read', 'create'] },
];

export function shop(over: Doc = {}, tables: readonly Doc[] = COURIER_TABLES): Doc {
  return shopManifest({
    addOns: { suggests: [{ key: ADD_ON, range: '*', reason: { 'en-US': 'Brings orders to the door.' } }] },
    compatibility: { minAdminiumVersion: FLOOR },
    roles: [
      { key: 'courier', name: 'Courier', permissions: ['table:@products:read'], tables: structuredClone(tables) },
      // A copy of a limited role is limited alike.
      { key: 'night', name: 'Night courier', cloneFrom: 'courier' },
    ],
    ...over,
  });
}

export const PEOPLE = { dana: 'deliveries-driver', omar: 'deliveries-driver', kim: 'shop-courier', lou: 'shop-night', mara: 'deliveries-planner', lena: 'deliveries-office' } as const;
export type Person = keyof typeof PEOPLE;

export interface RowsWorld {
  h: Harness;
  served: Served;
  people: Record<Person, string>;
  cookies: Map<Person | 'owner', string>;
  /** The real id of one of the add-on's tables. */
  id: (ref: string) => Promise<string>;
  /** A call to the server as somebody signed in; `path` under `/api/v1/`. */
  call: (who: Person | 'owner', method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, payload?: unknown, headers?: Record<string, string>) => Promise<{ statusCode: number; body: string }>;
  /** The same, of one of the add-on's tables: `stops/3`, `stops?order=id.asc`. */
  data: (who: Person | 'owner', method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, payload?: unknown) => Promise<{ statusCode: number; body: string }>;
  jobs: () => Promise<void>;
  close: () => Promise<void>;
}

/** The real id of one of the add-on's tables on a harness, as it stands now. */
export async function tableIdOf(h: Harness, ref: string): Promise<string> {
  const model = parseDatabaseModel((await snapshotsRepo(h.meta).latest(h.connectionId))!.schema);
  return model.tables.find((table) => table.name === `${ADD_ON}_${ref}`)!.id;
}

/** What a role holds of one of the add-on's tables: the actions it has, and their limits; null when there is no grant. */
export async function heldOf(h: Harness, slug: string, ref: string): Promise<Doc | null> {
  const role = await rolesRepo(h.meta).findBySlug(slug);
  const row = role === null ? null : await permissionsRepo(h.meta).find(role.id, 'table', `${h.connectionId}/${await tableIdOf(h, ref)}`);
  return row === null ? null : Object.fromEntries(Object.entries(row.actions as Doc).filter(([, value]) => value !== false));
}

export async function addAddOn(h: Harness, manifest: Doc = deliveriesManifest(), attachTo: string[] = ['shop']): Promise<void> {
  await h.stageAddOn(manifest);
  const res = await h.inject({ method: 'POST', url: '/add-ons', payload: { key: ADD_ON, version: manifest['version'], attachTo } });
  expect(res.statusCode, res.body).toBe(200);
}

export async function addShop(h: Harness, manifest: Doc = shop()): Promise<void> {
  await h.stageApp(manifest);
  const res = await h.install('shop', String(manifest['version']));
  expect(res.statusCode, res.body).toBe(200);
}

let signIns = 0;

export async function rowsWorld(dialect: Dialect, manifest?: Doc): Promise<RowsWorld> {
  const h = await addOnHarness(dialect);
  await addShop(h);
  await addAddOn(h, manifest);
  const hash = await adminPasswordHash();
  const users = usersRepo(h.meta);
  const roles = rolesRepo(h.meta);
  const people = {} as Record<Person, string>;
  for (const [name, slug] of Object.entries(PEOPLE) as [Person, string][]) {
    people[name] = (await users.create({ email: `${name}@road.test`, name: name[0]!.toUpperCase() + name.slice(1), passwordHash: hash })).id;
    await roles.assignToUser(people[name], (await roles.findBySlug(slug))!.id);
  }
  const boss = await users.create({ email: 'owner@road.test', name: 'Boss', passwordHash: hash });
  await roles.assignToUser(boss.id, (await roles.findBySlug('super-admin'))!.id);
  const north = await teamsRepo(h.meta).create('North');
  await teamsRepo(h.meta).setMember(north.id, people.mara, true);
  await teamsRepo(h.meta).setMember(north.id, people.dana, false);

  const q = (value: string | null): string => (value === null ? 'NULL' : `'${value}'`);
  const t = (ref: string): string => `${ADD_ON}_${ref}`;
  const drivers = [people.dana, people.omar, null, people.kim, people.lou];
  for (const [n, who] of drivers.entries()) await h.rows(`INSERT INTO ${t('runs')} (id, day, driver_id, planned_by) VALUES (${String(n + 1)}, '2026-11-0${String(n + 1)}', ${q(who)}, ${q(people.lena)})`);
  for (const [n, run] of [1, 1, 2, 3, 4, 5].entries()) {
    const key = String(n + 1);
    await h.rows(`INSERT INTO ${t('stops')} (id, run_id, state, label, margin) VALUES (${key}, ${String(run)}, 'planned', 'Stop ${key}', ${String(10 ** n)})`);
    await h.rows(`INSERT INTO ${t('proofs')} (id, stop_id, note) VALUES (${key}, ${key}, 'Proof ${key}')`);
    await h.rows(`INSERT INTO ${t('tips')} (id, stop_id, cents) VALUES (${key}, ${key}, ${key})`);
  }
  for (const [n, name] of (['dana', 'omar', 'kim'] as const).entries()) await h.rows(`INSERT INTO ${t('people')} (id, name, user_id) VALUES (${String(n + 1)}, '${name}', '${people[name]}')`);
  await h.rows(`INSERT INTO ${t('people')} (id, name, user_id) VALUES (4, 'pat', NULL)`);
  for (const [n, person] of ['1', '2', 'NULL', '3', '4'].entries()) await h.rows(`INSERT INTO ${t('shifts')} (id, person_id, day, state) VALUES (${String(n + 1)}, ${person}, '2026-11-0${String(n + 1)}', '${n === 2 ? 'open' : 'planned'}')`);
  // Keys given by hand leave PostgreSQL's sequences behind.
  if (dialect === 'postgres') for (const ref of [...DELIVERY_TABLES.map((table) => String(table['ref'])), 'tips']) await h.rows(`SELECT setval(pg_get_serial_sequence('${t(ref)}', 'id'), 100)`);

  const served = await servePublic(h as never, null, { ADMINIUM_DATA_DIR: h.dataDir });
  const cookies = new Map<Person | 'owner', string>();
  const cookieOf = async (who: Person | 'owner'): Promise<string> => {
    const kept = cookies.get(who);
    if (kept !== undefined) return kept;
    signIns += 1;
    const login = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: `10.8.0.${String(signIns % 250)}`, payload: { email: `${who}@road.test`, password: ADMIN_PASSWORD } });
    expect(login.statusCode, login.body).toBe(200);
    const cookie = sessionCookie(login.headers['set-cookie']);
    cookies.set(who, cookie);
    return cookie;
  };
  const ids = new Map<string, string>();
  const id = async (ref: string): Promise<string> => {
    if (!ids.has(ref)) ids.set(ref, await tableIdOf(h, ref));
    return ids.get(ref)!;
  };
  const call: RowsWorld['call'] = async (who, method, path, payload, headers = {}) =>
    served.composed.app.inject({ method, url: `/api/v1/${path}`, headers: { cookie: await cookieOf(who), ...headers }, ...(payload === undefined ? {} : { payload: payload as never }) });
  return {
    h,
    served,
    people,
    cookies,
    id,
    call,
    data: async (who, method, path, payload) => {
      const [, ref, rest] = /^([a-z_]+)(.*)$/s.exec(path)!;
      return call(who, method, `data/${h.connectionId}/${encodeURIComponent(await id(ref!))}${rest!}`, payload);
    },
    jobs: async () => {
      while ((await served.composed.jobs.worker.runOnce()) > 0);
    },
    close: async () => {
      await served.close();
      await h.close();
    },
  };
}
