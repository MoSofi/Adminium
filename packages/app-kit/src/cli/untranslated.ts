// SPDX-License-Identifier: MIT
/**
 * `adminium-app untranslated`: the deferred-translation ledger.
 *
 *   adminium-app untranslated                    write the ledger
 *   adminium-app untranslated --check            exit 1 if it is out of date
 *   adminium-app untranslated --print            print it, write nothing
 *   adminium-app untranslated --root <dir>       scan somewhere else (`src/i18n`)
 *   adminium-app untranslated --out <file>       the ledger's path (`src/i18n/untranslated.json`)
 *
 * A committed file and not just a count: adding a deferral to a change shows up
 * as `"count": 3 → 4` next to the key that caused it, and `--check` fails the
 * build of anyone who defers a word without recording it.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { DEFAULT_OUT, DEFAULT_ROOT, ledger, serialize } from '../words/untranslated.js';
import { CliError, parseFlags, type CliIo } from './io.js';

export function untranslated(args: readonly string[], io: CliIo): number {
  const { flags, rest } = parseFlags(args, { booleans: ['--check', '--print'], values: ['--root', '--out'] });
  if (rest.length > 0) throw new CliError(`unknown argument(s): ${rest.join(' ')}`);
  const root = typeof flags['--root'] === 'string' ? flags['--root'] : DEFAULT_ROOT;
  const out = typeof flags['--out'] === 'string' ? flags['--out'] : DEFAULT_OUT;
  const text = serialize(ledger(resolve(io.cwd, root), out));

  if (flags['--print'] === true) {
    io.out(text.trimEnd());
    return 0;
  }

  const file = resolve(io.cwd, out);
  let current: string | null;
  try {
    current = readFileSync(file, 'utf8');
  } catch {
    current = null;
  }

  if (flags['--check'] === true) {
    if (current === text) return 0;
    io.err(
      `${out} is out of date. Run \`npm exec --no -- adminium-app untranslated\` and commit the result.\n\n` +
        `expected:\n${text}\ngot:\n${current ?? '(missing)'}`,
    );
    return 1;
  }

  if (current !== text) {
    writeFileSync(file, text);
    io.out(`wrote ${out}`);
  }
  return 0;
}
