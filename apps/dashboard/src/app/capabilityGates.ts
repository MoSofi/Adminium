// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The capability flags as a component reads them (`useCapabilities`), and the gates built on them: email sends and
 * the LLM. Their rule and the flags' source are in `capabilities.ts`; these are apart from it because the screens
 * that ask them load after the first paint, which reads only the query itself.
 */
import { useQuery } from '@tanstack/react-query';

import { systemInfoQuery, type SystemInfo } from './capabilities.js';

/**
 * What the flags say the SPA should assume when the answer has not arrived yet.
 *
 * `runtime: 'self-host'` and `networkFeaturesAllowed: true` are the majority
 * deployment, and both fail SAFE in the sense that matters: they under-claim
 * desktop-ness (no chip rather than a wrong chip) and they leave network
 * features offered rather than hiding them from an instance that can use them.
 * `smtpConfigured: false` is the deliberately pessimistic one — offering a Send
 * button that silently drops mail is worse than an explained disabled one.
 *
 * NOT EXPORTED: these are defaults for "not yet", NOT for "we asked and it
 * failed", and the difference is a locked-out user being told falsely that their
 * instance has no mail server. {@link useCapabilities} is the only legitimate
 * reader because it hands back {@link Capabilities.resolved} alongside them, so
 * a caller cannot take a default for an answer without saying so.
 */
const UNKNOWN_SYSTEM_INFO: Pick<
  SystemInfo,
  'runtime' | 'smtpConfigured' | 'networkFeaturesAllowed' | 'lanShare' | 'desktopDemo'
> = {
  runtime: 'self-host',
  smtpConfigured: false,
  networkFeaturesAllowed: true,
  // Fails safe in the same sense as `runtime`: a chip that has not yet been told
  // the server is sharing draws nothing, where one that assumed `true` would
  // announce a network exposure that may not exist.
  lanShare: false,
  // Pessimistic, like `smtpConfigured`: a demo card that has not been told the
  // route exists must not offer a button that 404s. The wizard reads this only
  // once `resolved` is true, so the value below is what "still asking" renders.
  desktopDemo: false,
};

export interface Capabilities {
  flags: Pick<
    SystemInfo,
    'runtime' | 'smtpConfigured' | 'networkFeaturesAllowed' | 'lanShare' | 'desktopDemo'
  >;
  /**
   * Did the flags come from the SERVER (`true`), or are they still
   * {@link UNKNOWN_SYSTEM_INFO}'s assumptions (`false`)?
   *
   * The distinction exists because the two "unresolved" cases are not the same
   * fact and must not be rendered as one. Pending is momentary and harmless.
   * FAILED is neither: `/system/info` can 5xx on a meta-store blip, the query
   * client retries twice on a 5xx and then stops, and `flags` sits on the
   * defaults for the rest of the page's life. A surface that reads
   * `smtpConfigured: false` in that state and prints "this Adminium has no email
   * server configured" is telling a user locked out of their account a lie about
   * a healthy instance, and taking their password reset away over one failed
   * probe. Anything asserting a configuration FACT must check this; anything
   * merely choosing a layout need not.
   */
  resolved: boolean;
}

/**
 * The one way to read `/system/info` in a component: the flags, already merged
 * with their defaults, plus whether they are real.
 *
 * Non-suspending on purpose — the callers are a topbar badge, a pre-auth form
 * and two settings panels, none of which should hold a route hostage to a
 * probe. It exists because the merge was hand-copied at four call sites, and a
 * hand-copied merge is where the pending/failed distinction went missing.
 */
export function useCapabilities(): Capabilities {
  const query = useQuery(systemInfoQuery());
  const data = query.data;
  return {
    flags: {
      runtime: data?.runtime ?? UNKNOWN_SYSTEM_INFO.runtime,
      smtpConfigured: data?.smtpConfigured ?? UNKNOWN_SYSTEM_INFO.smtpConfigured,
      networkFeaturesAllowed: data?.networkFeaturesAllowed ?? UNKNOWN_SYSTEM_INFO.networkFeaturesAllowed,
      lanShare: data?.lanShare ?? UNKNOWN_SYSTEM_INFO.lanShare,
      desktopDemo: data?.desktopDemo ?? UNKNOWN_SYSTEM_INFO.desktopDemo,
    },
    resolved: data !== undefined,
  };
}

