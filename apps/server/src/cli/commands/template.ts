// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `adminium template <command>`: a site to start from, as a folder made from
 * a site app, checked, previewed and packed.
 *
 * One entry in the command list that hands its arguments to a sub-command,
 * as `adminium skin` does. Left out of the root help while sites are being
 * built (`ADMINIUM_EXPERIMENTAL_SITES`).
 */

import { parseFlags } from '../args.js';
import type { Command } from '../command.js';
import { CliUsageError, EXIT_OK } from '../exit.js';
import { templateCheckCommand } from './template/check.js';
import { templateListCommand } from './template/list.js';
import { templateNewCommand } from './template/new.js';
import { templatePackCommand } from './template/pack.js';
import { templatePreviewCommand } from './template/preview.js';

/** In the order a person meets them. */
export const TEMPLATE_COMMANDS: readonly Command[] = [templateListCommand, templateNewCommand, templateCheckCommand, templatePreviewCommand, templatePackCommand];

function listing(): string {
  const width = Math.max(...TEMPLATE_COMMANDS.map((command) => command.name.length));
  return [
    'Usage: adminium template <command> [folder] [options]',
    '',
    'A template is a site to start from: a site app as data (its tables and',
    "pages, its site, made-up sample rows and pictures), which a remix copies",
    "into a new app of someone's own. Nothing in it runs.",
    '',
    'Commands:',
    ...TEMPLATE_COMMANDS.map((command) => `  ${command.name.padEnd(width)}  ${command.summary}`),
    '',
    'Run  adminium template <command> --help  for a command.',
  ].join('\n');
}

export const templateCommand: Command = {
  name: 'template',
  summary: 'Make, check, preview and pack a site template',
  usage: 'adminium template <command> [folder] [options]',
  describe: listing().split('\n').slice(2).join('\n'),
  flags: {},
  hidden: true,
  subcommands: TEMPLATE_COMMANDS,

  async run(ctx) {
    const [first, ...rest] = ctx.argv;
    if (first === undefined) {
      ctx.io.out(listing());
      return EXIT_OK;
    }
    const command = TEMPLATE_COMMANDS.find((candidate) => candidate.name === first);
    if (command === undefined) {
      if (first.startsWith('-')) parseFlags([first], templateCommand.flags, 'template');
      throw new CliUsageError(`Unknown template command "${first}".`, 'template');
    }
    return command.run({ ...ctx, argv: rest });
  },
};
