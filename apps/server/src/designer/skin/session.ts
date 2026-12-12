// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A SKIN session's start and its turn's ends.
 *
 * A skin session (`kind: 'skin'`) makes a skin for one install of a
 * marketplace app this server runs: the app's served customer build
 * must speak a skin contract. Its files are `skins/<folder>/` of the project;
 * the app's folder, hooks and actions are never touched, and none of the app
 * session's checks, builds, sights or cards run for it. At the end of a turn
 * the engine's verdict is the kit's review: nothing is built or applied.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { assetType, type SkinContract } from '@adminium/skin-kit';
import { reviewSkin } from '@adminium/skin-kit/testing';

import { ConflictError, NotFoundError, ValidationFailedError } from '../../errors.js';
import { SOURCES_HEADER, writeBlankSkin } from '../../project/skins/blank-skin.js';
import { skinBlockOf } from '../../skins/state.js';
import { localSkinManifest, packSkinFolder, readSkinFolder, skinWithSitePages, type SkinFolder } from '../../project/skins/skin-folder.js';
import type { PipelineResult, RunnerDeps } from '../runner.js';
import type { DesignerSession, SkinSessionTarget } from '../session-store.js';
import type { TurnHandle } from '../tool-types.js';
import { SKIN_FOLDER_KEY, SKINS_DIR } from './jail.js';
import { lookOf } from './copy-look.js';
import type { SkinSources } from './sources.js';
import { skinPairs, type SkinDoc, type SkinPair } from './edit.js';
import { filesMark, RENDERED_WAIT_MS, type RenderedReports } from './rendered.js';
import { stagedFiles } from './staged.js';
import { findingsInWords } from './tools.js';

/** What a person asks for when they start a skin. */
export interface SkinStart {
  /** The marketplace app the skin is for. */
  app: string;
  /** What the skin is called. */
  name: string;
  /** The install whose shop the preview wears it on; null or absent on a server with one. */
  address?: string | null | undefined;
  /**
   * What to start from (absent: a blank): a skin on this server, a copy of anyone's or a new version of the shop's
   * own; or one of the app's built-in looks, read off the person's preview wearing it (`copy-look.ts`).
   */
  from?: SkinStartFrom | undefined;
}

/** A skin's start other than a blank. */
export type SkinStartFrom = { kind: 'installed' | 'own'; key: string; version: string } | { kind: 'look'; id: string };

/** A folder name for a skin's name, free in `skins/`: `harbour`, `harbour-2`… */
export function skinFolderFor(root: string, name: string): string {
  const base =
    name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'skin';
  const first = /^[a-z]/.test(base) ? base : `skin-${base}`.slice(0, 32);
  for (let n = 1; n < 1000; n++) {
    const candidate = n === 1 ? first : `${first}-${String(n)}`;
    if (SKIN_FOLDER_KEY.test(candidate) && !existsSync(join(root, SKINS_DIR, candidate))) return candidate;
  }
  throw new ConflictError('There are too many skins of that name in this project.', 'CONFLICT', { reason: 'SKIN_FOLDER' });
}

/**
 * Write the start of a skin and say what the session holds of it. Refused for an app whose served customer build
 * speaks no contract: there is nothing to hold the skin to.
 */
/** Who a skin's AUTHORS.txt names when the person gave no name of their own: never their e-mail. */
export const NEUTRAL_AUTHOR = "The shop's owner";

/** A skin's author for AUTHORS.txt: the person's display name, never an e-mail address; {@link NEUTRAL_AUTHOR} without one. */
export function skinAuthor(by: { name?: string | null | undefined }): string {
  const name = (by.name ?? '').trim().replace(/\s+/g, ' ').slice(0, 80);
  return name === '' || name.includes('@') ? NEUTRAL_AUTHOR : name;
}

