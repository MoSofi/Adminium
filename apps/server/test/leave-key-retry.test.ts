// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A LEAVE REQUEST SENT TWICE IS ONE REQUEST, on SQLite, Postgres and MySQL. A
 * save with a retry key goes through the tree: the same rules, and a repeat
 * answers the first row and writes nothing more.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import { LEGS, said } from './whole-server.helpers.js';
import { asking, leaveWorld, type LeaveWorld } from './leave-world.helpers.js';

const data = (reply: { body: string }) => (JSON.parse(reply.body) as { data: Record<string, unknown> }).data;

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a leave request with a retry key [${dialect}]`, () => {
    let w: LeaveWorld;
    const count = async (ref: string) => Number((await w.rows(`SELECT COUNT(*) AS n FROM ${w.real(ref)}`))[0]!['n']);
    const send = (clientKey: string, values: Record<string, unknown>, who = 'ann') => w.send(who, 'POST', `/api/v1/data/${w.connectionId}/${w.t('leave_requests')}`, { values, clientKey });
    const KEY = 'leave-retry-key-000000001';

    beforeAll(async () => {
      w = await leaveWorld(dialect);
    }, 180_000);
    afterAll(async () => {
      await w?.close();
    });

    it('is decided as any save is, whatever the client sent', async () => {
      const reply = await send(KEY, asking({ status: 'approved', units: 1 }));
      expect(reply.statusCode, reply.body).toBe(201);
      expect(data(reply)).toMatchObject({ status: 'pending', units: 3000, person_user_id: w.ids['ann'] });
    });

    it('answers the first row to a repeat, and writes nothing', async () => {
      const before = await count('leave_requests');
      const first = (await w.rows(`SELECT id FROM ${w.real('leave_requests')}`))[0]!['id'];
      const again = await send(KEY, asking());
      expect(again.statusCode, again.body).toBe(200);
      expect((JSON.parse(again.body) as { replayed?: boolean }).replayed).toBe(true);
      expect(String(data(again)['id'])).toBe(String(first));
      expect(await count('leave_requests')).toBe(before);
    });

    it('still refuses what a save refuses', async () => {
      const refused = await send('leave-retry-key-000000002', asking({ first_day: '2026-12-25', last_day: '2026-12-25' }));
      expect(said(refused), refused.body).toBe('422 LEAVE_NOTHING_TO_BOOK');
      const notMine = await send('leave-retry-key-000000003', asking({ first_day: '2026-12-14', last_day: '2026-12-14' }), 'bob');
      expect(notMine.statusCode, notMine.body).toBe(403);
    });

    it('takes no rows below it', async () => {
      const before = await count('leave_requests');
      const view = await loadSnapshotView(w.meta, w.connectionId);
      const below = view.model.relations.find((one) => one.through === null && one.from.tableId === w.t('request_notes') && one.to.tableId === w.t('leave_requests'));
      expect(below).toBeDefined();
      const reply = await w.send('ann', 'POST', `/api/v1/data/${w.connectionId}/${w.t('leave_requests')}`, { values: asking({ first_day: '2026-12-15', last_day: '2026-12-15' }), clientKey: 'leave-retry-key-000000004', children: { [below!.id]: [{ values: {} }] } });
      expect(reply.statusCode, reply.body).toBeGreaterThanOrEqual(400);
      expect(reply.statusCode, reply.body).toBeLessThan(500);
      expect(await count('leave_requests')).toBe(before);
      expect(await count('request_notes')).toBe(0);
    });
  });
}
