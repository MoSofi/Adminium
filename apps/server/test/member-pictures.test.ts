// SPDX-License-Identifier: MIT
/**
 * PICTURES AND FILMS ONLY MEMBERS SEE, through the public door, on SQLite,
 * Postgres and MySQL. A link is handed out for the rows a reader may see, and
 * is no permission: with one in hand, everything that could end what its
 * holder may see is done, and the link is used again.
 *
 * The answer about a row is shared for two seconds, so each change is given
 * that long (`settled`), and no longer.
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { validateManifest } from '@adminium/manifest';
import { filesRepo, membershipsRepo, rolesRepo, snapshotsRepo, usersRepo, type Membership } from '@adminium/meta';
import { PNG } from 'pngjs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { app as studio } from '../../../packages/manifest/test/memberships-fixture.js';
import { runAs, type Visitor } from '../src/demo/context.js';
import { REDACTED, scrubUrlForLog } from '../src/log-scrub.js';
import { cleanPicture } from '../src/public-api/picture.js';
import { pictureLinkEnd, pictureLinkKey, readPictureToken, signPictureToken } from '../src/public-api/picture-token.js';
import { briefMemory } from '../src/public-api/brief-memory.js';
import { averaged, makeSmall, smallHere, worthSmall } from '../src/public-api/small-picture.js';
import { SLOW_WAIT_MS } from '../src/routes/public/member-pictures.js';
import { adminPasswordHash, ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { TEST_SECRET } from './helpers.js';
import { installInvoicing, LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';
import { mp4 } from './media-files.js';
import { guest, mailReady } from './person-fixture.js';
import { gif, png } from './picture-images.js';
import { ORIGIN, servePublic, type Served } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.13' }));

const DAY = 86_400_000;
const [ada, ben] = ['ada', 'ben'].map((id) => ({ id, database: `demo_${id}` })) as [Visitor, Visitor];
type Doc = Record<string, unknown>;

const pk = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, maxLength: number, more: Doc = {}) => ({ ref, type: 'text', maxLength, ...more });
const fk = (ref: string, references: string, more: Doc = {}) => ({ ref, type: 'fk', references, ...more });
const PICTURE = { accept: ['png', 'jpeg', 'webp', 'gif'], maxBytes: 5 * 1024 * 1024 };
const COVER = { membership: { table: 'memberships', cover: { table: 'plan_spaces', plan: 'plan_id', column: 'space_id', row: 'space_id' } } };
const NOT_HIDDEN = [{ column: 'hidden', op: 'eq', value: false }];

function manifest(): Doc {
  const doc = studio();
  (doc['compatibility'] as Doc)['minAdminiumVersion'] = '0.4.13';
  (doc['requiredSchema'] as { tables: Doc[] }).tables.push(
    { ref: 'spaces', columns: [pk, text('name', 80)] },
    { ref: 'plan_spaces', columns: [pk, fk('plan_id', 'membership_plans'), fk('space_id', 'spaces')] },
    { ref: 'admissions', columns: [pk, fk('person_id', 'customers'), { ref: 'state', type: 'enum', enum: ['active', 'banned'], default: 'active' }] },
    {
      ref: 'posts',
      columns: [
        pk,
        fk('space_id', 'spaces'),
        text('title', 120),
        text('cover', 64, { nullable: true, semantic: 'image', rules: { file: PICTURE } }),
        { ref: 'pictures', type: 'json', nullable: true, rules: { file: { ...PICTURE, maxCount: 4 } } },
        text('film', 64, { nullable: true, rules: { file: { accept: ['mp4'], maxBytes: 1024 * 1024 } } }),
        { ref: 'hidden', type: 'bool', default: false },
      ],
    },
    { ref: 'comments', columns: [pk, fk('post_id', 'posts'), text('photo', 64, { nullable: true, semantic: 'image', rules: { file: PICTURE } })] },
  );
  doc['frontends'] = [
    { side: 'staff', kind: 'spa', entry: 'index.html' },
    { side: 'customer', kind: 'spa', entry: 'index.html' },
  ];
  doc['publicAccess'] = [
    { table: 'customers', methods: ['GET'], select: ['name', 'email'], claim: { verify: 'email-link', email: 'email' }, humanCheck: true },
    { table: 'posts', name: 'feed', methods: ['GET'], select: ['id', 'title', 'cover', 'pictures', 'film'], level: 'verified', filters: NOT_HIDDEN, holds: COVER, pictures: ['cover', 'pictures'], media: ['film'] },
    {
      table: 'posts',
      name: 'club',
      methods: ['GET'],
      select: ['id', 'title', 'cover', 'film'],
      level: 'verified',
      filters: NOT_HIDDEN,
      holds: { rows: [{ table: 'admissions', by: 'person_id', where: [{ column: 'state', in: ['active'] }] }] },
      pictures: ['cover'],
      media: ['film'],
    },
    { table: 'comments', name: 'talk', methods: ['GET'], select: ['id', 'post_id', 'photo'], level: 'verified', visibleWith: { table: 'posts', via: 'post_id', entry: 'feed', holds: true }, pictures: ['photo'] },
  ];
  return doc;
}

/** A picture large enough to have a small one. */
function photo(width = 1200, height = 900, shift = 0): Buffer {
  const out = new PNG({ width, height });
  for (let i = 0; i < width * height; i += 1) {
    out.data[i * 4] = ((i % width) + shift) & 255;
    out.data[i * 4 + 1] = Math.floor(i / width) & 255;
    out.data[i * 4 + 2] = ((i * 31) >> 3) & 255;
    out.data[i * 4 + 3] = 255;
  }
  return PNG.sync.write(out);
}

