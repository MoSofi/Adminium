// SPDX-License-Identifier: AGPL-3.0-only
/** Who decides, worked out by the door from what is stored, on SQLite, Postgres and MySQL. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { WriteTarget } from '../src/crud/write-context.js';
import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import { createLeaveDoor } from '../src/leave/door.js';
import { leaveAccounts } from '../src/leave/runtime.js';
import { LEGS } from './whole-server.helpers.js';
import { asking, LEAVE_NOW, leaveWorld, PERSON, TYPE, type LeaveWorld } from './leave-world.helpers.js';

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`the door's facts [${dialect}]`, () => {
    let w: LeaveWorld;
    let row: Record<string, unknown>;
    const who = async () => {
      const view = await loadSnapshotView(w.meta, w.connectionId);
      const table = view.table(w.t('leave_requests'));
      const { db } = await w.manager.data(w.connectionId);
      const target = { connectionId: w.connectionId, view, table, db, dialect } as unknown as WriteTarget;
      const door = createLeaveDoor({ accounts: (connection, id) => leaveAccounts(w.meta, connection, id), isSamplePerson: () => Promise.resolve(false), now: () => LEAVE_NOW });
      return door.deciders(target, table.table.leave!, w.ids['ann']!, row);
    };
    const away = (person: number, user: string) => w.rows(`INSERT INTO ${w.real('leave_days')} (employee_id, person_user_id, leave_type_id, day, part, units, live, state, kind) VALUES ('${String(person)}', '${user}', '${String(TYPE.annual)}', '2026-11-17', 'am', 500, 1, 'approved', 'leave')`);

    beforeAll(async () => {
      w = await leaveWorld(dialect);
      const reply = await w.ask('ann', asking());
      expect(reply.statusCode, reply.body).toBe(201);
      [row] = (await w.rows(`SELECT * FROM ${w.real('leave_requests')}`)) as [Record<string, unknown>];
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });

    it('names the manager by account', async () => {
      expect(await who()).toEqual({ step: 1, who: [{ userId: w.ids['max'], as: 'manager' }], recordable: false });
    });

    it('names a cover while the manager is away, and HR once no cover qualifies', async () => {
      await away(PERSON.max, w.ids['max']!);
      await w.rows(`INSERT INTO ${w.real('covers')} (for_user_id, cover_user_id, from_day, to_day) VALUES ('${w.ids['max']!}', '${w.ids['hana']!}', '2026-11-16', '2026-11-20')`);
      expect((await who())?.who).toEqual([{ userId: w.ids['hana'], as: 'cover' }]);
      await w.rows(`DELETE FROM ${w.real('covers')}`);
      expect((await who())?.who).toEqual([{ userId: w.ids['hana'], as: 'hr' }]);
    });
  });
}
