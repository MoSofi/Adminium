// SPDX-License-Identifier: MIT
/**
 * The files of a public demo: a visitor's own in a folder of theirs
 * (`<dataDir>/demo/<visitor>`), beside the ones everybody's content came with
 * (`<dataDir>/files`).
 *
 *  - A visitor reads their own first, then everybody's.
 *  - They write and delete in their own folder alone: deleting a product's
 *    picture takes it out of their shop, never off the disk.
 *  - The folder goes with their copy.
 */
import { readdir, rm, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';

import { createLocalDriver } from '../files/drivers/local.js';
import { FileNotFoundError, type FileDriver } from '../files/drivers/driver.js';
import { currentVisitor } from './context.js';

export const DEMO_FILES_DIR = 'demo';
const ID = /^[0-9a-f]{16}$/;

/** A visitor's own folder. */
export const demoFolder = (dataDir: string, id: string): string => {
  if (!ID.test(id)) throw new Error('no demo visitor has this id');
  return join(resolve(dataDir), DEMO_FILES_DIR, id);
};

export function demoFileDriver(shared: FileDriver, dataDir: string): FileDriver {
  const own = (): FileDriver | null => {
    const who = currentVisitor();
    return who === undefined || who === null ? null : createLocalDriver({ root: demoFolder(dataDir, who.id) });
  };
  return {
    kind: shared.kind,
    keyFor: (file) => shared.keyFor(file),
    // Nobody's: a picture of everybody's content made small for its page, kept for the next reader.
    put: (key, source) => (own() ?? shared).put(key, source),
    async open(key, range) {
      const mine = own();
      if (mine === null) return shared.open(key, range);
      try {
        return await mine.open(key, range);
      } catch (error) {
        if (!(error instanceof FileNotFoundError)) throw error;
        return shared.open(key, range);
      }
    },
    head: async (key) => (await own()?.head(key)) ?? shared.head(key),
    async remove(key) {
      await own()?.remove(key);
    },
    probe: () => (own() ?? shared).probe(),
    ...(shared.usage === undefined ? {} : { usage: () => shared.usage!() }),
  };
}

/** A visitor's folder, gone with their copy. */
export const dropDemoFiles = (dataDir: string, id: string): Promise<void> => rm(demoFolder(dataDir, id), { recursive: true, force: true });

/** The bytes in a visitor's folder. */
export async function demoFileBytes(dataDir: string, id: string): Promise<number> {
  const folder = demoFolder(dataDir, id);
  const names = await readdir(folder).catch(() => []);
  const sizes = await Promise.all(names.map((name) => stat(join(folder, name)).then((found) => found.size, () => 0)));
  return sizes.reduce((sum, size) => sum + size, 0);
}

/** The folders of visitors who are no more (a server stopped half way): gone. */
export async function dropOtherDemoFiles(dataDir: string, kept: ReadonlySet<string>): Promise<void> {
  const names = await readdir(join(resolve(dataDir), DEMO_FILES_DIR)).catch(() => []);
  for (const name of names) if (ID.test(name) && !kept.has(name)) await dropDemoFiles(dataDir, name);
}
