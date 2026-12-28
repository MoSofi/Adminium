// SPDX-License-Identifier: MIT
/**
 * Holds (wave 0151), on every available dialect: one active hold per person,
 * also when two are placed at once; a lift forgets the keys; the snapshot is
 * replaced whole; and what the sweep is told to keep.
 */
import { describe, expect, it } from 'vitest';

import { HoldExistsError, NO_HELD_KEYS, connectionsRepo, heldRowKey, holdsRepo, isRowHeld, type PlaceHoldInput } from '../src/index.js';
import { TEST_DIALECTS, migrateOnly, useMetaDb } from './helpers/db.js';

const T0 = 1_750_000_000_000;
const crypto = { encrypt: (value: string) => value, decrypt: (value: string) => value };
let n = 0;
const person = (over: Partial<PlaceHoldInput> = {}): PlaceHoldInput => {
  n += 1;
  return { connectionId: 'conn_1', appKey: 'people', personTable: 'public.hr_people', personKey: String(n), userId: `usr_${String(n)}`, reason: 'A claim', placedBy: 'usr_keeper', ...over };
};

describe('a held row', () => {
  const held = { users: new Set<string>(), rows: new Set([heldRowKey('c', 'public.letters', '7')]), subjects: new Set<string>() };
  it('is found by the spelling it was stored under, or by its bare name when that is the one held', () => {
    expect(isRowHeld(held, 'c', 'public.letters', '7')).toBe(true);
    expect(isRowHeld({ ...held, rows: new Set([heldRowKey('c', 'letters', '7')]) }, 'c', 'public.letters', '7')).toBe(true);
  });
  it('is nothing else', () => {
    expect(isRowHeld(held, 'c', 'public.letters', '8')).toBe(false);
    expect(isRowHeld(held, 'other', 'public.letters', '7')).toBe(false);
    expect(isRowHeld(held, null, 'public.letters', '7')).toBe(false);
    expect(isRowHeld(NO_HELD_KEYS, 'c', 'public.letters', '7')).toBe(false);
  });
});

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`holds [${dialect.name}]`, () => {
    const meta = useMetaDb(dialect, migrateOnly);
    const connection = async (): Promise<string> => {
      n += 1;
      return (await connectionsRepo(meta(), crypto).create({ name: `held-${String(n)}`, engine: 'postgres', sourceKind: 'dsn', introspectDsn: 'postgres://x/y', dataDsn: 'postgres://x/y' } as never)).id;
    };

    it('places one active hold per person, and another after a lift', async () => {
      const holds = holdsRepo(meta());
      const input = person({ connectionId: await connection() });
      const first = await holds.place(input, T0);
      await expect(holds.place(input, T0 + 1)).rejects.toBeInstanceOf(HoldExistsError);
      expect(await holds.lift(first.id, 'usr_keeper', T0 + 2)).toBe(true);
      expect(await holds.lift(first.id, 'usr_keeper', T0 + 3)).toBe(false);
      const second = await holds.place(input, T0 + 4);
      expect(second.id).not.toBe(first.id);
      expect((await holds.active()).map((hold) => hold.id)).toContain(second.id);
      expect((await holds.findById(first.id))?.liftedAt).toBe(T0 + 2);
    });

    it('lets only one of two placed at once through', async () => {
      const holds = holdsRepo(meta());
      const input = person({ connectionId: await connection() });
      const results = await Promise.allSettled(Array.from({ length: 6 }, () => holds.place(input, T0)));
      expect(results.filter((one) => one.status === 'fulfilled')).toHaveLength(1);
      for (const one of results) if (one.status === 'rejected') expect(one.reason).toBeInstanceOf(HoldExistsError);
    });

    it('replaces its keys whole, and a lift forgets them', async () => {
      const holds = holdsRepo(meta());
      const input = person({ connectionId: await connection() });
      const hold = await holds.place(input, T0);
      const key = (rowKey: string) => ({ connectionId: input.connectionId, tableRef: 'public.letters', rowKey });
      await holds.replaceKeys(hold.id, [key('1'), key('2'), key('2')]);
      expect((await holds.keysOf(hold.id)).map((one) => one.rowKey).sort()).toEqual(['1', '2']);
      await holds.replaceKeys(hold.id, [key('3')]);
      expect((await holds.keysOf(hold.id)).map((one) => one.rowKey)).toEqual(['3']);
      await holds.lift(hold.id, 'usr_keeper', T0 + 1);
      expect(await holds.keysOf(hold.id)).toEqual([]);
    });

    it('says whether one row is held at this moment: the person, a row of theirs, by either name of its table', async () => {
      const holds = holdsRepo(meta());
      const input = person({ connectionId: await connection() });
      const hold = await holds.place(input, T0);
      await holds.replaceKeys(hold.id, [{ connectionId: input.connectionId, tableRef: 'letters', rowKey: '7' }]);
      const asks = (table: string, key: string, connectionId = input.connectionId) => holds.holdsRow(connectionId, table, key);
      expect(await asks('public.hr_people', input.personKey)).toBe(true);
      expect(await asks('public.letters', '7')).toBe(true);
      expect(await asks('public.letters', '8')).toBe(false);
      expect(await asks('public.orders', '7')).toBe(false);
      expect(await asks('public.letters', '7', 'conn_other')).toBe(false);
      await holds.lift(hold.id, 'usr_keeper', T0 + 1);
      expect(await asks('public.hr_people', input.personKey)).toBe(false);
      expect(await asks('public.letters', '7')).toBe(false);
    });

    it('writes down who asked to be deleted under it, once each, and keeps it over the lift', async () => {
      const holds = holdsRepo(meta());
      const input = person({ connectionId: await connection() });
      const hold = await holds.place(input, T0);
      const ask = (key: string, at: number, choice: string | null = null) => ({ table: 'public.people', key, email: 'email', choice, at });
      expect((await holds.asked()).some((one) => one.id === hold.id)).toBe(false);
      expect(await holds.askForget([hold.id], ask('1', T0 + 1))).toBe(true);
      expect(await holds.askForget([hold.id], ask('1', T0 + 9, 'keep'))).toBe(false);
      expect(await holds.askForget([hold.id, 'hold_gone'], ask('2', T0 + 2))).toBe(true);
      expect(await holds.askForget(['hold_gone'], ask('2', T0 + 2))).toBe(false);
      await holds.lift(hold.id, 'usr_keeper', T0 + 10);
      expect((await holds.asked()).find((one) => one.id === hold.id)).toEqual({ id: hold.id, connectionId: input.connectionId, appKey: 'people', liftedAt: T0 + 10, asks: [ask('1', T0 + 1, 'keep'), ask('2', T0 + 2)] });
      // A hold as it is read elsewhere says nothing of it.
      expect(await holds.findById(hold.id)).not.toHaveProperty('forgetAsked');
    });

    it('writes a large snapshot', async () => {
      const holds = holdsRepo(meta());
      const input = person({ connectionId: await connection() });
      const hold = await holds.place(input, T0);
      await holds.replaceKeys(hold.id, Array.from({ length: 1201 }, (_, i) => ({ connectionId: input.connectionId, tableRef: 't', rowKey: String(i) })));
      expect(await holds.keysOf(hold.id)).toHaveLength(1201);
    });

    it('tells the sweep who and what to keep, and nothing of a lifted hold', async () => {
      const holds = holdsRepo(meta());
      for (const hold of await holds.active()) await holds.lift(hold.id, 'usr_keeper', T0);
      expect(await holds.heldKeys()).toBe(NO_HELD_KEYS);
      const input = person({ connectionId: await connection() });
      const hold = await holds.place(input, T0);
      await holds.replaceKeys(hold.id, [{ connectionId: input.connectionId, tableRef: 'public.letters', rowKey: '9' }]);
      const held = await holds.heldKeys();
      expect([...held.users]).toEqual([input.userId]);
      expect(isRowHeld(held, input.connectionId, 'public.letters', '9')).toBe(true);
      expect(isRowHeld(held, input.connectionId, input.personTable, input.personKey)).toBe(true);
      await holds.lift(hold.id, 'usr_keeper', T0 + 1);
      expect(await holds.heldKeys()).toBe(NO_HELD_KEYS);
    });
  });
}
