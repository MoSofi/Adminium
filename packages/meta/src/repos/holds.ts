// SPDX-License-Identifier: MIT
/**
 * holdsRepo — adminium_holds and adminium_hold_keys (0151): a person whose
 * records must not be deleted for now, and the keys of those records as last
 * read from the source database. The sweep skips what {@link HeldKeys} names.
 */
import type { MetaDb } from '../connect.js';
import { newId } from '../ids.js';
import { auditEntityKeyPart } from '../schema/json-payloads.js';
import { affected, packJson, readJsonOrNull } from './util.js';

export interface Hold {
  id: string;
  connectionId: string;
  appKey: string;
  personTable: string;
  personKey: string;
  userId: string | null;
  reason: string;
  placedBy: string;
  placedAt: number;
  liftedBy: string | null;
  liftedAt: number | null;
}

export interface PlaceHoldInput {
  connectionId: string;
  appKey: string;
  personTable: string;
  personKey: string;
  userId?: string | null | undefined;
  reason: string;
  placedBy: string;
}

/** Somebody whose "delete my details" a hold refused: by their row, never by what it holds. */
export interface ForgetAsk {
  table: string;
  key: string;
  /** The column their address is in: once it is empty, what they asked for is done. */
  email: string;
  /** What they answered when the app asked what becomes of what they made. */
  choice: string | null;
  /** When they first asked. */
  at: number;
}

/** A hold with those it refused, lifted or not. */
export interface AskedHold {
  id: string;
  connectionId: string;
  appKey: string;
  liftedAt: number | null;
  asks: ForgetAsk[];
}

export interface HoldKey {
  connectionId: string;
  tableRef: string;
  rowKey: string;
}

/** What the sweep must leave alone: people by account, rows by {@link heldRowKey}, and whose records by {@link heldSubjectKey}. */
export interface HeldKeys {
  users: ReadonlySet<string>;
  rows: ReadonlySet<string>;
  subjects: ReadonlySet<string>;
}

export const NO_HELD_KEYS: HeldKeys = { users: new Set(), rows: new Set(), subjects: new Set() };

/** A held person's key on a connection: what a read-log row's `subject_key` names. */
export function heldSubjectKey(connectionId: string, personKey: string): string {
  return `${connectionId}\u0000${auditEntityKeyPart(personKey)}`;
}

/** One row's name in {@link HeldKeys}. A NUL cannot occur in any of the three. */
export function heldRowKey(connectionId: string, table: string, rowKey: string): string {
  return `${connectionId}\u0000${auditEntityKeyPart(table)}\u0000${auditEntityKeyPart(rowKey)}`;
}

/** Whether a row is held, whichever way its table is spelled: `public.letters` or `letters`. */
export function isRowHeld(held: HeldKeys, connectionId: string | null, table: string | null, rowKey: string | null): boolean {
  if (held.rows.size === 0 || connectionId === null || table === null || rowKey === null) return false;
  return held.rows.has(heldRowKey(connectionId, table, rowKey)) || held.rows.has(heldRowKey(connectionId, table.slice(table.lastIndexOf('.') + 1), rowKey));
}

/** A person already under an active hold: there is one per person. */
export class HoldExistsError extends Error {
  override name = 'HoldExistsError';
  constructor(readonly holdId: string) {
    super('This person already has an active hold.');
  }
}

const KEY_BATCH = 500;

