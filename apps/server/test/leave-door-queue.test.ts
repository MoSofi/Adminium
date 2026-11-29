// SPDX-License-Identifier: AGPL-3.0-only
/** What waits for me: `decidersOf` over a written-out keyset, on SQLite, Postgres and MySQL. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { LEGS, said } from './whole-server.helpers.js';
import { asking, awayToday, clearLeave, leaveDoorWorld, PERSON, TYPE, type LeaveWorld } from './leave-world.helpers.js';

interface Line {
  id: string;
  as: string;
  may: string[];
  type?: { code: string };
  label?: string;
  proposal?: unknown;
  askedAt?: string | null;
  why?: string;
  secondStep?: true;
  step?: number | null;
}
interface Queue {
  data: Line[];
  nextCursor: string | null;
  badge?: string;
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`the queue [${dialect}]`, () => {
    let w: LeaveWorld;
    const door = (rest: string) => `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}${rest}`;
    const read = async (who: string, query = ''): Promise<Queue> => {
      const reply = await w.get(who, door(`/queue${query}`));
      expect(reply.statusCode, reply.body).toBe(200);
      return JSON.parse(reply.body) as Queue;
    };
    const make = async (over: Record<string, unknown> = {}, who = 'ann') => {
      const reply = await w.ask(who, asking(over));
      expect(reply.statusCode, reply.body).toBe(201);
      return JSON.parse(reply.body) as { data: { id: unknown; updated_at: string } };
    };
    /** Requests straight in the table, with no days: only the queue reads them here. */
    const bulk = async (count: number, employee: number) => {
      const stamp = "'2026-11-10 08:00:00'";
      for (let at = 0; at < count; at += 200) {
        const rows = Array.from({ length: Math.min(200, count - at) }, () => `(${String(employee)}, '${w.ids['ann']!}', ${String(TYPE.annual)}, '2026-12-07', '2026-12-07', 'full', 'full', 'pending', 1, 1000, ${stamp}, ${stamp})`);
        await w.rows(`INSERT INTO ${w.real('leave_requests')} (employee_id, person_user_id, leave_type_id, first_day, last_day, first_part, last_part, status, step, units, asked_at, updated_at) VALUES ${rows.join(', ')}`);
      }
    };

    beforeAll(async () => {
      w = await leaveDoorWorld(dialect);
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });
    beforeEach(async () => {
      await clearLeave(w);
    });

    it('holds what I decide, and nobody else\'s', async () => {
      const mine = await make();
      const bobs = await make({ employee_id: PERSON.bob }, 'bob');
      const max = await read('max');
      expect(max.data.map((line) => line.id).sort()).toEqual([String(mine.data.id), String(bobs.data.id)].sort());
      expect(max.badge).toBe('2');
      expect(max.data[0]).toMatchObject({ as: 'manager', may: ['approve', 'decline'], type: { code: 'annual' } });
      for (const who of ['ann', 'bob', 'ned', 'cora', 'nia']) expect((await read(who)).data, who).toEqual([]);
    });

    it('does not hold HR\'s stepping in: that is the card\'s, not what waits for them', async () => {
      await make();
      expect((await read('hana')).data).toEqual([]);
    });

    it('moves to a cover while the manager is away, with no type', async () => {
      await make();
      await w.rows(`INSERT INTO ${w.real('covers')} (for_user_id, cover_user_id, from_day, to_day) VALUES ('${w.ids['max']!}', '${w.ids['nia']!}', '2026-11-16', '2026-11-20')`);
      await awayToday(w, PERSON.max, 'max');
      const nia = await w.get('nia', door('/queue'));
      const [line] = (JSON.parse(nia.body) as Queue).data;
      expect(line).toMatchObject({ as: 'cover', label: 'Time off' });
      expect(line!.type).toBeUndefined();
      expect(nia.body).not.toMatch(/annual|leave_type|balance/);
      expect((await read('max')).data).toEqual([]);
    });

    it('holds a change waiting to be decided', async () => {
      const row = await make();
      const approved = await w.send('max', 'POST', door(`/${String(row.data.id)}/decide`), { to: 'approved', seen: { status: 'pending', updated_at: row.data.updated_at } });
      expect(said(approved)).toBe('ok');
      const after = JSON.parse(approved.body) as { data: { updated_at: string } };
      const asked = await w.send('ann', 'POST', door(`/${String(row.data.id)}/change/ask`), { first_day: '2026-12-14', last_day: '2026-12-15', seen: { status: 'approved', updated_at: after.data.updated_at } });
      expect(said(asked), asked.body).toBe('ok');
      const [line] = (await read('max')).data;
      expect(line).toMatchObject({ may: ['approve-change', 'decline-change'], proposal: { first_day: '2026-12-14', last_day: '2026-12-15' } });
    });

    it('says when each was asked, why it waits for me, and whether a second step follows', async () => {
      const short = await make();
      const long = await make({ first_day: '2026-12-14', last_day: '2026-12-21' });
      const max = (await read('max')).data;
      const lineOf = (id: unknown) => max.find((line) => line.id === String(id))!;
      expect(lineOf(short.data.id)).toMatchObject({ why: 'decider' });
      expect(lineOf(short.data.id).secondStep).toBeUndefined();
      expect(lineOf(long.data.id)).toMatchObject({ why: 'decider', secondStep: true });
      for (const line of max) expect(line.askedAt).toMatch(/^2026-11-17T09:4/);
      const first = await w.send('max', 'POST', door(`/${String(long.data.id)}/decide`), { to: 'approved', seen: { status: 'pending', updated_at: long.data.updated_at } });
      expect(said(first), first.body).toBe('ok');
      const [hr] = (await read('hana')).data;
      expect(hr).toMatchObject({ id: String(long.data.id), as: 'hr', why: 'hr', step: 2 });
      expect(hr!.secondStep).toBeUndefined();
      // Moved up while the manager is away; and to a cover once one is named.
      await awayToday(w, PERSON.max, 'max');
      expect((await read('cora')).data.map((line) => line.why)).toEqual(['next-up']);
      await w.rows(`INSERT INTO ${w.real('covers')} (for_user_id, cover_user_id, from_day, to_day) VALUES ('${w.ids['max']!}', '${w.ids['nia']!}', '2026-11-16', '2026-11-20')`);
      expect((await read('nia')).data.map((line) => line.why)).toEqual(['cover']);
    });

    it('says what a change asks for, its reason and when it was asked', async () => {
      const row = await make();
      const approved = await w.send('max', 'POST', door(`/${String(row.data.id)}/decide`), { to: 'approved', seen: { status: 'pending', updated_at: row.data.updated_at } });
      const after = JSON.parse(approved.body) as { data: { updated_at: string } };
      const asked = await w.send('ann', 'POST', door(`/${String(row.data.id)}/change/ask`), { cancel: true, reason: 'Trip called off', seen: { status: 'approved', updated_at: after.data.updated_at } });
      expect(said(asked), asked.body).toBe('ok');
      const [line] = (await read('max')).data;
      expect(line!.proposal).toEqual({ kind: 'cancel', cancel: true, first_day: null, last_day: null, first_part: null, last_part: null, reason: 'Trip called off', askedAt: expect.stringMatching(/^2026-11-17T09:4/) as unknown });
    });

    it('pages through ties on the same instant, each row once', async () => {
      await bulk(7, PERSON.ann);
      const seen: string[] = [];
      let cursor: string | null = null;
      let pages = 0;
      do {
        const page: Queue = await read('max', `?limit=3${cursor === null ? '' : `&cursor=${cursor}`}`);
        expect(page.badge === undefined).toBe(cursor !== null);
        seen.push(...page.data.map((line) => line.id));
        cursor = page.nextCursor;
        pages += 1;
      } while (cursor !== null && pages < 5);
      expect(pages).toBe(3);
      expect(new Set(seen).size).toBe(7);
    });

    it('reads a row never stamped, once, before the rest', async () => {
      await bulk(2, PERSON.ann);
      await w.rows(`UPDATE ${w.real('leave_requests')} SET asked_at = NULL WHERE id = (SELECT id FROM (SELECT MAX(id) AS id FROM ${w.real('leave_requests')}) AS newest)`);
      const first = await read('max', '?limit=1');
      expect(first.nextCursor).not.toBeNull();
      const second = await read('max', `?limit=1&cursor=${first.nextCursor!}`);
      expect(new Set([first.data[0]!.id, second.data[0]!.id]).size).toBe(2);
      expect(second.nextCursor).toBeNull();
    });

    it('stops the badge at 99+', async () => {
      await bulk(120, PERSON.ann);
      const page = await read('max', '?limit=5');
      expect(page.data).toHaveLength(5);
      expect(page.badge).toBe('99+');
      expect(page.nextCursor).not.toBeNull();
    });

    it('looks at 1,000 rows a call and says where to go on from', async () => {
      await bulk(1010, PERSON.ann);
      const first = await read('nia');
      expect(first.data).toEqual([]);
      expect(first.nextCursor).not.toBeNull();
      const second = await read('nia', `?cursor=${first.nextCursor!}`);
      expect(second.data).toEqual([]);
      expect(second.nextCursor).toBeNull();
    });

    it('refuses a made-up place', async () => {
      expect((await w.get('max', door('/queue?cursor=not-a-place'))).statusCode).toBe(422);
    });
  });
}
