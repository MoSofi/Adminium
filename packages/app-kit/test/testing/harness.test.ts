// SPDX-License-Identifier: MIT
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';

import { describe, expect, it } from 'vitest';

import {
  BLOCK,
  bundle,
  filesUnder,
  integrityOf,
  rawTables,
  recordedRelease,
  solve,
  tarball,
  untar,
  until,
} from '../../src/testing/index.js';
import { CHECKOUT, folder } from './runner.js';

describe('packing an upload, and reading one back', () => {
  const files = {
    'package.json': Buffer.from('{"name":"x"}'),
    'staff/index.html': Buffer.from('<!doctype html>'),
    'empty.txt': Buffer.alloc(0),
    'big.bin': Buffer.alloc(BLOCK * 2 + 3, 7),
  };

  it('packs npm-shaped members that read back byte for byte', () => {
    const back = untar(tarball(files));
    expect(Object.keys(back)).toEqual(Object.keys(files));
    for (const [path, body] of Object.entries(files)) expect(back[path]?.equals(body), path).toBe(true);
  });

  it('packs the same bytes every time, so an integrity is stable', () => {
    expect(tarball(files).equals(tarball(files))).toBe(true);
    const packed = bundle(files);
    expect(packed.integrity).toBe(`sha512-${createHash('sha512').update(packed.buffer).digest('base64')}`);
    expect(integrityOf(packed.buffer)).toBe(packed.integrity);
  });

  it('writes a header whose checksum a tar reader accepts', () => {
    const header = untarHeader(tarball({ 'a.txt': Buffer.from('a') }));
    const stored = parseInt(header.subarray(148, 156).toString('latin1'), 8);
    const copy = Buffer.from(header);
    copy.fill(0x20, 148, 156);
    expect(stored).toBe(copy.reduce((sum, byte) => sum + byte, 0));
    expect(header.subarray(0, 100).toString('latin1').replace(/\0.*$/s, '')).toBe('package/a.txt');
  });

  it('reads a ustar prefix, and skips what is not a file', () => {
    const member = (name: string, prefix: string, type: string, body: Buffer) => {
      const header = Buffer.alloc(BLOCK);
      header.write(name, 0, 'latin1');
      header.write(`${body.length.toString(8).padStart(11, '0')}\0`, 124, 'latin1');
      header.write(type, 156, 'latin1');
      header.write(prefix, 345, 'latin1');
      return [header, body, Buffer.alloc((BLOCK - (body.length % BLOCK)) % BLOCK)];
    };
    const raw = Buffer.concat([
      ...member('dir/', 'package', '5', Buffer.alloc(0)),
      ...member('deep.txt', 'package/a/b', '0', Buffer.from('deep')),
      ...member('package/plain.txt', '', '\0', Buffer.from('plain')),
      Buffer.alloc(BLOCK * 2),
    ]);
    const back = untar(gzipSync(raw));
    expect(Object.keys(back)).toEqual(['a/b/deep.txt', 'plain.txt']);
    expect(back['a/b/deep.txt']?.toString()).toBe('deep');
  });

  it('collects every file under a folder, by its path below it', () => {
    const root = folder({ 'manifest.json': '{}', 'assets/a.js': 'a', 'assets/deep/b.css': 'b' });
    expect(Object.keys(filesUnder(root)).sort()).toEqual(['assets/a.js', 'assets/deep/b.css', 'manifest.json']);
    const into: Record<string, Buffer> = { 'kept.txt': Buffer.from('k') };
    filesUnder(join(root, 'assets'), 'staff/', into);
    expect(Object.keys(into).sort()).toEqual(['kept.txt', 'staff/a.js', 'staff/deep/b.css']);
  });
});

function untarHeader(packed: Buffer): Buffer {
  return Buffer.from(gunzipSync(packed).subarray(0, BLOCK));
}

describe('the release ledger', () => {
  it("finds a release in the app's RELEASES.json, or says there is none", () => {
    const root = folder({
      'RELEASES.json': JSON.stringify({ releases: [{ name: '@adminiumjs/app-x', version: '0.2.0', integrity: 'sha512-a' }] }),
    });
    expect(recordedRelease(root, '0.2.0')).toEqual({ name: '@adminiumjs/app-x', version: '0.2.0', integrity: 'sha512-a' });
    expect(recordedRelease(root, '0.3.0')).toBeNull();
  });
});

describe('solve and until', () => {
  it('finds a nonce with that many leading zero bits', () => {
    for (const difficulty of [0, 4, 9]) {
      const nonce = solve('salt-', difficulty);
      const digest = createHash('sha256').update(`salt-${nonce}`).digest();
      const bits = [...digest].map((b) => b.toString(2).padStart(8, '0')).join('');
      expect(bits.startsWith('0'.repeat(difficulty)), String(difficulty)).toBe(true);
    }
    expect(solve('salt-', 0)).toBe('0');
  });

  it('asks again until something is found, and gives up with the label', async () => {
    let asked = 0;
    expect(await until(async () => (++asked >= 3 ? 'here' : undefined), 'the thing', 1_000, 1)).toBe('here');
    expect(asked).toBe(3);
    await expect(until(async () => undefined, 'a reply', 5, 1)).rejects.toThrow('waited 0.005 s for a reply');
  });
});

