// SPDX-License-Identifier: MIT
/**
 * A row of a colleague who has no account yet, against the whole server on
 * every engine. A ticket is somebody's through its agent's row; agent 3 has
 * no account. Under a reach of "their own rows, and the ones nobody owns",
 * ticket 4 is that agent's: not read, not taken, and none is handed to them
 * to be rid of it (unless the table lets anyone be named). A ticket goes back
 * to nobody only where the reach still holds the row as it is left.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { BELONGS, ENGINES, world, type World } from './row-limit-world.js';

const OWN = { reach: 'own' } as const;
const OPEN = { reach: 'own', unowned: true } as const;

for (const [dialect, available] of ENGINES) {
  describe.skipIf(!available)(`a colleague without an account [${dialect}]`, () => {
    let w: World;
    const cookies = new Map<string, string>();
    const call = async (who: 'dana' | 'omar', method: 'GET' | 'PATCH', ticket: number | null, values?: Record<string, unknown>) =>
      w.app.inject({ method, url: `/api/v1/data/${w.connectionId}/${w.id('tickets')}${ticket === null ? '' : `/${String(ticket)}`}`, headers: { cookie: cookies.get(who)! }, ...(values === undefined ? {} : { payload: { values } }) });
    const agentOf = async (ticket: number): Promise<number | null> => {
      const held = (await w.rows(`SELECT assignee_id FROM tickets WHERE id = ${String(ticket)}`))[0]!['assignee_id'];
      return held === null ? null : Number(held);
    };

    beforeAll(async () => {
      w = await world(dialect);
      await w.role('desk', { tickets: { actions: ['read', 'update'], rows: { read: OPEN, update: OPEN } }, agents: { actions: ['read'] } });
      // Takes and gives back only the ticket called "Three".
      await w.role('floor', { tickets: { actions: ['read', 'update'], rows: { read: OPEN, update: [OWN, { ...OPEN, while: { column: 'subject', in: ['Three'] } }] } }, agents: { actions: ['read'] } });
      await w.give('dana', 'desk');
      await w.give('omar', 'floor');
      for (const who of ['dana', 'omar'] as const) cookies.set(who, (await w.signIn(who)).cookie);
    }, 120_000);
    afterAll(async () => {
      await w.close();
    });

    it('their ticket is not read and not taken', async () => {
      const seen = JSON.parse((await call('dana', 'GET', null)).body) as { data: { id: number }[] };
      expect(seen.data.map((row) => Number(row.id)).sort()).toEqual([1, 3]);
      expect((await call('dana', 'GET', 4)).statusCode).toBe(404);
      expect((await call('dana', 'PATCH', 4, { assignee_id: 1 })).statusCode).toBe(404);
      expect(await agentOf(4)).toBe(3);
    });

    it('none is handed to them, unless the table lets anyone be named', async () => {
      // As the table stands, whoever holds a ticket may name any colleague: it is then theirs, and out of the giver's sight.
      const named = await call('dana', 'PATCH', 1, { assignee_id: 3 });
      expect(named.statusCode, named.body).toBe(200);
      expect((await call('dana', 'GET', 1)).statusCode).toBe(404);
      await w.run('UPDATE tickets SET assignee_id = 1 WHERE id = 1');
      await w.belongs('tickets', [{ column: 'assignee_id', person: 'user_id' }]);
      try {
        const given = await call('dana', 'PATCH', 1, { assignee_id: 3 });
        expect(given.statusCode, given.body).toBe(403);
        expect(await agentOf(1)).toBe(1);
      } finally {
        await w.belongs('tickets', BELONGS.tickets!);
      }
    });

    it('one that is nobody\'s is taken and given back; one goes back only where the reach still holds it', async () => {
      const dropped = await call('omar', 'PATCH', 2, { assignee_id: null });
      expect(dropped.statusCode, dropped.body).toBe(403);
      expect(await agentOf(2)).toBe(2);
      for (const agent of [2, null]) {
        const moved = await call('omar', 'PATCH', 3, { assignee_id: agent });
        expect(moved.statusCode, moved.body).toBe(200);
        expect(await agentOf(3)).toBe(agent);
      }
    });
  });
}
