// SPDX-License-Identifier: MIT
/**
 * The recurring seam (`subscription-provider@1`): a payment service's
 * recurring half, built for one operation in one mode.
 *
 * The same seam as the one-off half's (`providers.ts`), and the same keys: an
 * add-on provides this beside `payment-provider` (the manifest refuses it
 * alone), so its credential is the one `modeCredentials` reads for payments,
 * and its webhook the same address. It loads only from a vouched package,
 * is chosen by key, never by the lowest-key rule, and is built per operation,
 * never cached, so a replaced key or a switched-off add-on takes effect on the
 * very next call.
 *
 * GUARDED: every answer is parsed with the contract's schema; a throw is the
 * service being unavailable (retryable); an answer outside the contract is the
 * service being unavailable (not retryable), logged by call name only. A
 * refusal is logged with its code and the service's reason, without what says
 * who (`said.ts`), so whoever only reads "not now" can be told why. And an
 * answer from the other mode — a test subscription read with a live key's
 * half, an event saying `livemode` the wrong way — is refused as
 * `MODE_MISMATCH` here, so no caller can bind one to a membership.
 *
 * The demo (key `demo`) is the in-process demo backend's recurring half, test
 * mode only.
 */
import {
  DEMO_PAYMENT_KEY,
  DEMO_PAYMENT_ORIGIN,
  PRICE_CHANGE_LEAD_DAYS,
  PRICE_CHANGE_LEAD_DAYS_MAX,
  SUBSCRIPTION_ANSWER_SCHEMAS,
  SUBSCRIPTION_CALLS,
  SUBSCRIPTION_PROVIDER_CONTRACT,
  SUBSCRIPTION_PROVIDER_FACTORY,
  SUBSCRIPTION_PROVIDER_VERSION,
  createDemoSubscriptionProvider,
  isProviderError,
  providerError,
  providerErrorSchema,
  refundedTotalSchema,
  type CreateSubscriptionProvider,
  type DemoSubscriptionBackend,
  type PaymentMode,
  type ProviderError,
  type SubscriptionCall,
  type SubscriptionProvider,
} from '@adminium/add-on-contracts';
import { addOnManifestSchema } from '@adminium/manifest';

import { providerByKey } from '../add-ons/runtime.js';
import { serverWideOrOnly } from '../installs/resolve.js';
import { watchingClock } from './clock.js';
import { modeCredentials } from './credentials.js';
import { saidForLog } from './said.js';
import { checkoutUrlAllowed, DEMO_CREDENTIALS, type PaymentSeamDeps, type ProviderLookupRefusal } from './providers.js';

export interface SubscriptionSeamDeps extends Omit<PaymentSeamDeps, 'demo'> {
  /** The in-process demo backend's recurring half, when this install offers the demo. */
  demoSubscriptions: DemoSubscriptionBackend | null;
}

/** Why no recurring half could be built: the one-off half's reasons, and an add-on that has no recurring half. */
export type SubscriptionLookupRefusal = ProviderLookupRefusal | 'NOT_PROVIDED';

export type SubscriptionLookup =
  | {
      ok: true;
      key: string;
      mode: PaymentMode;
      provider: SubscriptionProvider;
      /** The hosts a sign-up, approval or card page from this provider may send a member to. */
      redirectHosts: readonly string[];
    }
  | { ok: false; code: SubscriptionLookupRefusal; message: string };

/**
 * Whether a page a recurring half answered (a sign-up, an approval, the card
 * page) may receive a member: the demo's pages are this server's own, on the
 * same origin as the app's address the member came from (or the demo's own
 * origin, which leads nowhere); every other provider's must be https on a host
 * its manifest declares.
 */
export function memberPageAllowed(lookup: { key: string; redirectHosts: readonly string[] }, url: string, ownUrl: string): boolean {
  if (lookup.key === DEMO_PAYMENT_KEY) {
    try {
      const origin = new URL(url).origin;
      return origin === new URL(ownUrl).origin || origin === new URL(DEMO_PAYMENT_ORIGIN).origin;
    } catch {
      return false;
    }
  }
  return checkoutUrlAllowed(url, lookup.redirectHosts);
}

