// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE ROW LEARNS WHO IT IS. A redeemed invitation puts the account on the
 * person's row through the write path, so what copies it follows. A write that
 * failed leaves the person signed in and unlinked, and their next sign-in
 * repairs it.
 */
import { personLinksRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { endPersonLinks, settlePersonLinks, type LinkDeps } from '../src/people-accounts/links.js';
import { factsViewFor } from '../src/routes/pages/column-facts.js';
import { peopleApp } from './people-door.fixture.js';
import { LEGS, wholeServer, type WholeServer } from './whole-server.helpers.js';

const url = '/api/v1/apps/hr/people/invite';
const PASSWORD = 'Correct-Horse-Battery-9!';
type Result = { outcome: string; userId?: string; slip?: { token: string } };

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`settling a person link [${dialect}]`, () => {
    let s: WholeServer;
    let next = 200;
    let signIns = 0;
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const holder = async (key: string, column = 'user_id'): Promise<unknown> => (await s.rows(`SELECT ${column} AS who FROM ${real('employees')} WHERE id = ${key}`))[0]?.['who'] ?? null;
    const deps = (over: Partial<LinkDeps> = {}): LinkDeps => ({
      meta: s.meta,
      manager: s.manager,
      viewFor: (connectionId) => factsViewFor(s.meta, connectionId),
      writes: { update: () => Promise.reject(new Error('the source is down')) },
      log: { warn: () => undefined },
      ...over,
    });

    async function invited(extra = ''): Promise<{ key: string; userId: string; token: string }> {
      next += 1;
      const key = String(next);
      await s.rows(`INSERT INTO ${real('employees')} (id, work_email${extra === '' ? '' : ', manager_id'}) VALUES (${key}, 'p${key}@example.test'${extra === '' ? '' : `, ${extra}`})`);
      const res = await s.send('hana', 'POST', url, { rows: [{ row: key, deliver: 'slip' }] });
      const got = (res.json() as { results: Result[] }).results[0]!;
      expect(got.outcome, res.body).toBe('invited');
      return { key, userId: got.userId!, token: got.slip!.token };
    }
    const redeem = (token: string) => {
      signIns += 1;
      return s.app.inject({ method: 'POST', url: '/api/v1/auth/password/reset', remoteAddress: `10.71.${String(dialect.length)}.${String(signIns)}`, payload: { token, newPassword: PASSWORD } });
    };
    const signIn = (key: string) => {
      signIns += 1;
      return s.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: `10.72.${String(dialect.length)}.${String(signIns)}`, payload: { email: `p${key}@example.test`, password: PASSWORD } });
    };
    const linkOf = async (key: string, userId: string) => (await personLinksRepo(s.meta).liveForUser(userId)).find((one) => one.rowKey === key);

    beforeAll(async () => {
      s = await wholeServer(dialect, peopleApp(), { people: { hana: ['hr'], ivy: ['employee'] } });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('redeeming the invitation puts the account on the row', async () => {
      const { key, userId, token } = await invited();
      expect(await holder(key)).toBeNull();
      expect((await redeem(token)).statusCode).toBe(200);
      expect(await holder(key)).toBe(userId);
      expect((await linkOf(key, userId))?.linkedAt).not.toBeNull();
    });

    it('what copies the account follows: the new manager gets their reports', async () => {
      const boss = await invited();
      const report = await invited(boss.key);
      expect(await holder(report.key, 'manager_user_id')).toBeNull();
      expect((await redeem(boss.token)).statusCode).toBe(200);
      expect(await holder(report.key, 'manager_user_id')).toBe(boss.userId);
    });

    it('a failed write leaves them active and unlinked, and the next sign-in repairs it', async () => {
      const { key, userId, token } = await invited();
      // Activated with the row out of reach: what a failed settle leaves.
      const decorated = s.app as unknown as { settlePersonLinks: (id: string) => Promise<unknown> };
      const real = decorated.settlePersonLinks;
      decorated.settlePersonLinks = (id) => settlePersonLinks(deps(), id);
      try {
        expect((await redeem(token)).statusCode).toBe(200);
      } finally {
        decorated.settlePersonLinks = real;
      }
      expect((await usersRepo(s.meta).findById(userId))!.status).toBe('active');
      expect(await holder(key)).toBeNull();
      expect((await linkOf(key, userId))?.linkedAt).toBeNull();
      expect((await signIn(key)).statusCode).toBe(200);
      expect(await holder(key)).toBe(userId);
      expect((await linkOf(key, userId))?.linkedAt).not.toBeNull();
    });

    it('relinks the rows kept for them after the row holds the account, and repeats it until it lands', async () => {
      const { key, userId, token } = await invited();
      const decorated = s.app as unknown as { settlePersonLinks: (id: string) => Promise<unknown> };
      const live = decorated.settlePersonLinks;
      decorated.settlePersonLinks = () => Promise.resolve(0);
      try {
        expect((await redeem(token)).statusCode).toBe(200);
      } finally {
        decorated.settlePersonLinks = live;
      }
      const { createWriteService } = await import('../src/crud/write-service.js');
      const { writeStores } = await import('../src/crud/write-stores.js');
      const writes = createWriteService(writeStores(s.meta));
      const seen: unknown[][] = [];
      await expect(settlePersonLinks(deps({ writes, relinkPersonRows: (...args) => { seen.push([...args, 'held', true]); return Promise.reject(new Error('locked')); } }), userId)).resolves.toBe(0);
      expect(await holder(key)).toBe(userId);
      expect((await linkOf(key, userId))?.linkedAt).toBeNull();
      await expect(settlePersonLinks(deps({ writes, relinkPersonRows: (...args) => { seen.push(args); return Promise.resolve(); } }), userId)).resolves.toBe(1);
      expect((await linkOf(key, userId))?.linkedAt).not.toBeNull();
      expect(seen).toHaveLength(2);
      expect(String(seen[1]![1])).toBe(key);
      expect(seen[1]!.slice(2)).toEqual([userId, s.t('employees')]);
    });

    it('never throws, whatever the source does', async () => {
      const { userId, token } = await invited();
      const decorated = s.app as unknown as { settlePersonLinks: (id: string) => Promise<unknown> };
      const real = decorated.settlePersonLinks;
      decorated.settlePersonLinks = () => Promise.resolve(0);
      try {
        await redeem(token);
      } finally {
        decorated.settlePersonLinks = real;
      }
      await expect(settlePersonLinks(deps(), userId)).resolves.toBe(0);
    });

    it('refuses a row that already holds somebody else', async () => {
      const { key, userId, token } = await invited();
      await s.rows(`UPDATE ${real('employees')} SET user_id = '${s.ids['ivy']!}' WHERE id = ${key}`);
      expect((await redeem(token)).statusCode).toBe(200);
      expect(await holder(key)).toBe(s.ids['ivy']);
      expect((await linkOf(key, userId))?.linkedAt).toBeNull();
    });

    it('settles nobody who is not active', async () => {
      const { key, userId } = await invited();
      await expect(settlePersonLinks(deps({ writes: { update: () => Promise.reject(new Error('must not be called')) } }), userId)).resolves.toBe(0);
      expect(await holder(key)).toBeNull();
    });

    it('the leaving run empties the row and ends the link, so the row can be someone again', async () => {
      const { key, userId, token } = await invited();
      await redeem(token);
      const user = (await usersRepo(s.meta).findById(userId))!;
      const live = (s.app as unknown as { settlePersonLinks: unknown }).settlePersonLinks;
      expect(live).toBeTypeOf('function');
      const { createWriteService } = await import('../src/crud/write-service.js');
      const { writeStores } = await import('../src/crud/write-stores.js');
      await endPersonLinks(deps({ writes: createWriteService(writeStores(s.meta)) }), user, Date.now());
      expect(await holder(key)).toBeNull();
      expect(await personLinksRepo(s.meta).liveForUser(userId)).toEqual([]);
      const row = await personLinksRepo(s.meta).findById((await s.meta.db.selectFrom('adminium_person_links').select('id').where('rowKey', '=', key).executeTakeFirstOrThrow()).id);
      expect(row).toMatchObject({ liveUserId: null, userId });
      expect(row?.endedAt).not.toBeNull();
    });
  });
}
