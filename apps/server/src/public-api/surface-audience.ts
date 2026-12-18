// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The customer surface a public API request is on, and whether its audience
 * lets the request through — asked on EVERY request, on the customer's
 * session, so a person taken off a surface's group is refused on their very
 * next request (see `surfaces/customer-surfaces.ts`).
 *
 * Only an app's own key has surfaces: an operator's own key (`managedBy`
 * null) answers as it always did.
 */
import { MAIN_SURFACE } from '@adminium/meta';

import { addressOfInstall, customerSurfaceOf, surfaceIdForHost, type CustomerSurface } from '../surfaces/customer-surfaces.js';
import { addressKey, type SurfaceSettings } from '../surfaces/settings.js';
import type { publicConfigOf } from './scope.js';

/** What `/public/config` answers a page. */
type PageConfig = ReturnType<typeof publicConfigOf>;

export interface RequestSurface {
  /** The install's address (`<key>` or `<key>~<slug>`). */
  address: string;
  /** The install's id, when the settings know it. */
  installId: string | null;
  /** The surface id the request is on. */
  id: string;
  /** The surface itself; null when the request's host names a surface the install no longer has. */
  surface: CustomerSurface | null;
}

/** The address of the install a key serves: its own install's, else the app's install on the key's database, else the bare one. */
export function addressOfKey(settings: SurfaceSettings, key: { managedBy: string; connectionId: string; installId?: string | null | undefined }): string {
  if (key.installId !== null && key.installId !== undefined) {
    const own = addressOfInstall(settings, key.installId);
    if (own !== null) return own;
  }
  const onDatabase = Object.entries(settings.installs ?? {}).find(
    ([address, install]) => install.connectionId === key.connectionId && (address === key.managedBy || address.startsWith(`${key.managedBy}~`)),
  );
  return onDatabase?.[0] ?? addressKey(key.managedBy, '');
}

/** The surface a request on an app's key is on; null for an operator's own key, which has no surfaces. */
export function requestSurfaceOf(
  settings: SurfaceSettings,
  key: { managedBy: string | null; connectionId: string; installId?: string | null | undefined },
  host: string | undefined,
  normalize: (host: string) => string,
): RequestSurface | null {
  if (key.managedBy === null) return null;
  const address = addressOfKey(settings, { ...key, managedBy: key.managedBy });
  const id = surfaceIdForHost(settings, address, host, normalize);
  return {
    address,
    installId: settings.installs?.[address]?.id ?? key.installId ?? null,
    id: id ?? MAIN_SURFACE,
    surface: id === null ? null : customerSurfaceOf(settings, address, id),
  };
}

/**
 * Doors every surface keeps open whatever its audience: the ways in (a claim,
 * a code, a sign-in link, a row's own link), the page's config and human
 * check, and the session's own routes (who am I, sign out everywhere, delete
 * my details, download my data). Each is the route's own address, as registered.
 */
export const SIGN_IN_DOORS: ReadonlySet<string> = new Set([
  '/public/config',
  '/public/challenge',
  '/public/claim',
  '/public/claim/code',
  '/public/claim/verify',
  '/public/claim/token',
  '/public/claim/link',
  '/public/claim/link/resend',
  '/public/claim/link/peek',
  '/public/claim/link/verify',
  '/public/claim/row-confirm/peek',
  '/public/claim/row-confirm/take',
  '/public/claim/row-link/renew',
  '/public/session',
  '/public/session/revoke-all',
  '/public/session/renew',
  '/public/session/alive',
  '/public/session/devices',
  '/public/session/devices/:id',
  '/public/account',
  '/public/account/data',
  '/public/texts',
  '/public/texts/standing',
]);

/**
 * Doors every surface keeps open to anyone, a closed one too, whatever the
 * app's entries say: an app's legal texts (the legal notice, the privacy
 * notice, the terms, the withdrawal information) are read before signing in
 * and while the shop is shut. Each answers only the install its key was made
 * for, and only what is published.
 */
export const ALWAYS_OPEN_DOORS: ReadonlySet<string> = new Set(['/public/legal', '/public/legal/versions/:number']);

/** The refusal each audience answer is sent as: status, code, words. */
export const AUDIENCE_REFUSALS = {
  closed: { status: 403, code: 'SURFACE_CLOSED', message: 'This shop is closed.' },
  'sign-in': { status: 401, code: 'SURFACE_SIGN_IN_REQUIRED', message: 'Sign in to open this shop.' },
  'not-member': { status: 403, code: 'SURFACE_NOT_MEMBER', message: 'This shop is open to invited customers only.' },
} as const;

/** Of a key's entries, what a closed surface's doors ask of them. */
interface EntriesOfKey {
  byRef: ReadonlyMap<string, { everySurface?: boolean | undefined; humanCheck?: boolean | undefined }>;
}

/**
 * The doors a closed surface (switched off, or a host whose surface is gone)
 * still answers, so the entries the app keeps open everywhere can be used
 * there; every other door of it stays shut:
 *
 * - `/public/config`, while the key has an entry kept open everywhere, or
 *   its app has legal texts (`legal`): the page draws its closed screen with
 *   the shop's zone and those entries (the route answers it reduced to them,
 *   `everySurfaceConfig`);
 * - `/public/challenge`, while such an entry asks for the human check
 *   ("Cancel a contract"): the challenge it hands out is spendable only on an
 *   entry kept open everywhere (`proof.ts`).
 *
 * A surface open only to signed-in or invited customers answers both to
 * anyone already (they are sign-in doors); there the challenge a visitor it
 * keeps out asks for a write is marked the same way.
 *
 * Null when the route is neither, or the key keeps nothing open that needs it.
 */
export function everySurfaceDoor(route: string, scope: EntriesOfKey, opts: { legal?: boolean } = {}): 'config' | 'challenge' | null {
  const entries = [...scope.byRef.values()].filter((entry) => entry.everySurface === true);
  // An app with legal texts keeps its config too: its page draws "closed" with the legal pages reachable.
  if (route === '/public/config') return entries.length > 0 || opts.legal === true ? 'config' : null;
  if (route === '/public/challenge') return entries.some((entry) => entry.humanCheck === true) ? 'challenge' : null;
  return null;
}

/**
 * The page config a surface that is shut to this visitor answers: the key's
 * own config with only the entries kept open everywhere, no way in, and no
 * documents. Nothing an open shop does not already show; less, in fact: the
 * catalogue's entries a closed shop does not answer are not named.
 */
export function everySurfaceConfig(config: PageConfig): PageConfig {
  const refs: PageConfig['refs'] = {};
  for (const [ref, entry] of Object.entries(config.refs)) if (entry.everySurface === true) refs[ref] = entry;
  return { ...config, claim: null, documents: { create: false }, refs };
}
