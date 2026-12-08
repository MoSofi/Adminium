// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `GET /api/v1/templates/catalog/:key/:version`: what a door asks of the live
 * templates list before it offers a remix. Held by `designer:use`, absent on a
 * server without sites, "not offered" for anything the list does not offer,
 * and the list's refusals said as themselves.
 */
import BetterSqlite3 from 'better-sqlite3';
import { createSqliteMetaDb, firstRun, rolesRepo, usersRepo, type MetaDb, type User } from '@adminium/meta';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it, onTestFinished } from 'vitest';

import { AddOnCatalogError } from '../src/add-ons/catalog.js';
import { buildServer } from '../src/app.js';
import { rbacPlugin } from '../src/plugins/rbac.js';
import { templatesRoutes } from '../src/routes/templates/index.js';
import { useSites } from '../src/sites/document.js';
import type { TemplateCatalog, TemplateEntry } from '../src/templates/catalog.js';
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
  integrity: `sha512-${'A'.repeat(86)}==`,
  minAdminiumVersion: '0.3.95',
  size: 10,
};

describe('the templates lookup', () => {
  let app: FastifyInstance;
  let meta: MetaDb;
  let owner: User;
  let viewer: User;
  let lookup: TemplateCatalog['lookupCatalogTemplate'];
  const asked: string[] = [];

  beforeEach(async () => {
    useSites(true);
    onTestFinished(() => useSites(false));
    asked.length = 0;
    lookup = async (key, version) => {
      asked.push(`${key}@${version}`);
      return key === ENTRY.key && version === ENTRY.version ? ENTRY : null;
    };
    meta = createSqliteMetaDb({ database: new BetterSqlite3(':memory:') });
    await firstRun(meta);
    const roles = rolesRepo(meta);
    const users = usersRepo(meta);
    owner = await users.create({ email: 'ava@adminium.test', name: 'Ava', passwordHash: 'h', status: 'active' });
    await roles.assignToUser(owner.id, (await roles.findBySlug('super-admin'))!.id);
    viewer = await users.create({ email: 'vic@adminium.test', name: 'Vic', passwordHash: 'h', status: 'active' });
    await roles.assignToUser(viewer.id, (await roles.findBySlug('viewer'))!.id);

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
    await app.register(async (api) => api.register(templatesRoutes({ templates: { lookupCatalogTemplate: (key, version) => lookup(key, version) } })), { prefix: '/api/v1' });
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  const get = (user: User | null, path: string) => app.inject({ method: 'GET', url: `/api/v1/templates/catalog/${path}`, headers: user === null ? {} : { 'x-test-user-id': user.id } });

  it('says what the person is asked about, and nothing of the file', async () => {
    const res = await get(owner, 'template-pizza/1.0.0');
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toEqual({
      data: {
        key: 'template-pizza',
        version: '1.0.0',
        name: { en: 'Pizza place' },
        tagline: { en: 'A menu and a booking request' },
        author: { name: 'Mo Baker', page: 'https://adminium.dev/authors/mo-baker/' },
        page: 'https://adminium.dev/marketplace/templates/template-pizza/',
      },
    });
  });

  it('is not offered when the live list does not offer it', async () => {
    const res = await get(owner, 'template-pizza/2.0.0');
    expect(res.statusCode).toBe(404);
    expect(res.json()).toMatchObject({ error: { message: 'The templates list on adminium.dev does not offer template-pizza 2.0.0.', details: { reason: 'TEMPLATE_NOT_OFFERED' } } });
  });

  it('says the list\'s own refusal', async () => {
    lookup = async () => {
      throw new AddOnCatalogError('CATALOG_DISABLED', 'the online templates list is off');
    };
    const res = await get(owner, 'template-pizza/1.0.0');
    expect(res.statusCode).toBe(422);
    expect(res.json()).toMatchObject({ error: { message: 'the online templates list is off', details: { reason: 'CATALOG_DISABLED' } } });
    lookup = async () => {
      throw new Error('boom');
    };
    expect((await get(owner, 'template-pizza/1.0.0')).statusCode).toBe(500);
  });

  it('answers only someone who may use the Designer, on a server with sites', async () => {
    expect((await get(null, 'template-pizza/1.0.0')).statusCode).toBe(401);
    expect((await get(viewer, 'template-pizza/1.0.0')).statusCode).toBe(403);
    useSites(false);
    expect((await get(owner, 'template-pizza/1.0.0')).statusCode).toBe(404);
    expect(asked).toEqual([]);
  });
});
