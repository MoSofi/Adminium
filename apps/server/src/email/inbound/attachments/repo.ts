// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `adminium_mail_files` (0179): one row per part of a received mail that was
 * looked at as a file. Rows only; what a row may become is the store's
 * (`store.ts`). Every move is one statement that says which state it starts
 * from, so two passes at once cannot both make it.
 */
import { auditEntityKeyPart, isDuplicateKeyError, newId, type MetaDb } from '@adminium/meta';

import type { ScanState } from '../../../files/scanner.js';
import type { SniffTypeKey } from '../../../files/sniff.js';

export const MAIL_FILE_STATES = ['waiting', 'held', 'attached', 'refused', 'removed'] as const;
export type MailFileState = (typeof MAIL_FILE_STATES)[number];

/** Why a part was not kept. */
export const MAIL_FILE_REFUSALS = [
  /** Its bytes are a kind no mail file may be (a program, a script, an SVG), or not what its name says. */
  'kind',
  /** Larger than a mail's file may be. */
  'too-big',
  /** Past the number of files one mail may keep. */
  'too-many',
  /** The scanner found something in it. */
  'found',
  /** The server has no room for it now. */
  'no-room',
  /** Its bytes could not be read (a picture that is not one, a part the parser gave nothing for). */
  'unreadable',
] as const;
export type MailFileRefusal = (typeof MAIL_FILE_REFUSALS)[number];

/** Who a held or attached file is for: one column of one table, and the row once it is known. */
export interface MailFileOwner {
  connectionId: string;
  table: string;
  column: string;
  /** The row's key, as a record's label spells it; empty until the write knows it. */
  key: string;
}

export interface MailFileRow {
  id: string;
  eventId: string;
  part: number;
  fileId: string | null;
  name: string;
  size: number;
  type: SniffTypeKey | null;
  state: MailFileState;
  refused: MailFileRefusal | null;
  scan: ScanState;
  scanName: string | null;
  preview: boolean;
  related: boolean;
  owner: MailFileOwner | null;
  heldAt: number | null;
  attachedAt: number | null;
  expiresAt: number | null;
  createdAt: number;
}

export interface NewMailFileRow {
  eventId: string;
  part: number;
  fileId: string | null;
  name: string;
  size: number;
  type: SniffTypeKey | null;
  state: 'waiting' | 'refused';
  refused: MailFileRefusal | null;
  scan: ScanState;
  scanName: string | null;
  preview: boolean;
  related: boolean;
  expiresAt: number | null;
}

const TABLE = 'adminium_mail_files';

/** A hold that did not take every file it asked for. */
class HoldLost extends Error {}

const bool = (value: boolean | number): boolean => value === true || value === 1;

function decode(row: {
  id: string;
  eventId: string;
  part: number;
  fileId: string | null;
  name: string;
  size: number | string;
  typeKey: string | null;
  state: string;
  refused: string | null;
  scan: string;
  scanName: string | null;
  preview: boolean | number;
  related: boolean | number;
  ownerConnectionId: string | null;
  ownerTable: string | null;
  ownerKey: string | null;
  ownerColumn: string | null;
  heldAt: number | string | null;
  attachedAt: number | string | null;
  expiresAt: number | string | null;
  createdAt: number | string;
}): MailFileRow {
  const num = (value: number | string | null): number | null => (value === null ? null : Number(value));
  return {
    id: row.id,
    eventId: row.eventId,
    part: Number(row.part),
    fileId: row.fileId,
    name: row.name,
    size: Number(row.size),
    type: row.typeKey as SniffTypeKey | null,
    state: (MAIL_FILE_STATES as readonly string[]).includes(row.state) ? (row.state as MailFileState) : 'removed',
    refused: (MAIL_FILE_REFUSALS as readonly string[]).includes(row.refused ?? '') ? (row.refused as MailFileRefusal) : null,
    scan: row.scan as ScanState,
    scanName: row.scanName,
    preview: bool(row.preview),
    related: bool(row.related),
    owner:
      row.ownerConnectionId === null || row.ownerTable === null || row.ownerColumn === null
        ? null
        : { connectionId: row.ownerConnectionId, table: row.ownerTable, column: row.ownerColumn, key: row.ownerKey ?? '' },
    heldAt: num(row.heldAt),
    attachedAt: num(row.attachedAt),
    expiresAt: num(row.expiresAt),
    createdAt: Number(row.createdAt),
  };
}

