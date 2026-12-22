// SPDX-License-Identifier: MIT
/**
 * WHAT COMES BACK, AND TO WHOM, when people try to get more of it: a late
 * cancel taken back and given up again, a place that passes through several
 * hands, a class moved to another day, a pack withdrawn from after somebody was
 * let in, and more bookings than one look reads at a time.
 */
import { membershipsRepo } from '@adminium/meta';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { keepBookings, settleSale, type KeepDeps } from '../src/book/keep.js';
import { bookPlace } from '../src/book/place.js';
import type { Row } from '../src/crud/mask.js';
import { DAY, HOUR, iso, openStudio, type Studio } from './book-studio.helpers.js';
import { LEGS } from './invoicing-install.helpers.js';

// The release that reads the rule.
vi.mock('../src/version.js', async (load) => ({ ...(await load<typeof import('../src/version.js')>()), APP_VERSION: '0.4.9' }));

const at = (text: string) => Date.parse(text);
/** Thursday 14 January 2027, 15:40 in Hamburg. */
const NOW = at('2027-01-14T14:40:00Z');
type Doc = Record<string, unknown>;

describe.each(LEGS)('what comes back — %s', (dialect, available) => {
  let s: Studio;
  let hour = 0;
  const clock = (moment: number) => vi.setSystemTime(moment);
  const holds = async (more: Row = {}) => {
    const who = await s.person(more);
    await s.member(who, s.plan);
    return who;
  };
  /** A class at an hour of its own from the 20th on, free to cancel until twelve hours before. */
  const klass = (more: Row = {}, starts = at('2027-01-20T18:00:00Z') + (hour += 2) * HOUR) => s.klass({ list_until: iso(starts - 2 * HOUR), cancel_until: iso(starts - 12 * HOUR), ...more }, starts);
  const rowsOf = (session: Row) => s.bookings(`session_id = ${s.keyOf(session)}`);
  const rowOf = async (session: Row, who: Row) => (await rowsOf(session)).filter((row) => String(row['person_id']) === s.keyOf(who)).at(-1)!;
  const over = { cancel_until: iso(NOW - HOUR) };

  beforeAll(async () => {
    if (!available) return;
    s = await openStudio(dialect, (manifest) => {
      const tables = (manifest['requiredSchema'] as { tables: { ref: string; columns: Doc[] }[] }).tables;
      tables.find((table) => table.ref === 'orders')!.columns.push({ ref: 'used', type: 'int', default: 0 });
      tables.push({ ref: 'booking_codes', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'booking_id', type: 'fk', references: 'bookings' }, { ref: 'typed', type: 'text', maxLength: 40, nullable: true }, { ref: 'pack', type: 'int', nullable: true }] });
    });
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

  it.skipIf(!available)('a late cancel taken back stays late, also when the waiting list takes it back', async () => {
    const session = await klass({ places: 1 }, at('2027-01-15T18:00:00Z'));
    const [anna, friend] = [await holds(), await holds()];
    await s.book(session, anna);
    await s.wait(session, friend);
    clock(at('2027-01-15T09:00:00Z'));
    expect((await s.cancel(session, anna, 'late')).late).toBe(true);
    expect(await s.move(session)).toMatchObject({ booked: 1 });
    clock(at('2027-01-15T09:01:00Z'));
    await s.wait(session, anna);
    expect((await s.cancel(session, friend, 'free')).late).toBe(false);
    expect(await s.move(session)).toMatchObject({ booked: 1 });
    expect(await rowOf(session, anna)).toMatchObject({ state: 'booked', free_until: null });
    expect(await s.said(s.cancel(session, anna, 'free'))).toBe('late');
    expect(await s.cancel(session, anna, 'late')).toMatchObject({ late: true, gaveBack: null });
  }, 60_000);

  it.skipIf(!available)('who takes a late cancel back takes the place of whoever cancelled late meanwhile, and those are given back', async () => {
    const session = await klass({ places: 1, ...over });
    const [anna, carl] = [await holds(), await holds()];
    await s.book(session, anna);
    await s.cancel(session, anna, 'late');
    await s.book(session, carl);
    await s.cancel(session, carl, 'late');
    await s.book(session, anna);
    const [a, c] = [await rowOf(session, anna), await rowOf(session, carl)];
    expect([String(a['fills']), c['fills']]).toEqual([String(c['id']), null]);
    await s.cancel(session, anna, 'late');
    await s.keep();
    // Carl's place was taken by Anna, hers by nobody.
    expect([(await rowOf(session, anna))['gives_back'], (await rowOf(session, carl))['gives_back']].map(Number)).toEqual([0, 1]);
  }, 60_000);

  it.skipIf(!available)('a place that passed through four hands gives back all but the last', async () => {
    const session = await klass({ places: 1, ...over });
    const [one, two, three] = [await holds(), await holds(), await holds()];
    for (const who of [one, two, three]) {
      await s.book(session, who);
      await s.cancel(session, who, 'late');
    }
    // The second takes theirs back: the third's place now, and whom the second had replaced is replaced by the third.
    await s.book(session, two);
    await s.keep();
    await s.keep();
    expect(await Promise.all([one, two, three].map(async (who) => Number((await rowOf(session, who))['gives_back'])))).toEqual([1, 0, 1]);
  }, 60_000);

  it.skipIf(!available)('more places than before: a late cancel nobody replaced is not given back, whoever comes from the list', async () => {
    const session = await klass({ places: 2, ...over });
    const [a, b, c] = [await holds(), await holds(), await holds()];
    await s.book(session, a);
    await s.book(session, b);
    await s.wait(session, c);
    await s.cancel(session, a, 'late');
    await s.w.update('sessions', session['id'], { places: 6 });
    expect(await s.move(session)).toMatchObject({ booked: 1 });
    expect((await rowOf(session, c))['fills']).toBeNull();
  }, 60_000);

  it.skipIf(!available)('a class moved to a later day is free to cancel as late for whoever moved up from the list', async () => {
    const starts = at('2027-01-15T18:00:00Z') + 5 * HOUR;
    const session = await klass({ places: 1 }, starts);
    const [first, up] = [await holds(), await holds()];
    await s.book(session, first);
    await s.wait(session, up);
    await s.cancel(session, first, 'free');
    await s.move(session);
    const later = starts + 3 * DAY;
    await s.w.update('sessions', session['id'], { starts_at: iso(later), ends_at: iso(later + HOUR), cancel_until: iso(later - 12 * HOUR) });
    clock(starts + DAY);
    expect(await s.cancel(session, up, 'free')).toMatchObject({ late: false });
  }, 60_000);

  it.skipIf(!available)('a walk-in whose check-in was lost with the server is checked in by the same press again', async () => {
    const session = await s.klass({ places: 3 }, NOW - 10 * 60_000);
    const who = await holds();
    let lost = 0;
    const writes = {
      ...s.w.writes,
      update: (input: Parameters<typeof s.w.writes.update>[0]) => {
        lost += 1;
        return lost === 1 ? Promise.reject(new Error('the server stopped here')) : s.w.writes.update(input);
      },
    };
    const press = async () => bookPlace({ ...s.deps, writes }, { at: s.at, db: s.w.targetOf('bookings').db, knows: await s.knows(), who: { session: s.keyOf(session), person: s.keyOf(who), caller: s.keyOf(who) }, ask: { by: 'desk', want: { way: 'best' } }, context: s.w.desk, teller: { by: 'job' }, key: 'walk-in-key' });
    await expect(press()).rejects.toThrow('the server stopped here');
    expect(await rowOf(session, who)).toMatchObject({ state: 'booked' });
    expect(await press()).toMatchObject({ created: false, replayed: true, row: { state: 'attended' } });
    expect(await press()).toMatchObject({ replayed: true, row: { state: 'attended' } });
    expect(await rowsOf(session)).toHaveLength(1);
  }, 60_000);

  it.skipIf(!available)('somebody the studio blocked books for nobody, a child of theirs neither', async () => {
    const [mum, kid] = [await s.person(), await holds({ minor: true, born_on: '2015-01-01' })];
    await s.w.create('guardian_links', { guardian_id: mum['id'], child_id: kid['id'], state: 'active', guardian_at: iso(NOW - DAY), child_at: iso(NOW - DAY), office_at: iso(NOW - DAY) });
    expect(await s.said(s.book(await klass(), kid, {}, { caller: mum }))).toBe('ok');
    await s.w.update('people', mum['id'], { state: 'blocked' });
    expect(await s.said(s.book(await klass(), kid, {}, { caller: mum }))).toBe('person');
    // The child by themself still may.
    expect(await s.said(s.book(await klass(), kid))).toBe('ok');
  }, 60_000);

  it.skipIf(!available)('a rehearsal of the checkout offers nobody a place who could not pay for it', async () => {
    const session = await klass({ places: 1, price: '34.00' });
    const [holder, waits, owner] = [await holds(), await s.person(), await s.person()];
    await s.book(session, holder);
    await s.wait(session, waits);
    await s.cancel(session, holder, 'free');
    await s.said(s.book(session, owner, { want: { way: 'single' } }, { first: true, paysOnline: true, paysLive: false }));
    expect((await s.line(session))[0]).toMatchObject({ state: 'waiting', offered_at: null });
  }, 60_000);

  it.skipIf(!available)('every booking of a membership that ended is cancelled, however many are booked ahead in however many classes', async () => {
    const [table, people, classes] = [s.h.real('bookings'), s.h.real('people'), s.h.real('sessions')];
    const old = await holds();
    const first = await klass();
    await s.book(first, old);
    const [booking] = await rowsOf(first);
    const q = (name: string) => (dialect === 'mysql' ? `\`${name}\`` : `"${name}"`);
    const copy = (from: Row, without: string[]) => {
      const kept = Object.keys(from).filter((column) => !['id', ...without].includes(column));
      return { into: kept.map(q).join(', '), from: kept.map((column) => `x.${q(column)}`).join(', ') };
    };
    const [stored] = await s.h.rows(`SELECT * FROM ${classes} WHERE id = ${s.keyOf(first)}`);
    for (let i = 0; i < 520; i += 130) await s.h.rows(`INSERT INTO ${people} (name, email, born_on, state) VALUES ${Array.from({ length: 130 }, (_, j) => `('f${String(i + j)}', 'f${String(i + j)}@x.test', '1990-01-01', 'active')`).join(',')}`);
    // 520 bookings of 260 classes, all of them older than the one that has to go.
    const c = copy(stored!, []);
    await s.h.rows(`INSERT INTO ${classes} (${c.into}) SELECT ${c.from} FROM ${classes} x, (SELECT id FROM ${people} WHERE email LIKE 'f%@x.test' ORDER BY id LIMIT 260) p WHERE x.id = ${s.keyOf(first)}`);
    const ids = { p: (await s.h.rows(`SELECT id FROM ${people} WHERE email LIKE 'f%@x.test' ORDER BY id`)).map((row) => String(row['id'])), c: (await s.h.rows(`SELECT id FROM ${classes} WHERE id > ${s.keyOf(first)} ORDER BY id`)).map((row) => String(row['id'])) };
    const b = copy(booking!, ['person_id', 'session_id', 'client_key']);
    // One more has to go, in the 251st class of the first lot.
    const inside = await s.person();
    const two = [await s.member(inside, s.plan)];
    for (let i = 0; i < 520; i += 1) {
      if (i === 250) await s.book({ id: ids.c[250]! }, inside);
      await s.h.rows(`INSERT INTO ${table} (person_id, session_id, ${b.into}) SELECT ${ids.p[i]!}, ${ids.c[i % 260]!}, ${b.from} FROM ${table} x WHERE x.id = ${String(booking!['id'])}`);
    }
    const leaver = await s.person();
    two.push(await s.member(leaver, s.plan));
    const soon = await s.klass({}, at('2027-01-19T06:00:00Z'));
    await s.book(soon, leaver);
    const repo = membershipsRepo(s.h.meta);
    for (const one of two) await repo.move(one, (await repo.get(one))!.version, { status: 'ended', endedAt: Date.now() } as never);
    expect((await s.keep()).ended).toBe(2);
    expect((await s.bookings(`person_id = ${s.keyOf(inside)}`))[0]).toMatchObject({ state: 'cancelled' });
    expect(await rowOf(soon, leaver)).toMatchObject({ state: 'cancelled' });
    await s.h.rows(`DELETE FROM ${table} WHERE person_id IN (SELECT id FROM ${people} WHERE email LIKE 'f%@x.test')`);
  }, 180_000);

  it.skipIf(!available)('what is used of a pack is a class that has begun, and one the person was let in to before', async () => {
    const idOf = (ref: string) => s.w.targetOf(ref).table.id;
    const bookings = s.w.targetOf('bookings').table.table;
    const was = { book: bookings.book!, adjust: bookings.adjust };
    // The rule of a studio that sells packs, with the add-on that keeps them played by the test.
    bookings.book = { ...was.book, way: { ...was.book.way, values: { ...was.book.way.values, pack: 'pack' } }, pack: { sold: { table: idOf('order_lines'), for: 'for_person_id', order: { column: 'order_id', table: idOf('orders'), buyer: 'person_id', gone: { column: 'state', in: ['returned'] }, used: 'used' } } } };
    try {
      const buyer = await s.person();
      const order = await s.w.create('orders', { person_id: buyer['id'], state: 'paid' });
      const product = await s.w.create('products', { name: 'Five Classes' });
      const line = await s.w.create('order_lines', { order_id: order['id'], product_id: product['id'] });
      const pack = { id: '7', holder: 'k', name: 'Five', left: 5, of: 5, until: null, status: 'issued', sale: { table: s.w.writes.refOf(s.h.connectionId, idOf('order_lines')), row: s.keyOf(line) } };
      const writes = { ...s.w.writes, packsOf: async () => ({ held: async () => [pack], cover: async () => [] }) };
      const deps = { meta: s.h.meta, manager: s.h.manager, writes, viewFor: async () => s.w.view, zoneOf: async () => 'Europe/Berlin' } as unknown as KeepDeps;
      const paid = async (starts: number, state: string) => {
        const session = await s.klass({ free: true }, starts);
        const { row } = await s.book(session, buyer, starts <= NOW ? { by: 'desk' } : {});
        await s.h.rows(`UPDATE ${s.h.real('bookings')} SET way = 'pack', state = '${state}' WHERE id = ${String(row['id'])}`);
        await s.h.rows(`INSERT INTO ${s.h.real('booking_codes')} (booking_id, pack) VALUES (${String(row['id'])}, 7)`);
      };
      const used = async () => Number((await s.h.rows(`SELECT used FROM ${s.h.real('orders')} WHERE id = ${s.keyOf(order)}`))[0]!['used']);
      // Only the look reads the add-on's columns; nothing here asks it for a price.
      const look = async <T>(run: () => Promise<T>): Promise<T> => {
        bookings.adjust = { codes: { table: idOf('booking_codes'), via: 'booking_id', typed: 'typed', voucher: 'pack' } } as never;
        try {
          return await run();
        } finally {
          Object.assign(bookings, { adjust: was.adjust });
        }
      };
      const target = s.w.targetOf('orders');
      const settle = () => look(() => settleSale(deps, { connectionId: s.h.connectionId, view: s.w.view, db: target.db, dialect: target.dialect, zone: 'Europe/Berlin', table: target.table, key: s.keyOf(order) }));
      await paid(NOW + 30 * HOUR, 'booked');
      await look(() => keepBookings(deps, s.h.connectionId));
      expect(await used()).toBe(0);
      // Let in days before it begins: used, by the minute's look and by a withdrawal at that moment.
      await paid(NOW + 3 * DAY, 'attended');
      await settle();
      expect(await used()).toBe(1);
      await s.h.rows(`UPDATE ${s.h.real('orders')} SET used = 0 WHERE id = ${s.keyOf(order)}`);
      expect((await look(() => keepBookings(deps, s.h.connectionId))).used).toBe(1);
      expect(await used()).toBe(1);
      // The other begins, and no look has been taken since.
      clock(NOW + 30 * HOUR);
      await settle();
      expect(await used()).toBe(2);
    } finally {
      bookings.book = was.book;
      Object.assign(bookings, { adjust: was.adjust });
    }
  }, 60_000);
});
