// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A SHOP'S OWN SKIN PACKAGE, AS THE SERVER SEES IT.
 *
 * A skin package is an add-on with a `skin` block: data the app it skins draws
 * (`@adminium/skin-kit`), never code. Attached to one install of an app (one
 * partner's database, N5), it is served to that install's shoppers only while:
 *  - it is attached and switched on there;
 *  - the app's SERVED build speaks a contract it fits (same major, minor no
 *    higher), read from the build's own `skin-contract.json` (D3: computed when
 *    the config is served, nothing stored);
 *  - every file is of an allowed type and within its cap, and its `skin.json`
 *    passes the kit's checks against that contract.
 * Anything else leaves `skin` out of the config, and the app draws its own
 * look. The verdict is memoised by the package's bytes and the contract's, so
 * a served config doesn't re-read a package each time (nothing stored: a
 * restart forgets it).
 */
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';

import { assetType, contractProblems, fitProblem, KIT_VERSION, SIZE_CAPS, sizeCap, validateSkin, type SkinContract } from '@adminium/skin-kit';

/** What the server reads a skin package's files through: the add-on store. */
export interface SkinFiles {
  readFile(key: string, version: string, relativePath: string): Promise<Buffer>;
  pinnedSha256(key: string, version: string, relativePath: string): Promise<string>;
}

/** The skin block of a package's manifest, as stored. */
export interface SkinBlock {
  of: { app: string; contract: string };
  data: string;
  assets?: readonly string[];
}

/** A skin package's `addOn.skin`, or null when the document has none. */
export function skinBlockOf(document: unknown): SkinBlock | null {
  const skin = (document as { addOn?: { skin?: unknown } } | null)?.addOn?.skin;
  if (typeof skin !== 'object' || skin === null) return null;
  const block = skin as Partial<SkinBlock>;
  if (typeof block.data !== 'string' || typeof block.of?.app !== 'string' || typeof block.of.contract !== 'string') return null;
  return block as SkinBlock;
}

/** An app build's contract, read from beside its index. */
export interface ServedContract {
  contract: SkinContract;
  /** sha256 of the file, so a verdict knows which contract it was made against. */
  hash: string;
}

const contractCache = new Map<string, { mtimeMs: number; value: ServedContract | null }>();

/** The `skin-contract.json` a customer side's served build carries; null when it carries none, or a broken one. */
export async function servedContract(customerRoot: string): Promise<ServedContract | null> {
  const path = join(customerRoot, 'skin-contract.json');
  let mtimeMs: number;
  try {
    mtimeMs = (await stat(path)).mtimeMs;
  } catch {
    return null;
  }
  const cached = contractCache.get(path);
  if (cached !== undefined && cached.mtimeMs === mtimeMs) return cached.value;
  let value: ServedContract | null = null;
  try {
    const text = await readFile(path, 'utf8');
    const parsed = JSON.parse(text) as unknown;
    if (contractProblems(parsed).length === 0) value = { contract: parsed as SkinContract, hash: createHash('sha256').update(text).digest('hex') };
  } catch {
    value = null;
  }
  contractCache.set(path, { mtimeMs, value });
  return value;
}

export interface SkinProblemLine {
  path: string;
  message: string;
}

/** What the server says of one skin package against one app build. */
export interface SkinVerdict {
  ok: boolean;
  problems: SkinProblemLine[];
  /** `<version>-<12 hex of the files' hashes>`: in every file's address, so a new upload is a new address. */
  pin: string;
  /** The package's served files (data first) and their sha256, hex. */
  files: Record<string, string>;
  data: string;
  /** The contract its skin is written for. */
  wants: string;
  /** The contract the app's served build speaks, or null when it speaks none. */
  speaks: string | null;
  /** skin.json's `name`, when it has one. */
  name?: string;
}

const verdictCache = new Map<string, SkinVerdict>();

/** Base64 of a hex digest: the form `integrity` takes. */
export function sriOf(sha256Hex: string): string {
  return `sha256-${Buffer.from(sha256Hex, 'hex').toString('base64')}`;
}

/**
 * The verdict on a skin package for an app build. `appKey` is the app it is
 * attached to; `contract` what that app's served build speaks.
 */
