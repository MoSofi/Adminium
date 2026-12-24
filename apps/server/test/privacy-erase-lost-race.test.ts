// SPDX-License-Identifier: MIT
/**
 * AN ERASURE A DATABASE GIVES UP IN A RACE GOES ON BY ITSELF.
 *
 * Somebody saves a row of Marta's while she is erased, and the database lets
 * one of the two through (MySQL above all: 1213). The write it gave up is
 * sent again, a few times, a little later each; only then does the page read
 * "try again" (409), and then nothing of her rows is half done.
 *
 * Every write of the erasure in turn loses its first race here, in the app's
 * database and in Adminium's own: what is left and what is counted are the
 * same as for Ben, erased in peace. And one race for real, on MySQL and on
 * Postgres: another transaction holds her note and reaches for her row.
 */
import { jobsRepo } from '@adminium/meta';
import { sql, type Kysely } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { again } from '../src/privacy/again.js';
import { loseRaceAt } from './lose-race.helpers.js';
import { LEGS, wholeServer, type WholeServer } from './whole-server.helpers.js';

const pk = { ref: 'id', type: 'int', role: 'pk' } as const;
const words = (ref: string, maxLength = 120) => ({ ref, type: 'text', maxLength, nullable: true });

const shop = (): Record<string, unknown> => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'shop',
  name: 'Shop',
  version: '0.1.0',
  publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
  license: 'MIT',
  description: { key: 'mft.shop.desc', fallback: 'A shop.' },
  categories: ['crm'],
  compatibility: { minAdminiumVersion: '0.4.0', engines: ['postgres', 'mysql', 'sqlite'] },
  navGroups: [{ key: 'sales', label: { 'en-US': 'Sales' }, order: 1 }],
  requiredSchema: {
    prefixed: true,
    tables: [
      { ref: 'customers', keyField: 'name', columns: [pk, words('name'), words('email'), words('phone', 40)] },
      { ref: 'notes', columns: [pk, { ref: 'customer_id', type: 'fk', references: 'customers', nullable: true }, words('said', 200)] },
    ],
  },
  people: [{ table: 'customers', kind: 'people', email: 'email', name: 'name', phone: 'phone', copies: [{ table: 'notes', column: 'said', holds: 'details', via: 'customer_id' }] }],
  pages: [{ ref: 'shop-customers', template: 'page-crud', title: { key: 't.customers', fallback: 'Customers' }, nav: { group: 'sales', icon: 'users', order: 1 }, bindings: { rows: 'customers' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
});

const WHO = { ben: 1, marta: 2, nora: 3, omar: 4, vera: 5 } as const;
type Who = keyof typeof WHO;
const addressOf = (who: Who) => `${who}@example.com`;

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`an erasure the database gives up in a race, on ${dialect}`, () => {
    let s: WholeServer;
    /** What Ben's erasure counted, with nobody in its way. */
    let peace: Record<string, number>;

    const erase = (who: Who) => s.send('owner', 'POST', '/api/v1/privacy/erase', { address: addressOf(who), confirm: addressOf(who) });
    const row = async (who: Who) => (await s.rows(`SELECT name, email, phone FROM shop_customers WHERE id = ${String(WHO[who])}`))[0]!;
    const notes = async (who: Who) => (await s.rows(`SELECT said FROM shop_notes WHERE customer_id = ${String(WHO[who])} ORDER BY id`)).map((one) => one['said'] ?? null);
    const erased = async (who: Who) => {
      expect(await row(who)).toEqual({ name: null, email: null, phone: null });
      expect(await notes(who)).toEqual([null, null]);
      const kept = await s.meta.db.selectFrom('adminium_email_sends').select('id').where('address', '=', addressOf(who)).execute();
      expect(kept).toEqual([]);
      const log = await s.meta.db.selectFrom('adminium_audit_log').select(['changes', 'entity']).execute();
      expect(JSON.stringify(log)).not.toContain(addressOf(who));
    };

    beforeAll(async () => {
      s = await wholeServer(dialect, shop(), { people: {} });
      for (const [who, id] of Object.entries(WHO) as [Who, number][]) {
        await s.make('owner', 'customers', { id, name: `${who} One`, email: addressOf(who), phone: `0341 55 ${String(id)}` });
        for (const nr of [1, 2]) await s.rows(`INSERT INTO shop_notes (id, customer_id, said) VALUES (${String(id * 10 + nr)}, ${String(id)}, 'said by ${who}')`);
        const job = await jobsRepo(s.meta).enqueue({ kind: 'test.nothing', payload: {}, runAt: Number.MAX_SAFE_INTEGER });
        await s.meta.db.updateTable('adminium_jobs').set({ lastError: `550 <${addressOf(who)}>: no such user` }).where('id', '=', job.id).execute();
      }
      const done = await erase('ben');
      expect(done.statusCode, done.body).toBe(200);
      peace = done.json().data.counts;
      await erased('ben');
    }, 240_000);
    afterAll(async () => {
      await s?.close();
    });

    it('sends every write again that lost, and counts what it did once', async () => {
      const lost = new Set<string>();
      const onceEach = {
        test: (text: string) => {
          // The audit log's own lines and the request's bookkeeping are no part of the erasure.
          if (!/^\s*(update|delete)\b/i.test(text) || /adminium_(sessions|api_keys)/.test(text) || lost.has(text)) return false;
          lost.add(text);
          return true;
        },
      } as unknown as RegExp;
      // The rows are on this engine, Adminium's own store is on SQLite: both lose.
      const restores = [...new Set([dialect, 'sqlite'])].map((one) => loseRaceAt(one, onceEach, 'race', 0, true));
      let done;
      try {
        done = await erase('marta');
      } finally {
        for (const restore of restores) restore();
      }
      expect(done.statusCode, done.body).toBe(200);
      expect(done.json().data.counts).toEqual(peace);
      expect(done.json().data.filesFailed ?? 0).toBe(0);
      await erased('marta');
      const said = [...lost].join('\n');
      for (const table of ['shop_customers', 'shop_notes', 'adminium_audit_log', 'adminium_jobs']) expect(said, `no write of ${table} lost a race`).toContain(table);
    }, 60_000);

    it('gives up after a few, says so, and leaves no row of hers half done', async () => {
      let tries = 0;
      const always = { test: (text: string) => /^\s*update\s+\S*shop_notes\b/i.test(text) && (tries += 1) > 0 } as unknown as RegExp;
      const restore = loseRaceAt(dialect, always, 'race', 0, true);
      let refused;
      try {
        refused = await erase('nora');
      } finally {
        restore();
      }
      expect(refused.statusCode, refused.body).toBe(409);
      expect(refused.json().error).toMatchObject({ code: 'WRITE_CONFLICT', details: { retry: true } });
      expect(tries).toBe(4);
      expect(await row('nora')).toMatchObject({ name: 'nora One', email: addressOf('nora') });
      expect(await notes('nora')).toEqual(['said by nora', 'said by nora']);
      // Asked for again, it goes through.
      expect((await erase('nora')).statusCode).toBe(200);
      await erased('nora');
    }, 60_000);

    it('gives up after a second wait for a lock somebody keeps', async () => {
      let tries = 0;
      const always = { test: (text: string) => /^\s*update\s+\S*shop_notes\b/i.test(text) && (tries += 1) > 0 } as unknown as RegExp;
      const restore = loseRaceAt(dialect, always, 'wait', 0, true);
      let refused;
      try {
        refused = await erase('vera');
      } finally {
        restore();
      }
      expect(refused.statusCode, refused.body).toBe(409);
      expect(tries).toBe(2);
      expect((await erase('vera')).statusCode).toBe(200);
      await erased('vera');
    }, 60_000);

    it.skipIf(dialect === 'sqlite')('wins a real race with somebody saving her note', async () => {
      const { db } = (await s.manager.data(s.connectionId)) as unknown as { db: Kysely<Record<string, Record<string, unknown>>> };
      for (let id = 100; id < 160; id += 1) await s.rows(`INSERT INTO shop_notes (id, said) VALUES (${String(id)}, 'nobody')`);
      let answered: ReturnType<typeof erase> | null = null;
      await db.transaction().execute(async (trx) => {
        // Holds her note, and has written more than the erasure: MySQL gives up whoever did less. Postgres gives up who asks first.
        if (dialect === 'postgres') await sql`SET LOCAL deadlock_timeout = '10s'`.execute(trx);
        await sql`UPDATE shop_notes SET said = 'saved meanwhile' WHERE id >= 100 OR customer_id = ${WHO.omar}`.execute(trx);
        answered = erase('omar');
        const deadline = Date.now() + 15_000;
        for (;;) {
          // Until the erasure holds her row, so that it waits for the note.
          const free = await db.transaction().execute(async (look) => (await sql`SELECT id FROM shop_customers WHERE id = ${WHO.omar} FOR UPDATE SKIP LOCKED`.execute(look)).rows.length);
          if (free === 0) break;
          if (Date.now() > deadline) throw new Error('the erasure never reached the row');
          await new Promise((resolve) => setTimeout(resolve, 20));
        }
        await new Promise((resolve) => setTimeout(resolve, 150));
        await sql`UPDATE shop_customers SET phone = '0341 99' WHERE id = ${WHO.omar}`.execute(trx);
      });
      const done = await answered!;
      expect(done.statusCode, done.body).toBe(200);
      expect(done.json().data.counts).toEqual(peace);
      await erased('omar');
    }, 60_000);
  });
}

