// SPDX-License-Identifier: MIT
/**
 * WHAT A PERSON MAY DO TO A MESSAGE — the moves of an outbox row's status.
 *
 * A person (or an API key, an import's update, a rule, an undo) may:
 *  - approve a held message: held → queued. Who approved it is written in
 *    `approved_by`; the address is looked up again, as the person is now; a
 *    message approved before its day, or with no day worked out, goes at
 *    once (its due moves to now);
 *  - reword a held message of a producer that holds (`subject_override`,
 *    `body_override`) — before or as it is approved, and at no other time:
 *    never on a queued one, or one addressed by hand, so a person's wording
 *    only ever goes where Adminium addresses it;
 *  - write a message of their own (a reply to an enquiry): a NEW row of a
 *    kind no producer makes may carry its wording, and for the same reason
 *    it is Adminium that addresses it — to the address on file of who the
 *    row is about. A typed address that is another is refused, and so is a
 *    row about nobody with an address; its address never changes afterwards;
 *  - skip a held or queued one: → skipped, the reason `by-hand`;
 *  - queue a failed one again: failed → queued.
 * Only Adminium marks a message sent or failed — when it sends it — and a
 * sent message stays as it was sent: never queued again, never re-addressed
 * or re-worded. What Adminium writes (when it went, who approved it, why it
 * was skipped or failed, what its effect did) is never a person's: a value
 * that would change it is refused, one that repeats it is dropped. What a
 * message is and what it is about (its kind, its links) is fixed once it is
 * made. A new row a person makes starts queued, or held when its kind is one
 * a producer holds (a reminder nobody approved is never sent); history — an
 * import, the undo of a delete — may bring any row as it was, and nothing a
 * sent row of history asks for is ever done. But no row of history goes by
 * itself: one brought in `queued` was made by no producer and approved by
 * nobody here, so it waits for a person — `held`, or `failed` with a
 * sentence where the outbox offers no `held` — and one that says it went
 * comes back `sent`.
 *
 * A person (or an API key) who makes a message — by hand or by an import they
 * started — or who queues a held or failed one to go, may link it only to
 * rows they may read: every link it has — the client, the project, the
 * invoice — asks `table:<linked>:read`. The email reads those rows, and a desk that
 * could queue a message about any project would read any project's name,
 * and more, back out of it (`sender.ts` keeps codes to their owner apart).
 *
 * It runs as a before hook of the write service, after the project's own
 * hooks, for every stored outbox's table — a switched-off app's too, whose
 * rows would otherwise go the moment it is switched back on. Every door that
 * writes rows through the write service reaches it: a form, a bulk edit, an
 * import's update, the public batch, an undo. The producers' and the
 * sender's own writes pass (`isOutboxWrite`).
 */
import { OUTBOX_WRITTEN } from '@adminium/manifest';
import { appOutboxesRepo, type MetaDb } from '@adminium/meta';

import type { Row } from '../crud/mask.js';
import { slotInstant } from '../crud/capacity-guard.js';
import type { BeforeWriteEvent, HookTiming, RecordHooks, WriteAction, WriteContext, WriteTarget } from '../crud/write-service.js';
import { sameValue } from '../crud/write-values.js';
import { AppError, ForbiddenError } from '../errors.js';
import { permissionSetAllows, resolvePermissionSet } from '../rbac/resolver.js';
import { isOutboxWrite } from './context.js';
import type { LiveOutbox } from './producers.js';
import { addressFor, referenced } from './recipient.js';
import { wentWithoutLink } from './status-link.js';
import { producerOf, settingReader } from './timing.js';

/** The moves a person may make: from → to. */
const PERSON_MOVES: Readonly<Record<string, readonly string[]>> = {
  held: ['queued', 'skipped'],
  queued: ['skipped'],
  failed: ['queued'],
};

/** A refused move, in the words the desk shows. */
export class OutboxMoveRefused extends AppError {
  override readonly name = 'OutboxMoveRefused';

  constructor(message: string, details: { column: string; from?: unknown; to?: unknown }) {
    super(409, 'STATE_MOVE_REFUSED', message, details);
  }
}

const empty = (value: unknown) => value === null || value === undefined;

/**
 * Two values of one column, the same answer — a moment compared as a moment,
 * however it is spelled (a form sends ISO text, SQLite keeps a wall clock).
 */
