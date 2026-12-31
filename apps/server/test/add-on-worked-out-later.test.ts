// SPDX-License-Identifier: MIT
/**
 * WHAT AN ADD-ON'S UPDATE LEAVES EMPTY ON THE ROWS ALREADY THERE, WORKED OUT
 * AFTERWARDS (`apps/worked-out-later.ts`), on SQLite, Postgres and MySQL.
 *
 *  - An update that brings a copy, formulas, totals, a newest value and a
 *    balance fills them for every row from before it.
 *  - A copy that does not follow stays what it was, whatever its parent says now.
 *  - A row that is right is not written, and nothing is told or logged of the
 *    others: no job, no message, no line in the audit log for a row.
 *  - What an earlier update left (released versions, before a server filled
 *    them) is put right once at the start, and never looked for again.
 *  - A server that stops in the middle goes on where it was; a row the
 *    database refuses is passed by; a read-only database is left alone.
 *  - Two servers that start at once on one database put the same rows right,
 *    and neither writes over what the other has written down.
 *  - An add-on taken out and installed again newer, over its kept tables,
 *    has the columns it adds, and those with another rule, filled as an
 *    update has.
 *  - A save that holds a row while the fill waits for it is not written over,
 *    a sample on the connection or not. Nor is what a person types once a
 *    later version leaves the column to people.
 *  - A row that cannot be written leaves its column to a later start, and the
 *    other rows and columns are filled all the same.
 *  - The composed server does the look at its start, unless it was told to run
 *    nothing.
 *  - Many rows (`FILL_ROWS`, 3,000 unless said) are filled a page at a time,
 *    and the server answers and saves meanwhile.
 */
import { appTablesRepo, manifestsRepo, settingsRepo } from '@adminium/meta';
import { sql, type Kysely } from 'kysely';
import { afterEach, describe, expect, it } from 'vitest';

import { createWorkedOutLater, LEFT_BEHIND, PAGE } from '../src/apps/worked-out-later.js';
import { composeServer } from '../src/compose.js';
import { createWriteService } from '../src/crud/write-service.js';
import { writeStores } from '../src/crud/write-stores.js';
import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import { createApplyService } from '../src/llm/apply-service.js';
import { createRunService } from '../src/llm/run-service.js';
import { makeEnv } from './helpers.js';
import { addOnHarness, addOnManifest, CRYPTO, ENGINES, type Harness, type HarnessOptions } from './app-add-ons.helpers.js';

const ROWS = Number(process.env['FILL_ROWS'] ?? 3000);

const pk = { ref: 'id', type: 'int', role: 'pk' } as const;
const text = (ref: string, rules?: object) => ({ ref, type: 'text', maxLength: 80, nullable: true, ...(rules === undefined ? {} : { rules }) });
const dec = (ref: string, scale: number, rules?: object) => ({ ref, type: 'decimal', scale, nullable: true, ...(rules === undefined ? {} : { rules }) });
const int = (ref: string, rules?: object) => ({ ref, type: 'int', nullable: true, ...(rules === undefined ? {} : { rules }) });

