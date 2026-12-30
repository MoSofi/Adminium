// SPDX-License-Identifier: MIT
/**
 * What is done right before a commit is done inside the save, on every
 * engine: it reads what the save wrote and nobody else can see yet, what it
 * writes is kept with the save or not at all, and it is told of a commit that
 * went through and of no other. Kysely takes no more queries through the
 * save's own handle by then (from 0.29.10 on).
 */
import { randomBytes } from 'node:crypto';

import BetterSqlite3 from 'better-sqlite3';
import { CamelCasePlugin, Kysely, MysqlDialect, PostgresDialect, sql, SqliteDialect, type Dialect } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { commitByHand, committingDialect, noteWritten, savesAs, type CommitWatch, type SavedAs, type WrittenTable } from '../src/connections/before-commit.js';
import { LEGS, MYSQL_URL, POSTGRES_URL } from './invoicing-install.helpers.js';

type Db = Kysely<Record<string, Record<string, unknown>>>;
const TABLE: WrittenTable = { id: 'notes', schema: '', name: 'notes', primaryKey: ['id'], columns: new Map() };

/** An empty database of its own, and the way to drop it. */
async function emptyDatabase(engine: (typeof LEGS)[number][0]): Promise<{ dialect: Dialect; drop: () => Promise<void> }> {
  const name = `adminium_commit_${randomBytes(4).toString('hex')}`;
  const at = (base: string) => Object.assign(new URL(base), { pathname: `/${name}` }).toString();
  if (engine === 'sqlite') return { dialect: new SqliteDialect({ database: new BetterSqlite3(':memory:') }), drop: async () => Promise.resolve() };
  if (engine === 'postgres') {
    const { default: pg } = await import('pg');
    const admin = new pg.Client({ connectionString: POSTGRES_URL });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${name}`);
    return {
      dialect: new PostgresDialect({ pool: new pg.Pool({ connectionString: at(POSTGRES_URL!), max: 4 }) }),
      drop: async () => {
        await admin.query(`DROP DATABASE ${name}`);
        await admin.end();
      },
    };
  }
  const { createConnection } = await import('mysql2/promise');
  const { createPool } = await import('mysql2');
  const admin = await createConnection({ uri: MYSQL_URL! });
  await admin.query(`CREATE DATABASE ${name}`);
  return {
    dialect: new MysqlDialect({ pool: createPool({ uri: at(MYSQL_URL!), connectionLimit: 4 }) }),
    drop: async () => {
      await admin.query(`DROP DATABASE ${name}`);
      await admin.end();
    },
  };
}

for (const [engine, reachable] of LEGS) {
  describe.skipIf(!reachable)(`the last moment of a save on ${engine}`, () => {
    let db: Db;
    let drop: () => Promise<void>;
    let told: { ids: unknown[]; as: SavedAs }[] = [];
    let kept: unknown[][] = [];
    let refuse = false;
    let handle: Db | null = null;

    /** Beside every note it is told of, a second one whose id is a hundred more. */
    const watch: CommitWatch = {
      columns: async () => Promise.resolve(['body']),
      before: async (within, rows, as) => {
        const ids = rows.map((row) => row.pk['id']);
        told.push({ ids, as });
        handle = within;
        const found = await within.selectFrom('notes').select(['id', 'bodyText']).where('id', 'in', ids).execute();
        for (const row of found) await within.insertInto('notes').values({ id: Number(row['id']) + 100, bodyText: `beside ${String(row['bodyText'])}` }).execute();
        await sql`select 1`.execute(within);
        if (refuse) throw new Error('not to be kept');
        return { kept: async () => Promise.resolve(void kept.push(ids)) };
      },
    };
    const write = async (trx: Db, id: number, bodyText = `note ${String(id)}`): Promise<void> => {
      await trx.insertInto('notes').values({ id, bodyText }).execute();
      await noteWritten(trx, { table: TABLE, pk: { id }, was: null });
    };
    const notes = async () => (await db.selectFrom('notes').select(['id', 'bodyText']).orderBy('id').execute()).map((row) => [Number(row['id']), row['bodyText']]);

    beforeAll(async () => {
      const made = await emptyDatabase(engine);
      drop = made.drop;
      // The plugin is part of what the handles share: without it, `bodyText` is no column.
      db = new Kysely({ dialect: committingDialect(made.dialect, watch), plugins: [new CamelCasePlugin()] });
      await sql`create table notes (id integer primary key, body_text varchar(80))`.execute(db);
    }, 60_000);
    afterAll(async () => {
      await db?.destroy();
      await drop?.();
    });
    beforeEach(async () => {
      await db.deleteFrom('notes').execute();
      told = [];
      kept = [];
      refuse = false;
    });

    it('reads and writes inside the save, and is told that it was kept', async () => {
      await db.transaction().execute(async (trx) => {
        await savesAs(trx, 'sample');
        await write(trx, 1);
      });
      expect(await notes()).toEqual([[1, 'note 1'], [101, 'beside note 1']]);
      expect([told, kept]).toEqual([[{ ids: [1], as: 'sample' }], [[1]]]);
    });

    it('does so for a transaction that is committed by its owner', async () => {
      const trx = await db.startTransaction().execute();
      await write(trx, 2);
      await trx.commit().execute();
      expect([await notes(), kept]).toEqual([[[2, 'note 2'], [102, 'beside note 2']], [[2]]]);
    });

    it('keeps nothing of the save when it throws', async () => {
      refuse = true;
      await expect(db.transaction().execute((trx) => write(trx, 3))).rejects.toThrow('not to be kept');
      expect([await notes(), told.length, kept]).toEqual([[], 1, []]);
      // The connection goes back whole: the next save on it is an ordinary one.
      refuse = false;
      await db.transaction().execute((trx) => write(trx, 4));
      expect(kept).toEqual([[4]]);
    });

    it('ends with the save: a handle kept longer asks and writes nothing more, whether the save was kept or not', async () => {
      for (const how of [false, true]) {
        refuse = how;
        await db.transaction().execute((trx) => write(trx, 8)).catch(() => undefined);
        const before = await notes();
        await expect(handle!.insertInto('notes').values({ id: 900, bodyText: 'too late' }).execute()).rejects.toThrow('This save is over');
        await expect(sql`select 1`.execute(handle!)).rejects.toThrow('This save is over');
        expect(await notes()).toEqual(before);
        await db.deleteFrom('notes').execute();
      }
    });

    it('is not asked about a save that was taken back', async () => {
      await expect(
        db.transaction().execute(async (trx) => {
          await write(trx, 5);
          throw new Error('taken back');
        }),
      ).rejects.toThrow('taken back');
      expect([await notes(), told, kept]).toEqual([[], [], []]);
    });

    it('is told of the rows of each of several saves at once, and of no other’s', async () => {
      await Promise.all([10, 20, 30, 40, 50, 60].map((id) => db.transaction().execute(async (trx) => {
        await write(trx, id);
        await write(trx, id + 1);
      })));
      expect(kept.map((ids) => ids.join()).sort()).toEqual(['10,11', '20,21', '30,31', '40,41', '50,51', '60,61']);
      expect((await notes()).length).toBe(24);
    });

    it('is asked before a commit that is said by hand', async () => {
      await db.connection().execute(async (conn) => {
        await sql.raw(engine === 'mysql' ? 'start transaction' : 'begin').execute(conn);
        await write(conn, 7);
        await commitByHand(conn, async () => void (await sql`commit`.execute(conn)));
      });
      expect([await notes(), kept]).toEqual([[[7, 'note 7'], [107, 'beside note 7']], [[7]]]);
    });
  });
}
