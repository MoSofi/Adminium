// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `adminium words accept <file> --repo <checkout>`: a file a server saved
 * with Export for Adminium (`adminium-words/1`), written into the package's
 * own repository, for a pull request.
 *
 * - The core's words go into `packages/i18n/locales/<tag>/<part>.json`, and
 *   each word's status into that language's `.meta.json`, with `srcHash`
 *   made from the English the sender translated (so a word written against
 *   older English shows as outdated there).
 * - An app's or an add-on's go into `translations/<part>/<tag>.json`, and
 *   their status into `translations/status/<tag>.json`.
 * - A word whose key the repository no longer has is dropped, and named.
 * - A word marked `reviewed` is never overwritten silently: the command
 *   prints the repository's English, the sender's English, the repository's
 *   word and the sender's, and leaves it unless `--force`.
 * - A language the repository does not have yet is not added: the file is
 *   parked in a folder named for it, for whoever adds the language.
 * - Accepted words are `contributed`. `reviewed` comes only from a second
 *   person: `--reviewed` is for the pull request's sign-off.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';

import { adminiumWordsFile, ADMINIUM_WORDS_FORMAT, type AdminiumWordsEntry, type AdminiumWordsFile } from '../../../translations/adminium-words.js';
import { TRANSLATIONS_DIR, wordProblems, type TranslationPart } from '../../../translations/folder.js';
import { parseFlags, stringFlag, type FlagSpecs } from '../../args.js';
import type { Command, CommandContext } from '../../command.js';
import { CliError, CliUsageError, EXIT_NOTHING_ACCEPTED, EXIT_OK, EXIT_VALIDATION_FAILED } from '../../exit.js';
import { checkFolder, printProblems } from './shared.js';

const flags: FlagSpecs = {
  repo: { type: 'string', placeholder: '<checkout>', describe: "The package's repository: the engine's, an app's or an add-on's", defaultDescription: '.' },
  force: { type: 'boolean', describe: 'Write over words marked reviewed too (after reading the three-way view)' },
  reviewed: { type: 'boolean', describe: 'Mark the accepted words reviewed: the pull request\'s sign-off by a second person' },
};

/** Where the core keeps its words, in the engine's repository. */
export const CORE_LOCALES = join('packages', 'i18n', 'locales');
/** Where a file in a language the repository does not have waits: the engine's, and a package's. */
export const CORE_PARKED = join('packages', 'i18n', 'incoming');
export const PACKAGE_PARKED = 'translations-incoming';
const CORE_ENGLISH = 'en-US';

type Status = 'contributed' | 'reviewed';
interface StatusEntry {
  status: string;
  srcHash: string;
}

/** The hash `packages/i18n/scripts/meta.mjs` pins English with. */
export const srcHashOf = (english: string): string => createHash('sha1').update(english, 'utf8').digest('hex').slice(0, 12);

type Json = Record<string, unknown>;
const readJson = (file: string): Json => JSON.parse(readFileSync(file, 'utf8')) as Json;
const writeJson = (file: string, value: unknown): void => {
  mkdirSync(join(file, '..'), { recursive: true });
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
};

/** The path of a dotted key in a nested words file (`a.b.c` may be `{a: {b: {c}}}` or `{"a.b": {c}}`). */
function pathOf(tree: Json, key: string): string[] | null {
  const parts = key.split('.');
  for (let i = 1; i <= parts.length; i += 1) {
    const head = parts.slice(0, i).join('.');
    if (!(head in tree)) continue;
    const value = tree[head];
    if (i === parts.length) return typeof value === 'string' ? [head] : null;
    if (value !== null && typeof value === 'object') {
      const rest = pathOf(value as Json, parts.slice(i).join('.'));
      if (rest !== null) return [head, ...rest];
    }
  }
  return null;
}

function getAt(tree: Json, path: readonly string[]): string | undefined {
  let at: unknown = tree;
  for (const step of path) {
    if (at === null || typeof at !== 'object') return undefined;
    at = (at as Json)[step];
  }
  return typeof at === 'string' ? at : undefined;
}

function setAt(tree: Json, path: readonly string[], value: string): void {
  let at = tree;
  for (const step of path.slice(0, -1)) {
    if (at[step] === null || typeof at[step] !== 'object') at[step] = {};
    at = at[step] as Json;
  }
  at[path[path.length - 1]!] = value;
}

