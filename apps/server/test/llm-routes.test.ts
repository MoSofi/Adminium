// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `/api/v1/llm/*` route tests (acceptance #10/#13).
 *
 * Runs on an in-memory SQLite meta store with the stub session-auth hook
 * (`x-test-user-id` → `request.user`) + the real rbac plugin — no live source
 * database and no provider network (the provider client is a fake injected via
 * `createClient`; stats collection defaults to sample-free `[]`). Covers:
 *  - RBAC: Editor/Viewer → 403 on every route; anonymous → 401 (acceptance #13);
 *  - config: PUT encrypts the key, GET returns `apiKeySet` + last-4 only and
 *    never the key (acceptance #10), with an audit entry that omits the key;
 *  - config/test + models via the fake provider client;
 *  - run create (BYO + direct), execute enqueue, BYO paste validation,
 *    list/detail, prompt re-download, diff, and apply-through-to-the-executor.
 */

import BetterSqlite3 from 'better-sqlite3';
import { createAiEnv } from '../src/llm/ai-env.js';
import { createAiConnections } from '../src/llm/connections.js';
import { parseDatabaseModel, type DatabaseModel } from '@adminium/engine';
import { llmKeyCryptoFromSecret, type LlmKeyCrypto, type ProviderClient } from '@adminium/llm';
import {
  auditRepo,
  connectionsRepo,
  createSqliteMetaDb,
  firstRun,
  llmOverridesRepo,
  rolesRepo,
  settingsRepo,
  snapshotsRepo,
  usersRepo,
  type DsnCrypto,
  type MetaDb,
  type Role,
  type User,
} from '@adminium/meta';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildServer, type AdminiumServer } from '../src/app.js';
import { decryptSecret, deriveKey, encryptSecret } from '../src/config/secrets.js';
import { createApplyService } from '../src/llm/apply-service.js';
import type { ProviderRunError } from '../src/llm/direct-runner.js';
import { createRunService } from '../src/llm/run-service.js';
import { LLM_RUN_KIND } from '../src/jobs/llm-run.js';
import { rbacPlugin } from '../src/plugins/rbac.js';
import { llmRoutes } from '../src/routes/llm/index.js';
import { makeEnv, TEST_SECRET, type InjectPayload } from './helpers.js';

const testDsnCrypto: DsnCrypto = {
  encrypt: (plaintext) => `enc:test:${Buffer.from(plaintext, 'utf8').toString('base64')}`,
  decrypt: (token) => Buffer.from(token.slice('enc:test:'.length), 'base64').toString('utf8'),
};

const ALLOWED = {
  templates: ['page-crud', 'page-dashboard', 'page-queue-inbox', 'page-board', 'page-directory'],
  widgets: ['kpi-stat-card', 'chart-line-area', 'chart-donut', 'top-movers-list'],
};

const schemaIr: DatabaseModel = parseDatabaseModel({
  irVersion: 1,
  dialect: 'postgres',
  name: 'shop',
  defaultSchema: 'public',
  tables: [
    {
      schema: 'public',
      name: 'orders',
      columns: [
        { name: 'id', logicalType: 'uuid', isPrimaryKey: true, nullable: false },
        { name: 'order_number', logicalType: 'text', isUnique: true, nullable: false },
        { name: 'status', logicalType: 'text', nullable: false },
      ],
      primaryKey: ['id'],
    },
  ],
});

/** A clean, referentially-valid single-locale response for `public.orders`. */
function validResponse(runId: string): string {
  return JSON.stringify({
    schema_version: 'adminium.llm/v1',
    run_id: runId,
    tables: [
      {
        table: 'public.orders',
        confidence: 0.9,
        label: { en_US: 'Orders' },
        description: { en_US: 'Customer orders.' },
        icon: 'shopping-cart',
        displayColumn: 'order_number',
        naturalKey: ['order_number'],
        columns: [
          { column: 'order_number', label: { en_US: 'Order number' } },
          { column: 'status', label: { en_US: 'Status' } },
        ],
      },
    ],
  });
}

/** A fake provider client — no network; `test()`/`listModels()` return fixtures. */
function fakeClient(): ProviderClient {
  return {
    id: 'anthropic',
    listModels: async () => [{ id: 'claude-x', label: 'Claude X' }],
    complete: async () => ({ text: '{}' }),
    test: async () => ({ ok: true, model: 'claude-x', latencyMs: 12 }),
  };
}

/** Minimal `app.jobs` stub so the execute route can enqueue without the runtime. */
const stubJobs = {
  registry: { has: (kind: string) => kind === LLM_RUN_KIND },
  enqueue: async () => ({ id: 'job_test' }),
};

interface Harness {
  app: AdminiumServer;
  meta: MetaDb;
  keyCrypto: LlmKeyCrypto;
  users: { superAdmin: User; admin: User; editor: User; viewer: User };
  connectionId: string;
  snapshotId: string;
}

function asUser(user: User): Record<string, string> {
  return { 'x-test-user-id': user.id };
}

async function buildHarness(opts: { client?: ProviderClient; environment?: Record<string, string>; networkFeatures?: boolean } = {}): Promise<Harness> {
  const meta = createSqliteMetaDb({ database: new BetterSqlite3(':memory:') });
  await firstRun(meta);

  const roles = rolesRepo(meta);
  const users = usersRepo(meta);
  async function makeUser(name: string, slug: string): Promise<User> {
    const role: Role | null = await roles.findBySlug(slug);
    if (role === null) throw new Error(`missing built-in role ${slug}`);
    const user = await users.create({
      email: `${name.toLowerCase()}@adminium.test`,
      name,
      passwordHash: 'test-hash',
      status: 'active',
    });
    await roles.assignToUser(user.id, role.id);
    return user;
  }
  const userSet = {
    superAdmin: await makeUser('Ava', 'super-admin'),
    admin: await makeUser('Noah', 'admin'),
    editor: await makeUser('Mia', 'editor'),
    viewer: await makeUser('Liam', 'viewer'),
  };

  const connection = await connectionsRepo(meta, testDsnCrypto).create({
    name: 'shop',
    engine: 'postgres',
    introspectDsn: 'postgres://ro@localhost/shop',
  });
  const snap = await snapshotsRepo(meta).create({
    connectionId: connection.id,
    source: 'introspection',
    schema: schemaIr,
    checksum: 'sha-shop-1',
  });

  const keyCrypto = llmKeyCryptoFromSecret(TEST_SECRET, { deriveKey, encryptSecret, decryptSecret });
  const runService = createRunService({ meta });
  const applyService = createApplyService({ meta, runService });

  const app = await buildServer({ env: makeEnv(), logger: false });
  app.addHook('onRequest', async (request) => {
    const id = request.headers['x-test-user-id'];
    if (typeof id === 'string') {
      const user = await users.findById(id);
      if (user !== null) {
        (request as unknown as { user: { id: string; name: string; email: string } }).user = {
          id: user.id,
          name: user.name,
          email: user.email,
        };
      }
    }
  });
  await app.register(rbacPlugin, { meta });
  // Minimal jobs stub for the execute route (guarded by app.hasDecorator('jobs')).
  app.decorate('jobs', stubJobs as never);

  await app.register(
    async (api) => {
      await api.register(
        llmRoutes({
          meta,
          runService,
          applyService,
          keyCrypto,
          allowed: ALLOWED,
          createClient: () => opts.client ?? fakeClient(),
          // The instance's connections, when the test gives the server an environment.
          ...(opts.environment === undefined
            ? {}
            : {
                connections: createAiConnections({
                  settings: settingsRepo(meta),
                  keyCrypto,
                  aiEnv: createAiEnv({ root: null, fromEnvironment: opts.environment }),
                  networkFeatures: opts.networkFeatures !== false,
                  production: false,
                  createClient: () => opts.client ?? fakeClient(),
                  resolve: async () => ['93.184.216.34'],
                }),
              }),
        }),
      );
    },
    { prefix: '/api/v1' },
  );
  await app.ready();

  return {
    app,
    meta,
    keyCrypto,
    users: userSet,
    connectionId: connection.id,
    snapshotId: snap.snapshot.id,
  };
}

/** POST /runs as the admin and return the created run id (+ full body). */
async function createByoRun(t: Harness): Promise<{ id: string; body: Record<string, unknown> }> {
  const res = await t.app.inject({
    method: 'POST',
    url: '/api/v1/llm/runs',
    headers: asUser(t.users.admin),
    payload: { connectionId: t.connectionId, path: 'byo', locales: ['en_US'] },
  });
  if (res.statusCode !== 201) throw new Error(`createRun failed: ${res.statusCode} ${res.body}`);
  const body = res.json() as { run: { id: string } };
  return { id: body.run.id, body: body as unknown as Record<string, unknown> };
}

/** Drive a BYO run to `validated` by pasting a clean response. */
async function validatedRun(t: Harness): Promise<string> {
  const { id } = await createByoRun(t);
  const res = await t.app.inject({
    method: 'POST',
    url: `/api/v1/llm/runs/${id}/response`,
    headers: asUser(t.users.admin),
    payload: { text: validResponse(id) },
  });
  if (res.statusCode !== 200) throw new Error(`response failed: ${res.statusCode} ${res.body}`);
  return id;
}

describe('llm routes — RBAC (acceptance #13)', () => {
  let t: Harness;
  beforeEach(async () => {
    t = await buildHarness();
  });
  afterEach(async () => {
    await t.app.close();
    await t.meta.db.destroy();
  });

  // Valid bodies so schema validation (422) never masks the 403 guard.
  const ROUTES: { method: 'GET' | 'POST' | 'PUT'; url: string; payload?: InjectPayload }[] = [
    { method: 'GET', url: '/api/v1/llm/config' },
    { method: 'PUT', url: '/api/v1/llm/config', payload: { provider: 'anthropic' } },
    { method: 'POST', url: '/api/v1/llm/config/test' },
    { method: 'POST', url: '/api/v1/llm/config/assistant-test' },
    { method: 'GET', url: '/api/v1/llm/models' },
    { method: 'POST', url: '/api/v1/llm/runs', payload: { connectionId: 'c', path: 'byo' } },
    { method: 'POST', url: '/api/v1/llm/runs/r1/execute' },
    { method: 'POST', url: '/api/v1/llm/runs/r1/response', payload: { text: 'x' } },
    { method: 'GET', url: '/api/v1/llm/runs?connectionId=c' },
    { method: 'GET', url: '/api/v1/llm/runs/r1' },
    { method: 'GET', url: '/api/v1/llm/runs/r1/prompt' },
    { method: 'GET', url: '/api/v1/llm/runs/r1/diff' },
    { method: 'POST', url: '/api/v1/llm/runs/r1/apply', payload: { accepted: [] } },
  ];

  it('Editor and Viewer get 403 on every route', async () => {
    for (const user of [t.users.editor, t.users.viewer]) {
      for (const route of ROUTES) {
        const res = await t.app.inject({
          method: route.method,
          url: route.url,
          headers: asUser(user),
          ...(route.payload !== undefined ? { payload: route.payload } : {}),
        });
        expect(res.statusCode, `${route.method} ${route.url}`).toBe(403);
        expect(res.json().error.details.permission).toBe('system:llm:run');
      }
    }
  });

  it('anonymous requests get 401', async () => {
    const res = await t.app.inject({ method: 'GET', url: '/api/v1/llm/config' });
    expect(res.statusCode).toBe(401);
  });

  it('Admin and Super-Admin are allowed (not 403)', async () => {
    for (const user of [t.users.admin, t.users.superAdmin]) {
      const res = await t.app.inject({ method: 'GET', url: '/api/v1/llm/config', headers: asUser(user) });
      expect(res.statusCode).toBe(200);
    }
  });
});

describe('llm routes — config (acceptance #10)', () => {
  let t: Harness;
  beforeEach(async () => {
    t = await buildHarness();
  });
  afterEach(async () => {
    await t.app.close();
    await t.meta.db.destroy();
  });

  it('GET returns registry defaults with no key on a fresh install', async () => {
    const res = await t.app.inject({ method: 'GET', url: '/api/v1/llm/config', headers: asUser(t.users.admin) });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body).toMatchObject({ provider: null, model: null, apiKeySet: false, apiKeyLast4: null });
    expect(body).not.toHaveProperty('apiKey');
  });

  it('PUT rejects a cloud-metadata baseUrl (SSRF guard, security review 2026-07-23)', async () => {
    const res = await t.app.inject({
      method: 'PUT',
      url: '/api/v1/llm/config',
      headers: asUser(t.users.admin),
      payload: { provider: 'openai-compatible', model: 'x', baseUrl: 'http://169.254.169.254' },
    });
    expect(res.statusCode).toBe(422);
    // The bad value was never stored.
    expect(await settingsRepo(t.meta).get('llm.baseUrl')).toBeNull();
  });

  it('PUT encrypts the key at rest; GET returns apiKeySet + last-4 only, never the key', async () => {
    const secretKey = 'sk-ant-SUPERSECRET1234';
    const put = await t.app.inject({
      method: 'PUT',
      url: '/api/v1/llm/config',
      headers: asUser(t.users.admin),
      payload: { provider: 'anthropic', model: 'claude-x', apiKey: secretKey },
    });
    expect(put.statusCode).toBe(200);
    const putBody = put.json();
    // The reply never carries the key, only presence + last-4.
    expect(putBody).not.toHaveProperty('apiKey');
    expect(putBody.apiKeySet).toBe(true);
    expect(putBody.apiKeyLast4).toBe('1234');
    expect(JSON.stringify(putBody)).not.toContain(secretKey);

    // Stored value is an AES-256-GCM token, not the plaintext (acceptance #10).
    const stored = await settingsRepo(t.meta).get('llm.apiKey');
    expect(stored).not.toBeNull();
    expect(stored).toMatch(/^enc:v1:/);
    expect(stored).not.toContain(secretKey);
    // …and it decrypts back to the original.
    expect(t.keyCrypto.decrypt(stored as string)).toBe(secretKey);

    // GET never returns the key either.
    const get = await t.app.inject({ method: 'GET', url: '/api/v1/llm/config', headers: asUser(t.users.admin) });
    const getBody = get.json();
    expect(getBody).toMatchObject({ provider: 'anthropic', model: 'claude-x', apiKeySet: true, apiKeyLast4: '1234' });
    expect(JSON.stringify(getBody)).not.toContain(secretKey);
  });

  it('PUT audits the change without leaking the key', async () => {
    const secretKey = 'sk-ant-DONT-LEAK-ME-9999';
    await t.app.inject({
      method: 'PUT',
      url: '/api/v1/llm/config',
      headers: asUser(t.users.admin),
      payload: { provider: 'openai', apiKey: secretKey },
    });
    const entries = await auditRepo(t.meta).list({ category: 'llm' });
    const entry = entries.find((e) => e.action === 'llm.config.update');
    expect(entry).toBeDefined();
    expect(entry?.actorId).toBe(t.users.admin.id);
    expect(JSON.stringify(entry?.changes)).not.toContain(secretKey);
    expect((entry?.changes?.after as { apiKeySet?: boolean }).apiKeySet).toBe(true);
  });

  it('an empty-string apiKey clears the stored key', async () => {
    await t.app.inject({
      method: 'PUT',
      url: '/api/v1/llm/config',
      headers: asUser(t.users.admin),
      payload: { provider: 'anthropic', apiKey: 'sk-first' },
    });
    await t.app.inject({
      method: 'PUT',
      url: '/api/v1/llm/config',
      headers: asUser(t.users.admin),
      payload: { provider: 'anthropic', apiKey: '' },
    });
    const get = await t.app.inject({ method: 'GET', url: '/api/v1/llm/config', headers: asUser(t.users.admin) });
    expect(get.json().apiKeySet).toBe(false);
  });

  it('POST /config/test pings the active provider (never the key)', async () => {
    await t.app.inject({
      method: 'PUT',
      url: '/api/v1/llm/config',
      headers: asUser(t.users.admin),
      payload: { provider: 'anthropic', model: 'claude-x', apiKey: 'sk-test' },
    });
    const res = await t.app.inject({ method: 'POST', url: '/api/v1/llm/config/test', headers: asUser(t.users.admin) });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ ok: true, model: 'claude-x', latencyMs: 12, error: null });
  });

  it('POST /config/assistant-test runs the saved model through one small turn, and names why it did not pass', async () => {
    await t.app.inject({
      method: 'PUT',
      url: '/api/v1/llm/config',
      headers: asUser(t.users.admin),
      payload: { provider: 'anthropic', model: 'claude-x', apiKey: 'sk-test' },
    });
    // This file's stand-in answers `{}` to everything: a model that never answers in the reply format.
    const res = await t.app.inject({ method: 'POST', url: '/api/v1/llm/config/assistant-test', headers: asUser(t.users.admin) });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toMatchObject({ ok: false, model: 'claude-x', failure: 'format', rounds: 3, message: null });
    expect(res.body).not.toContain('sk-test');
  });

  it('POST /config/assistant-test is a 409 when no provider is configured', async () => {
    const res = await t.app.inject({ method: 'POST', url: '/api/v1/llm/config/assistant-test', headers: asUser(t.users.admin) });
    expect(res.statusCode).toBe(409);
  });

  it('POST /config/test is a 409 when no provider is configured', async () => {
    const res = await t.app.inject({ method: 'POST', url: '/api/v1/llm/config/test', headers: asUser(t.users.admin) });
    expect(res.statusCode).toBe(409);
  });

  it('GET /models returns the active provider models', async () => {
    await t.app.inject({
      method: 'PUT',
      url: '/api/v1/llm/config',
      headers: asUser(t.users.admin),
      payload: { provider: 'anthropic', apiKey: 'sk-test' },
    });
    const res = await t.app.inject({ method: 'GET', url: '/api/v1/llm/models', headers: asUser(t.users.admin) });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ models: [{ id: 'claude-x', label: 'Claude X' }], source: 'live' });
  });
});

