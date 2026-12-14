// SPDX-License-Identifier: MIT
/**
 * Keeps an app's `translations/` folder in order: `adminium-app words`.
 *
 *   adminium-app words            write the folder
 *   adminium-app words --check    write nothing; exit 1 when the folder is not what it would write
 *
 * The folder is its own source: a run reads it back, files each screen key by
 * where it is shown now (`parts.ts`) or by the area it was written in
 * (`areaParts`), keeps the manifest's labels and the review ledger, and writes it
 * again. So a second run changes nothing, and a key a screen starts showing on
 * the other side moves to `shared`.
 *
 * An app that still keeps some words outside the folder (sentences its screens
 * write in English, labels kept in the manifest itself) names that layout in its
 * config with the app's own reader as `read`. A layout with no reader is refused:
 * the kit carries none, and a layout left unread would drop its words silently.
 *
 * It never decides a word: two sources giving one key two texts stop it. A `|`
 * word read from old modules is written with its language's plural categories
 * (`pipe.ts`), each given the form the app showed for it before.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

import {
  DIR,
  ENGLISH,
  SCREEN_PARTS,
  folderFiles,
  readFolder,
  writeFiles,
  writeFolder,
  type ByTag,
  type Files,
  type Folder,
  type Plural,
  type ScreenPart,
  type Words,
} from './folder.js';
import { partsFromSource, type ScanOptions, type Sides } from './parts.js';
import { inLanguagesForms } from './pipe.js';
import * as status from './status.js';

/** What a screens' reader found. */
export interface ScreenRead {
  /** `{ tag: { key: text } }`. */
  words: ByTag;
  /** False when the words were read from the folder, not from old modules (they have their plural forms). */
  fromModules?: boolean;
  /** The same, as some readers say it. */
  old?: boolean;
  /** The part of each key the layout files itself. */
  part?: Readonly<Record<string, ScreenPart>>;
  /** The area each key was written in, for `areaParts`. */
  areaOf?: Readonly<Record<string, string>>;
  /** The keys this layout owns: a folder key it owns and did not read has left the app. */
  owns?: (key: string) => boolean;
  /** Keys the layout locks whatever `index.json` says. */
  locked?: readonly string[];
}

export type ScreenReader = (
  appDir: string,
  layout: ScreenLayout,
  folder: Folder | null,
) => ScreenRead | null | Promise<ScreenRead | null>;

export interface ScreenLayout {
  /** The layout's name, for messages. */
  layout: string;
  /** The app's reader for this layout. */
  read?: ScreenReader;
  /** Keys an old module took from a kit: the folder never holds them. */
  fromKit?: readonly string[];
  readonly [option: string]: unknown;
}

/** A manifest reader answers the part's words, or `{ words, files }` with the files it writes besides the folder. */
export type ManifestRead = ByTag | { words: ByTag; files: Files };

export type ManifestReader = (
  appDir: string,
  layout: ManifestLayout,
  folder: Folder | null,
) => ManifestRead | null | Promise<ManifestRead | null>;

export interface ManifestLayout {
  layout: string;
  read?: ManifestReader;
  readonly [option: string]: unknown;
}

export interface AreaParts {
  areas: Readonly<Record<string, string>>;
  other: string;
}

/** An app's `scripts/words/config.mjs`. */
export interface WordsConfig {
  plural: Plural;
  /** The plural categories the app's old runtime wrote each language's `|` forms in. */
  pluralOrder?: Readonly<Record<string, readonly string[]>>;
  /** Layouts read beside the folder: one or a list. None when the folder is the only source. */
  screens?: ScreenLayout | readonly ScreenLayout[] | undefined;
  /** A layout the manifest's labels are read from beside the folder. */
  manifest?: ManifestLayout | undefined;
  scan?: ScanOptions | undefined;
  sides?: Sides | undefined;
  /** File keys by the area they were written in, not by where they are shown. */
  areaParts?: AreaParts | undefined;
  /** The legal kit's lines (key → the kit's line in a language): the folder never holds one. */
  kitLines?: Readonly<Record<string, (tag: string) => string>> | undefined;
  status?: status.StatusConfig | null | undefined;
  /** A first run's index lists; after that `index.json` keeps its own. */
  locked?: readonly string[];
  sensitive?: readonly string[];
  accessibleNames?: readonly string[];
}

