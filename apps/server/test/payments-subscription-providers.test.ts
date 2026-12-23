// SPDX-License-Identifier: MIT
/**
 * A payment service's recurring half is chosen by key, comes only from an
 * add-on that provides it beside its one-off half, is built per operation with
 * the same keys, and is guarded: every answer parsed, a throw a refusal, and
 * an answer from the other mode refused.
 */
import {
  SUBSCRIPTION_CALLS,
  createDemoSubscriptionBackend,
  createDemoSubscriptionProvider,
  providerError,
  type PaymentProviderContext,
  type ProviderError,
  type SubscriptionProvider,
} from '@adminium/add-on-contracts';
import { addOnManifestSchema, type AddOnManifest } from '@adminium/manifest';
import type { CredentialEnvelope, InstalledManifest } from '@adminium/meta';
import { describe, expect, it } from 'vitest';

import type { AddOnRuntimeState } from '../src/add-ons/runtime.js';
import { DEMO_CREDENTIALS } from '../src/payments/providers.js';
import {
  guardSubscriptionProvider,
  subscriptionFactoryOf,
  subscriptionProviderFor,
  type SubscriptionSeamDeps,
} from '../src/payments/subscription-providers.js';

const BOTH = [
  { contract: 'payment-provider', version: 1, server: 'dist/provider.js' },
  { contract: 'subscription-provider', version: 1, server: 'dist/recurring.js' },
];

function manifestFor(key: string, provides = BOTH): AddOnManifest {
  return addOnManifestSchema.parse({
    kind: 'add-on',
    manifestVersion: 1,
    key,
    name: key,
    version: '1.0.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: `addon.${key}.line`, fallback: 'x' },
    categories: ['payments'],
    compatibility: { minAdminiumVersion: '0.3.1' },
    capabilities: ['outbound-http'],
    addOn: {
      attaches: [{ app: '*', range: '*' }],
      connect: { kind: 'api-key' },
      provides,
      network: { allow: ['checkout.pay.example', 'api.pay.example'] },
      publicSettings: [],
    },
  });
}

const backend = createDemoSubscriptionBackend();
const STORED = { secretKey: 'demo_test_recurring01', webhookSecret: 'demo_whsec_recurring01' };

function runtimeWith(module: unknown): AddOnRuntimeState {
  return {
    providers: new Map([['subscription-provider@1', [{ addOnKey: 'pay-x', contract: 'subscription-provider', version: 1, module }]]]),
    slots: new Map(),
    conflicts: [],
    problems: [],
    deciders: new Map(),
  } as AddOnRuntimeState;
}

function seam(
  over: Partial<Omit<SubscriptionSeamDeps, 'runtime'>> & {
    status?: string;
    credential?: CredentialEnvelope | null;
    state?: AddOnRuntimeState | null;
    provides?: typeof BOTH;
  } = {},
): SubscriptionSeamDeps & { calls: string[] } {
  const calls: string[] = [];
  const manifest = manifestFor('pay-x', over.provides ?? BOTH);
  const row = { id: 'man_1', kind: 'add-on', status: over.status ?? 'installed' } as InstalledManifest['row'];
  const runtime =
    over.state ??
    runtimeWith({
      createSubscriptionProvider: (ctx: PaymentProviderContext): SubscriptionProvider => {
        calls.push(`made ${ctx.mode} ${ctx.credentials['secretKey'] ?? ''}`);
        return { ...createDemoSubscriptionProvider(ctx), key: 'pay-x' };
      },
    });
  return {
    runtime: () => (over.state === null ? null : runtime),
    manifests: {
      findInScope: async (key: string) => (key === 'pay-x' ? ({ row, document: manifest, attachments: [] } as InstalledManifest) : null),
      listByKey: async (key: string) => (key === 'pay-x' ? [{ row, document: manifest, attachments: [] } as InstalledManifest] : []),
      getCredential: async () => (over.credential === undefined ? { kind: 'api-key', secret: { payments: 1, test: STORED } } : over.credential),
    },
    httpFor: () => backend.http,
    demoSubscriptions: over.demoSubscriptions === undefined ? backend : over.demoSubscriptions,
    calls,
  };
}

