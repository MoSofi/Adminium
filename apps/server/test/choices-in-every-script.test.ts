// SPDX-License-Identifier: MIT
/**
 * CHOICES IN EVERY SCRIPT, IN A SHOP THAT HAS BEEN RUNNING.
 *
 * A save goes by the schema as it was last read. Up to 0.4.30 MySQL's checks
 * were read with garbled letters beyond English, and a choice with a bracket
 * ended its list on every engine, so the right choice was refused. After the
 * update the kept schema is read again by itself: each choice is taken, the
 * app's next version plans no change of the table, and nothing is asked.
 */
import { hashModel, parseDatabaseModel, type DatabaseModel } from '@adminium/engine';
import { snapshotsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { sha512Integrity } from '../src/add-ons/store.js';
import { readMisreadAgain } from '../src/connections/misread.js';
import { packageTarball } from './app-bundle-helpers.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.31' }));

const PLACES = ['Home', 'A café', 'Größe – “L” €', '大阪', 'مرحبا', '😀', 'Ã©', "Children's", 'back\\slash', '"dq"', 'Small (30 cm)', 'Size [L]', 'Last'];

const shop = (version: '0.1.0' | '0.1.1'): Record<string, unknown> => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'places',
  name: 'Places',
  version,
  publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
  license: 'MIT',
  description: { key: 'd', fallback: 'Places.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: '0.3.20', engines: ['postgres', 'mysql', 'sqlite'] },
  navGroups: [{ key: 'places', label: { 'en-US': 'Places' }, order: 1 }],
  requiredSchema: { prefixed: true, tables: [{ ref: 'orders', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'place', type: 'enum', enum: PLACES, default: 'A café' }] }] },
  pages: [{ ref: 'places-orders', template: 'page-crud', title: { key: 't', fallback: 'Orders' }, nav: { group: 'places', icon: 'list', order: 1 }, bindings: { rows: 'orders' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
});

/** The schema as an earlier version read and kept it. */
function asBefore(model: DatabaseModel): DatabaseModel {
  const garbled = (text: string): string => (model.dialect === 'mysql' ? Buffer.from(text, 'utf8').toString('latin1') : text);
  const cut = PLACES.findIndex((value) => value.includes(model.dialect === 'postgres' ? ']' : ')'));
  return {
    ...model,
    enums: model.enums.map((one) => (one.source === 'check' ? { ...one, values: one.values.slice(0, cut).map(garbled) } : one)),
    tables: model.tables.map((table) => ({ ...table, checks: table.checks.map((check) => ({ ...check, expression: garbled(check.expression) })) })),
  };
}

describe.each(LEGS)('choices in every script — %s', (dialect, available) => {
  let s: WholeServer;
  let right: DatabaseModel;
  const kept = async () => parseDatabaseModel((await snapshotsRepo(s.meta).latest(s.connectionId))!.schema);
  const readAgain = () => readMisreadAgain({ meta: s.meta, manager: s.manager, enqueue: (job) => s.app.jobs.enqueue(job) });

  beforeAll(async () => {
    if (!available) return;
    s = await wholeServer(dialect, shop('0.1.0'));
    right = await kept();
  }, 180_000);
  afterAll(async () => s?.close());

  it.runIf(available)('each is read as it was written, and taken', async () => {
    expect(right.enums.find((one) => one.id === `${s.t('orders')}.place`)?.values).toEqual(PLACES);
    for (const [at, place] of PLACES.entries()) expect([place, said(await s.make('owner', 'orders', { id: at + 1, place }))]).toEqual([place, 'ok']);
    expect((await s.rows('SELECT place FROM places_orders ORDER BY id')).map((row) => row['place'])).toEqual(PLACES);
  });

  it.runIf(available)('a schema kept from before is read again by itself', async () => {
    await snapshotsRepo(s.meta).create({ connectionId: s.connectionId, source: 'introspection', schema: asBefore(right), checksum: 'as-before' });
    const refused = dialect === 'mysql' ? 'A café' : 'Size [L]';
    expect(said(await s.make('owner', 'orders', { id: 50, place: refused }))).toBe('422 VALIDATION_FAILED');
    expect(await readAgain()).toEqual([s.connectionId]);
    await s.jobs();
    expect(hashModel(await kept())).toBe(hashModel(right));
    expect(said(await s.make('owner', 'orders', { id: 50, place: refused }))).toBe('ok');
  });

  it.runIf(available)('reading it once more writes nothing', async () => {
    const before = (await snapshotsRepo(s.meta).latest(s.connectionId))!.id;
    await readAgain();
    await s.jobs();
    expect((await snapshotsRepo(s.meta).latest(s.connectionId))!.id).toBe(before);
  });

  it.runIf(available)('the next version of the app plans no change of the table', async () => {
    const tarball = packageTarball({ 'manifest.json': JSON.stringify(shop('0.1.1')), 'staff/index.html': '<!doctype html><html><body></body></html>' });
    const staged = await s.app.inject({ method: 'POST', url: `/api/v1/apps/upload?expectedSha512=${encodeURIComponent(sha512Integrity(tarball))}`, headers: { cookie: s.cookie['owner']!, 'content-type': 'application/octet-stream' }, payload: Buffer.from(tarball) });
    expect(staged.statusCode, staged.body).toBe(200);
    const plan = await s.send('owner', 'POST', '/api/v1/apps/plan', { key: 'places', version: '0.1.1', connectionId: s.connectionId });
    expect(plan.statusCode, plan.body).toBe(200);
    expect((plan.json() as { plan: { tables: { ref: string; edits?: unknown[] }[] } }).plan.tables.flatMap((table) => table.edits ?? [])).toEqual([]);
    const updated = await s.send('owner', 'POST', '/api/v1/apps/places/update', {});
    expect(updated.statusCode, updated.body).toBe(200);
    expect(hashModel(await kept())).toBe(hashModel(right));
  });
});
