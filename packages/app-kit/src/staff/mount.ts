// SPDX-License-Identifier: MIT
/**
 * A browser-storage key of this install of the app.
 *
 * One Adminium may install an app once per database: the first install's
 * pages at `/apps/<key>/<side>/`, a later one's at `/apps/<key>/<slug>/<side>/`,
 * on the same origin. Keys written by both under one name would hand one
 * business's cart, language or session to the other. So a later install's keys
 * carry its slug (`shop-cart:<slug>`).
 *
 * The bare mount keeps the key it always had, so what people already hold
 * survives an update. A mapped domain is its own origin (its own storage), and
 * the demo and a standalone build are not mounts at all: all three keep the
 * bare key too.
 */

/** `:<slug>` for a later install's mount (`/apps/<key>/<slug>/<side>/`), else nothing. */
export function mountSuffix(base: string): string {
  const parts = base.split('/').filter((part) => part !== '');
  return parts.length === 4 && parts[0] === 'apps' ? `:${parts[2]}` : '';
}

/**
 * The mount a page at `pathname` is on: a later install's
 * `/apps/<key>/<slug>/<side>/` when the page is under one, the baked base for
 * everything else. Agrees with `configBase` wherever that yields a slug; it
 * differs on a mapped domain, where `configBase` answers `/` and this keeps
 * the baked base (which has no slug either way).
 */
export function mountBase(baked: string, pathname: string): string {
  const b = baked.split('/').filter((part) => part !== '');
  if (b.length !== 3 || b[0] !== 'apps') return baked;
  const [, appKey, side] = b;
  const [root, app, slug, foundSide] = pathname.split('/').filter((part) => part !== '');
  const later =
    root === 'apps' && app === appKey && foundSide === side && slug !== undefined && slug !== 'staff' && slug !== 'customer';
  return later ? `/apps/${appKey}/${slug}/${side}/` : baked;
}

/** `name` for the bare mount, `name:<slug>` for a later install's, given the mount's base (see `mountBase`). */
export function mountKey(name: string, base: string): string {
  return `${name}${mountSuffix(base)}`;
}