export async function startSkin(root: string, start: SkinStart, contractOf: (appKey: string) => Promise<SkinContract | null>, by: { name?: string | null | undefined }, sources?: SkinSources): Promise<SkinSessionTarget> {
  const name = start.name.trim().replace(/\s+/g, ' ');
  if (name === '' || name.length > 60) throw new ValidationFailedError('A skin’s name is 1 to 60 characters.', { reason: 'NAME' });
  const contract = await contractOf(start.app).catch(() => null);
  if (contract === null) {
    throw new ConflictError(`${start.app} takes no skin here: its customer side is not served on this server, or speaks no skin contract.`, 'CONFLICT', { reason: 'NO_SKIN_CONTRACT', app: start.app });
  }
  const author = skinAuthor(by);
  const from = start.from;
  if (from !== undefined && from.kind !== 'look') return copySkin(root, { ...start, from }, name, author, contract, sources);
  // A built-in look: known before anything is written, and a blank until the preview has read it.
  const look = from === undefined ? null : lookOf(contract, from.id);
  if (from !== undefined && look === null) {
    const looks = contract.looks ?? [];
    throw new ValidationFailedError(`${from.id.slice(0, 40)} is not one of ${start.app}’s built-in looks. ${looks.length === 0 ? 'It lists none.' : `Its looks: ${looks.map((one) => `${one.id} (${one.name})`).join(', ')}.`}`, {
      reason: 'NO_SUCH_LOOK',
      looks: looks.map((one) => one.id),
    });
  }
  const folder = skinFolderFor(root, name);
  const dir = join(root, SKINS_DIR, folder);
  mkdirSync(dir, { recursive: true });
  writeBlankSkin(dir, contract, { name, author });
  return {
    folder,
    app: start.app,
    contract: contract.contract,
    address: start.address ?? null,
    from: look === null ? { kind: 'blank' } : { kind: 'built-in', look: look.id, name: look.name, author: look.author, copied: false },
  };
}

/**
 * Start from a skin on this server. Anyone's: its files without its manifest, and `AUTHORS.txt` saying what it is
 * based on and whose it was. The shop's own: its files and its manifest, so it packs as a new version of itself.
 */
async function copySkin(root: string, start: SkinStart & { from: { kind: 'installed' | 'own'; key: string; version: string } }, name: string, author: string, contract: SkinContract, sources: SkinSources | undefined): Promise<SkinSessionTarget> {
  const { key, version } = start.from;
  const installed = (await sources?.installed(start.app)) ?? [];
  const source = installed.find((one) => one.key === key && one.version === version);
  if (sources === undefined || source === undefined) throw new NotFoundError(`No skin ${key} ${version} for ${start.app} is installed on this server.`, { key, version });
  if (start.from.kind === 'own' && !source.own) throw new ValidationFailedError(`${key} is not this shop's own skin: start from a copy of it instead.`, { reason: 'NOT_OWN' });
  const pkg = await sources.read(key, version);
  const block = pkg === null ? null : skinBlockOf(pkg.document);
  if (pkg === null || block === null) throw new NotFoundError(`The files of ${key} ${version} are not on this server.`, { key, version });
  const folder = skinFolderFor(root, name);
  const dir = join(root, SKINS_DIR, folder);
  mkdirSync(dir, { recursive: true });
  for (const [path, bytes] of pkg.files) {
    // A stored package was checked when it came in: still, only a plain path of a file a skin may carry is written.
    const plain = path === block.data || (assetType(path) !== null && !path.split('/').some((part) => part === '..' || part.startsWith('.')));
    if (!plain || path === 'manifest.json') continue;
    const target = path === block.data ? 'skin.json' : path;
    mkdirSync(join(dir, ...target.split('/').slice(0, -1)), { recursive: true });
    writeFileSync(join(dir, ...target.split('/')), bytes);
  }
  // The skin's own name is the one given now; its pages move to the site format for an app that reads it.
  const skinPath = join(dir, 'skin.json');
  const skin = skinWithSitePages(JSON.parse(readFileSync(skinPath, 'utf8')) as unknown, contract) as Record<string, unknown>;
  writeFileSync(skinPath, `${JSON.stringify({ ...skin, name }, null, 2)}\n`);
  if (start.from.kind === 'own') {
    writeFileSync(join(dir, 'manifest.json'), `${JSON.stringify({ ...(pkg.document as Record<string, unknown>), name }, null, 2)}\n`);
  } else {
    writeFileSync(join(dir, 'AUTHORS.txt'), `${name}\n${author}\nBased on "${source.name}" by ${source.author} (${key} ${version}).\n`);
  }
  if (!existsSync(join(dir, 'SOURCES.txt'))) writeFileSync(join(dir, 'SOURCES.txt'), SOURCES_HEADER);
  return { folder, app: start.app, contract: block.of.contract, address: start.address ?? null, from: { kind: start.from.kind, key, version } };
}

