// SPDX-License-Identifier: MIT
/**
 * A ROTA WITH A TABLET AT EACH DOOR, INSTALLED FOR REAL on a database of each
 * engine, and spoken to through the whole server: a tablet holds its token
 * and nothing else, everybody of the staff is signed in as themselves.
 *
 *   places   1 Mitte   2 Nord
 *   members  1 Mia (Mitte)        2 Ali (Mitte)      3 Ali (Nord): one person, two rows
 *            4 Lena leads Mitte   5 Pat leads Nord   6 Tom, at work no more
 *            7 Zoe (Mitte), who has an account
 *
 * Boss may change every place (the add-on's planner role); Will has the
 * worker role and leads nothing. The clock is the test's own (`at`, `later`).
 */
import { permissionsRepo, rolesRepo, usersRepo } from '@adminium/meta';
import { parseDatabaseModel } from '@adminium/engine';
import { snapshotsRepo } from '@adminium/meta';
import { expect, vi } from 'vitest';

import { rota, type Doc } from '../../../packages/manifest/test/pin-door-fixture.js';
import { addOnHarness, type Dialect, type Harness } from './app-add-ons.helpers.js';
import { ADMIN_PASSWORD, adminPasswordHash, sessionCookie } from './auth-helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';

export { rota };
/** Thursday, a little before nine in Berlin. */
export const START = Date.parse('2026-11-12T07:50:00Z');
export const MINUTE = 60_000;
export const DAY = 86_400_000;

export const STAFF = { lena: 'rota-worker', pat: 'rota-worker', zoe: 'rota-worker', will: 'rota-worker', boss: 'rota-planner' } as const;
export type Staff = keyof typeof STAFF | 'owner';
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- an answer of the door, read freely by a test
type Reply = { statusCode: number; body: string; json: () => any; headers: Record<string, unknown> };

export interface PinWorld {
  h: Harness;
  served: Served;
  people: Record<keyof typeof STAFF, string>;
  /** Moves the clock. */
  later: (ms: number) => void;
  staff: (who: Staff, method: 'GET' | 'POST' | 'DELETE', path: string, payload?: unknown) => Promise<Reply>;
  /** The door's own calls, as a tablet makes them; `headers` over the usual ones. */
  door: (path: string, payload: unknown, headers?: Record<string, string>) => Promise<Reply>;
  /** Connects a tablet at a place; hands back its token and id. */
  tablet: (label: string, place?: number, by?: Staff) => Promise<{ token: string; id: string }>;
  /** Gives somebody a PIN through a start code. */
  pinFor: (token: string, member: number, pin: string, by?: Staff) => Promise<void>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- an answer of the door, read freely by a test
  open: (token: string, person: number | string, pin: string) => Promise<any>;
  /** Types a PIN and presses a button. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- an answer of the door, read freely by a test
  press: (token: string, person: number | string, pin: string, act: string, over?: Doc) => Promise<any>;
  taps: () => Promise<Doc[]>;
  noted: (who?: Staff) => Promise<Doc[]>;
  sql: (statement: string) => Promise<Doc[]>;
  /** Somebody's session, as their browser holds it. */
  cookie: (who: Staff) => Promise<string>;
  close: () => Promise<void>;
}

let presses = 0;
export const pressId = (): string => `press-${String((presses += 1)).padStart(12, '0')}`;
let signIns = 0;
export const DOOR = { addOn: 'rota', door: 'clock' };
const query = 'addOn=rota&door=clock';

