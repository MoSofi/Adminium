// SPDX-License-Identifier: MIT
/**
 * THE MEMBERSHIPS TAB'S SWITCHES AND COUNTS, through the staff routes, on
 * every meta store.
 *
 * Memberships are switched on only once the rule for a failed renewal is
 * chosen; switching on switches the app's periods table on for payments,
 * audited as Payments → Apps audits it. Switching off while one member pays
 * through a service says "1 member pays". The Ending tile counts each ending
 * membership once, whether its status says cancelling or only its mark does.
 * Switching on asks each service for its card page, and what the service's
 * default card page lets a member do beyond it shows on the table's card.
 */
import Fastify, { type FastifyInstance } from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { membershipEntrySchema } from '@adminium/manifest';
import { connectionsRepo, membershipsRepo, payableProfilesRepo, rolesRepo, usersRepo, type MembershipSettings, type MetaDb, type User } from '@adminium/meta';

import { entry } from '../../../packages/manifest/test/memberships-fixture.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { errorEnvelope } from '../src/errors.js';
import { rbacPlugin } from '../src/plugins/rbac.js';
import { membershipStaffRoutes } from '../src/routes/payments/memberships.js';
import { TEST_SECRET } from './helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

const mapping = membershipEntrySchema.parse(entry());
const T0 = Date.UTC(2026, 8, 15, 10);

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`the memberships tab's switches [${engine.name}]`, () => {
    let handle: MetaHandle;
    let meta: MetaDb;
    let app: FastifyInstance;
    let owner: User;
    let settings: MembershipSettings;
    let services: string[];
    let portalAsked: string[];
    const name = { connectionId: '', appKey: 'studio', membersTable: 'memberships' };
    const patch = (change: Record<string, unknown>) =>
      app.inject({ method: 'PATCH', url: '/api/v1/payments/memberships/settings', headers: { 'x-test-user-id': owner.id }, payload: { id: settings.id, version: settings.version, change } });
    const start = async (customerKey: string, over: { way?: 'provider' | 'link' | 'trial'; status?: 'active' | 'trialing' | 'cancelling'; cancelAtPeriodEnd?: boolean } = {}) => {
      const repo = membershipsRepo(meta);
      const started = await repo.start({ ...name, customerKey, way: over.way ?? 'provider', provider: over.way === 'link' || over.way === 'trial' ? null : 'demo', mode: 'live', planKey: '7', priceAmount: '25.00', currency: 'EUR', quantity: 1, status: over.status ?? 'active' });
      if (!started.ok) throw new Error('slot');
      if (over.cancelAtPeriodEnd === true) await repo.move(started.membership.id, started.membership.version, { cancelAtPeriodEnd: true }, T0);
    };

    beforeEach(async () => {
      handle = await engine.make();
      meta = handle.meta;
      name.connectionId = (await connectionsRepo(meta, dsnCryptoFromSecret(TEST_SECRET)).create({ name: 'Studio', engine: 'sqlite', introspectDsn: 'sqlite::memory:' })).id;
      const users = usersRepo(meta);
      owner = await users.create({ email: 'selma@studio.test', name: 'Selma', status: 'active' });
      await rolesRepo(meta).assignToUser(owner.id, (await rolesRepo(meta).findBySlug('super-admin'))!.id);
      settings = await membershipsRepo(meta).installSettings(name, mapping, ['provider', 'link'], T0);

      app = Fastify({ logger: false });
      app.setValidatorCompiler(validatorCompiler);
      app.setSerializerCompiler(serializerCompiler);
      app.setErrorHandler((error: { statusCode?: number; code?: string; message: string; details?: unknown }, request, reply) => {
        void reply.status(error.statusCode ?? 500).send(errorEnvelope(error.code ?? 'INTERNAL', error.message, request.id, error.details));
      });
      app.addHook('onRequest', async (request) => {
        const id = request.headers['x-test-user-id'];
        if (typeof id !== 'string') return;
        const user = await users.findById(id);
        if (user !== null) (request as unknown as { user: object }).user = { id: user.id, name: user.name, email: user.email };
      });
      await app.register(rbacPlugin, { meta });
      const table = (tableName: string) => ({ id: tableName, name: tableName, schema: 'main', primaryKey: ['id'], columns: new Map([['id', { name: 'id', logicalType: 'integer' }]]) });
      const sources = { table: async (connectionId: string, tableName: string) => ({ table: table(tableName), target: { connectionId, timezone: 'UTC', table: table(tableName) } }), connectionCurrency: async () => null, readRow: async () => null } as never;
      services = [];
      portalAsked = [];
      // A service with a live key only: its default card page lets members cancel and change plans.
      const subscriptionFor = async (key: string, mode: 'test' | 'live') =>
        (mode === 'live'
          ? { ok: true, key, mode, redirectHosts: [], provider: { ensurePortal: async () => (portalAsked.push(`${key}:${mode}`), { ok: true, configurationRef: 'bpc_1', defaultWarnings: ['plan_changes', 'cancel'] }) } }
          : { ok: false, code: 'NO_CREDENTIAL', message: 'no' }) as never;
      const actions = { meta, sources, writes: { create: async () => ({}), update: async () => ({ row: {} }) } as never, subscriptionFor, enqueue: async () => undefined, now: () => T0 };
      await app.register(
        async (api) => {
          await api.register(membershipStaffRoutes({ meta, sources, actions, refund: async () => true, policy: { allows: () => ({ allowed: true }) } as never, app, demo: null, subscriptionServices: () => services }));
        },
        { prefix: '/api/v1' },
      );
      await app.ready();
    }, 60_000);
    afterEach(async () => {
      await app?.close();
      await handle.destroy();
    });

    it('switches on only once the rule for a failed renewal is chosen, and the periods table with it', async () => {
      const profile = (await payableProfilesRepo(meta).create({ connectionId: name.connectionId, tableName: mapping.periods.table, mapping: { kind: 'shape' } as never, ownerApp: 'studio', createdBy: null, enabled: false }))!;
      const refused = await patch({ enabled: true });
      expect(refused.statusCode, refused.body).toBe(422);
      expect(refused.json().error).toMatchObject({ message: 'Choose what happens when a renewal fails first.', details: { field: 'failedRule', reason: 'rule-empty' } });
      expect((await membershipsRepo(meta).settingsFor(name))!.enabled).toBe(false);
      expect((await payableProfilesRepo(meta).byId(profile.id))!.enabled).toBe(false);

      const on = await patch({ enabled: true, failedRule: 'lock' });
      expect(on.statusCode, on.body).toBe(200);
      expect(on.json().data).toMatchObject({ enabled: true, failedRule: 'lock' });
      // A period can be paid online now: the app's periods table is on, and that is audited as the payables screen audits it.
      expect((await payableProfilesRepo(meta).byId(profile.id))!.enabled).toBe(true);
      const audited = await meta.db.selectFrom('adminium_audit_log').select(['action']).where('action', '=', 'payments.payable.resumed').execute();
      expect(audited).toHaveLength(1);
    });

    it('leaves another app’s payable table alone when switching on', async () => {
      const other = (await payableProfilesRepo(meta).create({ connectionId: name.connectionId, tableName: mapping.periods.table, mapping: { kind: 'shape' } as never, ownerApp: 'shop', createdBy: null, enabled: false }))!;
      expect((await patch({ enabled: true, failedRule: 'lock' })).statusCode).toBe(200);
      expect((await payableProfilesRepo(meta).byId(other.id))!.enabled).toBe(false);
    });

    it('says how many members pay through a service, one or more, when switching off is refused', async () => {
      settings = (await membershipsRepo(meta).changeSettings(settings.id, settings.version, { enabled: true, failedRule: 'lock' }, null, T0))!;
      await start('1');
      const one = await patch({ enabled: false });
      expect(one.statusCode, one.body).toBe(422);
      expect(one.json().error.message).toBe('1 member pays through a payment service. End every membership at the end of its period first.');
      await start('2');
      const two = await patch({ enabled: false });
      expect(two.json().error.message).toBe('2 members pay through a payment service. End every membership at the end of its period first.');
    });

    it("keeps what a service's default card page allows beyond the engine's when switching on, and shows it where members pay there", async () => {
      services = ['payments-stripe'];
      const before = await app.inject({ method: 'GET', url: '/api/v1/payments/memberships', headers: { 'x-test-user-id': owner.id } });
      expect(before.json().data.tables[0].portalWarnings).toEqual([]);
      expect((await patch({ enabled: true, failedRule: 'lock' })).statusCode).toBe(200);
      // Asked in the mode it has a key for; the other refuses quietly.
      expect(portalAsked).toEqual(['payments-stripe:live']);
      const after = await app.inject({ method: 'GET', url: '/api/v1/payments/memberships', headers: { 'x-test-user-id': owner.id } });
      expect(after.statusCode, after.body).toBe(200);
      expect(after.json().data.tables[0].portalWarnings).toEqual([{ provider: 'payments-stripe', mode: 'live', warnings: ['cancel', 'plan_changes'] }]);
      // A table whose members renew by pay link only has no card page at a service.
      settings = (await membershipsRepo(meta).settingsFor(name))!;
      expect((await patch({ ways: ['link'], linkGraceDays: 5 })).statusCode).toBe(200);
      const linkOnly = await app.inject({ method: 'GET', url: '/api/v1/payments/memberships', headers: { 'x-test-user-id': owner.id } });
      expect(linkOnly.json().data.tables[0].portalWarnings).toEqual([]);
    });

    it('counts each ending membership once on the Ending tile', async () => {
      // Cancelling by its status and its mark, by its status alone, and a trial marked to end.
      await start('1', { status: 'cancelling', cancelAtPeriodEnd: true });
      await start('2', { status: 'cancelling' });
      await start('3', { way: 'trial', status: 'trialing', cancelAtPeriodEnd: true });
      await start('4');
      const tables = await app.inject({ method: 'GET', url: '/api/v1/payments/memberships', headers: { 'x-test-user-id': owner.id } });
      expect(tables.statusCode, tables.body).toBe(200);
      expect(tables.json().data.tables[0].counts).toMatchObject({ ending: 3, current: 1, trial: 1 });
      expect((await membershipsRepo(meta).countsOf(name)).ending).toBe(1);
    });
  });
}
