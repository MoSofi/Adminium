// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE APPS' PARSER READS EVERY FIELD THE STAFF CONFIG SERVES.
 *
 * Each app reads its staff side's `surface-config.json` through the app kit's
 * `parseStaffConfig`, which is tolerant by design: a field it does not know
 * parses to nothing and throws nothing. So a field renamed or added here would
 * pass every app's suite and quietly read as absent. This feeds the real reply
 * of a wired boot (an install on a bound connection with a zone and money, an
 * add-on with its tables, a table another app shares, a kit build, maps, a
 * signed-in person) to that parser and
 * holds two things:
 *
 *  - every top-level key served is one the parser reads or one it names as
 *    passed through to the app (the words people changed, the languages);
 *  - every key served with a value parses to a value, so a reshaped field
 *    cannot read as absent either.
 *
 * `kit` in the reply is Adminium's screen parts; the parser lives in the
 * `@adminium/app-kit` package.
 */
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { PARSED_KEYS, PASSED_THROUGH_KEYS, parseStaffConfig } from '@adminium/app-kit/staff';
import { applyClassification, parseDatabaseModel } from '@adminium/engine';
import { appTablesRepo, connectionsRepo, manifestsRepo, snapshotsRepo } from '@adminium/meta';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { discoverSurfaces, type HostedSurface } from '../src/cli/surfaces-root.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { buildAuthApp, login, type AuthTestApp } from './auth-helpers.js';
import { makeEnv } from './helpers.js';

const IDENTITY = { encrypt: (v: string) => v, decrypt: (v: string) => v };
const ENTRY = 'kit-BHhBq5nz.js';
const SHEET = 'root-DF31DXoR.css';
const table = (name: string) => ({
  schema: 'public',
  name,
  primaryKey: ['id'],
  columns: [{ name: 'id', logicalType: 'integer', nullable: false, isPrimaryKey: true, default: { kind: 'autoincrement' } }],
});

/**
 * What this boot serves with a value, and the parser must read as one. Not
 * here: `access` and `payments`, which need the composed server's permission
 * check and payments state (this builds the bare one), and the fields served
 * only once something exists to name (parts, changed words, a language made
 * here, a kiosk key).
 */
const WIRED = [
  'connectionId',
  'installId',
  'slug',
  'tables',
  'settings',
  'timezone',
  'serverTimezone',
  'now',
  'user',
  'csrfToken',
  'addOns',
  'sharedTables',
  'locale',
  'dir',
  'theme',
  'kit',
  'maps',
] as const;

let dist: string;
let surfacesDir: string;
let surfaces: HostedSurface[];
let t: AuthTestApp | undefined;

beforeAll(async () => {
  dist = await mkdtemp(join(tmpdir(), 'adminium-parser-dash-'));
  await writeFile(join(dist, 'index.html'), '<!doctype html><body data-app="dashboard"></body>', 'utf8');
  await mkdir(join(dist, 'assets', 'kit'), { recursive: true });
  await writeFile(join(dist, 'assets', 'kit', 'kit.json'), JSON.stringify({ contract: 1, entry: ENTRY, styles: [SHEET] }), 'utf8');
  await writeFile(join(dist, 'assets', 'kit', ENTRY), 'export const contract = 1; export async function mount() {}', 'utf8');
  await writeFile(join(dist, 'assets', 'kit', SHEET), '.adm-kit{color:red}', 'utf8');
  surfacesDir = await mkdtemp(join(tmpdir(), 'adminium-parser-surfaces-'));
  for (const side of ['staff', 'customer']) {
    await mkdir(join(surfacesDir, 'shop', side), { recursive: true });
    await writeFile(join(surfacesDir, 'shop', side, 'index.html'), `<body data-app="shop-${side}"></body>`, 'utf8');
  }
  surfaces = discoverSurfaces(surfacesDir);
});
afterAll(async () => {
  await rm(dist, { recursive: true, force: true });
  await rm(surfacesDir, { recursive: true, force: true });
});
afterEach(async () => {
  await t?.destroy();
  t = undefined;
});

