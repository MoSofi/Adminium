// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What a person at the desk may do, decided without the database: where a
 * reply leaves its ticket, and what a saved reply says and does.
 */
import { describe, expect, it } from 'vitest';

import { DESK_HAND_STATES, DESK_PRIORITIES, STAFF_MOVES, fillPlaceholders, firstNameOf, laterMove, macroActions, macroUsable, replyMoves, unfilledPlaceholders } from '../src/desk/index.js';
import { DESK_MOVES, DESK_STATES, DESK_TICKET_WORDS, DESK_WORDS } from '../src/desk-shape.js';

describe('the staff core agrees with the shape it copies', () => {
  it('has the same states, moves and priorities', () => {
    expect(STAFF_MOVES).toEqual(DESK_MOVES);
    expect(Object.keys(STAFF_MOVES)).toEqual([...DESK_STATES]);
    expect([...DESK_PRIORITIES]).toEqual([...DESK_TICKET_WORDS.priority]);
    // A reply's kept state is one a person sets, and the messages' word holds exactly those.
    expect([...DESK_WORDS.messages.then_state]).toEqual([...DESK_HAND_STATES]);
  });
});

describe('where a reply leaves its ticket', () => {
  it('takes New to Open at once, and keeps Waiting, On hold and Solved for when the mail has gone', () => {
    expect(replyMoves('new', null)).toEqual({ now: 'open', later: null });
    expect(replyMoves('new', 'waiting')).toEqual({ now: 'open', later: 'waiting' });
    expect(replyMoves('open', 'solved')).toEqual({ now: null, later: 'solved' });
    expect(replyMoves('open', null)).toEqual({ now: null, later: null });
    expect(replyMoves('on_hold', 'on_hold')).toEqual({ now: null, later: 'on_hold' });
  });

  it('opens a ticket at once when Open is asked', () => {
    expect(replyMoves('waiting', 'open')).toEqual({ now: 'open', later: null });
    expect(replyMoves('open', 'open')).toEqual({ now: null, later: null });
  });

  it('moves a ticket once its mail has gone, unless the customer has written since', () => {
    expect(laterMove({ state: 'open', later: 'waiting', customerSince: false })).toBe('waiting');
    expect(laterMove({ state: 'open', later: 'waiting', customerSince: true })).toBeNull();
    expect(laterMove({ state: 'waiting', later: 'waiting', customerSince: false })).toBeNull();
    // Closed meanwhile: nothing moves a closed ticket.
    expect(laterMove({ state: 'closed', later: 'solved', customerSince: false })).toBeNull();
    expect(laterMove({ state: 'open', later: 'open', customerSince: false })).toBeNull();
    expect(laterMove({ state: 'open', later: null, customerSince: false })).toBeNull();
  });
});

describe('a saved reply', () => {
  it('fills its placeholders from the ticket, and names those with nothing to fill them', () => {
    const filled = fillPlaceholders('Hi {{ customer.first_name }}, about {{ticket.code}}: {{agent.name}} of {{business}}. {{customer.phone}}', {
      'customer.name': 'Marta Kovac',
      'ticket.code': 'HH-1042',
      'agent.name': null,
      business: 'Hearth',
    });
    expect(filled.text).toBe('Hi Marta, about HH-1042: {{agent.name}} of Hearth. {{customer.phone}}');
    expect(filled.missing).toEqual(['agent.name']);
    expect(filled.unknown).toEqual(['customer.phone']);
    expect(unfilledPlaceholders(filled.text)).toEqual(['agent.name']);
    expect(unfilledPlaceholders('Thanks, {{ nobody }}!')).toEqual([]);
  });

  it('greets by the first word of a name', () => {
    expect(firstNameOf('  Marta  Kovac ')).toBe('Marta');
    expect(firstNameOf('')).toBeNull();
    expect(firstNameOf(null)).toBeNull();
  });

  it('takes only a state a person sets and a priority the desk knows', () => {
    expect(macroActions({ set_state: 'solved', set_priority: 'high', set_assignee_id: 3, set_team_id: null, add_tag_id: '9' })).toEqual({ state: 'solved', priority: 'high', assignee: '3', team: null, tag: '9', skipped: [] });
    expect(macroActions({ set_state: 'closed', set_priority: 'whenever' })).toEqual({ state: null, priority: null, assignee: null, team: null, tag: null, skipped: ['state', 'priority'] });
  });

  it('is used by everyone when shared, by its owner alone when personal, and by nobody when switched off', () => {
    expect(macroUsable({ scope: 'shared', active: 1 }, 'u1')).toBe(true);
    expect(macroUsable({ scope: 'personal', owner_user_id: 'u1', active: true }, 'u1')).toBe(true);
    expect(macroUsable({ scope: 'personal', owner_user_id: 'u1', active: true }, 'u2')).toBe(false);
    expect(macroUsable({ scope: 'shared', active: 0 }, 'u1')).toBe(false);
    expect(macroUsable({ scope: 'team' }, 'u1')).toBe(false);
  });
});
