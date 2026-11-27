// SPDX-License-Identifier: AGPL-3.0-only
/**
 * SOMEBODY WITH LEAVE ON RECORD GETS AN ACCOUNT LATER, on SQLite, Postgres and
 * MySQL source databases, through the real door and the real sign-in. Redeeming
 * the invitation fills every kept leave row with who they are. A row naming
 * somebody else holds the link open, and the next sign-in finishes it.
 */
import { personLinksRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { refOf, type Doc } from '../../../packages/manifest/test/leave-fixture.js';
import { asking, leaveMailManifest, leaveWorld, PERSON, type LeaveWorld } from './leave-world.helpers.js';
import { LEGS } from './whole-server.helpers.js';

const KEPT = ['leave_requests', 'leave_days', 'leave_day_lots', 'leave_lots', 'leave_entries', 'leave_balances', 'request_events'];
const PASSWORD = 'Correct-Horse-Battery-9!';

/** The company, with its people door. */
function manifest(): Doc {
  const doc = leaveMailManifest();
  const required = doc['requiredSchema'] as { tables: Doc[] };
  required.tables = required.tables.map((table) => {
    if (table['ref'] !== 'employees') return table;
    const others = ((table['belongs'] as Doc[] | undefined) ?? []).filter((way) => way['column'] !== 'user_id');
    return {
      ...table,
      belongs: [...others, { column: 'user_id', identity: true }],
      columns: (table['columns'] as Doc[]).map((column) => (column['ref'] === 'user_id' ? { ...column, unique: true } : column)),
    };
  });
  doc['staffAccounts'] = {
    table: 'employees',
    identity: 'user_id',
    address: 'work_email',
    start: { table: refOf('employment'), via: 'employee_id', column: 'start_date' },
    zone: { via: 'location_id', table: refOf('locations'), column: 'time_zone' },
  };
  const roles = doc['roles'] as Doc[];
  const staff = roles.find((role) => role['key'] === 'staff')!;
  doc['roles'] = [
    ...roles.map((role) => (role['key'] === 'hr' ? { ...role, permissions: [...(role['permissions'] as string[]), 'people:@:manage'] } : role)),
    { key: 'employee', name: 'Employee', screensOnly: true, invitedByApp: 'from-start', permissions: (staff['permissions'] as string[]).filter((grant) => grant.endsWith(':read') || grant.startsWith('page:')) },
  ];
  return doc;
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`leave on record, an account later [${dialect}]`, () => {
    let w: LeaveWorld;
    let key: string;
    let calls = 0;
    const ip = (): string => {
      calls += 1;
      return `10.77.${String(dialect.length)}.${String(calls)}`;
    };
    const redeem = (token: string) => w.app.inject({ method: 'POST', url: '/api/v1/auth/password/reset', remoteAddress: ip(), payload: { token, newPassword: PASSWORD } });
    const signIn = (email: string) => w.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: ip(), payload: { email, password: PASSWORD } });
    const named = async (ref: string): Promise<(string | null)[]> => (await w.rows(`SELECT person_user_id AS who FROM ${w.real(ref)}`)).map((row) => (row['who'] === null ? null : String(row['who'])));

    /** Their rows as they stood before they had any account, and the address an invitation goes to. */
    async function noAccountYet(who: 'ann' | 'bob', email: string): Promise<void> {
      for (const ref of KEPT) await w.rows(`UPDATE ${w.real(ref)} SET person_user_id = NULL WHERE person_user_id = '${w.ids[who]!}'`);
      await w.rows(`UPDATE ${w.real('employees')} SET user_id = NULL, work_email = '${email}' WHERE id = ${String(PERSON[who])}`);
    }
    async function invite(person: number): Promise<{ userId: string; token: string }> {
      const res = await w.send('hana', 'POST', `/api/v1/apps/${key}/people/invite`, { rows: [{ row: String(person), deliver: 'slip' }] });
      expect(res.statusCode, res.body).toBe(200);
      const got = (res.json() as { results: { outcome: string; userId: string; slip: { token: string } }[] }).results[0]!;
      expect(got.outcome, res.body).toBe('invited');
      return { userId: got.userId, token: got.slip.token };
    }
    const identity = async (person: number): Promise<unknown> => (await w.rows(`SELECT user_id AS who FROM ${w.real('employees')} WHERE id = ${String(person)}`))[0]?.['who'] ?? null;

    beforeAll(async () => {
      const doc = manifest();
      key = String(doc['key']);
      w = await leaveWorld(dialect, doc);
      for (const [who, first] of [['ann', '2026-12-07'], ['bob', '2026-12-14']] as const) {
        const reply = await w.ask(who, asking({ employee_id: PERSON[who], first_day: first, last_day: first }));
        expect(reply.statusCode, reply.body).toBe(201);
      }
    }, 240_000);
    afterAll(async () => {
      await w?.close();
    });

    it('redeeming the invitation fills every kept row, and touches nobody else\'s', async () => {
      await noAccountYet('ann', 'ann.again@example.test');
      for (const ref of KEPT) expect(await named(ref), ref).toContain(null);
      const { userId, token } = await invite(PERSON.ann);
      expect((await redeem(token)).statusCode).toBe(200);
      expect(await identity(PERSON.ann)).toBe(userId);
      for (const ref of KEPT) {
        const who = await named(ref);
        expect(who, ref).toContain(userId);
        expect(who, ref).not.toContain(null);
        expect(who, ref).toContain(w.ids['bob']);
      }
      expect((await personLinksRepo(w.meta).liveForUser(userId))[0]?.linkedAt).not.toBeNull();
    });

    it('a kept row naming somebody else holds the link open, the sign-in still works, and the next one finishes it', async () => {
      await noAccountYet('bob', 'bob.again@example.test');
      const [day] = await w.rows(`SELECT id FROM ${w.real('leave_days')} WHERE employee_id = '${String(PERSON.bob)}' ORDER BY id`);
      await w.rows(`UPDATE ${w.real('leave_days')} SET person_user_id = '${w.ids['max']!}' WHERE id = ${String(day!['id'])}`);
      const { userId, token } = await invite(PERSON.bob);

      expect((await redeem(token)).statusCode).toBe(200);
      expect((await usersRepo(w.meta).findById(userId))!.status).toBe('active');
      expect((await personLinksRepo(w.meta).liveForUser(userId))[0]?.linkedAt).toBeNull();
      for (const ref of ['leave_requests', 'leave_lots', 'request_events']) expect(await named(ref), ref).not.toContain(userId);

      expect((await signIn('bob.again@example.test')).statusCode).toBe(200);
      expect((await personLinksRepo(w.meta).liveForUser(userId))[0]?.linkedAt).toBeNull();

      await w.rows(`UPDATE ${w.real('leave_days')} SET person_user_id = NULL WHERE id = ${String(day!['id'])}`);
      expect((await signIn('bob.again@example.test')).statusCode).toBe(200);
      expect((await personLinksRepo(w.meta).liveForUser(userId))[0]?.linkedAt).not.toBeNull();
      for (const ref of KEPT) expect(await named(ref), ref).toContain(userId);
      expect(await named('leave_days')).not.toContain(null);
    });
  });
}
