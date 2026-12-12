// SPDX-License-Identifier: AGPL-3.0-only
/**
 * SEVERAL CUSTOMER SURFACES ON ONE INSTALL of an app: the open shop, a trade
 * shop, a members' shop, each with its own name, domains, audience and skin,
 * over the one back end and the one customer key.
 *
 * ── SURFACE ONE IS ALWAYS THERE ────────────────────────────────────────────
 * Every install has surface one, `main`: the customer side as it always was.
 * An install that never adds a surface has exactly it, open to everyone, and
 * every domain mapped before surfaces existed is its. Nothing about such an
 * install changes.
 *
 * ── WHICH SURFACE A REQUEST IS ON ──────────────────────────────────────────
 * Its host, when the host is mapped to this install's customer side; else
 * surface one (the install's own path, an unmapped host). A forged `Host` can
 * only pick another of the same install's surfaces, and that opens nothing:
 * what a surface closes is checked on the customer's SESSION, and a session
 * is only a session on the surface it was opened on.
 *
 * ── NEVER ANOTHER SURFACE'S ────────────────────────────────────────────────
 * A host mapped to a surface that no longer exists answers as no surface at
 * all (`null`): it draws "not available", never surface one's shop.
 */
import { MAIN_SURFACE, type ComingSoonSetting, type CustomerSurfaceSetting, type SurfaceAudience } from '@adminium/meta';

import { addressKey, type DomainMapping, type SurfaceSettings } from './settings.js';

export { MAIN_SURFACE };

/** One customer surface of an install, as everything that reads it sees it. */
export interface CustomerSurface {
  id: string;
  /** The owner's name for it; null for surface one when they gave none (the app's own name is used). */
  name: string | null;
  audience: SurfaceAudience;
  /** Switched on. A surface switched off answers only what an app keeps open on every surface. */
  open: boolean;
  /** A skin package key; null for none; undefined for the install's own. */
  skin: string | null | undefined;
  /**
   * Coming soon: every public door answers the engine's coming-soon page
   * (`coming-soon.ts`). Null while live, and always on a surface switched
   * off: the three states are one or another, and off wins.
   */
  soon: ComingSoon | null;
}

/** What a coming-soon address shows besides the business: both optional. */
export interface ComingSoon {
  message: string | null;
  /** `YYYY-MM-DD`. */
  opensOn: string | null;
}

function soonOf(setting: ComingSoonSetting | undefined): ComingSoon | null {
  return setting === undefined ? null : { message: setting.message ?? null, opensOn: setting.opensOn ?? null };
}

function surfaceFrom(entry: CustomerSurfaceSetting, soon: Readonly<Record<string, ComingSoonSetting>>): CustomerSurface {
  const open = entry.off !== true;
  return { id: entry.id, name: entry.name ?? null, audience: entry.audience ?? 'open', open, skin: entry.skin, soon: open ? soonOf(soon[entry.id]) : null };
}

/** An install's customer surfaces, surface one first. Never empty. */
export function customerSurfacesOf(settings: SurfaceSettings, address: string): CustomerSurface[] {
  const listed = settings.apps[address]?.customerSurfaces ?? [];
  const soon = settings.comingSoon?.[address] ?? {};
  const main = listed.find((entry) => entry.id === MAIN_SURFACE) ?? { id: MAIN_SURFACE };
  return [surfaceFrom(main, soon), ...listed.filter((entry) => entry.id !== MAIN_SURFACE).map((entry) => surfaceFrom(entry, soon))];
}

/** Whether any customer address on this server is coming soon: the gate's fast path. */
export function anyComingSoon(settings: SurfaceSettings): boolean {
  return Object.values(settings.comingSoon ?? {}).some((surfaces) => Object.keys(surfaces).length > 0);
}

/** One surface of an install by id (null or absent is surface one); null when the install has no such surface. */
export function customerSurfaceOf(settings: SurfaceSettings, address: string, id: string | null | undefined): CustomerSurface | null {
  const wanted = id ?? MAIN_SURFACE;
  return customerSurfacesOf(settings, address).find((surface) => surface.id === wanted) ?? null;
}

/** The address of the install a mapping names: its app key, or `<key>~<slug>` for a later install. */
export function addressOfMapping(settings: SurfaceSettings, mapping: Pick<DomainMapping, 'appKey' | 'instance'>): string {
  const slug = mapping.instance ?? '';
  if (slug === '') return mapping.appKey;
  const owned = addressKey(mapping.appKey, slug);
  return settings.installs?.[owned] !== undefined ? owned : mapping.appKey;
}

/** The address of an install by its id, or null when no install has it. */
export function addressOfInstall(settings: SurfaceSettings, installId: string): string | null {
  return Object.entries(settings.installs ?? {}).find(([, install]) => install.id === installId)?.[0] ?? null;
}

/** The address slug an install answers at: `''` for the bare install. */
export function slugOfAddress(address: string): string {
  const at = address.indexOf('~');
  return at === -1 ? '' : address.slice(at + 1);
}

/**
 * The surface id a host serves for one install: the mapping's surface (absent
 * is surface one) when the host is mapped to that install's customer side,
 * else surface one. Null when the host is mapped to a surface the install no
 * longer has: such a host serves nothing.
 */
