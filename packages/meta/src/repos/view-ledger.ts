// SPDX-License-Identifier: AGPL-3.0-only
/**
 * viewLedgerRepo — adminium_view_ledger and adminium_view_ledger_days (0168):
 * the wording ledger of the visitor banner's groups (plan 89 N8).
 *
 * {@link ViewLedgerRepo.show} records that a group's words are now at a
 * version: a version never seen gets its row (from now), and the group's
 * other open version is closed (to now). Showing the current version again
 * changes nothing, so it is safe at every boot and every save of what is
 * counted. {@link ViewLedgerRepo.answer} adds one yes or no to a version's
 * day with the meta store's portable add (UPDATE, then INSERT, then on a
 * duplicate key UPDATE again): two processes answering at once sum. Not for
 * use inside a transaction (a duplicate key aborts a Postgres one).
 */
import type { MetaDb } from '../connect.js';
import { LEDGER_GROUP_WIDTH, LEDGER_VERSION_WIDTH } from '../migrations/0168_view_ledger.js';
import { affected, isDuplicateKeyError } from './util.js';

export { LEDGER_GROUP_WIDTH, LEDGER_VERSION_WIDTH };

/** One version of a group's words, as the ledger keeps it. */
export interface ViewLedgerRow {
  group: string;
  version: string;
  fromAt: number;
  toAt: number | null;
  /** The setting's part it covered, parsed; null for text that no longer parses. */
  snapshot: unknown;
}

/** One version's answers on one day. */
export interface ViewLedgerDay {
  group: string;
  version: string;
  day: string;
  yes: number;
  no: number;
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

function check(group: string, version: string): void {
  if (group.length === 0 || group.length > LEDGER_GROUP_WIDTH) throw new Error('A ledger group is empty or longer than its column.');
  if (version.length === 0 || version.length > LEDGER_VERSION_WIDTH) throw new Error('A ledger version is empty or longer than its column.');
}

function parsed(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

export function viewLedgerRepo(meta: MetaDb) {
  const { db } = meta;

  const addTo = async (group: string, version: string, day: string, yes: number, no: number): Promise<boolean> => {
    const res = await db
      .updateTable('adminium_view_ledger_days')
      .set((eb) => ({ yesCount: eb('yesCount', '+', yes), noCount: eb('noCount', '+', no) }))
      .where('choiceGroup', '=', group)
      .where('version', '=', version)
      .where('day', '=', day)
      .executeTakeFirst();
    return affected(res.numUpdatedRows) === 1;
  };

  return {
    /** The group's words are at `version` from `at` (see the header). Answers whether a new version was opened. */
    async show(group: string, version: string, snapshot: unknown, at: number): Promise<boolean> {
      check(group, version);
      const known = await db.selectFrom('adminium_view_ledger').select(['toAt']).where('choiceGroup', '=', group).where('version', '=', version).executeTakeFirst();
      // Every other open version of the group ends now.
      await db.updateTable('adminium_view_ledger').set({ toAt: at }).where('choiceGroup', '=', group).where('version', '<>', version).where('toAt', 'is', null).execute();
      if (known !== undefined) {
        // A version shown again after another: open again from its first showing (its row keeps when it was first shown).
        if (known.toAt !== null) await db.updateTable('adminium_view_ledger').set({ toAt: null }).where('choiceGroup', '=', group).where('version', '=', version).execute();
        return false;
      }
      try {
        await db.insertInto('adminium_view_ledger').values({ choiceGroup: group, version, fromAt: at, toAt: null, snapshot: JSON.stringify(snapshot) }).execute();
        return true;
      } catch (error) {
        if (isDuplicateKeyError(error)) return false;
        throw error;
      }
    },

    /** Add one answer to a version's day (`YYYY-MM-DD`, UTC). */
    async answer(group: string, version: string, day: string, said: 'yes' | 'no'): Promise<void> {
      check(group, version);
      if (!DAY_RE.test(day)) throw new Error('A ledger day is written YYYY-MM-DD.');
      const yes = said === 'yes' ? 1 : 0;
      const no = 1 - yes;
      if (await addTo(group, version, day, yes, no)) return;
      try {
        await db.insertInto('adminium_view_ledger_days').values({ choiceGroup: group, version, day, yesCount: yes, noCount: no }).execute();
      } catch (error) {
        if (!isDuplicateKeyError(error)) throw error;
        await addTo(group, version, day, yes, no);
      }
    },

    /** Every version of every group, oldest first. */
    async versions(): Promise<ViewLedgerRow[]> {
      const rows = await db.selectFrom('adminium_view_ledger').selectAll().orderBy('choiceGroup').orderBy('fromAt').orderBy('version').execute();
      return rows.map((row) => ({ group: row.choiceGroup, version: row.version, fromAt: Number(row.fromAt), toAt: row.toAt === null ? null : Number(row.toAt), snapshot: parsed(row.snapshot) }));
    },

    /** The answers counted per version and day, from `from` to `to` (days, both included). */
    async days(opts: { from: string; to: string }): Promise<ViewLedgerDay[]> {
      const rows = await db.selectFrom('adminium_view_ledger_days').selectAll().where('day', '>=', opts.from).where('day', '<=', opts.to).orderBy('day').orderBy('choiceGroup').orderBy('version').execute();
      return rows.map((row) => ({ group: row.choiceGroup, version: row.version, day: row.day, yes: Number(row.yesCount), no: Number(row.noCount) }));
    },
  };
}

export type ViewLedgerRepo = ReturnType<typeof viewLedgerRepo>;
