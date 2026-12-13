// SPDX-License-Identifier: AGPL-3.0-only
/**
 * SAVED REPLIES AND BULK ACTIONS, built from the staff verbs.
 *
 * A saved reply is a row of the desk's macros table: its words, with the
 * placeholders the server fills from the ticket it is used on, and what it
 * does (a team, a person, a priority, a tag, a state). A person sees the
 * shared ones and their own. Used on a ticket it runs as the verbs run, one
 * after the other, each under the ticket's name: its team, its person, its
 * priority, its tag, then its reply (which takes its state once the mail has
 * gone) or, with no reply, its state. The person may name the reply's state
 * themselves (`then`, null for none): the composer's "send and set" is theirs
 * to choose, and the saved reply's state only its first suggestion. A step the person may not take, or the
 * desk does not make, is reported and the others still run.
 *
 * A bulk action runs one ticket at a time, each in its own transaction, and
 * says of each whether it was done, refused (and why) or not run: a run stops
 * starting tickets once its time is up, and says which were left.
 */
import { deskCore, type DeskState } from '@adminium/manifest';

import type { ResolvedTable } from '../crud/identifiers.js';
import { maskRow, type Row } from '../crud/mask.js';
import { AppError, NotFoundError } from '../errors.js';
import { deskDoorRows, textOf, type DeskDoorPlace } from './door-rows.js';
import type { DeskSpam } from './spam.js';
import type { DeskActor, DeskDone, DeskPlace, DeskReplied, DeskStaff, DeskStaffChange } from './staff.js';

/** The most tickets one bulk action names. */
export const DESK_BULK_MAX = 100;
/** How long one bulk action starts tickets for. */
export const DESK_BULK_BUDGET_MS = 20_000;

export interface DeskMacroLine {
  id: string;
  name: string;
  scope: 'shared' | 'personal';
  body: string;
  actions: deskCore.DeskMacroActions;
}

export type DeskBulkAction =
  | { kind: 'state'; state: string }
  | { kind: 'priority'; priority: string }
  | { kind: 'assign'; assignee: string | null }
  | { kind: 'team'; team: string | null }
  | { kind: 'tags'; add: readonly string[]; remove: readonly string[] }
  | { kind: 'macro'; macro: string }
  /** Marked as spam: out of the queue, under held mail. */
  | { kind: 'spam' }
  /** Let back in ("Not spam"), the release right's; `always` lets each sender always through. */
  | { kind: 'not_spam'; always: boolean };

export interface DeskBulkLine {
  ticket: string;
  outcome: 'done' | 'refused' | 'not_run';
  code?: string | undefined;
}

export interface DeskMacroStep {
  step: 'team' | 'assign' | 'priority' | 'tags' | 'state' | 'reply';
  outcome: 'done' | 'refused' | 'skipped';
  code?: string | undefined;
}

const placeOf = (target: DeskPlace): DeskDoorPlace => ({ connectionId: target.connectionId, view: target.view, tickets: target.tickets, rule: target.rule, db: target.db, dialect: target.dialect });
const codeOf = (error: unknown): string => (error instanceof AppError ? error.code : 'FAILED');