/** The shop installed on a connection with a zone and money, a setting of its own, an add-on attached with its tables, and a table shared with another app. */
async function seed(fixture: AuthTestApp): Promise<void> {
  const crypto = dsnCryptoFromSecret(makeEnv().ADMINIUM_SECRET);
  const connections = connectionsRepo(fixture.meta, crypto);
  const conn = await connections.create({ name: 'src', engine: 'postgres', introspectDsn: 'postgres://ro:s@db/prod', dataDsn: 'postgres://rw:s@db/prod', timezone: 'Europe/Lisbon' });
  await connections.update(conn.id, { currency: 'EUR' });
  const repo = manifestsRepo(fixture.meta, IDENTITY);
  await repo.install({
    manifestKey: 'shop',
    version: '1.0.0',
    kind: 'app',
    source: 'file',
    connectionId: conn.id,
    document: { name: 'Shop', settings: [{ key: 'business_type', type: 'string', default: 'retail' }] },
  });
  const addOn = await repo.install({
    manifestKey: 'cards-kit',
    version: '1.0.0',
    kind: 'add-on',
    source: 'marketplace',
    connectionId: conn.id,
    document: { name: 'Cards kit', settings: [{ key: 'label', type: 'string', default: 'Gift card' }], addOn: { publicSettings: ['label'] }, requiredSchema: { prefixed: true, tables: [{ ref: 'cards' }] } },
    attachTo: ['shop'],
  });
  const records = appTablesRepo(fixture.meta);
  await records.record({ appKey: 'shop', manifestId: null, connectionId: conn.id, ref: 'products', tableName: 'shop_products', owned: true, state: 'created', prefix: 'shop_' });
  // Another app on the same database reads the shop's products too.
  await records.record({ appKey: 'till', manifestId: null, connectionId: conn.id, ref: 'menu', tableName: 'shop_products', owned: false, state: 'shared', prefix: 'till_' });
  await records.record({ appKey: 'cards-kit', manifestId: addOn.row.id, connectionId: conn.id, ref: 'cards', tableName: 'cards_kit_cards', owned: true, state: 'created', prefix: 'cards_kit_' });
  const model = applyClassification(
    parseDatabaseModel({ dialect: 'postgres', name: 'shop', defaultSchema: 'public', schemas: ['public'], tables: ['shop_products', 'cards_kit_cards'].map(table), relations: [] }),
  );
  await snapshotsRepo(fixture.meta).create({ connectionId: conn.id, source: 'introspection', schema: model, checksum: 'c1' } as never);
  fixture.app.surfaceSettings?.invalidate();
}

describe('the staff config, read by the apps’ parser', () => {
  it('serves no top-level key the parser neither reads nor passes through', async () => {
    t = await buildAuthApp({ staticRoot: dist, surfaces });
    await seed(t);
    const { cookie } = await login(t.app);
    const res = await t.app.inject({ method: 'GET', url: '/apps/shop/staff/surface-config.json', headers: { cookie: cookie! } });
    expect(res.statusCode, res.body).toBe(200);
    const doc = res.json() as Record<string, unknown>;

    const known = new Set<string>([...PARSED_KEYS, ...PASSED_THROUGH_KEYS]);
    expect(Object.keys(doc).filter((key) => !known.has(key))).toEqual([]);

    // A fully wired boot serves each of these with a value.
    for (const key of WIRED) expect(doc[key] ?? null, key).not.toBeNull();

    const parsed = parseStaffConfig(doc) as Record<string, unknown> | null;
    expect(parsed).not.toBeNull();
    for (const key of PARSED_KEYS) {
      const served = doc[key];
      if (served === undefined || served === null) continue;
      const read = parsed![key];
      expect(read ?? null, `${key} was served but parsed to nothing`).not.toBeNull();
      // A served map with entries keeps some: a reshaped value would come back empty.
      if (typeof served === 'object' && Object.keys(served).length > 0) {
        expect(Object.keys(read as object).length, `${key} was served with entries but parsed empty`).toBeGreaterThan(0);
      }
    }
    expect(parsed).toMatchObject({
      tables: { products: 'shop_products' },
      sharedTables: { products: ['till'] },
      settings: { business_type: 'retail' },
      timezone: 'Europe/Lisbon',
      currency: 'EUR',
      addOns: { 'cards-kit': { tables: { cards: 'cards_kit_cards' }, settings: { label: 'Gift card' } } },
      kit: { contract: 1, entry: `/assets/kit/${ENTRY}`, styles: [`/assets/kit/${SHEET}`] },
      slug: '',
    });
  });
});
