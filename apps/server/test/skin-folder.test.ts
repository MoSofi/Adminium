// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A skin folder as the skin commands read and pack it: every file a skin may
 * carry and nothing else; a shop's own package given a manifest the server's
 * own validation takes (a `local-` key, the publisher `local`, its file list
 * the folder's); a catalog submission packed without one.
 */
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { validateManifest } from '@adminium/manifest';
import { afterEach, describe, expect, it } from 'vitest';

import { readAddOnTarball } from '../src/add-ons/archive.js';
import { localSkinManifest, packSkinFolder, readSkinFolder } from '../src/project/skins/skin-folder.js';

let dirs: string[] = [];
afterEach(async () => {
  for (const dir of dirs) await rm(dir, { recursive: true, force: true });
  dirs = [];
});

async function folder(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'skin-folder-'));
  dirs.push(dir);
  await mkdir(join(dir, 'css'));
  await mkdir(join(dir, 'fonts'));
  await writeFile(join(dir, 'skin.json'), JSON.stringify({ kit: '1.1', of: { app: 'maker', contract: '1.1' }, name: 'Glaze Studio', tokens: { light: {}, dark: {} }, slots: {} }));
  await writeFile(join(dir, 'css', 'header.css'), '.wrap{color:var(--fg)}');
  await writeFile(join(dir, 'fonts', 'OFL.txt'), 'SIL Open Font License');
  await writeFile(join(dir, 'AUTHORS.txt'), 'Glaze Studio\nMira Okafor\n');
  await writeFile(join(dir, 'notes.md'), 'not packed');
  await writeFile(join(dir, '.DS_Store'), 'not packed');
  return dir;
}

describe('a skin folder', () => {
  it('reads only what a skin may carry', async () => {
    const read = readSkinFolder(await folder());
    expect([...read.files.keys()].sort()).toEqual(['AUTHORS.txt', 'css/header.css', 'fonts/OFL.txt']);
    expect(read.of).toEqual({ app: 'maker', contract: '1.1' });
    expect(() => readSkinFolder(tmpdir())).toThrow('holds no skin.json');
  });

  it('packs a shop\'s own package with a manifest the server takes', async () => {
    const read = readSkinFolder(await folder());
    const manifest = localSkinManifest(read);
    expect(manifest).toMatchObject({ key: 'local-glaze-studio-skin', publisher: { id: 'local', name: 'Mira Okafor' } });
    const valid = validateManifest(manifest);
    expect(valid.ok, JSON.stringify(valid)).toBe(true);
    const packed = await packSkinFolder(read, 'private');
    expect(packed.fileName).toBe('local-glaze-studio-skin-1.0.0.tgz');
    expect(readAddOnTarball(packed.tarball).map((e) => e.path).sort()).toEqual(['AUTHORS.txt', 'css/header.css', 'fonts/OFL.txt', 'manifest.json', 'skin.json']);
    expect(packed.integrity).toMatch(/^sha512-/);
  });

  it('packs a catalog submission without a manifest', async () => {
    const packed = await packSkinFolder(readSkinFolder(await folder()), 'catalog');
    expect(readAddOnTarball(packed.tarball).map((e) => e.path)).not.toContain('manifest.json');
    expect(packed.fileName).toBe('submission-maker-glaze-studio-0.0.0.tgz');
  });
});
