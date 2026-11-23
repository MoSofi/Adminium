// SPDX-License-Identifier: AGPL-3.0-only
/**
 * TWO SAVES OF THE SAME DAYS, on SQLite, Postgres and MySQL: one wins, the
 * other is told so, and nobody gets a 500. And a refusal after the row is in
 * takes the row back with it.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createWriteService } from '../src/crud/write-service.js';
import type { WriteContext, WriteTarget } from '../src/crud/write-context.js';
import { AppError } from '../src/errors.js';
import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import type { LeaveRuntime } from '../src/leave/types.js';
import { LEGS } from './whole-server.helpers.js';
import { asking, leaveWorld, PERSON, type LeaveWorld } from './leave-world.helpers.js';

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`leave saves at the same moment [${dialect}]`, () => {
    let w: LeaveWorld;
    const count = async (ref: string, where = '1 = 1') => Number((await w.rows(`SELECT COUNT(*) AS n FROM ${w.real(ref)} WHERE ${where}`))[0]!['n']);

    beforeAll(async () => {
      w = await leaveWorld(dialect);
    }, 180_000);
    afterAll(async () => {
      await w?.close();
    });

    it('lets one of two identical requests through', async () => {
      const replies = await Promise.all([1, 2, 3, 4].map(() => w.ask('ann', asking({ first_day: '2026-12-07', last_day: '2026-12-08' }))));
      const codes = replies.map((reply) => reply.statusCode).sort();
      expect(codes.filter((code) => code === 201), JSON.stringify(replies.map((reply) => reply.body))).toHaveLength(1);
      expect(codes.every((code) => code === 201 || code === 409), JSON.stringify(codes)).toBe(true);
      expect(await count('leave_requests')).toBe(1);
      expect(await count('leave_days')).toBe(4);
      expect(await count('leave_day_lots')).toBe(4);
      const [lot] = await w.rows(`SELECT used, ${dialect === 'mysql' ? '`left`' : '"left"'} AS remaining FROM ${w.real('leave_lots')}`);
      expect([Number(lot!['used']), Number(lot!['remaining'])]).toEqual([2000, 23000]);
    });

    it('opens a year once when two different days ask for it together', async () => {
      const replies = await Promise.all(['2027-02-01', '2027-02-02', '2027-02-03'].map((day) => w.ask('bob', asking({ employee_id: PERSON.bob, first_day: day, last_day: day }))));
      expect(replies.every((reply) => reply.statusCode === 201 || reply.statusCode === 409), JSON.stringify(replies.map((reply) => reply.body))).toBe(true);
      expect(await count('leave_lots', `employee_id = '${String(PERSON.bob)}'`)).toBe(1);
    });

    it('takes the row back when what follows the INSERT is refused', async () => {
      const before = await count('leave_requests');
      const view = await loadSnapshotView(w.meta, w.connectionId);
      const { db } = await w.manager.data(w.connectionId);
      const table = view.table(w.t('leave_requests'));
      const target = { connectionId: w.connectionId, view, table, db, dialect } as unknown as WriteTarget;
      const refusing: LeaveRuntime = {
        names: () => Promise.resolve([{ name: `leave|${w.connectionId}|refused`, busy: 'WRITE_CONFLICT' }]),
        decide: () => Promise.resolve({ status: 'pending', step: 1, units: 1000 }),
        write: () => Promise.reject(new AppError(409, 'LEAVE_MOVED', 'Refused after the row went in.')),
        quote: () => Promise.reject(new Error('not asked')),
        standing: () => Promise.reject(new Error('not asked')),
        sickFor: () => Promise.reject(new Error('not asked')),
        noticeRead: () => Promise.reject(new Error('not asked')),
        expirySeen: () => Promise.reject(new Error('not asked')),
        expirySend: () => Promise.reject(new Error('not asked')),
        clock: () => Date.now(),
        isSample: () => Promise.resolve(false),
      };
      const writes = createWriteService({ leave: () => refusing });
      const context: WriteContext = { origin: 'dashboard', hops: 0, actor: { kind: 'user', id: w.ids['ann']!, label: 'Ann' }, request: null };
      await expect(writes.create({ target, values: asking({ first_day: '2027-03-01', last_day: '2027-03-01' }), context, leaveDoor: true, announce: async () => undefined })).rejects.toMatchObject({ code: 'LEAVE_MOVED' });
      expect(await count('leave_requests')).toBe(before);
    });
  });
}
