// SPDX-License-Identifier: MIT
/** Whether a place may be booked, and with what: the judge and its calendar, one row a reason and an edge a rule. No database. */
import { describe, expect, it } from 'vitest';

import { blockOf, dayAt, dayStarts, monthFrom, weekOf } from '../src/book/calendar.js';
import { cancelIs, judgeBook, waysOf, type BookAsk, type BookFacts, type HeldMembership, type HeldPack } from '../src/book/judge.js';

const NOW = Date.parse('2027-01-11T09:00:00Z');
const HOUR = 3_600_000;
const START = NOW + 48 * HOUR;

const membership = (more: Partial<HeldMembership> = {}): HeldMembership => ({ id: 'm1', name: 'Unlimited', payer: 'ada', current: true, startsAt: null, lasts: true, missing: null, week: null, month: null, thisWeek: 0, opensAt: null, endsOn: null, ...more });
const pack = (more: Partial<HeldPack> = {}): HeldPack => ({ id: 'p1', name: 'Ten', left: 7, of: 10, until: '2027-06-01', payer: 'ada', reason: null, from: null, ...more });
const facts = (more: Partial<BookFacts> = {}, session: Partial<BookFacts['session']> = {}): BookFacts => ({
  now: NOW,
  session: { key: 's1', startsAt: START, endsAt: START + HOUR, bookable: true, opensAt: null, membersOpenAt: null, places: 9, online: null, cancelUntil: START - 12 * HOUR, sold: false, price: null, free: false, ...session },
  person: { key: 'ada', ok: true },
  caller: { key: 'ada', minor: false },
  age: 'fits',
  own: null,
  signed: true,
  blockedUntil: null,
  owing: new Set(),
  overlap: null,
  taken: [],
  late: [],
  offered: 0,
  offeredSpots: [],
  offer: null,
  memberships: [membership()],
  packs: [],
  paysOnline: true,
  holds: { open: 0, lapsedHere: false },
  spots: null,
  ...more,
});
const door: BookAsk = { by: 'door', want: { way: 'best' } };
const desk: BookAsk = { by: 'desk', want: { way: 'best' } };
const says = (f: BookFacts, ask: BookAsk = door): string => {
  const verdict = judgeBook(f, ask);
  return verdict.ok ? 'ok' : verdict.reason;
};
const places = (n: number, online = true) => Array.from({ length: n }, (_, i) => ({ key: `b${String(i)}`, online, spot: null }));

describe('what stops a booking', () => {
  it.each<[string, BookFacts, BookAsk, string]>([
    ['a class not planned', facts({}, { bookable: false }), door, 'closed'],
    ['one that has started, at its very moment', facts({ now: START }), door, 'started'],
    ['…which the desk still books', facts({ now: START }), desk, 'ok'],
    ['…until it is over', facts({ now: START + HOUR }), desk, 'started'],
    ['a person set aside', facts({ person: { key: 'ada', ok: false } }), door, 'person'],
    ['a place held already', facts({ own: { key: 'b', takes: true, late: false, way: 'pack', spot: null, lost: null, order: null } }), door, 'booked'],
    ['the house rules unsigned', facts({ signed: false }), door, 'rules'],
    ['…only said at the desk', facts({ signed: false }), desk, 'ok'],
    ['marks', facts({ blockedUntil: NOW + 1 }), door, 'blocked'],
    ['marks that are over', facts({ blockedUntil: NOW }), door, 'ok'],
    ['a debt', facts({ owing: new Set(['ada']) }), door, 'owes'],
    ['another age', facts({ age: 'out' }), door, 'age'],
    ['no date of birth', facts({ age: 'unknown' }), door, 'age-unknown'],
    ['another class then', facts({ overlap: 's2' }), door, 'overlap'],
    ['no place left', facts({ taken: places(9) }), door, 'full'],
    ['a place offered to somebody', facts({ taken: places(8), offered: 1 }), door, 'full'],
    ['no online place left', facts({ taken: places(8) }, { online: 8 }), door, 'full'],
    ['…which the desk still has', facts({ taken: places(8) }, { online: 8 }), desk, 'ok'],
    ['a desk booking takes no online place', facts({ taken: places(8, false) }, { online: 8 }), door, 'ok'],
  ])('%s', (_name, f, ask, want) => {
    expect(says(f, ask)).toBe(want);
  });

  it('lets the desk set aside only what is named', () => {
    const f = facts({ blockedUntil: NOW + HOUR, owing: new Set(['ada']) });
    expect(says(f, { ...desk, override: new Set(['block']) })).toBe('owes');
    expect(says(f, { ...desk, override: new Set(['block', 'owes']) })).toBe('ok');
    expect(says(f, { ...door, override: new Set(['block', 'owes']) })).toBe('blocked');
  });
});

