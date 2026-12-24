// SPDX-License-Identifier: MIT
/**
 * PAGES THAT OPEN WITHOUT A SIGNAL, ON A REAL SERVER: the built server and
 * dashboard, composed in this process, behind a line this file can cut.
 *
 *  - an add-on (`rounds`) with a driver's page that says `offline`: its stops,
 *    kept on the phone, and a button whose save waits in the offline queue;
 *    and an office page that does not say it;
 *  - an app (`tours`) whose staff side says `offline` for one of its routes:
 *    plain DOM over the app kit's own files, as an app without React has them;
 *  - two drivers, a guide, and the owner.
 *
 * The line is a plain TCP relay in front of the server. `cut()` closes it: a
 * browser's page, its worker and its open sockets all lose the server at once,
 * which is what a phone in a cellar sees. `hang()` takes connections and never
 * answers: one bar of signal. `slow()` answers late, and `away()` is a proxy
 * whose server behind it restarts: it says 404 to everything.
 */
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer, connect, type Server, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { createFirstSuperAdmin, firstRun, rolesRepo, settingsRepo, userPrefsRepo, usersRepo } from '@adminium/meta';
import { composeServer, loadCliEnv, openRuntime } from '@adminium/server';

import { bundleOf } from './appBundle.js';

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- a reply read freely

interface SqliteDb {
  prepare(sql: string): { all(...args: unknown[]): unknown[]; run(...args: unknown[]): unknown };
  close(): void;
}
const BetterSqlite3 = createRequire(import.meta.url)('better-sqlite3') as new (file: string) => SqliteDb;
const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const distUrl = (rel: string): string => pathToFileURL(join(repoRoot, 'apps', 'server', 'dist', rel)).href;

export const PORT = Number(process.env['E2E_PORT'] ?? 4940);
export const SERVER = `http://localhost:${String(PORT)}`;
/** The server itself, behind the relay: reached while the line is cut. The browser's cookies are the same: they do not know ports. */
export const BEHIND = `http://localhost:${String(PORT + 1)}`;
export const STOPS_PAGE = '/add-ons/rounds/rounds-mine';
export const OFFICE_PAGE = '/add-ons/rounds/rounds-office';
export const STAFF = '/apps/tours/staff/';
const PASSWORD = 'adminium-e2e-offline-pass';
export const PEOPLE = { owner: 'e2e-offline-owner@adminium.local', ava: 'e2e-offline-ava@adminium.local', ben: 'e2e-offline-ben@adminium.local', guide: 'e2e-offline-guide@adminium.local' } as const;
export type Person = keyof typeof PEOPLE;

const pk = { ref: 'id', type: 'int', role: 'pk' };
const page = (ref: string, fallback: string, client: string) => ({ ref, title: { key: `rounds.${ref}`, fallback }, icon: 'list', client, nav: { group: 'library', order: 1 } });
const ROUNDS = (version: string) => ({
  kind: 'add-on',
  manifestVersion: 1,
  key: 'rounds',
  name: 'Rounds',
  version,
  publisher: { id: 'adminium', name: 'Adminium' },
  license: 'MIT',
  description: { key: 'rounds.d', fallback: 'A driver’s round.' },
  categories: ['data'],
  compatibility: { minAdminiumVersion: '0.4.12' },
  requiredSchema: {
    prefixed: true,
    tables: [
      {
        ref: 'stops',
        columns: [pk, { ref: 'name', type: 'text', maxLength: 80 }, { ref: 'state', type: 'enum', enum: ['planned', 'done'], default: 'planned' }, { ref: 'note', type: 'text', maxLength: 200, nullable: true }],
        states: { column: 'state', initial: 'planned', moves: { planned: ['done'] } },
      },
    ],
  },
  roles: [{ key: 'driver', name: 'Driver', permissions: ['table:@stops:read', 'table:@stops:update', 'page:@rounds-mine:view'] }],
  addOn: {
    hostApi: 2,
    attaches: [{ app: '*', range: '*' }],
    connect: { kind: 'none' },
    pages: [page('rounds-mine', 'My stops', 'dist/mine/page.js'), page('rounds-office', 'Office', 'dist/office/page.js')],
  },
});
const ROUNDS_WORD = { reads: ['stops'], hours: 36, rows: 500 };