function refuse(code: SubscriptionLookupRefusal, message: string): SubscriptionLookup {
  return { ok: false, code, message };
}

/** The factory inside a loaded module: top level first, then `default`. */
export function subscriptionFactoryOf(module: unknown): CreateSubscriptionProvider | null {
  const direct = (module as Record<string, unknown> | null)?.[SUBSCRIPTION_PROVIDER_FACTORY];
  if (typeof direct === 'function') return direct as CreateSubscriptionProvider;
  const viaDefault = ((module as { default?: Record<string, unknown> } | null)?.default ?? null)?.[SUBSCRIPTION_PROVIDER_FACTORY];
  return typeof viaDefault === 'function' ? (viaDefault as CreateSubscriptionProvider) : null;
}

/** Every `livemode` an answer carries: its own, its subscription's, its events'. */
function modesOf(answer: Record<string, unknown>): boolean[] {
  const modes: boolean[] = [];
  if (typeof answer['livemode'] === 'boolean') modes.push(answer['livemode']);
  const subscription = answer['subscription'] as Record<string, unknown> | undefined;
  if (typeof subscription?.['livemode'] === 'boolean') modes.push(subscription['livemode']);
  for (const event of (answer['events'] as Record<string, unknown>[] | undefined) ?? []) {
    if (typeof event['livemode'] === 'boolean') modes.push(event['livemode']);
  }
  return modes;
}

/** Whether a price-change lead is one the contract allows. */
const leadDaysSaid = (days: unknown): days is number => typeof days === 'number' && Number.isInteger(days) && days >= PRICE_CHANGE_LEAD_DAYS && days <= PRICE_CHANGE_LEAD_DAYS_MAX;

/** Answers that say how a service works, or how a subscription stands: callers go on from them. */
const NO_REFUSAL: ReadonlySet<string> = new Set(['NOT_SUPPORTED', 'SUBSCRIPTION_ENDED']);

/** A recurring half whose every answer is checked against the contract and the mode it was built for. */
export function guardSubscriptionProvider(inner: SubscriptionProvider, log?: PaymentSeamDeps['log']): SubscriptionProvider {
  const live = inner.mode === 'live';
  const outside = (call: string): ProviderError => {
    log?.('subscription provider answered outside its contract', { key: inner.key, call });
    return providerError('UNAVAILABLE', 'The payment service answered in a way Adminium does not understand.');
  };

  async function checked(call: SubscriptionCall | 'refundedOf', run: () => Promise<unknown>): Promise<unknown> {
    let answer: unknown;
    try {
      answer = await run();
    } catch {
      log?.('subscription provider call threw', { key: inner.key, call });
      return providerError('UNAVAILABLE', 'The payment service could not be reached.', true);
    }
    if (isProviderError(answer)) {
      const parsed = providerErrorSchema.safeParse(answer);
      if (!parsed.success) return outside(call);
      const { code, providerMessage, retryable } = parsed.data;
      if (!NO_REFUSAL.has(code)) log?.('the payment service refused', { key: inner.key, mode: inner.mode, call, code, retryable, said: saidForLog(providerMessage) });
      return parsed.data;
    }
    const parsed = (call === 'refundedOf' ? refundedTotalSchema : SUBSCRIPTION_ANSWER_SCHEMAS[call]).safeParse(answer);
    if (!parsed.success) return outside(call);
    if (modesOf(parsed.data as Record<string, unknown>).some((mode) => mode !== live)) {
      log?.('subscription provider answered for the other mode', { key: inner.key, call });
      return providerError('MODE_MISMATCH', `The payment service answered for ${live ? 'test' : 'live'} mode.`);
    }
    return parsed.data;
  }

  const guarded: Record<string, unknown> = {
    key: inner.key,
    mode: inner.mode,
    // What it says of itself, as it says it: anything outside the contract is as if it said nothing.
    ...(typeof inner.changesAtOnce === 'boolean' ? { changesAtOnce: inner.changesAtOnce } : {}),
    ...(typeof inner.resumesAtOnce === 'boolean' ? { resumesAtOnce: inner.resumesAtOnce } : {}),
    ...(leadDaysSaid(inner.priceChangeLeadDays) ? { priceChangeLeadDays: inner.priceChangeLeadDays } : {}),
  };
  // Every call the contract names, so none can reach a caller unchecked.
  for (const call of SUBSCRIPTION_CALLS) {
    const method = inner[call] as (...args: unknown[]) => Promise<unknown>;
    guarded[call] = (...args: unknown[]) => checked(call, () => method.apply(inner, args));
  }
  // The one it may leave out.
  if (typeof inner.refundedOf === 'function') guarded['refundedOf'] = (chargeRef: string) => checked('refundedOf', () => inner.refundedOf!(chargeRef));
  return guarded as unknown as SubscriptionProvider;
}

