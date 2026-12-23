// SPDX-License-Identifier: MIT
/**
 * Many people asked about in one go (`retention/held.ts`) get the answer each
 * would get alone, also where the database takes two spellings of a key for
 * one person: a guess there would let the rows of somebody go who is still
 * held.
 */
import BetterSqlite3 from 'better-sqlite3';
import { Kysely, MysqlDialect, sql, SqliteDialect } from 'kysely';
import { afterEach, describe, expect, it } from 'vitest';

import type { SourceDatabase } from '../src/connections/manager.js';
import type { ResolvedTable } from '../src/crud/identifiers.js';
import { peopleHeld, personHeld, type Holds } from '../src/retention/held.js';

const MYSQL = process.env['TEST_MYSQL_URL'] || undefined;
const NOW = Date.parse('2026-06-15T10:00:00Z');
const clock = { now: NOW, timezone: 'UTC' };
const tableOf = (id: string, columns: Record<string, string>): ResolvedTable => ({ id, name: id, primaryKey: ['id'], columns: new Map(Object.entries(columns).map(([name, logicalType]) => [name, { name, logicalType }])) }) as unknown as ResolvedTable;
const passes = tableOf('passes', { id: 'integer', person: 'text', state: 'text', ended: 'timestamptz' });
const packs = tableOf('packs', { id: 'integer', person: 'text', order_id: 'text', days: 'integer' });
const orders = tableOf('orders', { id: 'text', paid: 'timestamptz' });

