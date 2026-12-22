// SPDX-License-Identifier: MIT
/**
 * A FILE OF PEOPLE WRITTEN, OVER HTTP AND THE JOB: each new person as one
 * write with every part, filled or empty, managers first; departments and
 * positions found or made; a dated part started on the file's date or the
 * person's first day;
 * nothing that says which account a row is; the manager of somebody already
 * there changed only with the update of their row; every line left out in the
 * error report; and a second run makes nobody twice. The app installs with its
 * `personImport` block.
 *
 * Twice: on every SOURCE engine with a SQLite meta store (`LEGS`), and on every
 * META engine with a SQLite source (`META_ENGINES`), since the run writes the
 * import's state, its job and its audit rows.
 */
import { rolesRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { parseCsv } from '../src/data-io/csv.js';
import { peopleImportApp } from './people-door.fixture.js';
import { LEGS, said, wholeServer, type Dialect, type WholeServer } from './whole-server.helpers.js';

const base = '/api/v1/apps/hr/people/import';
type Line = { line: number; outcome: string; reason?: string; column?: string; lines?: number[]; waitingOn?: number; changesManager?: true };
type Preview = { counts: Record<string, number>; lines: Line[]; willCreate: Record<string, unknown[]>; needsUpdate: number[] };

const FILE = [
  'staff number,email,name,manager,start,position,department,terms from,hours',
  'B1,bea@x.test,Bea,,2026-01-05,Chef,Kitchen,,37',
  'B2,two@x.test,Two,B1,2026-02-02,Cook,Kitchen,2026-03-01,20',
  'B3,three@x.test,Three,B2,2026-02-02,Chef,,,',
  'B4,four@x.test,Four,OLD,2026-02-02,,,,',
  'B5,five@x.test,Five,E99,2026-02-02,,,,',
  'B6,six@x.test,Six,B5,2026-02-02,,,,',
  'OLD,old@x.test,Old,,,,,,',
  '',
].join('\n');
const MAPPING = {
  'staff number': 'employees.staff_ref',
  email: 'employees.work_email',
  name: 'employees.full_name',
  start: 'employment.start_date',
  position: 'employees.position_id',
  department: 'positions.department_id',
  'terms from': 'terms.valid_from',
  hours: 'terms.hours',
};

async function stand(dialect: Dialect, meta?: MetaHandle['meta']): Promise<WholeServer> {
  const s = await wholeServer(dialect, peopleImportApp(), { ...(meta === undefined ? {} : { meta }), people: { hana: ['hr-import'], harry: ['hr-import-update'] } });
  await s.rows(`INSERT INTO ${real(s, 'employees')} (id, full_name, staff_ref, work_email) VALUES (500, 'Old Hand', 'OLD', 'old@x.test')`);
  return s;
}

const real = (s: WholeServer, ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);

/** A day as the engine hands it back: a date string, or a local midnight. */
const day = (value: unknown): string | null => {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return `${String(value.getFullYear())}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
  return String(value).slice(0, 10);
};

async function made(s: WholeServer, who: string, csv = FILE, mapping: Record<string, string | null> = MAPPING): Promise<string> {
  const up = await s.app.inject({ method: 'POST', url: '/api/v1/imports/upload?filename=people.csv', headers: { cookie: s.cookie[who]!, 'content-type': 'text/csv' }, payload: csv });
  expect(up.statusCode, up.body).toBe(201);
  const res = await s.send(who, 'POST', base, { fileId: (up.json() as { data: { fileId: string } }).data.fileId, mapping });
  expect(res.statusCode, res.body).toBe(201);
  return (res.json() as { id: string }).id;
}

const preview = async (s: WholeServer, who: string, id: string): Promise<Preview> => {
  const res = await s.get(who, `${base}/${id}/preview`);
  expect(res.statusCode, res.body).toBe(200);
  return res.json() as Preview;
};

async function run(s: WholeServer, who: string, id: string): Promise<void> {
  const res = await s.send(who, 'POST', `${base}/${id}/run`);
  expect(res.statusCode, res.body).toBe(202);
  await s.jobs();
}

/** The error report's lines: line, outcome, reason. */
async function report(s: WholeServer, who: string, id: string): Promise<string[][]> {
  const res = await s.get(who, `/api/v1/imports/${id}/error-report`);
  expect(res.statusCode, res.body).toBe(200);
  return parseCsv(res.body.replace(/^\uFEFF/, '')).slice(1).filter((line) => line.length > 1).map((line) => line.slice(0, 3));
}

const importRow = (s: WholeServer, id: string) => s.meta.db.selectFrom('adminium_imports').selectAll().where('id', '=', id).executeTakeFirstOrThrow();
const json = (value: unknown): unknown => (typeof value === 'string' ? JSON.parse(value) : value);

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a people file written [source ${dialect}]`, () => {
    let s: WholeServer;
    const people = async () => {
      const rows = await s.rows(`SELECT e.id, e.staff_ref, e.manager_id, e.user_id, p.name AS position, d.name AS department FROM ${real(s, 'employees')} e LEFT JOIN ${real(s, 'positions')} p ON p.id = e.position_id LEFT JOIN ${real(s, 'departments')} d ON d.id = p.department_id ORDER BY e.staff_ref`);
      return new Map(rows.map((row) => [String(row['staff_ref']), row]));
    };

    beforeAll(async () => {
      s = await stand(dialect);
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('writes each new person whole, managers first, with what they need made once', async () => {
      const id = await made(s, 'hana');
      const before = await preview(s, 'hana', id);
      expect(before.counts).toEqual({ new: 4, here: 1, refused: 1, waiting: 1 });
      expect(before.willCreate).toEqual({ positions: [{ name: 'Chef', within: 'Kitchen' }, { name: 'Cook', within: 'Kitchen' }], departments: [{ name: 'Kitchen' }] });
      await run(s, 'hana', id);

      const row = await importRow(s, id);
      expect(row.status).toBe('succeeded');
      expect(json(row.stats)).toEqual({ total: 7, inserted: 4, updated: 0, skipped: 3, alreadyHere: 1 });
      const all = await people();
      expect([...all.keys()]).toEqual(['B1', 'B2', 'B3', 'B4', 'OLD']);
      const idOf = (ref: string): string => String(all.get(ref)!['id']);
      expect(all.get('B1')).toMatchObject({ position: 'Chef', department: 'Kitchen' });
      expect(all.get('B1')!['manager_id']).toBeNull();
      // A manager named by line is the row that line made; one already there is that row.
      expect(String(all.get('B2')!['manager_id'])).toBe(idOf('B1'));
      expect(String(all.get('B3')!['manager_id'])).toBe(idOf('B2'));
      expect(String(all.get('B4')!['manager_id'])).toBe('500');
      expect(all.get('B3')).toMatchObject({ position: 'Chef', department: 'Kitchen' });
      expect(Number((await s.rows(`SELECT COUNT(*) AS n FROM ${real(s, 'departments')}`))[0]!['n'])).toBe(1);
      expect(Number((await s.rows(`SELECT COUNT(*) AS n FROM ${real(s, 'positions')}`))[0]!['n'])).toBe(2);

      // Each person's parts, filled or empty, as the desk's create of a new person writes them: an employment row each,
      // a row of private details each (no line gives one), and terms each, dated by the file or the first day.
      const employment = await s.rows(`SELECT employee_id, start_date FROM ${real(s, 'employment')} ORDER BY employee_id`);
      expect(employment.map((one) => [String(one['employee_id']), day(one['start_date'])])).toEqual([
        [idOf('B1'), '2026-01-05'],
        [idOf('B2'), '2026-02-02'],
        [idOf('B3'), '2026-02-02'],
        [idOf('B4'), '2026-02-02'],
      ]);
      const terms = await s.rows(`SELECT employee_id, valid_from, hours, person_user_id FROM ${real(s, 'terms')} ORDER BY employee_id`);
      expect(terms.map((one) => [String(one['employee_id']), day(one['valid_from']), one['hours'] === null ? null : Number(one['hours'])])).toEqual([
        [idOf('B1'), '2026-01-05', 37],
        [idOf('B2'), '2026-03-01', 20],
        [idOf('B3'), '2026-02-02', null],
        [idOf('B4'), '2026-02-02', null],
      ]);
      const own = await s.rows(`SELECT employee_id, phone, home_address, person_user_id FROM ${real(s, 'employee_private')} ORDER BY employee_id`);
      expect(own.map((one) => [String(one['employee_id']), one['phone'] ?? null, one['home_address'] ?? null, one['person_user_id'] ?? null])).toEqual(
        ['B1', 'B2', 'B3', 'B4'].map((ref) => [idOf(ref), null, null, null]),
      );
      // Which account a row is: never written, on the person or a part.
      expect([...all.values()].map((one) => one['user_id'] ?? null)).toEqual([null, null, null, null, null]);
      expect(terms.map((one) => one['person_user_id'] ?? null)).toEqual([null, null, null, null]);
      const audit = await s.meta.db.selectFrom('adminium_audit_log').select(['action', 'changes']).where('action', 'in', ['people.import.run', 'people.import.written']).execute();
      expect(audit.map((one) => one.action).sort()).toEqual(['people.import.run', 'people.import.written']);      // Every line left out, and why, for its requester to download.
      expect(await report(s, 'hana', id)).toEqual([
        ['5', 'refused', 'MANAGER_NOT_FOUND'],
        ['6', 'waiting', 'WAITING'],
      ]);
    });

    it('a second run of the same file makes nobody twice', async () => {
      const id = await made(s, 'hana');
      expect((await preview(s, 'hana', id)).counts).toEqual({ new: 0, here: 5, refused: 1, waiting: 1 });
      await run(s, 'hana', id);
      expect(json((await importRow(s, id)).stats)).toMatchObject({ inserted: 0, alreadyHere: 5 });
      expect((await people()).size).toBe(5);
      expect(Number((await s.rows(`SELECT COUNT(*) AS n FROM ${real(s, 'positions')}`))[0]!['n'])).toBe(2);
    });

    it('a position keeps its department, and one new position given two is made by neither line', async () => {
      const csv = ['staff number,position,department,start', 'C1,Chef,Floor,2026-01-05', 'C2,Porter,Bar,2026-01-05', 'C3,Porter,Floor,2026-01-05', 'C4,Chef,Kitchen,2026-01-05', ''].join('\n');
      const id = await made(s, 'hana', csv, { 'staff number': 'employees.staff_ref', position: 'employees.position_id', department: 'positions.department_id', start: 'employment.start_date' });
      const seen = await preview(s, 'hana', id);
      expect(seen.lines[0]).toMatchObject({ outcome: 'refused', reason: 'WITHIN_DIFFERS', column: 'positions.department_id' });
      expect(seen.lines[1]).toMatchObject({ outcome: 'refused', reason: 'WITHIN_DISAGREES', lines: [3] });
      expect(seen.lines[2]).toMatchObject({ outcome: 'refused', reason: 'WITHIN_DISAGREES', lines: [2] });
      expect(seen.lines[3]).toMatchObject({ outcome: 'new' });
      expect(seen.willCreate).toEqual({ positions: [], departments: [] });
      await run(s, 'hana', id);
      const names = (await s.rows(`SELECT name FROM ${real(s, 'departments')} ORDER BY name`)).map((one) => one['name']);
      expect(names).toEqual(['Kitchen']);
      expect((await people()).has('C4')).toBe(true);
      expect((await people()).has('C2')).toBe(false);
    });

    it('changing the manager of somebody already there is asked of the update of their row, and said in the preview', async () => {
      const csv = ['staff number,manager', 'OLD,B1', ''].join('\n');
      const mapping = { 'staff number': 'employees.staff_ref' };
      const without = await preview(s, 'hana', await made(s, 'hana', csv, mapping));
      expect(without.lines[0]).toMatchObject({ outcome: 'refused', reason: 'MANAGER_NEEDS_UPDATE' });
      expect(without.needsUpdate).toEqual([1]);
      const theirs = await made(s, 'harry', csv, mapping);
      const withIt = await preview(s, 'harry', theirs);
      expect(withIt.lines[0]).toMatchObject({ outcome: 'here', changesManager: true });
      expect(withIt.needsUpdate).toEqual([1]);
      const b1 = String((await people()).get('B1')!['id']);

      // Run without the update: the person stays as they are, and the report says why.
      const refused = await made(s, 'hana', csv, mapping);
      await run(s, 'hana', refused);
      expect((await people()).get('OLD')!['manager_id']).toBeNull();
      expect(await report(s, 'hana', refused)).toEqual([['1', 'refused', 'MANAGER_NEEDS_UPDATE']]);

      // With it: an update of that row.
      await run(s, 'harry', theirs);
      expect(String((await people()).get('OLD')!['manager_id'])).toBe(b1);
      expect(json((await importRow(s, theirs)).stats)).toEqual({ total: 1, inserted: 0, updated: 1, skipped: 0, alreadyHere: 0 });
      expect((await importRow(s, theirs)).errorReportFileId).toBeNull();
    });

    it('says in the report why the write of a line was refused', async () => {
      // Refused by the write alone: the file's checks know nothing of it.
      await s.rows(`CREATE UNIQUE INDEX one_of_a_name ON ${real(s, 'employees')} (full_name)`);
      const csv = ['staff number,name,start', 'D1,Old Hand,2026-04-01', ''].join('\n');
      const id = await made(s, 'hana', csv, { 'staff number': 'employees.staff_ref', name: 'employees.full_name', start: 'employment.start_date' });
      await run(s, 'hana', id);
      expect((await people()).has('D1')).toBe(false);
      expect(await report(s, 'hana', id)).toEqual([['1', 'refused', 'WRITE_REFUSED']]);
      const { body } = await s.get('hana', `/api/v1/imports/${id}/error-report`);
      expect(body).toMatch(/unique|duplicate|already/i);
    });

    it('never runs a file mapped to which account a row is', async () => {
      const up = await s.app.inject({ method: 'POST', url: '/api/v1/imports/upload?filename=people.csv', headers: { cookie: s.cookie['hana']!, 'content-type': 'text/csv' }, payload: FILE });
      const res = await s.send('hana', 'POST', base, { fileId: (up.json() as { data: { fileId: string } }).data.fileId, mapping: { ...MAPPING, hours: 'terms.person_user_id' } });
      expect(said(res)).toBe('422 VALIDATION_FAILED');
    });

    it('runs as the importer stands when it runs: a role taken away writes nobody', async () => {
      const csv = ['staff number,start', 'Z9,2026-04-01', ''].join('\n');
      const id = await made(s, 'hana', csv, { 'staff number': 'employees.staff_ref', start: 'employment.start_date' });
      expect((await s.send('hana', 'POST', `${base}/${id}/run`)).statusCode).toBe(202);
      const roles = rolesRepo(s.meta);
      const role = (await roles.findBySlug('hr-hr-import'))!;
      await roles.removeFromUser(s.ids['hana']!, role.id);
      await s.jobs();
      expect((await importRow(s, id)).status).toBe('failed');
      expect((await people()).has('Z9')).toBe(false);
      // …and the door refuses to queue it at all.
      const again = await made(s, 'harry', csv, { 'staff number': 'employees.staff_ref', start: 'employment.start_date' });
      await roles.removeFromUser(s.ids['harry']!, (await roles.findBySlug('hr-hr-import-update'))!.id);
      expect((await s.send('harry', 'POST', `${base}/${again}/run`)).statusCode).toBe(403);
      expect((await importRow(s, again)).status).toBe('ready');
      await roles.assignToUser(s.ids['hana']!, role.id);
    });
  });
}

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`a people file written (meta on ${engine.name})`, () => {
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

    it('keeps the run\'s state, its job and its audit rows', async () => {
      const id = await made(s, 'hana');
      await run(s, 'hana', id);
      const row = await importRow(s, id);
      expect(row.status).toBe('succeeded');
      expect(json(row.stats)).toEqual({ total: 7, inserted: 4, updated: 0, skipped: 3, alreadyHere: 1 });
      expect(row.startedAt).not.toBeNull();
      const jobs = await s.meta.db.selectFrom('adminium_jobs').select(['status', 'payload']).where('kind', '=', 'people-import-run').execute();
      expect(jobs.map((one) => [one.status, (json(one.payload) as { importId: string }).importId])).toEqual([['succeeded', id]]);
      const audit = await s.meta.db.selectFrom('adminium_audit_log').select(['action', 'changes']).where('action', '=', 'people.import.written').execute();
      expect(audit.length).toBe(1);
      expect(json(audit[0]!.changes)).toMatchObject({ after: { importId: id, written: 4, made: { positions: 2, departments: 1 } } });
      expect(Number((await s.rows(`SELECT COUNT(*) AS n FROM ${real(s, 'employees')}`))[0]!['n'])).toBe(5);
    }, 120_000);
  });
}
