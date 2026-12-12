// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `adminium skin check`: the kit's review of a skin folder, the one the
 * Designer, the catalog's form and its reviewer run.
 */

import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { upstreamFile } from '../../../designer/skin/fonts.js';
import { browserMissing, browsersAvailable, fixSkin, reviewSkin, type BrowserName, type ReviewFinding, type SkinReview } from '@adminium/skin-kit/testing';

import { parseFlags, type FlagSpecs } from '../../args.js';
import type { Command, CommandContext } from '../../command.js';
import { CliError, EXIT_OK, EXIT_VALIDATION_FAILED } from '../../exit.js';
import { folderAndContract, SOURCE_FLAGS } from './shared.js';

const flags: FlagSpecs = {
  ...SOURCE_FLAGS,
  catalog: { type: 'boolean', describe: "Hold it to the catalog's standards: no pictures or pages, upstream fonts, every string listed" },
  fix: { type: 'boolean', describe: 'Make the repairs that need no judgement, write them to the folder, and check again' },
  browsers: { type: 'boolean', describe: 'Read the CSS in Chromium and WebKit, and stop if either is not installed (by default it is read in whichever of them is)' },
  json: { type: 'boolean', describe: 'Print the review as JSON' },
};

const MARK: Record<ReviewFinding['level'], string> = { 'must-fix': '✗', 'should-fix': '!', note: '·' };

export function printReview(io: CommandContext['io'], review: SkinReview): void {
  for (const f of review.findings) io.out(`${MARK[f.level]} ${f.where}: ${f.words}${f.fix === undefined ? '' : '  (--fix repairs it)'}`);
  const count = (level: ReviewFinding['level']) => review.findings.filter((f) => f.level === level).length;
  io.out('');
  io.out(`Languages: ${review.languages.length === 0 ? 'none complete' : review.languages.join(', ')}${review.incomplete.length === 0 ? '' : ` (incomplete: ${review.incomplete.map((i) => i.language).join(', ')})`}`);
  io.out(review.verdict === 'pass' ? `✓ Nothing must be fixed (${String(count('should-fix'))} should-fix, ${String(count('note'))} note(s)).` : `${String(count('must-fix'))} must-fix, ${String(count('should-fix'))} should-fix.`);
}

const CSS_BROWSERS: readonly BrowserName[] = ['chromium', 'webkit'];

/**
 * The browsers the CSS is read in: whichever of Chromium and WebKit are
 * installed here, so what a shopper's browser leaves out is listed by
 * default; with `required`, both, or a stop that says what to install.
 */
export async function cssBrowsers(required: boolean): Promise<BrowserName[]> {
  if (!required) return browsersAvailable(CSS_BROWSERS);
  for (const name of CSS_BROWSERS) {
    const missing = await browserMissing(name);
    if (missing !== null) throw new CliError(missing);
  }
  return [...CSS_BROWSERS];
}

export const skinCheckCommand: Command = {
  name: 'check',
  summary: "Review a skin folder against its app's released contract",
  usage: 'adminium skin check [folder] [--catalog] [--fix] [--browsers] [--json] [--app <key>] [--contract <file>]',
  describe:
    "Checks skin.json against the contract of the app's released version, and\n" +
    'what each file really is: fonts read from their name tables (OFL, no colour\n' +
    'or symbol fonts), the OFL text beside each, SOURCES.txt, complete languages,\n' +
    'invisible marks and promises in the words, sizes. --catalog holds it to the\n' +
    "catalog's standards. Exits 2 when something must be fixed. The drawn half\n" +
    '(hosts readable, every word shown) runs in  adminium skin preview --review.',
  flags,

  async run({ io, deps, argv }) {
    const { values, positionals } = parseFlags(argv, flags, 'skin check');
    const { folder, contract, from } = await folderAndContract(deps.cwd, positionals[0], values, 'skin check');
    const browsers = await cssBrowsers(values['browsers'] === true);
    const options = {
      profile: values['catalog'] === true ? ('catalog' as const) : ('private' as const),
      ...(browsers.length === 0 ? {} : { browsers }),
      ...(values['catalog'] === true ? { fetchUpstream: (url: string) => upstreamFile(url, async (one) => new Uint8Array(await (await fetch(one, { redirect: 'error' })).arrayBuffer())) } : {}),
    };
    let review: SkinReview;
    if (values['fix'] === true) {
      const fixed = await fixSkin(contract, folder, options);
      if (fixed.applied.length > 0) {
        writeFileSync(join(folder.folder, 'skin.json'), `${JSON.stringify(fixed.pkg.skin, null, 2)}\n`);
        for (const path of folder.files.keys()) if (!fixed.pkg.files.has(path)) rmSync(join(folder.folder, ...path.split('/')));
        io.out(`Repaired ${String(fixed.applied.length)} thing(s): ${[...new Set(fixed.applied.map((a) => a.kind))].join(', ')}.`);
      }
      review = fixed.review;
    } else review = await reviewSkin(contract, folder, options);
    if (values['json'] === true) io.out(JSON.stringify({ against: from, ...review }, null, 2));
    else {
      io.out(`Checked against ${from} (contract ${contract.contract}).`);
      printReview(io, review);
      io.out('The drawn half runs in  adminium skin preview --review.');
    }
    return review.verdict === 'pass' ? EXIT_OK : EXIT_VALIDATION_FAILED;
  },
};