export function createDeskMacros(staff: DeskStaff, now: () => number = Date.now, spam: (() => Pick<DeskSpam, 'mark' | 'unmark'> | null) | null = null) {
  function lineOf(row: Row): DeskMacroLine {
    return { id: String(row['id']), name: textOf(row['name']) ?? '', scope: row['scope'] === 'personal' ? 'personal' : 'shared', body: textOf(row['body']) ?? '', actions: deskCore.macroActions(row) };
  }

  async function list(target: DeskPlace, userId: string): Promise<DeskMacroLine[]> {
    const rows = await deskDoorRows(placeOf(target)).where('macros', {}, 500);
    return rows.filter((row) => deskCore.macroUsable(row, userId)).map(lineOf).sort((a, b) => a.name.localeCompare(b.name));
  }

  async function usable(target: DeskPlace, userId: string, macroId: string): Promise<Row> {
    const row = await deskDoorRows(placeOf(target)).byId('macros', macroId);
    if (row === null || !deskCore.macroUsable(row, userId)) throw new NotFoundError('That saved reply is not there.');
    return row;
  }

  /**
   * A saved reply's words as they would go on this ticket, and what it would
   * do. Filled from the ticket as the person reads it (`shown`: the table as
   * their role shows it, and whether they see its personal columns): a
   * column hidden or masked to them fills nothing, and is named missing.
   */
  async function preview(target: DeskPlace, actor: DeskActor, ticketId: string, macroId: string, shown: { table: ResolvedTable; unmasked: boolean }): Promise<deskCore.DeskFilled & { actions: deskCore.DeskMacroActions }> {
    const row = await usable(target, actor.userId, macroId);
    const ticket = await deskDoorRows(placeOf(target)).byId('tickets', ticketId);
    if (ticket === null) throw new NotFoundError('Ticket not found.');
    const read = maskRow(ticket, shown.table, shown.unmasked);
    const filled = deskCore.fillPlaceholders(textOf(row['body']) ?? '', await staff.placeholders(target, read, await staff.agentOf(target, actor.userId)));
    return { ...filled, actions: deskCore.macroActions(row) };
  }

  /** A saved reply used on a ticket: its actions, then its reply when one is asked for (see the header). */
  async function apply(
    target: DeskPlace,
    actor: DeskActor,
    ticketId: string,
    macroId: string,
    reply: { version: number; retryKey: string | null; body?: string | undefined; files?: readonly string[] | undefined; then?: DeskState | null | undefined } | null,
    at: number,
  ): Promise<DeskDone<{ steps: DeskMacroStep[]; reply: DeskReplied | null }>> {
    const row = await usable(target, actor.userId, macroId);
    const actions = deskCore.macroActions(row);
    const steps: DeskMacroStep[] = actions.skipped.map((step) => ({ step, outcome: 'skipped' as const }));
    const changes: DeskStaffChange[] = [];
    const afters: (() => Promise<unknown>)[] = [];
    const run = async <T>(step: DeskMacroStep['step'], verb: () => Promise<DeskDone<T>>): Promise<T | null> => {
      try {
        const done = await verb();
        changes.push(...done.changes);
        if (done.after !== null) afters.push(done.after);
        steps.push({ step, outcome: 'done' });
        return done.result;
      } catch (error) {
        if (!(error instanceof AppError) || error.statusCode >= 500) throw error;
        steps.push({ step, outcome: 'refused', code: error.code });
        return null;
      }
    };
    if (actions.team !== null) await run('team', () => staff.team(target, actor, ticketId, actions.team, at));
    if (actions.assignee !== null) await run('assign', () => staff.assign(target, actor, ticketId, actions.assignee, at));
    if (actions.priority !== null) await run('priority', () => staff.priority(target, actor, ticketId, actions.priority!, at));
    if (actions.tag !== null) await run('tags', () => staff.tags(target, actor, ticketId, { add: [actions.tag!], remove: [] }, at));
    let replied: DeskReplied | null = null;
    if (reply !== null) {
      // The words as the person left them after the preview, else the saved reply's own.
      const body = reply.body ?? textOf(row['body']) ?? '';
      // A reply is the one step whose refusal is the answer: its draft is kept for the person to send again.
      // The state the person chose for this reply, when they chose one; else the saved reply's.
      const then = reply.then !== undefined ? reply.then : actions.state;
      const done = await staff.reply(target, actor, ticketId, { body, version: reply.version, then, retryKey: reply.retryKey, files: reply.files ?? [] }, at);
      changes.push(...done.changes);
      replied = done.result;
      steps.push({ step: 'reply', outcome: 'done' });
      if (done.after !== null) {
        const after = done.after;
        afters.push(async () => (replied = await after()));
      }
    } else if (actions.state !== null) {
      await run('state', () => staff.state(target, actor, ticketId, actions.state!, at));
    }
    const result = { steps, reply: replied };
    return {
      result,
      changes,
      after:
        afters.length === 0
          ? null
          : async () => {
              for (const after of afters) await after();
              return { steps, reply: replied };
            },
    };
  }

  /**
   * One action on many tickets (see the header). `reaches` says whether the
   * person may work a ticket at all: true, or the code it is refused with;
   * `announce` is told each ticket's change as it commits.
   */
  async function bulk(
    target: DeskPlace,
    actor: DeskActor,
    tickets: readonly string[],
    action: DeskBulkAction,
    reaches: (ticketId: string) => Promise<true | string>,
    announce: (done: DeskDone<unknown>) => Promise<void>,
  ): Promise<DeskBulkLine[]> {
    const started = now();
    const out: DeskBulkLine[] = [];
    for (const ticket of [...new Set(tickets)].slice(0, DESK_BULK_MAX)) {
      if (now() - started > DESK_BULK_BUDGET_MS) {
        out.push({ ticket, outcome: 'not_run' });
        continue;
      }
      const at = now();
      try {
        const reached = await reaches(ticket);
        if (reached !== true) {
          out.push({ ticket, outcome: 'refused', code: reached });
          continue;
        }
        const done: DeskDone<unknown> =
          action.kind === 'state'
            ? await staff.state(target, actor, ticket, action.state, at)
            : action.kind === 'priority'
              ? await staff.priority(target, actor, ticket, action.priority, at)
              : action.kind === 'assign'
                ? await staff.assign(target, actor, ticket, action.assignee, at)
                : action.kind === 'team'
                  ? await staff.team(target, actor, ticket, action.team, at)
                  : action.kind === 'tags'
                    ? await staff.tags(target, actor, ticket, { add: action.add, remove: action.remove }, at)
                    : action.kind === 'spam' || action.kind === 'not_spam'
                      ? await spamStep(target, actor, ticket, action, at)
                      : await apply(target, actor, ticket, action.macro, null, at);
        await announce(done);
        const refused = action.kind === 'macro' ? ((done.result as { steps: DeskMacroStep[] }).steps.find((step) => step.outcome === 'refused') ?? null) : null;
        out.push(refused === null ? { ticket, outcome: 'done' } : { ticket, outcome: 'refused', code: refused.code });
      } catch (error) {
        if (!(error instanceof AppError) || error.statusCode >= 500) throw error;
        out.push({ ticket, outcome: 'refused', code: codeOf(error) });
      }
    }
    return out;
  }

  /** One ticket marked as spam, or let back in. */
  async function spamStep(target: DeskPlace, actor: DeskActor, ticket: string, action: Extract<DeskBulkAction, { kind: 'spam' | 'not_spam' }>, at: number): Promise<DeskDone<unknown>> {
    const verbs = spam?.() ?? null;
    if (verbs === null) throw new NotFoundError('Spam is not joined on this server.');
    return action.kind === 'spam' ? verbs.mark(target, actor, ticket, at) : verbs.unmark(target, actor, ticket, { always: action.always }, at);
  }

  return { list, preview, apply, bulk };
}

export type DeskMacros = ReturnType<typeof createDeskMacros>;
