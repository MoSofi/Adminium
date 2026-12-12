// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `adminium skin <command>`: a shop's skin as a folder of data, made, checked,
 * previewed on the released app and packed.
 *
 * One entry in the command list that hands its arguments to a sub-command,
 * as `adminium app` does.
 */

import { parseFlags } from '../args.js';
import type { Command } from '../command.js';
import { CliUsageError, EXIT_OK } from '../exit.js';
import { skinCheckCommand } from './skin/check.js';
import { skinListCommand } from './skin/list.js';
import { skinNewCommand } from './skin/new.js';
import { skinPackCommand } from './skin/pack.js';
import { skinPreviewCommand } from './skin/preview.js';

/** In the order a person meets them. */
export const SKIN_COMMANDS: readonly Command[] = [skinListCommand, skinNewCommand, skinCheckCommand, skinPreviewCommand, skinPackCommand];

function listing(): string {
  const width = Math.max(...SKIN_COMMANDS.map((command) => command.name.length));
  return [
    'Usage: adminium skin <command> [folder] [options]',
    '',
    "A skin is a shop's own look as data: skin.json (colours, faces, words and",
    'each slot drawn in blocks), CSS per slot and OFL fonts, for one app.',
    '',
    'Commands:',
    ...SKIN_COMMANDS.map((command) => `  ${command.name.padEnd(width)}  ${command.summary}`),
    '',
    'Run  adminium skin <command> --help  for a command.',
  ].join('\n');
}

export const skinCommand: Command = {
  name: 'skin',
  summary: "Make, check, preview and pack a shop's skin for an app",
  usage: 'adminium skin <command> [folder] [options]',
  describe: listing().split('\n').slice(2).join('\n'),
  flags: {},
  subcommands: SKIN_COMMANDS,

  async run(ctx) {
    const [first, ...rest] = ctx.argv;
    if (first === undefined) {
      ctx.io.out(listing());
      return EXIT_OK;
    }
    const command = SKIN_COMMANDS.find((candidate) => candidate.name === first);
    if (command === undefined) {
      if (first.startsWith('-')) parseFlags([first], skinCommand.flags, 'skin');
      throw new CliUsageError(`Unknown skin command "${first}".`, 'skin');
    }
    return command.run({ ...ctx, argv: rest });
  },
};
