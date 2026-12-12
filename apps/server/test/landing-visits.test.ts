// SPDX-License-Identifier: AGPL-3.0-only
/**
 * VISITS AS A FUNNEL'S STEPS (`/landing/:addOn/visits`, `…/visits/steps`), on
 * every source engine this run can reach, with a landing pages add-on that
 * asks for 0.3.98 and one that asks for less, an app with a site and a
 * counted entry, and the ledger's days and click breakdowns:
 *
 *  - an add-on with an older floor, and a person who may not read funnels, are
 *    answered nothing;
 *  - the steps: the app's site with its pages and counted names, the counted
 *    entry with its most seen rows by name, the add-on's own live pages'
 *    counted names; each only for who may see it, and whether it counts now;
 *  - the counts: per day, a page of the site, any row or one row of the entry,
 *    a click on the site or on the add-on's own pages, summed over every door;
 *    refused to who may not see what they are of; still answered, said not
 *    counted, when Tracking stops counting.
 */
import { manifestsRepo, permissionsRepo, rolesRepo, settingsRepo, snapshotsRepo, trackingWith, usersRepo, viewDaysRepo, viewFacetsRepo, type User } from '@adminium/meta';
import type { SiteDocument } from '@adminium/site';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { landingAddOn } from '../../../packages/manifest/test/landing-fixture.js';
import { keepAddOnInstalls } from '../src/apps/table-ref.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { createLandingCatalog } from '../src/landing/catalog.js';
import { createPublicViews } from '../src/public-api/runtime.js';
import { matrixRowsFromGrants } from '../src/rbac/permissions.js';
import { landingVisitsRoutes, readsVisitSteps } from '../src/routes/landing/visits.js';
import { useSites } from '../src/sites/document.js';
import { addOnHarness, type Harness } from './app-add-ons.helpers.js';
import { TEST_SECRET } from './helpers.js';
import { LEGS } from './invoicing-install.helpers.js';

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- a reply read freely

const NOW = Date.parse('2026-12-10T12:00:00Z');
const RANGE = 'from=2026-12-01&to=2026-12-31';

/** A live landing page in the site format, with a counted button and a counted link. */
const LANDING = {
  v: 2,
  rev: 0,
  defaultLanguage: 'en-US',
  languages: ['en-US'],
  pages: [
    {
      id: 'page',
      title: 'page.title',
      description: 'page.description',
      sections: [
        {
          id: 'hero',
          kind: 'section',
          children: [
            { id: 'hero-1', kind: 'text', as: 'heading', level: 1, text: 'b.heading' },
            { id: 'cta', kind: 'button', label: 'b.cta', link: { kind: 'url', href: 'https://www.meridian.example/book' }, measure: 'Book a visit' },
            { id: 'map', kind: 'link', label: 'b.map', link: { kind: 'url', href: 'https://maps.example.com/showroom' }, measure: 'Our map' },
            { id: 'plain', kind: 'button', label: 'b.plain', link: { kind: 'url', href: 'https://www.meridian.example/' } },
          ],
        },
      ],
    },
  ],
  words: { 'en-US': { 'page.title': 'Open day', 'page.description': 'Come and see.', 'b.heading': 'Open day', 'b.cta': 'Book a visit', 'b.map': 'Our map', 'b.plain': 'Home' } },
};

/** The bakery's published site: two pages and one counted button. */
const SITE = {
  v: 2,
  rev: 3,
  name: 'site.name',
  defaultLanguage: 'en-US',
  languages: ['en-US'],
  pages: [
    { id: 'home', address: '/', title: 'home.title', description: 'home.description', sections: [{ id: 's1', kind: 'section', children: [{ id: 'order', kind: 'button', label: 'b.order', link: { kind: 'url', href: 'https://bakery.example/order' }, measure: 'Order now' }] }] },
    { id: 'menu', address: '/menu', title: 'menu.title', description: 'menu.description', sections: [] },
  ],
  words: { 'en-US': { 'site.name': 'Forno bakery', 'home.title': 'Welcome', 'home.description': '', 'menu.title': 'Our bread', 'menu.description': '', 'b.order': 'Order now' } },
} as unknown as SiteDocument;

