// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE LEAVE FEED ON EVERY META STORE. Its link's nonce is a row of
 * `adminium_calendar_feeds`, and every fetch reads the account, its end date
 * and its roles there: this runs the link, a renew and an ended account on real
 * SQLite, Postgres and MySQL meta stores (the app's own rows stay on SQLite).
 */
import { calendarFeedsRepo, LEAVE_FEED_TABLE } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { dayOff, entriesOf, feedCalls, feedWorld, withTypeNames } from './leave-feed.helpers.js';
import { LEAVE_NOW, leaveWorld, PERSON, TYPE, type LeaveWorld } from './leave-world.helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`the leave feed, meta on ${engine.name}`, () => {
    let handle: MetaHandle;
    let w: LeaveWorld;
    let calls: ReturnType<typeof feedCalls>;

    beforeAll(async () => {
      handle = await engine.make();
      w = await leaveWorld('sqlite', withTypeNames(), undefined, handle.meta, [], () => LEAVE_NOW);
      await feedWorld(w);
      calls = feedCalls(w);
      for (const day of ['2026-12-07', '2026-12-08']) await dayOff(w, { person: PERSON.ann, who: 'ann', type: TYPE.annual, day });
      await dayOff(w, { person: PERSON.ann, who: 'ann', type: TYPE.sick, day: '2026-11-17', state: 'reported' });
    }, 120_000);
    afterAll(async () => {
      await w?.close();
      await handle?.destroy();
    });

    it('keeps one nonce per account, and a renew replaces it and says who', async () => {
      const url = await calls.link('ann');
      await calls.link('ann');
      const rows = await handle.meta.db.selectFrom('adminium_calendar_feeds').selectAll().where('tableName', '=', LEAVE_FEED_TABLE).execute();
      expect(rows.map((row) => [row.connectionId, row.rowKey])).toEqual([[w.connectionId, w.ids['ann']]]);
      expect(entriesOf(await calls.body(url))).toEqual([
        { title: 'Sickness', from: '20261117', until: '20261118' },
        { title: 'Annual leave', from: '20261207', until: '20261209' },
      ]);
      // Max is Ann's manager: her sick day is time off, and nothing more.
      expect(entriesOf(await calls.body(await calls.link('max'))).map((one) => one.title)).toEqual(['Ann: Time off', 'Ann: Annual leave']);
      const renewed = await w.send('ann', 'POST', `/api/v1/leave/${w.connectionId}/feed/renew`);
      expect(renewed.statusCode, renewed.body).toBe(200);
      const fresh = (JSON.parse(renewed.body) as { data: { link: string } }).data.link;
      expect((await calls.fetch(url)).statusCode).toBe(404);
      expect((await calls.fetch(fresh)).statusCode).toBe(200);
      const row = await handle.meta.db.selectFrom('adminium_calendar_feeds').selectAll().where('tableName', '=', LEAVE_FEED_TABLE).where('rowKey', '=', w.ids['ann']!).executeTakeFirstOrThrow();
      expect(row.changedBy).toBe(w.ids['ann']);
      const audit = await handle.meta.db.selectFrom('adminium_audit_log').select('actorId').where('action', '=', 'leave.feed.renew').execute();
      expect(audit.map((one) => one.actorId)).toEqual([w.ids['ann']]);
    });

    it('refuses an ended account\'s feed, and a deleted nonce\'s, from this store', async () => {
      const url = await calls.link('bob');
      expect((await calls.fetch(url)).statusCode).toBe(200);
      await handle.meta.db.updateTable('adminium_users').set({ accessEndsAt: Date.now() - 1 }).where('id', '=', w.ids['bob']!).execute();
      expect((await calls.fetch(url)).statusCode).toBe(404);
      await handle.meta.db.updateTable('adminium_users').set({ accessEndsAt: null }).where('id', '=', w.ids['bob']!).execute();
      expect((await calls.fetch(url)).statusCode).toBe(200);
      expect(await calendarFeedsRepo(handle.meta).deleteFor({ tableName: LEAVE_FEED_TABLE, rowKey: w.ids['bob']! })).toBe(1);
      expect((await calls.fetch(url)).statusCode).toBe(404);
    });
  });
}
