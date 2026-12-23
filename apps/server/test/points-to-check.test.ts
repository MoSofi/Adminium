// SPDX-License-Identifier: MIT
/**
 * POINTS TO CHECK, on SQLite, Postgres and MySQL app databases, each asked as
 * the person it is about and not as an admin.
 *
 *  - a studio's owner reads and marks their own install's points; not the
 *    other install's, and not an add-on's; an employee, a stranger and an API
 *    key read none; every refusal reads the same;
 *  - the business's country picks the points that count: the app's own
 *    setting, else the server's for the bare install alone, else every one;
 *  - a link is given only to what the reader may open;
 *  - a mark belongs to the wording it was made on: an update that raises the
 *    rev opens the point and says who checked it before, one that does not
 *    leaves it checked, and going back finds the old mark;
 *  - the name and the note stay out of the audit log;
 *  - a package whose point names a word it does not have is refused.
 */
import { join } from 'node:path';

import { manifestsRepo, paymentSettingsRepo, permissionsRepo, pointMarksRepo, rolesRepo, userPrefsRepo, usersRepo, type User } from '@adminium/meta';
import BetterSqlite3 from 'better-sqlite3';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { runIntrospection } from '../src/connections/introspect.js';
import { grantKeyOf, installRoleSlug } from '../src/installs/resolve.js';
import { PAY_PAGE_SETTINGS_DOC } from '../src/privacy/business.js';
import { pointRoutes } from '../src/routes/points/index.js';
import { addOnHarness, addOnManifest, appManifest, ENGINES, type Harness } from './app-add-ons.helpers.js';

// The release that reads the block: the app's own floor.
vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: '0.4.14' }));

type Doc = Record<string, unknown>;
type Point = { key: string; rev: number; concerns: boolean; title: string; does: string; where: Doc[]; checked: Doc | null; earlier: Doc | null; countries: string[] | null };
type View = { installId: string; address: string; kind: string; version: string; repository: string | null; country: Doc; countrySetting: Doc | null; points: Point[] };

const FLOOR = '0.4.14';
const english = (title: string, over: Doc = {}): Doc => ({ title: { 'en-US': title }, does: { 'en-US': `${title}: does` }, why: { 'en-US': 'why' }, choice: { 'en-US': 'choice' }, ...over });
const german = { title: { 'en-US': 'Starting early', 'de-DE': 'Früher beginnen' }, does: { 'en-US': 'It asks.', 'de-DE': 'Sie fragt.' }, why: { 'en-US': 'why', 'de-DE': 'warum' }, choice: { 'en-US': 'choice', 'de-DE': 'Wahl' } };

const WORDS = {
  'translations/index.json': JSON.stringify({ format: 'adminium-translations/1', english: 'en-US', languages: ['en-US', 'de-DE'], parts: ['customer'], plural: 'pipe' }),
  'translations/customer/en-US.json': JSON.stringify({ 'early.ask': 'May we start early?' }),
  'translations/customer/de-DE.json': JSON.stringify({ 'early.ask': 'Dürfen wir früher beginnen?' }),
};

