// SPDX-License-Identifier: AGPL-3.0-only
/**
 * ERASING A PERSON WHO TAKES LEAVE: refused while a request of theirs is
 * still open, or while a cover naming them (given or taken) has not ended;
 * once both are over, every row the leave engine keeps of them (their days,
 * lots, ledger and balances) reads byte for byte the same after the erasure
 * as before, and an ended cover keeps their account, which now reads as the
 * pseudonym. On every SOURCE engine (`LEGS`).
 */
import { usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { staffPseudonym } from '../src/privacy/staff-person.js';
import { TEST_SECRET } from './helpers.js';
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

    it('is refused while a request or a cover of theirs is open, and leaves every balance and ended cover as it was', async () => {
      const asked = await w.ask('ann', asking());
      expect(asked.statusCode, asked.body).toBe(201);
      const request = (asked.json() as { data: { id: unknown } }).data.id;
      const suspended = await w.send('owner', 'PATCH', `/api/v1/users/${w.ids['ann']!}`, { status: 'suspended' });
      expect(suspended.statusCode, suspended.body).toBe(200);
      const open = await w.send('owner', 'POST', '/api/v1/privacy/staff/erase/preview', { userId: w.ids['ann']! });
      expect([open.statusCode, reasonOf(open.body)]).toEqual([409, 'OPEN_WORK']);
      const email = (await usersRepo(w.meta).findById(w.ids['ann']!))!.email;
      expect(reasonOf((await w.send('owner', 'POST', '/api/v1/privacy/staff/erase', { userId: w.ids['ann']!, confirm: email })).body)).toBe('OPEN_WORK');

      // Closed (as HR would cancel it): no request of hers is open now.
      await w.rows(`UPDATE ${w.real('leave_requests')} SET status = 'cancelled' WHERE id = ${String(request)}`);

      // She covers Max's decisions to the end of the century, and Bob covered hers once: the first still names her.
      const [ann, max, bob] = [w.ids['ann']!, w.ids['max']!, w.ids['bob']!];
      await w.rows(`INSERT INTO ${w.real('covers')} (id, for_user_id, cover_user_id, from_day, to_day) VALUES (1, '${max}', '${ann}', '2020-01-06', '2099-12-31'), (2, '${ann}', '${bob}', '2020-01-06', '2020-01-31')`);
      const covering = await w.send('owner', 'POST', '/api/v1/privacy/staff/erase/preview', { userId: ann });
      expect([covering.statusCode, reasonOf(covering.body)]).toEqual([409, 'OPEN_WORK']);
      // Given to her, still running, it names her as much.
      await w.rows(`UPDATE ${w.real('covers')} SET for_user_id = '${ann}', cover_user_id = '${max}' WHERE id = 1`);
      expect(reasonOf((await w.send('owner', 'POST', '/api/v1/privacy/staff/erase', { userId: ann, confirm: email })).body)).toBe('OPEN_WORK');
      // Ended the day it began: only the past names her.
      await w.rows(`UPDATE ${w.real('covers')} SET to_day = '2020-01-06' WHERE id = 1`);
      const covers = async () => w.rows(`SELECT * FROM ${w.real('covers')} ORDER BY id`);
      const coversBefore = await covers();

      const before = await theirs();
      expect(Object.values(before).some((rows) => rows.length > 0)).toBe(true);
      const erased = await w.send('owner', 'POST', '/api/v1/privacy/staff/erase', { userId: ann, confirm: email });
      expect(erased.statusCode, erased.body).toBe(200);
      expect(await theirs()).toEqual(before);
      // The ended covers keep her account, so who covered whom still adds up; the account reads as the pseudonym.
      expect(await covers()).toEqual(coversBefore);
      expect((await covers()).map((one) => [one['for_user_id'], one['cover_user_id']])).toEqual([[ann, max], [ann, bob]]);
      expect((await usersRepo(w.meta).findById(ann))!.name).toBe(staffPseudonym(TEST_SECRET, ann));
      // Her request stays hers, by account: the key is no personal field.
      expect((await w.rows(`SELECT person_user_id FROM ${w.real('leave_requests')} WHERE id = ${String(request)}`))[0]!['person_user_id']).toBe(w.ids['ann']);
    });
  });
}
