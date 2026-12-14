// SPDX-License-Identifier: MIT
/**
 * Which Adminium release a contract runs on.
 *
 * The contract installs the manifest that ships, at the app's floor, so the
 * Adminium under test is that release or a later one. Its release is what
 * its server's own `apps/server/package.json` says.
 *
 * A checkout built before its version was moved still says the release
 * before, and refuses a manifest whose floor is the one it is about to be.
 * `CONTRACT_ENGINE_RELEASE` names the release it becomes: the contract reads
 * the checkout as that release, and the server is run as it by preloading
 * {@link engineReleasePreload}. CI never sets it; it runs a released Adminium.
 *
 * Tests only, and Node only.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Whether release `a` is `b` or later, on major.minor.patch: a candidate counts as the release it is for. */
export function releaseAtLeast(a: string, b: string): boolean {
  const [x, y] = [a, b].map((v) => v.split(/[.-]/).slice(0, 3).map(Number));
  for (let i = 0; i < 3; i += 1) if (x?.[i] !== y?.[i]) return (x?.[i] ?? 0) > (y?.[i] ?? 0);
  return true;
}

/** The release of the server in an Adminium checkout, or null when there is no checkout there. */
export function serverRelease(adminiumRepo: string | undefined): string | null {
  if (adminiumRepo === undefined || adminiumRepo === '') return null;
  const file = join(adminiumRepo, 'apps', 'server', 'package.json');
  if (!existsSync(file)) return null;
  return (JSON.parse(readFileSync(file, 'utf8')) as { version?: string }).version ?? null;
}

export interface EngineReleaseOptions {
  /** The Adminium checkout under test (`ADMINIUM_REPO`). */
  adminiumRepo: string | undefined;
  /** The release a checkout built before its version moved becomes (`CONTRACT_ENGINE_RELEASE`). */
  becomes?: string | undefined;
  /** The app's floor. With `asked`, an older checkout is refused here by name. */
  floor?: string;
  /** Whether the contract was asked for; only then is the floor held. */
  asked?: boolean;
}

/** The Adminium under test. */
export interface EngineRelease {
  /** What the checkout's server says, or null with no checkout. */
  readonly found: string | null;
  /** The release it runs as: `becomes` when given, else `found`; null with no checkout. */
  readonly release: string | null;
  /** Whether it is that release or a later one (false with no checkout). */
  atLeast(release: string): boolean;
}

/**
 * The Adminium under test, refused when the contract is asked for and it is
 * older than the app's floor: an install that fails half way says far less.
 */
export function engineRelease(options: EngineReleaseOptions): EngineRelease {
  const found = serverRelease(options.adminiumRepo);
  const becomes = options.becomes === undefined || options.becomes === '' ? null : options.becomes;
  const release = found === null ? null : (becomes ?? found);
  const { floor } = options;
  if (options.asked === true && release !== null && floor !== undefined && !releaseAtLeast(release, floor)) {
    throw new Error(`the contract needs Adminium ${floor} or later, the app's floor; ADMINIUM_REPO has ${String(found)}`);
  }
  return { found, release, atLeast: (wanted) => release !== null && releaseAtLeast(release, wanted) };
}

/**
 * The module to preload into the contract's server (`node --import <this>`)
 * so it reads its own release as `CONTRACT_ENGINE_RELEASE` (set
 * `CONTRACT_ENGINE_CHECKOUT` to that checkout when another Adminium boots too). It does nothing
 * when that is unset.
 */
export function engineReleasePreload(): string {
  const built = new URL('./engine-release.js', import.meta.url);
  return existsSync(fileURLToPath(built)) ? built.href : new URL('./engine-release.ts', import.meta.url).href;
}
