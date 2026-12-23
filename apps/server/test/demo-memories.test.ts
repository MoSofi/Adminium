// SPDX-License-Identifier: MIT
/**
 * What a public demo's server keeps in memory: apart for each visitor
 * (`demo/per-visitor.ts`), and the locked setup once for everybody
 * (`demo/setup-reads.ts`). No database: each piece by itself.
 */
import type { MetaDb } from '@adminium/meta';
import type { CompiledQuery, QueryResult } from 'kysely';
import { describe, expect, it, vi } from 'vitest';

import { listRuleMadeRow, writingWithin } from '../src/apps/sample-ledger.js';
import { asNow, currentVisitor, runAs, type Visitor } from '../src/demo/context.js';
import { visitorCell, VisitorMap, visitorOwn, VisitorWeakMap } from '../src/demo/per-visitor.js';
import { createSetupReads } from '../src/demo/setup-reads.js';
import { RealtimeHub } from '../src/realtime/hub.js';
import { WidgetDataCache } from '../src/widget-data/cache.js';

const ada: Visitor = { id: 'ada', database: 'demo_ada' };
const ben: Visitor = { id: 'ben', database: 'demo_ben' };

describe('memory kept for each visitor', () => {
  it('a map holds the current visitor’s entries, through every way to read it', () => {
    const map = new VisitorMap<string, number>();
    map.set('a', 0);
    runAs(ada, () => map.set('a', 1).set('b', 2));
    runAs(ben, () => {
      expect([map.size, map.has('a'), map.get('a')]).toEqual([0, false, undefined]);
      map.set('a', 3);
    });
    runAs(ada, () => {
      expect([...map]).toEqual([['a', 1], ['b', 2]]);
      expect([[...map.keys()], [...map.values()], [...map.entries()].length]).toEqual([['a', 'b'], [1, 2], 2]);
      const seen: unknown[] = [];
      map.forEach((value, key, whole) => seen.push([key, value, whole === map]));
      expect(seen).toEqual([['a', 1, true], ['b', 2, true]]);
      expect(map.delete('b')).toBe(true);
      map.clear();
      expect(map.size).toBe(0);
    });
    runAs(ben, () => expect(map.get('a')).toBe(3));
    // Somebody with no copy shares the one store of work nobody asked for.
    runAs(null, () => expect(map.get('a')).toBe(0));
    expect(map.get('a')).toBe(0);
  });

  it('a weak map by the store handle, which every visitor shares, and a variable', () => {
    const store = {};
    const memo = new VisitorWeakMap<object, string>();
    const cell = visitorCell<string | null>(() => null);
    runAs(ada, () => {
      memo.set(store, 'of Ada');
      cell.value = 'of Ada';
    });
    runAs(ben, () => expect([memo.has(store), memo.get(store), cell.value]).toEqual([false, undefined, null]));
    runAs(ada, () => {
      expect([memo.get(store), cell.value]).toEqual(['of Ada', 'of Ada']);
      expect(memo.delete(store)).toBe(true);
    });
    expect(cell.value).toBeNull();
  });

  it('a part that remembers inside itself', () => {
    const books = visitorOwn(() => {
      const lines: string[] = [];
      return { name: 'books', add: (line: string) => lines.push(line), all: () => [...lines] };
    });
    runAs(ada, () => books.add('of Ada'));
    runAs(ben, () => expect([books.name, books.all()]).toEqual(['books', []]));
    runAs(ada, () => expect(books.all()).toEqual(['of Ada']));
    expect(books.all()).toEqual([]);
  });

  it('a row Adminium makes in one copy does not keep a removal of sample data waiting in another', async () => {
    // Entering it fails, there being no database: that it was at work is what counts.
    const target = { connectionId: 'conn', db: null as never, dialect: 'postgres', table: { primaryKey: ['id'] } as never };
    await runAs(ada, () => expect(listRuleMadeRow({} as MetaDb, target, { id: 1 }, [{} as never], 0)).rejects.toThrow());
    expect(runAs(ada, () => writingWithin('conn', 60_000))).toBe(true);
    expect(runAs(ben, () => writingWithin('conn', 60_000))).toBe(false);
  });

  it('what is called later runs as whoever asked for it', () => {
    const later = runAs(ada, () => asNow(() => currentVisitor()));
    expect(runAs(ben, later)).toBe(ada);
    expect(later()).toBe(ada);
    // On any other server the function is the one given.
    const plain = () => 1;
    expect(asNow(plain)).toBe(plain);
  });

  it('a live update reaches the sockets of the visitor it is about, and closing one person closes one visitor’s', () => {
    const hub = new RealtimeHub();
    const heard: string[] = [];
    const closed: string[] = [];
    for (const who of [ada, ben]) {
      runAs(who, () => {
        hub.subscribe('table:things', () => heard.push(who.id));
        hub.holdConnection('user_1', () => closed.push(who.id));
      });
    }
    runAs(ada, () => hub.publish('table:things', 'changed', {}));
    expect(heard).toEqual(['ada']);
    runAs(ben, () => expect(hub.closeUserConnections('user_1')).toBe(1));
    expect(closed).toEqual(['ben']);
    runAs(ada, () => expect(hub.isConnected('user_1')).toBe(true));
  });

  it('a dashboard number answered to one visitor is not another’s', () => {
    const cache = new WidgetDataCache();
    runAs(ada, () => cache.set('q', 7, 'conn', 'things'));
    runAs(ben, () => {
      expect(cache.get('q')).toBeUndefined();
      cache.set('q', 2, 'conn', 'things');
      cache.invalidateTable('conn', 'things');
    });
    runAs(ada, () => expect(cache.get('q')).toBe(7));
  });
});

