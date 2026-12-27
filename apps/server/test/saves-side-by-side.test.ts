// SPDX-License-Identifier: MIT
/**
 * Many saves at the same moment, under the same records: every one is kept
 * and every total is right. Each way of saving takes the rows above a line
 * before the line itself, and rows of one height in one order, so two saves
 * may wait for each other but never both at once: a save that has to be
 * refused here is one that held its rows the other way round.
 */
import { parseDatabaseModel } from '@adminium/engine';
import { snapshotsRepo } from '@adminium/meta';
import { sql } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { runIntrospection } from '../src/connections/introspect.js';
import { gigs } from './gigs.helpers.js';
import { LEGS, said, wholeServer, type Reply, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.10' }));

type Row = Record<string, unknown>;
const NO_LIMIT = { env: { ADMINIUM_RATE_LIMIT_SCALE: '1000' } };

/**
 * Shows and tickets. `follow`: a ticket's price follows its show; else it is
 * typed. `other`: a second table a ticket's price is added up in.
 */
function app({ follow = true, other }: { follow?: boolean; other?: string }): Record<string, unknown> {
  const out = gigs();
  const { tables } = out['requiredSchema'] as { tables: { ref: string; columns: Row[] }[] };
  const tickets = tables[1]!;
  if (!follow) tickets.columns = tickets.columns.filter((column) => !['doors_at', 'eve_at'].includes(String(column['ref']))).map((column) => (column['ref'] === 'price' ? { ref: 'price', type: 'decimal', nullable: true } : column));
  if (other !== undefined) {
    tickets.columns.push({ ref: 'buyer_id', type: 'fk', references: other });
    tables.splice(1, 0, { ref: other, columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'name', type: 'text', maxLength: 80 }, { ref: 'spent', type: 'decimal', nullable: true, rules: { rollup: { from: 'tickets', via: 'buyer_id', sum: 'due' } } }] });
  }
  return out;
}

/** What `rounds` rounds of saves, each round's sent together, came to. */
async function together(rounds: number, each: (round: number) => Promise<Reply>[]): Promise<Record<string, number>> {
  const tally: Record<string, number> = {};
  for (let round = 0; round < rounds; round += 1) for (const res of await Promise.all(each(round))) tally[said(res)] = (tally[said(res)] ?? 0) + 1;
  return tally;
}

/** The records of a table whose total is not what its tickets add up to. */
async function wrong(s: WholeServer, table: string, total: string, via: string): Promise<Row[]> {
  const rows = await s.rows(`SELECT p.id, p.${total} AS total, (SELECT COALESCE(SUM(t.due), 0) FROM gig_tickets t WHERE t.${via} = p.id) AS adds FROM gig_${table} p`);
  return rows.filter((row) => Number(row['total'] ?? 0) !== Number(row['adds']));
}

describe.each(LEGS)('saves side by side under one record — %s', (dialect, available) => {
  let s: WholeServer;
  beforeAll(async () => {
    if (available) s = await wholeServer(dialect, app({}), NO_LIMIT);
  }, 180_000);
  afterAll(async () => {
    if (available) await s.close();
  });
  beforeEach(async () => {
    if (!available) return;
    await s.rows('DELETE FROM gig_tickets');
    await s.rows('DELETE FROM gig_shows');
    await s.rows(`INSERT INTO gig_shows (id, name, price, owed) VALUES (1, 'Early', 10, 0), (2, 'Late', 10, 0)`);
  });
  const url = () => `/api/v1/data/${s.connectionId}/${s.t('tickets')}`;
  const several = (show: number, values: number[]) => s.send('owner', 'POST', url(), { values: { show_id: show }, repeat: { column: 'places', values: values.map(String) } });
  const both = (order: number[]) => s.send('owner', 'POST', url(), { values: { places: 1 }, repeat: { column: 'show_id', values: order.map(String) } });
  const right = () => wrong(s, 'shows', 'owed', 'show_id');

  it.skipIf(!available)('several rows made at once from one field, eight times beside each other', async () => {
    expect([await together(12, () => Array.from({ length: 8 }, () => several(1, [1, 2, 3]))), await right()]).toEqual([{ ok: 96 }, []]);
  }, 120_000);

  it.skipIf(!available)('several rows made at once, beside single ones and changes of the record', async () => {
    const tally = await together(12, (round) => [
      several(1, [1, 2]),
      s.make('owner', 'tickets', { show_id: 1, places: 2 }),
      several(1, [2, 1]),
      s.change('owner', 'shows', 1, { price: 10 + round }),
      s.make('owner', 'tickets', { show_id: 1, places: 3 }),
      s.change('owner', 'shows', 1, { name: `N${String(round)}` }),
    ]);
    expect([tally, await right()]).toEqual([{ ok: 72 }, []]);
  }, 120_000);

  it.skipIf(!available)('a row under each of two records, in turned order', async () => {
    expect([await together(12, () => [both([1, 2]), both([2, 1]), both([1, 2]), both([2, 1])]), await right()]).toEqual([{ ok: 48 }, []]);
  }, 120_000);
});

