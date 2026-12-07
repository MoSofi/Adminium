// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `adminium skin list --app <key>`: the skins that already fit an app, before
 * anyone spends time (or an AI's tokens) on a new one. The catalog's skins for
 * the app, each with whether it fits the app's released contract, its author
 * and its languages. Start from one that is close (`skin new --from`), or
 * install one as it is. Then the app's built-in looks (its contract's
 * `looks`), each a start for `skin new --from <id>`; and, inside a project
 * whose database opens, the skins installed there for the app.
 */

import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import { manifestsRepo } from '@adminium/meta';
import { fitProblem, type SkinContract } from '@adminium/skin-kit';

import { addOnCredentialCryptoFromSecret } from '../../../add-ons/credential-crypto.js';
import type { Env } from '../../../config/env.js';
import { createSkinSources } from '../../../designer/skin/sources.js';
import { resolveMetaUrl, sqlitePathFromUrl } from '../../../meta/store.js';
import { prepareProject } from '../../../project/boot.js';
import { parseSkinsDocument, skinsUrl } from '../../../skins/catalog.js';
import { contractFromFile, contractOfApp } from '../../../project/skins/skin-folder.js';
import { readPackageFile, releasedApp } from '../../../project/skins/released-app.js';
import { APP_VERSION } from '../../../version.js';
import { parseFlags, type FlagSpecs } from '../../args.js';
import type { Command } from '../../command.js';
import { CliError, CliUsageError, EXIT_OK } from '../../exit.js';
import type { CliIo } from '../../io.js';
import { readyMetaStore } from '../../project-store.js';
import { loadCliEnv, type CliDeps, type CliRuntime } from '../../runtime.js';

const flags: FlagSpecs = {
  app: { type: 'string', placeholder: '<key>', describe: 'The app to list skins for' },
  version: { type: 'string', placeholder: '<x.y.z>', describe: 'The released version to fit against (default: the one the marketplace offers)' },
  package: { type: 'string', placeholder: '<file.tgz>', describe: 'A released app package already on disk' },
  contract: { type: 'string', placeholder: '<file>', describe: 'A skin-contract.json to fit against' },
  json: { type: 'boolean', describe: 'Print the list as JSON' },
};

export const skinListCommand: Command = {
  name: 'list',
  summary: 'List the skins that fit an app, and its built-in looks, before making a new one',
  usage: 'adminium skin list --app <key> [--json]',
  describe:
    "Lists the catalog's skins for the app, each with whether it fits the\n" +
    "app's released skin contract, who made it and its languages; then the\n" +
    "app's built-in looks; and, inside a project, the skins installed there.\n" +
    'A skin or a look that is close is a better start than a blank: install a\n' +
    'skin as it is, or copy either with  adminium skin new <app> --from <key|id>.',
  flags,

  async run({ io, deps, argv }) {
    const { values } = parseFlags(argv, flags, 'skin list');
    const key = typeof values['app'] === 'string' ? values['app'] : null;
    if (key === null) throw new CliUsageError('Which app? Pass --app <key>.', 'skin list');
    const json = values['json'] === true;
    let contract: SkinContract;
    let catalog: { open: boolean; rows: CatalogRow[]; withdrawn: unknown[] };
    try {
      contract =
        typeof values['contract'] === 'string'
          ? contractFromFile(resolve(deps.cwd, values['contract']))
          : contractOfApp(typeof values['package'] === 'string' ? readPackageFile(resolve(deps.cwd, values['package'])) : await releasedApp(key, typeof values['version'] === 'string' ? values['version'] : null));
      catalog = await catalogSkins(key, contract);
    } catch (error) {
      throw new CliError(error instanceof Error ? error.message : String(error));
    }
    const looks = (contract.looks ?? []).map((look) => ({ id: look.id, name: look.name, author: look.author }));
    // Only inside a project whose database opens: elsewhere nothing is said about what is installed.
    const installed = await installedHere(deps, key, io);
    if (json) {
      io.out(JSON.stringify({ app: key, contract: contract.contract, catalogOpen: catalog.open, skins: catalog.rows, withdrawn: catalog.withdrawn, looks, ...(installed === null ? {} : { installed }) }, null, 2));
      return EXIT_OK;
    }
    if (!catalog.open) io.out(`The skins catalog is not open yet: no catalog skins for ${key}. Make one with  adminium skin new ${key}.`);
    else if (catalog.rows.length === 0) io.out(`No catalog skins for ${key} yet. Make one with  adminium skin new ${key}.`);
    for (const row of catalog.rows) io.out(`${row.fits ? '✓' : '✗'} ${row.key}  "${row.name}" by ${row.author}, ${row.version}${row.languages.length === 0 ? '' : `, ${row.languages.join(' ')}`}${row.fits ? '' : `\n    ${row.why ?? ''}`}`);
    if (looks.length > 0) {
      const width = Math.max(...looks.map((look) => look.id.length));
      io.out(`\nBuilt-in looks of ${key}:`);
      for (const look of looks) io.out(`  ${look.id.padEnd(width)}  ${look.name}`);
      io.out(`Copy with:  adminium skin new ${key} --from <id>`);
    }
    if (installed !== null) {
      io.out(`\nInstalled here:`);
      if (installed.length === 0) io.out(`  no skin for ${key}`);
      const width = Math.max(0, ...installed.map((one) => `${one.key} ${one.version}`.length));
      for (const one of installed) io.out(`  ${`${one.key} ${one.version}`.padEnd(width)}  ${one.own ? 'own' : 'catalog'}  "${one.name}"`);
    }
    return EXIT_OK;
  },
};

