// SPDX-License-Identifier: AGPL-3.0-only
/**
 * EVERYONE TOLD IS ONE KEPT ROW, WRITTEN WITH THE CHANGE, on SQLite, Postgres
 * and MySQL: its mail is queued in the same transaction, a repeat writes
 * nothing, and neither ever says what kind of leave it was.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { LEGS, said } from './whole-server.helpers.js';
import { asking, leaveMailManifest, leaveWorld, PERSON, TYPE, type LeaveWorld } from './leave-world.helpers.js';

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`who is told [${dialect}]`, () => {
    let w: LeaveWorld;
    const rows = (ref: string) => w.rows(`SELECT * FROM ${w.real(ref)} ORDER BY id`);
    const count = async (ref: string) => (await rows(ref)).length;
    const send = (values: Record<string, unknown>, clientKey: string) => w.send('ann', 'POST', `/api/v1/data/${w.connectionId}/${w.t('leave_requests')}`, { values, clientKey });

    beforeAll(async () => {
      w = await leaveWorld(dialect, leaveMailManifest());
      for (const [id, who] of [[PERSON.max, 'max'], [PERSON.ann, 'ann'], [PERSON.bob, 'bob'], [PERSON.hana, 'hana']] as const) await w.rows(`UPDATE ${w.real('employees')} SET work_email = '${who}@foundry.test' WHERE id = ${String(id)}`);
    }, 180_000);
    afterAll(async () => {
      await w?.close();
    });

    it('tells the manager in one notice, with its mail queued and linked', async () => {
      const reply = await send(asking(), 'leave-notice-key-00000001');
      expect(reply.statusCode, reply.body).toBe(201);
      const request = (JSON.parse(reply.body) as { data: { id: unknown } }).data.id;
      const notices = await rows('notices');
      expect(notices).toHaveLength(1);
      expect(notices[0]).toMatchObject({ kind: 'asked', reason: 'manager', person_user_id: w.ids['max'], post_key: `asked:${String(request)}:1:${String(PERSON.max)}:manager` });
      const mail = await rows('outbox_messages');
      expect(mail).toHaveLength(1);
      expect(mail[0]).toMatchObject({ kind: 'leave-asked', status: 'queued', to_address: 'max@foundry.test' });
      expect(String(notices[0]!['outbox_id'])).toBe(String(mail[0]!['id']));
    });

    it('holds no leave type, in the row or its mail', async () => {
      const [notice] = await rows('notices');
      expect(Object.keys(notice!)).not.toContain('leave_type_id');
      const text = JSON.stringify([notice, ...(await rows('outbox_messages'))]);
      for (const word of ['annual', 'sick', 'parental', 'unpaid']) expect(text).not.toContain(word);
    });

    it('writes no second notice for a repeat', async () => {
      const [notices, mail] = [await count('notices'), await count('outbox_messages')];
      const again = await send(asking(), 'leave-notice-key-00000001');
      expect(again.statusCode, again.body).toBe(200);
      expect([await count('notices'), await count('outbox_messages')]).toEqual([notices, mail]);
    });

    it('writes none for a refused request', async () => {
      const before = await count('notices');
      const refused = await w.ask('ann', asking({ first_day: '2026-12-25', last_day: '2026-12-25' }));
      expect(said(refused), refused.body).toBe('422 LEAVE_NOTHING_TO_BOOK');
      expect(await count('notices')).toBe(before);
    });

    it('leaves no row of any table when the mail cannot be queued', async () => {
      const before = [await count('leave_requests'), await count('leave_days'), await count('notices'), await count('outbox_messages')];
      const box = (w.app as unknown as { outbox: { queueKindIn: unknown } }).outbox;
      const real = box.queueKindIn;
      box.queueKindIn = () => Promise.reject(new Error('the outbox failed'));
      try {
        const reply = await w.ask('ann', asking({ first_day: '2026-12-16', last_day: '2026-12-16' }));
        expect(reply.statusCode, reply.body).toBe(500);
      } finally {
        box.queueKindIn = real;
      }
      expect([await count('leave_requests'), await count('leave_days'), await count('notices'), await count('outbox_messages')]).toEqual(before);
    });

    it('tells HR, and never a cover, of a sick report while the manager is away', async () => {
      await w.rows(`INSERT INTO ${w.real('leave_days')} (employee_id, person_user_id, leave_type_id, day, part, units, live, state, kind) VALUES ('${String(PERSON.max)}', '${w.ids['max']!}', '${String(TYPE.annual)}', '2026-11-17', 'am', 500, 1, 'approved', 'leave')`);
      await w.rows(`INSERT INTO ${w.real('covers')} (for_user_id, cover_user_id, from_day, to_day) VALUES ('${w.ids['max']!}', '${w.ids['bob']!}', '2026-11-16', '2026-11-20')`);
      const reply = await w.ask('ann', asking({ leave_type_id: TYPE.sick, first_day: '2026-11-17', last_day: '2026-11-17' }));
      expect(said(reply), reply.body).toBe('ok');
      const told = (await rows('notices')).filter((row) => row['kind'] === 'sick-reported');
      expect(told.map((row) => [row['person_user_id'], row['reason']])).toEqual([[w.ids['hana'], 'hr']]);
    });
  });
}
