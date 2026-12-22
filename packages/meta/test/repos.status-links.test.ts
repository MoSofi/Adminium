// SPDX-License-Identifier: MIT
/** The one live link of a row's status page (wave 0260), on every available dialect. */
import { describe, expect, it } from 'vitest';

import { statusLinksRepo, type StatusLinkValues } from '../src/index.js';
import { TEST_DIALECTS, migrateOnly, useMetaDb } from './helpers/db.js';

const T0 = 1_750_000_000_000;
let n = 0;
const values = (over: Partial<StatusLinkValues> = {}): StatusLinkValues => ({ connectionId: 'conn_one', tableName: 'main.shop_jobs', personKey: null, tokenHash: `hash-${String((n += 1))}`, sealed: 'enc:v1:x', createdBy: null, ...over });
const key = (rowKey: string) => ({ installId: 'inst_one', page: 'repair', rowKey });

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`a status page's link [${dialect.name}]`, () => {
    const meta = useMetaDb(dialect, migrateOnly);

    it('is one a row, and is found by its hash alone', async () => {
      const links = statusLinksRepo(meta());
      const made = await links.put(key('1'), values({ tokenHash: 'one', personKey: '7' }), null, T0);
      expect(made).toEqual({ installId: 'inst_one', page: 'repair', rowKey: '1', connectionId: 'conn_one', tableName: 'main.shop_jobs', personKey: '7', tokenHash: 'one', sealed: 'enc:v1:x', createdBy: null, createdAt: T0 });
      expect(await links.byHash('one')).toEqual(made);
      expect(await links.byHash('two')).toBeNull();
      // Made again with no old one named: the live one stays.
      expect((await links.put(key('1'), values(), null, T0 + 1))?.tokenHash).toBe('one');
    });

    it('gives everybody who asks at once the same live link, made and renewed', async () => {
      const links = statusLinksRepo(meta());
      const made = await Promise.all(Array.from({ length: 6 }, () => links.put(key('2'), values(), null, T0)));
      expect(new Set(made.map((one) => one?.tokenHash)).size).toBe(1);
      const old = made[0]!;
      const renewed = await Promise.all(Array.from({ length: 6 }, () => links.put(key('2'), values(), old, T0 + 5)));
      expect(new Set(renewed.map((one) => one?.tokenHash)).size).toBe(1);
      expect(renewed[0]?.tokenHash).not.toBe(old.tokenHash);
      expect(await links.byHash(old.tokenHash)).toBeNull();
      expect((await links.byRow(key('2')))?.createdAt).toBe(T0 + 5);
    });

    it('is made anew when the old one ended in between, and refuses a key no column holds', async () => {
      const links = statusLinksRepo(meta());
      const old = (await links.put(key('3'), values(), null, T0))!;
      expect(await links.end(key('3'))).toBe(true);
      expect(await links.end(key('3'))).toBe(false);
      expect((await links.put(key('3'), values({ tokenHash: 'after' }), old, T0))?.tokenHash).toBe('after');
      expect(await links.put(key('x'.repeat(201)), values(), null, T0)).toBeNull();
      expect(await links.put(key(''), values(), null, T0)).toBeNull();
    });

    it('keeps who was handed it, the last time each, and ends all one person was handed', async () => {
      const links = statusLinksRepo(meta());
      for (const row of ['5', '6', '7']) await links.put(key(row), values({ tokenHash: `copied-${row}` }), null, T0);
      await links.noteCopy('copied-5', 'usr_one', T0);
      await links.noteCopy('copied-5', 'usr_two', T0 + 1);
      await links.noteCopy('copied-5', 'usr_one', T0 + 2);
      await links.noteCopy('copied-6', 'usr_one', T0);
      await links.noteCopy('copied-7', 'usr_two', T0);
      expect(await links.copies('copied-5')).toEqual([{ userId: 'usr_one', copiedAt: T0 + 2 }, { userId: 'usr_two', copiedAt: T0 + 1 }]);
      expect(await links.copiedBy('usr_one')).toBe(2);
      expect(await links.endCopiedBy('usr_one')).toBe(2);
      expect(await links.copiedBy('usr_one')).toBe(0);
      expect(await links.byHash('copied-7')).not.toBeNull();
      expect((await links.after('', 50)).map((link) => link.tokenHash)).toContain('copied-7');
      await links.tidy(0);
      expect(await links.copies('copied-5')).toEqual([]);
    });

    it('ends with its row, on that table of that database only, and is forgotten with its year or its install', async () => {
      const links = statusLinksRepo(meta());
      await links.put(key('4'), values(), null, T0);
      await links.put({ ...key('4'), page: 'other' }, values(), null, T0);
      await links.put({ ...key('4'), installId: 'inst_two' }, values({ connectionId: 'conn_two' }), null, T0);
      expect(await links.endForRow('conn_one', 'main.shop_jobs', '4')).toBe(2);
      expect(await links.byRow({ ...key('4'), installId: 'inst_two' })).not.toBeNull();
      // None of these installs is there: the tidy forgets them all.
      expect(await links.tidy(0)).toBeGreaterThan(0);
      expect(await links.byRow({ ...key('4'), installId: 'inst_two' })).toBeNull();
    });
  });
}
