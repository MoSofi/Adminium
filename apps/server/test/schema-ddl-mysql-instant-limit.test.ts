// SPDX-License-Identifier: MIT
/**
 * MORE COLUMNS THAN MYSQL ADDS INSTANTLY TO ONE TABLE.
 *
 * MySQL 8.0.29 and later refuse the 65th instant column change of a table
 * (the 256th from 9.1) with error 4092. An app's update asked for each column
 * instantly and stopped there. Now the refused column is added in place,
 * which rebuilds the table and starts the count again:
 *
 *  - an app's update over the limit goes through, its rows kept, and only the
 *    one refused column is added in place (what ran is in the change history);
 *  - an update that stops after it is finished by running it again;
 *  - no other refusal is retried, and Postgres and SQLite run what they ran;
 *  - a table above the row ceiling is not rebuilt unasked: the refusal names
 *    the statement that clears the way.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Kysely, MysqlDialect } from 'kysely';
import BetterSqlite3 from 'better-sqlite3';
import { parseDatabaseModel, type SchemaEdit } from '@adminium/engine';
import { createSqliteMetaDb, firstRun, connectionsRepo, schemaChangesRepo } from '@adminium/meta';

import { sha512Integrity } from '../src/add-ons/store.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { mysqlInPlaceInstead, mysqlRebuildStatement } from '../src/schema-ddl/compile.js';
import { applySchemaEdit, planSchemaEdit, type PlanServiceInput } from '../src/schema-ddl/service.js';
import { packageTarball } from './app-bundle-helpers.js';
import { TEST_SECRET } from './helpers.js';
import { LEGS, wholeServer, type WholeServer } from './whole-server.helpers.js';

const INSTANT = ', ALGORITHM=INSTANT';
const IN_PLACE = ', ALGORITHM=INPLACE, LOCK=NONE';

describe('the statement run instead', () => {
  const add = 'ALTER TABLE `orders` ADD COLUMN `note` text';

  it('is the same column, in place, for the one refusal that asks for it', () => {
    expect(mysqlInPlaceInstead(add + INSTANT, { errno: 4092 }, '8.4.3')).toBe(add + IN_PLACE);
    expect(mysqlInPlaceInstead(add + INSTANT, { errno: 4092 }, null)).toBe(add + IN_PLACE);
  });

  it('is none for another refusal, another statement, or MariaDB', () => {
    for (const errno of [1060, 1118, 1205, 1845, 1846, undefined]) expect(mysqlInPlaceInstead(add + INSTANT, { errno }, '8.4.3'), String(errno)).toBeNull();
    expect(mysqlInPlaceInstead(add + INSTANT, new Error('4092'), '8.4.3')).toBeNull();
    expect(mysqlInPlaceInstead(add + IN_PLACE, { errno: 4092 }, '8.4.3')).toBeNull();
    expect(mysqlInPlaceInstead(add, { errno: 4092 }, '8.4.3')).toBeNull();
    expect(mysqlInPlaceInstead(add + INSTANT, { errno: 4092 }, '10.11.6-MariaDB')).toBeNull();
  });

  it('names what an operator runs, by the table\u2019s own name', () => {
    expect(mysqlRebuildStatement('shop.or`ders')).toBe('ALTER TABLE `or``ders` FORCE, ALGORITHM=INPLACE, LOCK=NONE');
  });
});

describe('a table with no instant change left, by its size', () => {
  const COLUMN = { ordinal: 1, dbType: 'int', logicalType: 'integer', nullable: false, default: null, isPrimaryKey: true, isUnique: false, isGenerated: false, enumRef: null, maxLength: null, numericPrecision: null, numericScale: null, isArray: false, comment: null, references: null, semantics: null };
  const actual = parseDatabaseModel(
    JSON.stringify({
      irVersion: 1,
      dialect: 'mysql',
      name: 'shop',
      tables: [{ id: 'shop.orders', schema: 'shop', name: 'orders', kind: 'table', comment: null, columns: [{ ...COLUMN, name: 'id' }], primaryKey: ['id'], uniques: [], checks: [], indexes: [], rowCountEstimate: 0, rowCountExact: true, sizeBytes: null, activity: null, rls: null, system: false, semantics: null }],
      relations: [],
      enums: [],
    }),
  );
  const note = { name: 'note', logicalType: 'text' as const, nullable: true, default: null, maxLength: null, numericPrecision: null, numericScale: null, comment: null };
  const edit: SchemaEdit = { baseSnapshotId: 'snap_1', renames: { tables: [], columns: [] }, upsertTables: [], addColumns: [{ table: 'shop.orders', column: note }], alterColumns: [], dropTables: [] };

  /** Adds the column on a database whose table has no instant change left and holds over a million rows, as its count is given (one past the ceiling). */
  async function tried(over: Partial<PlanServiceInput>) {
    const meta = createSqliteMetaDb({ database: new BetterSqlite3(':memory:') });
    await firstRun(meta);
    const connection = await connectionsRepo(meta, dsnCryptoFromSecret(TEST_SECRET)).create({ name: 'Shop', engine: 'mysql', introspectDsn: 'mysql://shop@127.0.0.1/shop' });
    const db = new Kysely<Record<string, Record<string, unknown>>>({ dialect: new MysqlDialect({ pool: {} as never }) });
    const ran: string[] = [];
    db.executeQuery = (async (query: { sql: string }) => {
      if (query.sql.endsWith(INSTANT)) throw Object.assign(new Error('Maximum row versions reached for table shop/orders.'), { errno: 4092 });
      if (query.sql.startsWith('ALTER')) ran.push(query.sql);
      return { rows: [] };
    }) as never;
    const input: PlanServiceInput = { meta, connectionId: connection.id, edit, actual, dialect: 'mysql', serverVersion: '8.4.3', maxIdentifierLength: 64, metaSharesDatabase: false, db, countRows: async () => ({ value: 1_000_001, capped: true }), ...over };
    const plan = await planSchemaEdit(input);
    const result = await applySchemaEdit({ ...input, checksum: plan.checksum, createdBy: null, superAdmin: true });
    await meta.db.destroy();
    return { plan, result, ran };
  }

  it('is rebuilt under the ceiling, and the history keeps the statement that ran', async () => {
    const { plan, result, ran } = await tried({ countRows: async () => ({ value: 1_000_000, capped: false }) });
    expect(result.status, String(result.error)).toBe('applied');
    expect(ran).toEqual(['ALTER TABLE `orders` ADD COLUMN `note` text' + IN_PLACE]);
    expect(plan.steps[0]!.sql).toEqual(['ALTER TABLE `orders` ADD COLUMN `note` text' + INSTANT]);
    expect(result.steps[0]!.sql).toEqual(ran);
  });

  it('is left alone above it, or uncounted, with the way out; and rebuilt for who opened that door', async () => {
    for (const over of [{}, { countRows: async () => null }, { ceilingDoor: { superAdmin: false, acknowledged: new Set(['shop.orders']) } }] satisfies Partial<PlanServiceInput>[]) {
      const { result, ran } = await tried(over);
      expect([result.status, ran]).toEqual(['failed', []]);
      expect(result.error).toContain('countRows' in over ? 'could not count its rows' : 'over 1,000,000 rows');
      expect(result.error).toContain('ALTER TABLE `orders` FORCE, ALGORITHM=INPLACE, LOCK=NONE');
    }
    const opened = await tried({ ceilingDoor: { superAdmin: true, acknowledged: new Set(['shop.orders']) } });
    expect(opened.result.status, String(opened.result.error)).toBe('applied');
  });
});