describe('what pays', () => {
  it.each<[string, Partial<HeldMembership>, string]>([
    ['one that has not begun', { current: false, startsAt: NOW + HOUR }, 'starts'],
    ['one that ends before the class', { lasts: false }, 'ends'],
    ['a kind it does not cover', { missing: 'class_type_id' }, 'cover'],
    ['a week used up', { week: { of: 2, used: 2, resets: '2027-01-18' } }, 'week'],
    ['a week with one left', { week: { of: 2, used: 1, resets: '2027-01-18' } }, 'ok'],
    ['a plan of none a week', { week: { of: 0, used: 0, resets: '2027-01-18' } }, 'week'],
    ['a month used up', { month: { of: 8, used: 8, resets: '2027-01-27' } }, 'month'],
  ])('a membership: %s', (_name, more, want) => {
    expect(says(facts({ memberships: [membership(more)] }))).toBe(want);
  });

  it('opens for a member first, by the class or the plan, and never waits at the desk', () => {
    const soon = { opensAt: NOW + 5 * HOUR };
    expect(says(facts({}, soon))).toBe('opens');
    expect(says(facts({}, { ...soon, membersOpenAt: NOW }))).toBe('ok');
    expect(says(facts({ memberships: [membership({ opensAt: NOW - 1 })] }, soon))).toBe('ok');
    expect(says(facts({ memberships: [], packs: [pack()] }, { ...soon, membersOpenAt: NOW }))).toBe('opens');
    expect(says(facts({}, soon), desk)).toBe('ok');
  });

  it('is the best of what is held: free, a membership with the most left, the pack that ends first; never a price', () => {
    const f = facts(
      { memberships: [membership({ id: 'two', week: { of: 2, used: 1, resets: '' } }), membership({ id: 'all' })], packs: [pack({ id: 'long' }), pack({ id: 'soon', until: '2027-02-01' })] },
      { sold: true, price: '34.00' },
    );
    expect(waysOf(f, door).map((way) => way.id ?? way.way)).toEqual(['all', 'two', 'soon', 'long', 'single']);
    expect(waysOf({ ...f, session: { ...f.session, free: true } }, door)[0]!.way).toBe('free');
    expect(says(facts({ memberships: [] }, { sold: true, price: '34.00' }))).toBe('nothing');
    expect(says(facts({ memberships: [] }))).toBe('nothing');
  });

  it('answers a holding that is not theirs as one that does not exist', () => {
    expect(says(facts(), { by: 'door', want: { way: 'pack', id: 'x' } })).toBe('no-pack');
    expect(says(facts(), { by: 'door', want: { way: 'membership', id: 'x' } })).toBe('no-membership');
    expect(says(facts(), { by: 'door', want: { way: 'free' } })).toBe('not-free');
    expect(says(facts(), { by: 'door', want: { way: 'single' } })).toBe('not-sold');
  });

  it('asks the studio, with no word of why, when whoever pays owes something', () => {
    const f = facts({ memberships: [membership({ payer: 'tom' })], owing: new Set(['tom']) });
    expect(says(f)).toBe('ask');
    expect(says(f, desk)).toBe('owes');
    expect(says({ ...f, packs: [pack()] })).toBe('ok');
  });

  it('sells one class to somebody of age who has not left places unpaid', () => {
    const single: BookAsk = { by: 'door', want: { way: 'single' } };
    const f = (more: Partial<BookFacts> = {}) => facts({ memberships: [], ...more }, { sold: true, price: '34.00' });
    expect(judgeBook(f(), single)).toMatchObject({ ok: true, plan: { way: 'single', state: 'held', payer: 'ada' } });
    expect(says(f({ caller: { key: 'ada', minor: true } }), single)).toBe('minor');
    expect(says(f({ caller: { key: 'ada', minor: null } }), single)).toBe('age-unknown');
    expect(says(f({ paysOnline: false }), single)).toBe('pays-off');
    expect(says(f({ holds: { open: 2, lapsedHere: false } }), single)).toBe('held');
    expect(says(f({ holds: { open: 0, lapsedHere: true } }), single)).toBe('held');
    expect(judgeBook(f({ paysOnline: false }), { by: 'desk', want: { way: 'single' } })).toMatchObject({ plan: { state: 'booked' } });
    expect(judgeBook(f(), { by: 'desk', want: { way: 'single' }, payByLink: true })).toMatchObject({ plan: { state: 'held' } });
  });
});

