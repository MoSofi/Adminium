// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHERE A NEW TICKET GOES: the desk's routing rules, and the "next person"
 * of a team. Facts in, a decision out; the door reads the rows and writes
 * what this decides, inside the write that opens the ticket.
 *
 * ── RULES ─────────────────────────────────────────────────────────────────
 * A rule says WHEN (every condition of its `when_match` holds) and THEN (a
 * team, a person or the team's next person, a priority, a tag). Every active
 * rule runs, in `position` order, and each is asked of the ticket as the rules
 * before it left it: a later value replaces an earlier one, and tags add up.
 * So "Spread new tickets fairly", last, finds the team the rules above chose
 * and an assignee none of them set.
 *
 * A condition names a field and an operator:
 *
 *   inbox, topic, team, assignee   the row's key, as text
 *   priority, source               the word
 *   subject                        the words of the subject (contains: any case)
 *   sender, domain                 the sender's address, or the part after @
 *   any other name                 that column of the ticket (`serial`), or its
 *                                  link (`product` reads `product_id`)
 *
 *   is, is_not, in, not_in, contains, empty, present
 *
 * A rule this file cannot read (an unknown operator, a value of the wrong
 * shape) never runs: it is skipped and said, rather than half-applied.
 *
 * ── THE NEXT PERSON ───────────────────────────────────────────────────────
 * Of a team's active people: the one with the fewest open tickets, then the
 * one whose last ticket came longest ago (never is longest), then the team's
 * own order. The door asks it holding the team's name, so two tickets
 * arriving together are given to two people, not both to one.
 *
 * Pure: no I/O, no import.
 */

export const DESK_RULE_OPS = ['is', 'is_not', 'in', 'not_in', 'contains', 'empty', 'present'] as const;
export type DeskRuleOp = (typeof DESK_RULE_OPS)[number];

/** At most this many conditions in one rule, and values in one list. */
export const DESK_RULE_CONDITIONS_MAX = 12;
export const DESK_RULE_VALUES_MAX = 50;

export interface DeskRuleCondition {
  field: string;
  op: DeskRuleOp;
  /** One value (`is`, `is_not`, `contains`), a list (`in`, `not_in`), none (`empty`, `present`). */
  value: string | readonly string[] | null;
}

export interface DeskRuleThen {
  team: string | null;
  assignee: string | null;
  /** Give it to the next person of the ticket's team, as the rules leave the team. */
  spread: boolean;
  priority: string | null;
  tag: string | null;
}

export interface DeskRule {
  id: string;
  position: number;
  when: readonly DeskRuleCondition[];
  then: DeskRuleThen;
}

/** What a rule is asked of: the ticket as it is being opened. */
export interface DeskRouteFacts {
  inbox: string | null;
  topic: string | null;
  team: string | null;
  assignee: string | null;
  priority: string | null;
  source: string | null;
  subject: string | null;
  /** The sender's address, plain and lower case. */
  from: string | null;
  /** The ticket's other columns, by name, as the door was handed them. */
  columns: Readonly<Record<string, unknown>>;
}

export interface DeskRouted {
  team: string | null;
  /** A person named by a rule, or null. */
  assignee: string | null;
  /** The team's next person is to be picked: no rule named one after the last rule that asked for it. */
  spread: boolean;
  priority: string | null;
  /** Tags to add, each once, in the order the rules gave them. */
  tags: string[];
  /** The rules that ran, in order. */
  matched: string[];
  /** The rules that could not be read, and were skipped. */
  skipped: string[];
}

const text = (value: unknown): string | null => {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') return value === '' ? null : value;
  if (typeof value === 'number' || typeof value === 'bigint' || typeof value === 'boolean') return String(value);
  return null;
};
const flagOn = (value: unknown): boolean => value === true || value === 1 || value === '1' || value === 'true' || value === 't';
const whole = (value: unknown): number => {
  const number = typeof value === 'number' ? value : typeof value === 'string' || typeof value === 'bigint' ? Number(value) : NaN;
  return Number.isFinite(number) ? Math.trunc(number) : 0;
};

function conditionOf(value: unknown): DeskRuleCondition | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const doc = value as Readonly<Record<string, unknown>>;
  const field = doc['field'];
  const op = doc['op'];
  if (typeof field !== 'string' || !/^[a-z][a-z0-9_]{0,62}$/.test(field)) return null;
  if (typeof op !== 'string' || !(DESK_RULE_OPS as readonly string[]).includes(op)) return null;
  const said = doc['value'];
  switch (op as DeskRuleOp) {
    case 'empty':
    case 'present':
      return { field, op: op as DeskRuleOp, value: null };
    case 'in':
    case 'not_in': {
      if (!Array.isArray(said) || said.length === 0 || said.length > DESK_RULE_VALUES_MAX) return null;
      const values = said.map(text);
      return values.every((one): one is string => one !== null) ? { field, op: op as DeskRuleOp, value: values } : null;
    }
    default: {
      const one = text(said);
      return one === null ? null : { field, op: op as DeskRuleOp, value: one };
    }
  }
}

/** A rule's row as a rule; null when its conditions cannot be read, so it never runs. A rule with no conditions matches every ticket. */
export function readRule(row: Readonly<Record<string, unknown>>): DeskRule | null {
  let when: unknown = row['when_match'];
  if (typeof when === 'string') {
    try {
      when = JSON.parse(when);
    } catch {
      return null;
    }
  }
  if (when === null || when === undefined) when = [];
  if (!Array.isArray(when) || when.length > DESK_RULE_CONDITIONS_MAX) return null;
  const conditions = when.map(conditionOf);
  if (!conditions.every((one): one is DeskRuleCondition => one !== null)) return null;
  return {
    id: String(row['id']),
    position: whole(row['position']),
    when: conditions,
    then: {
      team: text(row['then_team_id']),
      assignee: text(row['then_assignee_id']),
      spread: flagOn(row['then_spread']),
      priority: text(row['then_priority']),
      tag: text(row['then_tag_id']),
    },
  };
}

