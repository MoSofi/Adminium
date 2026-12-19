// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A chat agent's "Available" switch (wave 0232), on every available dialect:
 * no row is off; the first press makes the row and the next ones move it, at
 * once from many presses still one row; one install's switch is not
 * another's; the install id takes its full width and refuses one character
 * more; and a person removed takes their switches with them.
 */
import { describe, expect, it } from 'vitest';

import { CHAT_AVAILABLE_INSTALL_WIDTH, chatAvailableRepo, usersRepo } from '../src/index.js';
import { TEST_DIALECTS, migrateOnly, useMetaDb } from './helpers/db.js';

const T0 = 1_750_000_000_000;

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`a chat agent's Available switch [${dialect.name}]`, () => {
    const meta = useMetaDb(dialect, migrateOnly);
    const person = async (name: string) => (await usersRepo(meta()).create({ email: `${name}@example.test`, name, passwordHash: 'x' })).id;

    it('is off with no row, on with the first press, and moves with each one after', async () => {
      const ana = await person('ana');
      const switches = chatAvailableRepo(meta());
      expect(await switches.of('inst-1', ana)).toBeNull();
      expect(await switches.listOn('inst-1')).toEqual([]);
      await switches.set({ installId: 'inst-1', userId: ana, available: true }, T0);
      expect(await switches.of('inst-1', ana)).toEqual({ userId: ana, available: true, changedAt: T0 });
      await switches.set({ installId: 'inst-1', userId: ana, available: false }, T0 + 1_000);
      expect(await switches.of('inst-1', ana)).toEqual({ userId: ana, available: false, changedAt: T0 + 1_000 });
      // The same value again still stamps the press.
      await switches.set({ installId: 'inst-1', userId: ana, available: false }, T0 + 2_000);
      expect((await switches.of('inst-1', ana))?.changedAt).toBe(T0 + 2_000);
    });

    it('keeps one row per person and install, however many presses come at once', async () => {
      const ana = await person('ana');
      const ben = await person('ben');
      const switches = chatAvailableRepo(meta());
      await Promise.all(Array.from({ length: 6 }, (_, n) => switches.set({ installId: 'inst-1', userId: ana, available: n % 2 === 0 }, T0 + n)));
      await switches.set({ installId: 'inst-1', userId: ben, available: true }, T0);
      await switches.set({ installId: 'inst-2', userId: ben, available: false }, T0);
      const one = await switches.listOn('inst-1');
      expect(one.map((row) => row.userId).sort()).toEqual([ana, ben].sort());
      expect(one.find((row) => row.userId === ben)?.available).toBe(true);
      expect(await switches.listOn('inst-2')).toEqual([{ userId: ben, available: false, changedAt: T0 }]);
    });

    it('takes an install id of its full width, and refuses a longer one', async () => {
      const ana = await person('ana');
      const switches = chatAvailableRepo(meta());
      const wide = 'i'.repeat(CHAT_AVAILABLE_INSTALL_WIDTH);
      await switches.set({ installId: wide, userId: ana, available: true }, T0);
      expect((await switches.of(wide, ana))?.available).toBe(true);
      await expect(switches.set({ installId: `${wide}x`, userId: ana, available: true }, T0)).rejects.toThrow(RangeError);
    });

    it('goes with the person removed, by the database\'s own cascade', async () => {
      const ana = await person('ana');
      const ben = await person('ben');
      const switches = chatAvailableRepo(meta());
      await switches.set({ installId: 'inst-1', userId: ana, available: true }, T0);
      await switches.set({ installId: 'inst-1', userId: ben, available: true }, T0);
      await meta().db.deleteFrom('adminium_users').where('id', '=', ana).execute();
      expect((await switches.listOn('inst-1')).map((row) => row.userId)).toEqual([ben]);
    });
  });
}
