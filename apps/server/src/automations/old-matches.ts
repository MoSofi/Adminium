// SPDX-License-Identifier: MIT
/**
 * OLD ROWS A RULE ON THE CLOCK FINDS ONLY SINCE 0.4.17.
 *
 * SQLite has no escape in a `LIKE` unless it is told one, so a rule that
 * asked for `past_due` found nothing there, and stood for months doing
 * nothing. Now it finds them. Its first tick would have mailed about every
 * old row at once, and a mail cannot be taken back.
 *
 * A rule an owner made that could never start for this is switched off, once,
 * and they are told (`first-starts.ts`). This is for every other: one an app
 * or an add-on brought, one that found some of its rows, one that counts. They
 * stay on, and write about nothing old. A rule that is switched off there is
 * let go of here: whoever switches it on again wants the rows that match.
 *
 * So the first start of a server that finds them notes which rules that
 * concerns, once ({@link noteOldMatches}). The next tick takes every row
 * such a rule matches at that moment as SEEN ({@link takeOldMatches}): it is
 * held open like a row in its spell, with no run made for it. The rule runs
 * for what matches from then on; a seen row counts as new once it stopped
 * matching and matches again. A rule waits until its old rows are taken, so a
 * database that does not answer at the start costs time and no mail.
 *
 * A step may ask the same of the rows LINKED to one: "each day, for each
 * customer: if they have a bill that is `past_due`, mail them". That count was
 * always 0. A row whose answer is another one now is not passed over whole,
 * for the rule may do more for it than this step: the step's old answer is
 * held for that row ({@link answerOf}), so the rule goes on as it did, until
 * the count itself gives that answer. From then on it is asked as written.
 * Only where the new answer has something to do: a rule that went on because
 * the count said 0, and stops now, was wrong and stops at once.
 *
 * On SQLite alone: Postgres and MySQL found these rows before, and their
 * rules go on as they were.
 */
import { automationSpellsRepo, automationsRepo, settingsRepo, type AutomationCondition, type AutomationGraph, type MetaDb } from '@adminium/meta';
import { sql } from 'kysely';

import { compileFilter } from '../crud/filters.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { evaluateCondition, type ConditionContext } from './conditions.js';
import { spellRowKey } from './events.js';
import { AUTOMATION_SCAN_PAGE } from './kinds.js';
import { toRecordFilter } from './relative-time.js';
import { readPage, ruleScan, type ScheduleScanDeps } from './rule-scan.js';
import { readsSettings, ruleSettingReader, withSettingAmounts } from './setting-operands.js';
import { flattenNodes } from './validate.js';

const SETTING = 'automations.oldMatches';

type Asking = Pick<AutomationCondition, 'op'> & { left: unknown; right?: unknown };
/** The column a condition compares with a text SQLite read otherwise before; null for every other condition. */
const suchColumn = ({ left, op, right }: Asking): string | null =>
  (op === 'is' || op === 'contains') && typeof left === 'object' && left !== null && 'field' in left && typeof right === 'string' && /[_%\\]/.test(right) ? String(left.field) : null;

type Rule = NonNullable<Awaited<ReturnType<ReturnType<typeof automationsRepo>['findById']>>>;
type Scan = NonNullable<Awaited<ReturnType<typeof ruleScan>>>;
type CountLeft = Extract<AutomationCondition['left'], { count: unknown }>;
type CountStep = { id: string; condition: AutomationCondition & { left: CountLeft }; /** Whether anything is done where it says yes, and where it says no. */ acts: { yes: boolean; no: boolean } };

/** The steps that count linked rows by such a text. */
const countSteps = (graph: AutomationGraph): CountStep[] =>
  flattenNodes(graph).flatMap((node) => {
    if (node.kind !== 'condition' && node.kind !== 'branch') return [];
    const { condition } = node;
    return 'count' in condition.left && condition.left.count.where !== undefined && suchColumn(condition.left.count.where) !== null ? [{ id: node.id, condition: condition as CountStep['condition'], acts: node.kind === 'branch' ? { yes: node.branches[0].nodes.length > 0, no: node.branches[1].nodes.length > 0 } : { yes: true, no: false } }] : [];
  });
const ownRows = ({ trigger }: Pick<Rule, 'trigger'>): string[] => (trigger.kind === 'schedule' ? (trigger.forEach?.where ?? []).flatMap((one) => suchColumn(one) ?? []) : []);
const concerned = (rule: Pick<Rule, 'trigger' | 'graph'>): boolean =>
  rule.trigger.kind === 'schedule' && rule.trigger.connectionId !== null && rule.trigger.forEach !== undefined && (ownRows(rule).length > 0 || countSteps(rule.graph).length > 0);

const isText = (table: ResolvedTable, column: string): boolean => table.columns.get(column)?.textish === true;

/** Every row a rule matches now, page by page, each once. */
async function* rowsOf(scan: Scan, page: number): AsyncGenerator<Row[]> {
  let last: string | undefined;
  for (let after: Row | null = null; ; ) {
    const rows: Row[] = await readPage({ ...scan, page, after });
    const end = rows.length === 0 ? undefined : spellRowKey(scan.table, rows.at(-1)!);
    // A page that came again would come for ever.
    if (end === undefined || end === last) return;
    yield rows;
    if (rows.length < page) return;
    last = end;
    after = rows.at(-1)!;
  }
}

