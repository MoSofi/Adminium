// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Studio › Templates: `GET /api/v1/templates/catalog` (the kept list, or a fresh one when asked or when none is
 * kept; a refusal said, the kept list shown) and `PUT /api/v1/templates/catalog` (the switch, audited, and what the
 * environment vetoes). `manifests.manage`, absent on a server without sites.
 */
import BetterSqlite3 from 'better-sqlite3';
import { auditRepo, createSqliteMetaDb, firstRun, rolesRepo, settingsRepo, usersRepo, type MetaDb, type User } from '@adminium/meta';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it, onTestFinished } from 'vitest';

import { AddOnCatalogError } from '../src/add-ons/catalog.js';
import { buildServer } from '../src/app.js';
import { rbacPlugin } from '../src/plugins/rbac.js';
import { templatesListRoutes } from '../src/routes/templates/list.js';
import { useSites } from '../src/sites/document.js';
import { TEMPLATES_CATALOG_ENABLED_SETTING, type TemplateEntry, type TemplatesCatalog } from '../src/templates/catalog.js';
import { makeEnv } from './helpers.js';

const ENTRY: TemplateEntry = {
  key: 'template-pizza',
  version: '1.0.0',
  name: { en: 'Pizza place' },
  tagline: { en: 'A menu and a booking request' },
  author: { name: 'Mo Baker', url: 'https://example.com/mo', page: 'https://adminium.dev/authors/mo-baker/' },
  license: 'MIT',
  languages: ['en'],
  shots: [],
  page: 'https://adminium.dev/marketplace/templates/template-pizza/',
  demo: 'https://demo.adminium.dev/template-pizza/',
  integrity: `sha512-${'A'.repeat(86)}==`,
  minAdminiumVersion: '0.3.95',
  size: 10,
};

const list = (fetchedAt: number, templates: TemplateEntry[] = [ENTRY]): TemplatesCatalog => ({ format: 'adminium-templates/1', generatedAt: '2026-12-08T00:00:00Z', fetchedAt, templates, withdrawn: [], skipped: [] });

