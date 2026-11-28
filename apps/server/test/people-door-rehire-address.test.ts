// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A REHIRE BRINGS THE LEAVER'S ADDRESS WITH THEM. In an app that holds each
 * work address once, HR adds the returner's new row with no address and names
 * the row they left: the rehire moves the address from the old row to the new
 * one in the same transaction as the account's reset, so HR never empties the
 * old row first. A rehire that is refused moves nothing. On every SOURCE
 * engine (`LEGS`).
 */
import { auditRepo, jobsRepo, personLinksRepo, rolesRepo, usersRepo, type User } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { PEOPLE_ACCESS_END_JOB } from '../src/people-accounts/end-access.js';
import { adminPasswordHash } from './auth-helpers.js';
import { peopleApp } from './people-door.fixture.js';
import { LEGS, wholeServer, type WholeServer } from './whole-server.helpers.js';

type Result = { row: string; outcome: string; reason?: string; userId?: string; slip?: { token: string } };

/** The people app, with each work address held once. */
function app(): Record<string, unknown> {
  const out = peopleApp();
  const tables = (out['requiredSchema'] as { tables: { ref: string; columns: Record<string, unknown>[] }[] }).tables;
  tables.find((table) => table.ref === 'employees')!.columns.find((column) => column['ref'] === 'work_email')!['unique'] = true;
  return out;
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a rehire moves the leaver's address [source ${dialect}]`, () => {
    let s: WholeServer;
    let hash: string;
    let next = 700;
    let ended = 0;
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const rowOf = async (key: string) => (await s.rows(`SELECT user_id, work_email FROM ${real('employees')} WHERE id = ${key}`))[0]!;
    const invite = async (line: Record<string, unknown>): Promise<Result> => {
      const res = await s.send('hana', 'POST', '/api/v1/apps/hr/people/invite', { rows: [line] });
      expect(res.statusCode, res.body).toBe(200);
      return (res.json() as { results: Result[] }).results[0]!;
    };
    const blankRow = async (): Promise<string> => {
      next += 1;
      await s.rows(`INSERT INTO ${real('employees')} (id) VALUES (${String(next)})`);
      return String(next);
    };

    /** A leaver, as the leaving run leaves them: stopped, off their row, which keeps their address. */
    async function leaver(): Promise<{ user: User; key: string }> {
      next += 1;
      const key = String(next);
      const user = await usersRepo(s.meta).create({ email: `l${key}@example.test`, name: `L ${key}`, passwordHash: hash });
      await rolesRepo(s.meta).assignToUser(user.id, (await rolesRepo(s.meta).findBySlug('hr-employee'))!.id);
      await s.rows(`INSERT INTO ${real('employees')} (id, user_id, work_email) VALUES (${key}, '${user.id}', '${user.email}')`);
      const installId = (await rolesRepo(s.meta).findBySlug('hr-employee'))!.manifestId!;
      const opened = await personLinksRepo(s.meta).open({ installId, tableRef: s.t('employees'), rowKey: key, userId: user.id });
      expect(opened.ok).toBe(true);
      if (opened.ok) await personLinksRepo(s.meta).markLinked(opened.link.id);
      await usersRepo(s.meta).setAccessEnd(user.id, Date.now() - 1);
      ended += 1;
      await jobsRepo(s.meta).enqueue({ kind: PEOPLE_ACCESS_END_JOB, payload: {}, dedupeKey: `${PEOPLE_ACCESS_END_JOB}:move${String(ended)}`, maxAttempts: 1 });
      await s.jobs();
      expect(await rowOf(key)).toMatchObject({ user_id: null, work_email: user.email });
      return { user: (await usersRepo(s.meta).findById(user.id))!, key };
    }

    beforeAll(async () => {
      hash = await adminPasswordHash();
      s = await wholeServer(dialect, app(), { smtp: true, people: { hana: ['hr'] } });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('takes the address from the row they left to the new one, and invites them on it', async () => {
      const { user, key } = await leaver();
      const back = await blankRow();
      const got = await invite({ row: back, rehireOf: key, deliver: 'slip' });
      expect(got).toMatchObject({ outcome: 'invited', userId: user.id });
      expect(await rowOf(key)).toMatchObject({ work_email: null });
      expect(await rowOf(back)).toMatchObject({ work_email: user.email });
      expect((await usersRepo(s.meta).findById(user.id))!.status).toBe('invited');
      // The new row is theirs once they take the invitation.
      const taken = await s.app.inject({ method: 'POST', url: '/api/v1/auth/password/reset', remoteAddress: '10.75.0.1', payload: { token: got.slip!.token, newPassword: 'Correct-Horse-Battery-9!' } });
      expect(taken.statusCode, taken.body).toBe(200);
      expect(await rowOf(back)).toMatchObject({ work_email: user.email, user_id: user.id });
      const entry = (await auditRepo(s.meta).list({ category: 'rbac', limit: 50 })).find((one) => one.action === 'user.rehire' && (one.changes as { after?: { userId?: string } } | null)?.after?.userId === user.id);
      expect((entry?.changes as { after: Record<string, unknown> }).after).toMatchObject({ row: back, rehireOf: key, addressMoved: true });
    });

    it('moves nothing when the rehire is refused', async () => {
      const { user, key } = await leaver();
      await rolesRepo(s.meta).assignToUser(user.id, (await rolesRepo(s.meta).findBySlug('viewer'))!.id);
      const back = await blankRow();
      expect(await invite({ row: back, rehireOf: key, deliver: 'slip' })).toMatchObject({ outcome: 'refused', reason: 'ADDRESS_ON_ANOTHER_ACCOUNT' });
      expect(await rowOf(key)).toMatchObject({ work_email: user.email });
      expect(await rowOf(back)).toMatchObject({ work_email: null, user_id: null });
      expect((await usersRepo(s.meta).findById(user.id))!.status).toBe('suspended');
    });

    it('a new row with no address and no rehire named is still refused for want of one', async () => {
      expect(await invite({ row: await blankRow() })).toMatchObject({ outcome: 'refused', reason: 'NO_ADDRESS' });
    });
  });
}
