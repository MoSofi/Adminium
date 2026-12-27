// SPDX-License-Identifier: MIT
/**
 * ERASING A PERSON WHO HAS A STAFF ACCOUNT, by the account, over HTTP.
 *
 *  - Only whoever manages privacy for the whole server; refused, writing
 *    nothing, while they can still sign in, while a hold names them, and
 *    when the confirmation is the name shown rather than their sign-in.
 *  - Their rows (found by the column saying which account a row is) lose
 *    what the app marks personal and the address; every key and number
 *    stays. A row naming them as somebody else's cover is that person's, and
 *    stays. A table a record class keeps by law stays whole, and is listed.
 *  - Every audit entry they wrote, every entry naming their account, and
 *    every read-log row they wrote now say one stable pseudonym; their own
 *    entries lose the network address and the browser. So does every notice
 *    another person was sent naming them as who did it (by the account; one
 *    written before notices kept it, by the name, unless a namesake makes
 *    that unsure), in its label and its words.
 *  - The account stays, suspended for good, with every way in gone; nobody
 *    can make it active again. A second run changes nothing.
 *
 * On every SOURCE engine with a SQLite meta store (`LEGS`), and on every META
 * engine with a SQLite source (`META_ENGINES`): the erasure writes the audit
 * log, the read log and the account.
 */
