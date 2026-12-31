// SPDX-License-Identifier: MIT
/**
 * Error reports on the whole server, as its operator and its people meet them:
 *
 * - the switch is the operator's, on its own channel only; it starts off,
 *   takes effect at once, survives a restart and is written in the audit log
 *   once a change; `visitors` means nothing while reports are off;
 * - a batch is one signed event that holds the fixed fields alone, and once it
 *   was taken it is on Settings → Error reports, word for word; one queued
 *   before reports were switched off is never sent;
 * - the dashboard gives its errors to its own server: signed in, named by a
 *   file of the build that is really there, and written to the server's log;
 * - a customer page has the script, and the addresses answer, only while the
 *   operator's switch says visitors too;
 * - a server nobody operates has none of it.
 *
 * The switch and the sending are proved on every engine this run reaches.
 */
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { auditRepo, createFirstSuperAdmin, jobsRepo, type MetaDb } from '@adminium/meta';
import { pino } from 'pino';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { discoverSurfaces } from '../src/cli/surfaces-root.js';
import { composeServer, type ComposedServer } from '../src/compose.js';
import { enforceProfile } from '../src/config/env.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { ConnectionManager } from '../src/connections/manager.js';
import { PAGE_ERRORS_DOOR, PAGE_ERRORS_SCRIPT } from '../src/error-reports/page-script.js';
import { createApplyService } from '../src/llm/apply-service.js';
import { createRunService } from '../src/llm/run-service.js';
import { OPERATOR_EVENT_JOB_KIND, verifyOperatorEvent } from '../src/operator/events.js';
import { ADMIN_EMAIL, ADMIN_NAME, adminPasswordHash, login } from './auth-helpers.js';
import { makeEnv, TEST_SECRET } from './helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

const TOKEN = 'c3'.repeat(32);
const SAFARI = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15';
const PAGE = { host: 'shop.example', origin: 'http://shop.example', 'sec-fetch-site': 'same-origin', 'user-agent': SAFARI, 'content-type': 'application/json' };
const SECRET_WORDS = 'Dana Price ordered Rye 1kg';

