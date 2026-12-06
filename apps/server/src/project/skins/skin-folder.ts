// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A SKIN FOLDER, as the skin commands read and pack it.
 *
 * The folder holds `skin.json`, its CSS, its OFL fonts with their licence
 * texts, `AUTHORS.txt` and `SOURCES.txt`, and for a shop's own package a
 * `manifest.json` (made by `skin pack` when it is missing). The contract it
 * is checked against comes from the app's released package
 * (`customer/skin-contract.json`), never from a guess.
 */
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { contractProblems, type SkinContract } from '@adminium/skin-kit';
import type { SkinFiles as ReviewPackage } from '@adminium/skin-kit/testing';

import { readAddOnTarball } from '../../add-ons/archive.js';
import { packStagedTree } from '../../add-ons/pack.js';
import { sha512Integrity } from '../../add-ons/store.js';
import { folderFiles } from '../../skins/dev-folder.js';
import { APP_VERSION } from '../../version.js';
import type { ReleasedApp } from './released-app.js';

export interface SkinFolder extends ReviewPackage {
  folder: string;
  /** `skin.json`'s `of`. */
  of: { app: string; contract: string } | null;
  name: string | null;
}

/** Read a skin folder: `skin.json` parsed, every file a skin may carry, `manifest.json` when there is one. */
export function readSkinFolder(folder: string): SkinFolder {
  const skinPath = join(folder, 'skin.json');
  if (!existsSync(skinPath)) throw new Error(`${folder} holds no skin.json.`);
  let skin: unknown;
  try {
    skin = JSON.parse(readFileSync(skinPath, 'utf8')) as unknown;
  } catch (error) {
    throw new Error(`skin.json is not readable JSON: ${error instanceof Error ? error.message : String(error)}`);
  }
  const files = new Map<string, Uint8Array>();
  for (const path of folderFiles(folder)) files.set(path, readFileSync(join(folder, ...path.split('/'))));
  let manifest: unknown;
  if (existsSync(join(folder, 'manifest.json'))) {
    try {
      manifest = JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8')) as unknown;
    } catch {
      throw new Error('manifest.json is not readable JSON.');
    }
  }
  const doc = (skin ?? {}) as { of?: { app?: unknown; contract?: unknown }; name?: unknown };
  const of = typeof doc.of?.app === 'string' && typeof doc.of.contract === 'string' ? { app: doc.of.app, contract: doc.of.contract } : null;
  return { folder, skin, files, ...(manifest === undefined ? {} : { manifest }), of, name: typeof doc.name === 'string' ? doc.name : null };
}

/** The skin contract a released app's customer side speaks, read from its package. */
export function contractOfApp(app: ReleasedApp): SkinContract {
  const entry = readAddOnTarball(app.tarball).find((e) => e.path === 'customer/skin-contract.json');
  if (entry === undefined) throw new Error(`${app.key} ${app.version} takes no skin: its customer side carries no skin-contract.json.`);
  const contract = JSON.parse(Buffer.from(entry.bytes).toString('utf8')) as unknown;
  const problems = contractProblems(contract);
  if (problems.length > 0) throw new Error(`${app.key} ${app.version}'s skin contract is not readable by this Adminium: ${problems[0]?.path ?? ''} ${problems[0]?.message ?? ''}`);
  return contract as SkinContract;
}

/** A contract read from a file (`--contract`), for a check with no network. */
export function contractFromFile(path: string): SkinContract {
  const contract = JSON.parse(readFileSync(path, 'utf8')) as unknown;
  const problems = contractProblems(contract);
  if (problems.length > 0) throw new Error(`${path} is not a skin contract: ${problems[0]?.path ?? ''} ${problems[0]?.message ?? ''}`);
  return contract as SkinContract;
}

const slug = (text: string): string => text.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'skin';

/** The manifest a shop's own skin package gets when its folder has none: a `local-` key, publisher `local`. */
export function localSkinManifest(folder: SkinFolder): Record<string, unknown> {
  if (folder.of === null) throw new Error('skin.json says no app: of is { app, contract }.');
  const authors = folder.files.get('AUTHORS.txt');
  const author = authors === undefined ? 'A shop' : (Buffer.from(authors).toString('utf8').split('\n')[1]?.replace(/^Based on.*$/, '').trim() || 'A shop').slice(0, 80);
  const name = folder.name ?? 'Skin';
  return {
    kind: 'add-on',
    manifestVersion: 1,
    key: `local-${slug(name)}-skin`.slice(0, 80),
    name,
    version: '1.0.0',
    publisher: { id: 'local', name: author },
    license: 'MIT',
    description: { key: 'description', fallback: `A look for ${folder.of.app}.` },
    categories: ['skin'],
    compatibility: { minAdminiumVersion: APP_VERSION.replace(/-.*$/, '') },
    addOn: { attaches: [{ app: folder.of.app }], connect: { kind: 'none' }, skin: { of: folder.of, data: 'skin.json', assets: [...folder.files.keys()].sort() } },
  };
}

export interface PackedSkin {
  fileName: string;
  tarball: Uint8Array;
  integrity: string;
  key: string;
  version: string;
}

/**
 * Pack a folder: a shop's own package (`manifest.json` kept or made, its
 * assets the folder's files), or a catalog submission (no manifest: the
 * catalog writes its own on publishing).
 */
export async function packSkinFolder(folder: SkinFolder, kind: 'private' | 'catalog'): Promise<PackedSkin> {
  const staging = mkdtempSync(join(tmpdir(), 'adminium-skin-pack-'));
  try {
    cpSync(join(folder.folder, 'skin.json'), join(staging, 'skin.json'));
    for (const path of folder.files.keys()) cpSync(join(folder.folder, ...path.split('/')), join(staging, ...path.split('/')), { recursive: true });
    let key: string;
    let version: string;
    if (kind === 'private') {
      const manifest = (folder.manifest as Record<string, unknown> | undefined) ?? localSkinManifest(folder);
      const addOn = (manifest['addOn'] ?? {}) as { skin?: Record<string, unknown> };
      // The assets are the folder's files as they are now: a stale list in a hand-kept manifest is not packed.
      if (addOn.skin !== undefined) addOn.skin['assets'] = [...folder.files.keys()].sort();
      writeFileSync(join(staging, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
      key = String(manifest['key']);
      version = String(manifest['version']);
    } else {
      key = `submission-${folder.of?.app ?? 'skin'}-${slug(folder.name ?? 'skin')}`;
      version = '0.0.0';
    }
    const packed = await packStagedTree(staging);
    return { fileName: `${key}-${version}.tgz`, tarball: packed.tarball, integrity: sha512Integrity(packed.tarball), key, version };
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}
