// SPDX-License-Identifier: AGPL-3.0-only
/**
 * An invitation to a customer surface's group: the e-mail the owner's invite
 * sends, and what its link opens.
 *
 * ── THE SAME LINK AS A SIGN-IN ─────────────────────────────────────────────
 * The link is a sign-in link in every way the app sees (`/c#<token>`, one
 * use, the token in the fragment, opened by the page's Continue), named for
 * the surface it invites to and built from that surface's primary domain. It
 * differs in three ways: it lasts seven days; it carries the invited ADDRESS,
 * not a customer's key, so it works for someone the shop has no record of
 * yet (the continue makes their customer record through the app's own
 * sign-in identity, or finds the one that has that address); and it opens
 * only while the address is still on the surface's list.
 *
 * ── CAPS ───────────────────────────────────────────────────────────────────
 * Per address, as a sign-in link's: three invitations in fifteen minutes and
 * ten a day. A staff member's invite is a decision, so the address is put on
 * the list whatever the caps say; only the mail is held.
 */
import { publicChallengesRepo, publicKeysRepo, settingsRepo, CUSTOMER_KEY_PURPOSE, type DsnCrypto, type MetaDb } from '@adminium/meta';
import { createHash, randomBytes } from 'node:crypto';

import type { ConnectionManager } from '../connections/manager.js';
import { SURFACE_INVITE_TEMPLATE_KEY, enqueueEmail } from '../email/send.js';
import { appContact } from '../outbox/sender.js';
import { hashAddress, normaliseAddress } from './claim-code.js';
import { guestBase } from './guest-base.js';
import { storedPageKey } from './keys.js';
import type { PublicViews } from './runtime.js';
import { linkIdentityOf, linkSubject, newLinkToken, scopeOfKey, sealPointer } from './sign-in-link.js';

/** The challenge purpose an invitation's link is kept under. */
export const INVITE_PURPOSE = 'invite';
/** How long an invitation's link works. */
export const INVITE_TTL_DAYS = 7;
export const INVITE_TTL_MS = INVITE_TTL_DAYS * 24 * 60 * 60_000;
/** Per address: invitations in fifteen minutes, and in a day. */
export const INVITE_SENDS_15M = 3;
export const INVITE_SENDS_DAY = 10;

export interface SurfaceInviteDeps {
  meta: MetaDb;
  manager: ConnectionManager;
  views: PublicViews;
  crypto: DsnCrypto;
  addressSecret: Buffer;
  now?: () => number;
}

/** What became of an invitation's e-mail. */
export type InviteMail = 'sent' | 'held' | 'no-key' | 'no-sign-in' | 'no-address' | 'no-mail';

export interface SurfaceInviteInput {
  appKey: string;
  installId: string;
  /** The install's address slug: `''` for the first. */
  slug: string;
  surface: { id: string; name: string };
  email: string;
  /** The language the e-mail is written in: the inviter's. */
  locale: string;
}

/** The install's own customer key, live: what the invitation's link signs in through. */
async function customerKeyOf(meta: MetaDb, appKey: string, installId: string, now: number) {
  const keys = await publicKeysRepo(meta).listManagedBy(appKey, installId);
  return keys.find((key) => key.purpose === CUSTOMER_KEY_PURPOSE && storedPageKey(key.kind) && key.revokedAt === null && (key.expiresAt === null || key.expiresAt > now)) ?? null;
}

/** Send one invitation: its link on the surface's primary domain, in the inviter's language. */
export async function sendSurfaceInvite(deps: SurfaceInviteDeps, input: SurfaceInviteInput): Promise<InviteMail> {
  const now = deps.now?.() ?? Date.now();
  const key = await customerKeyOf(deps.meta, input.appKey, input.installId, now);
  if (key === null) return 'no-key';
  const keyed = await scopeOfKey(deps.meta, deps.views, key.id, now);
  const identity = keyed === null ? null : linkIdentityOf(keyed.scope);
  if (keyed === null || identity === null) return 'no-sign-in';
  const address = normaliseAddress(input.email);
  const destinationHash = hashAddress(deps.addressSecret, address);
  const subject = linkSubject(destinationHash);
  const challenges = publicChallengesRepo(deps.meta);
  if (
    (await challenges.sentSince(subject, now - 15 * 60_000, INVITE_PURPOSE)) >= INVITE_SENDS_15M ||
    (await challenges.sentSince(subject, now - 24 * 60 * 60_000, INVITE_PURPOSE)) >= INVITE_SENDS_DAY
  ) {
    return 'held';
  }
  const base = await guestBase({ meta: deps.meta }, input.appKey, input.slug, input.surface.id);
  if (base === null) return 'no-address';
  const { token, hash } = newLinkToken();
  await challenges.create(
    {
      keyId: key.id,
      ref: identity.ref,
      destinationHash,
      // No code: an invitation is opened by its link only.
      codeHash: createHash('sha256').update(randomBytes(32)).digest('hex'),
      expiresAt: now + INVITE_TTL_MS,
      sessionId: null,
      purpose: INVITE_PURPOSE,
      // The ADDRESS, sealed: the person may not have a record yet.
      newDestinationEnc: sealPointer(deps.crypto, address),
      subject,
      tokenHash: hash,
      surface: input.surface.id,
    },
    now,
  );
  const contact = await appContact(deps.meta, deps.manager, input.appKey, keyed.connectionId);
  const vars = {
    appName: contact?.name ?? String((await settingsRepo(deps.meta).get('branding.appName')) ?? 'Adminium'),
    surfaceName: input.surface.name,
    link: `${base}/c#${token}`,
  };
  const counts = { days: INVITE_TTL_DAYS };
  const send = (locale: string) => enqueueEmail({ meta: deps.meta }, { to: address, templateKey: SURFACE_INVITE_TEMPLATE_KEY, locale, vars, counts });
  if ((await send(input.locale)) !== null) return 'sent';
  return input.locale !== 'en_US' && (await send('en_US')) !== null ? 'sent' : 'no-mail';
}
