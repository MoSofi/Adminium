// SPDX-License-Identifier: MIT
/**
 * WHO THE BUSINESS IS, as the people whose details it keeps read it.
 *
 * One name, read the same way by everything a stranger sees: the pay page
 * and its mails, the marketing mail's footer, the mail door's pages. In this
 * order, the first that is set:
 *
 *   1. the pay page's own shop name (Studio → Payments → the pay page);
 *   2. the privacy setting "Business name" (the controller);
 *   3. the workspace's name (`branding.appName`);
 *   4. the host of the public address (the pay address, else the server's).
 *
 * A name that is still the software's own ("Adminium", the workspace's name
 * nobody changed) counts as not set: a stranger never reads it.
 *
 * Beside it, the privacy notice's address (https only) and the sender's
 * postal address, each null while it is not set.
 *
 * ─── WHERE THE INSTALL IS KNOWN ───────────────────────────────────────────
 * One server may run one app for several businesses (a shop per database).
 * Where a caller knows the install a stranger deals with (the pay page of an
 * install's record, its payment mails, its order mails), the install's own
 * business comes first: its identity in Studio › Legal texts, else the
 * business name its own settings hold (`legal.identity`). An install with
 * none falls back to the order above only when it is the install that owns
 * the bare addresses, which is the server's own business; a later install's
 * (a partner's shop) never borrows the server's name, only the host. Forms,
 * chat, the mail door and marketing stay the server's.
 */
import { BARE_SLUG, paymentSettingsRepo, settingsRepo, type MetaDb } from '@adminium/meta';
import { z } from 'zod';

import { identityOf, named, storedIdentityOf, type IdentityDeps } from '../legal/identity.js';
import { legalInstallOf, shownSet } from '../legal/store.js';
import { installsOf } from '../installs/resolve.js';
import { payAddress } from '../payments/links.js';
import { isLoopbackHost, normalizePublicOrigin } from '../security/public-origin.js';

/** The pay page's settings document (`routes/payments/ways.ts` `PAY_PAGE_DOC`): only its name is read here. */
export const PAY_PAGE_SETTINGS_DOC = 'pay-page';
const payPageNameSchema = z.object({ shopName: z.string() }).passthrough();

/** The workspace's name until an operator gives it one: never a business's. */
export const SOFTWARE_NAME = 'Adminium';

/** Whether a name may stand for the business: set, and not the software's own. */
function usable(name: unknown): name is string {
  return typeof name === 'string' && name.trim() !== '' && name.trim() !== SOFTWARE_NAME;
}

/** The host of an address, or null. */
function hostOf(address: string | null | undefined): string | null {
  if (address === null || address === undefined || address === '') return null;
  try {
    return new URL(address).hostname || null;
  } catch {
    return null;
  }
}

export interface BusinessNameParts {
  /** The pay page's own name, as saved. */
  payPage: string | null;
  /** The privacy setting "Business name". */
  setting: string | null;
  /** The workspace's name. */
  workspace: string | null;
  /** The public address the name falls back to: the pay address, else the server's. */
  origin: string | null;
}

/** The one order, on parts already read: the pay page, the setting, the workspace, the host; empty when none. */
export function pickBusinessName(parts: BusinessNameParts): string {
  for (const name of [parts.payPage, parts.setting, parts.workspace]) if (usable(name)) return name.trim();
  return hostOf(parts.origin) ?? '';
}

/**
 * The business's name, as every page a stranger sees spells it.
 * `origin` is the last fallback a caller may know better (a page's own public address).
 * `installId`: the install the stranger deals with, when the caller knows it;
 * `identity` lets the install's own settings be read live (Studio's alone without it).
 */
export async function businessName(meta: MetaDb, opts: { origin?: string | null | undefined; installId?: string | null | undefined; identity?: Omit<IdentityDeps, 'meta'> | undefined } = {}): Promise<string> {
  if (opts.installId !== undefined && opts.installId !== null) {
    const own = await installBusinessName(meta, opts.installId, opts.identity);
    if (own.name !== null) return own.name;
    // A partner's shop never speaks with the server's name: the host alone.
    if (!own.bare) return hostOf((await payAddress(meta)) ?? (opts.origin === undefined || opts.origin === null ? null : normalizePublicOrigin(opts.origin))) ?? '';
  }
  const parts = await partsOf(meta);
  const named = pickBusinessName(parts);
  if (named !== '') return named;
  const origin = (await payAddress(meta)) ?? (opts.origin === undefined || opts.origin === null ? null : normalizePublicOrigin(opts.origin));
  return pickBusinessName({ ...parts, origin });
}

