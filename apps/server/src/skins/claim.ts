// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What a staff preview may wear in place of an address's own skin: a stored
 * package (`key@version`, read from the add-on store, so Studio's "Preview on
 * my shop" and an update's Preview need nothing kept), or a draft (its id in
 * the server's draft store: the Designer's skin). Carried, signed, in the
 * preview cookie (`surfaces/coming-soon.ts`).
 */
export type SkinClaim = { kind: 'pkg'; key: string; version: string } | { kind: 'draft'; id: string };
