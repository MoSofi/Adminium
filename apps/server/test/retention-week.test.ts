// SPDX-License-Identifier: MIT
/**
 * The week a row is said ahead, attacked from both sides, on every engine.
 *
 * GOING ROUND IT: a period made shorter by a few days, a night that failed or
 * ran late, a file read in before somebody presses "Try again", everybody's
 * membership ended by a slip, a number given out again, a hold placed as rows
 * go.
 *
 * BEING STOPPED BY IT: more old rows every few days, rows the database refuses,
 * a clock that was far ahead for a night, a talk whose messages name it, a
 * short class whose rows wait for another's, a class one night is too short for.
 */
import { WORD_FLOORS } from '@adminium/manifest';
import { filesRepo, holdsRepo, importsRepo, NO_HELD_KEYS } from '@adminium/meta';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { addOnCredentialCryptoFromSecret } from '../src/add-ons/credential-crypto.js';
import { COUNTED_NOTICE } from '../src/retention/counted-first.js';
import { sweepRecordClasses, type ClassSweepDeps } from '../src/retention/record-classes.js';
import { TEST_SECRET } from './helpers.js';
import { forgetStarts, longInstalled, startsOf } from './record-classes.helpers.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

// The release that reads these words, whatever this checkout's own number still says.
vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: '0.4.9' }));

/** On, the half of the night a class counts or tells in is over at once: one page, and no more. */
const half = vi.hoisted(() => ({ over: false }));
vi.mock('../src/retention/pace.js', async (original) => {
  const pace = await original<typeof import('../src/retention/pace.js')>();
  return { ...pace, shareOf: (now: number, end: number, left: number) => (half.over && left === 2 ? now : pace.shareOf(now, end, left)) };
});

