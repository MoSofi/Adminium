// SPDX-License-Identifier: MIT
/**
 * Where an app's guest side lives, for a link Adminium puts in an email: the
 * app's own customer host when the operator mapped one, else the server's
 * public address with `/apps/<key>/customer`, else nowhere.
 *
 * ── NEVER THE REQUEST'S HOST ───────────────────────────────────────────────
 * A link in an email is only as trustworthy as the host it names. The Host
 * header of the request that asked for the email is the asker's to choose, so
 * a link built from it can point a sign-in at a look-alike page — the reset
 * link poisoning class. This reads only what the operator set: the mapped
 * domains and `system.publicOrigin`. With neither, there is no link to send,
 * and the caller says so to staff instead of guessing.
 */
import { publicKeysRepo, settingsRepo, type MetaDb } from '@adminium/meta';

import { normalizeHost } from '../security/csrf.js';
import { MAIN_SURFACE, primaryHostIn } from '../surfaces/customer-surfaces.js';
import { domainMappingFor, NO_SURFACE_SETTINGS, type DomainMapping } from '../surfaces/settings.js';

export interface GuestBaseDeps {
  meta: MetaDb;
  /**
   * The app's own customer host, when the caller already holds the domain
   * map (the surfaces' cache). Absent, the stored map is read.
   */
  hostFor?: ((appKey: string) => Promise<string | undefined>) | undefined;
}

/**
 * The host mapped to an app's customer side, in a domain map: the bare
 * install's (no instance), or a later install's (its slug is its instance);
 * of one customer surface (surface one when not named), its primary host.
 */
export function customerHostIn(domains: Readonly<Record<string, DomainMapping>>, appKey: string, slug = '', surface: string = MAIN_SURFACE): string | undefined {
  return primaryHostIn(domains, appKey, slug, surface);
}

/** The mapped customer host, read from the stored domain map. */
async function storedCustomerHost(meta: MetaDb, appKey: string, slug = '', surface: string = MAIN_SURFACE): Promise<string | undefined> {
  const domains = (await settingsRepo(meta).get('surfaces.domains')) as Record<string, DomainMapping> | null | undefined;
  return domains === null || domains === undefined ? undefined : customerHostIn(domains, appKey, slug, surface);
}

/**
 * The base every link into an install's guest side starts with, or null when
 * there is none. A later install's guests are at its own address
 * (`/apps/<key>/<slug>/customer`): a mail about a kiln row never links
 * into fernhill's.
 */
export async function guestBase(deps: GuestBaseDeps, appKey: string, slug = '', surface: string = MAIN_SURFACE): Promise<string | null> {
  // Another surface's links go to its own primary host: never surface one's, whatever the cache holds for it.
  const host =
    slug === '' && surface === MAIN_SURFACE
      ? await (deps.hostFor ?? ((key: string) => storedCustomerHost(deps.meta, key)))(appKey)
      : await storedCustomerHost(deps.meta, appKey, slug, surface);
  if (host !== undefined) return `https://${host}`;
  /*
   * A surface other than surface one with no host of its own has no address:
   * its people are never sent to surface one's shop, which may be open to
   * people they are not, or closed to them.
   */
  if (surface !== MAIN_SURFACE) return null;
  const origin = await settingsRepo(deps.meta).get('system.publicOrigin');
  return typeof origin === 'string' && origin !== '' ? `${origin.replace(/\/+$/, '')}/apps/${appKey}/${slug === '' ? '' : `${slug}/`}customer` : null;
}

/**
 * The base every link into an install's staff side (the desk) starts with,
 * ending in `/` so a route follows: the app's own staff host when the operator
 * mapped one to the bare install, else the server's public address with
 * `/apps/<key>/staff/`, else null. Never the request's host, as above.
 */
