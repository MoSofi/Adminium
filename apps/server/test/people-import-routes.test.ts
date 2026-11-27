// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A FILE OF PEOPLE AT THE APP'S DOOR, OVER HTTP: made, previewed, refused,
 * and never run by the plain import routes.
 *
 * Twice: on every SOURCE engine with a SQLite meta store (`LEGS`), and on every
 * META engine with a SQLite source (`META_ENGINES`), since making an import
 * writes `adminium_imports` with the install it follows.
 *
 * `personImport` installs only once the whole run is built (`MANIFEST_WORDS_PLANNED`),
 * so the app is installed without it and the block is written onto the
 * installed manifest, as the install will write it.
 */
import { manifestsRepo, rolesRepo } from '@adminium/meta';
import { validateManifest } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { peopleImportApp, personImportBlock } from './people-door.fixture.js';
import { LEGS, said, wholeServer, type Dialect, type WholeServer } from './whole-server.helpers.js';

const base = '/api/v1/apps/hr/people/import';
type Line = { line: number; outcome: string; reason?: string; column?: string; lines?: number[]; waitingOn?: number; key?: string; row?: string; manager?: { line: number } | { row: string } };
type Preview = { total: number; counts: Record<string, number>; lines: Line[]; willCreate: Record<string, unknown[]>; needsUpdate: number[] };
const reasonOf = (body: string): unknown => (JSON.parse(body) as { error?: { details?: { reason?: unknown } } }).error?.details?.reason;

const FILE = [
  'staff number,email,name,manager,start,position,department',
  'E1,ann@x.test,Ann Lee,,2026-01-05,Chef,Kitchen',
  'E2,bo@x.test,Bo Park,E1,2026-01-05,Cook,Kitchen',
  'E3,cy@x.test,Cy Moss,Ann Lee,2026-01-05,,',
  'E4,di@x.test,Di,E99,2026-01-05,,',
  'E5,ed@x.test,Ed,fay@x.test,2026-01-05,,',
  'E6,fay@x.test,Fay,E5,2026-01-05,,',
  'E7,gus@x.test,Gus,E4,2026-01-05,,',
  'OLD,old@x.test,Old,,2026-01-05,,',
  'E9,jo@x.test,Jo,OLD,2026-01-05,,',
  'E10,kit@x.test,Kit,,someday,,',
  '',
].join('\n');
const MAPPING = { 'staff number': 'employees.staff_ref', email: 'employees.work_email', name: 'employees.full_name', start: 'employment.start_date', position: 'employees.position_id', department: 'positions.department_id' };

/** The app, its block written onto the install, one person already there, and the people who try. */
async function stand(dialect: Dialect, meta?: MetaHandle['meta']): Promise<WholeServer> {
  const s = await wholeServer(dialect, peopleImportApp(), { ...(meta === undefined ? {} : { meta }), people: { hana: ['hr-import'], olive: ['hr-import-own'], hal: ['hr'], eve: ['employee'] } });
  const manifests = manifestsRepo(s.meta, { encrypt: (value) => value, decrypt: (value) => value });
  const install = (await manifests.list('app')).find((one) => one.row.manifestKey === 'hr')!;
  await manifests.setVersion(install.row.id, { version: install.row.version, document: { ...(install.document as object), personImport: personImportBlock() } });
  const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
  await s.rows(`INSERT INTO ${real('employees')} (id, full_name, staff_ref, work_email) VALUES (500, 'Old Hand', 'OLD', 'old@x.test')`);
  return s;
}

async function upload(s: WholeServer, who: string, csv = FILE): Promise<string> {
  const res = await s.app.inject({ method: 'POST', url: '/api/v1/imports/upload?filename=people.csv', headers: { cookie: s.cookie[who]!, 'content-type': 'text/csv' }, payload: csv });
  expect(res.statusCode, res.body).toBe(201);
  return (res.json() as { data: { fileId: string } }).data.fileId;
}

async function made(s: WholeServer, who: string, mapping: Record<string, string | null> = MAPPING, csv = FILE): Promise<{ id: string; report: { total: number; counts: Record<string, number> } }> {
  const res = await s.send(who, 'POST', base, { fileId: await upload(s, who, csv), mapping });
  expect(res.statusCode, res.body).toBe(201);
  return res.json() as { id: string; report: { total: number; counts: Record<string, number> } };
}