/** What the next pictures made small come to, in place of the making. */
const next = vi.hoisted(() => ({ answers: [] as ('slow' | 'busy')[] }));
vi.mock('../src/public-api/small-picture.js', async (original) => {
  const real = await original<typeof import('../src/public-api/small-picture.js')>();
  return {
    ...real,
    makeSmall: async (bytes: Buffer, mime: string) => {
      const kind = next.answers.shift();
      return kind === undefined ? real.makeSmall(bytes, mime) : { kind };
    },
  };
});

/** While `on`, the files are in a bucket that is played from an address of its own; `asked`: for how many seconds each. */
const bucket = vi.hoisted(() => ({ on: false, asked: [] as number[] }));
vi.mock('../src/files/store.js', async (original) => {
  const real = await original<typeof import('../src/files/store.js')>();
  return {
    ...real,
    createFileStore: (...input: Parameters<typeof real.createFileStore>) => {
      const store = real.createFileStore(...input);
      const presign: NonNullable<typeof store.presign> = async (file, ask) => {
        if (!bucket.on) return (await store.presign?.(file, ask)) ?? null;
        bucket.asked.push(ask.expiresInSeconds);
        return { url: 'https://bucket.example/film', origin: 'https://bucket.example' };
      };
      return { ...store, presign };
    },
  };
});

describe('what the check says', () => {
  const said = (change: (entries: Doc[], tables: Doc[]) => void): string => {
    const doc = manifest();
    change(doc['publicAccess'] as Doc[], (doc['requiredSchema'] as { tables: Doc[] }).tables);
    const out = validateManifest(doc);
    return out.ok ? '' : out.issues.map((one) => one.message).join('\n');
  };
  const of = (entries: Doc[], name: string) => entries.find((one) => one['name'] === name)!;

  it('takes pictures on entries signed-in people read, a list of them too', () => {
    expect(said(() => undefined)).toBe('');
  });
  it('refuses a lower level, a list for every visitor, a file that is no picture, and one the entry does not show', () => {
    expect(said((entries) => (of(entries, 'talk')['level'] = 'lookup'))).toContain('read at level "verified"');
    expect(said((entries) => entries.push({ table: 'posts', methods: ['GET'], select: ['id', 'pictures'], pictures: ['pictures'] }))).toContain('is not an image column');
    expect(said((entries) => (of(entries, 'feed')['pictures'] = ['film']))).toContain('is not an image column');
    expect(said((_entries, tables) => ((tables.find((one) => one['ref'] === 'posts')!['columns'] as Doc[]).find((one) => one['ref'] === 'pictures')!['rules'] = { file: { ...PICTURE, accept: ['png', 'pdf'], maxCount: 4 } }))).toContain('takes only png, jpeg, webp, gif');
    expect(said((entries) => (of(entries, 'talk')['select'] = ['id', 'post_id']))).toContain('is not one of the columns the entry shows');
  });
});

