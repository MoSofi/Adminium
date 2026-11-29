// SPDX-License-Identifier: AGPL-3.0-only
/** Who is told of a request, and the one answer a colleague gets about who is away (R1, DC-14). */
import { describe, expect, it } from 'vitest';

import { leaveCore as core } from '../src/index.js';

const TODAY = '2026-11-17';
const person = (id: string, over: Partial<core.AwayPerson> = {}): core.AwayPerson => ({ id, name: id.toUpperCase(), listed: true, team: 'shop', location: 'leeds', managerId: 'max', ...over });
const row = (personId: string, day: string, over: Partial<core.AwayRow> = {}): core.AwayRow => ({ personId, day, part: 'am', live: true, state: 'approved', hasRequest: true, discreet: false, ...over });
const weekdays = (_id: string, day: string) => !['sat', 'sun'].includes(core.weekdayOf(day));
function facts(rows: core.AwayRow[], people: core.AwayPerson[] = [person('vic'), person('ann'), person('max', { managerId: null })], over: Partial<core.AwayFacts> = {}): core.AwayFacts {
  return { people: new Map(people.map((one) => [one.id, one])), rows, covers: [], todayOf: () => TODAY, isWorking: weekdays, ...over };
}
const daysOf = (answer: core.AwayAnswer, who: string) => (answer.refused === true ? null : (answer.rows.find((line) => line.person === who)?.days.map((one) => one.day) ?? []));

describe('the away answer', () => {
  it('shows a colleague\'s days, with no type, reason or return date in its shape', () => {
    const answer = core.awayFor('vic', '2026-11-16', '2026-11-20', facts([row('ann', '2026-11-16', { discreet: true }), row('ann', '2026-11-16', { part: 'pm', discreet: true })]));
    expect(answer).toEqual({ from: '2026-11-16', to: '2026-11-20', rows: [{ person: 'ann', name: 'ANN', label: 'Away', days: [{ day: '2026-11-16', parts: ['am', 'pm'] }] }] });
    expect(JSON.stringify(answer)).not.toMatch(/discreet|type|reason|state/);
  });

  it('stops a running absence at today, whatever its type', () => {
    const rows = ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19'].map((day) => row('ann', day));
    expect(daysOf(core.awayFor('vic', '2026-11-16', '2026-11-20', facts(rows)), 'ann')).toEqual(['2026-11-16', '2026-11-17']);
  });

  it('reads a running absence across its weekend', () => {
    const rows = ['2026-11-17', '2026-11-20', '2026-11-23'].map((day) => row('ann', day));
    // Wed 18 is worked and not off: the absence ended on the 17th, so the 20th and 23rd are leave yet to start.
    expect(daysOf(core.awayFor('vic', '2026-11-16', '2026-11-30', facts(rows)), 'ann')).toEqual(['2026-11-17', '2026-11-20', '2026-11-23']);
    const across = ['2026-11-19', '2026-11-20', '2026-11-23', '2026-11-24'].map((day) => row('ann', day));
    const friday = facts(across, undefined, { todayOf: () => '2026-11-20' });
    expect(daysOf(core.awayFor('vic', '2026-11-16', '2026-11-30', friday), 'ann')).toEqual(['2026-11-19', '2026-11-20']);
  });

  it('shows leave that has not started, but never a discreet one ahead', () => {
    const rows = [row('ann', '2026-11-25'), row('max', '2026-11-25', { discreet: true })];
    const answer = core.awayFor('vic', '2026-11-20', '2026-11-30', facts(rows));
    expect(daysOf(answer, 'ann')).toEqual(['2026-11-25']);
    expect(daysOf(answer, 'max')).toEqual([]);
  });

  it('leaves out waiting days, dead rows and holidays inside an allowance', () => {
    const rows = [row('ann', '2026-11-18', { state: 'pending' }), row('ann', '2026-11-19', { live: false, state: 'displaced' }), row('ann', '2026-11-20', { hasRequest: false })];
    expect(core.awayFor('vic', '2026-11-16', '2026-11-22', facts(rows))).toMatchObject({ rows: [] });
  });

  it('judges today by the absent person\'s own day', () => {
    const rows = ['2026-11-17', '2026-11-18'].map((day) => row('ann', day));
    const berlin = facts(rows, undefined, { todayOf: (id) => (id === 'ann' ? '2026-11-18' : TODAY) });
    expect(daysOf(core.awayFor('vic', '2026-11-16', '2026-11-20', berlin), 'ann')).toEqual(['2026-11-17', '2026-11-18']);
    expect(daysOf(core.awayFor('vic', '2026-11-16', '2026-11-20', facts(rows)), 'ann')).toEqual(['2026-11-17']);
  });

  it('reads a sample person as of the sample\'s day', () => {
    const rows = [row('ann', '2026-11-25', { discreet: true })];
    const later = facts(rows, undefined, { todayOf: (id) => (id === 'ann' ? '2026-11-25' : '2026-11-20') });
    expect(daysOf(core.awayFor('vic', '2026-11-20', '2026-11-30', later), 'ann')).toEqual(['2026-11-25']);
  });

  it('holds the viewer to their team, their location, or whom they cover today', () => {
    const people = [person('vic', { team: 'desk', location: 'york' }), person('ann', { managerId: 'max' }), person('max', { managerId: null, team: 'x', location: 'y' })];
    const rows = [row('ann', '2026-11-16')];
    expect(core.awayFor('vic', '2026-11-16', '2026-11-20', facts(rows, people))).toMatchObject({ rows: [] });
    const covering = facts(rows, people, { covers: [{ forId: 'max', coverId: 'vic', from: '2026-11-16', to: '2026-11-20' }] });
    expect(daysOf(core.awayFor('vic', '2026-11-16', '2026-11-20', covering), 'ann')).toEqual(['2026-11-16']);
    const ended = facts(rows, people, { covers: [{ forId: 'max', coverId: 'vic', from: '2026-11-01', to: '2026-11-10' }] });
    expect(core.awayFor('vic', '2026-11-16', '2026-11-20', ended)).toMatchObject({ rows: [] });
  });

  it('leaves out the viewer and anybody not listed', () => {
    const people = [person('vic'), person('ann', { listed: false })];
    expect(core.awayFor('vic', '2026-11-16', '2026-11-20', facts([row('vic', '2026-11-16'), row('ann', '2026-11-16')], people))).toMatchObject({ rows: [] });
  });

  it('refuses a window beyond a week back, 60 days ahead or 31 days long', () => {
    const f = facts([]);
    for (const [from, to] of [['2026-11-09', '2026-11-12'], ['2026-11-20', '2027-01-17'], ['2026-11-17', '2026-12-19'], ['2026-11-20', '2026-11-19']] as const) expect(core.awayFor('vic', from, to, f), `${from} ${to}`).toEqual({ refused: true, rows: [] });
    expect(core.awayFor('vic', '2026-11-10', '2026-11-20', f).refused).toBeUndefined();
    expect(core.awayFor('nobody', '2026-11-16', '2026-11-20', f)).toEqual({ refused: true, rows: [] });
  });
});

