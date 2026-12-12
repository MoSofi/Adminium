// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `adminium words <command>`: a package's `translations/` folder, checked as a
 * server reads it, and filled with the words people changed on a server: pulled
 * from it, or accepted from a file it saved with Export for Adminium.
 *
 * One entry in the command list that hands its arguments to a sub-command,
 * as `adminium skin` does.
 */

import { parseFlags } from '../args.js';
import type { Command } from '../command.js';
import { CliUsageError, EXIT_OK } from '../exit.js';
import { wordsAcceptCommand } from './words/accept.js';
import { wordsCheckCommand } from './words/check.js';
import { wordsPullCommand } from './words/pull.js';

export const WORDS_COMMANDS: readonly Command[] = [wordsCheckCommand, wordsPullCommand, wordsAcceptCommand];

function listing(): string {
  const width = Math.max(...WORDS_COMMANDS.map((command) => command.name.length));
  return [
    'Usage: adminium words <command> [folder] [options]',
    '',
    "A package's words live in translations/: index.json, then one file per",
    'part (staff, customer, shared, manifest) and language.',
    '',
    'Commands:',
    ...WORDS_COMMANDS.map((command) => `  ${command.name.padEnd(width)}  ${command.summary}`),
    '',
    'Run  adminium words <command> --help  for a command.',
  ].join('\n');
}

export const wordsCommand: Command = {
  name: 'words',
  summary: "Check a package's translations/ folder, and pull or accept changed words into it",
  usage: 'adminium words <command> [folder] [options]',
  describe: listing().split('\n').slice(2).join('\n'),
  flags: {},
  subcommands: WORDS_COMMANDS,

  async run(ctx) {
    const [first, ...rest] = ctx.argv;
    if (first === undefined) {
      ctx.io.out(listing());
      return EXIT_OK;
    }
    const command = WORDS_COMMANDS.find((candidate) => candidate.name === first);
    if (command === undefined) {
      if (first.startsWith('-')) parseFlags([first], wordsCommand.flags, 'words');
      throw new CliUsageError(`Unknown words command "${first}".`, 'words');
    }
    return command.run({ ...ctx, argv: rest });
  },
};
