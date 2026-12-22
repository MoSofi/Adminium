// SPDX-License-Identifier: MIT
/**
 * A SAMPLE THAT WAS LEFT IN FOR A WHILE, on the whole server and each engine.
 * Classes end, people do not come, marks are written: Adminium did all of
 * that, so "Remove sample data" takes it with the rest — a class in a state
 * nobody may delete included. What a person changed stays when they ask, and
 * a real booking keeps the class it is for, whole, whatever they ask.
 */
import { afterEach, describe, expect, it } from 'vitest';

import { listRuleMadeRow, sampleListsNaming } from '../src/apps/sample-ledger.js';
import { fetchByPk } from '../src/crud/records.js';
import { createWriteService } from '../src/crud/write-service.js';
import { writeStores } from '../src/crud/write-stores.js';
import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import { runTimedMoves } from '../src/states/timed-moves.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const fk = (ref: string, references: string, more: Record<string, unknown> = {}) => ({ ref, type: 'fk', references, ...more });
const text = (ref: string, more: Record<string, unknown> = {}) => ({ ref, type: 'text', maxLength: 60, ...more });
const past = (days: number, hour = 10) => `${new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10)}T${String(hour).padStart(2, '0')}:00:00Z`;

const TABLES = [
  { ref: 'rooms', keyField: 'name', columns: [id, text('name')] },
  { ref: 'people', keyField: 'name', columns: [id, text('name'), text('email', { nullable: true }), { ref: 'missed', type: 'int', default: 0, rules: { rollup: { from: 'marks', via: 'person_id', count: true } } }] },
  {
    ref: 'classes',
    keyField: 'title',
    columns: [
      id,
      text('title'),
      text('note', { nullable: true }),
      fk('room_id', 'rooms'),
      { ref: 'ends_at', type: 'timestamptz' },
      { ref: 'state', type: 'enum', enum: ['planned', 'taught', 'settled'], default: 'planned' },
      { ref: 'booked', type: 'int', default: 0, rules: { rollup: { from: 'bookings', via: 'class_id', count: true } } },
    ],
    states: {
      column: 'state',
      initial: 'planned',
      moves: { planned: ['taught'], taught: ['settled'], settled: [] },
      timed: [{ from: 'planned', to: 'taught', at: { column: 'ends_at' } }],
      noDelete: { when: ['taught', 'settled'] },
    },
  },
  {
    ref: 'bookings',
    columns: [id, fk('class_id', 'classes'), fk('person_id', 'people'), { ref: 'until', type: 'timestamptz' }, { ref: 'state', type: 'enum', enum: ['booked', 'came', 'missed'], default: 'booked' }],
    states: { column: 'state', initial: 'booked', moves: { booked: ['came', 'missed'], came: [], missed: [] }, timed: [{ from: 'booked', to: 'missed', at: { column: 'until' } }], noDelete: { when: ['missed'] } },
  },
  // A letter a job writes about a class: to somebody by a link, or by address and name alone.
  { ref: 'letters', columns: [id, fk('class_id', 'classes'), fk('person_id', 'people', { nullable: true }), text('to_address', { nullable: true }), text('guest_name', { nullable: true }), text('body', { nullable: true, maxLength: 400 })] },
  // A mark for a booking nobody came to: made by Adminium (`issues`).
  { ref: 'marks', columns: [id, fk('booking_id', 'bookings', { unique: true, nullable: true }), fk('person_id', 'people', { nullable: true })] },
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
  issues: [{ key: 'mark', when: { table: 'bookings', column: 'state', to: ['missed'] }, make: 'marks', link: 'booking_id', values: { person_id: { from: 'person_id' } } }],
  sampleData: { file: 'seeds/club.sample.json' },
  pages: [{ ref: 'club-classes', template: 'page-crud', title: { key: 'p', fallback: 'Classes' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'classes' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
};

const BUNDLE = {
  format: 'adminium.sample/1',
  app: 'club',
  tables: [
    { ref: 'rooms', rows: [{ '@label': 'blue', name: 'Blue' }, { '@label': 'red', name: 'Red' }] },
    { ref: 'people', rows: [{ '@label': 'eva', name: 'Eva', email: 'eva@sample.example' }, { '@label': 'finn', name: 'Finn', email: 'finn@sample.example' }] },
    {
      ref: 'classes',
      rows: [
        { '@label': 'yoga', title: 'Yoga', room_id: { '@ref': 'blue' }, ends_at: past(5), state: 'planned' },
        { '@label': 'barre', title: 'Barre', room_id: { '@ref': 'red' }, ends_at: past(4), state: 'planned' },
      ],
    },
    {
      ref: 'bookings',
      rows: [
        { class_id: { '@ref': 'yoga' }, person_id: { '@ref': 'eva' }, until: past(5), state: 'booked' },
        { class_id: { '@ref': 'yoga' }, person_id: { '@ref': 'finn' }, until: past(5), state: 'booked' },
        { class_id: { '@ref': 'barre' }, person_id: { '@ref': 'eva' }, until: past(4), state: 'booked' },
      ],
    },
  ],
};

describe.each(LEGS)('a sample left in for a while — %s', (dialect, available) => {
  let s: WholeServer | undefined;
  afterEach(async () => {
    await s?.close();
    s = undefined;
  });
  const all = (ref: string, columns = '*') => s!.rows(`SELECT ${columns} FROM ${s!.t(ref).slice(s!.t(ref).lastIndexOf('.') + 1)} ORDER BY id`);
  const left = async () => Object.fromEntries(await Promise.all(['rooms', 'people', 'classes', 'bookings', 'marks'].map(async (ref) => [ref, (await all(ref)).length] as const)));
  const idOf = async (ref: string, column: string, value: string) => (await all(ref)).find((row) => row[column] === value)!['id'];
  const plan = async () => {
    const body = (await s!.send('owner', 'POST', '/api/v1/apps/club/sample-data/remove-plan')).json() as { kept: { ref: string; title: string }[]; changed: { ref: string; title: string; columns: string[] }[]; total: number };
    return { kept: body.kept.map((row) => `${row.ref}:${row.title}`).sort(), changed: body.changed.map((row) => `${row.ref}:${row.title}:${row.columns.join(',')}`).sort(), total: body.total };
  };
  const remove = async (keepChanged: boolean) => {
    const reply = await s!.send('owner', 'POST', '/api/v1/apps/club/sample-data/remove', { keepChanged });
    expect(reply.statusCode, reply.body).toBe(200);
    return reply.json() as { removed: number; kept: number };
  };
  /** The sample in, then what the clock does: classes taught, bookings missed, a mark for each. */
  const timePasses = async (between: () => Promise<void> = async () => {}) => {
    s = await wholeServer(dialect, MANIFEST, { files: { 'seeds/club.sample.json': JSON.stringify(BUNDLE) } });
    expect((await s.send('owner', 'POST', '/api/v1/apps/club/sample-data')).statusCode).toBeLessThan(300);
    await s.jobs();
    expect(await left()).toEqual({ rooms: 2, people: 2, classes: 2, bookings: 3, marks: 0 });
    await between();
    const moved = await runTimedMoves({ meta: s.meta, manager: s.manager, app: s.app }, s.connectionId, {}, new Date());
    expect(moved.refused).toBe(0);
    await s.jobs();
    expect((await all('classes')).map((row) => row['state'])).toEqual(['taught', 'taught']);
  };

  it.runIf(available)('goes whole, what Adminium moved and made with it, whether changes are kept or not', async () => {
    await timePasses();
    expect(await left()).toMatchObject({ marks: 3 });
    expect((await all('people')).map((row) => Number(row['missed']))).toEqual([2, 1]);
    expect(await plan()).toEqual({ kept: [], changed: [], total: 12 });
    expect(await remove(true)).toMatchObject({ removed: 12, kept: 0 });
    expect(await left()).toEqual({ rooms: 0, people: 0, classes: 0, bookings: 0, marks: 0 });
  }, 120_000);

  it.runIf(available)('keeps what a person changed, before the clock moved the row or after, and only that', async () => {
    await timePasses(async () => {
      expect(said(await s!.change('owner', 'classes', await idOf('classes', 'title', 'Yoga'), { note: 'Bring a towel' }))).toBe('ok');
    });
    expect((await plan()).changed).toEqual(['classes:Yoga:note']);
    // The class and the room it is in; its sample bookings go, and it counts them no more.
    expect(await remove(true)).toMatchObject({ kept: 2 });
    expect(await left()).toEqual({ rooms: 1, people: 0, classes: 1, bookings: 0, marks: 0 });
    expect((await all('classes'))[0]).toMatchObject({ title: 'Yoga', note: 'Bring a towel', state: 'taught' });
    expect(Number((await all('classes'))[0]!['booked'])).toBe(0);
  }, 120_000);

  it.runIf(available)('keeps what a person changed while a job was at work on the row it had read before', async () => {
    await timePasses();
    const { db, dialect: engine } = await s!.manager.data(s!.connectionId);
    const view = await loadSnapshotView(s!.meta, s!.connectionId);
    const table = view.table(s!.t('classes'));
    const pk = { id: await idOf('classes', 'title', 'Yoga') };
    const read = (await fetchByPk(db, table, pk))!;
    expect(said(await s!.change('owner', 'classes', pk.id, { note: 'Bring a towel' }))).toBe('ok');
    await createWriteService(writeStores(s!.meta)).update({
      target: { connectionId: s!.connectionId, view, table, db, dialect: engine },
      pk,
      before: read,
      values: { state: 'settled' },
      context: { origin: 'automation', hops: 0, actor: { kind: 'system', id: null, label: 'A job' }, request: null },
      announce: async () => {},
    });
    expect((await plan()).changed).toEqual(['classes:Yoga:note']);
  }, 120_000);

  it.runIf(available)('keeps a row a job made that names somebody real, by a link or by what is written in it alone, and the class it is about', async () => {
    await timePasses();
    const zoe = (await s!.make('owner', 'people', { name: 'Zoe', email: 'zoe@real.example' })).json() as { data: { id: unknown } };
    const { db, dialect: engine } = await s!.manager.data(s!.connectionId);
    const view = await loadSnapshotView(s!.meta, s!.connectionId);
    const table = view.table(s!.t('letters'));
    const [yoga, barre] = [await idOf('classes', 'title', 'Yoga'), await idOf('classes', 'title', 'Barre')];
    const eva = await idOf('people', 'name', 'Eva');
    const letter = async (values: Record<string, unknown>) =>
      (
        await createWriteService(writeStores(s!.meta)).create({
          target: { connectionId: s!.connectionId, view, table, db, dialect: engine },
          values,
          context: { origin: 'automation', hops: 0, actor: { kind: 'system', id: null, label: 'A job' }, request: null },
          announce: async () => {},
        })
      )['id'];
    // The sample's own: nobody named, a sample person by link, by address and name, or by address in the text.
    await letter({ class_id: yoga, body: 'The class is full.' });
    await letter({ class_id: yoga, person_id: eva, to_address: 'EVA@sample.example', guest_name: 'Eva' });
    await letter({ class_id: yoga, to_address: 'finn@sample.example', body: 'For finn@sample.example.' });
    expect(await plan()).toMatchObject({ kept: [] });
    // Real: a link to a real person; a guest's address; a guest's name; an address in the text; a real person's address.
    const real = [
      await letter({ class_id: barre, person_id: zoe.data.id }),
      await letter({ class_id: barre, to_address: 'guest@real.example' }),
      await letter({ class_id: barre, guest_name: 'Carla Guest' }),
      await letter({ class_id: barre, body: 'Write to guest@real.example, please.' }),
      await letter({ class_id: barre, to_address: 'zoe@real.example' }),
    ];
    const { kept } = (await s!.send('owner', 'POST', '/api/v1/apps/club/sample-data/remove-plan')).json() as { kept: { title: string; usedBy: number }[] };
    expect(kept).toMatchObject([{ title: 'Barre', usedBy: 5 }]);
    await remove(false);
    expect((await all('letters')).map((row) => row['id'])).toEqual(real);
    expect((await all('classes')).map((row) => row['title'])).toEqual(['Barre']);
    expect((await all('people')).map((row) => row['name'])).toEqual(['Zoe']);
  }, 120_000);

  it.runIf(available)('takes what a person changed too when they do not keep it, in a state nobody may delete', async () => {
    await timePasses();
    const yoga = await idOf('classes', 'title', 'Yoga');
    expect(said(await s!.change('owner', 'classes', yoga, { state: 'settled', note: 'Paid' }))).toBe('ok');
    expect((await plan()).changed).toEqual(['classes:Yoga:note,state']);
    expect(await remove(false)).toMatchObject({ removed: 12, kept: 0 });
    expect(await left()).toEqual({ rooms: 0, people: 0, classes: 0, bookings: 0, marks: 0 });
  }, 120_000);

  it.runIf(available)('leaves a real booking its class, whole and rightly counted, and what Adminium made of that booking', async () => {
    let real: unknown;
    await timePasses(async () => {
      const zoe = (await s!.make('owner', 'people', { name: 'Zoe' })).json() as { data: { id: unknown } };
      const made = await s!.make('owner', 'bookings', { class_id: await idOf('classes', 'title', 'Yoga'), person_id: zoe.data.id, until: past(5) });
      expect(said(made)).toBe('ok');
      real = (made.json() as { data: { id: unknown } }).data.id;
    });
    expect(await left()).toMatchObject({ marks: 4 });
    expect(await plan()).toMatchObject({ kept: ['classes:Yoga'], changed: [] });
    await remove(false);
    expect(await left()).toEqual({ rooms: 1, people: 1, classes: 1, bookings: 1, marks: 1 });
    expect((await all('bookings'))[0]).toMatchObject({ id: real, state: 'missed' });
    expect((await all('marks'))[0]!['booking_id']).toEqual(real);
    expect((await all('people'))[0]).toMatchObject({ name: 'Zoe' });
    expect([Number((await all('classes'))[0]!['booked']), Number((await all('people'))[0]!['missed'])]).toEqual([1, 1]);
  }, 120_000);

  it.runIf(available)('takes what follows from a rehearsed booking of a real person with it, and never what follows from a sample booking somebody gave to one', async () => {
    const zoes = async () => (await all('people')).find((row) => row['name'] === 'Zoe')!['id'];
    await timePasses(async () => {
      expect(said(await s!.make('owner', 'people', { name: 'Zoe' }))).toBe('ok');
      // Rehearsed for Zoe: on the sample's list from the start, naming her.
      const made = (await s!.make('owner', 'bookings', { class_id: await idOf('classes', 'title', 'Yoga'), person_id: await zoes(), until: past(5) })).json() as { data: { id: unknown } };
      const { db, dialect: engine } = await s!.manager.data(s!.connectionId);
      const view = await loadSnapshotView(s!.meta, s!.connectionId);
      const lists = await sampleListsNaming(s!.meta, db, s!.connectionId, view.table(s!.t('classes')), { id: await idOf('classes', 'title', 'Yoga') });
      expect(await listRuleMadeRow(s!.meta, { connectionId: s!.connectionId, db, dialect: engine, table: view.table(s!.t('bookings')) }, { id: made.data.id }, lists, Date.now())).toBe(1);
      // A sample booking the owner gave to Zoe since: hers.
      const barre = await idOf('classes', 'title', 'Barre');
      const eva = (await all('bookings')).find((row) => String(row['class_id']) === String(barre))!['id'];
      expect(said(await s!.change('owner', 'bookings', eva, { person_id: await zoes() }))).toBe('ok');
    });
    expect((await all('marks')).filter((row) => row['person_id'] !== null)).toHaveLength(4);
    expect(await plan()).toMatchObject({ kept: ['bookings:missed'] });
    await remove(false);
    expect((await all('people')).map((row) => row['name'])).toEqual(['Zoe']);
    expect((await all('classes')).map((row) => row['title'])).toEqual(['Barre']);
    expect(await left()).toMatchObject({ bookings: 1, marks: 1 });
  }, 120_000);
});
