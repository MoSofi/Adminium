// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHO SEES WHICH EARNINGS (plan 92, O6), ON EVERY ENGINE.
 *
 * An instructor or an affiliate reads only their own lines, statements and
 * payee row, through the app's own role: the app keeps a row for each of its
 * staff (`staff`) linked to their payee (`rules.addOnLink`), and its role
 * reaches the add-on's rows through that row (`host`). Finance, the add-on's
 * own role, reads them all. Nobody writes a line: not the instructor, not
 * finance. A payee changes only their own contact and tax details.
 */
import { parseDatabaseModel } from '@adminium/engine';
import { rolesRepo, snapshotsRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { recordDeciderTrust } from '../../../src/add-ons/decider-trust.js';
import { roleSlugFor } from '../../../src/apps/manifest-roles.js';
import { composeServer, type ComposedServer } from '../../../src/compose.js';
import { createApplyService } from '../../../src/llm/apply-service.js';
import { createRunService } from '../../../src/llm/run-service.js';
import { addOnHarness, type Harness } from '../../app-add-ons.helpers.js';
import { adminPasswordHash, ADMIN_PASSWORD, sessionCookie } from '../../auth-helpers.js';
import { makeEnv, TEST_SECRET } from '../../helpers.js';
import { LEGS } from '../../invoicing-install.helpers.js';
import { builtAddOn } from '../harness.js';

// The floor of a role's reach through the app's rows (`rows.host`, LA18): this server is the release that brings it.
vi.mock('../../../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.16' }));

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- a reply read freely

const earnings = builtAddOn('earnings');
const pk = { ref: 'id', type: 'int', role: 'pk' } as const;
const L = (en: string) => Object.fromEntries(['en-US', 'de-DE', 'fr-FR', 'cs-CZ', 'da-DK', 'zh-CN', 'zh-TW', 'ar-EG'].map((tag) => [tag, en]));
const own = (via?: string) => ({ reach: 'own', host: { table: 'staff', column: 'payee_id', ...(via === undefined ? {} : { via }) } });

/** A school whose staff are linked to their payees, and whose instructor role reaches their own earnings. */
function school(): Doc {
  return {
    manifestVersion: 1,
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    kind: 'app',
    key: 'school',
    name: 'School',
    version: '1.0.0',
    description: { key: 'school.desc', fallback: 'A school.' },
    categories: ['crm'],
    compatibility: { minAdminiumVersion: '0.4.0-rc.16', engines: ['postgres', 'mysql', 'sqlite'] },
    pages: [{ ref: 'staff', template: 'page-crud', title: { key: 'school.staff', fallback: 'Staff' }, nav: { group: 'school', icon: 'users', order: 1 }, bindings: { rows: 'staff' } }],
    frontends: [{ side: 'staff', kind: 'spa' }],
    requiredSchema: {
      prefixed: true,
      tables: [
        {
          ref: 'staff',
          belongs: [{ column: 'user_id' }],
          columns: [
            pk,
            { ref: 'name', type: 'text', maxLength: 80 },
            { ref: 'user_id', type: 'text', maxLength: 64, nullable: true, rules: { staff: true } },
            { ref: 'payee_id', type: 'int', nullable: true, rules: { addOnLink: { addOn: 'earnings', table: 'payees' } } },
          ],
        },
      ],
    },
    roles: [
      {
        key: 'instructor',
        name: 'Instructor',
        permissions: ['app:@:staff', 'table:@staff:read'],
        limits: { staff: { rows: { read: { reach: 'own' } } } },
        tables: [
          { addOn: 'earnings', table: 'payees', actions: ['read', 'update'], limit: { rows: { read: own(), update: own() } } },
          { addOn: 'earnings', table: 'lines', actions: ['read'], limit: { rows: { read: own('payee_id') } } },
          { addOn: 'earnings', table: 'statements', actions: ['read'], limit: { rows: { read: own('payee_id') } } },
        ],
      },
    ],
    addOns: { suggests: [{ key: 'earnings', range: '>=1.0.0', checked: false, reason: L('Instructors and affiliates are paid from it.') }] },
  };
}

