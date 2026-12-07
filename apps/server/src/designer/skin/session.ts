// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A SKIN session's start and its turn's ends.
 *
 * A skin session (`kind: 'skin'`) makes a skin for one install of a
 * marketplace app this server runs (Q11 A): the app's served customer build
 * must speak a skin contract. Its files are `skins/<folder>/` of the project;
 * the app's folder, hooks and actions are never touched, and none of the app
 * session's checks, builds, sights or cards run for it. At the end of a turn
 * the engine's verdict is the kit's review: nothing is built or applied.
 */
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

import type { SkinContract } from '@adminium/skin-kit';
import { reviewSkin } from '@adminium/skin-kit/testing';

import { ConflictError, ValidationFailedError } from '../../errors.js';
import { writeBlankSkin } from '../../project/skins/blank-skin.js';
import { readSkinFolder } from '../../project/skins/skin-folder.js';
import type { PipelineResult, RunnerDeps } from '../runner.js';
import type { DesignerSession, SkinSessionTarget } from '../session-store.js';
import type { TurnHandle } from '../tool-types.js';
import { SKIN_FOLDER_KEY, SKINS_DIR } from './jail.js';
import { findingsInWords } from './tools.js';

/** What a person asks for when they start a skin. */
export interface SkinStart {
  /** The marketplace app the skin is for. */
  app: string;
  /** What the skin is called. */
  name: string;
  /** The install whose shop the preview wears it on; null or absent on a server with one. */
  address?: string | null | undefined;
}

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
export async function startSkin(root: string, start: SkinStart, contractOf: (appKey: string) => Promise<SkinContract | null>, by: { label: string }): Promise<SkinSessionTarget> {
  const name = start.name.trim().replace(/\s+/g, ' ');
  if (name === '' || name.length > 60) throw new ValidationFailedError('A skin’s name is 1 to 60 characters.', { reason: 'NAME' });
  const contract = await contractOf(start.app).catch(() => null);
  if (contract === null) {
    throw new ConflictError(`${start.app} takes no skin here: its customer side is not served on this server, or speaks no skin contract.`, 'CONFLICT', { reason: 'NO_SKIN_CONTRACT', app: start.app });
  }
  const folder = skinFolderFor(root, name);
  const dir = join(root, SKINS_DIR, folder);
  mkdirSync(dir, { recursive: true });
  writeBlankSkin(dir, contract, { name, author: by.label.slice(0, 80) || 'A shop' });
  return { folder, app: start.app, contract: contract.contract, address: start.address ?? null, from: { kind: 'blank' } };
}

/** The engine's last word on a skin session's turn: the kit's review of the folder. Nothing is built or applied. */
export async function skinPipeline(root: string, session: DesignerSession, handle: TurnHandle, contractOf: (appKey: string) => Promise<SkinContract | null>): Promise<PipelineResult> {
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
  const ok = review.verdict === 'pass';
  handle.events.emit(handle.turn, { kind: 'check', ok, findings });
  return { ok, version: null, ...(ok ? {} : { warnings: [findingsInWords(review.findings.filter((finding) => finding.level === 'must-fix'))] }) };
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
