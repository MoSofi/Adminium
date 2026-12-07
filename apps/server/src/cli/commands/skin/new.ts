// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `adminium skin new <app> [folder]`: the start of a skin, as a folder.
 *
 * From nothing: a neutral palette that passes the kit's contrast checks in
 * both themes, no slot drawn (the app draws each in those colours until the
 * author redraws it), a `local-` manifest, `AUTHORS.txt` and `SOURCES.txt`.
 * `--from <folder>` copies another skin folder; `--from <catalog key>` copies
 * a catalog skin, downloaded and checked against the skins list. Either way
 * `AUTHORS.txt` says what it is based on.
 */

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { readAddOnTarball } from '../../../add-ons/archive.js';
import { sha512Integrity } from '../../../add-ons/store.js';
import { downloadUrlFor } from '../../../add-ons/catalog.js';
import { isSkinKey, parseSkinsDocument, skinsUrl } from '../../../skins/catalog.js';
import { writeBlankSkin } from '../../../project/skins/blank-skin.js';
import { contractOfApp, localSkinManifest, readSkinFolder } from '../../../project/skins/skin-folder.js';
import { releasedApp } from '../../../project/skins/released-app.js';
import { APP_VERSION } from '../../../version.js';
import { parseFlags, type FlagSpecs } from '../../args.js';
import type { Command } from '../../command.js';
import { CliError, CliUsageError, EXIT_OK } from '../../exit.js';

const flags: FlagSpecs = {
  from: { type: 'string', placeholder: '<folder|key>', describe: 'Start from another skin folder, or a catalog skin (skin-<app>-<name>)' },
  name: { type: 'string', placeholder: '<text>', describe: 'The skin’s name', defaultDescription: '"My skin"' },
  author: { type: 'string', placeholder: '<text>', describe: 'Who makes it, for AUTHORS.txt' },
};

export const skinNewCommand: Command = {
  name: 'new',
  summary: 'Start a skin for an app, from nothing or from another skin',
  usage: 'adminium skin new <app> [folder] [--from <folder|key>] [--name <text>] [--author <text>]',
  describe:
    'Writes a skin folder for the app (default: ./<app>-skin): skin.json against\n' +
    "the app's released contract, a neutral palette that passes the contrast\n" +
    'checks, no slot drawn yet, a local manifest, AUTHORS.txt and SOURCES.txt.\n' +
    'Look at  adminium skin list --app <app>  first: a skin that is close is a\n' +
    'better start. --from copies a folder or a catalog skin, and AUTHORS.txt says\n' +
    'what it is based on.',
  flags,

  async run({ io, deps, argv }) {
    const { values, positionals } = parseFlags(argv, flags, 'skin new');
    const app = positionals[0];
    if (app === undefined) throw new CliUsageError('Which app is it for? adminium skin new <app>.', 'skin new');
    const target = resolve(deps.cwd, positionals[1] ?? `${app}-skin`);
    if (existsSync(target) && readdirSync(target).length > 0) throw new CliUsageError(`${target} is not empty.`, 'skin new');
    const name = typeof values['name'] === 'string' ? values['name'] : 'My skin';
    const author = typeof values['author'] === 'string' ? values['author'] : 'A shop';
    const from = typeof values['from'] === 'string' ? values['from'] : null;
    mkdirSync(target, { recursive: true });
    try {
      if (from !== null && isSkinKey(from)) {
        // A catalog skin, downloaded and checked against the skins list.
        const response = await fetch(skinsUrl([app], APP_VERSION), { redirect: 'error' });
        const list = response.ok ? parseSkinsDocument(await response.json(), Date.now()) : null;
        const entry = list?.skins.find((s) => s.key === from);
        if (entry === undefined) throw new Error(`The skins list offers no ${from} for ${app}.`);
        const file = await fetch(downloadUrlFor(from, entry.version), { redirect: 'error' });
        const tarball = new Uint8Array(await file.arrayBuffer());
        if (!file.ok || sha512Integrity(tarball) !== entry.integrity) throw new Error(`${from} ${entry.version} is not the file the skins list names: nothing was written.`);
        for (const one of readAddOnTarball(tarball)) {
          if (one.path === 'manifest.json') continue;
          mkdirSync(join(target, ...one.path.split('/').slice(0, -1)), { recursive: true });
          writeFileSync(join(target, ...one.path.split('/')), one.bytes);
        }
        writeFileSync(join(target, 'AUTHORS.txt'), `${name}\n${author}\nBased on "${entry.name['en'] ?? from}" by ${entry.author.name} (${from} ${entry.version}).\n`);
      } else if (from !== null) {
        const source = readSkinFolder(resolve(deps.cwd, from));
        cpSync(source.folder, target, { recursive: true, filter: (path) => !path.endsWith('manifest.json') });
        writeFileSync(join(target, 'AUTHORS.txt'), `${name}\n${author}\nBased on "${source.name ?? from}" (${from}).\n`);
      } else {
        writeBlankSkin(target, contractOfApp(await releasedApp(app, null)), { name, author });
      }
      // A shop's own manifest, from the folder as written.
      const folder = readSkinFolder(target);
      const manifest = localSkinManifest({ ...folder, name });
      writeFileSync(join(target, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    } catch (error) {
      throw new CliError(error instanceof Error ? error.message : String(error));
    }
    io.out(`✓ ${target}\nNext:  adminium skin preview ${positionals[1] ?? `${app}-skin`}   (and  adminium skin check  as you go)`);
    return EXIT_OK;
  },
};
