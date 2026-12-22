// SPDX-License-Identifier: MIT
/**
 * "Can a mail's reader reach the mail door?" — the ONE answer both sides use.
 *
 * A marketing mail's unsubscribe link, its RFC 8058 one-click and its click
 * links are written on this server's public address (`system.publicOrigin`)
 * and lead to the mail door (`/m/`). The rule this keeps: the door is never
 * shut while mail that links to it may go out. So the send side (refusing a
 * marketing send with `no-public-address`), the settings' sender check and the
 * door itself (opening its pages, taking a mail service's notice) all ask this
 * function, and cannot drift apart.
 *
 * It reads the same facts as the pay page (`payments/reachability.ts`): network
 * features on, not the desktop app, a public https address. It never asks
 * about the request in hand: the pay page's `proxy-hidden` (a proxy forwards
 * requests but `ADMINIUM_TRUST_PROXY` is off) matters there because a checkout
 * needs each customer's own network address. The door needs none: the signed
 * link is its gate, whoever's address the request seems to come from. A status
 * page (`/x/status`) is behind a link of the same kind, so its door, the mail
 * and the text that carry the link and "Copy link" ask this function too.
 */
import { settingsRepo, type MetaDb } from '@adminium/meta';

import { reachability, type Reachability, type ReachabilityState } from '../payments/reachability.js';
import { normalizePublicOrigin } from '../security/public-origin.js';
import { isEmailConfigured } from './send.js';

/** Facts of this server the check reads. */
export interface MailDoorReachFacts {
  /** `ADMINIUM_NETWORK_FEATURES`. */
  networkFeatures: boolean;
  /** `ADMINIUM_RUNTIME === 'desktop'`. */
  desktop: boolean;
  /** `ADMINIUM_TRUST_PROXY`: carried for the shared check; the door's answer does not depend on it. */
  trustProxy: boolean;
}

/** This server's public address as stored, normalised; null when none is set or it is not an address. */
export async function storedPublicOrigin(meta: MetaDb): Promise<string | null> {
  const stored = await settingsRepo(meta).get('system.publicOrigin');
  return typeof stored === 'string' ? normalizePublicOrigin(stored) : null;
}

/** The answer for a public address already read: see the header. */
export function mailDoorReachOf(facts: MailDoorReachFacts, publicOrigin: string | null): Reachability {
  return reachability({ networkFeatures: facts.networkFeatures, desktop: facts.desktop, trustProxy: facts.trustProxy, publicOrigin, forwarded: false });
}

/**
 * Whether the door is open now, with the public address the answer is about
 * and, when it is shut, why (`not-https`, `this-computer`, `network-off`, …).
 * The door's pages open on exactly this answer, and every mail whose button
 * leads to one of them (a sign-up's `/m/c/`, a held tick's `/m/s/`, a text
 * yes's `/m/t/`: `forms/mail.ts` `confirmMailBlocked`) goes on it too: a
 * mail whose link cannot open is never sent.
 */
export async function mailDoorReach(meta: MetaDb, facts: MailDoorReachFacts): Promise<{ origin: string | null; open: boolean; state: ReachabilityState }> {
  const origin = await storedPublicOrigin(meta);
  const { state } = mailDoorReachOf(facts, origin);
  return { origin, open: state === 'reachable', state };
}

/** Why the door is shut, as {@link mailDoorReach} answers it (it never reads the pay page's operator switch or a request's proxy). */
export type MailDoorShut = Exclude<ReachabilityState, 'reachable' | 'operator-off' | 'proxy-hidden'>;

/** The reason a page behind a link opens for nobody, as a sentence to staff may end. */
const SHUT_WHY: Readonly<Record<MailDoorShut, string>> = {
  'not-set': 'this server has no public address (set it in Settings)',
  'not-https': 'this server’s public address is not https',
  'this-computer': 'this server’s public address points at this computer',
  'private-network': 'this server’s public address is on a private network',
  'dot-local': 'this server’s public address is a .local name',
  'network-off': 'network features are switched off on this server',
  desktop: 'the desktop app cannot be reached from the internet',
};

/** Why {@link mailDoorReach} says shut, in words; null when it is open. An answer it never gives is told as no address. */
export function doorShutWhy(door: { open: boolean; state: ReachabilityState }): string | null {
  return door.open ? null : (SHUT_WHY[door.state as MailDoorShut] ?? SHUT_WHY['not-set']);
}

/**
 * Why a confirmation mail (its one button opens a page of this door) cannot
 * go now, said for the owner before it bites (an app's install check,
 * `NO_EMAIL_CONFIRM`): the door's state when no public address is set or the
 * door is shut (`not-set`, `not-https`, `this-computer`, `network-off`, …),
 * else `no-mail-server`; null when it goes. The send side asks the same
 * questions (`forms/mail.ts` `confirmMailBlocked`).
 */
export async function confirmMailReason(meta: MetaDb, secret: string | null, facts: MailDoorReachFacts): Promise<MailDoorShut | 'no-mail-server' | null> {
  const door = await mailDoorReach(meta, facts);
  const { state } = door;
  const shut: MailDoorShut | null = state === 'reachable' || state === 'operator-off' || state === 'proxy-hidden' ? null : state;
  if (door.origin === null) return shut ?? 'not-set';
  if (!(await isEmailConfigured(meta, secret))) return 'no-mail-server';
  return shut;
}