describe.each(LEGS.flatMap(([dialect, available]) => [true, false].map((follow) => ({ dialect, available, follow }))))('forms with a link field, side by side — $dialect, prices follow: $follow', ({ dialect, available, follow }) => {
  let s: WholeServer;
  let chips = '';
  beforeAll(async () => {
    if (!available) return;
    s = await wholeServer(dialect, app({ follow }), NO_LIMIT);
    const [key] = await s.rows(
      {
        postgres: `SELECT data_type AS t FROM information_schema.columns WHERE table_name = 'gig_tickets' AND column_name = 'id'`,
        mysql: `SELECT COLUMN_TYPE AS t FROM information_schema.columns WHERE table_schema = database() AND table_name = 'gig_tickets' AND column_name = 'id'`,
        sqlite: `SELECT 'integer' AS t`,
      }[dialect],
    );
    await s.rows('CREATE TABLE tag (id int NOT NULL PRIMARY KEY, name varchar(20))');
    await s.rows(`CREATE TABLE ticket_tag (ticket_id ${String(key!['t'])} NOT NULL, tag_id int NOT NULL, PRIMARY KEY (ticket_id, tag_id), FOREIGN KEY (ticket_id) REFERENCES gig_tickets (id) ON DELETE CASCADE, FOREIGN KEY (tag_id) REFERENCES tag (id))`);
    await s.rows(`INSERT INTO tag (id, name) VALUES (1, 'a'), (2, 'b'), (3, 'c')`);
    await runIntrospection({ manager: s.manager, meta: s.meta, connectionId: s.connectionId });
    chips = parseDatabaseModel((await snapshotsRepo(s.meta).latest(s.connectionId))!.schema).relations.find((one) => one.cardinality === 'many-to-many')!.id;
  }, 180_000);
  afterAll(async () => {
    if (available) await s.close();
  });
  beforeEach(async () => {
    if (!available) return;
    for (const table of ['ticket_tag', 'gig_tickets', 'gig_shows']) await s.rows(`DELETE FROM ${table}`);
    await s.rows(`INSERT INTO gig_shows (id, name, price, owed) VALUES (1, 'Early', 10, 40)`);
    await s.rows('INSERT INTO gig_tickets (id, show_id, places, price, due) VALUES (911, 1, 1, 10, 10), (912, 1, 1, 10, 10), (913, 1, 1, 10, 10), (914, 1, 1, 10, 10)');
  });
  const url = (key?: number) => `/api/v1/data/${s.connectionId}/${s.t('tickets')}${key === undefined ? '' : `/${String(key)}`}`;
  const made = (tags: number[]) => s.send('owner', 'POST', url(), { values: { show_id: 1, places: 1, ...(follow ? {} : { price: 10 }) }, links: { [chips]: tags } });
  const changed = (key: number, values: Row, tags: number[]) => s.send('owner', 'PATCH', url(key), { values, links: { [chips]: tags } });
  const right = () => wrong(s, 'shows', 'owed', 'show_id');

  it.skipIf(!available)('four new lines of one record', async () => {
    expect([await together(6, () => [made([1]), made([2, 1]), made([3]), made([1, 3])]), await right()]).toEqual([{ ok: 24 }, []]);
  }, 120_000);

  it.skipIf(!available)('a line’s form beside plain saves of the same line', async () => {
    const tally = await together(10, (n) => [
      changed(912, { places: 2 + (n % 3) }, [1 + (n % 3)]),
      s.change('owner', 'tickets', 912, { places: 5 + (n % 3) }),
      s.change('owner', 'tickets', 912, { note: `n${String(n)}` }),
    ]);
    expect([tally, await right()]).toEqual([{ ok: 30 }, []]);
  }, 120_000);

  it.skipIf(!available)('a line’s form beside a bulk edit of the record’s lines and a change of the record', async () => {
    const tally = await together(10, (n) => [
      changed(912, { places: 2 + (n % 3) }, [1 + (n % 3)]),
      s.send('owner', 'POST', `${url()}/bulk`, { action: 'update', ids: [914, 913, 912, 911], values: { places: 3 + (n % 2) } }),
      s.change('owner', 'shows', 1, { price: 10 + n }),
      changed(913, { note: `x${String(n)}` }, [2]),
    ]);
    expect([tally, await right()]).toEqual([{ ok: 40 }, []]);
  }, 120_000);
});

