// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `adminium template check [folder] [--catalog]`: the review a template
 * folder gets at its pack, at every remix and from the catalog's reviewer,
 * run at home, in plain words.
 */

import { readTemplateDir } from '../../../project/templates/template-folder.js';
import { reviewTemplate } from '../../../templates/review.js';
import { parseFlags, type FlagSpecs } from '../../args.js';
import type { Command } from '../../command.js';
import { EXIT_OK, EXIT_VALIDATION_FAILED } from '../../exit.js';
import { CONFIRM_OWN_FLAG, printLeft, printReview, reviewOptions, shown, templateFolder } from './shared.js';

const flags: FlagSpecs = {
  'confirm-own': CONFIRM_OWN_FLAG,
  catalog: { type: 'boolean', describe: "Hold it to the catalog's standards: fonts as their upstream files, pictures cleaned and described, words checked" },
  json: { type: 'boolean', describe: 'Print the review as JSON' },
};

export const templateCheckCommand: Command = {
  name: 'check',
  summary: 'Review a template folder against what a template may hold',
  usage: 'adminium template check [folder|name] [--catalog [--confirm-own]] [--json]',
  describe:
    "Reviews the folder as the package it would be: only an app's parts, its\n" +
    'site, sample rows and pictures; no code, no keys, no real addresses or\n' +
    'phone numbers in the sample rows; pictures credited, fonts under the OFL.\n' +
    "A name is a folder under the project's templates/. --catalog holds it to\n" +
    "the catalog's standards. Exits 2 when something must be fixed.",
  flags,

  async run(ctx) {
    const { io, deps, argv } = ctx;
    const { values, positionals } = parseFlags(argv, flags, 'template check');
    const folder = templateFolder(ctx, positionals[0], 'template check');
    const catalog = values['catalog'] === true;
    const { pkg, left } = readTemplateDir(folder);
    const review = await reviewTemplate(pkg, reviewOptions(catalog, pkg, values['confirm-own'] === true));
    if (values['json'] === true) {
      // The composed app and the site document are the folder's own files again: left out.
      const { profile, verdict, findings, languages, incomplete, strings, fonts, pictures } = review;
      io.out(JSON.stringify({ folder, left, profile, verdict, findings, languages, incomplete, strings, fonts, pictures }, null, 2));
    } else {
      io.out(`Checked ${shown(deps.cwd, folder)} as ${catalog ? 'a catalog template' : 'your own template'}.`);
      printLeft(io, left);
      printReview(io, review);
    }
    return review.verdict === 'pass' ? EXIT_OK : EXIT_VALIDATION_FAILED;
  },
};
