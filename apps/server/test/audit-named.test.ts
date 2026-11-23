// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The activity log and named tables. An entry holds a row's images, so one
 * about a named table shows only to a reader holding that table's very `read`
 * (`audit.read` and a wildcard show nothing of it), or to Super Admin. A
 * read-logged table's entries show to its readers: judged as its door would
 * be, or nobody could see who changed a document. On every engine.
 *
 * Deals are named. Follow-ups are named and read-logged. Quotes are neither.
 */
import { auditRepo, overridesRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ENGINES, world, type PersonName, type World } from './row-limit-world.js';

const OWN = { reach: 'own' } as const;

for (const [dialect, available] of ENGINES) {
  describe.skipIf(!available)(`the activity log and named tables [${dialect}]`, () => {
    let w: World;
    const entries: Record<string, string> = {};
    const seen = async (who: PersonName | 'owner'): Promise<string[]> => {
      const cookie = who === 'owner' ? w.owner.cookie : (await w.signIn(who)).cookie;
      const res = await w.app.inject({ method: 'GET', url: '/api/v1/audit?category=data&limit=100', headers: { cookie } });
      expect(res.statusCode, res.body).toBe(200);
      const ids = (JSON.parse(res.body) as { entries: { id: string }[] }).entries.map((entry) => entry.id);
      return Object.entries(entries).filter(([, id]) => ids.includes(id)).map(([name]) => name).sort();
    };
    const one = async (who: PersonName, name: string): Promise<number> => {
      const { cookie } = await w.signIn(who);
      return (await w.app.inject({ method: 'GET', url: `/api/v1/audit/${entries[name]!}`, headers: { cookie } })).statusCode;
    };

    beforeAll(async () => {
      w = await world(dialect);
      const overrides = overridesRepo(w.meta);
      for (const table of ['deals', 'followups'] as const) await overrides.create({ connectionId: w.connectionId, op: 'table.access', tableName: w.id(table), value: { access: 'named' }, origin: 'user' });
      await overrides.create({ connectionId: w.connectionId, op: 'table.readLog', tableName: w.id('followups'), value: { subject: 'deal_id' }, origin: 'user' });
      for (const table of ['deals', 'followups', 'quotes'] as const) {
        const entry = await auditRepo(w.meta).append({
          actorKind: 'user',
          actorId: w.owner.id,
          actorLabel: 'Owner',
          category: 'data',
          action: 'record.update',
          connectionId: w.connectionId,
          entity: { connectionId: w.connectionId, table: w.id(table), pk: { id: 1 }, label: table },
          changes: { after: { id: 1 } },
        } as never);
        entries[table] = entry.id;
      }
      await w.system('auditor', ['audit.read']);
      await w.role('deal-reader', { deals: { actions: ['read'] } });
      await w.role('deal-limited', { deals: { actions: ['read'], rows: { read: OWN } } });
      await w.role('letter-reader', { followups: { actions: ['read'] } });
      for (const person of ['dana', 'omar', 'lena', 'sam', 'kim'] as const) await w.give(person, 'auditor');
      await w.give('dana', 'viewer');
      await w.give('omar', 'deal-reader');
      await w.give('lena', 'deal-limited');
      await w.give('sam', 'letter-reader');
      await w.give('kim', 'admin');
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });

    it('hides a named table from a wildcard, Viewer and Admin alike', async () => {
      expect(await seen('dana')).toEqual(['quotes']);
      expect(await seen('kim')).toEqual(['quotes']);
    });

    it('shows it to the very read grant', async () => {
      expect(await seen('omar')).toEqual(['deals', 'quotes']);
    });

    it('keeps a reader limited to some rows out of the whole table\'s entries', async () => {
      expect(await seen('lena')).toEqual(['quotes']);
    });

    it('shows a read-logged table\'s entries to its readers', async () => {
      expect(await seen('sam')).toEqual(['followups', 'quotes']);
    });

    it('shows everything to the Super Admin', async () => {
      expect(await seen('owner')).toEqual(['deals', 'followups', 'quotes']);
    });

    it('answers a single entry the same way', async () => {
      expect(await one('dana', 'deals')).toBe(404);
      expect(await one('dana', 'followups')).toBe(404);
      expect(await one('dana', 'quotes')).toBe(200);
      expect(await one('omar', 'deals')).toBe(200);
      expect(await one('sam', 'followups')).toBe(200);
    });
  });
}
