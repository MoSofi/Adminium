// SPDX-License-Identifier: AGPL-3.0-only
/**
 * SICKNESS, on SQLite, Postgres and MySQL. A report always goes in and takes
 * the slot, while the leave it displaced keeps charging until HR hands the day
 * back; the report is extended and ended a day at a time.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { LEGS, said } from './whole-server.helpers.js';
import { asking, leaveWorld, PERSON, TYPE, type LeaveWorld } from './leave-world.helpers.js';

interface Card {
  id: string;
  status: string;
  first_day: string | null;
  last_day: string | null;
  units: number;
  updated_at: string | null;
}

let keys = 0;
const key = () => `leave-sick-report-key-${String((keys += 1)).padStart(6, '0')}`;

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`sickness [${dialect}]`, () => {
    let w: LeaveWorld;
    const base = () => `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}`;
    const report = (who: string, body: Record<string, unknown> = {}) => w.send(who, 'POST', `${base()}/sick`, { first_day: '2026-11-17', client_key: key(), ...body });
    const verb = (who: string, id: string, name: string, body: Record<string, unknown>) => w.send(who, 'POST', `${base()}/${id}/${name}`, body);
    const card = (reply: { body: string }) => (JSON.parse(reply.body) as { data: Card }).data;
    const seenOf = (one: Card) => ({ status: one.status, updated_at: one.updated_at });
    /** An event's data as the engine keeps it: SQLite keeps JSON as text. */
    const said$ = (data: unknown): string => JSON.stringify(typeof data === 'string' ? JSON.parse(data) : data);
    const rows = (where: string) => w.rows(`SELECT * FROM ${w.real('leave_days')} WHERE ${where} ORDER BY id`);
    const used = async (person: number) => (await w.rows(`SELECT used FROM ${w.real('leave_lots')} WHERE employee_id = '${String(person)}'`)).reduce((sum, row) => sum + Number(row['used']), 0);
    const approved = async (who: 'ann' | 'bob', first: string, last: string) => {
      const reply = await w.ask(who, asking({ employee_id: PERSON[who], first_day: first, last_day: last }));
      expect(reply.statusCode, reply.body).toBe(201);
      const id = String((JSON.parse(reply.body) as { data: { id: unknown } }).data.id);
      await w.rows(`UPDATE ${w.real('leave_requests')} SET status = 'approved' WHERE id = ${id}`);
      await w.rows(`UPDATE ${w.real('leave_days')} SET state = 'approved' WHERE request_id = '${id}'`);
      return id;
    };

    beforeAll(async () => {
      w = await leaveWorld(dialect);
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });
    beforeEach(async () => {
      for (const ref of ['sick_records', 'leave_day_lots', 'leave_entries', 'notices', 'request_events', 'leave_days', 'leave_lots', 'leave_balances', 'leave_requests']) await w.rows(`DELETE FROM ${w.real(ref)}`);
    });

    describe('the report', () => {
      it('goes in as reported, running to today, and tells the manager', async () => {
        const reply = await report('ann');
        expect(reply.statusCode, reply.body).toBe(201);
        expect(card(reply)).toMatchObject({ status: 'reported', first_day: '2026-11-17', last_day: '2026-11-17', units: 1000 });
        expect((await rows(`employee_id = '${String(PERSON.ann)}'`)).map((row) => [row['state'], Number(row['live'])])).toEqual([['reported', 1], ['reported', 1]]);
        const told = await w.rows(`SELECT person_user_id, reason FROM ${w.real('notices')} WHERE kind = 'sick-reported'`);
        expect(told).toEqual([{ person_user_id: w.ids['max'], reason: 'manager' }]);
      });

      it('takes the slot from approved leave, which keeps charging', async () => {
        const leave = await approved('ann', '2026-11-16', '2026-11-18');
        expect(await used(PERSON.ann)).toBe(3000);
        const reply = await report('ann');
        expect(reply.statusCode, reply.body).toBe(201);
        const taken = await rows(`request_id = '${leave}' AND day = '2026-11-17'`);
        expect(taken.map((row) => [row['state'], row['live'], row['returned_at']])).toEqual([['displaced', null, null], ['displaced', null, null]]);
        expect(await used(PERSON.ann)).toBe(3000);
        const others = await rows(`request_id = '${leave}' AND day <> '2026-11-17'`);
        expect(others.every((row) => Number(row['live']) === 1)).toBe(true);
      });

      it('takes the slot from a request still waiting too', async () => {
        const reply = await w.ask('ann', asking({ first_day: '2026-11-17', last_day: '2026-11-17' }));
        const id = String((JSON.parse(reply.body) as { data: { id: unknown } }).data.id);
        expect((await report('ann')).statusCode).toBe(201);
        expect((await rows(`request_id = '${id}'`)).every((row) => row['state'] === 'displaced')).toBe(true);
      });

      it('may be made by the manager or HR, and by nobody else', async () => {
        expect((await report('max', { employee_id: PERSON.ann })).statusCode).toBe(201);
        await w.rows(`DELETE FROM ${w.real('leave_days')}`);
        expect((await report('hana', { employee_id: PERSON.ann, first_day: '2026-11-16' })).statusCode).toBe(201);
        await w.rows(`DELETE FROM ${w.real('leave_days')}`);
        expect(said(await report('bob', { employee_id: PERSON.ann }))).toBe('404 NOT_FOUND');
      });

      it('answers the first row to a repeat, and writes nothing more', async () => {
        const client_key = key();
        const first = await report('ann', { client_key });
        expect(first.statusCode, first.body).toBe(201);
        const again = await report('ann', { client_key });
        expect(again.statusCode, again.body).toBe(200);
        expect(card(again).id).toBe(card(first).id);
        expect(await rows(`employee_id = '${String(PERSON.ann)}'`)).toHaveLength(2);
        expect(await w.rows(`SELECT id FROM ${w.real('notices')}`)).toHaveLength(1);
      });

      it('makes one report of two sent together', async () => {
        const client_key = key();
        const replies = await Promise.all([report('ann', { client_key }), report('ann', { client_key })]);
        expect(replies.map((reply) => reply.statusCode).sort()).toEqual([200, 201]);
        expect(await w.rows(`SELECT id FROM ${w.real('leave_requests')}`)).toHaveLength(1);
      });

      it('does not stack on a sick day, nor run ahead of today', async () => {
        expect((await report('ann')).statusCode).toBe(201);
        expect(said(await report('ann'))).toBe('409 LEAVE_OVERLAP');
        expect(said(await report('bob', { first_day: '2026-11-18' }))).toBe('422 VALIDATION_FAILED');
      });

      it('counts only the days worked since it began', async () => {
        const reply = await report('ann', { first_day: '2026-11-15' });
        expect(reply.statusCode, reply.body).toBe(201);
        expect(card(reply).units).toBe(2000);
      });

      it('says on its event why each one told was, and never who', async () => {
        const made = card(await report('ann'));
        const [event] = await w.rows(`SELECT data FROM ${w.real('request_events')} WHERE request_id = '${made.id}' AND kind = 'sick-reported'`);
        const data = (typeof event!['data'] === 'string' ? JSON.parse(event!['data']) : event!['data']) as Record<string, unknown>;
        expect(data).toEqual({ units: 1000, told: ['manager'] });
        // The person reads it on their own card, by role alone.
        const own = JSON.parse((await w.get('ann', `${base()}/${made.id}/card`)).body) as { data: { events: { kind: string; data: unknown }[] } };
        expect(own.data.events.find((one) => one.kind === 'sick-reported')?.data).toEqual({ units: 1000, told: ['manager'] });
        expect(JSON.stringify(own.data.events)).not.toContain(String(w.ids['max']));
      });

      it('says HR was told while the manager is away', async () => {
        await w.rows(`INSERT INTO ${w.real('leave_days')} (employee_id, person_user_id, leave_type_id, day, part, units, live, state, kind) VALUES ('${String(PERSON.max)}', '${w.ids['max']!}', '${String(TYPE.annual)}', '2026-11-17', 'am', 500, 1, 'approved', 'leave')`);
        const made = card(await report('ann'));
        const [event] = await w.rows(`SELECT data FROM ${w.real('request_events')} WHERE request_id = '${made.id}' AND kind = 'sick-reported'`);
        expect(said$(event!['data'])).toContain('"told":["hr"]');
      });

      it('never tells a cover', async () => {
        await w.rows(`INSERT INTO ${w.real('leave_days')} (employee_id, person_user_id, leave_type_id, day, part, units, live, state, kind) VALUES ('${String(PERSON.max)}', '${w.ids['max']!}', '${String(TYPE.annual)}', '2026-11-17', 'am', 500, 1, 'approved', 'leave')`);
        await w.rows(`INSERT INTO ${w.real('covers')} (for_user_id, cover_user_id, from_day, to_day) VALUES ('${w.ids['max']!}', '${w.ids['bob']!}', '2026-11-16', '2026-11-20')`);
        expect((await report('ann')).statusCode).toBe(201);
        const told = await w.rows(`SELECT person_user_id FROM ${w.real('notices')}`);
        expect(told).toEqual([{ person_user_id: w.ids['hana'] }]);
        await w.rows(`DELETE FROM ${w.real('covers')}`);
      });

      it('gives its slots back when it is withdrawn', async () => {
        const leave = await approved('ann', '2026-11-17', '2026-11-17');
        const made = card(await report('ann'));
        const reply = await verb('hana', made.id, 'withdraw', { reason: 'Reported by mistake', seen: seenOf(made) });
        expect(said(reply), reply.body).toBe('ok');
        expect((await rows(`request_id = '${leave}'`)).map((row) => [row['state'], Number(row['live'])])).toEqual([['approved', 1], ['approved', 1]]);
        expect((await rows(`request_id = '${made.id}'`)).every((row) => row['live'] === null)).toBe(true);
      });
    });

    describe('a day at a time', () => {
      /** A report that began on Monday and so far runs to Monday. */
      const open = async () => {
        const made = card(await report('ann', { first_day: '2026-11-16' }));
        await w.rows(`DELETE FROM ${w.real('leave_days')} WHERE request_id = '${made.id}' AND day = '2026-11-17'`);
        await w.rows(`UPDATE ${w.real('leave_requests')} SET last_day = '2026-11-16', units = 1000 WHERE id = ${made.id}`);
        return { ...made, last_day: '2026-11-16', units: 1000 };
      };

      it('extends to the next day, and takes that day\'s slot', async () => {
        const leave = await approved('ann', '2026-11-17', '2026-11-17');
        const made = await open();
        const reply = await verb('ann', made.id, 'sick/extend', { day: '2026-11-17', seen: seenOf(made) });
        expect(said(reply), reply.body).toBe('ok');
        expect(card(reply)).toMatchObject({ status: 'reported', last_day: '2026-11-17', units: 2000 });
        expect((await rows(`request_id = '${leave}'`)).every((row) => row['state'] === 'displaced' && row['live'] === null)).toBe(true);
        expect(await rows(`request_id = '${made.id}'`)).toHaveLength(4);
      });

      it('refuses a day already covered, one ahead of today, or a working day skipped', async () => {
        const made = await open();
        const seen = seenOf(made);
        for (const day of ['2026-11-16', '2026-11-18']) expect(said(await verb('ann', made.id, 'sick/extend', { day, seen })), day).toBe('422 VALIDATION_FAILED');
        const earlier = card(await report('bob', { first_day: '2026-11-12' }));
        await w.rows(`DELETE FROM ${w.real('leave_days')} WHERE request_id = '${earlier.id}' AND day > '2026-11-12'`);
        await w.rows(`UPDATE ${w.real('leave_requests')} SET last_day = '2026-11-12', units = 1000 WHERE id = ${earlier.id}`);
        expect(said(await verb('bob', earlier.id, 'sick/extend', { day: '2026-11-16', seen: seenOf(earlier) }))).toBe('422 VALIDATION_FAILED');
      });

      it('steps over days not worked', async () => {
        const friday = card(await report('bob', { first_day: '2026-11-13' }));
        await w.rows(`DELETE FROM ${w.real('leave_days')} WHERE request_id = '${friday.id}' AND day > '2026-11-13'`);
        await w.rows(`UPDATE ${w.real('leave_requests')} SET last_day = '2026-11-13', units = 1000 WHERE id = ${friday.id}`);
        const reply = await verb('bob', friday.id, 'sick/extend', { day: '2026-11-16', seen: seenOf(friday) });
        expect(said(reply), reply.body).toBe('ok');
        expect(card(reply)).toMatchObject({ last_day: '2026-11-16', units: 2000 });
      });

      it('ends on a day, gives the later slots back, and keeps what was displaced before it', async () => {
        const leave = await approved('ann', '2026-11-16', '2026-11-17');
        const made = card(await report('ann', { first_day: '2026-11-16' }));
        const reply = await verb('max', made.id, 'sick/end', { day: '2026-11-16', seen: seenOf(made) });
        expect(said(reply), reply.body).toBe('ok');
        expect(card(reply)).toMatchObject({ status: 'closed', last_day: '2026-11-16', units: 1000 });
        expect((await rows(`request_id = '${leave}' AND day = '2026-11-17'`)).map((row) => [row['state'], Number(row['live'])])).toEqual([['approved', 1], ['approved', 1]]);
        expect((await rows(`request_id = '${leave}' AND day = '2026-11-16'`)).every((row) => row['state'] === 'displaced')).toBe(true);
        expect(await used(PERSON.ann)).toBe(2000);
      });

      it('tells whoever was told of the report that it ended, and says so on its event', async () => {
        const made = card(await report('ann', { first_day: '2026-11-16' }));
        // Max goes away after hearing of it: the end still goes to him, as the report did.
        await w.rows(`INSERT INTO ${w.real('leave_days')} (employee_id, person_user_id, leave_type_id, day, part, units, live, state, kind) VALUES ('${String(PERSON.max)}', '${w.ids['max']!}', '${String(TYPE.annual)}', '2026-11-17', 'am', 500, 1, 'approved', 'leave')`);
        expect(said(await verb('ann', made.id, 'sick/end', { day: '2026-11-16', seen: seenOf(made) }))).toBe('ok');
        const told = await w.rows(`SELECT person_user_id, reason, post_key FROM ${w.real('notices')} WHERE request_id = '${made.id}' AND kind = 'sick-ended'`);
        expect(told).toEqual([{ person_user_id: w.ids['max'], reason: 'manager', post_key: `sick-ended:${made.id}:-:${String(PERSON.max)}:manager` }]);
        const [event] = await w.rows(`SELECT data FROM ${w.real('request_events')} WHERE request_id = '${made.id}' AND kind = 'sick-ended'`);
        expect(said$(event!['data'])).toContain('"told":["manager"]');
      });

      it('does not tell the one who ended it of their own move', async () => {
        const made = card(await report('ann', { first_day: '2026-11-16' }));
        expect(said(await verb('max', made.id, 'sick/end', { day: '2026-11-16', seen: seenOf(made) }))).toBe('ok');
        expect(await w.rows(`SELECT id FROM ${w.real('notices')} WHERE request_id = '${made.id}' AND kind = 'sick-ended'`)).toEqual([]);
        const [event] = await w.rows(`SELECT data FROM ${w.real('request_events')} WHERE request_id = '${made.id}' AND kind = 'sick-ended'`);
        expect(said$(event!['data'])).toContain('"told":[]');
      });

      it('holds who may, the day, and what was seen', async () => {
        const made = await open();
        const seen = seenOf(made);
        expect(said(await verb('bob', made.id, 'sick/extend', { day: '2026-11-17', seen }))).toBe('404 NOT_FOUND');
        expect(said(await verb('bob', made.id, 'sick/end', { day: '2026-11-16', seen }))).toBe('404 NOT_FOUND');
        expect(said(await verb('ann', made.id, 'sick/end', { day: '2026-11-15', seen }))).toBe('422 VALIDATION_FAILED');
        expect(said(await verb('ann', made.id, 'sick/end', { day: '2026-11-17', seen }))).toBe('422 VALIDATION_FAILED');
        expect(said(await verb('ann', made.id, 'sick/extend', { day: '2026-11-17', seen: { ...seen, updated_at: '2020-01-01T00:00:00.000Z' } }))).toBe('409 LEAVE_MOVED');
      });

      it('refuses a look from before a move made in the same second, whole seconds and all', async () => {
        const made = await open();
        const before = seenOf(made);
        // The clock stands still: both moves land in the same second, as two taps would on MySQL.
        const extended = await verb('ann', made.id, 'sick/extend', { day: '2026-11-17', seen: before });
        expect(said(extended), extended.body).toBe('ok');
        expect(Date.parse(card(extended).updated_at!)).toBeGreaterThan(Date.parse(before.updated_at!));
        expect(said(await verb('max', made.id, 'sick/end', { day: '2026-11-16', seen: before }))).toBe('409 LEAVE_MOVED');
        expect(said(await verb('max', made.id, 'sick/end', { day: '2026-11-16', seen: seenOf(card(extended)) }))).toBe('ok');
      });

      it('does not extend a report that has ended', async () => {
        const made = await open();
        const ended = await verb('ann', made.id, 'sick/end', { day: '2026-11-16', seen: seenOf(made) });
        expect(said(ended), ended.body).toBe('ok');
        expect(said(await verb('ann', made.id, 'sick/extend', { day: '2026-11-17', seen: seenOf(card(ended)) }))).toBe('403 LEAVE_NOT_DECIDER');
      });
    });

    describe('HR hands the days back', () => {
      const displaced = async () => {
        const leave = await approved('ann', '2026-11-17', '2026-11-17');
        const made = card(await report('ann'));
        const ids = (await rows(`request_id = '${leave}'`)).map((row) => String(row['id']));
        return { leave, made, ids };
      };

      it('returns the days, and tells the person', async () => {
        const { made, ids } = await displaced();
        expect(await used(PERSON.ann)).toBe(1000);
        const reply = await verb('hana', made.id, 'sick/confirm-return', { day_ids: ids });
        expect(said(reply), reply.body).toBe('ok');
        expect(await used(PERSON.ann)).toBe(0);
        const told = await w.rows(`SELECT person_user_id FROM ${w.real('notices')} WHERE kind = 'returned'`);
        expect(told).toEqual([{ person_user_id: w.ids['ann'] }]);
      });

      it('moves nothing until then, and charges stay', async () => {
        await displaced();
        expect(await used(PERSON.ann)).toBe(1000);
      });

      it('is HR\'s alone, and never their own', async () => {
        const { made, ids } = await displaced();
        expect(said(await verb('ann', made.id, 'sick/confirm-return', { day_ids: ids }))).toBe('403 LEAVE_NOT_DECIDER');
        expect(said(await verb('max', made.id, 'sick/confirm-return', { day_ids: ids }))).toBe('403 LEAVE_NOT_DECIDER');
        expect(said(await verb('bob', made.id, 'sick/confirm-return', { day_ids: ids }))).toBe('404 NOT_FOUND');
        expect(await used(PERSON.ann)).toBe(1000);
        const own = card(await report('hana'));
        const row = (await rows(`request_id = '${own.id}'`))[0]!;
        expect(said(await verb('hana', own.id, 'sick/confirm-return', { day_ids: [String(row['id'])] }))).toBe('403 LEAVE_NOT_DECIDER');
      });

      it('takes only days this report displaced, once', async () => {
        const { made, ids } = await displaced();
        const own = (await rows(`request_id = '${made.id}'`)).map((row) => String(row['id']));
        expect(said(await verb('hana', made.id, 'sick/confirm-return', { day_ids: own }))).toBe('422 VALIDATION_FAILED');
        expect(said(await verb('hana', made.id, 'sick/confirm-return', { day_ids: ['999999'] }))).toBe('422 VALIDATION_FAILED');
        expect(said(await verb('hana', made.id, 'sick/confirm-return', { day_ids: ids }))).toBe('ok');
        expect(said(await verb('hana', made.id, 'sick/confirm-return', { day_ids: ids }))).toBe('422 VALIDATION_FAILED');
      });

      it('needs a certificate on a German policy', async () => {
        await w.rows(`UPDATE ${w.real('policy_groups')} SET preset = 'germany'`);
        try {
          const { made, ids } = await displaced();
          expect(said(await verb('hana', made.id, 'sick/confirm-return', { day_ids: ids }))).toBe('422 LEAVE_CERTIFICATE');
          expect(await used(PERSON.ann)).toBe(1000);
          expect(said(await verb('hana', made.id, 'sick/confirm-return', { day_ids: ids, certificate: true }))).toBe('ok');
          expect(await used(PERSON.ann)).toBe(0);
        } finally {
          await w.rows(`UPDATE ${w.real('policy_groups')} SET preset = 'england-wales'`);
        }
      });
    });

    describe('what is said of a sickness', () => {
      const SECRET = 'Influenza, Dr Weber';
      const dataUrl = (ref: string) => `/api/v1/data/${w.connectionId}/${w.t(ref)}`;
      const record = async (id: string) => (await w.rows(`SELECT * FROM ${w.real('sick_records')} WHERE request_id = '${id}'`))[0];
      const confirmed = async () => {
        const leave = await approved('ann', '2026-11-17', '2026-11-17');
        const made = card(await report('ann'));
        const ids = (await rows(`request_id = '${leave}'`)).map((row) => String(row['id']));
        const reply = await verb('hana', made.id, 'sick/confirm-return', { day_ids: ids, certificate: true, follow_up_on: '2026-12-01', note: SECRET });
        expect(said(reply), reply.body).toBe('ok');
        expect(reply.body).not.toContain(SECRET);
        return made;
      };
      const events = (id: string) => w.rows(`SELECT * FROM ${w.real('request_events')} WHERE request_id = '${id}'`);
      const clean = (rowsToCheck: readonly unknown[]) => {
        const text = JSON.stringify(rowsToCheck);
        for (const word of [SECRET, 'certificate', 'follow_up', '2026-12-01']) expect(text, word).not.toContain(word);
      };

      beforeEach(async () => {
        await w.rows(`DELETE FROM ${w.real('sick_records')}`);
      });

      it('makes one record per report', async () => {
        const made = card(await report('ann'));
        expect(await record(made.id)).toMatchObject({ request_id: made.id, employee_id: String(PERSON.ann), certificate_on: null, follow_up_on: null, note: null });
        expect(await w.rows(`SELECT id FROM ${w.real('sick_records')}`)).toHaveLength(1);
      });

      it('keeps the certificate, the follow-up and the note there', async () => {
        const made = await confirmed();
        const row = (await record(made.id))!;
        expect(String(row['certificate_on']).length).toBeGreaterThan(0);
        expect(row['certificate_on']).not.toBeNull();
        expect(row['follow_up_on']).not.toBeNull();
        expect(row['note']).toBe(SECRET);
      });

      it('puts none of it on an event or a notice', async () => {
        const made = await confirmed();
        clean(await events(made.id));
        clean(await w.rows(`SELECT * FROM ${w.real('notices')}`));
      });

      it('shows it to HR, and to no colleague, manager, cover or the person through the data door', async () => {
        const made = await confirmed();
        await w.rows(`INSERT INTO ${w.real('covers')} (for_user_id, cover_user_id, from_day, to_day) VALUES ('${w.ids['max']!}', '${w.ids['bob']!}', '2026-11-16', '2026-11-20')`);
        try {
          const hr = await w.get('hana', dataUrl('sick_records'));
          expect(said(hr), hr.body).toBe('ok');
          expect(hr.body).toContain(SECRET);
          for (const who of ['ann', 'max', 'bob']) {
            const reply = await w.get(who, dataUrl('sick_records'));
            expect(reply.statusCode, `${who}: ${reply.body}`).toBe(403);
            expect(reply.body).not.toContain(SECRET);
          }
          // Who reads events reads nothing of it there.
          const asHr = await w.get('hana', `${dataUrl('request_events')}?limit=200`);
          expect(said(asHr), asHr.body).toBe('ok');
          clean([asHr.body]);
          expect(await events(made.id)).not.toHaveLength(0);
        } finally {
          await w.rows(`DELETE FROM ${w.real('covers')}`);
        }
      });

      it('keeps why a report was withdrawn off its event too', async () => {
        const made = card(await report('ann'));
        const reply = await verb('hana', made.id, 'withdraw', { reason: SECRET, seen: seenOf(made) });
        expect(said(reply), reply.body).toBe('ok');
        clean(await events(made.id));
        expect((await record(made.id))!['note']).toBe(SECRET);
      });

      it('keeps the reason for a past sickness off its event too', async () => {
        const reply = await w.send('hana', 'POST', `${base()}/record-past`, { employee_id: PERSON.ann, type: TYPE.sick, first_day: '2026-11-02', last_day: '2026-11-02', reason: SECRET });
        expect(reply.statusCode, reply.body).toBe(201);
        const id = card(reply).id;
        clean(await events(id));
        expect((await record(id))!['note']).toBe(SECRET);
      });

      it('accepts a certificate already on file on a German policy', async () => {
        await w.rows(`UPDATE ${w.real('policy_groups')} SET preset = 'germany'`);
        try {
          const leave = await approved('ann', '2026-11-16', '2026-11-17');
          const made = card(await report('ann', { first_day: '2026-11-16' }));
          const ids = (await rows(`request_id = '${leave}'`)).map((row) => String(row['id']));
          expect(said(await verb('hana', made.id, 'sick/confirm-return', { day_ids: ids.slice(0, 2), certificate: true }))).toBe('ok');
          expect(said(await verb('hana', made.id, 'sick/confirm-return', { day_ids: ids.slice(2) }))).toBe('ok');
        } finally {
          await w.rows(`UPDATE ${w.real('policy_groups')} SET preset = 'england-wales'`);
        }
      });
    });
  });
}
