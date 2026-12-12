// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What `adminium words` commands share: finding a package's `translations/`
 * folder from where they are run, reading it from disk, and printing what a
 * check found.
 */
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';

import { TRANSLATIONS_DIR, readTranslationsFolder, type FolderProblem, type ReadFolderResult } from '../../../translations/folder.js';
import type { CommandContext } from '../../command.js';
import { CliError } from '../../exit.js';

/**
 * The package folder a command works on: the one named (or the current one),
 * or the parent when it names the `translations/` folder itself.
 */
export function packageFolder(cwd: string, positional: string | undefined): string {
  const named = resolve(cwd, positional ?? '.');
  if (!existsSync(named)) throw new CliError(`${named} does not exist.`);
  if (basename(named) === TRANSLATIONS_DIR && existsSync(join(named, 'index.json'))) return dirname(named);
  return named;
}

/** A reader of the package's files on disk: plain files inside it only. */
export function diskReader(folder: string): (path: string) => Promise<Buffer | null> {
  return async (path) => {
    const file = join(folder, ...path.split('/'));
    if (!existsSync(file) || !lstatSync(file).isFile()) return null;
    return readFileSync(file);
  };
}

/** Files under `translations/` the index does not name, besides the review status a package may keep. */
function strayFiles(folder: string, result: ReadFolderResult): FolderProblem[] {
  const root = join(folder, TRANSLATIONS_DIR);
  if (!existsSync(root) || result.folder === null) return [];
  const known = new Set(['index.json']);
  for (const part of result.folder.index.parts) for (const tag of result.folder.index.languages) known.add(`${part}/${tag}.json`);
  const out: FolderProblem[] = [];
  const walk = (dir: string, prefix: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
      if (entry.isDirectory()) {
        if (path !== 'status') walk(join(dir, entry.name), path);
      } else if (!known.has(path)) {
        out.push({ level: 'warning', path: `${TRANSLATIONS_DIR}/${path}`, message: 'index.json names no part and language this file is for, so nothing reads it.' });
      }
    }
  };
  walk(root, '');
  return out;
}

/** Reads and checks the folder on disk, stray files included. */
export async function checkFolder(folder: string): Promise<ReadFolderResult> {
  const result = await readTranslationsFolder(diskReader(folder));
  return { ...result, problems: [...result.problems, ...strayFiles(folder, result)] };
}

const MARK: Record<FolderProblem['level'], string> = { error: '✗', warning: '!' };

export function printProblems(io: CommandContext['io'], problems: readonly FolderProblem[]): void {
  for (const problem of problems) io.out(`${MARK[problem.level]} ${problem.path}${problem.key === undefined ? '' : ` "${problem.key}"`}: ${problem.message}`);
}
