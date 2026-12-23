// SPDX-License-Identifier: MIT
/**
 * Nothing of one visitor of a public demo reaches another: one of them does
 * everything the demo lets them, each word of it marked, and then
 *
 *  - every GET this server has is asked by another visitor, by somebody with
 *    no copy, and by the one it belongs to, with the ids that were made: only
 *    the last may be shown the mark;
 *  - the content everybody starts from, the other visitor's database and the
 *    files on the disk are read whole;
 *  - whatever the process still holds in a Map or a Set is looked through: a
 *    memory that outlives its request and is not kept per visitor
 *    (`demo/per-visitor.ts`) is named here, with the line that wrote it.
 *
 * And nothing leaves the server: every connection it opens meanwhile is to the
 * database.
 *
 * A new route is asked as soon as it is registered. Runs with TEST_POSTGRES_URL.
 */
import { readdir, readFile } from 'node:fs/promises';
import { Socket } from 'node:net';
import { join } from 'node:path';
import { inspect } from 'node:util';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';

import type { LightMyRequestResponse } from 'fastify';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { currentVisitor, runAs, type Visitor } from '../src/demo/context.js';
import type { ControlPool } from '../src/demo/copies.js';
import { enqueueEmail } from '../src/email/send.js';
import { enqueueMembershipsDaily } from '../src/memberships/daily.js';
import { openControlPool } from '../src/meta/store.js';
import { appsInTemplate, usedBy, type DemoApps } from './demo-apps.helpers.js';
import { Browser, DEMO_TEST_URL, DemoServer, ORIGIN } from './demo-server.js';
import { routeTable } from './helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: '0.4.13' }));

const MARK = 'zqxmark';
/** Finds the mark without being it: an answer that says back what was searched for shows nobody's words. */
const PART = 'zqxmar';

/** Every Map and Set written to in `who`'s context with the mark in its key or value, and the line that did it. */
function watchMemories(who: () => Visitor | null): { stop(): void; alive(): string[] } {
  const [mapSet, setAdd] = [Map.prototype.set, Set.prototype.add];
  const written: { ref: WeakRef<object>; where: string }[] = [];
  let looking = false;
  const note = (store: object, held: unknown[]): void => {
    const visitor = who();
    if (looking || visitor === null || currentVisitor() !== visitor) return;
    looking = true;
    try {
      const text = held.map((one) => (typeof one === 'string' ? one : inspect(one, { depth: 4, maxArrayLength: 20, maxStringLength: 2_000, breakLength: Infinity }))).join(' ');
      if (!text.includes(MARK)) return;
      const stack = (new Error().stack ?? '').split('\n').slice(3);
      if (stack[0]?.includes('/demo/per-visitor') === true) return;
      written.push({ ref: new WeakRef(store), where: stack.find((line) => line.includes('/src/'))?.trim() ?? stack[0]?.trim() ?? 'somewhere' });
    } finally {
      looking = false;
    }
  };
  Map.prototype.set = function set(this: Map<unknown, unknown>, key: unknown, value: unknown) {
    note(this, [key, value]);
    return mapSet.call(this, key, value);
  };
  Set.prototype.add = function add(this: Set<unknown>, value: unknown) {
    note(this, [value]);
    return setAdd.call(this, value);
  };
  return {
    stop() {
      Map.prototype.set = mapSet;
      Set.prototype.add = setAdd;
    },
    alive() {
      setFlagsFromString('--expose-gc');
      const collect = runInNewContext('gc') as () => void;
      for (let i = 0; i < 3; i += 1) collect();
      return [...new Set(written.filter(({ ref }) => (ref.deref() as Map<unknown, unknown> | undefined)?.size ?? 0).map(({ where }) => where))].sort();
    },
  };
}

/** Where this process opens a connection to, but for the database's own port. */
function watchConnections(database: string): { stop(): void; elsewhere: string[] } {
  const own = String(new URL(database).port || 5432);
  const elsewhere: string[] = [];
  const connect = Socket.prototype.connect;
  Socket.prototype.connect = function watched(this: Socket, ...args: unknown[]) {
    const [first, second] = args.flat(1) as [{ port?: unknown; host?: unknown; path?: unknown } | number | string, unknown];
    const { port, host, path } = typeof first === 'object' ? first : { port: first, host: second, path: undefined };
    if (String(port) !== own) elsewhere.push(String(path ?? `${String(host)}:${String(port)}`));
    return (connect as (...all: unknown[]) => Socket).apply(this, args);
  } as typeof connect;
  return { elsewhere, stop: () => void (Socket.prototype.connect = connect) };
}

