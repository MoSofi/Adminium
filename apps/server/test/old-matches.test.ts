// SPDX-License-Identifier: MIT
/**
 * RULES ON THE CLOCK AFTER THE UPDATE THAT MADE THEM FIND THEIR ROWS, on
 * SQLite, Postgres and MySQL: SQLite never found a text with `_`, `%` or a
 * backslash, so the old rows are taken as seen there and the rule begins with
 * what comes. The others found them before, and go on as they were.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { automationsRepo, settingsRepo } from '@adminium/meta';
import BetterSqlite3 from 'better-sqlite3';
import { Kysely, SqliteDialect } from 'kysely';

import { noteOldMatches, takeOldMatches } from '../src/automations/old-matches.js';
import { readPage } from '../src/automations/rule-scan.js';
import { LEGS, wholeServer, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const en = (text: string) => ({ 'en-US': text });

/** "Each hour, for each bill that is past_due: a reminder", in each of the three ways a rule may repeat; and one with nothing special in it. */
function shop(): Record<string, unknown> {
  const rule = (key: string, once: unknown, right = 'past_due') => ({
    key,
    name: en(key),
    enabled: true,
    trigger: { kind: 'schedule', schedule: { kind: 'interval', everyMinutes: '60' }, forEach: { table: 'bills', once, where: [{ left: { field: 'state' }, op: 'is', right }] } },
    graph: { version: 1, nodes: [{ id: 't', kind: 'trigger', title: 'When' }, { id: 'r', kind: 'action', title: 'Remind', action: { kind: 'record.create', table: 'reminders', values: { rule: key, bill: '{{record.nr}}' } } }] },
  });
  /** "Each hour, for each active customer: if more than `over` of their bills are past_due, a reminder; else a greeting", the `_` standing in the count. */
  const owes = (key: string, once: unknown, over: number, alone = false) => {
    const make = (id: string, rule: string) => ({ id, kind: 'action', title: 'Remind', action: { kind: 'record.create', table: 'reminders', values: { rule, bill: '{{record.name}}' } } });
    return {
      key,
      name: en(key),
      enabled: true,
      trigger: { kind: 'schedule', schedule: { kind: 'interval', everyMinutes: '60' }, forEach: { table: 'customers', once, where: [{ left: { field: 'active' }, op: 'is', right: 'yes' }] } },
      graph: {
        version: 1,
        nodes: [
          { id: 't', kind: 'trigger', title: 'When' },
          { id: 'c', kind: 'branch', title: 'Owes', condition: { left: { count: { table: 'bills', matchColumn: 'customer_id', equalsField: 'id', where: { left: { field: 'state' }, op: 'is', right: 'past_due' } } }, op: 'gt', right: over }, branches: [{ id: 'y', label: 'Yes', nodes: alone ? [] : [make('r', key)] }, { id: 'n', label: 'No', nodes: [make('g', `${key}-greets`)] }] },
        ],
      },
    };
  };
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'shop',
    name: 'Shop',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'MIT',
    description: { key: 'mft.shop.desc', fallback: 'A shop.' },
    categories: ['crm'],
    compatibility: { minAdminiumVersion: '0.3.28', engines: ['postgres', 'mysql', 'sqlite'] },
    navGroups: [{ key: 'shop', label: en('Shop'), order: 1 }],
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'bills', columns: [id, { ref: 'nr', type: 'text', maxLength: 40 }, { ref: 'state', type: 'text', maxLength: 40 }, { ref: 'customer_id', type: 'int', nullable: true }, { ref: 'amount', type: 'int', nullable: true }] },
        { ref: 'customers', columns: [id, { ref: 'name', type: 'text', maxLength: 40 }, { ref: 'active', type: 'text', maxLength: 10 }] },
        { ref: 'reminders', columns: [id, { ref: 'rule', type: 'text', maxLength: 40 }, { ref: 'bill', type: 'text', maxLength: 40 }] },
      ],
    },
    roles: [{ key: 'manager', name: 'Manager', permissions: ['table:@bills:read', 'page:@shop-bills:view'] }],
    pages: [{ ref: 'shop-bills', template: 'page-crud', title: { key: 't.bills', fallback: 'Bills' }, nav: { group: 'shop', icon: 'list', order: 1 }, bindings: { rows: 'bills' } }],
    automations: [rule('once', true), rule('always', false), rule('spell', 'per-spell'), rule('plain', true, 'open'), owes('owes', false, 0), owes('owes-two', false, 1), owes('clear', false, 0, true)],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  };
}