describe('a picture link’s own parts', () => {
  const key = pictureLinkKey(TEST_SECRET);
  const claim = { keyId: 'pk_1', sessionId: 'pss_1', ref: 'posts_verified', rowId: '1', column: 'cover', fileId: 'file_1', expiresAt: 2_000_000 };

  it('reads back whole, and is nothing once changed, ended, or signed for something else', () => {
    const token = signPictureToken(key, claim);
    expect(readPictureToken(key, token, 1_999_999)).toEqual(claim);
    expect(readPictureToken(key, token, 2_000_000)).toBeNull();
    const [payload, signature] = token.split('.') as [string, string];
    const other = Buffer.from(Buffer.from(payload, 'base64url').toString('utf8').replace('"1"', '"2"')).toString('base64url');
    for (const bad of [`${other}.${signature}`, `${payload}.`, payload, `${token}.x`, '', 'x'.repeat(3000)]) expect(readPictureToken(key, bad, 1)).toBeNull();
    expect(readPictureToken(pictureLinkKey(`${TEST_SECRET}x`), token, 1)).toBeNull();
  });
  it('is the same address for five minutes, and lasts ten to fifteen', () => {
    const at = 1_800_000_000_000;
    expect(pictureLinkEnd(at + 1)).toBe(pictureLinkEnd(at + 299_999));
    for (const later of [0, 1, 150_000, 299_999, 300_000]) {
      expect(pictureLinkEnd(at + later) - at - later).toBeGreaterThanOrEqual(600_000);
      expect(pictureLinkEnd(at + later) - at - later).toBeLessThanOrEqual(900_000);
    }
  });
  it('is not written to the log', () => {
    const token = signPictureToken(key, claim);
    expect(scrubUrlForLog(`/api/v1/public/member-pictures/${token}?size=small`)).not.toContain(token);
    expect(scrubUrlForLog(`/api/v1/public/member%2Dpictures/${token}`)).toContain(REDACTED);
  });
  it('shares an answer from its asking, not from its last use, and forgets one that failed', async () => {
    let at = 0;
    let asked = 0;
    const memory = briefMemory<number>(2_000, () => at);
    const ask = () => memory.ask('row', async () => (asked += 1));
    expect(await ask()).toBe(1);
    at = 1_999;
    expect(await ask()).toBe(1);
    at = 2_000;
    expect(await ask()).toBe(2);
    await expect(memory.ask('bad', () => Promise.reject(new Error('no')))).rejects.toThrow('no');
    expect(await memory.ask('bad', async () => 7)).toBe(7);
  });
});

describe('a picture made small', () => {
  it('is a WebP of 640 pixels at most, from each kind that has one', async () => {
    const source = photo(1000, 500);
    const { default: encodeJpeg, init } = (await import('@jsquash/jpeg/encode.js' as string)) as { default: (input: unknown, options: unknown) => Promise<ArrayBuffer>; init: (module: unknown) => Promise<void> };
    const { createRequire } = await import('node:module');
    const { readFile } = await import('node:fs/promises');
    await init(new WebAssembly.Module(await readFile(createRequire(import.meta.url).resolve('@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm'))));
    const read = PNG.sync.read(source);
    const jpeg = Buffer.from(await encodeJpeg({ data: new Uint8ClampedArray(read.data), width: 1000, height: 500 }, { quality: 80 }));
    const large = Buffer.from((await smallHere(source, 'image/png', 900))!);
    expect(cleanPicture(large, 'image/webp')).toMatchObject({ width: 900, height: 450 });
    for (const [bytes, mime] of [[source, 'image/png'], [jpeg, 'image/jpeg'], [large, 'image/webp']] as const) {
      const made = await makeSmall(bytes, mime);
      expect(made.kind, mime).toBe('made');
      if (made.kind === 'made') expect(cleanPicture(made.bytes, 'image/webp'), mime).toMatchObject({ width: 640, height: 320 });
    }
  }, 60_000);
  it('answers none, never an error, for one that does not unpack, and keeps its own turn', async () => {
    const all = await Promise.all([makeSmall(png({ width: 2000, height: 2000 }).bytes, 'image/png'), makeSmall(Buffer.from('nothing'), 'image/jpeg'), makeSmall(photo(800, 800), 'image/png')]);
    expect(all.map((one) => one.kind)).toEqual(['none', 'none', 'made']);
  }, 60_000);
  it('turns away what comes when the line is full, at once', async () => {
    const line = Array.from({ length: 41 }, () => makeSmall(Buffer.from('nothing'), 'image/png'));
    const from = Date.now();
    expect(await makeSmall(Buffer.from('nothing'), 'image/png')).toEqual({ kind: 'busy' });
    expect(Date.now() - from).toBeLessThan(1_000);
    expect((await Promise.all(line)).every((one) => one.kind === 'none' || one.kind === 'busy')).toBe(true);
  }, 30_000);
  it('leaves alone a GIF, a small one, and one too large to unpack', () => {
    const bytes = Buffer.alloc(0);
    expect(worthSmall({ mime: 'image/gif', width: 2000, height: 2000, bytes })).toBe(false);
    expect(worthSmall({ mime: 'image/png', width: 640, height: 300, bytes })).toBe(false);
    expect(worthSmall({ mime: 'image/png', width: 5000, height: 5000, bytes })).toBe(false);
    expect(worthSmall({ mime: 'image/png', width: 641, height: 300, bytes })).toBe(true);
    // What a phone's camera makes.
    expect(worthSmall({ mime: 'image/jpeg', width: 4032, height: 3024, bytes })).toBe(true);
  });
  it('leaves alone a JPEG that goes over its pixels again and again, however few bytes it is', () => {
    const scans = (n: number) => ({ width: 4000, height: 3000, bytes: Buffer.concat(Array.from({ length: n }, () => Buffer.from([0xff, 0xda, 0, 8, 1, 1, 0, 0, 63, 0, 0x55, 0xff, 0]))) });
    expect(worthSmall({ mime: 'image/jpeg', ...scans(50) })).toBe(true);
    expect(worthSmall({ mime: 'image/jpeg', ...scans(51) })).toBe(false);
    // The same two bytes in another kind of picture say nothing.
    expect(worthSmall({ mime: 'image/png', ...scans(480) })).toBe(true);
  });
  it('averages, with what is see-through counting for nothing', () => {
    const from = { data: new Uint8ClampedArray([200, 0, 0, 255, 0, 200, 0, 0]), width: 2, height: 1 };
    expect([...averaged(from, 1).data]).toEqual([200, 0, 0, 128]);
  });
});

