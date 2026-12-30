// SPDX-License-Identifier: MIT
/**
 * THE SCHEDULE SCANNER — the owner's "a CRON workflow", and the half of
 * his appointment example a record trigger cannot express.
 *
 * "Email them two hours before their appointment" is not caused by a write.
 * Nothing happens at all: a row that was written last week becomes
 * interesting because the clock moved. So a schedule rule ticks, asks the
 * database which rows match right now, and starts one run per row.
 *
 * --- Two kinds of tick -----------------------------------------------------
 *
 * INTERVAL (every 5/10/15/30/60 minutes) is `last + n`. CALENDAR (daily,
 * weekly, monthly at HH:mm in a zone) goes through `schedule/next-run.ts`,
 * which is croner and therefore DST-correct — the module scheduled reports
 * already used, lifted rather than copied.
 *
 * --- "Once per record" is the exactly-once key -----------------------------
 *
 * An appointment 90 minutes out matches four consecutive 15-minute ticks. The
 * reminder must go once. That is not a "have I sent this?" lookup — it is the
 * dedupe key dropping the tick stamp, so all four ticks compute
 * `<rule>:<pk>` and only the first INSERT survives the unique index. Without
 * `once`, the key carries the tick and every tick is its own occurrence,
 * which is what a rule like "every hour, for each overdue invoice, post to
 * Slack" actually wants.
 *
 * --- The cap ---------------------------------------------------------------
 *
 * A scan is a query over the customer's own table with the operator's own
 * conditions, and a mistyped condition can match everything. One tick
 * enqueues at most 10,000 runs and writes an audit row saying it stopped —
 * loudly, because a rule that silently processes the first ten thousand rows
 * of a million-row table every hour is worse than one that fails.
 *
 * --- Rows taken as seen ----------------------------------------------------
 *
 * A row a rule holds open without a run (`old-matches.ts`) starts nothing,
 * whatever `once` says, for as long as it goes on matching. It is not counted
 * against the cap either, so old rows never keep a new one from its turn.
 */

import { rulePartOff } from '../rbac/app-parts.js';
import {
  auditRepo,
  automationRunsRepo,
  automationSpellsRepo,
  automationsRepo,
  type Automation,
  type AutomationRun,
  type AutomationSchedule,
  type AutomationTrigger,
  type MetaDb,
} from '@adminium/meta';

import type { ResolvedTable } from '../crud/identifiers.js';
import { keptRow, type Row } from '../crud/mask.js';
import { pkLabel } from '../crud/records.js';
import { nextRunAtOf } from '../schedule/next-run.js';
import { scheduleOccurrenceKey, spellRowKey } from './events.js';
import {
  AUTOMATION_RUN_KIND,
  AUTOMATION_SCAN_CAP,
  AUTOMATION_SCAN_PAGE,
} from './kinds.js';
import { takeOldMatches } from './old-matches.js';
import { readPage, ruleScan, type ScheduleScanDeps } from './rule-scan.js';

const MINUTE_MS = 60_000;

/**
 * When this rule ticks next. `from` is the tick that just happened (or "now"
 * when a rule is first saved), and the answer is always strictly after it —
 * a schedule that returned its own instant would spin.
 */
export function nextTickFor(schedule: AutomationSchedule, from: number): number | null {
  if (schedule.kind === 'interval') {
    return from + Number(schedule.everyMinutes) * MINUTE_MS;
  }
  return nextRunAtOf(
    {
      frequency: schedule.kind,
      time: schedule.time,
      dayOfWeek: schedule.dayOfWeek ?? null,
      dayOfMonth: schedule.dayOfMonth ?? null,
      timezone: schedule.timezone,
    },
    from,
  );
}

export interface ScheduleTickResult {
  rulesDue: number;
  runsStarted: number;
  capped: number;
}