/**
 * The engine's last word on a skin session's turn: the kit's review of the folder, and the look check the person's
 * preview ran in their browser once it has read the skin as the turn left it (`rendered`; waited for a moment while
 * the preview catches up, and left out when no preview is open). Nothing is built or applied.
 */
export async function skinPipeline(
  root: string,
  session: DesignerSession,
  handle: TurnHandle,
  contractOf: (appKey: string) => Promise<SkinContract | null>,
  opts: { rendered?: RenderedReports; waitMs?: number } = {},
): Promise<PipelineResult> {
  const target = session.skin;
  const fail = (message: string): PipelineResult => {
    handle.events.emit(handle.turn, { kind: 'check', ok: false, findings: [{ file: 'skin.json', path: '', message, level: 'error' }] });
    return { ok: false, version: null };
  };
  if (target === undefined) return fail('This session has no skin.');
  const contract = await contractOf(target.app).catch(() => null);
  if (contract === null) return fail(`${target.app} serves no skin contract on this server now.`);
  let folder;
  try {
    folder = readSkinFolder(join(root, SKINS_DIR, target.folder));
  } catch (error) {
    return fail(error instanceof Error ? error.message : String(error));
  }
  const review = await reviewSkin(contract, folder, { profile: 'private' });
  const findings = review.findings.slice(0, 40).map((finding) => ({ file: finding.where.startsWith('skin.json') ? 'skin.json' : finding.where, path: finding.where, message: `${finding.code}: ${finding.words}`, level: finding.level === 'must-fix' ? 'error' : 'warning' }));
  // The browser's half, only when the preview read the files as they are now.
  const mark = filesMark(stagedFiles(root, target.folder).files);
  const report = opts.rendered === undefined ? null : await opts.rendered.fresh(session.id, mark, opts.waitMs ?? RENDERED_WAIT_MS, handle.signal);
  const seen = report !== null && report.mark === mark ? report.findings.filter((finding) => finding.level !== 'note') : [];
  for (const finding of seen.slice(0, 20)) {
    findings.push({ file: `preview ${report?.path ?? ''}`, path: finding.where, message: `${finding.code}: ${finding.words}`, level: finding.level === 'must-fix' ? 'error' : 'warning' });
  }
  const mustSeen = seen.filter((finding) => finding.level === 'must-fix');
  const ok = review.verdict === 'pass' && mustSeen.length === 0;
  handle.events.emit(handle.turn, { kind: 'check', ok, findings });
  const must = [...review.findings.filter((finding) => finding.level === 'must-fix'), ...mustSeen.map((finding) => ({ ...finding, where: `the preview, ${report?.path ?? ''} › ${finding.where}` }))];
  return { ok, version: null, ...(ok ? {} : { warnings: [findingsInWords(must)] }) };
}

/**
 * The runner's hooks with a skin session's own: the kit's review for the verdict, and none of the app session's
 * checks, advice, sights, cards or versions. An app session's hooks are untouched.
 */
