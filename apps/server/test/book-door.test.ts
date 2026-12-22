// SPDX-License-Identifier: MIT
/**
 * A PLACE BOOKED BY WHAT A PERSON HOLDS, on every engine: a small studio
 * installed through the real installer, and the door's own functions over the
 * real write service. What a price add-on answers of a pack is proved with
 * that add-on; here it is memberships, single classes and free ones, the
 * races for a place, the cancels, the gate, and what Adminium does by itself.
 */
import { membershipsRepo } from '@adminium/meta';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { classStudio } from '../../../packages/manifest/test/class-studio-fixture.js';
import { cancelPlace } from '../src/book/cancel.js';
import { bookAt, type BookAt } from '../src/book/facts.js';
import { bookHome, guardiansOf, isGuardian, knowsOf, type BookHome } from '../src/book/home.js';
import { createBookKeepWatch, keepBookings } from '../src/book/keep.js';
import type { BookAsk } from '../src/book/judge.js';
import { bookPlace, BookRefused, lookAt } from '../src/book/place.js';
import { sheetOf } from '../src/book/sheet.js';
import type { Row } from '../src/crud/mask.js';
import { installInvoicing, LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';

// The release that reads the rule.
vi.mock('../src/version.js', async (load) => ({ ...(await load<typeof import('../src/version.js')>()), APP_VERSION: '0.4.9' }));

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

describe.each(LEGS)('a place in a class — %s', (dialect, available) => {
  let h: InvoicingHarness;
  let w: Awaited<ReturnType<typeof writerFor>>;
  let at: BookAt;
  let home: BookHome;
  let kind: Row;
  let room: Row;
  let plan: Row;
  let weekly: Row;
  let hour = 0;
  let people = 0;

  const iso = (moment: number) => new Date(moment).toISOString();
  const person = async (more: Row = {}) => {
    people += 1;
    return w.create('people', { name: `Person ${String(people)}`, email: `p${String(people)}@studio.test`, born_on: '1990-05-05', ...more });
  };
  /** A class at an hour of its own, weeks ahead. */
  const klass = async (more: Row = {}, starts = Math.floor(Date.now() / HOUR) * HOUR + 14 * DAY + (hour += 2) * HOUR) =>
    w.create('sessions', { kind_id: kind['id'], room_id: room['id'], places: 9, starts_at: iso(starts), ends_at: iso(starts + HOUR), cancel_until: iso(starts - 12 * HOUR), ...more });
  const member = async (who: Row, of: Row, more: Row = {}, start: Row = {}) => {
    const table = w.targetOf('memberships').table.id;
    const last = async () => Number((await h.rows(`SELECT MAX(id) AS id FROM ${h.real('memberships')}`))[0]!['id']);
    await h.rows(`INSERT INTO ${h.real('memberships')} (person_id, plan_id, email, status) VALUES (${String(who['id'])}, ${String(of['id'])}, 'x@x.test', 'active')`);
    const key = String(await last());
    const repo = membershipsRepo(h.meta);
    const made = await repo.start({ connectionId: h.connectionId, appKey: home.appKey, membersTable: table, customerKey: String(who['id']), way: 'link', provider: null, mode: 'live', planKey: String(of['id']), priceAmount: '89.00', currency: 'EUR', quantity: 1, status: 'active', memberKey: key, slotPerPlan: true, ...start } as never);
    if (!made.ok) throw new Error('that slot is taken');
    if (start['status'] === undefined) await repo.move(made.membership.id, made.membership.version, { status: 'active', paidThrough: Date.now() + 90 * DAY, ...more } as never);
    return made.membership.id;
  };
  const knows = (more: { paysOnline?: boolean } = {}) => knowsOf({ meta: h.meta, writes: w.writes }, at, w.targetOf('bookings').db, home, w.desk, more);
  let keys = 0;
  const book = async (session: Row, who: Row, ask: Partial<BookAsk> = {}, more: { caller?: Row; key?: string; total?: string; reason?: string; paysOnline?: boolean } = {}) =>
    bookPlace(
      { writes: w.writes, meta: h.meta },
      {
        at,
        db: w.targetOf('bookings').db,
        knows: await knows(more),
        who: { session: String(session['id']), person: String(who['id']), caller: String((more.caller ?? who)['id']) },
        ask: { by: 'door', want: { way: 'best' }, ...ask },
        context: ask.by === 'desk' ? w.desk : { ...w.desk, origin: 'public', actor: null },
        teller: { by: 'job' },
        key: more.key ?? `key-${String((keys += 1))}`,
        total: more.total,
        reason: more.reason,
        ...(more.caller === undefined ? {} : { mayBookFor: (trx: Parameters<typeof isGuardian>[1]) => isGuardian(at, trx, home, String(more.caller!['id']), String(who['id'])) }),
      },
    );
  const cancel = (session: Row, who: Row, accept: 'free' | 'late' = 'late', more: { asStudio?: boolean; excused?: boolean; reasonToShow?: boolean } = {}) =>
    cancelPlace({ writes: w.writes, meta: h.meta }, { at, db: w.targetOf('bookings').db, session: String(session['id']), person: String(who['id']), accept, context: w.desk, teller: { by: 'job' }, by: 'door', ...more });
  const said = (run: Promise<unknown>): Promise<string> => run.then(() => 'ok', (error: unknown) => (error instanceof BookRefused ? error.reason : ((error as { code?: string }).code ?? String(error))));
  const tally = (list: string[]) => Object.fromEntries([...new Set(list)].sort().map((one) => [one, list.filter((other) => other === one).length]));
  const bookings = (where: string) => h.rows(`SELECT * FROM ${h.real('bookings')} WHERE ${where} ORDER BY id`);
  const freeUntil = (id: unknown, moment: number) => h.rows(`UPDATE ${h.real('bookings')} SET free_until = '${iso(moment).slice(0, 19).replace('T', ' ')}' WHERE id = ${String(id)}`);
  const refunds: string[] = [];
  const keep = () =>
    keepBookings({ meta: h.meta, manager: h.manager, writes: w.writes, viewFor: async () => w.view, zoneOf: async () => 'Europe/Berlin', refund: async ({ row }) => void refunds.push(String(row['id'])) }, h.connectionId);

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, classStudio(), undefined, { 'customer/index.html': '<!doctype html><html></html>' }, { database: 'class_studio' });
    w = await writerFor(h, 'Europe/Berlin');
    const target = w.targetOf('bookings');
    at = bookAt({ connectionId: h.connectionId, view: w.view, dialect: target.dialect, zone: 'Europe/Berlin', table: target.table })!;
    home = (await bookHome(h.meta, at))!;
    kind = await w.create('kinds', { name: 'Yoga' });
    room = await w.create('rooms', { name: 'Hall' });
    plan = await w.create('membership_plans', { name: 'Unlimited', price: '89.00' });
    weekly = await w.create('membership_plans', { name: 'One a week', price: '39.00', per_week: 1 });
  }, 180_000);
  afterAll(async () => {
    if (available) await h.close();
  });

  it.skipIf(!available)('books with a membership, answers the same key again, and says a key of another class', async () => {
    const ada = await person();
    await member(ada, plan);
    const [one, two] = [await klass(), await klass()];
    const made = await book(one, ada, {}, { key: 'same' });
    expect(made).toMatchObject({ created: true, plan: { way: 'membership' } });
    expect(await book(one, ada, {}, { key: 'same' })).toMatchObject({ created: false, replayed: true });
    expect(await said(book(two, ada, {}, { key: 'same' }))).toBe('key');
    expect(await said(book(one, ada))).toBe('booked');
    const read = (await lookAt(at, w.targetOf('bookings').db, await knows(), { session: String(one['id']), person: String(ada['id']), caller: String(ada['id']) }, 'door'))!.read;
    expect(await sheetOf(at, w.targetOf('bookings').db, await knows(), read, { by: 'door' }, async () => true)).toMatchObject({ state: 'open', refusal: null, booking: { way: 'membership', name: 'Unlimited', late: false } });
  });

  it.skipIf(!available)('gives the last place to one of ten, and the online places to as many as there are', async () => {
    const crowd = await Promise.all(Array.from({ length: 10 }, () => person()));
    const last = await klass({ free: true, places: 1 });
    expect(tally(await Promise.all(crowd.map((who) => said(book(last, who)))))).toEqual({ full: 9, ok: 1 });
    const online = await klass({ free: true, places: 5, online_places: 4 });
    expect(tally(await Promise.all(crowd.slice(0, 8).map((who) => said(book(online, who)))))).toEqual({ full: 4, ok: 4 });
    expect(await said(book(online, crowd[8]!, { by: 'desk' }))).toBe('ok');
    expect(await said(book(online, crowd[9]!, { by: 'desk' }))).toBe('full');
  }, 60_000);

  it.skipIf(!available)('holds one person to one place, one class at a time and their classes a week, whatever is pressed at once', async () => {
    const lea = await person();
    const one = await klass({ free: true });
    expect(tally(await Promise.all(Array.from({ length: 8 }, () => said(book(one, lea)))))).toEqual({ booked: 7, ok: 1 });
    const monday = Date.parse('2030-03-04T09:00:00Z');
    const beside = [await klass({ free: true }, monday), await klass({ free: true }, monday + HOUR / 2)];
    expect(tally(await Promise.all(beside.map((session) => said(book(session, lea)))))).toEqual({ ok: 1, overlap: 1 });
    const ben = await person();
    await member(ben, weekly, { paidThrough: Date.parse('2031-01-01T00:00:00Z') });
    const week = [await klass({}, monday + 30 * HOUR), await klass({}, monday + 60 * HOUR)];
    expect(tally(await Promise.all(week.map((session) => said(book(session, ben)))))).toEqual({ ok: 1, week: 1 });
    expect(await said(book(await klass({}, monday + 8 * DAY), ben))).toBe('ok');
  }, 60_000);

  it.skipIf(!available)('gives everything back in time and starts a new booking; a late cancel stands and is taken back on its own row', async () => {
    const who = await person();
    await member(who, weekly);
    const session = await klass();
    await book(session, who);
    expect(await cancel(session, who, 'free')).toMatchObject({ late: false, gaveBack: { kind: 'count' }, already: false });
    expect(await cancel(session, who, 'free')).toMatchObject({ late: false, already: true });
    await book(session, who);
    const rows = await bookings(`person_id = ${String(who['id'])}`);
    expect(rows.map((row) => row['state'])).toEqual(['cancelled', 'booked']);
    await freeUntil(rows[1]!['id'], Date.now() - HOUR);
    const late = cancel(session, who, 'free');
    await expect(late).rejects.toMatchObject({ reason: 'late', params: { loses: { kind: 'count', mark: true, fee: null } } });
    expect(await cancel(session, who, 'late', { reasonToShow: true })).toMatchObject({ late: true, gaveBack: null });
    expect((await bookings(`id = ${String(rows[1]!['id'])}`))[0]!['asked_at']).not.toBeNull();
    // It used up the week, for every other class of it.
    const same = Date.parse(String((session['starts_at'] as Date).toISOString?.() ?? session['starts_at']));
    expect(await said(book(await klass({}, same + HOUR), who))).toBe('week');
    expect(await book(session, who)).toMatchObject({ created: false, plan: { back: String(rows[1]!['id']) } });
    expect(await bookings(`person_id = ${String(who['id'])} AND state = 'booked'`)).toHaveLength(1);
  }, 60_000);

  it.skipIf(!available)('holds a single class until it is paid, at the price shown, twice at most', async () => {
    const who = await person();
    const priced = () => klass({ price: '34.00' });
    const single = { want: { way: 'single' as const } };
    const first = await priced();
    expect(await said(book(first, who, single, { paysOnline: true, total: '30.00' }))).toBe('total');
    expect((await book(first, who, single, { paysOnline: true, total: '34' })).row['state']).toBe('held');
    expect(await said(book(await priced(), who, single, { paysOnline: true }))).toBe('ok');
    expect(await said(book(await priced(), who, single, { paysOnline: true }))).toBe('held');
    expect(await said(book(await priced(), who, single, {}))).toBe('pays-off');
    expect(await said(book(await priced(), await person({ born_on: null }), single, { paysOnline: true }))).toBe('ok');
    expect(await said(book(await priced(), await person({ minor: true }), single, { paysOnline: true }))).toBe('minor');
    // Its payment moves it on, as a payment moves any row: that is no new place.
    const paid = await person();
    const { row: waits } = await book(await priced(), paid, single, { paysOnline: true });
    await w.update('bookings', waits['id'], { state: 'booked' }, { origin: 'payment', hops: 0, actor: null, request: null });
    for (const state of ['no_show', 'attended']) await w.update('bookings', waits['id'], { state }, { origin: 'automation', hops: 0, actor: null, request: null });
    expect((await bookings(`id = ${String(waits['id'])}`))[0]!['state']).toBe('attended');
    // Let go, and not held again on that class.
    expect((await cancel(first, who)).row['state']).toBe('lapsed');
    expect(await said(book(first, who, single, { paysOnline: true }))).toBe('held');
    expect((await book(await priced(), who, { by: 'desk', ...single })).row['state']).toBe('booked');
  }, 60_000);

  it.skipIf(!available)('lets a guardian book for a child while the link holds, by the child’s own membership', async () => {
    const [mum, child, stranger] = [await person(), await person({ minor: true, born_on: '2015-01-01' }), await person()];
    const link = await w.create('guardian_links', { guardian_id: mum['id'], child_id: child['id'], state: 'active', guardian_at: iso(Date.now()), child_at: iso(Date.now()) });
    await member(child, plan);
    await member(mum, plan);
    const session = await klass();
    expect(await said(book(session, child, {}, { caller: stranger }))).toBe('person');
    expect((await book(session, child, {}, { caller: mum })).row).toMatchObject({ way: 'membership' });
    expect(await guardiansOf(at, w.targetOf('bookings').db, home, String(child['id']))).toEqual([String(mum['id'])]);
    await w.update('guardian_links', link['id'], { state: 'ended' });
    expect(await said(book(await klass(), child, {}, { caller: mum }))).toBe('person');
  }, 60_000);

  it.skipIf(!available)('gives a spot to one of two, and none that is out of order', async () => {
    const bikes = await w.create('rooms', { name: `Bikes ${String(hour)}`, pick_spot: true });
    const spots = [await w.create('spots', { room_id: bikes['id'], number: 1 }), await w.create('spots', { room_id: bikes['id'], number: 2 })].map((row) => String(row['id']));
    const session = await klass({ free: true, room_id: bikes['id'] });
    const two = [await person(), await person()];
    expect(tally(await Promise.all(two.map((who) => said(book(session, who, { spot: spots[0]! })))))).toEqual({ ok: 1, 'spot-taken': 1 });
    await w.create('spot_blocks', { spot_id: spots[1], from_on: '2020-01-01' });
    expect(await said(book(session, await person(), { spot: spots[1]! }))).toBe('spot');
    expect(await said(book(session, await person()))).toBe('spot-needed');
  }, 60_000);

  it.skipIf(!available)('keeps every other writer out, and lets what is not booking go on', async () => {
    const who = await person();
    const [one, two] = [await klass({ free: true }), await klass({ free: true })];
    const code = (run: Promise<unknown>) => run.then(() => 'ok', (error: { code?: string }) => error.code ?? String(error));
    expect(await code(w.create('bookings', { session_id: one['id'], person_id: who['id'], way: 'free' }))).toBe('BOOK_DOOR_ONLY');
    const { row } = await book(one, who);
    for (const values of [{ session_id: two['id'] }, { way: 'single' }, { payer_id: null }, { refilled: true }, { reason: 'x' }]) expect(await code(w.update('bookings', row['id'], values)), JSON.stringify(values)).toBe('BOOK_DOOR_ONLY');
    expect(await code(w.update('people', who['id'], { blocked_until: iso(Date.now() + DAY) }))).toBe('BOOK_DOOR_ONLY');
    expect(await code(w.update('people', who['id'], { name: 'Another name' }))).toBe('ok');
    expect(await code(w.update('bookings', row['id'], { state: 'late_cancelled', excused: true }))).toBe('ok');
    expect(await code(w.update('bookings', row['id'], { state: 'booked' }))).toBe('BOOK_DOOR_ONLY');
    // What it took was given back: nothing makes it stand again.
    const other = await book(two, who);
    await freeUntil(other.row['id'], Date.now() - HOUR);
    await cancel(two, who);
    await h.rows(`UPDATE ${h.real('bookings')} SET refilled = ${dialect === 'postgres' ? 'true' : '1'}, gives_back = 1, stands = NULL WHERE id = ${String(other.row['id'])}`);
    expect(await code(w.update('bookings', other.row['id'], { state: 'booked' }))).toBe('BOOK_DOOR_ONLY');
  }, 60_000);

  it.skipIf(!available)('closes everybody on a class called off, a late cancel too, though some book as it happens', async () => {
    const crowd = await Promise.all(Array.from({ length: 8 }, () => person()));
    const session = await klass({ free: true, places: 20 });
    const early = await person();
    const { row } = await book(session, early);
    await freeUntil(row['id'], Date.now() - HOUR);
    await cancel(session, early);
    const [off, ...out] = await Promise.all([said(w.update('sessions', session['id'], { state: 'cancelled' })), ...crowd.map((who) => said(book(session, who)))]);
    expect(off).toBe('ok');
    expect(out.every((one) => one === 'ok' || one === 'closed')).toBe(true);
    const done = await keep();
    expect(done.closed).toBe(1 + out.filter((one) => one === 'ok').length);
    expect((await bookings(`session_id = ${String(session['id'])}`)).every((one) => one['state'] === 'class_cancelled' && one['stands'] === null)).toBe(true);
    expect(await keep()).toMatchObject({ closed: 0, refused: 0 });
  }, 60_000);

  // (SQLite has one writer at a time: nobody waits inside a save there.)
  it.skipIf(!available || dialect === 'sqlite')('books nobody whose save waited while the class was called off', async () => {
    const [who, session] = [await person(), await klass({ free: true })];
    const other = (await (await h.twin()).manager.data(h.connectionId)).db;
    let letGo = () => {};
    const held = new Promise<void>((resolve) => (letGo = resolve));
    let has = () => {};
    const holds = new Promise<void>((resolve) => (has = resolve));
    const off = other.transaction().execute(async (trx) => {
      await sql.raw(`UPDATE ${h.real('sessions')} SET state = 'cancelled' WHERE id = ${String(session['id'])}`).execute(trx);
      has();
      await held;
    });
    await holds;
    const pressed = said(book(session, who));
    await new Promise((resolve) => setTimeout(resolve, 400));
    letGo();
    await off;
    expect(await pressed).toBe('closed');
    expect(await bookings(`session_id = ${String(session['id'])}`)).toEqual([]);
  }, 60_000);

  it.skipIf(!available)('gives a late cancel back once its place is taken for good, and only one that was needed', async () => {
    const [late, taker, second] = [await person(), await person(), await person()];
    await member(late, weekly);
    const full = await klass({ free: false, places: 1 });
    const { row } = await book(full, late);
    await freeUntil(row['id'], Date.now() - HOUR);
    await cancel(full, late);
    await member(taker, plan);
    const filler = await book(full, taker);
    expect(filler.plan!.fills).toBe(String(row['id']));
    expect((await keep()).refilled).toBe(0);
    // The taker gives it up in time: it was never filled. The next one is the one that fills it.
    await cancel(full, taker, 'free');
    await member(second, plan);
    const again = await book(full, second);
    expect(again.plan!.fills).toBe(String(row['id']));
    await freeUntil(again.row['id'], Date.now() - HOUR);
    expect((await keep()).refilled).toBe(1);
    expect((await bookings(`id = ${String(row['id'])}`))[0]).toMatchObject({ state: 'late_cancelled', stands: null });
    // It gave its place up for good: the week is free again, and a new booking is a new row.
    expect(await said(book(full, late))).toBe('full');
  }, 60_000);

  it.skipIf(!available)('asks for a single class’s price back once it is filled again', async () => {
    const [late, taker] = [await person(), await person()];
    const full = await klass({ price: '34.00', places: 1 });
    const { row } = await book(full, late, { by: 'desk', want: { way: 'single' } });
    await freeUntil(row['id'], Date.now() - HOUR);
    await cancel(full, late);
    const next = await book(full, taker, { by: 'desk', want: { way: 'single' } });
    await freeUntil(next.row['id'], Date.now() - HOUR);
    await keep();
    expect(refunds).toContain(String(row['id']));
  }, 60_000);

  it.skipIf(!available)('cancels what is booked past the end of a membership, not what comes before it, nor for a late payment', async () => {
    const [ends, owes] = [await person(), await person()];
    const [one, two] = [await member(ends, plan), await member(owes, plan)];
    const now = Date.now();
    const [before, after] = [await klass({}, now + 5 * DAY), await klass({}, now + 40 * DAY)];
    for (const who of [ends, owes]) for (const session of [before, after]) await book(session, who);
    const repo = membershipsRepo(h.meta);
    const move = async (id: string, values: Row) => repo.move(id, (await repo.get(id))!.version, values as never);
    await move(one, { status: 'cancelling', cancelAtPeriodEnd: true, paidThrough: now + 20 * DAY });
    await move(two, { status: 'past_due' });
    expect((await keep()).ended).toBe(1);
    expect((await bookings(`person_id = ${String(ends['id'])}`)).map((row) => row['state'])).toEqual(['booked', 'cancelled']);
    expect((await bookings(`person_id = ${String(owes['id'])}`)).map((row) => row['state'])).toEqual(['booked', 'booked']);
  }, 60_000);

  it.skipIf(!available)('says when a membership begins, cancels what falls into its pause and keeps what comes after', async () => {
    const [later, rests] = [await person(), await person()];
    const now = Date.now();
    await member(later, plan, {}, { status: 'scheduled', startsAt: now + 10 * DAY });
    await expect(book(await klass(), later)).rejects.toMatchObject({ reason: 'starts', params: { at: new Date(now + 10 * DAY).toISOString() } });
    const id = await member(rests, plan);
    const [before, within, after] = [await klass({}, now + 5 * DAY), await klass({}, now + 15 * DAY), await klass({}, now + 35 * DAY)];
    for (const session of [before, within, after]) await book(session, rests);
    const repo = membershipsRepo(h.meta);
    const move = async (values: Row) => repo.move(id, (await repo.get(id))!.version, values as never);
    await move({ pauseFrom: now + 10 * DAY, pauseUntil: now + 30 * DAY });
    expect((await keep()).ended).toBe(1);
    const states = async () => (await bookings(`person_id = ${String(rests['id'])}`)).map((row) => row['state']);
    expect(await states()).toEqual(['booked', 'cancelled', 'booked']);
    // Told twice, or looked at again while it rests: nothing more goes.
    await move({ status: 'paused', paidThrough: now - DAY });
    expect((await keep()).ended).toBe(0);
    expect(await said(book(await klass({}, now + 16 * DAY), rests))).not.toBe('ok');
    await move({ status: 'ended' });
    expect((await keep()).ended).toBe(2);
    expect(await states()).toEqual(['cancelled', 'cancelled', 'cancelled']);
  }, 60_000);

  it.skipIf(!available)('looks at the bookings as soon as a membership is told to have ended', async () => {
    const asked: unknown[] = [];
    const watch = createBookKeepWatch({ viewFor: async () => w.view, enqueue: async (input) => void asked.push(input) });
    await watch.onMembershipChange({ connectionId: h.connectionId });
    expect(asked).toMatchObject([{ kind: 'app.bookings', payload: { connectionId: h.connectionId } }]);
  });

  it.skipIf(!available)('says on the person until when their marks stop them, and takes it off again', async () => {
    const who = await person();
    const session = await klass({ free: true });
    const { row } = await book(session, who);
    const mark = () => w.create('marks', { person_id: who['id'], booking_id: row['id'], made_at: iso(Date.now()) });
    await mark();
    expect((await keep()).blocks).toBe(0);
    const second = await mark();
    expect((await keep()).blocks).toBe(1);
    const next = await klass({ free: true });
    expect(await said(book(next, who))).toBe('blocked');
    expect(await said(book(next, who, { by: 'desk', override: new Set(['block']) }))).toBe('override');
    expect(await said(book(next, who, { by: 'desk', override: new Set(['block']) }, { reason: 'was ill' }))).toBe('ok');
    await w.update('marks', second['id'], { counts: false });
    expect((await keep()).blocks).toBe(1);
    expect((await h.rows(`SELECT blocked_until FROM ${h.real('people')} WHERE id = ${String(who['id'])}`))[0]!['blocked_until']).toBeNull();
  }, 60_000);

  it.skipIf(!available)('lets somebody in who walks in after the start', async () => {
    const who = await person();
    const session = await klass({ free: true }, Date.now() - HOUR / 4);
    expect(await said(book(session, who))).toBe('started');
    expect((await book(session, who, { by: 'desk' })).row['state']).toBe('attended');
  }, 60_000);
});