describe('who is told', () => {
  const rows = [
    { id: 'oli', managerId: null, active: true, isHr: false },
    { id: 'max', managerId: 'oli', active: true, isHr: false },
    { id: 'ann', managerId: 'max', active: true, isHr: false },
    { id: 'hana', managerId: 'oli', active: true, isHr: true },
  ];
  const deciders = (away: string[] = [], covers: core.DeciderCover[] = []): core.DeciderFacts => ({ people: new Map(rows.map((one) => [one.id, one])), covers, isAway: (id) => away.includes(id), isWorking: () => true, todayOf: () => TODAY });
  const ask = (over: Partial<core.DeciderRequest> = {}): core.DeciderRequest => ({ personId: 'ann', status: 'pending', step: 1, discreet: false, waitFrom: TODAY, ...over });

  it('tells whoever decides it now, saying why', () => {
    expect(core.whoIsTold('asked', ask(), deciders())).toEqual([{ personId: 'max', reason: 'manager' }]);
    expect(core.whoIsTold('asked', ask(), deciders(['max']))).toEqual([{ personId: 'oli', reason: 'next-up' }]);
    expect(core.whoIsTold('asked', ask(), deciders(['max'], [{ forId: 'max', coverId: 'hana', from: TODAY, to: TODAY }]))).toEqual([{ personId: 'hana', reason: 'cover' }]);
    expect(core.whoIsTold('step', ask({ step: 2, firstSignerId: 'max' }), deciders())).toEqual([{ personId: 'hana', reason: 'hr' }]);
  });

  it('tells the person of what was decided about them', () => {
    for (const kind of ['decided', 'withdrawn', 'recorded', 'returned'] as const) expect(core.whoIsTold(kind, ask({ status: 'approved' }), deciders())).toEqual([{ personId: 'ann', reason: 'yours' }]);
  });

  it('tells the manager of a sick report, else HR, and never a cover', () => {
    const cover = [{ forId: 'max', coverId: 'oli', from: TODAY, to: TODAY }];
    expect(core.whoIsTold('sick-reported', ask({ discreet: true }), deciders())).toEqual([{ personId: 'max', reason: 'manager' }]);
    expect(core.whoIsTold('sick-reported', ask({ discreet: true }), deciders(['max'], cover))).toEqual([{ personId: 'hana', reason: 'hr' }]);
  });

  it('tells of a report ending as of the report, though the request is closed by then', () => {
    const cover = [{ forId: 'max', coverId: 'oli', from: TODAY, to: TODAY }];
    expect(core.whoIsTold('sick-ended', ask({ discreet: true, status: 'closed' }), deciders())).toEqual([{ personId: 'max', reason: 'manager' }]);
    expect(core.whoIsTold('sick-ended', ask({ discreet: true, status: 'closed' }), deciders(['max'], cover))).toEqual([{ personId: 'hana', reason: 'hr' }]);
  });

  it('builds one key per person, step and reason, with no type in it', () => {
    expect(core.noticePostKey({ kind: 'asked', requestId: 14, step: 1, personId: 7, reason: 'manager' })).toBe('asked:14:1:7:manager');
    expect(core.noticePostKey({ kind: 'expiry', requestId: null, step: null, personId: 7, reason: 'yearly' })).toBe('expiry:-:-:7:yearly');
  });
});
