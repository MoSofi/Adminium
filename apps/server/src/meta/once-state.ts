// SPDX-License-Identifier: MIT
/**
 * WHERE WORK DONE ONCE KEEPS HOW FAR IT IS: one setting, moved on by one
 * server at a time. A server takes the work by moving the row on from the
 * moment it read it (`stamp`); another finds it taken. One that stops
 * half-way leaves its claim (`by`), taken over after {@link CLAIM_MS}.
 */
import { SETTINGS_REGISTRY, readJsonFrom, type MetaDb, type SettingValue } from '@adminium/meta';

/** A claim older than this is a server's that stopped. */
export const CLAIM_MS = 5 * 60_000;

type OnceKey = 'automations.firstStarts' | 'privacy.workedOutAgain' | 'privacy.copiesLeft';

export interface OnceState<T> {
  read(): Promise<{ state: T | null; stamp: number }>;
  /** Writes the state only if the row is still the one read at `stamp`; its new stamp, or null when another server was first. */
  write(state: T, stamp: number): Promise<number | null>;
}

export function onceState<K extends OnceKey>(meta: MetaDb, key: K, now: () => number): OnceState<NonNullable<SettingValue<K>>> {
  type State = NonNullable<SettingValue<K>>;
  async function read(): Promise<{ state: State | null; stamp: number }> {
    const row = await meta.db.selectFrom('adminium_settings').select(['value', 'updatedAt']).where('key', '=', key).executeTakeFirst();
    return row === undefined ? { state: null, stamp: 0 } : { state: SETTINGS_REGISTRY[key].schema.parse(readJsonFrom(meta, row.value)) as State | null, stamp: Number(row.updatedAt) };
  }
  return {
    read,
    async write(state, stamp) {
      const next = Math.max(now(), stamp + 1);
      const value = JSON.stringify(state);
      if (stamp > 0) {
        const moved = await meta.db.updateTable('adminium_settings').set({ value, updatedAt: next }).where('key', '=', key).where('updatedAt', '=', stamp).executeTakeFirst();
        return Number(moved.numUpdatedRows) === 1 ? next : null;
      }
      try {
        await meta.db.insertInto('adminium_settings').values({ key, value, updatedAt: next, updatedBy: null }).execute();
        return next;
      } catch (error) {
        if ((await read()).state === null) throw error;
        return null;
      }
    },
  };
}
