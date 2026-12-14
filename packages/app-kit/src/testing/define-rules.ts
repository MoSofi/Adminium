// SPDX-License-Identifier: MIT
/**
 * The three rules that keep one build's code out of another's bundle.
 *
 * A surface build, a demo build and a connected build differ only in a few
 * `VITE_*` flags, and each branch on a flag must fold to a literal so the
 * branch not taken leaves the bundle. Three rules make that hold, and none of
 * them shows up as a type error, a lint warning or a failing unit test:
 *
 * 1. No `Boolean(...)` around a flag. Vite substitutes the flag with a
 *    literal, but Rollup will not fold a call, so `Boolean(a && b)` leaves the
 *    branch live. `!!(a && b)` folds.
 * 2. Every flag the code reads is `define`d in the Vite config, even when it
 *    is unset. An unset flag otherwise compiles to a lookup on an object no
 *    minifier folds.
 * 3. Dot access only: `import.meta.env.VITE_X`. `define` matches on the
 *    expression's text, so brackets, a cast or an alias match nothing.
 *
 * In the module that holds the gating constants (`surface.ts`), no call of
 * any kind may wrap a flag, since every branch gates on what it exports.
 *
 * These are read from the source text; the app's build test proves the bytes.
 * The reader knows comments, strings, templates and regexes, not JSX text: an
 * apostrophe in a JSX line can hide the rest of that line from it.
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

import { walk } from './manifest.js';
import { lexSource, lineAt } from './source.js';
import type { Vitest } from './vitest.js';

/** The constants an app derives from the flags, which fold only while nothing wraps them. */
export const FLAG_CONSTANTS: readonly string[] = ['SURFACE_SIDE', 'HOSTED', 'CONNECTED', 'DEMO'];

/**
 * The flags a Vite config defines: the names in a `…FLAGS = [...]` list it
 * maps onto `import.meta.env.${name}`, and any `"import.meta.env.VITE_X"` key
 * written out. Pass every file the define block is built from (the config,
 * and a module it imports the list from).
 */
export function definedFlags(config: string | readonly string[]): Set<string> {
  const texts = (typeof config === 'string' ? [config] : config).map((text) => lexSource(text));
  const mapsTheList = texts.some((text) => /`import\.meta\.env\.\$\{/.test(text));
  const out = new Set<string>();
  for (const text of texts) {
    if (mapsTheList) {
      for (const [, list] of text.matchAll(/\b\w*FLAGS\s*(?::[^=]*)?=\s*\[([^\]]*)\]/g)) {
        for (const [, name] of (list ?? '').matchAll(/["'](VITE_\w+)["']/g)) out.add(name ?? '');
      }
    }
    for (const [, name] of text.matchAll(/["'`]import\.meta\.env\.(VITE_\w+)["'`]\s*:/g)) out.add(name ?? '');
  }
  return out;
}

/** One broken rule, where it is. */
export interface DefineFinding {
  file: string;
  line: number;
  rule: 'boolean' | 'call' | 'defined' | 'dot';
  text: string;
}

export interface DefineRulesInput {
  /** The text of the Vite config, or of every file its define block is built from. */
  config: string | readonly string[];
  /** The shipped sources, by their path. */
  sources: Readonly<Record<string, string>>;
  /** Names that hold a flag's value (default {@link FLAG_CONSTANTS}). */
  constants?: readonly string[];
  /**
   * The modules that hold the gating constants (default `surface.ts`), where
   * no call of any kind may wrap a flag: elsewhere a flag passed into a
   * function is ordinary code that gates nothing.
   */
  gating?: readonly string[];
}

/** Words followed by `(` that are no call. */
const NOT_CALLS = new Set(['if', 'while', 'for', 'switch', 'return', 'typeof', 'void', 'await', 'catch', 'function', 'in', 'of', 'new', 'delete', 'throw', 'case', 'yield']);

/** The argument of the call whose `(` is at `open`, or the rest of the text when it never closes. */
function argumentAt(code: string, open: number): string {
  let depth = 0;
  for (let j = open; j < code.length; j += 1) {
    if (code[j] === '(') depth += 1;
    else if (code[j] === ')') {
      depth -= 1;
      if (depth === 0) return code.slice(open + 1, j);
    }
  }
  return code.slice(open + 1);
}