describe('rawTables', () => {
  /** A Postgres client that answers each of the reader's questions with canned rows. */
  const fakePg = (ended: string[]) => ({
    Client: class {
      readonly url: string;
      constructor(options: { connectionString: string }) {
        this.url = options.connectionString;
      }
      async connect() {}
      async query(sql: string, args?: unknown[]) {
        if (sql.includes('information_schema.columns')) {
          return {
            rows: [
              { table_name: 'kit_a', column_name: 'id', data_type: 'integer', udt_name: 'int4', character_maximum_length: null, numeric_precision: 32, numeric_scale: 0, is_nullable: 'NO', column_default: null },
              { table_name: 'kit_a', column_name: 'name', data_type: 'text', udt_name: 'text', character_maximum_length: null, numeric_precision: null, numeric_scale: null, is_nullable: 'YES', column_default: "'x'::text" },
              { table_name: 'kit_b', column_name: 'v', data_type: 'text', udt_name: 'text', character_maximum_length: 9, numeric_precision: null, numeric_scale: null, is_nullable: 'YES', column_default: null },
              { table_name: 'other', column_name: 'v', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null },
            ],
          };
        }
        if (sql.includes('indisprimary')) return { rows: [{ table_name: 'kit_a', column_name: 'id', pos: 1 }] };
        if (sql.includes('pg_get_constraintdef')) return { rows: [{ def: `UNIQUE (name) of ${String(args?.[0])}` }, { def: 'CHECK (a)' }] };
        if (sql.includes('"kit_a"')) return { rows: [{ id: '1', name: null }] };
        return { rows: [{ v: 'b' }] };
      }
      async end() {
        ended.push(this.url);
      }
    },
  });

  /** A MySQL connection that does the same. */
  const fakeMysql = (asked: string[]) => ({
    createConnection: async (uri: string) => (asked.push(uri), {
      async query(sql: string, args?: unknown[]): Promise<[Record<string, unknown>[]]> {
        if (sql.includes('information_schema.COLUMNS')) {
          return [[
            { t: 'kit_a', c: 'id', type: 'int', nullable: 'NO', dflt: null, k: 'PRI', extra: 'auto_increment' },
            { t: 'kit_a', c: 'name', type: 'varchar(80)', nullable: 'YES', dflt: 'x', k: '', extra: '' },
            { t: 'kit_b', c: 'v', type: 'text', nullable: 'YES', dflt: null, k: '', extra: '' },
            { t: 'zzz', c: 'v', type: 'text', nullable: 'YES', dflt: null, k: '', extra: '' },
          ]];
        }
        if (sql.includes("CONSTRAINT_NAME = 'PRIMARY'")) return [args?.[1] === 'kit_a' ? [{ c: 'id' }] : []];
        if (sql.includes('information_schema.STATISTICS')) return [[{ i: 'PRIMARY', nu: 0, cols: 'id' }, { i: 'by_name', nu: 1, cols: 'name' }]];
        if (sql.includes('REFERENTIAL_CONSTRAINTS')) return [[{ c: 'name', t: 'kit_b', rc: 'v', u: 'CASCADE', d: 'RESTRICT' }]];
        if (sql.includes('CHECK_CONSTRAINTS')) return [[{ c: '(`id` > 0)' }]];
        return [[{ id: 1, name: null }]];
      },
      async end() {},
    }),
  });

  it('reads Postgres tables by prefix: columns, key order, rows as text and the constraints', async () => {
    const ended: string[] = [];
    const tables = await rawTables('postgres', 0, 'kit_db', 'kit_', {
      adminiumRepo: '',
      postgresUrl: 'postgres://u:p@127.0.0.1:5432/other',
      load: (name) => (expect(name).toBe('pg'), fakePg(ended)),
    });
    expect(Object.keys(tables)).toEqual(['kit_a', 'kit_b']);
    expect(tables['kit_a']).toEqual({
      columns: { id: 'integer/int4(,32,0) NOT NULL', name: "text/text(,,) DEFAULT 'x'::text" },
      rows: [{ id: '1', name: null }],
      key: ['id'],
      constraints: ['CHECK (a)', 'UNIQUE (name) of kit_a'],
    });
    expect(tables['kit_b']?.columns).toEqual({ v: 'text/text(9,,)' });
    expect(tables['kit_b']?.key).toEqual([]);
    expect(ended).toEqual(['postgres://u:p@127.0.0.1:5432/kit_db']);
  });

  it('reads MySQL tables the same way', async () => {
    const asked: string[] = [];
    const tables = await rawTables('mysql', 0, 'kit_db', 'kit_', {
      adminiumRepo: '',
      mysqlUrl: 'mysql://u:p@127.0.0.1:3306/other',
      load: (name) => (expect(name).toBe('mysql2/promise'), fakeMysql(asked)),
    });
    expect(Object.keys(tables)).toEqual(['kit_a', 'kit_b']);
    expect(tables['kit_a']).toEqual({
      columns: { id: 'int NOT NULL auto_increment', name: 'varchar(80) DEFAULT x' },
      rows: [{ id: '1', name: null }],
      key: ['id'],
      constraints: [
        'CHECK (`id` > 0)',
        'fk (name) → kit_b(v) on update CASCADE on delete RESTRICT',
        'index (name)',
        'index unique primary (id)',
      ],
    });
    expect(tables['kit_b']?.key).toEqual([]);
    expect(asked[0]).toBe('mysql://u:p@127.0.0.1:3306/kit_db');
  });

  const sqlite = (() => {
    try {
      return createRequire(join(CHECKOUT, 'apps', 'e2e', 'package.json'))('better-sqlite3') as new (file: string) => {
        exec(sql: string): void;
        close(): void;
      };
    } catch {
      return null;
    }
  })();

  it.skipIf(sqlite === null)("reads SQLite tables with the checkout's own driver", async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'app-kit-sqlite-')), 'source.db');
    const Database = sqlite as NonNullable<typeof sqlite>;
    const db = new Database(file);
    db.exec(`
      CREATE TABLE kit_rooms (id INTEGER PRIMARY KEY, name TEXT NOT NULL DEFAULT 'x', size INTEGER CHECK (size > 0));
      CREATE UNIQUE INDEX kit_rooms_name ON kit_rooms (name);
      CREATE TABLE kit_stays (room INTEGER REFERENCES kit_rooms(id) ON DELETE CASCADE, note TEXT);
      CREATE TABLE other (v TEXT);
      INSERT INTO kit_rooms (id, name, size) VALUES (2, 'b', NULL), (1, 'a', 3);
      INSERT INTO kit_stays (room, note) VALUES (1, NULL);
    `);
    db.close();
    const tables = await rawTables('sqlite', 0, 'unused', 'kit_', { adminiumRepo: CHECKOUT, sqliteFile: file });
    expect(Object.keys(tables)).toEqual(['kit_rooms', 'kit_stays']);
    expect(tables['kit_rooms']).toEqual({
      columns: { id: 'INTEGER PK1', name: "TEXT NOT NULL DEFAULT 'x'", size: 'INTEGER' },
      rows: [
        { id: '1', name: "'a'", size: '3' },
        { id: '2', name: "'b'", size: null },
      ],
      key: ['id'],
      constraints: ['CHECK (size > 0)', 'index unique c (name)'],
    });
    expect(tables['kit_stays']?.constraints).toEqual(['fk (room) → kit_rooms(id) on update NO ACTION on delete CASCADE']);
    expect(tables['kit_stays']?.rows).toEqual([{ room: '1', note: null }]);
  });

  it.skipIf(sqlite === null)('refuses a table name that is not plain, and reads the port\'s file by default', async () => {
    const port = 40_000 + Math.floor(Math.random() * 20_000);
    const file = join(tmpdir(), `adminium-e2e-source-sqlite-${String(port)}.db`);
    const Database = sqlite as NonNullable<typeof sqlite>;
    const db = new Database(file);
    db.exec('CREATE TABLE "kit-bad" (v TEXT);');
    db.close();
    try {
      await expect(rawTables('sqlite', port, 'unused', 'kit', { adminiumRepo: CHECKOUT })).rejects.toThrow('not a plain name: kit-bad');
    } finally {
      rmSync(file, { force: true });
    }
  });

  it('takes the server addresses from the environment when not given', async () => {
    const ended: string[] = [];
    const saved = { pg: process.env['TEST_POSTGRES_URL'], my: process.env['TEST_MYSQL_URL'] };
    process.env['TEST_POSTGRES_URL'] = 'postgres://127.0.0.1:5432/x';
    process.env['TEST_MYSQL_URL'] = 'mysql://127.0.0.1:3306/x';
    try {
      await rawTables('postgres', 0, 'from_env', 'none_', { adminiumRepo: '', load: () => fakePg(ended) });
      expect(ended).toEqual(['postgres://127.0.0.1:5432/from_env']);
      const asked: string[] = [];
      expect(await rawTables('mysql', 0, 'from_env', 'none_', { adminiumRepo: '', load: () => fakeMysql(asked) })).toEqual({});
    } finally {
      for (const [key, value] of [['TEST_POSTGRES_URL', saved.pg], ['TEST_MYSQL_URL', saved.my]] as const) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });
});
