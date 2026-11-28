// SPDX-License-Identifier: AGPL-3.0-only
/**
 * EVERY PART OF A PERSON BROUGHT IN FROM A FILE, FILLED OR EMPTY: a
 * person whose line gives no private detail still gets their one row of
 * private details, as the desk's own create of a new person writes it, so
 * that once invited and signed in they fill it in themselves (they may change
 * their own row, never make one). A dated part still gets its one row, from
 * the person's first day. The preview says which parts each new person gets.
 *
 * The fixture has the real HR app's `employee_private` as a part: one row per
 * person (`employee_id` unique), named as theirs by a copy of their account,
 * `access: named`, every column optional and personal.
 *
 * On every SOURCE engine with a SQLite meta store (`LEGS`).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { peopleImportApp } from './people-door.fixture.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const base = '/api/v1/apps/hr/people/import';
type Part = { table: string; filled: boolean; from?: string };
type Preview = { counts: Record<string, number>; lines: { line: number; outcome: string; parts?: Part[] }[] };

const FILE = ['staff number,email,name,start,phone', 'P1,ivy@x.test,Ivy,2026-01-05,', 'P2,jon@x.test,Jon,2026-01-05,+44 7700 900111', ''].join('\n');
const MAPPING = { 'staff number': 'employees.staff_ref', email: 'employees.work_email', name: 'employees.full_name', start: 'employment.start_date', phone: 'employee_private.phone' };

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a person brought in with no private detail [source ${dialect}]`, () => {
    let s: WholeServer;
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const person = async (ref: string): Promise<Record<string, unknown>> => (await s.rows(`SELECT * FROM ${real('employees')} WHERE staff_ref = '${ref}'`))[0]!;
    const privateOf = async (employee: unknown): Promise<Record<string, unknown>[]> => s.rows(`SELECT * FROM ${real('employee_private')} WHERE employee_id = ${String(employee)}`);

    async function made(csv: string, mapping: Record<string, string | null>): Promise<string> {
      const up = await s.app.inject({ method: 'POST', url: '/api/v1/imports/upload?filename=people.csv', headers: { cookie: s.cookie['hana']!, 'content-type': 'text/csv' }, payload: csv });
      expect(up.statusCode, up.body).toBe(201);
      const res = await s.send('hana', 'POST', base, { fileId: (up.json() as { data: { fileId: string } }).data.fileId, mapping });
      expect(res.statusCode, res.body).toBe(201);
      return (res.json() as { id: string }).id;
    }
    async function run(id: string): Promise<void> {
      const res = await s.send('hana', 'POST', `${base}/${id}/run`);
      expect(res.statusCode, res.body).toBe(202);
      await s.jobs();
      expect((await s.meta.db.selectFrom('adminium_imports').select('status').where('id', '=', id).executeTakeFirstOrThrow()).status).toBe('succeeded');
    }

    beforeAll(async () => {
      s = await wholeServer(dialect, peopleImportApp(), { people: { hana: ['hr-import'] } });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('the preview says each new person gets every part, filled or empty', async () => {
      const id = await made(FILE, MAPPING);
      const res = await s.get('hana', `${base}/${id}/preview`);
      expect(res.statusCode, res.body).toBe(200);
      const preview = res.json() as Preview;
      expect(preview.counts).toMatchObject({ new: 2 });
      expect(preview.lines.map((line) => line.parts)).toEqual([
        [
          { table: 'employment', filled: true },
          { table: 'employee_private', filled: false },
          { table: 'terms', filled: false, from: '2026-01-05' },
        ],
        [
          { table: 'employment', filled: true },
          { table: 'employee_private', filled: true },
          { table: 'terms', filled: false, from: '2026-01-05' },
        ],
      ]);
    });

    it('writes the empty row for a line with no private cell, and for a file that maps none', async () => {
      await run(await made(FILE, MAPPING));
      const ivy = await person('P1');
      const jon = await person('P2');
      expect((await privateOf(ivy['id'])).map((row) => [row['phone'] ?? null, row['home_address'] ?? null, row['person_user_id'] ?? null])).toEqual([[null, null, null]]);
      expect((await privateOf(jon['id'])).map((row) => row['phone'])).toEqual(['+44 7700 900111']);
      // A file that maps no private column at all: the row is there all the same, and a dated part has its one row from the first day.
      await run(await made(['staff number,start', 'P3,2026-02-02', ''].join('\n'), { 'staff number': 'employees.staff_ref', start: 'employment.start_date' }));
      const p3 = await person('P3');
      expect(await privateOf(p3['id'])).toHaveLength(1);
      expect((await s.rows(`SELECT valid_from FROM ${real('terms')} WHERE employee_id = ${String(p3['id'])}`)).length).toBe(1);
    });

    it('that person, invited and signed in, fills in their own private row', async () => {
      const ivy = await person('P1');
      const [row] = await privateOf(ivy['id']);
      // Invited by slip: nothing is mailed, and the slip opens the account.
      const invited = await s.send('hana', 'POST', '/api/v1/apps/hr/people/invite', { rows: [{ row: String(ivy['id']), deliver: 'slip' }] });
      expect(invited.statusCode, invited.body).toBe(200);
      const got = (invited.json() as { results: { outcome: string; userId?: string; slip?: { token: string } }[] }).results[0]!;
      expect(got.outcome, invited.body).toBe('invited');
      const password = `${ADMIN_PASSWORD}-ivy`;
      const redeemed = await s.app.inject({ method: 'POST', url: '/api/v1/auth/password/reset', remoteAddress: `10.34.${String(dialect.length)}.1`, payload: { token: got.slip!.token, newPassword: password } });
      expect(redeemed.statusCode, redeemed.body).toBe(200);
      const login = await s.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: `10.34.${String(dialect.length)}.2`, payload: { email: 'ivy@x.test', password } });
      expect(login.statusCode, login.body).toBe(200);
      s.cookie['ivy'] = sessionCookie(login.headers['set-cookie']);

      // Their row is theirs now: the copy of their account followed the link.
      expect(String((await person('P1'))['user_id'])).toBe(got.userId);
      expect(String((await privateOf(ivy['id']))[0]!['person_user_id'])).toBe(got.userId);
      const changed = await s.change('ivy', 'employee_private', row!['id'], { phone: '+44 7700 900222', home_address: '1 Lane End' });
      expect(said(changed), changed.body).toBe('ok');
      expect((await privateOf(ivy['id'])).map((one) => [one['phone'], one['home_address']])).toEqual([['+44 7700 900222', '1 Lane End']]);
      // …and only their own: Jon's row, and a row of their own they would make, are not theirs to write.
      const jon = (await privateOf((await person('P2'))['id']))[0]!;
      expect(said(await s.change('ivy', 'employee_private', jon['id'], { phone: '0' }))).not.toBe('ok');
      expect(said(await s.make('ivy', 'employee_private', { employee_id: ivy['id'], phone: '0' }))).toMatch(/^403 /);
      expect((await privateOf((await person('P2'))['id']))[0]!['phone']).toBe('+44 7700 900111');
    });
  });
}
