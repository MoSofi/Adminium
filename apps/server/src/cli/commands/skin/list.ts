// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `adminium skin list --app <key>`: the skins that already fit an app, before
 * anyone spends time (or an AI's tokens) on a new one. The catalog's skins for
 * the app, each with whether it fits the app's released contract, its author
 * and its languages. Start from one that is close (`skin new --from`), or
 * install one as it is.
 */

import { fitProblem } from '@adminium/skin-kit';

import { parseSkinsDocument, skinsUrl } from '../../../skins/catalog.js';
import { contractFromFile, contractOfApp } from '../../../project/skins/skin-folder.js';
import { readPackageFile, releasedApp } from '../../../project/skins/released-app.js';
import { APP_VERSION } from '../../../version.js';
import { parseFlags, type FlagSpecs } from '../../args.js';
import type { Command } from '../../command.js';
import { CliError, CliUsageError, EXIT_OK } from '../../exit.js';
import { resolve } from 'node:path';

const flags: FlagSpecs = {
  app: { type: 'string', placeholder: '<key>', describe: 'The app to list skins for' },
  version: { type: 'string', placeholder: '<x.y.z>', describe: 'The released version to fit against (default: the one the marketplace offers)' },
  package: { type: 'string', placeholder: '<file.tgz>', describe: 'A released app package already on disk' },
  contract: { type: 'string', placeholder: '<file>', describe: 'A skin-contract.json to fit against' },
  json: { type: 'boolean', describe: 'Print the list as JSON' },
};

export const skinListCommand: Command = {
  name: 'list',
  summary: 'List the catalog skins that fit an app, before making a new one',
  usage: 'adminium skin list --app <key> [--json]',
  describe:
    "Lists the catalog's skins for the app, each with whether it fits the\n" +
    "app's released skin contract, who made it and its languages. A skin\n" +
    'that is close is a better start than a blank: install it as it is, or copy\n' +
    'it with  adminium skin new <app> --from <key>.',
  flags,

  async run({ io, deps, argv }) {
    const { values } = parseFlags(argv, flags, 'skin list');
    const key = typeof values['app'] === 'string' ? values['app'] : null;
    if (key === null) throw new CliUsageError('Which app? Pass --app <key>.', 'skin list');
    try {
      const contract =
        typeof values['contract'] === 'string'
          ? contractFromFile(resolve(deps.cwd, values['contract']))
          : contractOfApp(typeof values['package'] === 'string' ? readPackageFile(resolve(deps.cwd, values['package'])) : await releasedApp(key, typeof values['version'] === 'string' ? values['version'] : null));
      const response = await fetch(skinsUrl([key], APP_VERSION), { redirect: 'error' });
      if (response.status === 404) {
        io.out(`The skins catalog is not open yet: no catalog skins for ${key}. Make one with  adminium skin new ${key}.`);
        return EXIT_OK;
      }
      const list = response.ok ? parseSkinsDocument(await response.json(), Date.now()) : null;
      if (list === null) throw new Error(`The skins list did not answer (HTTP ${String(response.status)}).`);
      const rows = list.skins.filter((s) => s.app.key === key).map((s) => {
        const problem = fitProblem("the skin's contract", contract.contract, s.app.contract);
        return { key: s.key, name: s.name['en'] ?? s.key, author: s.author.name, version: s.version, languages: s.languages, fits: problem === null, why: problem };
      });
      if (values['json'] === true) {
        io.out(JSON.stringify({ app: key, contract: contract.contract, skins: rows, withdrawn: list.withdrawn.filter((w) => w.app === key) }, null, 2));
        return EXIT_OK;
      }
      if (rows.length === 0) io.out(`No catalog skins for ${key} yet. Make one with  adminium skin new ${key}.`);
      for (const row of rows) io.out(`${row.fits ? '✓' : '✗'} ${row.key}  "${row.name}" by ${row.author}, ${row.version}${row.languages.length === 0 ? '' : `, ${row.languages.join(' ')}`}${row.fits ? '' : `\n    ${row.why ?? ''}`}`);
      return EXIT_OK;
    } catch (error) {
      throw new CliError(error instanceof Error ? error.message : String(error));
    }
  },
};
