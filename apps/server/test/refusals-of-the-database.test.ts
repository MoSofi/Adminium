// SPDX-License-Identifier: MIT
/**
 * TWO THINGS A DATABASE SAYS IN ITS OWN WORDS, SAID IN OURS, on SQLite,
 * Postgres and MySQL.
 *
 *  - A key in the address that can name no row (a word where a number
 *    belongs, a number past the column's) is a row that is not there: 404 on
 *    every route of a row, never Postgres' type error as a 500, and never
 *    MySQL's reading of `1abc` as 1.
 *  - A MySQL server that keeps its binary log by statement refuses every save
 *    that runs at `READ COMMITTED`: 409, the setting and where to change it,
 *    nothing of MySQL's own sentence and nothing saved; and the server's log
 *    says it at the start.
 */
import { Kysely, MysqlAdapter, MysqlIntrospector, MysqlQueryCompiler, sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { binlogByStatement, warnOfBinlogs } from '../src/connections/binlog.js';
import { isBinlogRefusal } from '../src/crud/db-errors.js';
import type { ResolvedTable } from '../src/crud/identifiers.js';
import { parseRecordId } from '../src/crud/records.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const en = (value: string) => ({ 'en-US': value });

const app = (): Record<string, unknown> => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'depot',
  name: 'Depot',
  version: '0.1.0',
  publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
  license: 'MIT',
  description: { key: 'mft.depot.desc', fallback: 'A depot.' },
  categories: ['crm'],
  compatibility: { minAdminiumVersion: '0.4.0', engines: ['postgres', 'mysql', 'sqlite'] },
  navGroups: [{ key: 'depot', label: en('Depot'), order: 1 }],
  requiredSchema: {
    prefixed: true,
    tables: [
      { ref: 'orders', columns: [id, { ref: 'title', type: 'text', maxLength: 80, nullable: true }, { ref: 'total', type: 'int', default: 0, rules: { rollup: { from: 'lines', via: 'order_id', sum: 'amount' } } }] },
      { ref: 'lines', columns: [id, { ref: 'order_id', type: 'fk', references: 'orders' }, { ref: 'amount', type: 'int', default: 0 }] },
    ],
  },
  roles: [{ key: 'desk', name: 'Desk', permissions: ['table:@orders:read', 'page:@depot-orders:view'] }],
  pages: [{ ref: 'depot-orders', template: 'page-crud', title: { key: 't.orders', fallback: 'Orders' }, nav: { group: 'depot', icon: 'list', order: 1 }, bindings: { rows: 'orders' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
});

/** A MySQL server that answers every question with this row: the one the tests run on may keep no binary log. */
const answering = (row: Record<string, unknown>): Kysely<Record<string, Record<string, unknown>>> =>
  new Kysely({
    dialect: {
      createAdapter: () => new MysqlAdapter(),
      createIntrospector: (db) => new MysqlIntrospector(db),
      createQueryCompiler: () => new MysqlQueryCompiler(),
      createDriver: () => ({
        init: async () => undefined,
        acquireConnection: async () => ({ executeQuery: async () => ({ rows: [row] as never[] }), streamQuery: () => { throw new Error('unused'); } }),
        beginTransaction: async () => undefined,
        commitTransaction: async () => undefined,
        rollbackTransaction: async () => undefined,
        releaseConnection: async () => undefined,
        destroy: async () => undefined,
      }),
    },
  });

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`what the database refuses, on ${dialect}`, () => {
    let s: WholeServer;
    const at = (ref: string, rest = '') => `/api/v1/data/${s.connectionId}/${s.t(ref)}${rest}`;
    const order = async () => (await s.rows('SELECT id, title, total FROM depot_orders WHERE id = 1'))[0];

    beforeAll(async () => {
      s = await wholeServer(dialect, app(), { people: { mia: ['desk'] } });
      await s.rows(`INSERT INTO depot_orders (id, title, total) VALUES (1, 'First', 5)`);
      await s.rows(`INSERT INTO depot_lines (id, order_id, amount) VALUES (1, 1, 5)`);
    }, 240_000);
    afterAll(async () => s?.close());

    it('answers a key that can name no row as a row that is not there', async () => {
      for (const key of ['abc', '1abc', '1.5', '99999999999', '99999999999999999999']) {
        const asked = [
          ['GET', at('orders', `/${key}`)],
          ['GET', at('orders', `/${key}/references`)],
          ['GET', at('orders', `/${key}/history`)],
          ['PATCH', at('orders', `/${key}`), { values: { title: 'Other' } }],
          ['DELETE', at('orders', `/${key}?dryRun=true`)],
          ['DELETE', at('orders', `/${key}`)],
        ] as const;
        for (const [method, url, body] of asked) expect((await s.send('owner', method, url, body)).statusCode, `${method} ${url}`).toBe(404);
      }
      expect((await s.send('owner', 'GET', at('orders', '/1'))).statusCode).toBe(200);
      expect(await order()).toMatchObject({ title: 'First' });
      // Somebody who may not change it hears that first.
      expect((await s.send('mia', 'PATCH', at('orders', '/abc'), { values: { title: 'Other' } })).statusCode).toBe(403);
    });

    it.skipIf(dialect !== 'mysql')('says which MySQL setting stands in the way, and saves nothing', async () => {
      const { db } = await s.manager.data(s.connectionId);
      // The server's own refusal, met as it comes: on one session, never on the server.
      const [log] = await s.rows('SELECT @@GLOBAL.log_bin AS kept');
      const kept = Number(log!['kept']) === 1;
      const refused = await db.connection().execute(async (one) => {
        await sql`SET SESSION binlog_format = 'STATEMENT'`.execute(one);
        try {
          // Without a binary log nothing is refused.
          expect(await binlogByStatement(one)).toBe(kept);
          return await one.transaction().setIsolationLevel('read committed').execute((trx) => sql`UPDATE depot_orders SET title = 'By statement' WHERE id = 1`.execute(trx)).then(() => null, (error: unknown) => error);
        } finally {
          await sql`SET SESSION binlog_format = 'ROW'`.execute(one);
        }
      });
      expect(refused === null).toBe(!kept);
      if (kept) expect(isBinlogRefusal(refused)).toBe(true);
      await s.rows(`UPDATE depot_orders SET title = 'First' WHERE id = 1`);
      expect(await binlogByStatement(db)).toBe(false);

      // The same error, on every connection of the pool.
      const signal = `SIGNAL SQLSTATE 'HY000' SET MYSQL_ERRNO = 1665, MESSAGE_TEXT = 'Cannot execute statement: impossible to write to binary log'`;
      await s.rows(`CREATE TRIGGER depot_no_change BEFORE UPDATE ON depot_orders FOR EACH ROW ${signal}`);
      await s.rows(`CREATE TRIGGER depot_no_line BEFORE INSERT ON depot_lines FOR EACH ROW ${signal}`);
      try {
        const tries = [
          await s.send('owner', 'PATCH', at('orders', '/1'), { values: { title: 'Other' } }),
          await s.send('owner', 'POST', at('lines'), { values: { order_id: 1, amount: 3 } }),
          await s.send('owner', 'PATCH', at('lines', '/1'), { values: { amount: 9 } }),
          await s.send('owner', 'POST', at('orders', '/bulk'), { action: 'update', ids: ['1'], values: { title: 'Other' } }),
        ];
        for (const reply of tries) {
          expect(said(reply)).toBe('409 BINLOG_STATEMENT');
          expect(reply.json()).toMatchObject({ error: { details: { setting: 'binlog_format', needed: ['ROW', 'MIXED'] } } });
          expect(reply.body).toContain('binlog_format to ROW');
          expect(reply.body).not.toContain('Cannot execute');
        }
      } finally {
        await s.rows('DROP TRIGGER depot_no_change');
        await s.rows('DROP TRIGGER depot_no_line');
      }
      expect(await order()).toMatchObject({ title: 'First', total: 5 });
      expect(await s.rows('SELECT id, amount FROM depot_lines')).toEqual([{ id: 1, amount: 5 }]);
    });

    it('says it in the log at the start, for a MySQL server that keeps it so', async () => {
      const told: unknown[] = [];
      const logger = { warn: (data: unknown) => void told.push(data) };
      await warnOfBinlogs({ manager: s.manager, logger });
      expect(told).toEqual([]);
      if (dialect !== 'mysql') return;
      const by = (format: string, kept: number) => warnOfBinlogs({ manager: { connections: s.manager.connections, data: async () => ({ db: answering({ format, kept }) }) as never }, logger });
      for (const [format, kept] of [['ROW', 1], ['MIXED', 1], ['STATEMENT', 0]] as const) await by(format, kept);
      expect(told).toEqual([]);
      await by('STATEMENT', 1);
      expect(told).toEqual([expect.objectContaining({ connectionId: s.connectionId, setting: 'binlog_format' })]);
      // One that is away is passed over.
      await warnOfBinlogs({ manager: { connections: s.manager.connections, data: async () => Promise.reject(new Error('away')) }, logger });
      expect(told).toHaveLength(1);
    });
  });
}

