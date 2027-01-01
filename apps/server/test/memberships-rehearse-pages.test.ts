// SPDX-License-Identifier: MIT
/**
 * THE DEMO SERVICE'S MEMBERSHIP PAGES, on every meta store: the hosted
 * sign-up page and the card page, both on this server, staff only.
 *
 * The sign-up page names the plan by its name (never its key), and says
 * what is charged when: a free trial's end, the joining fee taken today,
 * the price of a period. The card page opens from the member's "manage
 * card" link, shows the test card, and switches it between one that
 * succeeds and one that is declined; its policy alone lets a form post,
 * to this server only.
 */
import { createDemoSubscriptionBackend, createDemoSubscriptionProvider, isProviderError, type DemoSubscriptionBackend, type PaymentMode } from '@adminium/add-on-contracts';
import { membershipEntrySchema } from '@adminium/manifest';
import { connectionsRepo, membershipsRepo, type Membership, type MetaDb } from '@adminium/meta';
import Fastify, { type FastifyInstance } from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { Readable } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { entry } from '../../../packages/manifest/test/memberships-fixture.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import type { Row } from '../src/crud/mask.js';
import { manageCard, type ActionDeps } from '../src/memberships/actions.js';
import { settleMembership } from '../src/memberships/settle.js';
import type { SubscriptionLookup } from '../src/payments/subscription-providers.js';
import { payContentPolicy, payPageRoutes } from '../src/routes/pay/page.js';
import { checkCsrf, csrfSigningKey, issueCsrfToken } from '../src/security/csrf.js';
import { pressForm } from './browser-form.helpers.js';
import { TEST_SECRET } from './helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

const credentials = { secretKey: 'demo_test_pagesdemo01', webhookSecret: 'demo_whsec_pagesdemo01' };
const mapping = membershipEntrySchema.parse(entry());
const T0 = Date.UTC(2026, 11, 1, 9);
const DAY = 24 * 60 * 60 * 1000;
const HOST = 'studio.example.test';