describe('many people, asked about together', () => {
  let db: Kysely<SourceDatabase>;
  let asked = 0;
  const open = async (collate: string): Promise<void> => {
    asked = 0;
    db = new Kysely<SourceDatabase>({ dialect: new SqliteDialect({ database: new BetterSqlite3(':memory:') }), log: () => void (asked += 1) });
    await sql.raw(`CREATE TABLE passes (id INTEGER PRIMARY KEY, person TEXT COLLATE ${collate}, state TEXT, ended TEXT)`).execute(db);
    await sql.raw(`CREATE TABLE orders (id TEXT COLLATE ${collate} PRIMARY KEY, paid TEXT)`).execute(db);
    await sql.raw(`CREATE TABLE packs (id INTEGER PRIMARY KEY, person TEXT COLLATE ${collate}, order_id TEXT COLLATE ${collate}, days INTEGER)`).execute(db);
    asked = 0;
  };
  const holds = (more: Partial<Holds> = {}): Holds => ({
    by: [
      { table: 'passes', person: 'person', open: { column: 'state', in: ['active'] }, ended: 'ended' },
      { table: 'packs', person: 'person', until: { via: 'order_id', from: 'paid', days: 'days' } },
    ] as Holds['by'],
    table: (ref) => ({ passes, packs })[ref] ?? null,
    linked: () => orders,
    ...more,
  });
  const run = (statement: string) => sql.raw(statement).execute(db);
  const alone = async (people: readonly string[]) => new Map(await Promise.all(people.map(async (one) => [one, await personHeld(db, holds(), one, clock)] as const)));
  afterEach(async () => {
    await db.destroy();
  });

  it('answers for each as if they were asked about alone, with one statement for each source', async () => {
    await open('BINARY');
    const people = Array.from({ length: 150 }, (_, at) => `p${String(at)}`);
    for (const [at, one] of people.entries()) {
      if (at % 5 === 0) await run(`INSERT INTO passes (person, state) VALUES ('${one}', 'active')`);
      if (at % 5 === 1) await run(`INSERT INTO passes (person, state, ended) VALUES ('${one}', 'ended', '2026-01-02T10:00:00Z'), ('${one}', 'ended', '2025-01-02T10:00:00Z')`);
      if (at % 5 === 2) await run(`INSERT INTO passes (person, state) VALUES ('${one}', 'ended')`);
      if (at % 5 === 3) {
        await run(`INSERT INTO orders (id, paid) VALUES ('o${String(at)}', '${at % 2 === 0 ? '2026-06-01' : '2025-03-01'}T10:00:00Z')`);
        await run(`INSERT INTO packs (person, order_id, days) VALUES ('${one}', 'o${String(at)}', 90)`);
      }
    }
    asked = 0;
    const together = await peopleHeld(db, holds(), people, clock);
    expect(asked).toBe(3);
    expect(together).toEqual(await alone(people));
    expect([together.get('p0'), together.get('p1'), together.get('p2'), together.get('p3'), together.get('p8'), together.get('p4')]).toEqual([
      { held: true },
      { held: false, ended: '2026-01-02', undated: false },
      { held: false, ended: null, undated: true },
      { held: false, ended: '2025-05-30', undated: false },
      { held: true },
      { held: false, ended: null, undated: false },
    ]);
  });

  it.each([
    ['NOCASE', ['Ann', 'bob'], ['ANN', 'Bob']],
    ['NOCASE', ['Ann', 'ANN', 'bob'], ['ann', 'bob']],
    ['RTRIM', ['ann', 'bob'], ['ann ', 'bob']],
    ['BINARY', ['ann', 'Ann'], ['ann']],
    ['BINARY', ['ü', 'u'], ['ü']],
  ])('holds whoever the database says a row is about (%s, %j)', async (collate, people, named) => {
    await open(collate);
    for (const one of named) await run(`INSERT INTO passes (person, state) VALUES ('${one}', 'active')`);
    const together = await peopleHeld(db, holds(), people, clock);
    expect(together).toEqual(await alone(people));
    expect([...together.values()].filter((one) => one.held === true).length).toBe(collate === 'BINARY' ? 1 : people.length);
  });

  it.skipIf(MYSQL === undefined)('holds everybody MySQL takes for the one a row names, accents and all', async () => {
    const { createPool } = await import('mysql2');
    const name = `held_${String(process.pid)}_${String(Date.now())}`;
    const admin = new Kysely<SourceDatabase>({ dialect: new MysqlDialect({ pool: createPool({ uri: MYSQL!, connectionLimit: 1 }) }) });
    await sql.raw(`CREATE DATABASE ${name}`).execute(admin);
    try {
      const uri = new URL(MYSQL!);
      uri.pathname = `/${name}`;
      db = new Kysely<SourceDatabase>({ dialect: new MysqlDialect({ pool: createPool({ uri: uri.toString(), connectionLimit: 1 }) }) });
      await run('CREATE TABLE passes (id INT AUTO_INCREMENT PRIMARY KEY, person VARCHAR(40) COLLATE utf8mb4_0900_ai_ci, state VARCHAR(20), ended VARCHAR(40)) DEFAULT CHARSET utf8mb4');
      await run('CREATE TABLE packs (id INT AUTO_INCREMENT PRIMARY KEY, person VARCHAR(40), order_id VARCHAR(40), days INT)');
      await run('CREATE TABLE orders (id VARCHAR(40) PRIMARY KEY, paid VARCHAR(40))');
      await run(`INSERT INTO passes (person, state) VALUES ('müller', 'active')`);
      for (const people of [['muller', 'müller', 'bob'], ['muller', 'bob']]) {
        const together = await peopleHeld(db, holds(), people, clock);
        expect([...together].filter(([, one]) => one.held === true).map(([key]) => key)).toEqual(people.filter((one) => one !== 'bob'));
      }
    } finally {
      await sql.raw(`DROP DATABASE IF EXISTS ${name}`).execute(admin);
      await admin.destroy();
    }
  });

  it('finds the row a link names, however it is spelled', async () => {
    await open('NOCASE');
    await run(`INSERT INTO orders (id, paid) VALUES ('ORDER', '2026-06-01T10:00:00Z')`);
    await run(`INSERT INTO packs (person, order_id, days) VALUES ('ann', 'order', 90)`);
    expect(await peopleHeld(db, holds(), ['ann', 'bob'], clock)).toEqual(new Map([['ann', { held: true }], ['bob', { held: false, ended: null, undated: false }]]));
  });

  it('says of nobody that they are free when a source cannot be read, but for whom another one holds', async () => {
    await open('BINARY');
    await run(`INSERT INTO passes (person, state) VALUES ('ann', 'active')`);
    const away = holds({ table: (ref) => (ref === 'passes' ? passes : null) });
    expect(await peopleHeld(db, away, ['ann', 'bob'], clock)).toEqual(new Map([['ann', { held: true }], ['bob', { held: 'unreadable', source: 'packs' }]]));
  });
});