export function skinAware(deps: RunnerDeps, skin: { pipeline(session: DesignerSession, handle: TurnHandle): Promise<PipelineResult> }): RunnerDeps {
  const isSkin = (session: DesignerSession): boolean => session.kind === 'skin';
  const { problems, advice, design, sight, opening, closing, afterApplied, beforeLaterTurn, operatorScope } = deps;
  return {
    ...deps,
    pipeline: (session, handle) => (isSkin(session) ? skin.pipeline(session, handle) : deps.pipeline(session, handle)),
    ...(problems === undefined ? {} : { problems: (session: DesignerSession) => (isSkin(session) ? [] : problems(session)) }),
    ...(advice === undefined ? {} : { advice: (session: DesignerSession) => (isSkin(session) ? [] : advice(session)) }),
    ...(design === undefined ? {} : { design: (session: DesignerSession) => (isSkin(session) ? [] : design(session)) }),
    ...(sight === undefined ? {} : { sight: (session: DesignerSession, opts: Parameters<NonNullable<RunnerDeps['sight']>>[1]) => (isSkin(session) ? Promise.resolve(null) : sight(session, opts)) }),
    ...(opening === undefined ? {} : { opening: (session: DesignerSession, handle: TurnHandle) => (isSkin(session) ? Promise.resolve() : opening(session, handle)) }),
    ...(closing === undefined ? {} : { closing: (session: DesignerSession) => (isSkin(session) ? [] : closing(session)) }),
    ...(afterApplied === undefined ? {} : { afterApplied: (session: DesignerSession, turn: Parameters<NonNullable<RunnerDeps['afterApplied']>>[1]) => (isSkin(session) ? [] : afterApplied(session, turn)) }),
    ...(beforeLaterTurn === undefined ? {} : { beforeLaterTurn: (session: DesignerSession) => (isSkin(session) ? Promise.resolve() : beforeLaterTurn(session)) }),
    ...(operatorScope === undefined ? {} : { operatorScope: (session: DesignerSession) => (isSkin(session) ? Promise.resolve(null) : operatorScope(session)) }),
  };
}

/** A skin session's skin as its page draws it, and the files the page stages for the preview (the server's skin draft). */
export interface SkinState {
  folder: string;
  app: string;
  address: string | null;
  contract: string;
  /** `skin.json` parsed, or null when it is not readable now. */
  skin: unknown;
  /** The slots the app's contract opens, and those that still draw on its rules screens; empty when it serves none. */
  slots: string[];
  rulesSlots: string[];
  /** Every file but the manifest, base64: what `PUT …/skin-draft` takes. */
  files: Record<string, string>;
  bytes: number;
  /** The files' mark: what the preview's look check reports against (`rendered.ts`). */
  mark: string;
  /** Every colour pair the kit and the app measure, with the nearest value that reads where one misses (`edit.ts`). */
  pairs: SkinPair[];
  /**
   * The shop's own package of it: its key, the version its manifest says, and the version "Use on this shop" packs
   * (moved on past each one installed here, as {@link packSkin} does). Null when the folder can't be read.
   */
  local: { key: string; version: string; next: string } | null;
  /**
   * Whether the shop's pages can read its data in the preview: the public API `on`, switched `off` in Studio › API
   * keys (every read answers 503 `PUBLIC_API_DISABLED`), or `unserved` (no `ADMINIUM_PUBLIC_API_ORIGINS`: its routes
   * are not there). Null where this server can't tell.
   */
  publicApi: 'on' | 'off' | 'unserved' | null;
  /** The kit's review now (null when the app serves no contract, or the folder can't be read). */
  review: { verdict: 'pass' | 'changes'; findings: { level: string; code: string; where: string; words: string }[]; languages: string[]; incomplete: { language: string; missing: string[] }[] } | null;
}

export async function skinState(
  root: string,
  session: DesignerSession,
  contractOf: (appKey: string) => Promise<SkinContract | null>,
  opts: { catalog?: boolean; sources?: SkinSources | undefined; publicApi?: (() => Promise<'on' | 'off' | 'unserved'>) | undefined } = {},
): Promise<SkinState> {
  const target = session.skin;
  if (target === undefined) throw new ValidationFailedError('This is not a skin’s session.', { reason: 'NOT_A_SKIN' });
  const { folder, files, bytes } = stagedFiles(root, target.folder);
  const contract = await contractOf(target.app).catch(() => null);
  const review = folder === null || contract === null ? null : await reviewSkin(contract, folder, { profile: opts.catalog === true ? 'catalog' : 'private' });
  return {
    folder: target.folder,
    app: target.app,
    address: target.address,
    contract: target.contract,
    skin: folder?.skin ?? null,
    slots: Object.keys(contract?.slots ?? {}),
    rulesSlots: [...(contract?.rulesSlots ?? [])],
    files,
    bytes,
    mark: filesMark(files),
    pairs: folder === null || contract === null ? [] : skinPairs(folder.skin as SkinDoc, contract),
    local: folder === null ? null : await localPackage(folder, target.app, opts.sources),
    publicApi: opts.publicApi === undefined ? null : await opts.publicApi().catch(() => null),
    review: review === null ? null : { verdict: review.verdict, findings: review.findings.map((f) => ({ level: f.level, code: f.code, where: f.where, words: f.words })), languages: review.languages, incomplete: review.incomplete },
  };
}

