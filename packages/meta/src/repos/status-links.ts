// SPDX-License-Identifier: MIT
/**
 * statusLinksRepo — adminium_status_links (0260): the one live link of a row's
 * status page. Putting another in its place ends the old one.
 */
import type { MetaDb } from '../connect.js';
import {
  STATUS_LINK_CONNECTION_WIDTH,
  STATUS_LINK_INSTALL_WIDTH,
  STATUS_LINK_PAGE_WIDTH,
  STATUS_LINK_PERSON_WIDTH,
  STATUS_LINK_ROW_WIDTH,
  STATUS_LINK_SEALED_WIDTH,
  STATUS_LINK_TABLE_WIDTH,
} from '../migrations/0260_status_links.js';
import { isDuplicateKeyError } from './util.js';

/** Which link: the install's page, and the row it opens. */
export interface StatusLinkKey {
  installId: string;
  page: string;
  rowKey: string;
}

/** What a link opens, and what it is found and read back by. */
export interface StatusLinkValues {
  connectionId: string;
  tableName: string;
  /** Whose row it was when the link was made, when the page names a person. */
  personKey: string | null;
  tokenHash: string;
  sealed: string;
  createdBy: string | null;
}

export type StatusLink = StatusLinkKey & StatusLinkValues & { createdAt: number };

