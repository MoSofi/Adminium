// SPDX-License-Identifier: MIT
/**
 * A MOVE THAT HANDS A VALUE OVER, on SQLite, Postgres and MySQL, tried as the
 * people of a rota: a lead approves that two people swap their shifts, that
 * somebody takes a free one, that somebody lets one go — and the shifts
 * change in the save that approves it, or nothing does.
 *
 *  - an approval on an old screen, and the second of two approvals for one
 *    shift, find another person there and are refused;
 *  - whoever approves needs the change of every shift it makes: the update of
 *    the table, the place they lead, the columns their role writes;
 *  - each shift is a save of its own: its history, its totals, and nobody in
 *    two shifts on one day — asked of both together, so a straight swap never
 *    stands in its own way.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.17' }));

import { moverMayChange } from '../src/crud/mover.js';
import type { WriteContext, WriteTarget } from '../src/crud/write-context.js';
import { createWriteService } from '../src/crud/write-service.js';
import { writeStores } from '../src/crud/write-stores.js';
import { createPayableSources } from '../src/payments/payables.js';
import { runTimedMoves } from '../src/states/timed-moves.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

type Doc = Record<string, unknown>;
const en = (text: string) => ({ 'en-US': text });
const id = { ref: 'id', type: 'int', role: 'pk' };
const fk = (ref: string, references: string, more: Doc = {}) => ({ ref, type: 'fk', references, ...more });
const maybe = { nullable: true };
const user = (ref: string) => ({ ref, type: 'text', maxLength: 64, nullable: true, rules: { staff: true } });
const own = { reach: 'own' };
const grants = (table: string, ...actions: string[]) => actions.map((action) => `table:@${table}:${action}`);

/** A rota of two places. `limit`: a member has a number of shifts at most, in place of one a day. */
function rota(limit = false): Doc {
  const byPlace = [{ through: { table: 'place_leads', link: 'place_id', on: 'place_id', user: 'user_id' } }];
  const notTheTwo = ['from_member.user_id', 'to_member.user_id'];
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'rota',
    name: 'Rota',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'MIT',
    description: { key: 'mft.rota.desc', fallback: 'A rota.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: '0.4.17', engines: ['postgres', 'mysql', 'sqlite'] },
    navGroups: [{ key: 'work', label: en('Work'), order: 1 }],
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'places', columns: [id, { ref: 'name', type: 'text', maxLength: 40 }] },
        { ref: 'place_leads', columns: [id, fk('place_id', 'places'), user('user_id')] },
        {
          ref: 'members',
          columns: [
            id,
            { ref: 'name', type: 'text', maxLength: 40 },
            user('user_id'),
            { ref: 'most', type: 'int', default: 9 },
            { ref: 'most_hours', type: 'int', default: 999 },
            { ref: 'hours', type: 'int', default: 0, rules: { rollup: { from: 'shifts', via: 'member_id', sum: 'hours', balance: { column: 'hours_left', of: 'most_hours' }, cap: true } } },
            { ref: 'hours_left', type: 'int', nullable: true },
          ],
        },
        {
          ref: 'shifts',
          belongs: byPlace,
          ...(limit
            ? { capacity: { kind: 'parent', via: 'member_id', size: { column: 'most' }, countWhere: { column: 'state', values: ['assigned'] }, lockBy: 'member_id' } }
            : { occupies: { resource: 'member_id', day: 'day', countWhere: { column: 'state', values: ['assigned'] } } }),
          columns: [
            id,
            fk('place_id', 'places'),
            fk('member_id', 'members', maybe),
            { ref: 'day', type: 'date' },
            { ref: 'hours', type: 'int', default: 0 },
            { ref: 'note', type: 'text', maxLength: 80, nullable: true },
            { ref: 'state', type: 'enum', enum: ['open', 'assigned', 'done'], default: 'open' },
          ],
          states: { column: 'state', initial: 'open', moves: { open: ['assigned'], assigned: ['open', 'done'] } },
        },
        {
          ref: 'requests',
          columns: [
            id,
            { ref: 'kind', type: 'enum', enum: ['swap', 'take', 'drop'], default: 'swap' },
            fk('shift_id', 'shifts', maybe),
            fk('other_shift_id', 'shifts', maybe),
            fk('from_member', 'members', maybe),
            fk('to_member', 'members', maybe),
            { ref: 'settles', type: 'date', nullable: true },
            { ref: 'state', type: 'enum', enum: ['asked', 'approved', 'refused'], default: 'asked', rules: { changes: [{ to: ['approved'], from: ['asked'], notBy: notTheTwo }] } },
          ],
          states: {
            column: 'state',
            initial: 'asked',
            moves: { asked: ['approved', 'refused'] },
            // An app may let a request nobody answered go through on a day.
            timed: [{ from: 'asked', to: 'approved', at: { column: 'settles', time: '12:00' } }],
            effects: [
              { on: { to: 'approved' }, where: [{ column: 'kind', eq: 'swap' }], exchange: { column: 'member_id', between: [{ via: 'shift_id', holds: 'from_member' }, { via: 'other_shift_id', holds: 'to_member' }], while: ['assigned'] } },
              { on: { to: 'approved' }, where: [{ column: 'kind', eq: 'take' }], hand: { via: 'shift_id', column: 'member_id', holds: null, gives: 'from_member', while: ['open'], set: { state: 'assigned' } } },
              { on: { to: 'approved' }, where: [{ column: 'kind', eq: 'drop' }], hand: { via: 'shift_id', column: 'member_id', holds: 'from_member', gives: null, while: ['assigned'], set: { state: 'open' } } },
            ],
          },
        },
      ],
    },
    roles: [
      { key: 'lead', name: 'Lead', permissions: ['app:@:staff', ...grants('members', 'read'), ...grants('shifts', 'read', 'update'), ...grants('requests', 'read', 'update')], limits: { shifts: { rows: { read: own, update: own } }, members: { readable: ['name'] } } },
      { key: 'office', name: 'Office', permissions: ['app:@:staff', ...grants('shifts', 'read'), ...grants('requests', 'read', 'update')] },
      { key: 'notes', name: 'Notes', permissions: ['app:@:staff', ...grants('shifts', 'read', 'update'), ...grants('requests', 'read', 'update')], limits: { shifts: { writable: ['note'] } } },
    ],
    pages: [{ ref: 'rota-shifts', template: 'page-crud', title: { key: 't.p', fallback: 'Shifts' }, nav: { group: 'work', icon: 'list', order: 1 }, bindings: { rows: 'shifts' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  };
}

/** Jon, Mia and Tom; and the two places, North led by Lena, South by Kai. */
const [JON, MIA, TOM] = [1, 2, 3];
const [NORTH, SOUTH] = [1, 2];

describe.each(LEGS)('a value handed over in the save that approves it [%s]', (dialect, available) => {
  describe.skipIf(!available)('one shift a day', () => {
    let s: WholeServer;
    let next = 0;
    const real = (ref: string) => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const insert = async (ref: string, values: Record<string, string | number | null>) => {
      next += 1;
      const row = { id: next, ...values };
      await s.rows(`INSERT INTO ${real(ref)} (${Object.keys(row).join(', ')}) VALUES (${Object.values(row).map((value) => (value === null ? 'NULL' : typeof value === 'number' ? String(value) : `'${value}'`)).join(', ')})`);
      return next;
    };
    const shift = (member: number | null, day: string, more: Record<string, string | number | null> = {}) => insert('shifts', { place_id: NORTH, member_id: member, day, hours: 8, state: member === null ? 'open' : 'assigned', ...more });
    const swap = (a: number, b: number, from: number | null = JON, to: number | null = MIA) => insert('requests', { kind: 'swap', shift_id: a, other_shift_id: b, from_member: from, to_member: to, state: 'asked' });
    const approve = (who: string, request: number, more: Doc = {}) => s.change(who, 'requests', request, { state: 'approved', ...more });
    /** Whose a shift is, and its state. */
    const at = async (shiftId: number) => {
      const [row] = await s.rows(`SELECT member_id, state FROM ${real('shifts')} WHERE id = ${String(shiftId)}`);
      return `${row!['member_id'] === null ? 'nobody' : ['', 'Jon', 'Mia', 'Tom'][Number(row!['member_id'])]!} ${String(row!['state'])}`;
    };
    const stateOf = async (request: number) => String((await s.rows(`SELECT state FROM ${real('requests')} WHERE id = ${String(request)}`))[0]!['state']);
    const reason = (res: Awaited<ReturnType<typeof approve>>) => (res.json() as { error: { details: { reason?: string; column?: string } } }).error.details;
    const hours = async (member: number) => Number((await s.rows(`SELECT hours FROM ${real('members')} WHERE id = ${String(member)}`))[0]!['hours']);

    beforeAll(async () => {
      s = await wholeServer(dialect, rota(), { people: { lena: ['lead'], kai: ['lead'], olga: ['office'], nina: ['notes'], jon: ['lead'] } });
      await s.rows(`INSERT INTO ${real('places')} (id, name) VALUES (1, 'North'), (2, 'South')`);
      await s.rows(`INSERT INTO ${real('place_leads')} (id, place_id, user_id) VALUES (1, 1, '${s.ids['lena']!}'), (2, 2, '${s.ids['kai']!}'), (3, 1, '${s.ids['jon']!}')`);
      await s.rows(`INSERT INTO ${real('members')} (id, name, user_id, most, hours) VALUES (1, 'Jon', '${s.ids['jon']!}', 9, 0), (2, 'Mia', NULL, 9, 0), (3, 'Tom', NULL, 9, 0)`);
    }, 240_000);
    afterAll(async () => {
      await s?.close();
    });
    beforeEach(async () => {
      await s.rows(`DELETE FROM ${real('requests')}`);
      await s.rows(`DELETE FROM ${real('shifts')}`);
    });

    it('swaps two shifts of one day, with their totals, and keeps the history of both', async () => {
      const early = await shift(JON, '2027-03-01', { hours: 4 });
      const late = await shift(MIA, '2027-03-01', { hours: 8 });
      const request = await swap(early, late);
      const res = await approve('lena', request);
      expect(said(res), res.body).toBe('ok');
      expect([await at(early), await at(late), await stateOf(request)]).toEqual(['Mia assigned', 'Jon assigned', 'approved']);
      expect([await hours(JON), await hours(MIA)]).toEqual([8, 4]);
      const kept = await s.meta.db.selectFrom('adminium_audit_log').selectAll().where('action', '=', 'record.update').execute();
      const shifts = kept.filter((row) => JSON.stringify(row).includes(s.t('shifts')) && JSON.stringify(row).includes('member_id'));
      expect(shifts).toHaveLength(2);
      expect(shifts.every((row) => JSON.stringify(row).includes(s.ids['lena']!))).toBe(true);
    });

    it('gives a free shift to who asks for it, and empties one somebody lets go', async () => {
      const free = await shift(null, '2027-03-02');
      const take = await insert('requests', { kind: 'take', shift_id: free, from_member: TOM, state: 'asked' });
      expect(said(await approve('lena', take))).toBe('ok');
      expect(await at(free)).toBe('Tom assigned');
      const drop = await insert('requests', { kind: 'drop', shift_id: free, from_member: TOM, state: 'asked' });
      expect(said(await approve('lena', drop))).toBe('ok');
      expect(await at(free)).toBe('nobody open');
      expect(await hours(TOM)).toBe(0);
      // A request refused hands nothing over.
      const again = await insert('requests', { kind: 'take', shift_id: free, from_member: TOM, state: 'asked' });
      expect(said(await s.change('lena', 'requests', again, { state: 'refused' }))).toBe('ok');
      expect(await at(free)).toBe('nobody open');
    });

    it('refuses an approval on an old screen: the shift went to somebody else meanwhile', async () => {
      const [a, b] = [await shift(JON, '2027-03-03'), await shift(TOM, '2027-03-04')];
      const request = await swap(a, b);
      const res = await approve('lena', request);
      expect(said(res)).toBe('409 EXCHANGE_STALE');
      expect(reason(res)).toMatchObject({ column: 'other_shift_id', reason: 'holds' });
      expect([await at(a), await at(b), await stateOf(request)]).toEqual(['Jon assigned', 'Tom assigned', 'asked']);
      // Whose the free shift was to be, and it is not free any more.
      const taken = await insert('requests', { kind: 'take', shift_id: b, from_member: JON, state: 'asked' });
      expect(said(await approve('lena', taken))).toBe('409 EXCHANGE_STALE');
      expect(await at(b)).toBe('Tom assigned');
    });

    it('refuses a shift that is over', async () => {
      const [a, b] = [await shift(JON, '2027-03-05'), await shift(MIA, '2027-03-06', { state: 'done' })];
      const res = await approve('lena', await swap(a, b));
      expect(said(res)).toBe('409 EXCHANGE_STALE');
      expect(reason(res)).toMatchObject({ column: 'other_shift_id', reason: 'state' });
      expect(await at(a)).toBe('Jon assigned');
    });

    it('gives one shift to one person when two leads approve two requests for it at once', async () => {
      for (let round = 0; round < 3; round += 1) {
        const free = await shift(null, `2027-04-0${String(round + 1)}`);
        const [tom, mia] = [await insert('requests', { kind: 'take', shift_id: free, from_member: TOM, state: 'asked' }), await insert('requests', { kind: 'take', shift_id: free, from_member: MIA, state: 'asked' })];
        const answers = await Promise.all([approve('lena', tom), approve('owner', mia)]);
        expect(answers.filter((one) => one.statusCode === 200), answers.map((one) => one.body).join('\n')).toHaveLength(1);
        expect(answers.filter((one) => one.statusCode === 409)).toHaveLength(1);
        const states = [await stateOf(tom), await stateOf(mia)];
        expect(await at(free)).toBe(states[0] === 'approved' ? 'Tom assigned' : 'Mia assigned');
        expect([...states].sort()).toEqual(['approved', 'asked']);
      }
    });

    it('swaps against each other at once without waiting on each other for good', async () => {
      const [a, b] = [await shift(JON, '2027-04-11'), await shift(MIA, '2027-04-12')];
      const [there, back] = [await swap(a, b), await swap(b, a, MIA, JON)];
      const answers = await Promise.all([approve('lena', there), approve('owner', back)]);
      expect(answers.map((one) => one.statusCode).sort(), answers.map((one) => one.body).join('\n')).toEqual([200, 409]);
      expect([await at(a), await at(b)]).toEqual(['Mia assigned', 'Jon assigned']);
    });

    it("refuses a lead's approval that reaches into a place they do not lead, whichever side it is", async () => {
      const [south, north] = [await shift(MIA, '2027-03-08', { place_id: SOUTH }), await shift(JON, '2027-03-09')];
      for (const request of [await swap(north, south), await swap(south, north, MIA, JON)]) {
        const res = await approve('lena', request);
        expect(said(res)).toBe('403 EXCHANGE_FORBIDDEN');
        expect(reason(res)).toMatchObject({ reason: 'not-reached' });
        expect([await at(north), await at(south), await stateOf(request)]).toEqual(['Jon assigned', 'Mia assigned', 'asked']);
      }
      // Kept out, they are not told either that the shift there is another person's by now.
      expect(said(await approve('lena', await swap(north, south, JON, TOM)))).toBe('403 EXCHANGE_FORBIDDEN');
      // The owner leads everything.
      expect(said(await approve('owner', await swap(north, south)))).toBe('ok');
    });

    it('is no way round a role: no update of the shifts, or none of the column', async () => {
      const [a, b] = [await shift(JON, '2027-03-10'), await shift(MIA, '2027-03-11')];
      const request = await swap(a, b);
      const office = await approve('olga', request);
      expect(said(office)).toBe('403 EXCHANGE_FORBIDDEN');
      expect(reason(office)).toMatchObject({ reason: 'no-update' });
      expect(said(await approve('nina', request))).toBe('403 COLUMN_FORBIDDEN');
      expect([await at(a), await at(b), await stateOf(request)]).toEqual(['Jon assigned', 'Mia assigned', 'asked']);
    });

    it('is not approved by one of the two: the column says who may', async () => {
      const [a, b] = [await shift(JON, '2027-03-12'), await shift(MIA, '2027-03-13')];
      expect(said(await approve('jon', await swap(a, b)))).toBe('403 COLUMN_FORBIDDEN');
      expect(await at(a)).toBe('Jon assigned');
    });

    it('puts nobody in two shifts on one day', async () => {
      const [a, b] = [await shift(JON, '2027-03-14'), await shift(MIA, '2027-03-15')];
      // Mia works on the 14th already, elsewhere.
      await shift(MIA, '2027-03-14', { place_id: SOUTH });
      const request = await swap(a, b);
      expect(said(await approve('lena', request))).toBe('409 BOOKING_TAKEN');
      expect([await at(a), await at(b), await stateOf(request)]).toEqual(['Jon assigned', 'Mia assigned', 'asked']);
      const free = await shift(null, '2027-03-15');
      expect(said(await approve('lena', await insert('requests', { kind: 'take', shift_id: free, from_member: MIA, state: 'asked' })))).toBe('409 BOOKING_TAKEN');
      expect(await at(free)).toBe('nobody open');
    });

    it('refuses a request that does not say between whom, or what', async () => {
      const [a, b] = [await shift(JON, '2027-03-16'), await shift(MIA, '2027-03-17')];
      const tries: [number, string][] = [
        [await swap(a, b, JON, null), 'nobody-named'],
        [await swap(a, b, JON, JON), 'same-value'],
        [await swap(a, a), 'same-row'],
        [await insert('requests', { kind: 'swap', shift_id: a, other_shift_id: null, from_member: JON, to_member: MIA, state: 'asked' }), 'no-row'],
      ];
      for (const [request, why] of tries) {
        const res = await approve('lena', request);
        expect(said(res)).toBe('409 EXCHANGE_STALE');
        expect(reason(res).reason).toBe(why);
        expect(await stateOf(request)).toBe('asked');
      }
      expect([await at(a), await at(b)]).toEqual(['Jon assigned', 'Mia assigned']);
    });

    it('is not made for many requests at once, where a day has to be held for each', async () => {
      const [a, b] = [await shift(JON, '2027-03-18'), await shift(MIA, '2027-03-19')];
      const request = await swap(a, b);
      const res = await s.send('lena', 'POST', `/api/v1/data/${s.connectionId}/${s.t('requests')}/bulk`, { action: 'update', ids: [String(request)], values: { state: 'approved' } });
      expect(res.body).toContain('CAPACITY_ONE_AT_A_TIME');
      expect([await at(a), await at(b), await stateOf(request)]).toEqual(['Jon assigned', 'Mia assigned', 'asked']);
    });

    it('shows a lead what an approval would do, and changes nothing', async () => {
      const [a, b, c] = [await shift(JON, '2027-03-21'), await shift(MIA, '2027-03-22'), await shift(TOM, '2027-03-23')];
      const [good, stale] = [await swap(a, b), await swap(a, c)];
      const look = (who: string, request: number) => s.send(who, 'POST', `/api/v1/data/${s.connectionId}/${s.t('requests')}/${String(request)}/dry-run`, { values: { state: 'approved' } });
      const shown = await look('lena', good);
      expect(said(shown), shown.body).toBe('ok');
      expect(said(await look('lena', stale))).toBe('409 EXCHANGE_STALE');
      expect(said(await look('olga', good))).toBe('403 EXCHANGE_FORBIDDEN');
      expect([await at(a), await at(b), await stateOf(good)]).toEqual(['Jon assigned', 'Mia assigned', 'asked']);
    });

    it('is made by Adminium itself where the app lets a request go through on a day, with nobody to ask', async () => {
      const [a, b] = [await shift(JON, '2027-03-24'), await shift(MIA, '2027-03-25')];
      const request = await insert('requests', { kind: 'swap', shift_id: a, other_shift_id: b, from_member: JON, to_member: MIA, state: 'asked', settles: '2026-03-20' });
      const run = async (when: string) => runTimedMoves({ meta: s.meta, manager: s.manager }, s.connectionId, {}, new Date(when));
      await run('2026-03-20T09:00:00Z');
      expect(await stateOf(request)).toBe('asked');
      await run('2026-03-20T15:00:00Z');
      expect([await at(a), await at(b), await stateOf(request)]).toEqual(['Mia assigned', 'Jon assigned', 'approved']);
    });

    it('set off by a record of money already moved, is judged as ever: made, or left out whole while the record stands', async () => {
      const { target } = (await createPayableSources({ meta: s.meta, manager: s.manager }).table(s.connectionId, s.t('requests')))!;
      const moved = async (request: number) => {
        const left = new Set<string>();
        const context: WriteContext = { origin: 'payment', hops: 0, actor: { kind: 'system', id: null, label: 'Refund' }, request: null, moneyMoved: { passed: [], left } };
        await createWriteService(writeStores(s.meta)).update({ target, pk: { id: request }, values: { state: 'approved' }, context, announce: async () => undefined });
        return [...left].map((one) => one.split(':')[0]);
      };
      const [a, b] = [await shift(JON, '2027-03-26', { hours: 9 }), await shift(MIA, '2027-03-27', { hours: 2 })];
      const good = await swap(a, b);
      expect(await moved(good)).toEqual([]);
      expect([await at(a), await at(b), await stateOf(good)]).toEqual(['Mia assigned', 'Jon assigned', 'approved']);
      // Refused before anything of it is written: the shift is another person's by now.
      const stale = await swap(a, b);
      expect(await moved(stale)).toEqual(['EXCHANGE_STALE']);
      expect([await at(a), await at(b), await stateOf(stale)]).toEqual(['Mia assigned', 'Jon assigned', 'approved']);
      // Refused once both shifts are written, by a total they climb into: neither stays changed, nor a total.
      const [c, d] = [await shift(JON, '2027-03-28', { hours: 9 }), await shift(TOM, '2027-03-29', { hours: 2 })];
      await s.rows(`UPDATE ${real('members')} SET most_hours = 3 WHERE id = ${String(TOM)}`);
      const before = [await hours(JON), await hours(TOM)];
      const over = await swap(c, d, JON, TOM);
      expect(await moved(over)).toEqual(['BALANCE_EXCEEDED']);
      expect([await at(c), await at(d), await stateOf(over)]).toEqual(['Jon assigned', 'Tom assigned', 'approved']);
      expect([await hours(JON), await hours(TOM)]).toEqual(before);
      await s.rows(`UPDATE ${real('members')} SET most_hours = 999 WHERE id = ${String(TOM)}`);
    });

    it('asks a visitor and a key, and nobody for what Adminium moves itself', async () => {
      const ask = moverMayChange(s.meta);
      const db = {} as WriteTarget['db'];
      const target = { connectionId: s.connectionId, table: { id: s.t('shifts') }, db } as unknown as WriteTarget;
      const change = { pk: { id: 1 }, before: { id: 1 }, values: { member_id: 2 } };
      expect(await ask(target, { kind: 'public', id: null, label: 'A visitor' }, change)).toEqual({ refused: 'no-update' });
      expect(await ask(target, { kind: 'api-key', id: 'gone', label: 'A key' }, change)).toEqual({ refused: 'no-update' });
      expect(await ask(target, null, change)).toEqual({ refused: 'no-update' });
      expect(await ask(target, { kind: 'system', id: null, label: 'Adminium' }, change)).toEqual({ refused: null });
    });
  });

  describe.skipIf(!available)('a number of shifts at most', () => {
    let s: WholeServer;
    const real = (ref: string) => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    beforeAll(async () => {
      s = await wholeServer(dialect, rota(true), {});
      await s.rows(`INSERT INTO ${real('places')} (id, name) VALUES (1, 'North')`);
      await s.rows(`INSERT INTO ${real('members')} (id, name, most, hours) VALUES (1, 'Jon', 1, 0), (2, 'Mia', 1, 0)`);
      await s.rows(`INSERT INTO ${real('shifts')} (id, place_id, member_id, day, hours, state) VALUES (1, 1, 1, '2027-03-01', 8, 'assigned'), (2, 1, 2, '2027-03-02', 8, 'assigned'), (3, 1, NULL, '2027-03-03', 8, 'open')`);
      await s.rows(`INSERT INTO ${real('requests')} (id, kind, shift_id, other_shift_id, from_member, to_member, state) VALUES (1, 'swap', 1, 2, 1, 2, 'asked'), (2, 'take', 3, NULL, 1, NULL, 'asked')`);
    }, 240_000);
    afterAll(async () => {
      await s?.close();
    });

    it('lets two people who are full swap, and gives neither one more', async () => {
      const more = await s.change('owner', 'requests', 2, { state: 'approved' });
      expect(said(more)).toBe('409 CAPACITY_FULL');
      const swapped = await s.change('owner', 'requests', 1, { state: 'approved' });
      expect(said(swapped), swapped.body).toBe('ok');
      const rows = await s.rows(`SELECT id, member_id FROM ${real('shifts')} ORDER BY id`);
      expect(rows.map((row) => (row['member_id'] === null ? null : Number(row['member_id'])))).toEqual([2, 1, null]);
    });
  });
});
