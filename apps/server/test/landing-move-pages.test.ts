// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A LANDING PAGES INSTALL'S STORED PAGES, MOVED TO THE SITE FORMAT, on
 * SQLite, Postgres and MySQL:
 *
 *  - nothing moves on a server without sites, or for a version that does not
 *    ask for the site format;
 *  - at format 2, every valid version 1 copy is rewritten in the site format
 *    (the assistant's marks carried over), each one's version 1 copy is kept
 *    first, the page's dates stay as they were, a row holding neither format
 *    is left whole and listed, and one audit row says so;
 *  - a second run moves nothing;
 *  - `restoreLandingV1` writes the version 1 copies back;
 *  - an update to a version that writes the site format moves them, as its
 *    `data` stage;
 *  - an uninstall lets the copies go.
 */
import { snapshotsRepo } from '@adminium/meta';
import type { Kysely } from 'kysely';
import { afterAll, beforeAll, describe, expect, it, onTestFinished } from 'vitest';

import { landingAddOn } from '../../../packages/manifest/test/landing-fixture.js';
import { keepAddOnInstalls } from '../src/apps/table-ref.js';
import { claimsSiteFormat, readStoredPage, storedHasMarks } from '../src/landing/format.js';
import { forgetLandingV1, moveLandingPages, restoreLandingV1, type MovePagesDeps } from '../src/landing/move-pages.js';
import { useSites } from '../src/sites/document.js';
import { addOnHarness, type Harness } from './app-add-ons.helpers.js';
import { LEGS } from './invoicing-install.helpers.js';

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- rows read freely

const V1 = (title: string, marked = false) => ({
  v: 1,
  title,
  description: `${title}, in short.`,
  blocks: [
    { id: 'hero', kind: 'hero', heading: title, text: 'Thursday 18 September, 10:00 to 19:00.', ...(marked ? { milo: true } : {}) },
    { id: 'more', kind: 'text', text: 'Coffee is on us.' },
  ],
});
const NEXT = (): Doc => {
  const manifest = landingAddOn() as Doc;
  return { ...manifest, version: '1.1.0', compatibility: { minAdminiumVersion: '0.3.96' }, addOn: { ...manifest['addOn'], landing: { ...manifest['addOn'].landing, format: 2 } } };
};
const json = (value: unknown): unknown => (typeof value === 'string' ? JSON.parse(value) : value);
const sites = (on: boolean) => {
  useSites(on);
  onTestFinished(() => useSites(false));
};

describe.each(LEGS)('moving landing pages to the site format — %s', (dialect, available) => {
  let h: Harness;
  let pagesTable = '';
  let installId = '';
  let deps: MovePagesDeps;
  const install = (manifest: Doc) => ({ id: installId, key: 'landing-pages', connectionId: h.connectionId, manifest: manifest as never });
  const who = { id: null, label: 'test', kind: 'system' as const };
  const rows = async (): Promise<Record<string, Doc>> => {
    const { db } = await h.manager.data(h.connectionId);
    const all = (await (db as unknown as Kysely<Record<string, Doc>>).selectFrom(pagesTable).selectAll().orderBy('id' as never).execute()) as Doc[];
    return Object.fromEntries(all.map((row) => [String(row['id']), row]));
  };

  beforeAll(async () => {
    if (!available) return;
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    await h.stageAddOn(landingAddOn(), { bundled: true });
    const installed = await h.inject({ method: 'POST', url: '/add-ons', payload: { key: 'landing-pages', version: '1.0.0', attachTo: ['dashboard'] } });
    expect(installed.statusCode, installed.body).toBe(200);
    for (const record of await h.meta.db.selectFrom('adminium_app_tables').select(['appKey', 'ref', 'tableName']).execute()) if (record.appKey === 'landing-pages' && record.ref === 'pages') pagesTable = record.tableName;
    installId = (await h.meta.db.selectFrom('adminium_manifests').select('id').where('manifestKey', '=', 'landing-pages').executeTakeFirstOrThrow()).id;
    deps = {
      meta: h.meta,
      installs: () => keepAddOnInstalls(h.meta, async (connectionId) => ((await snapshotsRepo(h.meta).latest(connectionId))?.schema as { tables: { id: string; name: string }[] } | undefined) ?? null).fresh(),
      data: (id) => h.manager.data(id) as never,
      now: () => 1_765_000_000_000,
    };
    const { db } = await h.manager.data(h.connectionId);
    for (const [id, slug, state, language, draft, published] of [
      [1, 'open-day', 'live', 'de', JSON.stringify(V1('Tag der offenen Tür', true)), JSON.stringify(V1('Tag der offenen Tür'))],
      [2, 'spring', 'draft', 'en-GB', JSON.stringify(V1('Spring')), null],
      [3, 'broken', 'live', 'en-GB', JSON.stringify(V1('Broken')), JSON.stringify({ v: 9, title: 'Not a page' })],
    ] as const) {
      await db
        .insertInto(pagesTable)
        .values({ id, name: slug, slug, state, language, draft, published, published_at: published === null ? null : '2026-11-20 09:00:00', updated_at: '2026-11-21 10:30:00' } as never)
        .execute();
    }
  }, 300_000);

  afterAll(async () => {
    if (!available) return;
    await h?.close();
  });

  it.skipIf(!available)('moves nothing on a server without sites, or for a version that does not ask', async () => {
    const before = await rows();
    expect(await moveLandingPages(deps, install(NEXT()), who)).toEqual({ rows: 0, left: [] });
    sites(true);
    expect(await moveLandingPages(deps, install(landingAddOn()), who)).toEqual({ rows: 0, left: [] });
    expect(await rows()).toEqual(before);
    expect(await h.meta.db.selectFrom('adminium_landing_v1').selectAll().execute()).toEqual([]);
  });

  it.skipIf(!available)('moves every version 1 copy, keeps each first, leaves the dates and a broken row as they were', async () => {
    sites(true);
    const before = await rows();
    expect(await moveLandingPages(deps, install(NEXT()), who)).toEqual({ rows: 2, left: ['3'] });
    const after = await rows();

    for (const key of ['1', '2']) {
      expect(claimsSiteFormat(json(after[key]!['draft']))).toBe(true);
      expect(after[key]!['published_at']).toEqual(before[key]!['published_at']);
      expect(after[key]!['updated_at']).toEqual(before[key]!['updated_at']);
      expect(after[key]!['state']).toBe(before[key]!['state']);
    }
    expect(claimsSiteFormat(json(after['1']!['published']))).toBe(true);
    expect(after['2']!['published']).toBeNull();
    // The assistant's mark is carried onto the draft; the published copy had none.
    expect(storedHasMarks(readStoredPage(json(after['1']!['draft']))!)).toBe(true);
    expect(storedHasMarks(readStoredPage(json(after['1']!['published']))!)).toBe(false);
    expect((json(after['1']!['published']) as Doc)['defaultLanguage']).toBe('de');
    // Neither format: the row is left whole.
    expect(after['3']).toEqual(before['3']);

    const copies = await h.meta.db.selectFrom('adminium_landing_v1').selectAll().orderBy('rowKey').execute();
    expect(copies.map((copy) => [copy.installId, copy.rowKey, copy.copiedAt])).toEqual([
      [installId, '1', 1_765_000_000_000],
      [installId, '2', 1_765_000_000_000],
    ]);
    expect(json(copies[0]!.draft)).toEqual(V1('Tag der offenen Tür', true));
    expect(json(copies[0]!.published)).toEqual(V1('Tag der offenen Tür'));
    expect(copies[1]!.published).toBeNull();

    const audit = await h.meta.db.selectFrom('adminium_audit_log').selectAll().where('action', '=', 'landing.converted').execute();
    expect(audit).toHaveLength(1);
    expect(json(audit[0]!.changes)).toMatchObject({ after: { install: installId, addOn: 'landing-pages', rows: 2, left: ['3'] } });
  });

  it.skipIf(!available)('moves nothing a second time', async () => {
    sites(true);
    const before = await rows();
    expect(await moveLandingPages(deps, install(NEXT()), who)).toEqual({ rows: 0, left: ['3'] });
    expect(await rows()).toEqual(before);
    expect(await h.meta.db.selectFrom('adminium_landing_v1').selectAll().execute()).toHaveLength(2);
  });

  it.skipIf(!available)('writes the version 1 copies back, keeping the dates', async () => {
    const before = await rows();
    expect(await restoreLandingV1(deps, installId, who)).toEqual({ rows: 2, missing: [] });
    const after = await rows();
    expect(json(after['1']!['draft'])).toEqual(V1('Tag der offenen Tür', true));
    expect(json(after['1']!['published'])).toEqual(V1('Tag der offenen Tür'));
    expect(json(after['2']!['draft'])).toEqual(V1('Spring'));
    expect(after['2']!['published']).toBeNull();
    expect(after['1']!['published_at']).toEqual(before['1']!['published_at']);
    expect(after['1']!['updated_at']).toEqual(before['1']!['updated_at']);
    expect(await h.meta.db.selectFrom('adminium_audit_log').select('action').where('action', '=', 'landing.restored-v1').execute()).toHaveLength(1);
    await expect(restoreLandingV1(deps, 'man_none', who)).rejects.toThrow(/No add-on install/);
  });

  it.skipIf(!available)('moves them as the data stage of an update to a version that writes the site format', async () => {
    sites(true);
    await h.stageAddOn(NEXT(), { bundled: true });
    const updated = await h.inject({ method: 'POST', url: '/add-ons/landing-pages/update', payload: { to: '1.1.0' } });
    expect(updated.statusCode, updated.body).toBe(200);
    const after = await rows();
    expect(claimsSiteFormat(json(after['1']!['draft']))).toBe(true);
    expect(claimsSiteFormat(json(after['2']!['draft']))).toBe(true);
    expect(after['3']!['published']).not.toBeNull();
    expect(await h.meta.db.selectFrom('adminium_landing_v1').selectAll().execute()).toHaveLength(2);
  });

  it.skipIf(!available)('lets the copies go with the install', async () => {
    await forgetLandingV1(h.meta, 'man_other');
    expect(await h.meta.db.selectFrom('adminium_landing_v1').selectAll().execute()).toHaveLength(2);
    const gone = await h.inject({ method: 'DELETE', url: '/add-ons/landing-pages', payload: {} });
    expect(gone.statusCode, gone.body).toBe(200);
    expect(await h.meta.db.selectFrom('adminium_landing_v1').selectAll().execute()).toEqual([]);
  });
});
