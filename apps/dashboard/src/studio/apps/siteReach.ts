// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Why visitors can't reach this server, in the site card's words: the
 * reason line and where to go about it. The Studio's site card and the
 * Designer's site canvas both say it, from the privacy page's own check
 * (`reachQuery()`), so the two never disagree.
 *
 * The words are in the deferred `studio` namespace: a surface outside the
 * Studio loads it (`studioMessagesReady()`) before it shows them.
 */
import { t } from '../../i18n/t.js';
import type { ReachabilityState } from '../payments/paymentsApi.js';

/** The states that mean "no public https address", as the privacy page groups them. */
export const NO_ADDRESS: ReadonlySet<ReachabilityState> = new Set(['not-set', 'this-computer', 'private-network', 'dot-local', 'not-https']);

/** Why visitors cannot reach this server, in a line; null while they can. */
export function siteReachReason(state: ReachabilityState): string | null {
  switch (state) {
    case 'reachable':
      return null;
    case 'proxy-hidden':
      return t('studio:apps.site.reason.proxy', 'This server is behind a proxy that hides visitors’ addresses.');
    case 'network-off':
      return t('studio:apps.site.reason.networkOff', 'This server is set to work without the internet.');
    case 'desktop':
      return t('studio:apps.site.reason.thisComputer', 'This server runs on this computer only.');
    case 'operator-off':
      return t('studio:apps.site.reason.operatorOff', 'Your host has switched public pages off on this server.');
    default:
      return t('studio:apps.site.reason.noAddress', 'This server has no public https address.');
  }
}

/** What the card and the canvas's chip are titled. */
export function siteReachTitle(): string {
  return t('studio:apps.site.cantReach', 'Visitors can’t reach this server yet');
}

/**
 * Where to go about it: with no public address, the address setting itself;
 * for any other reason, the privacy page's reach card, which says what to change.
 */
export function siteReachLink(state: ReachabilityState): { label: string; href: string } {
  return NO_ADDRESS.has(state)
    ? { label: t('studio:apps.site.openAddress', 'Open the address settings'), href: '/studio/settings#email-link-origin' }
    : { label: t('studio:apps.site.openReach', 'See what to change'), href: '/studio/privacy?tab=websites' };
}