const id = { ref: 'id', type: 'int', role: 'pk' };
const GAINED = ['colour', 'size', 'weight', 'finish', 'paper'];
/** A small app whose orders gain five columns in 0.2.0, one linked to a table the version brings, and two more in 0.3.0. */
function press(version: '0.1.0' | '0.2.0' | '0.3.0'): Record<string, unknown> {
  const text = (ref: string) => ({ ref, type: 'text', maxLength: 40, nullable: true });
  const second = version !== '0.1.0';
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'press',
    name: 'Press',
    version,
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'MIT',
    description: { key: 'mft.press.desc', fallback: 'A press.' },
    categories: ['commerce'],
    compatibility: { minAdminiumVersion: '0.3.61', engines: ['postgres', 'mysql', 'sqlite'] },
    navGroups: [{ key: 'press', label: { 'en-US': 'Press' }, order: 1 }],
    requiredSchema: {
      prefixed: true,
      tables: [
        {
          ref: 'orders',
          columns: [
            id,
            { ref: 'number', type: 'text', maxLength: 40 },
            ...(second ? [...GAINED.map(text), { ref: 'copies', type: 'int', default: 1 }, { ref: 'stock_id', type: 'fk', references: 'stocks', nullable: true }] : []),
            ...(version === '0.3.0' ? [text('fold'), text('trim')] : []),
          ],
        },
        ...(second ? [{ ref: 'stocks', columns: [id, { ref: 'name', type: 'text', maxLength: 40 }] }] : []),
      ],
    },
    roles: [{ key: 'desk', name: 'Desk', permissions: ['app:@:staff', 'table:@orders:read'] }],
    pages: [{ ref: 'press-orders', template: 'page-crud', title: { key: 'p.orders', fallback: 'Orders' }, nav: { group: 'press', icon: 'list', order: 1 }, bindings: { rows: 'orders' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  };
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`an app's update that adds more columns than one table takes [${dialect}]`, () => {
    let s: WholeServer;
    const orders = 'press_orders';

    const update = async (version: '0.2.0' | '0.3.0') => {
      const tarball = packageTarball({ 'manifest.json': JSON.stringify(press(version)), 'staff/index.html': '<!doctype html><html><body></body></html>' });
      const staged = await s.app.inject({ method: 'POST', url: `/api/v1/apps/upload?expectedSha512=${encodeURIComponent(sha512Integrity(tarball))}`, headers: { cookie: s.cookie['owner']!, 'content-type': 'application/octet-stream' }, payload: Buffer.from(tarball) });
      expect(staged.statusCode, staged.body).toBe(200);
      return s.send('owner', 'POST', '/api/v1/apps/press/update', {});
    };
    const refusal = async (statement: string): Promise<number | null> => {
      try {
        await s.rows(statement);
        return null;
      } catch (error) {
        return (error as { errno?: number }).errno ?? -1;
      }
    };
    /** Uses up a table's instant changes but `spare`, as years of updates would. MySQL's own limit is found by reaching it. */
    const useUp = async (spare: number): Promise<number> => {
      if (dialect !== 'mysql') return 0;
      const change = (n: number) => refusal(`ALTER TABLE ${orders} ${n % 2 === 0 ? 'ADD COLUMN spent int NULL' : 'DROP COLUMN spent'}${INSTANT}`);
      let limit = 0;
      while (limit < 400) {
        const errno = await change(limit);
        if (errno !== null) {
          expect(errno).toBe(4092);
          break;
        }
        limit += 1;
      }
      if (limit % 2 === 1) await s.rows(`ALTER TABLE ${orders} DROP COLUMN spent`);
      await s.rows(`ALTER TABLE ${orders} FORCE${IN_PLACE}`);
      for (let n = 0; n < limit - spare; n += 1) expect(await change(n)).toBeNull();
      return limit;
    };
    /** Every statement the last changes ran on the orders, oldest first. */
    const added = async (): Promise<string[]> => {
      const changes = await schemaChangesRepo(s.meta).listForConnection(s.connectionId);
      return [...changes].reverse().flatMap((change) => change.steps.filter((step) => step.kind === 'add-column' && step.outcome === 'succeeded').flatMap((step) => step.sql));
    };
    const columns = async (): Promise<string[]> => Object.keys((await s.rows(`SELECT * FROM ${orders} WHERE id = 1`))[0]!);

    beforeAll(async () => {
      s = await wholeServer(dialect, press('0.1.0'));
      await s.rows(`INSERT INTO ${orders} (id, number) VALUES (1, 'P-1'), (2, 'P-2')`);
    }, 240_000);
    afterAll(async () => {
      await s?.close();
    });

    it('goes through, with the rows kept, and adds one column in place', async () => {
      const limit = await useUp(2);
      if (dialect === 'mysql') expect(limit).toBeGreaterThanOrEqual(64);
      const done = await update('0.2.0');
      expect(done.statusCode, done.body).toBe(200);
      expect(await columns()).toEqual(expect.arrayContaining([...GAINED, 'copies', 'stock_id']));
      expect((await s.rows(`SELECT number, copies FROM ${orders} ORDER BY id`)).map((row) => `${String(row['number'])} ${String(row['copies'])}`)).toEqual(['P-1 1', 'P-2 1']);
      const ran = await added();
      expect(ran.filter((one) => one.includes('ADD COLUMN'))).toHaveLength(7);
      // Two instant ones were left: the third is added in place, and the count starts again.
      expect(ran.map((one) => one.endsWith(IN_PLACE))).toEqual(ran.map((_, n) => dialect === 'mysql' && n === 2));
      if (dialect !== 'mysql') expect(ran.join(' ')).not.toContain('ALGORITHM');
    }, 240_000);

    it('is finished by running it again when it stops after the rebuilt column, and no other refusal is tried twice', async () => {
      await useUp(0);
      const { db } = await s.manager.data(s.connectionId);
      const real = db.executeQuery.bind(db);
      const tried: string[] = [];
      let errno = 1845;
      // The database refuses the second column (`trim`), with another error than the one that asks for a rebuild.
      db.executeQuery = (async (query: { sql: string }, ...rest: never[]) => {
        if (/ADD COLUMN/.test(query.sql)) {
          tried.push(query.sql);
          if (query.sql.includes('trim')) throw Object.assign(new Error('Not now.'), { errno });
        }
        return real(query as never, ...rest);
      }) as never;
      try {
        for (const next of [1845, 1205]) {
          errno = next;
          tried.length = 0;
          const stopped = await update('0.3.0');
          expect(stopped.statusCode, stopped.body).toBeGreaterThanOrEqual(400);
          expect(stopped.body).toContain('Not now.');
          expect(tried.filter((one) => one.includes('trim'))).toHaveLength(1);
        }
      } finally {
        db.executeQuery = real as never;
      }
      expect(await columns()).toContain('fold');
      expect(await columns()).not.toContain('trim');
      const finished = await update('0.3.0');
      expect(finished.statusCode, finished.body).toBe(200);
      expect(finished.json()).toMatchObject({ from: '0.2.0', to: '0.3.0' });
      expect(await columns()).toEqual(expect.arrayContaining(['fold', 'trim']));
      const last = (await added()).slice(-2);
      expect(last.map((one) => [one.includes('fold'), one.endsWith(IN_PLACE)])).toEqual([[true, dialect === 'mysql'], [false, false]]);
      expect(Number((await s.rows(`SELECT count(*) AS n FROM ${orders}`))[0]!['n'])).toBe(2);
    }, 240_000);
  });
}