function studio(version: string, earlyRev: number, over: Doc = {}): Doc {
  const text = (ref: string) => ({ ref, type: 'text', maxLength: 120, nullable: true });
  return appManifest('studio', {
    name: 'Studio',
    version,
    compatibility: { minAdminiumVersion: FLOOR },
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'settings', label: 'Studio settings', columns: [{ ref: 'id', type: 'int', role: 'pk' }, text('name'), { ...text('country'), label: { 'en-US': 'Country', 'de-DE': 'Land' } }] },
        { ref: 'members', columns: [{ ref: 'id', type: 'int', role: 'pk' }, text('email')] },
      ],
    },
    pages: [
      { ref: 'studio-settings', template: 'page-crud', title: { key: 't', fallback: 'Settings' }, nav: { group: 'manifest:studio', icon: 'settings', order: 1 }, bindings: { main: 'settings' } },
      { ref: 'studio-members', template: 'page-crud', title: { key: 'm', fallback: 'Members' }, nav: { group: 'manifest:studio', icon: 'list', order: 2 }, bindings: { main: 'members' } },
    ],
    legal: { kinds: ['terms'] },
    emailTemplates: [
      {
        key: 'studio-welcome',
        name: 'Welcome',
        locales: { 'en-US': { subject: 'Welcome', blocks: [{ block: 'email.text', data: { text: 'Hello.' } }] }, 'de-DE': { subject: 'Willkommen', blocks: [{ block: 'email.text', data: { text: 'Hallo.' } }] } },
      },
    ],
    automations: [
      {
        key: 'welcome',
        name: 'Welcome',
        enabled: true,
        trigger: { kind: 'record', event: 'created', table: 'members' },
        graph: {
          version: 1,
          nodes: [
            { id: 't', kind: 'trigger', title: 'A member' },
            { id: 'm', kind: 'action', title: 'Say welcome', action: { kind: 'email', templateKey: 'studio-welcome', to: { kind: 'field', column: 'email' }, class: 'service' } },
          ],
        },
      },
    ],
    roles: [
      { key: 'owner', name: 'Owner', permissions: ['app:@:staff', 'table:@settings:read', 'page:@studio-settings:view', 'legal:@:edit'] },
      { key: 'desk', name: 'Front desk', permissions: ['app:@:staff', 'table:@members:read'] },
    ],
    points: {
      repository: 'https://github.com/adminiumjs/studio',
      country: { table: 'settings', column: 'country' },
      list: [
        { key: 'early-start', rev: earlyRev, ask: 'lawyer', countries: ['DE'], where: ['words:customer:early.ask', 'email:studio-welcome', 'legal:terms', 'setting:settings.country'], ...german },
        { key: 'invoices', rev: 1, ask: 'tax', countries: ['EU'], ...english('Invoices') },
        { key: 'health', rev: 1, ask: 'lawyer', ...english('Health answers') },
        { key: 'sales-tax', rev: 1, ask: 'tax', countries: ['US'], ...english('Sales tax') },
      ],
    },
    ...over,
  });
}

