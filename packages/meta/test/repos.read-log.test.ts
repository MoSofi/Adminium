// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The read log's store (wave 0150), on every available dialect: one statement
 * for a page, a repeat in its bucket adds no row, keys are clamped, and a
 * failure reaches the caller.
 */
import { describe, expect, it } from 'vitest';

import { READ_LOG_BATCH_MAX, readLogBucket, readLogRepo, type ReadLogOpen } from '../src/index.js';
import { TEST_DIALECTS, migrateOnly, useMetaDb } from './helpers/db.js';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const T0 = Math.floor(1_750_000_000_000 / DAY) * DAY + 5 * HOUR;
const open = (over: Partial<ReadLogOpen> = {}): ReadLogOpen => ({ actorId: 'usr_a', actorLabel: 'Ana', connectionId: 'conn_1', tableRef: 'main.letters', rowKey: '1', subjectKey: '7', door: 'record', ...over });

describe('a read log bucket', () => {
  it('is the UTC day for a list and the UTC hour otherwise', () => {
    expect(readLogBucket(T0 + 61_000, 'list')).toBe(T0 - 5 * HOUR);
    expect(readLogBucket(T0 + 61_000, 'record')).toBe(T0);
    expect(readLogBucket(T0 + 61_000, 'file')).toBe(T0);
  });
});

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`the read log [${dialect.name}]`, () => {
    const meta = useMetaDb(dialect, migrateOnly);

    it('adds no row for a repeat in its bucket, and one in the next', async () => {
      const log = readLogRepo(meta());
      await log.record([open()], T0);
      await log.record([open()], T0 + 60_000);
      expect(await log.list()).toHaveLength(1);
      await log.record([open()], T0 + HOUR);
      expect(await log.list()).toHaveLength(2);
    });

    it('counts each door, person and row apart, in one statement', async () => {
      const log = readLogRepo(meta());
      await log.record([open({ rowKey: 'a' }), open({ rowKey: 'b' }), open({ rowKey: 'a', door: 'file' }), open({ rowKey: 'a', actorId: 'usr_b' }), open({ rowKey: 'a' })], T0);
      expect(await log.list()).toHaveLength(4);
    });

    it('refuses more than a batch', async () => {
      const many = Array.from({ length: READ_LOG_BATCH_MAX + 1 }, (_, n) => open({ rowKey: String(n) }));
      await expect(readLogRepo(meta()).record(many, T0)).rejects.toThrow(RangeError);
    });

    it('clamps its keys, and a repeat of a long key is still a repeat', async () => {
      const log = readLogRepo(meta());
      const long = 'k'.repeat(400);
      await log.record([open({ rowKey: long, subjectKey: long, actorLabel: 'L'.repeat(400) })], T0);
      await log.record([open({ rowKey: long, subjectKey: long })], T0 + 1);
      const rows = await log.list();
      expect(rows).toHaveLength(1);
      expect(rows[0]!.rowKey).toHaveLength(200);
      expect(rows[0]!.subjectKey).toHaveLength(200);
      expect(rows[0]!.actorLabel).toHaveLength(255);
    });

    it('filters and pages newest first', async () => {
      const log = readLogRepo(meta());
      await log.record([open({ rowKey: '1', subjectKey: 's1' })], T0);
      await log.record([open({ rowKey: '2', subjectKey: 's2', actorId: 'usr_b' })], T0 + 1);
      await log.record([open({ rowKey: '3', subjectKey: 's1', door: 'file' })], T0 + 2);
      expect((await log.list()).map((row) => row.rowKey)).toEqual(['3', '2', '1']);
      expect((await log.list({ subjectKey: 's1' })).map((row) => row.rowKey)).toEqual(['3', '1']);
      expect((await log.list({ actorId: 'usr_b' })).map((row) => row.rowKey)).toEqual(['2']);
      expect((await log.list({ door: 'file' })).map((row) => row.rowKey)).toEqual(['3']);
      expect((await log.list({ from: T0 + 1, to: T0 + 1 })).map((row) => row.rowKey)).toEqual(['2']);
      const [first] = await log.list({ limit: 1 });
      expect((await log.list({ before: { at: first!.at, id: first!.id } })).map((row) => row.rowKey)).toEqual(['2', '1']);
    });

    it('knows its newest row, sweeps by age, and relabels an erased person', async () => {
      const log = readLogRepo(meta());
      expect(await log.newestAt()).toBeNull();
      await log.record([open({ rowKey: 'old' })], T0);
      await log.record([open({ rowKey: 'new' })], T0 + 10 * DAY);
      expect(await log.newestAt()).toBe(T0 + 10 * DAY);
      expect(await log.relabelActor('usr_a', 'Person AB12-CD34')).toBe(2);
      expect((await log.list()).every((row) => row.actorLabel === 'Person AB12-CD34')).toBe(true);
      expect(await log.gc(T0 + 10 * DAY, 5)).toBe(1);
      expect((await log.list()).map((row) => row.rowKey)).toEqual(['new']);
    });
  });
}