describe('the recurring half a key names', () => {
  it('is built for one call with the same keys as the one-off half, and works', async () => {
    const deps = seam();
    const found = await subscriptionProviderFor(deps, 'pay-x', 'test');
    if (!found.ok) throw new Error(found.message);
    expect(found.redirectHosts).toEqual(['checkout.pay.example', 'api.pay.example']);
    expect(deps.calls).toEqual(['made test demo_test_recurring01']);
    expect(await found.provider.checkCredentials()).toMatchObject({ ok: true, livemode: false });
    // Built again for the next operation, never cached.
    await subscriptionProviderFor(deps, 'pay-x', 'test');
    expect(deps.calls).toHaveLength(2);
  });

  it.each([
    ['not installed', 'nope', {}, 'NOT_INSTALLED'],
    ['switched off', 'pay-x', { status: 'disabled' }, 'SWITCHED_OFF'],
    ['not loaded', 'pay-x', { state: null }, 'NOT_LOADED'],
    ['without a key for the mode', 'pay-x', { credential: null }, 'NO_CREDENTIAL'],
    ['an add-on with only a one-off half', 'pay-x', { provides: [BOTH[0]!] }, 'NOT_PROVIDED'],
    ['a module with no factory', 'pay-x', { state: runtimeWith({ createPaymentProvider: () => null }) }, 'NO_FACTORY'],
    ['a factory that throws', 'pay-x', { state: runtimeWith({ createSubscriptionProvider: () => { throw new Error('boom'); } }) }, 'NO_FACTORY'],
  ] as const)('is refused for %s', async (_name, key, over, code) => {
    const found = await subscriptionProviderFor(seam(over as never), key, 'test');
    expect(found.ok ? 'found' : found.code).toBe(code);
  });

  it('is refused in live mode when only a test key is saved', async () => {
    const found = await subscriptionProviderFor(seam(), 'pay-x', 'live');
    expect(found.ok ? 'found' : found.code).toBe('NO_CREDENTIAL');
  });

  it('finds a factory exported as the module default', () => {
    const factory = (ctx: PaymentProviderContext) => createDemoSubscriptionProvider(ctx);
    expect(subscriptionFactoryOf({ default: { createSubscriptionProvider: factory } })).toBe(factory);
    expect(subscriptionFactoryOf(null)).toBeNull();
  });

  it('offers the built-in demo in test mode only, with the demo’s own keys', async () => {
    const test = await subscriptionProviderFor(seam(), 'demo', 'test');
    if (!test.ok) throw new Error(test.message);
    expect(test.redirectHosts).toEqual([]);
    expect(await test.provider.checkCredentials()).toMatchObject({ ok: true });
    const live = await subscriptionProviderFor(seam(), 'demo', 'live');
    expect(live.ok ? 'found' : live.code).toBe('DEMO_IS_TEST_ONLY');
    const none = await subscriptionProviderFor(seam({ demoSubscriptions: null }), 'demo', 'test');
    expect(none.ok ? 'found' : none.code).toBe('NOT_INSTALLED');
    expect(DEMO_CREDENTIALS.secretKey).toMatch(/^demo_test_/);
  });
});

