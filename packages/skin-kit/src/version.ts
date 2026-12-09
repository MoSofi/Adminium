// SPDX-License-Identifier: MIT
/**
 * Versions: the kit's vocabulary version and an app's contract version are
 * both `major.minor`. A minor only adds; a major may take away.
 *
 * A skin written for `1.2` fits an app at `1.2`, `1.3`… and never one at
 * `1.1` (it may use what 1.2 added) or `2.0` (that may have removed it).
 *
 * Pure.
 */

/**
 * The block vocabulary and envelope this package speaks. 1.1 added pages: a
 * skin's own pages and an app's contract's page prefix. 1.2 added, in the
 * contract, per-theme derived shares, the contract button's pinned corner,
 * hosts in a reusable slot, a page title's heading level and `together`
 * props; in the CSS, token-only patterns and caps on repeats and lengths.
 * 1.3 draws pages with the site format: a skin's pages may be written in it,
 * and an app's contract may say it takes its served pages in it.
 */
export const KIT_VERSION = '1.3';

const VERSION_RE = /^(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})$/;

export interface Version {
  major: number;
  minor: number;
}

/** `major.minor`, read; null when it isn't one. */
export function parseVersion(value: unknown): Version | null {
  if (typeof value !== 'string') return null;
  const m = VERSION_RE.exec(value);
  return m === null ? null : { major: Number(m[1]), minor: Number(m[2]) };
}

/** Whether something written for `wanted` can be drawn by `has`: same major, minor no higher. */
export function fits(has: string, wanted: string): boolean {
  const a = parseVersion(has);
  const b = parseVersion(wanted);
  return a !== null && b !== null && a.major === b.major && b.minor <= a.minor;
}

/** Why `wanted` doesn't fit `has`, in words, or null when it does. */
export function fitProblem(what: string, has: string, wanted: string): string | null {
  const a = parseVersion(has);
  const b = parseVersion(wanted);
  if (b === null) return `${what} "${String(wanted)}" is not a version (major.minor)`;
  if (a === null) return `${what}: the app's own version "${String(has)}" is not a version`;
  if (a.major !== b.major) return `${what} ${wanted} is written for version ${String(b.major)}; this app speaks ${has}`;
  if (b.minor > a.minor) return `${what} ${wanted} needs a newer app: this one speaks ${has}`;
  return null;
}
