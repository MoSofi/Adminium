// SPDX-License-Identifier: MIT
/**
 * What a public demo lets a visitor do (`demo/allowed.ts`), held against the
 * routes this server really has: a line that names no route is a mistake, and
 * a route that comes in under one of the wide lines is read here first.
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { firstRun } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { openRuntime } from '../src/cli/runtime.js';
import { composeServer, type ComposedServer } from '../src/compose.js';
import { DEMO_ALLOWED, demoUse } from '../src/demo/allowed.js';
import { demoWithholds } from '../src/demo/rights.js';
import { makeEnv, routeTable } from './helpers.js';

const WRITES = ['POST', 'PUT', 'PATCH', 'DELETE'];
let dir: string;
let composed: ComposedServer;
let close: () => Promise<void>;
/** Every write this server has, as `METHOD /its/:pattern`. */
let writes: string[];

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'demo-allowed-'));
  const env = makeEnv({ ADMINIUM_DATA_DIR: dir, ADMINIUM_PUBLIC_API_ORIGINS: 'https://shop.example.com', HOST: '127.0.0.1', ADMINIUM_SCHEDULER: 'off' });
  const runtime = await openRuntime(env);
  await firstRun(runtime.metaStore.meta);
  composed = await composeServer({ env, metaStore: runtime.metaStore, manager: runtime.manager, runService: runtime.runService, applyService: runtime.applyService, allowed: runtime.allowed, logger: false });
  await composed.app.ready();
  close = async () => {
    await composed.app.close();
    await runtime.close();
  };
  writes = [...routeTable(composed.app)].flatMap(([path, methods]) => [...methods].filter((method) => WRITES.includes(method)).map((method) => `${method} ${path}`)).sort();
}, 60_000);
afterAll(async () => {
  await close();
  await rm(dir, { recursive: true, force: true });
});

const plain = (route: string): string => route.replace(/:[^/]+/g, ':');
const useOf = (route: string) => demoUse(route.slice(0, route.indexOf(' ')), route.slice(route.indexOf(' ') + 1));

describe('the list', () => {
  it('names routes this server has, every line', () => {
    const have = writes.map(plain);
    const missing = [...DEMO_ALLOWED.keys()].filter((entry) => (entry.endsWith('/**') ? !have.some((route) => route.startsWith(entry.slice(0, -2))) : !have.includes(entry)));
    expect(missing).toEqual([]);
  });

  it('lets in these and no other: a new write is locked until somebody has put it here', () => {
    expect(writes.filter((route) => useOf(route) !== null).map((route) => `${useOf(route) ?? ''} ${plain(route)}`)).toMatchSnapshot();
  });

  it('refuses the setup, AI, packages, and what reaches people or other services', () => {
    for (const route of [
      'POST /api/v1/connections',
      'POST /api/v1/apps/install',
      'POST /api/v1/add-ons/upload',
      'POST /api/v1/automations',
      'PUT /api/v1/settings/email',
      'POST /api/v1/users',
      'POST /api/v1/auth/forgot-password',
      'POST /api/v1/me/password',
      'POST /api/v1/assistant/turns',
      'POST /api/v1/imports',
      'DELETE /api/v1/pages/:id',
    ]) {
      expect(useOf(route), route).toBeNull();
    }
    expect(demoUse('POST', undefined)).toBeNull();
    expect(demoUse('POST', '/api/v1/database')).toBeNull();
  });
});

describe('the rights withheld', () => {
  it('withholds the setup and the page editors, and keeps records and reading', () => {
    for (const right of ['system:settings:manage', 'system:users:manage', 'system:made-later:manage', 'system:schema:ddl', 'page:pg_1:edit', 'page:*:edit']) expect(demoWithholds(right), right).toBe(true);
    for (const right of ['system:audit:read', 'system:payments:refund', 'page:pg_1:view', 'table:c1:orders:delete', 'table:c1:orders:update']) expect(demoWithholds(right), right).toBe(false);
  });
});
