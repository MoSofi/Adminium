// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `adminium skin new <app> [folder]`: the start of a skin, as a folder.
 *
 * From nothing: a neutral palette that passes the kit's contrast checks in
 * both themes, no slot drawn (the app draws each in those colours until the
 * author redraws it), a `local-` manifest, `AUTHORS.txt` and `SOURCES.txt`.
 * `--from <folder>` copies another skin folder; `--from <catalog key>` copies
 * a catalog skin, downloaded and checked against the skins list;
 * `--from <look id>` copies one of the app's built-in looks (its contract's
 * `looks`): the released app is started wearing it on a throwaway Adminium,
 * its home opened in Chromium, and its colours and faces read off the page
 * (the kit's `readBuiltInSkin`); what a copy can't take is printed. Every way
 * `AUTHORS.txt` says what it is based on.
 *
 * `--from` is read in that order: a folder that exists, a catalog key, a look.
 */

import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import type { BuiltInLook, SkinContract } from '@adminium/skin-kit';
import type { BuiltInCopy } from '@adminium/skin-kit/testing';

import { readAddOnTarball } from '../../../add-ons/archive.js';
import { sha512Integrity } from '../../../add-ons/store.js';
import { downloadUrlFor } from '../../../add-ons/catalog.js';
import { isSkinKey, parseSkinsDocument, skinsUrl } from '../../../skins/catalog.js';
import { writeBlankSkin } from '../../../project/skins/blank-skin.js';
import { contractOfApp, localSkinManifest, readSkinFolder } from '../../../project/skins/skin-folder.js';
import { readPackageFile, releasedApp, requiredAddOns, type ReleasedApp } from '../../../project/skins/released-app.js';
import { APP_VERSION } from '../../../version.js';
import { parseFlags, type FlagSpecs } from '../../args.js';
import type { Command } from '../../command.js';
import { CliError, CliUsageError, EXIT_OK } from '../../exit.js';
import type { CliDeps } from '../../runtime.js';

const flags: FlagSpecs = {
  from: { type: 'string', placeholder: '<folder|key|look>', describe: "Start from another skin folder, a catalog skin (skin-<app>-<name>), or one of the app's built-in looks" },
  name: { type: 'string', placeholder: '<text>', describe: 'The skin’s name', defaultDescription: '"My skin"' },
  author: { type: 'string', placeholder: '<text>', describe: 'Who makes it, for AUTHORS.txt' },
  version: { type: 'string', placeholder: '<x.y.z>', describe: 'The released version to start from (default: the one the marketplace offers)' },
  package: { type: 'string', placeholder: '<file.tgz>', describe: 'A released app package already on disk, in place of a download' },
  'add-ons': { type: 'string', placeholder: '<dir>', describe: 'With --from <look>: a folder of add-on packages the app needs' },
};

export const skinNewCommand: Command = {
  name: 'new',
  summary: 'Start a skin for an app, from nothing or from another skin',
  usage: 'adminium skin new <app> [folder] [--from <folder|key|look>] [--name <text>] [--author <text>]',
  describe:
    'Writes a skin folder for the app (default: ./<app>-skin): skin.json against\n' +
    "the app's released contract, a neutral palette that passes the contrast\n" +
    'checks, no slot drawn yet, a local manifest, AUTHORS.txt and SOURCES.txt.\n' +
    'Look at  adminium skin list --app <app>  first: a skin that is close is a\n' +
    'better start. --from copies a folder, a catalog skin, or one of the app\'s\n' +
    'built-in looks (its colours and faces, read off the released app in Chromium:\n' +
    'Playwright must be installed), and AUTHORS.txt says what it is based on.',
  flags,

  async run({ io, deps, argv }) {
    const { values, positionals } = parseFlags(argv, flags, 'skin new');
    const app = positionals[0];
    if (app === undefined) throw new CliUsageError('Which app is it for? adminium skin new <app>.', 'skin new');
    const target = resolve(deps.cwd, positionals[1] ?? `${app}-skin`);
    if (existsSync(target) && readdirSync(target).length > 0) throw new CliUsageError(`${target} is not empty.`, 'skin new');
    const named = typeof values['name'] === 'string' ? values['name'] : null;
    const name = named ?? 'My skin';
    const author = typeof values['author'] === 'string' ? values['author'] : 'A shop';
    const from = typeof values['from'] === 'string' ? values['from'] : null;
    const fromFolder = from !== null && isFolder(resolve(deps.cwd, from));
    // The released app, read once: a blank's contract, a look's list and its throwaway.
    let released: ReleasedApp | null = null;
    const appPackage = async (): Promise<ReleasedApp> =>
      (released ??= typeof values['package'] === 'string' ? readPackageFile(resolve(deps.cwd, values['package'])) : await releasedApp(app, typeof values['version'] === 'string' ? values['version'] : null));
    // A look is known before anything is written: an unknown id says which looks the app has.
    let look: { look: BuiltInLook; contract: SkinContract; app: ReleasedApp } | null = null;
    if (from !== null && !fromFolder && !isSkinKey(from)) {
      try {
        const pkg = await appPackage();
        if (pkg.key !== app) throw new Error(`The package is ${pkg.key}, not ${app}.`);
        const contract = contractOfApp(pkg);
        const found = (contract.looks ?? []).find((l) => l.id === from);
        if (found === undefined) {
          const looks = contract.looks ?? [];
          throw new Error(
            `${from} is not a skin folder, a catalog skin or one of ${app}'s built-in looks. ` +
              (looks.length === 0 ? `${app} ${pkg.version} lists no built-in looks.` : `Its looks: ${looks.map((l) => `${l.id} (${l.name})`).join(', ')}.`),
          );
        }
        look = { look: found, contract, app: pkg };
      } catch (error) {
        throw new CliError(error instanceof Error ? error.message : String(error));
      }
    }
    const existed = existsSync(target);
    mkdirSync(target, { recursive: true });
    let losses: string[] = [];
    try {
      if (look !== null) {
        losses = await copyLook(look, target, { name: named, author, addOnsDir: typeof values['add-ons'] === 'string' ? resolve(deps.cwd, values['add-ons']) : undefined, deps, say: (text) => io.out(`✓ ${text}`) });
      } else if (from !== null && !fromFolder) {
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
        writeBlankSkin(target, contractOfApp(await appPackage()), { name, author });
      }
      // A shop's own manifest, from the folder as written.
      const folder = readSkinFolder(target);
      // A look's copy is named by the kit ("<look> copy") when no --name was given.
      const manifest = localSkinManifest({ ...folder, name: look !== null ? (folder.name ?? name) : name });
      writeFileSync(join(target, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    } catch (error) {
      // A look that could not be read leaves no half-written folder behind.
      if (look !== null) {
        if (!existed) rmSync(target, { recursive: true, force: true });
        else for (const entry of readdirSync(target)) rmSync(join(target, entry), { recursive: true, force: true });
      }
      throw new CliError(error instanceof Error ? error.message : String(error));
    }
    if (losses.length > 0) io.out(`What the copy could not take:\n${losses.map((l) => `  · ${l}`).join('\n')}`);
    io.out(`✓ ${target}\nNext:  adminium skin preview ${positionals[1] ?? `${app}-skin`}   (and  adminium skin check  as you go)`);
    return EXIT_OK;
  },
};

const isFolder = (path: string): boolean => existsSync(path) && statSync(path).isDirectory();

/**
 * One of the app's built-in looks, read off the released app wearing it, into
 * `target`: `skin.json`, the faces with their OFL texts, `AUTHORS.txt` and
 * `SOURCES.txt`. Returns what the copy could not take.
 */
async function copyLook(
  found: { look: BuiltInLook; contract: SkinContract; app: ReleasedApp },
  target: string,
  opts: { name: string | null; author: string; addOnsDir: string | undefined; deps: CliDeps; say: (text: string) => void },
): Promise<string[]> {
  const { look, contract, app } = found;
  // The add-ons a released app requires come from the marketplace, as for  skin preview.
  const addOnsDir = opts.addOnsDir ?? ((app.requires ?? []).length > 0 ? await requiredAddOns(app.requires ?? [], mkdtempSync(join(tmpdir(), 'adminium-skin-add-ons-'))) : undefined);
  const open = opts.deps.openLookPage ?? (await import('../../../project/skins/look-page.js')).openLookPage;
  opts.say(`Starting ${app.key} ${app.version} wearing ${look.name}…`);
  const opened = await open({ app, look: look.id, ...(addOnsDir === undefined ? {} : { addOnsDir }), onStep: opts.say });
  let copy: BuiltInCopy;
  try {
    const { readBuiltInSkin } = await import('@adminium/skin-kit/testing');
    copy = await readBuiltInSkin(opened.page, { contract, from: look.name, fromAuthor: look.author, ...(opts.name === null ? {} : { name: opts.name }) });
  } finally {
    await opened.close();
  }
  writeFileSync(join(target, 'skin.json'), `${JSON.stringify(copy.skin, null, 2)}\n`);
  for (const [path, bytes] of copy.files) {
    if (path === 'AUTHORS.txt') continue;
    mkdirSync(join(target, ...path.split('/').slice(0, -1)), { recursive: true });
    writeFileSync(join(target, ...path.split('/')), bytes);
  }
  // Whose it is, then whose it is based on: the page's address was a throwaway's, so the release is named instead.
  writeFileSync(join(target, 'AUTHORS.txt'), `${copy.skin.name}\n${opts.author}\nBased on "${look.name}" by ${look.author} (a built-in look of ${app.key} ${app.version}: its colours and faces).\n`);
  return copy.losses;
}
