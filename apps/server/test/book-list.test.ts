// SPDX-License-Identifier: MIT
/**
 * THE WAITING LIST, on a clock and on every engine: whose turn it is, who is
 * booked and who is offered the place, what happens at night, and what no
 * number of presses, lapses or faults can make of it.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { readInstant } from '../src/crud/moments.js';
import { quietAt, toldAt } from '../src/crud/quiet-hours.js';
import { createBookKeepWatch } from '../src/book/keep.js';
import { turnIn } from '../src/book/list.js';
import { movesNow, movesUntil, offersNow } from '../src/book/line.js';
import type { Row } from '../src/crud/mask.js';
import { DAY, HOUR, iso, openStudio, type Studio } from './book-studio.helpers.js';
import { LEGS } from './invoicing-install.helpers.js';

// The release that reads the rule.
vi.mock('../src/version.js', async (load) => ({ ...(await load<typeof import('../src/version.js')>()), APP_VERSION: '0.4.9' }));

const MINUTE = 60_000;
/** Thursday 14 January 2027, 15:40 in Hamburg. */
const NOW = Date.parse('2027-01-14T14:40:00Z');
const BERLIN = 'Europe/Berlin';
const at = (text: string) => Date.parse(text);

describe('what can be told in time', () => {
  const quiet = { from: 22 * 60, to: 7 * 60 };
  const settings = { claim: 30 * MINUTE, most: 3, lapse: { most: 2, days: 30, block: 14 }, quiet, back: HOUR };
  /** A class at a moment, free to cancel until twelve hours before, its list closing two hours before. */
  const times = (startsAt: number) => ({ startsAt, cutoff: startsAt - 2 * HOUR, freeUntil: startsAt - HOUR });

  it('knows the night over midnight and across the change of the clocks', () => {
    expect(quietAt(at('2027-01-14T20:59:59Z'), quiet, BERLIN)).toBeNull();
    expect(quietAt(at('2027-01-14T21:00:00Z'), quiet, BERLIN)).toEqual({ from: at('2027-01-14T21:00:00Z'), to: at('2027-01-15T06:00:00Z') });
    expect(toldAt(at('2027-01-15T03:00:00Z'), quiet, BERLIN)).toBe(at('2027-01-15T06:00:00Z'));
    expect(toldAt(at('2027-01-15T06:00:00Z'), quiet, BERLIN)).toBe(at('2027-01-15T06:00:00Z'));
    // The night of 28 March is an hour shorter.
    expect(toldAt(at('2027-03-27T22:00:00Z'), quiet, BERLIN)).toBe(at('2027-03-28T05:00:00Z'));
    expect(quietAt(at('2027-01-14T12:30:00Z'), { from: 12 * 60, to: 13 * 60 + 45 }, BERLIN)).toEqual({ from: at('2027-01-14T11:00:00Z'), to: at('2027-01-14T12:45:00Z') });
    expect(toldAt(NOW, null, BERLIN)).toBe(NOW);
  });

  it('books at night only who can still say no in the morning, and says until when a place goes to the list', () => {
    const night = at('2027-01-14T22:00:00Z');
    const early = times(at('2027-01-15T06:00:00Z'));
    const evening = times(at('2027-01-15T18:00:00Z'));
    expect(movesNow(early, settings, night, BERLIN)).toBe(false);
    expect(movesNow(evening, settings, night, BERLIN)).toBe(true);
    // A class at seven: the evening before at ten. At half past eight in the morning: to its closing.
    expect(iso(movesUntil(early, settings, BERLIN))).toBe('2027-01-14T21:00:00.000Z');
    expect(iso(movesUntil(times(at('2027-01-15T07:30:00Z')), settings, BERLIN))).toBe('2027-01-15T05:30:00.000Z');
    expect(iso(movesUntil(times(at('2027-01-15T07:29:00Z')), settings, BERLIN))).toBe('2027-01-14T21:00:00.000Z');
    expect(iso(movesUntil(evening, settings, BERLIN))).toBe('2027-01-15T16:00:00.000Z');
  });

  it('offers nothing at night, into the night, or too close to the closing', () => {
    const evening = times(at('2027-01-15T18:00:00Z'));
    expect(offersNow(evening, settings, NOW, BERLIN)).toBe(true);
    expect(offersNow(evening, settings, at('2027-01-14T20:30:00Z'), BERLIN)).toBe(true);
    expect(offersNow(evening, settings, at('2027-01-14T20:55:00Z'), BERLIN)).toBe(false);
    expect(offersNow(evening, settings, at('2027-01-14T22:00:00Z'), BERLIN)).toBe(false);
    expect(offersNow(evening, settings, at('2027-01-15T15:30:00Z'), BERLIN)).toBe(true);
    expect(offersNow(evening, settings, at('2027-01-15T15:31:00Z'), BERLIN)).toBe(false);
  });
});

