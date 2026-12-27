// SPDX-License-Identifier: MIT
/**
 * The tables an installed app uses, per connection (wave 0039).
 *
 * One row per (connection, app, short name). It is how an install knows which
 * tables it made (and so which an uninstall may drop), how a reinstall
 * recognises its own leftovers, and — once apps are prefixed — how a short name
 * the app knows (`tickets`) becomes the real table (`pos_tickets`).
 *
 * ─── The states ────────────────────────────────────────────────────────────
 *
 *   pending   an install is about to create it
 *   created   this install created it (`owned`)
 *   adopted   it was already there, and the app uses it (not `owned`)
 *   shared    another app's table, used through a declared shape (not `owned`)
 *   released  the app was uninstalled and the table kept
 *   dropped   the app was uninstalled and the table dropped with its data
 *
 * A record is never deleted by an uninstall, save a `pending` one (a table an
 * install stopped before making); its manifest row is, and the foreign key
 * sets `manifest_id` to NULL, so the next install of the same app key
 * re-attaches it ({@link appTablesRepo.attach}).
 */

import type { Selectable } from 'kysely';

import { newId } from '../ids.js';
import { keptAnswer, keptRead } from '../kept-reads.js';
import type { MetaDb } from '../connect.js';
import type { AdminiumAppTablesTable } from '../schema/tables.js';
import { packJson, readBool, readJson, rowsInOrder, writeBool } from './util.js';

export const APP_TABLE_STATES = ['pending', 'created', 'adopted', 'shared', 'released', 'dropped'] as const;
export type AppTableState = (typeof APP_TABLE_STATES)[number];

/** `app` — a table of the app's; `sample-ledger` — bookkeeping, hidden from pages and endpoints. */
export type AppTableRole = 'app' | 'sample-ledger';

/** A column rule the installer wrote, with the hash of what it wrote. */
export interface AppTableRule {
  op: string;
  table: string;
  column: string | null;
  valueHash: string;
  overrideId: string;
  /**
   * The operator changed, switched off or deleted it: theirs from then on. Kept
   * so no later version of the app writes it back.
   */
  released?: true;
  /** The add-on whose shape the rule comes from (`invoices`), when a shape owns it. */
  shape?: string;
  /**
   * The app that wrote it and left (`pos`), on a table this app goes on
   * sharing: kept whatever this app's own versions ask for, and taken back
   * only when the last app using the table leaves.
   */
  handedFrom?: string;
}

export interface AppTableRecord {
  id: string;
  appKey: string;
  manifestId: string | null;
  connectionId: string;
  ref: string;
  tableName: string;
  schemaName: string | null;
  owned: boolean;
  state: AppTableState;
  role: AppTableRole;
  prefix: string | null;
  shape: string | null;
  rules: AppTableRule[];
  /**
   * The add-on shape and part the table is built on, `invoices/invoice@1#document`,
   * as checked at install; null for a table of the app's own.
   */
  builtOn: string | null;
  /** The part of its app the table belongs to. */
  module: string | null;
  /** The columns that shape owns. */
  shapeColumns: string[];
  createdAt: number;
  updatedAt: number;
  releasedAt: number | null;
  /** The last uninstall that was looked into for old receipts, by its moment. */
  receiptsLookedAt: number | null;
}

export interface RecordAppTableInput {
  appKey: string;
  manifestId: string | null;
  connectionId: string;
  ref: string;
  tableName: string;
  schemaName?: string | null;
  owned: boolean;
  state: AppTableState;
  role?: AppTableRole;
  prefix?: string | null;
  shape?: string | null;
  builtOn?: string | null;
  shapeColumns?: readonly string[] | null;
  /** The part of its app the table belongs to; `null` clears one a later version no longer names. */
  module?: string | null;
}

/** A stored list of column names, parsed; anything else reads as none. */
function parseNames(value: string | null): string[] {
  if (value === null) return [];
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed.filter((name): name is string => typeof name === 'string') : [];
  } catch {
    return [];
  }
}

function parseRules(value: unknown): AppTableRule[] {
  const parsed = value === null || value === undefined ? [] : readJson<unknown>(value);
  if (!Array.isArray(parsed)) return [];
  // Parsed, never cast: a row written by a later version must not crash this one.
  return parsed.flatMap((entry): AppTableRule[] => {
    if (typeof entry !== 'object' || entry === null) return [];
    const e = entry as Record<string, unknown>;
    if (typeof e['op'] !== 'string' || typeof e['table'] !== 'string') return [];
    if (typeof e['valueHash'] !== 'string' || typeof e['overrideId'] !== 'string') return [];
    const column = typeof e['column'] === 'string' ? e['column'] : null;
    return [
      {
        op: e['op'],
        table: e['table'],
        column,
        valueHash: e['valueHash'],
        overrideId: e['overrideId'],
        ...(e['released'] === true ? { released: true as const } : {}),
        ...(typeof e['shape'] === 'string' ? { shape: e['shape'] } : {}),
        ...(typeof e['handedFrom'] === 'string' ? { handedFrom: e['handedFrom'] } : {}),
      },
    ];
  });
}

