// SPDX-License-Identifier: MIT
/**
 * WAITING FOR WHAT AN ANSWER SETS OFF. An answer moves its own row at once.
 * What the app does next runs as jobs of their own: a row issued for each
 * line with a yes (`issues`), which sums on the page may be added up from, and
 * the app's rules, which move the item on to its next step. A page drawn
 * before them says "Thank you" above a step that still waits for the answer.
 * So the door gives them a moment before it draws the page.
 *
 * It waits for this page's rows alone, never for another customer's: the row
 * the page is of, what hangs from it, and what is issued for those.
 *
 * Only a moment: a rule may be long, and the queue may be full. The page is
 * then told that there is more to come, and reads again by itself.
 *
 * Both are queued by the write that sets them off, and what they write queues
 * the next one before they end: while a chain is going, one is under way.
 */
import { automationRunsRepo, jobsRepo, type MetaDb } from '@adminium/meta';
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { declaredList, issueJobKey, isTable, type Declared } from '../issues/watch.js';
import { rowKeyOf, type PayableSources } from '../payments/payables.js';
import { parentsOf } from './cards.js';
import type { LiveStatusPage } from './pages.js';

/** The longest an answer waits for the rules it set off. */
export const SETTLE_MS = 3_000;
/** How often it looks. */
const LOOK_MS = 100;
/** A refused answer looks this far back: somebody else may have answered just now. */
const SINCE_MS = 10_000;
/** How many times over what was issued may have more issued for it. */
const ISSUED_ROUNDS = 3;
/** The most rows of one table that count as a page's. */
const ROWS_MAX = 1_000;

export interface FollowUpDeps {
  meta: MetaDb;
  sources: Pick<PayableSources, 'table'>;
  /** Has the queue looked at now. */
  nudge: () => void;
}

/** Rows by their table, each named by its key. */
type Rows = Map<string, { table: ResolvedTable; keys: Set<string> }>;

const sizeOf = (rows: Rows): number => [...rows.values()].reduce((sum, { keys }) => sum + keys.size, 0);

function add(rows: Rows, table: ResolvedTable, found: readonly Row[]): string[] {
  const held = rows.get(table.id) ?? { table, keys: new Set<string>() };
  rows.set(table.id, held);
  const fresh = found.map((row) => rowKeyOf(table, row)).filter((key) => !held.keys.has(key));
  for (const key of fresh) held.keys.add(key);
  return fresh;
}

/** The rows of a table whose link names one of these, by their keys. */
async function under(db: Kysely<SourceDatabase>, table: ResolvedTable, via: string, keys: readonly string[]): Promise<Row[]> {
  if (keys.length === 0) return [];
  const { ref } = db.dynamic;
  return (await db.selectFrom(table.id).select(table.primaryKey.map((column) => ref(column)) as never).where(ref(via), 'in', keys as never).limit(ROWS_MAX).execute()) as Row[];
}

/** Every row a page is about, as they are now. */
async function rowsOf(deps: FollowUpDeps, issues: readonly Declared[], live: LiveStatusPage, row: Row, db: Kysely<SourceDatabase>): Promise<Rows> {
  const rows: Rows = new Map();
  const own = add(rows, live.table, [row]);
  const { answers, pay, page } = live;
  if (pay !== null && page.pay !== undefined) add(rows, pay, await under(db, pay, page.pay.via, own));
  if (answers !== null) {
    const { word } = answers;
    const parentTable = answers.from === 'row' ? live.table : live.lines!;
    const parents = (await parentsOf(db, live, row)).map((parent) => rowKeyOf(parentTable, parent));
    if (answers.from === 'line') rows.set(parentTable.id, { table: parentTable, keys: new Set(parents) });
    const asked = add(rows, answers.table, await under(db, answers.table, word.via, parents));
    add(rows, answers.lines, await under(db, answers.lines, word.lines.via, asked));
    const records = add(rows, answers.record, await under(db, answers.record, word.record.row, parents));
    add(rows, answers.recordLines, await under(db, answers.recordLines, word.record.lines.via, records));
  }
  // What is issued for one of those rows is the page's too, and what is issued for that.
  for (let round = 0; round < ISSUED_ROUNDS; round += 1) {
    let more = 0;
    for (const { issue, names, connectionId } of issues) {
      const name = names[issue.make];
      if (issue.link === undefined || name === undefined) continue;
      const watched = [...rows.values()].find(({ table }) => isTable(table, names[issue.when.table]));
      if (watched === undefined || watched.keys.size === 0) continue;
      const made = await deps.sources.table(connectionId, name);
      if (made !== null) more += add(rows, made.table, await under(db, made.table, issue.link, [...watched.keys])).length;
    }
    if (more === 0) break;
  }
  return rows;
}

/** Whether what was set off lately on a page's rows is done, waiting a moment for it. Never throws: the answer is saved by then. */
export function createFollowUp(deps: FollowUpDeps) {
  const { meta } = deps;
  const declared = declaredList(meta);

  async function wait(live: LiveStatusPage, row: Row, db: Kysely<SourceDatabase>): Promise<boolean> {
    const began = Date.now();
    const { connectionId } = live;
    const issues = (await declared(began)).filter((one) => one.connectionId === connectionId);
    const busy = async (rows: Rows): Promise<boolean> => {
      const all = [...rows.values()];
      const keys = issues.flatMap((one) => all.filter(({ table }) => isTable(table, one.names[one.issue.when.table])).flatMap((of) => [...of.keys].map((key) => issueJobKey(one, key))));
      if (await jobsRepo(meta).anyDue(keys)) return true;
      return (await automationRunsRepo(meta).underWaySince(connectionId, began - SINCE_MS)).some((record) => {
        const of = rows.get(record.table);
        return of !== undefined && of.keys.has(rowKeyOf(of.table, record.pk));
      });
    };
    let rows = await rowsOf(deps, issues, live, row, db);
    for (;;) {
      if (!(await busy(rows))) {
        // A row issued while this looked has rules of its own: only a page with no new row is done.
        const now = await rowsOf(deps, issues, live, row, db);
        if (sizeOf(now) === sizeOf(rows)) return true;
        rows = now;
        if (Date.now() - began < SETTLE_MS) continue;
      }
      if (Date.now() - began >= SETTLE_MS) return false;
      deps.nudge();
      await new Promise((resolve) => setTimeout(resolve, LOOK_MS));
      rows = await rowsOf(deps, issues, live, row, db);
    }
  }

  return async (live: LiveStatusPage, row: Row, db: Kysely<SourceDatabase>, onError: (error: unknown) => void): Promise<boolean> => {
    try {
      return await wait(live, row, db);
    } catch (error) {
      onError(error);
      return false;
    }
  };
}