/**
 * The loopback policy on `llm.baseUrl` under a PRODUCTION env — the only place
 * `outboundGuardOpts` does anything, and previously untested at any layer
 * (`connections-unit.test.ts` covers `guardOutboundUrl` itself, but always with
 * an explicit `blockLoopback`, never through the route with `NODE_ENV` set).
 *
 * `NODE_ENV` is stubbed BEFORE the harness is built, because `buildServer` reads
 * it once for `exposeInternalErrors`; the guard itself reads it per call.
 */
describe('llm routes — baseUrl loopback policy under NODE_ENV=production', () => {
  let t: Harness;
  beforeEach(async () => {
    vi.stubEnv('NODE_ENV', 'production');
    t = await buildHarness();
  });
  afterEach(async () => {
    await t.app.close();
    await t.meta.db.destroy();
    vi.unstubAllEnvs();
  });

  const OLLAMA_DEFAULT = 'http://localhost:11434';

  /** PUT /config as the admin. */
  async function putConfig(payload: InjectPayload) {
    return t.app.inject({ method: 'PUT', url: '/api/v1/llm/config', headers: asUser(t.users.admin), payload });
  }

  it('saves Ollama on its loopback default — the provider that IS loopback', async () => {
    const res = await putConfig({ provider: 'ollama', model: 'llama3', baseUrl: OLLAMA_DEFAULT });
    expect(res.statusCode).toBe(200);
    expect(await settingsRepo(t.meta).get('llm.baseUrl')).toBe(OLLAMA_DEFAULT);
    expect(res.json()).toMatchObject({ provider: 'ollama', baseUrl: OLLAMA_DEFAULT });
  });

  it.each(['http://127.0.0.1:11434', 'http://[::1]:11434', 'http://127.9.9.9:11434'])(
    'allows Ollama on any loopback spelling (%s)',
    async (baseUrl) => {
      expect((await putConfig({ provider: 'ollama', model: 'llama3', baseUrl })).statusCode).toBe(200);
    },
  );

  it('still refuses a loopback baseUrl for openai-compatible — the arbitrary-URL provider', async () => {
    const res = await putConfig({ provider: 'openai-compatible', model: 'x', baseUrl: OLLAMA_DEFAULT });
    expect(res.statusCode).toBe(422);
    expect(res.json().error.message).toContain('Loopback');
    // Nothing was persisted: the guard runs before the first write, so a refused
    // save cannot leave `llm.provider` pointing at the PREVIOUS baseUrl.
    const settings = settingsRepo(t.meta);
    expect(await settings.get('llm.provider')).toBeNull();
    expect(await settings.get('llm.model')).toBeNull();
    expect(await settings.get('llm.baseUrl')).toBeNull();
  });

  it('refuses cloud metadata even for Ollama — the carve-out is loopback, not the whole guard', async () => {
    const res = await putConfig({ provider: 'ollama', baseUrl: 'http://169.254.169.254' });
    expect(res.statusCode).toBe(422);
    expect(res.json().error.message).toContain('blocked address');
    expect(await settingsRepo(t.meta).get('llm.baseUrl')).toBeNull();
  });

  it('leaves a remote baseUrl for openai-compatible working', async () => {
    const res = await putConfig({ provider: 'openai-compatible', model: 'x', baseUrl: 'https://api.groq.com/openai/v1' });
    expect(res.statusCode).toBe(200);
  });

  it('resolves a stored Ollama loopback baseUrl (POST /config/test does not 422)', async () => {
    await putConfig({ provider: 'ollama', model: 'llama3', baseUrl: OLLAMA_DEFAULT });
    const res = await t.app.inject({
      method: 'POST',
      url: '/api/v1/llm/config/test',
      headers: asUser(t.users.admin),
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ ok: true, error: null });
  });

  it('refuses at RESOLVE time when the provider is flipped off Ollama under the stored loopback URL', async () => {
    await putConfig({ provider: 'ollama', model: 'llama3', baseUrl: OLLAMA_DEFAULT });
    // A body with no `baseUrl` field never reaches the write-time guard, so the
    // loopback URL survives the flip; the resolve-time re-check is what stops it.
    expect((await putConfig({ provider: 'openai-compatible', model: 'x' })).statusCode).toBe(200);
    expect(await settingsRepo(t.meta).get('llm.baseUrl')).toBe(OLLAMA_DEFAULT);

    const res = await t.app.inject({
      method: 'POST',
      url: '/api/v1/llm/config/test',
      headers: asUser(t.users.admin),
    });
    expect(res.statusCode).toBe(422);
    expect(res.json().error.message).toContain('Loopback');
  });
});