export function surfaceIdForHost(
  settings: SurfaceSettings,
  address: string,
  host: string | undefined,
  normalize: (host: string) => string,
): string | null {
  if (host === undefined || host === '') return MAIN_SURFACE;
  const wanted = normalize(host);
  for (const [mapped, target] of Object.entries(settings.domains)) {
    if (normalize(mapped) !== wanted) continue;
    if (target.side !== 'customer' || addressOfMapping(settings, target) !== address) return MAIN_SURFACE;
    const id = target.surface ?? MAIN_SURFACE;
    return customerSurfaceOf(settings, address, id) === null ? null : id;
  }
  return MAIN_SURFACE;
}

/** Whether a domain map entry is one of this install's customer surface's hosts. */
function servesSurface(target: DomainMapping, appKey: string, slug: string, surface: string): boolean {
  return target.appKey === appKey && target.side === 'customer' && (target.instance ?? '') === slug && (target.surface ?? MAIN_SURFACE) === surface;
}

/**
 * The host a customer surface's mail links use: the host marked primary, else
 * the first mapped to it, else none. Surface one with one host is exactly
 * what it was before surfaces: the first host mapped to the customer side.
 */
export function primaryHostIn(domains: Readonly<Record<string, DomainMapping>>, appKey: string, slug = '', surface: string = MAIN_SURFACE): string | undefined {
  const hosts = Object.entries(domains).filter(([, target]) => servesSurface(target, appKey, slug, surface));
  return (hosts.find(([, target]) => target.primary === true) ?? hosts[0])?.[0];
}

/** The hosts mapped to one customer surface, primary first. */
export function hostsOfSurface(domains: Readonly<Record<string, DomainMapping>>, appKey: string, slug: string, surface: string): string[] {
  const hosts = Object.entries(domains).filter(([, target]) => servesSurface(target, appKey, slug, surface));
  const primary = primaryHostIn(domains, appKey, slug, surface);
  return hosts.map(([host]) => host).sort((a, b) => (a === primary ? -1 : b === primary ? 1 : 0));
}

/**
 * Whether a customer surface shows the install's Landing pages to anyone
 * (from Adminium 0.3.91): only an open surface that is switched on. A
 * members-only surface (`signed-in`, `group`), one switched off, or a host
 * whose surface is gone (null) keeps them out of its `surface-config.json`,
 * its `_pages/` folder and the head of its in-site pages. Those are fetched
 * without the customer's session (a session rides a header the public API
 * reads; a picture or a page load sends none), so the visitor cannot be
 * judged there and the pages stay with the app's own signed-in reads.
 */
export function showsPagesToAnyone(surface: CustomerSurface | null): boolean {
  return surface !== null && surface.open && surface.audience === 'open';
}

/** The customer surface a request's host names for one install: surface one when unmapped; null when its surface is gone. */
export function customerSurfaceForHost(settings: SurfaceSettings, address: string, host: string | undefined, normalize: (host: string) => string): CustomerSurface | null {
  const id = surfaceIdForHost(settings, address, host, normalize);
  return id === null ? null : customerSurfaceOf(settings, address, id);
}

/** What a customer surface tells its app in `surface-config.json`. */
export interface SurfaceConfigEntry {
  id: string;
  name: string | null;
  audience: SurfaceAudience;
  open: boolean;
  /** The host its mail links use, or null when none is mapped. */
  primary: string | null;
}

export function surfaceConfigEntry(settings: SurfaceSettings, address: string, surface: CustomerSurface): SurfaceConfigEntry {
  const at = address.indexOf('~');
  const appKey = at === -1 ? address : address.slice(0, at);
  return {
    id: surface.id,
    name: surface.name,
    audience: surface.audience,
    open: surface.open,
    primary: primaryHostIn(settings.domains, appKey, slugOfAddress(address), surface.id) ?? null,
  };
}

/**
 * How long a signed-in customer's account lasts on a surface that is not
 * open: two weeks from its last use, never more than sixty days. A sign-in on
 * an open surface stays as short as it always was.
 */
export const ACCOUNT_SESSION_IDLE_MS = 14 * 24 * 60 * 60_000;
export const ACCOUNT_SESSION_MAX_MS = 60 * 24 * 60 * 60_000;

/** Why a request on a surface is refused, or null when it may go on. */
export type AudienceRefusal = 'closed' | 'sign-in' | 'not-member';

/**
 * The audience of a surface, held against one request. `alwaysOpen` is a
 * request every surface answers (a sign-in door, or an entry the app keeps
 * open everywhere: its legal pages and "Cancel a contract"). A switched-off
 * surface answers only an entry the app keeps open everywhere.
 */
export async function audienceRefusal(input: {
  surface: CustomerSurface;
  /** The entry the request names is kept open on every surface. */
  everySurface: boolean;
  /** A sign-in door, or the session's own routes. */
  signInDoor: boolean;
  session: { level: 'lookup' | 'verified'; addr: string | null } | null;
  isMember: (addressHash: string) => Promise<boolean>;
}): Promise<AudienceRefusal | null> {
  const { surface, session } = input;
  if (input.everySurface) return null;
  if (!surface.open) return 'closed';
  if (surface.audience === 'open' || input.signInDoor) return null;
  if (session === null || session.level !== 'verified') return 'sign-in';
  if (surface.audience === 'signed-in') return null;
  if (session.addr === null) return 'not-member';
  return (await input.isMember(session.addr)) ? null : 'not-member';
}
