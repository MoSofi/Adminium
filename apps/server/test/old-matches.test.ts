// SPDX-License-Identifier: MIT
/**
 * RULES ON THE CLOCK AFTER THE UPDATE THAT MADE THEM FIND THEIR ROWS, on
 * SQLite, Postgres and MySQL: SQLite never found a text with `_`, `%` or a
 * backslash, so the old rows are taken as seen there and the rule begins with
 * what comes. The others found them before, and go on as they were.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { automationsRepo, settingsRepo } from '@adminium/meta';

import { noteOldMatches, takeOldMatches } from '../src/automations/old-matches.js';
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
        { ref: 'bills', columns: [id, { ref: 'nr', type: 'text', maxLength: 40 }, { ref: 'state', type: 'text', maxLength: 40 }] },
        { ref: 'reminders', columns: [id, { ref: 'rule', type: 'text', maxLength: 40 }, { ref: 'bill', type: 'text', maxLength: 40 }] },
      ],
    },
    roles: [{ key: 'manager', name: 'Manager', permissions: ['table:@bills:read', 'page:@shop-bills:view'] }],
    pages: [{ ref: 'shop-bills', template: 'page-crud', title: { key: 't.bills', fallback: 'Bills' }, nav: { group: 'shop', icon: 'list', order: 1 }, bindings: { rows: 'bills' } }],
    automations: [rule('once', true), rule('always', false), rule('spell', 'per-spell'), rule('plain', true, 'open')],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  };
}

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
      expect(await pending()).toHaveLength(3);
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
  });
}