describe.each(LEGS)('pictures and films only members see — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let g: ReturnType<typeof guest>;
  let dataDir: string;
  let membersTable: string;
  /** Mia: the higher plan. Noor: the lower. Ola: ended. Pia: never a member. */
  let mia: string;
  let noor: string;
  let ola: string;
  let pia: string;
  let noors: Membership;
  const files: Record<string, string> = {};
  const FEED = 'posts_verified';
  const CLUB = 'posts_verified_2';
  const TALK = 'comments_verified';
  const FILM = mp4(90);
  const FULL = photo();
  const yes = dialect === 'postgres' ? 'true' : '1';
  const no = dialect === 'postgres' ? 'false' : '0';
  const settled = () => new Promise((resolve) => setTimeout(resolve, 2_100));

  type Link = { id: string; n: number; url: string; small: string; expiresAt: number };
  const links = async (ref: string, column: string, ids: (string | number)[], session?: string) => {
    const res = await g.request('POST', `/picture-links/${ref}`, { payload: { column, ids }, ...(session === undefined ? {} : { session }) });
    return { status: res.statusCode, body: res.body, code: shop.codeOf(res), data: (res.json() as { data?: Link[] }).data ?? [] };
  };
  const link = async (ref: string, column: string, id: number, session: string): Promise<Link> => {
    const got = await links(ref, column, [id], session);
    expect(got.data, got.body).toHaveLength(1);
    return got.data[0]!;
  };
  /** A browser showing a picture on the app's own page: no key, no session. */
  const show = (url: string, headers: Record<string, string> = { 'sec-fetch-dest': 'image', 'sec-fetch-site': 'same-origin' }) => shop.composed.app.inject({ method: 'GET', url, headers });
  const status = async (url: string) => (await show(url)).statusCode;
  const filmLink = async (ref: string, id: number, session: string): Promise<string> => {
    const res = await g.request('POST', `/media/${ref}/${String(id)}/film`, { payload: {}, session });
    expect(res.statusCode, res.body).toBe(200);
    return `/api/v1${(res.json() as { data: { path: string } }).data.path}`;
  };
  const piece = async (url: string, from = 0) => (await shop.composed.app.inject({ method: 'GET', url, headers: { range: `bytes=${String(from)}-${String(from + 99)}` } })).statusCode;
  const start = async (customerKey: string, planKey: string) => {
    const made = await membershipsRepo(h.meta).start({ connectionId: h.connectionId, appKey: 'studio', membersTable, customerKey, way: 'link', provider: null, mode: 'live', planKey, priceAmount: '30.00', currency: 'EUR', quantity: 1, status: 'active' });
    if (!made.ok) throw new Error('slot taken');
    return (await membershipsRepo(h.meta).move(made.membership.id, made.membership.version, { paidThrough: Date.now() + 20 * DAY }))!;
  };

  beforeAll(async () => {
    if (!available) return;
    dataDir = await mkdtemp(join(tmpdir(), 'member-pictures-'));
    h = await installInvoicing(dialect, manifest());
    membersTable = (JSON.parse(JSON.stringify((await snapshotsRepo(h.meta).latest(h.connectionId))!.schema)) as { tables: { id: string; name: string }[] }).tables.find((one) => one.name === 'memberships')!.id;
    await mailReady(h.meta);
    shop = await servePublic(h, (h.reply['publicAccess'] as { keys: Record<string, string> }).keys['customer']!, { ADMINIUM_DATA_DIR: dataDir });
    const desk = await usersRepo(h.meta).create({ email: 'desk@studio.dev', name: 'Desk', passwordHash: await adminPasswordHash() });
    await rolesRepo(h.meta).assignToUser(desk.id, (await rolesRepo(h.meta).findBySlug('super-admin'))!.id);
    const login = await shop.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'desk@studio.dev', password: ADMIN_PASSWORD } });
    const cookie = sessionCookie(login.headers['set-cookie']);
    await h.rows(`insert into customers (id, name, email) values (1, 'Mia', 'mia@example.com'), (2, 'Noor', 'noor@example.com'), (3, 'Ola', 'ola@example.com'), (4, 'Pia', 'pia@example.com')`);
    await h.rows(`insert into membership_plans (id, name, price, period, period_count, trial_days, active, joining_fee, max_periods, minimum_periods) values (7, 'Basic', 10.00, 'month', 1, null, ${yes}, null, null, null), (8, 'Plus', 30.00, 'month', 1, null, ${yes}, null, null, null)`);
    await h.rows(`insert into spaces (id, name) values (1, 'Commons'), (2, 'Plus room')`);
    await h.rows(`insert into plan_spaces (id, plan_id, space_id) values (1, 7, 1), (2, 8, 1), (3, 8, 2)`);
    await h.rows(`insert into admissions (id, person_id, state) values (1, 1, 'active'), (2, 2, 'active')`);
    const upload = async (name: string, bytes: Buffer, type: string) => {
      const res = await shop.composed.app.inject({ method: 'POST', url: `/api/v1/files?filename=${name}&connectionId=${h.connectionId}`, headers: { cookie, 'content-type': type }, payload: bytes });
      expect(res.statusCode, res.body).toBe(201);
      files[name] = (res.json() as { data: { id: string } }).data.id;
    };
    await upload('cover1.png', FULL, 'image/png');
    await upload('a1.png', photo(700, 700, 9), 'image/png');
    await upload('b1.gif', gif().bytes, 'image/gif');
    await upload('cover2.png', photo(700, 500, 40), 'image/png');
    await upload('cover3.png', photo(700, 500, 80), 'image/png');
    await upload('photo1.png', photo(700, 500, 120), 'image/png');
    await upload('photo3.png', photo(700, 500, 160), 'image/png');
    await upload('new1.png', photo(700, 500, 200), 'image/png');
    await upload('film1.mp4', FILM, 'video/mp4');
    await upload('film3.mp4', mp4(60, 3), 'video/mp4');
    await upload('film1b.mp4', mp4(40, 4), 'video/mp4');
    // 1: open to both plans. 2: hidden by the desk. 3: the Plus room's. 4: names a picture that is post 3's.
    await h.rows(
      `insert into posts (id, space_id, title, cover, pictures, film, hidden) values (1, 1, 'Welcome', '${files['cover1.png']!}', '${JSON.stringify([files['a1.png'], files['b1.gif']])}', '${files['film1.mp4']!}', ${no}), (2, 1, 'Scandal', '${files['cover2.png']!}', null, null, ${yes}), (3, 2, 'Merger', '${files['cover3.png']!}', null, '${files['film3.mp4']!}', ${no}), (4, 1, 'Thief', '${files['cover3.png']!}', null, null, ${no})`,
    );
    await h.rows(`insert into comments (id, post_id, photo) values (1, 1, '${files['photo1.png']!}'), (2, 3, '${files['photo3.png']!}')`);
    const writer = await writerFor(h);
    const hold = (table: string, row: number, ...names: string[]) =>
      Promise.all(names.map((name) => filesRepo(h.meta).attach(files[name]!, { connectionId: h.connectionId, table: writer.targetOf(table).table.id, pk: { id: row }, label: String(row) })));
    await hold('posts', 1, 'cover1.png', 'a1.png', 'b1.gif', 'film1.mp4', 'new1.png', 'film1b.mp4');
    await hold('posts', 2, 'cover2.png');
    await hold('posts', 3, 'cover3.png', 'film3.mp4');
    await hold('comments', 1, 'photo1.png');
    await hold('comments', 2, 'photo3.png');
    await start('1', '8');
    noors = await start('2', '7');
    const olas = await start('3', '8');
    await membershipsRepo(h.meta).move(olas.id, olas.version, { status: 'ended', paidThrough: Date.now() - DAY });
    g = guest(shop, h);
    [mia, noor, ola, pia] = [await g.signIn('mia@example.com'), await g.signIn('noor@example.com'), await g.signIn('ola@example.com'), await g.signIn('pia@example.com')];
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await shop?.close();
    await h?.close();
    await rm(dataDir, { recursive: true, force: true });
  });

  it.skipIf(!available)('says in the config whose pictures they are, and the open door serves none of them', async () => {
    const config = (await g.request('GET', '/config')).json() as { data: { pictures?: string; refs: Record<string, { pictures?: string[]; memberPictures?: string[] }> } };
    // A list only the signed-in read is not in the config at all; one read with it is, and says whose its pictures are.
    expect(config.data.refs[FEED]).toBeUndefined();
    expect(config.data.refs[TALK]).toMatchObject({ memberPictures: ['photo'] });
    expect(config.data.refs[TALK]!.pictures).toBeUndefined();
    expect(config.data.pictures).toBeUndefined();
    const keyId = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys['customer']!;
    for (const ref of [FEED, CLUB]) expect((await show(`/api/v1/public/pictures/${keyId}/${ref}/1/cover/${files['cover1.png']!}`)).statusCode).toBe(404);
    expect((await show(`/api/v1/public/pictures/${keyId}/${TALK}/1/photo/${files['photo1.png']!}`)).statusCode).toBe(404);
  });

  it.skipIf(!available)('gives links for the rows a reader sees, and says nothing of the others', async () => {
    const all = await links(FEED, 'cover', [3, 1, 2, 999, 'junk'], mia);
    expect(all.data.map((one) => one.id)).toEqual(['3', '1']);
    expect((await links(FEED, 'cover', [3, 1, 2, 999], noor)).data.map((one) => one.id)).toEqual(['1']);
    const nothing = await links(FEED, 'cover', [999], noor);
    expect(nothing).toMatchObject({ status: 200, data: [] });
    // Hidden, in a room not theirs, or naming another row's picture: as a row that is not there.
    for (const id of [2, 3, 4]) expect(await links(FEED, 'cover', [id], noor)).toEqual(nothing);
    // A list column: each of its pictures, in order.
    expect((await links(FEED, 'pictures', [1], noor)).data.map((one) => [one.id, one.n])).toEqual([['1', 0], ['1', 1]]);
    // A comment's photo follows its post.
    expect((await links(TALK, 'photo', [1, 2], noor)).data.map((one) => one.id)).toEqual(['1']);
    expect((await links(TALK, 'photo', [1, 2], mia)).data.map((one) => one.id)).toEqual(['1', '2']);
  });

  it.skipIf(!available)('gives none to an ended member, to somebody who never joined, to a stranger, or for a column that is no picture', async () => {
    for (const session of [ola, pia]) expect(await links(FEED, 'cover', [1], session)).toMatchObject({ status: 403, code: 'PUBLIC_NOT_HOLDING', data: [] });
    expect((await links(FEED, 'cover', [1])).status).toBe(404);
    for (const column of ['title', 'film', 'hidden', 'nothing']) expect((await links(FEED, column, [1], mia)).status).toBe(404);
    expect((await links('customers_claimed', 'name', [1], mia)).status).toBe(404);
    expect((await links(FEED, 'cover', Array.from({ length: 101 }, (_, i) => i), mia)).status).toBe(400);
  });

  it.skipIf(!available)('shows a picture whole and small, kept by the reader’s browser and asked again each time', async () => {
    const one = await link(FEED, 'cover', 1, noor);
    expect(one.expiresAt - Date.now()).toBeGreaterThan(9 * 60_000);
    expect((await link(FEED, 'cover', 1, noor)).url).toBe(one.url);
    const whole = await show(one.url);
    expect(whole.statusCode, whole.body).toBe(200);
    expect(whole.headers).toMatchObject({ 'content-type': 'image/png', 'cache-control': 'private, no-cache', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' });
    expect(whole.headers['access-control-allow-origin']).toBeUndefined();
    expect(cleanPicture(whole.rawPayload, 'image/png')).toMatchObject({ width: 1200, height: 900 });
    for (let i = 0; i < 2; i += 1) {
      const small = await show(one.small);
      expect(small.headers).toMatchObject({ 'content-type': 'image/webp', 'cache-control': 'private, no-cache' });
      expect(cleanPicture(small.rawPayload, 'image/webp')).toMatchObject({ width: 640, height: 480 });
      expect(small.rawPayload.length).toBeLessThan(whole.rawPayload.length);
      expect((await show(one.small, { 'if-none-match': String(small.headers.etag) })).statusCode).toBe(304);
    }
    expect((await show(one.url, { 'if-none-match': String(whole.headers.etag) })).statusCode).toBe(304);
    // A GIF has no small one: it is shown as it is.
    const second = (await links(FEED, 'pictures', [1], noor)).data[1]!;
    expect((await show(second.small)).headers['content-type']).toBe('image/gif');
  });

  it.skipIf(!available)('a picture or a film asked for is what was paid for opened: it is noted, once', async () => {
    const of = () => h.meta.db.selectFrom('adminium_memberships').select(['id', 'firstAccessAt']).where('customerKey', '=', '2').where('status', '=', 'active').executeTakeFirstOrThrow();
    const never = async () => h.meta.db.updateTable('adminium_memberships').set({ firstAccessAt: null }).where('id', '=', (await of()).id).execute();
    for (const open of [() => links(FEED, 'cover', [1], noor), () => filmLink(FEED, 1, noor)]) {
      await never();
      await open();
      const first = (await of()).firstAccessAt;
      expect(first).not.toBeNull();
      await open();
      expect((await of()).firstAccessAt).toBe(first);
    }
    // Asked for, and nothing there for them: nothing was opened.
    await never();
    expect((await links(FEED, 'cover', [3, 999], noor)).data).toEqual([]);
    expect((await of()).firstAccessAt).toBeNull();
  });

  it.skipIf(!available)('a link passed on opens in no tab and on no other website, and is no link once changed', async () => {
    const { url } = await link(FEED, 'cover', 1, noor);
    const refused: Record<string, string>[] = [
      { 'sec-fetch-dest': 'document', 'sec-fetch-site': 'none' },
      { 'sec-fetch-dest': 'image', 'sec-fetch-site': 'none' },
      { 'sec-fetch-dest': 'iframe', 'sec-fetch-site': 'same-origin' },
      { 'sec-fetch-dest': 'empty', 'sec-fetch-site': 'same-origin' },
      { 'sec-fetch-dest': 'image', 'sec-fetch-site': 'cross-site', referer: 'https://elsewhere.example/' },
      { 'sec-fetch-dest': 'image', 'sec-fetch-site': 'cross-site' },
      { 'sec-fetch-dest': 'image', 'sec-fetch-site': 'same-site', referer: 'https://other.example.com/' },
    ];
    for (const headers of refused) expect((await show(url, headers)).statusCode, JSON.stringify(headers)).toBe(404);
    expect((await show(url, { 'sec-fetch-dest': 'image', 'sec-fetch-site': 'cross-site', referer: `${ORIGIN}/` })).statusCode).toBe(200);
    const token = url.split('/').pop()!;
    const claim = readPictureToken(pictureLinkKey(TEST_SECRET), token)!;
    const forged = (change: Partial<typeof claim>) => `/api/v1/public/member-pictures/${signPictureToken(pictureLinkKey(TEST_SECRET), { ...claim, ...change })}`;
    // Even one signed with the server's own key: the row, the file, the column, the entry and the session are asked.
    expect(await status(forged({}))).toBe(200);
    const others: Partial<typeof claim>[] = [
      { rowId: '3', fileId: files['cover3.png']! },
      { rowId: '2', fileId: files['cover2.png']! },
      { rowId: '4', fileId: files['cover3.png']! },
      { fileId: files['a1.png']! },
      { column: 'film', fileId: files['film1.mp4']! },
      { ref: 'nothing_here' },
      { sessionId: 'pss_nobody' },
      { keyId: 'pk_nobody' },
      { expiresAt: Date.now() - 1 },
    ];
    for (const change of others) expect(await status(forged(change)), JSON.stringify(change)).toBe(404);
    // Not the last character: some of its bits stand for nothing.
    expect(await status(url.replace(/.(?=.{4}$)/, (one) => (one === 'A' ? 'B' : 'A')))).toBe(404);
  });

  it.skipIf(!available)('a post hidden, moved to a shut room, or given another picture takes the old link with it', async () => {
    const [cover, comment, film] = [await link(FEED, 'cover', 1, noor), await link(TALK, 'photo', 1, noor), await filmLink(FEED, 1, noor)];
    const seen = async () => [await status(cover.url), await status(cover.small), await status(comment.url), await piece(film, 200)];
    expect(await seen()).toEqual([200, 200, 200, 206]);
    for (const [change, back] of [[`hidden = ${yes}`, `hidden = ${no}`], ['space_id = 2', 'space_id = 1']] as const) {
      await h.rows(`update posts set ${change} where id = 1`);
      await settled();
      expect(await seen(), change).toEqual([404, 404, 404, 404]);
      await h.rows(`update posts set ${back} where id = 1`);
      await settled();
      expect(await seen(), back).toEqual([200, 200, 200, 206]);
    }
    await h.rows(`update posts set cover = '${files['new1.png']!}', film = '${files['film1b.mp4']!}' where id = 1`);
    await settled();
    expect(await seen()).toEqual([404, 404, 200, 404]);
    await h.rows(`update posts set cover = '${files['cover1.png']!}', film = '${files['film1.mp4']!}' where id = 1`);
    await settled();
  }, 60_000);

  it.skipIf(!available)('a ban stops the pictures and a film playing at that moment, and lifting it lets both go on', async () => {
    const [cover, film] = [await link(CLUB, 'cover', 1, noor), await filmLink(CLUB, 1, noor)];
    const mias = await filmLink(CLUB, 1, mia);
    expect([await status(cover.url), await piece(film), await piece(mias)]).toEqual([200, 206, 206]);
    await h.rows(`update admissions set state = 'banned' where person_id = 2`);
    await settled();
    expect([await status(cover.url), await status(cover.small), await piece(film, 100), await piece(film, 0)]).toEqual([404, 404, 404, 404]);
    // Somebody who may still read plays on.
    expect(await piece(mias, 100)).toBe(206);
    await h.rows(`update admissions set state = 'active' where person_id = 2`);
    await settled();
    expect([await status(cover.url), await piece(film, 100)]).toEqual([200, 206]);
  }, 60_000);

  it.skipIf(!available)('a film in a bucket: a ban gives no new address, and the last one given lasts five minutes', async () => {
    const film = await filmLink(CLUB, 1, noor);
    bucket.on = true;
    try {
      expect(await piece(film)).toBe(302);
      await h.rows(`update admissions set state = 'banned' where person_id = 2`);
      await settled();
      expect(await piece(film, 100)).toBe(404);
      expect(bucket.asked).toEqual([300]);
    } finally {
      bucket.on = false;
      await h.rows(`update admissions set state = 'active' where person_id = 2`);
      await settled();
    }
    bucket.asked = [];
  }, 60_000);

  it.skipIf(!available)('a membership ended at once, or run out, stops its links and the film that plays', async () => {
    const repo = membershipsRepo(h.meta);
    for (const how of ['ended with a refund', 'run out'] as const) {
      const [cover, film] = [await link(FEED, 'cover', 1, noor), await filmLink(FEED, 1, noor)];
      expect([await status(cover.url), await piece(film)], how).toEqual([200, 206]);
      // Ended with days still paid for (they were given back), or with the last of them over.
      const ended = (await repo.move(noors.id, noors.version, { status: 'ended', ...(how === 'run out' ? { paidThrough: Date.now() - 1 } : {}) }))!;
      await settled();
      expect([await status(cover.url), await status(cover.small), await piece(film, 100)], how).toEqual([404, 404, 404]);
      expect((await links(FEED, 'cover', [1], noor)).status).toBe(403);
      expect(ended.status).toBe('ended');
      noors = await start('2', '7');
      await settled();
      expect([await status(cover.url), await piece(film, 100)], how).toEqual([200, 206]);
    }
  }, 60_000);

  it.skipIf(!available)('signing out stops them at once, and another session’s go on', async () => {
    const second = await g.signIn('noor@example.com');
    const [mine, other, film] = [await link(FEED, 'cover', 1, second), await link(FEED, 'cover', 1, noor), await filmLink(FEED, 1, second)];
    expect([await status(mine.url), await piece(film)]).toEqual([200, 206]);
    expect((await g.request('DELETE', '/session', { session: second })).statusCode).toBeLessThan(300);
    expect([await status(mine.url), await status(mine.small), await piece(film, 100)]).toEqual([404, 404, 401]);
    expect(await status(other.url)).toBe(200);
  });

  it.skipIf(!available)('what a request says of itself never answers for another', async () => {
    const { url } = await link(FEED, 'cover', 1, mia);
    await settled();
    expect((await show(url, { 'x-adminium-public-for': '2' })).statusCode).toBe(200);
    expect(await status(url)).toBe(200);
  });

  it.skipIf(!available)('asking for links spends nothing of what reading the list may', async () => {
    const session = await g.signIn('mia@example.com');
    const asked: number[] = [];
    for (let i = 0; i < 121; i += 1) asked.push((await links(FEED, 'cover', [1], session)).status);
    expect([asked[119], asked[120]]).toEqual([200, 429]);
    expect((await g.request('GET', `/records/${FEED}`, { session })).statusCode).toBe(200);
  }, 60_000);

  // Last: it moves the clock on, and signs in at a later hour.
  it.skipIf(!available)('a small one that could not be made at once is shown whole, and made another time', async () => {
    const type = async (url: string) => String((await show(url)).headers['content-type']);
    const cover = async () => (await links(FEED, 'pictures', [1], noor)).data[0]!.small;
    // Signed in anew: hours pass here, and a session does not last them.
    const talk = async () => (await links(TALK, 'photo', [1], await g.signIn('noor@example.com'))).data[0]!.small;
    const real = Date.now;
    let ahead = 0;
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => real() + ahead);
    try {
      // Too many at once: whole now, small the next time it is asked for.
      next.answers = ['busy'];
      expect(await type(await cover())).toBe('image/png');
      // Too slow: not tried again at once, only later.
      next.answers = ['slow'];
      expect(await type(await cover())).toBe('image/png');
      expect(await type(await cover())).toBe('image/png');
      expect(next.answers).toEqual([]);
      ahead = SLOW_WAIT_MS + 1_000;
      expect(await type(await cover())).toBe('image/webp');
      // Too slow every time: given up.
      next.answers = ['slow', 'slow', 'slow'];
      for (let i = 0; i < 5; i += 1) {
        expect(await type(await talk())).toBe('image/png');
        ahead += 3 * SLOW_WAIT_MS;
      }
      expect(next.answers).toEqual([]);
      // Each visitor of a public demo by itself: their copies hold the same files, and one's slow moment is not the others'.
      const url = await talk();
      next.answers = ['slow'];
      expect(await runAs(ada, () => type(url))).toBe('image/png');
      expect(await runAs(ada, () => type(url))).toBe('image/png');
      expect(await runAs(ben, () => type(url))).toBe('image/webp');
      expect(await runAs(ada, () => type(url))).toBe('image/png');
      expect(await type(url)).toBe('image/png');
    } finally {
      clock.mockRestore();
      next.answers = [];
    }
  });
});
