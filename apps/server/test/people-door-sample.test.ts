// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE APP'S SAMPLE PEOPLE AT THE PEOPLE DOOR: each reads as a sample person
 * on the access answer, never as somebody with no account, whether the sample
 * gave them a sample account or none; inviting them, giving them a sign-in
 * link and stopping them are each refused `SAMPLE_PERSON`, writing nothing.
 * A real person beside them is as before. On every SOURCE engine (`LEGS`).
 */
import { usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { peopleApp } from './people-door.fixture.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const SAMPLE = {
  format: 'adminium.sample/1',
  app: 'hr',
  tables: [{ ref: 'employees', rows: [{ id: 50, user_id: { '@person': 'pat' }, full_name: 'Pat Sample', work_email: 'pat.sample@example.test' }, { id: 51, full_name: 'Sam Nobody' }] }],
};

const reasonOf = (body: string): unknown => (JSON.parse(body) as { error?: { details?: { reason?: unknown } } }).error?.details?.reason;
type Access = { row: string; state: string; why?: string };

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`sample people at the people door [source ${dialect}]`, () => {
    let s: WholeServer;
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);

    beforeAll(async () => {
      const doc = { ...peopleApp(), sampleData: { file: 'seeds/people.json', people: [{ key: 'pat', name: 'Pat Sample', role: 'employee' }] } };
      s = await wholeServer(dialect, doc, { smtp: true, people: { hana: ['hr'] }, files: { 'seeds/people.json': JSON.stringify(SAMPLE) } });
      const queued = await s.send('owner', 'POST', '/api/v1/apps/hr/sample-data', {});
      expect(said(queued), queued.body).toBe('ok');
      await s.jobs();
      await s.rows(`INSERT INTO ${real('employees')} (id, full_name, work_email) VALUES (60, 'Rita Real', 'rita@example.test')`);
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('reads a sample person as one, with an account or without, and a real person as before', async () => {
      const res = await s.get('hana', '/api/v1/apps/hr/people/access?rows=50,51,60');
      expect(res.statusCode, res.body).toBe(200);
      const people = (res.json() as { people: Access[] }).people;
      expect(people.map((one) => [one.row, one.state, one.why])).toEqual([
        ['50', 'sample', 'SAMPLE_PERSON'],
        ['51', 'sample', 'SAMPLE_PERSON'],
        ['60', 'none', 'NO_ACCOUNT'],
      ]);
    });

    it('refuses to invite them, give them a link or stop them, and writes nothing', async () => {
      const pat = (await s.rows(`SELECT user_id FROM ${real('employees')} WHERE id = 50`))[0]!['user_id'] as string;
      const before = await usersRepo(s.meta).findById(pat);
      expect(before?.status).toBe('sample');
      const users = (await s.meta.db.selectFrom('adminium_users').select('id').execute()).length;

      const invited = await s.send('hana', 'POST', '/api/v1/apps/hr/people/invite', { rows: [{ row: '50' }, { row: '51', deliver: 'slip', signInName: 'sam.nobody' }] });
      expect(invited.statusCode, invited.body).toBe(200);
      expect((invited.json() as { results: { row: string; outcome: string; reason?: string }[] }).results.map((one) => [one.row, one.outcome, one.reason])).toEqual([
        ['50', 'refused', 'SAMPLE_PERSON'],
        ['51', 'refused', 'SAMPLE_PERSON'],
      ]);
      for (const row of ['50', '51']) {
        for (const res of [await s.send('hana', 'POST', `/api/v1/apps/hr/people/${row}/sign-in-link`, { deliver: 'slip' }), await s.send('hana', 'POST', `/api/v1/apps/hr/people/${row}/suspend`)]) {
          expect([said(res), reasonOf(res.body)], res.body).toEqual(['409 CONFLICT', 'SAMPLE_PERSON']);
        }
      }
      expect(await usersRepo(s.meta).findById(pat)).toEqual(before);
      expect((await s.meta.db.selectFrom('adminium_users').select('id').execute()).length).toBe(users);
      expect(await s.meta.db.selectFrom('adminium_password_resets').select('id').where('userId', '=', pat).execute()).toEqual([]);
    });
  });
}
