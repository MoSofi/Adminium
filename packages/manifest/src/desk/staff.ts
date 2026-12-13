// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHAT A PERSON AT THE DESK MAY DO, decided without the database: where a
 * reply leaves its ticket, what a saved reply says and does, and what one of
 * its placeholders is filled with.
 *
 * A reply moves its ticket in two steps. Out of New (or back to Open, when
 * that is what was asked) at once, because a person is working it. Into
 * Waiting, On hold or Solved only once the mail has gone, because a mail that
 * never left must not pause a clock or tell the queue the customer has an
 * answer. A customer's message that arrives before the mail goes wins: the
 * ticket stays where that message put it.
 *
 * Pure: no I/O.
 */

/*
 * The desk's states, moves and priorities, as `desk-shape.ts` fixes them:
 * this core imports none but its own files, so an app can copy it flat. A test
 * holds the two equal.
 */
const DESK_STATES = ['new', 'open', 'waiting', 'on_hold', 'solved', 'closed'] as const;
type DeskState = (typeof DESK_STATES)[number];
const DESK_MOVES: Readonly<Record<DeskState, readonly DeskState[]>> = {
  new: ['open', 'waiting', 'on_hold', 'solved', 'closed'],
  open: ['waiting', 'on_hold', 'solved'],
  waiting: ['open', 'on_hold', 'solved'],
  on_hold: ['open', 'waiting', 'solved'],
  solved: ['open', 'closed'],
  closed: [],
};
/** The states a person sets by hand. */
export const DESK_HAND_STATES: readonly DeskState[] = ['open', 'waiting', 'on_hold', 'solved'];
/** The priorities a ticket may have. */
export const DESK_PRIORITIES = ['urgent', 'high', 'normal', 'low'] as const;
/** The staff core's own copy of the moves, for the test that holds it to the shape's. */
export const STAFF_MOVES = DESK_MOVES;

const isState = (value: unknown): value is DeskState => typeof value === 'string' && (DESK_STATES as readonly string[]).includes(value);

/** A state a person may set by hand. */
export const isHandState = (value: unknown): value is DeskState => isState(value) && DESK_HAND_STATES.includes(value);

/** The states a reply may leave its ticket in once its mail has gone. */
export const DESK_LATER_STATES: readonly DeskState[] = ['waiting', 'on_hold', 'solved'];

export interface DeskReplyMoves {
  /** The move made with the reply itself, or null. */
  now: DeskState | null;
  /** The state kept on the reply and taken once its mail has gone, or null. */
  later: DeskState | null;
}

/**
 * Where a reply leaves a ticket in `state`, asked to go to `then` (null: as
 * it is). New becomes Open at once, since a person answered it; Waiting, On
 * hold and Solved wait for the mail.
 */
export function replyMoves(state: string, then: DeskState | null): DeskReplyMoves {
  const from = isState(state) ? state : null;
  const can = (to: DeskState): boolean => from !== null && from !== to && DESK_MOVES[from].includes(to);
  const later = then !== null && DESK_LATER_STATES.includes(then) ? then : null;
  if (then === 'open' && can('open')) return { now: 'open', later: null };
  return { now: from === 'new' && can('open') ? 'open' : null, later };
}

/**
 * The move a reply's kept state makes once its mail has gone: none when a
 * customer has written since (their message decided where the ticket is), or
 * when the desk does not make that move from where the ticket now stands.
 */
export function laterMove(input: { state: string; later: string | null; customerSince: boolean }): DeskState | null {
  if (input.customerSince || !isState(input.later) || !DESK_LATER_STATES.includes(input.later)) return null;
  if (!isState(input.state) || input.state === input.later) return null;
  return DESK_MOVES[input.state].includes(input.later) ? input.later : null;
}

// ── saved replies ───────────────────────────────────────────────────────────

/** The placeholders a saved reply may hold, filled by the server from the ticket it is used on. */
export const DESK_PLACEHOLDERS = ['customer.name', 'customer.first_name', 'ticket.code', 'ticket.subject', 'agent.name', 'business'] as const;
export type DeskPlaceholder = (typeof DESK_PLACEHOLDERS)[number];