/** Every place the sources break one of the three rules. */
export function defineRuleFindings(input: DefineRulesInput): DefineFinding[] {
  const defined = definedFlags(input.config);
  const constants = input.constants ?? FLAG_CONSTANTS;
  const findings: DefineFinding[] = [];
  for (const [file, source] of Object.entries(input.sources)) {
    const code = lexSource(source);
    const bare = lexSource(source, { strings: true });
    const snippet = (at: number, length: number) => code.slice(at, at + length).replace(/\s+/g, ' ').trim();
    const read = new Map<string, number>();
    let misread = false;

    for (const match of bare.matchAll(/\bimport\s*\.\s*meta\s*\.\s*env\b/g)) {
      const at = match.index;
      const rest = /^\s*\.\s*([A-Za-z_$][\w$]*)/.exec(bare.slice(at + match[0].length));
      if (rest === null) {
        misread = true;
        findings.push({ file, line: lineAt(source, at), rule: 'dot', text: snippet(at, match[0].length + 40) });
      } else if (rest[1]?.startsWith('VITE_') === true && !read.has(rest[1])) {
        read.set(rest[1], at);
      }
    }
    // `(import.meta as …).env`, `import.meta["env"]`: the env reached round the dot.
    for (const match of bare.matchAll(/\bimport\s*\.\s*meta\b(?!\s*\.\s*(?:env|url|glob|hot|resolve|dirname|filename|main)\b)/g)) {
      misread = true;
      findings.push({ file, line: lineAt(source, match.index), rule: 'dot', text: snippet(match.index, 50) });
    }
    // A flag read any other way is still a flag the build must define.
    if (misread) {
      for (const match of code.matchAll(/["'](VITE_\w+)["']|\.\s*(VITE_\w+)\b/g)) {
        const name = match[1] ?? match[2] ?? '';
        if (!read.has(name)) read.set(name, match.index);
      }
    }
    for (const [name, at] of read) {
      if (!defined.has(name)) findings.push({ file, line: lineAt(source, at), rule: 'defined', text: name });
    }

    const flag = new RegExp(
      `\\bimport\\s*\\.\\s*meta\\s*\\.\\s*env\\b|\\bVITE_\\w+|${constants.map((c) => `\\b${c}\\b`).join('|') || '(?!)'}`,
    );
    for (const match of bare.matchAll(/(?<![\w$.])Boolean\s*\(/g)) {
      const open = match.index + match[0].length - 1;
      if (flag.test(argumentAt(bare, open))) {
        findings.push({ file, line: lineAt(source, match.index), rule: 'boolean', text: snippet(match.index, 60) });
      }
    }
    if ((input.gating ?? ['surface.ts']).includes(file)) {
      for (const match of bare.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*\(/g)) {
        const name = match[1] ?? '';
        if (name === 'Boolean' || NOT_CALLS.has(name)) continue;
        const open = match.index + match[0].length - 1;
        if (flag.test(argumentAt(bare, open))) {
          findings.push({ file, line: lineAt(source, match.index), rule: 'call', text: snippet(match.index, 60) });
        }
      }
    }
  }
  return findings.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
}

/** A finding as a failure prints it. */
export const describeFinding = (f: DefineFinding): string =>
  `${f.file}:${String(f.line)} ${
    f.rule === 'boolean'
      ? 'Boolean(...) around a flag does not fold; write !!(...)'
      : f.rule === 'dot'
        ? 'import.meta.env read other than as import.meta.env.NAME; define matches nothing'
        : 'reads a flag the Vite config does not define'
  }: ${f.text}`;

export interface DefineRulesTestsOptions {
  /** The app's `{ describe, it, expect }` from `vitest`. */
  vitest: Vitest;
  /** The app's folder. */
  root: string;
  /** The files its define block is built from, below `root` (default `vite.config.ts`). */
  config?: readonly string[];
  /** The source folder below `root` (default `src`). */
  src?: string;
  /** Folders below `src` that never ship (default `testing`). */
  skip?: readonly string[];
  /** Names that hold a flag's value (default {@link FLAG_CONSTANTS}). */
  constants?: readonly string[];
}

/** The app's shipped sources, by their path below `src`: no tests, no declarations, no skipped folder. */
export function shippedSources(root: string, src = 'src', skip: readonly string[] = ['testing']): Record<string, string> {
  const dir = join(root, src);
  const out: Record<string, string> = {};
  for (const file of walk(dir)) {
    const rel = relative(dir, file).split(sep).join('/');
    if (!/\.(ts|tsx|js|jsx|mjs)$/.test(rel) || rel.endsWith('.d.ts') || rel.includes('.test.')) continue;
    if (skip.some((folder) => rel === folder || rel.startsWith(`${folder}/`))) continue;
    out[rel] = readFileSync(file, 'utf8');
  }
  return out;
}

/** The three rules over the app's config and shipped sources, registered in the calling file. */
export function defineRulesTests(options: DefineRulesTestsOptions): void {
  const { describe, it, expect } = options.vitest;
  const configFiles = (options.config ?? ['vite.config.ts']).map((file) => join(options.root, file));

  describe('every build-time flag folds', () => {
    const missing = configFiles.filter((file) => !existsSync(file));
    const config = missing.length > 0 ? [] : configFiles.map((file) => readFileSync(file, 'utf8'));
    const sources = shippedSources(options.root, options.src, options.skip);

    it('reads the config and the sources, so an empty result is never a pass', () => {
      expect(missing, 'a config file is missing').toEqual([]);
      expect(definedFlags(config).size, 'the Vite config defines no flag').toBeGreaterThan(0);
      expect(Object.keys(sources).length).toBeGreaterThan(0);
    });

    it('defines every flag it reads, reads each with dot access, and wraps none in a call that gates', () => {
      const findings = defineRuleFindings({
        config,
        sources,
        ...(options.constants === undefined ? {} : { constants: options.constants }),
      });
      const lines = findings.map(describeFinding);
      expect(lines, lines.join('\n')).toEqual([]);
    });
  });
}
