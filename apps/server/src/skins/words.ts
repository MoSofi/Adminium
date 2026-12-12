// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A SKIN'S WORDS AS PEOPLE CHANGED THEM.
 *
 * A skin carries its own words in its data file (`words: { <language>: { key:
 * text } }`), and that file is served pinned, under an integrity hash the
 * config names. A skin somebody changed a word of is therefore served a second
 * data file beside the first: the original with the changes laid over its
 * words, under its own name (`skin.<version>.json`), and the config names that
 * file and its hash in place of the original's.
 *
 * Changes are held to the kit's own limits: only keys the skin has in its own
 * language, plain text no longer than the kit allows, at most the kit's number
 * of languages (the skin's own first, then this server's languages that have
 * changes, in the server's order). A language the server has switched off is
 * not carried. The merged
 * file is checked with the kit's own check, against the contract the original
 * was checked against; when it fails, the original is served, unchanged.
 */
import { createHash } from 'node:crypto';

import { LIMITS, validateSkin, type SkinContract } from '@adminium/skin-kit';
import { EVERY_INSTALL, readI18nVersion, readScopeVersion, translationsRepo, type MetaDb } from '@adminium/meta';

import { bcp47 } from '../i18n/bcp47.js';
import { instanceLanguages, packageLanguages } from '../i18n/instance-languages.js';
import type { SkinFiles, SkinVerdict } from './state.js';

/** The part of a skin's words people change: a skin is what a shop's customers see. */
export const SKIN_WORDS_PART = 'customer';

/** The translation scope a skin's words are kept under. */
export function skinScope(key: string): string {
  return `skin:${key}`;
}

/** A word key a skin may hold, and text it may say: the kit's own rules (`validate.ts`). */
const WORD_KEY_RE = /^[a-zA-Z][a-zA-Z0-9]{0,31}$/;
// eslint-disable-next-line no-control-regex -- finding control characters is the point
const CONTROL_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f‪-‮⁦-⁩]/;

/** Why a skin's word may not be saved as written; null when it may. Asked when a word is saved. */
export function skinWordProblem(key: string, value: string): string | null {
  if (!WORD_KEY_RE.test(key)) return `"${key}" is not a word a skin holds: a skin's word keys are letters and digits, up to 32.`;
  if (value.length > LIMITS.text) return `A skin's word is at most ${String(LIMITS.text)} characters.`;
  if (CONTROL_RE.test(value)) return "A skin's word is plain text: no control characters.";
  return null;
}

export interface EditedSkinData {
  /** Its name under the skin's pinned folder. */
  path: string;
  bytes: Buffer;
  /** sha256, hex. */
  sha256: string;
  /** This server's languages with changes that did not fit under the kit's limit. */
  leftOut: string[];
}

const merged = new Map<string, EditedSkinData | null>();

/** The tag the skin already keeps a language under (`de` or `de-DE`), else the full tag. */
function tagIn(words: Record<string, unknown>, tag: string): string {
  if (words[tag] !== undefined) return tag;
  const language = tag.split('-')[0] ?? tag;
  return words[language] !== undefined ? language : tag;
}

/**
 * The skin's data file with the words people changed for this install laid
 * over its own, or null when nobody changed any, the package's data cannot be
 * read, or the merged file fails the kit's check (the original is then served).
 */
export async function editedSkinData(
  meta: MetaDb,
  files: SkinFiles,
  pkg: { key: string; version: string },
  verdict: SkinVerdict,
  contract: SkinContract,
  install: string,
): Promise<EditedSkinData | null> {
  const scope = skinScope(pkg.key);
  const version = await readScopeVersion(meta.db, scope);
  if (version === 0) return null;
  // The server's languages are part of the answer: switching one on or off moves the i18n version.
  const memo = `${pkg.key}@${verdict.pin}|${install}|${String(version)}|${String(await readI18nVersion(meta.db))}|${verdict.speaks ?? ''}`;
  if (merged.has(memo)) return merged.get(memo) ?? null;
  const result = await merge(meta, files, pkg, verdict, contract, install, scope, version);
  if (merged.size > 200) merged.clear();
  merged.set(memo, result);
  return result;
}

async function merge(
  meta: MetaDb,
  files: SkinFiles,
  pkg: { key: string; version: string },
  verdict: SkinVerdict,
  contract: SkinContract,
  install: string,
  scope: string,
  version: number,
): Promise<EditedSkinData | null> {
  let skin: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse((await files.readFile(pkg.key, pkg.version, verdict.data)).toString('utf8'));
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    skin = parsed as Record<string, unknown>;
  } catch {
    return null;
  }
  const own = skin['words'];
  const lang = skin['defaultLanguage'];
  if (own === null || typeof own !== 'object' || Array.isArray(own) || typeof lang !== 'string') return null;
  const words = Object.fromEntries(Object.entries(own as Record<string, Record<string, string>>).map(([tag, entries]) => [tag, { ...entries }]));
  const keys = new Set(Object.keys(words[lang] ?? {}));

  // The changes, every install's under this install's own, by language; only words a person wrote or approved.
  const repo = translationsRepo(meta);
  const installs = install === EVERY_INSTALL ? [EVERY_INSTALL] : [EVERY_INSTALL, install];
  const byTag = new Map<string, Map<string, string>>();
  for (const one of installs) {
    for (const locale of (await repo.countsByLocale({ scope, install: one })).keys()) {
      for (const row of await repo.listBundle(locale, SKIN_WORDS_PART, { scope, install: one })) {
        if (row.origin === 'ai' && row.approvedAt === null) continue;
        if (!keys.has(row.key) || skinWordProblem(row.key, row.value) !== null) continue;
        const tag = tagIn(words, bcp47(locale));
        let held = byTag.get(tag);
        if (held === undefined) {
          held = new Map();
          byTag.set(tag, held);
        }
        held.set(row.key, row.value);
      }
    }
  }
  if (byTag.size === 0) return null;

  // The skin's own languages first, then this server's that have changes, in its order, up to the kit's limit.
  const server = (await instanceLanguages(meta)).languages.map((language) => tagIn(words, language.tag));
  const { carried, leftOut } = packageLanguages(Object.keys(words), server, (tag) => byTag.has(tag), LIMITS.languages);
  const taken = new Set(carried);
  for (const [tag, changes] of byTag) {
    if (!taken.has(tag)) continue;
    words[tag] = { ...(words[tag] ?? {}), ...Object.fromEntries(changes) };
  }
  const next = { ...skin, words };
  if (!validateSkin(next, contract, { files: Object.keys(verdict.files).filter((path) => path !== verdict.data) }).ok) return null;
  const bytes = Buffer.from(JSON.stringify(next), 'utf8');
  return { path: `skin.${String(version)}.json`, bytes, sha256: createHash('sha256').update(bytes).digest('hex'), leftOut };
}

/** Forget the merged files (tests). */
export function forgetEditedSkins(): void {
  merged.clear();
}