/**
 * The real table a record names, as the server speaks of it: the bare name,
 * or `<schema>.<name>` for a table a self-made app keeps in a schema of its
 * own — the id the engine's snapshot gives it.
 */
export function realTableOf(record: { tableName: string; schemaName: string | null }): string {
  return record.schemaName === null ? record.tableName : `${record.schemaName}.${record.tableName}`;
}

function toRecord(row: Selectable<AdminiumAppTablesTable>): AppTableRecord {
  return {
    id: row.id,
    appKey: row.appKey,
    manifestId: row.manifestId,
    connectionId: row.connectionId,
    ref: row.ref,
    tableName: row.tableName,
    schemaName: row.schemaName,
    owned: readBool(row.owned),
    state: (APP_TABLE_STATES as readonly string[]).includes(row.state) ? (row.state as AppTableState) : 'adopted',
    role: row.role === 'sample-ledger' ? 'sample-ledger' : 'app',
    prefix: row.prefix,
    shape: row.shape,
    rules: parseRules(row.rules),
    builtOn: row.builtOn,
    shapeColumns: parseNames(row.shapeColumns),
    module: row.module ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    releasedAt: row.releasedAt,
    receiptsLookedAt: row.receiptsLookedAt ?? null,
  };
}

export function appTablesRepo(meta: MetaDb) {
  const { db } = meta;

  async function find(connectionId: string, appKey: string, ref: string): Promise<AppTableRecord | null> {
    const row = await db
      .selectFrom('adminium_app_tables')
      .selectAll()
      .where('connectionId', '=', connectionId)
      .where('appKey', '=', appKey)
      .where('ref', '=', ref)
      .executeTakeFirst();
    return row === undefined ? null : toRecord(row);
  }

  return {
    find,

    /** Every record of one app on one connection, in the order they were made. */
    async forInstall(connectionId: string, appKey: string): Promise<AppTableRecord[]> {
      const rows = await rowsInOrder(
        db,
        'adminium_app_tables',
        db
          .selectFrom('adminium_app_tables')
          .select('id')
          .where('connectionId', '=', connectionId)
          .where('appKey', '=', appKey)
          .orderBy('createdAt', 'asc')
          .orderBy('id', 'asc'),
      );
      return rows.map(toRecord);
    },

    /** Every record on one connection, of every app. */
    async forConnection(connectionId: string): Promise<AppTableRecord[]> {
      const records = await keptRead(meta, ['adminium_app_tables'], `app-tables:${connectionId}`, async () => {
        // Put in order here: a sorted read of whole rows is more than a small MySQL's sort holds, and a second read costs every save one.
        const rows = await db.selectFrom('adminium_app_tables').selectAll().where('connectionId', '=', connectionId).execute();
        return rows.toSorted((a, b) => Number(a.createdAt) - Number(b.createdAt) || (a.id < b.id ? -1 : 1)).map(toRecord);
      });
      return [...records];
    },

    /**
     * Every app that records a real table — "who else uses this?" `real` is
     * the table as {@link realTableOf} names it: a bare name is the one in the
     * default schema (a record with no schema), `<schema>.<name>` the one in
     * that schema. A table of the same name in another schema is another table.
     */
    async byTable(connectionId: string, real: string): Promise<AppTableRecord[]> {
      const dot = real.indexOf('.');
      const schemaName = dot < 0 ? null : real.slice(0, dot);
      const tableName = dot < 0 ? real : real.slice(dot + 1);
      // A save that has read the connection's records already finds its table among them.
      const known = (await keptAnswer<AppTableRecord[]>(meta, ['adminium_app_tables'], `app-tables:${connectionId}`))?.filter((record) => record.tableName === tableName && (record.schemaName ?? null) === schemaName) ?? [];
      if (known.length > 0) return known;
      const records = await keptRead(meta, ['adminium_app_tables'], `app-tables:${connectionId}:${real}`, async () => {
        const rows = await db
          .selectFrom('adminium_app_tables')
          .selectAll()
          .where('connectionId', '=', connectionId)
          .where('tableName', '=', tableName)
          .where((eb) => (schemaName === null ? eb('schemaName', 'is', null) : eb('schemaName', '=', schemaName)))
          .execute();
        return rows.map(toRecord);
      });
      return [...records];
    },

    /**
     * Write a record, or bring an existing one up to date — idempotent on
     * (connection, app, short name), so a resumed install re-running this step
     * does not collide with its first attempt.
     *
     * An existing record keeps `owned` once it is true: a table this app
     * created stays this app's, even when a later install finds it already
     * there and would otherwise call it adopted.
     */
    async record(input: RecordAppTableInput, at: number = Date.now()): Promise<AppTableRecord> {
      const held = await find(input.connectionId, input.appKey, input.ref);
      if (held !== null) {
        const owned = held.owned || input.owned;
        // A table this app created — found again by a resumed install, or by a
        // reinstall after an uninstall kept it — is still `created`, not adopted.
        const state = held.owned && input.state === 'adopted' ? 'created' : input.state;
        await db
          .updateTable('adminium_app_tables')
          .set({
            manifestId: input.manifestId,
            tableName: input.tableName,
            // `null` says the table is the default schema's (one moved out of a schema); left out, the held schema stays.
            schemaName: input.schemaName === undefined ? held.schemaName : input.schemaName,
            owned: writeBool(meta, owned),
            state,
            role: input.role ?? held.role,
            prefix: input.prefix ?? held.prefix,
            // `null` clears a shape a later version no longer declares; left out, the held one stays.
            shape: input.shape === undefined ? held.shape : input.shape,
            ...(input.builtOn === undefined ? {} : { builtOn: input.builtOn }),
            ...(input.shapeColumns === undefined ? {} : { shapeColumns: input.shapeColumns === null ? null : JSON.stringify(input.shapeColumns) }),
            ...(input.module === undefined ? {} : { module: input.module }),
            releasedAt: null,
            updatedAt: at,
          })
          .where('id', '=', held.id)
          .execute();
        return (await find(input.connectionId, input.appKey, input.ref)) as AppTableRecord;
      }
      const values = {
        id: newId('atb'),
        appKey: input.appKey,
        manifestId: input.manifestId,
        connectionId: input.connectionId,
        ref: input.ref,
        tableName: input.tableName,
        schemaName: input.schemaName ?? null,
        owned: writeBool(meta, input.owned),
        state: input.state,
        role: input.role ?? 'app',
        prefix: input.prefix ?? null,
        shape: input.shape ?? null,
        rules: null,
        builtOn: input.builtOn ?? null,
        shapeColumns: input.shapeColumns === undefined || input.shapeColumns === null ? null : JSON.stringify(input.shapeColumns),
        ...(input.module === undefined || input.module === null ? {} : { module: input.module }),
        createdAt: at,
        updatedAt: at,
        releasedAt: null,
      };
      await db.insertInto('adminium_app_tables').values(values).execute();
      return (await find(input.connectionId, input.appKey, input.ref)) as AppTableRecord;
    },

    /** Move one record to a new state (`pending` → `created`, …). */
    async setState(id: string, state: AppTableState, at: number = Date.now()): Promise<void> {
      await db
        .updateTable('adminium_app_tables')
        .set({
          state,
          updatedAt: at,
          ...(state === 'released' || state === 'dropped' ? { releasedAt: at } : {}),
        })
        .where('id', '=', id)
        .execute();
    },

    /** The uninstall of this moment was looked into for old receipts of the table: it is not looked into again. */
    async setReceiptsLooked(id: string, at: number): Promise<void> {
      await db.updateTable('adminium_app_tables').set({ receiptsLookedAt: at }).where('id', '=', id).execute();
    },

    /** Replace the column rules the installer wrote for one table. */
    async setRules(id: string, rules: readonly AppTableRule[], at: number = Date.now()): Promise<void> {
      await db
        .updateTable('adminium_app_tables')
        .set({ rules: packJson(rules), updatedAt: at })
        .where('id', '=', id)
        .execute();
    },

    /**
     * Forget the tables an install was about to create and never recorded as
     * made (`pending`): its uninstall leaves no claim on a name, so a table
     * made by hand under it later is never taken for the app's own.
     */
    async removePending(connectionId: string, appKey: string): Promise<number> {
      const res = await db.deleteFrom('adminium_app_tables').where('connectionId', '=', connectionId).where('appKey', '=', appKey).where('state', '=', 'pending').executeTakeFirst();
      return Number(res.numDeletedRows);
    },

    /**
     * Re-attach an app's leftover records to a fresh install's manifest row.
     * The foreign key set them to NULL when the previous row went. A `pending`
     * record left so (an install stopped, then uninstalled) is forgotten
     * first: it is no table the app made.
     */
    async attach(connectionId: string, appKey: string, manifestId: string, at: number = Date.now()): Promise<number> {
      await db.deleteFrom('adminium_app_tables').where('connectionId', '=', connectionId).where('appKey', '=', appKey).where('state', '=', 'pending').where('manifestId', 'is', null).execute();
      const res = await db
        .updateTable('adminium_app_tables')
        .set({ manifestId, updatedAt: at })
        .where('connectionId', '=', connectionId)
        .where('appKey', '=', appKey)
        .executeTakeFirst();
      return Number(res.numUpdatedRows);
    },

    /** Short name → real table (`<schema>.<name>` for one in a schema of its own), for the tables this install actually has. */
    async realNames(connectionId: string, appKey: string): Promise<Record<string, string>> {
      const rows = await db
        .selectFrom('adminium_app_tables')
        .select(['ref', 'tableName', 'schemaName', 'state'])
        .where('connectionId', '=', connectionId)
        .where('appKey', '=', appKey)
        .execute();
      const out: Record<string, string> = {};
      for (const row of rows) {
        if (row.state === 'dropped' || row.state === 'pending') continue;
        out[row.ref] = realTableOf(row);
      }
      return out;
    },
  };
}
