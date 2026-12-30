// SPDX-License-Identifier: MIT
/**
 * WHERE IN OUR CODE AN ERROR HAPPENED, read out of its stack.
 *
 * A stack is text: it begins with the error's message, which may hold
 * anything a person typed, lines that look like a stack's included. So a line
 * of it is never passed on. It is only asked one question: does it name a
 * file of ours, at a line? The answer is written anew from the name of that
 * file on this server's disk:
 *
 *  - the message is cut off first;
 *  - a file counts only when it lies in this server's own code (its `dist`,
 *    or the `dist` of an `@adminium/*` package it runs) and is there;
 *  - a function's name, a library's file, an app's or a customer's file and
 *    the folder all this lives in are left out.
 *
 * A browser's stack is asked the same against the files its page was served
 * from, by the server (`browser.ts`): what the browser says is never taken
 * as it is.
 */
import { existsSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PLACES_MAX } from './format.js';

/** The packages of ours that run in this process beside the server's own code. */
const OUR_PACKAGES = [
  'adapter-mysql',
  'adapter-postgres',
  'adapter-sqlite',
  'add-on-contracts',
  'engine',
  'i18n',
  'legal-kit',
  'llm',
  'manifest',
  'meta',
  'schema-import',
  'site',
  'skin-kit',
] as const;

/** The most of a stack that is read. */
export const STACK_MAX = 16_000;
/** The most lines of it. */
const LINES_MAX = 60;
/** What a file of ours may be called: anything else is not asked about. */
const FILE = /^[A-Za-z0-9_][A-Za-z0-9_./-]*\.(?:js|mjs|ts|tsx)$/;

export interface CodeRoot {
  /** The folder, with no separator at its end. */
  dir: string;
  /** What its files are called in a report: `` (the server's own) or `@adminium/meta/`. */
  name: string;
}

/** The folders of our own code in this process: `dist`, or `src` where the server runs from source. */
export function ownCodeRoots(): CodeRoot[] {
  const here = dirname(dirname(fileURLToPath(import.meta.url)));
  const roots: CodeRoot[] = [{ dir: here, name: '' }];
  const require = createRequire(import.meta.url);
  for (const name of OUR_PACKAGES) {
    try {
      const entry = realpathSync(require.resolve(`@adminium/${name}`));
      const at = Math.max(entry.lastIndexOf(`${sep}dist${sep}`), entry.lastIndexOf(`${sep}src${sep}`));
      if (at !== -1) roots.push({ dir: entry.slice(0, at + 1) + entry.slice(at + 1).split(sep)[0]!, name: `@adminium/${name}/` });
    } catch {
      // Not installed here (an optional adapter): none of its files can be in a stack.
    }
  }
  return roots;
}

/** One line of a V8 stack that names a file: its path, line and column. */
const FRAME = /(?:\(|\bat (?:async )?|@)((?:file:\/\/)?\/[^\s():]*|(?:file:\/\/\/)?[A-Za-z]:[\\/][^\s():]*):(\d{1,6}):(\d{1,8})\)?$/;

/** The error's own stack without its message, or '' where there is none. */
export function stackBelowMessage(error: unknown): string {
  if (typeof error !== 'object' || error === null) return '';
  try {
    const { stack, message } = error as { stack?: unknown; message?: unknown };
    if (typeof stack !== 'string') return '';
    if (typeof message !== 'string' || message === '') return stack.slice(0, STACK_MAX);
    const at = stack.indexOf(message);
    return (at === -1 ? stack : stack.slice(at + message.length)).slice(0, STACK_MAX);
  } catch {
    return '';
  }
}

/** The files and lines a stack names, unjudged: for {@link createPlaces} alone. */
function* framesOf(stack: string): Generator<{ path: string; line: string }> {
  let seen = 0;
  for (const line of stack.split('\n')) {
    if ((seen += 1) > LINES_MAX) return;
    const found = FRAME.exec(line.trimEnd());
    if (found === null) continue;
    let path = found[1]!;
    if (path.startsWith('file://')) {
      try {
        path = fileURLToPath(path);
      } catch {
        continue;
      }
    }
    yield { path, line: found[2]! };
  }
}

export interface Places {
  /** Up to ten `file:line` of ours, nearest first. */
  of(error: unknown): string[];
  /** Every file the stack names, ours or not, for this process alone: which app's folder it was in (`catalogue.ts`). */
  paths(error: unknown): string[];
}

/** Reads places against the given folders; whether a file is there is asked of the disk once per file. */
export function createPlaces(roots: readonly CodeRoot[] = ownCodeRoots()): Places {
  const known = new Map<string, boolean>();
  const isThere = (path: string): boolean => {
    let there = known.get(path);
    if (there === undefined) {
      there = existsSync(path);
      // Bounded by our own files; a miss is not kept, or a made-up stack could fill it.
      if (there) known.set(path, true);
    }
    return there;
  };
  return {
    of(error) {
      const places: string[] = [];
      for (const { path, line } of framesOf(stackBelowMessage(error))) {
        const root = roots.find((one) => path.startsWith(`${one.dir}${sep}`));
        if (root === undefined) continue;
        const file = path.slice(root.dir.length + 1).split(sep).join('/');
        if (!FILE.test(file) || file.includes('..') || !isThere(join(root.dir, file))) continue;
        const place = `${root.name}${file}:${line}`;
        if (places.at(-1) !== place) places.push(place);
        if (places.length === PLACES_MAX) break;
      }
      return places;
    },
    paths: (error) => [...framesOf(stackBelowMessage(error))].map((frame) => frame.path),
  };
}
