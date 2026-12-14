// SPDX-License-Identifier: MIT
/**
 * `adminium-app words`: keeps the app's `translations/` folder in order.
 *
 *   adminium-app words            write the folder
 *   adminium-app words --check    write nothing; exit 1 when the folder is not what it would write
 *
 * Reads the app's `scripts/words/config.mjs` (or `--config <file>`) from the
 * folder it runs in.
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { drift, plan, write, type WordsConfig } from '../words/convert.js';
import { ENGLISH } from '../words/folder.js';
import { CliError, parseFlags, type CliIo } from './io.js';

export const DEFAULT_CONFIG = 'scripts/words/config.mjs';

export async function words(args: readonly string[], io: CliIo): Promise<number> {
  const { flags, rest } = parseFlags(args, { booleans: ['--check'], values: ['--config'] });
  if (rest.length > 0) throw new CliError(`unknown argument(s): ${rest.join(' ')}`);
  const configPath = resolve(io.cwd, typeof flags['--config'] === 'string' ? flags['--config'] : DEFAULT_CONFIG);
  if (!existsSync(configPath)) throw new CliError(`no words config at ${configPath}`);
  const loaded = (await import(pathToFileURL(configPath).href)) as { default?: WordsConfig };
  if (loaded.default === undefined || typeof loaded.default !== 'object') throw new CliError(`${configPath} has no default export`);
  const { files, words: written, fromModules } = await plan(io.cwd, loaded.default);
  if (flags['--check'] === true) {
    const behind = drift(io.cwd, files);
    if (behind.length > 0) {
      io.err(`translations/ is not what \`adminium-app words\` writes:\n  ${behind.join('\n  ')}`);
      return 1;
    }
    io.out('translations/ is in order.');
    return 0;
  }
  write(io.cwd, files);
  const counts = Object.entries(written).map(([part, byTag]) => `${part} ${String(Object.keys(byTag[ENGLISH] ?? {}).length)}`);
  io.out(`translations/ written from ${fromModules ? 'the old modules' : 'itself'}: ${counts.join(', ')} English word(s).`);
  return 0;
}
