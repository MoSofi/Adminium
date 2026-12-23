// SPDX-License-Identifier: MIT
/**
 * "REMOVE SAMPLE DATA" PRESSED WHILE ADMINIUM IS STILL WRITING, on the whole
 * server and each engine. A big job (the memberships' hour, a timetable) makes
 * rows of a sample's rows for seconds on end. A removal that read its list
 * once and deleted later took the rows made in between for the owner's, and
 * kept every person and class they named. Here a job writes at a chosen
 * moment of the removal: each time it reads the sample's list.
 */
import type { KyselyPlugin, RootOperationNode } from 'kysely';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { listRuleMadeRow, sampleListsNaming } from '../src/apps/sample-ledger.js';
import type { DataHandle } from '../src/connections/manager.js';
import { fetchByPk } from '../src/crud/records.js';
import { createWriteService, insertRow } from '../src/crud/write-service.js';
import { writeStores } from '../src/crud/write-stores.js';
import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, more: Record<string, unknown> = {}) => ({ ref, type: 'text', maxLength: 60, ...more });
const fk = (ref: string, references: string, more: Record<string, unknown> = {}) => ({ ref, type: 'fk', references, ...more });

const TABLES = [
  { ref: 'people', keyField: 'name', columns: [id, text('name')] },
  {
    ref: 'classes',
    keyField: 'title',
    columns: [id, text('title'), { ref: 'state', type: 'enum', enum: ['planned', 'taught'], default: 'planned' }],
    states: { column: 'state', initial: 'planned', moves: { planned: ['taught'], taught: [] }, lock: { when: ['taught'] }, children: { lines: { via: 'class_id', lock: true } } },
  },
  // A part of its class: a kept class keeps its lines.
  { ref: 'lines', columns: [id, fk('class_id', 'classes'), text('body')] },
  { ref: 'bookings', columns: [id, fk('class_id', 'classes'), fk('person_id', 'people')] },
  // Names nothing: no link stops a delete.
  { ref: 'marks', columns: [id, text('body')] },
];

