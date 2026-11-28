// SPDX-License-Identifier: AGPL-3.0-only
/**
 * EVERY VERB ANSWERS TO THE CARD, on SQLite, Postgres and MySQL. For each
 * state a request can be moved from, each role reads its card, and every verb
 * is sent as that role with what the row is now: one the card offers goes
 * through to the verb's own judgement; one it does not is refused as not
 * theirs to do (403) to somebody with a card, and as not there (404) to
 * anybody without one, never as a row that moved.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { LEGS, said, type Reply } from './whole-server.helpers.js';
import { asking, awayToday, clearLeave, leaveDoorWorld, PERSON, type LeaveWorld } from './leave-world.helpers.js';

type Role = 'person' | 'manager' | 'cover' | 'next-up' | 'hr' | 'stranger';
type State = 'pending' | 'approved' | 'signed' | 'changing' | 'reported';

/** Who plays each role, and who decides while they are asked: a cover and the next person up only while Max is away. */
const PLAYED: Record<Role, { who: string; manager: 'here' | 'cover' | 'next-up' }> = {
  person: { who: 'ann', manager: 'here' },
  manager: { who: 'max', manager: 'here' },
  cover: { who: 'nia', manager: 'cover' },
  'next-up': { who: 'cora', manager: 'next-up' },
  hr: { who: 'hana', manager: 'here' },
  stranger: { who: 'bob', manager: 'here' },
};

/** Every move a card can name, and the verb that makes it. */
const MOVES = ['cancel', 'withdraw', 'change', 'back-early', 'approve', 'decline', 'approve-change', 'decline-change', 'back-early-confirm', 'sick-extend', 'sick-end', 'confirm-return'] as const;
type Move = (typeof MOVES)[number];

/** What each card offers: null is no card at all. Back early's confirm is the card's `approve-change`. */
const OFFERED: Record<State, Record<Role, string[] | null>> = {
  pending: { person: ['cancel'], manager: ['approve', 'decline'], cover: ['approve', 'decline'], 'next-up': ['approve', 'decline'], hr: ['approve', 'decline'], stranger: null },
  // Approved with nobody's signature on it (written straight in), and started: only HR takes it back.
  approved: { person: ['change', 'back-early'], manager: [], cover: null, 'next-up': null, hr: ['withdraw'], stranger: null },
  // Approved through the door by whoever decides in that company, and not started: the one who signed keeps it.
  signed: { person: ['change', 'back-early', 'ask-cancel'], manager: ['withdraw'], cover: ['withdraw'], 'next-up': ['withdraw'], hr: ['withdraw'], stranger: null },
  changing: {
    person: [],
    manager: ['approve-change', 'decline-change'],
    cover: ['approve-change', 'decline-change'],
    'next-up': ['approve-change', 'decline-change'],
    hr: ['approve-change', 'decline-change', 'withdraw'],
    stranger: null,
  },
  reported: { person: ['sick-extend', 'sick-end'], manager: ['sick-extend', 'sick-end', 'withdraw'], cover: null, 'next-up': null, hr: ['sick-extend', 'sick-end', 'withdraw', 'confirm-return'], stranger: null },
};

/** What an offered move answers once the verb has judged it. A report runs to today, so it cannot be extended past it. */
const THROUGH: Partial<Record<Move, string>> = { 'sick-extend': '422 VALIDATION_FAILED' };
/** Back early from leave that has not started is a change of dates instead. */
const THROUGH_SIGNED: Partial<Record<Move, string>> = { 'back-early': '422 VALIDATION_FAILED' };
/** Who decides in each company: Max, Nia covering for him, or Cora above him. */
const DECIDER: Record<'here' | 'cover' | 'next-up', string> = { here: 'max', cover: 'nia', 'next-up': 'cora' };

