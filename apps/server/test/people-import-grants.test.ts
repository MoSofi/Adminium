// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A FILE OF PEOPLE, BY WHO BRINGS IT IN: what each role may make and run, and
 * what a run does to the people already there.
 *
 *  - HR with every create writes the whole file; a role without the create of
 *    one part brings nobody in, whether or not the file fills it: every new
 *    person gets a row of every part.
 *  - A person held to their own rows runs a file as they reach the people:
 *    a key outside their reach is "taken", and a new person, nobody's until
 *    invited, is refused line by line, since they could not open it again.
 *  - The managers a file sets move the roles that follow them, for real
 *    accounts, and the whole install is brought in line once: a Manager held
 *    by hand and named by nobody is gone after the run.
 *  - When a person's manager changes, the day it changed is stamped, on a new
 *    person and on one already there.
 *  - A ring through people already there is refused before anything is
 *    written, over HTTP.
 *  - A person is written whole or not at all (a part the database refuses
 *    takes the person back), and a second run after a fix writes only the
 *    lines the first left out.
 *
 * On every SOURCE engine with a SQLite meta store (`LEGS`).
 */
import { rolesRepo } from '@adminium/meta';
import { validateManifest } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { peopleImportApp } from './people-door.fixture.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const base = '/api/v1/apps/hr/people/import';
type Line = { line: number; outcome: string; reason?: string; column?: string; lines?: number[]; waitingOn?: number; changesManager?: true };
type Preview = { counts: Record<string, number>; lines: Line[]; needsUpdate: number[] };
const reasonOf = (body: string): unknown => (JSON.parse(body) as { error?: { details?: { reason?: unknown } } }).error?.details?.reason;

/**
 * The import app, with the day a person's manager changed (Adminium's alone,
 * as the People app keeps it), a badge each employment row holds alone, and
 * an HR role that may not add terms.
 */
function app(): Record<string, unknown> {
  const out = peopleImportApp();
  const tables = (out['requiredSchema'] as { tables: { ref: string; columns: Record<string, unknown>[] }[] }).tables;
  tables
    .find((table) => table.ref === 'employees')!
    .columns.push({ ref: 'manager_since', type: 'date', nullable: true, rules: { stamp: { set: 'today', on: ['create', { columns: ['manager_id'] }], strict: true } } });
  tables.find((table) => table.ref === 'employment')!.columns.push({ ref: 'badge', type: 'text', maxLength: 16, nullable: true, unique: true });
  const roles = out['roles'] as { key: string; name: string; permissions: string[] }[];
  const hr = roles.find((role) => role.key === 'hr-import')!;
  roles.push({ ...hr, key: 'hr-import-no-terms', name: 'HR, bringing people in, no terms', permissions: hr.permissions.filter((one) => one !== 'table:@terms:create') });
  return out;
}

