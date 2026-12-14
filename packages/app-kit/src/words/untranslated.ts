// SPDX-License-Identifier: MIT
/**
 * The deferred-translation ledger: every key authored `en("…")`, counted.
 *
 * `en(…)` makes a key optional in the other seven languages, which is the point:
 * the debt is absent rather than English-identical, so nothing downstream takes
 * it for finished work. But an optional key is also invisible, so the app
 * commits `src/i18n/untranslated.json` (the sorted keys and their count) and
 * `adminium-app untranslated --check` fails a build that defers a word without
 * recording it.
 *
 * Every marker must be the value of a key. A marker anywhere else (passed through
 * a helper, nested in an array) could not be named in the ledger, so the scan
 * refuses it and names the file.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

export const DEFAULT_ROOT = 'src/i18n';
export const DEFAULT_OUT = 'src/i18n/untranslated.json';

export interface UntranslatedLedger {
  count: number;
  keys: string[];
}

/**
 * A marker call, anywhere. Not `\ben\(`: `\b` fires between the accented `š` and
 * the `e` of the Czech "ohlášen(a)", which is why the opening quote is required.
 * The lookbehind covers every position a marker is authored in (`[en("…")]`
 * included), and `.` is excluded so an unrelated `catalogue.en("…")` is not ours.
 */
const CALL_SITE = /(?<![\p{L}\p{N}_$.])en\("/gu;

/**
 * The same call, attributed to the key it is the value of. Matched against the
 * masked text, so the key itself is read back out of the original at the same
 * offset.
 */
const KEYED_CALL = /(?:^|[{,])\s*(?:"([^"\n]*)"|'([^'\n]*)'|([A-Za-z_$][\w$]*))\s*:\s*en\("/gm;

function keyAt(original: string, match: RegExpMatchArray): string | null {
  const start = match.index ?? 0;
  const raw = original.slice(start, start + match[0].length);
  const name = /(?:"([^"\n]+)"|'([^'\n]+)'|([A-Za-z_$][\w$]*))\s*:\s*en\("$/.exec(raw);
  return name === null ? null : (name[1] ?? name[2] ?? name[3] ?? null);
}

/** Shipped string modules only: the marker's own module and tests are not shipped strings. */
function sourceFiles(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir).sort()) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      found.push(...sourceFiles(path));
      continue;
    }
    if (!/\.tsx?$/.test(entry)) continue;
    if (entry === 'untranslated.ts') continue;
    if (/\.test\.tsx?$/.test(entry)) continue;
    found.push(path);
  }
  return found;
}

/**
 * Blanks comment bodies and string contents, keeping every offset and every
 * delimiter, so the patterns only ever see code. A comment that documents the
 * marker, or a string that happens to hold `en("`, is not debt. A character-wise
 * pass, since a pattern knows nothing about strings and two literals holding
 * comment tokens could swallow the code between them.
 */
export function maskNonCode(text: string): string {
  const out: string[] = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i] as string;
    const next = text[i + 1];
    if (ch === '/' && next === '/') {
      while (i < text.length && text[i] !== '\n') {
        out.push(' ');
        i += 1;
      }
      continue;
    }
    if (ch === '/' && next === '*') {
      out.push(' ', ' ');
      i += 2;
      while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) {
        out.push(text[i] === '\n' ? '\n' : ' ');
        i += 1;
      }
      out.push(' ', ' ');
      i += 2;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      // The delimiters stay: `en("` is recognised by its opening quote.
      out.push(ch);
      i += 1;
      while (i < text.length && text[i] !== ch) {
        if (text[i] === '\\') {
          out.push(' ', ' ');
          i += 2;
          continue;
        }
        out.push(text[i] === '\n' ? '\n' : ' ');
        i += 1;
      }
      if (i < text.length) {
        out.push(ch);
        i += 1;
      }
      continue;
    }
    out.push(ch);
    i += 1;
  }
  return out.join('');
}

/** The keys found under `root`, and any marker that could not be attributed to one. */
export function scan(root: string): { keys: string[]; unattributed: string[] } {
  const keys: string[] = [];
  const unattributed: string[] = [];
  for (const file of sourceFiles(root)) {
    const original = readFileSync(file, 'utf8');
    const text = maskNonCode(original);
    const calls = [...text.matchAll(CALL_SITE)].length;
    const keyed = [...text.matchAll(KEYED_CALL)].map((m) => keyAt(original, m)).filter((name): name is string => name !== null);
    keys.push(...keyed);
    if (keyed.length !== calls) {
      unattributed.push(`${file}: ${String(calls)} marker(s), ${String(keyed.length)} attributable to a key`);
    }
  }
  return { keys: [...new Set(keys)].sort(), unattributed };
}

/** The ledger, or a thrown explanation of why one cannot be written. */
export function ledger(root: string, out = DEFAULT_OUT): UntranslatedLedger {
  const { keys, unattributed } = scan(root);
  if (unattributed.length > 0) {
    throw new Error(`every deferred string must be the value of a key, so it can be named in ${out}:\n  ${unattributed.join('\n  ')}`);
  }
  return { count: keys.length, keys };
}

export const serialize = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;
