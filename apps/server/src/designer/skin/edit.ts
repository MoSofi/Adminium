// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A skin's `skin.json`, changed one piece at a time.
 *
 * Each change is made in memory, then the whole skin is checked by the kit
 * (`validateSkin`) against the app's contract, with the folder's files as the
 * package declares them. What the change broke is said by path; a slot that
 * would not draw is never written (a skin with one broken slot is worn by
 * nobody), while a palette that misses a contrast pair is written and said,
 * since a palette is set in steps.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { aaPairs, appAaPairs, COLOR_TOKENS, deriveTheme, resolveTokens, SKIN_TOKENS, tokenValueProblem, untilItReads, validateSkin, type SkinContract, type SkinProblem, type ThemeTokens } from '@adminium/skin-kit';

import { SKINS_DIR } from './jail.js';

export type SkinDoc = Record<string, unknown> & {
  tokens?: { light?: Record<string, string>; dark?: Record<string, string> };
  slots?: Record<string, unknown>;
  styles?: Record<string, string>;
  words?: Record<string, Record<string, string>>;
  faces?: { family: string; file: string; weight?: string; style?: 'normal' | 'italic' }[];
  defaultLanguage?: string;
};

/** Every file of the skin's folder but `skin.json` and `manifest.json`, by its path in the package. */
export function folderAssets(root: string, folder: string): string[] {
  const base = join(root, SKINS_DIR, folder);
  const out: string[] = [];
  const walk = (dir: string, prefix: string): void => {
    for (const name of readdirSync(dir)) {
      if (name.startsWith('.')) continue;
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path, `${prefix}${name}/`);
      else if (!(prefix === '' && (name === 'skin.json' || name === 'manifest.json'))) out.push(`${prefix}${name}`);
    }
  };
  walk(base, '');
  return out.sort();
}

export function readSkinDoc(root: string, folder: string): SkinDoc {
  return JSON.parse(readFileSync(join(root, SKINS_DIR, folder, 'skin.json'), 'utf8')) as SkinDoc;
}

/** The kit's problems with a skin, the folder's files as its declared assets (plus any the change is about to add). */
export function problemsOf(doc: SkinDoc, contract: SkinContract, files: readonly string[]): SkinProblem[] {
  return validateSkin(doc, contract, { files }).problems;
}

/** Problems under one part of `skin.json` (`tokens`, a slot id, `words`…). */
export function problemsUnder(problems: readonly SkinProblem[], ...parts: string[]): SkinProblem[] {
  const prefixes = parts.map((part) => `skin.json › ${part}`);
  return problems.filter((problem) => prefixes.some((prefix) => problem.path === prefix || problem.path.startsWith(`${prefix} `)));
}

export const problemLines = (problems: readonly SkinProblem[], max = 20): string =>
  [...problems.slice(0, max).map((problem) => `- ${problem.path}: ${problem.message}`), ...(problems.length > max ? [`- … and ${String(problems.length - max)} more.`] : [])].join('\n');

/** A token patch's malformed entries: a token no skin sets, or a value of the wrong kind. */
export function tokenPatchProblems(patch: Record<string, unknown>, theme: 'light' | 'dark', declared: ReadonlySet<string> = new Set()): string[] {
  const out: string[] = [];
  for (const [token, value] of Object.entries(patch)) {
    if (!(SKIN_TOKENS as readonly string[]).includes(token)) out.push(`${theme} ${token}: not a token a skin sets`);
    else if (typeof value !== 'string') out.push(`${theme} ${token}: a value is text`);
    else {
      const problem = tokenValueProblem(token, value, declared);
      if (problem !== null) out.push(`${theme} ${token}: ${problem}`);
    }
  }
  return out;
}

/** A slot's CSS file in the package: `home.hero` → `css/home-hero.css`. */
export const cssFileOf = (slot: string): string => `css/${slot.replace(/\./g, '-')}.css`;

/**
 * What the server refuses in a slot's CSS before the browser's filter reads it: what never passes the filter, said
 * at once so the model does not wait for the preview to learn it.
 */
