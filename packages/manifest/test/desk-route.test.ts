// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Where a new ticket goes: the routing rules, run in order on the ticket as
 * the rules before left it, and the team's next person.
 */
import { describe, expect, it } from 'vitest';

import { DESK_HOLD_REASONS, conditionHolds, customerMessageMove, pickNextPerson, readRule, routeTicket, type DeskRouteFacts } from '../src/desk/index.js';
import { DESK_WORDS } from '../src/desk-shape.js';

const facts = (over: Partial<DeskRouteFacts> = {}): DeskRouteFacts => ({ inbox: null, topic: null, team: null, assignee: null, priority: 'normal', source: 'email', subject: null, from: null, columns: {}, ...over });

/** The sample's six rules, with keys in place of its labels: inbox 1 is Returns, team 1 Care, team 2 Technical, tag 9 Repeat. */
const HEARTH_RULES = [
  { id: 1, position: 1, active: true, when_match: [{ field: 'topic', op: 'is', value: 'device' }, { field: 'subject', op: 'contains', value: 'heating' }], then_team_id: 2, then_priority: 'urgent' },
  { id: 2, position: 2, active: true, when_match: [{ field: 'topic', op: 'in', value: ['setup', 'connectivity', 'device'] }], then_team_id: 2 },
  { id: 3, position: 3, active: 1, when_match: '[{"field":"inbox","op":"is","value":"1"}]', then_team_id: 1 },
  { id: 4, position: 4, active: true, when_match: [{ field: 'topic', op: 'is', value: 'privacy' }], then_team_id: 1, then_priority: 'high' },
  { id: 5, position: 5, active: true, when_match: [{ field: 'assignee', op: 'empty' }], then_spread: true },
  { id: 6, position: 6, active: false, when_match: [{ field: 'topic', op: 'is', value: 'warranty' }, { field: 'serial', op: 'present' }], then_tag_id: 9 },
];

describe('the routing rules', () => {
  it('runs every matching rule in order: a later value replaces an earlier one, and the last spreads within the team they chose', () => {
    const routed = routeTicket(HEARTH_RULES, facts({ topic: 'device', subject: 'No HEATING since Tuesday' }));
    expect(routed).toEqual({ team: '2', assignee: null, spread: true, priority: 'urgent', tags: [], matched: ['1', '2', '5'], skipped: [] });
  });

  it('reads an inbox as its key and a rule stored as JSON text, and never runs one that is off', () => {
    expect(routeTicket(HEARTH_RULES, facts({ inbox: '1', topic: 'warranty', columns: { serial: 'HT-22' } }))).toMatchObject({ team: '1', tags: [], matched: ['3', '5'] });
    expect(routeTicket(HEARTH_RULES.map((rule) => ({ ...rule, active: true })), facts({ topic: 'warranty', columns: { serial: 'HT-22' } })).tags).toEqual(['9']);
  });

  it('a person named by a later rule ends the spread, and spreading never replaces a person already named', () => {
    const named = [...HEARTH_RULES, { id: 7, position: 7, active: true, when_match: [], then_assignee_id: 42 }];
    expect(routeTicket(named, facts({ topic: 'setup' }))).toMatchObject({ team: '2', assignee: '42', spread: false });
    expect(routeTicket(HEARTH_RULES, facts({ assignee: '7' }))).toMatchObject({ assignee: '7', spread: false, matched: [] });
  });

  it('skips a rule it cannot read, and says so, rather than half-applying it', () => {
    const rows = [
      { id: 1, position: 1, when_match: [{ field: 'topic', op: 'like', value: 'x' }], then_team_id: 5 },
      { id: 2, position: 2, when_match: '{not json', then_team_id: 5 },
      { id: 3, position: 3, when_match: [{ field: 'topic', op: 'in', value: 'not a list' }], then_team_id: 5 },
      { id: 4, position: 4, when_match: [{ field: 'Topic; drop', op: 'is', value: 'x' }], then_team_id: 5 },
    ];
    expect(routeTicket(rows, facts({ topic: 'x' }))).toMatchObject({ team: null, matched: [], skipped: ['1', '2', '3', '4'] });
    expect(readRule({ id: 9, position: 1, when_match: null })).toMatchObject({ when: [] });
  });

  it('orders rules by position, then by key', () => {
    const rows = [
      { id: 10, position: 2, when_match: [], then_team_id: 'b' },
      { id: 9, position: 2, when_match: [], then_team_id: 'a' },
      { id: 11, position: 1, when_match: [], then_team_id: 'c' },
    ];
    expect(routeTicket(rows, facts())).toMatchObject({ team: 'b', matched: ['11', '9', '10'] });
  });

  it('reads the sender and their domain in any case, a subject by its words, and a column by its name or its link', () => {
    const at = facts({ from: 'jo@Example.COM', subject: 'Order 4411 never came', columns: { product_id: 3, serial: '' } });
    expect(conditionHolds(at, { field: 'domain', op: 'is', value: 'example.com' })).toBe(true);
    expect(conditionHolds(at, { field: 'sender', op: 'in', value: ['JO@example.com'] })).toBe(true);
    expect(conditionHolds(at, { field: 'subject', op: 'contains', value: 'NEVER' })).toBe(true);
    expect(conditionHolds(at, { field: 'product', op: 'is', value: '3' })).toBe(true);
    expect(conditionHolds(at, { field: 'serial', op: 'empty', value: null })).toBe(true);
    expect(conditionHolds(at, { field: 'topic', op: 'is_not', value: 'x' })).toBe(true);
    expect(conditionHolds(at, { field: 'topic', op: 'not_in', value: ['x'] })).toBe(true);
    // Keys compare as written: a key is not a word.
    expect(conditionHolds(facts({ inbox: 'Ab' }), { field: 'inbox', op: 'is', value: 'ab' })).toBe(false);
  });
});