/** How many linked rows each value has, for the values that have any. Null when the step counts nothing SQLite read otherwise. */
async function linkedCounts(scan: Scan, { condition }: CountStep, now: number): Promise<Map<string, number> | null> {
  const { count } = condition.left;
  const where = count.where as AutomationCondition;
  let table: ResolvedTable;
  try {
    table = scan.view.table(count.table);
  } catch {
    // Gone, or closed to a rule: the step fails in its run, as it did.
    return null;
  }
  if (!table.columns.has(count.matchColumn) || !isText(table, suchColumn(where)!)) return null;
  const { db, view, dialect } = scan;
  const link = db.dynamic.ref(count.matchColumn);
  const filter = toRecordFilter(where, { table, dialect, now });
  const rows = (await db
    .selectFrom(table.id)
    .select([sql<unknown>`${sql.ref(count.matchColumn)}`.as('link'), sql<number>`count(*)`.as('n')])
    .where(link, 'is not', null)
    .where((eb) => compileFilter(eb as never, { view, table, canReadPii: true, dynamic: db.dynamic, dialect }, filter))
    .groupBy(link)
    .execute()) as { link: unknown; n: unknown }[];
  return new Map(rows.map((row) => [String(row.link), Number(row.n)]));
}

/** What a count step answers, with the count it was always given before and with the one there is. */
async function answers(condition: AutomationCondition, ctx: ConditionContext): Promise<{ before: boolean; now: boolean }> {
  return { before: await evaluateCondition(condition, { ...ctx, countRelated: () => Promise.resolve(0) }), now: await evaluateCondition(condition, ctx) };
}

/**
 * A step's answer for a row in a run: the one held for it, while the count
 * says another. Once the two are the same nothing is held any more. `dry`: a
 * try of the rule changes nothing.
 */
export async function answerOf(meta: MetaDb, step: { ruleId: string; nodeId: string; rowKey: string | null; dry: boolean }, condition: AutomationCondition, ctx: ConditionContext): Promise<boolean> {
  const { ruleId, nodeId, rowKey, dry } = step;
  const spells = automationSpellsRepo(meta);
  if (rowKey === null || !('count' in condition.left) || !(await spells.holdsAnswer(ruleId, nodeId, rowKey))) return evaluateCondition(condition, ctx);
  const { before, now } = await answers(condition, ctx);
  if (before === now && !dry) await spells.dropAnswer(ruleId, nodeId, rowKey);
  return before;
}

/** Holds the old answers of a rule's count steps, for the rows that are answered otherwise now. How many. */
async function holdOldAnswers(deps: ScheduleScanDeps, rule: Rule, scan: Scan, now: number): Promise<number> {
  const steps: { id: string; condition: AutomationCondition; acts: CountStep['acts']; equals: string; counts: Map<string, number> }[] = [];
  for (const step of countSteps(rule.graph)) {
    const counts = await linkedCounts(scan, step, now);
    if (counts === null || counts.size === 0) continue;
    const condition = readsSettings([step.condition]) ? (await withSettingAmounts([step.condition], ruleSettingReader(deps.meta, scan.db as never, scan.view)))[0]! : step.condition;
    steps.push({ id: step.id, condition, acts: step.acts, equals: step.condition.left.count.equalsField, counts });
  }
  if (steps.length === 0) return 0;
  const held = new Map(steps.map((step) => [step.id, [] as string[]]));
  for await (const rows of rowsOf(scan, deps.page ?? AUTOMATION_SCAN_PAGE)) {
    for (const row of rows) {
      for (const { id, condition, acts, equals, counts } of steps) {
        const n = row[equals] == null ? undefined : counts.get(String(row[equals]));
        if (n === undefined) continue;
        const said = await answers(condition, { row, now, table: scan.table, countRelated: () => Promise.resolve(n) });
        if (said.before !== said.now && (said.now ? acts.yes : acts.no)) held.get(id)!.push(spellRowKey(scan.table, row));
      }
    }
  }
  for (const [nodeId, keys] of held) await automationSpellsRepo(deps.meta).holdAnswers(rule.id, nodeId, keys, now);
  return [...held.values()].reduce((sum, keys) => sum + keys.length, 0);
}

/** At a start, before anything is served: which rules that are on now have old rows to pass over. Once for a server. */
export async function noteOldMatches(meta: MetaDb): Promise<void> {
  const settings = settingsRepo(meta);
  if ((await settings.get(SETTING)) !== null) return;
  const rules = await automationsRepo(meta).list();
  await settings.set(SETTING, rules.filter((rule) => rule.enabled && concerned(rule)).map((rule) => rule.id));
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
      if (rule === null || !rule.enabled || !concerned(rule)) continue;
      // It may be one to switch off instead: not decided yet, or just now.
      if ((await deps.firstStarts?.waits(rule)) === true) {
        left.push(id);
        continue;
      }
      const scan = await ruleScan(deps, rule, now);
      // A table no rule may read now: it waits until it may.
      if (scan === null) {
        left.push(id);
        continue;
      }
      if (scan.dialect !== 'sqlite') continue;
      let rows = 0;
      if (ownRows(rule).some((column) => isText(scan.table, column))) {
        const seen: string[] = [];
        for await (const page of rowsOf(scan, deps.page ?? AUTOMATION_SCAN_PAGE)) seen.push(...page.map((row) => spellRowKey(scan.table, row)));
        await automationSpellsRepo(deps.meta).settle(id, seen, { at: now, complete: true });
        rows = seen.length;
      } else rows = await holdOldAnswers(deps, rule, scan, now);
      if (rows > 0) deps.log?.warn({ ruleId: id, rows }, 'rows a rule on the clock finds only since this version were taken as seen: it runs for what comes from now on');
    } catch (error) {
      deps.log?.warn({ err: error, ruleId: id }, 'the old rows of a rule on the clock could not be read yet: it waits');
      left.push(id);
    }
  }
  if (left.length !== noted.length) await settings.set(SETTING, left);
  return new Set(left);
}