export function cssRefusals(css: string): string[] {
  const out: string[] = [];
  const checks: [RegExp, string][] = [
    [/url\s*\(/i, 'url() (no pictures or files from CSS)'],
    [/@import/i, '@import'],
    [/@font-face/i, '@font-face (faces come in through use_font)'],
    [/position\s*:\s*(fixed|sticky)/i, 'position fixed or sticky'],
    [/(^|[;{\s])--[a-z0-9-]+\s*:/i, 'a custom property of its own (use the skin’s tokens)'],
    [/expression\s*\(|javascript:|behavior\s*:/i, 'script'],
    [/#[0-9a-f]{3,8}\b|\b(rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch)\s*\(/i, 'a literal colour (use var(--…) and color-mix() of tokens)'],
  ];
  for (const [re, what] of checks) if (re.test(css)) out.push(what);
  return out;
}

/** The default language's word keys, and which each other language lacks. */
export function wordGaps(doc: SkinDoc): { language: string; missing: string[] }[] {
  const words = doc.words ?? {};
  const base = Object.keys(words[doc.defaultLanguage ?? 'en'] ?? {});
  return Object.entries(words)
    .filter(([language]) => language !== (doc.defaultLanguage ?? 'en'))
    .map(([language, entries]) => ({ language, missing: base.filter((key) => typeof entries[key] !== 'string' || entries[key] === '') }))
    .filter((gap) => gap.missing.length > 0);
}

/** A colour pair the skin is drawn in, measured; with the value that would make it read when it doesn't. */
export interface SkinPair {
  theme: 'light' | 'dark';
  fg: string;
  on: string;
  ratio: number;
  need: number;
  /** The token to change and its nearest value that reads (moved toward black or white), when it misses. */
  fix: { token: string; value: string } | null;
}

const HEX = /^#[0-9a-f]{6}$/;

/** Every pair the kit and the app's contract measure the skin's colours in (`aaPairs`, `appAaPairs`). */
export function skinPairs(doc: SkinDoc, contract: SkinContract): SkinPair[] {
  const resolved = resolveTokens({ light: (doc.tokens?.light ?? {}) as ThemeTokens, dark: (doc.tokens?.dark ?? {}) as ThemeTokens });
  const measured = [...aaPairs(resolved), ...appAaPairs(resolved, contract.aaPairs ?? [], contract.derived ?? {})];
  return measured.map((pair) => {
    const theme = resolved[pair.theme];
    const all: Record<string, string> = { ...theme, ...deriveTheme(theme, contract.derived ?? {}, pair.theme) };
    // The focus ring is drawn in the accent: the accent is what moves.
    const token = pair.fg === '--focus-ring' ? '--accent' : pair.fg;
    const value = theme[token];
    const ground = all[pair.on];
    const movable = pair.ratio < pair.need && (COLOR_TOKENS as readonly string[]).includes(token) && value !== undefined && ground !== undefined && HEX.test(value) && HEX.test(ground);
    return { theme: pair.theme, fg: pair.fg, on: pair.on, ratio: Math.round(pair.ratio * 100) / 100, need: pair.need, fix: movable ? { token, value: untilItReads(value, ground, pair.need) } : null };
  });
}

/**
 * Change some of a skin's tokens (`light` and `dark` each a token → value patch): nothing is written while any value
 * is malformed (`refused`, each said); otherwise the whole skin is written (by `write`, through the skin's jail) and
 * what the tokens still miss is `left`.
 */
export function patchSkinTokens(root: string, folder: string, contract: SkinContract, patches: { light: Record<string, unknown>; dark: Record<string, unknown> }, write: (skinJson: string) => void): { refused: string[] } | { left: SkinProblem[]; changed: number } {
  const doc = readSkinDoc(root, folder);
  const declared = new Set((doc.faces ?? []).map((face) => face.family));
  const refused = [...tokenPatchProblems(patches.light, 'light', declared), ...tokenPatchProblems(patches.dark, 'dark', declared)];
  const changed = Object.keys(patches.light).length + Object.keys(patches.dark).length;
  if (refused.length > 0 || changed === 0) return { refused };
  const tokens = { light: { ...(doc.tokens?.light ?? {}), ...(patches.light as Record<string, string>) }, dark: { ...(doc.tokens?.dark ?? {}), ...(patches.dark as Record<string, string>) } };
  const next: SkinDoc = { ...doc, tokens };
  write(`${JSON.stringify(next, null, 2)}\n`);
  return { left: problemsUnder(problemsOf(next, contract, folderAssets(root, folder)), 'tokens'), changed };
}
