// SPDX-License-Identifier: MIT
/**
 * THE SECOND PRIVACY TEST: errors full of a customer's data go in, by every
 * way there is, and not one word of it comes out.
 *
 * The data is made up and put wherever an error can carry anything: its
 * message, name, code, cause, own properties and stack (lines that look like
 * our own files included), the address asked for, the body, the headers, an
 * uploaded app's key and folder, a job's kind, a browser's words. Everything
 * that leaves is read whole: the batch handed over, the list kept on disk and
 * a crash's file.
 */
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { manifestsRepo, type MetaDb } from '@adminium/meta';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { AdminiumServer } from '../src/app.js';
import { createCatalogue } from '../src/error-reports/catalogue.js';
import { errorReportFiles, ERROR_REPORTS_DIR } from '../src/error-reports/files.js';
import { errorBatchSchema, type ErrorBatch } from '../src/error-reports/format.js';
import { createErrorReports, type ErrorReports } from '../src/error-reports/reports.js';
import { OPERATOR_EVENT_JOB_KIND } from '../src/operator/events.js';
import { buildAuthApp, type AuthTestApp } from './auth-helpers.js';
import { makeEnv } from './helpers.js';

/** Everything that must never come out. */
const SECRETS = [
  'Dana Price',
  'dana.price@hollisbakery.example',
  'hollis',
  'Hollis Bakery',
  '203.0.113.77',
  '4111 1111',
  'loan_applications',
  'monthly_income',
  'postgres://hollis:swordfish@db.hollis.example:5432/shop',
  'swordfish',
  'tok_9f8e7d6c5b',
  'adminium_session',
  'invoice-2026-117',
  'Rye 1kg',
];
const everything = SECRETS.join(' | ');

/** An error with the lot in every part of it, and a stack whose message pretends to be one. */
function hostile(): Error {
  const words = `duplicate key: ${everything}\n    at dana (${process.cwd()}/src/hollis.ts:1:1)\n    at /srv/hollis/dana.price.js:3:4`;
  const error = new TypeError(words, { cause: new Error(everything) });
  Object.assign(error, { code: 'DANA_PRICE', detail: everything, table: 'loan_applications', column: 'monthly_income', where: everything, path: everything, sql: everything, parameters: SECRETS });
  error.stack = `TypeError: ${words}\n    at hollis (/srv/hollis/dana.price.js:3:4)\n    at Object.<anonymous> (${process.cwd()}/src/hollis-secret.ts:9:9)\n${new Error('x').stack!.split('\n').slice(1).join('\n')}\n    at async ${process.cwd()}/src/errors.ts:12:3`;
  return error;
}

function clean(text: string, what: string): void {
  const low = text.toLowerCase();
  for (const secret of SECRETS) expect(low.includes(secret.toLowerCase()), `${what} carries "${secret}":\n${text}`).toBe(false);
  // Nor any piece of one that would name somebody.
  for (const piece of ['dana', 'price', 'bakery', 'income', 'rye', '4111', process.cwd().toLowerCase(), tmpdir().toLowerCase()]) expect(low.includes(piece), `${what} carries "${piece}":\n${text}`).toBe(false);
}

