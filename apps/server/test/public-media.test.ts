// SPDX-License-Identifier: MIT
/**
 * A FILM PLAYS BY A SIGNED LINK, AND ONLY THE FILM IT WAS MADE FOR (LA3).
 *
 * A signed-in client asks for a link to the film a media column of a row of
 * theirs names (`POST /public/media/<ref>/<row>/<column>`), and a player that
 * sends no header plays it (`GET /public/media/<token>`), in pieces. Over the
 * wire, uploaded through the real files route, on every engine this run can
 * reach.
 *
 * The attacker's list: a link changed to name another row, column, file or
 * session; a link after "end every session"; a piece past the end of the
 * file; a link of a key taken back; an anonymous link of a course a person
 * signs in to, asked for or made by hand. Each is refused, and none plays.
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { filesRepo, mediaPositionsRepo, newId, publicSessionsRepo, rolesRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { mediaKey, signMediaToken, type MediaClaim } from '../src/public-api/media-token.js';
import { adminPasswordHash, ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { TEST_SECRET } from './helpers.js';
import { mp4, VTT } from './media-files.js';
import { installInvoicing, invoicingManifest, LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';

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
          { ref: 'captions', type: 'text', maxLength: 64, nullable: true, rules: fileRule },
          { ref: 'note', type: 'text', maxLength: 64, nullable: true },
        ],
      },
      { ref: 'trailers', columns: [id, { ref: 'title', type: 'text', maxLength: 80 }, { ref: 'film', type: 'text', maxLength: 64, nullable: true, rules: fileRule }] },
    ]),
    publicAccess: [
      { table: 'clients', methods: ['GET'], select: ['name'], claim: { match: ['email', 'name'] } },
      { table: 'deliverables', methods: ['GET'], select: ['id'], claimedBy: { table: 'clients', column: 'client_id' } },
      { table: 'lessons', methods: ['GET'], select: ['id', 'film', 'captions', 'note'], media: ['film', 'captions'], visibleWith: { table: 'deliverables', via: 'deliverable_id' } },
      { table: 'trailers', methods: ['GET'], select: ['id', 'title', 'film'], media: ['film'] },
    ],
  };
  ((m as Record<string, unknown>)['compatibility'] as Record<string, unknown>)['minAdminiumVersion'] = '0.4.0-rc.16';
  return m;
}

const decode = (path: string): unknown[] => JSON.parse(Buffer.from(path.split('/').pop()!.split('.')[0]!, 'base64url').toString('utf8')) as unknown[];
const claimOf = (path: string): MediaClaim => {
  const [, keyId, sessionId, ref, rowId, column, fileId, entityTable, entityId, expiresAt] = decode(path) as [number, string, string | null, string, string, string, string, string, string, number];
  return { keyId, sessionId, ref, rowId, column, fileId, entityTable, entityId, expiresAt };
};
/** A link signed by hand with the server's own key: what a leaked secret could make, and more than any attacker can. */
const forge = (claim: MediaClaim): string => `/public/media/${signMediaToken(mediaKey(TEST_SECRET), claim)}`;
/** The same payload, changed, under the signature the server gave: what an attacker can make. */
const tamper = (path: string, change: (parts: unknown[]) => void): string => {
  const [payload, signature] = path.split('/').pop()!.split('.') as [string, string];
  const parts = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as unknown[];
  change(parts);
  return `/public/media/${Buffer.from(JSON.stringify(parts)).toString('base64url')}.${signature}`;
};

