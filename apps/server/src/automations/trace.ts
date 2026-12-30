// SPDX-License-Identifier: MIT
/**
 * THE TRACE — what Workflow Logs draws under "EXECUTION TRACE" (42-
 * automations-and-workflow-logs.md).
 *
 * A run's trace is the only account of what a rule did, and it is read by an
 * admin long after the fact, so two properties matter more than they look:
 *
 * --- It is PII-masked at THIS boundary, and only here --------------------
 *
 * The run itself reads the record unmasked; it has to, to address the email
 * and write the value. What gets STORED — the trigger snapshot, the first
 * step's "record = …" line — goes through `maskRow` first. Masking at the
 * trace boundary rather than at the read means one place to get right, and
 * the place a person actually reads from.
 *
 * --- The step's NAME is captured, not referenced -------------------------
 *
 * A rule can be renamed and rebuilt after a run finishes. A trace that stored
 * node ids and looked their titles up at render time would rewrite history
 * every time somebody edited a step. So each step keeps the title it had when
 * it ran.
 *
 * --- The strings ----------------------------------------------------------
 *
 * Trace lines are written on the SERVER, at the moment the step runs, in the
 * workspace's own language — the way the report-ready notification is. The
 * English below is the inline fallback and is byte-identical to the `en_US`
 * entries of the `automations` namespace; `TraceText` is what the runner
 * hands in once a translator is wired.
 */

import type { AutomationTraceStep, AutomationTrace } from '@adminium/meta';

import type { ResolvedTable } from '../crud/identifiers.js';
import { keptCodeColumnsOf, maskRow, type Row } from '../crud/mask.js';

export type TraceKind = AutomationTraceStep['kind'];
export type TraceStatus = AutomationTraceStep['status'];

/**
 * The trace vocabulary, as functions rather than format strings, so a caller
 * cannot pass the arguments in the wrong order. Every one of these has an
 * `automations:trace.*` key behind it (Appendix A).
 */
export interface TraceText {
  /** A rule an app or add-on shipped, while that one is switched off or being changed. */
  ownerOff(): string;
  partOff(): string;
  /** A staff column that names nobody for this record: said, and the run goes on. */
  staffNobody(column: string, why: 'empty' | 'gone' | 'away' | 'closed' | 'unled'): string;
  /** A step to the people a listing names, who are none, or none of whom may be told: said, and the run goes on. */
  listedNobody(table: string, listed: number): string;
  /** A notice or a mail held to the end of a person's quiet hours. */
  heldUntil(name: string, at: string): string;
  emailQueued(name: string): string;
  /** A text step: the number only ever as `+49 ••• 789`, and never a word of the message. */
  textQueued(to: string): string;
  textHeld(to: string, at: string): string;
  textWould(to: string): string;
  textWouldHold(to: string, at: string): string;
  textNotSent(reason: string): string;
  digestNobody(): string;
  digestQueued(people: number, later: number): string;
  digestWould(people: number): string;
  /** A test run's stand-in for the row a named step would make. */
  createStandIn(name: string, pairs: string): string;
  /** A staff column a value of the settings row fills, which names nobody who signs in: left empty. */
  settingNobody(column: string, setting: string): string;
  /** A day so many days after a date of the record that is empty: left empty. */
  noDateFrom(column: string, from: string): string;
  trigger(label: string, summary: string): string;
  scheduleTick(stamp: string): string;
  evaluated(result: boolean): string;
  stopped(): string;
  branch(label: string): string;
  wait(stamp: string): string;
  wouldWait(amount: number, unit: string): string;
  emailOk(smtp: string, to: string): string;
  emailFail(reason: string): string;
  emailWould(subject: string, to: string): string;
  emailNoSmtp(): string;
  /** A marketing step not sent to one person: why (the do-not-email list, no consent, they replied), and to whom. */
  emailSkipped(reason: string, to: string): string;
  emailNoRecipient(column: string): string;
  /** `names` is the placeholders as written, already listed: `{{a}}, {{b}}`. */
  emailUnfilled(names: string): string;
  /** A test run's refusal: the same names, and what to do. */
  emailUnfilledStop(names: string): string;
  notifOk(n: number): string;
  createOk(label: string): string;
  updateOk(pairs: string): string;
  writeWould(pairs: string): string;
  /** A step an add-on gives: its name, and the row it made. */
  stepOk(name: string, label: string): string;
  stepWould(name: string, pairs: string): string;
  hookOk(method: string, path: string, status: number, ms: number): string;
  hookFail(method: string, path: string, status: string): string;
  hookWould(method: string, url: string): string;
  /** The four lines a `document.render` step can write. */
  docOk(number: string): string;
  docSkipped(reason: string): string;
  docWould(kind: string, name: string): string;
  docOff(name: string): string;
  /** What a `company.fill` step did: details filled in, or why none were. */
  companyFilled(count: number, source: string): string;
  companyNone(source: string): string;
  companySeveral(source: string, count: number): string;
  companyBudget(source: string, count: number): string;
  companyRefused(source: string, why: string): string;
  companyNothingEmpty(): string;
  companyNothingToAsk(): string;
  companyOffline(): string;
  companyWould(count: number, sources: string): string;
  stop(): string;
  undone(): string;
  gone(): string;
  /** A row the clock found, changed before its run began: the rule no longer asks for it. */
  moved(): string;
  ruleOff(): string;
}