describe('the plan', () => {
  it('names the late cancel it takes the place of only when the class would have been full', () => {
    const late = [{ key: 'l1', online: true }, { key: 'l2', online: true }];
    const fills = (f: BookFacts, ask = door) => {
      const verdict = judgeBook(f, ask);
      return verdict.ok ? verdict.plan.fills : verdict.reason;
    };
    expect(fills(facts({ taken: places(8), late: late.slice(0, 1) }))).toBe('l1');
    expect(fills(facts({ taken: places(7), late: late.slice(0, 1) }))).toBeNull();
    expect(fills(facts({ taken: places(7), late }))).toBe('l1');
    // Nobody would have been turned away at the desk: only the online places were full.
    expect(fills(facts({ taken: places(7), late: late.slice(0, 1) }, { online: 8 }))).toBe('l1');
    expect(fills(facts({ taken: places(7), late: late.slice(0, 1) }, { online: 8 }), desk)).toBeNull();
  });

  it('takes no late cancel back whose pack was withdrawn from, or whose membership ended', () => {
    const late = { key: 'b', takes: false, late: true, way: 'pack' as const, spot: null, order: null };
    for (const lost of ['pack', 'ends'] as const) for (const by of ['door', 'desk', 'list'] as const) expect(judgeBook(facts({ own: { ...late, lost } }), { by, want: { way: 'best' } })).toMatchObject({ ok: false, reason: lost });
  });

  it('takes a late cancel back with what was kept, even where nothing else pays', () => {
    const own = { key: 'b1', takes: false, late: true, way: 'pack' as const, spot: 'r8', lost: null, order: null };
    const spots = [{ key: 'r8', number: 8, usable: true, outUntil: null }];
    const f = facts({ own, memberships: [], spots });
    expect(judgeBook(f, door)).toMatchObject({ ok: true, plan: { back: 'b1', way: 'pack', pack: null, spot: 'r8', fills: null } });
    expect(says({ ...f, taken: places(9) })).toBe('full');
    expect(says({ ...f, taken: [{ key: 'x', online: true, spot: 'r8', lost: null, order: null }] })).toBe('spot-needed');
  });

  it('wants a free spot of the room where one is picked, and none where not', () => {
    const spots = [
      { key: 'r1', number: 1, usable: true, outUntil: null },
      { key: 'r2', number: 2, usable: false, outUntil: null },
    ];
    const f = facts({ spots });
    expect(says(f)).toBe('spot-needed');
    expect(says(f, { ...door, spot: 'r2' })).toBe('spot');
    expect(says({ ...f, taken: [{ key: 'x', online: true, spot: 'r1' }] }, { ...door, spot: 'r1' })).toBe('spot-taken');
    expect(says(f, { ...door, spot: 'r1' })).toBe('ok');
    expect(says(facts(), { ...door, spot: 'r1' })).toBe('spot');
    expect(judgeBook(f, { ...door, spot: { prefer: 'r2' } })).toMatchObject({ plan: { spot: 'r1' } });
  });

  it('is there at once when somebody walks in after the start', () => {
    expect(judgeBook(facts({ now: START + 1 }), desk)).toMatchObject({ plan: { state: 'came' } });
  });
});

