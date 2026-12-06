// SPDX-License-Identifier: AGPL-3.0-only
/** What the skin commands share: the folder, the app's released package, its contract. */

import { resolve } from 'node:path';

import type { SkinContract } from '@adminium/skin-kit';

import { contractFromFile, contractOfApp, readSkinFolder, type SkinFolder } from '../../../project/skins/skin-folder.js';
import { readPackageFile, releasedApp } from '../../../project/skins/released-app.js';
import { CliError, CliUsageError } from '../../exit.js';

/** The folder and the contract it is checked against: `--contract <file>`, `--package <file>`, or the released app. */
export async function folderAndContract(cwd: string, positional: string | undefined, values: Record<string, unknown>, command: string): Promise<{ folder: SkinFolder; contract: SkinContract; from: string }> {
  let folder: SkinFolder;
  try {
    folder = readSkinFolder(resolve(cwd, positional ?? '.'));
  } catch (error) {
    throw new CliUsageError(error instanceof Error ? error.message : String(error), command);
  }
  const key = typeof values['app'] === 'string' ? values['app'] : folder.of?.app;
  if (key === undefined) throw new CliUsageError('Which app is it for? Pass --app <key>.', command);
  try {
    if (typeof values['contract'] === 'string') return { folder, contract: contractFromFile(resolve(cwd, values['contract'])), from: values['contract'] };
    const app = typeof values['package'] === 'string' ? readPackageFile(resolve(cwd, values['package'])) : await releasedApp(key, typeof values['version'] === 'string' ? values['version'] : null);
    return { folder, contract: contractOfApp(app), from: `${app.key} ${app.version}` };
  } catch (error) {
    throw new CliError(error instanceof Error ? error.message : String(error));
  }
}

export const SOURCE_FLAGS = {
  app: { type: 'string', placeholder: '<key>', describe: "The app the skin is for (default: skin.json's of.app)" },
  version: { type: 'string', placeholder: '<x.y.z>', describe: 'The released version whose contract to use (default: the one the marketplace offers)' },
  package: { type: 'string', placeholder: '<file.tgz>', describe: 'A released app package already on disk' },
  contract: { type: 'string', placeholder: '<file>', describe: 'A skin-contract.json to check against, with no download' },
} as const;
