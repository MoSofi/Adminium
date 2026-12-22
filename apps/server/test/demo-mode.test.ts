// SPDX-License-Identifier: MIT
/**
 * A public demo (`ADMINIUM_DEMO_MODE`) on a whole server and a real
 * PostgreSQL: each visitor in a database of their own, the content everybody
 * starts from written by nobody, the setup locked, and copies that end.
 *
 * Runs with TEST_POSTGRES_URL, whose login may make databases.
 */
import { randomBytes } from 'node:crypto';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { get as httpGet, type IncomingMessage } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { firstRun, settingsRepo, usersRepo } from '@adminium/meta';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { openRuntime, type CliRuntime } from '../src/cli/runtime.js';
import { composeServer, type ComposedServer } from '../src/compose.js';
import { runIntrospection } from '../src/connections/introspect.js';
import { enforceProfile, type Env } from '../src/config/env.js';
import { COPIES_PER_HOUR, createDemoCopies, IDLE_MS, LIFE_MS, type ControlPool, type DemoCopies, type DemoCopiesOptions } from '../src/demo/copies.js';
import { ABOUT_MS, DEMO_SCHEDULES } from '../src/demo/background.js';
import { currentVisitor, runAs } from '../src/demo/context.js';
import { seedBuiltinEmailTemplates } from '../src/email/builtins.js';
import { DEMO_MAIL_FROM } from '../src/demo/outbox.js';
import { emailSenderReady } from '../src/email/send-ready.js';
import { enqueueEmail } from '../src/email/send.js';
import { dsnFor } from '../src/demo/routing.js';
import { checkSmtpHost, createSmtpTransport, emailSecretKey, resolveSmtpConfig } from '../src/email/config.js';
import { openControlPool } from '../src/meta/store.js';
import { makeEnv, TEST_SECRET } from './helpers.js';

const URL_ = process.env['TEST_POSTGRES_URL'] || undefined;
const PASSWORD = 'a-long-enough-test-password-1!';
const OWNER = { email: 'owner@example.com', password: PASSWORD };
const ORIGIN = 'https://shop.demo.example.com';
const ACCOUNTS = [{ label: 'Owner', ...OWNER }];

interface Answer {
  status: number;
  body: Record<string, unknown>;
  cookies: { name: string; value: string }[];
  setCookie: string;
}