/** One tick over every due schedule rule. */
export async function scanDueSchedules(deps: ScheduleScanDeps): Promise<ScheduleTickResult> {
  const now = (deps.now ?? Date.now)();
  const rules = automationsRepo(deps.meta);
  // First of all the rows an update made visible: until they are taken as seen their rule waits.
  const waiting = await takeOldMatches(deps, now);
  const due = await rules.listDue(now);
  const result: ScheduleTickResult = { rulesDue: 0, runsStarted: 0, capped: 0 };

  for (const rule of due) {
    // Not advanced either: it stays due, and is started or not once its database was looked through.
    if (waiting.has(rule.id) || (await deps.firstStarts?.waits(rule)) === true) continue;
    result.rulesDue += 1;
    try {
      const started = await runOneSchedule({ deps, rule, now });
      result.runsStarted += started.runsStarted;
      if (started.capped) result.capped += 1;
    } catch (error) {
      deps.log?.warn({ err: error, ruleId: rule.id }, 'automation schedule scan failed');
    } finally {
      // The tick is advanced whatever happened. A rule whose scan threw must
      // not re-run every minute for ever; it retries on its own next tick,
      // and the warning above is what an operator reads.
      if (rule.trigger.kind === 'schedule') {
        await rules.advance(rule.id, {
          lastRunAt: now,
          nextRunAt: nextTickFor(rule.trigger.schedule, now),
        });
      }
    }
  }
  return result;
}

async function runOneSchedule(input: {
  deps: ScheduleScanDeps;
  rule: Automation;
  now: number;
}): Promise<{ runsStarted: number; capped: boolean }> {
  const { deps, rule, now } = input;
  if (rule.trigger.kind !== 'schedule') return { runsStarted: 0, capped: false };
  // A rule of a part that is off claims no run: a "once" row is not used up while nothing would be done for it.
  if (await rulePartOff(deps.meta, rule)) return { runsStarted: 0, capped: false };
  const forEach = rule.trigger.forEach;

  // A bare tick: one run, no record. "Every night at 02:00, call this webhook."
  if (forEach === undefined) {
    const started = await claim({ deps, rule, now, table: null, row: null, tick: now });
    return { runsStarted: started ? 1 : 0, capped: false };
  }

  const scan = await ruleScan(deps, rule, now);
  if (scan === null) return { runsStarted: 0, capped: false };
  const { connectionId, view, db, dialect, table, filter } = scan;
  const page = deps.page ?? AUTOMATION_SCAN_PAGE;
  const cap = deps.cap ?? AUTOMATION_SCAN_CAP;

  let runsStarted = 0;
  let scanned = 0;
  let after: Row | null = null;
  let capped = false;
  /*
   * ONCE PER SPELL. The rows that match now are gathered first, then set
   * against the spells the rule holds: a row not held, or held with its
   * spell closed, starts a spell and a run; a row held open is only stamped;
   * every row held open that no longer matches has its spell closed, so the
   * next time it matches is a new one. A tick that stopped at its cap closes
   * none: the rows it did not reach may still match.
   */
  const perSpell = forEach.once === 'per-spell';
  const matching = new Map<string, { row: Row; pk: Row }>();
  const spells = automationSpellsRepo(deps.meta);
  // The rows it holds open: in their spell, or taken as seen.
  const open = new Set((await spells.listFor(rule.id)).filter((one) => one.open).map((one) => one.rowKey));
  const still: string[] = [];

  for (;;) {
    const rows = await readPage({ db, view, table, dialect, filter, page, after });
    if (rows.length === 0) break;
    for (const row of rows) {
      const pk = Object.fromEntries(table.primaryKey.map((c) => [c, row[c]]));
      if (perSpell) {
        const key = spellRowKey(table, pk);
        matching.set(key, { row, pk });
        if (open.has(key)) continue;
        scanned += 1;
        if (scanned >= cap) {
          capped = true;
          break;
        }
        continue;
      }
      if (open.size > 0) {
        const key = spellRowKey(table, pk);
        if (open.has(key)) {
          still.push(key);
          continue;
        }
      }
      const started = await claim({
        deps,
        rule,
        now,
        table,
        row,
        pk,
        // `once` drops the tick from the key, so every later tick that matches
        // the same row collapses onto the run the first one made.
        tick: forEach.once === false ? now : undefined,
      });
      if (started) runsStarted += 1;
      scanned += 1;
      if (scanned >= cap) {
        capped = true;
        break;
      }
    }
    if (capped || rows.length < page) break;
    const last: Row = rows[rows.length - 1]!;
    // A page that came again would come for ever.
    if (after !== null && spellRowKey(table, last) === spellRowKey(table, after)) break;
    after = last;
  }

  // A row taken as seen that matches no longer is let go: when it matches again, that is new.
  if (!perSpell && open.size > 0) await spells.settle(rule.id, still, { at: now, complete: !capped });
  if (perSpell) {
    const starts = await spells.settle(rule.id, [...matching.keys()], { at: now, complete: !capped });
    for (const [at, start] of starts.entries()) {
      const found = matching.get(start.rowKey)!;
      const started = await claim({ deps, rule, now, table, row: found.row, pk: found.pk, tick: undefined, spell: start.spell }).catch(async (error: unknown) => {
        // No run was made for this row, nor will one be for the rows after it in this tick: each of their
        // spells is as it was, so the next tick starts them again. Left open, they would never be told.
        for (const unrun of starts.slice(at)) await spells.undoStart(rule.id, unrun);
        throw error;
      });
      if (started) runsStarted += 1;
      else await spells.undoStart(rule.id, start);
    }
  }

  if (capped) {
    await auditRepo(deps.meta).append({
      actorKind: 'automation',
      actorId: rule.id,
      actorLabel: rule.name,
      category: 'automation',
      action: 'automation.scan-capped',
      connectionId,
      changes: { after: { table: table.id, cap, rule: rule.name } },
    });
  }
  return { runsStarted, capped };
}