it('sends a statement again on its own, and never one inside a transaction', async () => {
  let tries = 0;
  const lost = async (): Promise<number> => {
    tries += 1;
    if (tries === 1) throw Object.assign(new Error('Deadlock found when trying to get lock'), { code: 'ER_LOCK_DEADLOCK', errno: 1213 });
    return tries;
  };
  expect(await again(lost, { isTransaction: false })).toBe(2);
  // The database undid everything before it as well: only the whole may be sent again.
  tries = 0;
  await expect(again(lost, { isTransaction: true })).rejects.toThrow('Deadlock');
  expect(tries).toBe(1);
});

it('tries once more, not three times, after a wait for a lock that ran out', async () => {
  const losing = (errors: readonly string[]) => {
    let tries = 0;
    return { tried: () => tries, run: async (): Promise<string> => {
      const code = errors[tries];
      tries += 1;
      if (code !== undefined) throw Object.assign(new Error(code), { code });
      return 'done';
    } };
  };
  for (const wait of ['55P03', 'ER_LOCK_WAIT_TIMEOUT', 'SQLITE_BUSY']) {
    const once = losing([wait]);
    expect(await again(once.run)).toBe('done');
    const held = losing([wait, wait, wait]);
    await expect(again(held.run)).rejects.toThrow(wait);
    expect(held.tried(), wait).toBe(2);
  }
  // A deadlock costs no wait: four tries, and a wait among them counts as one.
  const deadlocked = losing(['40P01', '55P03', '40P01']);
  expect(await again(deadlocked.run)).toBe('done');
  // A step around another that gave up does not begin the tries anew.
  const inner = losing(Array.from({ length: 40 }, () => 'ER_LOCK_DEADLOCK'));
  await expect(again(() => again(inner.run))).rejects.toThrow('ER_LOCK_DEADLOCK');
  expect(inner.tried()).toBe(4);
});
