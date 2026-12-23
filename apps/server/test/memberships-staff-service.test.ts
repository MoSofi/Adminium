// SPDX-License-Identifier: MIT
/**
 * WHAT STAFF DO TO A MEMBER WHOM A PAYMENT SERVICE BILLS, through the staff
 * routes: every action the panel offers, asked of a service that behaves as a
 * card service and of one that behaves as a wallet. Each either happens at the
 * service too, or says why it cannot, and then nothing has changed.
 */
import Fastify, { type FastifyInstance } from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { afterEach, describe, expect, it } from 'vitest';

import { createDemoSubscriptionProvider, providerError, type DemoSubscriptionStyle, type ProviderError } from '@adminium/add-on-contracts';
import { refundsRepo, type Membership } from '@adminium/meta';

import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { errorEnvelope } from '../src/errors.js';
import { settleMembership } from '../src/memberships/settle.js';
import { DAY_MS } from '../src/memberships/states.js';
import { appMembershipsPermission } from '../src/rbac/permissions.js';
import { membershipStaffRoutes, STAFF_ACTIONS } from '../src/routes/payments/memberships.js';
import { TEST_SECRET } from './helpers.js';
import { addInterval, credentials, makeWorld, type World } from './memberships-world.helpers.js';
import { META_ENGINES } from './meta-dialects.js';