describe.skipIf(URL_ === undefined)('a public demo', () => {
  const run = randomBytes(4).toString('hex');
  const [shop, template, control] = [`demot_${run}_shop`, `demot_${run}_template`, `demot_${run}_control`];
  const at = (database: string): string => dsnFor(URL_ as string, { database, readOnly: false });
  let admin: ControlPool;
  let dir: string;
  let env: Env;
  let runtime: CliRuntime;
  let composed: ComposedServer;
  let connection: string;
  /** The publishable key the shop's own pages carry. */
  let pageKey: string;

  async function start(from: Env): Promise<void> {
    runtime = await openRuntime(from);
    await firstRun(runtime.metaStore.meta);
    composed = await composeServer({
      env: from,
      metaStore: runtime.metaStore,
      manager: runtime.manager,
      runService: runtime.runService,
      applyService: runtime.applyService,
      allowed: runtime.allowed,
      ...(runtime.demo === undefined ? {} : { demo: runtime.demo }),
      logger: false,
      telemetry: false,
    });
    await composed.app.ready();
    await composed.addOnsLoaded;
  }
  async function stop(): Promise<void> {
    await composed.app.close();
    await runtime.close();
  }

  /** One browser: its cookies, its token, its address. */
  class Browser {
    readonly jar = new Map<string, string>();
    csrf = '';
    constructor(readonly ip: string) {}
    async send(method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', url: string, payload?: object, headers: Record<string, string> = {}): Promise<Answer> {
      const response = await composed.app.inject({
        method,
        url,
        remoteAddress: this.ip,
        headers: { host: 'shop.demo.example.com', cookie: [...this.jar].map(([name, value]) => `${name}=${value}`).join('; '), ...(this.csrf === '' ? {} : { 'x-csrf-token': this.csrf }), ...headers },
        ...(payload === undefined ? {} : { payload }),
      });
      for (const cookie of response.cookies) this.jar.set(cookie.name, cookie.value);
      return {
        status: response.statusCode,
        body: response.headers['content-type']?.toString().startsWith('application/json') === true ? response.json<Record<string, unknown>>() : {},
        cookies: response.cookies,
        setCookie: [response.headers['set-cookie'] ?? []].flat().join('\n'),
      };
    }
    async signIn(): Promise<Answer> {
      const answer = await this.send('POST', '/api/v1/auth/login', OWNER);
      expect(answer.status, JSON.stringify(answer.body)).toBe(200);
      this.csrf = String((((await this.send('GET', '/api/v1/bootstrap')).body['data'] ?? {}) as Record<string, unknown>)['csrfToken']);
      return answer;
    }
    async things(): Promise<string[]> {
      const answer = await this.send('GET', `/api/v1/data/${connection}/things?limit=50`);
      expect(answer.status, JSON.stringify(answer.body)).toBe(200);
      return (answer.body['data'] as { name: string }[]).map((row) => row.name).sort();
    }
  }

  const databases = async (): Promise<string[]> =>
    (await admin.query('select datname from pg_database where starts_with(datname, $1) order by 1', [`demo_${template}_`])).rows.map((row) => String(row['datname']));

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'demo-mode-'));
    admin = await openControlPool(URL_ as string);
    for (const name of [shop, control]) await admin.query(`create database "${name}"`);
    const seed = await openControlPool(at(shop));
    await seed.query('create table things (id serial primary key, name text not null)');
    await seed.query(`insert into things (name) values ('first'), ('second')`);
    await seed.end();

    const host = `${new URL(URL_ as string).hostname}:${new URL(URL_ as string).port || '5432'}`;
    const base = { ADMINIUM_META_URL: at(shop), ADMINIUM_DATA_DIR: dir, ADMINIUM_DATABASE_HOSTS: host, HOST: '127.0.0.1', ADMINIUM_PUBLIC_API_ORIGINS: ORIGIN };
    // The template is made as an operator makes it: an ordinary server set up on it, then stopped.
    await start(makeEnv(base));
    const set = await composed.app.inject({ method: 'POST', url: '/api/v1/setup/super-admin', payload: { ...OWNER, name: 'Owner' } });
    expect(set.statusCode, set.body).toBe(201);
    const maker = new Browser('192.0.2.1');
    await maker.signIn();
    const made = await maker.send('POST', '/api/v1/connections', { name: 'shop', engine: 'postgres', dsn: at(shop) });
    expect(made.status, JSON.stringify(made.body)).toBeLessThan(300);
    connection = String(made.body['id'] ?? (made.body['data'] as { id?: string } | undefined)?.id);
    await runIntrospection({ manager: runtime.manager, meta: runtime.metaStore.meta, connectionId: connection });
    await maker.things();
    await settingsRepo(runtime.metaStore.meta).set('publicApi.enabled', true);
    const key = await maker.send('POST', '/api/v1/public-keys', { name: 'Pages', connectionId: connection, access: [{ ref: 'things', methods: ['GET', 'POST'] }] });
    expect(key.status, JSON.stringify(key.body)).toBe(201);
    pageKey = String(key.body['token']);
    // A template made on a server with mail and a model set up: neither is reached from a demo.
    const mail = await maker.send('PUT', '/api/v1/settings/email', { smtp: { host: 'smtp.example.com', port: 587, user: '', from: 'Shop <shop@example.com>', secure: false } });
    expect(mail.status, JSON.stringify(mail.body)).toBe(200);
    expect(await resolveSmtpConfig(runtime.metaStore.meta, emailSecretKey(TEST_SECRET))).toMatchObject({ host: 'smtp.example.com' });
    await seedBuiltinEmailTemplates(runtime.metaStore.meta);
    await stop();
    await admin.query(`create database "${template}" template "${shop}"`);

    env = enforceProfile(
      makeEnv({
        ...base,
        ADMINIUM_DEMO_MODE: 'on',
        ADMINIUM_PUBLIC_ORIGIN: 'https://shop.demo.example.com',
        ADMINIUM_DEMO_CONTROL_URL: at(control),
        ADMINIUM_DEMO_TEMPLATE: template,
        ADMINIUM_DEMO_ACCOUNTS: JSON.stringify(ACCOUNTS),
        ADMINIUM_DEMO_MAX_COPIES: '20',
      }),
    );
    await start(env);
  }, 120_000);

  afterAll(async () => {
    await stop().catch(() => undefined);
    for (const name of [...(await databases()), shop, template, control]) await admin.query(`drop database if exists "${name}" with (force)`);
    await admin.end();
    await rm(dir, { recursive: true, force: true });
  }, 60_000);

  it('gives nobody a copy for looking around', async () => {
    const before = await databases();
    const guest = new Browser('192.0.2.10');
    expect((await guest.send('GET', '/api/v1/system/info')).body).toMatchObject({ demo: { accounts: ACCOUNTS }, smtpConfigured: true, networkFeaturesAllowed: false });
    expect((await guest.send('GET', '/api/v1/bootstrap')).cookies.map((cookie) => cookie.name)).not.toContain('adminium_demo');
    // The shop's own pages, read before anybody has a copy: nothing is noted down on the way, a key's last use included.
    for (let i = 0; i < 2; i += 1) {
      const list = await guest.send('GET', '/api/v1/public/records/things', undefined, { authorization: `Bearer ${pageKey}`, origin: ORIGIN });
      expect(list.status, JSON.stringify(list.body)).toBe(200);
      expect((list.body['data'] as unknown[]).length).toBe(2);
    }
    expect(await databases()).toEqual(before);
  });

  it('gives each visitor their own copy at the first thing they change, and neither sees the other', async () => {
    const [ada, ben] = [new Browser('192.0.2.11'), new Browser('192.0.2.12')];
    const signedIn = await ada.signIn();
    expect(signedIn.setCookie).toMatch(/adminium_demo=[\w-]{43}; Path=\/; Max-Age=86400; HttpOnly; SameSite=Lax; Secure/);
    await ben.signIn();
    expect(await ada.things()).toEqual(['first', 'second']);
    const added = await ada.send('POST', `/api/v1/data/${connection}/things`, { values: { name: 'of Ada' } });
    expect(added.status, JSON.stringify(added.body)).toBe(201);
    expect((await ben.send('POST', `/api/v1/data/${connection}/things`, { values: { name: 'of Ben' } })).status).toBe(201);
    expect(await ada.things()).toEqual(['first', 'of Ada', 'second']);
    expect(await ben.things()).toEqual(['first', 'of Ben', 'second']);

    const shared = await openControlPool(at(shop));
    expect((await shared.query('select name from things order by id')).rows).toEqual([{ name: 'first' }, { name: 'second' }]);
    // No session either: what signing in wrote is in the copies alone.
    const sessions = Number((await shared.query(`select count(*)::int as n from adminium_sessions`)).rows[0]?.['n']);
    await shared.end();
    const mine = await openControlPool(at((await databases())[0] as string));
    expect(Number((await mine.query(`select count(*)::int as n from adminium_sessions`)).rows[0]?.['n'])).toBe(sessions + 1);
    await mine.end();
  });

  it('keeps parallel requests of many visitors apart', async () => {
    const many = await Promise.all(
      Array.from({ length: 4 }, async (_, i) => {
        const browser = new Browser(`198.51.100.${String(i + 1)}`);
        await browser.signIn();
        return browser;
      }),
    );
    await Promise.all(many.flatMap((browser, i) => Array.from({ length: 5 }, (_, n) => browser.send('POST', `/api/v1/data/${connection}/things`, { values: { name: `v${String(i)} ${String(n)}` } }))));
    const seen = await Promise.all(many.map((browser) => browser.things()));
    seen.forEach((names, i) => expect(names).toEqual(['first', 'second', ...Array.from({ length: 5 }, (_, n) => `v${String(i)} ${String(n)}`)]));
  });

  it('a live update and a dashboard number are one visitor’s, on a stream and on a socket', async () => {
    const [ada, ben] = [new Browser('192.0.2.13'), new Browser('192.0.2.14')];
    await ada.signIn();
    await ben.signIn();
    const table = `${connection}:public.things`;
    const channel = `widget-data:${table}`;
    const cookieOf = (browser: Browser): string => [...browser.jar].map(([name, value]) => `${name}=${value}`).join('; ');
    const heard: Record<string, string> = { adaStream: '', benStream: '', adaSocket: '', benSocket: '' };
    const base = await composed.app.listen({ port: 0, host: '127.0.0.1' });
    const stop_ = new AbortController();
    const sockets = await Promise.all(
      (
        [
          ['ada', ada],
          ['ben', ben],
        ] as const
      ).map(async ([name, browser]) => {
        // Not `fetch`: it names the host itself, and this server answers the demo's own alone.
        const stream = await new Promise<IncomingMessage>((resolve, reject) => {
          httpGet(`${base}/api/v1/events?channels=${encodeURIComponent(channel)}`, { headers: { cookie: cookieOf(browser), host: 'shop.demo.example.com' }, signal: stop_.signal }, resolve).on('error', reject);
        });
        expect(stream.statusCode).toBe(200);
        stream.on('data', (part: Buffer) => void (heard[`${name}Stream`] += part.toString())).on('error', () => undefined);
        const socket = await composed.app.injectWS('/ws', { headers: { cookie: cookieOf(browser), host: 'shop.demo.example.com' } });
        socket.on('message', (raw: unknown) => void (heard[`${name}Socket`] += String(raw)));
        socket.send(JSON.stringify({ op: 'subscribe', channel }));
        return socket;
      }),
    );
    await expect.poll(() => [heard['adaSocket'], heard['benSocket']].every((text) => text?.includes('"subscribed"'))).toBe(true);

    const count = { descriptor: { connectionId: connection, source: { schema: 'public', name: 'things' }, shape: 'record-list', select: ['id', 'name'], limit: 50 } };
    const named = async (browser: Browser): Promise<string> => {
      const answer = await browser.send('POST', '/api/v1/widget-data/query', count);
      expect(answer.status, JSON.stringify(answer.body)).toBe(200);
      return JSON.stringify(answer.body);
    };
    await named(ben);
    const added = await ada.send('POST', `/api/v1/data/${connection}/things`, { values: { name: 'only Ada knows' } });
    expect(added.status, JSON.stringify(added.body)).toBe(201);
    expect(await named(ada)).toContain('only Ada knows');
    expect(await named(ben)).not.toContain('only Ada knows');
    // Ada's own stream and socket hear it (from frames read outside her request); Ben's stay quiet, even after his own write.
    await expect.poll(() => [heard['adaStream'], heard['adaSocket']].every((text) => text?.includes('things') === true && /record|changed|created/.test(text))).toBe(true);
    const of = (text: string | undefined): number => (text?.match(/"type":/g) ?? []).length;
    expect([of(heard['benStream']), of(heard['benSocket'])]).toEqual([0, 0]);

    stop_.abort();
    for (const socket of sockets) socket.terminate();
  });

  it('reads the setup once for everybody, and a visitor’s own from their copy when their work changed it', async () => {
    const { meta } = runtime.metaStore;
    const demo = runtime.demo as NonNullable<typeof runtime.demo>;
    const [ada, ben] = [new Browser('192.0.2.15'), new Browser('192.0.2.16')];
    await ada.signIn();
    await ben.signIn();
    const visitor = (browser: Browser) => demo.copies.visitor(browser.jar.get('adminium_demo') as string);
    const [a, b] = [await visitor(ada), await visitor(ben)];
    const nameOf = () => meta.db.selectFrom('adminium_connections').select('name').where('id', '=', connection).executeTakeFirstOrThrow();
    expect([await demo.routing.run(a, nameOf), await demo.routing.run(b, nameOf)]).toEqual([{ name: 'shop' }, { name: 'shop' }]);
    await demo.routing.run(a, () => meta.db.updateTable('adminium_connections').set({ name: 'of Ada' }).where('id', '=', connection).execute());
    expect([await demo.routing.run(a, nameOf), await demo.routing.run(b, nameOf)]).toEqual([{ name: 'of Ada' }, { name: 'shop' }]);
  });

  it('runs what a visitor queued on their own copy, and keeps its file in a folder that goes with it', async () => {
    const [ada, ben] = [new Browser('192.0.2.17'), new Browser('192.0.2.18')];
    await ada.signIn();
    await ben.signIn();
    await ada.send('POST', `/api/v1/data/${connection}/things`, { values: { name: 'exported by Ada' } });
    const asked = await ada.send('POST', '/api/v1/exports', { connectionId: connection, source: { kind: 'table', table: 'things' }, format: 'csv' });
    expect(asked.status, JSON.stringify(asked.body)).toBe(202);
    const id = String((asked.body['data'] as { id: string }).id);
    const state = async (browser: Browser) => browser.send('GET', `/api/v1/exports/${id}`);
    await expect.poll(async () => ((await state(ada)).body['data'] as { status: string }).status, { timeout: 15_000 }).toBe('ready');
    expect((await state(ben)).status).toBe(404);
    const file = await composed.app.inject({
      method: 'GET',
      url: `/api/v1/exports/${id}/download`,
      headers: { host: 'shop.demo.example.com', cookie: [...ada.jar].map(([name, value]) => `${name}=${value}`).join('; ') },
    });
    expect(file.statusCode, file.body).toBe(200);
    expect(file.body).toContain('exported by Ada');

    const demo = runtime.demo as NonNullable<typeof runtime.demo>;
    const folder = join(dir, 'demo', demo.copies.visitor(ada.jar.get('adminium_demo') as string)?.id as string);
    expect((await readdir(folder)).length).toBe(1);
    // Nothing of it in the files everybody's content came with, nor in the shared jobs.
    expect(await readdir(join(dir, 'files')).catch(() => [])).toEqual([]);
    const shared = await openControlPool(at(shop));
    expect((await shared.query(`select id from adminium_jobs where kind = 'export-run'`)).rows).toEqual([]);
    await shared.end();
  });

  it('fires a schedule once for each visitor who is about, as them; one a demo has no use for stays off', async () => {
    const { scheduler } = composed.jobs;
    for (const name of DEMO_SCHEDULES) expect(scheduler.names(), name).toContain(name);
    expect(await scheduler.trigger('retention-gc')).toEqual({ status: 'skipped-held' });
    const demo = runtime.demo as NonNullable<typeof runtime.demo>;
    const about = demo.copies.about(ABOUT_MS);
    expect(about.length).toBeGreaterThan(1);
    const ticked: (string | undefined)[] = [];
    const databases_: string[] = [];
    await demo.background.each(async () => {
      ticked.push(currentVisitor()?.id);
      databases_.push((await sql<{ name: string }>`select current_database() as name`.execute(runtime.metaStore.meta.db)).rows[0]?.name ?? '');
    });
    expect(ticked.sort()).toEqual(about.map((who) => who.id).sort());
    expect(databases_.sort()).toEqual(about.map((who) => who.database).sort());
  });

  it('keeps every mail and text for the visitor whose work wrote it, and sends none', async () => {
    const demo = runtime.demo as NonNullable<typeof runtime.demo>;
    const [ada, ben] = [new Browser('192.0.2.27'), new Browser('192.0.2.28')];
    await ada.signIn();
    await ben.signIn();
    const who = demo.copies.visitor(ada.jar.get('adminium_demo') as string);
    const { meta } = runtime.metaStore;
    const secret = env.ADMINIUM_SECRET;
    await runAs(who, async () => {
      expect(await emailSenderReady(meta, secret)).toBe(true);
      const job = await enqueueEmail({ meta, secret }, { to: 'guest@example.com', templateKey: 'password-reset', vars: { appName: 'Ada <b>Shop</b>', name: 'Guest', resetUrl: 'https://shop.demo.example.com/reset/x', expiresInMinutes: '30' } });
      expect(job).not.toBeNull();
    });
    demo.background.wake(who as NonNullable<typeof who>);
    const latest = async (browser: Browser) => (await browser.send('GET', '/x/demo/latest')).body as unknown as { count: number; newest: string | null; message: { kind: string; subject: string } | null };
    await expect.poll(async () => (await latest(ada)).count, { timeout: 15_000 }).toBe(1);
    const { newest, message } = await latest(ada);
    expect(message).toMatchObject({ kind: 'email' });
    expect(await latest(ben)).toEqual({ count: 0, newest: null, message: null });
    expect(await latest(new Browser('192.0.2.29'))).toEqual({ count: 0, newest: null, message: null });

    const open = (browser: Browser, url: string, language = 'en') =>
      composed.app.inject({ method: 'GET', url, headers: { host: 'shop.demo.example.com', accept: 'text/html', 'accept-language': language, cookie: [...browser.jar].map(([name, value]) => `${name}=${value}`).join('; ') } });
    const list = await open(ada, '/x/demo/outbox', 'de');
    expect(list.statusCode).toBe(200);
    expect(list.body).toContain('Postausgang');
    expect(list.body).toContain('guest@example.com');
    expect(list.body).not.toContain('<b>Shop</b>');
    // Every page is marked, and no search engine lists it.
    const page = await open(ada, '/x/forms/none');
    expect(page.body).toContain('/x/demo/mark.js');
    expect(page.headers['content-security-policy']).toContain('/x/demo/mark.js');
    expect(list.body, 'the outbox says it itself').not.toContain('/x/demo/mark.js');
    expect(list.headers['x-robots-tag']).toContain('noindex');
    expect((await open(ada, '/x/demo/mark.js')).body).toContain('attachShadow');
    const mail = await open(ada, `/x/demo/outbox/${newest ?? ''}`);
    expect(mail.body).toContain('sandbox="allow-popups allow-popups-to-escape-sandbox"');
    expect(mail.body).toContain('https://shop.demo.example.com/reset/x');
    expect(mail.headers['content-security-policy']).toContain("default-src 'none'");
    expect((await open(ben, `/x/demo/outbox/${newest ?? ''}`)).statusCode).toBe(404);
    expect((await open(ada, '/x/demo/outbox/..%2f..%2fpackage')).statusCode).toBe(404);
  });

  it('work that has lost its visitor cannot write into what everybody sees', async () => {
    const { meta } = runtime.metaStore;
    const write = () => usersRepo(meta).findByEmail(OWNER.email).then(() => sql`update adminium_users set name = 'Somebody'`.execute(meta.db));
    await expect(write(), 'outside any request').rejects.toMatchObject({ code: '25006' });
    await expect(runtime.demo?.routing.run(null, write), 'somebody with no copy').rejects.toMatchObject({ code: '25006' });
    expect((await usersRepo(meta).findByEmail(OWNER.email))?.name).toBe('Owner');
  });

  it('the setup is locked: a refused write names why, makes no copy, and changes nothing for the owner either', async () => {
    const before = await databases();
    const stranger = new Browser('192.0.2.20');
    const refusal = { error: { code: 'OFF_BY_OPERATOR', details: { question: 'setupWrites', reason: 'demo-mode' } } };
    expect(await stranger.send('POST', '/api/v1/setup/super-admin', { ...OWNER, name: 'Me' })).toMatchObject({ status: 403, body: refusal });
    expect(await databases()).toEqual(before);

    const owner = new Browser('192.0.2.21');
    await owner.signIn();
    for (const [method, url] of [
      ['POST', '/api/v1/connections'],
      ['DELETE', `/api/v1/connections/${connection}`],
      ['POST', '/api/v1/apps/install'],
      ['POST', '/api/v1/users'],
      ['PUT', '/api/v1/settings/email'],
      ['POST', '/api/v1/auth/forgot-password'],
    ] as const) {
      expect(await owner.send(method, url, {}), `${method} ${url}`).toMatchObject({ status: 403, body: refusal });
    }
    const data = (await owner.send('GET', '/api/v1/bootstrap')).body['data'] as { systemActions: string[] };
    expect(data.systemActions).toContain('audit.read');
    for (const key of ['settings.manage', 'users.manage', 'connections.manage', 'pages.manage', 'schema.ddl']) expect(data.systemActions).not.toContain(key);
  });

  it('hands no mail to a mail server, whatever the template has saved', async () => {
    expect(await settingsRepo(runtime.metaStore.meta).get('email.smtp')).toMatchObject({ host: 'smtp.example.com' });
    expect(await resolveSmtpConfig(runtime.metaStore.meta, emailSecretKey(TEST_SECRET))).toEqual({ host: 'demo.invalid', port: 465, user: '', pass: '', from: DEMO_MAIL_FROM, secure: true });
    expect(createSmtpTransport({ host: 'smtp.example.com', port: 465, user: '', pass: '', from: 'a@example.com', secure: true })).toBe(runtime.demo?.outbox.transport);
    await expect(checkSmtpHost('smtp.example.com')).rejects.toThrow('hands no mail');
  });

  it('a restarted server knows its visitors again, and one made from another version starts them afresh', async () => {
    const back = new Browser('192.0.2.30');
    await back.signIn();
    await back.send('POST', `/api/v1/data/${connection}/things`, { values: { name: 'kept' } });
    await stop();
    await start(env);
    expect(await back.things()).toContain('kept');
    const control_ = await openControlPool(at(control));
    await control_.query(`update demo_visitors set build = 'older'`);
    await control_.end();
    await stop();
    await start(env);
    expect(await databases()).toEqual([]);
    expect((await back.send('GET', `/api/v1/data/${connection}/things`)).status).toBe(401);
    await back.signIn();
    expect(await back.things()).toEqual(['first', 'second']);
  }, 60_000);

  describe('the copies', () => {
    let clock = Date.now();
    let copies: DemoCopies;
    const forgotten: string[] = [];
    const mineOf = `demot_${run}_own`;
    const open = (over: Partial<DemoCopiesOptions> = {}) =>
      openControlPool(at(control)).then((pool) =>
        createDemoCopies({ pool, routing: { forget: (name) => Promise.resolve(void forgotten.push(name)) }, template: mineOf, version: '1.0.0', maxCopies: 1000, now: () => clock, ...over }),
      );
    const own = async () => (await admin.query('select datname from pg_database where starts_with(datname, $1)', [`demo_${mineOf}_`])).rows.map((row) => String(row['datname']));

    beforeAll(async () => {
      await admin.query(`create database "${mineOf}"`);
      copies = await open();
      await copies.open();
    }, 30_000);
    afterAll(async () => {
      await copies.close();
      for (const name of [...(await own()), mineOf]) await admin.query(`drop database if exists "${name}" with (force)`);
    }, 30_000);

    it('a cookie opens its own copy; the list holds only its hash', async () => {
      const { cookie, visitor } = await copies.make('203.0.113.1');
      expect(copies.visitor(cookie)?.database).toBe(visitor.database);
      expect(copies.visitor(`${cookie.slice(0, -1)}${cookie.endsWith('A') ? 'B' : 'A'}`)).toBeNull();
      const pool = await openControlPool(at(control));
      const { rows } = await pool.query('select * from demo_visitors where database = $1', [visitor.database]);
      await pool.end();
      expect(rows).toHaveLength(1);
      expect(JSON.stringify(rows)).not.toContain(cookie);
      expect(JSON.stringify(rows)).not.toContain('203.0.113.1');
    });

    it('goes two hours after its last request, and a day after it was made however busy it is', async () => {
      const idle = await copies.make('203.0.113.2');
      const busy = await copies.make('203.0.113.2');
      clock += IDLE_MS - 1;
      expect(copies.visitor(busy.cookie)).not.toBeNull();
      clock += 1;
      expect(copies.visitor(idle.cookie), 'expired before it is swept').toBeNull();
      await copies.sweep();
      expect(await own()).not.toContain(idle.visitor.database);
      expect(await own()).toContain(busy.visitor.database);
      expect(forgotten).toContain(idle.visitor.database);
      for (let gone = IDLE_MS; gone < LIFE_MS; gone += IDLE_MS / 2) {
        clock += IDLE_MS / 2;
        copies.visitor(busy.cookie);
      }
      expect(copies.visitor(busy.cookie)).toBeNull();
      await copies.sweep();
      expect(await own()).toEqual([]);
      expect(copies.count()).toBe(0);
    });

    it('a copy that grew past its size takes no more, and its files go with it', async () => {
      await copies.close();
      const dropped: string[] = [];
      let bytes = 0;
      copies = await open({ maxGrowthBytes: 1024 * 1024, files: { drop: (id) => Promise.resolve(void dropped.push(id)), keepOnly: () => Promise.resolve(), bytes: () => Promise.resolve(bytes) } });
      await copies.open();
      const { cookie, visitor } = await copies.make('203.0.113.3');
      copies.visitor(cookie);
      await copies.sweep();
      expect(copies.isFull(visitor)).toBe(false);
      const pool = await openControlPool(at(visitor.database));
      await pool.query(`create table filled as select repeat(md5(i::text), 20) as words from generate_series(1, 5000) as i`);
      await pool.end();
      copies.visitor(cookie);
      await copies.sweep();
      expect(copies.isFull(visitor)).toBe(true);
      // Files count as rows do.
      const other = await copies.make('203.0.113.3');
      bytes = 2 * 1024 * 1024;
      copies.visitor(other.cookie);
      await copies.sweep();
      expect(copies.isFull(other.visitor)).toBe(true);
      clock += IDLE_MS;
      await copies.sweep();
      expect(dropped.sort()).toEqual([visitor.id, other.visitor.id].sort());
      await copies.close();
      copies = await open();
      await copies.open();
    }, 30_000);

    it('one address makes five an hour, an IPv6 network counted as one', async () => {
      for (let i = 0; i < COPIES_PER_HOUR; i += 1) await copies.make(`2001:db8:1:1::${String(i + 1)}`);
      await expect(copies.make('2001:db8:1:1::ffff')).rejects.toMatchObject({ statusCode: 429, code: 'DEMO_LIMIT' });
      await copies.make('2001:db8:1:2::1');
      clock += 60 * 60_000;
      await copies.make('2001:db8:1:1::ffff');
    }, 30_000);

    it('a second server for the same demo does not start, and a full one takes no more', async () => {
      const second = await open({ lockWaitMs: 0 });
      await expect(second.open()).rejects.toThrow('One demo is served by one server');
      await second.close();
      await copies.close();
      copies = await open({ maxCopies: 1 });
      await copies.open();
      await expect(copies.make('203.0.113.9')).rejects.toMatchObject({ statusCode: 503, code: 'DEMO_FULL' });
    }, 30_000);

    it('says it is being updated while its template is open or gone, and holds that against nobody', async () => {
      await copies.close();
      copies = await open();
      await copies.open();
      const pool = await openControlPool(at(mineOf));
      const using = await pool.connect();
      await expect(copies.make('203.0.113.20')).rejects.toMatchObject({ statusCode: 503, code: 'DEMO_NOT_READY' });
      using.release();
      await pool.end();
      for (let i = 0; i < COPIES_PER_HOUR; i += 1) await copies.make('203.0.113.20');
      await expect(copies.make('203.0.113.20')).rejects.toMatchObject({ code: 'DEMO_LIMIT' });
    }, 60_000);
  });
});