const PLACEHOLDER = /\{\{\s*([a-z_]+(?:\.[a-z_]+)?)\s*\}\}/g;

export interface DeskFilled {
  /** The words with every placeholder that has a value filled in; one with none is left as it is written. */
  text: string;
  /** Known placeholders with nothing to fill them with on this ticket. */
  missing: DeskPlaceholder[];
  /** Words in braces that are no placeholder of the desk's. */
  unknown: string[];
}

const isPlaceholder = (name: string): name is DeskPlaceholder => (DESK_PLACEHOLDERS as readonly string[]).includes(name);

/** A saved reply's words filled from one ticket. Never a word of anything but the values given. */
export function fillPlaceholders(body: string, values: Readonly<Partial<Record<DeskPlaceholder, string | null>>>): DeskFilled {
  const missing = new Set<DeskPlaceholder>();
  const unknown = new Set<string>();
  const given = (name: DeskPlaceholder): string | null => {
    const value = values[name] ?? (name === 'customer.first_name' ? firstNameOf(values['customer.name'] ?? null) : null);
    return value === null || value.trim() === '' ? null : value.trim();
  };
  const text = body.replace(PLACEHOLDER, (whole, name: string) => {
    if (!isPlaceholder(name)) {
      unknown.add(name);
      return whole;
    }
    const value = given(name);
    if (value === null) {
      missing.add(name);
      return whole;
    }
    return value;
  });
  return { text, missing: [...missing], unknown: [...unknown] };
}

/** The placeholders of the desk still written in a text: a reply that holds one was never filled. */
export function unfilledPlaceholders(text: string): DeskPlaceholder[] {
  const out = new Set<DeskPlaceholder>();
  for (const match of text.matchAll(PLACEHOLDER)) if (isPlaceholder(match[1]!)) out.add(match[1]! as DeskPlaceholder);
  return [...out];
}

/** The first word of a name: how a reply greets a person. */
export function firstNameOf(name: string | null): string | null {
  const first = name?.trim().split(/\s+/)[0] ?? '';
  return first === '' ? null : first;
}

/** What a saved reply does beside its words. */
export interface DeskMacroActions {
  state: DeskState | null;
  priority: (typeof DESK_PRIORITIES)[number] | null;
  assignee: string | null;
  team: string | null;
  tag: string | null;
  /** What it asks that the desk does not take (a state no person sets, a priority it does not know). */
  skipped: ('state' | 'priority')[];
}

const keyOf = (value: unknown): string | null => (value === null || value === undefined || value === '' ? null : String(value));

/** A saved reply's actions, from its row. */
export function macroActions(row: Readonly<Record<string, unknown>>): DeskMacroActions {
  const skipped: DeskMacroActions['skipped'] = [];
  const state = keyOf(row['set_state']);
  const priority = keyOf(row['set_priority']);
  if (state !== null && !isHandState(state)) skipped.push('state');
  const known = priority !== null && (DESK_PRIORITIES as readonly string[]).includes(priority);
  if (priority !== null && !known) skipped.push('priority');
  return {
    state: state !== null && isHandState(state) ? state : null,
    priority: known ? (priority as DeskMacroActions['priority']) : null,
    assignee: keyOf(row['set_assignee_id']),
    team: keyOf(row['set_team_id']),
    tag: keyOf(row['add_tag_id']),
    skipped,
  };
}

const flagOn = (value: unknown): boolean => value === true || value === 1 || value === '1' || value === 'true' || value === 't';

/** Whether this person may use a saved reply: an active one shared with everyone, or their own. */
export function macroUsable(row: Readonly<Record<string, unknown>>, userId: string): boolean {
  if (row['active'] !== undefined && row['active'] !== null && !flagOn(row['active'])) return false;
  if (row['scope'] === 'personal') return keyOf(row['owner_user_id']) === userId;
  return row['scope'] === 'shared' || row['scope'] === undefined || row['scope'] === null;
}