const STAFF = { 'staff number': 'employees.staff_ref' };

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`who brings a people file in [source ${dialect}]`, () => {
    let s: WholeServer;
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const slugs = async (who: string): Promise<string[]> => (await rolesRepo(s.meta).rolesForUser(s.ids[who]!)).map((role) => role.slug).sort();
    const count = async (ref: string, where = ''): Promise<number> => Number((await s.rows(`SELECT COUNT(*) AS n FROM ${real(ref)}${where === '' ? '' : ` WHERE ${where}`}`))[0]!['n']);
    const person = async (ref: string): Promise<Record<string, unknown> | undefined> => (await s.rows(`SELECT * FROM ${real('employees')} WHERE staff_ref = '${ref}'`))[0];
    const day = (value: unknown): string | null => {
      if (value === null || value === undefined) return null;
      if (value instanceof Date) return `${String(value.getFullYear())}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
      return String(value).slice(0, 10);
    };
    /** Today as any zone may have it: the stamp writes the venue's day. */
    const today = (): string[] => [-1, 0, 1].map((shift) => new Date(Date.now() + shift * 86_400_000).toISOString().slice(0, 10));

    async function made(who: string, csv: string, mapping: Record<string, string | null> = STAFF): Promise<string> {
      const up = await s.app.inject({ method: 'POST', url: '/api/v1/imports/upload?filename=people.csv', headers: { cookie: s.cookie[who]!, 'content-type': 'text/csv' }, payload: csv });
      expect(up.statusCode, up.body).toBe(201);
      const res = await s.send(who, 'POST', base, { fileId: (up.json() as { data: { fileId: string } }).data.fileId, mapping });
      expect(res.statusCode, res.body).toBe(201);
      return (res.json() as { id: string }).id;
    }
    const preview = async (who: string, id: string): Promise<Preview> => {
      const res = await s.get(who, `${base}/${id}/preview`);
      expect(res.statusCode, res.body).toBe(200);
      return res.json() as Preview;
    };
    async function run(who: string, id: string): Promise<{ status: string; stats: Record<string, number> }> {
      const res = await s.send(who, 'POST', `${base}/${id}/run`);
      expect(res.statusCode, res.body).toBe(202);
      await s.jobs();
      const row = await s.meta.db.selectFrom('adminium_imports').select(['status', 'stats']).where('id', '=', id).executeTakeFirstOrThrow();
      return { status: row.status, stats: (typeof row.stats === 'string' ? JSON.parse(row.stats) : row.stats) as Record<string, number> };
    }

    beforeAll(async () => {
      s = await wholeServer(dialect, app(), {
        people: { hana: ['hr-import'], nora: ['hr-import-no-terms'], olive: ['hr-import-own'], harry: ['hr-import-update'], ann: ['employee'], ben: ['employee'], max: ['employee'] },
      });
      const e = real('employees');
      // Old Hand; Ann and Ben with accounts; Cat, who reports to Ann; Pip, who reports to Old Hand.
      await s.rows(`INSERT INTO ${e} (id, full_name, staff_ref, work_email) VALUES (500, 'Old Hand', 'OLD', 'old@x.test')`);
      await s.rows(`INSERT INTO ${e} (id, full_name, staff_ref, user_id) VALUES (600, 'Ann', 'A600', '${s.ids['ann']!}'), (601, 'Ben', 'A601', '${s.ids['ben']!}')`);
      await s.rows(`INSERT INTO ${e} (id, full_name, staff_ref, manager_id, manager_user_id, manager_since) VALUES (602, 'Cat', 'A602', 600, '${s.ids['ann']!}', '2020-01-01'), (610, 'Pip', 'A610', 500, NULL, '2020-01-01')`);
      await s.rows(`INSERT INTO ${real('employment')} (employee_id, start_date, badge) VALUES (500, '2020-01-01', 'X1')`);
      await rolesRepo(s.meta).assignToUser(s.ids['ann']!, (await rolesRepo(s.meta).findBySlug('hr-manager'))!.id);
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('the app is a valid manifest', () => {
      const result = validateManifest(app());
      expect(result.ok, result.ok ? '' : JSON.stringify(result.issues)).toBe(true);
    });

    it('a role without the create of one part brings nobody in, whether or not the file fills it', async () => {
      const csv = ['staff number,start,hours', 'T1,2026-03-02,30', ''].join('\n');
      const withTerms = { ...STAFF, start: 'employment.start_date', hours: 'terms.hours' };
      for (const mapping of [withTerms, { ...STAFF, start: 'employment.start_date', hours: null }]) {
        const up = await s.app.inject({ method: 'POST', url: '/api/v1/imports/upload?filename=people.csv', headers: { cookie: s.cookie['nora']!, 'content-type': 'text/csv' }, payload: csv });
        const refused = await s.send('nora', 'POST', base, { fileId: (up.json() as { data: { fileId: string } }).data.fileId, mapping });
        // Every new person gets a row of every part, so the terms are written whether the file gives any or not.
        expect([said(refused), (refused.json() as { error: { details: { permission: string } } }).error.details.permission], refused.body).toEqual(['403 TABLE_FORBIDDEN', `table:${s.connectionId}:${s.t('terms')}:create`]);
      }
      expect(await person('T1')).toBeUndefined();

      // HR with every create writes the part, filled or empty.
      const all = await made('hana', ['staff number,start,hours', 'T2,2026-03-02,30', 'T3,2026-03-02,', ''].join('\n'), withTerms);
      expect(await run('hana', all)).toMatchObject({ status: 'succeeded', stats: { inserted: 2 } });
      for (const ref of ['T2', 'T3']) expect(await count('terms', `employee_id = ${String((await person(ref))!['id'])}`)).toBe(1);
    });

    it('a person held to their own rows runs a file as they reach the people, and brings in nobody they could not open again', async () => {
      const csv = ['staff number,manager,start', 'OLD,,', 'H1,,2026-03-02', 'H2,OLD,2026-03-02', 'H3,H1,2026-03-02', ''].join('\n');
      const id = await made('olive', csv, { ...STAFF, start: 'employment.start_date' });
      const seen = await preview('olive', id);
      // A new person is nobody's until invited: a writer held to their own rows could never open them again.
      expect(seen.lines.map((one) => [one.outcome, one.reason ?? null, one.waitingOn ?? null])).toEqual([
        ['refused', 'ALREADY_EXISTS', null],
        ['refused', 'NOBODYS_ROW', null],
        ['waiting', null, 1],
        ['refused', 'NOBODYS_ROW', null],
      ]);
      expect(seen.lines[1]).toMatchObject({ column: 'employees.user_id' });
      // The run judges as the preview did, and writes nobody.
      const employees = await count('employees');
      expect(await run('olive', id)).toMatchObject({ status: 'succeeded', stats: { inserted: 0, skipped: 4 } });
      expect(await count('employees')).toBe(employees);
      expect(await person('OLD')).toMatchObject({ full_name: 'Old Hand' });
    });

    it('managers set by a file move the roles that follow them, and the whole install is brought in line', async () => {
      // Max is given Manager by hand, and nobody reports to him.
      await rolesRepo(s.meta).assignToUser(s.ids['max']!, (await rolesRepo(s.meta).findBySlug('hr-manager'))!.id);
      expect(await slugs('ann')).toEqual(['hr-employee', 'hr-manager']);
      expect(await slugs('max')).toEqual(['hr-employee', 'hr-manager']);
      expect(await slugs('ben')).toEqual(['hr-employee']);
      // A new person under Ben, and Cat moved from Ann to Ben.
      const id = await made('harry', ['staff number,manager,start', 'M1,A601,2026-03-02', 'A602,A601,', ''].join('\n'), { ...STAFF, start: 'employment.start_date' });
      expect((await preview('harry', id)).lines.map((one) => [one.outcome, one.changesManager ?? false])).toEqual([
        ['new', false],
        ['here', true],
      ]);
      expect(await run('harry', id)).toMatchObject({ status: 'succeeded', stats: { inserted: 1, updated: 1 } });

      const m1 = (await person('M1'))!;
      const cat = (await person('A602'))!;
      expect([String(m1['manager_id']), m1['manager_user_id']]).toEqual(['601', s.ids['ben']]);
      expect([String(cat['manager_id']), cat['manager_user_id']]).toEqual(['601', s.ids['ben']]);
      // Ben manages now; Ann manages nobody; Max held it by hand and is named by nobody.
      expect(await slugs('ben')).toEqual(['hr-employee', 'hr-manager']);
      expect(await slugs('ann')).toEqual(['hr-employee']);
      expect(await slugs('max')).toEqual(['hr-employee']);
    });

    it('stamps the day a manager changed, on a new person and on one already there', async () => {
      const m1 = (await person('M1'))!;
      const cat = (await person('A602'))!;
      expect(today()).toContain(day(m1['manager_since']));
      expect(today()).toContain(day(cat['manager_since']));
      // A manager the line leaves as it is stamps nothing.
      const pip = (await person('A610'))!;
      expect(day(pip['manager_since'])).toBe('2020-01-01');
    });

    it('a ring through people already there is refused before anything is written', async () => {
      // Pip reports to Old Hand, so Old Hand under Pip is a ring.
      const id = await made('harry', ['staff number,manager', 'OLD,A610', ''].join('\n'));
      const seen = await preview('harry', id);
      expect(seen.lines[0]).toMatchObject({ outcome: 'refused', reason: 'MANAGER_LOOP' });
      expect(await run('harry', id)).toMatchObject({ status: 'succeeded', stats: { updated: 0, skipped: 1 } });
      expect((await person('OLD'))!['manager_id']).toBeNull();
      expect(String((await person('A610'))!['manager_id'])).toBe('500');
      // A ring of the file's own through somebody there: Pip under a new line, which is under Pip.
      const two = await made('harry', ['staff number,manager', 'R1,A610', 'A610,R1', ''].join('\n'));
      expect((await preview('harry', two)).lines.map((one) => one.reason)).toEqual(['MANAGER_LOOP', 'MANAGER_LOOP']);
      expect(await run('harry', two)).toMatchObject({ status: 'succeeded', stats: { inserted: 0, updated: 0 } });
      expect(await person('R1')).toBeUndefined();
      expect(String((await person('A610'))!['manager_id'])).toBe('500');
    });

    it('writes a person whole or not at all, and a second run writes only what the first left out', async () => {
      const mapping = { ...STAFF, start: 'employment.start_date', badge: 'employment.badge' };
      const csv = (badge: string) => ['staff number,start,badge', 'W1,2026-03-02,W-1', `W2,2026-03-02,${badge}`, ''].join('\n');
      const employees = await count('employees');
      const first = await made('hana', csv('X1'), mapping);
      const done = await run('hana', first);
      expect(done).toMatchObject({ status: 'succeeded', stats: { inserted: 1, skipped: 1 } });
      // Old Hand holds X1: W2's employment could not be written, so neither was W2.
      expect(await person('W2')).toBeUndefined();
      expect(await count('employees')).toBe(employees + 1);
      expect(await count('employment', `badge = 'X1'`)).toBe(1);
      const left = await s.get('hana', `/api/v1/imports/${first}/error-report`);
      expect(left.statusCode, left.body).toBe(200);
      expect(left.body).toContain('W2');

      const second = await made('hana', csv('W-2'), mapping);
      expect((await preview('hana', second)).counts).toMatchObject({ new: 1, here: 1 });
      expect(await run('hana', second)).toMatchObject({ status: 'succeeded', stats: { inserted: 1, alreadyHere: 1 } });
      expect(await count('employees', `staff_ref IN ('W1', 'W2')`)).toBe(2);
      expect(await count('employment', `badge IN ('W-1', 'W-2')`)).toBe(2);
    });

    it('may not map the stamp Adminium keeps', async () => {
      const up = await s.app.inject({ method: 'POST', url: '/api/v1/imports/upload?filename=people.csv', headers: { cookie: s.cookie['hana']!, 'content-type': 'text/csv' }, payload: 'staff number,since\nS1,2020-01-01\n' });
      const res = await s.send('hana', 'POST', base, { fileId: (up.json() as { data: { fileId: string } }).data.fileId, mapping: { ...STAFF, since: 'employees.manager_since' } });
      expect([said(res), reasonOf(res.body)]).toEqual(['422 VALIDATION_FAILED', expect.any(String)]);
    });
  });
}
