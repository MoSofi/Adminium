// SPDX-License-Identifier: MIT
/**
 * A studio that asks health questions, installed with its forms add-on on the
 * whole server: members, a guardian and children signed in by their mailbox,
 * and the staff each as their own role. What anybody says of their health
 * here holds {@link MARKER}, so a test can look for it everywhere it must not be.
 */
import type { FormDefinitionInput } from '@adminium/add-on-contracts/forms';
import { parseDatabaseModel } from '@adminium/engine';
import { permissionsRepo, publicSessionsRepo, rolesRepo, settingsRepo, snapshotsRepo, usersRepo } from '@adminium/meta';
import { expect } from 'vitest';
import type { Logger } from 'pino';

import { healthFormsAddOn, studioManifest } from '../../../packages/manifest/test/health-fixture.js';
import { recordDeciderTrust } from '../src/add-ons/decider-trust.js';
import { keepAddOnInstalls } from '../src/apps/table-ref.js';
import { roleSlugFor } from '../src/apps/manifest-roles.js';
import { hashPublishableKey } from '../src/public-api/keys.js';
import { matrixRowsFromGrants } from '../src/rbac/permissions.js';
import { bindWriteValue } from '../src/crud/write-values.js';
import { sweepHealth } from '../src/health/sweep.js';
import { addOnHarness, type Dialect, type Harness } from './app-add-ons.helpers.js';
import { ADMIN_PASSWORD, adminPasswordHash, sessionCookie } from './auth-helpers.js';
import { published } from './forms-door.helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';

export type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- a reply read freely

/** In every health answer of these tests, and nowhere else. */
export const MARKER = 'slipped disc L5';
export const ZONE = 'Europe/Berlin';
export const DAY = 86_400_000;

const en = (value: string) => ({ 'en-US': value });
export const HEALTH: FormDefinitionInput = {
  v: 1,
  kind: 'health',
  languages: ['en-US'],
  defaultLanguage: 'en-US',
  title: en('Your health'),
  questions: [
    { id: 'qany', kind: 'one', required: true, label: en('Anything your instructor should know?'), choices: [{ id: 'yes', label: en('Yes') }, { id: 'no', label: en('No') }] },
    { id: 'qwhat', kind: 'long', label: en('What?'), showIf: { question: 'qany', is: 'yes' } },
  ],
  ending: { kind: 'words', words: en('Thank you.') },
  health: { app: 'studio', consent: en('I agree that the studio keeps my health answers and shows them to my instructors.'), version: 2 },
};
export const ANSWERS = { language: 'en-US', values: { qany: 'yes', qwhat: MARKER }, consent: true, version: 2 };