describe('errors full of a customer’s data', () => {
  let dataDir: string;
  let served: AuthTestApp;
  let app: AdminiumServer;
  let meta: MetaDb;
  let reports: ErrorReports;
  let batches: ErrorBatch[];

  beforeEach(async () => {
    dataDir = await mkdtemp(join(tmpdir(), 'error-reports-'));
    served = await buildAuthApp({
      env: makeEnv({ ADMINIUM_DATA_DIR: dataDir, ADMINIUM_OPERATOR_TOKEN: 'c3'.repeat(32), ADMINIUM_OPERATOR_LISTEN: '127.0.0.1:4799', ADMINIUM_OPERATOR_EVENTS_URL: 'http://127.0.0.1:9/events' }),
    });
    ({ app, meta } = served);
    app.get('/api/v1/orders/:id', { schema: {} }, async () => { throw hostile(); });
    app.post('/apps/hollis/customer/pay/:who', { schema: {} }, async () => { throw hostile(); });
    // A route that answers its own error, still a 500.
    app.get('/api/v1/own-answer', { schema: {}, errorHandler: (_error, _request, reply) => void reply.status(500).send({ no: true }) }, async () => { throw hostile(); });
    app.get('/api/v1/refused', { schema: {}, errorHandler: (_error, _request, reply) => void reply.status(409).send({ no: true }) }, async () => { throw hostile(); });
    await app.ready();
    reports = app.errorReports!;
    batches = [];
    reports.sendWith(async (batch) => {
      batches.push(batch);
      await reports.wasSent(batch);
    });
  });
  afterEach(async () => {
    await served.destroy();
    await rm(dataDir, { recursive: true, force: true });
  });

  it('leave as their kind, their place in our code and their route’s pattern, by every way in', async () => {
    await reports.set({ on: true, visitors: true });
    const headers = { 'x-forwarded-for': '203.0.113.77', cookie: 'adminium_session=tok_9f8e7d6c5b', referer: `https://hollis.example/invoice-2026-117?who=${encodeURIComponent('Dana Price')}`, 'user-agent': 'Dana Price/1 Version/26.1 Safari/605' };
    for (let i = 0; i < 2; i += 1) {
      expect((await app.inject({ method: 'GET', url: `/api/v1/orders/invoice-2026-117?email=dana.price@hollisbakery.example`, headers })).statusCode).toBe(500);
    }
    expect((await app.inject({ method: 'POST', url: '/apps/hollis/customer/pay/dana', headers, payload: { card: '4111 1111' } })).statusCode).toBe(500);
    expect((await app.inject({ method: 'GET', url: '/api/v1/own-answer', headers })).statusCode).toBe(500);
    // Not a 500: the server did what it should, and nothing is told.
    expect((await app.inject({ method: 'GET', url: '/api/v1/refused', headers })).statusCode).toBe(409);
    expect((await app.inject({ method: 'GET', url: '/api/v1/hollis/dana-price', headers })).statusCode).toBe(404);

    reports.jobFailed(hostile(), 'email.send', true);
    reports.jobFailed(hostile(), 'add-on:hollis:Dana Price', true);
    reports.jobFailed(hostile(), 'Dana Price', false);
    reports.scheduleFailed(hostile(), 'outbox');
    const error = { name: 'Dana Price', message: everything, stack: `Dana: ${everything}\n at https://hollis.example/assets/dana.js:1:2\n at https://hollis.example/assets/../secrets/rye.js:1:2`, screen: '/p/loan_applications' };
    reports.browserFailed({ where: 'dashboard', error, userAgent: headers['user-agent'], root: dataDir });
    reports.browserFailed({ where: 'customer page', error, userAgent: 'Dana Price', root: dataDir, appKey: 'hollis', route: '/apps/:app/customer/*' });
    await reports.flush(true);

    expect(batches).toHaveLength(1);
    const batch = batches[0]!;
    expect(errorBatchSchema.safeParse(batch).success).toBe(true);
    clean(JSON.stringify(batch), 'the batch');
    clean(await readFile(join(dataDir, ERROR_REPORTS_DIR, 'sent.jsonl'), 'utf8'), 'the list on disk');

    const of = (where: string, route: string | null) => batch.errors.filter((one) => one.where === where && one.route === route);
    expect(of('server', '/api/v1/orders/:id')).toEqual([expect.objectContaining({ kind: 'TypeError', app: null, browser: null, count: 2 })]);
    expect(of('server', '/apps/:app/customer/pay/:who')).toEqual([expect.objectContaining({ kind: 'TypeError', app: 'private app' })]);
    expect(of('server', '/api/v1/own-answer')).toHaveLength(1);
    expect(batch.errors.some((one) => one.route === '/api/v1/refused')).toBe(false);
    expect(of('background job', 'job:email.send')).toHaveLength(1);
    expect(of('background job', 'job:add-on')).toEqual([expect.objectContaining({ app: 'private app' })]);
    expect(of('background job', null)).toHaveLength(1);
    expect(of('background job', 'schedule:outbox')).toHaveLength(1);
    expect(of('dashboard', null)).toEqual([expect.objectContaining({ kind: 'Error', places: [], browser: 'Safari 26' })]);
    expect(of('customer page', '/apps/:app/customer/*')).toEqual([expect.objectContaining({ kind: 'Error', places: [], app: 'private app', browser: null })]);
    // A line of ours is told; the made-up ones beside it (a file of ours that is not there, a customer's own) are not.
    expect(of('server', '/api/v1/orders/:id')[0]!.places).toEqual(['errors.ts:12']);
    // The times: patterns only, the address nothing answers left out.
    expect(batch.speed.map((row) => row.route)).toContain('/api/v1/orders/:id');
    expect(batch.speed.every((row) => row.requests > 0 && row.slowest >= row.typical)).toBe(true);
  });

  it('leave a crash’s file and the next start’s batch as clean', async () => {
    await reports.set({ on: true, visitors: false });
    reports.crashed(hostile());
    const dir = join(dataDir, ERROR_REPORTS_DIR);
    const [name] = (await readdir(dir)).filter((one) => one.startsWith('crash-'));
    clean(`${name!} ${await readFile(join(dir, name!), 'utf8')}`, 'the crash’s file');
    // The start after it reads the switch, sends the crash and takes its file away.
    await reports.start();
    expect(batches).toHaveLength(1);
    clean(JSON.stringify(batches), 'the batch after a crash');
    expect(batches[0]!.errors).toEqual([expect.objectContaining({ where: 'server', kind: 'TypeError', route: null, places: ['errors.ts:12'], count: 1 })]);
    expect((await readdir(dir)).filter((one) => one.startsWith('crash-'))).toEqual([]);
  });

  it('name an app only when the public catalogue has its very bytes', async () => {
    const install = (manifestKey: string, version: string) => manifestsRepo(meta, { encrypt: (v) => v, decrypt: (v) => v }).install({ manifestKey, version, source: 'file', document: {}, kind: 'app' });
    await install('hollis', '1.0.0');
    await install('bookings', '0.2.15');
    await install('desk', '0.2.1');
    const folders = { app: join(dataDir, 'apps'), 'add-on': join(dataDir, 'add-ons') };
    const bytes: Record<string, string> = { hollis: 'sha512-own', bookings: 'sha512-published', desk: 'sha512-changed' };
    let listed = new Map([['bookings@0.2.15', 'sha512-published'], ['desk@0.2.1', 'sha512-as-published']]);
    const made = () => createCatalogue({ meta, file: join(dataDir, 'public.json'), integrityOf: async (_kind, key) => bytes[key] ?? null, published: { app: async () => listed, 'add-on': async () => new Map() }, folders, isAsPacked: async () => false });
    const first = made();
    await first.refresh();
    // The public one by name; the customer's own, and a changed copy of a public one, by none.
    expect(['bookings', 'hollis', 'desk', 'never-seen'].map((key) => first.nameOf(key))).toEqual(['bookings 0.2.15', 'private app', 'private app', 'private app']);
    // A newer release took its line in the list: it stays named, after a restart too.
    listed = new Map([['bookings@0.3.0', 'sha512-newer']]);
    const second = made();
    await second.refresh();
    expect(second.nameOf('bookings')).toBe('bookings 0.2.15');
    // Whose file a stack names, by the folder it was unpacked in.
    expect(first.ownerOf([join(dataDir, 'elsewhere.js'), join(folders.app, 'hollis', '1.0.0', 'pay.js')])).toBe('hollis');
    expect(first.ownerOf(['/usr/lib/x.js'])).toBeNull();

    await reports.set({ on: true, visitors: false });
    const error = new RangeError('x');
    error.stack = `RangeError: x\n    at pay (${join(folders.app, 'hollis', '1.0.0', 'pay.js')}:3:4)`;
    reports.requestFailed(error, '/api/v1/data/:connectionId/:table');
    await reports.flush(true);
    expect(batches[0]!.errors).toEqual([expect.objectContaining({ kind: 'RangeError', app: 'private app', places: [] })]);
    clean(JSON.stringify(batches), 'the batch');
  });

  it('are not even gathered while reports are off, and a visitor’s browser not without its own yes', async () => {
    const files = errorReportFiles(dataDir);
    await app.inject({ method: 'GET', url: '/api/v1/orders/1' });
    reports.crashed(hostile());
    await reports.flush(true);
    expect(batches).toEqual([]);
    expect(await files.takeCrashes()).toEqual([]);

    await reports.set({ on: true, visitors: false });
    reports.browserFailed({ where: 'customer page', error: { name: 'TypeError' }, userAgent: '', root: null });
    await reports.flush(true);
    expect(batches).toEqual([]);

    // The visitors' yes taken back alone: what their browsers gave until then goes with it, and nothing else does.
    await reports.set({ on: true, visitors: true });
    reports.browserFailed({ where: 'customer page', error: { name: 'TypeError' }, userAgent: '', root: null });
    reports.requestFailed(new RangeError('x'), '/api/v1/kept');
    await reports.set({ on: true, visitors: false });
    await reports.flush(true);
    expect(batches.flatMap((batch) => batch.errors)).toEqual([expect.objectContaining({ where: 'server', route: '/api/v1/kept' })]);
    batches.length = 0;

    // Turned off with something gathered: it is forgotten, not sent later.
    await app.inject({ method: 'GET', url: '/api/v1/orders/1' });
    await reports.set({ on: false, visitors: true });
    await reports.set({ on: true, visitors: false });
    await reports.flush(true);
    expect(batches).toEqual([]);
  });

  it('are not sent when the switch goes off and on again while they are being put together', async () => {
    let held: Promise<void> = Promise.resolve();
    const slow = createErrorReports({ meta, version: '0.4.32', files: errorReportFiles(dataDir), catalogue: { refresh: () => held, nameOf: () => 'private app', nameOfPage: async () => 'private app', ownerOf: () => null } });
    slow.sendWith(async (batch) => void batches.push(batch));
    await slow.set({ on: true, visitors: true });
    slow.requestFailed(new TypeError('x'), '/api/v1/orders');
    let go!: () => void;
    held = new Promise((resolve) => (go = resolve));
    const flushed = slow.flush(true);
    // It waits for the installed packages; the switch goes off and on meanwhile.
    await new Promise((resolve) => setImmediate(resolve));
    held = Promise.resolve();
    await slow.set({ on: false, visitors: false });
    await slow.set({ on: true, visitors: false });
    go();
    await flushed;
    await slow.stop();
    expect(batches).toEqual([]);
  });

  it('keep the day of the switch when it is only said again', async () => {
    const { changedAt } = await reports.set({ on: true, visitors: false }, 1_000);
    expect((await reports.set({ on: true, visitors: false }, 2_000)).changedAt).toBe(changedAt);
    expect((await reports.set({ on: true, visitors: true }, 3_000)).changedAt).toBe(3_000);
  });

  it('say nothing of a report that could not be sent', async () => {
    await reports.set({ on: true, visitors: false });
    reports.jobFailed(new Error('The events address answered 500.'), OPERATOR_EVENT_JOB_KIND, true);
    await reports.flush(true);
    expect(batches).toEqual([]);
  });

  it('all go out when two hours gathered more than one batch holds', async () => {
    let clock = Math.floor(Date.now() / 3_600_000) * 3_600_000 + 3_590_000;
    const two = createErrorReports({ meta, version: '0.4.32', files: errorReportFiles(dataDir), catalogue: createCatalogue({ meta, file: join(dataDir, 'public.json'), integrityOf: async () => null, published: { app: async () => new Map(), 'add-on': async () => new Map() }, folders: { app: 'x', 'add-on': 'y' }, isAsPacked: async () => false }), now: () => clock });
    two.sendWith(async (batch) => void batches.push(batch));
    await two.set({ on: true, visitors: false });
    for (let i = 0; i < 50; i += 1) two.requestFailed(new TypeError('x'), `/api/v1/one/k${String(i)}`);
    clock += 20_000;
    for (let i = 0; i < 5; i += 1) two.requestFailed(new TypeError('x'), `/api/v1/two/k${String(i)}`);
    two.requestAnswered('/api/v1/one', 5);
    await two.flush(true);
    await two.stop();
    expect(batches.map((batch) => [batch.errors.length, batch.speed.length])).toEqual([[50, 1], [5, 0]]);
  });

  it('stop at fifty different ones an hour', async () => {
    await reports.set({ on: true, visitors: false });
    for (let i = 0; i < 80; i += 1) reports.requestFailed(new TypeError('x'), `/api/v1/made/${String.fromCharCode(97 + (i % 26))}${String(i)}`);
    await reports.flush(true);
    reports.requestFailed(new TypeError('x'), '/api/v1/another');
    await reports.flush(true);
    expect(batches.flatMap((batch) => batch.errors)).toHaveLength(50);
  });
});