const T0 = Date.UTC(2027, 0, 5, 9);
const GOLD = { id: 8, name: 'Gold', price: '45.00', period: 'month', period_count: 1, trial_days: null, active: 1, joining_fee: null, max_periods: null, minimum_periods: null };

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`staff and a member a payment service bills [${engine.name}]`, () => {
    let w: World;
    let app: FastifyInstance;
    let member: Membership;
    /** What was asked of the service that makes or changes something there. */
    let asked: string[];
    let refunds: string[];
    /** Why the service refuses the next thing asked of it, by call. */
    let refuses: Partial<Record<string, ProviderError>>;
    /** What the person at the panel may do; everything when null. */
    let mayOnly: string[] | null;
    let warned: unknown[];

    const open = async (style: DemoSubscriptionStyle = 'card') => {
      w = await makeWorld(engine, { at: T0, style });
      w.rows.get(w.mapping.plans.table)!.push({ ...GOLD });
      await w.set({ upgradesAtOnce: true });
      member = await w.joined();
      expect(member).toMatchObject({ status: 'active', way: 'provider', priceAmount: '30.00' });
      w.clock.now = T0 + 2 * DAY_MS;
      asked = [];
      refunds = [];
      refuses = {};
      mayOnly = null;
      warned = [];
      const deps = w.deps();
      const watched = {
        ...deps,
        subscriptionFor: async (key: string, mode: 'test' | 'live') => {
          const found = await deps.subscriptionFor(key, mode);
          if (!found.ok) return found;
          const real = createDemoSubscriptionProvider({ http: w.backend.http, credentials, mode });
          const provider = { ...found.provider };
          for (const call of ['ensurePrice', 'changePrice', 'cancel', 'undoCancel', 'pause', 'resume'] as const) {
            (provider as Record<string, unknown>)[call] = async (...args: unknown[]) => {
              asked.push(call);
              if (refuses[call] !== undefined) return refuses[call];
              return await (real[call] as (...all: unknown[]) => Promise<unknown>)(...args);
            };
          }
          return { ...found, provider };
        },
      };
      app = Fastify({ logger: false });
      app.setValidatorCompiler(validatorCompiler);
      app.setSerializerCompiler(serializerCompiler);
      app.setErrorHandler((error: { statusCode?: number; code?: string; message: string; details?: unknown }, request, reply) => {
        void reply.status(error.statusCode ?? 500).send(errorEnvelope(error.code ?? 'INTERNAL', error.message, request.id, error.details));
      });
      // A payment manager who is an owner: who may do what is proved by the routes' own suite.
      app.decorate('rbac', { audit: async () => undefined, resolve: async () => ({ superAdmin: true }) } as never);
      app.addHook('onRequest', async (request) => {
        Object.assign(request, { user: { id: 'usr_1', name: 'Selma', email: 'selma@studio.test' }, can: async (permission: string) => mayOnly === null || mayOnly.includes(permission) });
      });
      await app.register(
        membershipStaffRoutes({
          meta: w.meta,
          sources: deps.sources as never,
          actions: { ...watched, app: { log: { warn: (fields: unknown) => void warned.push(fields) } } } as never,
          refund: async (_request, attemptId, amount, key) => {
            refunds.push(amount);
            // As the refund flow keeps one the service refuses at once.
            if (refuses['refund'] !== undefined) {
              const { refund } = await refundsRepo(w.meta).create({ attemptId, paymentId: null, provider: 'demo', mode: 'test', paymentRef: 'pi_1', amount, currency: 'EUR', reason: 'requested_by_customer', note: null, idempotencyKey: key, requestedBy: null, source: 'staff' } as never, w.clock.now);
              await refundsRepo(w.meta).move(refund.id, 'failed', { failureMessage: refuses['refund'].providerMessage }, w.clock.now);
            }
            return true;
          },
          policy: { allows: () => ({ allowed: true }) } as never,
          app,
          demo: null,
          reachesRow: async () => true,
          plansOf: async () => w.rows.get(w.mapping.plans.table)!.map((row) => ({ key: String(row['id']), row })),
          crypto: dsnCryptoFromSecret(TEST_SECRET),
        }),
      );
      await app.ready();
    };
    afterEach(async () => {
      await app.close();
      await w.close();
    });
    const act = (body: Record<string, unknown>) => app.inject({ method: 'POST', url: '/payments/memberships/action', payload: { id: member.id, ...body } });
    const panelOf = async () => {
      const answer = await app.inject({ method: 'GET', url: `/payments/memberships/member?id=${member.id}` });
      expect([answer.statusCode, answer.statusCode === 200 ? '' : answer.body]).toEqual([200, '']);
      return answer.json().data;
    };
    const offered = async () => (await panelOf()).actions as string[];
    const reason = (answer: { json(): { error: { details: { reason: string } } } }) => answer.json().error.details.reason;
    const atService = async () => {
      const found = await w.deps().subscriptionFor('demo', 'test');
      if (!found.ok) throw new Error('away');
      const state = await found.provider.status(member.subscriptionRef!);
      if (!state.ok) throw new Error('no state');
      return state;
    };
    const now = () => w.get(member.id);
    const renewed = async (count = 1) => {
      w.clock.now = addInterval(T0, 'month', count) + 60_000;
      await settleMembership(w.deps(), member.id);
    };

    it('changes the plan at the renewal: the service charges the new one from then', async () => {
      await open();
      expect(await offered()).toContain('change');
      const done = await act({ action: 'change', plan: '8' });
      expect([done.statusCode, done.body]).toEqual([200, expect.any(String)]);
      expect(await now()).toMatchObject({ planKey: '7', nextPlanKey: '8', priceAmount: '30.00', needsLook: false });
      expect((await atService()).unitAmount).toBe('45.00');
      // Its price is made once: booked again, the kept one is used.
      expect((await act({ action: 'change', plan: '8' })).statusCode).toBe(200);
      expect(asked).toEqual(['ensurePrice', 'changePrice', 'changePrice']);
      await renewed();
      expect(await now()).toMatchObject({ planKey: '8', nextPlanKey: null, priceAmount: '45.00', needsLook: false, status: 'active' });
      expect((await w.repo().periodsOf(member.id)).map((one) => one.amount).sort()).toEqual(['30.00', '45.00']);
    });

    it('takes a booked change back by the plan the member has', async () => {
      await open();
      expect((await act({ action: 'change', plan: '8' })).statusCode).toBe(200);
      expect((await act({ action: 'change', plan: '7' })).statusCode).toBe(200);
      expect(await now()).toMatchObject({ planKey: '7', nextPlanKey: null, needsLook: false });
      expect((await atService()).unitAmount).toBe('30.00');
    });

    it('books nothing where the member must approve the change at the service, and says so', async () => {
      await open('wallet');
      const refused = await act({ action: 'change', plan: '8' });
      expect([refused.statusCode, reason(refused)]).toEqual([422, 'needs-member']);
      expect(await now()).toMatchObject({ planKey: '7', nextPlanKey: null, needsLook: false });
      await renewed();
      expect(await now()).toMatchObject({ planKey: '7', priceAmount: '30.00', status: 'active', needsLook: false });
    });

    it('says the service is away, and changes nothing, only while it is', async () => {
      await open();
      w.away.on = true;
      for (const body of [{ action: 'change', plan: '8' }, { action: 'pause' }, { action: 'cancel' }, { action: 'cancel-now', refund: null }]) {
        const refused = await act(body);
        expect([body.action, refused.statusCode, reason(refused)]).toEqual([body.action, 422, 'service-away']);
      }
      w.away.on = false;
      expect(await now()).toMatchObject({ status: 'active', nextPlanKey: null, pauseFrom: null, cancelAtPeriodEnd: false });
      expect((await act({ action: 'change', plan: '8' })).statusCode).toBe(200);
    });

    it('never upgrades at once, and previewing one makes nothing at the service', async () => {
      await open();
      expect(await offered()).not.toContain('upgrade');
      expect(reason(await act({ action: 'upgrade', plan: '8' }))).toBe('not-now');
      expect((await app.inject({ method: 'POST', url: '/payments/memberships/preview', payload: { id: member.id, plan: '8' } })).statusCode).toBe(403);
      expect(asked).toEqual([]);
    });

    it('pauses and resumes', async () => {
      await open();
      expect((await act({ action: 'pause' })).statusCode).toBe(200);
      expect((await atService()).status).toBe('paused');
      expect(await now()).toMatchObject({ status: 'active', pauseFrom: member.paidThrough });
      expect((await act({ action: 'resume' })).statusCode).toBe(200);
      expect((await atService()).status).toBe('active');
      expect(await now()).toMatchObject({ status: 'active', pauseFrom: null });
      expect(asked).toEqual(['pause', 'resume']);
    });

    it('cancels at the end of the period, and takes that back', async () => {
      await open();
      expect((await act({ action: 'cancel' })).statusCode).toBe(200);
      expect((await atService()).cancelAtPeriodEnd).toBe(true);
      expect(await now()).toMatchObject({ status: 'cancelling', cancelAtPeriodEnd: true });
      expect((await act({ action: 'undo-cancel' })).statusCode).toBe(200);
      expect((await atService()).cancelAtPeriodEnd).toBe(false);
      expect(await now()).toMatchObject({ status: 'active', cancelAtPeriodEnd: false });
    });

    it('cancels now, with the unused part given back', async () => {
      await open();
      const panel = await panelOf();
      const done = await act({ action: 'cancel-now', refund: panel.unused.amount });
      expect([done.statusCode, done.json().data]).toEqual([200, expect.objectContaining({ refunded: true })]);
      expect(refunds).toEqual([panel.unused.amount]);
      expect((await atService()).status).toBe('ended');
      expect((await now()).status).toBe('ended');
    });

    it('cancels now, and says that the refund is owed when the service refuses it', async () => {
      await open();
      refuses['refund'] = providerError('REFUND_REFUSED', 'Try again from 2027-01-12.');
      const done = await act({ action: 'cancel-now', refund: '15.00' });
      expect(done.json().data).toEqual({ done: true, refunded: false, owed: { amount: '15.00', reason: 'Try again from 2027-01-12.' } });
      expect((await now()).status).toBe('ended');
    });

    it('says it too for a letter whose end passed while it waited', async () => {
      await open();
      await renewed(1);
      w.clock.now = addInterval(T0, 'month', 1) + 2 * DAY_MS;
      refuses['refund'] = providerError('REFUND_REFUSED', 'Try again from 2027-02-12.');
      const body = { action: 'record-cancel', receivedAt: new Date(addInterval(T0, 'month', 1) - DAY_MS).toISOString(), kind: 'ordinary', reason: null, endsOn: null };
      expect((await act(body)).json().data).toMatchObject({ done: true, refunded: false, owed: { amount: '30.00', reason: 'Try again from 2027-02-12.' }, request: false });
      expect((await now()).status).toBe('ended');
    });

    it('tells the desk that a refund is owed, not the service’s reason', async () => {
      await open();
      await renewed(1);
      w.clock.now = addInterval(T0, 'month', 1) + 2 * DAY_MS;
      refuses['refund'] = providerError('REFUND_REFUSED', 'Try again from 2027-02-12.');
      mayOnly = [appMembershipsPermission('studio')];
      const body = { action: 'record-cancel', receivedAt: new Date(addInterval(T0, 'month', 1) - DAY_MS).toISOString(), kind: 'ordinary', reason: null, endsOn: null };
      expect((await act(body)).json().data.owed).toEqual({ amount: '30.00', reason: null });
    });

    it('says why the service refused to who manages payments, and only that it could not be done to the desk', async () => {
      await open();
      refuses = { cancel: providerError('INVALID_REQUEST', 'This mandate is being replaced until 2027-01-12.'), ensurePrice: providerError('PERMISSION_MISSING', 'The key may not make prices.') };
      const refusalOf = async (body: Record<string, unknown>) => {
        const answer = await act(body);
        return [answer.statusCode, answer.json().error.details];
      };
      expect(await refusalOf({ action: 'cancel' })).toEqual([422, { reason: 'service-away', said: 'This mandate is being replaced until 2027-01-12.' }]);
      expect(await refusalOf({ action: 'cancel-now', refund: null })).toEqual([422, { reason: 'service-away', said: 'This mandate is being replaced until 2027-01-12.' }]);
      expect(await refusalOf({ action: 'change', plan: '8' })).toEqual([422, { reason: 'service-away', said: 'The key may not make prices.' }]);
      // Nothing to say of a service that did not answer.
      refuses = { cancel: providerError('UNAVAILABLE', 'The payment service could not be reached.', true) };
      expect(await refusalOf({ action: 'cancel' })).toEqual([422, { reason: 'service-away' }]);
      refuses = { cancel: providerError('INVALID_REQUEST', 'This mandate is being replaced until 2027-01-12.') };
      mayOnly = [appMembershipsPermission('studio')];
      expect(await refusalOf({ action: 'cancel' })).toEqual([422, { reason: 'service-away' }]);
      expect(await now()).toMatchObject({ status: 'active', cancelAtPeriodEnd: false, nextPlanKey: null });
    });

    it('logs why a service cannot be asked at all', async () => {
      await open();
      w.away.on = true;
      expect((await act({ action: 'cancel' })).statusCode).toBe(422);
      expect(warned).toEqual([{ provider: 'demo', mode: 'test', code: 'NOT_INSTALLED' }]);
    });

    it('moves the member to the plan’s new price: charged from the promised day', async () => {
      await open();
      w.planRow({ price: '35.00' });
      expect((await act({ action: 'move-price' })).statusCode).toBe(200);
      expect((await now()).priceMoveFrom).toBe(addInterval(T0, 'month', 2));
      await renewed(1);
      w.clock.now = addInterval(T0, 'month', 2) - DAY_MS;
      await w.run();
      await renewed(2);
      expect(await now()).toMatchObject({ priceAmount: '35.00', priceMoveFrom: null, needsLook: false });
      expect((await w.repo().periodsOf(member.id)).map((one) => one.amount).sort()).toEqual(['30.00', '30.00', '35.00']);
    });

    it('records a cancel that came by letter', async () => {
      await open();
      const done = await act({ action: 'record-cancel', receivedAt: new Date(w.clock.now - 60_000).toISOString(), kind: 'ordinary', reason: null, endsOn: null });
      expect([done.statusCode, done.body]).toEqual([200, expect.any(String)]);
      expect(await now()).toMatchObject({ cancelAtPeriodEnd: true });
      expect((await atService()).cancelAtPeriodEnd).toBe(true);
    });

    it('takes no money at the desk for a member the service charges, and ends no trial it does not have', async () => {
      await open();
      const offers = await offered();
      expect(offers).not.toContain('desk-payment');
      expect(offers).not.toContain('end-trial');
      const period = (await w.repo().periodsOf(member.id))[0]!;
      expect(reason(await act({ action: 'desk-payment', periodId: period.id, way: 'cash', reference: null, key: '0123456789abcdef0123' }))).toBe('not-now');
      expect(reason(await act({ action: 'end-trial', endsAt: new Date(T0 + 9 * DAY_MS).toISOString() }))).toBe('not-now');
      // Every action the panel knows is proved here for such a member.
      expect([...offers, 'undo-cancel', 'resume', 'upgrade', 'desk-payment', 'end-trial'].sort()).toEqual([...STAFF_ACTIONS].sort());
    });
  });
}
