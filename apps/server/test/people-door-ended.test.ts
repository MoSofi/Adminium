// SPDX-License-Identifier: AGPL-3.0-only
/**
 * AFTER A PERSON'S ACCESS HAS ENDED (S38 c). Once the leaving run has set the
 * date (`setAccessEnd`) and `people.access-end` has been, the row no longer
 * names them, and the people door's access answer is `ended`, never `none`:
 * People offers Bring back, not Invite. It carries the last account's sign-in
 * name, so Bring back can fill it in for somebody with no mailbox. A row put
 * there before links existed reads the same. Bring back from `ended` works as
 * before. On every SOURCE engine (`LEGS`).
 */
import { jobsRepo, manifestsRepo, personLinksRepo, rolesRepo, signInKey, usersRepo, type User } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { PEOPLE_ACCESS_END_JOB } from '../src/people-accounts/end-access.js';
import { peopleDoorOf } from '../src/people-accounts/guard.js';
import { personTableOf, setAccessEnd } from '../src/people-accounts/service.js';
import { factsViewFor } from '../src/routes/pages/column-facts.js';
import { adminPasswordHash } from './auth-helpers.js';
import { peopleApp } from './people-door.fixture.js';
import { LEGS, wholeServer, type WholeServer } from './whole-server.helpers.js';

