// SPDX-License-Identifier: MIT
/**
 * The review ledger, one file per language: `translations/status/<tag>.json`.
 *
 * Each language has its own status file, which is also where `adminium words
 * accept` records the status of each word it writes (under the word's part:
 * `{ "staff": { "<key>": { status, srcHash } } }`). An app's own ledger therefore
 * keeps to a name no part has. Apps kept one of two ledgers before the folder,
 * and the config's `status.mode` says which:
 *
 * `surfaces` (the default; `src/i18n/review-status.json`). Every translation is a
 * draft until a native speaker has read it: a note, what each surface of the
 * words is, and per language and surface whether it was read and by whom:
 *
 *   { "note": "…", "surfaces": { "screens": { "what": "…", "reviewed": false, "by": null }, … } }
 *
 * `copy` (`src/i18n/reviewed-copy.json`). A gate over change, not over
 * translation: one fingerprint per screen key over its words in every language,
 * so no word is added, changed or removed without a person reading it. In the
 * folder each language pins its own words, part by part, under `copy`:
 *
 *   { "note": "…", "copy": { "shared": { "<key>": "<fingerprint>" }, "customer": { … }, "staff": { … } } }
 *
 * The old ledger is carried over only for the words it was read for: a key whose
 * fingerprint no longer matches the old modules, or that it does not name, stops
 * the move, so the move never passes an unread word.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { DIR, jsonText, type ByTag, type Files, type ScreenPart, type Words } from './folder.js';

export const STATUS_DIR = `${DIR}/status`;

export interface SurfacesLedger {
  note?: unknown;
  surfaces: Record<string, string>;
  languages: Record<string, Record<string, { reviewed?: unknown; by?: string | null }>>;
}

export interface StatusConfig {
  /** `surfaces` (the default) or `copy`. */
  mode?: 'surfaces' | 'copy';
  /** The old ledger's path under the app. */
  from: string;
  /** New descriptions for the surfaces, by name (`surfaces` mode). */
  what?: Readonly<Record<string, string>>;
  /** The note each status file carries (`copy` mode). */
  note?: string;
}

/** `{ tag: { part: { key: fingerprint } } }`. */
export type Pins = Record<string, Partial<Record<ScreenPart, Record<string, string>>>>;

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/** The ledger as `{ path: text }` files, from the old one-file ledger. */
export function statusFiles(ledger: unknown, { what = {} }: { what?: Readonly<Record<string, string>> } = {}): Files {
  if (!isObject(ledger) || !isObject(ledger['languages']) || !isObject(ledger['surfaces'])) {
    throw new Error('The review ledger has no "surfaces" and "languages".');
  }
  const { note, surfaces: described, languages } = ledger as unknown as SurfacesLedger;
  const files: Files = {};
  for (const [tag, bySurface] of Object.entries(languages)) {
    const surfaces: Record<string, { what: string; reviewed: boolean; by: string | null }> = {};
    for (const [surface, description] of Object.entries(described)) {
      const entry = bySurface[surface];
      if (entry === undefined) throw new Error(`The review ledger says nothing of ${tag}'s ${surface}.`);
      surfaces[surface] = { what: what[surface] ?? description, reviewed: entry.reviewed === true, by: entry.by ?? null };
    }
    const extra = Object.keys(bySurface).filter((surface) => !(surface in described));
    if (extra.length > 0) throw new Error(`The review ledger's ${tag} names surfaces it does not describe: ${extra.join(', ')}.`);
    files[`${STATUS_DIR}/${tag}.json`] = jsonText({ ...(typeof note === 'string' ? { note } : {}), surfaces });
  }
  return files;
}

/** The fingerprint the copy ledger pins a word with: the first 12 hex digits of its SHA-256. */
export const fingerprint = (text: string): string => createHash('sha256').update(text, 'utf8').digest('hex').slice(0, 12);

