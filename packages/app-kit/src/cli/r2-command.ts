// SPDX-License-Identifier: MIT
/**
 * `adminium-app r2`: the release checks that need no bucket.
 *
 *   adminium-app r2 newest    the newest published Adminium (the greater of `latest` and `next`)
 *   adminium-app r2 floor     refuse a manifest.json minimum no published Adminium meets
 *   adminium-app r2 object    the bucket path this version would be released at
 *
 * `publish` runs the same checks first; these let a workflow or a person ask
 * before packing anything. A release-candidate floor (`0.4.0-rc.5`) passes once
 * that candidate is on `next`.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { CliError, parseFlags, type CliIo } from './io.js';
import { assertMinimumReleased, newestAdminium, objectKeyFor, registryFromEnv } from './r2.js';

function manifestOf(cwd: string): { key?: unknown; version?: unknown; kind?: unknown } {
  const file = join(cwd, 'manifest.json');
  if (!existsSync(file)) throw new CliError(`no manifest.json in ${cwd}: run this from the app's root`);
  return JSON.parse(readFileSync(file, 'utf8')) as { key?: unknown; version?: unknown; kind?: unknown };
}

export async function r2(args: readonly string[], io: CliIo): Promise<number> {
  const { rest } = parseFlags(args, {});
  const [what, ...extra] = rest;
  if (extra.length > 0) throw new CliError(`unknown argument(s): ${extra.join(' ')}`);
  const newest = (): Promise<string> => newestAdminium({ registry: registryFromEnv(io.env), fetchImpl: io.fetch });
  switch (what) {
    case 'newest':
      io.out(await newest());
      return 0;
    case 'floor': {
      const manifest = manifestOf(io.cwd);
      const latest = await newest();
      const minimum = assertMinimumReleased(manifest, latest);
      io.out(`${String(manifest.key)}@${String(manifest.version)} needs Adminium ${minimum}; the newest published is ${latest}`);
      return 0;
    }
    case 'object': {
      const manifest = manifestOf(io.cwd);
      io.out(objectKeyFor({ kind: manifest.kind === 'add-on' ? 'add-on' : 'app', key: manifest.key, version: manifest.version }));
      return 0;
    }
    default:
      throw new CliError(`r2 takes newest, floor or object${what === undefined ? '' : `, not "${what}"`}`);
  }
}