/** One word as the repository has it now, and where it goes. */
interface Target {
  /** The repository's English for it, or null when the repository no longer has the key. */
  english: string | null;
  /** The repository's word in the language, if any. */
  current: string | undefined;
  status: StatusEntry | undefined;
  /** Why the sender's word may not be written as it is; empty when it may. */
  problems: string[];
  write(text: string, status: StatusEntry): void;
}

interface Repository {
  describe: string;
  /** False when the language is not one of the repository's. */
  hasLanguage: boolean;
  parked: string;
  target(entry: AdminiumWordsEntry): Target;
  /** Writes what changed; returns the files written, relative to the repository. */
  save(): string[];
  /** After saving: what a check of the repository finds wrong, printed. */
  check(io: CommandContext['io']): Promise<boolean>;
}

// --- the engine --------------------------------------------------------------

function coreRepository(root: string, tag: string): Repository {
  const locales = join(root, CORE_LOCALES);
  if (!existsSync(join(locales, CORE_ENGLISH))) throw new CliError(`${root} is not the engine's repository: it has no ${CORE_LOCALES}/${CORE_ENGLISH}/.`, { hint: 'A file of the core\'s words goes into a checkout of the Adminium engine.' });
  const dir = join(locales, tag);
  const english = new Map<string, Json | null>();
  const files = new Map<string, Json>();
  const changed = new Set<string>();
  const metaFile = join(dir, '.meta.json');
  const meta: Record<string, StatusEntry> = existsSync(metaFile) ? (readJson(metaFile) as Record<string, StatusEntry>) : {};
  let metaChanged = false;

  const englishOf = (part: string): Json | null => {
    if (!english.has(part)) {
      const file = join(locales, CORE_ENGLISH, `${part}.json`);
      english.set(part, /^[A-Za-z][\w-]*$/.test(part) && existsSync(file) ? readJson(file) : null);
    }
    return english.get(part)!;
  };
  const fileOf = (part: string): Json => {
    let held = files.get(part);
    if (held === undefined) {
      const file = join(dir, `${part}.json`);
      held = existsSync(file) ? readJson(file) : {};
      files.set(part, held);
    }
    return held;
  };

  return {
    describe: `the engine's ${tag} words`,
    hasLanguage: existsSync(dir),
    parked: join(root, CORE_PARKED, tag),
    target(entry) {
      const tree = englishOf(entry.part);
      const path = tree === null ? null : pathOf(tree, entry.key);
      const id = `${entry.part}.${entry.key}`;
      if (tree === null || path === null) return { english: null, current: undefined, status: undefined, problems: [], write: () => undefined };
      const own = fileOf(entry.part);
      const englishText = getAt(tree, path)!;
      return {
        english: englishText,
        current: getAt(own, pathOf(own, entry.key) ?? path),
        status: meta[id],
        problems: wordProblems(entry.text, englishText, tag, 'icu').errors,
        write(text, status) {
          setAt(own, pathOf(own, entry.key) ?? path, text);
          changed.add(entry.part);
          meta[id] = status;
          metaChanged = true;
        },
      };
    },
    save() {
      const written: string[] = [];
      for (const part of changed) {
        writeJson(join(dir, `${part}.json`), files.get(part));
        written.push(relative(root, join(dir, `${part}.json`)));
      }
      if (metaChanged) {
        writeJson(metaFile, Object.fromEntries(Object.keys(meta).sort().map((key) => [key, meta[key]])));
        written.push(relative(root, metaFile));
      }
      return written;
    },
    async check() {
      return true;
    },
  };
}

// --- an app or an add-on -------------------------------------------------------