export function statusLinksRepo(meta: MetaDb) {
  const { db } = meta;
  const table = 'adminium_status_links' as const;
  const read = (row: Omit<StatusLink, 'createdAt'> & { createdAt: unknown }): StatusLink => ({ ...row, createdAt: Number(row.createdAt) });

  /** Whether every part has a column that holds it whole: a longer one has no link, rather than a cut one. */
  const fits = (key: StatusLinkKey, values: StatusLinkValues): boolean =>
    key.installId.length <= STATUS_LINK_INSTALL_WIDTH &&
    key.page.length <= STATUS_LINK_PAGE_WIDTH &&
    key.rowKey.length > 0 &&
    key.rowKey.length <= STATUS_LINK_ROW_WIDTH &&
    values.connectionId.length <= STATUS_LINK_CONNECTION_WIDTH &&
    values.tableName.length <= STATUS_LINK_TABLE_WIDTH &&
    (values.personKey ?? '').length <= STATUS_LINK_PERSON_WIDTH &&
    values.sealed.length <= STATUS_LINK_SEALED_WIDTH;

  const repo = {
    async byRow(key: StatusLinkKey): Promise<StatusLink | null> {
      const row = await db.selectFrom(table).selectAll().where('installId', '=', key.installId).where('page', '=', key.page).where('rowKey', '=', key.rowKey).executeTakeFirst();
      return row === undefined ? null : read(row);
    },

    async byHash(tokenHash: string): Promise<StatusLink | null> {
      const row = await db.selectFrom(table).selectAll().where('tokenHash', '=', tokenHash).executeTakeFirst();
      return row === undefined ? null : read(row);
    },

    /**
     * Puts a link in the place of `old` (null: where there is none), and
     * answers the live one. When somebody else moved first, theirs is the
     * live one: two people asking at once get one link, never a dead one.
     * Null for a key no column holds.
     */
    async put(key: StatusLinkKey, values: StatusLinkValues, old: Pick<StatusLink, 'tokenHash'> | null, at: number): Promise<StatusLink | null> {
      if (!fits(key, values)) return null;
      if (old !== null) {
        await db
          .updateTable(table)
          .set({ ...values, createdAt: at })
          .where('installId', '=', key.installId)
          .where('page', '=', key.page)
          .where('rowKey', '=', key.rowKey)
          .where('tokenHash', '=', old.tokenHash)
          .execute();
        const live = await repo.byRow(key);
        // Ended in the moment between: a new one is made as if there had been none.
        if (live !== null) return live;
      }
      try {
        await db.insertInto(table).values({ ...key, ...values, createdAt: at }).execute();
      } catch (error) {
        if (!isDuplicateKeyError(error)) throw error;
      }
      return repo.byRow(key);
    },

    /** The links of some rows of one page. */
    async ofRows(page: Pick<StatusLinkKey, 'installId' | 'page'>, rowKeys: readonly string[]): Promise<StatusLink[]> {
      if (rowKeys.length === 0) return [];
      return (await db.selectFrom(table).selectAll().where('installId', '=', page.installId).where('page', '=', page.page).where('rowKey', 'in', [...rowKeys]).execute()).map(read);
    },

    /** The links of some rows of one table, whichever page opened them and whether that page is still declared or not. */
    async onRows(connectionId: string, tableName: string, rowKeys: readonly string[]): Promise<StatusLink[]> {
      if (rowKeys.length === 0) return [];
      return (await db.selectFrom(table).selectAll().where('connectionId', '=', connectionId).where('tableName', '=', tableName).where('rowKey', 'in', [...rowKeys]).execute()).map(read);
    },

    /** The pages a database's links were made for, one entry for each table they are of: a page an update dropped is among them. */
    async pagesOn(connectionId: string): Promise<{ installId: string; page: string; tableName: string }[]> {
      return db.selectFrom(table).select(['installId', 'page', 'tableName']).distinct().where('connectionId', '=', connectionId).execute();
    },

    /** The links of one page made while the row was one of these people's. */
    async ofPersons(page: Pick<StatusLinkKey, 'installId' | 'page'>, personKeys: readonly string[]): Promise<StatusLink[]> {
      if (personKeys.length === 0) return [];
      return (await db.selectFrom(table).selectAll().where('installId', '=', page.installId).where('page', '=', page.page).where('personKey', 'in', [...personKeys]).execute()).map(read);
    },

    /**
     * Notes whose row a link made for nobody is now: the desk added the
     * customer. Only while it is still nobody's, so of two who are named at
     * once one is kept. The link as it stands after; null when it ended.
     */
    async claim(tokenHash: string, personKey: string): Promise<StatusLink | null> {
      if (personKey.length <= STATUS_LINK_PERSON_WIDTH) await db.updateTable(table).set({ personKey }).where('tokenHash', '=', tokenHash).where('personKey', 'is', null).execute();
      return repo.byHash(tokenHash);
    },

    /** Ends one link. Whether there was one. */
    async end(key: StatusLinkKey): Promise<boolean> {
      const gone = await db.deleteFrom(table).where('installId', '=', key.installId).where('page', '=', key.page).where('rowKey', '=', key.rowKey).executeTakeFirst();
      return Number(gone.numDeletedRows) > 0;
    },

    /** Ends one link by its hash: never the one put in its place since. How many. */
    async endHash(tokenHash: string): Promise<number> {
      const gone = await db.deleteFrom(table).where('tokenHash', '=', tokenHash).executeTakeFirst();
      return Number(gone.numDeletedRows);
    },

    /** Ends every link of a row's key, whichever page it was on: the key may be given to another row. */
    async endForRow(connectionId: string, tableName: string, rowKey: string): Promise<number> {
      const gone = await db.deleteFrom(table).where('connectionId', '=', connectionId).where('tableName', '=', tableName).where('rowKey', '=', rowKey).executeTakeFirst();
      return Number(gone.numDeletedRows);
    },

    /** The links in the order of their hashes, after one: every one of them, a batch at a time. */
    async after(tokenHash: string, limit: number): Promise<StatusLink[]> {
      return (await db.selectFrom(table).selectAll().where('tokenHash', '>', tokenHash).orderBy('tokenHash').limit(limit).execute()).map(read);
    },

    /** Notes that a member of staff was handed a link; handed it again, the last time counts. */
    async noteCopy(tokenHash: string, userId: string, at: number): Promise<void> {
      try {
        await db.insertInto('adminium_status_link_copies').values({ tokenHash, userId, copiedAt: at }).execute();
      } catch (error) {
        if (!isDuplicateKeyError(error)) throw error;
        await db.updateTable('adminium_status_link_copies').set({ copiedAt: at }).where('tokenHash', '=', tokenHash).where('userId', '=', userId).execute();
      }
    },

    /** Who was handed a link, the latest first. */
    async copies(tokenHash: string): Promise<{ userId: string; copiedAt: number }[]> {
      const rows = await db.selectFrom('adminium_status_link_copies').select(['userId', 'copiedAt']).where('tokenHash', '=', tokenHash).orderBy('copiedAt', 'desc').orderBy('userId').execute();
      return rows.map((row) => ({ userId: row.userId, copiedAt: Number(row.copiedAt) }));
    },

    /** How many live links one person was handed. */
    async copiedBy(userId: string): Promise<number> {
      const row = await db
        .selectFrom(table)
        .select((eb) => eb.fn.countAll().as('n'))
        .where('tokenHash', 'in', (eb) => eb.selectFrom('adminium_status_link_copies').select('tokenHash').where('userId', '=', userId))
        .executeTakeFirst();
      return Number(row?.n ?? 0);
    },

    /** Ends every live link one person was handed: whoever is to have one is given a new one. How many. */
    async endCopiedBy(userId: string): Promise<number> {
      const gone = await db
        .deleteFrom(table)
        .where('tokenHash', 'in', (eb) => eb.selectFrom('adminium_status_link_copies').select('tokenHash').where('userId', '=', userId))
        .executeTakeFirst();
      return Number(gone.numDeletedRows);
    },

    /** Forgets the links made before `before`, and those of installs that are gone. The door refuses both already. */
    async tidy(before: number): Promise<number> {
      const gone = await db
        .deleteFrom(table)
        .where((eb) => eb.or([eb('createdAt', '<', before), eb('installId', 'not in', eb.selectFrom('adminium_manifests').select('id'))]))
        .executeTakeFirst();
      // Who copied a link is kept as long as the link.
      await db
        .deleteFrom('adminium_status_link_copies')
        .where('tokenHash', 'not in', (eb) => eb.selectFrom(table).select('tokenHash'))
        .execute();
      return Number(gone.numDeletedRows);
    },
  };
  return repo;
}