const TOURS = {
  kind: 'app',
  manifestVersion: 1,
  key: 'tours',
  name: 'Tours',
  version: '1.0.0',
  publisher: { id: 'adminium', name: 'Adminium' },
  license: 'MIT',
  description: { key: 'tours.d', fallback: 'Guided tours.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: '0.4.12' },
  requiredSchema: { prefixed: true, tables: [{ ref: 'guests', label: 'Guests', columns: [pk, { ref: 'name', type: 'text', maxLength: 80 }] }] },
  // The guide opens the app's own screens and nothing of the dashboard.
  roles: [{ key: 'guide', name: 'Guide', screensOnly: true, permissions: ['table:@guests:read', 'app:@:staff'] }],
  pages: [{ ref: 'tours-guests', template: 'page-crud', title: { key: 'tours.t', fallback: 'Guests' }, nav: { group: 'library', icon: 'list', order: 1 }, bindings: { rows: 'guests' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
};
const TOURS_WORD = { routes: ['/today'], reads: ['guests'], hours: 36, rows: 500 };

/** The app kit's own files, as an app's build may carry them. */
function appKit(at: string): Record<string, string> {
  const dist = join(repoRoot, 'packages', 'app-kit', 'dist');
  const files: Record<string, string> = {};
  for (const name of ['offline.js', ...readdirSync(join(dist, 'offline')).map((one) => `offline/${one}`), 'staff/config.js', 'staff/session.js']) {
    if (name.endsWith('.js')) files[`${at}/${name}`] = readFileSync(join(dist, name), 'utf8');
  }
  return files;
}

/** The kit's queue inside the page's one file, as a bundler puts it there: a page's code comes as one file. */
const queueInside = (): string =>
  readFileSync(join(repoRoot, 'packages', 'app-kit', 'dist', 'offline.js'), 'utf8')
    .replace(/^export \{[^}]*\} from '[^']*';$/gm, '')
    .replace(/^export (?=const|function|async|class|let)/gm, '')
    .replace(/^\/\/# sourceMappingURL=.*$/gm, '');

/** The driver's page: plain ES on the host's React, as a built add-on page is. */
const MINE_JS = (version: string) => `${queueInside()}
const runtime = globalThis.__ADMINIUM_ADD_ON_RUNTIME__;
const React = runtime.react;
const h = React.createElement;
const { useKept, useQueueSession, OfflineBar, Card } = runtime.host.data;

export default function Mine() {
  const session = useQueueSession();
  const [queue, setQueue] = React.useState(null);
  const [, again] = React.useReducer((n) => n + 1, 0);
  React.useEffect(() => {
    const made = openQueue({ session, store: phoneStore(session.storeName), online: () => navigator.onLine });
    const off = made.subscribe(again);
    const stop = made.watch(window);
    setQueue(made);
    return () => { off(); stop(); };
  }, [session]);
  const stops = useKept('mine', { table: 'stops', sort: [{ column: 'id', direction: 'asc' }] });
  const pressed = new Set((queue ? queue.lines() : []).filter((line) => line.state === 'waiting' || line.state === 'sending').map((line) => line.op.id));
  return h('div', { className: 'p-4' },
    h('p', { 'data-testid': 'build' }, ${JSON.stringify(version)}),
    queue === null ? null : h(OfflineBar, { queue, asOf: stops.live ? null : stops.asOf, describe: (line) => 'Stop ' + line.op.id + ' delivered' }),
    h('p', { 'data-testid': 'live' }, stops.loading ? 'loading' : stops.live ? 'live' : stops.error ? stops.error.code : 'kept'),
    h('label', null, 'Note', h('input', { 'aria-label': 'Note' })),
    h('ul', null, stops.rows.map((row) => h('li', { key: row.id, 'data-testid': 'stop' }, row.name + ' ',
      h('span', { 'data-testid': 'state-' + row.id }, pressed.has(row.id) ? 'waits' : row.state),
      row.state === 'planned' && !pressed.has(row.id) && queue !== null
        ? h('button', { type: 'button', onClick: () => queue.add({ kind: 'deliver', op: { type: 'act', table: 'stops', id: row.id, action: 'done', from: 'planned' } }) }, 'Deliver ' + row.id)
        : null))));
}
`;
const OFFICE_JS = `const runtime = globalThis.__ADMINIUM_ADD_ON_RUNTIME__;
const h = runtime.react.createElement;
export default function Office() {
  const stops = runtime.host.data.useRecords('stops');
  return h('p', { 'data-testid': 'office' }, 'Office: ' + stops.rows.length + ' stops');
}
`;

/** The staff side: one page for every route, with the guests on it. */
const TOURS_HTML = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Tours</title></head><body><main><h1>Tours</h1><p id="state">starting</p><p id="as-of"></p><ul id="guests"></ul><div id="bar"></div></main><script type="module" src="/apps/tours/staff/assets/app.js"></script></body></html>';
const TOURS_JS = `import { openStaff } from './kit/offline.js';
const say = (id, text) => { document.getElementById(id).textContent = text; };
const opened = await openStaff({ base: '/apps/tours/staff/', pathname: location.pathname, now: () => new Date() });
if (opened.state === 'refused') say('state', 'Sign in again');
else if (opened.state === 'none') say('state', 'nothing kept');
else {
  const { document: config, page, folder } = opened;
  say('state', opened.state + (page === null ? ', not kept here' : ''));
  document.title = config.appName;
  if (page !== null) {
    const load = async () => {
      const reply = await fetch('/api/v1/data/' + config.connectionId + '/' + encodeURIComponent(config.tables.guests) + '?limit=100', { credentials: 'same-origin' });
      if (!reply.ok) throw Object.assign(new Error('refused'), { status: reply.status, code: (await reply.json().catch(() => null))?.error?.code });
      return (await reply.json()).data;
    };
    const show = (answer) => {
      document.getElementById('guests').replaceChildren(...answer.rows.map((row) => Object.assign(document.createElement('li'), { textContent: row.name })));
      say('as-of', answer.live ? '' : 'as of ' + answer.asOf.toISOString());
      return answer;
    };
    const kit = await import(config.kit.entry);
    const bar = await kit.mount('offline', document.getElementById('bar'), { locale: config.locale, dir: config.dir, keeps: page.keeps(), asOf: null });
    page.subscribe(() => { document.body.dataset.kept = page.state(); bar.update({ keeps: page.keeps(), newer: page.newer() }); });
    document.body.dataset.kept = page.state();
    try {
      const answer = show(await page.kept.ask('guests', load, { late: show }));
      bar.update({ asOf: answer.live ? null : answer.asOf });
    } catch (error) { say('state', 'refused ' + (error.status ?? 'no answer')); }
  }
}
`;

export interface OfflineWorld {
  /** Closes the line: every connection drops, and none is taken. */
  cut(): Promise<void>;
  /** Takes connections and never answers. */
  hang(): Promise<void>;
  /** Answers 404 for everything, as a reverse proxy does while its server restarts. */
  away(): Promise<void>;
  /** Every answer comes this much later (ms), on the line as it is. */
  slow(ms: number): void;
  /** The line again. */
  join(): Promise<void>;
  /** Requests that reached the server, `METHOD /path`, since the last `forget`. */
  asked(): readonly string[];
  forget(): void;
  stops(): { id: number; name: string; state: string }[];
  addStop(name: string): void;
  dropStop(name: string): void;
  /** Every role of this person's taken away, or given back. */
  roles(person: Person, on: boolean): Promise<void>;
  /** Every session of this person's ended. */
  endSessions(person: Person): Promise<void>;
  /** The language this person reads Adminium in. */
  language(person: Person, locale: string): Promise<void>;
  switchPages(on: boolean): Promise<void>;
  /** The add-on updated to a version whose page says so, through the update route. */
  update(version: string): Promise<void>;
  removeAddOn(): Promise<void>;
  close(): Promise<void>;
}

export const signInBody = (person: Person, more: Doc = {}): Doc => ({ email: PEOPLE[person], password: PASSWORD, ...more });

export async function startOfflineWorld(): Promise<OfflineWorld> {
  const dir = mkdtempSync(join(tmpdir(), 'adminium-offline-e2e-'));
  const sourceFile = join(dir, 'source.db');
  new BetterSqlite3(sourceFile).close();
  const inner = PORT + 1;
  const env = loadCliEnv({ ADMINIUM_SECRET: randomBytes(32).toString('hex') }, { port: inner, host: '127.0.0.1', dataDir: dir });
  const runtime = await openRuntime(env, { blockLoopback: false });
  const meta = runtime.metaStore.meta;
  const { hashPassword } = (await import(distUrl('auth/passwords.js'))) as { hashPassword: (password: string) => Promise<string> };
  await firstRun(meta);
  const passwordHash = await hashPassword(PASSWORD);
  await createFirstSuperAdmin(meta, { email: PEOPLE.owner, name: 'Dana Whitlock', passwordHash });
  for (const name of ['addOns.catalogEnabled', 'apps.catalogEnabled'] as const) await settingsRepo(meta).set(name, false, { updatedBy: null, at: Date.now() });

  type Store = { stage(pkg: { key: string; version: string; tarball: Uint8Array; expectedIntegrity: string }): Promise<unknown> };
  const { createAddOnStore } = (await import(distUrl('add-ons/store.js'))) as { createAddOnStore: (opts: { dataDir: string }) => Store };
  const { createAppStore } = (await import(distUrl('apps/store.js'))) as { createAppStore: (opts: { dataDir: string }) => Store };
  const stageRounds = async (version: string): Promise<void> => {
    const bundle = bundleOf({
      'package.json': JSON.stringify({ name: '@adminium-add-ons/rounds', version, type: 'module' }),
      'manifest.json': JSON.stringify(ROUNDS(version)),
      'dist/mine/page.js': MINE_JS(version),
      'dist/office/page.js': OFFICE_JS,
    });
    await createAddOnStore({ dataDir: env.ADMINIUM_DATA_DIR }).stage({ key: 'rounds', version, tarball: bundle.buffer, expectedIntegrity: bundle.integrity });
  };
  await stageRounds('1.0.0');
  const tours = bundleOf({ 'package.json': JSON.stringify({ name: '@adminium-apps/tours', version: '1.0.0' }), 'manifest.json': JSON.stringify(TOURS), 'staff/index.html': TOURS_HTML, 'staff/assets/app.js': TOURS_JS, ...appKit('staff/assets/kit') });
  await createAppStore({ dataDir: env.ADMINIUM_DATA_DIR }).stage({ key: 'tours', version: '1.0.0', tarball: tours.buffer, expectedIntegrity: tours.integrity });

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
  await composed.addOnsLoaded;

  const inject = async (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, cookie: string, payload?: unknown): Promise<Doc> => {
    const res = await composed.app.inject({ method, url, headers: { cookie }, ...(payload === undefined ? {} : { payload: payload as Doc }) });
    if (res.statusCode >= 300) throw new Error(`${method} ${url} → ${String(res.statusCode)} ${res.body}`);
    return res.body === '' ? {} : (res.json() as Doc);
  };
  const login = await composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: signInBody('owner') });
  const cookie = String([login.headers['set-cookie']].flat()[0]).split(';')[0]!;
  const connectionId = String((await inject('POST', '/api/v1/connections', cookie, { name: 'Harbour', engine: 'sqlite', dsn: `sqlite:${sourceFile}` }))['id']);
  const plan = (await inject('POST', '/api/v1/apps/plan', cookie, { key: 'tours', version: '1.0.0', connectionId }))['plan'] as Doc;
  await inject('POST', '/api/v1/apps/install', cookie, { key: 'tours', version: '1.0.0', connectionId, planChecksum: plan['checksum'] });
  await inject('POST', '/api/v1/add-ons', cookie, { key: 'rounds', version: '1.0.0', attachTo: ['tours'], connectionId });

  /**
   * The word itself, written into the installed manifests: it needs the
   * release this branch becomes, which an install from this branch refuses.
   */
  const sayOffline = async (): Promise<void> => {
    for (const row of await meta.db.selectFrom('adminium_manifests').select(['id', 'manifest']).execute()) {
      const doc = (typeof row.manifest === 'string' ? JSON.parse(row.manifest) : row.manifest) as Doc;
      doc['compatibility'].minAdminiumVersion = '0.4.17';
      if (doc['key'] === 'rounds') doc['addOn'].pages[0].offline = ROUNDS_WORD;
      if (doc['key'] === 'tours') doc['frontends'][0].offline = TOURS_WORD;
      await meta.db.updateTable('adminium_manifests').set({ manifest: JSON.stringify(doc) } as never).where('id', '=', row.id).execute();
    }
  };
  await sayOffline();

  const ids: Record<string, string> = {};
  const grants: Record<string, string> = { ava: 'driver', ben: 'driver', guide: 'guide' };
  const roles = Object.fromEntries((await rolesRepo(meta).list()).map((role) => [role.name.toLowerCase(), role.id]));
  for (const [who, role] of Object.entries(grants)) {
    const user = await usersRepo(meta).create({ email: PEOPLE[who as Person], name: who === 'ava' ? 'Ava Reyes' : who === 'ben' ? 'Ben Ortiz' : 'Gwen Hale', passwordHash } as never);
    ids[who] = user.id;
    await rolesRepo(meta).assignToUser(user.id, roles[role]!);
  }
  const tables: Record<string, string> = {};
  for (const row of await meta.db.selectFrom('adminium_app_tables').select(['appKey', 'ref', 'tableName']).execute()) tables[`${row.appKey}:${row.ref}`] = row.tableName;
  const db = new BetterSqlite3(sourceFile);
  const [stops, guests] = [tables['rounds:stops']!, tables['tours:guests']!];
  for (const name of ['Harbour Cafe', 'Second Wind', 'Third Coast']) db.prepare(`INSERT INTO ${stops} (name, state) VALUES (?, 'planned')`).run(name);
  for (const name of ['Priya Nair', 'Tomas Lind']) db.prepare(`INSERT INTO ${guests} (name) VALUES (?)`).run(name);

  const asked: string[] = [];
  composed.app.server.prependListener('request', (request: { method?: string; url?: string }) => void asked.push(`${request.method ?? ''} ${request.url ?? ''}`));
  await composed.app.listen({ port: inner, host: '127.0.0.1' });

  // The line.
  const sockets = new Set<Socket>();
  let line: Server | null = null;
  const down = async (): Promise<void> => {
    const old = line;
    line = null;
    if (old === null) return;
    const closed = new Promise<void>((done) => old.close(() => done()));
    for (const socket of sockets) socket.destroy();
    await closed;
  };
  let late = 0;
  const up = async (how: 'answers' | 'hangs' | 'away'): Promise<void> => {
    await down();
    const next = createServer((socket) => {
      sockets.add(socket);
      socket.on('close', () => sockets.delete(socket));
      socket.on('error', () => socket.destroy());
      if (how === 'hangs') return;
      if (how === 'away') {
        const page = '404 page not found\n';
        socket.once('data', () => socket.end(`HTTP/1.1 404 Not Found\r\ncontent-type: text/plain; charset=utf-8\r\ncontent-length: ${String(page.length)}\r\nconnection: close\r\n\r\n${page}`));
        return;
      }
      const through = connect({ port: inner, host: '127.0.0.1' });
      through.on('error', () => socket.destroy());
      through.on('close', () => setTimeout(() => socket.destroy(), late));
      socket.on('close', () => through.destroy());
      socket.pipe(through);
      through.on('data', (bytes: Buffer) => {
        if (late === 0) socket.write(bytes);
        else setTimeout(() => void (socket.destroyed || socket.write(bytes)), late);
      });
    });
    // Both of the names `localhost` may mean.
    await new Promise<void>((done) => next.listen(PORT, 'localhost', done));
    line = next;
  };
  await up('answers');

  return {
    cut: down,
    hang: () => up('hangs'),
    away: () => up('away'),
    slow: (ms) => {
      late = ms;
    },
    join: () => up('answers'),
    asked: () => asked,
    forget: () => void asked.splice(0),
    stops: () => db.prepare(`SELECT id, name, state FROM ${stops} ORDER BY id`).all() as { id: number; name: string; state: string }[],
    addStop: (name) => void db.prepare(`INSERT INTO ${stops} (name, state) VALUES (?, 'planned')`).run(name),
    dropStop: (name) => void db.prepare(`DELETE FROM ${stops} WHERE name = ?`).run(name),
    async roles(person, on) {
      const role = roles[grants[person]!]!;
      if (on) await rolesRepo(meta).assignToUser(ids[person]!, role);
      else await meta.db.deleteFrom('adminium_user_roles').where('userId', '=', ids[person]!).execute();
    },
    async endSessions(person) {
      await meta.db.deleteFrom('adminium_sessions').where('userId', '=', ids[person]!).execute();
    },
    async language(person, locale) {
      await userPrefsRepo(meta).set(ids[person]!, { locale } as never);
    },
    async switchPages(on) {
      await settingsRepo(meta).set('offline.pages', on, { updatedBy: null, at: Date.now() });
    },
    async update(version) {
      await stageRounds(version);
      const next = (await inject('POST', '/api/v1/add-ons/rounds/update/plan', cookie, { to: version }))['plan'] as Doc;
      await inject('POST', '/api/v1/add-ons/rounds/update', cookie, { to: version, planChecksum: next['checksum'] });
      await sayOffline();
    },
    async removeAddOn() {
      await inject('DELETE', '/api/v1/add-ons/rounds', cookie, {});
    },
    async close() {
      await down();
      db.close();
      await composed.app.close().catch(() => undefined);
      await runtime.close().catch(() => undefined);
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
