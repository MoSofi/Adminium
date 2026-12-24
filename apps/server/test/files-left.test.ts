// SPDX-License-Identifier: MIT
/**
 * FILES NOTHING NAMES ANY MORE, listed for a Super Admin and deleted only when
 * they say so — on the whole server and every engine.
 *
 *  - a file that anything names is never listed: a row's column, a link in a
 *    text, a table Adminium does not read, a setting, a page, a queued mail
 *    and its sealed words, what is kept of a removed row, a hold on its row or
 *    on whoever uploaded it, a record it is attached to that still stands, the
 *    project folder;
 *  - nor one it cannot tell of: attached to a table set aside, or to one of a
 *    database no longer connected; the page says so;
 *  - while a database or a table cannot be read nothing at all is listed, and
 *    the page names it;
 *  - nor a young one, an upload nothing took yet, one in the bin, one of the
 *    library, an export;
 *  - the look runs in the background, and never because the page opened;
 *  - each file is asked about again as it is deleted, one named meanwhile
 *    stays, and the activity log has one line;
 *  - a file kept in a store outside the server goes there too.
 */
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { connectionsRepo, destinationsRepo, filesRepo, holdsRepo, newId, overridesRepo, pagesRepo, readLogRepo, removedRowsRepo, type FileKind, type StoredFile } from '@adminium/meta';
import { WORD_FLOORS } from '@adminium/manifest';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { encryptSecret } from '../src/config/secrets.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { emailEnvelopeKey } from '../src/email/send.js';
import { storageCryptoFromSecret } from '../src/files/crypto.js';
import { filesLeft, LEFT_AFTER_MS, type LeftFilesFound } from '../src/files/left/look.js';
import { fileIdsWritten } from '../src/files/left/scan.js';
import { sealText } from '../src/sms/send/job.js';
import { TEST_SECRET } from './helpers.js';
import { startS3Stub, type S3Stub } from './helpers/s3-stub.js';
import { LEGS, said, wholeServer, type Reply, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const file = { type: 'text', maxLength: 64, nullable: true, rules: { file: { accept: ['png'], maxBytes: 1_048_576 } } };

const app = (): Record<string, unknown> => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'shelf',
  name: 'Shelf',
  version: '1.0.0',
  publisher: { id: 'local', name: 'Made here' },
  license: 'MIT',
  description: { key: 'd', fallback: 'Shelf.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: WORD_FLOORS['app.recordClasses'] },
  requiredSchema: {
    prefixed: true,
    tables: [
      { ref: 'items', keyField: 'name', columns: [id, { ref: 'name', type: 'text', maxLength: 80, nullable: true }, { ref: 'words', type: 'text', nullable: true }, { ref: 'photo', ...file }] },
      { ref: 'plain', keyField: 'name', columns: [id, { ref: 'name', type: 'text', maxLength: 80, nullable: true }] },
      { ref: 'aside', keyField: 'name', columns: [id, { ref: 'name', type: 'text', maxLength: 80, nullable: true }] },
    ],
  },
  roles: [{ key: 'clerk', name: 'Clerk', permissions: ['table:@items:read', 'page:@shelf-items:view'] }],
  pages: [{ ref: 'shelf-items', template: 'page-crud', title: { key: 't', fallback: 'Items' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'items' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
});

interface Listed {
  look: string | null;
  state: string;
  files: number;
  bytes: number;
  oldest: number | null;
  unread: { kind: string; database: string | null; table: string | null }[];
  gone: { files: number; bytes: number; kept: number } | null;
  list: { id: string; name: string; bytes: number; picture: string | null; record: { database: string; table: string; label: string } | null }[];
}
const URL_OF = '/api/v1/privacy/records/files-left';
const dataOf = <T>(res: Reply): T => (res.json() as { data: T }).data;

describe('a file id in a value', () => {
  it('is found however the value names it', () => {
    const one = newId('file');
    const two = newId('file');
    for (const text of [one, `/api/v1/files/${one}/content`, `media/upload/2026/12/${one}-photo.png`, `["${one}"]`, `<img src="https://a.test/api/v1/files/${one}/content?inline=true">`]) expect(fileIdsWritten(text)).toEqual([one]);
    expect(fileIdsWritten(`${one},${two}`)).toEqual([one, two]);
    expect(fileIdsWritten('profile_picture')).toEqual([]);
  });
});

describe.each(LEGS)('files left behind — %s', (dialect, reachable) => {
  let s: WholeServer;
  let folder: string;
  const files: Record<string, StoredFile> = {};
  const OLD = Date.now() - LEFT_AFTER_MS - 5 * 86_400_000;

  /** A file with bytes, made `at` for this row (or for none). */
  const keep = async (name: string, on: { table?: string; row?: number; connectionId?: string | null; kind?: FileKind; at?: number; attached?: boolean; by?: string; key?: (fileId: string) => string } = {}): Promise<string> => {
    const fileId = newId('file');
    const connectionId = on.connectionId === undefined ? s.connectionId : on.connectionId;
    files[name] = await filesRepo(s.meta).create(
      {
        id: fileId,
        storageKey: on.key?.(fileId) ?? fileId,
        filename: `${name}.png`,
        mime: 'image/png',
        sizeBytes: 10,
        sha256: '0'.repeat(64),
        kind: on.kind ?? 'upload',
        uploadedBy: on.by ?? null,
        attachedAt: on.attached === false ? null : (on.at ?? OLD),
        ...(on.table === undefined ? {} : { entity: { connectionId: connectionId!, table: on.table, pk: { id: on.row ?? 900 }, label: String(on.row ?? 900) } }),
      } as never,
      on.at ?? OLD,
    );
    return fileId;
  };
  const deps = () => ({ meta: s.meta, manager: s.manager, secret: TEST_SECRET, projectRoot: folder });
  const names = (found: LeftFilesFound) => Object.keys(files).filter((name) => found.files.includes(files[name]!.id));
  const look = async () => filesLeft(deps(), { now: Date.now() });
  const table = (ref: string) => `shelf_${ref}`;
  const row = async (ref: string, values: Record<string, string>): Promise<number> => {
    const key = values['name']!;
    await s.rows(`insert into ${table(ref)} (${Object.keys(values).join(', ')}) values (${Object.values(values).map((value) => `'${value}'`).join(', ')})`);
    return Number((await s.rows(`select id from ${table(ref)} where name = '${key}'`))[0]!['id']);
  };
  const job = (kind: string, payload: unknown) =>
    s.meta.db.insertInto('adminium_jobs').values({ id: newId('job'), kind, payload: JSON.stringify(payload), status: 'cancelled', attempts: 0, maxAttempts: 1, runAt: Date.now(), createdAt: Date.now() } as never).execute();

  beforeAll(async () => {
    if (!reachable) return;
    s = await wholeServer(dialect, app(), { people: { rita: ['clerk'], hanna: [] } });
    folder = await mkdtemp(join(tmpdir(), 'files-left-'));
    const items = s.t('items');

    // Nothing names these.
    await keep('left: its row is gone', { table: items });
    // Its row stands and names it nowhere: still that record's.
    await keep('attached to a row that stands', { table: items, row: await row('items', { name: 'Bare' }) });
    await keep('left: an old logo', { connectionId: null, kind: 'branding', attached: false });
    await keep('left: its table is gone', { table: table('dropped') });

    // A row names it.
    const photo = await keep('a row', { table: items });
    await row('items', { name: 'Photo', photo });
    const linked = await keep('a link in a text', { connectionId: null });
    await row('items', { name: 'Words', words: `See https://a.test/api/v1/files/${linked}/content` });
    const inBucket = await keep('its key in a store', { connectionId: null, key: (fileId) => `media/upload/2026/01/${fileId}-a.png` });
    await row('items', { name: 'Key', words: files['its key in a store']!.storageKey });
    expect(inBucket).not.toBe('');
    // Past the first part of a long table.
    const far = await keep('a row far down', { table: items });
    for (let part = 0; part < 5; part += 1) await s.rows(`insert into ${table('plain')} (name) values ${Array.from({ length: 500 }, (_, at) => `('n${String(part * 500 + at)}')`).join(', ')}`);
    await row('plain', { name: far });
    // A table Adminium never read, with no key: an add-on's that is off, another program's.
    const stray = await keep('a table never read', { connectionId: null });
    await s.rows('create table stray_notes (body varchar(200))');
    await s.rows(`insert into stray_notes (body) values ('nothing'), ('${stray}')`);
    // One set aside is read all the same; what is attached to its rows cannot be told of.
    const aside = await keep('a table set aside', { connectionId: null });
    await row('aside', { name: aside });
    await keep('attached to a table set aside', { table: s.t('aside'), row: 1 });
    await overridesRepo(s.meta).create({ connectionId: s.connectionId, op: 'table.exclude', tableName: s.t('aside'), value: { excluded: true }, origin: 'user' } as never);

    // Adminium's own store names it.
    const setting = await keep('a setting', { connectionId: null, kind: 'branding', attached: false });
    await s.meta.db.insertInto('adminium_settings').values({ key: 'test.names-a-file', value: JSON.stringify({ mark: setting }), updatedAt: 1, updatedBy: null } as never).execute();
    const page = await keep('a page', { connectionId: null });
    await pagesRepo(s.meta).create({ connectionId: s.connectionId, slug: 'names-a-file', type: 'custom', title: 'Names a file', config: { body: `/api/v1/files/${page}/content` } } as never);
    const mailed = await keep('a queued mail', { connectionId: null });
    const pictured = await keep('the sealed words of a mail', { connectionId: null });
    await job('email.send', { v: 1, attachments: [{ fileId: mailed }], envelope: encryptSecret(JSON.stringify({ html: `<img src="/api/v1/files/${pictured}/content">` }), emailEnvelopeKey(TEST_SECRET)) });
    const texted = await keep('the sealed words of a text', { connectionId: null });
    await job('sms.send', { v: 1, deliveryId: 'x', envelope: sealText({ to: '+4930123456', body: `https://a.test/api/v1/files/${texted}/content`, textClass: 'service', timing: 'service', country: 'DE', zone: null, notAfter: null, sender: { kind: 'name', value: 'Shelf' }, optOut: 'reply-stop', person: null }, TEST_SECRET) });
    // One no secret opens names nothing, and stops nothing.
    await job('email.send', { v: 1, envelope: 'not a sealed one' });
    await keep('a removed row', { table: items, row: 777 });
    await removedRowsRepo(s.meta).add({ connectionId: s.connectionId, entityTable: items, entityId: '777', pk: { id: 777 }, links: [{ via: 'x', parentTable: items, parentValue: '1' }], removedAt: 1, actorKind: 'user', actorId: null, actorLabel: 'Owner', reason: null, image: {} } as never);

    // A hold.
    const held = await row('items', { name: 'Held' });
    await keep('a hold on its row', { table: items, row: held });
    await holdsRepo(s.meta).place({ connectionId: s.connectionId, appKey: 'shelf', personTable: items, personKey: String(held), userId: s.ids['hanna']!, reason: 'A dispute', placedBy: s.ids['owner']! });
    // Its row is gone, taken out by hand: the hold alone keeps the file.
    await s.rows(`delete from ${table('items')} where id = ${String(held)}`);
    await keep('a hold on who uploaded it', { table: items, by: s.ids['hanna']! });

    await keep('left: another whose row is gone', { table: s.t('plain'), row: 999_999 });

    // The project's folder.
    const written = await keep('the project folder', { connectionId: null });
    await mkdir(join(folder, 'pages'), { recursive: true });
    await writeFile(join(folder, 'pages', 'home.json'), JSON.stringify({ hero: written }));

    // Not looked at.
    await keep('young', { table: items, at: Date.now() - LEFT_AFTER_MS + 3_600_000 });
    await keep('an upload nothing took', { connectionId: null, attached: false });
    await keep('in the bin', { table: items });
    await filesRepo(s.meta).markDeleted(files['in the bin']!.id, OLD);
    await keep('an export', { connectionId: null, kind: 'export' });
    await keep('the library');
    await s.meta.db.updateTable('adminium_files').set({ entityConnectionId: s.connectionId }).where('id', '=', files['the library']!.id).execute();
    // Made for a database that is no longer connected.
    await keep('a database no longer connected', { table: 'gone', connectionId: 'conn_gone' });
  }, 240_000);
  afterAll(async () => {
    await s?.close();
    if (!reachable) return;
    await rm(folder, { recursive: true, force: true });
  });

  it.skipIf(!reachable)('lists what nothing names, and never a file something does', async () => {
    const found = await look();
    expect(names(found)).toEqual(Object.keys(files).filter((name) => name.startsWith('left:')));
    expect(found.unread).toContainEqual({ kind: 'set-aside', database: 'Whole', table: table('aside') });
    expect(found.unread).toContainEqual({ kind: 'removed', database: null, table: null });
  });

  it.skipIf(!reachable)('lists nothing while a database is away or paused, and says which', async () => {
    const repo = connectionsRepo(s.meta, dsnCryptoFromSecret(TEST_SECRET));
    const away = await repo.create({ name: 'Away', engine: 'postgres', introspectDsn: 'postgres://nobody@127.0.0.1:1/none', dataDsn: 'postgres://nobody@127.0.0.1:1/none' });
    try {
      const found = await look();
      expect(found).toMatchObject({ files: [], stopped: true });
      expect(found.unread).toContainEqual({ kind: 'database', database: 'Away', table: null });
      await repo.setDisabled(away.id, true);
      const paused = await look();
      expect(paused).toMatchObject({ files: [], stopped: true });
      expect(paused.unread).toContainEqual({ kind: 'paused', database: 'Away', table: null });
    } finally {
      await repo.delete(away.id);
    }
    expect((await look()).files).toHaveLength(4);
  });

  it.skipIf(!reachable)('lists nothing while one table cannot be read, and says which', async () => {
    // The database answers, and says it has a table this account may not read.
    const closed = { name: 'closed_to_us', isView: false, isForeign: false, columns: [{ name: 'body', dataType: 'text', isNullable: true, isAutoIncrementing: false, hasDefaultValue: false }] };
    const manager = {
      data: async (connectionId: string) => {
        const handle = await s.manager.data(connectionId);
        const db = new Proxy(handle.db, {
          get: (real, name) => {
            if (name === 'introspection') return { getTables: async () => [...(await real.introspection.getTables()), closed] };
            const value = Reflect.get(real, name, real) as unknown;
            return typeof value === 'function' ? (value as (...args: unknown[]) => unknown).bind(real) : value;
          },
        });
        return { ...handle, db };
      },
    };
    const found = await filesLeft({ ...deps(), manager: manager as never }, { now: Date.now() });
    expect(found).toMatchObject({ files: [], stopped: true });
    expect(found.unread).toContainEqual({ kind: 'table', database: 'Whole', table: 'closed_to_us' });
  });

  it.skipIf(!reachable)('is for a Super Admin, signed in', async () => {
    for (const [method, url, body] of [['GET', URL_OF, undefined], ['POST', `${URL_OF}/look`, undefined], ['POST', `${URL_OF}/delete`, { look: 'x' }], ['GET', `${URL_OF}/${files['left: an old logo']!.id}/picture`, undefined]] as const) {
      expect((await s.app.inject({ method, url, ...(body === undefined ? {} : { payload: body }) })).statusCode, url).toBe(401);
      expect(said(await s.send('rita', method, url, body)), url).toBe('403 FORBIDDEN');
    }
  });

  it.skipIf(!reachable)('looks in the background when asked, and not because the page opened', async () => {
    const jobs = async () => (await s.meta.db.selectFrom('adminium_jobs').select('id').where('kind', 'like', 'files-left%').execute()).length;
    // This server was started without a project, so its folder is none of its places.
    await filesRepo(s.meta).purge(files['the project folder']!.id);
    delete files['the project folder'];
    expect(dataOf<Listed>(await s.get('owner', URL_OF))).toMatchObject({ state: 'never', look: null, files: 0 });
    expect(await jobs()).toBe(0);
    const asked = await s.send('owner', 'POST', `${URL_OF}/look`);
    expect(asked.statusCode, asked.body).toBe(202);
    expect(dataOf<Listed>(await s.get('owner', URL_OF)).state).toBe('looking');
    // Asked twice: one look.
    expect(dataOf<{ begun: boolean }>(await s.send('owner', 'POST', `${URL_OF}/look`)).begun).toBe(false);
    expect(await jobs()).toBe(1);
    await s.jobs();
    const listed = dataOf<Listed>(await s.get('owner', URL_OF));
    expect(listed).toMatchObject({ state: 'looked', files: 4, bytes: 40, oldest: OLD, stopped: false, gone: null });
    expect(listed.list.map((one) => one.name).sort()).toEqual(Object.keys(files).filter((name) => name.startsWith('left:')).map((name) => `${name}.png`).sort());
    // Which record each belonged to, where that is known.
    expect(listed.list.find((one) => one.name === 'left: its row is gone.png')!.record).toEqual({ database: 'Whole', table: table('items'), label: '900' });
    expect(listed.list.find((one) => one.name === 'left: an old logo.png')!.record).toBeNull();
    expect(listed.list.find((one) => one.name === 'left: an old logo.png')!.picture).toBe(`${URL_OF}/${files['left: an old logo']!.id}/picture`);
    expect(listed.list.find((one) => one.name === 'left: its row is gone.png')!.picture).toBe(`/api/v1/files/${files['left: its row is gone']!.id}/content?inline=true`);
  });

  it.skipIf(!reachable)('writes a file of a read-logged record to the read log before it shows it, though the record or its table is gone', async () => {
    const opens = async () => (await readLogRepo(s.meta).list({ connectionId: s.connectionId, limit: 100 })).map((one) => ({ actor: one.actorId, table: one.tableRef, row: one.rowKey, whose: one.subjectKey, door: one.door }));
    const logo = files['left: an old logo']!;
    const picture = `${URL_OF}/${logo.id}/picture`;
    // No record of a logged table: nothing to write down.
    expect((await s.get('owner', URL_OF)).statusCode).toBe(200);
    expect(await opens()).toEqual([]);
    const marks = overridesRepo(s.meta);
    const made = [];
    for (const name of [s.t('items'), table('dropped')]) made.push(await marks.create({ connectionId: s.connectionId, op: 'table.readLog', tableName: name, value: { subject: 'name' }, origin: 'user' } as never));
    await s.meta.db.updateTable('adminium_files').set({ entityConnectionId: s.connectionId, entityTable: s.t('items'), entityId: '901' }).where('id', '=', logo.id).execute();
    try {
      expect(dataOf<Listed>(await s.get('owner', URL_OF)).list).toHaveLength(4);
      const by = { actor: s.ids['owner'], whose: null };
      const listed = await opens();
      expect(listed).toHaveLength(3);
      expect(listed).toEqual(expect.arrayContaining([{ ...by, table: s.t('items'), row: '900', door: 'list' }, { ...by, table: s.t('items'), row: '901', door: 'list' }, { ...by, table: table('dropped'), row: '900', door: 'list' }]));
      await s.get('owner', picture);
      expect(await opens()).toContainEqual({ ...by, table: s.t('items'), row: '901', door: 'file' });
      // A log that cannot be written shows nothing.
      await sql`alter table adminium_read_log rename to adminium_read_log_away`.execute(s.meta.db);
      try {
        for (const url of [URL_OF, picture]) {
          const shut = await s.get('owner', url);
          expect(said(shut), url).toBe('503 READ_LOG_UNAVAILABLE');
          expect(shut.body).not.toContain('left:');
        }
      } finally {
        await sql`alter table adminium_read_log_away rename to adminium_read_log`.execute(s.meta.db);
      }
    } finally {
      for (const one of made) await marks.delete(one.id);
      await s.meta.db.updateTable('adminium_files').set({ entityConnectionId: null, entityTable: null, entityId: null }).where('id', '=', logo.id).execute();
    }
  });

  it.skipIf(!reachable)('deletes them when told to, but for one named meanwhile, with one line in the log', async () => {
    const stub: S3Stub = await startS3Stub();
    try {
      // One of them is kept outside the server.
      const outside = await destinationsRepo(s.meta, storageCryptoFromSecret(TEST_SECRET)).create({ name: 'Bucket', driver: 's3', config: { endpoint: stub.endpoint, region: 'us-east-1', bucket: stub.bucket, prefix: 'kept', forcePathStyle: true }, secret: { accessKeyId: 'minioadmin', secretAccessKey: 'minioadmin' }, createdBy: null }, Date.now());
      const gone = files['left: its row is gone']!;
      const key = `upload/2026/01/${gone.id}-a.png`;
      stub.objects.set(`kept/${key}`, { body: Buffer.from('x'), contentType: 'image/png' });
      stub.objects.set(key, { body: Buffer.from('x'), contentType: 'image/png' });
      await s.meta.db.updateTable('adminium_files').set({ destinationId: outside.id, storage: 's3', storageKey: key }).where('id', '=', gone.id).execute();

      const listed = dataOf<Listed>(await s.get('owner', URL_OF));
      expect(said(await s.send('owner', 'POST', `${URL_OF}/delete`, { look: 'lflk_another' }))).toBe('409 CONFLICT');
      // Named since the look.
      const since = files['left: another whose row is gone']!;
      await s.rows(`update ${table('items')} set photo = '${since.id}' where name = 'Bare'`);
      const asked = await s.send('owner', 'POST', `${URL_OF}/delete`, { look: listed.look });
      expect(asked.statusCode, asked.body).toBe(202);
      expect(said(await s.send('owner', 'POST', `${URL_OF}/delete`, { look: listed.look }))).toBe('409 CONFLICT');
      await s.jobs();

      expect(dataOf<Listed>(await s.get('owner', URL_OF))).toMatchObject({ state: 'looked', files: 0, list: [], gone: { files: 3, bytes: 30, kept: 1 } });
      for (const [name, one] of Object.entries(files)) {
        const now = await filesRepo(s.meta).findById(one.id);
        if (name.startsWith('left:') && one !== since) expect(now, name).toBeNull();
        else if (name !== 'in the bin') expect(now?.deletedAt ?? null, name).toBeNull();
      }
      expect([...stub.objects.keys()].filter((one) => one.includes(gone.id)).length).toBe(1);
      const lines = await s.meta.db.selectFrom('adminium_audit_log').selectAll().where('action', '=', 'privacy.files-left.delete').execute();
      expect(lines).toHaveLength(1);
      expect(lines[0]).toMatchObject({ actorId: s.ids['owner'], actorKind: 'user' });
      expect(typeof lines[0]!.changes === 'string' ? JSON.parse(lines[0]!.changes) : lines[0]!.changes).toEqual({ after: { files: 3, bytes: 30, kept: 1 } });
    } finally {
      await stub.close();
    }
  });
});