/** Bills with lines at a rate. The second version works out what the first left to the reader; the third takes the rate double, the fourth leaves it to people. */
function tally(version: '1.0.0' | '1.1.0' | '1.2.0' | '1.3.0'): Record<string, unknown> {
  const later = version !== '1.0.0';
  return addOnManifest('tally', {
    version,
    compatibility: { minAdminiumVersion: '0.4.25' },
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'rates', columns: [pk, text('label'), dec('pct', 2), ...(version === '1.3.0' ? [dec('shown', 2)] : later ? [dec('shown', 2, { formula: { mul: ['pct', version === '1.2.0' ? 2 : 1] } })] : [])] },
        {
          ref: 'bills',
          columns: [
            pk,
            text('title'),
            dec('paid', 2),
            ...(later
              ? [
                  dec('total', 2, { rollup: { from: 'lines', via: 'bill_id', sum: 'amount', balance: { column: 'left_over', of: 'paid' } } }),
                  dec('left_over', 2),
                  int('open_lines', { rollup: { from: 'lines', via: 'bill_id', count: true, where: { column: 'state', eq: 'open' } } }),
                  { ref: 'last_at', type: 'timestamptz', nullable: true, rules: { rollup: { from: 'lines', via: 'bill_id', latest: { of: 'at', by: 'at' } } } },
                  int('units', { rollup: { from: 'lines', via: 'bill_id', sum: 'pieces' } }),
                  dec('twice', 2, { formula: { add: [{ coalesce: ['total', 0] }, { coalesce: ['total', 0] }] } }),
                ]
              : []),
          ],
        },
        {
          ref: 'lines',
          columns: [
            pk,
            { ref: 'bill_id', type: 'fk', references: 'bills' },
            { ref: 'rate_id', type: 'fk', references: 'rates', nullable: true },
            dec('qty', 3),
            int('pieces'),
            dec('price', 2),
            { ref: 'state', type: 'text', maxLength: 20 },
            { ref: 'at', type: 'timestamptz', nullable: true },
            ...(later
              ? [
                  dec('amount', 2, { formula: { mul: ['qty', 'price'] } }),
                  dec('rate_now', 2, { copy: { via: 'rate_id', from: 'shown', mode: 'always', follow: true } }),
                  dec('rate_then', 2, { copy: { via: 'rate_id', from: 'shown', mode: 'always' } }),
                ]
              : []),
          ],
        },
      ],
    },
    pages: [{ ref: 'tally-bills', template: 'page-crud', title: { key: 't', fallback: 'Bills' }, nav: { group: 'manage', icon: 'box', order: 1 }, bindings: { main: 'bills' } }],
  });
}

const num = (value: unknown): number | null => (value === null || value === undefined ? null : Number(value));
const post = (h: Harness, url: string, payload: Record<string, unknown> = {}) => h.inject({ method: 'POST', url, payload });

async function until(what: () => Promise<boolean>, ms = 300_000): Promise<void> {
  const end = Date.now() + ms;
  while (!(await what())) {
    if (Date.now() > end) throw new Error('it did not come to an end in time');
    await new Promise((turn) => setTimeout(turn, 20));
  }
}