/** The names kept for the whole server, without an address to fall back to. */
async function partsOf(meta: MetaDb): Promise<BusinessNameParts> {
  const settings = settingsRepo(meta);
  const page = await paymentSettingsRepo(meta).get(PAY_PAGE_SETTINGS_DOC, payPageNameSchema).catch(() => null);
  const [setting, workspace] = await Promise.all([settings.get('privacy.businessName'), settings.get('branding.appName')]);
  return { payPage: page?.shopName ?? null, setting, workspace, origin: null };
}

/**
 * The business's name for a page its own people read: the server's, else the
 * one its apps agree on in their own settings, else its public host. Empty
 * where there is none: an address like `localhost` names nobody.
 */
export async function ownBusinessName(meta: MetaDb, opts: { origin: string | null; identity?: Omit<IdentityDeps, 'meta'> | undefined }): Promise<string> {
  const server = pickBusinessName(await partsOf(meta));
  if (server !== '') return server;
  const names = new Set<string>();
  for (const install of await installsOf(meta).list('app')) {
    if (install.row.status !== 'installed') continue;
    const own = await installBusinessName(meta, install.row.id, opts.identity).catch(() => null);
    if (own?.name != null) names.add(own.name);
  }
  if (names.size === 1) return [...names][0]!;
  const host = hostOf(opts.origin);
  return host === null || isLoopbackHost(host) ? '' : host;
}

/**
 * An install's own business name, and whether it is the install that owns the
 * bare addresses (the server's own business). `name` is null while the
 * install has none, and for an install that is gone.
 */
export async function installBusinessName(meta: MetaDb, installId: string, identity?: Omit<IdentityDeps, 'meta'>): Promise<{ name: string | null; bare: boolean }> {
  const found = await installsOf(meta).findById(installId);
  if (found === null) return { name: null, bare: false };
  const bare = found.row.instanceSlug === BARE_SLUG;
  if (identity === undefined) {
    const stored = await storedIdentityOf(meta, installId);
    return { name: named(stored) ? stored.name.trim() : null, bare };
  }
  const effective = await identityOf({ meta, ...identity }, legalInstallOf(found));
  return { name: effective === null || !named(effective.identity) ? null : effective.identity.name.trim(), bare };
}

const payPageCountrySchema = z.object({ shopCountry: z.string().regex(/^[A-Z]{2}$/).nullable().optional() }).passthrough();

/**
 * The business's own country (ISO 3166-1 alpha-2), as its owner set it: the
 * pay page's shop country (Studio → Payments → the pay page). Null while it
 * is not set, or not readable.
 */
export async function businessCountry(meta: MetaDb): Promise<string | null> {
  const page = await paymentSettingsRepo(meta).get(PAY_PAGE_SETTINGS_DOC, payPageCountrySchema).catch(() => null);
  return page?.shopCountry ?? null;
}

/** The privacy notice: whose it is (the setting alone, never a fallback) and where it is; each null while not set. */
export interface PrivacyNotice {
  businessName: string | null;
  noticeUrl: string | null;
}

export async function privacyNoticeOf(meta: MetaDb): Promise<PrivacyNotice> {
  const settings = settingsRepo(meta);
  const [name, url] = await Promise.all([settings.get('privacy.businessName'), settings.get('privacy.noticeUrl')]);
  return { businessName: usable(name) ? name.trim() : null, noticeUrl: typeof url === 'string' && url.trim() !== '' ? url.trim() : null };
}

/**
 * Whether a new public form or chat may open: only once the privacy notice
 * is set, its business name and its address both. (Today's public pages, the
 * apps' checkouts and bookings, are not asked: they were open before this
 * setting existed.)
 *
 * Where the install is known (an install's own pages), its own published
 * privacy text with its own business name is ready too: a partner's shop
 * that wrote its privacy notice in Studio › Legal texts needs nothing of the
 * server's.
 */
export async function privacyNoticeReady(meta: MetaDb, installId?: string | null): Promise<boolean> {
  const notice = await privacyNoticeOf(meta);
  if (notice.businessName !== null && notice.noticeUrl !== null) return true;
  if (installId === undefined || installId === null) return false;
  const shown = await shownSet(meta, installId);
  const privacy = shown?.texts.find((text) => text.kind === 'privacy');
  return privacy !== undefined && privacy.body.trim() !== '' && (await installBusinessName(meta, installId)).name !== null;
}

/** The sender's postal address, or null while it is not set. */
export async function senderPostalAddress(meta: MetaDb): Promise<string | null> {
  const value = await settingsRepo(meta).get('email.postalAddress');
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}
