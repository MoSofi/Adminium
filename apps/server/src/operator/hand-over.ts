// SPDX-License-Identifier: MIT
/**
 * The hand-over: a trial started before anybody asked for it, given to its person while it runs.
 *
 * A first start takes ten seconds or more. An operator who wants a new trial to open at once starts
 * one ahead, with `ADMINIUM_TRIAL_HAND_OVER=on` and an address nobody knows, and tells it the rest on
 * the operator endpoint (`POST /api/v1/operator/hand-over`) when a person signs up:
 *
 *   the address, the preview's address, the end date, the Upgrade page, and what the person asked for
 *   (the Designer's start prompt or start template).
 *
 * Everything else in its environment (its database, its keys, its setup token, its mail address) can be
 * final from the start, since none of it depends on who the person is.
 *
 * ── ONE SOURCE ─────────────────────────────────────────────────────────────
 * The values are what the environment would have said, and they go where it goes:
 *
 *  - kept as those variables in `<ADMINIUM_DATA_DIR>/hand-over.json`, written before anything changes.
 *    A boot with `ADMINIUM_TRIAL_HAND_OVER=on` reads the file over its environment before the schema runs
 *    ({@link withHandOver}), so a crash or a restart comes back as the person's. Without the variable the
 *    file is not read: a container the operator made again has the final values in its own environment;
 *  - written into the parsed environment this process holds, which every "read it when asked" reader sees;
 *  - and into the objects made from it at boot (the hosts it answers on, the preview's address, the mail
 *    rules), which are changed in place: their readers hold the object, never a copy of its fields.
 *
 * Once only. The file is created, never written over, so of two calls at once one is refused.
 */