/**
 * The recurring half an add-on key names, built for one operation in one mode.
 * Chosen by key: a business that connected PayPal is never sent to Stripe.
 */
export async function subscriptionProviderFor(deps: SubscriptionSeamDeps, key: string, mode: PaymentMode): Promise<SubscriptionLookup> {
  if (key === DEMO_PAYMENT_KEY) {
    if (deps.demoSubscriptions === null) return refuse('NOT_INSTALLED', 'This install does not offer the demo payment service.');
    if (mode !== 'test') return refuse('DEMO_IS_TEST_ONLY', 'The demo payment service works in test mode only.');
    const demo = deps.demoSubscriptions;
    return {
      ok: true,
      key,
      mode,
      provider: guardSubscriptionProvider(createDemoSubscriptionProvider({ http: demo.http, credentials: DEMO_CREDENTIALS, mode }), deps.log),
      // The demo's pages are engine routes: the caller checks they are on the pay address.
      redirectHosts: [],
    };
  }

  // Kept once per server, as its one-off half is: never the first of several installs of the key.
  const found = await serverWideOrOnly(deps.manifests, key);
  const installed = found !== null && found.row.kind === 'add-on' ? found : null;
  if (installed === null) return refuse('NOT_INSTALLED', `The payment add-on "${key}" is not installed.`);
  if (installed.row.status !== 'installed') return refuse('SWITCHED_OFF', `The payment add-on "${key}" is switched off.`);
  const manifest = addOnManifestSchema.safeParse(installed.document);
  if (!manifest.success) return refuse('NOT_LOADED', `The payment add-on "${key}" has a manifest this build cannot read.`);
  const provides = manifest.data.addOn.provides ?? [];
  if (!provides.some((entry) => entry.contract === SUBSCRIPTION_PROVIDER_CONTRACT && entry.version === SUBSCRIPTION_PROVIDER_VERSION)) {
    return refuse('NOT_PROVIDED', `The payment add-on "${key}" takes no recurring payments in this version.`);
  }

  const state = deps.runtime();
  const entry = state === null ? null : providerByKey(state, SUBSCRIPTION_PROVIDER_CONTRACT, SUBSCRIPTION_PROVIDER_VERSION, key);
  if (entry === null) return refuse('NOT_LOADED', `The payment add-on "${key}" did not load. Its package may not be one Adminium can vouch for.`);
  const factory = subscriptionFactoryOf(entry.module);
  if (factory === null) return refuse('NO_FACTORY', `The payment add-on "${key}" exports no ${SUBSCRIPTION_PROVIDER_FACTORY}.`);

  const credentials = modeCredentials(await deps.manifests.getCredential(installed.row.id), mode);
  if (credentials === null) return refuse('NO_CREDENTIAL', `The payment add-on "${key}" has no ${mode} key saved.`);

  let provider: SubscriptionProvider;
  try {
    provider = factory({ http: watchingClock(key, deps.httpFor(manifest.data)), credentials, mode });
  } catch {
    deps.log?.('subscription provider factory threw', { key });
    return refuse('NO_FACTORY', `The payment add-on "${key}" could not be started.`);
  }
  return {
    ok: true,
    key,
    mode,
    provider: guardSubscriptionProvider(provider, deps.log),
    redirectHosts: manifest.data.addOn.network?.allow ?? [],
  };
}
