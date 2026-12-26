// SPDX-License-Identifier: MIT
/** sharedRowsRepo, and what the history and the log still say of rows that are gone. */
import { describe, expect, it } from 'vitest';

import { auditRepo, firstRun, removedRowsRepo, sharedRowsRepo } from '../src/index.js';
import { TEST_DIALECTS, useMetaDb } from './helpers/db.js';

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`sharedRowsRepo [${dialect.name}]`, () => {
    const meta = useMetaDb(dialect, firstRun);
    const stop = (key: string, connectionId = 'conn_1') => ({ connectionId, table: 'public.stops', key });

    it('keeps who is on a row once, with the last time, until the row is let go of', async () => {
      const shared = sharedRowsRepo(meta());
      await shared.add(stop('1'), { table: 'public.orders', key: '7' }, 100);
      await shared.add(stop('1'), { table: 'public.orders', key: '7' }, 200);
      await shared.add(stop('1'), { table: 'public.orders', key: '8' }, 150);
      await shared.add(stop('1', 'conn_2'), { table: 'public.orders', key: '9' }, 150);
      const of = async () => Object.fromEntries([...(await shared.of('conn_1', 'public.stops', ['1', '2']))].map(([key, all]) => [key, all.map((one) => `${one.key}@${String(one.at)}`).sort()]));
      expect(await of()).toEqual({ '1': ['7@200', '8@150'] });
      await shared.forget('conn_1', 'public.stops', ['1', '1']);
      expect(await of()).toEqual({});
      expect((await shared.of('conn_2', 'public.stops', ['1'])).size).toBe(1);
      expect((await shared.of('conn_1', 'public.stops', [])).size).toBe(0);
    });

    it('finds a row by any source on it, on its own connection alone', async () => {
      const shared = sharedRowsRepo(meta());
      expect(await shared.any()).toBe(false);
      await shared.add(stop('6'), { table: 'public.orders', key: '7' }, 1);
      expect(await shared.any()).toBe(true);
      const on = await shared.where([{ table: 'public.orders', key: '7' }, { table: 'public.visits', key: '8' }]);
      expect([on!(stop('6')), on!(stop('7')), on!(stop('6', 'conn_2'))]).toEqual([true, false, false]);
      expect(await shared.where([{ table: 'public.visits', key: '7' }])).toBeNull();
      expect(await shared.where([])).toBeNull();
    });

    it('two writers of the same line leave one', async () => {
      const shared = sharedRowsRepo(meta());
      await Promise.all([1, 2, 3].map((at) => shared.add(stop('5'), { table: 'public.orders', key: '1' }, at)));
      expect((await shared.of('conn_1', 'public.stops', ['5'])).get('5')).toHaveLength(1);
    });

    it('the log says how rows looked, and which entry a row began with', async () => {
      const log = auditRepo(meta());
      const entry = (entityId: string, before: Record<string, unknown> | null, after: Record<string, unknown> | null) =>
        log.append({ actorKind: 'system', actorLabel: 'x', action: 'data.write', category: 'data', connectionId: 'conn_1', entity: { connectionId: 'conn_1', table: 'public.orders', pk: { id: Number(entityId) }, label: entityId }, changes: { before, after } });
      await entry('1', null, { customer: 4 });
      await entry('1', { customer: 4 }, { customer: 5 });
      await entry('2', { customer: 6 }, null);
      const images = await log.imagesOf('conn_1', 'public.orders', ['1', '3']);
      expect(images.map((one) => [one.entityId, one.image['customer'], one.made]).sort()).toEqual([['1', 4, false], ['1', 4, true], ['1', 5, false]]);
      expect(await log.imagesOf('conn_2', 'public.orders', ['1'])).toEqual([]);

      const removed = removedRowsRepo(meta());
      await removed.add({ connectionId: 'conn_1', entityTable: 'public.orders', entityId: '2', pk: { id: 2 }, links: [{ via: 'customer', parentTable: 'public.customers', parentValue: '6' }], removedAt: 1, actorKind: 'user', actorId: 'usr_1', actorLabel: 'Dana', reason: null, image: { id: 2 } });
      expect((await removed.linksOf('conn_1', 'public.orders', ['1', '2'])).map(({ entityId, via, parentValue }) => [entityId, via, parentValue])).toEqual([['2', 'customer', '6']]);
      expect(await removed.linksOf('conn_1', 'public.orders', [])).toEqual([]);
    });
  });
}
