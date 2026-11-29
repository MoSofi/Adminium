// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A PERSON LINKED AFTER THEIR ROWS EXIST, on SQLite, Postgres and MySQL: every
 * kept row of theirs comes to name them, in one go, safely repeated, and a row
 * that names somebody else refuses the lot.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import { relinkPersonRows } from '../src/leave/rows.js';
import { LEGS } from './whole-server.helpers.js';
import { asking, leaveMailManifest, leaveWorld, PERSON, type LeaveWorld } from './leave-world.helpers.js';

const KEPT = ['leave_requests', 'leave_days', 'leave_day_lots', 'leave_lots', 'leave_entries', 'leave_balances', 'request_events'];

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a person's rows are linked to their account [${dialect}]`, () => {
    let w: LeaveWorld;
    const ann = () => w.ids['ann']!;
    const bob = () => w.ids['bob']!;
    const relink = (employee: number, user: string) =>
      relinkPersonRows({ data: async (id) => { const handle = await w.manager.data(id); return { db: handle.db, dialect: handle.dialect }; }, viewFor: (id) => loadSnapshotView(w.meta, id) }, w.connectionId, String(employee), user);
    const named = async (ref: string) => (await w.rows(`SELECT person_user_id AS who FROM ${w.real(ref)}`)).map((row) => (row['who'] === null ? null : String(row['who'])));
    const blank = async () => {
      for (const ref of KEPT) await w.rows(`UPDATE ${w.real(ref)} SET person_user_id = NULL WHERE person_user_id = '${ann()}'`);
    };

    beforeAll(async () => {
      w = await leaveWorld(dialect, leaveMailManifest());
      for (const [who, first] of [['ann', '2026-12-07'], ['bob', '2026-12-14']] as const) {
        const reply = await w.ask(who, asking({ employee_id: PERSON[who], first_day: first, last_day: first }));
        expect(reply.statusCode, reply.body).toBe(201);
      }
    }, 180_000);
    afterAll(async () => {
      await w?.close();
    });

    it('fills every kept table, and leaves everybody else\'s rows', async () => {
      await blank();
      for (const ref of KEPT) expect((await named(ref)).includes(null), ref).toBe(true);
      const { rows } = await relink(PERSON.ann, ann());
      expect(rows).toBeGreaterThanOrEqual(KEPT.length);
      for (const ref of KEPT) {
        const who = await named(ref);
        expect(who.includes(null), ref).toBe(false);
        expect(who.includes(ann()), ref).toBe(true);
        expect(who.includes(bob()), ref).toBe(true);
      }
    });

    it('changes nothing when it is run again', async () => {
      expect(await relink(PERSON.ann, ann())).toEqual({ rows: 0 });
    });

    it('refuses the lot when one row names somebody else, and changes nothing', async () => {
      await blank();
      const [day] = await w.rows(`SELECT id FROM ${w.real('leave_days')} WHERE employee_id = '${String(PERSON.ann)}' ORDER BY id`);
      await w.rows(`UPDATE ${w.real('leave_days')} SET person_user_id = '${bob()}' WHERE id = ${String(day!['id'])}`);
      await expect(relink(PERSON.ann, ann())).rejects.toMatchObject({ code: 'CONFLICT', details: { reason: 'linked-to-another' } });
      for (const ref of ['leave_requests', 'leave_lots', 'request_events']) expect((await named(ref)).includes(ann()), ref).toBe(false);
      await w.rows(`UPDATE ${w.real('leave_days')} SET person_user_id = NULL WHERE id = ${String(day!['id'])}`);
      await relink(PERSON.ann, ann());
    });

    it('refuses an account the person is not linked to', async () => {
      await expect(relink(PERSON.ann, bob())).rejects.toMatchObject({ code: 'CONFLICT', details: { reason: 'linked-to-another' } });
    });

    it('does nothing for somebody the app does not know', async () => {
      expect(await relink(9999, ann())).toEqual({ rows: 0 });
    });
  });
}