describe('a key read from an address', () => {
  const table = (types: Record<string, [string, string]>, typedKeys?: 'postgres' | 'mysql'): ResolvedTable =>
    ({
      id: 'public.t',
      primaryKey: Object.keys(types),
      columns: new Map(Object.entries(types).map(([name, [logicalType]]) => [name, { name, logicalType }])),
      table: { columns: Object.entries(types).map(([name, [logicalType, dbType]]) => ({ name, logicalType, dbType })) },
      ...(typedKeys === undefined ? {} : { typedKeys }),
    }) as unknown as ResolvedTable;
  const reads = (one: ResolvedTable, raw: string) => {
    try {
      return parseRecordId(one, raw);
    } catch (error) {
      return (error as { code: string }).code;
    }
  };

  it('holds a key to its type where the database does', () => {
    const uuid = table({ id: ['uuid', 'uuid'] }, 'postgres');
    expect(reads(uuid, 'abc')).toBe('NOT_FOUND');
    expect(reads(uuid, '018f2b3c-1111-7222-8333-444455556666')).toEqual({ id: '018f2b3c-1111-7222-8333-444455556666' });
    const small = table({ id: ['integer', 'smallint'] }, 'postgres');
    expect(reads(small, '32767')).toEqual({ id: 32767 });
    expect(reads(small, '32768')).toBe('NOT_FOUND');
    expect(reads(table({ id: ['integer', 'int unsigned'] }, 'mysql'), '4294967295')).toEqual({ id: 4294967295 });
    expect(reads(table({ code: ['varchar', 'character varying(9)'] }, 'postgres'), 'abc')).toEqual({ code: 'abc' });
  });

  it('reads a key of several columns as Postgres hands it over', () => {
    const pair = table({ a: ['bigint', 'bigint'], b: ['integer', 'integer'] }, 'postgres');
    expect(reads(pair, '["9007199254740993",2]')).toEqual({ a: '9007199254740993', b: 2 });
    expect(reads(pair, '["9223372036854775808",2]')).toBe('NOT_FOUND');
    expect(reads(pair, '["x",2]')).toBe('NOT_FOUND');
  });

  it('leaves SQLite its own way: a number column there may hold a word', () => {
    expect(reads(table({ id: ['integer', 'INT'] }), 'A1')).toEqual({ id: 'A1' });
  });
});