/** The inline fallback — byte-identical to `automations` en_US (Appendix A). */
export const TRACE_EN: TraceText = {
  trigger: (label, summary) => (summary === '' ? `record = ${label}` : `record = ${label} · ${summary}`),
  scheduleTick: (stamp) => `tick · ${stamp}`,
  evaluated: (result) => `evaluated → ${result ? 'true' : 'false'}`,
  stopped: () => 'evaluated → false · stopped',
  branch: (label) => `took “${label}”`,
  wait: (stamp) => `resumes ${stamp}`,
  wouldWait: (amount, unit) => `Would wait ${String(amount)} ${unit}`,
  emailOk: (smtp, to) => `${smtp} · delivered to ${to}`,
  emailFail: (reason) => `ERROR · ${reason}`,
  emailWould: (subject, to) => `Would send “${subject}” to ${to}`,
  emailNoSmtp: () => 'SMTP is not configured — Settings → Email',
  emailSkipped: (reason, to) => `${reason} · ${to}`,
  emailNoRecipient: (column) => `No recipient: ${column} is empty`,
  emailUnfilled: (names) => `nothing filled ${names}`,
  emailUnfilledStop: (names) => `Nothing fills ${names}. Fill it in this step, or give it a backup in the template. A real run would send it as written.`,
  notifOk: (n) => `notified ${String(n)} ${n === 1 ? 'person' : 'people'}`,
  createOk: (label) => `created ${label}`,
  updateOk: (pairs) => `set ${pairs}`,
  writeWould: (pairs) => `Would set ${pairs}`,
  stepOk: (name, label) => `${name}: created ${label}`,
  stepWould: (name, pairs) => `Would run “${name}” with ${pairs}`,
  hookOk: (method, path, status, ms) => `${method} ${path} → ${String(status)} · ${String(ms)}ms`,
  hookFail: (method, path, status) => `${method} ${path} → ${status}`,
  docOk: (number) => `document drawn · ${number}`,
  docSkipped: (reason) => `no document drawn · ${reason}`,
  docWould: (kind, name) => `Would draw ${kind} · ${name}`,
  docOff: (name) => `mapping is switched off · ${name}`,
  companyFilled: (count, source) => `${String(count)} ${count === 1 ? 'detail' : 'details'} filled in from ${source}`,
  companyNone: (source) => `${source} has no company by this number or name`,
  companySeveral: (source, count) => `${source} has ${String(count)} companies by this name: pick one with Fill in`,
  companyBudget: (source, count) => `skipped: today's ${String(count)} look-ups for rules on ${source} are used`,
  companyRefused: (source, why) => `${source} was not asked · ${why}`,
  companyNothingEmpty: () => 'no empty details to fill in',
  companyNothingToAsk: () => 'no company number and no name to look up by',
  companyOffline: () => 'skipped: this server calls nothing outside',
  companyWould: (count, sources) => `Would look up ${String(count)} empty ${count === 1 ? 'detail' : 'details'} in ${sources}`,
  hookWould: (method, url) => `Would ${method} ${url}`,
  stop: () => 'Stopped here',
  undone: () => 'Undone before it ran',
  gone: () => 'Record no longer exists',
  moved: () => 'Record changed since the rule found it, and no longer matches',
  ownerOff: () => 'Its add-on is switched off.',
  partOff: () => 'Its part of the app is switched off.',
  staffNobody: (column, why) =>
    why === 'empty'
      ? `Nobody is named in ${column} on this record: nobody was told.`
      : why === 'gone'
        ? `The person named in ${column} is no longer here: nobody was told.`
        : why === 'closed'
          ? `The person named in ${column} cannot open this record: nobody was told.`
          : why === 'unled'
            ? `Nobody who can open this record leads the person named in ${column}: nobody was told.`
            : `The person named in ${column} cannot sign in: nobody was told.`,
  listedNobody: (table, listed) =>
    listed === 0 ? `Nobody is listed in ${table} on this record: nobody was told.` : `Nobody of the ${String(listed)} listed in ${table} on this record can sign in and open it: nobody was told.`,
  heldUntil: (name, at) => `Held for ${name} until ${at}: their quiet hours.`,
  emailQueued: (name) => `Queued for ${name}.`,
  textQueued: (to) => `Text queued for ${to}`,
  textHeld: (to, at) => `Text held for ${to} until ${at}: outside the sending hours`,
  textWould: (to) => `Would send a text to ${to}`,
  textWouldHold: (to, at) => `Would hold a text for ${to} until ${at}: outside the sending hours`,
  textNotSent: (reason) => `No text sent: ${reason}`,
  digestNobody: () => 'Nobody who holds the roles this summary is for takes summaries: none was made.',
  digestQueued: (people, later) => (later === 0 ? `A summary queued for ${String(people)} ${people === 1 ? 'person' : 'people'}.` : `A summary queued for ${String(people)} ${people === 1 ? 'person' : 'people'}, ${String(later)} at the time they chose.`),
  digestWould: (people) => `Would make a summary for ${String(people)} ${people === 1 ? 'person' : 'people'}, each of their own rows.`,
  createStandIn: (name, pairs) => `Would create ${pairs}. The steps after this read a stand-in for the row "${name}": it was not made.`,
  settingNobody: (column, setting) => `${column} was left empty: the settings row's ${setting} names nobody who can sign in.`,
  noDateFrom: (column, from) => `${column} was left empty: ${from} is empty on this record.`,
  ruleOff: () => 'Rule was switched off while waiting',
};