function same(a: unknown, b: unknown, instant = false): boolean {
  if (empty(a) || empty(b)) return empty(a) && empty(b);
  if (instant || a instanceof Date || b instanceof Date) {
    const [x, y] = [slotInstant(a), slotInstant(b)];
    return x !== null && y !== null && Math.abs(x.getTime() - y.getTime()) < 1_000;
  }
  return sameValue(a, b);
}

export interface OutboxMovesDeps {
  meta: MetaDb;
  /** Every stored outbox, its app on or off. */
  outboxes: () => Promise<LiveOutbox[]>;
  now?: () => number;
}

/**
 * The write service's hooks with the outbox's moves added: the project's
 * hooks run as before, and a write to an outbox table is judged after them,
 * so no hook can put back what the judge refused.
 */
export function withOutboxMoves(inner: RecordHooks, deps: OutboxMovesDeps): RecordHooks {
  const boxOf = async (target: WriteTarget): Promise<LiveOutbox | undefined> =>
    (await deps.outboxes()).find((box) => box.connectionId === target.connectionId && box.definition.table === target.table.id);

  return {
    async wants(timing: HookTiming, action: WriteAction, target: WriteTarget, context: WriteContext): Promise<boolean> {
      if (await inner.wants(timing, action, target, context)) return true;
      return timing === 'before' && !isOutboxWrite(context) && (await boxOf(target)) !== undefined;
    },
    async before(event: BeforeWriteEvent): Promise<void> {
      if (await inner.wants('before', event.action, event.target, event.context)) await inner.before(event);
      if (isOutboxWrite(event.context)) return;
      const box = await boxOf(event.target);
      if (box !== undefined) await judgeMove(box, event, deps);
    },
    after: (event) => inner.after(event),
  };
}

/** What the error column says of a message history brought in queued, where the outbox offers no `held`. */
export const BROUGHT_IN_QUEUED = 'Brought in by an import or an undo: queue it again to send it';

/** Whether a status column may hold this value: its option list says so, or — with none known — a producer holds. */
function offers(box: LiveOutbox, target: WriteTarget, value: string): boolean {
  const column = target.table.table.columns.find((candidate) => candidate.name === box.definition.columns.status);
  const options = column?.enumRef == null ? undefined : target.view?.model?.enums?.find((candidate) => candidate.id === column.enumRef)?.values;
  if (options !== undefined) return options.includes(value);
  return (box.definition.producers ?? []).some((producer) => producer.hold === true);
}

/**
 * A row history brings in `queued` — an import, the undo of a delete — was
 * made by no producer and approved by nobody here, and the sender sends
 * every queued row: it would go as if the outbox had made it. So it waits
 * for a person: `held`, which a person approves like any held message; or,
 * where the outbox offers no `held`, `failed` with a sentence saying why,
 * which a person may queue again. A queued row that says it went (when, and
 * no failure) went: it comes back `sent`, as the sender would put it back.
 * Every other row comes back as it was.
 */
function historyWaits(box: LiveOutbox, target: WriteTarget, values: Row): void {
  const cols = box.definition.columns;
  const status = values[cols.status];
  // An empty status takes the column's default, most likely `queued`: judged as queued.
  if (!empty(status) && status !== 'queued') return;
  const went = cols.sentAt !== undefined && !empty(values[cols.sentAt]) && (cols.error === undefined || empty(values[cols.error]) || values[cols.error] === '' || wentWithoutLink(values[cols.error]));
  if (went) {
    values[cols.status] = 'sent';
    return;
  }
  if (offers(box, target, 'held')) {
    values[cols.status] = 'held';
    return;
  }
  values[cols.status] = 'failed';
  if (cols.error !== undefined) values[cols.error] = BROUGHT_IN_QUEUED;
}

/**
 * What the person or API key behind a write may do, or null when no person
 * chose it (a rule, the public side, the undo of a delete). An import runs as
 * a job, with no request: the person who started it is its actor, and is
 * asked instead.
 */