async function claim(input: {
  deps: ScheduleScanDeps;
  rule: Automation;
  now: number;
  table: ResolvedTable | null;
  row: Row | null;
  pk?: Row | undefined;
  tick: number | undefined;
  /** "Once per spell": the spell this run is for. */
  spell?: number | undefined;
}): Promise<boolean> {
  const { deps, rule, now, table, row } = input;
  if (rule.trigger.kind !== 'schedule') return false;
  const pk = input.pk ?? null;

  const run = await automationRunsRepo(deps.meta).begin(
    {
      automationId: rule.id,
      dedupeKey: scheduleOccurrenceKey({
        ruleId: rule.id,
        table,
        pk,
        ...(input.tick === undefined ? {} : { tick: input.tick }),
        ...(input.spell === undefined ? {} : { spell: input.spell }),
      }),
      origin: 'schedule',
      triggerEvent: {
        event: 'schedule.tick',
        origin: 'schedule',
        ruleId: null,
        hops: 0,
        record:
          table === null || pk === null || rule.trigger.connectionId === null
            ? null
            : {
                connectionId: rule.trigger.connectionId,
                table: table.id,
                pk,
                label: pkLabel(table, pk),
              },
        snapshot: table === null || row === null ? null : keptRow(row, table),
        occurredAt: now,
      },
      wakeAt: null,
    },
    now,
  );
  if (run === null) return false;

  const job = await deps.enqueue({
    kind: AUTOMATION_RUN_KIND,
    payload: { runId: run.id },
    runAt: now,
    dedupeKey: `run:${run.id}`,
    maxAttempts: 1,
  });
  await automationRunsRepo(deps.meta).attachJob(run.id, job.id);
  return true;
}

/**
 * A run that did nothing, because its row had left the rule's conditions before
 * it began, used up no turn: the row is told of when it matches again. A "once"
 * row is let go of by its key; a row's spell is ended, as the tick that no
 * longer found it would have, unless a later tick already began the next one.
 */
export async function giveTurnBack(meta: MetaDb, rule: Automation, run: AutomationRun, table: ResolvedTable): Promise<void> {
  const pk = run.triggerEvent.record?.pk;
  if (pk === undefined || run.dedupeKey === null) return;
  const spells = automationSpellsRepo(meta);
  const rowKey = spellRowKey(table, pk);
  const spell = await spells.heldSpell(rule.id, rowKey);
  if (spell !== null && scheduleOccurrenceKey({ ruleId: rule.id, table, pk, spell }) === run.dedupeKey) await spells.close(rule.id, { rowKey, spell });
  await automationRunsRepo(meta).releaseClaims([run.dedupeKey]);
}

/**
 * A "once per spell" rule whose rows are chosen differently starts every spell
 * afresh: what it remembered was told of rows the old conditions chose. The
 * same rows, the same conditions and the same table keep what was told.
 *
 * For every other rule a row held open is one taken as seen (`old-matches.ts`).
 * It stays so while it matches what the rule asks now: whoever narrows a rule
 * does not ask it to write to everybody about old rows.
 */
export async function forgetSpellsIfChosenAnew(meta: MetaDb, ruleId: string, before: AutomationTrigger, after: AutomationTrigger): Promise<void> {
  const chosen = (trigger: AutomationTrigger) => (trigger.kind === 'schedule' ? (trigger.forEach ?? null) : null);
  const [was, is] = [chosen(before), chosen(after)];
  if (JSON.stringify(was) === JSON.stringify(is)) return;
  if (was !== null && is !== null && was.once !== 'per-spell' && was.table === is.table) return;
  await automationSpellsRepo(meta).clear(ruleId);
}
