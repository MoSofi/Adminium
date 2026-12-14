// SPDX-License-Identifier: MIT
/**
 * Preloaded into the contract's Adminium (`node --import`) only when
 * `CONTRACT_ENGINE_RELEASE` names the release a checkout becomes.
 *
 * A checkout built before its version was moved still says the release
 * before in `apps/server/package.json`, and refuses, by that number, a
 * manifest whose floor is the release it is about to be. Its server reads its
 * version from that one file, so that one file's version is read as the
 * release named. Nothing else is touched.
 *
 * It imports nothing of this package, so it runs from the source too.
 */
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { fileURLToPath } from 'node:url';

/** Whether a path is a checkout's `apps/server/package.json`. */
export const isServerPackage = (path: unknown): boolean => {
  const file = path instanceof URL ? fileURLToPath(path) : String(path);
  return /[\\/]apps[\\/]server[\\/]package\.json$/.test(file);
};

/** A package file's text with its version replaced by `release`. */
export const asRelease = (text: string, release: string): string =>
  JSON.stringify({ ...(JSON.parse(text) as Record<string, unknown>), version: release });

/** Make `fs.readFileSync` read the server's package as `release`. */
export function readServerAs(release: string): void {
  const read = fs.readFileSync;
  const patched = function readFileSync(this: unknown, path: unknown, ...rest: unknown[]): string | Buffer {
    const out = (read as (...args: unknown[]) => string | Buffer).call(this, path, ...rest);
    if (!isServerPackage(path)) return out;
    const text = asRelease(typeof out === 'string' ? out : out.toString('utf8'), release);
    return typeof out === 'string' ? text : Buffer.from(text);
  };
  (fs as { readFileSync: unknown }).readFileSync = patched;
  syncBuiltinESMExports();
}

const release = process.env['CONTRACT_ENGINE_RELEASE'];
if (release !== undefined && release !== '') readServerAs(release);
