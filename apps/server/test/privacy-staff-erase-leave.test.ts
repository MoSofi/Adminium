// SPDX-License-Identifier: AGPL-3.0-only
/**
 * ERASING A PERSON WHO TAKES LEAVE: refused while a request of theirs is
 * still open, and, once it is closed, every row the leave engine keeps of
 * them (their days, lots, ledger and balances) reads byte for byte the same
 * after the erasure as before. On every SOURCE engine (`LEGS`).
 */
import { usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { asking, leaveWorld, type LeaveWorld } from './leave-world.helpers.js';
import { LEGS } from './whole-server.helpers.js';

const reasonOf = (body: string): unknown => (JSON.parse(body) as { error?: { details?: { reason?: unknown } } }).error?.details?.reason;
const KEPT = ['leave_days', 'leave_lots', 'leave_entries', 'leave_balances', 'leave_day_lots', 'leave_charges'];

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`erasing a person who takes leave [source ${dialect}]`, () => {
    let w: LeaveWorld;
    const theirs = async (): Promise<Record<string, unknown[]>> => {
      const out: Record<string, unknown[]> = {};
      for (const ref of KEPT) {
        let real: string;
        try {
          real = w.real(ref);
        } catch {
          continue;
        }
        out[ref] = await w.rows(`SELECT * FROM ${real} WHERE person_user_id = '${w.ids['ann']!}' ORDER BY id`);
      }
      return out;
    };

    beforeAll(async () => {
      w = await leaveWorld(dialect);
    }, 180_000);
    afterAll(async () => {
      await w?.close();
    });

    it('is refused while a request of theirs waits, and leaves every balance as it was once it is closed', async () => {
      const asked = await w.ask('ann', asking());
      expect(asked.statusCode, asked.body).toBe(201);
      const request = (asked.json() as { data: { id: unknown } }).data.id;
      const suspended = await w.send('owner', 'PATCH', `/api/v1/users/${w.ids['ann']!}`, { status: 'suspended' });
      expect(suspended.statusCode, suspended.body).toBe(200);
      const open = await w.send('owner', 'POST', '/api/v1/privacy/staff/erase/preview', { userId: w.ids['ann']! });
      expect([open.statusCode, reasonOf(open.body)]).toEqual([409, 'OPEN_WORK']);
      const email = (await usersRepo(w.meta).findById(w.ids['ann']!))!.email;
      expect(reasonOf((await w.send('owner', 'POST', '/api/v1/privacy/staff/erase', { userId: w.ids['ann']!, confirm: email })).body)).toBe('OPEN_WORK');

      // Closed (as HR would cancel it): nothing open names her now.
      await w.rows(`UPDATE ${w.real('leave_requests')} SET status = 'cancelled' WHERE id = ${String(request)}`);
      const before = await theirs();
      expect(Object.values(before).some((rows) => rows.length > 0)).toBe(true);
      const erased = await w.send('owner', 'POST', '/api/v1/privacy/staff/erase', { userId: w.ids['ann']!, confirm: email });
      expect(erased.statusCode, erased.body).toBe(200);
      expect(await theirs()).toEqual(before);
      // Her request stays hers, by account: the key is no personal field.
      expect((await w.rows(`SELECT person_user_id FROM ${w.real('leave_requests')} WHERE id = ${String(request)}`))[0]!['person_user_id']).toBe(w.ids['ann']);
    });
  });
}