export function mailFilesRepo(meta: MetaDb) {
  /** A flag as this engine stores it: PostgreSQL a boolean, the others 0 or 1. */
  const flag = (value: boolean): boolean | number => (meta.dialect === 'postgres' ? value : value ? 1 : 0);
  const { db } = meta;

  async function byPart(eventId: string, part: number): Promise<MailFileRow | null> {
    const row = await db.selectFrom(TABLE).selectAll().where('eventId', '=', eventId).where('part', '=', part).executeTakeFirst();
    return row === undefined ? null : decode(row);
  }

  return {
    byPart,

    /** The rows of one mail, in part order. */
    async ofEvent(eventId: string): Promise<MailFileRow[]> {
      const rows = await db.selectFrom(TABLE).selectAll().where('eventId', '=', eventId).orderBy('part', 'asc').execute();
      return rows.map(decode);
    },

    async ofEvents(eventIds: readonly string[], states: readonly MailFileState[]): Promise<MailFileRow[]> {
      if (eventIds.length === 0) return [];
      const rows = await db.selectFrom(TABLE).selectAll().where('eventId', 'in', [...eventIds]).where('state', 'in', [...states]).execute();
      return rows.map(decode);
    },

    async byIds(ids: readonly string[]): Promise<MailFileRow[]> {
      if (ids.length === 0) return [];
      return (await db.selectFrom(TABLE).selectAll().where('id', 'in', [...ids]).execute()).map(decode);
    },

    async byFile(fileId: string): Promise<MailFileRow | null> {
      const row = await db.selectFrom(TABLE).selectAll().where('fileId', '=', fileId).executeTakeFirst();
      return row === undefined ? null : decode(row);
    },

    /**
     * Writes one part's row. A part already written (the same mail read again,
     * or two reads at once) is not written twice: the row there is answered,
     * with `made: false`, and the caller lets its own copy go.
     */
    async insert(input: NewMailFileRow, at: number): Promise<{ row: MailFileRow; made: boolean }> {
      const id = newId('mlf');
      try {
        await db
          .insertInto(TABLE)
          .values({
            id,
            eventId: input.eventId,
            part: input.part,
            fileId: input.fileId,
            name: input.name,
            size: input.size,
            typeKey: input.type,
            state: input.state,
            refused: input.refused,
            scan: input.scan,
            scanName: input.scanName,
            preview: flag(input.preview),
            related: flag(input.related),
            ownerConnectionId: null,
            ownerTable: null,
            ownerKey: null,
            ownerColumn: null,
            heldAt: null,
            attachedAt: null,
            expiresAt: input.expiresAt,
            createdAt: at,
          })
          .execute();
      } catch (error) {
        if (!isDuplicateKeyError(error)) throw error;
        const there = await byPart(input.eventId, input.part);
        if (there === null) throw error;
        return { row: there, made: false };
      }
      return { row: (await byPart(input.eventId, input.part))!, made: true };
    },

    /** Holds every one of `ids` for `owner`, or none: each must be waiting and not past its time. */
    async hold(ids: readonly string[], owner: MailFileOwner, at: number): Promise<boolean> {
      if (ids.length === 0) return true;
      try {
        await db.transaction().execute(async (tx) => {
          const result = await tx
            .updateTable(TABLE)
            .set({ state: 'held', ownerConnectionId: owner.connectionId, ownerTable: auditEntityKeyPart(owner.table), ownerKey: auditEntityKeyPart(owner.key), ownerColumn: owner.column, heldAt: at })
            .where('id', 'in', [...ids])
            .where('state', '=', 'waiting')
            .where('expiresAt', '>', at)
            .executeTakeFirst();
          // Somebody else's hold, or one past its time: the whole hold is undone with the transaction.
          if (Number(result.numUpdatedRows) !== new Set(ids).size) throw new HoldLost();
        });
      } catch (error) {
        if (error instanceof HoldLost) return false;
        throw error;
      }
      return true;
    },

    /** Held files let go: waiting again, to their own time. */
    async release(ids: readonly string[]): Promise<number> {
      if (ids.length === 0) return 0;
      const result = await db
        .updateTable(TABLE)
        .set({ state: 'waiting', ownerConnectionId: null, ownerTable: null, ownerKey: null, ownerColumn: null, heldAt: null })
        .where('id', 'in', [...ids])
        .where('state', '=', 'held')
        .executeTakeFirst();
      return Number(result.numUpdatedRows);
    },

    /** A held file is its row's now. */
    async attach(id: string, owner: MailFileOwner, at: number): Promise<boolean> {
      const result = await db
        .updateTable(TABLE)
        .set({ state: 'attached', ownerConnectionId: owner.connectionId, ownerTable: auditEntityKeyPart(owner.table), ownerKey: auditEntityKeyPart(owner.key), ownerColumn: owner.column, attachedAt: at, expiresAt: null })
        .where('id', '=', id)
        .where('state', '=', 'held')
        .executeTakeFirst();
      return Number(result.numUpdatedRows) === 1;
    },

    /** Holds older than `cutoff`: a write that stopped between its commit and its adoption. */
    async heldBefore(cutoff: number, limit: number): Promise<MailFileRow[]> {
      const rows = await db.selectFrom(TABLE).selectAll().where('state', '=', 'held').where('heldAt', '<', cutoff).orderBy('heldAt', 'asc').limit(limit).execute();
      return rows.map(decode);
    },

    /**
     * One mail's waiting files kept with no end: the mail waits for a person
     * (held mail), and its files wait with it until that person releases or
     * blocks it. Answers how many.
     */
    async keepWaiting(eventId: string): Promise<number> {
      const result = await db.updateTable(TABLE).set({ expiresAt: null }).where('eventId', '=', eventId).where('state', '=', 'waiting').executeTakeFirst();
      return Number(result.numUpdatedRows);
    },

    /** Waiting files past their time. */
    async waitingBefore(at: number, limit: number): Promise<MailFileRow[]> {
      const rows = await db.selectFrom(TABLE).selectAll().where('state', '=', 'waiting').where('expiresAt', '<=', at).orderBy('expiresAt', 'asc').limit(limit).execute();
      return rows.map(decode);
    },

    /**
     * Its bytes and file row are gone: the row says so, names no file, and is
     * dropped at `dropAt`. From any state but attached, unless `attached` says so.
     */
    async markRemoved(id: string, dropAt: number, opts: { attached?: boolean } = {}): Promise<boolean> {
      const result = await db
        .updateTable(TABLE)
        .set({ state: 'removed', fileId: null, preview: flag(false), expiresAt: dropAt })
        .where('id', '=', id)
        .where('state', 'in', opts.attached === true ? ['waiting', 'held', 'attached'] : ['waiting', 'held'])
        .executeTakeFirst();
      return Number(result.numUpdatedRows) === 1;
    },

    /**
     * Scanned again and found to hold something: its file is gone, and the
     * row reads as one refused at intake would, the finding named, dropped
     * at `dropAt`. From any state.
     */
    async markFound(id: string, scanName: string | null, dropAt: number): Promise<boolean> {
      const result = await db
        .updateTable(TABLE)
        .set({ state: 'refused', refused: 'found', scan: 'found', scanName, fileId: null, preview: flag(false), expiresAt: dropAt })
        .where('id', '=', id)
        .executeTakeFirst();
      return Number(result.numUpdatedRows) === 1;
    },

    /** Scanned again and found clean: a checked picture may now be shown (`preview`). */
    async markClean(id: string, preview: boolean): Promise<boolean> {
      const result = await db.updateTable(TABLE).set({ scan: 'clean', preview: flag(preview) }).where('id', '=', id).where('scan', '=', 'not-scanned').executeTakeFirst();
      return Number(result.numUpdatedRows) === 1;
    },

    /** Attached rows whose file row has gone (the bin was emptied): removed, as their file is, and dropped at `dropAt`. */
    async markGoneFiles(limit: number, dropAt: number): Promise<number> {
      const gone = await db
        .selectFrom(TABLE)
        .leftJoin('adminium_files', 'adminium_files.id', `${TABLE}.fileId`)
        .select(`${TABLE}.id as id`)
        .where(`${TABLE}.state`, '=', 'attached')
        .where('adminium_files.id', 'is', null)
        .limit(limit)
        .execute();
      if (gone.length === 0) return 0;
      const result = await db
        .updateTable(TABLE)
        .set({ state: 'removed', fileId: null, preview: flag(false), expiresAt: dropAt })
        .where('id', 'in', gone.map((one) => one.id))
        .where('state', '=', 'attached')
        .executeTakeFirst();
      return Number(result.numUpdatedRows);
    },

    /** Refused and removed rows whose day to go has come (`expiresAt`): nothing is left to say about them. */
    async dropSettledBefore(at: number): Promise<number> {
      const result = await db.deleteFrom(TABLE).where('state', 'in', ['refused', 'removed']).where('expiresAt', '<=', at).executeTakeFirst();
      return Number(result.numDeletedRows);
    },
  };
}

export type MailFilesRepo = ReturnType<typeof mailFilesRepo>;