const count = async (s: WholeServer, ref: string): Promise<number> => {
  const real = s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
  return Number((await s.rows(`SELECT COUNT(*) AS n FROM ${real}`))[0]!['n']);
};

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a people file at the door [source ${dialect}]`, () => {
    let s: WholeServer;

    beforeAll(async () => {
      s = await stand(dialect);
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('the fixture is a valid manifest with the block', () => {
      const result = validateManifest({ ...peopleImportApp(), personImport: personImportBlock() });
      expect(result.ok, result.ok ? '' : JSON.stringify(result.issues)).toBe(true);
    });

    it('reads the whole file, line by line, and writes no person', async () => {
      const before = await count(s, 'employees');
      const { id, report } = await made(s, 'hana');
      expect(report).toEqual({ total: 10, counts: { new: 3, here: 1, refused: 5, waiting: 1 } });
      const res = await s.get('hana', `${base}/${id}/preview`);
      expect(res.statusCode, res.body).toBe(200);
      const preview = res.json() as Preview;
      const by = (line: number) => preview.lines[line - 1]!;
      expect(by(1)).toMatchObject({ outcome: 'new', key: 'E1' });
      expect(by(2)).toMatchObject({ outcome: 'new', manager: { line: 1 } });
      expect(by(3)).toMatchObject({ outcome: 'refused', reason: 'MANAGER_IS_A_NAME' });
      expect(by(4)).toMatchObject({ outcome: 'refused', reason: 'MANAGER_NOT_FOUND' });
      expect(by(5)).toMatchObject({ outcome: 'refused', reason: 'MANAGER_LOOP', lines: [6] });
      expect(by(6)).toMatchObject({ outcome: 'refused', reason: 'MANAGER_LOOP', lines: [5] });
      expect(by(7)).toMatchObject({ outcome: 'waiting', waitingOn: 4 });
      expect(by(8)).toMatchObject({ outcome: 'here', row: '500' });
      expect(by(9)).toMatchObject({ outcome: 'new', manager: { row: '500' } });
      expect(by(10)).toMatchObject({ outcome: 'refused', reason: 'INVALID_CELL', column: 'employment.start_date' });
      // Every department and position the run would make, a department once however many positions join it.
      expect(preview.willCreate).toEqual({ positions: [{ name: 'Chef', within: 'Kitchen' }, { name: 'Cook', within: 'Kitchen' }], departments: [{ name: 'Kitchen' }] });
      expect(preview.needsUpdate).toEqual([]);
      expect([await count(s, 'employees'), await count(s, 'employment'), await count(s, 'positions')]).toEqual([before, 0, 0]);
      // Kept as the person table's import, with the install it follows, and the manager's column found by its header.
      const row = await s.meta.db.selectFrom('adminium_imports').selectAll().where('id', '=', id).executeTakeFirstOrThrow();
      expect(row).toMatchObject({ status: 'ready', tableName: s.t('employees') });
      expect(JSON.parse(String(row.options))).toMatchObject({ mode: 'insert', people: { installId: expect.any(String) } });
      expect(JSON.parse(String(row.mapping)).columns).toContainEqual({ from: 'manager', to: 'employees.manager_id' });
    });

    it('a key compared as the database compares it: an address in other letters is one person', async () => {
      const csv = ['staff number,email,manager', 'N1,New.One@x.test,', 'N2,n2@x.test,new.one@x.test', 'N3,OLD@X.TEST,', ''].join('\n');
      const { id } = await made(s, 'hana', { 'staff number': 'employees.staff_ref', email: 'employees.work_email' }, csv);
      const preview = (await s.get('hana', `${base}/${id}/preview`)).json() as Preview;
      // `work_email` keeps no case rule here, so whether OLD@X.TEST is old@x.test is the engine's call.
      expect(preview.lines[2]).toMatchObject({ outcome: dialect === 'mysql' ? 'here' : 'new' });
      expect(preview.lines[1]).toMatchObject({ outcome: dialect === 'mysql' ? 'new' : 'refused' });
    });

    it('never maps a line to which account a row is', async () => {
      const fileId = await upload(s, 'hana');
      for (const [to, why] of [['employees.user_id', 'ACCOUNT_COLUMN'], ['employees.manager_user_id', 'ACCOUNT_COLUMN'], ['employment.employee_id', 'FILLED_BY_IMPORT'], ['employees.id', 'FILLED_BY_IMPORT']] as const) {
        const res = await s.send('hana', 'POST', base, { fileId, mapping: { ...MAPPING, name: to } });
        expect([said(res), reasonOf(res.body)], to).toEqual(['422 VALIDATION_FAILED', why]);
      }
      const none = await s.send('hana', 'POST', base, { fileId, mapping: { name: 'employees.full_name' } });
      expect(reasonOf(none.body)).toBe('NO_KEY_COLUMN');
    });

    it('asks the grant, the read and create of each table a line writes', async () => {
      const fileId = await upload(s, 'hal');
      const noCreate = await s.send('hal', 'POST', base, { fileId, mapping: MAPPING });
      expect(said(noCreate), noCreate.body).toBe('403 TABLE_FORBIDDEN');
      const noGrant = await s.send('eve', 'POST', base, { fileId: await upload(s, 'eve'), mapping: MAPPING });
      expect([said(noGrant), reasonOf(noGrant.body)]).toEqual(['403 FORBIDDEN', 'NO_PEOPLE_ACCESS']);
      // Somebody else's upload is not a file to bring in.
      const theirs = await s.send('hana', 'POST', base, { fileId, mapping: MAPPING });
      expect(said(theirs)).toBe('403 FORBIDDEN');
    });

    it('a person held to their own rows is told a key outside them only as taken', async () => {
      const csv = ['staff number,manager', 'OLD,', 'Z1,OLD', ''].join('\n');
      const { id } = await made(s, 'olive', { 'staff number': 'employees.staff_ref' }, csv);
      const preview = (await s.get('olive', `${base}/${id}/preview`)).json() as Preview;
      expect(preview.lines[0]).toMatchObject({ outcome: 'refused', reason: 'ALREADY_EXISTS' });
      expect(preview.lines[0]!.row).toBeUndefined();
      expect(preview.lines[1]).toMatchObject({ outcome: 'waiting', waitingOn: 1 });
    });

    it('is its requester\'s alone, and the plain import routes never run or preview it', async () => {
      const { id } = await made(s, 'hana');
      expect(said(await s.get('owner', `${base}/${id}/preview`))).toBe('404 NOT_FOUND');
      const run = await s.send('hana', 'POST', `/api/v1/imports/${id}/run`);
      expect([said(run), reasonOf(run.body)]).toEqual(['409 CONFLICT', 'PEOPLE_IMPORT']);
      const plain = await s.get('hana', `/api/v1/imports/${id}/preview`);
      expect([said(plain), reasonOf(plain.body)]).toEqual(['409 CONFLICT', 'PEOPLE_IMPORT']);
      expect((await s.meta.db.selectFrom('adminium_jobs').select('id').where('kind', '=', 'import-run').execute()).length).toBe(0);
    });

    it('is judged again as the importer stands now', async () => {
      const { id } = await made(s, 'hana');
      const roles = rolesRepo(s.meta);
      const role = (await roles.findBySlug('hr-hr-import'))!;
      await roles.removeFromUser(s.ids['hana']!, role.id);
      const res = await s.get('hana', `${base}/${id}/preview`);
      expect(res.statusCode, res.body).toBe(403);
      await roles.assignToUser(s.ids['hana']!, role.id);
    });
  });
}

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`a people file at the door (meta on ${engine.name})`, () => {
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

    it('keeps the import with the install it follows, and previews it', async () => {
      const { id, report } = await made(s, 'hana');
      expect(report.counts).toEqual({ new: 3, here: 1, refused: 5, waiting: 1 });
      const row = await s.meta.db.selectFrom('adminium_imports').selectAll().where('id', '=', id).executeTakeFirstOrThrow();
      expect(row).toMatchObject({ status: 'ready', tableName: s.t('employees'), requestedBy: s.ids['hana'] });
      const install = (await manifestsRepo(s.meta, { encrypt: (value) => value, decrypt: (value) => value }).list('app')).find((one) => one.row.manifestKey === 'hr')!;
      const options = typeof row.options === 'string' ? JSON.parse(row.options) : row.options;
      expect(options).toEqual({ mode: 'insert', people: { installId: install.row.id } });
      const preview = (await s.get('hana', `${base}/${id}/preview`)).json() as Preview;
      expect(preview.counts).toEqual(report.counts);
      expect(preview.lines[7]).toMatchObject({ outcome: 'here', row: '500' });
      const run = await s.send('hana', 'POST', `/api/v1/imports/${id}/run`);
      expect(reasonOf(run.body)).toBe('PEOPLE_IMPORT');
      // The audit row of the making.
      const audit = await s.meta.db.selectFrom('adminium_audit_log').select(['action']).where('action', '=', 'people.import.create').execute();
      expect(audit.length).toBe(1);
    }, 120_000);
  });
}
