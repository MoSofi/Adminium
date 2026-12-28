// SPDX-License-Identifier: MIT
/**
 * A server in another time zone than at the last start, said in the log: on
 * MySQL, whose `DATETIME`s stand on the server's clock, and on no other
 * database. Said once, not again at the next start, and not when the zone is
 * put back as it was.
 */
import { settingsRepo } from '@adminium/meta';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { warnOfClocks, type ClockDeps } from '../src/connections/clock.js';
import { LEGS, wholeServer, type WholeServer } from './whole-server.helpers.js';

const app = (): Record<string, unknown> => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'depot',
  name: 'Depot',
  version: '0.1.0',
  publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
  license: 'MIT',
  description: { key: 'mft.depot.desc', fallback: 'A depot.' },
  categories: ['crm'],
  compatibility: { minAdminiumVersion: '0.4.0', engines: ['postgres', 'mysql', 'sqlite'] },
  navGroups: [{ key: 'depot', label: { 'en-US': 'Depot' }, order: 1 }],
  requiredSchema: { prefixed: true, tables: [{ ref: 'visits', keyField: 'title', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'title', type: 'text', maxLength: 80 }, { ref: 'at', type: 'timestamptz', nullable: true }] }] },
  roles: [{ key: 'clerk', name: 'Clerk', permissions: ['table:@visits:read'] }],
  pages: [{ ref: 'staff-visits', template: 'page-crud', title: { key: 't', fallback: 'Visits' }, nav: { group: 'depot', icon: 'list', order: 1 }, bindings: { rows: 'visits' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
});

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`the clock of the server, on ${dialect}`, () => {
    const home = process.env['TZ'];
    let s: WholeServer;
    let told: { data: Record<string, unknown>; message: string }[] = [];
    const inZone = async (zone: string, over: Partial<ClockDeps> = {}) => {
      process.env['TZ'] = zone;
      told = [];
      await warnOfClocks({ meta: s.meta, manager: s.manager, logger: { warn: (data, message) => void told.push({ data: data as Record<string, unknown>, message }) }, ...over });
      return told;
    };
    const kept = () => settingsRepo(s.meta).get('connections.clocks');

    beforeAll(async () => {
      s = await wholeServer(dialect, app());
    }, 240_000);
    beforeEach(() => settingsRepo(s.meta).set('connections.clocks', {}));
    afterAll(async () => {
      if (home === undefined) delete process.env['TZ'];
      else process.env['TZ'] = home;
      await s?.close();
    });

    it('says so once where the zone moved the times, and never on a database that keeps its own', async () => {
      expect(await inZone('Europe/Berlin')).toEqual([]);
      if (dialect !== 'mysql') {
        expect(await inZone('UTC')).toEqual([]);
        expect(await kept()).toEqual({});
        return;
      }
      // Another name for the same clock is no move.
      expect(await inZone('Europe/Vienna')).toEqual([]);
      const [one, ...more] = await inZone('UTC');
      expect(more).toEqual([]);
      expect(one!.data).toMatchObject({ connectionId: s.connectionId, zone: 'UTC', before: 'Europe/Berlin' });
      expect(one!.message).toContain('TZ=Europe/Berlin');
      expect(await inZone('UTC')).toEqual([]);
      // As it was before: right again.
      expect(await inZone('Europe/Berlin')).toEqual([]);
      expect(await inZone('America/New_York')).toHaveLength(1);
    });

    it('after two moves says nothing when it is put back to either of them, and names both while it is not', async () => {
      if (dialect !== 'mysql') return;
      await inZone('Europe/Berlin');
      expect((await inZone('UTC'))[0]!.message).toContain('TZ=Europe/Berlin');
      expect((await inZone('America/New_York'))[0]!.message).toContain('(UTC or Europe/Berlin)');
      // The first of all: right again, and the ones after it are forgotten.
      expect(await inZone('Europe/Berlin')).toEqual([]);
      expect((await kept())[s.connectionId]).not.toHaveProperty('before');
      expect((await inZone('UTC'))[0]!.message).toContain('TZ=Europe/Berlin');
      // The one in between, and from there the first.
      expect(await inZone('America/New_York')).toHaveLength(1);
      expect(await inZone('UTC')).toEqual([]);
      expect(await inZone('Europe/Berlin')).toEqual([]);
    });

    it('is right that they moved: a time saved in Berlin reads two hours off in UTC', async () => {
      if (dialect !== 'mysql') return;
      const at = async () => {
        const { db } = await s.manager.data(s.connectionId);
        const [row] = await db.selectFrom(s.t('visits') as never).select('at' as never).execute() as { at: Date }[];
        return row!.at.toISOString();
      };
      process.env['TZ'] = 'Europe/Berlin';
      expect((await s.make('owner', 'visits', { title: 'A', at: '2026-07-01T10:00:00.000Z' })).statusCode).toBe(201);
      expect(await at()).toBe('2026-07-01T10:00:00.000Z');
      process.env['TZ'] = 'UTC';
      expect(await at()).toBe('2026-07-01T12:00:00.000Z');
    });

    it('keeps what it knew of one that is away, and says nothing', async () => {
      if (dialect !== 'mysql') return;
      await inZone('Europe/Berlin');
      expect(await inZone('UTC', { manager: { connections: s.manager.connections, data: async () => Promise.reject(new Error('away')) } })).toEqual([]);
      expect(await inZone('UTC')).toHaveLength(1);
    });
  });
}
