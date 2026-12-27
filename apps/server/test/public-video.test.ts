// SPDX-License-Identifier: MIT
/**
 * A FILM ON THE VIDEO SERVICE PLAYS FOR THE RECORD IT WAS UPLOADED FOR, AND
 * ONLY THERE (`video-provider@1`).
 *
 * Against a pretend Adminium Video on a real port, on every engine this run
 * can reach: the editor asks for an upload for one lesson's media column;
 * the lesson takes that film and no other row does; the link says
 * "processing" until the service's signed webhook says ready, then hands
 * out the service's HLS address with a token this server signed itself,
 * under a key it made once and keeps sealed. The attacker's list: a webhook
 * with a wrong or old signature; a film named in another row (written
 * straight into the database); another person's lesson; an upload for a
 * column that holds no files or a record that is not there; the account's
 * hours used up.
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { auditEntityKeyPart, auditRepo, filesRepo, permissionsRepo, rolesRepo, usersRepo, videoRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { FILES_RETENTION_SCHEDULE_NAME } from '../src/compose.js';
import { MEDIA_TOKEN_SLACK_MS } from '../src/public-api/media-token.js';
import { matrixRowsFromGrants } from '../src/rbac/permissions.js';
import { readVideoPull, videoPullKey } from '../src/routes/video/index.js';
import { TEST_SECRET } from './helpers.js';
import { mp4 } from './media-files.js';
import { adminPasswordHash, ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { installInvoicing, invoicingManifest, LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';
import { startFakeVideo, type FakeVideo } from './video-fake.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const fileRule = { file: { accept: ['mp4', 'vtt'], maxBytes: 1024 * 1024 } };

function manifest(): Record<string, unknown> {
  const m = {
    ...invoicingManifest([
      { ref: 'clients', columns: [id, { ref: 'email', type: 'text', maxLength: 254, unique: true }, { ref: 'name', type: 'text', maxLength: 120 }] },
      { ref: 'deliverables', columns: [id, { ref: 'client_id', type: 'fk', references: 'clients' }] },
      {
        ref: 'lessons',
        columns: [
          id,
          { ref: 'deliverable_id', type: 'fk', references: 'deliverables' },
          { ref: 'film', type: 'text', maxLength: 64, nullable: true, rules: fileRule },
          { ref: 'note', type: 'text', maxLength: 64, nullable: true },
        ],
      },
    ]),
    publicAccess: [
      { table: 'clients', methods: ['GET'], select: ['name'], claim: { match: ['email', 'name'] } },
      { table: 'deliverables', methods: ['GET'], select: ['id'], claimedBy: { table: 'clients', column: 'client_id' } },
      { table: 'lessons', methods: ['GET'], select: ['id', 'film', 'note'], media: ['film'], visibleWith: { table: 'deliverables', via: 'deliverable_id' } },
    ],
  };
  ((m as Record<string, unknown>)['compatibility'] as Record<string, unknown>)['minAdminiumVersion'] = '0.4.0-rc.16';
  return m;
}

describe.each(LEGS)('a film on the video service — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let served: Served;
  let fake: FakeVideo;
  let dataDir: string;
  let cookie: string;
  let ada: string;
  let ben: string;
  let tableId: string;
  let film: string;
  const lessons = () => `${h.real('lessons')}_claimed`;
  const inject = (method: 'GET' | 'POST' | 'PATCH', url: string, payload?: unknown, headers: Record<string, string> = {}) =>
    served.composed.app.inject({ method, url, headers: { cookie, ...headers }, ...(payload === undefined ? {} : { payload: payload as Record<string, unknown> }) });
  const upload = (recordId: string, column = 'film') => inject('POST', '/api/v1/video/uploads', { connectionId: h.connectionId, table: tableId, column, recordId, title: 'Lesson one' });
  const link = (row: number, session: string) => served.post(`/media/${lessons()}/${String(row)}/film`, {}, session);
  const hook = (body: string, headers: Record<string, string>) => served.composed.app.inject({ method: 'POST', url: '/api/v1/integrations/video/webhook', headers, payload: body });

  beforeAll(async () => {
    if (!available) return;
    fake = await startFakeVideo();
    dataDir = await mkdtemp(join(tmpdir(), 'public-video-'));
    h = await installInvoicing(dialect, manifest());
    const keyId = (h.reply['publicAccess'] as { keyId: string }).keyId;
    served = await servePublic(h, keyId, { ADMINIUM_DATA_DIR: dataDir, ...fake.env });
    const desk = await usersRepo(h.meta).create({ email: 'desk@studio.dev', name: 'Desk', passwordHash: await adminPasswordHash() });
    await rolesRepo(h.meta).assignToUser(desk.id, (await rolesRepo(h.meta).findBySlug('super-admin'))!.id);
    const login = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'desk@studio.dev', password: ADMIN_PASSWORD } });
    cookie = sessionCookie(login.headers['set-cookie']);
    const t = h.real;
    await h.rows(`insert into ${t('clients')} (email, name) values ('ada@example.com', 'Ada')`);
    await h.rows(`insert into ${t('clients')} (email, name) values ('ben@example.com', 'Ben')`);
    await h.rows(`insert into ${t('deliverables')} (client_id) values (1)`);
    await h.rows(`insert into ${t('deliverables')} (client_id) values (2)`);
    await h.rows(`insert into ${t('lessons')} (deliverable_id) values (1)`); // 1: Ada's
    await h.rows(`insert into ${t('lessons')} (deliverable_id) values (1)`); // 2: Ada's
    await h.rows(`insert into ${t('lessons')} (deliverable_id) values (2)`); // 3: Ben's
    // A table of the database Adminium was never told of.
    await h.rows('create table unread_films (id integer primary key, film varchar(64))');
    tableId = (await writerFor(h)).targetOf('lessons').table.id;
    const claim = async (email: string, name: string) => ((await served.post('/claim', { match: { email, name } })).json() as { data: { session: string } }).data.session;
    ada = await claim('ada@example.com', 'Ada');
    ben = await claim('ben@example.com', 'Ben');
  }, 120_000);

  afterAll(async () => {
    if (!available) return;
    await served.close();
    await h.close();
    await fake.close();
    await rm(dataDir, { recursive: true, force: true });
  });

  it.skipIf(!available)('hands the editor an upload for one record’s column, and audits it', async () => {
    const res = await upload('1');
    expect(res.statusCode, res.body).toBe(200);
    const data = (res.json() as { data: { id: string; state: string; uploadUrl: string; recordId: string; column: string; maxBytes: number } }).data;
    expect(data).toMatchObject({ state: 'waiting', recordId: '1', column: 'film', maxBytes: 2_000_000_000 });
    expect(data.id).toMatch(/^vid_/);
    expect(data.uploadUrl).toMatch(/^http:\/\/fake\/upload\/ast_/);
    film = data.id;
    // The service was told this server's own id, and only with the installation's key.
    const asked = fake.calls.find((call) => call.path === '/v1/uploads');
    expect(asked?.body).toMatchObject({ passthrough: film, playback_policy: 'signed', title: 'Lesson one' });
    expect(await auditRepo(h.meta).list({ action: 'video.upload' })).toHaveLength(1);
  });

  it.skipIf(!available)('refuses an upload for no record, no file column, no session, or with the hours used up', async () => {
    expect((await upload('99')).statusCode).toBe(404);
    const noFiles = await upload('1', 'note');
    expect(noFiles.statusCode, noFiles.body).toBe(422);
    const anonymous = await served.composed.app.inject({ method: 'POST', url: '/api/v1/video/uploads', payload: { connectionId: h.connectionId, table: tableId, column: 'film', recordId: '1' } });
    expect(anonymous.statusCode).toBe(401);
    fake.refuseUploads = { status: 402, code: 'video_storage_full' };
    try {
      const full = await upload('2');
      expect(full.statusCode).toBe(402);
      expect((full.json() as { error: { code: string } }).error.code).toBe('VIDEO_HOURS_USED_UP');
    } finally {
      fake.refuseUploads = null;
    }
  });

  it.skipIf(!available)('lets the record take its own film, and no other row', async () => {
    const own = await inject('PATCH', `/api/v1/data/${h.connectionId}/${tableId}/1`, { values: { film } });
    expect(own.statusCode, own.body).toBe(200);
    const other = await inject('PATCH', `/api/v1/data/${h.connectionId}/${tableId}/2`, { values: { film } });
    expect(other.statusCode, other.body).toBe(422);
    // Saved again unchanged, the row keeps it.
    const again = await inject('PATCH', `/api/v1/data/${h.connectionId}/${tableId}/1`, { values: { film, note: 'kept' } });
    expect(again.statusCode, again.body).toBe(200);
  });

  it.skipIf(!available)('says processing until the service’s signed webhook says ready', async () => {
    const waiting = await link(1, ada);
    expect(waiting.statusCode, waiting.body).toBe(200);
    expect((waiting.json() as { data: unknown }).data).toEqual({ kind: 'provider', state: 'processing', provider: 'adminium-video', hlsUrl: null, thumbnailUrl: null, storyboardUrl: null, expiresAt: null, durationMs: null });

    const asset = [...fake.assets.values()].find((one) => one.passthrough === film)!;
    const ready = { ...asset, status: 'ready', duration_s: 90 };
    // A wrong secret, and a right one five minutes and more old: refused, and nothing changes.
    const wrong = fake.webhook('asset.ready', ready, { secret: 'not-the-secret' });
    expect((await hook(wrong.body, wrong.headers)).statusCode).toBe(401);
    const old = fake.webhook('asset.ready', ready, { at: Date.now() - 10 * 60_000 });
    expect((await hook(old.body, old.headers)).statusCode).toBe(401);
    // The signature is over the bytes: the same body spaced differently is refused.
    const signed = fake.webhook('asset.ready', ready);
    expect((await hook(signed.body.replace('{', '{ '), signed.headers)).statusCode).toBe(401);
    expect((await videoRepo(h.meta).findById(film))?.state).toBe('waiting');

    expect((await hook(signed.body, signed.headers)).statusCode).toBe(200);
    // An event this server does not act on, signed, is taken and changes nothing.
    const other = fake.webhook('ops.digest', {});
    expect((await hook(other.body, other.headers)).statusCode).toBe(200);
    const state = await inject('GET', `/api/v1/video/assets/${film}`);
    expect(state.statusCode, state.body).toBe(200);
    expect((state.json() as { data: unknown }).data).toMatchObject({ id: film, state: 'ready', durationMs: 90_000 });
  });

  it.skipIf(!available)('plays a ready film by a token this server signed, under a key it made once', async () => {
    const before = Date.now();
    const res = await link(1, ada);
    expect(res.statusCode, res.body).toBe(200);
    const data = (res.json() as { data: { kind: string; state: string; hlsUrl: string; thumbnailUrl: string; expiresAt: number; durationMs: number } }).data;
    expect(data).toMatchObject({ kind: 'provider', state: 'ready', durationMs: 90_000 });
    const asset = [...fake.assets.values()].find((one) => one.passthrough === film)!;
    const match = new RegExp(`^${fake.url}/hls/${asset.playback_id}/([^/]+)/master\\.m3u8$`).exec(data.hlsUrl);
    expect(match, data.hlsUrl).not.toBeNull();
    expect(data.thumbnailUrl).toBe(`${fake.url}/thumb/${asset.playback_id}/${match![1]!}/thumbnail.jpg`);
    expect((data as unknown as { storyboardUrl: string }).storyboardUrl).toBe(`${fake.url}/thumb/${asset.playback_id}/${match![1]!}/storyboard.vtt`);
    const checked = fake.check(match![1]!, asset.playback_id);
    expect(checked.ok, JSON.stringify(checked)).toBe(true);
    const claims = (checked as unknown as { claims: { aud: string; exp: number; iat: number; viewer: string } }).claims;
    expect(claims.aud).toBe('v');
    // The film's length and half an hour, never more (a shorter session would make it shorter).
    expect(claims.exp - claims.iat).toBeLessThanOrEqual(90 + MEDIA_TOKEN_SLACK_MS / 1000);
    expect(data.expiresAt).toBeGreaterThan(before);
    expect(data.expiresAt).toBeLessThanOrEqual(Date.now() + 90_000 + MEDIA_TOKEN_SLACK_MS);
    // The viewer is a keyed hash: nothing of Ada. Her whole address and name, for a hash may spell three letters by chance.
    expect(claims.viewer).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(JSON.stringify(claims)).not.toMatch(/ada@example|"ada"/i);

    // A second link: the same key, no second ask; its private half is kept sealed.
    expect((await link(1, ada)).statusCode).toBe(200);
    expect(fake.calls.filter((call) => call.path === '/v1/signing-keys')).toHaveLength(1);
    const kept = await videoRepo(h.meta).provider('adminium-video');
    expect(kept?.signingKeyId).toBe([...fake.keys.keys()][0]);
    expect(kept?.signingKeyEncrypted).not.toMatch(/PRIVATE KEY/);
  });

  it.skipIf(!available)('plays nothing for another person, nor in a row the film was not uploaded for', async () => {
    expect((await link(1, ben)).statusCode).toBe(404);
    // Written straight into the database, past the editor's judge: Ben's lesson names Ada's film.
    await h.rows(`update ${h.real('lessons')} set film = '${film}' where id = 3`);
    expect((await link(3, ben)).statusCode).toBe(404);
    // A made-up id of the right shape plays nothing either.
    await h.rows(`update ${h.real('lessons')} set film = 'vid_01JZ0000000000000000000000' where id = 2`);
    expect((await link(2, ada)).statusCode).toBe(404);
  });

  it.skipIf(!available)('stops handing out the film once the service says it was deleted', async () => {
    const asset = [...fake.assets.values()].find((one) => one.passthrough === film)!;
    const gone = fake.webhook('asset.deleted', { id: asset.id, passthrough: film, restorable_until: null });
    expect((await hook(gone.body, gone.headers)).statusCode).toBe(200);
    expect((await link(1, ada)).statusCode).toBe(404);
    const back = fake.webhook('asset.restored', { ...asset, status: 'ready', duration_s: 90 });
    expect((await hook(back.body, back.headers)).statusCode).toBe(200);
    expect((await link(1, ada)).statusCode).toBe(200);
  });

  it.skipIf(!available)('hands a film already kept here to the service by a pull link an hour long', async () => {
    const bytes = mp4(30, 4);
    const up = await inject('POST', `/api/v1/files?filename=made.mp4&connectionId=${h.connectionId}&table=${encodeURIComponent(tableId)}`, bytes, { 'content-type': 'video/mp4' });
    expect(up.statusCode, up.body).toBe(201);
    const fileId = (up.json() as { data: { id: string } }).data.id;
    // The row holds the file first, as Adminium Studio saves it.
    const first = await inject('PATCH', `/api/v1/data/${h.connectionId}/${tableId}/2`, { values: { film: fileId } });
    expect(first.statusCode, first.body).toBe(200);
    // With no bucket and no public address the service could not reach it.
    const nowhere = await inject('POST', '/api/v1/video/from-file', { connectionId: h.connectionId, table: tableId, column: 'film', recordId: '2', fileId });
    expect(nowhere.statusCode).toBe(409);
    expect((nowhere.json() as { error: { code: string } }).error.code).toBe('VIDEO_UNREACHABLE');
    // The same instance at its public address.
    const keyId = (h.reply['publicAccess'] as { keyId: string }).keyId;
    const there = await servePublic(h, keyId, { ADMINIUM_DATA_DIR: dataDir, ADMINIUM_PUBLIC_ORIGIN: 'https://school.example.com', ...fake.env });
    const res = await there.composed.app.inject({ method: 'POST', url: '/api/v1/video/from-file', headers: { cookie, host: 'school.example.com' }, payload: { connectionId: h.connectionId, table: tableId, column: 'film', recordId: '2', fileId } });
    await there.close();
    expect(res.statusCode, res.body).toBe(200);
    const made = (res.json() as { data: { id: string; state: string; recordId: string } }).data;
    expect(made).toMatchObject({ state: 'processing', recordId: '2' });
    const asked = fake.calls.filter((call) => call.path === '/v1/assets').at(-1)!.body as { input_url: string; passthrough: string; title: string };
    expect(asked.passthrough).toBe(made.id);
    expect(asked.title).toBe('made.mp4');
    // On this server's disk: a link to this server, for that one file.
    const link = new URL(asked.input_url);
    expect(link.origin).toBe('https://school.example.com');
    const token = link.pathname.replace('/api/v1/integrations/video/pull/', '');
    expect(readVideoPull(videoPullKey(TEST_SECRET), token, Date.now())).toBe(fileId);
    expect(readVideoPull(videoPullKey(TEST_SECRET), token, Date.now() + 3_601_000)).toBeNull();
    const pulled = await served.composed.app.inject({ method: 'GET', url: link.pathname });
    expect(pulled.statusCode).toBe(200);
    expect(pulled.headers['content-type']).toBe('video/mp4');
    expect(pulled.rawPayload.equals(bytes)).toBe(true);
    // A token changed by a byte, or for another file, serves nothing.
    expect((await served.composed.app.inject({ method: 'GET', url: `${link.pathname.slice(0, -2)}xx` })).statusCode).toBe(404);
    // The row takes the film it was made for.
    const own = await inject('PATCH', `/api/v1/data/${h.connectionId}/${tableId}/2`, { values: { film: made.id } });
    expect(own.statusCode, own.body).toBe(200);
    // The file it held is in the bin now, and the service may not have fetched it yet: the link still reads it.
    expect((await filesRepo(h.meta).findById(fileId))!.deletedAt).not.toBeNull();
    const late = await served.composed.app.inject({ method: 'GET', url: link.pathname });
    expect(late.statusCode).toBe(200);
    expect(late.rawPayload.equals(bytes)).toBe(true);
    expect(await auditRepo(h.meta).list({ action: 'video.from-file' })).toHaveLength(1);
  });

  it.skipIf(!available)('hands over no file that is not a video, nor one of another person’s', async () => {
    const text = await inject('POST', `/api/v1/files?filename=a.vtt&connectionId=${h.connectionId}`, 'WEBVTT\n\n', { 'content-type': 'text/vtt' });
    expect(text.statusCode, text.body).toBe(201);
    const notVideo = await inject('POST', '/api/v1/video/from-file', { connectionId: h.connectionId, table: tableId, column: 'film', recordId: '2', fileId: (text.json() as { data: { id: string } }).data.id });
    expect(notVideo.statusCode).toBe(404);
    const unknown = await inject('POST', '/api/v1/video/from-file', { connectionId: h.connectionId, table: tableId, column: 'film', recordId: '2', fileId: 'file_01JZ0000000000000000000000' });
    expect(unknown.statusCode).toBe(404);
  });

  it.skipIf(!available)('hands over a person’s own upload only while they may read the row it hangs on', async () => {
    // An editor of lessons alone.
    const editor = await usersRepo(h.meta).create({ email: 'editor@studio.dev', name: 'Editor', passwordHash: await adminPasswordHash() });
    const role = await rolesRepo(h.meta).create({ slug: 'lesson-editor', name: 'Lesson editor' });
    for (const row of matrixRowsFromGrants([`table:${h.connectionId}:${tableId}:read`, `table:${h.connectionId}:${tableId}:update`]).rows) await permissionsRepo(h.meta).grant(role.id, row.resourceKind, row.resourceRef, row.actions as never);
    await rolesRepo(h.meta).assignToUser(editor.id, role.id);
    const login = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'editor@studio.dev', password: ADMIN_PASSWORD } });
    const as = { cookie: sessionCookie(login.headers['set-cookie']) };
    const up = await inject('POST', `/api/v1/files?filename=mine.mp4&connectionId=${h.connectionId}&table=${encodeURIComponent(tableId)}`, mp4(30, 4), { 'content-type': 'video/mp4', ...as });
    expect(up.statusCode, up.body).toBe(201);
    const fileId = (up.json() as { data: { id: string } }).data.id;
    const handOver = () => inject('POST', '/api/v1/video/from-file', { connectionId: h.connectionId, table: tableId, column: 'film', recordId: '2', fileId }, as);
    // Theirs, and on no row yet: past the check, stopped only because this instance has no public address.
    expect((await handOver()).statusCode).toBe(409);
    // A client's row holds it now, a table their role does not read.
    const clients = (await writerFor(h)).targetOf('clients').table.id;
    await h.meta.db.updateTable('adminium_files').set({ entityTable: auditEntityKeyPart(clients), entityId: '1' }).where('id', '=', fileId).execute();
    expect((await handOver()).statusCode).toBe(404);
  });

  it.skipIf(!available)('takes a film no row holds off the service, a day after it was first found so', async () => {
    const DAY = 86_400_000;
    const videos = videoRepo(h.meta);
    const sweep = () => served.composed.jobs.scheduler.trigger(FILES_RETENTION_SCHEDULE_NAME);
    const put = async (value: string | null) => expect((await inject('PATCH', `/api/v1/data/${h.connectionId}/${tableId}/1`, { values: { film: value } })).statusCode).toBe(200);
    const older = (videoId: string, change: { createdAt?: number; unusedSince?: number }) => h.meta.db.updateTable('adminium_video_assets').set(change).where('id', '=', videoId).execute();
    const now = async (videoId: string) => (await videos.findById(videoId))!;
    const make = async () => ((await upload('1')).json() as { data: { id: string } }).data.id;
    const held = await make();
    const replaced = await make();
    const fresh = await make();
    await put(replaced);
    await put(held);
    for (const one of [held, replaced]) await older(one, { createdAt: Date.now() - 2 * DAY });

    await sweep();
    expect((await now(held)).unusedSince).toBeNull();
    expect((await now(replaced)).unusedSince).not.toBeNull();
    // Uploaded a moment ago, its row not saved yet: not asked about.
    expect((await now(fresh)).unusedSince).toBeNull();
    await sweep();
    expect((await now(replaced)).state).not.toBe('deleted');

    // Put back in between: unmarked, its day begins again.
    await put(replaced);
    await older(replaced, { unusedSince: Date.now() - 2 * DAY });
    await sweep();
    expect(await now(replaced)).toMatchObject({ unusedSince: null, state: 'waiting' });
    await put(held);
    await older(held, { unusedSince: null as unknown as number });
    await sweep();
    await older(replaced, { unusedSince: Date.now() - DAY });

    const gone = fake.calls.filter((call) => call.method === 'DELETE').length;
    await sweep();
    expect((await now(replaced)).state).toBe('deleted');
    expect(fake.calls.filter((call) => call.method === 'DELETE')).toHaveLength(gone + 1);
    expect(fake.assets.has((await now(replaced)).assetId)).toBe(false);
    expect(fake.assets.has((await now(held)).assetId)).toBe(true);
    expect((await now(held)).state).not.toBe('deleted');

    // A film of a table that is gone with its rows goes; one whose table only is not read by Adminium is kept.
    const [dropped, unread] = [await make(), await make()];
    await h.meta.db.updateTable('adminium_video_assets').set({ entityTable: 'dropped_films', createdAt: Date.now() - 2 * DAY, unusedSince: Date.now() - 2 * DAY }).where('id', '=', dropped).execute();
    await h.meta.db.updateTable('adminium_video_assets').set({ entityTable: 'unread_films', createdAt: Date.now() - 2 * DAY, unusedSince: Date.now() - 2 * DAY }).where('id', '=', unread).execute();
    await sweep();
    expect((await now(dropped)).state).toBe('deleted');
    expect((await now(unread)).state).not.toBe('deleted');

    // Restored at the service: back, with its day begun again.
    const asset = { id: (await now(replaced)).assetId, status: 'ready', playback_id: 'pbrestored01', duration_s: 5, passthrough: replaced };
    const back = fake.webhook('asset.restored', asset);
    expect((await hook(back.body, back.headers)).statusCode).toBe(200);
    expect(await now(replaced)).toMatchObject({ state: 'ready', unusedSince: null });
  });
});
