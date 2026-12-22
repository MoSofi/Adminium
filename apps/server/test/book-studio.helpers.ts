// SPDX-License-Identifier: MIT
/**
 * The small class studio (`class-studio-fixture`), installed for real on one
 * engine, with the booking door's own functions over the real write service:
 * what the tests of the door and of the waiting list book, cancel and wait
 * with. A test file that opens it says which release the server is
 * (`vi.mock('../src/version.js')`).
 */
import { membershipsRepo } from '@adminium/meta';

import { classStudio } from '../../../packages/manifest/test/class-studio-fixture.js';
import { cancelPlace } from '../src/book/cancel.js';
import { bookAt } from '../src/book/at.js';
import { bookHome, isGuardian, knowsOf } from '../src/book/home.js';
import type { BookAsk } from '../src/book/judge.js';
import { keepBookings } from '../src/book/keep.js';
import { firstInLine, joinList, leaveList, lineView, moveOn, WaitRefused, type ListInput } from '../src/book/list.js';
import { bookPlace, BookRefused, type BookDeps } from '../src/book/place.js';
import type { Row } from '../src/crud/mask.js';
import type { WriteContext } from '../src/crud/write-context.js';
import { installInvoicing, writerFor, type Dialect } from './invoicing-install.helpers.js';

export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
export const iso = (moment: number) => new Date(moment).toISOString();

export type Studio = Awaited<ReturnType<typeof openStudio>>;

export async function openStudio(dialect: Dialect, change: (manifest: ReturnType<typeof classStudio>) => void = () => undefined) {
  const manifest = classStudio();
  change(manifest);
  const h = await installInvoicing(dialect, manifest, undefined, { 'customer/index.html': '<!doctype html><html></html>' }, { database: 'class_studio' });
  const w = await writerFor(h, 'Europe/Berlin');
  const target = w.targetOf('bookings');
  const at = bookAt({ connectionId: h.connectionId, view: w.view, dialect: target.dialect, zone: 'Europe/Berlin', table: target.table })!;
  const home = (await bookHome(h.meta, at, target.db))!;
  const kind = await w.create('kinds', { name: 'Yoga' });
  const room = await w.create('rooms', { name: 'Hall' });
  const plan = await w.create('membership_plans', { name: 'Unlimited', price: '89.00' });
  const weekly = await w.create('membership_plans', { name: 'One a week', price: '39.00', per_week: 1 });
  let hour = 0;
  let people = 0;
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
  const deps: BookDeps = { writes: w.writes, meta: h.meta };
  const SYSTEM: WriteContext = { origin: 'automation', hops: 0, actor: { id: null, label: 'Bookings', kind: 'system' }, request: null };
  let keys = 0;
  const book = async (session: Row, who: Row, ask: Partial<BookAsk> = {}, more: { caller?: Row; key?: string; total?: string; reason?: string; paysOnline?: boolean; first?: boolean; paysLive?: boolean } = {}) =>
    bookPlace(
      { ...deps, ...(more.first === true ? { first: async (one) => firstInLine(deps, { ...one, home, knows: () => knows({ paysOnline: more.paysLive === true }) }) } : {}) },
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
  const input = async (more: { paysOnline?: boolean } = {}): Promise<ListInput> => ({ at, db: w.targetOf('bookings').db, knows: await knows(more), home, context: SYSTEM });
  const keyOf = (row: Row) => String(row['id']);
  const wait = async (session: Row, who: Row, caller: Row = who) =>
    joinList(deps, await input(), { session: keyOf(session), person: keyOf(who), caller: keyOf(caller) }, { by: 'door', teller: { by: 'job' }, ...(caller === who ? {} : { mayWaitFor: (trx: Parameters<typeof isGuardian>[1]) => isGuardian(at, trx, home, keyOf(caller), keyOf(who)) }) });
  const leave = async (session: Row, who: Row) => leaveList(deps, await input(), { session: keyOf(session), person: keyOf(who) }, { by: 'door', teller: { by: 'job' } });
  const move = async (session: Row, more: { paysOnline?: boolean; fresh?: boolean } = {}) => moveOn(deps, await input({ paysOnline: more.paysOnline ?? true }), keyOf(session), more);
  const line = async (session: Row) => h.rows(`SELECT * FROM ${h.real('waiting_list')} WHERE session_id = ${keyOf(session)} ORDER BY id`);
  const view = async (session: Row, who: Row) => lineView(at, w.targetOf('bookings').db, (await h.rows(`SELECT * FROM ${h.real('sessions')} WHERE id = ${keyOf(session)}`))[0]!, keyOf(who), Date.now());
  const said = (run: Promise<unknown>): Promise<string> => run.then(() => 'ok', (error: unknown) => (error instanceof BookRefused || error instanceof WaitRefused ? error.reason : ((error as { code?: string }).code ?? String(error))));
  const tally = (list: string[]) => Object.fromEntries([...new Set(list)].sort().map((one) => [one, list.filter((other) => other === one).length]));
  const bookings = (where: string) => h.rows(`SELECT * FROM ${h.real('bookings')} WHERE ${where} ORDER BY id`);
  /** A booking's own free moment set by hand, with its class's: the later of the two holds. */
  const freeUntil = async (id: unknown, moment: number) => {
    const at_ = iso(moment).slice(0, 19).replace('T', ' ');
    const [booking] = await h.rows(`SELECT session_id FROM ${h.real('bookings')} WHERE id = ${String(id)}`);
    await h.rows(`UPDATE ${h.real('bookings')} SET free_until = '${at_}' WHERE id = ${String(id)}`);
    await h.rows(`UPDATE ${h.real('sessions')} SET cancel_until = '${at_}' WHERE id = ${String(booking!['session_id'])}`);
  };
  const refunds: string[] = [];
  const keep = () =>
    keepBookings({ meta: h.meta, manager: h.manager, writes: w.writes, viewFor: async () => w.view, zoneOf: async () => 'Europe/Berlin', refund: async ({ row }) => void refunds.push(String(row['id'])) }, h.connectionId);

  return { h, w, at, home, kind, room, plan, weekly, person, klass, member, knows, deps, SYSTEM, book, cancel, input, keyOf, wait, leave, move, line, view, said, tally, bookings, freeUntil, refunds, keep };
}
