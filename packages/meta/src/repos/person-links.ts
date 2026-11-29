// SPDX-License-Identifier: AGPL-3.0-only
/**
 * personLinksRepo — adminium_person_links: which account is which person row
 * of an app. One row per person row, ever: a rehire reuses it.
 *
 * A link goes through three states. Open: it names an account, and the row
 * does not hold it yet (`linkedAt` empty). Linked: the row holds it. Ended:
 * `liveUserId` is empty, and the row can be linked to somebody again.
 */
import type { Selectable } from 'kysely';

import type { MetaDb } from '../connect.js';
import { newId } from '../ids.js';
import type { AdminiumPersonLinksTable } from '../schema/tables.js';
import { isDuplicateKeyError } from './util.js';

export type PersonLink = Selectable<AdminiumPersonLinksTable>;

export interface PersonRowRef {
  installId: string;
  tableRef: string;
  rowKey: string;
}

export interface OpenPersonLinkInput extends PersonRowRef {
  userId: string;
  resetId?: string | null | undefined;
  confirmHash?: string | null | undefined;
  confirmExpiresAt?: number | null | undefined;
  createdBy?: string | null | undefined;
}

/** Why a link could not be opened: the row has somebody else, or the account has another row. */
export type OpenPersonLinkResult = { ok: true; link: PersonLink } | { ok: false; reason: 'ROW_HAS_ANOTHER' | 'ACCOUNT_HAS_ANOTHER' };

export function personLinksRepo(meta: MetaDb) {
  const { db } = meta;

  const forRow = (ref: PersonRowRef) =>
    db
      .selectFrom('adminium_person_links')
      .selectAll()
      .where('installId', '=', ref.installId)
      .where('tableRef', '=', ref.tableRef)
      .where('rowKey', '=', ref.rowKey);

  return {
    async findForRow(ref: PersonRowRef): Promise<PersonLink | null> {
      return (await forRow(ref).executeTakeFirst()) ?? null;
    },

    async findById(id: string): Promise<PersonLink | null> {
      return (await db.selectFrom('adminium_person_links').selectAll().where('id', '=', id).executeTakeFirst()) ?? null;
    },

    /** One read for a page of rows. */
    async listForRows(installId: string, tableRef: string, rowKeys: readonly string[]): Promise<PersonLink[]> {
      if (rowKeys.length === 0) return [];
      return db
        .selectFrom('adminium_person_links')
        .selectAll()
        .where('installId', '=', installId)
        .where('tableRef', '=', tableRef)
        .where('rowKey', 'in', [...rowKeys])
        .execute();
    },

    /** The links standing for this account, across every app. */
    async liveForUser(userId: string): Promise<PersonLink[]> {
      return db.selectFrom('adminium_person_links').selectAll().where('userId', '=', userId).where('liveUserId', '=', userId).execute();
    },

    /** The links of this account whose row does not hold it yet. One waiting for its holder to confirm is not among them. */
    async unsettledForUser(userId: string): Promise<PersonLink[]> {
      return db
        .selectFrom('adminium_person_links')
        .selectAll()
        .where('userId', '=', userId)
        .where('liveUserId', '=', userId)
        .where('linkedAt', 'is', null)
        .where('confirmHash', 'is', null)
        .execute();
    },

    async findByConfirmHash(confirmHash: string, at: number = Date.now()): Promise<PersonLink | null> {
      const row = await db
        .selectFrom('adminium_person_links')
        .selectAll()
        .where('confirmHash', '=', confirmHash)
        .where('confirmExpiresAt', '>', at)
        .where('liveUserId', 'is not', null)
        .executeTakeFirst();
      return row ?? null;
    },

    /**
     * Opens a link for this row and account. An ended link on the row is taken
     * over; a standing one for the same account is renewed. The unique indexes
     * decide a race, so two invitations at once cannot give one row two people.
     */
    async open(input: OpenPersonLinkInput, at: number = Date.now()): Promise<OpenPersonLinkResult> {
      const fields = {
        userId: input.userId,
        liveUserId: input.userId,
        resetId: input.resetId ?? null,
        confirmHash: input.confirmHash ?? null,
        confirmExpiresAt: input.confirmExpiresAt ?? null,
        endedAt: null,
        createdBy: input.createdBy ?? null,
      };
      const held = await forRow(input).executeTakeFirst();
      // An account only asked, that never said yes, does not hold the row: a corrected address replaces it.
      const onlyAsked = held?.confirmHash != null && held.linkedAt === null;
      if (held?.liveUserId != null && held.liveUserId !== input.userId && !onlyAsked) return { ok: false, reason: 'ROW_HAS_ANOTHER' };
      try {
        if (held === undefined) {
          const row: PersonLink = { id: newId('pln'), installId: input.installId, tableRef: input.tableRef, rowKey: input.rowKey, ...fields, linkedAt: null, createdAt: at };
          await db.insertInto('adminium_person_links').values(row).execute();
          return { ok: true, link: row };
        }
        // A link that already stands for this account keeps its `linkedAt`; a taken-over one starts again.
        const linkedAt = held.liveUserId === input.userId ? held.linkedAt : null;
        await db.updateTable('adminium_person_links').set({ ...fields, linkedAt }).where('id', '=', held.id).execute();
        return { ok: true, link: { ...held, ...fields, linkedAt } };
      } catch (error) {
        if (!isDuplicateKeyError(error)) throw error;
        const now = await forRow(input).executeTakeFirst();
        return { ok: false, reason: now?.liveUserId != null && now.liveUserId !== input.userId ? 'ROW_HAS_ANOTHER' : 'ACCOUNT_HAS_ANOTHER' };
      }
    },

    /** The person's row now holds the account. The confirm token, if any, is spent with it. */
    async markLinked(id: string, at: number = Date.now()): Promise<boolean> {
      const res = await db
        .updateTable('adminium_person_links')
        .set({ linkedAt: at, confirmHash: null, confirmExpiresAt: null })
        .where('id', '=', id)
        .where('liveUserId', 'is not', null)
        .executeTakeFirst();
      return Number(res.numUpdatedRows) === 1;
    },

    /** Spends a confirm token: true only for the one call that did. The link then waits to be settled. */
    async spendConfirm(id: string, confirmHash: string): Promise<boolean> {
      const res = await db
        .updateTable('adminium_person_links')
        .set({ confirmHash: null, confirmExpiresAt: null })
        .where('id', '=', id)
        .where('confirmHash', '=', confirmHash)
        .executeTakeFirst();
      return Number(res.numUpdatedRows) === 1;
    },

    /** The link is over: the account no longer counts as this row's, and the row may be linked again. */
    async end(id: string, at: number = Date.now()): Promise<boolean> {
      const res = await db
        .updateTable('adminium_person_links')
        .set({ liveUserId: null, endedAt: at, confirmHash: null, confirmExpiresAt: null, resetId: null })
        .where('id', '=', id)
        .where('liveUserId', 'is not', null)
        .executeTakeFirst();
      return Number(res.numUpdatedRows) === 1;
    },
  };
}

export type PersonLinksRepo = ReturnType<typeof personLinksRepo>;
