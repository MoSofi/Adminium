// SPDX-License-Identifier: MIT
/** What one long save reads once: when an answer is given from memory, and when it is asked anew. */
import BetterSqlite3 from 'better-sqlite3';
import { sql } from 'kysely';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createSqliteMetaDb, firstRun, KEPT_READS_MS, keptAnswer, keptRead, optionListsRepo, withKeptReads, withPlainReads, type MetaDb } from '../src/index.js';

let meta: MetaDb;
let asked: number;
const lists = () =>
  keptRead(meta, ['adminium_option_lists'], 'lists', async () => {
    asked += 1;
    return (await meta.db.selectFrom('adminium_option_lists').select('key').execute()).length;
  });
const add = (key: string, to: MetaDb = meta) => optionListsRepo(to).create({ key, name: key, items: [{ value: 'a', label: 'A' }] });

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: 1_800_000_000_000 });
  meta = createSqliteMetaDb({ database: new BetterSqlite3(':memory:') });
  await firstRun(meta);
  asked = 0;
});
afterEach(async () => {
  vi.useRealTimers();
  await meta.db.destroy();
});

describe('a kept read', () => {
  it('is a plain read outside a save', async () => {
    await lists();
    await lists();
    expect(asked).toBe(2);
  });

  it('is asked once in one save, by all who ask at once, and anew in the next', async () => {
    await withKeptReads(async () => {
      await Promise.all([lists(), lists()]);
      await withKeptReads(() => lists());
      expect(asked).toBe(1);
    });
    await withKeptReads(() => lists());
    expect(asked).toBe(2);
  });

  it('is asked anew after a second, and when the clock is set back', async () => {
    await withKeptReads(async () => {
      await lists();
      vi.setSystemTime(Date.now() + KEPT_READS_MS - 1);
      await lists();
      expect(asked).toBe(1);
      vi.setSystemTime(Date.now() + 1);
      await lists();
      expect(asked).toBe(2);
      vi.setSystemTime(Date.now() - 60_000);
      await lists();
      expect(asked).toBe(3);
    });
  });

  it('never outlives a write to its table by this process, and stands through writes to others', async () => {
    await withKeptReads(async () => {
      const before = await lists();
      await meta.db.insertInto('adminium_settings').values({ key: 'other', value: '1', updatedAt: 1 } as never).execute();
      await lists();
      expect(asked).toBe(1);
      await add('one');
      expect(await lists()).toBe(before + 1);
      await meta.db.updateTable('adminium_option_lists').set({ updatedAt: 5 }).execute();
      await lists();
      expect(asked).toBe(3);
      await meta.db.deleteFrom('adminium_option_lists').where('key', '=', 'one').execute();
      expect(await lists()).toBe(before);
      // A write no table can be read from throws away everything; a read written by hand nothing.
      const now = asked;
      await sql`select 1`.execute(meta.db);
      await lists();
      expect(asked).toBe(now);
      await sql`update adminium_option_lists set updated_at = 6`.execute(meta.db);
      await lists();
      expect(asked).toBe(now + 1);
    });
  });

  it('is a plain read in a transaction, whose writes are heard outside it', async () => {
    await withKeptReads(async () => {
      const before = await lists();
      await meta.db.transaction().execute(async (trx) => {
        await add('in-trx', { ...meta, db: trx as never });
        let inside = 0;
        const read = () => keptRead({ db: trx as never }, ['adminium_option_lists'], 'lists', async () => (inside += 1));
        await read();
        await read();
        expect(inside).toBe(2);
      });
      expect(await lists()).toBe(before + 1);
    });
  });

  it('answers a narrower question only while a wider one still stands in the same save', async () => {
    const known = () => keptAnswer<number>(meta, ['adminium_option_lists'], 'lists');
    expect(known()).toBeUndefined();
    await withKeptReads(async () => {
      expect(known()).toBeUndefined();
      await lists();
      expect(await known()).toBe(0);
      await add('colours');
      expect(known()).toBeUndefined();
    });
    await withKeptReads(async () => expect(known()).toBeUndefined());
  });

  it('keeps nothing of a read that failed', async () => {
    await withKeptReads(async () => {
      let tries = 0;
      const read = () =>
        keptRead(meta, ['adminium_option_lists'], 'failing', async () => {
          tries += 1;
          if (tries === 1) throw new Error('away');
          return tries;
        });
      await expect(read()).rejects.toThrow('away');
      expect(await read()).toBe(2);
    });
  });

  it('gives nothing kept to whoever builds what outlives the save', async () => {
    await withKeptReads(async () => {
      await lists();
      await withPlainReads(() => lists());
      expect(asked).toBe(2);
      await lists();
      expect(asked).toBe(2);
    });
  });
});