export interface ScreenWords {
  screens: ByTag;
  part: Record<string, ScreenPart>;
  areaOf: Record<string, string> | null;
  fromModules: boolean;
  /** The old modules' words as they read, before plural forms and kit keys were taken out. */
  old: ByTag | null;
  locked: string[];
}

export interface Plan {
  files: Files;
  words: Words;
  part: Record<string, ScreenPart>;
  fromModules: boolean;
}

const isScreenPart = (value: string): value is ScreenPart => (SCREEN_PARTS as readonly string[]).includes(value);

/** The screens' words from the folder, as one `{ tag: { key: text } }` (part by part, each in its own order). */
function screenWordsOf(folder: Folder | null): ByTag {
  const words: ByTag = {};
  for (const part of SCREEN_PARTS) {
    for (const [tag, own] of Object.entries(folder?.words[part] ?? {})) Object.assign((words[tag] ??= {}), own);
  }
  return words;
}

/** `{ tag: { key: text } }` without `keys`. */
export function withoutKeys(words: ByTag, keys: readonly string[]): ByTag {
  const drop = new Set(keys);
  return Object.fromEntries(
    Object.entries(words).map(([tag, own]) => [tag, Object.fromEntries(Object.entries(own).filter(([key]) => !drop.has(key)))]),
  );
}

/**
 * Each key's part by the area it was written in (`areaParts`), instead of by
 * where it is named. Once the old modules are gone, a key stays in the part the
 * folder has it in.
 */
export function partsByArea(
  keys: readonly string[],
  fromModules: { areaOf: Readonly<Record<string, string>> } | null,
  folder: Folder | null,
  { areas, other }: AreaParts,
): { part: Record<string, ScreenPart> } {
  const chosen: Record<string, string> = {};
  for (const key of keys) {
    const area = fromModules?.areaOf[key];
    if (area !== undefined) {
      chosen[key] = areas[area] ?? other;
      continue;
    }
    const held = SCREEN_PARTS.find((name) => key in (folder?.words[name]?.[ENGLISH] ?? {}));
    if (held === undefined) throw new Error(`"${key}" is in no part of translations/.`);
    chosen[key] = held;
  }
  const part: Record<string, ScreenPart> = {};
  for (const [key, into] of Object.entries(chosen)) {
    if (!isScreenPart(into)) throw new Error(`"${key}" would go to "${into}", which is not a screen part.`);
    part[key] = into;
  }
  return { part };
}

/**
 * Takes the legal kit's lines out of the screens' words, in place: each must say
 * the kit's words in every language the old modules had, and the folder itself
 * never holds one.
 */
export function withoutKitLines(screens: ByTag, kitLines: Readonly<Record<string, (tag: string) => string>>, fromModules: boolean): void {
  for (const [key, line] of Object.entries(kitLines)) {
    if (!(key in (screens[ENGLISH] ?? {}))) continue;
    if (!fromModules) throw new Error(`"${key}" is the legal kit's line, and translations/ has it: take it out.`);
    for (const [tag, own] of Object.entries(screens)) {
      const text = own[key];
      if (text === undefined) continue;
      const kit = line(tag);
      if (text !== kit) throw new Error(`"${key}" (${tag}) is "${text}", and the legal kit says "${kit}": the app would say other words.`);
      delete own[key];
    }
  }
}

/**
 * Marks where the folder's own words go among the screens' layouts: a layout
 * that reads nothing. An app whose old modules are gone puts it where their
 * layout was, so its words keep their order in the folder.
 */
export const FOLDER_WORDS: ScreenLayout = { layout: 'folder', read: () => null };

const readsOld = (got: ScreenRead): boolean => got.fromModules !== false && got.old !== false;

/**
 * The screens' words, read layout by layout, as one `{ tag: { key: text } }`,
 * with the part of each key a layout filed itself and the area of each key read
 * from area modules. A key the folder holds that no layout read, and that no
 * layout owns, is the folder's own and is kept.
 */