// A line that adds to two records: the form of the one holds the other in its place, whichever comes first by its table's name.
describe.each(LEGS.flatMap(([dialect, available]) => ['buyers', 'visitors'].map((other) => ({ dialect, available, other }))))('lines that add to two records, side by side — $dialect, shows and $other', ({ dialect, available, other }) => {
  let s: WholeServer;
  let relation = '';
  beforeAll(async () => {
    if (!available) return;
    s = await wholeServer(dialect, app({ follow: false, other }), NO_LIMIT);
    relation = parseDatabaseModel((await snapshotsRepo(s.meta).latest(s.connectionId))!.schema).relations.find((one) => one.from.tableId === s.t('tickets') && one.to.tableId === s.t('shows'))!.id;
  }, 180_000);
  afterAll(async () => {
    if (available) await s.close();
  });
  beforeEach(async () => {
    if (!available) return;
    for (const table of ['tickets', 'shows', other]) await s.rows(`DELETE FROM gig_${table}`);
    await s.rows(`INSERT INTO gig_shows (id, name, price, owed) VALUES (901, 'Early', 10, 0), (902, 'Late', 10, 0), (903, 'Extra', 10, 0)`);
    await s.rows(`INSERT INTO gig_${other} (id, name, spent) VALUES (1, 'A', 0), (2, 'B', 0)`);
  });
  const shows = (key?: number) => `/api/v1/data/${s.connectionId}/${s.t('shows')}${key === undefined ? '' : `/${String(key)}`}`;
  const lines = (buyers: number[]) => ({ [relation]: buyers.map((buyer_id) => ({ values: { buyer_id, places: 1, price: 10 } })) });
  const form = (show: number, buyers: number[]) => s.send('owner', 'PATCH', shows(show), { values: { name: 'Again' }, children: lines(buyers) });
  const whole = (buyers: number[]) => s.send('owner', 'POST', shows(), { values: { name: 'New' }, children: lines(buyers) });
  const one = (show: number, buyer: number) => s.make('owner', 'tickets', { show_id: show, buyer_id: buyer, places: 1, price: 10 });
  const right = async () => [...(await wrong(s, 'shows', 'owed', 'show_id')), ...(await wrong(s, other, 'spent', 'buyer_id'))];

  it.skipIf(!available)('forms of three records with the same buyers', async () => {
    expect([await together(6, () => [form(901, [1, 2]), form(902, [2, 1]), form(903, [1])]), await right()]).toEqual([{ ok: 18 }, []]);
  }, 120_000);

  it.skipIf(!available)('forms, old records and new, beside single lines', async () => {
    expect([await together(8, () => [form(901, [1]), one(901, 2), one(901, 1), one(902, 1), whole([1, 2]), whole([2, 1])]), await right()]).toEqual([{ ok: 48 }, []]);
  }, 120_000);

  it.skipIf(!available)('forms that send their lines again, beside bulk edits, and each form taken back', async () => {
    for (const show of [901, 902]) for (const buyer of [1, 2]) expect(said(await one(show, buyer))).toBe('ok');
    const stored = await s.rows('SELECT id, show_id FROM gig_tickets ORDER BY id');
    const ids = stored.map((line) => Number(line['id']));
    const again = (show: number, places: number) =>
      s.send('owner', 'PATCH', shows(show), { values: {}, children: { [relation]: stored.filter((line) => Number(line['show_id']) === show).map((line) => ({ key: { id: line['id'] }, values: { places } })) } });
    const bulk = (some: number[], places: number) => s.send('owner', 'POST', `/api/v1/data/${s.connectionId}/${s.t('tickets')}/bulk`, { action: 'update', ids: some, values: { places } });
    expect([await together(8, (n) => [again(901, 1 + (n % 3)), again(902, 2 + (n % 3)), bulk(ids, 3 + (n % 2)), bulk(ids.toReversed(), 5 + (n % 2)), one(901, 2)]), await right()]).toEqual([{ ok: 40 }, []]);
    // Undo of two forms at once: each puts back lines both buyers' totals hear of.
    for (let round = 0; round < 5; round += 1) {
      const saved = await Promise.all([form(901, [1, 2]), form(902, [2, 1])]);
      const tokens = saved.map((res) => String((res.json() as { undoToken?: string }).undoToken));
      expect([await together(1, () => tokens.map((token) => s.send('owner', 'POST', `/api/v1/data/undo/${token}`, {}))), await right()]).toEqual([{ ok: 2 }, []]);
    }
  }, 120_000);
});