describe('a cancel', () => {
  const session = { startsAt: START, cancelUntil: START - 12 * HOUR };
  const row = { takes: true, held: false, booked: true, freeUntil: null };
  it.each<[string, Parameters<typeof cancelIs>[0], number, string]>([
    ['just in time', row, session.cancelUntil - 1, 'free'],
    ['at the moment', row, session.cancelUntil, 'late'],
    ['its own later moment', { ...row, freeUntil: START - HOUR }, START - 2 * HOUR, 'free'],
    ['the start', row, START, 'started'],
    ['an unpaid place', { ...row, booked: false, held: true }, START - HOUR, 'let-go'],
    ['somebody there already', { ...row, booked: false }, NOW, 'none'],
    ['one cancelled', { ...row, takes: false }, NOW, 'none'],
  ])('%s', (_name, one, now, want) => {
    expect(cancelIs(one, session, now)).toBe(want);
  });
});

describe('the calendar', () => {
  it('counts a week Monday to Sunday, across the clock change', () => {
    expect(weekOf('2027-03-28')).toEqual({ from: '2027-03-22', to: '2027-03-29' });
    expect(weekOf('2027-03-29')).toEqual({ from: '2027-03-29', to: '2027-04-05' });
    expect(dayAt(Date.parse('2027-03-28T22:30:00Z'), 'Europe/Berlin')).toBe('2027-03-29');
    expect(dayStarts('2027-03-29', 'Europe/Berlin') - dayStarts('2027-03-28', 'Europe/Berlin')).toBe(23 * HOUR);
  });

  it('counts a month from the day the membership began, or the last day of a short one', () => {
    expect(monthFrom('2026-10-27', '2026-11-26')).toEqual({ from: '2026-10-27', to: '2026-11-27' });
    expect(monthFrom('2026-10-27', '2026-11-27')).toEqual({ from: '2026-11-27', to: '2026-12-27' });
    expect(monthFrom('2027-01-31', '2027-02-28')).toEqual({ from: '2027-02-28', to: '2027-03-31' });
    expect(monthFrom('2027-01-31', '2027-02-27')).toEqual({ from: '2027-01-31', to: '2027-02-28' });
    expect(monthFrom('2026-12-15', '2027-01-03')).toEqual({ from: '2026-12-15', to: '2027-01-15' });
  });

  it('stops booking from the last of so many marks in so many days, and names those that cause it', () => {
    const rule = { most: 3, days: 30, block: 7 };
    const mark = (key: string, days: number) => ({ key, at: NOW + days * 24 * HOUR });
    expect(blockOf([mark('a', 0), mark('b', 10)], rule)).toBeNull();
    expect(blockOf([mark('a', 0), mark('b', 10), mark('c', 31)], rule)).toBeNull();
    expect(blockOf([mark('c', 30), mark('a', 0), mark('b', 10)], rule)).toEqual({ until: NOW + 37 * 24 * HOUR, marks: ['a', 'b', 'c'] });
    expect(blockOf([mark('a', 0), mark('b', 1), mark('c', 2), mark('d', 3)], rule)).toEqual({ until: NOW + 10 * 24 * HOUR, marks: ['b', 'c', 'd'] });
    expect(blockOf([mark('a', 0)], { ...rule, most: 0 })).toBeNull();
  });
});