export async function staffBase(deps: { meta: MetaDb; staffHostFor?: ((appKey: string) => Promise<string | undefined>) | undefined }, appKey: string, slug = ''): Promise<string | null> {
  const host = slug === '' ? await deps.staffHostFor?.(appKey) : undefined;
  if (host !== undefined) return `https://${host}/`;
  const origin = await settingsRepo(deps.meta).get('system.publicOrigin');
  return typeof origin === 'string' && origin !== '' ? `${origin.replace(/\/+$/, '')}/apps/${appKey}/${slug === '' ? '' : `${slug}/`}staff/` : null;
}

/**
 * The address slug of an app's install on one database: `''` for the install
 * that owns the bare addresses, its own slug for a later one, null when the
 * app is not installed there.
 */
export async function installSlugOn(meta: MetaDb, appKey: string, connectionId: string): Promise<string | null> {
  const row = await meta.db
    .selectFrom('adminium_manifests')
    .select('instanceSlug')
    .where('manifestKey', '=', appKey)
    .where('kind', '=', 'app')
    .where('connectionId', '=', connectionId)
    .executeTakeFirst();
  return row?.instanceSlug ?? null;
}

/**
 * The guest base of an app's install on one database: a key, a sign-in link
 * or a mail of Kiln's links into Kiln's guest side, never Fernhill's. Null
 * when the app is not installed there, as when it has no address.
 */
export async function guestBaseOn(deps: GuestBaseDeps, appKey: string, connectionId: string): Promise<string | null> {
  const slug = await installSlugOn(deps.meta, appKey, connectionId);
  return slug === null ? null : await guestBase(deps, appKey, slug);
}

/**
 * The same guest side for a signed-in person trying it out (a rehearsal, a
 * test payment): their session lives on the host they are on, so the way back
 * stays there. A PATH on that host, never an address with the host in it: the
 * `Host` header only chooses between the two paths, it is written nowhere.
 * On a host mapped to something else, the operator's own address, as above.
 */
export async function guestBaseHere(deps: GuestBaseDeps, appKey: string, connectionId: string, host: string | undefined): Promise<string | null> {
  const slug = await installSlugOn(deps.meta, appKey, connectionId);
  if (slug === null) return null;
  const domains = ((await settingsRepo(deps.meta).get('surfaces.domains')) ?? {}) as Record<string, DomainMapping>;
  const mapped = domainMappingFor({ ...NO_SURFACE_SETTINGS, domains }, host, normalizeHost);
  if (mapped === null) return `/apps/${appKey}/${slug === '' ? '' : `${slug}/`}customer`;
  return mapped.appKey === appKey && mapped.side === 'customer' && (mapped.instance ?? '') === slug ? '' : await guestBase(deps, appKey, slug);
}

/** Whether the server's public address is set: what a later install's guest links start with until a host is mapped to it. */
export async function hasPublicOrigin(meta: MetaDb): Promise<boolean> {
  const origin = await settingsRepo(meta).get('system.publicOrigin');
  return typeof origin === 'string' && origin !== '';
}

/**
 * The guest base of the install an app's key was made by: the key's own
 * install when it names one, which is where its guests are whatever database
 * the key reads (an install kept for the whole server, from before an app was
 * installed per database, has keys on a database it is not recorded on).
 * Else the app's install on the key's database. Null for an operator's own
 * key, and when neither has an address.
 */
export async function guestBaseOfKey(deps: GuestBaseDeps, key: { keyId: string; managedBy: string | null; connectionId: string }, surface: string = MAIN_SURFACE): Promise<string | null> {
  if (key.managedBy === null) return null;
  const installId = (await publicKeysRepo(deps.meta).findById(key.keyId))?.installId ?? null;
  if (installId !== null) {
    const own = await deps.meta.db
      .selectFrom('adminium_manifests')
      .select('instanceSlug')
      .where('id', '=', installId)
      .where('manifestKey', '=', key.managedBy)
      .where('kind', '=', 'app')
      .executeTakeFirst();
    if (own !== undefined) return guestBase(deps, key.managedBy, own.instanceSlug, surface);
  }
  const slug = await installSlugOn(deps.meta, key.managedBy, key.connectionId);
  return slug === null ? null : await guestBase(deps, key.managedBy, slug, surface);
}