export async function pinWorld(dialect: Dialect, manifest: Doc = rota(), options: { env?: Record<string, string> } = {}): Promise<PinWorld> {
  vi.useFakeTimers({ toFake: ['Date'], now: START });
  const h = await addOnHarness(dialect);
  await h.stageAddOn(manifest);
  const installed = await h.inject({ method: 'POST', url: '/add-ons', payload: { key: 'rota', version: manifest['version'], attachTo: [], connectionId: h.connectionId } });
  expect(installed.statusCode, installed.body).toBe(200);

  const hash = await adminPasswordHash();
  const users = usersRepo(h.meta);
  const roles = rolesRepo(h.meta);
  const people = {} as PinWorld['people'];
  for (const [name, slug] of Object.entries(STAFF) as [keyof typeof STAFF, string][]) {
    people[name] = (await users.create({ email: `${name}@rota.test`, name: name[0]!.toUpperCase() + name.slice(1), passwordHash: hash })).id;
    await roles.assignToUser(people[name], (await roles.findBySlug(slug))!.id);
  }
  const owner = await users.create({ email: 'owner@rota.test', name: 'Owner', passwordHash: hash });
  await roles.assignToUser(owner.id, (await roles.findBySlug('super-admin'))!.id);

  const sql = (statement: string) => h.rows(statement) as Promise<Doc[]>;
  const yes = dialect === 'postgres' ? 'true' : '1';
  const no = dialect === 'postgres' ? 'false' : '0';
  await sql(`INSERT INTO rota_places (id, name, time_zone) VALUES (1, 'Mitte', 'Europe/Berlin'), (2, 'Nord', 'Europe/Berlin')`);
  await sql(`INSERT INTO rota_persons (id, full_name) VALUES (1, 'Mia Krause'), (2, 'Ali Demir'), (3, 'Lena Voss'), (4, 'Pat Holm'), (5, 'Tom Weiss'), (6, 'Zoe Lang')`);
  const member = (id: number, person: number, place: number, name: string, over: { active?: boolean; lead?: boolean; user?: string; mail?: string } = {}) =>
    sql(`INSERT INTO rota_members (id, person_id, place_id, short_name, staff_no, active, lead, user_id, mail, clock_state) VALUES (${String(id)}, ${String(person)}, ${String(place)}, '${name}', ${String(100 + id)}, ${over.active === false ? no : yes}, ${over.lead === true ? yes : no}, ${over.user === undefined ? 'NULL' : `'${over.user}'`}, ${over.mail === undefined ? 'NULL' : `'${over.mail}'`}, 'out')`.replace('lead,', dialect === 'mysql' ? '`lead`,' : 'lead,'));
  await member(1, 1, 1, 'Mia K.');
  await member(2, 2, 1, 'Ali D.', { mail: 'ali@home.test' });
  await member(3, 2, 2, 'Ali D.', { mail: 'ali@home.test' });
  await member(4, 3, 1, 'Lena V.', { lead: true, user: people.lena });
  await member(5, 4, 2, 'Pat H.', { lead: true, user: people.pat });
  await member(6, 5, 1, 'Tom W.', { active: false });
  await member(7, 6, 1, 'Zoe L.', { user: people.zoe });
  if (dialect === 'postgres') for (const table of ['places', 'persons', 'members']) await sql(`SELECT setval(pg_get_serial_sequence('rota_${table}', 'id'), 100)`);

  const served = await servePublic(h as never, null, { ADMINIUM_DATA_DIR: h.dataDir, ...options.env });
  const cookies = new Map<Staff, string>();
  const cookieOf = async (who: Staff): Promise<string> => {
    const kept = cookies.get(who);
    if (kept !== undefined) return kept;
    signIns += 1;
    const login = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: `10.9.0.${String(signIns % 250)}`, payload: { email: `${who}@rota.test`, password: ADMIN_PASSWORD } });
    expect(login.statusCode, login.body).toBe(200);
    const cookie = sessionCookie(login.headers['set-cookie']);
    cookies.set(who, cookie);
    return cookie;
  };
  const inject = (request: unknown) => served.composed.app.inject(request as never) as unknown as Promise<Reply>;
  const staff: PinWorld['staff'] = async (who, method, path, payload) => {
    const ask = async () => inject({ method, url: `/api/v1/${path}`, headers: { cookie: await cookieOf(who) }, ...(payload === undefined ? {} : { payload }) });
    const res = await ask();
    // The clock went past the session's end: they sign in again.
    if (res.statusCode !== 401) return res;
    cookies.delete(who);
    return ask();
  };
  const door: PinWorld['door'] = (path, payload, headers = {}) => inject({ method: 'POST', url: `/x/pin/api/${path}`, headers: { host: 'rota.example', origin: 'http://rota.example', ...headers }, payload });
  const ok = (res: Reply) => {
    expect(res.statusCode, res.body).toBe(200);
    return res.json();
  };
  const open: PinWorld['open'] = async (token, person, pin) => ok(await door('open', { device: token, person: String(person), pin }));
  const world: PinWorld = {
    h,
    served,
    people,
    later: (ms) => void vi.setSystemTime(Date.now() + ms),
    staff,
    door,
    open,
    async tablet(label, place = 1, by = 'boss') {
      const { id, code } = ok(await staff(by, 'POST', 'pin-devices', { ...DOOR, label, place: String(place) })).data;
      return { id, token: ok(await door('pair', { code })).token };
    },
    async pinFor(token, who, pin, by = 'boss') {
      const { code } = ok(await staff(by, 'POST', `pin-codes/${String(who)}/reset`, DOOR)).data;
      expect(ok(await door('setup', { device: token, person: String(who), code, pin }))).toMatchObject({ state: 'set' });
    },
    async press(token, person, pin, act, over = {}) {
      const opened = await open(token, person, pin);
      if (opened.ticket === undefined) return opened;
      return ok(await door('act', { device: token, ticket: opened.ticket, act, key: pressId(), saidAt: new Date().toISOString(), ...over }));
    },
    taps: () => sql('SELECT * FROM rota_taps ORDER BY id'),
    noted: async (who = 'boss') => ok(await staff(who, 'GET', `pin-noted?${query}`)).data,
    sql,
    cookie: cookieOf,
    close: async () => {
      await served.close();
      await h.close();
      vi.useRealTimers();
    },
  };
  return world;
}

/** The tables' ids, for a grant a test changes. */
export async function rotaTable(h: Harness, ref: string): Promise<string> {
  return parseDatabaseModel((await snapshotsRepo(h.meta).latest(h.connectionId))!.schema).tables.find((table) => table.name === `rota_${ref}`)!.id;
}
export const permissionsOf = (h: Harness) => permissionsRepo(h.meta);
export const isYes = (value: unknown): boolean => value === true || Number(value) === 1;
/** A moment as a statement spells it for a column of the engine: SQLite and MySQL keep this server's own clock. */
export function moment(dialect: Dialect, at: number): string {
  const iso = new Date(at).toISOString().slice(0, 19).replace('T', ' ');
  if (dialect === 'postgres') return `${iso}+00`;
  return new Date(at - new Date(at).getTimezoneOffset() * MINUTE).toISOString().slice(0, 19).replace('T', ' ');
}
/** The moment a column holds, however the engine keeps it. */
export const instant = (value: unknown): string => new Date(value as string).toISOString();
