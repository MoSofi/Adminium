// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE OWNER'S OWN ROW. Only a signed-in Super Admin, only once, and it never
 * takes a row key: HR holds the door's grant, and must not be able to claim an
 * unlinked colleague.
 */
import { personLinksRepo, rolesRepo, usersRepo, type User } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ADMIN_PASSWORD, adminPasswordHash, sessionCookie } from './auth-helpers.js';
import { peopleApp } from './people-door.fixture.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const url = '/api/v1/apps/hr/people/claim-me';
const reasonOf = (body: string): unknown => (JSON.parse(body) as { error?: { details?: { reason?: unknown } } }).error?.details?.reason;

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`claiming your own row [${dialect}]`, () => {
    let s: WholeServer;
    let hash: string;
    let made = 0;
    const real = (): string => s.t('employees').slice(s.t('employees').lastIndexOf('.') + 1);
    const rowOf = async (key: string) => (await s.rows(`SELECT user_id AS who, work_email AS email, full_name AS name FROM ${real()} WHERE id = ${key}`))[0]!;

    /** Another Super Admin, signed in, with no row. */
    async function owner(): Promise<{ user: User; cookie: string }> {
      made += 1;
      const user = await usersRepo(s.meta).create({ email: `owner${String(made)}@example.test`, name: `Owner ${String(made)}`, passwordHash: hash });
      await rolesRepo(s.meta).assignToUser(user.id, (await rolesRepo(s.meta).findBySlug('super-admin'))!.id);
      const login = await s.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: `10.78.${String(dialect.length)}.${String(made)}`, payload: { email: user.email, password: ADMIN_PASSWORD } });
      expect(login.statusCode, login.body).toBe(200);
      return { user, cookie: sessionCookie(login.headers['set-cookie']) };
    }
    const claim = (cookie: string, payload: Record<string, unknown> = {}) => s.app.inject({ method: 'POST', url, headers: { cookie }, payload });
    /** Keys come from the database, as a claim's do: an explicit one would leave Postgres's counter behind. */
    async function row(email: string, who: string | null = null): Promise<string> {
      await s.rows(`INSERT INTO ${real()} (work_email, user_id) VALUES ('${email}', ${who === null ? 'NULL' : `'${who}'`})`);
      return String((await s.rows(`SELECT MAX(id) AS n FROM ${real()}`))[0]!['n']);
    }

    beforeAll(async () => {
      hash = await adminPasswordHash();
      s = await wholeServer(dialect, peopleApp(), { people: { hana: ['hr'], eve: ['employee'] } });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('makes a row for an owner who has none, linked to them', async () => {
      const { user, cookie } = await owner();
      const res = await claim(cookie, { name: 'Mo Owner' });
      expect(res.statusCode, res.body).toBe(200);
      const key = (res.json() as { row: string }).row;
      expect(await rowOf(key)).toMatchObject({ who: user.id, email: user.email, name: 'Mo Owner' });
      expect((await personLinksRepo(s.meta).liveForUser(user.id))[0]).toMatchObject({ rowKey: key });
      expect((await personLinksRepo(s.meta).liveForUser(user.id))[0]?.linkedAt).not.toBeNull();
    });

    it('only once', async () => {
      const { cookie } = await owner();
      expect((await claim(cookie)).statusCode).toBe(200);
      const again = await claim(cookie);
      expect(said(again)).toBe('409 CONFLICT');
      expect(reasonOf(again.body)).toBe('ALREADY_LINKED');
    });

    it('takes the one empty row with their own address, however it is cased', async () => {
      const { user, cookie } = await owner();
      const key = await row(user.email.toUpperCase());
      const res = await claim(cookie);
      expect((res.json() as { row: string }).row).toBe(key);
      expect((await rowOf(key))['who']).toBe(user.id);
    });

    it('never takes a row somebody holds, even with their address on it', async () => {
      const { user, cookie } = await owner();
      const held = await row(user.email, s.ids['eve']!);
      const res = await claim(cookie);
      expect(res.statusCode, res.body).toBe(200);
      expect((res.json() as { row: string }).row).not.toBe(held);
      expect((await rowOf(held))['who']).toBe(s.ids['eve']);
    });

    it('will not guess between two rows with their address', async () => {
      const { user, cookie } = await owner();
      const [a, b] = [await row(user.email), await row(user.email)];
      const res = await claim(cookie);
      expect(reasonOf(res.body)).toBe('ROW_AMBIGUOUS');
      expect((await rowOf(a))['who'] ?? null).toBeNull();
      expect((await rowOf(b))['who'] ?? null).toBeNull();
    });

    it('takes no row key', async () => {
      const { cookie } = await owner();
      const colleague = await row('colleague@example.test');
      for (const payload of [{ row: colleague }, { rowKey: colleague }, { id: colleague }]) expect(said(await claim(cookie, payload))).toBe('422 VALIDATION_FAILED');
      expect((await rowOf(colleague))['who'] ?? null).toBeNull();
    });

    it('HR holds the door and still cannot claim', async () => {
      const colleague = await row((await usersRepo(s.meta).findById(s.ids['hana']!))!.email);
      const res = await s.send('hana', 'POST', url, {});
      expect(said(res)).toBe('403 FORBIDDEN');
      expect(reasonOf(res.body)).toBe('NOT_SUPER_ADMIN');
      expect((await rowOf(colleague))['who'] ?? null).toBeNull();
    });

    it('nobody else gets in', async () => {
      expect(said(await s.send('eve', 'POST', url, {}))).toBe('403 FORBIDDEN');
      expect((await s.app.inject({ method: 'POST', url, payload: {} })).statusCode).toBe(401);
    });
  });
}