describe.each(ENGINES)('points to check [%s]', (dialect, available) => {
  let h: Harness;
  let a: string;
  let b: string;
  let addOn: string;
  let owner: User;
  let partner: User;
  let desk: User;
  let privacy: User;

  const person = async (name: string, slug: string): Promise<User> => {
    const made = await usersRepo(h.meta).create({ email: `${name}@studio.example`, name });
    await rolesRepo(h.meta).assignToUser(made.id, (await rolesRepo(h.meta).findBySlug(slug))!.id);
    return made;
  };
  const read = async (as: User): Promise<View[]> => {
    const res = await h.inject({ method: 'GET', url: '/points', as });
    expect(res.statusCode, res.body).toBe(200);
    return res.json().data.installs as View[];
  };
  const pointOf = async (as: User, key: string): Promise<Point> => (await read(as)).flatMap((one) => one.points).find((one) => one.key === key)!;
  const mark = (as: User | null, install: string, point: string, body: Doc = {}, headers: Record<string, string> = {}) =>
    h.inject({ method: 'PUT', url: `/points/installs/${install}/${point}`, payload: { rev: 1, checkedBy: 'Dr. A. Lawyer', checkedOn: '2026-12-01', ...body }, as, headers });
  const openOf = async (as: User): Promise<[string, number][]> => {
    const res = await h.inject({ method: 'GET', url: '/points/open', as });
    expect(res.statusCode, res.body).toBe(200);
    return (res.json().data.installs as { address: string; open: number }[]).map((one) => [one.address, one.open]);
  };
  const country = (code: string | null) => h.rows(`UPDATE studio_settings SET country = ${code === null ? 'NULL' : `'${code}'`}`);
  const update = async (to: string) => {
    const res = await h.inject({ method: 'POST', url: '/apps/studio/update', payload: { to }, headers: { 'x-adminium-install': a } });
    expect(res.statusCode, res.body).toBe(200);
  };

  beforeAll(async () => {
    if (!available) return;
    h = await addOnHarness(dialect, {
      unbuiltWords: {},
      routes: ({ meta, manager }) => [
        async (app) => {
          // An API key in place of the person: what the server's own auth leaves on a request that carries one.
          app.addHook('onRequest', async (request) => {
            if (request.headers['x-test-api-key'] !== undefined) (request as { apiKeyPrincipal?: unknown }).apiKeyPrincipal = { keyId: 'key_1' };
          });
          await app.register(pointRoutes({ meta, dataFor: async (connectionId) => (await manager.data(connectionId)).db }));
        },
      ],
    });
    await h.stageApp(studio('1.0.0', 1), WORDS);
    const first = await h.install('studio', '1.0.0');
    expect(first.statusCode, first.body).toBe(200);
    // The partner's studio, on a database of its own.
    new BetterSqlite3(join(h.dataDir, 'partner.db')).close();
    const dsn = `sqlite:${join(h.dataDir, 'partner.db')}`;
    const other = await h.manager.connections.create({ name: 'Partner', engine: 'sqlite', introspectDsn: dsn, dataDsn: dsn });
    await runIntrospection({ manager: h.manager, meta: h.meta, connectionId: other.id });
    const second = await h.install('studio', '1.0.0', { connectionId: other.id });
    expect(second.statusCode, second.body).toBe(200);
    await h.stageAddOn(addOnManifest('letters', { compatibility: { minAdminiumVersion: FLOOR, requires: [] }, points: { list: [{ key: 'paper', rev: 1, ask: 'lawyer', ...english('Letters on paper') }] } }));
    const third = await h.inject({ method: 'POST', url: '/add-ons', payload: { key: 'letters', version: '1.0.0', attachTo: [] } });
    expect(third.statusCode, third.body).toBeLessThan(300);

    const installs = await manifestsRepo(h.meta, { encrypt: (v) => v, decrypt: (v) => v }).list();
    const studios = installs.filter((one) => one.row.manifestKey === 'studio').sort((x, y) => x.row.instanceSlug.localeCompare(y.row.instanceSlug));
    a = studios[0]!.row.id;
    b = studios[1]!.row.id;
    addOn = installs.find((one) => one.row.manifestKey === 'letters')!.row.id;
    owner = await person('olga', 'studio-owner');
    desk = await person('dana', 'studio-desk');
    partner = await person('bert', installRoleSlug('studio', 'owner', studios[1]!.row.instanceSlug));
    expect(grantKeyOf(studios[1]!.row)).toMatch(/^studio~/);
    const officer = await rolesRepo(h.meta).create({ slug: 'officer', name: 'Officer' });
    await permissionsRepo(h.meta).grant(officer.id, 'system', 'privacy.manage', { allowed: true });
    privacy = await person('petra', 'officer');
    await h.rows(`INSERT INTO studio_settings (id, name, country) VALUES (1, 'Studio Ost', NULL)`);
  }, 300_000);
  afterAll(async () => {
    if (available) await h?.close();
  });

  it.skipIf(!available)('shows each person the installs they look after, and nobody else’s', async () => {
    expect((await read(owner)).map((one) => one.installId)).toEqual([a]);
    expect((await read(partner)).map((one) => one.installId)).toEqual([b]);
    expect((await read(privacy)).map((one) => [one.installId, one.kind])).toEqual([[a, 'app'], [b, 'app'], [addOn, 'add-on']]);
    expect(await read(desk)).toEqual([]);
    expect(await openOf(desk)).toEqual([]);
    for (const url of ['/points', '/points/open']) {
      expect((await h.inject({ method: 'GET', url, as: null })).statusCode).toBe(401);
      expect((await h.inject({ method: 'GET', url, as: h.owner, headers: { 'x-test-api-key': '1' } })).statusCode).toBe(403);
    }
  });

  it.skipIf(!available)('refuses a mark on another install, an add-on or nothing at all, all with the same words', async () => {
    const refused = [await mark(owner, b, 'health'), await mark(partner, a, 'health'), await mark(owner, addOn, 'paper'), await mark(desk, a, 'health'), await mark(owner, 'inst_none', 'health')];
    for (const res of refused) expect(res.statusCode).toBe(403);
    expect(new Set(refused.map((res) => res.body)).size).toBe(1);
    expect((await mark(h.owner, a, 'health', {}, { 'x-test-api-key': '1' })).statusCode).toBe(403);
    expect((await mark(null, a, 'health')).statusCode).toBe(401);
    expect((await h.inject({ method: 'DELETE', url: `/points/installs/${a}/health?rev=1`, as: partner })).statusCode).toBe(403);
    expect(await pointMarksRepo(h.meta).ofInstalls([a, b, addOn])).toEqual([]);
  });

  it.skipIf(!available)('counts by the country of the business: its own setting, the server’s for the bare install, else every point', async () => {
    const [none] = await read(owner);
    expect(none!.country).toEqual({ code: null, source: null });
    expect(none!.points.map((one) => one.concerns)).toEqual([true, true, true, true]);
    expect(await openOf(owner)).toEqual([['studio', 4]]);
    await paymentSettingsRepo(h.meta).set(PAY_PAGE_SETTINGS_DOC, z.object({ shopName: z.string(), shopCountry: z.string() }), { shopName: 'Studio Ost', shopCountry: 'AT' });
    const [austria] = await read(owner);
    expect(austria!.country).toEqual({ code: 'AT', source: 'server' });
    expect(austria!.points.filter((one) => one.concerns).map((one) => one.key)).toEqual(['invoices', 'health']);
    // The later install is another business: it never borrows the server's country.
    expect((await read(partner))[0]!.country.source).not.toBe('server');
    await country('de');
    const [germany] = await read(owner);
    expect(germany!.country).toEqual({ code: 'DE', source: 'app' });
    expect(germany!.points.filter((one) => one.concerns).map((one) => one.key)).toEqual(['early-start', 'invoices', 'health']);
    // The point of another country is still there to read.
    expect(germany!.points.map((one) => one.key)).toContain('sales-tax');
    expect(await openOf(owner)).toEqual([['studio', 3]]);
  });

  it.skipIf(!available)('is written in the reader’s language, and links only to what they may open', async () => {
    const mine = await pointOf(owner, 'early-start');
    expect(mine).toMatchObject({ title: 'Starting early', does: 'It asks.', countries: ['DE'] });
    expect(mine.where).toEqual([
      { kind: 'words', scope: 'app:studio', tag: 'en-US', part: 'customer', key: 'early.ask', mayOpen: false },
      { kind: 'email', name: expect.stringContaining('Welcome'), id: null },
      { kind: 'legal', text: 'terms' },
      { kind: 'setting', name: 'Studio settings › Country', page: 'studio-settings' },
    ]);
    // Without the pages' grant the setting is named, not linked.
    const officer = await pointOf(privacy, 'early-start');
    expect(officer.where[3]).toEqual({ kind: 'setting', name: 'Studio settings › Country', page: null });
    await userPrefsRepo(h.meta).set(h.owner.id, { locale: 'de_DE' });
    const admin = await pointOf(h.owner, 'early-start');
    expect(admin).toMatchObject({ title: 'Früher beginnen', does: 'Sie fragt.' });
    expect(admin.where[0]).toMatchObject({ tag: 'de-DE', mayOpen: true });
    expect(admin.where[1]!['id']).toEqual(expect.any(String));
    expect(admin.where[3]!['name']).toBe('Studio settings › Land');
    // A point with no German is read in English, never empty.
    expect((await pointOf(h.owner, 'health')).title).toBe('Health answers');
  });

  it.skipIf(!available)('marks a point with a name, a day and a note, and opens it again', async () => {
    const res = await mark(owner, a, 'health', { note: '  Asked by phone.  ' });
    expect(res.statusCode, res.body).toBe(200);
    expect(await openOf(owner)).toEqual([['studio', 2]]);
    expect((await pointOf(owner, 'health')).checked).toMatchObject({ rev: 1, by: 'Dr. A. Lawyer', on: '2026-12-01', note: 'Asked by phone.', markedByName: 'olga' });
    // One install's mark is its own.
    expect((await pointOf(partner, 'health')).checked).toBeNull();
    // Marked again, the newer words stand; a mark without a name, on no day or in the future is refused.
    expect((await mark(owner, a, 'health', { checkedBy: 'B. Lawyer' })).statusCode).toBe(200);
    expect((await pointOf(owner, 'health')).checked).toMatchObject({ by: 'B. Lawyer', note: null });
    for (const bad of [{ checkedBy: '   ' }, { checkedOn: '2026-02-30' }, { checkedOn: 'today' }, { checkedOn: '2999-01-01' }, { rev: 0 }]) {
      const refused = await mark(owner, a, 'health', bad);
      expect(refused.statusCode, `${JSON.stringify(bad)} ${refused.body}`).not.toBe(200);
    }
    const log = await h.meta.db.selectFrom('adminium_audit_log').select(['action', 'changes']).where('action', 'like', 'points.%').execute();
    expect(log.map((row) => row.action)).toEqual(['points.mark', 'points.mark']);
    expect(JSON.stringify(log)).not.toMatch(/Lawyer|phone/);
    expect((await h.inject({ method: 'DELETE', url: `/points/installs/${a}/health?rev=1`, as: owner })).statusCode).toBe(200);
    expect((await pointOf(owner, 'health')).checked).toBeNull();
    expect(await openOf(owner)).toEqual([['studio', 3]]);
  });

  it.skipIf(!available)('lets the privacy manager mark an add-on’s point', async () => {
    expect((await mark(privacy, addOn, 'paper')).statusCode).toBe(200);
    expect(await openOf(privacy)).toContainEqual(['letters', 0]);
  });

  it.skipIf(!available)('opens a point again when an update changes it, and finds the mark again on the way back', async () => {
    expect((await mark(owner, a, 'early-start')).statusCode).toBe(200);
    expect((await mark(owner, a, 'invoices')).statusCode).toBe(200);
    await h.stageApp(studio('1.1.0', 2), WORDS);
    await update('1.1.0');
    const changed = await pointOf(owner, 'early-start');
    expect(changed).toMatchObject({ rev: 2, checked: null, earlier: { rev: 1, by: 'Dr. A. Lawyer', on: '2026-12-01' } });
    // The point nobody touched stays checked.
    expect((await pointOf(owner, 'invoices')).checked).not.toBeNull();
    // A page left open from before the update marks nothing.
    const stale = await mark(owner, a, 'early-start', { rev: 1 });
    expect(stale.statusCode).toBe(409);
    expect(stale.json().error.code).toBe('POINT_CHANGED');
    // Back to the wording that was checked: its mark counts again.
    await h.stageApp(studio('1.2.0', 1), WORDS);
    await update('1.2.0');
    expect(await pointOf(owner, 'early-start')).toMatchObject({ rev: 1, checked: { rev: 1 }, earlier: null });
  });

  it.skipIf(!available)('keeps the marks while the app takes the block away', async () => {
    const without = studio('1.3.0', 1);
    delete without['points'];
    await h.stageApp(without, WORDS);
    await update('1.3.0');
    expect(await read(owner)).toEqual([]);
    expect((await mark(owner, a, 'health')).statusCode).toBe(403);
    await h.stageApp(studio('1.4.0', 1), WORDS);
    await update('1.4.0');
    expect((await pointOf(owner, 'early-start')).checked).not.toBeNull();
  });

  it.skipIf(!available)('refuses a package whose point names a word it does not have, an app’s and an add-on’s', async () => {
    const wrong = studio('2.0.0', 1);
    ((wrong['points'] as { list: Doc[] }).list[1] as Doc)['where'] = ['words:customer:early.answer'];
    const plan = async (files: Record<string, string>, version: string) => {
      await h.stageApp({ ...wrong, version }, files);
      return h.inject({ method: 'POST', url: '/apps/plan', payload: { key: 'studio', version, connectionId: h.connectionId } });
    };
    const missing = await plan(WORDS, '2.0.0');
    expect(missing.statusCode, missing.body).toBe(422);
    expect(missing.body).toContain('translations/customer/en-US.json has no \\"early.answer\\"');
    expect(missing.body).toContain('points.list.1.where.0');
    const none = await plan({}, '2.0.1');
    expect(none.statusCode).toBe(422);
    expect(none.body).toContain('the package has no translations/index.json');
    await h.stageAddOn(addOnManifest('notes', { compatibility: { minAdminiumVersion: FLOOR, requires: [] }, points: { list: [{ key: 'paper', rev: 1, ask: 'lawyer', where: ['words:staff:notes.none'], ...english('Notes') }] } }));
    const addOnRefused = await h.inject({ method: 'POST', url: '/add-ons', payload: { key: 'notes', version: '1.0.0', attachTo: [] } });
    expect(addOnRefused.statusCode).toBe(422);
    expect(addOnRefused.body).toContain('POINT_PLACE_MISSING');
  });
});