type Access = { row: string; state: string; signInName: string | null; linkLive: boolean; mayIssue: boolean; why?: string };
type Result = { row: string; outcome: string; reason?: string; userId?: string; slip?: { token: string } };

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`after a person's access has ended [source ${dialect}]`, () => {
    let s: WholeServer;
    let hash: string;
    let next = 700;
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);

    async function access(key: string): Promise<Access> {
      const res = await s.get('hana', `/api/v1/apps/hr/people/access?rows=${key}`);
      expect(res.statusCode, res.body).toBe(200);
      return (res.json() as { people: Access[] }).people[0]!;
    }
    async function invite(line: Record<string, unknown>): Promise<Result> {
      const res = await s.send('hana', 'POST', '/api/v1/apps/hr/people/invite', { rows: [line] });
      expect(res.statusCode, res.body).toBe(200);
      return (res.json() as { results: Result[] }).results[0]!;
    }
    /** An employee on a row of their own: linked as the door links them, or only named by the row (`linked: false`). */
    async function employee(email: string, linked: boolean): Promise<{ user: User; key: string }> {
      next += 1;
      const key = String(next);
      const user = await usersRepo(s.meta).create({ email, name: `Leaver ${key}`, passwordHash: hash });
      const role = (await rolesRepo(s.meta).findBySlug('hr-employee'))!;
      await rolesRepo(s.meta).assignToUser(user.id, role.id);
      const mailbox = email.endsWith('.test') ? `'${email}'` : 'NULL';
      await s.rows(`INSERT INTO ${real('employees')} (id, user_id, work_email) VALUES (${key}, '${user.id}', ${mailbox})`);
      if (linked) {
        const opened = await personLinksRepo(s.meta).open({ installId: role.manifestId!, tableRef: s.t('employees'), rowKey: key, userId: user.id });
        expect(opened.ok).toBe(true);
        if (opened.ok) await personLinksRepo(s.meta).markLinked(opened.link.id);
      }
      return { user, key };
    }
    /** What the leaving run does: the date from their last day, then the run. */
    async function leave(key: string): Promise<void> {
      const install = (await manifestsRepo(s.meta, { encrypt: (v) => v, decrypt: (v) => v }).list('app')).find((one) => one.row.manifestKey === 'hr')!;
      const door = peopleDoorOf(install)!;
      const deps = { meta: s.meta, manager: s.manager, viewFor: (id: string) => factsViewFor(s.meta, id) };
      const set = await setAccessEnd(deps, { door, person: (await personTableOf(deps, door))!, actorId: null, rowKey: key, lastDay: '2020-03-31' });
      expect(set.accessEndsAt).not.toBeNull();
      next += 1;
      await jobsRepo(s.meta).enqueue({ kind: PEOPLE_ACCESS_END_JOB, payload: {}, dedupeKey: `${PEOPLE_ACCESS_END_JOB}:ended${String(next)}`, maxAttempts: 1 });
      await s.jobs();
    }
    const holderOf = async (key: string): Promise<unknown> => (await s.rows(`SELECT user_id AS who FROM ${real('employees')} WHERE id = ${key}`))[0]?.['who'] ?? null;

    beforeAll(async () => {
      hash = await adminPasswordHash();
      s = await wholeServer(dialect, peopleApp(), { smtp: true, people: { hana: ['hr'] } });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('a leaver with no mailbox reads as ended, with their sign-in name, and Bring back takes it', async () => {
      const { user, key } = await employee(signInKey('olga.leaver'), true);
      expect(await access(key)).toMatchObject({ state: 'active', signInName: 'olga.leaver' });
      await leave(key);
      expect(await usersRepo(s.meta).findById(user.id)).toMatchObject({ status: 'suspended', accessEndsAt: null });
      expect(await holderOf(key)).toBeNull();
      expect(await access(key)).toEqual({ row: key, state: 'ended', signInName: 'olga.leaver', linkLive: false, linkExpiresAt: null, mayIssue: false, why: 'ACCESS_ENDED' });

      const back = await invite({ row: key, rehireOf: key, signInName: 'olga.leaver', deliver: 'slip' });
      expect(back).toMatchObject({ outcome: 'invited', userId: user.id });
      expect(back.slip?.token).toBeTruthy();
      expect(await access(key)).toMatchObject({ state: 'invited', signInName: 'olga.leaver', linkLive: true });
    });

    it('a leaver with an address reads as ended with no sign-in name, and comes back on a new row', async () => {
      const { user, key } = await employee(`pia${String(next)}@hr.test`, true);
      await leave(key);
      expect(await access(key)).toMatchObject({ state: 'ended', signInName: null, why: 'ACCESS_ENDED' });
      next += 1;
      const fresh = String(next);
      await s.rows(`INSERT INTO ${real('employees')} (id) VALUES (${fresh})`);
      expect(await access(fresh)).toMatchObject({ state: 'none', why: 'NO_ACCOUNT' });
      expect(await invite({ row: fresh, rehireOf: key, deliver: 'slip' })).toMatchObject({ outcome: 'invited', userId: user.id });
      expect(await holderOf(fresh)).toBeNull();
      // Back on another row: the row they left is not theirs to bring back again.
      expect(await access(key)).toMatchObject({ state: 'none', why: 'NO_ACCOUNT' });
    });

    it('a row that only named them, with no link behind it, reads as ended too', async () => {
      const { user, key } = await employee(signInKey(`ned.leaver${String(next)}`), false);
      expect(await personLinksRepo(s.meta).findForRow({ installId: (await rolesRepo(s.meta).findBySlug('hr-employee'))!.manifestId!, tableRef: s.t('employees'), rowKey: key })).toBeNull();
      await leave(key);
      expect(await holderOf(key)).toBeNull();
      expect(await personLinksRepo(s.meta).liveForUser(user.id)).toEqual([]);
      const answer = await access(key);
      expect(answer).toMatchObject({ state: 'ended', why: 'ACCESS_ENDED' });
      expect(answer.signInName).toMatch(/^ned\.leaver/);
      expect(await invite({ row: key, rehireOf: key, signInName: answer.signInName, deliver: 'slip' })).toMatchObject({ outcome: 'invited', userId: user.id });
    });

    it('a person merely stopped, with no end, still reads as suspended', async () => {
      const { key } = await employee(`sid${String(next)}@hr.test`, true);
      const res = await s.send('hana', 'POST', `/api/v1/apps/hr/people/${key}/suspend`);
      expect(res.statusCode, res.body).toBe(200);
      expect(await access(key)).toMatchObject({ state: 'suspended', why: 'SUSPENDED' });
    });
  });
}