function appTables() {
  const rows = new Map<string, Row[]>([['memberships', [{ id: 1, status: 'pending' }]], ['membership_periods', []]]);
  let next = 100;
  const tableOf = (name: string) => ({
    id: name,
    name,
    schema: 'main',
    primaryKey: ['id'],
    columns: new Map([...new Set(['id', ...Object.keys(rows.get(name)?.[0] ?? {}), ...Object.values(mapping.member).flatMap((one) => (typeof one === 'string' ? [one] : [])), mapping.member.status.column, ...Object.values(mapping.periods).flatMap((one) => (typeof one === 'string' ? [one] : [])), mapping.periods.state.column])].map((column) => [column, { name: column, logicalType: column === 'id' ? 'integer' : 'text' }])),
  });
  const sources = {
    table: async (connectionId: string, name: string) => (rows.has(name) ? ({ table: tableOf(name), target: { connectionId, timezone: 'UTC', table: tableOf(name) } } as never) : null),
    connectionCurrency: async () => null,
    readRow: async (_connectionId: string, name: string, key: string) => rows.get(name)?.find((row) => String(row['id']) === key) ?? null,
  };
  const writes = {
    create: async (input: { target: { table: { name: string } }; values: Row }) => {
      const row = { id: next++, ...input.values };
      rows.get(input.target.table.name)!.push(row);
      return row;
    },
    update: async (input: { target: { table: { name: string } }; pk: Row; values: Row }) => {
      const row = rows.get(input.target.table.name)!.find((one) => one['id'] === input.pk['id'])!;
      Object.assign(row, input.values);
      return { row } as never;
    },
  };
  return { sources, writes };
}

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`the demo service's membership pages [${engine.name}]`, () => {
    let handle: MetaHandle;
    let meta: MetaDb;
    let backend: DemoSubscriptionBackend;
    let tables: ReturnType<typeof appTables>;
    let connectionId: string;
    let app: FastifyInstance;
    let staff: boolean;
    let made = 0;
    const clock = T0;
    const subscriptionFor = async (key: string, mode: PaymentMode): Promise<SubscriptionLookup> =>
      key === 'demo' && mode === 'test' ? { ok: true, key, mode, provider: createDemoSubscriptionProvider({ http: backend.http, credentials, mode }), redirectHosts: [] } : { ok: false, code: 'NOT_INSTALLED', message: 'no' };
    const deps = (): ActionDeps => ({ meta, sources: tables.sources as never, writes: tables.writes as never, subscriptionFor, enqueue: async () => undefined, now: () => clock });
    const repo = () => membershipsRepo(meta);
    const ok = <T>(answer: T): Exclude<T, { ok: false }> => {
      if (isProviderError(answer)) throw new Error(`${answer.code}: ${answer.providerMessage}`);
      return answer as Exclude<T, { ok: false }>;
    };

    /** A test membership with an open sign-up at the demo. */
    const signedUp = async (over: { name?: string; firstChargeAt?: number | null; joiningFee?: string | null } = {}): Promise<Membership> => {
      made += 1;
      const started = await repo().start({ connectionId, appKey: 'studio', membersTable: 'memberships', customerKey: `c${made}`, memberKey: `m${made}`, way: 'provider', provider: 'demo', mode: 'test', planKey: '7', priceAmount: '49.00', currency: 'EUR', quantity: 1, status: 'pending' }, clock);
      if (!started.ok) throw new Error('slot taken');
      const provider = createDemoSubscriptionProvider({ http: backend.http, credentials, mode: 'test' });
      const price = ok(await provider.ensurePrice({ productKey: 'studio:memberships', planKey: `7-${made}`, name: over.name ?? 'Gold', amount: '49.00', currency: 'EUR', interval: 'month', intervalCount: 1, maxCycles: null, idempotencyKey: `price-${made}` }));
      const customer = ok(await provider.ensureCustomer({ membershipId: started.membership.id, email: 'm@example.test', locale: null, knownRef: null, idempotencyKey: `cus-${started.membership.id}` }));
      const signup = ok(
        await provider.startSignup({ priceRef: price.priceRef, quantity: 1, customerRef: customer.customerRef, customerEmail: 'm@example.test', locale: null, firstChargeAt: over.firstChargeAt ?? null, joiningFee: over.joiningFee ?? null, successUrl: `https://${HOST}/m`, cancelUrl: `https://${HOST}/m`, membershipId: started.membership.id, idempotencyKey: `signup-${started.membership.id}` }),
      );
      return (await repo().move(started.membership.id, started.membership.version, { signupRef: signup.signupRef, priceRef: price.priceRef }, clock))!;
    };

    beforeEach(async () => {
      handle = await engine.make();
      meta = handle.meta;
      backend = createDemoSubscriptionBackend({ now: () => clock });
      tables = appTables();
      staff = true;
      connectionId = (await connectionsRepo(meta, dsnCryptoFromSecret(TEST_SECRET)).create({ name: 'Studio', engine: 'sqlite', introspectDsn: 'sqlite::memory:' })).id;
      const installed = await repo().installSettings({ connectionId, appKey: 'studio', membersTable: 'memberships' }, mapping, ['provider'], clock);
      await repo().changeSettings(installed.id, installed.version, { enabled: true, failedRule: 'grace', graceDays: 3 }, null, clock);
      app = Fastify({ logger: false });
      app.setValidatorCompiler(validatorCompiler);
      app.setSerializerCompiler(serializerCompiler);
      app.decorate('spaRoot', null);
      const key = csrfSigningKey(TEST_SECRET);
      app.decorate('csrfTokenFor', (sessionId: string) => issueCsrfToken(key, sessionId));
      app.decorateRequest('can', null as never);
      app.decorateRequest('session', null);
      app.addHook('onRequest', async (request) => {
        (request as unknown as { can: () => Promise<boolean> }).can = async () => staff;
        (request as unknown as { session: { id: string } }).session = { id: 'staff1' };
      });
      // The server's own check, as `plugins/core.ts` has it.
      app.addHook('preHandler', async (request, reply) => {
        if (checkCsrf(request, { key, allowedOrigins: new Set() }) !== null) await reply.status(403).send('CSRF_FAILED');
      });
      await app.register(payPageRoutes({ meta, storage: { read: async () => Readable.from([]) }, demo: null, demoSubscriptions: backend, networkFeatures: true, desktop: false, trustProxy: false, now: () => clock }));
      await app.ready();
    }, 60_000);
    afterEach(async () => {
      await app.close();
      await handle.destroy();
    });

    const signupPage = async (membership: Membership) => (await app.inject({ method: 'GET', url: `/pay/api/demo/membership/${encodeURIComponent(membership.signupRef!)}`, headers: { host: HOST } })).json();

    it("names the plan, never its key, and says a trial's end and the joining fee taken today", async () => {
      const firstChargeAt = clock + 14 * DAY;
      const trial = await signedUp({ firstChargeAt, joiningFee: '10.00' });
      expect(await signupPage(trial)).toEqual({ label: 'Gold', name: 'Gold', amount: '49.00', currency: 'EUR', status: 'open', interval: 'month', intervalCount: 1, firstChargeAt, firstChargeFor: 'trial', joiningFee: '10.00', dueToday: '10.00' });
      const now = await signedUp({ joiningFee: '10.00' });
      expect(await signupPage(now)).toMatchObject({ label: 'Gold', amount: '49.00', firstChargeAt: null, joiningFee: '10.00', dueToday: '59.00' });
      // No name sent: nothing shown, rather than the key.
      const unnamed = await signedUp({ name: '' });
      expect(await signupPage(unnamed)).toMatchObject({ label: '', name: null, dueToday: '49.00' });
    });

    it('opens the card page from the manage link, shows the test card, and switches it', async () => {
      const membership = await signedUp();
      await backend.completeSignup(membership.signupRef!, 'succeeds');
      await settleMembership(deps(), membership.id);
      const bound = (await repo().get(membership.id))!;
      const link = await manageCard(deps(), bound, { returnUrl: `https://${HOST}/membership`, locale: null });
      expect(link).toMatchObject({ ok: true });
      const url = new URL((link as { url: string }).url);
      expect(url.host).toBe(HOST);
      expect(url.pathname).toMatch(/^\/pay\/demo\/manage\/[^/]+$/);

      const page = await app.inject({ method: 'GET', url: url.pathname, headers: { host: HOST } });
      expect(page.statusCode).toBe(200);
      expect(page.headers['content-type']).toContain('text/html');
      expect(page.headers['content-security-policy']).toBe(payContentPolicy(`http://${HOST}`, false, true));
      expect(page.headers['content-security-policy']).toContain("form-action 'self'");
      expect(page.payload).toContain('The test card succeeds');
      expect(page.payload).toContain(`action="${url.pathname}/fails"`);
      expect(page.payload).toContain(`name="csrf" value="${issueCsrfToken(csrfSigningKey(TEST_SECRET), 'staff1')}"`);
      expect(page.payload).toContain(`href="https://${HOST}/membership"`);
      expect(page.payload).not.toContain('<script');

      // Pressed in a browser: what it posts hangs on the page it was given.
      const press = pressForm({ url: `http://${HOST}${url.pathname}`, headers: page.headers, body: page.payload }, '/fails');
      expect(press.headers['origin']).toBe(`http://${HOST}`);
      for (const origin of ['null', 'https://elsewhere.example']) expect((await app.inject({ ...press, headers: { ...press.headers, origin } })).statusCode).toBe(403);
      expect((await app.inject({ ...press, payload: 'csrf=another\r\n' })).statusCode).toBe(403);
      expect(backend.manageSession(decodeURIComponent(url.pathname.split('/').at(-1)!))!.card).toBe('succeeds');
      const switched = await app.inject(press);
      expect(switched.statusCode).toBe(303);
      expect(switched.headers['location']).toBe(url.pathname);
      expect(backend.manageSession(decodeURIComponent(url.pathname.split('/').at(-1)!))!.card).toBe('fails');
      const again = await app.inject({ method: 'GET', url: url.pathname, headers: { host: HOST } });
      expect(again.payload).toContain('The test card is declined');
      expect(again.payload).toContain(`action="${url.pathname}/succeeds"`);

      // Every other pay page still posts no form, and says nothing of where it is.
      const other = await app.inject({ method: 'GET', url: '/pay/AAAAAAAAAAAAAAAAAAAAAA', headers: { host: HOST } });
      expect(other.headers['content-security-policy']).toContain("form-action 'none'");
      expect(other.headers['referrer-policy']).toBe('no-referrer');
    });

    it('opens the card page to staff only, and to no session the demo never made', async () => {
      const membership = await signedUp();
      await backend.completeSignup(membership.signupRef!, 'succeeds');
      await settleMembership(deps(), membership.id);
      const link = (await manageCard(deps(), (await repo().get(membership.id))!, { returnUrl: `https://${HOST}/membership`, locale: null })) as { url: string };
      const path = new URL(link.url).pathname;
      staff = false;
      expect((await app.inject({ method: 'GET', url: path, headers: { host: HOST } })).statusCode).toBe(404);
      const refused = await app.inject({ method: 'POST', url: `${path}/fails`, headers: { host: HOST, 'content-type': 'text/plain' }, payload: `csrf=${issueCsrfToken(csrfSigningKey(TEST_SECRET), 'staff1')}` });
      expect(refused.statusCode).toBe(404);
      expect(backend.manageSession(decodeURIComponent(path.split('/').at(-1)!))!.card).toBe('succeeds');
      staff = true;
      expect((await app.inject({ method: 'GET', url: '/pay/demo/manage/bps_none', headers: { host: HOST } })).statusCode).toBe(404);
    });
  });
}