import { calendarFeedsRepo, filesRepo, holdsRepo, LEAVE_FEED_TABLE, newId, notificationsRepo, personLinksRepo, readLogRepo, usersRepo, userPrefsRepo, type MetaDb } from '@adminium/meta';
import { validateManifest } from '@adminium/manifest';
import { strFromU8, unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { staffPseudonym } from '../src/privacy/staff-person.js';
import { TEST_SECRET } from './helpers.js';
import { createTestFileStore } from './helpers/file-store.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { peopleApp } from './people-door.fixture.js';
import { LEGS, said, wholeServer, type Dialect, type WholeServer } from './whole-server.helpers.js';

const reasonOf = (body: string): unknown => (JSON.parse(body) as { error?: { details?: { reason?: unknown } } }).error?.details?.reason;
const id = { ref: 'id', type: 'int', role: 'pk' };
const staff = (ref: string) => ({ ref, type: 'text', maxLength: 36, nullable: true, rules: { staff: true } });
const personal = (ref: string, maxLength = 200) => ({ ref, type: 'text', maxLength, nullable: true, rules: { personal: true } });

/** People with their own notes, contracts the law keeps, and covers that name two accounts. */
function app(): Record<string, unknown> {
  const out = peopleApp();
  const tables = (out['requiredSchema'] as { tables: { ref: string; columns: Record<string, unknown>[] }[] }).tables;
  const employees = tables.find((table) => table.ref === 'employees')!;
  for (const column of employees.columns) if (column['ref'] === 'full_name' || column['ref'] === 'work_email') column['rules'] = { personal: true };
  tables.push(
    { ref: 'private_notes', belongs: [{ column: 'person_user_id', identity: true }], columns: [id, { ref: 'employee_id', type: 'fk', references: 'employees' }, staff('person_user_id'), personal('note'), { ref: 'hours', type: 'int', nullable: true }] } as never,
    { ref: 'contracts', belongs: [{ column: 'person_user_id', identity: true }], columns: [id, staff('person_user_id'), { ref: 'signed_on', type: 'date' }, personal('file', 120)] } as never,
    { ref: 'covers', belongs: [{ column: 'for_user_id', identity: true }, { column: 'cover_user_id', identity: true }], columns: [id, staff('for_user_id'), staff('cover_user_id'), personal('note')] } as never,
  );
  // A shop owner's way to answer their own customers: never a member of staff.
  (out['roles'] as unknown[]).push({ key: 'privacy-people', name: 'Customer requests', permissions: ['privacy:@:people'] });
  out['recordClasses'] = [
    { key: 'contracts', label: { 'en-US': 'Contracts' }, tables: ['contracts'], person: { contracts: 'person_user_id' }, keep: { n: 6, unit: 'years', from: ['signed_on'] }, then: 'delete', law: 'contract' },
  ];
  return out;
}

async function stand(dialect: Dialect, meta?: MetaDb): Promise<WholeServer> {
  const s = await wholeServer(dialect, app(), { ...(meta === undefined ? {} : { meta }), people: { hana: ['hr'], ann: ['employee'], bo: ['employee'], pia: ['privacy-people'] } });
  const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
  const ann = s.ids['ann']!;
  const bo = s.ids['bo']!;
  await s.rows(`INSERT INTO ${real('employees')} (id, user_id, full_name, work_email) VALUES (700, '${ann}', 'Ann Lee', 'ann@hr.test'), (701, '${bo}', 'Bo Park', 'bo@hr.test')`);
  await s.rows(`INSERT INTO ${real('private_notes')} (id, employee_id, person_user_id, note, hours) VALUES (1, 700, '${ann}', 'Ann private note', 7), (2, 701, '${bo}', 'Bo note', 3)`);
  await s.rows(`INSERT INTO ${real('contracts')} (id, person_user_id, signed_on, file) VALUES (1, '${ann}', '2025-01-01', 'ann-contract.pdf')`);
  await s.rows(`INSERT INTO ${real('covers')} (id, for_user_id, cover_user_id, note) VALUES (1, '${ann}', '${bo}', 'Ann away'), (2, '${bo}', '${ann}', 'Bo away')`);
  return s;
}

const real = (s: WholeServer, ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
const row = async (s: WholeServer, ref: string, key: number): Promise<Record<string, unknown>> => (await s.rows(`SELECT * FROM ${real(s, ref)} WHERE id = ${String(key)}`))[0]!;
const json = (value: unknown): unknown => (typeof value === 'string' ? JSON.parse(value) : value);

/** Ann's access ended by the owner, as HR would: the entry names her. */
async function suspend(s: WholeServer): Promise<void> {
  const res = await s.send('owner', 'PATCH', `/api/v1/users/${s.ids['ann']!}`, { status: 'suspended' });
  expect(res.statusCode, res.body).toBe(200);
}

/** Notices Bo was sent naming Ann (by her account, and one written before notices kept it), one naming Hana, and one of Ann's own. */
async function notices(s: WholeServer): Promise<Record<'byId' | 'legacy' | 'hana' | 'own', string>> {
  const repo = notificationsRepo(s.meta);
  const [ann, bo, hana] = [s.ids['ann']!, s.ids['bo']!, s.ids['hana']!];
  const byId = await repo.create({ userId: bo, kind: 'mention', actorLabel: 'Ann', actorId: ann, title: 'Ann mentioned you', body: "Annual plan: Ann's note" });
  const legacy = await repo.create({ userId: bo, kind: 'mention', actorLabel: 'Ann', title: 'Ann mentioned you', body: 'Contracts' });
  const other = await repo.create({ userId: bo, kind: 'mention', actorLabel: 'Hana', actorId: hana, title: 'Hana mentioned you', body: 'Ann is away' });
  const own = await repo.create({ userId: ann, kind: 'mention', actorLabel: 'Bo', actorId: bo, title: 'Bo mentioned you', body: null });
  return { byId: byId.id, legacy: legacy.id, hana: other.id, own: own.id };
}
const notice = (s: WholeServer, key: string) => s.meta.db.selectFrom('adminium_notifications').select(['actorLabel', 'actorId', 'title', 'body']).where('id', '=', key).executeTakeFirst();

const erase = (s: WholeServer, confirm: string, who = 'owner') => s.send(who, 'POST', '/api/v1/privacy/staff/erase', { userId: s.ids['ann']!, confirm });

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`erasing a person with a staff account [source ${dialect}]`, () => {
    let s: WholeServer;

    beforeAll(async () => {
      s = await stand(dialect);
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('the app is a valid manifest', () => {
      const result = validateManifest(app());
      expect(result.ok, result.ok ? '' : JSON.stringify(result.issues)).toBe(true);
    });

    it('finds staff by name for the privacy manager alone', async () => {
      const found = await s.get('owner', '/api/v1/privacy/staff?q=ann');
      expect(found.statusCode, found.body).toBe(200);
      expect((found.json() as { data: unknown[] }).data).toEqual([{ id: s.ids['ann'], name: 'Ann', signInName: null, email: 'ann@hr.test', status: 'active', erased: false }]);
      expect((await s.get('hana', '/api/v1/privacy/staff?q=ann')).statusCode).toBe(403);
      const people = await s.get('pia', '/api/v1/privacy/staff?q=ann');
      expect(said(people), people.body).toBe('403 STAFF_ADDRESS');
    });

    it('is refused, writing nothing, while she can still sign in', async () => {
      const res = await s.send('owner', 'POST', '/api/v1/privacy/staff/erase/preview', { userId: s.ids['ann']! });
      expect([said(res), reasonOf(res.body)]).toEqual(['409 CONFLICT', 'STILL_ACTIVE']);
      expect([said(await erase(s, 'ann@hr.test')), (await row(s, 'employees', 700))['full_name']]).toEqual(['409 CONFLICT', 'Ann Lee']);
      expect((await s.send('hana', 'POST', '/api/v1/privacy/staff/erase/preview', { userId: s.ids['ann']! })).statusCode).toBe(403);
      expect(said(await s.send('pia', 'POST', '/api/v1/privacy/staff/erase/preview', { userId: s.ids['ann']! }))).toBe('403 STAFF_ADDRESS');
      expect(said(await erase(s, 'ann@hr.test', 'pia'))).toBe('403 STAFF_ADDRESS');
    });

    it('is refused while a hold names her, and when the name shown is typed to confirm', async () => {
      await suspend(s);
      const hold = await holdsRepo(s.meta).place({ connectionId: s.connectionId, appKey: 'hr', personTable: s.t('employees'), personKey: '700', userId: s.ids['ann']!, reason: 'Tribunal', placedBy: s.ids['owner']! });
      const held = await s.send('owner', 'POST', '/api/v1/privacy/staff/erase/preview', { userId: s.ids['ann']! });
      expect([said(held), reasonOf(held.body)]).toEqual(['409 CONFLICT', 'RECORD_KEPT']);
      expect(reasonOf((await erase(s, 'ann@hr.test')).body)).toBe('RECORD_KEPT');
      await holdsRepo(s.meta).lift(hold.id, s.ids['owner']!);
      expect(reasonOf((await erase(s, 'Ann')).body)).toBe('confirm-mismatch');
      expect((await row(s, 'employees', 700))['full_name']).toBe('Ann Lee');
    });

    it('previews what goes and what the law keeps, and who she will read as', async () => {
      const res = await s.send('owner', 'POST', '/api/v1/privacy/staff/erase/preview', { userId: s.ids['ann']! });
      expect(res.statusCode, res.body).toBe(200);
      const preview = (res.json() as { data: { goes: { kind: string; table?: string; count: number }[]; stays: { kind: string; reason: string; table?: string; count: number }[]; pseudonym: string } }).data;
      expect(preview.pseudonym).toBe(staffPseudonym(TEST_SECRET, s.ids['ann']!));
      expect(preview.pseudonym).toMatch(/^Person [0-9A-F]{4}-[0-9A-F]{4}$/);
      const goes = Object.fromEntries(preview.goes.filter((one) => one.kind === 'people').map((one) => [one.table, one.count]));
      expect(goes).toEqual({ [s.t('employees')]: 1, [s.t('private_notes')]: 1, [s.t('covers')]: 1 });
      expect(preview.stays.filter((one) => one.kind === 'app-rows')).toEqual([expect.objectContaining({ reason: 'contract', table: s.t('contracts'), count: 1 })]);
    });

    it('downloads everything of hers by her account, the kept rows and who opened her records among it', async () => {
      const storage = createTestFileStore({ dataDir: s.dataDir, meta: s.meta });
      const keep = async (filename: string, key: number) => {
        const id = newId('file');
        const bytes = await storage.write({ id, kind: 'upload', filename, mime: 'image/png', bytes: `bytes of ${filename}` });
        await filesRepo(s.meta).create({ id, storageKey: bytes.storageKey, filename, mime: 'image/png', sizeBytes: bytes.sizeBytes, sha256: bytes.sha256, kind: 'upload', uploadedBy: s.ids['owner']!, attachedAt: Date.now(), entity: { connectionId: s.connectionId, table: s.t('employees'), pk: { id: key }, label: String(key) } } as never);
        return id;
      };
      const portrait = await keep('ann.png', 700);
      await keep('bo.png', 701);
      // Bo opened Ann's record.
      await readLogRepo(s.meta).record([{ actorId: s.ids['bo']!, actorLabel: 'Bo', connectionId: s.connectionId, tableRef: s.t('employees'), rowKey: '700', subjectKey: '700', door: 'record' }]);
      expect(said(await s.send('pia', 'POST', '/api/v1/privacy/staff/exports', { userId: s.ids['ann']! }))).toBe('403 STAFF_ADDRESS');
      const asked = await s.send('owner', 'POST', '/api/v1/privacy/staff/exports', { userId: s.ids['ann']! });
      expect(asked.statusCode, asked.body).toBe(202);
      const exportId = (asked.json() as { data: { id: string } }).data.id;
      await s.jobs();
      const file = await s.get('owner', `/api/v1/privacy/exports/${exportId}/download`);
      expect(file.statusCode, file.body).toBe(200);
      const files = Object.fromEntries(Object.entries(unzipSync(new Uint8Array(file.rawPayload))).map(([name, bytes]) => [name, strFromU8(bytes)]));
      expect(JSON.parse(files['account.json']!)).toEqual([expect.objectContaining({ id: s.ids['ann'], name: 'Ann', email: 'ann@hr.test', status: 'suspended' })]);
      expect(JSON.parse(files['staff-hr-employees.json']!)).toEqual([expect.objectContaining({ full_name: 'Ann Lee', work_email: 'ann@hr.test' })]);
      expect(JSON.parse(files['staff-hr-contracts.json']!)).toEqual([expect.objectContaining({ file: 'ann-contract.pdf' })]);
      // The picture on her own row, bytes and all, and not Bo's.
      expect(JSON.parse(files['files.json']!)).toEqual([expect.objectContaining({ filename: 'ann.png', file: `files/${portrait}-ann.png`, whyNot: null })]);
      expect(files[`files/${portrait}-ann.png`]).toBe('bytes of ann.png');
      expect(JSON.parse(files['opened-by.json']!)).toEqual([expect.objectContaining({ by: 'Bo', door: 'record', row: '700' })]);
      // Nobody else's row is in it.
      expect(Object.values(files).some((text) => text.includes('Bo Park') || text.includes('Bo note'))).toBe(false);
      expect(await s.meta.db.selectFrom('adminium_privacy_exports').select('id').where('id', '=', exportId).execute()).toHaveLength(1);
    });

    it('erases her rows in place, and leaves every key, number, kept row and other person', async () => {
      const ann = s.ids['ann']!;
      await readLogRepo(s.meta).record([{ actorId: ann, actorLabel: 'Ann', connectionId: s.connectionId, tableRef: s.t('employees'), rowKey: '701', subjectKey: null, door: 'record' }]);
      const told = await notices(s);
      const res = await erase(s, 'ANN@hr.test');
      expect(res.statusCode, res.body).toBe(200);
      const pseudonym = staffPseudonym(TEST_SECRET, ann);
      expect((res.json() as { data: { pseudonym: string } }).data.pseudonym).toBe(pseudonym);
      expect((res.json() as { data: { counts: Record<string, number> } }).data.counts['notices-naming']).toBe(2);

      // What Bo was told about her reads the pseudonym, as a word on its own ("Annual" is no name); Hana's notice is Hana's; Ann's own went with her.
      expect(await notice(s, told.byId)).toEqual({ actorLabel: pseudonym, actorId: ann, title: `${pseudonym} mentioned you`, body: `Annual plan: ${pseudonym}'s note` });
      expect(await notice(s, told.legacy)).toEqual({ actorLabel: pseudonym, actorId: ann, title: `${pseudonym} mentioned you`, body: 'Contracts' });
      expect(await notice(s, told.hana)).toEqual({ actorLabel: 'Hana', actorId: s.ids['hana'], title: 'Hana mentioned you', body: 'Ann is away' });
      expect(await notice(s, told.own)).toBeUndefined();

      expect(await row(s, 'employees', 700)).toMatchObject({ user_id: ann, full_name: null, work_email: null });
      expect(await row(s, 'employees', 701)).toMatchObject({ full_name: 'Bo Park', work_email: 'bo@hr.test' });
      expect(await row(s, 'private_notes', 1)).toMatchObject({ person_user_id: ann, note: null });
      expect(Number((await row(s, 'private_notes', 1))['hours'])).toBe(7);
      expect(await row(s, 'private_notes', 2)).toMatchObject({ note: 'Bo note' });
      // Kept by law, whole; her cover of Bo's leave is Bo's.
      expect(await row(s, 'contracts', 1)).toMatchObject({ person_user_id: ann, file: 'ann-contract.pdf' });
      expect(await row(s, 'covers', 1)).toMatchObject({ note: null, cover_user_id: s.ids['bo'] });
      expect(await row(s, 'covers', 2)).toMatchObject({ note: 'Bo away', cover_user_id: ann });

      // The account: kept, nobody's way in.
      const account = await s.meta.db.selectFrom('adminium_users').selectAll().where('id', '=', ann).executeTakeFirstOrThrow();
      expect(account).toMatchObject({ name: pseudonym, status: 'suspended', passwordHash: null, totpSecretEncrypted: null, recoveryCodes: null });
      expect(account.email).toMatch(/@erased\.invalid$/);
      expect((await s.meta.db.selectFrom('adminium_sessions').select('id').where('userId', '=', ann).execute()).length).toBe(0);
      expect((await s.meta.db.selectFrom('adminium_user_roles').select('roleId').where('userId', '=', ann).execute()).length).toBe(0);

      // Who she was: the pseudonym, in what she wrote and what names her account; nowhere her name or her address.
      const hers = await s.meta.db.selectFrom('adminium_audit_log').select(['actorLabel', 'ip', 'userAgent']).where('actorId', '=', ann).execute();
      expect(hers.length).toBeGreaterThan(0);
      expect(hers.every((one) => one.actorLabel === pseudonym && one.ip === null && one.userAgent === null)).toBe(true);
      const suspension = await s.meta.db.selectFrom('adminium_audit_log').select('changes').where('action', '=', 'user.suspend').executeTakeFirstOrThrow();
      expect((json(suspension.changes) as { before: { name: unknown } }).before.name).toBe(pseudonym);
      const all = await s.meta.db.selectFrom('adminium_audit_log').select(['changes', 'actorLabel']).execute();
      expect(all.filter((one) => JSON.stringify(json(one.changes) ?? '').includes('ann@hr.test') || one.actorLabel === 'Ann')).toEqual([]);
      expect((await readLogRepo(s.meta).list({ actorId: ann })).map((one) => one.actorLabel)).toEqual([pseudonym]);
      // Her download went with her.
      expect(await s.meta.db.selectFrom('adminium_privacy_exports').select('id').execute()).toHaveLength(0);
    });

    it('a second run changes nothing, and the account can never be made active again', async () => {
      const ann = s.ids['ann']!;
      const before = [await row(s, 'employees', 700), await row(s, 'private_notes', 1), await row(s, 'covers', 1)];
      const account = await s.meta.db.selectFrom('adminium_users').selectAll().where('id', '=', ann).executeTakeFirstOrThrow();
      const again = await erase(s, account.email);
      expect(again.statusCode, again.body).toBe(200);
      expect((again.json() as { data: { pseudonym: string } }).data.pseudonym).toBe(staffPseudonym(TEST_SECRET, ann));
      expect([await row(s, 'employees', 700), await row(s, 'private_notes', 1), await row(s, 'covers', 1)]).toEqual(before);
      const reactivate = await s.send('owner', 'PATCH', `/api/v1/users/${ann}`, { status: 'active' });
      expect([said(reactivate), reasonOf(reactivate.body)]).toEqual(['409 CONFLICT', 'ACCOUNT_ERASED']);
      const rename = await s.send('owner', 'PATCH', `/api/v1/users/${ann}`, { email: 'ann@hr.test' });
      expect(reasonOf(rename.body)).toBe('ACCOUNT_ERASED');
      const login = await s.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: account.email, password: 'whatever-it-was' } });
      expect(login.statusCode).toBe(401);
    });

    it('an erased address is never one a person may be given', async () => {
      const res = await s.send('owner', 'POST', '/api/v1/users', { email: 'someone@erased.invalid', name: 'Someone', roleIds: [] });
      expect(reasonOf(res.body)).toBe('ADDRESS_RESERVED');
    });
  });
}

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`erasing a person with a staff account (meta on ${engine.name})`, () => {
    let handle: MetaHandle;
    let s: WholeServer;

    beforeAll(async () => {
      handle = await engine.make();
      s = await stand('sqlite', handle.meta);
    }, 240_000);
    afterAll(async () => {
      await s?.close();
      await handle?.destroy();
    }, 60_000);

    it('writes the pseudonym into the logs and leaves the account with no way in', async () => {
      const ann = s.ids['ann']!;
      await userPrefsRepo(s.meta).set(ann, { theme: 'dark' });
      const told = await notices(s);
      // Hana bears her name too: a notice that names "Ann" without an account could be either's, and stays as it is.
      await s.meta.db.updateTable('adminium_users').set({ name: 'Ann' }).where('id', '=', s.ids['hana']!).execute();
      await readLogRepo(s.meta).record([{ actorId: ann, actorLabel: 'Ann', connectionId: s.connectionId, tableRef: s.t('employees'), rowKey: '701', subjectKey: null, door: 'record' }]);
      const link = await personLinksRepo(s.meta).open({ installId: (await s.meta.db.selectFrom('adminium_manifests').select('id').where('manifestKey', '=', 'hr').executeTakeFirstOrThrow()).id, tableRef: s.t('employees'), rowKey: '700', userId: ann, createdBy: s.ids['owner']! });
      expect(link.ok).toBe(true);
      // Her own leave feed, and somebody else's that stays.
      const feed = (who: string) => ({ connectionId: s.connectionId, appKey: 'hr', tableName: LEAVE_FEED_TABLE, rowKey: s.ids[who]! });
      await calendarFeedsRepo(s.meta).ensure(feed('ann'), Date.now());
      await calendarFeedsRepo(s.meta).ensure(feed('hana'), Date.now());
      await suspend(s);
      // Her download, kept under her account, written and then taken with her.
      const asked = await s.send('owner', 'POST', '/api/v1/privacy/staff/exports', { userId: ann });
      expect(asked.statusCode, asked.body).toBe(202);
      await s.jobs();
      const download = await s.meta.db.selectFrom('adminium_privacy_exports').select(['status', 'counts']).executeTakeFirstOrThrow();
      expect(download.status).toBe('ready');
      expect(json(download.counts)).toMatchObject({ account: 1, 'staff-hr-employees': 1 });
      const res = await erase(s, 'ann@hr.test');
      expect(res.statusCode, res.body).toBe(200);
      const pseudonym = staffPseudonym(TEST_SECRET, ann);
      expect(await s.meta.db.selectFrom('adminium_privacy_exports').select('id').execute()).toHaveLength(0);

      const account = (await usersRepo(s.meta).findById(ann))!;
      expect([account.name, account.status, account.email.endsWith('@erased.invalid')]).toEqual([pseudonym, 'suspended', true]);
      expect(await s.meta.db.selectFrom('adminium_users').select(['passwordHash', 'totpSecretEncrypted', 'recoveryCodes']).where('id', '=', ann).executeTakeFirstOrThrow()).toEqual({ passwordHash: null, totpSecretEncrypted: null, recoveryCodes: null });
      for (const table of ['adminium_sessions', 'adminium_user_prefs', 'adminium_person_links', 'adminium_user_roles', 'adminium_password_resets'] as const) {
        expect((await s.meta.db.selectFrom(table).select('userId').where('userId', '=', ann).execute()).length, table).toBe(0);
      }
      const hers = await s.meta.db.selectFrom('adminium_audit_log').select(['actorLabel', 'ip']).where('actorId', '=', ann).execute();
      expect(hers.length).toBeGreaterThan(0);
      expect(hers.every((one) => one.actorLabel === pseudonym && one.ip === null)).toBe(true);
      expect((await readLogRepo(s.meta).list({ actorId: ann })).map((one) => one.actorLabel)).toEqual([pseudonym]);
      const entry = await s.meta.db.selectFrom('adminium_audit_log').select('changes').where('action', '=', 'privacy.erase').executeTakeFirstOrThrow();
      expect(json(entry.changes)).toMatchObject({ after: { userId: ann, pseudonym } });
      expect(JSON.stringify(json(entry.changes))).not.toContain('ann@hr.test');
      expect([await calendarFeedsRepo(s.meta).nonceOf(feed('ann')), typeof (await calendarFeedsRepo(s.meta).nonceOf(feed('hana')))]).toEqual([null, 'string']);
      expect((await row(s, 'employees', 700))['full_name']).toBeNull();
      expect(await notice(s, told.byId)).toEqual({ actorLabel: pseudonym, actorId: ann, title: `${pseudonym} mentioned you`, body: `Annual plan: ${pseudonym}'s note` });
      expect(await notice(s, told.legacy)).toEqual({ actorLabel: 'Ann', actorId: null, title: 'Ann mentioned you', body: 'Contracts' });
      expect(await notice(s, told.hana)).toMatchObject({ actorLabel: 'Hana', title: 'Hana mentioned you' });
      expect(await notice(s, told.own)).toBeUndefined();
    }, 120_000);
  });
}
