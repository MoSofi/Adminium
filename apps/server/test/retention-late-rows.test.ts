// SPDX-License-Identifier: MIT
/**
 * Rows that should have gone before are counted and said a week before they go,
 * on every engine: the first night after an update that can delete them at
 * last, after the period was made shorter, or when old rows were brought in.
 * What falls due day by day goes that night, without a word (`retention-week`
 * has the ways round that week). Then the night
 * itself: it ends when its time is over and goes on the next, it lets others
 * have their turn, and it indexes the links it follows.
 */
import { holdsRepo, NO_HELD_KEYS, settingsRepo, type SweepClasses } from '@adminium/meta';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { addOnCredentialCryptoFromSecret } from '../src/add-ons/credential-crypto.js';
import { runIntrospection } from '../src/connections/introspect.js';
import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import { COUNTED_NOTICE } from '../src/retention/counted-first.js';
import { sweepRecordClasses } from '../src/retention/record-classes.js';
import { TEST_SECRET } from './helpers.js';
import { forgetStarts, longInstalled, startsOf } from './record-classes.helpers.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, nullable = true) => ({ ref, type: 'text', maxLength: 120, nullable });
const date = (ref: string) => ({ ref, type: 'date', nullable: true });
const fk = (ref: string, references: string, nullable = false) => ({ ref, type: 'fk', references, nullable });