const MANIFEST = {
  kind: 'app',
  manifestVersion: 1,
  key: 'club',
  name: 'Club',
  version: '1.0.0',
  publisher: { id: 'adminium', name: 'Adminium' },
  license: 'MIT',
  description: { key: 'd', fallback: 'Classes.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: '0.4.6' },
  requiredSchema: { prefixed: true, tables: TABLES },
  sampleData: { file: 'seeds/club.sample.json' },
  pages: [{ ref: 'club-classes', template: 'page-crud', title: { key: 'p', fallback: 'Classes' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'classes' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
};

const BUNDLE = {
  format: 'adminium.sample/1',
  app: 'club',
  tables: [
    { ref: 'people', rows: [{ '@label': 'eva', name: 'Eva' }, { '@label': 'finn', name: 'Finn' }] },
    { ref: 'classes', rows: [{ '@label': 'yoga', title: 'Yoga' }, { '@label': 'barre', title: 'Barre' }] },
    { ref: 'bookings', rows: [{ class_id: { '@ref': 'yoga' }, person_id: { '@ref': 'eva' } }, { class_id: { '@ref': 'barre' }, person_id: { '@ref': 'finn' } }] },
  ],
};
const NOTHING = { people: 0, classes: 0, lines: 0, bookings: 0, marks: 0 };

describe.each(LEGS)('a removal while Adminium is at work — %s', (dialect, available) => {
  let s: WholeServer | undefined;
  /** The data handle as the jobs have it: what they write is not itself watched. */
  let plain: DataHandle;
  let reads = 0;
  let onRead: ((nth: number) => Promise<void>) | null = null;
  afterEach(async () => {
    onRead = null;
    vi.restoreAllMocks();
    await s?.close();
    s = undefined;
  });

  const start = async (compose: { sampleRemovalWaits?: { request?: number; job?: number } } = {}) => {
    s = await wholeServer(dialect, MANIFEST, { files: { 'seeds/club.sample.json': JSON.stringify(BUNDLE) }, compose });
    expect((await s.send('owner', 'POST', '/api/v1/apps/club/sample-data')).statusCode).toBeLessThan(300);
    await s.jobs();
    const open = s.manager.data.bind(s.manager);
    plain = await open(s.connectionId);
    const listReads = new WeakSet<object>();
    const watching: KyselyPlugin = {
      transformQuery: ({ node, queryId }): RootOperationNode => {
        if (node.kind === 'RawNode' && node.sqlFragments.join('').includes('ORDER BY seq')) listReads.add(queryId);
        return node;
      },
      transformResult: async ({ result, queryId }) => {
        if (listReads.has(queryId) && onRead !== null) await onRead((reads += 1));
        return result;
      },
    };
    const watched = { ...plain, db: plain.db.withPlugin(watching) } as DataHandle;
    vi.spyOn(s.manager, 'data').mockImplementation(async (which) => ((typeof which === 'string' ? which : which.id) === s!.connectionId ? watched : open(which)));
    reads = 0;
  };
  const all = (ref: string) => s!.rows(`SELECT * FROM ${s!.t(ref).slice(s!.t(ref).lastIndexOf('.') + 1)} ORDER BY id`);
  const left = async () => Object.fromEntries(await Promise.all(Object.keys(NOTHING).map(async (ref) => [ref, (await all(ref)).length] as const)));
  const idOf = async (ref: string, column: string, value: string) => (await all(ref)).find((row) => row[column] === value)!['id'];
  const listed = async () => (await s!.rows('SELECT table_ref FROM club_sample_data')).map((row) => String(row['table_ref'])).sort();
  const status = async () => (await s!.send('owner', 'GET', '/api/v1/apps/club/sample-data')).json() as { loaded: boolean; total: number };
  const remove = async (keepChanged = true) => {
    const reply = await s!.send('owner', 'POST', '/api/v1/apps/club/sample-data/remove', { keepChanged });
    expect(reply.statusCode, reply.body).toBe(200);
    return reply.json() as { removed: number; kept: number; later: boolean };
  };
  const at = async (ref: string) => {
    const view = await loadSnapshotView(s!.meta, s!.connectionId);
    return { connectionId: s!.connectionId, view, table: view.table(s!.t(ref)), db: plain.db, dialect: plain.dialect };
  };
  const context = { origin: 'automation' as const, hops: 0, actor: { kind: 'system' as const, id: null, label: 'A job' }, request: null };
  /** A row Adminium makes: written, and entered in the sample's list. */
  const jobMakes = async (ref: string, values: Record<string, unknown>) =>
    (await createWriteService(writeStores(s!.meta)).create({ target: await at(ref), values, context, announce: async () => {} }))['id'];
  /** The same in two steps, as a job has them: the row in, then the entry. */
  const jobMakesUnlisted = async (ref: string, values: Record<string, unknown>, slow?: KyselyPlugin) => {
    const target = await at(ref);
    const classes = await at('classes');
    const lists = await sampleListsNaming(s!.meta, plain.db, s!.connectionId, classes.table, { id: await idOf('classes', 'title', 'Yoga') });
    expect(lists).toHaveLength(1);
    const row = await insertRow(plain.db, plain.dialect, target.table, values as never);
    return () => listRuleMadeRow(s!.meta, slow === undefined ? target : { ...target, db: target.db.withPlugin(slow) }, { id: row['id'] }, lists, Date.now());
  };

  it.runIf(available)('takes a row a job makes while it looks, and what that row names', async () => {
    await start();
    const [yoga, eva] = [await idOf('classes', 'title', 'Yoga'), await idOf('people', 'name', 'Eva')];
    onRead = async (nth) => {
      if (nth <= 3 && (dialect !== 'sqlite' || nth <= 2)) await jobMakes('bookings', { class_id: yoga, person_id: eva });
    };
    expect(await remove()).toMatchObject({ kept: 0, later: false });
    expect(await left()).toEqual(NOTHING);
    expect(await listed()).toEqual([]);
  }, 120_000);

  it.runIf(available)('names nothing of it as kept before the removal', async () => {
    await start();
    const [yoga, eva] = [await idOf('classes', 'title', 'Yoga'), await idOf('people', 'name', 'Eva')];
    onRead = async (nth) => {
      if (nth === 1) await jobMakes('bookings', { class_id: yoga, person_id: eva });
    };
    const plan = (await s!.send('owner', 'POST', '/api/v1/apps/club/sample-data/remove-plan')).json() as { kept: unknown[]; changed: unknown[]; total: number };
    expect(plan).toMatchObject({ kept: [], changed: [], total: 7, moving: false });
  }, 120_000);

  it.runIf(available)('waits for the entry of a row a job has just written', async () => {
    await start();
    const [yoga, eva] = [await idOf('classes', 'title', 'Yoga'), await idOf('people', 'name', 'Eva')];
    let entered: Promise<unknown> = Promise.resolve();
    onRead = async (nth) => {
      if (nth !== 1) return;
      const enter = await jobMakesUnlisted('bookings', { class_id: yoga, person_id: eva });
      entered = new Promise((resolve) => setTimeout(resolve, 80)).then(enter);
    };
    expect(await remove()).toMatchObject({ kept: 0, later: false });
    await entered;
    expect(await left()).toEqual(NOTHING);
  }, 120_000);

  it.runIf(available)('waits longer for it on a busy machine, where the entry itself takes a second', async () => {
    await start();
    const [yoga, eva] = [await idOf('classes', 'title', 'Yoga'), await idOf('people', 'name', 'Eva')];
    const slow: KyselyPlugin = {
      transformQuery: ({ node }) => node,
      transformResult: async ({ result }) => {
        await new Promise((resolve) => setTimeout(resolve, 300));
        return result;
      },
    };
    let entered: Promise<unknown> = Promise.resolve();
    onRead = async (nth) => {
      if (nth !== 1) return;
      const enter = await jobMakesUnlisted('bookings', { class_id: yoga, person_id: eva }, slow);
      entered = enter();
    };
    expect(await remove()).toMatchObject({ kept: 0, later: false });
    await entered;
    expect(await left()).toEqual(NOTHING);
  }, 120_000);

  it.runIf(available)('takes a row a job moves while it looks for no change of the owner’s', async () => {
    await start();
    const pk = { id: await idOf('classes', 'title', 'Yoga') };
    onRead = async (nth) => {
      if (nth !== 1) return;
      const target = await at('classes');
      await createWriteService(writeStores(s!.meta)).update({ target, pk, before: (await fetchByPk(plain.db, target.table, pk))!, values: { state: 'taught' }, context, announce: async () => {} });
    };
    expect(await remove()).toMatchObject({ kept: 0, later: false });
    expect(await left()).toEqual(NOTHING);
  }, 120_000);

  it.runIf(available)('keeps what a real record made meanwhile uses, whether it came before the look or after', async () => {
    await start();
    const [yoga, barre, eva] = [await idOf('classes', 'title', 'Yoga'), await idOf('classes', 'title', 'Barre'), await idOf('people', 'name', 'Eva')];
    const zoe = ((await s!.make('owner', 'people', { name: 'Zoe' })).json() as { data: { id: unknown } }).data.id;
    onRead = async (nth) => {
      if (nth > 2) return;
      expect(said(await s!.make('owner', 'bookings', { class_id: nth === 1 ? yoga : barre, person_id: zoe }))).toBe('ok');
      await jobMakes('bookings', { class_id: yoga, person_id: eva });
    };
    expect(await remove(false)).toMatchObject({ kept: 2, later: false });
    expect((await all('classes')).map((row) => row['title'])).toEqual(['Yoga', 'Barre']);
    expect((await all('people')).map((row) => row['name'])).toEqual(['Zoe']);
    expect(await left()).toMatchObject({ bookings: 2 });
    expect(await status()).toMatchObject({ loaded: false });
  }, 120_000);

  // A second connection is needed for a write while the removal's own transaction is open: SQLite has one.
  it.runIf(available && dialect !== 'sqlite')('looks again for what came while it deleted, and leaves a kept class its lines', async () => {
    await start();
    const yoga = await idOf('classes', 'title', 'Yoga');
    const zoe = ((await s!.make('owner', 'people', { name: 'Zoe' })).json() as { data: { id: unknown } }).data.id;
    expect(said(await s!.make('owner', 'bookings', { class_id: yoga, person_id: zoe }))).toBe('ok');
    onRead = async (nth) => {
      // 1 the look, 2 its second glance, 3 inside the transaction.
      if (nth !== 3) return;
      await (await jobMakesUnlisted('marks', { body: 'Made meanwhile' }))();
      await (await jobMakesUnlisted('lines', { class_id: yoga, body: 'Mat' }))();
    };
    expect(await remove(false)).toMatchObject({ kept: 2, later: false });
    expect(await left()).toEqual({ people: 1, classes: 1, lines: 1, bookings: 1, marks: 0 });
    expect(await status()).toMatchObject({ loaded: false });
  }, 120_000);

  it.runIf(available)('says so when Adminium does not stop, takes nothing for the owner’s, and finishes by itself', async () => {
    await start({ sampleRemovalWaits: { request: 400 } });
    const [yoga, eva] = [await idOf('classes', 'title', 'Yoga'), await idOf('people', 'name', 'Eva')];
    onRead = async () => {
      await jobMakes('bookings', { class_id: yoga, person_id: eva });
    };
    // The dialog before it names nothing of a job's as the owner's either.
    expect((await s!.send('owner', 'POST', '/api/v1/apps/club/sample-data/remove-plan')).json()).toMatchObject({ kept: [], changed: [], moving: true });
    expect(await remove(false)).toMatchObject({ removed: 0, kept: 0, later: true });
    onRead = null;
    expect(await left()).toMatchObject({ people: 2, classes: 2 });
    expect((await listed()).filter((ref) => ref.startsWith('@'))).toEqual([]);
    expect(await status()).toMatchObject({ loaded: true });
    // Asked for once more while it waits: one removal, not two.
    expect(said(await s!.send('owner', 'POST', '/api/v1/apps/club/sample-data'))).toMatch(/^409/);
    await s!.jobs();
    expect(await left()).toEqual(NOTHING);
    expect(await status()).toMatchObject({ loaded: false });
  }, 120_000);
});