async function packageRepository(root: string, file: AdminiumWordsFile): Promise<Repository> {
  const tag = file.language;
  const manifestFile = join(root, 'manifest.json');
  if (existsSync(manifestFile)) {
    const manifest = readJson(manifestFile) as { kind?: unknown; key?: unknown };
    const kind = manifest.kind === 'add-on' ? 'addon' : 'app';
    if (manifest.key !== file.package.key || kind !== file.package.kind) {
      throw new CliError(`The file holds the words of ${file.package.kind} "${file.package.key}", and ${root} is ${kind} "${String(manifest.key)}".`);
    }
  }
  const read = await checkFolder(root);
  if (read.folder === null) throw new CliError(`${root} has no ${TRANSLATIONS_DIR}/ folder to write the words into.`, { hint: 'adminium words check says what it needs.' });
  const { index, words } = read.folder;
  const changed = new Set<string>();
  const files = new Map<string, Record<string, string>>();
  const statusFile = join(root, TRANSLATIONS_DIR, 'status', `${tag}.json`);
  // `{ <part>: { <key>: { status, srcHash } } }`, beside whatever else the file keeps.
  const status: Json = existsSync(statusFile) ? readJson(statusFile) : {};
  let statusChanged = false;
  const listedReviewed = new Set(Array.isArray(status['reviewed']) ? (status['reviewed'] as unknown[]).filter((one): one is string => typeof one === 'string') : []);

  const fileOf = (part: string): Record<string, string> => {
    let held = files.get(part);
    if (held === undefined) {
      const path = join(root, TRANSLATIONS_DIR, part, `${tag}.json`);
      held = existsSync(path) ? (readJson(path) as Record<string, string>) : {};
      files.set(part, held);
    }
    return held;
  };

  return {
    describe: `${file.package.key}'s ${tag} words`,
    hasLanguage: index.languages.includes(tag),
    parked: join(root, PACKAGE_PARKED, tag),
    target(entry) {
      const englishText = (index.parts as readonly string[]).includes(entry.part) ? words.get(entry.part as TranslationPart)?.get(index.english)?.get(entry.key) : undefined;
      if (englishText === undefined) return { english: null, current: undefined, status: undefined, problems: [], write: () => undefined };
      const own = fileOf(entry.part);
      const byPart = (status[entry.part] ?? {}) as Record<string, StatusEntry>;
      const listed = listedReviewed.has(`${entry.part}/${entry.key}`) || listedReviewed.has(entry.key);
      return {
        english: englishText,
        current: own[entry.key],
        status: byPart[entry.key] ?? (listed ? { status: 'reviewed', srcHash: srcHashOf(englishText) } : undefined),
        problems: wordProblems(entry.text, englishText, tag, entry.part === 'manifest' ? 'plain' : index.plural).errors,
        write(text, next) {
          own[entry.key] = text;
          changed.add(entry.part);
          status[entry.part] = { ...byPart, [entry.key]: next };
          statusChanged = true;
        },
      };
    },
    save() {
      const written: string[] = [];
      for (const part of changed) {
        const path = join(root, TRANSLATIONS_DIR, part, `${tag}.json`);
        const own = files.get(part)!;
        // The English's order, then anything else the file had.
        const english = words.get(part as TranslationPart)?.get(index.english) ?? new Map<string, string>();
        const ordered: Record<string, string> = {};
        for (const key of english.keys()) if (key in own) ordered[key] = own[key]!;
        for (const [key, text] of Object.entries(own)) if (!(key in ordered)) ordered[key] = text;
        writeJson(path, ordered);
        written.push(relative(root, path));
      }
      if (statusChanged) {
        writeJson(statusFile, status);
        written.push(relative(root, statusFile));
      }
      return written;
    },
    async check(io) {
      const after = await checkFolder(root);
      const errors = after.problems.filter((problem) => problem.level === 'error');
      if (errors.length === 0) return true;
      printProblems(io, errors);
      return false;
    },
  };
}

// --- the command -----------------------------------------------------------------

function readWordsFile(path: string): AdminiumWordsFile {
  if (!existsSync(path)) throw new CliError(`${path} does not exist.`);
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    throw new CliError(`${path} is not JSON.`);
  }
  const parsed = adminiumWordsFile.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new CliError(`${path} is not an ${ADMINIUM_WORDS_FORMAT} file: ${first === undefined ? 'unreadable' : `${first.path.join('.') || 'the file'}: ${first.message}`}.`, { hint: 'Save it again with Export for Adminium on the server.' });
  }
  return parsed.data;
}

function threeWay(io: CommandContext['io'], entry: AdminiumWordsEntry, target: Target): void {
  io.out(`! ${entry.part} "${entry.key}" is marked reviewed, so it was left as it is (--force writes it):`);
  io.out(`    English here:        ${target.english ?? ''}`);
  io.out(`    English it was from: ${entry.english}`);
  io.out(`    Word here:           ${target.current ?? '(none)'}`);
  io.out(`    Word sent:           ${entry.text}`);
}