describe('llm routes — runs', () => {
  let t: Harness;
  beforeEach(async () => {
    t = await buildHarness();
  });
  afterEach(async () => {
    await t.app.close();
    await t.meta.db.destroy();
  });

  it('POST /runs (byo) returns an awaiting run + prompt, with provider/model NULL', async () => {
    const res = await t.app.inject({
      method: 'POST',
      url: '/api/v1/llm/runs',
      headers: asUser(t.users.admin),
      payload: { connectionId: t.connectionId, path: 'byo', locales: ['en_US'] },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.run.mode).toBe('byo');
    expect(body.run.status).toBe('awaiting_response');
    expect(body.run.provider).toBeNull();
    expect(body.run.model).toBeNull();
    expect(body.prompt.chunks.length).toBeGreaterThan(0);
    expect(body.prompt.chunks[0].byo).toContain('=== SYSTEM ===');
    expect(body.prompt.tokenEstimate).toBeGreaterThan(0);
  });

  it('POST /runs without an introspected snapshot is a 409', async () => {
    const other = await connectionsRepo(t.meta, testDsnCrypto).create({
      name: 'empty',
      engine: 'postgres',
      introspectDsn: 'postgres://ro@localhost/empty',
    });
    const res = await t.app.inject({
      method: 'POST',
      url: '/api/v1/llm/runs',
      headers: asUser(t.users.admin),
      payload: { connectionId: other.id, path: 'byo' },
    });
    expect(res.statusCode).toBe(409);
  });

  it('POST /runs (provider) is a 409 until a provider is configured, then records it', async () => {
    const denied = await t.app.inject({
      method: 'POST',
      url: '/api/v1/llm/runs',
      headers: asUser(t.users.admin),
      payload: { connectionId: t.connectionId, path: 'provider' },
    });
    expect(denied.statusCode).toBe(409);

    await t.app.inject({
      method: 'PUT',
      url: '/api/v1/llm/config',
      headers: asUser(t.users.admin),
      payload: { provider: 'anthropic', model: 'claude-x', apiKey: 'sk-test' },
    });
    const ok = await t.app.inject({
      method: 'POST',
      url: '/api/v1/llm/runs',
      headers: asUser(t.users.admin),
      payload: { connectionId: t.connectionId, path: 'provider' },
    });
    expect(ok.statusCode).toBe(201);
    expect(ok.json().run).toMatchObject({ mode: 'provider', status: 'draft', provider: 'anthropic', model: 'claude-x' });
  });

  it('POST /runs/:id/execute enqueues the llm-run job for a draft provider run (202)', async () => {
    await t.app.inject({
      method: 'PUT',
      url: '/api/v1/llm/config',
      headers: asUser(t.users.admin),
      payload: { provider: 'anthropic', model: 'claude-x', apiKey: 'sk-test' },
    });
    const created = await t.app.inject({
      method: 'POST',
      url: '/api/v1/llm/runs',
      headers: asUser(t.users.admin),
      payload: { connectionId: t.connectionId, path: 'provider' },
    });
    const runId = created.json().run.id;
    const exec = await t.app.inject({
      method: 'POST',
      url: `/api/v1/llm/runs/${runId}/execute`,
      headers: asUser(t.users.admin),
    });
    expect(exec.statusCode).toBe(202);
    expect(exec.json()).toEqual({ jobId: 'job_test' });
  });

  it('POST /runs/:id/execute rejects a BYO run (409)', async () => {
    const { id } = await createByoRun(t);
    const res = await t.app.inject({ method: 'POST', url: `/api/v1/llm/runs/${id}/execute`, headers: asUser(t.users.admin) });
    expect(res.statusCode).toBe(409);
  });

  it('POST /runs/:id/response validates a clean paste → validated', async () => {
    const { id } = await createByoRun(t);
    const res = await t.app.inject({
      method: 'POST',
      url: `/api/v1/llm/runs/${id}/response`,
      headers: asUser(t.users.admin),
      payload: { text: validResponse(id) },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.validation.ok).toBe(true);
    expect(body.validation.errors).toEqual([]);
    expect(body.run.status).toBe('validated');
    expect(body.run.validationStatus).toBe('valid');
  });

  it('POST /runs/:id/response keeps a fatal paste awaiting_response with errors preserved', async () => {
    const { id } = await createByoRun(t);
    const res = await t.app.inject({
      method: 'POST',
      url: `/api/v1/llm/runs/${id}/response`,
      headers: asUser(t.users.admin),
      payload: { text: 'this is not json {' },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.validation.ok).toBe(false);
    expect(body.validation.errors.length).toBeGreaterThan(0);
    expect(body.run.status).toBe('awaiting_response');
    expect(Array.isArray(body.run.validationErrors)).toBe(true);
  });

  it('GET /runs lists a connection’s runs; GET /runs/:id returns detail', async () => {
    const { id } = await createByoRun(t);
    const list = await t.app.inject({
      method: 'GET',
      url: `/api/v1/llm/runs?connectionId=${t.connectionId}`,
      headers: asUser(t.users.admin),
    });
    expect(list.statusCode).toBe(200);
    expect(list.json().runs.map((r: { id: string }) => r.id)).toContain(id);

    const detail = await t.app.inject({ method: 'GET', url: `/api/v1/llm/runs/${id}`, headers: asUser(t.users.admin) });
    expect(detail.statusCode).toBe(200);
    expect(detail.json()).toMatchObject({ id, review: null });
    expect(detail.json()).toHaveProperty('validationErrors');
  });

  /*
   * The regression: a direct run that fails at the PROVIDER stores a
   * `ProviderRunError` in `validation_errors` — no `severity`, no `path` —
   * and the detail DTO admitted only the validation shape, so this route
   * answered `FST_ERR_RESPONSE_SERIALIZATION` (500) for every failed direct
   * run. The browser rendered that 500's message, "Response doesn't match the
   * schema", as the enrichment's own failure, which read as the MODEL having
   * misbehaved and buried the real cause (2026-09-11).
   */
  it('GET /runs/:id returns a provider failure rather than failing to serialize', async () => {
    const { id } = await createByoRun(t);
    await createRunService({ meta: t.meta }).markFailed(id, {
      errors: [
        {
          kind: 'provider',
          provider: 'anthropic',
          code: 'http',
          message: 'anthropic: HTTP 400 — `temperature` is deprecated for this model.',
        },
      ],
    });

    const res = await t.app.inject({ method: 'GET', url: `/api/v1/llm/runs/${id}`, headers: asUser(t.users.admin) });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { status: string; validationErrors: { message: string }[] };
    expect(body.status).toBe('failed');
    // The cause has to survive the round-trip — it is the only actionable text.
    expect(body.validationErrors[0]?.message).toContain('deprecated for this model');
  });

  it('GET /runs/:id drops an unreadable stored error rather than failing the response', async () => {
    const { id } = await createByoRun(t);
    await createRunService({ meta: t.meta }).markFailed(id, {
      // A row written by some other version of the server: neither known shape.
      errors: [{ nonsense: true } as unknown as ProviderRunError],
    });

    const res = await t.app.inject({ method: 'GET', url: `/api/v1/llm/runs/${id}`, headers: asUser(t.users.admin) });
    expect(res.statusCode).toBe(200);
    expect(res.json().validationErrors).toBeNull();
  });

  it('GET /runs/:id is a 404 for an unknown run', async () => {
    const res = await t.app.inject({ method: 'GET', url: '/api/v1/llm/runs/nope', headers: asUser(t.users.admin) });
    expect(res.statusCode).toBe(404);
  });

  it('GET /runs/:id/prompt re-downloads the prompt chunks', async () => {
    const { id } = await createByoRun(t);
    const res = await t.app.inject({ method: 'GET', url: `/api/v1/llm/runs/${id}/prompt`, headers: asUser(t.users.admin) });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.promptVersion).toBe('adminium.prompt/v1.2');
    expect(body.chunks[0].byo).toContain('=== USER ===');
  });

  it('GET /runs/:id/diff is a 409 before validation, then returns the diff', async () => {
    const { id } = await createByoRun(t);
    const early = await t.app.inject({ method: 'GET', url: `/api/v1/llm/runs/${id}/diff`, headers: asUser(t.users.admin) });
    expect(early.statusCode).toBe(409);

    await t.app.inject({
      method: 'POST',
      url: `/api/v1/llm/runs/${id}/response`,
      headers: asUser(t.users.admin),
      payload: { text: validResponse(id) },
    });
    const diff = await t.app.inject({ method: 'GET', url: `/api/v1/llm/runs/${id}/diff`, headers: asUser(t.users.admin) });
    expect(diff.statusCode).toBe(200);
    expect(Array.isArray(diff.json().diff)).toBe(true);
    expect(diff.json().diff.length).toBeGreaterThan(0);
    const labelRow = diff.json().diff.find((d: { id: string }) => d.id === 'label:public.orders');
    expect(labelRow).toBeDefined();
  });

  it('POST /runs/:id/apply applies accepted suggestions and terminates the run', async () => {
    const id = await validatedRun(t);
    const diff = await t.app.inject({ method: 'GET', url: `/api/v1/llm/runs/${id}/diff`, headers: asUser(t.users.admin) });
    const accepted = (diff.json().diff as { id: string; status: string }[])
      .filter((d) => d.status === 'conflict' || d.status === 'llm-new' || d.status === 'agree')
      .map((d) => d.id);

    const res = await t.app.inject({
      method: 'POST',
      url: `/api/v1/llm/runs/${id}/apply`,
      headers: asUser(t.users.admin),
      payload: { accepted },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(['applied', 'partially_applied']).toContain(body.run.status);
    expect(body.counts).toHaveProperty('overrides');
    expect(body.review.accepted.length + body.review.rejected.length).toBeGreaterThan(0);

    // Audit entry recorded (category llm).
    const entries = await auditRepo(t.meta).list({ category: 'llm' });
    expect(entries.some((e) => e.action === 'llm.run.apply')).toBe(true);

    // Re-applying the terminal run is a 409 (immutable).
    const again = await t.app.inject({
      method: 'POST',
      url: `/api/v1/llm/runs/${id}/apply`,
      headers: asUser(t.users.admin),
      payload: { accepted },
    });
    expect(again.statusCode).toBe(409);
  });

  it('POST /runs/:id/apply returns a working undo token that reverts the apply', async () => {
    const id = await validatedRun(t);
    const diff = await t.app.inject({ method: 'GET', url: `/api/v1/llm/runs/${id}/diff`, headers: asUser(t.users.admin) });
    const accepted = (diff.json().diff as { id: string; status: string }[])
      .filter((d) => d.status === 'conflict' || d.status === 'llm-new' || d.status === 'agree')
      .map((d) => d.id);

    const apply = await t.app.inject({
      method: 'POST',
      url: `/api/v1/llm/runs/${id}/apply`,
      headers: asUser(t.users.admin),
      payload: { accepted },
    });
    expect(apply.statusCode).toBe(200);
    const token = apply.json().undoToken as string | null;
    // The apply wrote overrides, so a revert token must be present (the toast's Undo).
    expect(typeof token).toBe('string');
    expect(token).not.toBe('');
    expect((await llmOverridesRepo(t.meta).listForConnection(t.connectionId)).length).toBeGreaterThan(0);

    const undo = await t.app.inject({
      method: 'POST',
      url: `/api/v1/llm/runs/${id}/undo/${token}`,
      headers: asUser(t.users.admin),
    });
    expect(undo.statusCode).toBe(200);
    expect(undo.json().overrides).toBeGreaterThan(0);
    // The apply's overrides are gone; the audit trail records the undo.
    expect(await llmOverridesRepo(t.meta).listForConnection(t.connectionId)).toEqual([]);
    const entries = await auditRepo(t.meta).list({ category: 'llm' });
    expect(entries.some((e) => e.action === 'llm.run.undo')).toBe(true);

    // The token is single-use — a second undo is a 404.
    const twice = await t.app.inject({
      method: 'POST',
      url: `/api/v1/llm/runs/${id}/undo/${token}`,
      headers: asUser(t.users.admin),
    });
    expect(twice.statusCode).toBe(404);
  });
});

// ── A refused run undo keeps its token ───────────────────────────────────────
// The token is read first and spent only when the undo goes ahead, as the
// record undo does: a stranger, a wrong run id or a lost permission leaves it
// for the person who applied the run.

describe('llm routes — a refused run undo keeps its token', () => {
  let t: Harness;
  beforeEach(async () => {
    t = await buildHarness();
  });
  afterEach(async () => {
    await t.app.close();
    await t.meta.db.destroy();
  });

  /** A run applied by the admin, and its undo token. */
  async function appliedRun(): Promise<{ id: string; token: string }> {
    const id = await validatedRun(t);
    const diff = await t.app.inject({ method: 'GET', url: `/api/v1/llm/runs/${id}/diff`, headers: asUser(t.users.admin) });
    const accepted = (diff.json().diff as { id: string; status: string }[])
      .filter((d) => d.status === 'conflict' || d.status === 'llm-new' || d.status === 'agree')
      .map((d) => d.id);
    const apply = await t.app.inject({ method: 'POST', url: `/api/v1/llm/runs/${id}/apply`, headers: asUser(t.users.admin), payload: { accepted } });
    expect(apply.statusCode, apply.body).toBe(200);
    const token = apply.json().undoToken as string;
    expect(typeof token).toBe('string');
    return { id, token };
  }
  const undo = (user: User, id: string, token: string) =>
    t.app.inject({ method: 'POST', url: `/api/v1/llm/runs/${id}/undo/${token}`, headers: asUser(user) });
  const overrides = async (): Promise<number> => (await llmOverridesRepo(t.meta).listForConnection(t.connectionId)).length;

  it('refuses somebody else, and the person who applied the run can still undo it', async () => {
    const { id, token } = await appliedRun();
    const before = await overrides();
    expect(before).toBeGreaterThan(0);
    const stranger = await undo(t.users.superAdmin, id, token);
    expect(stranger.statusCode, stranger.body).toBe(403);
    expect(await overrides()).toBe(before);
    expect((await undo(t.users.admin, id, token)).statusCode).toBe(200);
    expect(await overrides()).toBe(0);
  });

  it('refuses a wrong run id without spending the token', async () => {
    const { id, token } = await appliedRun();
    const other = await createByoRun(t);
    for (const wrong of [other.id, 'no-such-run']) {
      const refused = await undo(t.users.admin, wrong, token);
      expect(refused.statusCode, refused.body).toBe(404);
    }
    expect(await overrides()).toBeGreaterThan(0);
    expect((await undo(t.users.admin, id, token)).statusCode).toBe(200);
    expect(await overrides()).toBe(0);
  });

  it('refuses the applier who lost the permission, and does not spend the token', async () => {
    const { id, token } = await appliedRun();
    const roles = rolesRepo(t.meta);
    const admin = (await roles.findBySlug('admin'))!;
    await roles.removeFromUser(t.users.admin.id, admin.id);
    try {
      const refused = await undo(t.users.admin, id, token);
      expect(refused.statusCode, refused.body).toBe(403);
      expect(refused.json().error.details.permission).toBe('system:llm:run');
    } finally {
      await roles.assignToUser(t.users.admin.id, admin.id);
    }
    expect(await overrides()).toBeGreaterThan(0);
    expect((await undo(t.users.admin, id, token)).statusCode).toBe(200);
    expect(await overrides()).toBe(0);
  });

  it('is still used once: a second undo, or two at the same moment, lets one through', async () => {
    const first = await appliedRun();
    expect((await undo(t.users.admin, first.id, first.token)).statusCode).toBe(200);
    expect((await undo(t.users.admin, first.id, first.token)).statusCode).toBe(404);

    const second = await appliedRun();
    const both = await Promise.all([undo(t.users.admin, second.id, second.token), undo(t.users.admin, second.id, second.token)]);
    expect(both.map((r) => r.statusCode).sort()).toEqual([200, 404]);
    const undone = (await auditRepo(t.meta).list({ category: 'llm' })).filter((e) => e.action === 'llm.run.undo');
    expect(undone).toHaveLength(2);
  });
});

// ── The two run routes that used to be KNOWN GAPS ────────────────────────────
// `src/audit/coverage.ts` proves the marker exists; these prove the row does.

describe('llm routes — the run lifecycle leaves a trail (audit coverage)', () => {
  let t: Harness;
  beforeEach(async () => {
    t = await buildHarness();
  });
  afterEach(async () => {
    await t.app.close();
    await t.meta.db.destroy();
  });

  it('POST /runs audits the create — this is where the schema leaves the building', async () => {
    const { id } = await createByoRun(t);

    const entry = (await auditRepo(t.meta).list({ category: 'llm' })).find(
      (e) => e.action === 'llm.run.create',
    );
    expect(entry, 'creating a run builds a prompt out of the workspace schema').toBeDefined();
    expect(entry?.actorId).toBe(t.users.admin.id);
    expect(entry?.actorLabel).toBe(t.users.admin.name);
    expect(entry?.connectionId).toBe(t.connectionId);
    expect((entry?.changes?.after as { runId?: string }).runId).toBe(id);
  });

  it('a REFUSED create writes no row — an unknown connection is not an egress', async () => {
    const res = await t.app.inject({
      method: 'POST',
      url: '/api/v1/llm/runs',
      headers: asUser(t.users.admin),
      payload: { connectionId: 'con_nope', path: 'byo', locales: ['en_US'] },
    });
    expect(res.statusCode).toBe(409);
    const entries = await auditRepo(t.meta).list({ category: 'llm' });
    expect(entries.some((e) => e.action === 'llm.run.create')).toBe(false);
  });

  it('POST /runs/:id/response audits the paste, and never stores the pasted text', async () => {
    const { id } = await createByoRun(t);
    const text = validResponse(id);
    const res = await t.app.inject({
      method: 'POST',
      url: `/api/v1/llm/runs/${id}/response`,
      headers: asUser(t.users.admin),
      payload: { text },
    });
    expect(res.statusCode).toBe(200);

    const entry = (await auditRepo(t.meta).list({ category: 'llm' })).find(
      (e) => e.action === 'llm.run.response',
    );
    expect(entry, 'llm.run.apply acts on this text; its arrival needs a row too').toBeDefined();
    expect(entry?.actorId).toBe(t.users.admin.id);
    expect(entry?.connectionId).toBe(t.connectionId);
    const after = entry?.changes?.after as { runId?: string; bytes?: number };
    expect(after.runId).toBe(id);
    expect(after.bytes).toBe(text.length);
    // The size, not the payload: a whole schema proposal in the log would put
    // every column label in front of anyone with `system:audit:read`.
    expect(JSON.stringify(entry)).not.toContain('Customer orders.');
  });

  it('a REFUSED paste writes no row — a terminal run cannot receive one', async () => {
    const id = await validatedRun(t);
    const before = (await auditRepo(t.meta).list({ category: 'llm' })).filter(
      (e) => e.action === 'llm.run.response',
    ).length;

    // The run is already `validated`; a second paste is a 409 (immutable).
    const again = await t.app.inject({
      method: 'POST',
      url: `/api/v1/llm/runs/${id}/response`,
      headers: asUser(t.users.admin),
      payload: { text: validResponse(id) },
    });
    expect(again.statusCode).toBe(409);

    const after = (await auditRepo(t.meta).list({ category: 'llm' })).filter(
      (e) => e.action === 'llm.run.response',
    ).length;
    expect(after, 'a rejected paste must not read as one that landed').toBe(before);
  });
});

describe('llm routes — a model named by the environment', () => {
  let t: Harness;
  const ENVIRONMENT = { ADMINIUM_AI_ANTHROPIC_API_KEY: 'sk-ant-env-0001', ADMINIUM_AI_OLLAMA_BASE_URL: 'http://localhost:11434', ADMINIUM_AI_MODEL: 'anthropic/claude-env' };
  beforeEach(async () => {
    t = await buildHarness({ environment: ENVIRONMENT });
  });
  afterEach(async () => {
    await t.app.close();
  });

  const get = (url: string) => t.app.inject({ method: 'GET', url, headers: asUser(t.users.admin) });

  it('GET /connections lists them with the selected model, and no key nor any part of one', async () => {
    const res = await get('/api/v1/llm/connections');
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toEqual({
      connections: [
        { id: 'env:anthropic', provider: 'anthropic', source: 'environment', baseUrl: null, hasKey: true, model: 'claude-env' },
        { id: 'env:ollama', provider: 'ollama', source: 'environment', baseUrl: 'http://localhost:11434', hasKey: false, model: null },
      ],
      selected: 'anthropic/claude-env',
      shadowed: [],
    });
    expect(res.body).not.toContain('0001');
  });

  it('GET /config says the environment’s model is the one in use while nothing is saved, and stops saying so once something is', async () => {
    const fresh = (await get('/api/v1/llm/config')).json() as { provider: string | null; environment: { inUse: boolean; selected: string; connections: unknown[] } };
    expect(fresh.provider).toBeNull();
    expect(fresh.environment).toMatchObject({ inUse: true, selected: 'anthropic/claude-env' });
    expect(fresh.environment.connections).toHaveLength(2);

    await t.app.inject({ method: 'PUT', url: '/api/v1/llm/config', headers: asUser(t.users.admin), payload: { provider: 'openai', model: 'gpt-x', apiKey: 'sk-saved' } });
    const saved = (await get('/api/v1/llm/config')).json() as { provider: string; environment: { inUse: boolean } };
    expect(saved.provider).toBe('openai');
    expect(saved.environment.inUse).toBe(false);
    expect((await get('/api/v1/llm/connections')).json().connections.map((c: { id: string }) => c.id)).toEqual(['database', 'env:anthropic', 'env:ollama']);
  });

  it('GET /connections/:id/models lists one connection’s models, and 404s for one that is not there', async () => {
    const res = await get('/api/v1/llm/connections/env:anthropic/models');
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toEqual({ models: [{ id: 'claude-x', label: 'Claude X' }], source: 'live' });
    expect((await get('/api/v1/llm/connections/env:openai/models')).statusCode).toBe(404);
    expect((await get('/api/v1/llm/connections/..%2Fetc/models')).statusCode).toBe(422);
  });

  it('POST /runs (provider) is made for the environment’s model when nothing is saved', async () => {
    const res = await t.app.inject({
      method: 'POST',
      url: '/api/v1/llm/runs',
      headers: asUser(t.users.admin),
      payload: { connectionId: t.connectionId, path: 'provider' },
    });
    expect(res.statusCode, res.body).toBe(201);
    expect(res.json().run).toMatchObject({ mode: 'provider', provider: 'anthropic', model: 'claude-env' });
  });

  it('the connection routes are for whoever may run the AI assist, like the rest', async () => {
    expect((await t.app.inject({ method: 'GET', url: '/api/v1/llm/connections', headers: asUser(t.users.viewer) })).statusCode).toBe(403);
    expect((await t.app.inject({ method: 'GET', url: '/api/v1/llm/connections' })).statusCode).toBe(401);
  });
});
