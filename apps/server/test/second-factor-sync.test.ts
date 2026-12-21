// SPDX-License-Identifier: MIT
/**
 * A STAFF ROW'S SECOND FACTOR FOLLOWS THE PERSON, THROUGH THE SIGN-IN ROUTES (LA68), on every engine. The person
 * sets one up after their row is made (`POST /auth/2fa/enroll`, `/activate`) and the row says yes without anyone
 * writing it; they take it off (`/disable`) and it says no. On a real install the connection holds tables the view
 * does not resolve (the sample data ledger, a table hidden in Studio): one of them stopped the whole sync before,
 * so here a table of the app is hidden too.
 */
import { overridesRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { composeServer } from '../src/compose.js';
import { secondFactorTables, syncSecondFactor } from '../src/crud/second-factor.js';
import { createApplyService } from '../src/llm/apply-service.js';
import { createRunService } from '../src/llm/run-service.js';
import { factsViewFor } from '../src/routes/pages/column-facts.js';
import { adminPasswordHash, ADMIN_PASSWORD, enable2fa, sessionCookie, totpCode } from './auth-helpers.js';
import { makeEnv, TEST_SECRET } from './helpers.js';
import { installInvoicing, LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.5' }));

const id = { ref: 'id', type: 'int', role: 'pk' };
const manifest = {
  kind: 'app',
  manifestVersion: 1,
  key: 'school',
  name: 'School',
  version: '0.1.0',
  publisher: { id: 'adminium', name: 'Adminium' },
  license: 'MIT',
  description: { key: 'd', fallback: 'A school' },
  categories: ['crm'],
  compatibility: { minAdminiumVersion: '0.4.4' },
  requiredSchema: {
    prefixed: true,
    tables: [
      { ref: 'notes', columns: [id, { ref: 'body', type: 'text', maxLength: 80 }] },
      {
        ref: 'staff',
        columns: [
          id,
          { ref: 'name', type: 'text', maxLength: 80 },
          { ref: 'user_id', type: 'text', maxLength: 36, nullable: true, rules: { staff: true } },
          { ref: 'has_second_factor', type: 'bool', default: false, rules: { secondFactor: { user: 'user_id' } } },
        ],
      },
    ],
  },
  pages: [{ ref: 'staff', template: 'page-crud', title: { key: 't', fallback: 'Staff' }, nav: { group: 'school', icon: 'list', order: 1 }, bindings: { rows: 'staff' } }],
  frontends: [{ side: 'staff', kind: 'spa' }],
};

it('reads only the tables a request can name, each on its own, and passes over a connection it cannot read', async () => {
  const columns = (secondFactor: boolean) => [{ secondFactor: secondFactor ? { user: 'user_id' } : undefined }];
  const tables = [
    { id: 'ledger', system: false, excluded: true, columns: columns(true) },
    { id: 'adminium_users', system: true, columns: columns(true) },
    { id: 'broken', system: false, columns: columns(true) },
    { id: 'plain', system: false, columns: columns(false) },
    { id: 'staff', system: false, columns: columns(true) },
  ];
  const resolved: string[] = [];
  const skipped: string[] = [];
  const view = {
    model: { tables },
    table: (tableId: string) => {
      resolved.push(tableId);
      if (tableId !== 'staff') throw new Error(`Unknown table "${tableId}".`);
      return { id: tableId } as never;
    },
  } as never;
  expect(secondFactorTables(view, () => ({ secondFactors: [{ column: 'has_second_factor', user: 'user_id' }] }), (tableId) => skipped.push(tableId))).toEqual([
    { id: 'staff', secondFactors: [{ column: 'has_second_factor', user: 'user_id' }] },
  ]);
  expect([resolved, skipped]).toEqual([['broken', 'staff'], ['broken']]);
  const passed: string[] = [];
  const written = await syncSecondFactor(
    {
      connections: async () => ['down', 'up'],
      tables: async (connectionId) => (connectionId === 'down' ? Promise.reject(new Error('offline')) : []),
      db: async () => Promise.reject(new Error('never asked')),
    },
    'usr_1',
    true,
    (connectionId) => passed.push(connectionId),
  );
  expect([written, passed]).toEqual([0, ['down']]);
});

describe.each(LEGS)('a staff row’s second factor through the sign-in routes — %s', (dialect, available) => {
  let h: InvoicingHarness;
  let app: Awaited<ReturnType<typeof composeServer>>['app'];
  let factor: (row: unknown) => Promise<boolean>;

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, manifest);
    const w = await writerFor(h, 'UTC');
    // A table of the connection the view does not resolve, as the sample data ledger is on every install with a sample.
    await overridesRepo(h.meta).create({ connectionId: h.connectionId, op: 'table.exclude', tableName: w.targetOf('notes').table.id, columnName: null, value: { excluded: true }, origin: 'user' } as never);
    const view = await factsViewFor(h.meta, h.connectionId);
    expect(view?.model.tables.find((table) => table.excluded === true), 'the hidden table is in the view').toBeDefined();
    factor = async (row) => {
      const [found] = await h.rows(`SELECT has_second_factor AS f FROM ${h.real('staff')} WHERE id = ${String(row)}`);
      const value = found!['f'];
      return value === true || value === 1 || value === '1';
    };
    const runService = createRunService({ meta: h.meta });
    const composed = await composeServer({
      env: makeEnv({ HOST: '127.0.0.1', ADMINIUM_SECRET: TEST_SECRET, ADMINIUM_DATA_DIR: h.dataDir }),
      metaStore: { meta: h.meta, url: 'sqlite::memory:', engine: 'sqlite', source: 'embedded', close: async () => Promise.resolve() },
      manager: h.manager,
      runService,
      applyService: createApplyService({ meta: h.meta, runService }),
      allowed: null,
      logger: false,
      telemetry: false,
    });
    await composed.app.ready();
    await composed.jobs.worker.stop();
    composed.jobs.scheduler.stop();
    app = composed.app;
  }, 240_000);

  afterAll(async () => {
    if (!available) return;
    await app?.close();
    await h?.close();
  });

  it.skipIf(!available)('says yes once the person sets one up after their row is made, and no once they take it off — nobody writing the row', async () => {
    const ana = await usersRepo(h.meta).create({ email: `ana.${dialect}@school.dev`, name: 'Ana', passwordHash: await adminPasswordHash() });
    const row = await (await writerFor(h, 'UTC')).create('staff', { name: 'Ana', user_id: ana.id });
    expect(await factor(row['id'])).toBe(false);
    const signedIn = await app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: '10.68.0.1', payload: { email: `ana.${dialect}@school.dev`, password: ADMIN_PASSWORD } });
    expect(signedIn.statusCode, signedIn.body).toBe(200);
    const cookie = sessionCookie(signedIn.headers['set-cookie']);
    const { secret } = await enable2fa(app as never, cookie);
    expect(await factor(row['id'])).toBe(true);
    const off = await app.inject({ method: 'POST', url: '/api/v1/auth/2fa/disable', headers: { cookie }, payload: { password: ADMIN_PASSWORD, code: totpCode(secret) } });
    expect(off.statusCode, off.body).toBe(200);
    expect(await factor(row['id'])).toBe(false);
  });
});