const lower = (value: string): string => value.toLowerCase();
const domainOf = (address: string | null): string | null => {
  if (address === null) return null;
  const at = address.lastIndexOf('@');
  return at < 0 ? null : lower(address.slice(at + 1));
};

/** The value a condition's field names, on the ticket as the rules have left it. */
function fieldOf(facts: DeskRouteFacts, field: string): string | null {
  switch (field) {
    case 'inbox':
    case 'topic':
    case 'team':
    case 'assignee':
    case 'priority':
    case 'source':
    case 'subject':
      return facts[field];
    case 'sender':
      return facts.from;
    case 'domain':
      return domainOf(facts.from);
    default:
      return text(field in facts.columns ? facts.columns[field] : facts.columns[`${field}_id`]);
  }
}

/** Words compare in any case: an address, a domain, a priority someone typed. Keys compare as written. */
const caseless = (field: string): boolean => field === 'sender' || field === 'domain' || field === 'subject' || field === 'priority' || field === 'source';

export function conditionHolds(facts: DeskRouteFacts, condition: DeskRuleCondition): boolean {
  const found = fieldOf(facts, condition.field);
  const same = (a: string, b: string): boolean => (caseless(condition.field) ? lower(a) === lower(b) : a === b);
  switch (condition.op) {
    case 'empty':
      return found === null || found.trim() === '';
    case 'present':
      return found !== null && found.trim() !== '';
    case 'is':
      return found !== null && same(found, condition.value as string);
    case 'is_not':
      return found === null || !same(found, condition.value as string);
    case 'in':
      return found !== null && (condition.value as readonly string[]).some((one) => same(found, one));
    case 'not_in':
      return found === null || !(condition.value as readonly string[]).some((one) => same(found, one));
    case 'contains':
      return found !== null && lower(found).includes(lower(condition.value as string));
  }
}

/**
 * Every active rule in order, each asked of the ticket as the ones before left
 * it. `rules` are the rows as read; a row that is off, or cannot be read, does
 * not run.
 */
export function routeTicket(rows: readonly Readonly<Record<string, unknown>>[], start: DeskRouteFacts): DeskRouted {
  const read = rows.filter((row) => row['active'] === undefined || row['active'] === null || flagOn(row['active'])).map((row) => ({ row, rule: readRule(row) }));
  const skipped = read.filter((one) => one.rule === null).map((one) => String(one.row['id']));
  const rules = read
    .map((one) => one.rule)
    .filter((rule): rule is DeskRule => rule !== null)
    .sort((a, b) => a.position - b.position || a.id.localeCompare(b.id, 'en', { numeric: true }));
  const facts: DeskRouteFacts = { ...start };
  const tags: string[] = [];
  const matched: string[] = [];
  let spread = false;
  for (const rule of rules) {
    if (!rule.when.every((condition) => conditionHolds(facts, condition))) continue;
    matched.push(rule.id);
    const { then } = rule;
    if (then.team !== null) facts.team = then.team;
    if (then.priority !== null) facts.priority = then.priority;
    if (then.tag !== null && !tags.includes(then.tag)) tags.push(then.tag);
    if (then.assignee !== null) {
      facts.assignee = then.assignee;
      spread = false;
    } else if (then.spread && facts.assignee === null) {
      spread = true;
    }
  }
  return { team: facts.team, assignee: facts.assignee, spread: spread && facts.assignee === null, priority: facts.priority, tags, matched, skipped };
}

/** One of a team's people, as the pick weighs them. */
export interface DeskPickCandidate {
  agent: string;
  /** Tickets of theirs still being worked. */
  open: number;
  /** When their newest ticket was given to them; null when never. */
  lastAssignedAt: number | null;
  /** The team's own order: its member rows, or the people's names. */
  order: number;
}

/** The team's next person: the fewest open tickets, then the longest since their last, then the team's order. Null for nobody. */
export function pickNextPerson(candidates: readonly DeskPickCandidate[]): string | null {
  const sorted = [...candidates].sort(
    (a, b) =>
      a.open - b.open ||
      (a.lastAssignedAt ?? Number.NEGATIVE_INFINITY) - (b.lastAssignedAt ?? Number.NEGATIVE_INFINITY) ||
      a.order - b.order ||
      a.agent.localeCompare(b.agent, 'en', { numeric: true }),
  );
  return sorted[0]?.agent ?? null;
}

// ── a customer's message on a ticket ────────────────────────────────────────

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * What a customer's message does to the state of the ticket it joins. Waiting
 * and Solved come back to Open: the customer is waiting again. On hold stays
 * on hold (they are waiting on us already), and New and Open stay as they are.
 * A reply to a request solved longer ago than the reopen window, by the time
 * the mail was received (not processed: a server asleep must not decide it),
 * opens a follow-up instead.
 */
export function customerMessageMove(input: { state: string; solvedAt: number | null; receivedAt: number; reopenDays: number }): 'open' | 'follow-up' | null {
  if (input.state === 'waiting') return 'open';
  if (input.state === 'closed') return 'follow-up';
  if (input.state !== 'solved') return null;
  if (input.solvedAt !== null && input.receivedAt > input.solvedAt + Math.max(0, input.reopenDays) * DAY_MS) return 'follow-up';
  return 'open';
}