export async function screenWords(appDir: string, config: WordsConfig, folder: Folder | null): Promise<ScreenWords> {
  const layouts: readonly ScreenLayout[] = config.screens === undefined ? [] : [config.screens].flat() as ScreenLayout[];
  const results: (ScreenRead | null)[] = [];
  for (const layout of layouts) {
    if (typeof layout.read !== 'function') {
      throw new Error(`The words config names the screens' layout "${String(layout.layout)}" and no reader for it (\`read\`): pass the app's reader, or take the layout out once its old files are gone.`);
    }
    const got = await layout.read(appDir, layout, folder);
    results.push(got);
  }
  const owners = results.flatMap((got) => (got?.owns === undefined ? [] : [got.owns]));
  const read = new Set(results.flatMap((got) => Object.keys(got?.words[ENGLISH] ?? {})));
  // The folder's own keys, in the folder's order, where the first layout that read nothing would be.
  const kept = screenWordsOf(folder);
  const keptKeys = Object.keys(kept[ENGLISH] ?? {}).filter((key) => !read.has(key) && !owners.some((owns) => owns(key)));
  // Each language in its own file's order, so a run never reorders what a person wrote.
  const keptSet = new Set(keptKeys);
  const keptWords: ByTag = Object.fromEntries(
    Object.entries(kept).map(([tag, own]) => [tag, Object.fromEntries(Object.entries(own).filter(([key]) => keptSet.has(key)))]),
  );
  const fromFolder: ScreenRead = { words: keptWords, fromModules: false };
  const at = results.indexOf(null);
  const sources: { got: ScreenRead | null; layout: ScreenLayout | null }[] =
    at === -1
      ? [...results.map((got, index) => ({ got, layout: layouts[index] ?? null })), { got: fromFolder, layout: null }]
      : results.map((got, index) => (index === at ? { got: fromFolder, layout: null } : { got, layout: layouts[index] ?? null }));

  const screens: ByTag = {};
  const part: Record<string, ScreenPart> = {};
  const locked: string[] = [];
  let areaOf: Record<string, string> | null = null;
  let fromModules = false;
  let old: ByTag | null = null;
  for (const { got, layout } of sources) {
    if (got === null) continue;
    const isOld = readsOld(got);
    fromModules ||= isOld;
    let words = got.words;
    if (isOld) {
      old ??= {};
      for (const [tag, own] of Object.entries(words)) Object.assign((old[tag] ??= {}), own);
      // A key an old module took from a kit stays the kit's: the folder never holds it.
      if (layout?.fromKit !== undefined) words = withoutKeys(words, layout.fromKit);
      // Words read from the old modules take their language's plural forms; the folder's have them already.
      words = inLanguagesForms(words, words[ENGLISH] ?? {}, config.pluralOrder ?? {});
    }
    for (const [tag, own] of Object.entries(words)) {
      for (const [key, text] of Object.entries(own)) {
        if (tag === ENGLISH && key in (screens[ENGLISH] ?? {})) throw new Error(`"${key}" is read by two of the screens' layouts.`);
        (screens[tag] ??= {})[key] = text;
      }
    }
    if (got.part !== undefined) Object.assign(part, got.part);
    if (got.areaOf !== undefined) areaOf = { ...(areaOf ?? {}), ...got.areaOf };
    if (got.locked !== undefined) locked.push(...got.locked);
  }
  withoutKitLines(screens, config.kitLines ?? {}, fromModules);
  return { screens, part, areaOf, fromModules, old, locked };
}

/** The status files the folder has now, as they are. */
function existingStatus(appDir: string): Files {
  const dir = join(appDir, status.STATUS_DIR);
  if (!existsSync(dir)) return {};
  return Object.fromEntries(
    readdirSync(dir)
      .sort()
      .map((name) => [`${status.STATUS_DIR}/${name}`, readFileSync(join(dir, name), 'utf8')]),
  );
}

