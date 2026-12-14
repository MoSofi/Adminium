// SPDX-License-Identifier: MIT
/**
 * The folder check: the server's reader, found in an engine checkout or passed
 * in, run over the app's folder, with the files nothing reads added as
 * warnings. The reader here is a stand-in written for the test, laid out where
 * an engine keeps the real one.
 */
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { afterAll, describe, expect, it } from 'vitest';

import {
  ENGINE_FOLDER_READER,
  checkTranslationsFolder,
  diskReader,
  engineFolderReaderPath,
  engineRoot,
  loadFolderReader,
  said,
  strayFiles,
  type FolderReader,
} from '../../src/words/index.js';

const scratch = mkdtempSync(join(tmpdir(), 'words-check-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

function tree(name: string, files: Record<string, string>): string {
  const dir = join(scratch, name);
  mkdirSync(dir, { recursive: true });
  for (const [path, text] of Object.entries(files)) {
    const file = join(dir, path);
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, text);
  }
  return dir;
}

/** Reads index.json and refuses a German word that is still English. */
const STAND_IN = `
export async function readTranslationsFolder(read) {
  const index = await read('translations/index.json');
  if (index === null) return { folder: null, problems: [] };
  const parsed = JSON.parse(index.toString('utf8'));
  const problems = [];
  const de = await read('translations/shared/de-DE.json');
  if (de !== null && JSON.parse(de.toString('utf8'))['a.b'] === 'A') problems.push({ level: 'warning', path: 'translations/shared/de-DE.json', key: 'a.b', message: 'is the English' });
  return { folder: { index: parsed }, problems };
}
`;

const APP = {
  'translations/index.json': JSON.stringify({ parts: ['shared'], languages: ['en-US', 'de-DE'] }),
  'translations/shared/en-US.json': JSON.stringify({ 'a.b': 'A' }),
  'translations/shared/de-DE.json': JSON.stringify({ 'a.b': 'A' }),
  'translations/status/de-DE.json': '{}',
  'translations/old/fr-FR.json': '{}',
};

describe('the engine the reader comes from', () => {
  const engine = tree('engine', { [ENGINE_FOLDER_READER]: STAND_IN });
  const other = tree('not-an-engine', {});
  const workspace = tree('workspace', { 'adminium/apps/server/src/translations/folder.ts': STAND_IN, 'my-app/package.json': '{}' });

  it('is ADMINIUM_REPO, then ADMINIUM_ENGINE, then a checkout beside the app, then none', () => {
    expect(engineRoot(other, { ADMINIUM_REPO: engine })).toBe(resolve(engine));
    expect(engineRoot(other, { ADMINIUM_ENGINE: engine })).toBe(resolve(engine));
    expect(engineRoot(join(workspace, 'my-app'), { ADMINIUM_REPO: '' })).toBe(resolve(workspace, 'adminium'));
    expect(engineRoot(other, {})).toBeNull();
    // A checkout named that is not one is a mistake: never swapped for the one beside the app.
    expect(() => engineRoot(join(workspace, 'my-app'), { ADMINIUM_REPO: other })).toThrow('is it an Adminium checkout?');
    // Where the check must run, finding none fails it.
    expect(() => engineRoot(other, { ADMINIUM_REQUIRE_VALIDATOR: 'true' })).toThrow('set ADMINIUM_REPO');
    expect(() => engineRoot(other, {}, { required: true })).toThrow('set ADMINIUM_REPO');
    expect(engineFolderReaderPath(engine)).toBe(join(engine, ENGINE_FOLDER_READER));
    expect(engineFolderReaderPath(other)).toBeNull();
  });

  it("loads the server's reader by path, through the app's own import when it passes one", async () => {
    const reader = await loadFolderReader(engine);
    expect(typeof reader.readTranslationsFolder).toBe('function');
    const asked: string[] = [];
    await loadFolderReader(engine, { importer: (specifier) => (asked.push(specifier), Promise.resolve(reader)) });
    expect(asked).toEqual([pathToFileURL(join(engine, ENGINE_FOLDER_READER)).href]);
  });

  it('refuses a root with no reader, and a module that exports none', async () => {
    await expect(loadFolderReader(other)).rejects.toThrow('is it an Adminium checkout?');
    await expect(loadFolderReader(engine, { importer: () => Promise.resolve({}) })).rejects.toThrow('exports no readTranslationsFolder');
    await expect(loadFolderReader(engine, { importer: () => Promise.resolve(null) })).rejects.toThrow('exports no readTranslationsFolder');
  });
});

describe("the app's folder, read as the server reads it", () => {
  const appRoot = tree('app', APP);

  it("passes the reader the app's files, and null for one that is not there", async () => {
    const read = diskReader(appRoot);
    expect((await read('translations/index.json'))?.toString('utf8')).toContain('parts');
    expect(await read('translations/none.json')).toBeNull();
    expect(await read('translations')).toBeNull();
  });

  it("reports the reader's problems and every file nothing reads, the review notes aside", async () => {
    const engine = tree('engine-2', { [ENGINE_FOLDER_READER]: STAND_IN });
    const check = await checkTranslationsFolder(appRoot, await loadFolderReader(engine));
    expect(check.said).toEqual([
      'warning translations/shared/de-DE.json "a.b": is the English',
      'warning translations/old/fr-FR.json: index.json names no part and language this file is for, so nothing reads it.',
    ]);
  });

  it('takes a copy of the reader the app keeps, and fails an app with no folder, though the server calls none fine', async () => {
    const own: FolderReader = { readTranslationsFolder: () => Promise.resolve({ folder: null, problems: [{ level: 'error', path: 'translations/index.json', message: 'missing' }] }) };
    const check = await checkTranslationsFolder(appRoot, own);
    expect(check.said).toEqual(['error translations/index.json: there is no translations folder to read.', 'error translations/index.json: missing']);
    const quiet: FolderReader = { readTranslationsFolder: () => Promise.resolve({ folder: null, problems: [] }) };
    expect((await checkTranslationsFolder(appRoot, quiet)).problems).toHaveLength(1);
    expect(strayFiles(appRoot, { folder: null, problems: [] })).toEqual([]);
    expect(said([])).toEqual([]);
  });
});