export const wordsAcceptCommand: Command = {
  name: 'accept',
  summary: 'Write a file saved with Export for Adminium into the package\'s repository',
  usage: 'adminium words accept <file> [--repo <checkout>] [--force] [--reviewed]',
  describe:
    `Reads an ${ADMINIUM_WORDS_FORMAT} file and writes its words into the repository:\n` +
    "the core's into packages/i18n/locales/<language>/ and its .meta.json, an\n" +
    "app's or an add-on's into translations/<part>/<language>.json and\n" +
    'translations/status/<language>.json. Accepted words are "contributed".\n' +
    'Words the repository no longer has are dropped. A word marked reviewed is\n' +
    'shown three ways and left unless --force. A language the repository does\n' +
    'not have yet is parked in a folder of its own, not added.',
  flags,

  async run({ io, deps, argv }) {
    const { values, positionals } = parseFlags(argv, flags, 'words accept');
    const named = positionals[0];
    if (named === undefined) throw new CliUsageError('Name the file to accept.', 'words accept');
    const path = resolve(deps.cwd, named);
    const file = readWordsFile(path);
    const root = resolve(deps.cwd, stringFlag(values['repo']) ?? '.');
    if (!existsSync(root)) throw new CliError(`${root} does not exist.`);
    const force = values['force'] === true;
    const status: Status = values['reviewed'] === true ? 'reviewed' : 'contributed';

    const repo = file.package.kind === 'core' ? coreRepository(root, file.language) : await packageRepository(root, file);

    if (!repo.hasLanguage) {
      const parked = join(repo.parked, basename(path));
      writeJson(parked, file);
      io.out(`${file.language} is not a language of this repository yet, so nothing was added.`);
      io.out(`The ${String(file.entries.length)} word(s) are parked in ${relative(root, parked)}, for whoever adds ${file.language}.`);
      return EXIT_OK;
    }

    let wrote = 0;
    let same = 0;
    let older = 0;
    const dropped: AdminiumWordsEntry[] = [];
    const invalid: { entry: AdminiumWordsEntry; problems: string[] }[] = [];
    let kept = 0;
    for (const entry of file.entries) {
      const target = repo.target(entry);
      if (target.english === null) {
        dropped.push(entry);
        continue;
      }
      if (target.problems.length > 0) {
        invalid.push({ entry, problems: target.problems });
        continue;
      }
      // The same word, already so (or already reviewed: an equal word never lowers it).
      if (target.current === entry.text && (target.status?.status === status || target.status?.status === 'reviewed')) {
        same += 1;
        continue;
      }
      if (target.status?.status === 'reviewed' && target.current !== undefined && target.current !== entry.text && !force) {
        threeWay(io, entry, target);
        kept += 1;
        continue;
      }
      if (entry.english !== target.english) older += 1;
      target.write(entry.text, { status, srcHash: srcHashOf(entry.english) });
      wrote += 1;
    }

    for (const entry of dropped) io.err(`Dropped ${entry.part} "${entry.key}": this repository has no such word any more.`);
    for (const { entry, problems } of invalid) io.err(`Skipped ${entry.part} "${entry.key}": ${problems.join(' ')}`);
    const written = repo.save();
    for (const one of written) io.out(`Wrote ${one}.`);
    io.out(
      `${String(wrote)} word(s) written into ${repo.describe} as "${status}"` +
        `${same === 0 ? '' : `, ${String(same)} already so`}` +
        `${dropped.length === 0 ? '' : `, ${String(dropped.length)} dropped`}` +
        `${invalid.length === 0 ? '' : `, ${String(invalid.length)} skipped`}` +
        `${kept === 0 ? '' : `, ${String(kept)} reviewed word(s) left as they were`}.`,
    );
    if (older > 0) io.out(`${String(older)} of them were translated from English that has changed since: they show as outdated until someone checks them.`);
    if (file.fluent) io.out('The sender says they speak the language fluently. That does not make the words reviewed: a second person\'s review does.');
    if (!(await repo.check(io))) {
      io.out('The accepted words need fixing before the package is released: adminium words check lists the rest.');
      return EXIT_VALIDATION_FAILED;
    }
    return wrote === 0 && same === 0 ? EXIT_NOTHING_ACCEPTED : EXIT_OK;
  },
};
