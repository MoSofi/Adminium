// SPDX-License-Identifier: MIT
/**
 * WHOSE RULE MAY TELL THE CHANGES OF A TABLE (`table.history: "named"`).
 *
 * A rule that a change of a row sets off tells of that change, by its time
 * and by the values as they were (`was.`), to whoever its author says: in a
 * mail, a notice, a web request, a row somewhere else. So where a table keeps
 * its history to who names it, such a rule stands on the right of the person
 * who wrote it: they read the history of EVERY row of the table when they save
 * the rule, switch it on, copy it or try it (`routes/automations`), and each
 * time it runs, for they may have lost it since ({@link authorMayTell}).
 *
 * The author is whoever saved the rule last, or switched it on. A rule an app
 * or an add-on shipped speaks for the app, as it was installed; once somebody
 * has changed it, it is theirs.
 */
import { usersRepo, type Automation, type AutomationTrigger, type MetaDb } from '@adminium/meta';

import { automationHashOf } from '../apps/manifest-automations.js';
import { resolvePermissionSet, tablesRuledBy } from '../rbac/resolver.js';
import { readsAllHistory } from '../rbac/row-history.js';

/** Said on a run that did not go ahead. */
export const HISTORY_NOT_READ = 'whoever wrote this rule may not read the history of its table';

/** The table whose changes a rule tells, when that table keeps its history to who names it. */
export async function historyToldBy(meta: MetaDb, trigger: AutomationTrigger): Promise<{ connectionId: string; table: string } | null> {
  if (trigger.kind !== 'record' || trigger.connectionId === null || trigger.table === '') return null;
  const { connectionId, table } = trigger;
  return (await tablesRuledBy(meta, 'table.history')).has(`${connectionId}:${table}`) ? { connectionId, table } : null;
}

/** Whether a rule may still tell what it is set off by: asked before each run, and before a waiting one goes on. */
export async function authorMayTell(meta: MetaDb, rule: Automation): Promise<boolean> {
  const told = await historyToldBy(meta, rule.trigger);
  if (told === null) return true;
  if (rule.managedBy !== null && rule.contentHash !== null && automationHashOf(rule) === rule.contentHash) return true;
  const author = rule.createdBy === null ? null : await usersRepo(meta).findById(rule.createdBy);
  if (author === null || author.status !== 'active') return false;
  return readsAllHistory(await resolvePermissionSet(meta, { kind: 'user', id: author.id, label: author.name }), told.connectionId, told.table);
}
