// SPDX-License-Identifier: MIT
/**
 * NO FILM OF A SPECIAL TABLE IS AT A VIDEO SERVICE, OR GOES THERE: against a
 * pretend service on a real port, on every engine this run can reach.
 *
 * Four calls keep it so, each with a test of its own that fails without it: a
 * film or a title sent for a special row; a file that hangs on a special row,
 * sent for somebody else's ordinary one; the link the service fetches a file
 * by; and the address a film plays at. Each is asked for before the table is
 * marked too, so that it is the mark alone that closes it. A last one says what
 * becomes of films that were there before the mark.
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { newId, rolesRepo, usersRepo, videoRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { FILES_RETENTION_SCHEDULE_NAME } from '../src/compose.js';
import { adminPasswordHash, ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { installInvoicing, invoicingManifest, LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';
import { mp4 } from './media-files.js';
import { servePublic, type Served } from './public-lane.helpers.js';
import { startFakeVideo, type FakeVideo } from './video-fake.js';

const DAY = 86_400_000;
const HOST = 'school.example.com';
const id = { ref: 'id', type: 'int', role: 'pk' };
const film = { ref: 'film', type: 'text', maxLength: 64, nullable: true, rules: { file: { accept: ['mp4'], maxBytes: 1024 * 1024 } } };

function manifest(): Record<string, unknown> {
  const m: Record<string, unknown> = {
    ...invoicingManifest([
      { ref: 'lessons', columns: [id, { ref: 'title', type: 'text', maxLength: 80 }, film] },
      { ref: 'therapies', columns: [id, { ref: 'title', type: 'text', maxLength: 80 }, film] },
    ]),
    publicAccess: [{ table: 'lessons', methods: ['GET'], select: ['id', 'film'], media: ['film'] }],
  };
  (m['compatibility'] as Record<string, unknown>)['minAdminiumVersion'] = '0.4.0-rc.16';
  return m;
}

type Doc = Record<string, never>;
const said = (reply: { statusCode: number; body: string }): unknown[] => {
  const error = (JSON.parse(reply.body) as { error?: { code: string; details?: { reason?: string } } }).error;
  return [reply.statusCode, error?.code, error?.details?.reason];
};
const KEPT_HERE = [403, 'TABLE_FORBIDDEN', 'special'];

describe.each(LEGS)('films and special tables — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let served: Served;
  let fake: FakeVideo;
  let dataDir: string;
  let cookie: string;
  const table: Record<string, string> = {};
  const inject = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: unknown, headers: Record<string, string> = {}) =>
    served.composed.app.inject({ method, url, headers: { cookie, host: HOST, ...headers }, ...(payload === undefined ? {} : { payload: payload as Doc }) });
  const send = (path: 'uploads' | 'from-file', ref: string, more: Record<string, unknown> = {}) =>
    inject('POST', `/api/v1/video/${path}`, { connectionId: h.connectionId, table: table[ref], column: 'film', recordId: '1', title: 'Her back', ...more });
  /** Everything the service was asked to take. */
  const taken = () => fake.calls.filter((call) => call.path === '/v1/uploads' || call.path === '/v1/assets').length;
  /** A film kept here, held by the table's first row. */
  const fileOn = async (ref: string): Promise<string> => {
    const up = await inject('POST', `/api/v1/files?filename=her-back.mp4&connectionId=${h.connectionId}&table=${encodeURIComponent(table[ref]!)}`, mp4(30, 4), { 'content-type': 'video/mp4' });
    expect(up.statusCode, up.body).toBe(201);
    const fileId = (up.json() as { data: { id: string } }).data.id;
    const held = await inject('PATCH', `/api/v1/data/${h.connectionId}/${table[ref]!}/1`, { values: { film: fileId } });
    expect(held.statusCode, held.body).toBe(200);
    return fileId;
  };
  /** The mark alone, as an update has just written it. */
  const marked = async <T>(ref: string, run: () => Promise<T>): Promise<T> => {
    const now = Date.now();
    await h.meta.db
      .insertInto('adminium_schema_overrides')
      .values({ id: newId('ovr'), connectionId: h.connectionId, op: 'table.special', tableName: table[ref], columnName: null, value: JSON.stringify({ subject: 'title' }), origin: 'user', status: 'active', createdAt: now, updatedAt: now } as never)
      .execute();
    try {
      return await run();
    } finally {
      await h.meta.db.deleteFrom('adminium_schema_overrides').where('op', '=', 'table.special' as never).execute();
    }
  };

  beforeAll(async () => {
    if (!available) return;
    fake = await startFakeVideo();
    dataDir = await mkdtemp(join(tmpdir(), 'special-video-'));
    h = await installInvoicing(dialect, manifest());
    served = await servePublic(h, (h.reply['publicAccess'] as { keyId: string }).keyId, { ADMINIUM_DATA_DIR: dataDir, ADMINIUM_PUBLIC_ORIGIN: `https://${HOST}`, ...fake.env });
    // The owner: whoever is refused least.
    const owner = await usersRepo(h.meta).create({ email: 'owner@studio.dev', name: 'Owner', passwordHash: await adminPasswordHash() });
    await rolesRepo(h.meta).assignToUser(owner.id, (await rolesRepo(h.meta).findBySlug('super-admin'))!.id);
    const login = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', headers: { host: HOST }, payload: { email: 'owner@studio.dev', password: ADMIN_PASSWORD } });
    cookie = sessionCookie(login.headers['set-cookie']);
    for (const ref of ['lessons', 'therapies']) {
      await h.rows(`insert into ${h.real(ref)} (title) values ('One')`);
      table[ref] = (await writerFor(h)).targetOf(ref).table.id;
    }
  }, 120_000);

  afterAll(async () => {
    if (!available) return;
    await served.close();
    await h.close();
    await fake.close();
    await rm(dataDir, { recursive: true, force: true });
  });

  it.skipIf(!available)('a special row sends neither a film nor its title, by an upload or by a file', async () => {
    const fileId = await fileOn('lessons');
    expect((await send('uploads', 'therapies')).statusCode).toBe(200);
    const before = taken();
    await marked('therapies', async () => {
      expect(said(await send('uploads', 'therapies'))).toEqual(KEPT_HERE);
      // The file itself is an ordinary table's: it is the row that keeps it here.
      expect(said(await send('from-file', 'therapies', { fileId }))).toEqual(KEPT_HERE);
      // One that is not there is refused in the same words.
      expect(said(await send('uploads', 'therapies', { recordId: '99' }))).toEqual(KEPT_HERE);
      expect(taken()).toBe(before);
      // The other table's go as ever.
      expect((await send('uploads', 'lessons')).statusCode).toBe(200);
    });
  });

  it.skipIf(!available)('a file of a special row is not sent for an ordinary one, by whoever put it there', async () => {
    const fileId = await fileOn('therapies');
    const before = taken();
    await marked('therapies', async () => {
      expect(said(await send('from-file', 'lessons', { fileId }))).toEqual(KEPT_HERE);
      expect(taken()).toBe(before);
    });
    expect((await send('from-file', 'lessons', { fileId })).statusCode).toBe(200);
    expect(taken()).toBe(before + 1);
  });

  it.skipIf(!available)('a link the service was given before the mark fetches nothing after it', async () => {
    expect((await send('from-file', 'lessons', { fileId: await fileOn('therapies') })).statusCode).toBe(200);
    const link = new URL((fake.calls.filter((call) => call.path === '/v1/assets').at(-1)!.body as { input_url: string }).input_url).pathname;
    const pull = () => served.composed.app.inject({ method: 'GET', url: link, headers: { host: HOST } });
    expect((await pull()).statusCode).toBe(200);
    await marked('therapies', async () => {
      const reply = await pull();
      expect([reply.statusCode, reply.body]).toEqual([404, '']);
    });
    // The row the film was meant for does not matter here: the file hangs on the other.
    await marked('lessons', async () => expect((await pull()).statusCode).toBe(200));
  });

  it.skipIf(!available)('a film there before the mark is given no address to play at after it', async () => {
    const made = ((await send('uploads', 'lessons')).json() as { data: { id: string } }).data.id;
    expect((await inject('PATCH', `/api/v1/data/${h.connectionId}/${table['lessons']!}/1`, { values: { film: made } })).statusCode).toBe(200);
    const asset = [...fake.assets.values()].find((one) => one.passthrough === made)!;
    const ready = fake.webhook('asset.ready', { ...asset, status: 'ready', duration_s: 90 });
    expect((await served.composed.app.inject({ method: 'POST', url: '/api/v1/integrations/video/webhook', headers: { ...ready.headers, host: HOST }, payload: ready.body })).statusCode).toBe(200);
    const play = () => served.composed.app.inject({ method: 'POST', url: `/api/v1/public/media/${h.real('lessons')}/1/film`, headers: { ...served.headers(), host: HOST }, payload: {} });
    const plays = await play();
    expect(plays.statusCode, plays.body).toBe(200);
    expect(plays.body).toContain('/hls/');
    await marked('lessons', async () => {
      const reply = await play();
      expect(reply.statusCode, reply.body).toBe(404);
      expect(reply.body).not.toContain('/hls/');
    });
    expect((await play()).statusCode).toBe(200);
  });

  it.skipIf(!available)('a film there before the mark goes once its row was deleted, and stays while the row does', async () => {
    const repo = videoRepo(h.meta);
    const made = ((await send('uploads', 'therapies')).json() as { data: { id: string } }).data.id;
    expect((await inject('PATCH', `/api/v1/data/${h.connectionId}/${table['therapies']!}/1`, { values: { film: made } })).statusCode).toBe(200);
    const older = (change: { createdAt?: number; unusedSince?: number }) => h.meta.db.updateTable('adminium_video_assets').set(change).where('id', '=', made).execute();
    const sweep = () => served.composed.jobs.scheduler.trigger(FILES_RETENTION_SCHEDULE_NAME);
    await older({ createdAt: Date.now() - 3 * DAY });
    const assetId = (await repo.findById(made))!.assetId;
    await marked('therapies', async () => {
      await sweep();
      expect(await repo.findById(made)).toMatchObject({ unusedSince: null });
      const gone = await inject('DELETE', `/api/v1/data/${h.connectionId}/${table['therapies']!}/1`);
      expect(gone.statusCode, gone.body).toBeLessThan(300);
      await sweep();
      expect((await repo.findById(made))!.unusedSince).not.toBeNull();
      await older({ unusedSince: Date.now() - 2 * DAY });
      await sweep();
      expect((await repo.findById(made))!.state).toBe('deleted');
      expect(fake.assets.has(assetId)).toBe(false);
    });
  });
});