it('reads a table with a key of two columns page by page, each row once', async () => {
  const db = new Kysely<never>({ dialect: new SqliteDialect({ database: new BetterSqlite3(':memory:') }) });
  await db.schema.createTable('seats').addColumn('hall', 'integer').addColumn('seat', 'integer').execute();
  for (const [hall, seat] of [[1, 1], [1, 2], [2, 1], [2, 3], [3, 1]]) await db.insertInto('seats' as never).values({ hall, seat } as never).execute();
  const read: unknown[] = [];
  for (let after: Record<string, unknown> | null = null; read.length < 20; ) {
    const rows = await readPage({ db, view: {}, table: { id: 'seats', primaryKey: ['hall', 'seat'] }, dialect: 'sqlite', filter: null, page: 2, after } as never);
    read.push(...rows.map((row) => [row['hall'], row['seat']]));
    if (rows.length < 2) break;
    after = rows.at(-1)!;
  }
  expect(read).toEqual([[1, 1], [1, 2], [2, 1], [2, 3], [3, 1]]);
  await db.destroy();
});

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`old rows a rule on the clock finds since an update, on ${dialect}`, () => {
    let s: WholeServer;
    const bill = async (nr: string, state = 'past_due') => expect((await s.make('owner', 'bills', { nr, state })).statusCode).toBeLessThan(300);
    const setState = (nr: string, state: string) => s.rows(`UPDATE shop_bills SET state = '${state}' WHERE nr = '${nr}'`);
    /** What was reminded of since it was asked last. */
    let seen = 0;
    const reminders = async (): Promise<string[]> => {
      await s.tick();
      await s.jobs();
      const all = await s.rows('SELECT rule, bill FROM shop_reminders ORDER BY id');
      const fresh = all.slice(seen).map((row) => `${String(row['rule'])} ${String(row['bill'])}`);
      seen = all.length;
      return fresh.sort();
    };
    const pending = async () => settingsRepo(s.meta).get('automations.oldMatches');

    beforeAll(async () => {
      s = await wholeServer(dialect, shop(), { people: { mia: ['manager'] } });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('starts a fresh server with nothing to pass over', async () => {
      expect(await pending()).toEqual([]);
    });

    it('waits with a rule while its rows cannot be read, and notes only the rules it concerns', async () => {
      for (const nr of ['2024-1', '2024-2', '2024-3']) await bill(nr);
      await bill('2024-4', 'open');
      // The first start after the update: this server never looked.
      await settingsRepo(s.meta).set('automations.oldMatches', null);
      await noteOldMatches(s.meta);
      const concerned = (await automationsRepo(s.meta).list()).filter((rule) => !rule.name.startsWith('plain')).map((rule) => rule.id);
      expect([...(await pending())!].sort()).toEqual(concerned.sort());
      const away = { data: () => Promise.reject(new Error('the database does not answer')) } as never;
      const waiting = await takeOldMatches({ meta: s.meta, manager: away, enqueue: () => Promise.reject(new Error('nothing is started')) } as never, Date.now());
      expect([...waiting].sort()).toEqual(concerned.sort());
      expect(await pending()).toHaveLength(6);
    });

    it('takes the rows that match already as seen, and runs for what comes from then on', async () => {
      const old = ['2024-1', '2024-2', '2024-3'];
      const all = (nrs: string[], ...rules: string[]) => rules.flatMap((rule) => nrs.map((nr) => `${rule} ${nr}`));
      // The others found them before: there nothing is passed over.
      const passed = dialect === 'sqlite';
      expect(await reminders()).toEqual([...(passed ? [] : all(old, 'always', 'once', 'spell')), 'plain 2024-4'].sort());
      expect(await pending()).toEqual([]);
      // A second start asks nothing again.
      await noteOldMatches(s.meta);
      expect(await pending()).toEqual([]);

      await bill('2026-1');
      expect(await reminders()).toEqual([...all(['2026-1'], 'always', 'once', 'spell'), ...(passed ? [] : all(old, 'always'))].sort());
      // One that repeats goes on for the new one, and for none of the old.
      expect(await reminders()).toEqual((passed ? ['always 2026-1'] : all([...old, '2026-1'], 'always')).sort());

      // An old bill that was paid and is past due again is a new matter.
      await setState('2024-1', 'paid');
      await reminders();
      await setState('2024-1', 'past_due');
      const again = await reminders();
      expect(again).toEqual(expect.arrayContaining(['always 2024-1', 'spell 2024-1']));
      expect(again.includes('once 2024-1')).toBe(passed);
      expect(again.some((one) => one.endsWith(' 2024-2'))).toBe(!passed);
    });

    it('goes on for a customer as it did while the bills counted are the old ones, and is asked as written from then on', async () => {
      const passed = dialect === 'sqlite';
      let clear: string[] = [];
      const owing = async () => {
        const all = await reminders();
        clear = all.filter((one) => one.startsWith('clear'));
        return all.filter((one) => one.startsWith('owes'));
      };
      const customers = ['Ada', 'Ben', 'Cem'];
      for (const name of customers) expect((await s.make('owner', 'customers', { name, active: 'yes' })).statusCode).toBeLessThan(300);
      const owe = async (nr: string, name: string) => {
        const [{ id: key }] = (await s.rows(`SELECT id FROM shop_customers WHERE name = '${name}'`)) as [{ id: number }];
        expect((await s.make('owner', 'bills', { nr, state: 'past_due', customer_id: key })).statusCode).toBeLessThan(300);
      };
      await owe('A-1', 'Ada');
      await owe('B-1', 'Ben');
      await settingsRepo(s.meta).set('automations.oldMatches', null);
      await noteOldMatches(s.meta);
      // Ada and Ben are greeted as they were every hour before, and hear of no old bill.
      const all = (mark: string, names: string[]) => names.map((name) => `${mark} ${name}`);
      expect(await owing()).toEqual([...(passed ? all('owes-greets', customers) : [...all('owes', ['Ada', 'Ben']), 'owes-greets Cem']), ...all('owes-two-greets', customers)].sort());
      // "Nobody owes: a greeting" was told so of everybody. There is nothing to hold back where it stops.
      expect(clear).toEqual(['clear-greets Cem']);
      // Cem's is new. Ben's second bill makes two of them for the first time.
      await owe('C-1', 'Cem');
      await owe('B-2', 'Ben');
      const second = await owing();
      expect(second).toEqual([...(passed ? ['owes-greets Ada', 'owes-greets Ben', 'owes Cem'] : all('owes', customers)), 'owes-two Ben', ...all('owes-two-greets', ['Ada', 'Cem'])].sort());
      // Paid, and past due again: that is new, and Ada hears of it.
      await setState('A-1', 'paid');
      expect(await owing()).toContain('owes-greets Ada');
      await setState('A-1', 'past_due');
      expect(await owing()).toContain('owes Ada');
    });

    it('does not write about the old rows after all when its owner narrows it', async () => {
      const passed = dialect === 'sqlite';
      await s.rows('UPDATE shop_bills SET amount = 10');
      const rule = (await automationsRepo(s.meta).list()).find((one) => one.name === 'always')!;
      const trigger = structuredClone(rule.trigger) as { forEach: { where: unknown[] } };
      trigger.forEach.where.push({ left: { field: 'amount' }, op: 'gt', right: 5 });
      const res = await s.send('owner', 'PATCH', `/api/v1/automations/${rule.id}`, { trigger });
      expect(res.statusCode, res.body).toBe(200);
      const said = (await reminders()).filter((one) => one.startsWith('always'));
      // Ada's bill was past due anew, so it is no old one.
      expect(said).toContain('always A-1');
      expect(said.includes('always 2024-2')).toBe(!passed);
    });
  });
}
