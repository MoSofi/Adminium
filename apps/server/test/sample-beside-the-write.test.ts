// SPDX-License-Identifier: MIT
/**
 * WHAT MOVES A SAMPLE ROW BESIDE A SAVE, on SQLite, Postgres and MySQL: a time
 * worked out again because the time it follows moved, a column an update of the
 * app fills or links, a link the nightly deletion empties. No person did it, so
 * "Remove sample data" still takes those rows. The row somebody moved by hand
 * is the only one that stays.
 */
import { afterEach, describe, expect, it } from 'vitest';

import { sha512Integrity } from '../src/add-ons/store.js';
import { RETENTION_GC_SCHEDULE_NAME } from '../src/compose.js';
import { runTimedMoves } from '../src/states/timed-moves.js';
import { packageTarball } from './app-bundle-helpers.js';
import { gigs } from './gigs.helpers.js';
import { weekIsOver } from './record-classes.helpers.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

type Doc = Record<string, unknown>;

const id = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, more: Doc = {}) => ({ ref, type: 'text', maxLength: 80, ...more });
const fk = (ref: string, references: string, nullable = false) => ({ ref, type: 'fk', references, nullable });
const bundle = (app: string, tables: Doc[]) => JSON.stringify({ format: 'adminium.sample/1', app, tables });
const sampleData = { file: 'seeds/app.sample.json' };

