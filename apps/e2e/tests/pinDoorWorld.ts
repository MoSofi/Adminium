// SPDX-License-Identifier: MIT
/**
 * A SHARED TABLET AT THE DOOR ON A REAL SERVER: the built server and
 * dashboard, composed in this process, with a small rota add-on made for this
 * (no package that is released has such a door yet): two places, people, what
 * is planned for them, and their taps.
 */
import { createHash, randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync } from 'node:fs';
import type { Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { composeServer, loadCliEnv, openRuntime, type ComposedServer } from '@adminium/server';
import { createFirstSuperAdmin, firstRun, settingsRepo } from '@adminium/meta';

import { rota } from '../../../packages/manifest/test/pin-door-fixture.js';
import { bundleOf } from './appBundle.js';

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- a reply read freely

/** The slice of the SQLite driver used here (it ships no types). */
interface SqliteDb {
  prepare(sql: string): { get(...args: unknown[]): unknown; all(...args: unknown[]): unknown[]; run(...args: unknown[]): unknown };
  close(): void;
}
const BetterSqlite3 = createRequire(import.meta.url)('better-sqlite3') as new (file: string) => SqliteDb;

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const distUrl = (rel: string): string => pathToFileURL(join(repoRoot, 'apps', 'server', 'dist', rel)).href;

export const PORT = Number(process.env['E2E_PORT'] ?? 4882);
export const SERVER = `http://127.0.0.1:${String(PORT)}`;
const ADMIN = { email: 'e2e-pin-owner@adminium.local', password: 'adminium-e2e-pin-owner-pass' };
const DOOR = { addOn: 'rota', door: 'clock' };

export interface PinDoorWorld {
  composed: ComposedServer;
  /** Digits for a new tablet at a place, as its lead's screen shows them. */
  pairing(label: string, place?: number, language?: string): Promise<{ id: string; code: string }>;
  /** A start code for somebody. */
  startCode(member: number): Promise<string>;
  staff(method: 'GET' | 'POST' | 'DELETE', path: string, payload?: unknown): Promise<Doc>;
  noted(): Promise<Doc[]>;
  taps(): Doc[];
  sql(statement: string, ...args: unknown[]): void;
  /** What the add-on is doing just now, as its update writes it. */
  addOnIs(status: 'installed' | 'updating'): Promise<void>;
  /** A tablet somebody guessed on: wrong PINs of nobody, straight at the door. */
  guess(token: string, times: number): Promise<void>;
  /** The line cut, whoever asks: also the page's own worker, which a browser told to be offline may let through. And back. */
  line(on: boolean): void;
  close(): Promise<void>;
}

/** A moment as the engine keeps it on SQLite: this server's own clock. */
export const at = (minutes: number): string => {
  const when = Date.now() + minutes * 60_000;
  return new Date(when - new Date(when).getTimezoneOffset() * 60_000).toISOString().slice(0, 19).replace('T', ' ');
};

/** Where it is between eleven and twelve in the morning, whenever this runs: no shift of the day reaches over a midnight, or the page would name the weekday with it. */
const placeZone = (): string => {
  const ahead = 11 - new Date().getUTCHours();
  // These zones count the other way round: `Etc/GMT-2` is two hours ahead.
  return ahead === 0 ? 'Etc/UTC' : `Etc/GMT${ahead > 0 ? '-' : '+'}${String(Math.abs(ahead))}`;
};

export async function startPinDoorWorld(): Promise<PinDoorWorld> {
  process.env['ADMINIUM_ADD_ON_DEV_TRUST'] = 'rota';
  process.env['NODE_ENV'] ??= 'test';
  const dir = mkdtempSync(join(tmpdir(), 'adminium-pin-door-e2e-'));
  const sourceFile = join(dir, 'source.db');
  new BetterSqlite3(sourceFile).close();
  const env = loadCliEnv({ ADMINIUM_SECRET: randomBytes(32).toString('hex') }, { port: PORT, host: '127.0.0.1', dataDir: dir });
  const runtime = await openRuntime(env, { blockLoopback: false });
  const meta = runtime.metaStore.meta;
  const { hashPassword } = (await import(distUrl('auth/passwords.js'))) as { hashPassword: (password: string) => Promise<string> };
  await firstRun(meta);
  await createFirstSuperAdmin(meta, { email: ADMIN.email, name: 'Lena H.', passwordHash: await hashPassword(ADMIN.password) });
  const by = { updatedBy: null, at: Date.now() };
  const settings = settingsRepo(meta);
  for (const name of ['addOns.catalogEnabled', 'apps.catalogEnabled'] as const) await settings.set(name, false, by);
  await settings.set('privacy.businessName', 'Bäckerei Ostwind', by);
  await settings.set('appearance.accent', 'orange', by);

  // In the store as a verified download would put it: its word is newer than this server's number until the release.
  const manifest = rota();
  const { createAddOnStore } = (await import(distUrl('add-ons/store.js'))) as { createAddOnStore: (opts: { dataDir: string }) => { stage(pkg: { key: string; version: string; tarball: Uint8Array; expectedIntegrity: string }): Promise<unknown> } };
  const bytes = bundleOf({ 'package.json': JSON.stringify({ name: '@adminium-add-ons/rota', version: manifest['version'] }), 'manifest.json': JSON.stringify(manifest) }).buffer;
  await createAddOnStore({ dataDir: env.ADMINIUM_DATA_DIR }).stage({ key: 'rota', version: manifest['version'], tarball: bytes, expectedIntegrity: `sha512-${createHash('sha512').update(bytes).digest('base64')}` });

  const composed = await composeServer({
    env,
    metaStore: runtime.metaStore,
    manager: runtime.manager,
    runService: runtime.runService,
    applyService: runtime.applyService,
    allowed: runtime.allowed,
    collectStats: runtime.collectStats,
    staticRoot: join(repoRoot, 'apps', 'dashboard', 'dist'),
    logger: false,
    telemetry: false,
  });
  await composed.app.ready();

  const login = await composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: ADMIN });
  if (login.statusCode !== 200) throw new Error(`login → ${String(login.statusCode)} ${login.body}`);
  const setCookie = login.headers['set-cookie'];
  const cookie = (Array.isArray(setCookie) ? setCookie[0]! : String(setCookie)).split(';')[0]!;
  const staff: PinDoorWorld['staff'] = async (method, path, payload) => {
    const res = await composed.app.inject({ method, url: `/api/v1/${path}`, headers: { cookie }, ...(payload === undefined ? {} : { payload: payload as Doc }) });
    if (res.statusCode >= 300) throw new Error(`${method} ${path} → ${String(res.statusCode)} ${res.body}`);
    return res.body === '' ? {} : (res.json() as Doc);
  };

  const connection = await staff('POST', 'connections', { name: 'Ostwind', engine: 'sqlite', dsn: `sqlite:${sourceFile}` });
  await staff('POST', 'add-ons', { key: 'rota', version: manifest['version'], attachTo: [], connectionId: String(connection['id']) });

  const db = new BetterSqlite3(sourceFile);
  const sql: PinDoorWorld['sql'] = (statement, ...args) => void db.prepare(statement).run(...args);
  const zone = placeZone();
  sql(`INSERT INTO rota_places (id, name, time_zone) VALUES (1, 'Markt', ?), (2, 'Weststadt', ?)`, zone, zone);
  ['Ali D.', 'Jon P.', 'Lena H.', 'Mia K.', 'Nora L.', 'Olga P.', 'Sara C.', 'Tom R.', 'Viktor M.'].forEach((name, i) => {
    sql('INSERT INTO rota_persons (id, full_name) VALUES (?, ?)', i + 1, `${name} in full`);
    sql(`INSERT INTO rota_members (id, person_id, place_id, short_name, staff_no, active, "lead", clock_state, week_minutes) VALUES (?, ?, 1, ?, ?, 1, 0, ?, 720)`, i + 1, i + 1, name, 201 + i, /Jon|Lena|Viktor/.test(name) ? 'in' : 'out');
  });
  sql(`UPDATE rota_members SET changed_day = ?, changed_minutes = 375, changed_why = 'The till had to be counted twice' WHERE id = 6`, new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(Date.now() - 2 * 24 * 60 * 60_000));
  const shift = (id: number, member: number, from: number, to: number) => sql(`INSERT INTO rota_shifts (id, member_id, starts_at, ends_at, week_state, job) VALUES (?, ?, ?, ?, 'published', 'Counter')`, id, member, at(from), at(to));
  shift(1, 6, 10, 370);
  shift(2, 8, 40, 400);
  shift(3, 9, -440, 40);

  let cut = false;
  const sockets = new Set<Socket>();
  composed.app.server.prependListener('connection', (socket: Socket) => {
    if (cut) return void socket.destroy();
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
  });
  await composed.app.listen({ port: PORT, host: '127.0.0.1' });
  return {
    composed,
    staff,
    sql,
    async pairing(label, place = 1, language = 'en-US') {
      return (await staff('POST', 'pin-devices', { ...DOOR, label, place: String(place), language }))['data'] as { id: string; code: string };
    },
    async startCode(member) {
      return String(((await staff('POST', `pin-codes/${String(member)}/reset`, DOOR))['data'] as Doc)['code']);
    },
    async noted() {
      return (await staff('GET', 'pin-noted?addOn=rota&door=clock'))['data'] as Doc[];
    },
    taps: () => db.prepare('SELECT * FROM rota_taps ORDER BY id').all() as Doc[],
    async addOnIs(status) {
      await meta.db.updateTable('adminium_manifests').set({ status }).where('manifestKey', '=', 'rota').execute();
    },
    async guess(token, times) {
      await Promise.all(Array.from({ length: times }, (_, i) => composed.app.inject({ method: 'POST', url: '/x/pin/api/open', headers: { host: `127.0.0.1:${String(PORT)}`, origin: SERVER }, payload: { device: token, person: `nobody-${String(i)}`, pin: '0000' } })));
    },
    line(on) {
      cut = !on;
      if (cut) for (const socket of sockets) socket.destroy();
    },
    async close() {
      db.close();
      await composed.app.close().catch(() => undefined);
      await runtime.close().catch(() => undefined);
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