interface CatalogRow {
  key: string;
  name: string;
  author: string;
  version: string;
  languages: readonly string[];
  fits: boolean;
  why: string | null;
}

/** The catalog's skins for the app, each with whether it fits the contract; `open: false` while the catalog answers 404. */
async function catalogSkins(key: string, contract: SkinContract): Promise<{ open: boolean; rows: CatalogRow[]; withdrawn: unknown[] }> {
  const response = await fetch(skinsUrl([key], APP_VERSION), { redirect: 'error' });
  if (response.status === 404) return { open: false, rows: [], withdrawn: [] };
  const list = response.ok ? parseSkinsDocument(await response.json(), Date.now()) : null;
  if (list === null) throw new Error(`The skins list did not answer (HTTP ${String(response.status)}).`);
  const rows = list.skins.filter((s) => s.app.key === key).map((s) => {
    const problem = fitProblem("the skin's contract", contract.contract, s.app.contract);
    return { key: s.key, name: s.name['en'] ?? s.key, author: s.author.name, version: s.version, languages: s.languages, fits: problem === null, why: problem };
  });
  return { open: true, rows, withdrawn: list.withdrawn.filter((w) => w.app === key) };
}

/** A skin package installed in this project for the app. */
interface InstalledRow {
  key: string;
  version: string;
  name: string;
  /** The shop's own (`local` publisher), or a catalog skin. */
  own: boolean;
}

/**
 * The skin packages installed for the app in the project this runs in, or
 * null outside a project, or where its database can't be read (a note on
 * stderr says why). Never creates a database: a project that never started
 * has none to read.
 */
async function installedHere(deps: CliDeps, appKey: string, io: CliIo): Promise<InstalledRow[] | null> {
  let prepared: Awaited<ReturnType<typeof prepareProject>>;
  try {
    prepared = await prepareProject({ cwd: deps.cwd, env: deps.env, version: APP_VERSION });
  } catch {
    return null;
  }
  if (prepared === null) return null;
  const skip = (why: string): null => {
    io.err(`(What is installed here is not listed: ${why}.)`);
    return null;
  };
  let env: Env;
  try {
    env = loadCliEnv(prepared.env, {}, prepared.sources);
    const where = await resolveMetaUrl({ metaUrl: env.ADMINIUM_META_URL, dataDir: env.ADMINIUM_DATA_DIR, secret: env.ADMINIUM_SECRET });
    if (where.engine === 'sqlite' && !existsSync(sqlitePathFromUrl(where.url))) return skip('this project has no database yet');
  } catch (error) {
    return skip(error instanceof Error ? error.message.split('\n')[0] ?? 'its settings are not valid' : 'its settings are not valid');
  }
  let runtime: CliRuntime;
  try {
    runtime = await deps.openRuntime(env);
  } catch (error) {
    return skip(`its database did not open (${error instanceof Error ? error.message : String(error)})`);
  }
  try {
    await readyMetaStore({ runtime, env, io, migrate: false });
    const meta = runtime.metaStore.meta;
    const sources = createSkinSources({
      addOns: async () => (await manifestsRepo(meta, addOnCredentialCryptoFromSecret(env.ADMINIUM_SECRET)).list('add-on')).map((one) => ({ row: { key: one.row.manifestKey, version: one.row.version, status: one.row.status }, document: one.document })),
      readFile: () => Promise.reject(new Error('not read here')),
    });
    return (await sources.installed(appKey)).map((one) => ({ key: one.key, version: one.version, name: one.name, own: one.own }));
  } catch (error) {
    return skip(error instanceof Error ? error.message : String(error));
  } finally {
    await runtime.close();
  }
}