/** Every table of a database: its rows with the mark, and a sum over all of them. */
async function readWhole(pool: ControlPool): Promise<{ marked: string[]; sums: Record<string, string> }> {
  const { rows } = await pool.query(`select quote_ident(schemaname) || '.' || quote_ident(tablename) as name from pg_tables where schemaname not in ('pg_catalog', 'information_schema')`);
  const marked: string[] = [];
  const sums: Record<string, string> = {};
  for (const { name } of rows as { name: string }[]) {
    const [found] = (await pool.query(`select count(*) filter (where t::text like '%${MARK}%') as marked, coalesce(sum(hashtext(t::text)::bigint), 0) as sum from ${name} t`)).rows as { marked: string; sum: string }[];
    if (Number(found?.marked) > 0) marked.push(name);
    sums[name] = String(found?.sum);
  }
  return { marked, sums };
}

describe.skipIf(DEMO_TEST_URL === undefined)('what one visitor of a demo does', () => {
  const server = new DemoServer();
  let ada: Browser;
  let ben: Browser;
  let who: Visitor | null = null;
  let memories: ReturnType<typeof watchMemories>;
  let connections: ReturnType<typeof watchConnections>;
  let apps: DemoApps;
  let rows: { table: string; id: string }[] = [];
  let deafen: () => void;
  /** What the demo itself reports: setup written by a visitor's request, work that failed. */
  const heard: string[] = [];
  let shared: ControlPool;
  let before: Record<string, string>;
  /** What was made, by the name a route calls it. */
  const made = new Map<string, string[]>();
  const keep = (name: string, id: unknown): string => {
    if (typeof id === 'string' || typeof id === 'number') made.set(name, [...(made.get(name) ?? []), String(id)]);
    return String(id);
  };

  beforeAll(async () => {
    // One visitor asks some thousand questions in a few seconds here: with the ordinary limits most are refused, and prove nothing.
    await server.setUp({ ADMINIUM_RATE_LIMIT_SCALE: '100' }, async (maker) => {
      apps = await appsInTemplate(server, maker);
    });
    shared = await openControlPool(server.at(server.shop));
    before = (await readWhole(shared)).sums;
    [ada, ben] = [new Browser(server, '192.0.2.41'), new Browser(server, '192.0.2.42')];
    await ada.signIn();
    await ben.signIn();
    who = server.demo.copies.visitor(ada.jar.get('adminium_demo') as string);
    memories = watchMemories(() => who);
    connections = watchConnections(DEMO_TEST_URL as string);
    deafen = server.demo.start((error, what) => heard.push(`${what}: ${String(error)}`));
  }, 240_000);
  afterAll(async () => {
    memories.stop();
    connections.stop();
    deafen();
    await shared.end();
    await server.tearDown();
  }, 60_000);

  it('is done: records, files, exports, a mail, a guest’s order, their own view', async () => {
    const table = `/api/v1/data/${server.connection}/things`;
    const idOf = (body: Record<string, unknown>) => ((body['data'] as Record<string, unknown> | undefined) ?? body)['id'];
    const ok = async (...sent: Parameters<Browser['send']>) => {
      const answer = await ada.send(...sent);
      expect(answer.status, `${sent[0]} ${sent[1]} ${JSON.stringify(answer.body)}`).toBeLessThan(300);
      return answer.body;
    };
    const first = keep('row', idOf(await ok('POST', table, { values: { name: `${MARK} one` } })));
    const second = keep('row', idOf(await ok('POST', table, { values: { name: `${MARK} two` } })));
    await ok('PATCH', `${table}/${first}`, { values: { name: `${MARK} three` } });
    await ok('DELETE', `${table}/${second}`);
    await ok('GET', `${table}?q=${MARK}`);
    await ok('GET', `/api/v1/search?q=${MARK}`);
    const asked = await ada.raw('POST', '/api/v1/public/records/things', { values: { name: `${MARK} of a guest` } }, { authorization: `Bearer ${server.pageKey}`, origin: ORIGIN });
    expect(asked.statusCode, asked.body).toBeLessThan(300);

    const picture = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
    const upload = await ada.raw('POST', `/api/v1/files?filename=${MARK}.png&connectionId=${server.connection}`, picture as unknown as object, { 'content-type': 'image/png' });
    expect(upload.statusCode, upload.body).toBeLessThan(300);
    keep('file', idOf(upload.json()));

    const answer = await ok('POST', '/api/v1/exports', { connectionId: server.connection, source: { kind: 'table', table: 'things' }, format: 'csv' });
    const id = keep('export', idOf(answer));
    await expect.poll(async () => ((await ada.send('GET', `/api/v1/exports/${id}`)).body['data'] as { status: string }).status, { timeout: 15_000 }).toBe('ready');

    const { meta } = server.runtime.metaStore;
    rows = await usedBy(server, ada, apps, MARK);
    // Every schedule too, once for each of them.
    for (const name of server.composed.jobs.scheduler.names()) await server.demo.background.each(() => server.composed.jobs.scheduler.trigger(name));
    await server.demo.background.look();
    // What the apps wrote is kept as every mail is: the workshop's thanks and its news, which goes without the link
    // nobody could open here, and that the member's letter came. The message that needs the link is not written.
    await expect.poll(async () => (await ada.send('GET', '/x/demo/latest')).body['count'], { timeout: 15_000 }).toBe(3);
    const messages = (await ada.send('GET', `/api/v1/data/${server.connection}/${apps.t('workshop', 'messages')}`)).body['data'] as { kind: string; status: string; error: string | null }[];
    expect(messages.map(({ kind, status }) => [kind, status]).sort()).toEqual([['job_news', 'sent'], ['job_ready', 'skipped'], ['thanks', 'sent']]);
    expect(messages.find(({ kind }) => kind === 'job_news')?.error).toContain('Sent without its status link');

    // What only a schedule a demo has no use for would start, asked for all the same: the hourly run over the memberships, and the books.
    const { jobs, books } = server.composed;
    expect(books.demo, 'the practice books, which are one for the whole server').toBeNull();
    await runAs(who, async () => {
      await enqueueMembershipsDaily({ meta }, (input) => jobs.enqueue(input), Date.now());
      await books.sends.tick();
      await books.sends.lookTick();
    });
    server.demo.background.wake(who as Visitor);
    await server.demo.background.look();
    await runAs(who, async () => {
      const queued = await meta.db.selectFrom('adminium_jobs').select(['kind', 'status', 'lastError']).execute();
      expect(queued.filter(({ status }) => status === 'failed')).toEqual([]);
      expect(queued.map(({ kind }) => kind)).toEqual(expect.arrayContaining(['memberships.daily', 'outside-sends.channel', 'outside-sends.look']));
    });

    // Last, so that the newest one is theirs.
    const job = await runAs(who, () => enqueueEmail({ meta, secret: server.env.ADMINIUM_SECRET }, { to: `${MARK}@example.com`, templateKey: 'password-reset', vars: { appName: MARK, name: MARK, resetUrl: `https://x.example/${MARK}`, expiresInMinutes: '30' } }));
    keep('job', job?.id);
    server.demo.background.wake(who as Visitor);
    await expect.poll(async () => (await ada.send('GET', '/x/demo/latest')).body['message'], { timeout: 15_000 }).toMatchObject({ subject: expect.stringContaining(MARK) as string });
    keep('message', (await ada.send('GET', '/x/demo/latest')).body['newest']);
  }, 120_000);

  it('is shown to nobody else by any address of this server', async () => {
    const ids = [...new Set([...made.values()].flat())];
    const routes = [...routeTable(server.composed.app)]
      .filter(([path, methods]) => methods.has('GET') && !/\/events$|^\/ws/.test(path))
      .map(([path]) => path)
      .sort();
    expect(routes.length).toBeGreaterThan(300);
    const urls = new Set<string>();
    /** One address of each route: the others differ from it in an id alone. */
    const firsts = new Set<string>();
    for (const route of routes) {
      const known = urls.size;
      const params = route.match(/:[^/]+|\*/g) ?? [];
      // A connection where it is asked for, a table where that is; each thing that was made in turn for the rest.
      // A record's address is asked with a record's id: a text where the key is a number is another matter.
      for (const id of params.length === 0 ? [''] : route.startsWith('/api/v1/data/') ? (made.get('row') ?? []) : ids) {
        urls.add(route.replace(/:[^/]+|\*/g, (name) => (/conn/i.test(name) ? server.connection : /table|ref/i.test(name) ? 'things' : id)));
      }
      if (params.length > 0 && /connection/i.test(route) && !route.startsWith('/api/v1/data/')) urls.add(route.replace(/:[^/]+|\*/g, (name) => (/table|ref/i.test(name) ? 'things' : server.connection)));
      const added = [...urls].slice(known);
      if (added.length > 0) firsts.add(added[added.length - 1] as string);
    }
    for (const { table, id } of rows) for (const path of [table, `${table}/${id}`, `${table}/${id}/history`]) urls.add(`/api/v1/data/${server.connection}/${path}`);
    for (const id of [...apps.members, apps.books]) for (const route of routes) if (/memberships?\/:|\/books\//.test(route)) urls.add(route.replace(/:[^/]+/g, id));
    const job = rows.find(({ table }) => table === apps.t('workshop', 'jobs')) as { table: string; id: string };
    const row = made.get('row')?.[0] ?? '';
    const here = `connectionId=${server.connection}`;
    const queries = ['limit=50', here, `${here}&table=things`, `q=${PART}`, `${here}&q=${PART}`, `connection=${server.connection}&table=things&row=${row}`, `connection=${server.connection}&table=${job.table}&row=${job.id}`, 'from=2020-01-01&to=2100-01-01'];

    const shows = (response: LightMyRequestResponse): boolean => response.rawPayload.includes(MARK) || JSON.stringify(response.headers).includes(MARK);
    const nobody = new Browser(server, '192.0.2.43');
    const shown = { ada: new Set<string>(), ben: [] as string[], nobody: [] as string[], broken: [] as string[] };
    let address = 0;
    /** Another network for each request: the limits count them, and this is not about those. */
    const ip = () => `198.18.${String((address += 1) >> 8)}.${String(address & 255)}`;
    /** Asked by all three; false when the address itself is refused, whatever is asked of it. */
    const ask = async (url: string): Promise<boolean> => {
      const headers: Record<string, string> = url.startsWith('/api/v1/public/') ? { authorization: `Bearer ${server.pageKey}`, origin: ORIGIN } : {};
      // The one it belongs to first, so that whatever remembers an answer remembers theirs.
      const mine = await ada.raw('GET', url, undefined, headers, ip());
      if (shows(mine)) shown.ada.add(url.split('?')[0] as string);
      for (const [name, browser] of [['ben', ben], ['nobody', nobody]] as const) {
        const response = await browser.raw('GET', url, undefined, headers, ip());
        if (shows(response)) shown[name].push(url);
        if ([429, 500].includes(response.statusCode)) shown.broken.push(`${String(response.statusCode)} ${url}`);
      }
      return mine.statusCode !== 403 && !mine.body.includes('Request params failed validation');
    };
    const left = [...urls].filter((url) => !/logout|sign-out/.test(url));
    await Promise.all(Array.from({ length: 8 }, async () => {
      for (let url = left.pop(); url !== undefined; url = left.pop()) {
        if ((await ask(url)) && firsts.has(url)) for (const query of queries) await ask(`${url}?${query}`);
      }
    }));
    expect(shown.ben).toEqual([]);
    expect(shown.nobody).toEqual([]);
    expect(shown.broken).toEqual([]);
    // The one it belongs to is shown it, so the questions above were real ones.
    const seen = [...shown.ada].map((url) => ids.reduce((path, id) => path.split('/').map((part) => (part === id ? ':id' : part)).join('/'), url).replaceAll(server.connection, ':connection').replace(/(public\.(?:workshop|studio)_[a-z_]+)\/\d+/, '$1/:id'));
    expect([...new Set(seen)].sort()).toMatchSnapshot();
  }, 300_000);

  it('is in no database but their own, and changed nothing everybody starts from', async () => {
    const after = await readWhole(shared);
    expect(after.marked).toEqual([]);
    expect(heard, 'nor anybody\'s setup').toEqual([]);
    expect(Object.keys(before).filter((table) => before[table] !== after.sums[table])).toEqual([]);
    const other = server.demo.copies.visitor(ben.jar.get('adminium_demo') as string) as Visitor;
    for (const [database, expected] of [[other.database, false], [(who as Visitor).database, true], [server.template, false]] as const) {
      const pool = await openControlPool(server.at(database));
      expect((await readWhole(pool)).marked.length > 0, database).toBe(expected);
      await pool.end();
    }
    const files = await readdir(server.dir, { recursive: true, withFileTypes: true });
    const elsewhere = files.filter((file) => file.isFile() && !file.parentPath.includes((who as Visitor).id));
    for (const file of elsewhere) {
      const path = join(file.parentPath, file.name);
      expect(path.includes(MARK) || (await readFile(path)).includes(MARK), path).toBe(false);
    }
  });

  it('is in no memory of the server that is not theirs', () => {
    memories.stop();
    expect(memories.alive()).toEqual([]);
  });

  it('went nowhere but into the database', () => {
    connections.stop();
    expect([...new Set(connections.elsewhere)]).toEqual([]);
  });

  it('is gone with their copy', async () => {
    await server.demo.copies.sweep();
    const { id, database } = who as Visitor;
    expect(await server.databases()).toContain(database);
    // As it goes when its time is over.
    const control = await openControlPool(server.at(server.control));
    await control.query('update demo_visitors set used_at = 0, made_at = 0 where database = $1', [database]);
    await control.end();
    await server.stop();
    await server.start(server.env);
    await server.demo.copies.sweep();
    expect(await server.databases()).not.toContain(database);
    expect(await readdir(join(server.dir, 'demo')).catch(() => [])).not.toContain(id);
  }, 60_000);
});