// Three records above each other: a line adds to its order, the order to its client.
describe.each(LEGS)('a form whose order changes hands just as it is saved — %s', (dialect, available) => {
  let s: WholeServer;
  beforeAll(async () => {
    if (!available) return;
    const pk = { ref: 'id', type: 'int', role: 'pk' };
    const sum = (from: string, via: string, of: string) => ({ type: 'decimal', nullable: true, rules: { rollup: { from, via, sum: of } } });
    const out = gigs();
    (out['requiredSchema'] as { tables: Row[] }).tables = [
      { ref: 'clients', columns: [pk, { ref: 'name', type: 'text', maxLength: 80 }, { ref: 'spent', ...sum('orders', 'client_id', 'total') }] },
      { ref: 'orders', columns: [pk, { ref: 'client_id', type: 'fk', references: 'clients' }, { ref: 'total', ...sum('lines', 'order_id', 'due') }] },
      { ref: 'lines', columns: [pk, { ref: 'order_id', type: 'fk', references: 'orders' }, { ref: 'places', type: 'int', default: 1 }, { ref: 'due', type: 'decimal', nullable: true, rules: { formula: { mul: ['places', 10] } } }] },
    ];
    (out['pages'] as Row[])[0]!['bindings'] = { rows: 'orders' };
    s = await wholeServer(dialect, out, NO_LIMIT);
    await s.rows(`INSERT INTO gig_clients (id, name, spent) VALUES (1, 'A', 0), (2, 'B', 0)`);
    await s.rows('INSERT INTO gig_orders (id, client_id, total) VALUES (901, 1, 0)');
  }, 180_000);
  afterAll(async () => {
    if (available) await s.close();
  });

  // The form has read whose order it is, and waits for it, when it goes to somebody else: it begins again, and nobody sees it.
  it.skipIf(!available || dialect === 'sqlite')('it is saved under the client the order has now', async () => {
    const { db } = await s.manager.data(s.connectionId);
    const saved = await db.transaction().execute(async (trx) => {
      await sql`update gig_orders set client_id = 2 where id = 901`.execute(trx);
      const form = s.send('owner', 'POST', `/api/v1/data/${s.connectionId}/${s.t('lines')}`, { values: { order_id: 901 }, repeat: { column: 'places', values: ['1', '2'] } });
      await new Promise((resolve) => setTimeout(resolve, 700));
      return { form };
    });
    const res = await saved.form;
    expect(said(res), res.body).toBe('ok');
    expect((await s.rows('SELECT spent FROM gig_clients ORDER BY id')).map((row) => Number(row['spent']))).toEqual([0, 30]);
    expect(Number((await s.rows('SELECT total FROM gig_orders'))[0]!['total'])).toBe(30);
  });
});