describe('the setup, answered from memory', () => {
  const ask = (sql: string, ...parameters: unknown[]): CompiledQuery => ({ sql, parameters }) as unknown as CompiledQuery;
  const PAGES = 'select * from "adminium_pages" where "connection_id" = $1';
  const answers = (rows: unknown[]) => vi.fn(() => Promise.resolve({ rows } as QueryResult<unknown>));

  it('asks once for everybody, by statement and values, and hands out what nobody can change', async () => {
    const setup = createSetupReads();
    const db = answers([{ id: 'p1', config: { columns: ['a'] } }]);
    const [first, second] = await Promise.all([setup.read(ada, ask(PAGES, 'c1'), db), setup.read(null, ask(PAGES, 'c1'), db)]);
    expect(second).toBe(first);
    expect(db).toHaveBeenCalledTimes(1);
    await setup.read(ada, ask(PAGES, 'c2'), db);
    expect(db).toHaveBeenCalledTimes(2);
    expect(() => (first.rows[0] as { config: { columns: string[] } }).config.columns.push('b')).toThrow(TypeError);
  });

  it.each([
    ['another table', 'select * from "adminium_settings" where "key" = $1'],
    ['setup beside another table', 'select * from "adminium_pages" inner join "adminium_users" on true'],
    ['a locked row', `${PAGES} for update`],
    ['the clock', 'select now(), "id" from "adminium_pages"'],
    ['a shop’s own table', 'select * from "public"."things"'],
  ])('asks every time: %s', async (_, sql) => {
    const setup = createSetupReads();
    const db = answers([]);
    await setup.read(ada, ask(sql, 'x'), db);
    await setup.read(ada, ask(sql, 'x'), db);
    expect(db).toHaveBeenCalledTimes(2);
  });

  it('a visitor who changed setup all the same reads theirs, everybody else the setup, and it is told', async () => {
    const onOwnSetup = vi.fn();
    const setup = createSetupReads({ onOwnSetup });
    await setup.read(ada, ask(PAGES, 'c1'), answers(['of all']));
    // The table written is the one that counts, not one it reads.
    await setup.read(ada, ask('update "adminium_pages" set "title" = (select "name" from "adminium_roles" limit 1)'), answers([]));
    expect(onOwnSetup.mock.calls).toEqual([['adminium_pages']]);
    expect((await setup.read(ada, ask(PAGES, 'c1'), answers(['of Ada']))).rows).toEqual(['of Ada']);
    expect((await setup.read(ben, ask(PAGES, 'c1'), answers(['of Ben']))).rows).toEqual(['of all']);
  });

  it('a read that failed is not kept, and whoever waited for it asks for themselves', async () => {
    const setup = createSetupReads();
    const gone = setup.read(ada, ask(PAGES, 'c1'), () => Promise.reject(new Error('the copy went')));
    const waited = setup.read(ben, ask(PAGES, 'c1'), answers(['fine']));
    await expect(gone).rejects.toThrow('the copy went');
    expect((await waited).rows).toEqual(['fine']);
    expect((await setup.read(ada, ask(PAGES, 'c1'), answers(['again']))).rows).toEqual(['again']);
  });
});
