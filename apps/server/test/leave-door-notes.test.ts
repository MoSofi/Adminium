// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE PERSON'S OWN WORDS go only to those who may see the type, on SQLite,
 * Postgres and MySQL: the person, a manager on days since they became it, and
 * HR. A cover, the next person up and a manager on days from before never
 * read the note or a change's reason: not on the card, not in the queue, and
 * not in a notice or what its mail is made from.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { LEGS, said } from './whole-server.helpers.js';
import { asking, awayToday, clearLeave, leaveDoorWorld, leaveMailManifest, PERSON, type LeaveWorld } from './leave-world.helpers.js';

const NOTE = 'Going to my chemo appointments';
const REASON = 'The hospital moved my chemo';
type Line = { id: string; proposal?: { reason: string | null } };

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`the person's notes [${dialect}]`, () => {
    let w: LeaveWorld;
    const door = (rest: string) => `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}${rest}`;
    const card = async (who: string, id: string) => {
      const reply = await w.get(who, door(`/${id}/card`));
      expect(reply.statusCode, `${who}: ${reply.body}`).toBe(200);
      return { raw: reply.body, data: (JSON.parse(reply.body) as { data: Record<string, unknown> & { proposal?: { reason: string | null } } }).data };
    };
    const queue = async (who: string) => {
      const reply = await w.get(who, door('/queue'));
      expect(reply.statusCode, reply.body).toBe(200);
      return { raw: reply.body, lines: (JSON.parse(reply.body) as { data: Line[] }).data };
    };
    /** Ann's leave, asked with a note in her own words. */
    const asked = async (over: Record<string, unknown> = {}) => {
      const reply = await w.ask('ann', asking(over));
      expect(reply.statusCode, reply.body).toBe(201);
      const id = String((JSON.parse(reply.body) as { data: { id: unknown } }).data.id);
      await w.rows(`INSERT INTO ${w.real('request_notes')} (request_id, body) VALUES ('${id}', '${NOTE}')`);
      return id;
    };
    /** The same, approved by Max, with a change asked for a reason in her words. */
    const changing = async () => {
      const id = await asked();
      const seen = (await card('max', id)).data;
      expect(said(await w.send('max', 'POST', door(`/${id}/decide`), { to: 'approved', seen: { status: 'pending', updated_at: seen['updated_at'] } }))).toBe('ok');
      const now = (await card('ann', id)).data;
      const reply = await w.send('ann', 'POST', door(`/${id}/change/ask`), { first_day: '2026-12-08', last_day: '2026-12-10', reason: REASON, seen: { status: 'approved', updated_at: now['updated_at'] } });
      expect(said(reply), reply.body).toBe('ok');
      return id;
    };
    const coverFor = (forWho: string, cover: string) => w.send('hana', 'POST', `/api/v1/leave/${w.connectionId}/covers`, { for_user_id: w.ids[forWho], cover_user_id: w.ids[cover], from_day: '2026-11-16', to_day: '2026-11-20' });
    const since = (day: string) => w.rows(`UPDATE ${w.real('employees')} SET manager_since = '${day}' WHERE id = ${String(PERSON.ann)}`);

    beforeAll(async () => {
      w = await leaveDoorWorld(dialect, leaveMailManifest());
      for (const who of ['max', 'ann', 'hana', 'cora', 'nia']) await w.rows(`UPDATE ${w.real('employees')} SET work_email = '${who}@foundry.test' WHERE user_id = '${w.ids[who]!}'`);
    }, 180_000);
    afterAll(async () => {
      await w?.close();
    });
    beforeEach(async () => {
      await w.rows(`DELETE FROM ${w.real('outbox_messages')}`);
      await clearLeave(w);
      await since('2020-01-01');
    });

    it('gives the note to the person, their manager and HR', async () => {
      const id = await asked();
      for (const who of ['ann', 'max', 'hana']) expect((await card(who, id)).data['note'], who).toBe(NOTE);
    });

    for (const [label, who, cover] of [['a cover', 'nia', true], ['the next person up', 'cora', false]] as const) {
      it(`never gives ${label} the note, on the card or anywhere it is told`, async () => {
        await awayToday(w, PERSON.max, 'max');
        if (cover) expect((await coverFor('max', 'nia')).statusCode).toBe(201);
        const id = await asked();
        const { data, raw } = await card(who, id);
        expect(data).toMatchObject({ as: cover ? 'cover' : 'next-up', may: ['approve', 'decline'] });
        expect(Object.keys(data)).not.toContain('note');
        expect(raw).not.toContain('chemo');
        const lines = await queue(who);
        expect(lines.lines.map((line) => line.id)).toEqual([id]);
        expect(lines.raw).not.toContain('chemo');
        // What its mail is made from: the notice, the outbox row it queued, and the request the notice names.
        const told = await w.rows(`SELECT * FROM ${w.real('notices')} WHERE person_user_id = '${w.ids[who]!}' AND request_id IS NOT NULL`);
        expect(told.map((one) => one['kind'])).toEqual(['asked']);
        const mail = await w.rows(`SELECT * FROM ${w.real('outbox_messages')} WHERE id = ${String(told[0]!['outbox_id'])}`);
        expect(mail).toMatchObject([{ kind: 'leave-asked', to_address: `${who}@foundry.test` }]);
        const request = await w.rows(`SELECT * FROM ${w.real('leave_requests')} WHERE id = ${id}`);
        expect(JSON.stringify([told, mail, request])).not.toContain('chemo');
      });

      it(`never gives ${label} a change's reason, on the card or in the queue`, async () => {
        const id = await changing();
        expect((await card('max', id)).data['proposal']).toMatchObject({ kind: 'change', reason: REASON });
        await awayToday(w, PERSON.max, 'max');
        if (cover) expect((await coverFor('max', 'nia')).statusCode).toBe(201);
        const { data, raw } = await card(who, id);
        expect(data).toMatchObject({ as: cover ? 'cover' : 'next-up', may: ['approve-change', 'decline-change'], proposal: { kind: 'change', reason: null } });
        expect(raw).not.toContain('chemo');
        const lines = await queue(who);
        expect(lines.lines).toMatchObject([{ id, proposal: { kind: 'change', reason: null } }]);
        expect(lines.raw).not.toContain('chemo');
      });
    }

    it('never gives a manager on days from before they became it the note or a reason', async () => {
      const id = await changing();
      await w.rows(`UPDATE ${w.real('leave_requests')} SET leave_type_id = '5' WHERE id = ${id}`);
      await since('2026-12-08');
      const { data, raw } = await card('max', id);
      expect(data).toMatchObject({ as: 'manager', label: 'Time off', proposal: { reason: null } });
      expect(Object.keys(data)).not.toContain('note');
      expect(raw).not.toContain('chemo');
      expect((await queue('max')).raw).not.toContain('chemo');
      // HR and the person still read both.
      for (const who of ['ann', 'hana']) expect((await card(who, id)).data).toMatchObject({ note: NOTE, proposal: { reason: REASON } });
    });
  });
}
