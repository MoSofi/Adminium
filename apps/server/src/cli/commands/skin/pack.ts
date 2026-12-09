// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `adminium skin pack`: a skin folder as a file. A shop's own package (to
 * upload in Studio › Add-ons, or `adminium skin install`), or with
 * `--catalog` a submission for the catalog's form.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { reviewSkin } from '@adminium/skin-kit/testing';

import { packSkinFolder, skinWithSitePages } from '../../../project/skins/skin-folder.js';
import { parseFlags, type FlagSpecs } from '../../args.js';
import type { Command } from '../../command.js';
import { EXIT_OK, EXIT_VALIDATION_FAILED } from '../../exit.js';
import { printReview } from './check.js';
import { folderAndContract, SOURCE_FLAGS } from './shared.js';

const flags: FlagSpecs = {
  ...SOURCE_FLAGS,
  catalog: { type: 'boolean', describe: "A submission for the catalog: held to its standards first, packed without a manifest (the catalog writes its own)" },
  out: { type: 'string', placeholder: '<dir>', describe: 'Where to write the file', defaultDescription: 'the folder above the skin' },
};

export const skinPackCommand: Command = {
  name: 'pack',
  summary: 'Pack a skin folder into a file to upload or submit',
  usage: 'adminium skin pack [folder] [--catalog] [--out <dir>]',
  describe:
    'Reviews the folder first (as  adminium skin check  does) and packs it only\n' +
    'when nothing must be fixed. A shop’s own package keeps the folder’s\n' +
    'manifest.json, or is given one with a local- key and the publisher local;\n' +
    'its file list is always the folder’s. With --catalog it is a submission for\n' +
    'the form at adminium.dev/skins/submit/. The fingerprint is written beside it.',
  flags,

  async run({ io, deps, argv }) {
    const { values, positionals } = parseFlags(argv, flags, 'skin pack');
    const { folder, contract } = await folderAndContract(deps.cwd, positionals[0], values, 'skin pack');
    const catalog = values['catalog'] === true;
    // Written after the switch, a skin's pages go in the site format, for an app that reads it.
    const skin = skinWithSitePages(folder.skin, contract);
    const review = await reviewSkin(contract, skin === folder.skin ? folder : { ...folder, skin }, { profile: catalog ? 'catalog' : 'private' });
    if (review.verdict !== 'pass') {
      printReview(io, review);
      io.err('Not packed: fix what must be fixed first (adminium skin check --fix repairs some of it).');
      return EXIT_VALIDATION_FAILED;
    }
    const packed = await packSkinFolder(folder, catalog ? 'catalog' : 'private', skin === folder.skin ? undefined : skin);
    if (skin !== folder.skin) io.out('The skin’s pages are packed in the site format (kit 1.3); the folder is left as it is.');
    const out = resolve(deps.cwd, typeof values['out'] === 'string' ? values['out'] : join(folder.folder, '..'));
    mkdirSync(out, { recursive: true });
    writeFileSync(join(out, packed.fileName), packed.tarball);
    writeFileSync(join(out, `${packed.fileName}.integrity`), `${packed.integrity}\n`);
    io.out(`✓ ${join(out, packed.fileName)}\n  ${packed.integrity}`);
    io.out(catalog ? 'Submit it at https://adminium.dev/skins/submit/' : 'Upload it in Studio › Add-ons, with the fingerprint above.');
    return EXIT_OK;
  },
};