async function askerOf(context: BeforeWriteEvent['context'], meta: MetaDb): Promise<((permission: string) => Promise<boolean>) | null> {
  if (context.origin === 'public') return null;
  const actor = context.actor;
  if (actor?.kind !== 'user' && actor?.kind !== 'api-key') return null;
  const request = context.request;
  if (request !== null && typeof request.can === 'function') return (permission) => request.can(permission);
  if (context.origin !== 'import' || actor.kind !== 'user' || actor.id === null) return null;
  const set = await resolvePermissionSet(meta, { kind: 'user', id: actor.id, label: actor.label });
  return (permission) => Promise.resolve(permissionSetAllows(set, permission));
}

/**
 * A person or an API key making a message — or queueing a held or failed one
 * to go — links it only to rows they may read: the email reads them, and
 * would otherwise tell a desk what it may not see. A rule, the public side
 * and the undo of a delete are not a person choosing; an import is the
 * person who started it.
 */
async function refuseUnreadableLinks(box: LiveOutbox, event: BeforeWriteEvent, meta: MetaDb, values: Row): Promise<void> {
  const { context, target } = event;
  const can = await askerOf(context, meta);
  if (can === null) return;
  const definition = box.definition;
  const columns = new Set([
    ...Object.values(definition.links ?? {}),
    definition.recipient.via,
    ...(definition.recipient.fallback === undefined ? [] : [definition.recipient.fallback.via]),
  ]);
  for (const column of columns) {
    if (!target.table.columns.has(column) || empty(values[column])) continue;
    const linked = referenced(target.view, target.table.id, column);
    if (linked === undefined) continue;
    if (!(await can(`table:${target.connectionId}:${linked}:read`))) {
      throw new ForbiddenError(`"${column}" links a row you may not read, so a message about it is not yours to make.`, 'TABLE_FORBIDDEN', { column, table: linked });
    }
  }
}

