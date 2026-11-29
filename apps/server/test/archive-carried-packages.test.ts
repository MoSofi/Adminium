// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Add-ons made here travel with a FULL archive (plan 83 E5): a shop's own
 * skin package has no catalogue to come back from. The archive carries its
 * unpacked files and their pin; a restore puts them back and the store
 * checks every file before anything reads it. An export carries none, and a
 * carried file that doesn't match its pin is left out with a warning.
 */
import { join } from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';

import { manifestsRepo } from '@adminium/meta';
import { strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import { afterEach, describe, expect, it } from 'vitest';

import { createAddOnStore, sha512Integrity } from '../src/add-ons/store.js';
import { createArchive } from '../src/archive/create.js';
import { ARCHIVE_MANIFEST, ARCHIVE_SIGNATURE } from '../src/archive/format.js';
import { archiveSigningKey, signManifest } from '../src/archive/mac.js';
import { restoreArchive } from '../src/archive/restore.js';
import { packageTarball } from './app-bundle-helpers.js';
import { CRYPTO, SECRET, SIGNING, makeDirs, makeStore, seedInstance } from './archive.helpers.js';

const IDENTITY = { encrypt: (v: string) => v, decrypt: (v: string) => v };
const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  while (cleanups.length > 0) await cleanups.pop()?.();
});

const SKIN = {
  kind: 'add-on', manifestVersion: 1, key: 'local-fern-skin', name: 'Fern', version: '1.0.0', publisher: { id: 'local', name: 'A studio' },
  license: 'MIT', description: { key: 'd', fallback: 'A look.' }, categories: ['skin'], compatibility: { minAdminiumVersion: '0.3.0' },
  addOn: { attaches: [{ app: 'shop' }], connect: { kind: 'none' }, skin: { of: { app: 'shop', contract: '1.0' }, data: 'skin.json', assets: ['css/header.css'] } },
};

async function instanceWithSkin(kind: 'full' | 'export') {
  const made = await makeStore('sqlite', true);
  cleanups.push(made.destroy);
  const dirs = await makeDirs();
  cleanups.push(dirs.cleanup);
  await seedInstance(made.meta, dirs);
  const tarball = packageTarball({ 'manifest.json': JSON.stringify(SKIN), 'skin.json': '{"kit":"1.0"}', 'css/header.css': '.wrap{color:var(--fg)}' });
  await createAddOnStore({ dataDir: dirs.dataDir }).stage({ key: SKIN.key, version: SKIN.version, tarball, expectedIntegrity: sha512Integrity(tarball) });
  await manifestsRepo(made.meta, IDENTITY).install({ manifestKey: SKIN.key, version: SKIN.version, kind: 'add-on', source: 'upload', document: SKIN });
  const archive = join(dirs.root, `out-${kind}.zip`);
  const result = await createArchive({ meta: made.meta, outPath: archive, dataDir: dirs.dataDir, projectRoot: dirs.projectRoot, kind, secret: SECRET, dsnCrypto: CRYPTO, signing: SIGNING });
  return { archive, manifest: result.manifest, root: dirs.root };
}

async function restoreInto(archive: string, expect: 'full' | 'export' = 'full') {
  const made = await makeStore('sqlite', false);
  cleanups.push(made.destroy);
  const dirs = await makeDirs();
  cleanups.push(dirs.cleanup);
  const result = await restoreArchive({ inPath: archive, meta: made.meta, dataDir: dirs.dataDir, projectRoot: dirs.projectRoot, secret: SECRET, dsnCrypto: CRYPTO, signing: SIGNING, expect, blockLoopback: true });
  return { dataDir: dirs.dataDir, result };
}

describe('add-ons made here, in an archive', () => {
  it('travel with a full archive and come back checked', async () => {
    const { archive, manifest } = await instanceWithSkin('full');
    expect(manifest.formatVersion).toBe(2);
    expect(manifest.carried).toEqual([{ key: 'local-fern-skin', version: '1.0.0', files: ['css/header.css', 'manifest.json', 'skin.json'] }]);
    const { dataDir } = await restoreInto(archive);
    const tree = await createAddOnStore({ dataDir }).verifyTree('local-fern-skin', '1.0.0');
    expect(Object.keys(tree.files).sort()).toEqual(['css/header.css', 'manifest.json', 'skin.json']);
  });

  it('never travel with an export', async () => {
    const { manifest } = await instanceWithSkin('export');
    expect(manifest.carried).toEqual([]);
  });

  it('are left out when a carried file doesn\'t match its pin', async () => {
    const { archive, root } = await instanceWithSkin('full');
    const files = unzipSync(await readFile(archive));
    const member = 'adminium-archive/packages/local-fern-skin/1.0.0/css/header.css';
    const bad = strToU8('.wrap{display:none}');
    files[member] = bad;
    const manifest = JSON.parse(Buffer.from(files[ARCHIVE_MANIFEST] as Uint8Array).toString('utf8')) as { entries: { path: string; bytes: number; sha256: string }[] };
    const entry = manifest.entries.find((e) => e.path === member)!;
    entry.bytes = bad.length;
    entry.sha256 = (await import('node:crypto')).createHash('sha256').update(bad).digest('hex');
    files[ARCHIVE_MANIFEST] = strToU8(JSON.stringify(manifest));
    files[ARCHIVE_SIGNATURE] = strToU8(JSON.stringify(signManifest(files[ARCHIVE_MANIFEST] as Uint8Array, archiveSigningKey({ ADMINIUM_SECRET: SECRET }))));
    const tampered = join(root, 'tampered.zip');
    await writeFile(tampered, zipSync(files as Zippable));
    const { dataDir, result } = await restoreInto(tampered);
    expect(result.warnings.some((w) => w.includes('did not match their pin'))).toBe(true);
    await expect(createAddOnStore({ dataDir }).verifyTree('local-fern-skin', '1.0.0')).rejects.toThrow();
  });
});