function shop(version: '0.1.0' | '0.1.1'): Doc {
  const next = version === '0.1.1';
  const category = { ref: 'category', type: 'enum', enum: ['coasters', 'signs'] };
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'shop',
    name: 'Shop',
    version,
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'd', fallback: 'A shop.' },
    categories: ['commerce'],
    compatibility: { minAdminiumVersion: '0.4.10', engines: ['postgres', 'mysql', 'sqlite'] },
    sampleData,
    requiredSchema: {
      prefixed: true,
      tables: [
        ...(next ? [{ ref: 'categories', keyField: 'name', columns: [id, text('name'), { ref: 'slug', type: 'text', maxLength: 64, unique: true }] }] : []),
        next
          ? { ref: 'products', columns: [id, text('name'), fk('category_id', 'categories', true)], retired: [{ column: 'category', link: { to: 'category_id', by: 'slug', rows: [{ slug: 'coasters', name: 'Coasters' }, { slug: 'signs', name: 'Signs' }] } }] }
          : { ref: 'products', columns: [id, text('name'), category] },
        { ref: 'orders', columns: [id, text('name')] },
        {
          ref: 'lines',
          columns: [
            id,
            fk('order_id', 'orders'),
            text('what'),
            { ref: 'position', type: 'int', nullable: true, ...(next ? { rules: { sequence: { gapless: true, scope: 'order_id', sample: true } } } : {}) },
            ...(next ? [text('label', { nullable: true, rules: { formula: { join: ['what', '/', 'position'] } } })] : []),
          ],
        },
      ],
    },
    pages: [{ ref: 'shop-orders', template: 'page-crud', title: { key: 't', fallback: 'Orders' }, nav: { group: 'shop', icon: 'list', order: 1 }, bindings: { rows: 'orders' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
  };
}
const SHOP = bundle('shop', [
  { ref: 'products', rows: [{ name: 'Walnut coasters', category: 'coasters' }, { name: 'House sign', category: 'signs' }] },
  { ref: 'orders', rows: [{ '@label': 'atrium', name: 'Atrium' }] },
  { ref: 'lines', rows: [{ order_id: { '@ref': 'atrium' }, what: 'a' }, { order_id: { '@ref': 'atrium' }, what: 'b' }] },
]);

const CLASSES: Doc = {
  kind: 'app',
  manifestVersion: 1,
  key: 'classapp',
  name: 'Classes',
  version: '1.0.0',
  publisher: { id: 'adminium', name: 'Adminium' },
  license: 'MIT',
  description: { key: 'd', fallback: 'Classes.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: '0.4.10' },
  sampleData,
  requiredSchema: {
    prefixed: true,
    tables: [
      { ref: 'recordings', columns: [id, text('link'), { ref: 'remove_on', type: 'date', nullable: true }] },
      { ref: 'lessons', columns: [id, text('title'), fk('recording_id', 'recordings', true)] },
    ],
  },
  recordClasses: [{ key: 'recordings', label: { 'en-US': 'Recordings' }, tables: ['recordings'], keep: { n: 1, unit: 'days', from: ['remove_on'] }, then: 'delete' }],
  pages: [{ ref: 'class-lessons', template: 'page-crud', title: { key: 't', fallback: 'Lessons' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'lessons' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
};

/** Visits with a calendar entry, whose offer ends by the clock. */
const VISITS: Doc = {
  ...CLASSES,
  key: 'visitapp',
  recordClasses: undefined,
  requiredSchema: {
    prefixed: true,
    tables: [
      { ref: 'settings', columns: [id, text('name'), { ref: 'grid', type: 'int', default: 15 }] },
      { ref: 'team', columns: [id, text('first_name')] },
      { ref: 'services', columns: [id, text('name')] },
      { ref: 'team_services', columns: [id, fk('team_id', 'team'), fk('service_id', 'services')] },
      { ref: 'hours', columns: [id, { ref: 'weekday', type: 'enum', enum: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] }, text('opens'), text('closes')] },
      {
        ref: 'visits',
        columns: [id, fk('team_id', 'team', true), fk('service_id', 'services'), text('code', { nullable: true }), { ref: 'starts_at', type: 'timestamptz' }, { ref: 'minutes', type: 'int', default: 60 }, { ref: 'offer_until', type: 'timestamptz', nullable: true }, { ref: 'state', type: 'enum', enum: ['offered', 'booked', 'lapsed'], default: 'offered' }, { ref: 'revision', type: 'int', default: 0 }],
        booking: {
          start: 'starts_at',
          minutes: 'minutes',
          resource: 'team_id',
          kind: 'service_id',
          countWhere: { column: 'state', values: ['offered', 'booked'] },
          eligible: { table: 'team_services', resource: 'team_id', kind: 'service_id' },
          hours: { practice: { table: 'hours', weekday: 'weekday', opens: 'opens', closes: 'closes' } },
          grid: { table: 'settings', column: 'grid' },
          calendar: { revision: 'revision', title: ['service_id', 'name'], code: 'code', studio: { name: { table: 'settings', column: 'name' } }, notice: { 'en-US': 'Declining in your calendar does not cancel.', 'de-DE': 'Eine Absage im Kalender storniert nicht.' } },
        },
        states: { column: 'state', initial: 'offered', starts: ['booked'], moves: { offered: ['booked', 'lapsed'], booked: ['lapsed'], lapsed: [] }, timed: [{ from: 'offered', to: 'lapsed', at: { column: 'offer_until' } }] },
      },
    ],
  },
  pages: [{ ref: 'visits', template: 'page-crud', title: { key: 't', fallback: 'Visits' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'visits' } }],
};

describe.each(LEGS)('a sample row moved beside a save — %s', (dialect, available) => {
  let s: WholeServer | undefined;
  afterEach(async () => {
    await s?.close();
    s = undefined;
  });
  const bare = (ref: string) => s!.t(ref).split('.').pop()!;
  const rows = (ref: string) => s!.rows(`SELECT * FROM ${bare(ref)} ORDER BY id`);
  const start = async (manifest: Doc, sample: string) => {
    s = await wholeServer(dialect, manifest, { files: { [sampleData.file]: sample } });
    const added = await s.send('owner', 'POST', `/api/v1/apps/${String(manifest['key'])}/sample-data`);
    expect(added.statusCode, added.body).toBeLessThan(300);
    await s.jobs();
  };
  const plan = async (key: string) => {
    const body = (await s!.send('owner', 'POST', `/api/v1/apps/${key}/sample-data/remove-plan`)).json() as { kept: Doc[]; changed: { ref: string; title: string; columns: string[] }[]; total: number };
    return { kept: body.kept, changed: body.changed.map((row) => `${row.ref}:${row.title}:${row.columns.join(',')}`), total: body.total };
  };
  const remove = async (key: string) => (await s!.send('owner', 'POST', `/api/v1/apps/${key}/sample-data/remove`, { keepChanged: true })).json() as { removed: number; kept: number; stayed: Doc[] };

  it.runIf(available)('a show moved by hand stays; its tickets, whose times followed, go', async () => {
    const at = new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 11) + '18:00:00.000Z';
    const later = `${at.slice(0, 11)}20:00:00.000Z`;
    await start({ ...gigs(), sampleData }, bundle('gig', [
      { ref: 'shows', rows: [{ '@label': 'one', name: 'One', doors_at: at, price: 10 }, { name: 'Two', doors_at: at, price: 10 }] },
      { ref: 'tickets', rows: [{ show_id: { '@ref': 'one' }, places: 2 }, { show_id: { '@ref': 'one' }, places: 1 }] },
    ]));
    const [before] = await rows('tickets');
    const [show] = await rows('shows');
    expect(said(await s!.change('owner', 'shows', show!['id'], { doors_at: later }))).toBe('ok');
    expect(String((await rows('tickets'))[0]!['eve_at'])).not.toBe(String(before!['eve_at']));
    expect(await plan('gig')).toEqual({ kept: [], changed: ['shows:One:doors_at'], total: 4 });
    expect(await remove('gig')).toMatchObject({ removed: 3, kept: 1, stayed: [{ ref: 'shows', title: 'One', why: 'changed', columns: ['doors_at'] }] });
  }, 120_000);

  it.runIf(available)('an update that numbers, labels and links the rows already there leaves them the sample’s', async () => {
    await start(shop('0.1.0'), SHOP);
    const tarball = packageTarball({ 'manifest.json': JSON.stringify(shop('0.1.1')), 'staff/index.html': '<!doctype html><html><body></body></html>', [sampleData.file]: SHOP });
    const staged = await s!.app.inject({ method: 'POST', url: `/api/v1/apps/upload?expectedSha512=${encodeURIComponent(sha512Integrity(tarball))}`, headers: { cookie: s!.cookie['owner']!, 'content-type': 'application/octet-stream' }, payload: Buffer.from(tarball) });
    expect(staged.statusCode, staged.body).toBe(200);
    const updated = await s!.send('owner', 'POST', '/api/v1/apps/shop/update', {});
    expect(updated.statusCode, updated.body).toBe(200);
    expect((await rows('lines')).map((row) => [Number(row['position']), row['label']])).toEqual([[1, 'a/1'], [2, 'b/2']]);
    expect((await rows('products')).every((row) => row['category_id'] !== null)).toBe(true);
    expect(await plan('shop')).toEqual({ kept: [], changed: [], total: 5 });
    expect(await remove('shop')).toMatchObject({ removed: 5, kept: 0, stayed: [] });
  }, 120_000);

  it.runIf(available)('a link the nightly deletion emptied is nobody’s change', async () => {
    await start(CLASSES, bundle('classapp', [
      { ref: 'recordings', rows: [{ '@label': 'old', link: 'old', remove_on: '2020-01-01' }] },
      { ref: 'lessons', rows: [{ title: 'Past simple', recording_id: { '@ref': 'old' } }] },
    ]));
    await s!.scheduler.trigger(RETENTION_GC_SCHEDULE_NAME);
    await weekIsOver(s!.meta);
    await s!.scheduler.trigger(RETENTION_GC_SCHEDULE_NAME);
    expect(await rows('recordings')).toEqual([]);
    expect((await rows('lessons'))[0]!['recording_id']).toBeNull();
    expect(await plan('classapp')).toMatchObject({ kept: [], changed: [] });
    expect(await remove('classapp')).toMatchObject({ kept: 0 });
    expect(await rows('lessons')).toEqual([]);
  }, 120_000);

  it.runIf(available)('an offer the clock ended is the sample’s, with the number of its calendar entry', async () => {
    const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 11) + '10:00:00.000Z';
    await start(VISITS, bundle('visitapp', [
      { ref: 'team', rows: [{ '@label': 'ana', first_name: 'Ana' }] },
      { ref: 'services', rows: [{ '@label': 'cut', name: 'Cut' }] },
      { ref: 'visits', rows: [{ team_id: { '@ref': 'ana' }, service_id: { '@ref': 'cut' }, starts_at: inDays(9), offer_until: inDays(-1), state: 'offered' }, { team_id: { '@ref': 'ana' }, service_id: { '@ref': 'cut' }, starts_at: inDays(10), state: 'booked' }] },
    ]));
    const tick = await runTimedMoves({ meta: s!.meta, manager: s!.manager }, s!.connectionId);
    expect(tick.moved).toBe(1);
    expect((await rows('visits')).map((row) => [row['state'], Number(row['revision'])])).toEqual([['lapsed', 1], ['booked', 0]]);
    expect(await plan('visitapp')).toEqual({ kept: [], changed: [], total: 4 });
    expect(await remove('visitapp')).toMatchObject({ removed: 4, kept: 0, stayed: [] });
  }, 120_000);
});