/** Refuse what a person may not do to a message, and fill in what an approval or a skip writes. */
export async function judgeMove(box: LiveOutbox, event: BeforeWriteEvent, deps: Pick<OutboxMovesDeps, 'meta' | 'now'>): Promise<void> {
  const { action, values, record, context, target } = event;
  const cols = box.definition.columns;
  const definition = box.definition;
  // What only Adminium writes: when it sent, who approved, why it skipped or failed, what the effect did.
  const adminiums = [cols.sentAt, cols.relayAcceptedAt, cols.approvedBy, cols.effectAt, cols.effectError, cols.skipReason, cols.error].filter((column): column is string => column !== undefined);
  const overrides = [cols.subjectOverride, cols.bodyOverride].filter((column): column is string => column !== undefined);
  // What a message is, and what it is about.
  const identity = [
    cols.kind,
    ...Object.values(definition.links ?? {}),
    definition.recipient.via,
    ...(definition.recipient.fallback === undefined ? [] : [definition.recipient.fallback.via]),
  ].filter((column) => target.table.columns.has(column));
  const has = (column: string) => Object.prototype.hasOwnProperty.call(values, column);
  const refuse = (column: string, message: string, extra: Record<string, unknown> = {}): never => {
    throw new OutboxMoveRefused(message, { column, ...extra });
  };
  const byAdminium = (column: string) => refuse(column, `"${column}" is written by Adminium, not by hand.`);
  if (action === 'delete') return;

  if (action === 'create') {
    await refuseUnreadableLinks(box, event, deps.meta, values);
    // History — an import, a deleted row put back by its undo — comes back as it was, but never goes by itself.
    if (context.origin === 'import' || context.origin === 'undo') {
      // A file is no proof a relay took a mail. An undo puts back what the row held.
      if (context.origin === 'import' && cols.relayAcceptedAt !== undefined) delete values[cols.relayAcceptedAt];
      historyWaits(box, target, values);
      return;
    }
    const status = values[cols.status];
    if (!empty(status) && status !== 'queued' && status !== 'held') {
      refuse(cols.status, 'A new message starts queued or held: only Adminium marks one sent, failed or skipped.', { to: status });
    }
    for (const column of adminiums) {
      if (!has(column)) continue;
      if (!empty(values[column])) byAdminium(column);
      delete values[column];
    }
    const producer = producerOf(definition, values[cols.kind]);
    let worded: string | undefined;
    for (const column of overrides) {
      if (!has(column)) continue;
      if (empty(values[column])) {
        delete values[column];
        continue;
      }
      // What a producer makes is worded by its template, and reworded only while it waits for approval.
      if (producer !== undefined) refuse(column, 'A message is reworded only while it waits for approval, not when it is made.');
      worded ??= column;
    }
    /*
     * A person's own message, with their own words (a reply to an enquiry).
     * The words are theirs, so the address is not: it goes to the address on
     * file of who the row is about — the person its link names, else the
     * fallback holder (the enquiry) — exactly as a producer's message would
     * be addressed. Refusing every wording on a new row, as this did, left
     * such a message nowhere to get its text: it has no producer to hold it,
     * so it could never be reworded afterwards either.
     */
    if (worded !== undefined) {
      const addressed = await addressFor(
        { db: target.db, view: target.view, outboxId: target.table.id, read: settingReader(deps.meta, target.db, target.view, target.connectionId) },
        definition,
        undefined,
        values,
      );
      const onFile = addressed.address;
      if (onFile === null) {
        refuse(worded, 'A message a person words goes to the address on file of who it is about, and this one is about nobody with an address.');
      } else {
        const typed = values[cols.to];
        if (!empty(typed) && String(typed).trim().toLowerCase() !== onFile.toLowerCase()) {
          refuse(cols.to, 'A message a person words goes to the address on file, never to one typed with it.');
        }
        values[cols.to] = onFile;
        if (cols.language !== undefined && empty(values[cols.language]) && addressed.language !== null) values[cols.language] = addressed.language;
      }
    }
    // A reminder a producer holds waits for a person, whoever makes it.
    if (producer?.hold === true) values[cols.status] = 'held';
    return;
  }

  // An update. The hooks see only a row the caller could read.
  if (record === null) return;
  const from = String(record[cols.status] ?? '');
  // Judged on this status: the UPDATE applies only while the row still holds it (a send meanwhile refuses it).
  event.expect = { ...(event.expect ?? {}), [cols.status]: record[cols.status] ?? null };
  const to = has(cols.status) && !empty(values[cols.status]) ? String(values[cols.status]) : from;
  const moment = (column: string) => ['timestamp', 'timestamptz'].includes(target.table.columns.get(column)?.logicalType ?? '');
  const changed = (column: string | undefined) => column !== undefined && has(column) && !same(values[column], record[column], moment(column));

  // Adminium's own columns: refused when changed, dropped when repeated — never written by a person.
  for (const column of adminiums) {
    if (changed(column)) byAdminium(column);
    delete values[column];
  }
  for (const column of identity) {
    if (changed(column)) refuse(column, `"${column}" says what the message is and what it is about, so it is fixed once the message is made.`);
  }
  if (from === 'sent') {
    const owned = [cols.status, cols.to, cols.language, cols.due, ...overrides];
    const touched = owned.find((column) => changed(column));
    if (touched !== undefined) {
      refuse(touched, 'This message was sent, so it stays as it was sent: it is never queued, re-addressed or re-worded again.', { from, to });
    }
    return;
  }
  const producer = producerOf(definition, record[cols.kind]);
  const held = producer?.hold === true;
  // Rewording: a held message of a producer that holds, which Adminium addresses.
  for (const column of overrides) {
    if (changed(column) && (!held || from !== 'held')) refuse(column, 'Only a message waiting for approval can be reworded, before or as it is approved.', { from, to });
  }
  // A held reminder goes where Adminium addresses it, never where a person types.
  if (held && changed(cols.to)) refuse(cols.to, 'This message goes to the address on file, looked up when it is sent.');
  // Nor does one a person worded: it was addressed when it was made, and its words go nowhere else.
  if (changed(cols.to) && overrides.some((column) => !empty(record[column]))) {
    refuse(cols.to, 'This message carries words a person wrote, so it goes to the address it was made for.');
  }
  if (to !== from && !(PERSON_MOVES[from] ?? []).includes(to)) {
    const message =
      to === 'sent' || to === 'failed'
        ? 'Only Adminium marks a message sent or failed, when it sends it.'
        : `A message that is ${from || 'without a status'} can't be made ${to} by hand.`;
    refuse(cols.status, message, { from, to });
  }
  if (to === from) return;

  if (to === 'skipped') {
    if (cols.skipReason !== undefined) values[cols.skipReason] = 'by-hand';
    return;
  }
  // → queued: an approval (from held) or a second try (from failed). A second
  // try keeps when the first went and why it failed: the sender reads a queued
  // row that says when it went and records no failure as sent already. Whoever
  // sends it on its way may read every row it links, as whoever makes one must.
  await refuseUnreadableLinks(box, event, deps.meta, { ...record, ...values });
  if (cols.skipReason !== undefined && !empty(record[cols.skipReason])) values[cols.skipReason] = null;
  /*
   * A person's own words, on their way out. A row made here was addressed on
   * file when it was made; one that history brought in (an import) was not
   * judged at all, and waits held or failed — so it is judged now, as it is
   * queued: its words go to the address on file of who it is about, or nowhere.
   */
  if (producer === undefined && overrides.some((column) => !empty(record[column]))) {
    const merged: Row = { ...record, ...values };
    const onFile = (
      await addressFor({ db: target.db, view: target.view, outboxId: target.table.id, read: settingReader(deps.meta, target.db, target.view, target.connectionId) }, definition, undefined, merged)
    ).address;
    const typed = merged[cols.to];
    if (onFile === null || (!empty(typed) && String(typed).trim().toLowerCase() !== onFile.toLowerCase())) {
      refuse(cols.to, 'This message carries words a person wrote, so it goes only to the address on file of who it is about.');
    }
    values[cols.to] = onFile;
  }
  // Who sent it on its way: an approval, or a second try. A dated mail a person decided on is not dropped by a switch (`verdictsFor`).
  if (cols.approvedBy !== undefined) values[cols.approvedBy] = context.actor?.label ?? null;
  if (from !== 'held') return;
  const now = deps.now?.() ?? Date.now();
  // Approved before its day, or with no day at all (one that could not be
  // worked out): it goes now. The sender waits for an empty due only while
  // nobody has decided; an approval is that decision.
  if (cols.due !== undefined) {
    const due = slotInstant(has(cols.due) ? values[cols.due] : record[cols.due]);
    if (due === null || due.getTime() > now) values[cols.due] = new Date(now).toISOString();
  }
  // A producer's message is addressed as the person is now, not as they were
  // when it was made; one a person wrote and addressed by hand keeps its address.
  if (producer === undefined) return;
  const merged: Row = { ...record, ...values };
  const addressed = await addressFor(
    { db: target.db, view: target.view, outboxId: target.table.id, read: settingReader(deps.meta, target.db, target.view, target.connectionId) },
    definition,
    producer,
    merged,
  );
  values[cols.to] = addressed.address;
  if (cols.language !== undefined && addressed.language !== null) values[cols.language] = addressed.language;
}