/** The shop's own package's key and version, and the version packing it gives: past every one installed here. */
async function localPackage(folder: SkinFolder, app: string, sources: SkinSources | undefined): Promise<{ key: string; version: string; next: string }> {
  const manifest = (folder.manifest as Record<string, unknown> | undefined) ?? localSkinManifest(folder);
  const key = String(manifest['key']);
  const version = String(manifest['version']);
  const here = new Set(((await sources?.installed(app).catch(() => [])) ?? []).filter((one) => one.key === key).map((one) => one.version));
  let next = version;
  while (here.has(next)) next = nextPatch(next);
  return { key, version, next };
}

/** A packed skin, for "Download package", "Submit to the catalog" and "Use on this shop". */
export interface PackedSkinReply {
  fileName: string;
  key: string;
  version: string;
  /** `sha512-…`, what the upload route checks the bytes against. */
  integrity: string;
  /** The tarball, base64. */
  tarball: string;
}

/** The next patch version: `1.2.0` → `1.2.1`. */
const nextPatch = (version: string): string => {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  return m === null ? '1.0.0' : `${m[1] ?? '1'}.${m[2] ?? '0'}.${String(Number(m[3] ?? '0') + 1)}`;
};

/**
 * Pack a skin session's folder. `private`: the shop's own package, its manifest kept in the folder (made the first
 * time, a `local-` key); a version already on this server moves on a patch, so "Use on this shop" never replaces a
 * package in place. `catalog`: a submission, refused until the catalog's check has nothing that must be fixed.
 */
export async function packSkin(root: string, session: DesignerSession, kind: 'private' | 'catalog', contractOf: (appKey: string) => Promise<SkinContract | null>, sources: SkinSources | undefined): Promise<PackedSkinReply> {
  const target = session.skin;
  if (target === undefined) throw new ValidationFailedError('This is not a skin’s session.', { reason: 'NOT_A_SKIN' });
  const dir = join(root, SKINS_DIR, target.folder);
  let folder = readSkinFolder(dir);
  const contract = await contractOf(target.app).catch(() => null);
  if (contract === null) throw new ConflictError(`${target.app} serves no skin contract here now, so the skin can't be checked.`, 'CONFLICT', { reason: 'NO_SKIN_CONTRACT' });
  const review = await reviewSkin(contract, folder, { profile: kind });
  const must = review.findings.filter((finding) => finding.level === 'must-fix');
  if (must.length > 0) {
    throw new ConflictError(`${String(must.length)} must be fixed first: ${must[0]?.words ?? ''}`, 'CONFLICT', { reason: 'SKIN_MUST_FIX', count: must.length });
  }
  if (kind === 'private') {
    const manifest = (folder.manifest as Record<string, unknown> | undefined) ?? localSkinManifest(folder);
    const { next: version } = await localPackage(folder, target.app, sources);
    const next = { ...manifest, name: folder.name ?? manifest['name'], version };
    writeFileSync(join(dir, 'manifest.json'), `${JSON.stringify(next, null, 2)}\n`);
    folder = readSkinFolder(dir);
  }
  const packed = await packSkinFolder(folder, kind);
  return { fileName: packed.fileName, key: packed.key, version: packed.version, integrity: packed.integrity, tarball: Buffer.from(packed.tarball).toString('base64') };
}
