// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `adminium template pack [folder] [--catalog]`: a template folder as a
 * file. Its pictures are cleaned first (what a camera wrote beside them taken
 * out), then it is reviewed, and it is written only when nothing must be
 * fixed: a person's own file, or with `--catalog` a submission for the
 * catalog's form.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { readTemplateDir } from '../../../project/templates/template-folder.js';
import { packTemplate, TemplateRefused } from '../../../templates/pack.js';
import { parseFlags, type FlagSpecs } from '../../args.js';
import type { Command } from '../../command.js';
import { EXIT_OK, EXIT_VALIDATION_FAILED } from '../../exit.js';
import { CONFIRM_OWN_FLAG, printLeft, printReview, reviewOptions, shown, templateFolder } from './shared.js';

const flags: FlagSpecs = {
  'confirm-own': CONFIRM_OWN_FLAG,
  catalog: { type: 'boolean', describe: "A submission for the catalog: held to its standards first" },
  out: { type: 'string', placeholder: '<dir>', describe: 'Where to write the file', defaultDescription: 'the folder above the template' },
};

export const templatePackCommand: Command = {
  name: 'pack',
  summary: 'Pack a template folder into a file to keep, share or submit',
  usage: 'adminium template pack [folder|name] [--catalog [--confirm-own]] [--out <dir>]',
  describe:
    "Cleans the pictures (what a camera wrote beside them, a place or a device,\n" +
    'is taken out), reviews the folder as  adminium template check  does, and\n' +
    'packs it only when nothing must be fixed. The fingerprint is written beside\n' +
    'the file. With --catalog it is held to the catalog\'s standards: a\n' +
    'submission for the form at adminium.dev/templates/submit/.',
  flags,

  async run(ctx) {
    const { io, deps, argv } = ctx;
    const { values, positionals } = parseFlags(argv, flags, 'template pack');
    const folder = templateFolder(ctx, positionals[0], 'template pack');
    const catalog = values['catalog'] === true;
    const { pkg, left } = readTemplateDir(folder);
    printLeft(io, left);
    let packed: Awaited<ReturnType<typeof packTemplate>>;
    try {
      packed = await packTemplate(pkg, reviewOptions(catalog, pkg, values['confirm-own'] === true));
    } catch (error) {
      if (!(error instanceof TemplateRefused)) throw error;
      printReview(io, error.review);
      io.err(`Not packed: ${error.message.replace(/^The template is not packed: /, '')}`);
      return EXIT_VALIDATION_FAILED;
    }
    const out = resolve(deps.cwd, typeof values['out'] === 'string' ? values['out'] : join(folder, '..'));
    mkdirSync(out, { recursive: true });
    writeFileSync(join(out, packed.fileName), packed.tarball);
    writeFileSync(join(out, `${packed.fileName}.integrity`), `${packed.integrity}\n`);
    if (packed.stripped.length > 0) io.out(`✓ Cleaned ${String(packed.stripped.length)} picture(s) of what a camera wrote: ${packed.stripped.join(', ')}`);
    io.out(`✓ ${shown(deps.cwd, join(out, packed.fileName))} (${String(packed.fileCount)} files)\n  ${packed.integrity}`);
    io.out(catalog ? 'Submit it at https://adminium.dev/templates/submit/' : 'Keep it, or hand it to someone: a site starts from it with  adminium template new --from <file>.');
    return EXIT_OK;
  },
};