describe('a guarded recurring half', () => {
  const real = createDemoSubscriptionProvider({ http: backend.http, credentials: STORED, mode: 'test' });
  const code = (answer: unknown) => (answer as ProviderError).code;

  it('guards every call the contract names', () => {
    const guarded = guardSubscriptionProvider(real);
    expect(guarded.key).toBe('demo');
    for (const call of SUBSCRIPTION_CALLS) expect(typeof guarded[call], call).toBe('function');
  });

  it('asks what was given back of a charge where the service can say, and takes no other answer', async () => {
    expect('refundedOf' in guardSubscriptionProvider(real)).toBe(false);
    const said = (answer: unknown) => guardSubscriptionProvider({ ...real, refundedOf: async () => answer as never }).refundedOf!('ch_1');
    expect(await said({ ok: true, amount: '12.00', currency: 'EUR' })).toEqual({ ok: true, amount: '12.00', currency: 'EUR' });
    expect(code(await said({ ok: true, amount: '12.00' }))).toBe('UNAVAILABLE');
  });

  it('passes on what a service says of itself: one that changes prices from the next period only is never offered an upgrade at once', () => {
    expect(guardSubscriptionProvider({ ...real, changesAtOnce: false }).changesAtOnce).toBe(false);
    expect(guardSubscriptionProvider({ ...real, changesAtOnce: true }).changesAtOnce).toBe(true);
    expect('changesAtOnce' in guardSubscriptionProvider(real)).toBe(false);
    expect('changesAtOnce' in guardSubscriptionProvider({ ...real, changesAtOnce: 'no' as never })).toBe(false);
    expect(guardSubscriptionProvider({ ...real, priceChangeLeadDays: 14 }).priceChangeLeadDays).toBe(14);
    for (const days of [2, 29, 4.5, '14', null]) expect('priceChangeLeadDays' in guardSubscriptionProvider({ ...real, priceChangeLeadDays: days as never }), String(days)).toBe(false);
  });

  it('turns a throw into a retryable refusal, logged by call name only', async () => {
    const logs: { message: string; fields: Record<string, unknown> }[] = [];
    const guarded = guardSubscriptionProvider(
      {
        ...real,
        status: () => {
          throw new Error('sk_live_secret in the message');
        },
      },
      (message, fields) => logs.push({ message, fields }),
    );
    expect(await guarded.status('sub_1')).toMatchObject({ ok: false, code: 'UNAVAILABLE', retryable: true });
    expect(JSON.stringify(logs)).not.toContain('sk_live_secret');
    expect(logs[0]).toEqual({ message: 'subscription provider call threw', fields: { key: 'demo', call: 'status' } });
  });

  it('treats an answer outside the contract, or a malformed refusal, as the service being unavailable', async () => {
    const guarded = guardSubscriptionProvider({
      ...real,
      status: async () => ({ ok: true, subscriptionRef: 'sub_1', status: 'trialing' }) as never,
      pause: async () => ({ ok: false, code: 'NOT_A_CODE', providerMessage: 'x', retryable: false }) as never,
    });
    expect(await guarded.status('sub_1')).toMatchObject({ ok: false, code: 'UNAVAILABLE', retryable: false });
    expect(code(await guarded.pause('sub_1'))).toBe('UNAVAILABLE');
  });

  it('logs a refusal with its code and the service’s reason, never who it is about or a key', async () => {
    const logs: { message: string; fields: Record<string, unknown> }[] = [];
    const log = (message: string, fields: Record<string, unknown>) => void logs.push({ message, fields });
    const said = "The customer 'Mia Berg' (mia@example.com) cannot be charged again before 2026-12-31: token sandbox_Zk3hT9aPq7LmN2xW8vR4.";
    const guarded = guardSubscriptionProvider({ ...real, cancel: async () => providerError('INVALID_REQUEST', said), pause: async () => providerError('NOT_SUPPORTED', 'No pause.'), resume: async () => providerError('SUBSCRIPTION_ENDED', 'Ended.') }, log as never);
    expect(await guarded.cancel('sub_1', { at: 'now' })).toMatchObject({ providerMessage: said });
    expect(logs).toEqual([{ message: 'the payment service refused', fields: { key: 'demo', mode: 'test', call: 'cancel', code: 'INVALID_REQUEST', retryable: false, said: 'The customer […] ([…]) cannot be charged again before 2026-12-31: token […].' } }]);
    // What a service cannot do, or has ended already, is no refusal: callers go on from it.
    await guarded.pause('sub_1');
    await guarded.resume('sub_1', { idempotencyKey: 'a-resume' });
    expect(logs).toHaveLength(1);
  });

  it('passes a refusal through as data', async () => {
    const guarded = guardSubscriptionProvider({ ...real, cancel: async () => providerError('NOT_SUPPORTED', 'Only at once.') });
    expect(await guarded.cancel('sub_1', { at: 'period_end' })).toEqual({ ok: false, code: 'NOT_SUPPORTED', providerMessage: 'Only at once.', retryable: false });
  });

  it('refuses an answer from the other mode, at the top, in a change’s subscription, and in an event list', async () => {
    const state = {
      ok: true as const,
      subscriptionRef: 'sub_1',
      status: 'active' as const,
      membershipId: 'mem_1',
      customerRef: null,
      priceRef: 'price_1',
      quantity: 1,
      unitAmount: '30.00',
      currency: 'EUR',
      currentPeriodStart: 1,
      currentPeriodEnd: 2,
      firstChargeAt: null,
      cancelAtPeriodEnd: false,
      cancelAt: null,
      pausedBy: null,
      failedAttempts: 0,
      discounted: false,
      foreign: false,
      delayedMethod: false,
      pendingChange: null,
      endedAt: null,
      livemode: false,
    };
    const liveHalf = { ...real, mode: 'live' as const };
    const event = {
      ok: true as const,
      eventId: 'evt_1',
      type: 'period.paid',
      kind: 'period' as const,
      signupRef: null,
      subscriptionRef: 'sub_1',
      membershipId: null,
      periodRef: 'in_1',
      chargeRef: 'ch_1',
      refundRef: null,
      declined: false,
      livemode: false,
      occurredAt: 1,
    };
    const guarded = guardSubscriptionProvider({
      ...liveHalf,
      status: async () => state,
      changePrice: async () => ({ ok: true, subscription: state, approveUrl: null, differenceRef: null }),
      listMissedEvents: async () => ({ ok: true, events: [event], cursor: null, more: false }),
      readEvent: async () => event,
    });
    for (const answer of [
      await guarded.status('sub_1'),
      await guarded.changePrice('sub_1', { priceRef: 'price_2', quantity: 1, when: 'renewal', returnUrl: 'https://x.example', idempotencyKey: 'k' }),
      await guarded.listMissedEvents(null),
      await guarded.readEvent({ rawBody: '{}', headers: {} }),
    ]) {
      expect(code(answer)).toBe('MODE_MISMATCH');
    }
    const same = guardSubscriptionProvider({ ...real, status: async () => state });
    expect(await same.status('sub_1')).toMatchObject({ ok: true, subscriptionRef: 'sub_1' });
  });
});