describe.each(LEGS)('who sees which earnings (O6) — %s', (dialect, available) => {
  const run = available && earnings !== null;
  let h: Harness;
  let composed: ComposedServer;
  const table: Record<string, string> = {};
  const cookies: Record<string, string> = {};
  let signIns = 0;

  const as = (who: string, method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: unknown) =>
    composed.app.inject({ method, url, headers: { cookie: cookies[who]! }, ...(payload === undefined ? {} : { payload: payload as Doc }) });
  const data = (ref: string, rest = '') => `/api/v1/data/${h.connectionId}/${encodeURIComponent(table[ref]!)}${rest}`;
  const keys = async (who: string, ref: string): Promise<string[]> => {
    const reply = await as(who, 'GET', `${data(ref)}?limit=100`);
    expect(reply.statusCode, reply.body).toBe(200);
    return ((reply.json() as Doc).data as Doc[]).map((row) => String(row['id'])).sort();
  };

  async function person(key: string, role: { app?: string; addOn?: string }): Promise<string> {
    const user = await usersRepo(h.meta).create({ email: `${key}@school.example`, name: key, passwordHash: await adminPasswordHash() });
    if (role.app !== undefined) await rolesRepo(h.meta).assignToUser(user.id, (await rolesRepo(h.meta).findBySlug(roleSlugFor('school', role.app)))!.id);
    if (role.addOn !== undefined) await rolesRepo(h.meta).assignToUser(user.id, (await rolesRepo(h.meta).findBySlug(role.addOn))!.id);
    signIns += 1;
    const res = await composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: `10.9.0.${String(signIns)}`, payload: { email: `${key}@school.example`, password: ADMIN_PASSWORD } });
    expect(res.statusCode, res.body).toBe(200);
    cookies[key] = sessionCookie(res.headers['set-cookie']);
    return user.id;
  }

  beforeAll(async () => {
    if (!run) return;
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    await h.stageApp(school());
    const installed = await h.install('school', '1.0.0');
    expect(installed.statusCode, installed.body).toBe(200);
    await h.stageAddOn(earnings.manifest, { bundled: true, files: earnings.files });
    const added = await h.inject({ method: 'POST', url: '/add-ons', payload: { key: 'earnings', version: earnings.version, attachTo: ['school'] } });
    expect(added.statusCode, added.body).toBe(200);
    await recordDeciderTrust(h.meta, { key: 'earnings', version: earnings.version, integrity: (await h.addOnStore.verifyTree('earnings', earnings.version)).integrity });
    const model = parseDatabaseModel((await snapshotsRepo(h.meta).latest(h.connectionId))!.schema);
    const named = async (app: string, ref: string) => {
      const real = (await h.meta.db.selectFrom('adminium_app_tables').select(['tableName']).where('appKey', '=', app).where('ref', '=', ref).executeTakeFirstOrThrow()).tableName;
      return model.tables.find((one) => one.name === real.split('.').pop())!.id;
    };
    table['staff'] = await named('school', 'staff');
    for (const ref of ['payees', 'lines', 'statements']) table[ref] = await named('earnings', ref);

    const runService = createRunService({ meta: h.meta });
    composed = await composeServer({
      env: makeEnv({ ADMINIUM_DATA_DIR: h.dataDir, HOST: '127.0.0.1', ADMINIUM_SECRET: TEST_SECRET }),
      metaStore: { meta: h.meta, url: 'sqlite::memory:', engine: 'sqlite', source: 'embedded', close: async () => Promise.resolve() },
      manager: h.manager,
      runService,
      applyService: createApplyService({ meta: h.meta, runService }),
      allowed: null,
      logger: false,
      telemetry: false,
    });
    await composed.app.ready();
    await composed.addOnsLoaded;
    await composed.jobs.worker.stop();
    composed.jobs.scheduler.stop();

    const kofi = await person('kofi', { app: 'instructor' });
    const ella = await person('ella', { app: 'instructor' });
    await person('fin', { addOn: 'earnings-finance' });

    const { db } = await h.manager.data(h.connectionId);
    const real = (ref: string) => table[ref]!.split('.').pop()!;
    const put = async (ref: string, rows: Doc[]) => {
      for (const row of rows) await db.insertInto(real(ref)).values(row as never).execute();
    };
    await put('payees', [
      { id: 1, name: 'Kofi Mensah', kind: 'instructor', self_billed: 1, active: 1 },
      { id: 2, name: 'Ella Fischer', kind: 'affiliate', code: 'AF-7K2Q', self_billed: 1, active: 1 },
      { id: 3, name: 'Nobody linked', kind: 'partner', self_billed: 1, active: 1 },
    ]);
    await put('staff', [
      { id: 1, name: 'Kofi', user_id: kofi, payee_id: 1 },
      { id: 2, name: 'Ella', user_id: ella, payee_id: 2 },
    ]);
    const line = (id: number, payee: number | null, kind: string, amount: string) => ({ id, payee_id: payee, on: '2026-09-18', kind, ref: `seed:${String(id)}`, amount, currency: 'EUR', filed: 0 });
    await put('lines', [line(1, null, 'sale', '72.57'), line(2, 1, 'share', '28.75'), line(3, 2, 'referral', '11.80'), line(4, 3, 'share', '5.00')]);
    await put('statements', [{ id: 1, payee_id: 1, number: 'SB-0001', number_seq: 1, period_to: '2026-09-30', currency: 'EUR' }]);
  }, 240_000);

  afterAll(async () => {
    if (!run) return;
    await composed?.app.close();
    await h?.close();
  });

  it.skipIf(!run)('shows an instructor and an affiliate only their own lines, statements and payee row', async () => {
    expect(await keys('kofi', 'lines')).toEqual(['2']);
    expect(await keys('ella', 'lines')).toEqual(['3']);
    expect(await keys('kofi', 'statements')).toEqual(['1']);
    expect(await keys('ella', 'statements')).toEqual([]);
    expect(await keys('kofi', 'payees')).toEqual(['1']);
    expect((await as('kofi', 'GET', data('lines', '/3'))).statusCode).toBe(404);
  });

  it.skipIf(!run)('shows finance every line, the business’s own among them', async () => {
    expect(await keys('fin', 'lines')).toEqual(['1', '2', '3', '4']);
    expect(await keys('fin', 'payees')).toEqual(['1', '2', '3']);
  });

  it.skipIf(!run)('lets a payee give their own tax details, and nothing else of anyone’s', async () => {
    const mine = await as('kofi', 'PATCH', data('payees', '/1'), { values: { tax_country: 'PT', tax_number: 'PT123456789' } });
    expect(mine.statusCode, mine.body).toBe(200);
    expect((await as('kofi', 'PATCH', data('payees', '/2'), { values: { tax_number: 'X' } })).statusCode).toBe(404);
    const renamed = await as('kofi', 'PATCH', data('payees', '/1'), { values: { name: 'Kofi M.' } });
    expect(renamed.statusCode, renamed.body).not.toBe(200);
  });

  it.skipIf(!run)('lets nobody write a line: not an instructor, not finance', async () => {
    const line = { values: { on: '2026-10-01', kind: 'correction', ref: 'by-hand', amount: '100.00' } };
    for (const who of ['kofi', 'fin']) {
      const made = await as(who, 'POST', data('lines'), line);
      expect(made.statusCode, `${who}: ${made.body}`).toBeGreaterThanOrEqual(400);
      const changed = await as(who, 'PATCH', data('lines', '/2'), { values: { amount: '1000.00' } });
      expect(changed.statusCode, `${who}: ${changed.body}`).toBeGreaterThanOrEqual(400);
    }
    expect(await keys('fin', 'lines')).toEqual(['1', '2', '3', '4']);
  });
});