export interface StudioWorld {
  h: Harness;
  served: Served;
  /** The tables by their real ids. */
  id: Record<string, string>;
  /** The staff by name: their user id and cookie. */
  staff: Record<string, { id: string; cookie: string }>;
  put(ref: string, rows: Doc[]): Promise<void>;
  rows(ref: string): Promise<Doc[]>;
  set(ref: string, key: number, values: Doc): Promise<void>;
  /** A moment as this engine's driver takes it. */
  stamp(ms: number): unknown;
  /** A request of a signed-in person of the app. */
  me(method: 'GET' | 'PUT' | 'POST' | 'DELETE', path: string, who: string | null, payload?: unknown): Promise<{ statusCode: number; body: string; json: () => Doc }>;
  /** A request of a member of staff. */
  as(who: string, method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', url: string, payload?: unknown, headers?: Record<string, string>): Promise<{ statusCode: number; body: string; json: () => Doc }>;
  data(ref: string, rest?: string): string;
  /** Takes away what is due, as of a moment. */
  sweep(at?: number): ReturnType<typeof sweepHealth>;
  signIn(email: string, name: string): Promise<void>;
  /** The headers a signed-in person's page sends. */
  sessionHeaders(who: string): Record<string, string>;
  /** Another server started over the same stores, as after a restart or a restored backup: how many rows each table holds once it is ready. It ends the pools it shares, so it comes last. */
  restart(refs: string[]): Promise<number[]>;
  /** Everything the meta store holds, as text: where nothing said of anybody's health may be. */
  metaText(): Promise<string>;
  close(): Promise<void>;
}

export async function studioWorld(dialect: Dialect, opts: { logger?: Logger; change?: (manifest: Doc) => void } = {}): Promise<StudioWorld> {
  const h = await addOnHarness(dialect, { unbuiltWords: {} });
  const manifest = studioManifest();
  opts.change?.(manifest);
  await h.stageApp(manifest);
  const installed = await h.install('studio', '1.0.0', { publicAccess: true });
  expect(installed.statusCode, installed.body).toBe(200);
  const keyId = (installed.json() as { publicAccess: { keyId: string } }).publicAccess.keyId;
  await h.stageAddOn(healthFormsAddOn(), { bundled: true });
  const added = await h.inject({ method: 'POST', url: '/add-ons', payload: { key: 'forms', version: '1.0.0', attachTo: ['studio'] } });
  expect(added.statusCode, added.body).toBe(200);
  await recordDeciderTrust(h.meta, { key: 'forms', version: '1.0.0', integrity: (await h.addOnStore.verifyTree('forms', '1.0.0')).integrity });
  await h.meta.db.updateTable('adminium_connections').set({ timezone: ZONE }).where('id', '=', h.connectionId).execute();
  await settingsRepo(h.meta).set('privacy.businessName', 'Studio');
  await settingsRepo(h.meta).set('privacy.noticeUrl', 'https://studio.example/privacy');

  const model = parseDatabaseModel((await snapshotsRepo(h.meta).latest(h.connectionId))!.schema);
  const id: Record<string, string> = {};
  for (const row of await h.meta.db.selectFrom('adminium_app_tables').select(['ref', 'tableName']).where('state', '!=', 'dropped').execute()) id[row.ref] = model.tables.find((one) => one.name === row.tableName.split('.').pop())!.id;
  const real = (ref: string) => id[ref]!.split('.').pop()!;
  const { db } = await h.manager.data(h.connectionId);
  // As the server itself writes one: SQLite keeps this server's wall clock, MySQL the UTC time, PostgreSQL the instant.
  const moment = model.tables.find((one) => one.id === id['sessions'])!.columns.find((column) => column.name === 'starts_at')!;
  const stamp = (ms: number): unknown => bindWriteValue(moment as never, new Date(ms).toISOString(), dialect);
  const put = async (ref: string, rows: Doc[]) => {
    for (const row of rows) await db.insertInto(real(ref)).values(row as never).execute();
  };
  await put('settings', [{ id: 1, consent_age: 16 }]);
  await put('forms', [
    { id: 'health-1', title: 'Health', slug: 'health', kind: 'health', state: 'live', definition: JSON.stringify(HEALTH), settings: '{}', published: published(HEALTH, {}), published_at: stamp(Date.now() - DAY) },
  ]);

  const served = await servePublic(h as never, keyId, { ADMINIUM_DATA_DIR: h.dataDir }, opts.logger === undefined ? {} : { logger: opts.logger });
  let at = 0;
  const fresh = () => {
    at += 1;
    return `10.${String(20 + Math.floor(at / 40_000))}.${String(Math.floor(at / 200) % 200)}.${String(at % 200)}`;
  };
  const sessions: Record<string, string> = {};
  const signIn = async (email: string, name: string) => {
    const claimed = await served.composed.app.inject({ method: 'POST', url: '/api/v1/public/claim', remoteAddress: fresh(), headers: served.headers(), payload: { match: { email } } });
    expect(claimed.statusCode, claimed.body).toBe(200);
    sessions[name] = (claimed.json() as Doc)['data'].session;
    // The code confirmed: a session that proved the mailbox.
    const row = await publicSessionsRepo(h.meta).findValid(hashPublishableKey(sessions[name]!));
    await publicSessionsRepo(h.meta).raise(row!.id, 'verified', Date.now() + 30 * 60_000);
  };

  const staff: StudioWorld['staff'] = {};
  let signIns = 0;
  const hire = async (name: string, role: { app?: string; slug?: string; grants?: string[] }) => {
    const user = await usersRepo(h.meta).create({ email: `${name}@staff.example`, name, passwordHash: await adminPasswordHash() });
    const roles = rolesRepo(h.meta);
    if (role.app !== undefined) await roles.assignToUser(user.id, (await roles.findBySlug(roleSlugFor('studio', role.app)))!.id);
    if (role.slug !== undefined) await roles.assignToUser(user.id, (await roles.findBySlug(role.slug))!.id);
    if (role.grants !== undefined) {
      const made = await roles.create({ slug: `made-${name}`, name: `Made ${name}` });
      for (const one of matrixRowsFromGrants(role.grants).rows) await permissionsRepo(h.meta).grant(made.id, one.resourceKind, one.resourceRef, one.actions as never);
      await roles.assignToUser(user.id, made.id);
    }
    signIns += 1;
    const res = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: `10.9.0.${String(signIns)}`, payload: { email: `${name}@staff.example`, password: ADMIN_PASSWORD } });
    expect(res.statusCode, res.body).toBe(200);
    staff[name] = { id: user.id, cookie: sessionCookie(res.headers['set-cookie']) };
  };
  await hire('olga', { slug: 'super-admin' });
  await hire('mia', { app: 'manager' });
  await hire('dora', { app: 'desk' });
  await hire('anna', { app: 'instructor' });
  await hire('ivo', { app: 'instructor' });
  // Runs the location and teaches there: two roles, and the location's staff listing.
  await hire('max', { app: 'instructor' });
  await rolesRepo(h.meta).assignToUser(staff['max']!.id, (await rolesRepo(h.meta).findBySlug(roleSlugFor('studio', 'manager')))!.id);
  await hire('fred', { slug: roleSlugFor('forms', 'marketer') });
  const conn = h.connectionId;
  // A role an admin made by hand: every grant there is on both tables, by name, and no limit.
  const every = ['read', 'read_pii', 'create', 'update', 'delete', 'export', 'import'];
  await hire('hand', { grants: [`table:${conn}:*:read`, ...['health_consents', 'health_answers', 'proof_files'].flatMap((ref) => every.map((action) => `table:${conn}:${id[ref]!}:${action}`)), 'system:exports:manage', 'system:files:manage'] });

  await put('instructors', [
    { id: 1, name: 'Anna', user_id: staff['anna']!.id },
    { id: 2, name: 'Ivo', user_id: staff['ivo']!.id },
    { id: 3, name: 'Max', user_id: staff['max']!.id },
  ]);
  await put('location_staff', [{ id: 1, location: 'Ottensen', user_id: staff['max']!.id }, { id: 2, location: 'Ottensen', user_id: staff['mia']!.id }]);
  // The year of the studio's own day: in the first hour of a year there, the UTC year is still the last one, and Tom would be of age.
  const year = Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric' }).format(new Date()));
  const years = (n: number) => `${String(year - n)}-01-01`;
  await put('people', [
    { id: 1, name: 'Lena', email: 'lena@mail.example', born_on: years(35) },
    { id: 2, name: 'Jana', email: 'jana@mail.example', born_on: years(40) },
    // Jana's children: one who is eleven, one of seventeen with a sign-in.
    { id: 3, name: 'Kim', email: null, born_on: years(11) },
    { id: 4, name: 'Tom', email: 'tom@mail.example', born_on: years(17) },
    { id: 5, name: 'Marco', email: 'marco@mail.example', born_on: null },
    { id: 6, name: 'Paul', email: 'paul@mail.example', born_on: years(50) },
  ]);
  await put('guardian_links', [3, 4].map((child, i) => ({ id: i + 1, guardian_id: 2, child_id: child, state: 'active', guardian_proved_at: stamp(Date.now() - DAY), desk_confirmed_at: stamp(Date.now() - DAY) })));
  await put('memberships', [1, 2, 3, 4, 6].map((person, i) => ({ id: i + 1, person_id: person, status: 'active' })));
  for (const [email, name] of [['lena@mail.example', 'lena'], ['jana@mail.example', 'jana'], ['tom@mail.example', 'tom'], ['marco@mail.example', 'marco'], ['paul@mail.example', 'paul']] as const) await signIn(email, name);

  const installs = keepAddOnInstalls(h.meta, async (connectionId) => ((await snapshotsRepo(h.meta).latest(connectionId))?.schema as { tables: { id: string; name: string }[] } | undefined) ?? null);
  return {
    h,
    served,
    id,
    staff,
    put,
    stamp,
    signIn,
    sessionHeaders: (who) => served.headers(sessions[who]),
    rows: async (ref) => (await db.selectFrom(real(ref)).selectAll().execute()) as Doc[],
    set: async (ref, key, values) => {
      await db.updateTable(real(ref)).set(values as never).where('id' as never, '=', key as never).execute();
    },
    me: (method, path, who, payload) =>
      served.composed.app.inject({ method, url: `/api/v1/public${path}`, remoteAddress: fresh(), headers: served.headers(who === null ? undefined : sessions[who]), ...(payload === undefined ? {} : { payload: payload as Doc }) }) as never,
    as: (who, method, url, payload, headers = {}) =>
      served.composed.app.inject({ method, url, remoteAddress: fresh(), headers: { cookie: staff[who]!.cookie, ...headers }, ...(payload === undefined ? {} : { payload: payload as Doc }) }) as never,
    data: (ref, rest = '') => `/api/v1/data/${conn}/${encodeURIComponent(id[ref]!)}${rest}`,
    sweep: (now = Date.now()) => sweepHealth({ meta: h.meta, manager: h.manager, installs: () => installs.fresh(), now: () => now }),
    restart: async (refs) => {
      const again = await servePublic(h as never, null, { ADMINIUM_DATA_DIR: h.dataDir });
      const counts: number[] = [];
      for (const ref of refs) counts.push((await db.selectFrom(real(ref)).selectAll().execute()).length);
      await again.close();
      return counts;
    },
    metaText: async () => {
      const tables = (await h.meta.db.introspection.getTables()).map((table) => table.name).filter((name) => name.startsWith('adminium_'));
      const out: string[] = [];
      for (const table of tables) out.push(JSON.stringify(await h.meta.db.selectFrom(table as never).selectAll().execute()));
      return out.join('\n');
    },
    close: async () => {
      await served.close();
      await h.close();
    },
  };
}

/** The start of a day so many days from today on the studio's clock, plus some minutes. */
export function onDay(days: number, minutes: number): number {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const day = new Date(Date.parse(`${today}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
  // Midnight there: an hour or two before midnight UTC.
  for (const offset of [2, 1]) {
    const at = Date.parse(`${day}T00:00:00Z`) - offset * 3_600_000;
    if (new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(at)) === '00:00') return at + minutes * 60_000;
  }
  throw new Error('no midnight');
}