describe.each(ENGINES)('an add-on\'s worked-out columns on the rows from before its update [%s]', (dialect, available) => {
  let h: Harness;
  let said: { rows?: Record<string, number> }[] = [];
  let warned: unknown[] = [];
  const open: Harness[] = [];
  const log: NonNullable<HarnessOptions['log']> = { info: (obj) => void said.push(obj as never), warn: (obj) => void warned.push(obj) };
  afterEach(async () => {
    for (const one of open.splice(0)) await one.close();
    delete (LEFT_BEHIND as Record<string, readonly string[]>)['tally'];
  });

  async function shop(version: '1.0.0' | '1.1.0' = '1.0.0'): Promise<void> {
    said = [];
    warned = [];
    h = await addOnHarness(dialect, { log });
    open.push(h);
    await h.stageAddOn(tally(version));
    const res = await post(h, '/add-ons', { key: 'tally', version, attachTo: [] });
    expect(res.statusCode, res.body).toBe(200);
  }
  async function rowsFromBefore(): Promise<void> {
    await h.rows("INSERT INTO tally_rates (label, pct) VALUES ('Low', 7), ('High', 19)");
    await h.rows("INSERT INTO tally_bills (title, paid) VALUES ('One', 5), ('Two', 0), ('None', 3)");
    await h.rows(`INSERT INTO tally_lines (bill_id, rate_id, qty, pieces, price, state, at) VALUES
      (1, 1, 1.5, 2, 0.33, 'open', '2026-03-01 10:00:00'), (1, 2, 2, 3, 10, 'done', '2026-03-04 09:30:00'), (2, NULL, 1, NULL, 4.25, 'open', NULL)`);
  }
  async function update(version: '1.1.0' | '1.2.0' | '1.3.0'): Promise<void> {
    await h.stageAddOn(tally(version));
    const res = await post(h, '/add-ons/tally/update', { roleTables: true });
    expect(res.statusCode, res.body).toBe(200);
  }
  const installId = async (): Promise<string> => (await manifestsRepo(h.meta, CRYPTO).listByKey('tally'))[0]!.row.id;
  const due = async (): Promise<string[] | undefined> => (await settingsRepo(h.meta).get('addOns.workedOutDue'))[await installId()];
  const bills = async () => (await h.rows('SELECT * FROM tally_bills ORDER BY id')).map((row) => [num(row['total']), num(row['left_over']), num(row['open_lines']), row['last_at'] !== null, num(row['twice']), num(row['units'])]);
  const lines = async () => (await h.rows('SELECT * FROM tally_lines ORDER BY id')).map((row) => [num(row['amount']), num(row['rate_now']), num(row['rate_then'])]);
  const RIGHT_BILLS = [[20.5, -15.5, 1, true, 41, 5], [4.25, -4.25, 1, false, 8.5, 0], [0, 3, 0, false, 0, 0]];
  const RIGHT_LINES = [[0.5, 7, 7], [20, 19, 19], [4.25, null, null]];
  /** Everything that hears of a person's or an automation's change. */
  const heard = async (): Promise<number[]> => {
    const count = async (table: string): Promise<number> => Number(((await h.meta.db.selectFrom(table as never).select((eb) => eb.fn.countAll().as('n')).executeTakeFirst()) as { n: unknown }).n);
    return Promise.all(['adminium_jobs', 'adminium_audit_log'].map(count));
  };

  it.skipIf(!available)('are filled by the update, and a copy that does not follow is never made again', async () => {
    await shop();
    await rowsFromBefore();
    await update('1.1.0');
    expect(await bills()).toEqual(RIGHT_BILLS);
    expect(await lines()).toEqual(RIGHT_LINES);
    expect(await due()).toEqual([]);
    expect(warned).toEqual([]);
    // The rate is shown double from now on: what follows it goes with it, what a line was written with stays.
    await update('1.2.0');
    expect(await lines()).toEqual([[0.5, 14, 7], [20, 38, 19], [4.25, null, null]]);
    expect(await bills()).toEqual(RIGHT_BILLS);
  }, 240_000);

  it.skipIf(!available)('left behind by an earlier update are put right once at the start, right rows unwritten and nobody told', async () => {
    (LEFT_BEHIND as Record<string, readonly string[]>)['tally'] = ['rates.shown', 'lines.amount', 'lines.rate_now', 'bills.total', 'bills.open_lines', 'bills.last_at', 'bills.units', 'bills.gone'];
    await shop();
    await rowsFromBefore();
    await update('1.1.0');
    // As a server before 0.4.33 left it: bill One and its lines empty, bill Two right, and nothing written down.
    await h.rows('UPDATE tally_bills SET total = NULL, left_over = NULL, open_lines = NULL, last_at = NULL, twice = NULL, units = NULL WHERE id = 1');
    await h.rows('UPDATE tally_lines SET amount = NULL, rate_now = NULL, rate_then = NULL WHERE bill_id = 1');
    await settingsRepo(h.meta).set('addOns.workedOutDue', {}, { updatedBy: null });
    said = [];
    const stood = await heard();
    const written = async (table: string) => (dialect === 'postgres' ? (await h.rows(`SELECT id, xmin::text AS x FROM ${table} WHERE id <> 1 AND id <> 2 OR (id = 2 AND '${table}' = 'tally_bills') ORDER BY id`)).map((row) => row['x']) : []);
    const before = [await written('tally_bills'), await written('tally_lines'), await written('tally_rates')];
    await h.workedOut.atStart();
    expect(await bills()).toEqual(RIGHT_BILLS);
    // The copy that does not follow is not in the list: it stays as it was found.
    expect(await lines()).toEqual([[0.5, 7, null], [20, 19, null], [4.25, null, null]]);
    expect([await written('tally_bills'), await written('tally_lines'), await written('tally_rates')]).toEqual(before);
    expect(await heard()).toEqual(stood);
    // Every column says how many rows it wrote: the two lines, the one bill, and no more.
    expect(said.flatMap((one) => Object.entries(one.rows ?? {})).every(([name, rows]) => rows === (name.startsWith('lines.') ? 2 : 1))).toBe(true);
    expect(await due()).toEqual([]);
    // Looked at once: a value taken away since is nobody's to put back.
    await h.rows('UPDATE tally_bills SET twice = NULL WHERE id = 1');
    await h.workedOut.atStart();
    expect((await bills())[0]![4]).toBeNull();
  }, 240_000);

  it.skipIf(!available)('go on after a server that stopped, pass a refused row by, and leave a read-only database alone', async () => {
    await shop();
    await rowsFromBefore();
    await update('1.1.0');
    const id = await installId();
    await h.rows('UPDATE tally_bills SET twice = NULL, total = NULL');
    await settingsRepo(h.meta).set('addOns.workedOutDue', { [id]: ['bills.total'], gone: ['x.y'] }, { updatedBy: null });
    await h.meta.db.updateTable('adminium_connections').set({ readOnly: 1 as never }).where('id', '=', h.connectionId).execute();
    await h.workedOut.atStart();
    expect((await bills()).map((row) => row[0])).toEqual([null, null, null]);
    expect(await due()).toEqual(['bills.total']);
    expect(Object.keys(await settingsRepo(h.meta).get('addOns.workedOutDue'))).toEqual([id]);
    await h.meta.db.updateTable('adminium_connections').set({ readOnly: 0 as never }).where('id', '=', h.connectionId).execute();
    // A rule of the shop's own, which the figure of the first bill breaks.
    if (dialect === 'postgres') await h.rows('ALTER TABLE tally_bills ADD CONSTRAINT small CHECK (total IS NULL OR total < 20)');
    if (dialect === 'mysql') await h.rows('ALTER TABLE tally_bills ADD CONSTRAINT small CHECK (total IS NULL OR total < 20)');
    if (dialect === 'sqlite') await h.rows("CREATE TRIGGER small BEFORE UPDATE ON tally_bills WHEN NEW.total >= 20 BEGIN SELECT RAISE(ABORT, 'small'); END");
    await h.workedOut.atStart();
    expect((await bills()).map((row) => row[0])).toEqual([null, 4.25, 0]);
    expect((warned.at(-1) as { passed?: unknown }).passed).toMatchObject({ 'bills.total': 'the database refused 1 rows' });
    expect(await due()).toEqual([]);
    // A closing server begins nothing more.
    await settingsRepo(h.meta).set('addOns.workedOutDue', { [id]: ['bills.twice'] }, { updatedBy: null });
    h.workedOut.stop();
    await h.workedOut.fill(id);
    expect(await due()).toEqual(['bills.twice']);
  }, 240_000);

  it.skipIf(!available)('are looked for by the server as it starts, and not by one told to run nothing', async () => {
    (LEFT_BEHIND as Record<string, readonly string[]>)['tally'] = ['bills.total'];
    await shop();
    await rowsFromBefore();
    await update('1.1.0');
    await h.rows('UPDATE tally_bills SET total = NULL, twice = NULL');
    await settingsRepo(h.meta).set('addOns.workedOutDue', {}, { updatedBy: null });
    const start = async (env: Record<string, string>) => {
      const runService = createRunService({ meta: h.meta });
      const server = await composeServer({
        env: makeEnv({ HOST: '127.0.0.1', ADMINIUM_DATA_DIR: h.dataDir, ...env }),
        metaStore: { meta: h.meta, url: 'sqlite::memory:', engine: 'sqlite', source: 'embedded', close: async () => Promise.resolve() },
        manager: h.manager,
        runService,
        applyService: createApplyService({ meta: h.meta, runService }),
        allowed: null,
        logger: false,
        telemetry: false,
      });
      await server.app.ready();
      return server;
    };
    const idle = await start({ ADMINIUM_SCHEDULER: 'off' });
    await new Promise((turn) => setTimeout(turn, 500));
    expect(await due()).toBeUndefined();
    await idle.jobs.worker.stop();
    idle.jobs.scheduler.stop();
    const server = await start({});
    await until(async () => (await due())?.length === 0, 60_000);
    expect(await bills()).toEqual(RIGHT_BILLS);
    await server.jobs.worker.stop();
    server.jobs.scheduler.stop();
    await server.app.close();
    await idle.app.close();
  }, 240_000);

  it.skipIf(!available)('are put right by two servers that start on one database at the same moment, and neither forgets what the other does', async () => {
    await shop();
    await h.rows("INSERT INTO tally_rates (label, pct) VALUES ('Low', 7), ('High', 19)");
    const ids = Array.from({ length: 1200 }, (_, index) => index + 1);
    await h.rows(`INSERT INTO tally_bills (id, title, paid) VALUES ${ids.map((id) => `(${String(id)}, 'Bill ${String(id)}', 10)`).join(',')}`);
    await h.rows(`INSERT INTO tally_lines (id, bill_id, rate_id, qty, price, state) VALUES ${ids.map((id) => `(${String(id)}, ${String(id)}, ${String(1 + (id % 2))}, 2, ${String(1 + (id % 50))}, 'open')`).join(',')}`);
    h.workedOut.stop();
    await update('1.1.0');
    const [installed] = await manifestsRepo(h.meta, CRYPTO).listByKey('tally');
    // Six other add-ons, in the middle of an update of their own.
    const others: string[] = [];
    for (let n = 1; n <= 6; n += 1) others.push((await manifestsRepo(h.meta, CRYPTO).install({ manifestKey: `other${String(n)}`, version: '1.1.0', kind: 'add-on', source: 'marketplace', document: { ...tally('1.1.0'), key: `other${String(n)}` } as never, connectionId: h.connectionId, scopeKey: h.connectionId, instanceSlug: `other${String(n)}`, status: 'updating', installedBy: h.owner.id, attachTo: [] })).row.id);
    const all = ['bills.total', 'bills.open_lines', 'bills.last_at', 'bills.units', 'rates.shown', 'lines.amount', 'lines.rate_now', 'lines.rate_then'];
    for (let round = 0; round < 4; round += 1) {
      // Nothing is stored yet in the first round: both write the list for the first time.
      await settingsRepo(h.meta).unset('addOns.workedOutDue');
      (LEFT_BEHIND as Record<string, readonly string[]>)['tally'] = all;
      await h.rows('UPDATE tally_bills SET total = NULL, left_over = NULL, open_lines = NULL, twice = NULL, units = NULL');
      await h.rows('UPDATE tally_lines SET amount = NULL, rate_now = NULL, rate_then = NULL');
      await h.rows('UPDATE tally_rates SET shown = NULL');
      warned = [];
      const server = () => createWorkedOutLater({ meta: h.meta, credentialCrypto: CRYPTO, data: (id) => h.manager.data(id), log });
      const [one, two] = [server(), server()];
      // Beside it each writes down what is due for other installs.
      await Promise.all([one.atStart(), two.atStart(), ...others.map((installId, index) => (index % 2 === 0 ? one : two).due({ installId, key: 'other', before: tally('1.0.0'), after: tally('1.1.0') as never }))]);
      expect(warned).toEqual([]);
      const left = await settingsRepo(h.meta).get('addOns.workedOutDue');
      expect(left[installed!.row.id]).toEqual([]);
      expect(others.filter((id) => (left[id] ?? []).length === 0)).toEqual([]);
      const wrong = await h.rows('SELECT count(*) AS n FROM tally_bills b JOIN tally_lines l ON l.bill_id = b.id WHERE b.total IS NULL OR b.total <> l.qty * l.price OR b.left_over <> b.paid - b.total OR b.twice <> b.total * 2 OR b.open_lines <> 1 OR b.open_lines IS NULL OR l.amount IS NULL OR l.rate_now IS NULL OR l.rate_then IS NULL');
      expect(Number(wrong[0]!['n'])).toBe(0);
    }
  }, 240_000);

  it.skipIf(!available)('are filled when the add-on was taken out, its tables kept, and is installed again in a newer version', async () => {
    await shop();
    await rowsFromBefore();
    const gone = await h.inject({ method: 'DELETE', url: '/add-ons/tally' });
    expect(gone.statusCode, gone.body).toBe(200);
    await h.stageAddOn(tally('1.1.0'));
    const back = await post(h, '/add-ons', { key: 'tally', version: '1.1.0', attachTo: [] });
    expect(back.statusCode, back.body).toBe(200);
    expect(await bills()).toEqual(RIGHT_BILLS);
    expect(await lines()).toEqual(RIGHT_LINES);
    expect(await due()).toEqual([]);
    expect(warned).toEqual([]);
    // Again, now with another rule on a column that is there: what follows the rate goes with it.
    expect((await h.inject({ method: 'DELETE', url: '/add-ons/tally' })).statusCode).toBe(200);
    await h.stageAddOn(tally('1.2.0'));
    expect((await post(h, '/add-ons', { key: 'tally', version: '1.2.0', attachTo: [] })).statusCode).toBe(200);
    expect(await lines()).toEqual([[0.5, 14, 7], [20, 38, 19], [4.25, null, null]]);
    expect(await bills()).toEqual(RIGHT_BILLS);
    expect(await due()).toEqual([]);
  }, 120_000);

  const setDue = async (columns: string[]) => settingsRepo(h.meta).set('addOns.workedOutDue', { [await installId()]: columns }, { updatedBy: null });
  const pause = (ms: number) => new Promise((turn) => setTimeout(turn, ms));
  const shopDb = async () => (await h.manager.data(h.connectionId)).db as unknown as Kysely<never>;

  // SQLite has one writer: nothing can wait for a row there.
  it.skipIf(!available || dialect === 'sqlite').each([false, true])('never write over a save that held the row meanwhile (a sample on the connection: %s)', async (sample) => {
    await shop();
    await rowsFromBefore();
    await update('1.1.0');
    if (sample) {
      const key = dialect === 'postgres' ? 'SERIAL PRIMARY KEY' : 'INT AUTO_INCREMENT PRIMARY KEY';
      await h.rows(`CREATE TABLE tally_sample_data (id ${key}, table_name VARCHAR(190) NOT NULL, row_pk VARCHAR(190) NOT NULL, row_hash VARCHAR(80), created_at VARCHAR(40))`);
      await appTablesRepo(h.meta).record({ appKey: 'tally', manifestId: await installId(), connectionId: h.connectionId, ref: 'sample_data', tableName: 'tally_sample_data', owned: true, state: 'created', role: 'sample-ledger', prefix: null });
    }
    await h.rows('UPDATE tally_bills SET total = NULL WHERE id = 1');
    await setDue(['bills.total']);
    const db = await shopDb();
    let filling: Promise<void> = Promise.resolve();
    await db.transaction().execute(async (tx) => {
      await sql`update tally_bills set title = 'held' where id = 1`.execute(tx);
      filling = h.workedOut.fill(await installId());
      await pause(1_500);
      await sql`insert into tally_lines (bill_id, qty, price, amount, state) values (1, 1, 100, 100, 'open')`.execute(tx);
      await sql`update tally_bills set total = 120.5, left_over = -115.5, open_lines = 2, twice = 241 where id = 1`.execute(tx);
    });
    await filling;
    await until(async () => (await due())?.length === 0, 30_000);
    expect((await bills())[0]).toEqual([120.5, -115.5, 2, true, 241, 5]);
    // A copy that follows: the rate moves, and the line with it, while the fill waits for the line.
    await h.rows('UPDATE tally_lines SET rate_now = NULL WHERE id = 1');
    await setDue(['lines.rate_now']);
    await db.transaction().execute(async (tx) => {
      await sql`update tally_lines set state = 'open' where id = 1`.execute(tx);
      filling = h.workedOut.fill(await installId());
      await pause(1_500);
      await sql`update tally_rates set pct = 8, shown = 8 where id = 1`.execute(tx);
      await sql`update tally_lines set rate_now = 8 where id = 1`.execute(tx);
    });
    await filling;
    await until(async () => (await due())?.length === 0, 30_000);
    expect((await lines())[0]).toEqual([0.5, 8, 7]);
    expect(warned).toEqual([]);
  }, 240_000);

  it.skipIf(!available || dialect === 'sqlite')('stop at the next page once a later version leaves the column to people', async () => {
    await shop();
    for (let from = 0; from < 3000; from += 1000) await h.rows(`INSERT INTO tally_rates (id, label, pct) VALUES ${Array.from({ length: 1000 }, (_, index) => `(${String(from + index + 1)}, 'r', 7)`).join(',')}`);
    await update('1.1.0');
    await until(async () => (await due())?.length === 0);
    await h.rows('UPDATE tally_rates SET shown = NULL');
    await setDue(['rates.shown']);
    let filling: Promise<void> = Promise.resolve();
    await (await shopDb()).transaction().execute(async (tx) => {
      await sql`update tally_rates set label = 'held' where id = 1010`.execute(tx);
      filling = h.workedOut.fill(await installId());
      await pause(1_500);
      await update('1.3.0');
      await h.rows('UPDATE tally_rates SET shown = 999 WHERE id = 2700');
    });
    await filling;
    await until(async () => (await due())?.length === 0, 30_000);
    expect((await h.rows('SELECT shown FROM tally_rates WHERE id IN (2, 2700) ORDER BY id')).map((row) => num(row['shown']))).toEqual([7, 999]);
  }, 240_000);

  it.skipIf(!available || dialect === 'sqlite')('fill the rest beside a row that cannot be written, and that one once it can be', async () => {
    await shop();
    await rowsFromBefore();
    await update('1.1.0');
    await h.rows('UPDATE tally_bills SET total = NULL, left_over = NULL, open_lines = NULL, twice = NULL');
    if (dialect === 'postgres') {
      await h.rows("CREATE FUNCTION zz_small() RETURNS trigger AS $$ BEGIN IF NEW.total >= 20 THEN RAISE EXCEPTION 'too much' USING ERRCODE = '22023'; END IF; RETURN NEW; END $$ LANGUAGE plpgsql");
      await h.rows('CREATE TRIGGER zz_small BEFORE UPDATE ON tally_bills FOR EACH ROW EXECUTE FUNCTION zz_small()');
    } else await h.rows("CREATE TRIGGER zz_small BEFORE UPDATE ON tally_bills FOR EACH ROW IF NEW.total >= 20 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'too much', MYSQL_ERRNO = 30001; END IF");
    await setDue(['bills.total', 'bills.open_lines']);
    await h.workedOut.fill(await installId());
    const now = await bills();
    expect(now.slice(1)).toEqual(RIGHT_BILLS.slice(1));
    expect([now[0]![0], now[0]![2]]).toEqual([null, 1]);
    expect(await due()).toEqual(expect.arrayContaining(['bills.total', 'bills.twice']));
    expect(await due()).not.toContain('bills.open_lines');
    expect(warned.length).toBeGreaterThan(0);
    await h.rows(dialect === 'postgres' ? 'DROP TRIGGER zz_small ON tally_bills' : 'DROP TRIGGER zz_small');
    await h.workedOut.fill(await installId());
    expect(await bills()).toEqual(RIGHT_BILLS);
    expect(await due()).toEqual([]);
  }, 240_000);

  // Elsewhere a foreign key takes the parent's key only as it is spelled there.
  it.skipIf(!available || dialect !== 'mysql')('copy from the parent a link names, spelled another way', async () => {
    const spell = (version: string) =>
      addOnManifest('spell', {
        version,
        compatibility: { minAdminiumVersion: '0.4.25' },
        requiredSchema: {
          prefixed: true,
          tables: [
            { ref: 'parents', columns: [{ ref: 'id', type: 'id', role: 'pk' }, dec('pct', 2)] },
            { ref: 'kids', columns: [pk, { ref: 'parent_id', type: 'fk', references: 'parents', nullable: true }, ...(version === '1.0.0' ? [] : [dec('now', 2, { copy: { via: 'parent_id', from: 'pct', mode: 'always', follow: true } })])] },
          ],
        },
        pages: [{ ref: 'spell-parents', template: 'page-crud', title: { key: 't', fallback: 'Parents' }, nav: { group: 'manage', icon: 'box', order: 1 }, bindings: { main: 'parents' } }],
      });
    warned = [];
    h = await addOnHarness(dialect, { log });
    open.push(h);
    await h.stageAddOn(spell('1.0.0'));
    expect((await post(h, '/add-ons', { key: 'spell', version: '1.0.0', attachTo: [] })).statusCode).toBe(200);
    const id = 'abcdef00-0000-4000-8000-00000000000a';
    await h.rows(`INSERT INTO spell_parents (id, pct) VALUES ('${id}', 7)`);
    await h.rows(`INSERT INTO spell_kids (parent_id) VALUES ('${id.toUpperCase()}'), ('${id}'), (NULL)`);
    await h.stageAddOn(spell('1.1.0'));
    expect((await post(h, '/add-ons/spell/update', { roleTables: true })).statusCode).toBe(200);
    expect((await h.rows('SELECT now FROM spell_kids ORDER BY id')).map((row) => num(row['now']))).toEqual([7, 7, null]);
    expect(warned).toEqual([]);
  }, 120_000);

  it.skipIf(!available)(`are filled for ${String(ROWS)} rows a page at a time, while people read and save`, async () => {
    await shop();
    await h.rows("INSERT INTO tally_rates (label, pct) VALUES ('Low', 7), ('High', 19)");
    for (let from = 0; from < ROWS; from += 1000) {
      const ids = Array.from({ length: Math.min(1000, ROWS - from) }, (_, index) => from + index + 1);
      await h.rows(`INSERT INTO tally_bills (id, title, paid) VALUES ${ids.map((id) => `(${String(id)}, 'Bill ${String(id)}', 10)`).join(',')}`);
      await h.rows(`INSERT INTO tally_lines (id, bill_id, rate_id, qty, price, state) VALUES ${ids.map((id) => `(${String(id)}, ${String(id)}, ${String(1 + (id % 2))}, 2, ${String(1 + (id % 50))}, 'open')`).join(',')}`);
    }
    if (dialect === 'postgres') await h.rows("SELECT setval(pg_get_serial_sequence('tally_lines', 'id'), (SELECT max(id) FROM tally_lines))");
    await h.stageAddOn(tally('1.1.0'));
    const began = Date.now();
    let updated = 0;
    const updating = post(h, '/add-ons/tally/update', { roleTables: true }).then((res) => {
      expect(res.statusCode, res.body).toBe(200);
      updated = Date.now() - began;
    });
    let failed: unknown = null;
    updating.catch((error: unknown) => (failed = error));
    // As soon as the new version runs, a line is added to the last bill of all: the fill comes by it later.
    await until(async () => failed !== null || (await manifestsRepo(h.meta, CRYPTO).listByKey('tally'))[0]!.row.status === 'installed' && (await manifestsRepo(h.meta, CRYPTO).listByKey('tally'))[0]!.row.version === '1.1.0');
    if (failed !== null) throw failed;
    const view = await loadSnapshotView(h.meta, h.connectionId, { lists: true });
    const handle = await h.manager.data(h.connectionId);
    const writes = createWriteService(writeStores(h.meta));
    const save = async (bill: number) =>
      writes.create({
        target: { connectionId: h.connectionId, view, table: view.table(view.model.tables.find((one) => one.name === 'tally_lines')!.id), db: handle.db, dialect: handle.dialect, timezone: 'UTC' },
        values: { bill_id: bill, qty: '1', price: '100', state: 'open' },
        context: { origin: 'dashboard', hops: 0, actor: { kind: 'user', id: h.owner.id, label: h.owner.name }, request: null },
        announce: async () => {},
      });
    const waits: number[] = [];
    const extra = new Map<number, number>();
    const done = async (): Promise<boolean> => (await due())?.length === 0;
    let turn = 0;
    while (!(await done()) && warned.length === 0 && Date.now() - began < 600_000) {
      const at = Date.now();
      const bill = ROWS - (turn % 7);
      await save(bill);
      extra.set(bill, (extra.get(bill) ?? 0) + 1);
      waits.push(Date.now() - at);
      turn += 1;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    await updating;
    const filled = Date.now() - began;
    expect(warned).toEqual([]);
    expect(await done()).toBe(true);
    const wrong = await h.rows('SELECT count(*) AS n FROM tally_bills b LEFT JOIN (SELECT bill_id, sum(qty * price) AS s FROM tally_lines GROUP BY bill_id) l ON l.bill_id = b.id WHERE b.total IS NULL OR l.s IS NULL OR b.total <> l.s OR b.twice IS NULL OR b.twice <> b.total * 2 OR b.left_over IS NULL OR b.left_over <> b.paid - b.total');
    expect(Number(wrong[0]!['n'])).toBe(0);
    expect(Number((await h.rows('SELECT count(*) AS n FROM tally_lines WHERE rate_id IS NOT NULL AND (amount IS NULL OR rate_now IS NULL OR rate_then IS NULL)'))[0]!['n'])).toBe(0);
    for (const [bill, more] of extra) expect(num((await h.rows(`SELECT open_lines FROM tally_bills WHERE id = ${String(bill)}`))[0]!['open_lines'])).toBe(1 + more);
    const slowest = Math.max(0, ...waits);
    console.info(`[${dialect}] ${String(ROWS)} rows: the update answered after ${String(updated)} ms, all filled after ${String(filled)} ms, ${String(waits.length)} saves meanwhile, the slowest ${String(slowest)} ms (a page is ${String(PAGE)} rows)`);
    expect(slowest).toBeLessThan(5_000);
  }, 900_000);
});
