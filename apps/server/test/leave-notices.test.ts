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

    it('tells whoever heard of the report that it ended, by the kind the app declares', async () => {
      const [reported] = (await rows('notices')).filter((row) => row['kind'] === 'sick-reported');
      const id = String(reported!['request_id']);
      const ended = await w.send('ann', 'POST', `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}/${id}/sick/end`, { day: '2026-11-17', seen: { status: 'reported' } });
      expect(said(ended), ended.body).toBe('ok');
      const told = (await rows('notices')).filter((row) => row['kind'] === 'sick-ended');
      expect(told.map((row) => [row['person_user_id'], row['reason']])).toEqual([[w.ids['hana'], 'hr']]);
      const mail = (await rows('outbox_messages')).filter((row) => String(row['id']) === String(told[0]!['outbox_id']));
      expect(mail).toMatchObject([{ kind: 'leave-sick-ended', status: 'queued', to_address: 'hana@foundry.test' }]);
    });

    it('says nothing of a sickness in a notice or its mail', async () => {
      const text = JSON.stringify([await rows('notices'), await rows('outbox_messages')]).toLowerCase();
      for (const word of ['certificate', 'follow_up', 'influenza', 'diagnos']) expect(text, word).not.toContain(word);
      const subjects = (leaveMailManifest()['emailTemplates'] as { locales: Record<string, { subject: string }> }[]).map((one) => one.locales['en-US']!.subject.toLowerCase());
      for (const subject of subjects) expect(subject).not.toMatch(/sick|ill|certificate/);
    });

    describe('reading', () => {
      const read = (who: string, id: unknown) => w.send(who, 'POST', `/api/v1/leave/${w.connectionId}/notices/${String(id)}/read`);
      const seen = (who: string, id: unknown) => w.send(who, 'POST', `/api/v1/leave/${w.connectionId}/expiry/${String(id)}/seen`);
      const expiry = async (over: string) => {
        const column = over === 'sent' ? ", sent_at" : '';
        const value = over === 'sent' ? ", '2026-09-01 08:30:00'" : '';
        const key = `yearly:${String(PERSON.ann)}:${String(TYPE.annual)}:2026:${over}`;
        await w.rows(`INSERT INTO ${w.real('expiry_notices')} (employee_id, person_user_id, leave_type_id, source_year, kind, generation, at_risk, text, post_key${column}) VALUES ('${String(PERSON.ann)}', '${w.ids['ann']!}', '${String(TYPE.annual)}', 2026, 'yearly', 1, 3000, 'You have 3 days left.', '${key}'${value})`);
        return (await w.rows(`SELECT id FROM ${w.real('expiry_notices')} WHERE post_key = '${key}'`))[0]!['id'];
      };

      it('marks my notice read, once', async () => {
        const [notice] = await w.rows(`SELECT id FROM ${w.real('notices')} WHERE person_user_id = '${w.ids['max']!}' ORDER BY id`);
        const first = await read('max', notice!['id']);
        expect(said(first), first.body).toBe('ok');
        const at = (first.json() as { data: { read_at: string } }).data.read_at;
        expect(at).toMatch(/^2026-11-17/);
        expect((( await read('max', notice!['id'])).json() as { data: { read_at: string } }).data.read_at).toBe(at);
      });

      it('is nobody else\'s to mark', async () => {
        const [notice] = await w.rows(`SELECT id FROM ${w.real('notices')} WHERE person_user_id = '${w.ids['max']!}' ORDER BY id`);
        for (const who of ['ann', 'hana', 'owner']) expect(said(await read(who, notice!['id'])), who).toBe('404 NOT_FOUND');
        expect(said(await read('max', 999999))).toBe('404 NOT_FOUND');
        expect(said(await read('max', 'not-a-number'))).toBe('404 NOT_FOUND');
      });

      it('marks an expiry notice seen only once it was sent, and only by its person', async () => {
        const unsent = await expiry('unsent');
        expect(said(await seen('ann', unsent))).toBe('409 LEAVE_NOT_SENT');
        const sent = await expiry('sent');
        expect(said(await seen('bob', sent))).toBe('404 NOT_FOUND');
        expect(said(await seen('hana', sent))).toBe('404 NOT_FOUND');
        const reply = await seen('ann', sent);
        expect(said(reply), reply.body).toBe('ok');
        const at = (reply.json() as { data: { seen_at: string } }).data.seen_at;
        expect(((await seen('ann', sent)).json() as { data: { seen_at: string } }).data.seen_at).toBe(at);
      });

      describe('sending again', () => {
        const send = (who: string, id: unknown) => w.send(who, 'POST', `/api/v1/leave/${w.connectionId}/expiry/${String(id)}/send`);
        const mail = async (id: unknown) => w.rows(`SELECT kind, status, to_address, body_override FROM ${w.real('outbox_messages')} WHERE expiry_id = ${String(id)} ORDER BY id`);

        it('queues the stored words, in the person\'s name, and proves the first send', async () => {
          const id = await expiry('resend');
          const first = await send('hana', id);
          expect(said(first), first.body).toBe('ok');
          const at = (first.json() as { data: { sent_at: string } }).data.sent_at;
          expect(await mail(id)).toEqual([{ kind: 'leave-expiry', status: 'queued', to_address: 'ann@foundry.test', body_override: 'You have 3 days left.' }]);
          // Now it has been sent, its person can say they saw it.
          expect(said(await seen('ann', id))).toBe('ok');
          const again = await send('hana', id);
          expect(said(again), again.body).toBe('ok');
          expect((again.json() as { data: { sent_at: string } }).data.sent_at).toBe(at);
          expect(await mail(id)).toHaveLength(2);
          const [row] = await w.rows(`SELECT outbox_id FROM ${w.real('expiry_notices')} WHERE id = ${String(id)}`);
          const last = (await w.rows(`SELECT id FROM ${w.real('outbox_messages')} WHERE expiry_id = ${String(id)} ORDER BY id`)).at(-1)!;
          expect(String(row!['outbox_id'])).toBe(String(last['id']));
        });

        it('keeps the first date when sent again', async () => {
          const id = await expiry('sent-before');
          await w.rows(`UPDATE ${w.real('expiry_notices')} SET sent_at = '2026-09-01 08:30:00' WHERE id = ${String(id)}`);
          const reply = await send('hana', id);
          expect(said(reply), reply.body).toBe('ok');
          expect((reply.json() as { data: { sent_at: string } }).data.sent_at).toMatch(/^2026-09-01/);
        });

        it('is HR\'s alone', async () => {
          const id = await expiry('hr-only');
          expect(said(await send('ann', id))).toBe('403 LEAVE_NOT_DECIDER');
          expect(said(await send('max', id))).toBe('404 NOT_FOUND');
          expect(await mail(id)).toEqual([]);
        });

        it('says so when it cannot be queued, and records nothing', async () => {
          const id = await expiry('no-address');
          await w.rows(`UPDATE ${w.real('employees')} SET work_email = NULL WHERE id = ${String(PERSON.ann)}`);
          const box = (w.app as unknown as { outbox: { queueKindIn: unknown } }).outbox;
          const real = box.queueKindIn;
          box.queueKindIn = () => Promise.resolve(null);
          try {
            expect(said(await send('hana', id))).toBe('409 LEAVE_NOT_QUEUED');
          } finally {
            box.queueKindIn = real;
            await w.rows(`UPDATE ${w.real('employees')} SET work_email = 'ann@foundry.test' WHERE id = ${String(PERSON.ann)}`);
          }
          const [row] = await w.rows(`SELECT sent_at, outbox_id FROM ${w.real('expiry_notices')} WHERE id = ${String(id)}`);
          expect([row!['sent_at'], row!['outbox_id']]).toEqual([null, null]);
        });
      });
    });
  });
}