let root: string;
let staticRoot: string;
beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'error-reports-server-'));
  staticRoot = join(root, 'static');
  await mkdir(join(staticRoot, 'assets'), { recursive: true });
  await mkdir(join(staticRoot, 'x', 'assets'), { recursive: true });
  await writeFile(join(staticRoot, 'index.html'), '<!doctype html><html><head></head><body></body></html>');
  await writeFile(join(staticRoot, 'assets', 'index-Bx3f.js'), '');
  await writeFile(join(staticRoot, 'x', 'index.html'), '<!doctype html><html><head></head><body><noscript>x</noscript></body></html>');
  await writeFile(join(staticRoot, 'x', 'assets', 'x-Qq1.js'), '');
  await mkdir(join(root, 'surfaces', 'shop', 'customer', 'assets'), { recursive: true });
  await writeFile(join(root, 'surfaces', 'shop', 'customer', 'index.html'), '<!doctype html><html><head><title>Shop</title></head><body></body></html>');
  await writeFile(join(root, 'surfaces', 'shop', 'customer', 'assets', 'shop-Zz9.js'), '');
  await mkdir(join(root, 'surfaces', 'shop', 'staff'), { recursive: true });
  await writeFile(join(root, 'surfaces', 'shop', 'staff', 'index.html'), '<!doctype html><html><head></head><body></body></html>');
});
afterAll(async () => {
  await rm(root, { recursive: true, force: true });
});

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`error reports on the whole server [${engine.name}]`, { timeout: 60_000 }, () => {
    let handle: MetaHandle;
    let meta: MetaDb;
    let dataDir: string;
    let receiver: Server;
    let url: string;
    let heard: { body: string; signed: boolean }[];
    let running: ComposedServer[];
    let lines: string[];

    beforeEach(async () => {
      handle = await engine.make();
      meta = handle.meta;
      await createFirstSuperAdmin(meta, { email: ADMIN_EMAIL, name: ADMIN_NAME, passwordHash: await adminPasswordHash() });
      dataDir = await mkdtemp(join(root, 'data-'));
      heard = [];
      running = [];
      lines = [];
      receiver = createServer((req, res) => {
        const chunks: Buffer[] = [];
        req.on('data', (chunk: Buffer) => chunks.push(chunk));
        req.on('end', () => {
          const body = Buffer.concat(chunks).toString('utf8');
          const signed = verifyOperatorEvent({ token: TOKEN, body, timestamp: String(req.headers['x-adminium-timestamp']), signature: String(req.headers['x-adminium-signature']), now: Date.now() });
          heard.push({ body, signed });
          res.writeHead(200).end('ok');
        });
      });
      await new Promise<void>((resolve) => receiver.listen(0, '127.0.0.1', resolve));
      url = `http://127.0.0.1:${String((receiver.address() as AddressInfo).port)}/events`;
    });
    afterEach(async () => {
      for (const one of running) await one.app.close();
      await new Promise<void>((resolve) => receiver.close(() => resolve()));
      await handle.destroy();
    });

    async function serve(env: Record<string, string> = { ADMINIUM_OPERATOR_TOKEN: TOKEN, ADMINIUM_OPERATOR_LISTEN: '127.0.0.1:4799', ADMINIUM_OPERATOR_EVENTS_URL: url, ADMINIUM_OPERATOR_HELP_URL: 'https://operator.example/support?d=42', ADMINIUM_OPERATOR_ACCOUNT_URL: 'https://operator.example/account' }) {
      const parsed = enforceProfile(makeEnv({ HOST: '127.0.0.1', ADMINIUM_DATA_DIR: dataDir, ...env }));
      const runService = createRunService({ meta });
      const composed = await composeServer({
        env: parsed,
        metaStore: { meta, url: `${engine.name}::test`, engine: engine.name, source: 'embedded', close: async () => Promise.resolve() },
        manager: new ConnectionManager({ meta, crypto: dsnCryptoFromSecret(TEST_SECRET), metaDsn: null }),
        runService,
        applyService: createApplyService({ meta, runService }),
        allowed: { templates: [], widgets: [], widgetContracts: {} },
        logger: pino({ level: 'error' }, { write: (line: string) => void lines.push(line) }),
        telemetry: false,
        onMetaRelocated: () => undefined,
        staticRoot,
        surfaces: discoverSurfaces(join(root, 'surfaces')),
      });
      await composed.app.ready();
      running.push(composed);
      return composed;
    }
    const operator = (server: ComposedServer, method: 'GET' | 'POST', path: string, payload?: object) =>
      server.app.operatorEndpoint!.server.inject({ method, url: `/api/v1/operator/${path}`, headers: { host: '127.0.0.1:4799', authorization: `Bearer ${TOKEN}` }, remoteAddress: '10.0.0.9', ...(payload === undefined ? {} : { payload }) });
    const reportsSent = () => heard.filter((one) => one.body.includes('"errors.reported"'));
    async function until(done: () => boolean, what: string): Promise<void> {
      const deadline = Date.now() + 20_000;
      while (!done()) {
        if (Date.now() > deadline) throw new Error(`waited 20 s for ${what}`);
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
    }
    async function signIn(server: ComposedServer) {
      const { cookie } = await login(server.app);
      const boot = await server.app.inject({ method: 'GET', url: '/api/v1/bootstrap', headers: { cookie: cookie! } });
      const data = (boot.json() as { data: { csrfToken: string; operated?: { helpUrl: string | null } } }).data;
      return { data, headers: { cookie: cookie!, 'x-adminium-csrf': data.csrfToken, 'user-agent': SAFARI } };
    }

    it('starts off, is the operator’s to switch, and is told, signed, listed and stopped', async () => {
      const server = await serve();
      expect((await operator(server, 'GET', 'status')).json()).toMatchObject({ data: { errorReports: { on: false, visitors: false, changedAt: null } } });
      // Never on the server's own address, whoever asks.
      expect((await server.app.inject({ method: 'POST', url: '/api/v1/operator/error-reports', headers: { authorization: `Bearer ${TOKEN}` }, payload: { on: true } })).statusCode).toBe(404);
      expect((await operator(server, 'POST', 'error-reports', { on: false, visitors: true })).json()).toMatchObject({ data: { on: false, visitors: false } });
      expect((await operator(server, 'POST', 'error-reports', { on: true, message: 'x' })).statusCode).toBeGreaterThanOrEqual(400);
      for (let i = 0; i < 2; i += 1) expect((await operator(server, 'POST', 'error-reports', { on: true })).json()).toMatchObject({ data: { on: true, visitors: false } });

      const { data, headers } = await signIn(server);
      expect(data.operated).toEqual({ helpUrl: 'https://operator.example/support?d=42' });
      const stack = `TypeError: ${SECRET_WORDS}\n    at x (https://shop.example/assets/index-Bx3f.js:1:20412)\n    at y (https://shop.example/assets/made-up.js:1:1)`;
      const give = (payload: object, extra: object = {}) => server.app.inject({ method: 'POST', url: '/api/v1/error-reports/browser', headers: { ...headers, ...extra }, payload });
      expect((await give({ name: 'TypeError', message: SECRET_WORDS, stack, screen: '/p/$slug' })).statusCode).toBe(204);
      // No file of the build in it (an extension's), a lost connection, one with a field of its own, one from nobody.
      expect((await give({ name: 'RangeError', message: 'x', stack: 'at chrome-extension://abc/assets/other.js:1:1' })).statusCode).toBe(204);
      expect((await give({ name: 'SyntaxError', message: 'Failed to fetch', stack })).statusCode).toBe(204);
      expect((await give({ name: 'TypeError', stack, user: 'x' })).statusCode).toBeGreaterThanOrEqual(400);
      expect((await server.app.inject({ method: 'POST', url: '/api/v1/error-reports/browser', payload: { stack } })).statusCode).toBeGreaterThanOrEqual(401);
      // The owner's own log has the words, for their Logs page; the report has not.
      expect(lines.filter((line) => line.includes('in the dashboard'))).toEqual([expect.stringContaining(SECRET_WORDS)]);
      // Named as the browser named it: the Logs page shows it by that.
      expect((JSON.parse(lines.find((line) => line.includes('in the dashboard'))!) as { err: object }).err).toEqual({ type: 'TypeError', name: 'TypeError', message: SECRET_WORDS, stack: 'at assets/index-Bx3f.js:1:20412' });

      await server.app.errorReports!.flush(true);
      await until(() => reportsSent().length === 1, 'the batch');
      const [sent] = reportsSent();
      expect(sent!.signed).toBe(true);
      expect(sent!.body).not.toContain('Dana');
      const event = JSON.parse(sent!.body) as { data: { errors: unknown[] } };
      expect(Object.keys(event).sort()).toEqual(['at', 'data', 'id', 'type', 'v']);
      expect(Object.keys(event.data).sort()).toEqual(['errors', 'speed', 'v', 'version']);
      expect(event.data.errors).toEqual([{ where: 'dashboard', kind: 'TypeError', places: ['assets/index-Bx3f.js:1:20412'], route: '/p/$slug', version: expect.any(String) as string, app: null, browser: 'Safari 26', count: 1 }]);

      // Listed as it was sent, once it was taken.
      const listed = async () => ((await server.app.inject({ method: 'GET', url: '/api/v1/settings/error-reports', headers })).json() as { data: { on: boolean; accountUrl: string; total: number; sent: { batch: unknown }[] } }).data;
      let page = await listed();
      for (const until = Date.now() + 10_000; page.total === 0 && Date.now() < until; page = await listed()) await new Promise((resolve) => setTimeout(resolve, 25));
      expect(page).toMatchObject({ on: true, visitors: false, accountUrl: 'https://operator.example/account', total: 1 });
      expect(page.sent[0]!.batch).toEqual(event.data);

      // Queued, then switched off before it left: let go unsent.
      expect((await operator(server, 'POST', 'error-reports', { on: false })).json()).toMatchObject({ data: { on: false } });
      const actions = (await auditRepo(meta).list({ category: 'system' })).map((row) => row.action).filter((action) => action.startsWith('operator.error_reports'));
      expect(actions.sort()).toEqual(['operator.error_reports.off', 'operator.error_reports.on']);
      const waiting = await jobsRepo(meta).enqueue({ kind: OPERATOR_EVENT_JOB_KIND, payload: { type: 'errors.reported', at: Date.now(), batch: event.data } });
      server.jobs.worker.nudge();
      let state = '';
      await until(() => {
        void jobsRepo(meta).findById(waiting.id).then((job) => (state = job?.status ?? ''));
        return state !== '' && state !== 'queued' && state !== 'running';
      }, 'the queued batch to be let go');
      expect(reportsSent()).toHaveLength(1);

      // Queued under the earlier yes and still waiting when reports are on again: it isn't sent under the new one either.
      const { changedAt } = (await operator(server, 'POST', 'error-reports', { on: true })).json<{ data: { changedAt: number } }>().data;
      const settled = async (at: number): Promise<string> => {
        const job = await jobsRepo(meta).enqueue({ kind: OPERATOR_EVENT_JOB_KIND, payload: { type: 'errors.reported', at, batch: event.data } });
        server.jobs.worker.nudge();
        for (const deadline = Date.now() + 20_000; Date.now() < deadline; await new Promise((resolve) => setTimeout(resolve, 25))) {
          const now = (await jobsRepo(meta).findById(job.id))?.status ?? '';
          if (now === 'succeeded' || now === 'failed') return now;
        }
        return 'still waiting';
      };
      expect(await settled(changedAt - 1)).toBe('succeeded');
      expect(reportsSent()).toHaveLength(1);
      // The operator says it again after every wake: that takes nothing back.
      await operator(server, 'POST', 'error-reports', { on: true });
      expect(await settled(changedAt)).toBe('succeeded');
      expect(reportsSent()).toHaveLength(2);
      // The page's older part, by the day the newest one ended with.
      const [newest] = (await listed()).sent as unknown as { at: number }[];
      const older = await server.app.inject({ method: 'GET', url: `/api/v1/settings/error-reports?before=${String(newest!.at)}`, headers });
      expect(older.json()).toMatchObject({ data: { total: 2, next: null, sent: [{ batch: event.data }] } });
    });

    it('keeps the switch over a restart, and gives customer pages the script only while visitors may report', async () => {
      const first = await serve();
      const page = async (server: ComposedServer, path = '/apps/shop/customer/') => (await server.app.inject({ method: 'GET', url: path, headers: { host: 'shop.example', accept: 'text/html', 'sec-fetch-dest': 'document', 'sec-fetch-mode': 'navigate' } })).body;
      const give = (server: ComposedServer, payload: object, headers: object = {}) => server.app.inject({ method: 'POST', url: PAGE_ERRORS_DOOR, headers: { ...PAGE, ...headers }, payload });
      const stack = `${SECRET_WORDS}\nx@https://shop.example/apps/shop/customer/assets/shop-Zz9.js:2:30\nhttps://shop.example/x/assets/x-Qq1.js:3:4`;
      await operator(first, 'POST', 'error-reports', { on: true });
      expect(await page(first)).not.toContain(PAGE_ERRORS_SCRIPT);
      expect((await first.app.inject({ method: 'GET', url: PAGE_ERRORS_SCRIPT, headers: { host: 'shop.example' } })).statusCode).toBe(404);
      expect((await give(first, { name: 'TypeError', stack, app: 'shop' })).statusCode).toBe(404);

      await operator(first, 'POST', 'error-reports', { on: true, visitors: true });
      await first.app.close();
      running = [];
      const second = await serve();
      expect((await operator(second, 'GET', 'status')).json()).toMatchObject({ data: { errorReports: { on: true, visitors: true } } });
      expect(await page(second)).toContain(`<head><script src="${PAGE_ERRORS_SCRIPT}" data-app="shop"></script><title>Shop</title>`);
      expect(await page(second, '/apps/shop/staff/')).not.toContain(PAGE_ERRORS_SCRIPT);
      const script = await second.app.inject({ method: 'GET', url: PAGE_ERRORS_SCRIPT, headers: { host: 'shop.example' } });
      expect([script.statusCode, script.headers['content-type']]).toEqual([200, 'text/javascript; charset=utf-8']);
      const form = await page(second, '/x/forms/never-made');
      expect(form).toContain(`<script src="${PAGE_ERRORS_SCRIPT}" data-screen="/x/forms/`);
      const screen = /data-screen="([^"]+)"/.exec(form)![1]!;

      expect((await give(second, { name: 'TypeError', message: SECRET_WORDS, stack, app: 'shop' })).statusCode).toBe(204);
      expect((await give(second, { name: 'RangeError', message: SECRET_WORDS, stack, screen })).statusCode).toBe(204);
      expect((await give(second, { name: 'SyntaxError', stack, app: 'shop' }, { origin: 'http://elsewhere.example' })).statusCode).toBe(403);
      expect(lines.filter((line) => line.includes('customer page'))).toHaveLength(2);
      heard.length = 0;
      await second.app.errorReports!.flush(true);
      await until(() => reportsSent().length === 1, 'the batch');
      expect(reportsSent()[0]!.body).not.toContain('Dana');
      const { errors } = (JSON.parse(reportsSent()[0]!.body) as { data: { errors: { kind: string }[] } }).data;
      expect(errors.sort((a, b) => a.kind.localeCompare(b.kind))).toEqual([
        // This server's own page, by the pattern it was drawn at.
        expect.objectContaining({ where: 'customer page', kind: 'RangeError', places: ['assets/x-Qq1.js:3:4'], route: screen, app: null, browser: 'Safari 26' }),
        // An app that is in no catalogue: neither its name nor its files.
        expect.objectContaining({ where: 'customer page', kind: 'TypeError', places: [], route: '/apps/:app/customer/*', app: 'private app' }),
      ]);
    });

    it('is not there at all on a server nobody operates', async () => {
      const server = await serve({});
      expect(server.app.errorReports).toBeNull();
      const { data, headers } = await signIn(server);
      expect(data.operated).toBeUndefined();
      expect((await server.app.inject({ method: 'GET', url: '/api/v1/settings/error-reports', headers })).statusCode).toBe(404);
      expect((await server.app.inject({ method: 'POST', url: '/api/v1/error-reports/browser', headers, payload: {} })).statusCode).toBe(404);
      expect((await server.app.inject({ method: 'POST', url: PAGE_ERRORS_DOOR, headers: PAGE, payload: {} })).statusCode).toBe(404);
    });
  });
}
