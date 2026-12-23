// SPDX-License-Identifier: MIT
/**
 * A SPOT OUT OF ORDER IS NO FREE PLACE. Where a class's room has its spots
 * picked, a place nobody can stand on is not counted as free: the class is
 * full, its list opens, and nobody is booked, moved up or offered a place that
 * is not there. Back in order, the place is free again and the list moves.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { createBookKeepWatch } from '../src/book/keep.js';
import { turnIn } from '../src/book/list.js';
import { lookAt } from '../src/book/place.js';
import { sheetOf } from '../src/book/sheet.js';
import type { Row } from '../src/crud/mask.js';
import { DAY, HOUR, iso, openStudio, type Studio } from './book-studio.helpers.js';
import { LEGS } from './invoicing-install.helpers.js';

// The release that reads the rule.
vi.mock('../src/version.js', async (load) => ({ ...(await load<typeof import('../src/version.js')>()), APP_VERSION: '0.4.11' }));

/** Thursday 14 January 2027, 15:40 in Hamburg. */
const NOW = Date.parse('2027-01-14T14:40:00Z');
const FOREVER = { from_on: '2020-01-01' };

describe.each(LEGS)('spots out of order — %s', (dialect, available) => {
  let s: Studio;
  let evening = 0;
  const clock = (moment: number) => vi.setSystemTime(moment);
  const db = () => s.w.targetOf('bookings').db;
  const holds = async () => {
    const who = await s.person();
    await s.member(who, s.plan);
    return who;
  };
  /** A room of its own with so many spots, and a class in it on an evening of its own. */
  const hall = async (spots: number, more: Row = {}) => {
    const room = await s.w.create('rooms', { name: 'Reformers', pick_spot: true });
    const at: Row[] = [];
    for (let number = 1; number <= spots; number += 1) at.push(await s.w.create('spots', { room_id: room['id'], number }));
    const starts = Date.parse('2027-01-15T18:00:00Z') + (evening += 1) * DAY;
    const klass = (values: Row = {}, days = 0) => s.klass({ places: spots, room_id: room['id'], price: '34.00', list_until: iso(starts + days * DAY - 2 * HOUR), cancel_until: iso(starts + days * DAY - 12 * HOUR), ...more, ...values }, starts + days * DAY);
    return { room, spots: at, klass, starts, session: await klass() };
  };
  const fill = async (session: Row, spots: readonly Row[]) => {
    const people: Row[] = [];
    for (const spot of spots) {
      const who = await holds();
      await s.book(session, who, { spot: s.keyOf(spot) });
      people.push(who);
    }
    return people;
  };
  const out = (spot: Row, more: Row = FOREVER) => s.w.create('spot_blocks', { spot_id: spot['id'], ...more });
  const back = async (block: Row) => void (await s.w.update('spot_blocks', block['id'], { until_on: '2020-01-02' }));
  const sheet = async (session: Row, who: Row, by: 'door' | 'desk' = 'door') => {
    const knows = await s.knows();
    const looked = (await lookAt(s.at, db(), knows, { session: s.keyOf(session), person: s.keyOf(who), caller: s.keyOf(who) }, by))!;
    return sheetOf(s.at, db(), knows, looked.read, { by }, async () => false);
  };
  const inside = async (session: Row) => (await s.bookings(`session_id = ${s.keyOf(session)} AND state IN ('held', 'booked')`)).map((row) => String(row['spot_id']));

  beforeAll(async () => {
    if (!available) return;
    s = await openStudio(dialect);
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

  it.skipIf(!available)('is full with the last spot out: at the door, at the desk and on the list, and open again when it is back', async () => {
    const { session, spots } = await hall(10);
    await fill(session, spots.slice(0, 9));
    const block = await out(spots[9]!);
    const [lena, tim] = [await holds(), await holds()];
    const seen = await sheet(session, lena);
    expect([seen.state, seen.list?.on, seen.spots?.out.map((one) => one.id)]).toEqual(['full', true, [s.keyOf(spots[9]!)]]);
    expect((await sheet(session, lena, 'desk')).state).toBe('full');
    for (const ask of [{ by: 'door' }, { by: 'desk' }, { by: 'desk', spot: s.keyOf(spots[9]!) }] as const) expect(await s.said(s.book(session, tim, ask)), JSON.stringify(ask)).toBe('full');
    // She waits, and nothing is booked or offered to her meanwhile.
    expect((await s.wait(session, lena)).joined).toBe(true);
    expect(await s.move(session)).toMatchObject({ booked: 0, offered: 0, passed: 0 });
    expect(await inside(session)).toHaveLength(9);
    await back(block);
    expect((await sheet(session, tim)).state).toBe('open');
    // The list first, whoever presses.
    expect(await s.said(s.book(session, tim, { spot: s.keyOf(spots[9]!) }, { first: true }))).toBe('full');
    expect((await s.line(session)).map((row) => row['state'])).toEqual(['booked']);
    expect(await inside(session)).toContain(s.keyOf(spots[9]!));
  }, 120_000);

  it.skipIf(!available)('keeps a place for whoever stands on a spot that breaks: the desk moves them, and nobody has their other spot', async () => {
    const { session, spots } = await hall(3);
    const [anna] = await fill(session, spots.slice(0, 2));
    await out(spots[0]!);
    const lena = await holds();
    // Two spots work and two people come: the free one is Anna's to move to.
    expect(await s.said(s.book(session, lena, { spot: s.keyOf(spots[2]!) }))).toBe('full');
    expect((await s.wait(session, lena)).joined).toBe(true);
    expect(await s.move(session)).toMatchObject({ booked: 0 });
    await s.cancel(session, anna!, 'free');
    expect(await s.move(session)).toMatchObject({ booked: 1 });
    expect((await inside(session)).sort()).toEqual([s.keyOf(spots[1]!), s.keyOf(spots[2]!)].sort());
  }, 120_000);

  it.skipIf(!available)('counts only what is out on the class’s own day, and never more places than the class has', async () => {
    const { session, spots, klass, starts } = await hall(3);
    const day = iso(starts).slice(0, 10);
    const next = await klass({}, 1);
    await out(spots[0]!, { from_on: day, until_on: day });
    const who = await holds();
    const free = async (one: Row) => {
      let n = 0;
      for (; n < 9; n += 1) if ((await s.said(s.book(one, await holds(), { spot: { prefer: null } }))) !== 'ok') break;
      return n;
    };
    expect([await free(session), await free(next)]).toEqual([2, 3]);
    // Raised past its spots, the class has no more than its spots; lowered, no more than its places.
    await s.w.update('sessions', next['id'], { places: 5 });
    expect(await s.said(s.book(next, who))).toBe('full');
    const small = await klass({ places: 1 }, 2);
    expect(await free(small)).toBe(1);
  }, 120_000);

  it.skipIf(!available)('offers a place only where there is one to stand on', async () => {
    const { session, spots } = await hall(3);
    const [first] = await fill(session, spots.slice(0, 2));
    await out(spots[2]!);
    for (let i = 0; i < 3; i += 1) await s.wait(session, await s.person());
    // The minute's look sees no place to give.
    expect(await turnIn(s.at, db(), s.keyOf(session))).toBe(false);
    expect(await s.move(session)).toMatchObject({ offered: 0 });
    await s.cancel(session, first!, 'free');
    await Promise.all(Array.from({ length: 4 }, () => s.move(session)));
    const offered = (await s.line(session)).filter((row) => row['state'] === 'offered');
    expect(offered.map((row) => String(row['spot_id']))).toEqual([s.keyOf(spots[0]!)]);
  }, 120_000);

  it.skipIf(!available)('holds many presses at once to the spots there are, as they go out and come back', async () => {
    const { session, spots } = await hall(10);
    await fill(session, spots.slice(0, 4));
    const blocks = [await out(spots[8]!), await out(spots[9]!)];
    const crowd = await Promise.all(Array.from({ length: 12 }, () => holds()));
    // Four spots work and are free: twelve press for any of them.
    const said = await Promise.all(crowd.map((who) => s.said(s.book(session, who, { spot: { prefer: null } }))));
    expect(said.every((one) => ['ok', 'full', 'CAPACITY_BUSY', 'WRITE_CONFLICT'].includes(one)), JSON.stringify(said)).toBe(true);
    for (const who of crowd) await s.said(s.book(session, who, { spot: { prefer: null } }));
    const taken = await inside(session);
    expect([taken.length, new Set(taken).size]).toEqual([8, 8]);
    for (const spot of spots.slice(8)) expect(taken).not.toContain(s.keyOf(spot));
    // Three wait; both spots come back while the list moves and strangers press.
    const inNow = new Set((await s.bookings(`session_id = ${s.keyOf(session)} AND state = 'booked'`)).map((row) => String(row['person_id'])));
    const waiting = crowd.filter((who) => !inNow.has(s.keyOf(who))).slice(0, 3);
    for (const who of waiting) {
      expect((await s.wait(session, who)).joined).toBe(true);
      clock(Date.now() + 1000);
    }
    const strangers = await Promise.all(Array.from({ length: 5 }, () => holds()));
    await Promise.all([...blocks.map((block) => back(block)), ...Array.from({ length: 3 }, () => s.said(s.move(session))), ...strangers.map((who) => s.said(s.book(session, who, { spot: { prefer: null } }, { first: true })))]);
    await s.move(session);
    const after = await s.bookings(`session_id = ${s.keyOf(session)} AND state = 'booked'`);
    expect([after.length, new Set(after.map((row) => String(row['spot_id']))).size]).toEqual([10, 10]);
    const people = after.map((row) => String(row['person_id']));
    for (const who of waiting.slice(0, 2)) expect(people).toContain(s.keyOf(who));
  }, 180_000);

  it.skipIf(!available)('is looked at when a spot is back, where somebody waits', async () => {
    const asked: { kind: string; payload: { session?: string } }[] = [];
    const watch = createBookKeepWatch({ viewFor: async () => s.w.view, manager: s.h.manager, enqueue: async (input) => void asked.push(input as never) });
    const lists = () => asked.splice(0).flatMap((one) => (one.kind === 'app.booking-list' ? [one.payload.session] : [])).sort();
    const tell = (ref: string, action: 'create' | 'update' | 'delete', before: Row | null, after: Row | null) => {
      const { table } = s.w.targetOf(ref);
      return watch.onRecordEvent({ connectionId: s.h.connectionId, table, action, entity: { connectionId: s.h.connectionId, table: table.id, pk: { id: (after ?? before)!['id'] }, label: '' }, before, after, origin: 'dashboard' });
    };
    const { room, session, spots, klass } = await hall(2);
    const [second, quiet] = [await klass({}, 40), await klass({}, 41)];
    for (const one of [session, second]) await fill(one, spots.slice(0, 1));
    const block = await out(spots[1]!);
    const lena = await holds();
    for (const one of [session, second]) await s.wait(one, lena);
    await tell('spot_blocks', 'create', null, block);
    expect(lists()).toEqual([]);
    const both = [s.keyOf(session), s.keyOf(second)].sort();
    await tell('spot_blocks', 'update', block, { ...block, until_on: '2020-01-02' });
    expect(lists()).toEqual(both);
    await tell('spot_blocks', 'delete', block, null);
    expect(lists()).toEqual(both);
    await tell('spots', 'create', null, spots[1]!);
    expect(lists()).toEqual(both);
    await tell('rooms', 'update', { ...room, pick_spot: true }, { ...room, pick_spot: false });
    expect(lists()).toEqual(both);
    await tell('rooms', 'update', room, { ...room, name: 'Bikes' });
    // Another room's spot is nobody's here.
    await tell('spots', 'create', null, { ...spots[1]!, room_id: s.room['id'] });
    expect(lists()).toEqual([]);
    expect(await s.move(quiet)).toMatchObject({ booked: 0 });
  }, 120_000);

  it.skipIf(!available)('writes on each class ahead how many of its room’s spots can be used, where the rule names a column for it', async () => {
    const own = await openStudio(dialect, (manifest) => {
      manifest['compatibility'] = { ...(manifest['compatibility'] as Row), minAdminiumVersion: '0.4.11' };
      const { tables } = manifest['requiredSchema'] as { tables: { ref: string; columns: Row[]; book?: { spot: Row } }[] };
      tables.find((table) => table.ref === 'sessions')!.columns.push({ ref: 'spots_usable', type: 'int', nullable: true });
      tables.find((table) => table.ref === 'bookings')!.book!.spot['usable'] = 'spots_usable';
    });
    try {
      const room = await own.w.create('rooms', { name: 'Bikes', pick_spot: true });
      const spots = [];
      for (const number of [1, 2, 3]) spots.push(await own.w.create('spots', { room_id: room['id'], number }));
      const [ahead, over, hall] = [await own.klass({ room_id: room['id'] }), await own.klass({ room_id: room['id'] }, NOW - DAY), await own.klass()];
      const said = async () => (await own.h.rows(`SELECT id, spots_usable FROM ${own.h.real('sessions')} WHERE id IN (${[ahead, over, hall].map(own.keyOf).join(', ')}) ORDER BY id`)).map((row) => (row['spots_usable'] === null ? null : Number(row['spots_usable'])));
      expect((await own.keep()).usable).toBe(1);
      expect(await said()).toEqual([3, null, null]);
      const block = await own.w.create('spot_blocks', { spot_id: spots[0]!['id'], from_on: '2020-01-01' });
      expect([(await own.keep()).usable, await said()]).toEqual([1, [2, null, null]]);
      // Nothing changed: nothing written.
      expect((await own.keep()).usable).toBe(0);
      await own.w.update('spot_blocks', block['id'], { until_on: '2020-01-02' });
      await own.keep();
      expect(await said()).toEqual([3, null, null]);
      await own.w.update('sessions', ahead['id'], { room_id: own.room['id'] });
      await own.keep();
      expect(await said()).toEqual([null, null, null]);
      // Adminium's own figure: nobody else writes it.
      expect(await own.w.update('sessions', ahead['id'], { spots_usable: 9 }).then(() => 'ok', (error: { code?: string }) => error.code)).toBe('BOOK_DOOR_ONLY');
    } finally {
      await own.h.close();
    }
  }, 180_000);
});
