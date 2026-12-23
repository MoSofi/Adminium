// SPDX-License-Identifier: MIT
/**
 * WAITING FOR WHAT AN ANSWER SETS OFF. An answer moves its own row at once.
 * What the app does next runs as jobs of their own: a row issued for each
 * line with a yes (`issues`), which sums on the page may be added up from, and
 * the app's rules, which move the item on to its next step. A page drawn
 * before them says "Thank you" above a step that still waits for the answer.
 * So the door gives them a moment before it draws the page.
 *
 * Only a moment: a rule may be long, and the queue may be full. The page is
 * then told that there is more to come, and reads again by itself.
 *
 * Both are queued by the write that sets them off, and what they write queues
 * the next one before they end: while a chain is going, one is under way.
 */
import { automationRunsRepo, jobsRepo, type MetaDb } from '@adminium/meta';

import { ISSUES_MAKE_JOB } from '../issues/watch.js';
import type { LiveStatusPage } from './pages.js';

/** The longest an answer waits for the rules it set off. */
export const SETTLE_MS = 3_000;
/** How often it looks. */
const LOOK_MS = 100;
/** A refused answer looks this far back: somebody else may have answered just now. */
const SINCE_MS = 10_000;

/** Whether what was set off lately on a page's rows is done, waiting a moment for it. */
export async function followedUp(meta: MetaDb, live: LiveStatusPage, nudge: () => void): Promise<boolean> {
  const { answers } = live;
  const tables = [live.table, live.lines, live.pay, answers?.table, answers?.lines, answers?.record, answers?.recordLines].flatMap((table) => (table == null ? [] : [table.id]));
  const began = Date.now();
  const since = began - SINCE_MS;
  const { connectionId } = live;
  /** A row still to be issued; one put off after a failure is not waited for. */
  const issuing = async (): Promise<boolean> => (await jobsRepo(meta).activeOfKind(ISSUES_MAKE_JOB)).some((job) => job.createdAt >= since && job.runAt <= Date.now() && job.payload['connectionId'] === connectionId);
  // The rows first: one that ends between the two looks has queued its rules by then.
  while ((await issuing()) || (await automationRunsRepo(meta).underWay({ connectionId, tables, since }))) {
    if (Date.now() - began >= SETTLE_MS) return false;
    nudge();
    await new Promise((resolve) => setTimeout(resolve, LOOK_MS));
  }
  return true;
}