export function holdsRepo(meta: MetaDb) {
  const { db } = meta;
  const mapped = ({ forgetAsked: _asked, ...row }: Hold & { forgetAsked?: string | null }): Hold => ({
    ...row,
    placedAt: Number(row.placedAt),
    liftedAt: row.liftedAt === null ? null : Number(row.liftedAt),
  });
  return {
    /** A new active hold. Holds on one connection are placed one at a time, so two at once cannot both pass the check. */
    async place(input: PlaceHoldInput, at: number = Date.now()): Promise<Hold> {
      const personTable = auditEntityKeyPart(input.personTable);
      const personKey = auditEntityKeyPart(input.personKey);
      return db.transaction().execute(async (trx) => {
        const lock = trx.selectFrom('adminium_connections').select('id').where('id', '=', input.connectionId);
        await (meta.dialect === 'sqlite' ? lock : lock.forUpdate()).executeTakeFirst();
        const held = await trx
          .selectFrom('adminium_holds')
          .select('id')
          .where('connectionId', '=', input.connectionId)
          .where('appKey', '=', input.appKey)
          .where('personTable', '=', personTable)
          .where('personKey', '=', personKey)
          .where('liftedAt', 'is', null)
          .executeTakeFirst();
        if (held !== undefined) throw new HoldExistsError(held.id);
        const row: Hold = {
          id: newId('hold'),
          connectionId: input.connectionId,
          appKey: input.appKey,
          personTable,
          personKey,
          userId: input.userId ?? null,
          reason: input.reason,
          placedBy: input.placedBy,
          placedAt: at,
          liftedBy: null,
          liftedAt: null,
        };
        await trx.insertInto('adminium_holds').values(row).execute();
        return row;
      });
    },

    /** Ends an active hold, and forgets its keys: the next sweep treats those rows as any other. */
    async lift(id: string, by: string, at: number = Date.now()): Promise<boolean> {
      return db.transaction().execute(async (trx) => {
        const res = await trx.updateTable('adminium_holds').set({ liftedBy: by, liftedAt: at }).where('id', '=', id).where('liftedAt', 'is', null).executeTakeFirst();
        if (affected(res.numUpdatedRows) !== 1) return false;
        await trx.deleteFrom('adminium_hold_keys').where('holdId', '=', id).execute();
        return true;
      });
    },

    async findById(id: string): Promise<Hold | null> {
      const row = await db.selectFrom('adminium_holds').selectAll().where('id', '=', id).executeTakeFirst();
      return row === undefined ? null : mapped(row as Hold);
    },

    /** Newest first. */
    async list(opts: { active?: boolean; limit?: number } = {}): Promise<Hold[]> {
      let query = db.selectFrom('adminium_holds').selectAll();
      if (opts.active === true) query = query.where('liftedAt', 'is', null);
      const rows = await query.orderBy('placedAt', 'desc').orderBy('id', 'desc').limit(opts.limit ?? 500).execute();
      return rows.map((row) => mapped(row as Hold));
    },

    /** Every active hold: read once a night, and asked of a delete. */
    async active(): Promise<Hold[]> {
      const rows = await db.selectFrom('adminium_holds').selectAll().where('liftedAt', 'is', null).execute();
      return rows.map((row) => mapped(row as Hold));
    },

    /** Writes down that these holds refused somebody's wish to be deleted. Asked again, the first day stands. Answers whether it is new to any of them. */
    async askForget(ids: readonly string[], ask: ForgetAsk): Promise<boolean> {
      let fresh = false;
      for (const id of ids) {
        await db.transaction().execute(async (trx) => {
          const held = trx.selectFrom('adminium_holds').select('forgetAsked').where('id', '=', id);
          const row = await (meta.dialect === 'sqlite' ? held : held.forUpdate()).executeTakeFirst();
          if (row === undefined) return;
          const asks = readJsonOrNull<ForgetAsk[]>(row.forgetAsked) ?? [];
          const before = asks.find((one) => one.table === ask.table && one.key === ask.key);
          if (before === undefined) fresh = true;
          const next = before === undefined ? [...asks, ask] : asks.map((one) => (one === before ? { ...ask, at: one.at } : one));
          await trx.updateTable('adminium_holds').set({ forgetAsked: packJson(next) }).where('id', '=', id).execute();
        });
      }
      return fresh;
    },

    /** The holds, lifted ones too, that refused somebody, the newest first. */
    async asked(limit = 500): Promise<AskedHold[]> {
      const rows = await db.selectFrom('adminium_holds').select(['id', 'connectionId', 'appKey', 'liftedAt', 'forgetAsked']).where('forgetAsked', 'is not', null).orderBy('placedAt', 'desc').orderBy('id', 'desc').limit(limit).execute();
      return rows.map(({ forgetAsked, liftedAt, ...row }) => ({ ...row, liftedAt: liftedAt === null ? null : Number(liftedAt), asks: readJsonOrNull<ForgetAsk[]>(forgetAsked) ?? [] }));
    },

    /** The hold's snapshot of keys, replaced whole: a failure leaves the one before. */
    async replaceKeys(holdId: string, keys: readonly HoldKey[]): Promise<void> {
      const unique = new Map(keys.map((key) => {
        const row = { holdId, connectionId: key.connectionId, tableRef: auditEntityKeyPart(key.tableRef), rowKey: auditEntityKeyPart(key.rowKey) };
        return [`${row.connectionId}\u0000${row.tableRef}\u0000${row.rowKey}`, row] as const;
      }));
      const rows = [...unique.values()];
      await db.transaction().execute(async (trx) => {
        await trx.deleteFrom('adminium_hold_keys').where('holdId', '=', holdId).execute();
        for (let at = 0; at < rows.length; at += KEY_BATCH) await trx.insertInto('adminium_hold_keys').values(rows.slice(at, at + KEY_BATCH)).execute();
      });
    },

    async keysOf(holdId: string): Promise<HoldKey[]> {
      return db.selectFrom('adminium_hold_keys').select(['connectionId', 'tableRef', 'rowKey']).where('holdId', '=', holdId).execute();
    },

    /** What every active hold keeps, as the sweep asks it. */
    /** Whether one row is under an active hold at this moment: asked just before it is written. */
    async holdsRow(connectionId: string, table: string, rowKey: string): Promise<boolean> {
      // A file may keep its table by its bare name.
      const names = [...new Set([table, table.slice(table.lastIndexOf('.') + 1)])];
      const person = await db.selectFrom('adminium_holds').select('id').where('liftedAt', 'is', null).where('connectionId', '=', connectionId).where('personTable', 'in', names).where('personKey', '=', rowKey).executeTakeFirst();
      if (person !== undefined) return true;
      const key = await db
        .selectFrom('adminium_hold_keys')
        .innerJoin('adminium_holds', 'adminium_holds.id', 'adminium_hold_keys.holdId')
        .select('adminium_holds.id')
        .where('adminium_holds.liftedAt', 'is', null)
        .where('adminium_hold_keys.connectionId', '=', connectionId)
        .where('adminium_hold_keys.tableRef', 'in', names)
        .where('adminium_hold_keys.rowKey', '=', rowKey)
        .executeTakeFirst();
      return key !== undefined;
    },
    async heldKeys(): Promise<HeldKeys> {
      const active = await db.selectFrom('adminium_holds').select(['id', 'connectionId', 'personTable', 'personKey', 'userId']).where('liftedAt', 'is', null).execute();
      if (active.length === 0) return NO_HELD_KEYS;
      const users = new Set(active.flatMap((hold) => (hold.userId === null ? [] : [hold.userId])));
      const rows = new Set(active.map((hold) => heldRowKey(hold.connectionId, hold.personTable, hold.personKey)));
      const keys = await db
        .selectFrom('adminium_hold_keys')
        .innerJoin('adminium_holds', 'adminium_holds.id', 'adminium_hold_keys.holdId')
        .select(['adminium_hold_keys.connectionId', 'adminium_hold_keys.tableRef', 'adminium_hold_keys.rowKey'])
        .where('adminium_holds.liftedAt', 'is', null)
        .execute();
      for (const key of keys) {
        rows.add(heldRowKey(key.connectionId, key.tableRef, key.rowKey));
        // A file may keep its table by its bare name.
        rows.add(heldRowKey(key.connectionId, key.tableRef.slice(key.tableRef.lastIndexOf('.') + 1), key.rowKey));
      }
      return { users, rows, subjects: new Set(active.map((hold) => heldSubjectKey(hold.connectionId, hold.personKey))) };
    },
  };
}

export type HoldsRepo = ReturnType<typeof holdsRepo>;