describe("the team's next person", () => {
  it('the fewest open tickets, then the longest since their last, never first, then the team order', () => {
    expect(pickNextPerson([{ agent: 'a', open: 3, lastAssignedAt: 1, order: 0 }, { agent: 'b', open: 2, lastAssignedAt: 9, order: 1 }])).toBe('b');
    expect(pickNextPerson([{ agent: 'a', open: 2, lastAssignedAt: 9, order: 0 }, { agent: 'b', open: 2, lastAssignedAt: 5, order: 1 }])).toBe('b');
    expect(pickNextPerson([{ agent: 'a', open: 2, lastAssignedAt: 5, order: 0 }, { agent: 'b', open: 2, lastAssignedAt: null, order: 1 }])).toBe('b');
    expect(pickNextPerson([{ agent: 'b', open: 0, lastAssignedAt: null, order: 1 }, { agent: 'a', open: 0, lastAssignedAt: null, order: 0 }])).toBe('a');
    expect(pickNextPerson([])).toBeNull();
  });
});

describe("a customer's message", () => {
  const DAY = 86_400_000;
  it('brings Waiting and Solved back to Open, leaves On hold, New and Open alone', () => {
    expect(customerMessageMove({ state: 'waiting', solvedAt: null, receivedAt: 0, reopenDays: 7 })).toBe('open');
    expect(customerMessageMove({ state: 'solved', solvedAt: 0, receivedAt: 6 * DAY, reopenDays: 7 })).toBe('open');
    for (const state of ['on_hold', 'new', 'open']) expect(customerMessageMove({ state, solvedAt: null, receivedAt: 0, reopenDays: 7 })).toBeNull();
  });

  it('after the reopen window, by when it was received, opens a follow-up', () => {
    expect(customerMessageMove({ state: 'solved', solvedAt: 0, receivedAt: 7 * DAY + 1, reopenDays: 7 })).toBe('follow-up');
    expect(customerMessageMove({ state: 'closed', solvedAt: 0, receivedAt: 0, reopenDays: 7 })).toBe('follow-up');
  });
});

describe('the words the desk writes', () => {
  it('holds mail for the same reasons the mail rules give', () => {
    expect([...DESK_WORDS.held.reason]).toEqual([...DESK_HOLD_REASONS]);
  });
});