/** The old copy ledger's fingerprint for one key: over its words in every language that has it (`{ tag: text }`). */
export const acrossLanguages = (byTag: Readonly<Record<string, unknown>>): string =>
  fingerprint(
    Object.entries(byTag)
      .map(([tag, text]) => `${tag}\x00${String(text)}`)
      .sort()
      .join('\x01'),
  );

/** The screens' parts, in the order a copy entry lists them. */
const COPY_PARTS: readonly ScreenPart[] = ['shared', 'customer', 'staff'];

/** Each language's pins, from the folder's screen words, every key in its part's order. */
export function pinned(words: Words): Pins {
  const out: Pins = {};
  for (const part of COPY_PARTS) {
    for (const [tag, own] of Object.entries(words[part] ?? {})) {
      const into: Record<string, string> = {};
      (out[tag] ??= {})[part] = into;
      for (const [key, text] of Object.entries(own)) into[key] = fingerprint(text);
    }
  }
  return out;
}

/** A status file's text with its `copy` set (and `note` when given), whatever else it keeps left as it is. */
export function withCopy(text: string | null | undefined, copy: unknown, note?: string): string {
  const held = text === null || text === undefined ? {} : (JSON.parse(text) as Record<string, unknown>);
  const noted = note === undefined ? {} : { note };
  return jsonText({ ...noted, ...held, ...noted, copy });
}

/**
 * The status files from the old copy ledger (`{ key: fingerprint }`). `old` is the
 * old modules' words as they read (before any plural forms were added), which the
 * ledger must match key for key; `words` is the folder's screen words, which are
 * pinned.
 */
export function copyFiles(ledger: unknown, { old, words, note }: { old: ByTag | null | undefined; words: Words; note?: string | undefined }): Files {
  if (!isObject(ledger)) throw new Error('The copy ledger is not a map of keys to fingerprints.');
  if (old === null || old === undefined) {
    throw new Error('The copy ledger is still there and the old modules are not: it can only be checked against the words it was read for.');
  }
  const byKey: Record<string, Record<string, string>> = {};
  for (const [tag, own] of Object.entries(old)) for (const [key, text] of Object.entries(own)) (byKey[key] ??= {})[tag] = text;
  const problems: string[] = [];
  for (const [key, byTag] of Object.entries(byKey)) {
    if (ledger[key] === undefined) problems.push(`"${key}" was never read (the copy ledger does not name it).`);
    else if (ledger[key] !== acrossLanguages(byTag)) problems.push(`"${key}" changed after it was read (its fingerprint is not the copy ledger's).`);
  }
  for (const key of Object.keys(ledger)) if (byKey[key] === undefined) problems.push(`"${key}" is in the copy ledger and in no area.`);
  if (problems.length > 0) {
    throw new Error(`The copy ledger does not match the old modules, so it cannot be carried over:\n  ${problems.join('\n  ')}`);
  }
  const files: Files = {};
  for (const [tag, copy] of Object.entries(pinned(words))) files[`${STATUS_DIR}/${tag}.json`] = withCopy(null, copy, note);
  return files;
}

/**
 * The status files for the app's old ledger, or null when there is none: the
 * folder has them already, or the app kept no ledger (no `status` in its config).
 * A `copy` ledger needs the old modules' words and the folder's.
 */
export function read(
  appDir: string,
  config: StatusConfig | null | undefined,
  { old = null, words = {} }: { old?: ByTag | null; words?: Words } = {},
): Files | null {
  if (config === undefined || config === null) return null;
  const { mode = 'surfaces', from, what, note } = config;
  const file = join(appDir, from);
  if (!existsSync(file)) return null;
  const ledger: unknown = JSON.parse(readFileSync(file, 'utf8'));
  if (mode === 'copy') return copyFiles(ledger, { old, words, note });
  if (mode !== 'surfaces') throw new Error(`The review ledger's mode is "surfaces" or "copy", not "${String(mode)}".`);
  return statusFiles(ledger, what === undefined ? {} : { what });
}