const id = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, nullable = true) => ({ ref, type: 'text', maxLength: 120, nullable });
const date = (ref: string) => ({ ref, type: 'date', nullable: true });
const fk = (ref: string, references: string, nullable = false) => ({ ref, type: 'fk', references, nullable });
const cls = (key: string, n: number, more: Record<string, unknown> = {}) => ({
  key,
  label: { 'en-US': key },
  tables: [key],
  person: { [key]: 'person_id' },
  keep: { n, unit: 'days', from: ['on_day'], ...more },
  then: 'delete',
});
const app = (): Record<string, unknown> => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'weekapp',
  name: 'Studio',
  version: '1.0.0',
  publisher: { id: 'local', name: 'Made here' },
  license: 'MIT',
  description: { key: 'd', fallback: 'Studio.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: WORD_FLOORS['recordClasses.while'] },
  requiredSchema: {
    prefixed: true,
    tables: [
      { ref: 'people', keyField: 'name', columns: [id, text('name', false)] },
      { ref: 'sales', columns: [id, fk('person_id', 'people'), date('on_day')] },
      { ref: 'bills', columns: [id, fk('sale_id', 'sales')] },
      { ref: 'slips', columns: [id, fk('person_id', 'people'), fk('sale_id', 'sales', true), date('on_day')] },
      { ref: 'visits', columns: [id, fk('person_id', 'people'), date('on_day')] },
      { ref: 'ratings', columns: [id, fk('person_id', 'people'), fk('visit_id', 'visits'), date('on_day')] },
      // Two tables of a class that name each other.
      { ref: 'talks', columns: [id, fk('person_id', 'people'), date('on_day'), fk('last_id', 'lines', true)] },
      { ref: 'lines', columns: [id, fk('person_id', 'people'), fk('talk_id', 'talks', true), date('on_day')] },
      { ref: 'passes', columns: [id, fk('person_id', 'people'), { ref: 'state', type: 'enum', enum: ['active', 'ended'], default: 'active' }, { ref: 'ended_on', type: 'timestamptz', nullable: true }] },
      { ref: 'notes', columns: [id, fk('person_id', 'people'), date('on_day')] },
    ],
  },
  recordClasses: [
    cls('sales', 100),
    { ...cls('talks', 100), tables: ['talks', 'lines'], person: { talks: 'person_id', lines: 'person_id' } },
    cls('slips', 200),
    cls('visits', 14),
    cls('ratings', 21),
    cls('notes', 30, { while: [{ table: 'passes', person: 'person_id', open: { column: 'state', in: ['active'] }, ended: 'ended_on' }] }),
  ],
  roles: [{ key: 'clerk', name: 'Clerk', permissions: ['table:@people:read', 'page:@week-people:view'] }],
  pages: [{ ref: 'week-people', template: 'page-crud', title: { key: 't', fallback: 'People' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'people' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
});

const DAY = 86_400_000;
const HOUR = 1 / 24;
const NOW = Date.now();
const dayOf = (day: number): string => new Date(NOW + day * DAY).toISOString().slice(0, 10);
/** A day long past, for a class of a hundred days. */
const OLD = -400;

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`the week rows are said ahead [${dialect}]`, () => {
    let s: WholeServer;
    let ada: number;
    const quoted = (ref: string): string => {
      const [schema, bare] = [s.t(ref).split('.')[0]!, s.t(ref).split('.').pop()!];
      return dialect === 'postgres' ? `"${schema}"."${bare}"` : bare;
    };
    const count = async (ref: string) => Number((await s.rows(`SELECT count(*) AS n FROM ${quoted(ref)}`))[0]!['n']);
    const ids = async (ref: string) => (await s.rows(`SELECT id FROM ${quoted(ref)} ORDER BY id`)).map((row) => Number(row['id']));
    const add = async (ref: string, rows: number, on: number): Promise<number[]> => {
      const had = new Set(await ids(ref));
      await s.rows(`INSERT INTO ${quoted(ref)} (person_id, on_day) VALUES ${Array.from({ length: rows }, () => `(${String(ada)}, '${dayOf(on)}')`).join(', ')}`);
      return (await ids(ref)).filter((one) => !had.has(one));
    };
    /** A row of the class of a hundred days that falls due on a night. */
    const dueOn = (day: number): number => day - 101;
    const night = async (day: number, more: Partial<ClassSweepDeps> = {}, only?: string) => {
      const out = await sweepRecordClasses(
        { meta: s.meta, crypto: addOnCredentialCryptoFromSecret(TEST_SECRET), manager: s.manager, ...more },
        NOW + day * DAY,
        NO_HELD_KEYS,
        only === undefined ? undefined : new Set([`${s.connectionId}/weekapp/${only}`]),
      );
      return Object.fromEntries(Object.entries(out).map(([key, value]) => [key.split('/').pop()!, value]));
    };
    /** A night in which the store of files can't be reached: every row that would go fails. */
    const failing = { files: { goingWith: () => Promise.reject(new Error('the store is away')) } } as unknown as Partial<ClassSweepDeps>;
    const start = async (key: string) => (await startsOf(s.meta))[`${s.connectionId}/weekapp/${key}`];
    const notices = async () => (await s.meta.db.selectFrom('adminium_notifications').select('id').where('kind', '=', COUNTED_NOTICE).execute()).length;
    const period = async (key: string, keep: unknown) => {
      const res = await s.send('owner', 'PUT', `/api/v1/privacy/records/classes/weekapp/${key}`, { keep, reason: 'Checked' });
      expect(res.statusCode, res.body).toBe(200);
    };
    /** A file read into a table, just before that moment. */
    const readIn = async (ref: string, day: number) => {
      const owner = await s.meta.db.selectFrom('adminium_users').select('id').executeTakeFirstOrThrow();
      const file = await filesRepo(s.meta).create({ filename: 'a.csv', mime: 'text/csv', sizeBytes: 1, sha256: 'f'.repeat(64), kind: 'import' });
      const made = await importsRepo(s.meta).create({ connectionId: s.connectionId, tableName: s.t(ref), requestedBy: owner.id, fileId: file.id, mapping: { columns: [] }, options: {} });
      const at = NOW + day * DAY - 3_600_000;
      await s.meta.db.updateTable('adminium_imports').set({ status: 'succeeded', startedAt: at, finishedAt: at }).where('id', '=', made.id).execute();
    };
    const instant = (day: number): string => `${dayOf(day)}${dialect === 'mysql' ? ' 10:00:00' : 'T10:00:00.000Z'}`;

    beforeAll(async () => {
      s = await wholeServer(dialect, app(), {});
      const res = await s.make('owner', 'people', { name: 'Ada' });
      expect(said(res), res.body).toBe('ok');
      ada = Number((res.json() as { data: { id: unknown } }).data.id);
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });
    beforeEach(async () => {
      half.over = false;
      await forgetStarts(s.meta);
      await longInstalled(s.meta, NOW);
      await s.rows('DROP TABLE IF EXISTS my_refs');
      await s.rows(`UPDATE ${quoted('talks')} SET last_id = NULL`);
      for (const ref of ['bills', 'slips', 'sales', 'ratings', 'visits', 'notes', 'passes', 'lines', 'talks']) await s.rows(`DELETE FROM ${quoted(ref)}`);
      await s.meta.db.deleteFrom('adminium_notifications').where('kind', '=', COUNTED_NOTICE).execute();
      await s.meta.db.deleteFrom('adminium_imports').execute();
    });

    it.each([31, 32, 33, 60])('lets everything a shorter period reaches wait, though it is only %i days old', async (ago) => {
      await add('sales', 500, -ago);
      await night(0);
      await period('sales', { n: 30, unit: 'days' });
      await night(0);
      await night(6);
      const waiting = await count('sales');
      const went = (await night(7))['sales'];
      await period('sales', null);
      expect([waiting, went]).toEqual([500, { action: 'delete', count: 500, failed: false }]);
    }, 120_000);

    it('starts the week anew when the period is made shorter again, with or without a night between', async () => {
      await add('sales', 50, -60);
      await night(0);
      await period('sales', { n: 30, unit: 'days' });
      await night(1);
      await period('sales', null);
      await night(8);
      await period('sales', { n: 30, unit: 'days' });
      await night(9);
      const after = await count('sales');
      await period('sales', null);
      expect(after).toBe(50);
    }, 120_000);

    it('takes after a night that failed what was said and what fell due, and no old row beside them', async () => {
      const kept = await add('sales', 500, OLD);
      await s.rows(`INSERT INTO ${quoted('bills')} (sale_id) VALUES ${kept.map((one) => `(${String(one)})`).join(',')}`);
      await add('sales', 1, dueOn(1));
      await night(0);
      expect((await night(1, failing))['sales']).toEqual({ action: 'delete', count: 0, failed: true });
      // Four hundred that nobody was told of, and the five hundred their bills let go.
      await add('sales', 400, -300);
      await s.rows(`DELETE FROM ${quoted('bills')}`);
      expect((await night(2))['sales']).toEqual({ action: 'delete', count: 1, failed: false });
      expect(await count('sales')).toBe(900);
      expect(await start('sales')).toMatchObject({ from: dayOf(9), rows: 900, why: 'many' });
    }, 120_000);

    it('takes nobody\'s notes whose pass a slip ended after a night that failed', async () => {
      await s.rows(`DELETE FROM ${quoted('people')} WHERE name = 'P'`);
      await s.rows(`INSERT INTO ${quoted('people')} (name) VALUES ${Array.from({ length: 40 }, () => "('P')").join(', ')}`);
      const people = (await s.rows(`SELECT id FROM ${quoted('people')} WHERE name = 'P' ORDER BY id`)).map((row) => Number(row['id']));
      await s.rows(`INSERT INTO ${quoted('notes')} (person_id, on_day) VALUES ${people.map((one) => `(${String(one)}, '${dayOf(OLD)}')`).join(', ')}`);
      await s.rows(`INSERT INTO ${quoted('passes')} (person_id, state, ended_on) VALUES ${people.map((one, at) => `(${String(one)}, ${at === 0 ? `'ended', '${instant(-300)}'` : "'active', NULL"})`).join(', ')}`);
      await night(0);
      expect((await night(7, failing))['notes']).toMatchObject({ failed: true });
      await s.rows(`UPDATE ${quoted('passes')} SET state = 'ended', ended_on = '${instant(-300)}'`);
      expect((await night(8))['notes']).toEqual({ action: 'delete', count: 1, failed: false });
      expect(await count('notes')).toBe(39);
    }, 120_000);

    it('takes at "Try again" no row of a file that was read in since the night', async () => {
      await add('sales', 10, dueOn(1));
      await night(0);
      await night(1, failing);
      await add('sales', 400, -300);
      await readIn('sales', 1 + 4 * HOUR);
      expect((await night(1 + 5 * HOUR, {}, 'sales'))['sales']).toEqual({ action: 'delete', count: 10, failed: false });
      expect(await count('sales')).toBe(400);
      expect(await start('sales')).toMatchObject({ rows: 400, why: 'import' });
    });

    it('leaves the links of a class that waits after its period was made shorter', async () => {
      await night(0);
      const [sale] = await add('sales', 1, dueOn(1));
      await s.rows(`INSERT INTO ${quoted('slips')} (person_id, sale_id, on_day) VALUES (${String(ada)}, ${String(sale)}, '${dayOf(-150)}')`);
      await period('slips', { n: 60, unit: 'days' });
      await night(1);
      const link = (await s.rows(`SELECT sale_id FROM ${quoted('slips')}`))[0]!['sale_id'];
      const both = [await count('sales'), await count('slips')];
      // Its week over, the slip goes, and the sale it held is said and goes after it.
      await night(8);
      expect([await count('sales'), await count('slips')]).toEqual([1, 0]);
      await night(9);
      await night(16);
      await period('slips', null);
      expect([Number(link), both, await count('sales')]).toEqual([sale, [1, 1], 0]);
    }, 120_000);

    it('keeps what is left to a hold the page places while rows go', async () => {
      const res = await s.make('owner', 'people', { name: 'Cy' });
      const cy = Number((res.json() as { data: { id: unknown } }).data.id);
      await s.rows(`INSERT INTO ${quoted('sales')} (person_id, on_day) VALUES ${Array.from({ length: 4_000 }, () => `(${String(cy)}, '${dayOf(-300)}')`).join(', ')}`);
      await night(0);
      let over = false;
      const run = night(7).finally(() => {
        over = true;
      });
      for (let n = 0; !over && (await count('sales')) > 3_000 && n < 2_000; n += 1) await new Promise((resolve) => setTimeout(resolve, 3));
      const placed = await s.send('owner', 'POST', '/api/v1/privacy/records/holds', { person: { connectionId: s.connectionId, table: s.t('people'), key: String(cy) }, reason: 'A claim' });
      const then = await count('sales');
      await run;
      const end = await count('sales');
      for (const hold of await holdsRepo(s.meta).active()) await holdsRepo(s.meta).lift(hold.id, 'usr_owner');
      expect([placed.statusCode, end]).toEqual([201, then]);
      expect(then).toBeGreaterThan(0);
    }, 120_000);

    it('takes on its day what was said, though more old rows are read in every fifth day, and tells once a week at most', async () => {
      await add('sales', 100, OLD);
      const nights: number[] = [];
      for (let day = 0; day <= 60; day += 1) {
        if (day > 0 && day % 5 === 0) {
          await add('sales', 6, OLD);
          await readIn('sales', day);
        }
        const gone = (await night(day, {}, 'sales'))['sales']!.count;
        if (gone > 0) nights.push(day);
        if (day === 7) expect(gone).toBe(100);
      }
      expect(nights).toEqual([7, 14, 21, 28, 35, 42, 49, 56]);
      expect(await notices()).toBeLessThanOrEqual(9);
    }, 170_000);

    it('takes each day\'s rows beside some the database refuses, and tells of those once', async () => {
      const kept = await add('sales', 20, OLD);
      // A table the owner made after the database was last read.
      await s.rows(`CREATE TABLE my_refs (id INTEGER PRIMARY KEY, sale_id INTEGER NOT NULL, CONSTRAINT my_refs_sale FOREIGN KEY (sale_id) REFERENCES ${quoted('sales')}(id))`);
      await s.rows(`INSERT INTO my_refs (id, sale_id) VALUES ${kept.map((one, at) => `(${String(at + 1)}, ${String(one)})`).join(', ')}`);
      for (let day = 0; day <= 30; day += 1) await add('sales', 1, dueOn(day));
      for (let day = 0; day <= 30; day += 1) expect((await night(day, {}, 'sales'))['sales']).toEqual({ action: 'delete', count: 1, failed: false });
      expect(await notices()).toBe(1);
      // What was said of them stands: they go the night the table is gone.
      await s.rows('DROP TABLE my_refs');
      expect((await night(31, {}, 'sales'))['sales']!.count).toBe(20);
    }, 170_000);

    it('takes what fell due in the last week after nights that did not run, and says what is older or came late', async () => {
      await night(0, {}, 'sales');
      // Off for twenty days: what fell due on the fifth is no longer the ordinary way, what did on the fifteenth is.
      await add('sales', 4, dueOn(5));
      await add('sales', 3, dueOn(15));
      expect((await night(20, {}, 'sales'))['sales']!.count).toBe(3);
      expect(await start('sales')).toMatchObject({ from: dayOf(27), rows: 4 });
      // Gone over whole that night, so a row of the eighteenth that is written now comes late.
      await add('sales', 1, dueOn(18));
      expect((await night(21, {}, 'sales'))['sales']!.count).toBe(0);
      expect((await night(27, {}, 'sales'))['sales']!.count).toBe(4);
      expect(await start('sales')).toMatchObject({ from: dayOf(34), rows: 1 });
      // And so in a class's first week, when nothing goes at all.
      await forgetStarts(s.meta);
      await longInstalled(s.meta, NOW + 400 * DAY);
      await s.rows(`DELETE FROM ${quoted('sales')}`);
      await night(0, {}, 'sales');
      await night(5, {}, 'sales');
      await add('sales', 1, dueOn(3));
      await night(6, {}, 'sales');
      expect((await night(7, {}, 'sales'))['sales']!.count).toBe(0);
      expect((await night(13, {}, 'sales'))['sales']!.count).toBe(1);
    }, 120_000);

    it('goes on a week after a night with the clock far ahead', async () => {
      await night(0, {}, 'sales');
      await add('sales', 20, OLD);
      expect((await night(3650, {}, 'sales'))['sales']!.count).toBe(0);
      const nights: number[] = [];
      for (const day of [1, 5, 7, 8, 9, 20]) if ((await night(day, {}, 'sales'))['sales']!.count > 0) nights.push(day);
      expect(nights).toEqual([8]);
      expect(await count('sales')).toBe(0);
    });

    it('takes a talk with the 250 messages that name it, and holds nothing up meanwhile', async () => {
      const [talk] = await add('talks', 1, OLD);
      await s.rows(`INSERT INTO ${quoted('lines')} (person_id, talk_id, on_day) VALUES ${Array.from({ length: 250 }, () => `(${String(ada)}, ${String(talk)}, '${dayOf(OLD)}')`).join(', ')}`);
      await s.rows(`UPDATE ${quoted('talks')} SET last_id = ${String((await ids('lines')).at(-1))}`);
      const gone: number[] = [];
      for (let day = 0; day <= 9; day += 1) {
        await add('talks', 1, dueOn(day));
        gone.push((await night(day, {}, 'talks'))['talks']!.count);
      }
      expect(gone).toEqual([1, 1, 1, 1, 1, 1, 1, 252, 1, 1]);
      expect([await count('talks'), await count('lines'), await notices()]).toEqual([0, 0, 1]);
    }, 170_000);

    /** So many people, each with an old note, and a pass that holds it. */
    const withNotes = async (tag: string, many: number): Promise<number[]> => {
      await s.rows(`INSERT INTO ${quoted('people')} (name) VALUES ${Array.from({ length: many }, () => `('${tag}')`).join(', ')}`);
      const people = (await s.rows(`SELECT id FROM ${quoted('people')} WHERE name = '${tag}' ORDER BY id`)).map((row) => Number(row['id']));
      await s.rows(`INSERT INTO ${quoted('notes')} (person_id, on_day) VALUES ${people.map((one) => `(${String(one)}, '${dayOf(OLD)}')`).join(', ')}`);
      await s.rows(`INSERT INTO ${quoted('passes')} (person_id, state) VALUES ${people.map((one) => `(${String(one)}, 'active')`).join(', ')}`);
      return people;
    };
    const endPasses = async (people: readonly number[], day: number): Promise<unknown> =>
      s.rows(`UPDATE ${quoted('passes')} SET state = 'ended', ended_on = '${instant(day)}' WHERE person_id IN (${people.join(', ')})`);
    /** What went of a class, by the night it went. */
    const wentOn = async (days: readonly number[], only: string, more: Partial<ClassSweepDeps> = {}): Promise<Record<string, number>> => {
      const out: Record<string, number> = {};
      for (const day of days) {
        const { count: gone } = (await night(day, more, only))[only]!;
        if (gone > 0) out[String(day)] = gone;
      }
      return out;
    };

    it('says the notes of many whose passes a script ended before they go, though each falls due on its day', async () => {
      const people = await withNotes('Script', 40);
      const others = await withNotes('Later', 8);
      await night(0, {}, 'notes');
      await night(1, {}, 'notes');
      await endPasses(people, 1);
      // And eight more a day later: they fall due while the others wait, and are no part of what was said.
      await endPasses(others, 2);
      expect(await wentOn([2, 30, 31], 'notes')).toEqual({});
      expect(await notices()).toBe(0);
      expect(await wentOn([32], 'notes')).toEqual({});
      expect([await notices(), await start('notes')]).toEqual([1, expect.objectContaining({ from: dayOf(39), rows: 40 })]);
      expect(await wentOn([33, 34, 35, 36, 37, 38], 'notes')).toEqual({});
      expect(await notices()).toBe(1);
      expect(await wentOn([39, 40, 41, 42, 43, 44, 45, 46], 'notes')).toEqual({ 39: 40, 46: 8 });
      expect([await count('notes'), await notices()]).toEqual([0, 2]);
    }, 120_000);

    it('lets the notes of a few go on their day, and of a tenth of the class, but not of more', async () => {
      const few = await withNotes('Few', 5);
      const tenth = await withNotes('Tenth', 9);
      const more = await withNotes('More', 11);
      await withNotes('Rest', 76);
      await night(0, {}, 'notes');
      await endPasses(few, 0);
      await endPasses(tenth, 1);
      await endPasses(more, 2);
      // Of 101: five; nine of the 96 that are left; and eleven of 87, which is more than a tenth.
      expect(await wentOn([30, 31, 32, 33, 34], 'notes')).toEqual({ 31: 5, 32: 9 });
      expect([await count('notes'), await notices(), (await start('notes'))?.rows]).toEqual([87, 1, 11]);
    }, 120_000);

    it('takes nobody\'s notes the night a script ended every pass on a day long past', async () => {
      const people = await withNotes('Past', 40);
      await night(0, {}, 'notes');
      await endPasses(people, 1 - 31);
      expect(await wentOn([1, 2, 7], 'notes')).toEqual({});
      expect([await count('notes'), await notices()]).toEqual([40, 1]);
      expect(await wentOn([8], 'notes')).toEqual({ 8: 40 });
    }, 120_000);

    it('goes over a class kept by its people in parts, and says and takes all of it', async () => {
      const [most, some] = [await withNotes('Most', 1_200), await withNotes('Some', 700)];
      await endPasses(most, -300);
      await endPasses(some, -20);
      await night(0, {}, 'notes');
      expect(await start('notes')).toMatchObject({ rows: 1_200 });
      // What was said goes from its day on, and the 700 of one day are said first, however little of the class a night sees.
      let parts = 0;
      let day = 1;
      for (; day < 200 && (await count('notes')) > 0; day += 1) {
        const { count: gone } = (await night(day, { forMs: 60 }, 'notes'))['notes']!;
        if (day < 7) expect(gone).toBe(0);
        if ((await start('notes'))?.swept !== undefined) parts += 1;
      }
      expect([await count('notes'), parts > 0, await notices()]).toEqual([0, true, expect.any(Number)]);
      expect(await notices()).toBeGreaterThan(1);
    }, 170_000);

    it('counts and takes the same part of a class each night, judges it by itself, and goes on behind it', async () => {
      const people = await withNotes('Parts', 1_000);
      const notes = await ids('notes');
      await night(0, {}, 'notes');
      // Sixty of the first five hundred, and five of the last.
      await endPasses([...people.slice(0, 60), ...people.slice(-5)], 0);
      await night(30, {}, 'notes');
      half.over = true;
      // More than a tenth of what this night went over, though not of the whole class: said first.
      expect(await wentOn([31], 'notes')).toEqual({});
      expect(await start('notes')).toMatchObject({ rows: 60, from: dayOf(38), swept: { after: notes[499] } });
      // The next night goes on behind it, to the end.
      expect(await wentOn([32], 'notes')).toEqual({ 32: 5 });
      half.over = false;
      expect(await wentOn([37, 38], 'notes')).toEqual({ 38: 60 });
    }, 120_000);

    it('comes to rows behind others that stay, and to those not said yet, however short the nights are', async () => {
      const old = await add('sales', 700, OLD);
      const none = { forMs: 0 };
      expect(await wentOn([0], 'sales', none)).toEqual({});
      expect(await start('sales')).toMatchObject({ rows: 500, from: dayOf(7), told: { after: old[499] } });
      for (const day of [1, 2, 3, 4, 5, 6]) await night(day, none, 'sales');
      // Ten rows a night: none of them may go yet, and the next night looks at the ten behind them.
      expect((await start('sales'))?.swept?.after).toBe(old[69]);
      await night(7, none, 'sales');
      expect(await start('sales')).toMatchObject({ rows: 200, from: dayOf(14) });
      expect((await start('sales'))?.told).toBeUndefined();
      expect(await wentOn([14], 'sales')).toEqual({ 14: 690 });
    }, 120_000);

    it('takes a row that fell due while the class was gone over in parts, behind the place they had reached', async () => {
      const [first] = await add('sales', 1, dueOn(2));
      await add('sales', 15, OLD);
      await night(0, {}, 'sales');
      // Two short nights go over the fifteen that wait; the one before them falls due on the second.
      expect(await wentOn([1, 2], 'sales', { forMs: 0 })).toEqual({});
      expect([(await start('sales'))?.swept, (await ids('sales'))[0]]).toEqual([undefined, first]);
      expect(await wentOn([3], 'sales')).toEqual({ 3: 1 });
      expect(await wentOn([7], 'sales')).toEqual({ 7: 15 });
    });

    it('says what is late in the night in which not all that fell due could go', async () => {
      await night(0, {}, 'sales');
      await add('sales', 30, dueOn(1));
      await add('sales', 20, OLD);
      half.over = true;
      // The half for deleting is over after one portion; the other half says the late rows, and no other.
      expect(await wentOn([1], 'sales')).toEqual({ 1: 10 });
      expect(await start('sales')).toMatchObject({ rows: 20, from: dayOf(8) });
      expect(await wentOn([2], 'sales')).toEqual({ 2: 20 });
    });

    it('says a row written in the first week of a class, though it fell due in it', async () => {
      await period('sales', { n: 90, unit: 'days' });
      await add('sales', 20, OLD);
      for (const day of [0, 1, 2, 3, 4]) await night(day, {}, 'sales');
      // Due on the third night of ninety days, written on the fifth day.
      await add('sales', 1, 3 - 91);
      const went = await wentOn([5, 6, 7, 13, 14], 'sales');
      await period('sales', null);
      // The day of the others is not its day: it is said then, and goes a week later.
      expect(went).toEqual({ 7: 20, 14: 1 });
    }, 120_000);

    it('lets a new row under the number of one that was said wait its own week', async () => {
      const old = await add('sales', 20, OLD);
      await night(0, {}, 'sales');
      // Another row under that number, as a database that gives numbers out again would write it.
      await s.rows(`UPDATE ${quoted('sales')} SET on_day = '${dayOf(-300)}' WHERE id = ${String(old.at(-1))}`);
      expect((await night(7, {}, 'sales'))['sales']!.count).toBe(19);
      expect([await ids('sales'), (await start('sales'))?.from]).toEqual([[old.at(-1)], dayOf(14)]);
      expect((await night(14, {}, 'sales'))['sales']!.count).toBe(1);
    });

    it('says more late rows than one night can go over, a part at a time, and takes what falls due beside them', async () => {
      const many = 12_000;
      for (let at = 0; at < many; at += 4_000) await s.rows(`INSERT INTO ${quoted('sales')} (person_id, on_day) VALUES ${Array.from({ length: 4_000 }, () => `(${String(ada)}, '${dayOf(OLD)}')`).join(', ')}`);
      for (let day = 2; day <= 6; day += 1) await add('sales', 1, dueOn(day));
      const short = { forMs: 100 };
      let gone = 0;
      const places: unknown[] = [];
      for (let day = 0; day <= 6; day += 1) {
        gone += (await night(day, short, 'sales'))['sales']!.count;
        places.push((await start('sales'))?.swept?.after);
      }
      // The first night says what it found, and each night goes on where the last one stopped.
      const { rows, from } = (await start('sales'))!;
      expect([from, rows > 0, rows < many, await notices()]).toEqual([dayOf(7), true, true, 1]);
      expect(new Set(places).size).toBeGreaterThan(1);
      const said = (await night(7, {}, 'sales'))['sales']!.count;
      expect(said).toBeGreaterThanOrEqual(rows);
      expect(await start('sales')).toMatchObject({ from: dayOf(14), rows: many - rows });
      // Those that fell due day by day went on the way or with a whole night, and none of them was said.
      expect(gone + said).toBe(rows + 5);
      expect((await night(14, {}, 'sales'))['sales']!.count).toBe(many - rows);
      expect(await count('sales')).toBe(0);
    }, 170_000);

    it('begins again at the first row after a night that failed part of the way through', async () => {
      await add('sales', 3_000, OLD);
      let day = 0;
      for (; day < 7 && (await start('sales'))?.swept === undefined; day += 1) await night(day, { forMs: 20 }, 'sales');
      expect((await start('sales'))?.swept).toMatchObject({ table: s.t('sales'), after: expect.any(Number), seen: expect.any(String) });
      await add('sales', 1, dueOn(day));
      const failed = (await night(day, failing, 'sales'))['sales'];
      expect([failed?.failed, (await start('sales'))?.swept]).toEqual([true, undefined]);
      expect((await night(day + 1, {}, 'sales'))['sales']).toMatchObject({ failed: false });
    }, 120_000);

    it('goes on the next night with what was said when a night ends half way through it', async () => {
      await add('sales', 600, OLD);
      await night(0, {}, 'sales');
      const first = (await night(7, { forMs: 0 }, 'sales'))['sales']!.count;
      // What was said of a row goes with it, and not only once a night came to the end.
      expect(await s.meta.db.selectFrom('adminium_records_said').select('id').execute()).toHaveLength(600 - first);
      const second = (await night(8, {}, 'sales'))['sales']!.count;
      expect([first + second, await count('sales'), await notices()]).toEqual([600, 0, 1]);
      expect(await s.meta.db.selectFrom('adminium_records_said').select('id').execute()).toEqual([]);
    }, 120_000);

    it('lets what a longer period taken back leaves behind wait, though no night saw the longer one', async () => {
      await period('sales', { n: 300, unit: 'days' });
      await forgetStarts(s.meta);
      await add('sales', 500, dueOn(0));
      await period('sales', null);
      expect(await wentOn([0, 1, 6], 'sales')).toEqual({});
      expect(await notices()).toBe(1);
      expect(await wentOn([7], 'sales')).toEqual({ 7: 500 });
      // The same with a class that was gone over every night; and the same period written again changes nothing.
      await add('sales', 500, dueOn(9));
      await night(8, {}, 'sales');
      await period('sales', { n: 300, unit: 'days' });
      await period('sales', null);
      expect(await wentOn([9], 'sales')).toEqual({});
      await period('sales', { n: 100, unit: 'days' });
      expect(await wentOn([15, 16], 'sales')).toEqual({ 16: 500 });
      await period('sales', null);
    }, 120_000);

    it('says a row that came late while something said before still waits, though its day is only days ago', async () => {
      await add('sales', 20, OLD);
      await night(0, {}, 'sales');
      for (const day of [1, 2, 3, 4]) await night(day, {}, 'sales');
      // Due on the third night, written on the fifth day.
      const [late] = await add('sales', 1, dueOn(3));
      expect(await wentOn([5, 6, 7], 'sales')).toEqual({ 7: 20 });
      expect(await ids('sales')).toEqual([late]);
      expect(await wentOn([13, 14], 'sales')).toEqual({ 14: 1 });
    });

    it('lets rows that only hold one another wait their week as well', async () => {
      const [talk] = await add('talks', 1, OLD);
      const [line] = await add('lines', 1, OLD);
      await s.rows(`UPDATE ${quoted('lines')} SET talk_id = ${String(talk)}`);
      await s.rows(`UPDATE ${quoted('talks')} SET last_id = ${String(line)}`);
      expect(await wentOn([0, 1, 6], 'talks')).toEqual({});
      expect((await start('talks'))?.rows).toBe(2);
      expect(await wentOn([7], 'talks')).toEqual({ 7: 2 });
    });

    it('forgets what was said of a class that is gone or was changed', async () => {
      const lines = async () => (await s.meta.db.selectFrom('adminium_records_said').select('id').execute()).length;
      await add('sales', 20, OLD);
      await night(0);
      expect(await lines()).toBe(20);
      await s.meta.db.updateTable('adminium_records_said').set({ classId: 'gone' }).execute();
      await period('sales', { n: 90, unit: 'days' });
      await night(1);
      const [again, went] = [await lines(), (await night(8))['sales']!.count];
      await period('sales', null);
      expect([again, went, await lines()]).toEqual([20, 20, 0]);
    });

    it.skipIf(dialect !== 'sqlite')('keeps no row of a two-week class much longer than the three-week rows it waits for, and tells once a week at most', async () => {
      const write = async (day: number) => {
        const made = await add('visits', 2, day);
        await s.rows(`INSERT INTO ${quoted('ratings')} (person_id, visit_id, on_day) VALUES ${made.map((one) => `(${String(ada)}, ${String(one)}, '${dayOf(day)}')`).join(', ')}`);
      };
      for (let day = -40; day < 0; day += 1) await write(day);
      let oldest = 0;
      for (let day = 0; day < 90; day += 1) {
        await write(day);
        await night(day);
        const first = String((await s.rows(`SELECT min(on_day) AS d FROM ${quoted('visits')}`))[0]!['d']).slice(0, 10);
        if (day > 30) oldest = Math.max(oldest, Math.round((Date.parse(dayOf(day)) - Date.parse(first)) / DAY));
      }
      // Three weeks for the rating, a week until it is said, and the week it is said ahead.
      expect(oldest).toBeLessThan(40);
      expect(await notices()).toBeLessThanOrEqual(2 * 14);
    }, 400_000);
  });
}
