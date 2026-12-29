// SPDX-License-Identifier: MIT
/** The files nothing names any more: what a look found, and the deletion a person asked for, also one that stopped half way. */
import { describe, expect, it } from 'vitest';

import { filesRepo, leftFilesRepo, type LeftUnread } from '../src/index.js';
import { TEST_DIALECTS, migrateOnly, useMetaDb } from './helpers/db.js';

const T0 = 1_750_000_000_000;
const AVA = { id: 'usr_x', label: 'Ava Reyes' };

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`leftFilesRepo [${dialect.name}]`, () => {
    const meta = useMetaDb(dialect, migrateOnly);
    const files = (n: number): Promise<string[]> =>
      Promise.all(Array.from({ length: n }, async (_, at) => (await filesRepo(meta()).create({ filename: `${String(at)}.pdf`, mime: 'application/pdf', sizeBytes: 100 + at, sha256: 'a'.repeat(64), kind: 'upload' }, T0 + at)).id));

    it('a look lists what it found, and takes the place of the one before it', async () => {
      const left = leftFilesRepo(meta());
      expect(await left.latest()).toBeNull();
      const [one, two, three] = (await files(3)) as [string, string, string];
      const first = await left.begin(T0);
      expect(await left.latest()).toMatchObject({ id: first, state: 'looking', finishedAt: null, unread: [] });
      await left.found(first, [one, two, three], [], T0 + 1);
      expect(await left.find(first)).toMatchObject({ state: 'looked', finishedAt: T0 + 1 });
      expect(await left.totals(first)).toEqual({ files: 3, bytes: 303, oldest: T0 });
      const all = await left.page(first, null, 10);
      expect(all.map((file) => file.id).sort()).toEqual([one, two, three].sort());
      expect((await left.page(first, all[0]!.id, 1)).map((file) => file.id)).toEqual([all[1]!.id]);
      expect(all[0]).toMatchObject({ mime: 'application/pdf', record: null });

      const away: LeftUnread = { kind: 'removed', database: 'Old shop', table: null };
      const second = await left.begin(T0 + 10);
      await left.found(second, [two], [away], T0 + 11);
      expect(await left.find(first)).toBeNull();
      expect(await left.latest()).toMatchObject({ id: second, unread: [away] });
      expect([await left.lists(one), await left.lists(two)]).toEqual([false, true]);
      // One that is gone has nothing to say any more.
      await left.found(first, [one], [], T0 + 12);
      expect(await left.lists(one)).toBe(false);

      const third = await left.begin(T0 + 20);
      await left.failed(third, T0 + 21);
      expect(await left.latest()).toMatchObject({ id: third, state: 'failed', finishedAt: T0 + 21 });
      expect(await left.ask(third, AVA, T0 + 22)).toBe(false);
    });

    it('a deletion runs once, goes on where it stopped, and counts what went and what stayed', async () => {
      const left = leftFilesRepo(meta());
      const ids = await files(3);
      const look = await left.begin(T0);
      await left.found(look, ids, [], T0 + 1);
      expect(await left.ask(look, AVA, T0 + 2)).toBe(true);
      expect(await left.ask(look, AVA, T0 + 3)).toBe(false);
      expect(await left.find(look)).toMatchObject({ state: 'deleting', askedBy: 'usr_x', askedLabel: 'Ava Reyes', goneAt: T0 + 2 });
      expect([await left.stopped(T0 + 1), await left.stopped(T0 + 2)]).toEqual([[], [look]]);

      const some = await left.take(look, 2, T0 + 4);
      expect(some).toMatchObject({ again: false });
      expect(some.ids).toHaveLength(2);
      // Stopped here: the same two are taken again, and no other.
      expect(await left.take(look, 2, T0 + 5)).toEqual({ ids: [...some.ids].sort(), again: true });
      expect((await left.taken()).sort()).toEqual([...some.ids].sort());
      await left.settle(look, some.ids, { files: 1, bytes: 100, kept: 1 });
      expect(await left.taken()).toEqual([]);

      const unread: LeftUnread[] = [{ kind: 'paused', database: 'Shop', table: null }];
      await left.inTheWay(look, unread);
      await left.rest(look);
      expect(await left.find(look)).toMatchObject({ state: 'looked', goneFiles: 1, goneBytes: 100, keptFiles: 2, unread });
      expect(await left.take(look, 2, T0 + 6)).toEqual({ ids: [], again: false });
    });
  });
}
