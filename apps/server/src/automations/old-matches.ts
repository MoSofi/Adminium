// SPDX-License-Identifier: MIT
/**
 * OLD ROWS A RULE ON THE CLOCK FINDS ONLY SINCE 0.4.17.
 *
 * SQLite has no escape in a `LIKE` unless it is told one, so a rule that
 * asked for `past_due` found nothing there, and stood for months doing
 * nothing. Now it finds them. Its first tick would have mailed about every
 * old row at once, and a mail cannot be taken back.
 *
 * So the first start of a server that finds them notes which rules that
 * concerns, once ({@link noteOldMatches}). The next tick takes every row
 * such a rule matches at that moment as SEEN ({@link takeOldMatches}): it is
 * held open like a row in its spell, with no run made for it. The rule runs
 * for what matches from then on; a seen row counts as new once it stopped
 * matching and matches again. A rule waits until its old rows are taken, so a
 * database that does not answer at the start costs time and no mail.
 *
 * On SQLite alone: Postgres and MySQL found these rows before, and their
 * rules go on as they were.
 */
import { automationSpellsRepo, automationsRepo, settingsRepo, type AutomationCondition, type AutomationTrigger, type MetaDb } from '@adminium/meta';

import type { Row } from '../crud/mask.js';
import { spellRowKey } from './events.js';
import { AUTOMATION_SCAN_PAGE } from './kinds.js';
import { readPage, ruleScan, type ScheduleScanDeps } from './rule-scan.js';

const SETTING = 'automations.oldMatches';

/** Whether a condition asks for a text SQLite read otherwise before. */
const asksSuch = (condition: AutomationCondition): boolean => (condition.op === 'is' || condition.op === 'contains') && 'field' in condition.left && typeof condition.right === 'string' && /[_%\\]/.test(condition.right);
const concerned = (trigger: AutomationTrigger): boolean => trigger.kind === 'schedule' && trigger.connectionId !== null && (trigger.forEach?.where ?? []).some(asksSuch);

/** At a start, before anything is served: which rules that are on now have old rows to pass over. Once for a server. */
export async function noteOldMatches(meta: MetaDb): Promise<void> {
  const settings = settingsRepo(meta);
  if ((await settings.get(SETTING)) !== null) return;
  const rules = await automationsRepo(meta).list();
  await settings.set(SETTING, rules.filter((rule) => rule.enabled && concerned(rule.trigger)).map((rule) => rule.id));
}

/** Takes the rows those rules match now as seen. The rules whose rows could not be read yet: they wait. */
export async function takeOldMatches(deps: ScheduleScanDeps, now: number): Promise<ReadonlySet<string>> {
  const settings = settingsRepo(deps.meta);
  // Not noted at the start, since the server's own data could not be read then: now, before any rule runs.
  if ((await settings.get(SETTING)) === null) await noteOldMatches(deps.meta);
  const noted = (await settings.get(SETTING)) ?? [];
  if (noted.length === 0) return new Set();
  const left: string[] = [];
  for (const id of noted) {
    try {
      const rule = await automationsRepo(deps.meta).findById(id);
      // Gone, switched off or asking something else by now: whoever switches it on or changes it says what it is for.
      if (rule === null || !rule.enabled || !concerned(rule.trigger) || rule.trigger.kind !== 'schedule') continue;
      const scan = await ruleScan(deps, rule, now);
      // A table no rule may read now: it waits until it may.
      if (scan === null) {
        left.push(id);
        continue;
      }
      const { table } = scan;
      if (scan.dialect !== 'sqlite' || !(rule.trigger.forEach?.where ?? []).some((one) => asksSuch(one) && 'field' in one.left && table.columns.get(one.left.field)?.textish === true)) continue;
      const page = deps.page ?? AUTOMATION_SCAN_PAGE;
      const seen: string[] = [];
      for (let after: Row | null = null; ; ) {
        const rows: Row[] = await readPage({ ...scan, page, after });
        const keys = rows.map((row) => spellRowKey(table, row));
        // A page that came again would come for ever.
        if (keys.length === 0 || keys.at(-1) === seen.at(-1)) break;
        for (const key of keys) seen.push(key);
        if (rows.length < page) break;
        after = rows.at(-1)!;
      }
      await automationSpellsRepo(deps.meta).settle(id, seen, { at: now, complete: true });
      deps.log?.warn({ ruleId: id, rows: seen.length }, 'rows a rule on the clock finds only since this version were taken as seen: it runs for what comes from now on');
    } catch (error) {
      deps.log?.warn({ err: error, ruleId: id }, 'the old rows of a rule on the clock could not be read yet: it waits');
      left.push(id);
    }
  }
  if (left.length !== noted.length) await settings.set(SETTING, left);
  return new Set(left);
}
