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
 * my details). Each is the route's own address, as registered.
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
  '/public/session',
  '/public/session/revoke-all',
  '/public/account',
  '/public/texts',
  '/public/texts/standing',
]);

/** The refusal each audience answer is sent as: status, code, words. */
export const AUDIENCE_REFUSALS = {
  closed: { status: 403, code: 'SURFACE_CLOSED', message: 'This shop is closed.' },
  'sign-in': { status: 401, code: 'SURFACE_SIGN_IN_REQUIRED', message: 'Sign in to open this shop.' },
  'not-member': { status: 403, code: 'SURFACE_NOT_MEMBER', message: 'This shop is open to invited customers only.' },
} as const;