describe.each(LEGS)('a film by its signed link — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let served: Served;
  let dataDir: string;
  let ada: string;
  let ben: string;
  let keyId: string;
  let cookie: string;
  const files: Record<string, string> = {};
  const FILM = mp4(90);
  const lessons = () => `${h.real('lessons')}_claimed`;
  const trailers = () => h.real('trailers');
  /** A player: no key, no session, no origin; a range when it seeks. */
  const play = (path: string, headers: Record<string, string> = {}, method: 'GET' | 'HEAD' = 'GET') =>
    served.composed.app.inject({ method, url: `/api/v1${path}`, headers });
  const link = (ref: string, row: number, column: string, session?: string) => served.post(`/media/${ref}/${String(row)}/${column}`, {}, session);

  beforeAll(async () => {
    if (!available) return;
    dataDir = await mkdtemp(join(tmpdir(), 'public-media-'));
    h = await installInvoicing(dialect, manifest());
    keyId = (h.reply['publicAccess'] as { keyId: string }).keyId;
    served = await servePublic(h, keyId, { ADMINIUM_DATA_DIR: dataDir });
    const desk = await usersRepo(h.meta).create({ email: 'desk@studio.dev', name: 'Desk', passwordHash: await adminPasswordHash() });
    await rolesRepo(h.meta).assignToUser(desk.id, (await rolesRepo(h.meta).findBySlug('super-admin'))!.id);
    const login = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'desk@studio.dev', password: ADMIN_PASSWORD } });
    cookie = sessionCookie(login.headers['set-cookie']);
    for (const [name, bytes, type] of [
      ['one.mp4', FILM, 'video/mp4'],
      ['two.mp4', mp4(30, 9), 'video/mp4'],
      ['bens.mp4', mp4(60, 3), 'video/mp4'],
      ['one.vtt', VTT, 'text/vtt'],
      ['trailer.mp4', mp4(20, 5), 'video/mp4'],
    ] as const) {
      const res = await served.composed.app.inject({ method: 'POST', url: `/api/v1/files?filename=${name}&connectionId=${h.connectionId}`, headers: { cookie, 'content-type': type }, payload: bytes });
      expect(res.statusCode, res.body).toBe(201);
      files[name] = (res.json() as { data: { id: string } }).data.id;
    }
    const t = h.real;
    await h.rows(`insert into ${t('clients')} (email, name) values ('ada@example.com', 'Ada')`);
    await h.rows(`insert into ${t('clients')} (email, name) values ('ben@example.com', 'Ben')`);
    await h.rows(`insert into ${t('deliverables')} (client_id) values (1)`);
    await h.rows(`insert into ${t('deliverables')} (client_id) values (2)`);
    const lesson = (deliverable: number, film: string, captions: string | null, note: string | null) =>
      h.rows(`insert into ${t('lessons')} (deliverable_id, film, captions, note) values (${String(deliverable)}, '${film}', ${captions === null ? 'null' : `'${captions}'`}, ${note === null ? 'null' : `'${note}'`})`);
    await lesson(1, files['one.mp4']!, files['one.vtt']!, files['one.mp4']!); // 1: Ada's
    await lesson(1, files['two.mp4']!, null, null); // 2: Ada's
    await lesson(2, files['bens.mp4']!, null, null); // 3: Ben's
    await h.rows(`insert into ${t('trailers')} (title, film) values ('Open day', '${files['trailer.mp4']!}')`);
    const writer = await writerFor(h);
    const hold = async (table: string, row: number, file: string) =>
      filesRepo(h.meta).attach(file, { connectionId: h.connectionId, table: writer.targetOf(table).table.id, pk: { id: row }, label: String(row) });
    await hold('lessons', 1, files['one.mp4']!);
    await hold('lessons', 1, files['one.vtt']!);
    await hold('lessons', 2, files['two.mp4']!);
    await hold('lessons', 3, files['bens.mp4']!);
    await hold('trailers', 1, files['trailer.mp4']!);
    const claim = async (email: string, name: string) => ((await served.post('/claim', { match: { email, name } })).json() as { data: { session: string } }).data.session;
    ada = await claim('ada@example.com', 'Ada');
    ben = await claim('ben@example.com', 'Ben');
  }, 120_000);

  afterAll(async () => {
    if (!available) return;
    await served.close();
    await h.close();
    await rm(dataDir, { recursive: true, force: true });
  });

  it.skipIf(!available)('hands a signed-in client a link that lasts the film and half an hour, and plays it in pieces to a player with no header', async () => {
    const asked = await link(lessons(), 1, 'film', ada);
    expect(asked.statusCode, asked.body).toBe(200);
    const body = (asked.json() as { data: { path: string; expiresAt: number; mime: string; sizeBytes: number; durationMs: number | null } }).data;
    expect(body.mime).toBe('video/mp4');
    expect(body.sizeBytes).toBe(FILM.length);
    expect(body.durationMs).toBe(90_000);
    expect(body.expiresAt - Date.now()).toBeGreaterThan(90_000 + 29 * 60_000);
    expect(body.expiresAt - Date.now()).toBeLessThanOrEqual(90_000 + 30 * 60_000);
    expect(asked.headers['cache-control']).toBe('no-store');

    const whole = await play(body.path);
    expect(whole.statusCode, whole.body).toBe(200);
    expect(whole.rawPayload.equals(FILM)).toBe(true);
    expect(whole.headers['accept-ranges']).toBe('bytes');
    expect(whole.headers['content-type']).toBe('video/mp4');
    expect(whole.headers['content-disposition']).toMatch(/^inline;/);
    expect(whole.headers['cache-control']).toBe('private, no-store');
    expect(whole.headers['cross-origin-resource-policy']).toBe('cross-origin');
    expect(whole.headers['x-content-type-options']).toBe('nosniff');

    const piece = await play(body.path, { range: 'bytes=10-109' });
    expect(piece.statusCode).toBe(206);
    expect(piece.headers['content-range']).toBe(`bytes 10-109/${String(FILM.length)}`);
    expect(piece.rawPayload.equals(FILM.subarray(10, 110))).toBe(true);
    const head = await play(body.path, {}, 'HEAD');
    expect(head.statusCode).toBe(200);
    expect(head.rawPayload.length).toBe(0);
  });

  it.skipIf(!available)('plays captions too, and nothing for a column no entry plays', async () => {
    const captions = await link(lessons(), 1, 'captions', ada);
    expect(captions.statusCode, captions.body).toBe(200);
    const played = await play((captions.json() as { data: { path: string } }).data.path);
    expect(played.statusCode).toBe(200);
    expect(played.headers['content-type']).toMatch(/^text\/vtt/);
    expect(played.body).toContain('WEBVTT');
    // `note` names the same film, but no entry plays it.
    expect((await link(lessons(), 1, 'note', ada)).statusCode).toBe(404);
  });

  it.skipIf(!available)('answers one 404 for a row that is not the caller’s, and no link for a stranger', async () => {
    const unknown = await link(lessons(), 999, 'film', ada);
    expect(unknown.statusCode).toBe(404);
    for (const [row, session] of [[3, ada], [1, ben], [1, undefined]] as const) {
      const res = await link(lessons(), row, 'film', session);
      expect(res.statusCode, `${String(row)} ${String(session)}`).toBe(404);
      expect(res.body).toBe(unknown.body);
    }
  });

  it.skipIf(!available)('refuses a link changed to name another row, column, file, session, key or entry', async () => {
    const path = ((await link(lessons(), 1, 'film', ada)).json() as { data: { path: string } }).data.path;
    const index = { keyId: 1, sessionId: 2, ref: 3, rowId: 4, column: 5, fileId: 6, entityId: 8, expiresAt: 9 };
    const bens = claimOf(((await link(lessons(), 3, 'film', ben)).json() as { data: { path: string } }).data.path);
    const changes: [string, (parts: unknown[]) => void][] = [
      ['another row', (p) => (p[index.rowId] = '3')],
      ['another column', (p) => (p[index.column] = 'captions')],
      ['another file', (p) => (p[index.fileId] = files['bens.mp4'])],
      ['another session', (p) => (p[index.sessionId] = bens.sessionId)],
      ['another key', (p) => (p[index.keyId] = 'pk_elsewhere')],
      ['another entity', (p) => (p[index.entityId] = bens.entityId)],
      ['a later end', (p) => (p[index.expiresAt] = Date.now() + 86_400_000)],
      ['no session', (p) => (p[index.sessionId] = null)],
    ];
    for (const [what, change] of changes) {
      const res = await play(tamper(path, change));
      expect(res.statusCode, what).toBe(404);
      expect(res.rawPayload.includes(FILM.subarray(0, 32)), what).toBe(false);
    }
    // Junk, an empty signature, two dots: the same 404.
    for (const junk of ['nothing', 'a.b', 'a.b.c', `${'x'.repeat(2000)}.y`]) expect((await play(`/public/media/${junk}`)).statusCode).toBe(404);
    // Past the longest link there is: refused before anything is read.
    expect((await play(`/public/media/${'x'.repeat(3000)}.y`)).statusCode).toBe(400);
  });

  it.skipIf(!available)('refuses even a well-signed link for another row’s file, a file moved to another row, or a column the entry stopped playing', async () => {
    const own = claimOf(((await link(lessons(), 2, 'film', ada)).json() as { data: { path: string } }).data.path);
    // Her own row's claim, pointed at Ben's film: the file's own record names his row.
    expect((await play(forge({ ...own, fileId: files['bens.mp4']! }))).statusCode).toBe(404);
    // A column of the entry no film plays through.
    expect((await play(forge({ ...own, column: 'note' }))).statusCode).toBe(404);
    // A ref the key has no entry for.
    expect((await play(forge({ ...own, ref: 'nothing_here' }))).statusCode).toBe(404);
    // The link made for row 2; the file then moved to row 3: it no longer plays.
    const path = ((await link(lessons(), 2, 'film', ada)).json() as { data: { path: string } }).data.path;
    expect((await play(path)).statusCode).toBe(200);
    const writer = await writerFor(h);
    await filesRepo(h.meta).attach(files['two.mp4']!, { connectionId: h.connectionId, table: writer.targetOf('lessons').table.id, pk: { id: 3 }, label: '3' });
    expect((await play(path)).statusCode).toBe(404);
    await filesRepo(h.meta).attach(files['two.mp4']!, { connectionId: h.connectionId, table: writer.targetOf('lessons').table.id, pk: { id: 2 }, label: '2' });
    expect((await play(path)).statusCode).toBe(200);
  });

  it.skipIf(!available)('answers 416 for a piece past the end of the file, naming its size', async () => {
    const path = ((await link(lessons(), 1, 'film', ada)).json() as { data: { path: string } }).data.path;
    for (const range of [`bytes=${String(FILM.length)}-`, `bytes=${String(FILM.length + 10)}-${String(FILM.length + 20)}`]) {
      const res = await play(path, { range });
      expect(res.statusCode, range).toBe(416);
      expect(res.headers['content-range']).toBe(`bytes */${String(FILM.length)}`);
      expect(res.rawPayload.length).toBe(0);
    }
    // A piece that runs past the end is cut to it.
    const tail = await play(path, { range: `bytes=${String(FILM.length - 10)}-${String(FILM.length + 1000)}` });
    expect(tail.statusCode).toBe(206);
    expect(tail.rawPayload.equals(FILM.subarray(FILM.length - 10))).toBe(true);
  });

  it.skipIf(!available)('refuses a link that ran out (410) and one whose key was taken back (410)', async () => {
    const own = claimOf(((await link(lessons(), 1, 'film', ada)).json() as { data: { path: string } }).data.path);
    const ran = await play(forge({ ...own, expiresAt: Date.now() - 1 }));
    expect(ran.statusCode).toBe(410);
    expect(served.codeOf(ran)).toBe('PUBLIC_MEDIA_EXPIRED');
    expect((await play(forge({ ...own, keyId: 'pk_unknown' }))).statusCode).toBe(410);
  });

  it.skipIf(!available)('gives a stranger a link for an open trailer, kept by the browser alone; never one for a course a person signs in to', async () => {
    const listed = await served.get(`/records/${trailers()}`);
    expect(listed.statusCode, listed.body).toBe(200);
    const open = await link(trailers(), 1, 'film');
    expect(open.statusCode, open.body).toBe(200);
    const path = (open.json() as { data: { path: string } }).data.path;
    expect(claimOf(path).sessionId).toBeNull();
    const played = await play(path);
    expect(played.statusCode).toBe(200);
    expect(played.headers['cache-control']).toBe('private, max-age=0, must-revalidate');
    // An anonymous link of a gated course: never handed out, and refused when made by hand.
    expect((await link(lessons(), 1, 'film')).statusCode).toBe(404);
    const own = claimOf(((await link(lessons(), 1, 'film', ada)).json() as { data: { path: string } }).data.path);
    expect((await play(forge({ ...own, sessionId: null }))).statusCode).toBe(404);
  });

  it.skipIf(!available)('keeps a person’s place, for the columns an entry plays only, and gives it back to them alone', async () => {
    const put = (positions: Record<string, unknown>[], session?: string) =>
      served.composed.app.inject({ method: 'PUT', url: '/api/v1/public/media/positions', headers: served.headers(session, { 'content-type': 'application/json' }), payload: { positions } });
    const read = (session?: string) => served.get(`/media/positions?ref=${lessons()}&rowIds=1,2`, session);
    expect((await put([{ ref: lessons(), rowId: '1', column: 'film', seconds: 42.7, durationSeconds: 90 }])).statusCode).toBe(404);
    const saved = await put([{ ref: lessons(), rowId: '1', column: 'film', seconds: 42.7, durationSeconds: 90 }], ada);
    expect(saved.statusCode, saved.body).toBe(200);
    expect((await put([{ ref: lessons(), rowId: '1', column: 'note', seconds: 1 }], ada)).statusCode).toBe(404);
    const mine = await read(ada);
    expect(mine.statusCode, mine.body).toBe(200);
    expect((mine.json() as { data: { positions: { rowId: string; seconds: number; durationSeconds: number | null }[] } }).data.positions).toEqual([
      expect.objectContaining({ rowId: '1', column: 'film', seconds: 42, durationSeconds: 90 }),
    ]);
    // Ben has his own places: none.
    expect((await read(ben)).json()).toEqual({ data: { positions: [] } });
    expect((await read()).json()).toEqual({ data: { positions: [] } });
    // Moving on: the later second wins.
    await put([{ ref: lessons(), rowId: '1', column: 'film', seconds: 60 }], ada);
    expect(((await read(ada)).json() as { data: { positions: { seconds: number }[] } }).data.positions[0]!.seconds).toBe(60);
    expect(await mediaPositionsRepo(h.meta).list(keyId, 'nobody', lessons(), ['1'])).toEqual([]);
  });

  it.skipIf(!available)('stops a person’s link once every session of theirs is ended, and says so (401)', async () => {
    const path = ((await link(lessons(), 1, 'film', ada)).json() as { data: { path: string } }).data.path;
    expect((await play(path)).statusCode).toBe(200);
    const session = await publicSessionsRepo(h.meta).findById(claimOf(path).sessionId!);
    expect(session).not.toBeNull();
    // "End every session": what forgetting a person or signing them out everywhere does.
    expect(session!.subject).not.toBeNull();
    await publicSessionsRepo(h.meta).endBySubject(session!.subject!, 'elsewhere');
    const ended = await play(path);
    expect(ended.statusCode).toBe(401);
    expect(served.codeOf(ended)).toBe('PUBLIC_MEDIA_SESSION_ENDED');
    // Ben's own link plays on.
    expect((await play(((await link(lessons(), 3, 'film', ben)).json() as { data: { path: string } }).data.path)).statusCode).toBe(200);
  });

  it.skipIf(!available)('stops with its link once its table is marked special', async () => {
    const res = await link(trailers(), 1, 'film');
    expect(res.statusCode, res.body).toBe(200);
    const { path } = (res.json() as { data: { path: string } }).data;
    expect((await play(path)).statusCode).toBe(200);
    const table = (await writerFor(h)).targetOf('trailers').table.id;
    // The mark alone, as an update has just written it: the key's own scope is still the one from before.
    const now = Date.now();
    await h.meta.db
      .insertInto('adminium_schema_overrides')
      .values({ id: newId('ovr'), connectionId: h.connectionId, op: 'table.special', tableName: table, columnName: null, value: JSON.stringify({ subject: 'title' }), origin: 'user', status: 'active', createdAt: now, updatedAt: now } as never)
      .execute();
    expect((await play(path)).statusCode).toBe(404);
    await h.meta.db.deleteFrom('adminium_schema_overrides').where('op', '=', 'table.special' as never).execute();
    expect((await play(path)).statusCode).toBe(200);
  });

  it.skipIf(!available)('stops every link of a key once it is revoked', async () => {
    const path = ((await link(lessons(), 3, 'film', ben)).json() as { data: { path: string } }).data.path;
    expect((await play(path)).statusCode).toBe(200);
    const revoked = await served.composed.app.inject({ method: 'DELETE', url: `/api/v1/public-keys/${keyId}`, headers: { cookie } });
    expect(revoked.statusCode, revoked.body).toBe(200);
    const res = await play(path);
    expect(res.statusCode).toBe(410);
  });
});
