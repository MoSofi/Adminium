// SPDX-License-Identifier: MIT
/**
 * TIMES THAT STAYED BEHIND, PUT RIGHT ONCE.
 *
 * Before 0.4.11 a time worked out from a copy that follows its parent (the
 * evening before a show, on each of its tickets) was not worked out again
 * when the parent moved: the ticket took the new door time and kept the old
 * evening, and a reminder went by it. A save moves both now (`follow.ts`);
 * this looks once, on each connection, for the rows left behind before.
 *
 * Only a time counted from the followed column by a plain number is looked
 * at: one that reads a setting, a link or another column too may have been
 * right when it was written. And only while that column or the time itself is
 * still to come: a show that is over with its old evening still ahead would
 * remind people of it. The time is Adminium's own column, worked out the same
 * way whoever writes the row, so a row that differs is one that stayed
 * behind. One that another figure of the row is worked out from is left to
 * the row's next change, which settles it all.
 *
 * It runs before a connection's messages are looked at or sent, so the waiting
 * ones are timed again first, and one whose day has come is let go of
 * (`outbox/counted-before.ts`). A message with a `due` that was already sent
 * is on record for its row, and is not sent again.
 */
import type { Dialect } from '@adminium/engine';
import { settingsRepo, type MetaDb } from '@adminium/meta';
import type { Moment } from '@adminium/manifest';
import type { Kysely } from 'kysely';

import { ownWrite } from '../apps/sample-ledger.js';
import type { SourceDatabase } from '../connections/manager.js';
import { slotInstant } from './capacity-guard.js';
import { tableRulesFor, type TableRules } from './column-rules.js';
import { followedMomentColumns, followedMoments } from './decide.js';
import { touchedFormulas } from './formulas.js';
import type { ResolvedTable, SnapshotView } from './identifiers.js';
import type { Row } from './mask.js';
import { momentSettings } from './moments.js';
import { bindWriteValue } from './write-values.js';

type Db = Kysely<SourceDatabase>;

/** How many rows are read, and put right, at a time. */
export const CHUNK = 500;

const SETTING = 'apps.followedMomentsRight';

export interface FollowedMomentsInput {
  meta: MetaDb;
  connectionId: string;
  view: SnapshotView;
  db: Db;
  dialect: Dialect;
  /** The venue's time zone. */
  zone: string;
  now: number;
}

/** A table with times to look at: the followed copies they are counted from. */
interface Behind {
  table: ResolvedTable;
  rules: TableRules;
  key: string;
  copies: { copy: string; times: string[] }[];
}

/** Whether a moment reads this column and nothing else of the row, a link or the settings. */
function onlyFrom(moment: Moment, column: string): boolean {
  const { column: from, via, time, plus, minus, or } = moment;
  if (from !== column || via !== undefined || (or ?? []).length > 0) return false;
  if (time !== undefined && typeof time !== 'string') return false;
  return [plus, minus].every((shift) => Object.values(shift ?? {}).every((amount) => typeof amount === 'number'));
}

function tablesOf(view: SnapshotView): Behind[] {
  const out: Behind[] = [];
  for (const { id } of view.model.tables) {
    let table: ResolvedTable;
    let rules: TableRules | null;
    try {
      table = view.table(id);
      rules = tableRulesFor({ view, table });
    } catch {
      continue;
    }
    const [key, ...more] = table.primaryKey;
    // A booking's own times are a calendar's too: its next change tells both.
    if (rules === null || key === undefined || more.length > 0 || table.table?.booking !== undefined) continue;
    const copies = (rules.copies ?? []).filter((copy) => copy.follow === true && ['date', 'timestamp', 'timestamptz'].includes(table.columns.get(copy.column)?.logicalType ?? '')).map((copy) => copy.column);
    const behind = copies.flatMap((copy) => {
      const times = followedMomentColumns(rules, [copy]).filter((name) => {
        const set = rules!.stamps?.find((stamp) => stamp.column === name)?.set;
        return typeof set === 'object' && 'moment' in set && onlyFrom(set.moment, copy);
      });
      return times.length > 0 && touchedFormulas(rules!.formulas ?? [], times).length === 0 ? [{ copy, times }] : [];
    });
    if (behind.length > 0) out.push({ table, rules, key, copies: behind });
  }
  return out;
}

/** Puts them right on a connection. How many rows were behind, or null when it was all done before. */
export async function putFollowedMomentsRight(input: FollowedMomentsInput): Promise<number | null> {
  const { meta, connectionId, view, db, dialect, zone, now } = input;
  const settings = settingsRepo(meta);
  if ((await settings.get(SETTING)).includes(connectionId)) return null;
  let put = 0;
  for (const { table, rules, key, copies } of tablesOf(view)) {
    for (const { copy, times } of copies) {
      const at = new Date(now).toISOString();
      /** What of a row stayed behind: nothing, for a row in step. */
      const behind = async (tx: Db, row: Row): Promise<Row> => {
        const right = await followedMoments(rules, table, { ...row, [copy]: undefined }, { [copy]: row[copy] }, { db: tx, zone, settings: momentSettings(tx) });
        return Object.fromEntries(Object.entries(right).filter(([name, value]) => times.includes(name) && slotInstant(value)?.getTime() !== slotInstant(row[name])?.getTime()));
      };
      let last: unknown;
      for (;;) {
        let page = db.selectFrom(table.id).selectAll().where((eb) => eb.or([copy, ...times].map((name) => eb(name as never, '>', bindWriteValue(table.columns.get(name)!, at, dialect) as never))));
        if (last !== undefined) page = page.where(key as never, '>', last as never);
        const rows = (await page.orderBy(key as never).limit(CHUNK).execute()) as Row[];
        if (rows.length === 0) break;
        // SQLite answers without a pause: the server's other work gets its turn between pages.
        await new Promise((turn) => setImmediate(turn));
        last = rows.at(-1)![key];
        const found: unknown[] = [];
        for (const row of rows) if (Object.keys(await behind(db, row)).length > 0) found.push(row[key]);
        if (found.length === 0) continue;
        // Read again holding them: a save may have moved some meanwhile.
        const moving = { table, where: { column: key, values: found }, set: new Set(times) };
        put += await ownWrite(meta, { connectionId, view, db, dialect }, [moving], (around) => db.transaction().execute((tx) => around(tx, async () => {
          let held = tx.selectFrom(table.id).selectAll().where(key as never, 'in', found as never).orderBy(key as never);
          if (dialect !== 'sqlite') held = dialect === 'postgres' ? held.forNoKeyUpdate() : held.forUpdate();
          const alike = new Map<string, { set: Row; keys: unknown[] }>();
          for (const row of (await held.execute()) as Row[]) {
            const set = await behind(tx, row);
            if (Object.keys(set).length === 0) continue;
            const spelled = JSON.stringify(set);
            const group = alike.get(spelled) ?? { set, keys: [] };
            group.keys.push(row[key]);
            alike.set(spelled, group);
          }
          let moved = 0;
          for (const { set, keys } of alike.values()) {
            const bound = Object.fromEntries(Object.entries(set).map(([name, value]) => [name, bindWriteValue(table.columns.get(name)!, value, dialect)]));
            await tx.updateTable(table.id).set(bound as never).where(key as never, 'in', keys as never).execute();
            moved += keys.length;
          }
          return moved;
        })));
      }
    }
  }
  await settings.set(SETTING, [...new Set([...(await settings.get(SETTING)), connectionId])], { updatedBy: null });
  return put;
}