/** The override op each manifest rule is kept as. */
const RULE_OPS: Readonly<Record<string, string>> = {
  copy: 'column.copy',
  default: 'column.default',
  sequence: 'column.sequence',
  format: 'column.format',
  code: 'column.code',
  rollup: 'column.rollup',
  formula: 'column.formula',
  perNight: 'column.perNight',
  stamp: 'column.stamp',
  options: 'column.options',
  validation: 'column.validation',
  required: 'column.required',
  requiredWhen: 'column.requiredWhen',
  notAfter: 'column.bounds',
  notBefore: 'column.bounds',
  changes: 'column.changes',
};

/**
 * The columns the installed outboxes of a connection write — keyed
 * `table\u0000column` — with the rule ops none of them takes: the ones that
 * would decide the value Adminium writes, or refuse it (`OUTBOX_WRITTEN`,
 * which the manifest check holds an app to). A Studio save is held to the same.
 */
export async function outboxWrittenColumns(meta: MetaDb, connectionId: string): Promise<Map<string, { name: string; ops: Set<string> }>> {
  const out = new Map<string, { name: string; ops: Set<string> }>();
  for (const row of await appOutboxesRepo(meta).list()) {
    if (row.connectionId !== connectionId) continue;
    let definition: { table?: unknown; columns?: Record<string, unknown> };
    try {
      definition = JSON.parse(row.definition) as typeof definition;
    } catch {
      continue;
    }
    if (typeof definition.table !== 'string') continue;
    for (const [name, rules] of Object.entries(OUTBOX_WRITTEN)) {
      const column = definition.columns?.[name];
      if (typeof column !== 'string') continue;
      out.set(`${definition.table}\u0000${column}`, { name, ops: new Set(rules.map((rule) => RULE_OPS[rule]!).filter((op) => op !== undefined)) });
    }
  }
  return out;
}
