// SPDX-License-Identifier: MIT
/**
 * Which part a screen word goes to: where it is shown.
 *
 * Adminium serves a customer side the words people changed in the `customer` and
 * `shared` parts, and a staff side `staff` and `shared`. So the part says which
 * side reads an edit: a word in `customer` that a staff screen shows too would
 * keep its old text there. This files each key by the source files that name it:
 *
 *   - named only by customer files            → `customer`
 *   - named only by staff files               → `staff`
 *   - named by both, or by a file of neither  → `shared`
 *   - named by no file                        → `shared` (both sides read it)
 *
 * A file names a key when it holds the key as a string (`"cart.title"`), or a
 * template or a joined string that starts it (`` `track.step.${step}` ``,
 * `"kitchen.col." + column`): every key under that start is named there. Which
 * files are a side's is the app's to say (`sides`): a path or a folder under the
 * app. Tests and the folders named in `skip` name nothing.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

import type { ScreenPart } from './folder.js';

const SOURCE = /\.(?:ts|tsx|js|jsx|mjs)$/;
const TEST = /\.(?:test|spec)\.[cm]?[jt]sx?$/;

export interface ScanOptions {
  /** The folder scanned, under the app. `src` when not given. */
  root?: string;
  /** Paths or folders under the app that name nothing. */
  skip?: readonly string[];
}

export interface Sides {
  customer?: readonly string[];
  staff?: readonly string[];
}

export type Side = 'customer' | 'staff' | 'both';

export interface SourceText {
  path: string;
  text: string;
}

export interface PartsOf {
  part: Record<string, ScreenPart>;
  named: Record<string, Set<Side>>;
}

/** Every source file under `root` (app-relative, `/`-separated), tests and skipped folders left out. */
export function sourceFiles(appDir: string, { root = 'src', skip = [] }: ScanOptions = {}): string[] {
  const out: string[] = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir).sort()) {
      const path = join(dir, name);
      const rel = relative(appDir, path).split(sep).join('/');
      if (skip.some((prefix) => rel === prefix || rel.startsWith(prefix.endsWith('/') ? prefix : `${prefix}/`))) continue;
      if (statSync(path).isDirectory()) walk(path);
      else if (SOURCE.test(name) && !TEST.test(name) && !name.endsWith('.d.ts')) out.push(rel);
    }
  };
  walk(join(appDir, root));
  return out;
}

/** The side a file is on: `customer`, `staff`, or `both` (a file of neither). */
export function sideOf(file: string, sides: Sides): Side {
  const under = (prefixes: readonly string[] | undefined): boolean =>
    (prefixes ?? []).some((prefix) => file === prefix || file.startsWith(prefix));
  const customer = under(sides.customer);
  const staff = under(sides.staff);
  if (customer && !staff) return 'customer';
  if (staff && !customer) return 'staff';
  return 'both';
}

/** The starts of keys a text builds at run time: `` `a.b.${ `` and `"a.b." +`. */
export function keyStarts(text: string): Set<string> {
  const out = new Set<string>();
  for (const match of text.matchAll(/`([A-Za-z][A-Za-z0-9_-]*(?:\.[A-Za-z0-9_-]+)*\.)\$\{/g)) out.add(match[1] as string);
  for (const match of text.matchAll(/["']([A-Za-z][A-Za-z0-9_-]*(?:\.[A-Za-z0-9_-]+)*\.)["']\s*\+/g)) out.add(match[1] as string);
  return out;
}

/**
 * Each key's part, from the files that name it. `keys` is every screen key;
 * `files` is `[{ path, text }]`.
 */
export function partsOf(keys: readonly string[], files: readonly SourceText[], sides: Sides): PartsOf {
  const named: Record<string, Set<Side>> = Object.fromEntries(keys.map((key) => [key, new Set<Side>()]));
  const byStart = new Map<string, Set<Side>>();
  for (const { path, text } of files) {
    const side = sideOf(path, sides);
    for (const start of keyStarts(text)) {
      let held = byStart.get(start);
      if (held === undefined) byStart.set(start, (held = new Set()));
      held.add(side);
    }
    for (const match of text.matchAll(/(["'`])([A-Za-z][A-Za-z0-9_-]*(?:\.[A-Za-z0-9_-]+)+)\1/g)) {
      named[match[2] as string]?.add(side);
    }
  }
  for (const [start, onSides] of byStart) {
    for (const key of keys) if (key.startsWith(start)) for (const side of onSides) named[key]?.add(side);
  }
  const part: Record<string, ScreenPart> = {};
  for (const key of keys) {
    const on = named[key] ?? new Set<Side>();
    part[key] = on.size === 1 && on.has('customer') ? 'customer' : on.size === 1 && on.has('staff') ? 'staff' : 'shared';
  }
  return { part, named };
}

/** Reads the app's source files and files every key (see the module's note). */
export function partsFromSource(
  appDir: string,
  keys: readonly string[],
  { scan, sides }: { scan?: ScanOptions | undefined; sides?: Sides | undefined },
): PartsOf {
  if (sides === undefined) throw new Error('The words config names no `sides`, so no key can be filed by where it is shown.');
  const files = sourceFiles(appDir, scan).map((path) => ({ path, text: readFileSync(join(appDir, path), 'utf8') }));
  return partsOf(keys, files, sides);
}