// ── The matrix ───────────────────────────────────────────────────────────────

/**
 * A gated feature and the copy that explains it. `reason` is a CODE, not a
 * string: this module has no `t()` (it is imported by pure tests), and the
 * caller — which already has the surrounding sentence's context — localizes it.
 */
export interface FeatureGate {
  enabled: boolean;
  /** `null` ⇔ `enabled` — there is nothing to explain about a working feature. */
  reason: GateReason | null;
}

export type GateReason =
  /** The email row: "Configure SMTP to send email" + link. */
  | 'smtp-not-configured'
  /** The operator declared this install air-gapped (`ADMINIUM_NETWORK_FEATURES=off`). */
  | 'network-disabled';

const ENABLED: FeatureGate = { enabled: true, reason: null };

type Flags = Pick<SystemInfo, 'smtpConfigured' | 'networkFeaturesAllowed'>;

/**
 * "Email sends (templates, dunning-style lifecycle mails, invites)": "Enabled
 * only when SMTP is configured in settings; otherwise buttons disabled with
 * 'Configure SMTP to send email' + link".
 *
 * Note what is NOT consulted: `networkFeaturesAllowed`. An air-gapped install
 * with an SMTP relay on its own LAN sends mail perfectly well — email row says
 * "actual sending requires user-configured SMTP", and says nothing about the
 * internet. Folding the two flags together would break exactly that
 * deployment.
 */
export function emailSendGate(flags: Flags): FeatureGate {
  return flags.smtpConfigured ? ENABLED : { enabled: false, reason: 'smtp-not-configured' };
}

/**
 * May this deployment be OFFERED a feature that needs the network?
 *
 * `enabled` means MAY BE OFFERED, never WILL SUCCEED — the server cannot promise
 * the latter (see `SystemInfo.networkFeaturesAllowed`). Callers pair the enabled
 * case with a "requires internet" hint and let failures use the standard retry
 * UI.
 *
 * NOT EXPORTED. The webhooks/integrations row is the obvious caller and it
 * does not exist yet — there is no webhooks page, no integrations page, and no
 * `/api/v1/webhooks` route in this build. Exporting this for that future caller
 * would ship a gate nothing gates, which reads as coverage and is not; when the
 * webhooks surface lands, exporting it is a one-line change made by someone who
 * has a call site to point at. Today `llmAffordances` is the only consumer.
 */
function networkFeatureGate(flags: Flags): FeatureGate {
  return flags.networkFeaturesAllowed ? ENABLED : { enabled: false, reason: 'network-disabled' };
}

/**
 * "LLM provider-API mode": "Available, labeled; BYO round-trip is the
 * default and is highlighted first in desktop".
 *
 * Two separate answers, and conflating them is the trap:
 *
 *  - `providerApi` — the direct-API path. It needs the internet, so an
 *    air-gapped install gets the explained-disabled state rather than a card
 *    that times out. On a normal install it is enabled AND labeled: the wizard's
 *    "API-credential mode is available but labeled 'Requires internet & an API
 *    key'".
 *  - `byoFirst` — presentation only. Desktop leads with the copy/paste
 * round-trip (LLM row). It is NOT gated: BYO makes zero network calls and
 *    works in every runtime.
 */
export interface LlmAffordances {
  providerApi: FeatureGate;
  /** Order BYO first and highlight it (desktop, or anywhere without network). */
  byoFirst: boolean;
}

export function llmAffordances(
  info: Pick<SystemInfo, 'runtime' | 'networkFeaturesAllowed'>,
): LlmAffordances {
  return {
    providerApi: networkFeatureGate({ smtpConfigured: false, ...info }),
    // Air-gapped self-hosts get the same lead as desktop: on an install where
    // the direct path cannot work, showing it first is an invitation to a dead
    // end. The offline contract makes the desktop case contractual; this
    // makes it coherent.
    byoFirst: info.runtime === 'desktop' || !info.networkFeaturesAllowed,
  };
}
