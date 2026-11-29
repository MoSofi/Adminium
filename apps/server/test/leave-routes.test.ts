// SPDX-License-Identifier: AGPL-3.0-only
/** The leave door's shell, on SQLite, Postgres and MySQL: a person reads their own figures, and nobody reaches anyone else's. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { allowedForScreensOnly } from '../src/apps/screens-only.js';
import { LEGS } from './whole-server.helpers.js';
import { asking, leaveWorld, TYPE, type LeaveWorld } from './leave-world.helpers.js';

interface Standing {
  data: { asOf: string; types: { typeId: string; code: string; years: { year: number; opened: boolean; granted: number; pending: number; left: number }[]; lots: { amount: number; used: number; left: number; virtual: boolean }[] }[] };
}

describe('the leave routes on a screens-only account', () => {
  it('allows the door', () => {
    expect(allowedForScreensOnly('GET', '/api/v1/leave/:connectionId/:table/state', { connectionId: 'c', table: 't' }, new Set())).toBe(true);
  });
  it('allows nothing else under it by accident', () => {
    expect(allowedForScreensOnly('POST', '/api/v1/leave/:connectionId/:table/state', { connectionId: 'c', table: 't' }, new Set())).toBe(false);
    expect(allowedForScreensOnly('GET', '/api/v1/leave/:connectionId/:table/other', { connectionId: 'c', table: 't' }, new Set())).toBe(false);
  });
});

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a person's own figures [${dialect}]`, () => {
    let w: LeaveWorld;
    const url = (table = w.t('leave_requests'), connection = w.connectionId) => `/api/v1/leave/${connection}/${table}/state`;
    const annual = (body: Standing) => body.data.types.find((one) => one.typeId === String(TYPE.annual))!;
    const writes = async () => {
      const out: number[] = [];
      for (const ref of ['leave_lots', 'leave_balances', 'leave_entries']) out.push(Number((await w.rows(`SELECT COUNT(*) AS n FROM ${w.real(ref)}`))[0]!['n']));
      return out;
    };

    beforeAll(async () => {
      w = await leaveWorld(dialect);
      const reply = await w.ask('ann', asking());
      expect(reply.statusCode, reply.body).toBe(201);
    }, 180_000);
    afterAll(async () => {
      await w?.close();
    });

    it('answers my figures, as of my own day', async () => {
      const reply = await w.get('ann', url());
      expect(reply.statusCode, reply.body).toBe(200);
      const body = reply.json() as Standing;
      expect(body.data.asOf).toBe('2026-11-17');
      expect(annual(body).years.find((one) => one.year === 2026)).toMatchObject({ opened: true, granted: 25000, pending: 3000, left: 22000 });
      expect(annual(body).lots).toEqual([expect.objectContaining({ amount: 25000, used: 3000, left: 22000, virtual: false })]);
    });

    it('works a year nobody has opened out, and opens nothing', async () => {
      const before = await writes();
      const reply = await w.get('bob', url());
      expect(reply.statusCode, reply.body).toBe(200);
      expect(annual(reply.json() as Standing).years[0]).toMatchObject({ year: 2026, opened: false, granted: 25000, left: 25000 });
      expect(await writes()).toEqual(before);
    });

    it('never says anything of anybody else', async () => {
      const mine = (await w.get('bob', url())).json() as Standing;
      expect(annual(mine).years[0]!.left).toBe(25000);
    });

    it('is a table that is not there for anything but a leave table, or for someone who is nobody here', async () => {
      expect((await w.get('ann', url(w.t('employees')))).statusCode).toBe(404);
      expect((await w.get('ann', url('main.nothing'))).statusCode).toBe(404);
      expect((await w.get('ann', url(w.t('leave_requests'), 'no-such-connection'))).statusCode).toBe(404);
      expect((await w.get('owner', url())).statusCode).toBe(404);
    });

    it('asks for a session', async () => {
      const reply = await w.app.inject({ method: 'GET', url: url() });
      expect(reply.statusCode).toBe(401);
    });
  });
}