describe('Studio’s templates list', () => {
  let app: FastifyInstance;
  let meta: MetaDb;
  let owner: User;
  let viewer: User;
  let network = true;
  let kept: TemplatesCatalog | null = null;
  let fetched = 0;
  let fails: AddOnCatalogError | null = null;
  /** The templates that came with this build, as the client gives them where no list was read. */
  let bundled: TemplateEntry[] = [];

  beforeEach(async () => {
    useSites(true);
    onTestFinished(() => useSites(false));
    network = true;
    kept = null;
    fetched = 0;
    fails = null;
    bundled = [];
    meta = createSqliteMetaDb({ database: new BetterSqlite3(':memory:') });
    await firstRun(meta);
    const roles = rolesRepo(meta);
    const users = usersRepo(meta);
    owner = await users.create({ email: 'ava@adminium.test', name: 'Ava', passwordHash: 'h', status: 'active' });
    await roles.assignToUser(owner.id, (await roles.findBySlug('super-admin'))!.id);
    viewer = await users.create({ email: 'vic@adminium.test', name: 'Vic', passwordHash: 'h', status: 'active' });
    await roles.assignToUser(viewer.id, (await roles.findBySlug('viewer'))!.id);
    const settings = settingsRepo(meta);

    app = await buildServer({ env: makeEnv(), logger: false, metaDb: meta });
    app.addHook('onRequest', async (request) => {
      const id = request.headers['x-test-user-id'];
      if (typeof id !== 'string') return;
      const user = await users.findById(id);
      if (user === null) return;
      const req = request as unknown as { user: unknown; session: unknown };
      req.user = user;
      req.session = { id: 'test-session', userId: user.id };
    });
    await app.register(rbacPlugin, { meta });
    await app.register(
      async (api) =>
        api.register(
          templatesListRoutes({
            meta,
            templates: {
              networkFeaturesAllowed: () => network,
              isEnabled: async () => network && (await settings.get(TEMPLATES_CATALOG_ENABLED_SETTING)) === true,
              cachedTemplates: async () => kept,
              fetchTemplates: async () => {
                fetched += 1;
                if (fails !== null) throw fails;
                kept = list(2000);
                return kept;
              },
              withBundled: async (read) => (read === null ? bundled.map((entry) => ({ ...entry, bundled: true as const })) : read.templates),
            },
          }),
        ),
      { prefix: '/api/v1' },
    );
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  const get = (user: User, query = '') => app.inject({ method: 'GET', url: `/api/v1/templates/catalog${query}`, headers: { 'x-test-user-id': user.id } });
  const put = (user: User, enabled: boolean) => app.inject({ method: 'PUT', url: '/api/v1/templates/catalog', headers: { 'x-test-user-id': user.id }, payload: { enabled } });

  it('reads a fresh list when none is kept, the kept one after, and a fresh one when asked', async () => {
    const first = await get(owner);
    expect(first.statusCode).toBe(200);
    expect(first.json()).toEqual({
      data: {
        enabled: true,
        vetoed: false,
        fetchedAt: 2000,
        refusal: null,
        templates: [{ key: 'template-pizza', version: '1.0.0', name: { en: 'Pizza place' }, tagline: { en: 'A menu and a booking request' }, author: { name: 'Mo Baker', page: 'https://adminium.dev/authors/mo-baker/' }, languages: ['en'], shots: [], page: ENTRY.page, demo: ENTRY.demo, bundled: false }],
      },
    });
    expect(fetched).toBe(1);
    await get(owner);
    expect(fetched).toBe(1);
    await get(owner, '?refresh=true');
    expect(fetched).toBe(2);
  });

  it('says why a fresh list couldn’t be read, and shows the kept one', async () => {
    kept = list(1000);
    fails = new AddOnCatalogError('CATALOG_UNREACHABLE', 'adminium.dev did not answer');
    const body = (await get(owner, '?refresh=true')).json() as { data: { refusal: string; fetchedAt: number; templates: unknown[] } };
    expect(body.data.refusal).toContain('adminium.dev did not answer');
    expect(body.data.fetchedAt).toBe(1000);
    expect(body.data.templates).toHaveLength(1);
  });

  it('lists nothing while the switch is off, and the switch is audited', async () => {
    expect((await put(owner, false)).json()).toEqual({ data: { enabled: false, vetoed: false } });
    expect((await get(owner)).json()).toMatchObject({ data: { enabled: false, vetoed: false, templates: [] } });
    expect(fetched).toBe(0);
    expect((await put(owner, true)).json()).toEqual({ data: { enabled: true, vetoed: false } });
    const rows = await auditRepo(meta).list({ limit: 10 });
    expect(rows.filter((row) => row.action === 'template.catalog-toggled')).toHaveLength(2);
  });

  it('says when the environment vetoes the list: no setting turns it on', async () => {
    network = false;
    expect((await get(owner)).json()).toMatchObject({ data: { enabled: false, vetoed: true } });
    expect((await put(owner, true)).json()).toEqual({ data: { enabled: false, vetoed: true } });
  });

  it('shows the templates that came with this build where no list could be read, and says they are those', async () => {
    bundled = [{ ...ENTRY, key: 'template-bakery' }];
    // The environment keeps the network off: the bundled ones, said as bundled.
    network = false;
    const vetoed = (await get(owner)).json() as { data: { enabled: boolean; vetoed: boolean; templates: { key: string; bundled: boolean }[] } };
    expect(vetoed.data).toMatchObject({ enabled: false, vetoed: true });
    expect(vetoed.data.templates.map((one) => [one.key, one.bundled])).toEqual([['template-bakery', true]]);
    expect(fetched).toBe(0);
    // adminium.dev out of reach, nothing kept: the bundled ones, with why.
    network = true;
    fails = new AddOnCatalogError('CATALOG_UNREACHABLE', 'adminium.dev did not answer');
    const unreached = (await get(owner)).json() as { data: { refusal: string; templates: { key: string; bundled: boolean }[] } };
    expect(unreached.data.refusal).toContain('did not answer');
    expect(unreached.data.templates.map((one) => [one.key, one.bundled])).toEqual([['template-bakery', true]]);
    // A list that answered with something unreadable is no reason to stand in.
    fails = new AddOnCatalogError('CATALOG_MALFORMED', 'not a templates list');
    expect(((await get(owner)).json() as { data: { templates: unknown[] } }).data.templates).toEqual([]);
    // A list that was read is the only word.
    fails = null;
    const read = (await get(owner)).json() as { data: { templates: { key: string; bundled: boolean }[] } };
    expect(read.data.templates.map((one) => [one.key, one.bundled])).toEqual([['template-pizza', false]]);
  });

  it('is for whoever manages add-ons, and absent without sites', async () => {
    expect((await get(viewer)).statusCode).toBe(403);
    expect((await put(viewer, true)).statusCode).toBe(403);
    useSites(false);
    expect((await get(owner)).statusCode).toBe(404);
  });
});