describe.each(LEGS)('a waiting list moves on — %s', (dialect, available) => {
  let s: Studio;
  let plan: Row;
  const clock = (moment: number) => vi.setSystemTime(moment);
  const states = async (session: Row) => (await s.line(session)).map((row) => row['state']);
  /** A full class of one place, on Friday at 19:00 unless said, taken by somebody who can give it back. */
  const full = async (more: Row = {}, starts = at('2027-01-15T18:00:00Z')) => {
    const session = await s.klass({ places: 1, list_until: iso(starts - 2 * HOUR), cancel_until: iso(starts - 12 * HOUR), price: '34.00', ...more }, starts);
    const holder = await s.person();
    await s.member(holder, plan);
    await s.book(session, holder);
    return { session, holder };
  };
  const holds = async (more: Row = {}) => {
    const who = await s.person(more);
    await s.member(who, plan);
    return who;
  };

  beforeAll(async () => {
    if (!available) return;
    s = await openStudio(dialect);
    plan = s.plan;
    await s.w.create('settings', { studio_name: 'Hafenlicht', quiet_from: '22:00', quiet_to: '07:00' });
    vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  }, 180_000);
  afterEach(() => {
    if (available) clock(NOW);
  });
  afterAll(async () => {
    vi.useRealTimers();
    if (available) await s.h.close();
  });

  it.skipIf(!available)('books the first who holds something onto the freed spot, in one save, and passes over who does not', async () => {
    const bikes = await s.w.create('rooms', { name: 'Reformers', pick_spot: true });
    const [seven, eight] = [await s.w.create('spots', { room_id: bikes['id'], number: 7 }), await s.w.create('spots', { room_id: bikes['id'], number: 8 })];
    const session = await s.klass({ places: 2, room_id: bikes['id'], list_until: iso(at('2027-01-15T16:00:00Z')) }, at('2027-01-15T18:00:00Z'));
    const [one, two] = [await holds(), await holds()];
    await s.book(session, one, { spot: String(seven['id']) });
    await s.book(session, two, { spot: String(eight['id']) });
    const [tim, lena, last] = [await s.person(), await holds(), await holds()];
    for (const who of [tim, lena, last]) {
      expect((await s.wait(session, who)).joined).toBe(true);
      clock(Date.now() + 1000);
    }
    expect(await s.view(session, lena)).toMatchObject({ on: true, waiting: 3, until: '2027-01-15T16:00:00.000Z', me: { state: 'waiting', position: 2, offer: null, ended: null } });
    await s.cancel(session, one, 'free');
    expect(await s.move(session, { paysOnline: false })).toMatchObject({ booked: 1, passed: 1, offered: 0 });
    const [hers] = await s.bookings(`session_id = ${s.keyOf(session)} AND person_id = ${s.keyOf(lena)}`);
    expect(hers).toMatchObject({ state: 'booked', channel: 'list', way: 'membership' });
    expect(String(hers!['spot_id'])).toBe(s.keyOf(seven));
    // Given back for nothing until an hour before, though the class itself says twelve.
    expect([Boolean(hers!['promoted']), iso(readInstant(hers!['free_until'])!.getTime())]).toEqual([true, '2027-01-15T17:00:00.000Z']);
    const rows = await s.line(session);
    expect(rows.map((row) => row['state'])).toEqual(['waiting', 'booked', 'waiting']);
    expect(String(rows[1]!['booking_id'])).toBe(String(hers!['id']));
    expect(rows[0]).toMatchObject({ why: 'nothing' });
    // Passed over is told once, and is still waiting: with a membership bought meanwhile the next place is his.
    const told = rows[0]!['passed_at'];
    clock(Date.now() + HOUR);
    await s.cancel(session, two, 'free');
    await s.member(tim, plan);
    expect(await s.move(session)).toMatchObject({ booked: 1 });
    expect((await s.line(session))[0]).toMatchObject({ state: 'booked', passed_at: told });
    expect(await s.move(session)).toEqual({ booked: 0, offered: 0, passed: 0, ended: 0, next: null });
  }, 60_000);

  it.skipIf(!available)('goes before whoever presses first, and never behind somebody who waits after them', async () => {
    const { session, holder } = await full();
    const [first, second, stranger] = [await holds(), await holds(), await holds()];
    await s.wait(session, first);
    clock(NOW + 1000);
    await s.wait(session, second);
    await s.cancel(session, holder, 'free');
    expect(await s.said(s.book(session, stranger, {}, { first: true }))).toBe('full');
    expect(await states(session)).toEqual(['booked', 'waiting']);
    // The second presses while a place is free: nobody behind them is asked, and their row is settled with their booking.
    await s.cancel(session, first, 'free');
    expect(await s.said(s.book(session, second, {}, { first: true }))).toBe('ok');
    expect(await states(session)).toEqual(['booked', 'booked']);
    // The first gave their place back: they may wait again, last in line.
    expect((await s.wait(session, first)).joined).toBe(true);
    expect((await s.line(session))[0]).toMatchObject({ state: 'waiting', booking_id: null });
  }, 60_000);

  it.skipIf(!available)('finds who may have the place behind a dozen who hold nothing', async () => {
    const { session, holder } = await full({}, at('2027-01-27T18:00:00Z'));
    for (let i = 0; i < 12; i += 1) await s.wait(session, await s.person());
    clock(NOW + 1000);
    const lena = await holds();
    await s.wait(session, lena);
    await s.cancel(session, holder, 'free');
    expect(await s.said(s.book(session, await holds(), {}, { first: true }))).toBe('full');
    expect((await s.line(session)).at(-1)).toMatchObject({ state: 'booked' });
  }, 60_000);

  it.skipIf(!available)('at night books nobody for the early class and leaves the place open; for the evening it does', async () => {
    const early = await full({ list_until: iso(at('2027-01-15T04:00:00Z')) }, at('2027-01-15T06:00:00Z'));
    const evening = await full();
    const [lena, night, owl] = [await holds(), await holds(), await holds()];
    await s.wait(early.session, lena);
    await s.wait(evening.session, night);
    expect((await s.view(early.session, lena))!.until).toBe('2027-01-14T21:00:00.000Z');
    clock(at('2027-01-14T22:10:00Z'));
    await s.cancel(early.session, early.holder, 'late');
    await s.cancel(evening.session, evening.holder, 'late');
    expect(await s.move(early.session)).toMatchObject({ booked: 0, passed: 0 });
    expect(await states(early.session)).toEqual(['waiting']);
    expect((await s.view(early.session, lena))!.until).toBeNull();
    expect(await s.said(s.book(early.session, owl, {}, { first: true }))).toBe('ok');
    expect(await s.move(evening.session)).toMatchObject({ booked: 1 });
  }, 60_000);

  it.skipIf(!available)('offers a place to who may buy it: kept for them, paid for or let go, and never offered to them again', async () => {
    const { session, holder } = await full();
    const [leonie, next, minor] = [await s.person(), await s.person(), await s.person({ minor: true })];
    for (const who of [minor, leonie, next]) {
      await s.wait(session, who);
      clock(Date.now() + 1000);
    }
    clock(NOW);
    await s.cancel(session, holder, 'free');
    expect(await s.move(session)).toMatchObject({ offered: 1, passed: 1, next: NOW + 30 * MINUTE });
    expect(await states(session)).toEqual(['waiting', 'offered', 'waiting']);
    expect((await s.view(session, leonie))!.me).toMatchObject({ state: 'offered', offer: { until: iso(NOW + 30 * MINUTE), at: iso(NOW) } });
    // Kept: for nobody else, whatever they hold, and never a second one beside it.
    expect(await s.said(s.book(session, await holds()))).toBe('full');
    expect(await s.move(session)).toMatchObject({ offered: 0, booked: 0 });
    // Let go by: hers no more, the next in line is asked, and she goes on waiting.
    clock(NOW + 30 * MINUTE);
    expect(await s.move(session)).toMatchObject({ ended: 1, offered: 1 });
    expect(await states(session)).toEqual(['waiting', 'waiting', 'offered']);
    expect((await s.view(session, leonie))!.me).toMatchObject({ state: 'waiting', offer: null, ended: 'taken', passed: 'offer' });
    // Giving an offer back costs nothing, and brings none again: not by leaving, not by joining anew.
    await s.leave(session, next);
    for (const who of [next, leonie]) await s.leave(session, who).catch(() => undefined);
    // (With a place free nobody needs to wait: somebody takes it first.)
    const taker = await holds();
    await s.book(session, taker);
    for (const who of [next, leonie]) await s.wait(session, who);
    await s.cancel(session, taker, 'free');
    expect(await s.move(session)).toMatchObject({ offered: 0, booked: 0 });
  }, 60_000);

  it.skipIf(!available)('offers one place once, however many look at it at a time', async () => {
    const { session, holder } = await full({}, at('2027-01-26T18:00:00Z'));
    for (let i = 0; i < 4; i += 1) await s.wait(session, await s.person());
    await s.cancel(session, holder, 'free');
    await Promise.all(Array.from({ length: 5 }, () => s.move(session)));
    expect((await states(session)).filter((state) => state === 'offered')).toHaveLength(1);
  }, 60_000);

  it.skipIf(!available)('keeps the place while an offer is being paid for, and lets it go when nobody pays', async () => {
    const { session, holder } = await full();
    const [leonie, tim] = [await s.person(), await s.person()];
    await s.wait(session, leonie);
    clock(NOW + 1000);
    await s.wait(session, tim);
    await s.cancel(session, holder, 'free');
    await s.move(session);
    clock(NOW + 20 * MINUTE);
    const { row } = await s.book(session, leonie, { want: { way: 'single' } }, { paysOnline: true, total: '34.00' });
    expect(row['state']).toBe('held');
    expect((await s.line(session))[0]).toMatchObject({ state: 'offered' });
    // Past the offer's end the payment has five minutes more; then the place goes to the next.
    clock(NOW + 32 * MINUTE);
    expect(await s.move(session)).toMatchObject({ ended: 0, offered: 0 });
    clock(NOW + 36 * MINUTE + 1000);
    expect(await s.move(session)).toMatchObject({ ended: 1, offered: 1 });
    expect((await s.bookings(`id = ${String(row['id'])}`))[0]!['state']).toBe('lapsed');
    // The next one pays: booked, and off the list.
    const paid = await s.book(session, tim, { want: { way: 'single' } }, { paysOnline: true });
    await s.w.update('bookings', paid.row['id'], { state: 'booked' }, { origin: 'payment', hops: 0, actor: null, request: null });
    await s.move(session);
    expect(await states(session)).toEqual(['waiting', 'booked']);
  }, 60_000);

  it.skipIf(!available)('puts who let two offers go by last on the next list', async () => {
    const slow = await s.person();
    for (const starts of [at('2027-01-16T18:00:00Z'), at('2027-01-17T18:00:00Z')]) {
      const { session, holder } = await full({}, starts);
      await s.wait(session, slow);
      await s.cancel(session, holder, 'free');
      expect(await s.move(session)).toMatchObject({ offered: 1 });
      clock(Date.now() + 31 * MINUTE);
      expect(await s.move(session)).toMatchObject({ ended: 1 });
    }
    const { session } = await full({}, at('2027-01-18T18:00:00Z'));
    const quick = await s.person();
    await s.wait(session, slow);
    clock(Date.now() + 1000);
    await s.wait(session, quick);
    expect([(await s.view(session, slow))!.me!.position, (await s.view(session, quick))!.me!.position]).toEqual([2, 1]);
    // …for two weeks.
    clock(Date.now() + 15 * DAY);
    const later = await full({}, at('2027-02-02T18:00:00Z'));
    await s.wait(later.session, slow);
    clock(Date.now() + 1000);
    await s.wait(later.session, quick);
    expect((await s.view(later.session, slow))!.me!.position).toBe(1);
  }, 60_000);

  it.skipIf(!available)('says why somebody cannot wait, and closes with the class', async () => {
    const who = await holds();
    const { session, holder } = await full();
    expect(await s.said(s.wait(await s.klass({ places: 3 }), who))).toBe('not-full');
    expect(await s.said(s.wait((await full({ list_on: false }, at('2027-01-19T18:00:00Z'))).session, who))).toBe('list-off');
    expect(await s.said(s.wait(session, holder))).toBe('booked');
    expect((await s.wait(session, who)).joined).toBe(true);
    expect((await s.wait(session, who)).joined).toBe(false);
    expect(await s.said(s.wait((await full({}, at('2027-01-15T18:30:00Z'))).session, who))).toBe('overlap');
    for (const starts of ['2027-01-20T18:00:00Z', '2027-01-21T18:00:00Z']) await s.wait((await full({}, at(starts))).session, who);
    expect(await s.said(s.wait((await full({}, at('2027-01-22T18:00:00Z'))).session, who))).toBe('list-most');
    expect(await s.said(s.leave(session, await s.person()))).toBe('not-waiting');
    // Two hours before, the list closes: who still waits is told, and nobody can join.
    clock(at('2027-01-15T16:00:00Z'));
    expect(await s.said(s.wait(session, await holds()))).toBe('list-over');
    expect(await s.move(session)).toMatchObject({ ended: 1 });
    expect(await states(session)).toEqual(['closed']);
    // A class called off closes its list too.
    clock(NOW);
    const off = await full({}, at('2027-01-23T18:00:00Z'));
    await s.wait(off.session, await holds());
    await s.w.update('sessions', off.session['id'], { state: 'cancelled' });
    expect((await s.keep()).closed).toBe(1);
    expect(await states(off.session)).toEqual(['closed']);
  }, 60_000);

  it.skipIf(!available)('writes the booking and the turn together or not at all; a fault is nobody’s turn lost', async () => {
    const { session, holder } = await full();
    const lena = await holds();
    await s.wait(session, lena);
    await s.cancel(session, holder, 'free');
    const real = s.deps.writes.update.bind(s.deps.writes);
    const listed = s.w.targetOf('waiting_list').table.id;
    const spy = vi.spyOn(s.deps.writes, 'update').mockImplementation((input) => (input.target.table.id === listed ? Promise.reject(new Error('the server stopped here')) : real(input)));
    await expect(s.move(session)).rejects.toThrow('the server stopped here');
    spy.mockRestore();
    expect(await s.bookings(`session_id = ${s.keyOf(session)} AND person_id = ${s.keyOf(lena)}`)).toEqual([]);
    expect(await s.line(session)).toMatchObject([{ state: 'waiting', passed_at: null }]);
    expect(await s.move(session)).toMatchObject({ booked: 1 });
  }, 60_000);

  it.skipIf(!available)('holds twenty cancels and joins at once to the places there are, first come first in', async () => {
    const starts = at('2027-01-24T18:00:00Z');
    const session = await s.klass({ places: 8, list_until: iso(starts - 2 * HOUR), price: '34.00' }, starts);
    const inside: Row[] = [];
    for (let i = 0; i < 8; i += 1) {
      const who = await holds();
      await s.book(session, who);
      inside.push(who);
    }
    const early: Row[] = [];
    for (let i = 0; i < 5; i += 1) {
      const who = await holds();
      await s.wait(session, who);
      clock(Date.now() + 1000);
      early.push(who);
    }
    const late = await Promise.all(Array.from({ length: 7 }, () => holds()));
    const gone = inside.slice(0, 5);
    const run = [...gone.map((who) => s.said(s.cancel(session, who, 'free').then(() => s.move(session)))), ...late.map((who) => s.said(s.wait(session, who))), ...Array.from({ length: 3 }, async () => s.said(s.book(session, await holds(), {}, { first: true })))];
    const out = await Promise.all(run);
    expect(out.every((one) => ['ok', 'full', 'not-full', 'CAPACITY_BUSY', 'WRITE_CONFLICT'].includes(one)), JSON.stringify(out)).toBe(true);
    await s.move(session);
    const taken = await s.bookings(`session_id = ${s.keyOf(session)} AND state = 'booked'`);
    expect(taken).toHaveLength(8);
    // Everybody who waited before the first place freed is in, each once, their row said so in the same save.
    const people = taken.map((row) => String(row['person_id']));
    expect(new Set(people).size).toBe(8);
    for (const who of early) expect(people).toContain(s.keyOf(who));
    const rows = await s.line(session);
    expect(new Set(rows.map((row) => String(row['person_id']))).size).toBe(rows.length);
    for (const row of rows) expect(row['state'] === 'booked').toBe(people.includes(String(row['person_id'])));
  }, 120_000);

  it.skipIf(!available)('is looked at when a place frees and somebody waits, not for each booking made, marked or counted', async () => {
    const asked: { kind: string; payload: { session?: string }; priority?: number }[] = [];
    const watch = createBookKeepWatch({ viewFor: async () => s.w.view, manager: s.h.manager, enqueue: async (input) => void asked.push(input as never) });
    const lists = () => asked.splice(0).filter((one) => one.kind === 'app.booking-list');
    const tell = (ref: string, before: Row | null, after: Row, more: { cause?: 'settled' } = {}) => {
      const { table } = s.w.targetOf(ref);
      return watch.onRecordEvent({ connectionId: s.h.connectionId, table, action: before === null ? 'create' : 'update', entity: { connectionId: s.h.connectionId, table: table.id, pk: { id: after['id'] }, label: '' }, before, after, origin: 'bulk', ...more });
    };
    const { session, holder } = await full({}, at('2027-01-28T18:00:00Z'));
    const [taken] = await s.bookings(`session_id = ${s.keyOf(session)}`);
    // Nobody waits: a freed place is no list's.
    await tell('bookings', taken!, { ...taken, state: 'cancelled' });
    expect(lists()).toEqual([]);
    const lena = await holds();
    await s.wait(session, lena);
    await tell('bookings', null, taken!);
    await tell('bookings', taken!, { ...taken, state: 'attended' });
    await tell('sessions', session, { ...session, places: 2 }, { cause: 'settled' });
    await tell('sessions', session, { ...session, notes: 'Bring a towel' });
    expect(lists()).toEqual([]);
    await tell('bookings', taken!, { ...taken, state: 'cancelled' });
    await tell('bookings', { ...taken, state: 'held' }, taken!);
    await tell('sessions', session, { ...session, places: 2 });
    // …in another room, with other spots…
    await tell('sessions', session, { ...session, room_id: 99 });
    // …and before the mails that wait: there are few of these.
    expect(lists().map((one) => [one.payload.session, one.priority])).toEqual(Array.from({ length: 4 }, () => [s.keyOf(session), 1]));
    // The look itself costs little until there is a place to give.
    const turn = (opts = {}) => turnIn(s.at, s.w.targetOf('bookings').db, s.keyOf(session), opts);
    expect(await turn()).toBe(false);
    await s.cancel(session, holder, 'free');
    expect(await turn()).toBe(true);
    expect(await turn({ fresh: true })).toBe(true);
    expect(await s.move(session)).toMatchObject({ booked: 1 });
    expect(await turn()).toBe(false);
    // Somebody passed over with a place free: asked again by a full look, not by each minute's.
    const other = await full({ price: null }, at('2027-01-29T18:00:00Z'));
    await s.wait(other.session, await s.person());
    await s.cancel(other.session, other.holder, 'free');
    expect(await s.move(other.session)).toMatchObject({ passed: 1 });
    const db = s.w.targetOf('bookings').db;
    expect([await turnIn(s.at, db, s.keyOf(other.session)), await turnIn(s.at, db, s.keyOf(other.session), { fresh: true })]).toEqual([true, false]);
    clock(at('2027-01-29T16:00:00Z'));
    expect(await turnIn(s.at, db, s.keyOf(other.session), { fresh: true })).toBe(true);
  }, 60_000);

  it.skipIf(!available)('lets nobody but Adminium write a turn; the business sets who goes first', async () => {
    const { session, holder } = await full({}, at('2027-01-25T18:00:00Z'));
    const [first, second] = [await holds(), await holds()];
    await s.wait(session, first);
    clock(NOW + 1000);
    const { row } = await s.wait(session, second);
    const code = (run: Promise<unknown>) => run.then(() => 'ok', (error: { code?: string }) => error.code ?? String(error));
    expect(await code(s.w.create('waiting_list', { session_id: session['id'], person_id: holder['id'] }))).toBe('BOOK_DOOR_ONLY');
    for (const values of [{ state: 'booked' }, { state: 'left' }, { offer_until: iso(NOW + DAY) }, { joined_at: iso(NOW - DAY) }]) expect(await code(s.w.update('waiting_list', row['id'], values)), JSON.stringify(values)).toBe('BOOK_DOOR_ONLY');
    expect(await code(s.w.update('waiting_list', row['id'], { priority: 5 }))).toBe('ok');
    await s.cancel(session, holder, 'free');
    await s.move(session);
    expect(await states(session)).toEqual(['waiting', 'booked']);
  }, 60_000);
});
