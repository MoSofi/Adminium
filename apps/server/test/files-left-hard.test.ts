// SPDX-License-Identifier: MIT
/**
 * Files left behind (`files-left.test.ts`) where it is easy to take one that
 * is still needed: a record whose page is gone, a row in another database, a
 * table whose key two rows share, a look or a person in the middle of a
 * deletion. On every engine.
 */
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { connectionsRepo, filesRepo, leftFilesRepo, newId, pagesRepo, snapshotsRepo, type FileKind } from '@adminium/meta';
import { WORD_FLOORS } from '@adminium/manifest';
import { parseDatabaseModel } from '@adminium/engine';
import BetterSqlite3 from 'better-sqlite3';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { runIntrospection } from '../src/connections/introspect.js';
import { askForDeletion, askForLook, LEFT_FILES_DELETE_JOB, LEFT_FILES_LOOK_JOB, registerLeftFilesJobs } from '../src/files/left/jobs.js';
import { filesLeft, LEFT_AFTER_MS } from '../src/files/left/look.js';
import { fileIdsOfTable } from '../src/files/left/scan.js';
import { createJobRegistry, type JobRegistry } from '../src/jobs/registry.js';
import { TEST_SECRET } from './helpers.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const file = { type: 'text', maxLength: 64, nullable: true, rules: { file: { accept: ['png'], maxBytes: 1_048_576 } } };
const app = (): Record<string, unknown> => ({
  kind: 'app', manifestVersion: 1, key: 'shelf', name: 'Shelf', version: '1.0.0', publisher: { id: 'local', name: 'Made here' }, license: 'MIT',
  description: { key: 'd', fallback: 'Shelf.' }, categories: ['operations'], compatibility: { minAdminiumVersion: WORD_FLOORS['app.recordClasses'] },
  requiredSchema: { prefixed: true, tables: [
    { ref: 'items', keyField: 'name', columns: [id, { ref: 'name', type: 'text', maxLength: 80, nullable: true }, { ref: 'words', type: 'text', nullable: true }, { ref: 'photo', ...file }] },
  ] },
  roles: [{ key: 'clerk', name: 'Clerk', permissions: ['table:@items:read', 'page:@shelf-items:view'] }],
  pages: [{ ref: 'shelf-items', template: 'page-crud', title: { key: 't', fallback: 'Items' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'items' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
});
const OLD = Date.now() - LEFT_AFTER_MS - 5 * 86_400_000;
const URL_OF = '/api/v1/privacy/records/files-left';

describe.each(LEGS)('files left behind, the harder cases — %s', (dialect, reachable) => {
  let s: WholeServer;
  let folder: string;
  const mine: string[] = [];
  const keep = async (on: { table?: string; row?: string; connectionId?: string | null; kind?: FileKind; mime?: string } = {}): Promise<string> => {
    const fileId = newId('file');
    const connectionId = on.connectionId === undefined ? s.connectionId : on.connectionId;
    await filesRepo(s.meta).create({ id: fileId, storageKey: fileId, filename: 'a.png', mime: on.mime ?? 'image/png', sizeBytes: 10, sha256: '0'.repeat(64), kind: on.kind ?? 'upload', uploadedBy: null, attachedAt: OLD, ...(on.table === undefined ? {} : { entity: { connectionId: connectionId!, table: on.table, pk: { id: on.row ?? '900' }, label: on.row ?? '900' } }) } as never, OLD);
    mine.push(fileId);
    return fileId;
  };
  const deps = () => ({ meta: s.meta, manager: s.manager, secret: TEST_SECRET, projectRoot: folder });
  const listed = async () => filesLeft(deps(), { now: Date.now() });
  const q = (name: string) => (dialect === 'mysql' ? `\`${name}\`` : `"${name}"`);
  const notesId = async () => parseDatabaseModel((await snapshotsRepo(s.meta).latest(s.connectionId))!.schema).tables.find((one) => one.name === 'notes')!.id;
  const run = async (registry: JobRegistry, kind: string, payload: unknown) => {
    const entry = registry.get(kind)!;
    await entry.run(entry.schema.parse(payload) as never, { jobId: 'j', kind, attempt: 1, maxAttempts: 1, signal: new AbortController().signal, progress: () => undefined, log: () => undefined } as never);
  };
  const driver = { remove: async () => undefined, kind: 'local' };
  const wipe = async () => {
    for (const one of mine.splice(0)) await filesRepo(s.meta).purge(one);
    await s.meta.db.deleteFrom('adminium_left_files').execute();
    await s.meta.db.deleteFrom('adminium_left_looks').execute();
  };

  beforeAll(async () => {
    if (!reachable) return;
    s = await wholeServer(dialect, app(), { people: { rita: ['clerk'] } });
    folder = await mkdtemp(join(tmpdir(), 'files-left-hard-'));
    await s.rows(`create table notes (code varchar(255) primary key, body varchar(40))`);
    await runIntrospection({ manager: s.manager, meta: s.meta, connectionId: s.connectionId });
  }, 240_000);
  afterAll(async () => {
    await s?.close();
    if (reachable) await rm(folder, { recursive: true, force: true });
  });

  it.skipIf(!reachable)('leaves out a file of a row whose key is too long to be kept whole', async () => {
    const notes = await notesId();
    await pagesRepo(s.meta).create({ connectionId: s.connectionId, slug: 'notes-att', type: 'page-crud', title: 'N', config: { source: { table: notes }, config: { attachments: { enabled: true } } } } as never);
    const short = 'https://shop.example/short';
    const long = `https://shop.example/${'a'.repeat(200)}`;
    for (const code of [short, long]) await s.rows(`insert into notes (code, body) values ('${code}', 'x')`);
    const [a, b] = [await keep({ table: notes, row: short }), await keep({ table: notes, row: long })];
    // Both are what the panel reads.
    for (const [code, one] of [[short, a], [long, b]] as const) expect((await filesRepo(s.meta).listByEntity({ connectionId: s.connectionId, table: notes, recordId: code }, null)).map((f) => f.id)).toEqual([one]);
    const found = await listed();
    expect({ short: found.files.includes(a), long: found.files.includes(b) }).toEqual({ short: false, long: false });
    await wipe();
  });

  it.skipIf(!reachable)('leaves out a file of a row that stands, whatever its pages show', async () => {
    const notes = await notesId();
    const page = (await s.meta.db.selectFrom('adminium_pages').select('id').where('slug', '=', 'notes-att').executeTakeFirst())!;
    await s.rows(`insert into notes (code, body) values ('F2', 'x')`);
    const a = await keep({ table: notes, row: 'F2' });
    expect((await listed()).files.includes(a)).toBe(false);
    // As the page editor saves it once the panel keeps its files in a column.
    await s.meta.db.updateTable('adminium_pages').set({ config: JSON.stringify({ source: { table: notes }, config: { attachments: { enabled: true, column: 'body' } } }) }).where('id', '=', page.id).execute();
    expect((await listed()).files.includes(a)).toBe(false);
    await pagesRepo(s.meta).delete(page.id);
    const after = (await listed()).files.includes(a);
    await wipe();
    expect(after).toBe(false);
  });

  it.skipIf(!reachable)('lists nothing while another database, whose row links the file, is away', async () => {
    const other = join(folder, 'other.db');
    const db = new BetterSqlite3(other);
    db.exec('create table articles (id integer primary key, body text)');
    const a = await keep({ table: s.t('items'), row: '901' });
    db.prepare('insert into articles (body) values (?)').run(`<img src="/api/v1/files/${a}/content">`);
    db.close();
    const second = await s.manager.connections.create({ name: 'Second', engine: 'sqlite', introspectDsn: `sqlite:${other}`, dataDsn: `sqlite:${other}` });
    await runIntrospection({ manager: s.manager, meta: s.meta, connectionId: second.id });
    const up = (await listed()).files.includes(a);
    // Away: its manager refuses, as a server that does not answer.
    const awayDeps = { ...deps(), manager: { data: async (connectionId: string) => (connectionId === second.id ? Promise.reject(new Error('ECONNREFUSED')) : s.manager.data(connectionId)) } as never };
    const found = await filesLeft(awayDeps, { now: Date.now() });
    await connectionsRepo(s.meta, dsnCryptoFromSecret(TEST_SECRET)).delete(second.id);
    await wipe();
    expect({ up, away: found.files.includes(a), said: found.unread }).toEqual({ up: false, away: false, said: [{ kind: 'database', database: 'Second', table: null }] });
  });

  it.skipIf(!reachable)('reads every kind of file in the project folder', async () => {
    const out: Record<string, boolean> = {};
    const kinds = ['a.json', 'a.csv', 'a.hbs', 'a.liquid', 'a.xml', 'a.scss', 'a.php', 'a.njk', 'a.webmanifest', '.env', 'README', 'dist/a.html', 'build/a.json'];
    await mkdir(join(folder, 'p/dist'), { recursive: true });
    await mkdir(join(folder, 'p/build'), { recursive: true });
    const ids: [string, string][] = [];
    for (const kind of kinds) {
      const one = await keep({ connectionId: null });
      ids.push([kind, one]);
      await writeFile(join(folder, 'p', kind), `x ${one} y`);
    }
    const found = await listed();
    for (const [kind, one] of ids) out[kind] = found.files.includes(one);
    await rm(join(folder, 'p'), { recursive: true });
    await wipe();
    expect(out).toEqual(Object.fromEntries(kinds.map((kind) => [kind, false])));
  });

  it.skipIf(!reachable)('keeps a file a person took out of the bin while the deletion runs', async () => {
    const items = s.t('items');
    const row = async (name: string) => {
      await s.rows(`insert into ${q('shelf_items')} (name) values ('${name}')`);
      return Number((await s.rows(`select id from ${q('shelf_items')} where name = '${name}'`))[0]!['id']);
    };
    const r2 = await row('F5b');
    const ids = [await keep({ table: items, row: '911', mime: 'application/pdf' }), await keep({ table: items, row: '912', mime: 'application/pdf' }), await keep({ table: items, row: '913', mime: 'application/pdf' })];
    const said1: string[] = [];
    let removed = 0;
    const storage = {
      remove: async () => {
        removed += 1;
        if (removed !== 1) return;
        // The first one's bytes go. Meanwhile a person takes the second out of the bin, and another names the third.
        said1.push(said(await s.send('owner', 'POST', `/api/v1/files/${ids[1]!}/restore`)));
        said1.push(said(await s.change('owner', 'items', r2, { photo: ids[2] })));
      },
      driverFor: async () => driver,
    };
    const registry = createJobRegistry();
    registerLeftFilesJobs(registry, { ...deps(), storage: storage as never });
    const queued: { kind: string; payload: unknown }[] = [];
    const enqueue = async (job: never) => void queued.push(job);
    await askForLook({ meta: s.meta }, enqueue as never, Date.now());
    await run(registry, LEFT_FILES_LOOK_JOB, queued.pop()!.payload);
    const look = (await leftFilesRepo(s.meta).latest())!;
    const before = (await leftFilesRepo(s.meta).page(look.id, null, 50)).map((f) => f.id);
    expect(before).toEqual(expect.arrayContaining(ids));
    expect(await askForDeletion({ meta: s.meta }, enqueue as never, look.id, { id: s.ids['owner']!, label: 'Owner' }, Date.now())).toBe(true);
    await run(registry, LEFT_FILES_DELETE_JOB, queued.pop()!.payload);
    const left = await Promise.all(ids.map(async (one) => (await filesRepo(s.meta).findById(one)) !== null));
    const named = (await s.rows(`select photo from ${q('shelf_items')} where id = ${String(r2)}`))[0]!['photo'];
    await wipe();
    // The third: refused, or kept. Never named and gone.
    expect({ answers: said1, second: left[1], namedAndGone: named === ids[2] && !left[2] }).toEqual({ answers: ['ok', expect.any(String)], second: true, namedAndGone: false });
  });

  it.skipIf(!reachable)('reads all of a long table with a text key', async () => {
    const col = dialect === 'mysql' ? 'varchar(80)' : 'varchar(80)';
    await s.rows(`create table keyed (code ${col} primary key, photo varchar(40))`);
    const want: string[] = [];
    const seeds = ['a', 'B', 'ä', 'Z', 'é', 'z-', '_', '10', '9', ' ', 'ß', '中'];
    for (let part = 0; part < 12; part += 1) {
      const rows = Array.from({ length: 450 }, (_, at) => {
        const one = newId('file');
        want.push(one);
        return `('${seeds[(at + part) % seeds.length]!}${String(part * 450 + at)}x', '${one}')`;
      });
      await s.rows(`insert into keyed (code, photo) values ${rows.join(', ')}`);
    }
    const { db } = await s.manager.data(s.connectionId);
    const table = (await (db as never as { introspection: { getTables(): Promise<{ name: string }[]> } }).introspection.getTables()).find((one) => one.name === 'keyed')!;
    const got = new Set<string>();
    for await (const some of fileIdsOfTable(db as never, dialect, table as never, ['code'])) for (const one of some) got.add(one);
    expect(want.filter((one) => !got.has(one)).length).toBe(0);
    await s.rows('drop table keyed');
  });

  it.skipIf(!reachable)('reads all of a table whose key two rows share by now', async () => {
    await s.rows('create table loose (ref int, photo varchar(40))');
    const want: string[] = [];
    for (let part = 0; part < 6; part += 1) {
      await s.rows(`insert into loose (ref, photo) values ${Array.from({ length: 500 }, (_, at) => { const one = newId('file'); want.push(one); return `(${String(Math.floor((part * 500 + at) / 7))}, '${one}')`; }).join(', ')}`);
    }
    const { db } = await s.manager.data(s.connectionId);
    const table = (await (db as never as { introspection: { getTables(): Promise<{ name: string }[]> } }).introspection.getTables()).find((one) => one.name === 'loose')!;
    const got = new Set<string>();
    for await (const some of fileIdsOfTable(db as never, dialect, table as never, ['ref'])) for (const one of some) got.add(one);
    await s.rows('drop table loose');
    expect(want.filter((one) => !got.has(one)).length).toBe(0);
  });

  it.skipIf(!reachable)('shows a picture of what is on the list alone, to a Super Admin alone', async () => {
    const upload = await keep({ table: s.t('items'), row: '921' });
    const logo = await keep({ connectionId: null, kind: 'branding' });
    const doc = await keep({ connectionId: null, kind: 'document' });
    const registry = createJobRegistry();
    registerLeftFilesJobs(registry, { ...deps(), storage: { open: async () => ({ stream: 'x' }) } as never });
    const at = await leftFilesRepo(s.meta).begin(Date.now());
    await leftFilesRepo(s.meta).found(at, [upload, doc], [], Date.now());
    const answers = [];
    for (const one of [upload, doc, logo]) answers.push((await s.get('owner', `${URL_OF}/${one}/picture`)).statusCode);
    // An administrator who holds everything but is no Super Admin.
    const admin = await s.meta.db.selectFrom('adminium_roles').select(['id', 'slug']).where('slug', '=', 'admin').executeTakeFirst();
    let who = 'none';
    if (admin !== undefined) {
      await s.meta.db.insertInto('adminium_user_roles').values({ userId: s.ids['rita']!, roleId: admin.id, createdAt: 1 } as never).execute().catch(async () => s.meta.db.insertInto('adminium_user_roles').values({ userId: s.ids['rita']!, roleId: admin.id } as never).execute());
      who = [said(await s.get('rita', URL_OF)), said(await s.send('rita', 'POST', `${URL_OF}/look`)), said(await s.send('rita', 'POST', `${URL_OF}/delete`, { look: at })), said(await s.get('rita', `${URL_OF}/${logo}/picture`)), said(await s.get('rita', '/api/v1/privacy/records'))].join(' | ');
    }
    await wipe();
    expect(answers).toEqual([404, 404, 404]);
    expect(who.startsWith('403 FORBIDDEN | 403 FORBIDDEN | 403 FORBIDDEN | 403 FORBIDDEN')).toBe(true);
  });

  it.skipIf(!reachable)('refuses a deletion asked for from a list that is behind', async () => {
    const one = await keep({ table: s.t('items'), row: '931', mime: 'application/pdf' });
    const registry = createJobRegistry();
    registerLeftFilesJobs(registry, { ...deps(), storage: { remove: async () => undefined, driverFor: async () => driver } as never });
    const queued: { kind: string; payload: unknown }[] = [];
    const enqueue = (async (job: never) => void queued.push(job)) as never;
    await askForLook({ meta: s.meta }, enqueue, Date.now() - 1_000);
    await run(registry, LEFT_FILES_LOOK_JOB, queued.shift()!.payload);
    const first = (await leftFilesRepo(s.meta).latest())!;
    // Somebody (or the weekly clock) begins another look; a page opened before it still has its button.
    expect(await askForLook({ meta: s.meta }, enqueue, Date.now())).toBe(true);
    const lines = async () => (await s.meta.db.selectFrom('adminium_audit_log').select('id').where('action', '=', 'privacy.files-left.delete').execute()).length;
    const before = await lines();
    const begun = await askForDeletion({ meta: s.meta }, enqueue, first.id, { id: s.ids['owner']!, label: 'Owner' }, Date.now());
    if (begun) await run(registry, LEFT_FILES_DELETE_JOB, queued.find((job) => job.kind === LEFT_FILES_DELETE_JOB)!.payload);
    const gone = (await filesRepo(s.meta).findById(one)) === null;
    const said = (await lines()) - before;
    await wipe();
    expect({ begun, gone, said }).toEqual({ begun: false, gone: false, said: 0 });
  });

  it.skipIf(!reachable)('writes its line when a new look overtakes a deletion, and when a deletion never came back', async () => {
    const lines = async () => (await s.meta.db.selectFrom('adminium_audit_log').select('changes').where('action', '=', 'privacy.files-left.delete').execute()).map((one) => (typeof one.changes === 'string' ? JSON.parse(one.changes) : one.changes) as unknown);
    const before = (await lines()).length;
    const queued: { kind: string; payload: unknown }[] = [];
    const enqueue = (async (job: never) => void queued.push(job)) as never;
    const by = { id: s.ids['owner']!, label: 'Owner' };
    const HOUR = 3_600_000;
    let onRemove = async (): Promise<void> => undefined;
    const registry = createJobRegistry();
    registerLeftFilesJobs(registry, { ...deps(), storage: { remove: async () => onRemove(), driverFor: async () => driver } as never });
    const lookNow = async (at: number) => {
      expect(await askForLook({ meta: s.meta }, enqueue, at)).toBe(true);
      await run(registry, LEFT_FILES_LOOK_JOB, queued.pop()!.payload);
      return (await leftFilesRepo(s.meta).latest())!.id;
    };

    // A second look begins and ends while the files go.
    await keep({ table: s.t('items'), row: '941', mime: 'application/pdf' });
    const first = await lookNow(Date.now() - 9 * HOUR);
    expect(await askForDeletion({ meta: s.meta }, enqueue, first, by, Date.now() - 8 * HOUR)).toBe(true);
    const deletion = queued.pop()!;
    onRemove = async () => {
      onRemove = async () => undefined;
      const id = await leftFilesRepo(s.meta).begin(Date.now());
      await leftFilesRepo(s.meta).found(id, [], [], Date.now());
    };
    await run(registry, LEFT_FILES_DELETE_JOB, deletion.payload);
    expect((await lines()).slice(before)).toEqual([{ after: { files: 1, bytes: 10, kept: 0 } }]);
    await wipe();

    // One whose server went away: the next look writes the line for it, once.
    const kept = await keep({ table: s.t('items'), row: '942', mime: 'application/pdf' });
    const second = await lookNow(Date.now() - 9 * HOUR);
    expect(await askForDeletion({ meta: s.meta }, enqueue, second, by, Date.now() - 8 * HOUR)).toBe(true);
    queued.pop();
    await lookNow(Date.now() - 1_000);
    await lookNow(Date.now());
    expect((await lines()).slice(before)).toHaveLength(2);
    expect(await filesRepo(s.meta).findById(kept)).not.toBeNull();
    await wipe();
  });

  it.skipIf(!reachable)('leaves out a file attached to a record through the files route', async () => {
    const notes = await notesId();
    await s.rows(`insert into notes (code, body) values ('F10', 'x')`);
    const sent = await s.app.inject({ method: 'POST', url: `/api/v1/files?connectionId=${s.connectionId}&table=${encodeURIComponent(notes)}&recordId=F10&filename=contract.pdf`, headers: { cookie: s.cookie['owner']!, 'content-type': 'application/pdf' }, payload: Buffer.from('%PDF-1.4\n%%EOF\n') });
    const fileId = (sent.json() as { data?: { id: string } }).data?.id ?? '';
    const back = await s.send('owner', 'GET', `/api/v1/files?connectionId=${s.connectionId}&table=${encodeURIComponent(notes)}&recordId=F10`);
    const shown = (back.json() as { data: { id: string }[] }).data.map((one) => one.id);
    await s.meta.db.updateTable('adminium_files').set({ createdAt: OLD, attachedAt: OLD }).where('id', '=', fileId).execute();
    const found = (await listed()).files.includes(fileId);
    await filesRepo(s.meta).purge(fileId);
    expect({ status: sent.statusCode, shown: shown.includes(fileId), listedAsLeft: found }).toEqual({ status: 201, shown: true, listedAsLeft: false });
  });
});