import { randomBytes } from 'node:crypto';
import { linkSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { MetaDb } from '@adminium/meta';

import { decodeStartPrompt, parseOperatorUrl, parseServerOrigin, parseStartTemplate, parseZonedTime, type Env } from '../config/env.js';
import { livePreviewOf, type LivePreview } from '../designer/live-preview.js';
import { moveTrialMail } from '../email/trial-relay.js';
import { AppError, ConflictError, ValidationFailedError } from '../errors.js';
import { holdOperatorOrigin } from '../security/public-origin.js';
import { operatorHostsOf, type OperatorHosts } from '../trial/operator-hosts.js';

/** The variable that says this trial waits for its person. */
export const HAND_OVER_VARIABLE = 'ADMINIUM_TRIAL_HAND_OVER';
/** Where the hand-over is kept, in the data directory. */
export const HAND_OVER_FILE = 'hand-over.json';

/** The variables a hand-over decides; the file holds these and nothing else. */
export const HAND_OVER_ENV = [
  'ADMINIUM_PUBLIC_ORIGIN',
  'ADMINIUM_PREVIEW_ORIGIN',
  'ADMINIUM_TRIAL_ENDS_AT',
  'ADMINIUM_TRIAL_UPGRADE_URL',
  'ADMINIUM_DESIGNER_START_PROMPT_B64',
  'ADMINIUM_DESIGNER_START_TEMPLATE',
] as const;
type HandOverVariable = (typeof HAND_OVER_ENV)[number];
type HandOverValues = Record<HandOverVariable, string | null>;

type RawEnv = Record<string, string | undefined>;

export interface HandOverInput {
  publicOrigin: string;
  previewOrigin?: string | null | undefined;
  endsAt: string;
  upgradeUrl?: string | null | undefined;
  /** The Designer's first request, as plain text. */
  startPrompt?: string | null | undefined;
  /** `template-<name>`, or with `@x.y.z`. */
  startTemplate?: string | null | undefined;
}

/** What the operator is told back. The prompt is the person's words: never repeated, never logged. */
export interface HandedOver {
  at: number;
  publicOrigin: string;
  previewOrigin: string | null;
  endsAt: string;
}

const isOn = (value: string | undefined): boolean => ['on', 'true', '1'].includes(value ?? '');

/** The kept values, or null when nothing was handed over yet. A file that is there and cannot be read stops the boot. */
function readHandOver(dataDir: string): HandOverValues | null {
  let text: string;
  try {
    text = readFileSync(join(dataDir, HAND_OVER_FILE), 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
  const kept = (JSON.parse(text) as { env?: Record<string, unknown> }).env;
  if (kept === undefined || typeof kept.ADMINIUM_PUBLIC_ORIGIN !== 'string') throw new Error(`${HAND_OVER_FILE} in the data directory does not hold a hand-over.`);
  return Object.fromEntries(HAND_OVER_ENV.map((name) => [name, typeof kept[name] === 'string' ? kept[name] : null])) as HandOverValues;
}

/**
 * `raw` with a kept hand-over laid over it, before the schema reads it: the same as if the operator had
 * started this container with those values. Only for a trial started to be handed over.
 */
export function withHandOver(raw: RawEnv): RawEnv {
  if (!isOn(raw[HAND_OVER_VARIABLE]) || raw.ADMINIUM_DATA_DIR === undefined) return raw;
  const kept = readHandOver(raw.ADMINIUM_DATA_DIR);
  if (kept === null) return raw;
  const out: RawEnv = { ...raw };
  for (const name of HAND_OVER_ENV) out[name] = kept[name] ?? undefined;
  // The other way to give the same prompt: the hand-over's answer stands for both.
  delete out.ADMINIUM_DESIGNER_START_PROMPT_FILE;
  return out;
}

const invalid = (path: string, message: string): ValidationFailedError => new ValidationFailedError('The hand-over is not valid.', { in: 'body', issues: [{ path, message, code: 'invalid' }] });

/** The input checked by the rules the boot holds the same variables to. */
function checked(input: HandOverInput, env: Env, now: number): { env: HandOverValues; origin: string; preview: string | null; endsAt: string } {
  const origin = parseServerOrigin(input.publicOrigin);
  if (origin === null) throw invalid('/publicOrigin', 'must be one https:// origin with no path (http:// only for this machine)');
  const givenPreview = input.previewOrigin ?? null;
  const preview = givenPreview === null ? null : parseServerOrigin(givenPreview);
  if (givenPreview !== null && preview === null) throw invalid('/previewOrigin', 'must be one https:// origin with no path (http:// only for this machine)');
  // The preview's rules (its own hook, its framing) are set up at boot, with an address or without one.
  if ((preview === null) !== (env.ADMINIUM_PREVIEW_ORIGIN === undefined)) {
    throw invalid('/previewOrigin', preview === null ? 'is required: this server was started with a preview address' : 'cannot be given: this server was started without a preview address');
  }
  if (preview !== null) {
    const host = new URL(preview).hostname;
    if (host === new URL(origin).hostname || (env.ADMINIUM_OPERATOR_DOMAINS ?? []).includes(host)) throw invalid('/previewOrigin', 'must be a host of its own, on a different site from the public address');
  }
  const end = parseZonedTime(input.endsAt);
  if (end === null || end <= now) throw invalid('/endsAt', 'must be a date and time to come, with its zone, e.g. 2026-12-01T00:00:00Z');
  const upgrade = input.upgradeUrl ?? null;
  const upgradeUrl = upgrade === null ? null : parseOperatorUrl(upgrade, { plainHttp: 'loopback' });
  if (upgrade !== null && upgradeUrl === null) throw invalid('/upgradeUrl', 'must be one https:// address with no name, password or fragment');
  const prompt = (input.startPrompt ?? '').trim() === '' ? null : Buffer.from(input.startPrompt!, 'utf8').toString('base64');
  if (prompt !== null) {
    const text = decodeStartPrompt(prompt);
    if (typeof text !== 'string') throw invalid('/startPrompt', text.problem);
  }
  const template = input.startTemplate ?? null;
  if (template !== null && parseStartTemplate(template) === null) throw invalid('/startTemplate', 'must be a catalog template’s key, template-<name>, optionally with @x.y.z');
  const endsAt = new Date(end).toISOString();
  return {
    origin,
    preview,
    endsAt,
    env: {
      ADMINIUM_PUBLIC_ORIGIN: origin,
      ADMINIUM_PREVIEW_ORIGIN: preview,
      ADMINIUM_TRIAL_ENDS_AT: endsAt,
      ADMINIUM_TRIAL_UPGRADE_URL: upgradeUrl,
      ADMINIUM_DESIGNER_START_PROMPT_B64: prompt,
      ADMINIUM_DESIGNER_START_TEMPLATE: template,
    },
  };
}

/** The file, whole or not at all, and never over one that is there: written aside, then linked to its name. */
function keep(dataDir: string, values: HandOverValues, at: number): boolean {
  const target = join(dataDir, HAND_OVER_FILE);
  const aside = `${target}.${randomBytes(6).toString('hex')}`;
  writeFileSync(aside, `${JSON.stringify({ v: 1, at, env: values })}\n`, { mode: 0o600, flag: 'wx', flush: true });
  try {
    linkSync(aside, target);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') return false;
    throw error;
  } finally {
    rmSync(aside, { force: true });
  }
}

export interface HandOverDeps {
  /** The environment this server runs on: changed in place, so whoever reads it when asked reads the new values. */
  env: Env;
  meta: MetaDb;
  /** The hosts it answers on and the preview's address (`app.ts`): changed in place. */
  hosts: OperatorHosts | null;
  preview: LivePreview | null;
  now?: (() => number) | undefined;
}

export type HandOver = (input: HandOverInput) => Promise<HandedOver>;

/** The hand-over of this server, or null when it was not started to be handed over. */
export function createHandOver(deps: HandOverDeps): HandOver | null {
  const { env, meta, hosts, preview } = deps;
  if (!env.ADMINIUM_TRIAL_HAND_OVER || !env.ADMINIUM_TRIAL_MODE || hosts === null) return null;
  const now = deps.now ?? Date.now;
  const done = (): AppError => new ConflictError('This server was already handed over.', 'CONFLICT', { reason: 'HANDED_OVER' });
  return async (input) => {
    if (readHandOver(env.ADMINIUM_DATA_DIR) !== null) throw done();
    const at = now();
    const values = checked(input, env, at);
    if (!keep(env.ADMINIUM_DATA_DIR, values.env, at)) throw done();
    const next: Env = {
      ...env,
      ADMINIUM_PUBLIC_ORIGIN: values.origin,
      ADMINIUM_PREVIEW_ORIGIN: values.preview ?? undefined,
      ADMINIUM_TRIAL_ENDS_AT: values.endsAt,
      ADMINIUM_TRIAL_UPGRADE_URL: values.env.ADMINIUM_TRIAL_UPGRADE_URL ?? undefined,
      ADMINIUM_DESIGNER_START_PROMPT_B64: input.startPrompt == null || values.env.ADMINIUM_DESIGNER_START_PROMPT_B64 === null ? undefined : (decodeStartPrompt(values.env.ADMINIUM_DESIGNER_START_PROMPT_B64) as string),
      ADMINIUM_DESIGNER_START_PROMPT_FILE: undefined,
      ADMINIUM_DESIGNER_START_TEMPLATE: values.env.ADMINIUM_DESIGNER_START_TEMPLATE === null ? undefined : (parseStartTemplate(values.env.ADMINIUM_DESIGNER_START_TEMPLATE) ?? undefined),
    };
    const nextHosts = operatorHostsOf(next)!;
    try {
      // Where links in email point: the one thing kept in the meta store, and the only step that can still fail.
      await holdOperatorOrigin(meta, nextHosts.origin);
    } catch (error) {
      rmSync(join(env.ADMINIUM_DATA_DIR, HAND_OVER_FILE), { force: true });
      throw error;
    }
    // From here nothing waits, so no request sees half of it.
    Object.assign(env, next);
    Object.assign(hosts, nextHosts);
    if (preview !== null) Object.assign(preview, livePreviewOf(env, hosts));
    moveTrialMail({ origin: values.origin, endsAt: Date.parse(values.endsAt) });
    return { at, publicOrigin: values.origin, previewOrigin: values.preview, endsAt: values.endsAt };
  };
}