interface Made {
  id: string;
  seen: { status: string; updated_at: string };
  displaced: string[];
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`every verb answers to the card [${dialect}]`, () => {
    let w: LeaveWorld;
    let keys = 0;
    const door = (rest: string) => `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}${rest}`;
    const dataOf = (reply: Reply) => (JSON.parse(reply.body) as { data: { id: unknown; status: string; updated_at: string } }).data;
    const stored = async (id: string) => (await w.rows(`SELECT status, updated_at FROM ${w.real('leave_requests')} WHERE id = ${id}`))[0]!;

    /** The company with Max here, away with Nia covering, or away with nobody covering. */
    const world = async (manager: 'here' | 'cover' | 'next-up') => {
      await clearLeave(w);
      if (manager === 'here') return;
      await awayToday(w, PERSON.max, 'max');
      if (manager === 'cover') await w.rows(`INSERT INTO ${w.real('covers')} (for_user_id, cover_user_id, from_day, to_day) VALUES ('${w.ids['max']!}', '${w.ids['nia']!}', '2026-11-16', '2026-11-20')`);
    };

    /** Ann's request in this state, with what anybody would see of it now. */
    const make = async (state: State, signer: 'here' | 'cover' | 'next-up' = 'here'): Promise<Made> => {
      if (state === 'reported') {
        // Approved leave first, so the report displaces days HR can hand back.
        const leave = await w.ask('ann', asking({ first_day: '2026-11-16', last_day: '2026-11-17' }));
        expect(leave.statusCode, leave.body).toBe(201);
        await w.rows(`UPDATE ${w.real('leave_requests')} SET status = 'approved' WHERE id = ${String(dataOf(leave).id)}`);
        await w.rows(`UPDATE ${w.real('leave_days')} SET state = 'approved' WHERE request_id = '${String(dataOf(leave).id)}'`);
        keys += 1;
        const sick = await w.send('ann', 'POST', door('/sick'), { first_day: '2026-11-16', client_key: `leave-offered-key-${String(keys).padStart(6, '0')}` });
        expect(sick.statusCode, sick.body).toBe(201);
        const row = dataOf(sick);
        const displaced = (await w.rows(`SELECT id FROM ${w.real('leave_days')} WHERE state = 'displaced' ORDER BY id`)).map((one) => String(one['id']));
        expect(displaced.length).toBeGreaterThan(0);
        return { id: String(row.id), seen: { status: row.status, updated_at: row.updated_at }, displaced };
      }
      const asked = await w.ask('ann', asking(state === 'pending' || state === 'signed' ? {} : { first_day: '2026-11-16', last_day: '2026-11-18' }));
      expect(asked.statusCode, asked.body).toBe(201);
      const row = dataOf(asked);
      const id = String(row.id);
      if (state === 'pending') return { id, seen: { status: row.status, updated_at: row.updated_at }, displaced: [] };
      if (state === 'signed') {
        const decided = await w.send(DECIDER[signer], 'POST', door(`/${id}/decide`), { to: 'approved', seen: { status: 'pending', updated_at: row.updated_at } });
        expect(said(decided), decided.body).toBe('ok');
        return { id, seen: { status: 'approved', updated_at: dataOf(decided).updated_at }, displaced: [] };
      }
      await w.rows(`UPDATE ${w.real('leave_requests')} SET status = 'approved' WHERE id = ${id}`);
      await w.rows(`UPDATE ${w.real('leave_days')} SET state = 'approved' WHERE request_id = '${id}'`);
      const seen = { status: 'approved', updated_at: row.updated_at };
      if (state === 'approved') return { id, seen, displaced: [] };
      const back = await w.send('ann', 'POST', door(`/${id}/back-early/ask`), { last_day: '2026-11-17', seen });
      expect(said(back), back.body).toBe('ok');
      return { id, seen: { status: 'approved', updated_at: dataOf(back).updated_at }, displaced: [] };
    };

    /** The move sent as one person, as its verb takes it. */
    const send = (who: string, made: Made, move: Move): Promise<Reply> => {
      const { id, seen } = made;
      const at = (verb: string, body: Record<string, unknown>) => w.send(who, 'POST', door(`/${id}/${verb}`), body);
      switch (move) {
        case 'cancel':
          return at('cancel', { seen });
        case 'withdraw':
          return at('withdraw', { reason: 'Approved by mistake', seen });
        case 'change':
          return at('change/ask', { first_day: '2026-12-14', last_day: '2026-12-14', seen });
        case 'back-early':
          return at('back-early/ask', { last_day: '2026-11-17', seen });
        case 'approve':
        case 'decline':
          return at('decide', { to: move === 'approve' ? 'approved' : 'declined', note: 'Looked at it', seen });
        case 'approve-change':
        case 'decline-change':
          return at('change/decide', { to: move === 'approve-change' ? 'approved' : 'declined', note: 'Looked at it', seen });
        case 'back-early-confirm':
          return at('back-early/confirm', { last_day: '2026-11-17', note: 'Looked at it', seen });
        case 'sick-extend':
          return at('sick/extend', { day: '2026-11-18', seen });
        case 'sick-end':
          return at('sick/end', { day: '2026-11-16', seen });
        case 'confirm-return':
          return at('sick/confirm-return', { day_ids: made.displaced.length > 0 ? made.displaced : ['1'], certificate: true });
      }
    };

    /** The card's own name for a move: back early is confirmed as a change is. */
    const cardMove = (move: Move): string => (move === 'back-early-confirm' ? 'approve-change' : move);

    beforeAll(async () => {
      w = await leaveDoorWorld(dialect);
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });

    for (const state of ['pending', 'approved', 'signed', 'changing', 'reported'] as const) {
      for (const role of Object.keys(PLAYED) as Role[]) {
        const { who, manager } = PLAYED[role];
        const offered = OFFERED[state][role];

        it(`${state}, as ${role}: the card names what it offers, and every other verb is refused`, async () => {
          await world(manager);
          const made = await make(state, manager);
          const card = await w.get(who, door(`/${made.id}/card`));
          if (offered === null) {
            expect(card.statusCode, card.body).toBe(404);
          } else {
            expect(card.statusCode, card.body).toBe(200);
            expect((JSON.parse(card.body) as { data: { may: string[] } }).data.may).toEqual(offered);
          }
          const before = await stored(made.id);
          const refused = MOVES.filter((move) => offered === null || !offered.includes(cardMove(move)));
          for (const move of refused) expect(said(await send(who, made, move)), move).toBe(offered === null ? '404 NOT_FOUND' : '403 LEAVE_NOT_DECIDER');
          // Nothing a refusal touched: the row is as it was.
          expect(await stored(made.id)).toEqual(before);
        });

        // A change waiting here is a return from leave early, so its confirm is offered with the change's.
        const through = MOVES.filter((move) => offered?.includes(cardMove(move)) === true);
        for (const move of through) {
          it(`${state}, as ${role}: ${move} goes through to the verb`, async () => {
            await world(manager);
            const made = await make(state, manager);
            const reply = await send(who, made, move);
            expect(said(reply), reply.body).toBe((state === 'signed' ? THROUGH_SIGNED[move] : undefined) ?? THROUGH[move] ?? 'ok');
          });
        }
      }
    }

    it('refuses a cover the withdrawal of approved leave as it refuses a stranger, even sent with what the person sees', async () => {
      await world('cover');
      const made = await make('approved');
      expect((await w.get('nia', door(`/${made.id}/card`))).statusCode).toBe(404);
      expect(said(await send('nia', made, 'withdraw'))).toBe('404 NOT_FOUND');
      expect(said(await send('bob', made, 'withdraw'))).toBe('404 NOT_FOUND');
      expect((await stored(made.id))['status']).toBe('approved');
      expect((await w.rows(`SELECT kind FROM ${w.real('request_events')} WHERE request_id = '${made.id}' AND kind = 'withdrawn'`)).length).toBe(0);
    });

    it('lets nobody but HR take an approval back once the leave has started, whoever signed it', async () => {
      for (const [company, signer] of [['cover', 'nia'], ['here', 'max']] as const) {
        await world(company);
        const asked = await w.ask('ann', asking({ first_day: '2026-11-16', last_day: '2026-11-18' }));
        const row = dataOf(asked);
        const decided = await w.send(signer, 'POST', door(`/${String(row.id)}/decide`), { to: 'approved', seen: { status: 'pending', updated_at: row.updated_at } });
        expect(said(decided), decided.body).toBe('ok');
        const made = { id: String(row.id), seen: { status: 'approved', updated_at: dataOf(decided).updated_at }, displaced: [] };
        // A cover's card ends with the decision; a manager's stays, without the move.
        expect(said(await send(signer, made, 'withdraw')), signer).toBe(signer === 'nia' ? '404 NOT_FOUND' : '403 LEAVE_NOT_DECIDER');
        expect(said(await send('hana', made, 'withdraw'))).toBe('ok');
      }
    });

    it('takes the signer\'s withdrawal with its reason, as the one who decided', async () => {
      await world('cover');
      const made = await make('signed', 'cover');
      expect(said(await w.send('nia', 'POST', door(`/${made.id}/withdraw`), { seen: made.seen }))).toBe('422 VALIDATION_FAILED');
      expect(said(await send('nia', made, 'withdraw'))).toBe('ok');
      expect(await w.rows(`SELECT kind, as_role FROM ${w.real('request_events')} WHERE request_id = '${made.id}' AND kind = 'withdrawn'`)).toEqual([{ kind: 'withdrawn', as_role: 'decider' }]);
    });

    it('still tells somebody with a part in it that a look is out of date', async () => {
      await world('here');
      const made = await make('pending');
      expect(said(await send('max', made, 'approve'))).toBe('ok');
      expect(said(await send('max', made, 'decline'))).toBe('409 LEAVE_MOVED');
      expect(said(await send('bob', made, 'decline'))).toBe('404 NOT_FOUND');
    });
  });
}