const app = (): Record<string, unknown> => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'lateapp',
  name: 'Studio',
  version: '1.0.0',
  publisher: { id: 'local', name: 'Made here' },
  license: 'MIT',
  description: { key: 'd', fallback: 'Studio.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: '0.4.9' },
  requiredSchema: {
    prefixed: true,
    tables: [
      { ref: 'people', keyField: 'name', columns: [id, text('name', false), text('email')] },
      { ref: 'orders', label: { 'en-US': 'Order' }, labelPlural: { 'en-US': 'Orders' }, columns: [id, fk('person_id', 'people'), date('on_day')] },
      { ref: 'lines', label: { 'en-US': 'Line' }, labelPlural: { 'en-US': 'Lines' }, columns: [id, fk('person_id', 'people'), fk('order_id', 'orders'), date('on_day')] },
      { ref: 'bills', columns: [id, fk('order_id', 'orders')] },
      { ref: 'mails', columns: [id, fk('order_id', 'orders', true), text('body')] },
    ],
  },
  recordClasses: [{ key: 'orders', label: { 'en-US': 'Orders' }, tables: ['orders', 'lines'], person: { orders: 'person_id', lines: 'person_id' }, keep: { n: 100, unit: 'days', from: ['on_day'] }, then: 'delete' }],
  roles: [{ key: 'clerk', name: 'Clerk', permissions: ['table:@people:read', 'page:@late-people:view'] }],
  pages: [{ ref: 'late-people', template: 'page-crud', title: { key: 't', fallback: 'People' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'people' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
});

const DAY_MS = 86_400_000;
const NOW = Date.now();
/** The night so many days from now, and the date so many days before it. */
const nightOf = (day: number): number => NOW + day * DAY_MS;
const dayOf = (day: number): string => new Date(NOW + day * DAY_MS).toISOString().slice(0, 10);

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`rows that should have gone before [${dialect}]`, () => {
    let s: WholeServer;
    let ada: number;
    /** What a night could not do, which none here should have. */
    const warned: unknown[] = [];
    const quoted = (ref: string): string => {
      const [schema, bare] = [s.t(ref).split('.')[0]!, s.t(ref).split('.').pop()!];
      return dialect === 'postgres' ? `"${schema}"."${bare}"` : bare;
    };
    const name = () => `${s.connectionId}/lateapp/orders`;
    const left = async (): Promise<number> => (await s.rows(`SELECT id FROM ${quoted('orders')}`)).length;
    /** So many orders whose hundred days are over on a night, `day` days from now. */
    const due = async (count: number, day: number): Promise<number[]> => {
      const before = new Set((await s.rows(`SELECT id FROM ${quoted('orders')}`)).map((row) => Number(row['id'])));
      await s.rows(`INSERT INTO ${quoted('orders')} (person_id, on_day) VALUES ${Array.from({ length: count }, () => `(${String(ada)}, '${dayOf(day - 101)}')`).join(', ')}`);
      return (await s.rows(`SELECT id FROM ${quoted('orders')} ORDER BY id`)).map((row) => Number(row['id'])).filter((one) => !before.has(one));
    };
    const night = async (day: number, forMs?: number): Promise<SweepClasses[string]> =>
      (await sweepRecordClasses({ meta: s.meta, crypto: addOnCredentialCryptoFromSecret(TEST_SECRET), manager: s.manager, log: { warn: (object, message) => warned.push([message, String((object as { err?: unknown }).err)]) }, ...(forMs === undefined ? {} : { forMs }) }, nightOf(day), NO_HELD_KEYS))[name()]!;
    const lines = async (action: string) =>
      (await s.meta.db.selectFrom('adminium_audit_log').select('changes').where('action', '=', action).orderBy('id').execute()).map((row) => ((typeof row.changes === 'string' ? JSON.parse(row.changes) : row.changes) as { after: Record<string, unknown> }).after);
    const told = async () => (await s.meta.db.selectFrom('adminium_notifications').select(['title', 'body']).where('kind', '=', COUNTED_NOTICE).orderBy('id').execute()).map((row) => [row.title, row.body]);
    const period = (keep: unknown) => s.send('owner', 'PUT', '/api/v1/privacy/records/classes/lateapp/orders', { keep, reason: 'Checked' });
    const waits = async () => {
      const res = await s.get('owner', '/api/v1/privacy/records/classes');
      return (res.json() as { data: { apps: { classes: { key: string; waits: unknown }[] }[] } }).data.apps.flatMap((one) => one.classes).find((one) => one.key === 'orders')!.waits;
    };
    const bare = (ref: string): string => s.t(ref).split('.').pop()!;
    const gone = (count: number, failed = false) => ({ action: 'delete', count, failed });

    beforeAll(async () => {
      s = await wholeServer(dialect, app(), {});
      const res = await s.make('owner', 'people', { name: 'Ada' });
      expect(said(res), res.body).toBe('ok');
      ada = Number((res.json() as { data: { id: unknown } }).data.id);
      await longInstalled(s.meta, NOW);
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });
    afterEach(() => {
      expect(warned.splice(0)).toEqual([]);
    });
    beforeEach(async () => {
      await forgetStarts(s.meta);
      for (const ref of ['mails', 'bills', 'lines', 'orders']) await s.rows(`DELETE FROM ${quoted(ref)}`);
      await s.meta.db.deleteFrom('adminium_notifications').where('kind', '=', COUNTED_NOTICE).execute();
    });

    it('counts years of rows the first night, says how many of what go on which day, and takes them then', async () => {
      const [first] = await due(20, -400);
      await s.rows(`INSERT INTO ${quoted('lines')} (person_id, order_id, on_day) VALUES (${String(ada)}, ${String(first)}, '${dayOf(-400)}')`);
      // Due within the week that is waited, which goes on its own day, and one that never goes: a bill needs it.
      const [soon, billed] = [await due(3, 4), await due(1, -400)];
      await s.rows(`INSERT INTO ${quoted('bills')} (order_id) VALUES (${String(billed[0])})`);
      const before = (await lines('privacy.records.counted')).length;
      expect(await night(0)).toEqual(gone(0));
      expect(await left()).toBe(24);
      expect(await waits()).toEqual({ from: dayOf(7), rows: 21, why: 'new', of: [{ label: 'Lines', rows: 1 }, { label: 'Orders', rows: 20 }] });
      expect((await lines('privacy.records.counted')).slice(before)).toEqual([{ app: 'lateapp', class: 'orders', then: 'delete', rows: 21, from: dayOf(7), why: 'new', tables: { [bare('lines')]: 1, [bare('orders')]: 20 } }]);
      expect(await told()).toEqual([[expect.stringContaining('Orders: more rows than usual are due on'), expect.stringMatching(/21 rows are past the time you keep them \(Lines: 1 and Orders: 20\).*they are deleted for good/)]]);
      for (const [day, count] of [[1, 0], [3, 0], [4, 3], [6, 0]] as const) expect(await night(day)).toEqual(gone(count));
      expect(await left()).toBe(21);
      const swept = (await lines('privacy.records.swept')).length;
      expect(await night(7)).toEqual(gone(21));
      expect(await left()).toBe(1);
      expect((await lines('privacy.records.swept')).slice(swept)).toEqual([{ app: 'lateapp', class: 'orders', then: 'delete', rows: 21, tables: { [bare('lines')]: 1, [bare('orders')]: 20 } }]);
      expect(await told()).toHaveLength(1);
      expect(soon).toHaveLength(3);
    });

    it('takes what falls due day by day that night, however many, without a word', async () => {
      for (let day = 0; day < 10; day += 1) await due(12, day);
      for (let day = 0; day < 10; day += 1) expect(await night(day)).toEqual(gone(12));
      // A server that was off for three days has three days' worth.
      for (const day of [10, 11, 12]) await due(4, day);
      expect(await night(12)).toEqual(gone(12));
      expect(await told()).toEqual([]);
    });

    it('lets a few late rows wait as well, on Record keeping and without a notice', async () => {
      await due(5, -400);
      expect(await night(0)).toEqual(gone(0));
      expect(await told()).toHaveLength(1);
      // Of a class that was looked at before, a few are nobody's news.
      await due(5, -400);
      expect(await night(7)).toEqual(gone(5));
      expect(await waits()).toMatchObject({ from: dayOf(14), rows: 5, why: 'many' });
      expect(await told()).toHaveLength(1);
      expect(await night(14)).toEqual(gone(5));
    });

    it('lets nothing go in the first week of an app, and says once what will have fallen due by its end', async () => {
      await longInstalled(s.meta, NOW + 400 * DAY_MS);
      await due(3, 0);
      await due(2, 5);
      expect(await night(0)).toEqual(gone(0));
      expect(await waits()).toMatchObject({ from: dayOf(7), rows: 5, why: 'new' });
      expect(await night(6)).toEqual(gone(0));
      await due(1, 7);
      expect(await night(7)).toEqual(gone(6));
      expect(await told()).toHaveLength(1);
      await longInstalled(s.meta, NOW);
    });

    it('waits a week for a single row once the period was made shorter, and lets it stay when it is made longer again', async () => {
      await due(1, 60);
      expect(await night(0)).toEqual(gone(0));
      expect((await period({ n: 1, unit: 'days' })).statusCode).toBe(200);
      expect(await night(1)).toEqual(gone(0));
      expect(await waits()).toEqual({ from: dayOf(8), rows: 1, why: 'new', of: [{ label: 'Orders', rows: 1 }] });
      expect(await told()).toHaveLength(1);
      expect((await period(null)).statusCode).toBe(200);
      expect(await night(8)).toEqual(gone(0));
      expect(await left()).toBe(1);
      // And on a server that had never looked at the class before the period was changed.
      await forgetStarts(s.meta);
      await period({ n: 1, unit: 'days' });
      expect(await night(9)).toEqual(gone(0));
      expect(await night(16)).toEqual(gone(1));
      await period(null);
    });

    it('waits again when many old rows turn up later, and leaves what a hold keeps on the day', async () => {
      await due(3, 0);
      expect(await night(0)).toEqual(gone(3));
      const old = await due(30, -300);
      expect(await night(1)).toEqual(gone(0));
      expect(await waits()).toMatchObject({ from: dayOf(8), rows: 30, why: 'many' });
      const res = await s.make('owner', 'people', { name: 'Bo' });
      const bo = String((res.json() as { data: { id: unknown } }).data.id);
      await s.rows(`UPDATE ${quoted('orders')} SET person_id = ${bo} WHERE id = ${String(old[0])}`);
      const hold = await holdsRepo(s.meta).place({ connectionId: s.connectionId, appKey: 'lateapp', personTable: s.t('people'), personKey: bo, reason: 'A claim', placedBy: 'usr_owner' });
      expect(await night(8)).toEqual(gone(29));
      expect(await left()).toBe(1);
      await holdsRepo(s.meta).lift(hold.id, 'usr_owner');
      expect(await night(9)).toEqual(gone(1));
    });

    it('stops when the night is over, and goes on the next without counting anew', async () => {
      await due(3_000, -300);
      expect(await night(0)).toEqual(gone(0));
      const swept = (await lines('privacy.records.swept')).length;
      const some = await night(7, 40);
      expect(some!.failed).toBe(false);
      expect(some!.count).toBeLessThan(3_000);
      expect(await left()).toBe(3_000 - some!.count);
      if (some!.count > 0) expect((await lines('privacy.records.swept')).slice(swept)).toEqual([expect.objectContaining({ rows: some!.count, more: true })]);
      // What was said is what goes on: old rows that turn up now are not among it.
      await due(40, -300);
      expect(await night(8)).toEqual(gone(3_000 - some!.count));
      expect(await left()).toBe(40);
      expect(await told()).toHaveLength(2);
    }, 120_000);

    it('lets others have their turn while many rows go', async () => {
      const rows = await due(3_000, -300);
      await s.rows(`INSERT INTO ${quoted('mails')} (order_id, body) VALUES ${rows.map((one) => `(${String(one)}, 'Hello')`).join(', ')}`);
      await night(0);
      let longest = 0;
      let turns = 0;
      let last = performance.now();
      const beat = setInterval(() => {
        turns += 1;
        longest = Math.max(longest, performance.now() - last);
        last = performance.now();
      }, 1);
      expect(await night(7)).toEqual(gone(3_000));
      clearInterval(beat);
      expect(longest).toBeLessThan(500);
      // On SQLite nothing else ever runs between two statements but what a pause lets in.
      expect(turns).toBeGreaterThan(10);
      expect((await s.rows(`SELECT id FROM ${quoted('mails')} WHERE order_id IS NOT NULL`)).length).toBe(0);
    }, 120_000);

    it('indexes the links to rows that go, once, where the database did not', async () => {
      await s.rows(`CREATE TABLE my_list (id INTEGER PRIMARY KEY, order_id INTEGER NULL, CONSTRAINT my_list_order FOREIGN KEY (order_id) REFERENCES ${quoted('orders')}(id))`);
      await runIntrospection({ manager: s.manager, meta: s.meta, connectionId: s.connectionId });
      await night(0);
      await runIntrospection({ manager: s.manager, meta: s.meta, connectionId: s.connectionId });
      const { model } = await loadSnapshotView(s.meta, s.connectionId, { forPrivacy: true });
      const indexed = (table: string) => model.tables.find((one) => one.name === table)!.indexes.filter((index) => index.columns[0] === 'order_id').length;
      expect([indexed(bare('mails')), indexed(bare('lines')), indexed(bare('bills'))]).toEqual([1, 1, 1]);
      // A table the owner made is not Adminium's to change.
      expect(indexed('my_list')).toBe(dialect === 'mysql' ? 1 : 0);
      await night(1);
      await s.rows('DROP TABLE my_list');
      await runIntrospection({ manager: s.manager, meta: s.meta, connectionId: s.connectionId });
    });

    it('keeps what it was told in the setting, and forgets nothing of a class it did not look at', async () => {
      await due(20, -300);
      await night(0);
      const other = { print: 'x', since: 1, from: '2020-01-01', rows: 0, why: 'new' as const };
      await settingsRepo(s.meta).set('retention.recordClassStarts', { ...(await startsOf(s.meta)), other }, { updatedBy: null });
      await night(7);
      expect((await startsOf(s.meta))['other']).toEqual(other);
      expect(await left()).toBe(0);
    });
  });
}