async function manifestWords(appDir: string, config: WordsConfig, folder: Folder | null): Promise<{ words: ByTag; files: Files }> {
  const layout = config.manifest;
  if (layout === undefined) return { words: folder?.words.manifest ?? {}, files: {} };
  if (typeof layout.read !== 'function') {
    throw new Error(`The words config names the manifest's layout "${String(layout.layout)}" and no reader for it (\`read\`): pass the app's reader, or take the layout out once its old files are gone.`);
  }
  const got = await layout.read(appDir, layout, folder);
  if (got === null) return { words: folder?.words.manifest ?? {}, files: {} };
  if (got.files !== undefined) {
    const { words, files } = got as { words: ByTag; files: Files };
    return { words, files };
  }
  return { words: got as ByTag, files: {} };
}

/**
 * What the folder should hold: `{ path: text }` under the app, the status files
 * among them (and any file a layout writes besides), plus what was read.
 */
export async function plan(appDir: string, config: WordsConfig): Promise<Plan> {
  const folder = readFolder(appDir);
  const { screens, part: filed, areaOf, fromModules, old, locked: layoutLocked } = await screenWords(appDir, config, folder);
  const manifest = await manifestWords(appDir, config, folder);
  const keys = Object.keys(screens[ENGLISH] ?? {});
  if (keys.length === 0) throw new Error('There are no screen words: neither the old modules nor translations/ hold any.');

  // The keys no layout filed: by the area they were written in, or by where they are named.
  const rest = keys.filter((key) => !(key in filed));
  const placed =
    rest.length === 0
      ? {}
      : config.areaParts === undefined
        ? partsFromSource(appDir, rest, config).part
        : partsByArea(rest, areaOf === null ? null : { areaOf }, folder, config.areaParts).part;
  const part: Record<string, ScreenPart> = { ...placed, ...filed };
  const words: Words = {};
  for (const [tag, own] of Object.entries(screens)) {
    for (const [key, text] of Object.entries(own)) {
      const into = part[key];
      if (into === undefined) throw new Error(`"${key}" (${tag}) is not in the English.`);
      ((words[into] ??= {})[tag] ??= {})[key] = text;
    }
  }
  if (Object.keys(manifest.words[ENGLISH] ?? {}).length > 0) words.manifest = manifest.words;

  // What a person set in index.json stays; a first run takes the config's.
  const kept = folder?.index ?? config;
  const locked = [...new Set([...(kept.locked ?? []), ...layoutLocked])];
  const files = folderFiles(words, { plural: config.plural, locked, sensitive: kept.sensitive ?? [], accessibleNames: kept.accessibleNames ?? [] });
  const statusFiles = status.read(appDir, config.status, { old, words }) ?? existingStatus(appDir);
  return { files: { ...files, ...statusFiles, ...manifest.files }, words, part, fromModules };
}

/** Every file under `translations/` now, and each of `others` that is there, as `{ path: text }`. */
function filesOnDisk(appDir: string, others: readonly string[]): Files {
  const out: Files = {};
  for (const path of others) if (existsSync(join(appDir, path))) out[path] = readFileSync(join(appDir, path), 'utf8');
  const root = join(appDir, DIR);
  if (!existsSync(root)) return out;
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else out[relative(appDir, path).split(sep).join('/')] = readFileSync(path, 'utf8');
    }
  };
  walk(root);
  return out;
}

/** The paths that differ between what the folder should hold and what it holds: changed, missing or extra. */
export function drift(appDir: string, files: Files): string[] {
  const disk = filesOnDisk(appDir, Object.keys(files).filter((path) => !path.startsWith(`${DIR}/`)));
  const paths = [...new Set([...Object.keys(files), ...Object.keys(disk)])].sort();
  return paths.filter((path) => files[path] !== disk[path]);
}

/** Writes the folder: the parts and the index replaced, the status files written, and a layout's files besides. */
export function write(appDir: string, files: Files): void {
  const statusPrefix = `${status.STATUS_DIR}/`;
  const inFolder = (path: string): boolean => path.startsWith(`${DIR}/`) && !path.startsWith(statusPrefix);
  writeFolder(appDir, Object.fromEntries(Object.entries(files).filter(([path]) => inFolder(path))));
  writeFiles(appDir, Object.fromEntries(Object.entries(files).filter(([path]) => !inFolder(path))));
}
