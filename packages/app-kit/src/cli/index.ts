// SPDX-License-Identifier: MIT
/**
 * `adminium-app`, the release and words commands every app runs.
 *
 * Called through the app's npm scripts or `npm exec --no -- adminium-app …`,
 * never a bare `npx`, which would fetch whatever a stranger publishes under the
 * name wherever the kit is not installed. Each command reads the app's own
 * values from the folder it runs in and from the environment.
 */
import { readFileSync } from 'node:fs';

import { CliError, processIo, type CliIo } from './io.js';
import { publish } from './publish.js';
import { r2 } from './r2-command.js';
import { serveDemo } from './serve-demo.js';
import { untranslated } from './untranslated.js';
import { words } from './words.js';

const USAGE = [
  'usage: adminium-app <command> [...]',
  '',
  '  publish [--dry-run]                     pack the built surfaces; without --dry-run, release them',
  '  r2 newest|floor|object                  the release checks that need no bucket',
  '  untranslated [--check|--print]          the deferred-translation ledger',
  '  words [--check]                         keep translations/ in order',
  '  serve-demo --base <path> --port <n>     serve the demo build as the website frames it',
  '  --version                               the kit\'s version',
].join('\n');

/** The kit's own version, from its package.json. */
export function version(): string {
  const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version?: unknown };
  return String(pkg.version);
}

export async function main(args: readonly string[], overrides: Partial<CliIo> = {}): Promise<number> {
  const io: CliIo = { ...processIo(), ...overrides };
  const [command, ...rest] = args;
  if (command === undefined || command === '--help' || command === '-h' || command === 'help') {
    (command === undefined ? io.err : io.out)(USAGE);
    return command === undefined ? 1 : 0;
  }
  if (command === '--version' || command === '-v') {
    io.out(version());
    return 0;
  }
  try {
    switch (command) {
      case 'publish':
        return await publish(rest, io);
      case 'r2':
        return await r2(rest, io);
      case 'untranslated':
        return untranslated(rest, io);
      case 'words':
        return await words(rest, io);
      case 'serve-demo':
        return await serveDemo(rest, io);
      default:
        io.err(`adminium-app: unknown command "${command}"\n\n${USAGE}`);
        return 1;
    }
  } catch (err) {
    // One message, no stack: every refusal says what to do. Messages name a
    // variable that is missing, never its value.
    const message = err instanceof CliError || err instanceof Error ? err.message : String(err);
    io.err(`adminium-app ${command}: ${message}`);
    return 1;
  }
}
