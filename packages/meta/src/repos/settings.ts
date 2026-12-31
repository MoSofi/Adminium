// SPDX-License-Identifier: MIT
/**
 * settingsRepo — adminium_settings. Stores explicit overrides
 * only; reads resolve `stored ?? registry default`.
 */

import type { MetaDb } from '../connect.js';
import {
  SETTINGS_REGISTRY,
  isSettingKey,
  type SettingKey,
  type SettingValue,
} from '../schema/settings-registry.js';
import { MetaValidationError, packJson, readJsonFrom } from './util.js';

export class UnknownSettingError extends Error {
  override name = 'UnknownSettingError';
  constructor(key: string) {
    super(`unknown settings key: ${JSON.stringify(key)}`);
  }
}

function assertKey(key: string): asserts key is SettingKey {
  if (!isSettingKey(key)) throw new UnknownSettingError(key);
}

export function settingsRepo(meta: MetaDb) {
  const { db } = meta;
  return {
    /** Registry default merged with the stored override, validated on the way out. */
    async get<K extends SettingKey>(key: K): Promise<SettingValue<K>> {
      assertKey(key);
      const def = SETTINGS_REGISTRY[key];
      const row = await db.selectFrom('adminium_settings').selectAll().where('key', '=', key).executeTakeFirst();
      if (!row) return def.default as SettingValue<K>;
      return def.schema.parse(readJsonFrom(meta, row.value)) as SettingValue<K>;
    },

    /** Validate and upsert an explicit override. */
    async set<K extends SettingKey>(
      key: K,
      value: SettingValue<K>,
      opts: { updatedBy?: string | null; at?: number } = {},
    ): Promise<void> {
      assertKey(key);
      const def = SETTINGS_REGISTRY[key];
      const parsed = def.schema.safeParse(value);
      if (!parsed.success) {
        throw new MetaValidationError(`invalid value for setting ${key}`, parsed.error.issues);
      }
      const at = opts.at ?? Date.now();
      const packed = packJson(parsed.data);
      const updatedBy = opts.updatedBy ?? null;
      const res = await db
        .updateTable('adminium_settings')
        .set({ value: packed, updatedAt: at, updatedBy })
        .where('key', '=', key)
        .executeTakeFirst();
      if (Number(res.numUpdatedRows) === 0) {
        await db
          .insertInto('adminium_settings')
          .values({ key, value: packed, updatedAt: at, updatedBy })
          .execute();
      }
    },

    /**
     * An override made from what it says now, whoever else changes it at the
     * same moment (another server on this database included): the row is held
     * from the read to the write, so no change is written over.
     */
    async change<K extends SettingKey>(key: K, make: (now: SettingValue<K>) => SettingValue<K>, opts: { updatedBy?: string | null } = {}): Promise<void> {
      assertKey(key);
      const def = SETTINGS_REGISTRY[key];
      const stored = async (): Promise<boolean> => (await db.selectFrom('adminium_settings').select('key').where('key', '=', key).executeTakeFirst()) !== undefined;
      // A row that is not there cannot be held: the first change writes the default, and two of them at once write it once.
      if (!(await stored())) {
        try {
          await db.insertInto('adminium_settings').values({ key, value: packJson(def.default), updatedAt: Date.now(), updatedBy: opts.updatedBy ?? null }).execute();
        } catch (error) {
          if (!(await stored())) throw error;
        }
      }
      await db.transaction().execute(async (trx) => {
        const read = trx.selectFrom('adminium_settings').select('value').where('key', '=', key);
        // SQLite has one writer and no `FOR UPDATE`.
        const row = await (meta.dialect === 'sqlite' ? read : read.forUpdate()).executeTakeFirst();
        const parsed = def.schema.safeParse(make((row === undefined ? def.default : def.schema.parse(readJsonFrom(meta, row.value))) as SettingValue<K>));
        if (!parsed.success) throw new MetaValidationError(`invalid value for setting ${key}`, parsed.error.issues);
        const values = { value: packJson(parsed.data), updatedAt: Date.now(), updatedBy: opts.updatedBy ?? null };
        // Taken away meanwhile: put back with the change in it.
        if (row === undefined) await trx.insertInto('adminium_settings').values({ key, ...values }).execute();
        else await trx.updateTable('adminium_settings').set(values).where('key', '=', key).execute();
      });
    },

    /** Remove an override — the key falls back to the registry default. */
    async unset(key: SettingKey): Promise<boolean> {
      assertKey(key);
      const res = await db.deleteFrom('adminium_settings').where('key', '=', key).executeTakeFirst();
      return Number(res.numDeletedRows) === 1;
    },

    /** Explicit overrides only (validated); unknown/stale keys are skipped. */
    async overrides(): Promise<Partial<Record<SettingKey, unknown>>> {
      const rows = await db.selectFrom('adminium_settings').selectAll().execute();
      const out: Partial<Record<SettingKey, unknown>> = {};
      for (const row of rows) {
        if (!isSettingKey(row.key)) continue;
        const parsed = SETTINGS_REGISTRY[row.key].schema.safeParse(readJsonFrom(meta, row.value));
        if (parsed.success) out[row.key] = parsed.data;
      }
      return out;
    },
  };
}

export type SettingsRepo = ReturnType<typeof settingsRepo>;