describe.each(LEGS)('visits as a funnel\'s steps — %s', (dialect, available) => {
  let h: Harness;
  const tableIds: Record<string, string> = {};
  const people: Record<string, User> = {};
  let ownInstall = '';
  let bakery = '';

  const get = (who: string | null, url: string) => h.inject({ method: 'GET', url, ...(who === null ? {} : { as: people[who]! }) });
  const reason = (res: { body: string }): unknown => (JSON.parse(res.body) as Doc).error?.details?.reason;

  async function person(key: string, grants: string[]): Promise<void> {
    const user = await usersRepo(h.meta).create({ email: `${key}@meridian.example`, name: key });
    const role = await rolesRepo(h.meta).create({ slug: `lv-${key}`, name: `Visits ${key}` });
    for (const one of matrixRowsFromGrants(grants).rows) await permissionsRepo(h.meta).grant(role.id, one.resourceKind, one.resourceRef, one.actions as never);
    await rolesRepo(h.meta).assignToUser(user.id, role.id);
    people[key] = user;
  }

  beforeAll(async () => {
    if (!available) return;
    useSites(true);
    h = await addOnHarness(dialect, {
      unbuiltWords: {},
      routes: ({ meta, manager }) => {
        const installs = keepAddOnInstalls(meta, async (connectionId) => ((await snapshotsRepo(meta).latest(connectionId))?.schema as { tables: { id: string; name: string }[] } | undefined) ?? null);
        const catalog = createLandingCatalog({ meta, installs: () => installs.fresh(), data: (id) => manager.data(id), vouched: () => true });
        return [
          landingVisitsRoutes({
            meta,
            installs: () => installs.fresh(),
            catalog,
            siteApps: () => ['bakery', 'bakery', 'nosite'],
            names: { siteOf: async (key) => (key === 'bakery' ? SITE : null), data: (id) => manager.data(id) },
            now: () => NOW,
          }),
        ];
      },
    });
    // The add-on that reads visits, and one that asks for an older engine.
    await h.stageAddOn({ ...landingAddOn(), compatibility: { minAdminiumVersion: '0.3.98' }, addOn: { ...(landingAddOn()['addOn'] as Doc), landing: { pages: 'pages', funnels: 'funnels', format: 2 } } }, { bundled: true });
    await h.stageAddOn({ ...landingAddOn(), key: 'old-pages', name: 'Old pages' }, { bundled: true });
    for (const key of ['landing-pages', 'old-pages']) {
      const installed = await h.inject({ method: 'POST', url: '/add-ons', payload: { key, version: '1.0.0', attachTo: ['dashboard'] } });
      expect(installed.statusCode, installed.body).toBe(200);
    }
    const tables: Record<string, string> = {};
    for (const record of await h.meta.db.selectFrom('adminium_app_tables').select(['appKey', 'ref', 'tableName']).execute()) tables[`${record.appKey}:${record.ref}`] = record.tableName;
    const { db } = await h.manager.data(h.connectionId);
    const page = (slug: string, state: string, document: unknown) =>
      db.insertInto(tables['landing-pages:pages']!).values({ name: `Page ${slug}`, slug, state, language: 'en-US', draft: JSON.stringify(document), published: state === 'live' ? JSON.stringify(document) : null, updated_at: '2026-11-18 09:00:00' } as never).execute();
    await page('open-day', 'live', LANDING);
    // A draft's buttons are no page's yet.
    await page('spring', 'draft', { ...LANDING, pages: [{ ...LANDING.pages[0]!, sections: [{ id: 's', kind: 'section', children: [{ id: 'x', kind: 'button', label: 'b.cta', link: { kind: 'url', href: 'https://www.meridian.example/' }, measure: 'Not live yet' }] }] }] });

    // The bakery's counted products, in the source database.
    await h.rows('CREATE TABLE bakery_products (id INTEGER PRIMARY KEY, title VARCHAR(80))');
    await h.rows("INSERT INTO bakery_products (id, title) VALUES (1, 'Sourdough'), (2, 'Rye')");
    await h.introspect();
    const view = (await createPublicViews(h.meta).viewFor(h.connectionId))!;
    tableIds['pages'] = view.table(tables['landing-pages:pages']!).id;
    tableIds['funnels'] = view.table(tables['landing-pages:funnels']!).id;
    tableIds['products'] = view.table('bakery_products').id;

    ownInstall = (await manifestsRepo(h.meta, dsnCryptoFromSecret(TEST_SECRET)).listByKey('landing-pages'))[0]!.row.id;
    const app = await manifestsRepo(h.meta, dsnCryptoFromSecret(TEST_SECRET)).install({
      manifestKey: 'bakery',
      version: '1.0.0',
      kind: 'app',
      source: 'file',
      connectionId: h.connectionId,
      document: { key: 'bakery', name: 'Forno', publicAccess: [{ table: 'bakery_products', methods: ['GET'], select: ['id', 'title'], counted: 'Bread' }] },
    });
    bakery = app.row.id;

    const settings = settingsRepo(h.meta);
    await settings.set('analytics.tracking', trackingWith(['views', 'clicks'], NOW - 86_400_000));
    await settings.set('privacy.businessName', 'Meridian Workplace Ltd');
    await settings.set('privacy.noticeUrl', 'https://www.meridian.example/privacy');

    const days = viewDaysRepo(h.meta);
    for (const [kind, thing, place, day, views] of [
      ['site-page', 'home', '', '2026-12-08', 4],
      ['site-page', 'home', '', '2026-12-09', 6],
      ['site-page', 'menu', '', '2026-12-09', 2],
      ['row-view', '1', tableIds['products']!, '2026-12-08', 5],
      ['row-view', '2', tableIds['products']!, '2026-12-08', 3],
      ['row-view', '2', tableIds['products']!, '2026-12-09', 1],
      // Before the range.
      ['site-page', 'home', '', '2026-11-30', 50],
    ] as const) {
      await days.add({ installId: bakery, kind, thing, place, day, views });
    }
    await viewFacetsRepo(h.meta).add([
      { installId: ownInstall, kind: 'page', door: 'pages', day: '2026-12-09', dim: 'click', value: 'Book a visit', views: 3 },
      { installId: ownInstall, kind: 'page', door: 'pages', day: '2026-12-09', dim: 'outlink', value: 'maps.example.com', views: 2 },
      { installId: ownInstall, kind: 'page', door: 'pages', day: '2026-12-10', dim: 'click', value: 'Our map', views: 2 },
      { installId: bakery, kind: 'site-page', door: 'site:bakery', day: '2026-12-09', dim: 'click', value: 'Order now', views: 7 },
    ]);

    const t = (ref: string, ...actions: string[]) => actions.map((action) => `table:${h.connectionId}:${tableIds[ref]!}:${action}`);
    // Fay reads the funnels and the pages: no Analytics.
    await person('fay', [...t('funnels', 'read'), ...t('pages', 'read')]);
    // Ana reads the funnels and holds Analytics: not the pages, not the products.
    await person('ana', [...t('funnels', 'read'), 'system:analytics:view']);
    // Pia reads the funnels, holds Analytics and reads the products.
    await person('pia', [...t('funnels', 'read'), ...t('products', 'read'), 'system:analytics:view']);
    // Nob holds Analytics and reads the pages, but not the funnels.
    await person('nob', [...t('pages', 'read'), 'system:analytics:view']);
  });

  afterAll(async () => {
    useSites(false);
    if (available) await h.close();
  });

  it('answers only an add-on that asks for 0.3.98 or later', () => {
    expect(readsVisitSteps({ compatibility: { minAdminiumVersion: '0.3.98' } } as never)).toBe(true);
    expect(readsVisitSteps({ compatibility: { minAdminiumVersion: '0.4.0' } } as never)).toBe(true);
    expect(readsVisitSteps({ compatibility: { minAdminiumVersion: '0.3.96' } } as never)).toBe(false);
    expect(readsVisitSteps({ compatibility: {} } as never)).toBe(false);
    expect(readsVisitSteps({ compatibility: { minAdminiumVersion: 'soon' } } as never)).toBe(false);
  });

  it.skipIf(!available)('answers nothing to an older add-on, an unknown one, or a person who may not read funnels', async () => {
    const old = await get(null, '/landing/old-pages/visits/steps');
    expect(old.statusCode, old.body).toBe(404);
    expect(reason(old)).toBe('floor');
    expect((await get(null, `/landing/old-pages/visits?kind=click&things=x&${RANGE}`)).statusCode).toBe(404);
    expect((await get(null, '/landing/nothing-here/visits/steps')).statusCode).toBe(404);
    const nob = await get('nob', '/landing/landing-pages/visits/steps');
    expect(nob.statusCode).toBe(403);
    expect(reason(nob)).toBe('landing-funnels-read');
    expect((await get('nob', `/landing/landing-pages/visits?kind=site-page&installId=${bakery}&things=home&${RANGE}`)).statusCode).toBe(403);
  });

  it.skipIf(!available)('lists every step for the admin: the site, the counted entry with its rows by name, the add-on\'s own clicks', async () => {
    const res = await get(null, '/landing/landing-pages/visits/steps');
    expect(res.statusCode, res.body).toBe(200);
    const data = (res.json() as Doc).data;
    expect(data.sites).toEqual([
      {
        installId: bakery,
        app: 'bakery',
        name: 'Forno bakery',
        counting: { pages: true, clicks: true },
        pages: [
          { id: 'home', title: 'Welcome' },
          { id: 'menu', title: 'Our bread' },
        ],
        clicks: ['Order now'],
      },
    ]);
    expect(data.entries).toEqual([
      {
        installId: bakery,
        app: 'bakery',
        place: tableIds['products'],
        label: 'Bread',
        counting: true,
        rows: [
          { key: '1', name: 'Sourdough' },
          { key: '2', name: 'Rye' },
        ],
      },
    ]);
    // Only the live page's names, and only its counted buttons and links.
    expect(data.own).toEqual({ counting: true, clicks: ['Book a visit', 'Our map'] });
  });

  it.skipIf(!available)('lists only what each person may see', async () => {
    const fay = (await get('fay', '/landing/landing-pages/visits/steps')).json() as Doc;
    expect(fay.data).toEqual({ sites: [], entries: [], own: { counting: true, clicks: ['Book a visit', 'Our map'] } });
    const ana = (await get('ana', '/landing/landing-pages/visits/steps')).json() as Doc;
    expect(ana.data.sites.map((site: Doc) => site.app)).toEqual(['bakery']);
    expect(ana.data.entries).toEqual([]);
    expect(ana.data.own.clicks).toEqual([]);
    const pia = (await get('pia', '/landing/landing-pages/visits/steps')).json() as Doc;
    expect(pia.data.entries.map((entry: Doc) => entry.rows.map((row: Doc) => row.name))).toEqual([['Sourdough', 'Rye']]);
  });

  it.skipIf(!available)('reads a site\'s pages, a counted entry\'s rows and clicks, per day, within the range', async () => {
    const pages = (await get(null, `/landing/landing-pages/visits?kind=site-page&installId=${bakery}&things=home,menu,gone&${RANGE}`)).json() as Doc;
    expect(pages.data).toEqual({
      counting: true,
      since: NOW - 86_400_000,
      things: [
        { thing: 'home', days: [{ day: '2026-12-08', views: 4 }, { day: '2026-12-09', views: 6 }] },
        { thing: 'menu', days: [{ day: '2026-12-09', views: 2 }] },
        { thing: 'gone', days: [] },
      ],
    });
    const any = (await get(null, `/landing/landing-pages/visits?kind=row-view&installId=${bakery}&place=${encodeURIComponent(tableIds['products']!)}&${RANGE}`)).json() as Doc;
    expect(any.data.things).toEqual([{ thing: '', days: [{ day: '2026-12-08', views: 8 }, { day: '2026-12-09', views: 1 }] }]);
    const one = (await get('pia', `/landing/landing-pages/visits?kind=row-view&installId=${bakery}&place=${encodeURIComponent(tableIds['products']!)}&things=2&${RANGE}`)).json() as Doc;
    expect(one.data.things).toEqual([{ thing: '2', days: [{ day: '2026-12-08', views: 3 }, { day: '2026-12-09', views: 1 }] }]);
    const own = (await get('fay', `/landing/landing-pages/visits?kind=click&things=${encodeURIComponent('Book a visit\nOur map')}&${RANGE}`)).json() as Doc;
    expect(own.data.things).toEqual([
      { thing: 'Book a visit', days: [{ day: '2026-12-09', views: 3 }] },
      { thing: 'Our map', days: [{ day: '2026-12-10', views: 2 }] },
    ]);
    const site = (await get('ana', `/landing/landing-pages/visits?kind=click&installId=${bakery}&things=${encodeURIComponent('Order now')}&${RANGE}`)).json() as Doc;
    expect(site.data.things).toEqual([{ thing: 'Order now', days: [{ day: '2026-12-09', views: 7 }] }]);
  });

  it.skipIf(!available)('refuses what a person may not see, and a read it cannot answer', async () => {
    expect((await get('fay', `/landing/landing-pages/visits?kind=site-page&installId=${bakery}&things=home&${RANGE}`)).statusCode).toBe(403);
    expect((await get('ana', `/landing/landing-pages/visits?kind=row-view&installId=${bakery}&place=${encodeURIComponent(tableIds['products']!)}&${RANGE}`)).statusCode).toBe(403);
    expect((await get('ana', `/landing/landing-pages/visits?kind=click&things=x&${RANGE}`)).statusCode).toBe(403);
    // Not an app's install.
    expect((await get(null, `/landing/landing-pages/visits?kind=site-page&installId=${ownInstall}&things=home&${RANGE}`)).statusCode).toBe(404);
    for (const bad of [`kind=site-page&installId=${bakery}&${RANGE}`, `kind=row-view&installId=${bakery}&${RANGE}`, `kind=site-page&things=home&${RANGE}`, `kind=site-page&installId=${bakery}&things=home&from=2025-01-01&to=2026-12-31`]) {
      expect((await get(null, `/landing/landing-pages/visits?${bad}`)).statusCode, bad).toBe(422);
    }
    // A kind outside the list is no read at all.
    expect((await get(null, `/landing/landing-pages/visits?kind=app-screen&installId=${bakery}&things=home&${RANGE}`)).statusCode).not.toBe(200);
  });

  it.skipIf(!available)('says a step is not counted once Tracking stops counting it, and keeps its days', async () => {
    const settings = settingsRepo(h.meta);
    await settings.set('analytics.tracking', trackingWith(['views'], NOW - 86_400_000));
    try {
      const own = (await get(null, `/landing/landing-pages/visits?kind=click&things=${encodeURIComponent('Book a visit')}&${RANGE}`)).json() as Doc;
      expect(own.data).toEqual({ counting: false, since: null, things: [{ thing: 'Book a visit', days: [{ day: '2026-12-09', views: 3 }] }] });
      const steps = (await get(null, '/landing/landing-pages/visits/steps')).json() as Doc;
      expect(steps.data.sites[0].counting).toEqual({ pages: true, clicks: false });
      expect(steps.data.own.counting).toBe(false);
    } finally {
      await settings.set('analytics.tracking', trackingWith(['views', 'clicks'], NOW - 86_400_000));
    }
  });
});