/**
 * Accumulates a run's steps. The runner appends as it walks; `snapshot()`
 * hands back what to persist, which happens on every suspend and at the end
 * — a trace half-written when the process dies is still the best account
 * available of what the run had done.
 */
export class TraceBuilder {
  readonly #steps: AutomationTraceStep[] = [];
  #resume: number[] | null = null;

  get steps(): readonly AutomationTraceStep[] {
    return this.#steps;
  }

  /** Milliseconds of actual work — waits contribute nothing (D9, 0028). */
  get workMs(): number {
    return this.#steps.reduce((sum, step) => sum + (step.kind === 'wait' ? 0 : (step.durationMs ?? 0)), 0);
  }

  get failed(): boolean {
    return this.#steps.some((step) => step.status === 'fail');
  }

  append(step: AutomationTraceStep): void {
    this.#steps.push(step);
  }

  add(input: {
    nodeId: string;
    name: string;
    kind: TraceKind;
    status: TraceStatus;
    startedAt: number;
    durationMs?: number | null | undefined;
    log?: string | null | undefined;
    made?: AutomationTraceStep['made'];
  }): void {
    this.#steps.push({
      nodeId: input.nodeId,
      name: input.name.slice(0, 200),
      kind: input.kind,
      status: input.status,
      startedAt: input.startedAt,
      durationMs: input.durationMs ?? null,
      log: input.log === undefined || input.log === null ? null : input.log.slice(0, 2000),
      ...(input.made === undefined ? {} : { made: input.made }),
    });
  }

  /** Where a suspended run picks up; null for a run that is finishing. */
  setResume(path: number[] | null): void {
    this.#resume = path;
  }

  snapshot(): AutomationTrace {
    return { version: 1, steps: [...this.#steps], resume: this.#resume };
  }
}

/**
 * The comp's first log line: "record = Jordan Ellis · trial, 2026-09-08"
 * (Automation Rules 144). Two non-PII columns, because the point is to make
 * the row recognisable, not to reproduce it — the record's own page is one
 * click away and is where the values belong.
 */
export function triggerSummary(table: ResolvedTable, row: Row | null): string {
  if (row === null) return '';
  const masked = maskRow(row, table, false);
  // A code (a shared link's, or one a person typed) is the key to something, not a way to recognise the row.
  const codes = keptCodeColumnsOf(table);
  const parts: string[] = [];
  for (const [name, column] of table.columns) {
    if (column.isPrimaryKey || column.masked || column.secret || codes.has(name)) continue;
    const value = masked[name];
    if (value === null || value === undefined || value === '') continue;
    parts.push(String(value).slice(0, 40));
    if (parts.length === 2) break;
  }
  return parts.join(', ');
}

/** `status = no_show, tier = gold` — what a write step reports (Appendix A). */
export function pairsOf(values: Record<string, unknown>): string {
  return Object.entries(values)
    .map(([column, value]) => `${column} = ${value === null ? 'null' : String(value).slice(0, 60)}`)
    .join(', ');
}
