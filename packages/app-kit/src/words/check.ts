// SPDX-License-Identifier: MIT
/**
 * The app's `translations/` folder, read as Adminium reads it.
 *
 * A server takes a package's words only when its folder reader finds no error,
 * so an app test runs that reader over the app's folder and refuses every error
 * and every warning (each warning is a word that shows wrong), plus any file the
 * index names no part and language for. The reader is the server's own
 * (`apps/server/src/translations/folder.ts`), which is on no registry and is not
 * MIT: it is loaded by path from an engine checkout the app names, or passed in
 * by the app, never copied here.
 *
 * Which engine: `ADMINIUM_REPO` (what the apps' workflows set), else
 * `ADMINIUM_ENGINE`, else an `adminium` checkout beside the app.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { DIR } from './folder.js';

/** Where the server keeps its folder reader, under an engine checkout. */
export const ENGINE_FOLDER_READER = 'apps/server/src/translations/folder.ts';

export interface FolderProblem {
  level: 'error' | 'warning';
  path: string;
  key?: string;
  message: string;
}

/** The part of the server's read result the check needs. */
export interface ReadFolderResult {
  folder: { index: { parts: readonly string[]; languages: readonly string[] } } | null;
  problems: FolderProblem[];
}

export type PackageFileReader = (path: string) => Promise<Buffer | null>;

/** The server's folder reader module, or the app's own copy of it. */
export interface FolderReader {
  readTranslationsFolder(read: PackageFileReader): Promise<ReadFolderResult>;
}

export interface FolderCheck {
  result: ReadFolderResult;
  /** The reader's problems, then the files nothing reads. */
  problems: FolderProblem[];
  /** Each problem as one line, for a test's message. */
  said: string[];
}

/**
 * The engine checkout to load the reader from, or null when there is none.
 *
 * Pass the app's own `process.env` from its test file, so the line names
 * `ADMINIUM_REPO` where the app's CI looks for it. A checkout named there that
 * has no reader is a mistake, refused, never swapped for the sibling one; with
 * none named, the sibling `../adminium` is used when it is there. With
 * `required` (`ADMINIUM_REQUIRE_VALIDATOR` in CI), finding none throws, so the
 * check can never be skipped where it must run.
 */
export function engineRoot(
  appRoot: string,
  env: Readonly<Record<string, string | undefined>> = process.env,
  { required = env['ADMINIUM_REQUIRE_VALIDATOR'] === 'true' }: { required?: boolean } = {},
): string | null {
  const named = [env['ADMINIUM_REPO'], env['ADMINIUM_ENGINE']].filter((root): root is string => root !== undefined && root !== '');
  for (const root of named) {
    if (!existsSync(join(root, ENGINE_FOLDER_READER))) throw new Error(`${root} has no ${ENGINE_FOLDER_READER}: is it an Adminium checkout?`);
    return resolve(root);
  }
  const sibling = join(appRoot, '..', 'adminium');
  if (existsSync(join(sibling, ENGINE_FOLDER_READER))) return resolve(sibling);
  if (required) throw new Error('No Adminium checkout to read the translations folder with: set ADMINIUM_REPO.');
  return null;
}

/** The server's folder reader under `root`, or null when that checkout has none. */
export function engineFolderReaderPath(root: string): string | null {
  const file = join(root, ENGINE_FOLDER_READER);
  return existsSync(file) ? file : null;
}

/**
 * Loads the server's folder reader from an engine checkout. `importer` is the
 * app's own `import` when its test runner must transform the file.
 */
export async function loadFolderReader(
  root: string,
  { importer = (specifier: string) => import(specifier) as Promise<unknown> }: { importer?: (specifier: string) => Promise<unknown> } = {},
): Promise<FolderReader> {
  const file = engineFolderReaderPath(root);
  if (file === null) throw new Error(`${root} has no ${ENGINE_FOLDER_READER}: is it an Adminium checkout?`);
  const loaded = (await importer(pathToFileURL(file).href)) as Partial<FolderReader> | null;
  if (typeof loaded?.readTranslationsFolder !== 'function') throw new Error(`${file} exports no readTranslationsFolder.`);
  return loaded as FolderReader;
}

/** Reads the package's files from a folder on disk, as the server's reader asks for them. */
export const diskReader =
  (root: string): PackageFileReader =>
  (path: string) => {
    const file = join(root, ...path.split('/'));
    return Promise.resolve(existsSync(file) && statSync(file).isFile() ? readFileSync(file) : null);
  };

/** Files under `translations/` the index names no part and language for (the review ledger, `status/`, aside). */
export function strayFiles(root: string, result: ReadFolderResult): FolderProblem[] {
  if (result.folder === null) return [];
  const known = new Set(['index.json']);
  for (const part of result.folder.index.parts) for (const tag of result.folder.index.languages) known.add(`${part}/${tag}.json`);
  const out: FolderProblem[] = [];
  const walk = (dir: string, prefix: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
      if (entry.isDirectory()) {
        if (path !== 'status') walk(join(dir, entry.name), path);
      } else if (!known.has(path)) {
        out.push({ level: 'warning', path: `${DIR}/${path}`, message: 'index.json names no part and language this file is for, so nothing reads it.' });
      }
    }
  };
  walk(join(root, DIR), '');
  return out;
}

/** Each problem as one line. */
export const said = (problems: readonly FolderProblem[]): string[] =>
  problems.map((problem) => `${problem.level} ${problem.path}${problem.key === undefined ? '' : ` "${problem.key}"`}: ${problem.message}`);

/**
 * The app's folder through the server's reader: its problems, the files nothing
 * reads, and each as a line. A folder the server takes has none of either.
 */
export async function checkTranslationsFolder(appRoot: string, reader: FolderReader): Promise<FolderCheck> {
  const result = await reader.readTranslationsFolder(diskReader(appRoot));
  // The server reads no folder as "no translations", which is no problem to it; an app that
  // keeps its words in one has lost them.
  const gone: FolderProblem[] =
    result.folder === null ? [{ level: 'error', path: `${DIR}/index.json`, message: 'there is no translations folder to read.' }] : [];
  const problems = [...gone, ...result.problems, ...strayFiles(appRoot, result)];
  return { result, problems, said: said(problems) };
}