export async function skinVerdict(files: SkinFiles, pkg: { key: string; version: string; document: unknown }, appKey: string, contract: ServedContract | null): Promise<SkinVerdict | null> {
  const block = skinBlockOf(pkg.document);
  if (block === null) return null;
  const paths = [block.data, ...(block.assets ?? [])];
  const hashes: Record<string, string> = {};
  const problems: SkinProblemLine[] = [];
  for (const path of paths) {
    try {
      hashes[path] = await files.pinnedSha256(pkg.key, pkg.version, path);
    } catch {
      problems.push({ path, message: 'is declared but not in the package' });
    }
  }
  const pin = `${pkg.version}-${createHash('sha256').update(paths.map((p) => `${p}:${hashes[p] ?? ''}`).join('\n')).digest('hex').slice(0, 12)}`;
  const memo = `${pkg.key}@${pin}|${appKey}|${contract?.hash ?? 'none'}`;
  const cached = verdictCache.get(memo);
  if (cached !== undefined) return cached;
  const base = { pin, files: hashes, data: block.data, wants: block.of.contract, speaks: contract?.contract.contract ?? null };

  if (block.of.app !== appKey) problems.push({ path: 'manifest.json › addOn.skin.of.app', message: `this skin is for "${block.of.app}", not "${appKey}"` });
  if (contract === null) problems.push({ path: 'manifest.json › addOn.skin.of', message: `${appKey}'s build takes no skin: it carries no skin contract` });
  else {
    const fit = fitProblem('the skin\'s contract', contract.contract.contract, block.of.contract);
    if (fit !== null) problems.push({ path: 'manifest.json › addOn.skin.of.contract', message: fit });
    const kit = fitProblem('the app\'s kit', KIT_VERSION, contract.contract.kit);
    if (kit !== null) problems.push({ path: 'skin-contract.json', message: kit });
  }
  if (paths.length > SIZE_CAPS.files) problems.push({ path: 'manifest.json › addOn.skin.assets', message: `a skin carries up to ${String(SIZE_CAPS.files)} files` });
  let total = 0;
  let css = 0;
  let skinJson: unknown = null;
  if (problems.length === 0) {
    for (const path of paths) {
      if (assetType(path) === null) {
        problems.push({ path, message: 'is not a file a skin may carry' });
        continue;
      }
      let bytes: Buffer;
      try {
        bytes = await files.readFile(pkg.key, pkg.version, path);
      } catch {
        problems.push({ path, message: 'could not be read' });
        continue;
      }
      total += bytes.byteLength;
      if (path.endsWith('.css')) css += bytes.byteLength;
      if (bytes.byteLength > sizeCap(path)) problems.push({ path, message: `is ${String(bytes.byteLength)} bytes; the cap is ${String(sizeCap(path))}` });
      if (path === block.data) {
        try {
          skinJson = JSON.parse(bytes.toString('utf8'));
        } catch {
          problems.push({ path, message: 'is not readable JSON' });
        }
      }
    }
    if (total > SIZE_CAPS.total) problems.push({ path: 'package', message: `is ${String(total)} bytes; a skin is at most 20 MB` });
    if (css > SIZE_CAPS.cssTotal) problems.push({ path: 'package', message: `carries ${String(css)} bytes of CSS; the cap is ${String(SIZE_CAPS.cssTotal)}` });
  }
  if (problems.length === 0 && contract !== null) {
    const checked = validateSkin(skinJson, contract.contract, { files: block.assets ?? [] });
    problems.push(...checked.problems);
    const of = (skinJson as { of?: { app?: unknown; contract?: unknown } } | null)?.of;
    if (checked.ok && (of?.app !== block.of.app || of.contract !== block.of.contract)) problems.push({ path: 'skin.json › of', message: 'says another app or contract than the manifest' });
  }
  const named = (skinJson as { name?: unknown } | null)?.name;
  const name = typeof named === 'string' && named.trim() !== '' ? named.trim().slice(0, 80) : undefined;
  const verdict: SkinVerdict = { ok: problems.length === 0, problems: problems.slice(0, 50), ...base, ...(name === undefined ? {} : { name }) };
  if (verdictCache.size > 500) verdictCache.clear();
  verdictCache.set(memo, verdict);
  return verdict;
}

/** The `skin` entry of a served config, as the kit's loader reads it. */
export interface SkinConfigEntry {
  key: string;
  version: string;
  contract: string;
  kit: string;
  base: string;
  data: { path: string; integrity: string };
  files: Record<string, string>;
  /** The skin's own name, so an app's Skin pane need not fetch skin.json for it. */
  name?: string;
  /** `server`: worn because the server's admin chose it for every install of the app (the every-install switch). */
  set?: 'server';
}

/** The config entry for a package whose verdict is ok, its files under `base`. */
export function skinEntry(pkg: { key: string; version: string }, verdict: SkinVerdict, mount: string): SkinConfigEntry {
  const base = `${mount}_skin/${verdict.pin}/`;
  const files: Record<string, string> = {};
  for (const [path, hash] of Object.entries(verdict.files)) if (path !== verdict.data) files[path] = sriOf(hash);
  return {
    key: pkg.key,
    version: pkg.version,
    contract: verdict.wants,
    kit: KIT_VERSION,
    base,
    data: { path: verdict.data, integrity: sriOf(verdict.files[verdict.data] ?? '') },
    files,
    ...(verdict.name === undefined ? {} : { name: verdict.name }),
  };
}

/** The type a skin file is served as. */
export function skinContentType(path: string): string | null {
  const type = assetType(path);
  if (type === null) return null;
  return type.startsWith('text/') || type === 'application/json' ? `${type}; charset=utf-8` : type;
}

/** Forget memoised verdicts (an upload or a new app build): tests and the upload door. */
export function forgetSkinVerdicts(): void {
  verdictCache.clear();
  contractCache.clear();
}
