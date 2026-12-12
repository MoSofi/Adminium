// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A package's label for a reader, with the words people changed here.
 *
 * A manifest's labels (a page's title, a table's name, a module's, a rule's)
 * are keyed by their English, never by where they sit in the manifest: a path
 * moves when a version adds an item, and the English does not. An edit is
 * stored in the package's scope under the `manifest` part with that English
 * as its key (`manifestWordKey`), for every install (`install = ''`) or for
 * one.
 *
 * Every label a server writes for a reader goes through {@link labelFor}, in
 * this order: the install's own edit, the edit for every install, then the
 * package's own words as the caller already picks them. The edits are read
 * once per scope, install and language ({@link labelEdits}) and kept until the
 * scope's version moves, so a page that names forty labels reads the store
 * once.
 *
 * A word that has a message key is not edited here: its key is its one source,
 * read by the screen that shows it. Those sites pass no edits and keep their
 * picker, so that every label still goes through one function.
 */
import { EVERY_INSTALL, readI18nVersion, readScopeVersion, roleNameFor, translationsRepo, type MetaDb, type Role } from '@adminium/meta';

import { grantKeyOf } from '../installs/resolve.js';

import { manifestWordKey, splitWordKey, storeLocaleOf } from '../translations/folder.js';
import { aiDraftsShown } from './ai-drafts.js';
import { bcp47, pickLabel, readerWords, sameLanguage } from './bcp47.js';

/** The part of a package's words its manifest labels are stored under. */
export const MANIFEST_PART = 'manifest';

/** The words people changed for one package, install and language. */
export interface LabelEdits {
  readonly scope: string;
  readonly install: string;
  readonly locale: string;
  /** Stored key → text: the install's own over the every-install edit. */
  readonly words: ReadonlyMap<string, string>;
}

/** No edits: what a caller passes where nothing can be changed. */
export const NO_EDITS: LabelEdits = { scope: '', install: EVERY_INSTALL, locale: '', words: new Map() };

interface Cached {
  version: string;
  edits: LabelEdits;
}

const MAX_CACHED = 512;

export interface LabelEditsReader {
  /** The edits for one package scope (`app:shop`), install (`''` = every install) and reader language. */
  (scope: string, install: string, locale: string): Promise<LabelEdits>;
}

/**
 * A reader of the edits, cached per scope, install and language until the
 * scope's version moves. One per server: the cache is the server's.
 *
 * `approvedOnly` leaves out words an AI drafted and nobody approved, for a
 * page a customer sees, unless the language shows customers its drafts
 * (`ai-drafts.ts`).
 */
export function labelEditsReader(meta: MetaDb, opts: { approvedOnly?: boolean } = {}): LabelEditsReader {
  const cache = new Map<string, Cached>();
  const repo = translationsRepo(meta);
  return async (scope, install, locale) => {
    if (scope === '') return NO_EDITS;
    const stored = storeLocaleOf(bcp47(locale));
    const id = `${scope}\u0000${install}\u0000${stored}`;
    // The drafts switch moves the words' version, not the package's: a customer's reader is kept under both.
    const version = opts.approvedOnly === true ? `${String(await readScopeVersion(meta.db, scope))}|${String(await readI18nVersion(meta.db))}` : String(await readScopeVersion(meta.db, scope));
    const held = cache.get(id);
    if (held !== undefined && held.version === version) return held.edits;
    const hideDrafts = opts.approvedOnly === true && !(await aiDraftsShown(meta, stored));
    const installs = install === EVERY_INSTALL ? [EVERY_INSTALL] : [EVERY_INSTALL, install];
    const words = new Map<string, string>();
    // The every-install edit first, so the install's own overwrites it.
    for (const one of installs) {
      for (const row of await repo.listBundle(stored, MANIFEST_PART, { scope, install: one })) {
        if (hideDrafts && row.origin === 'ai' && row.approvedAt === null) continue;
        words.set(row.key, row.value);
      }
    }
    const edits: LabelEdits = { scope, install, locale: stored, words };
    if (cache.size >= MAX_CACHED) cache.delete(cache.keys().next().value as string);
    cache.set(id, { version, edits });
    return edits;
  };
}

const readers = new WeakMap<MetaDb, { staff: LabelEditsReader; public: LabelEditsReader }>();

/**
 * The edits for one package scope, install (its grant key; `''` for none in
 * particular) and reader, through the one cached reader of this meta store.
 * `audience: 'public'` leaves out AI drafts nobody approved.
 */
export async function labelEdits(meta: MetaDb, scope: string, install: string, locale: string, audience: 'staff' | 'public' = 'staff'): Promise<LabelEdits> {
  let held = readers.get(meta);
  if (held === undefined) {
    held = { staff: labelEditsReader(meta), public: labelEditsReader(meta, { approvedOnly: true }) };
    readers.set(meta, held);
  }
  return held[audience](scope, install, locale);
}

/**
 * The label a reader sees: the edit for `english` when there is one, else
 * `shipped`, the package's own word as the caller picked it (a picker's
 * fallback rules stay the caller's).
 *
 * `id` says where the label sits (`nav:home`, `table:orders`), for an English
 * that needs a second translation: a package keys that one `English#id`, and
 * its edit is read before the plain English's.
 */
export function labelFor(edits: LabelEdits, english: string | undefined, shipped: string | undefined, id?: string): string | undefined {
  if (english !== undefined && english !== '' && edits.words.size > 0) {
    const split = id === undefined ? undefined : edits.words.get(manifestWordKey(splitWordKey(english, id)));
    if (split !== undefined && split !== '') return split;
    const edited = edits.words.get(manifestWordKey(english));
    if (edited !== undefined && edited !== '') return edited;
  }
  return shipped;
}

/** The English of a label map (`en-US`, then any English), or undefined. */
export function englishOf(labels: Readonly<Record<string, string>> | undefined): string | undefined {
  if (labels === undefined) return undefined;
  if (labels['en-US'] !== undefined) return labels['en-US'];
  return Object.entries(labels).find(([tag]) => tag.split('-')[0]!.toLowerCase() === 'en')?.[1];
}

/** The scope of an installed app's or add-on's words. */
export function packageScope(kind: 'app' | 'add-on', key: string): string {
  return `${kind === 'app' ? 'app' : 'addon'}:${key}`;
}

type NamedRole = Pick<Role, 'id' | 'name' | 'names' | 'appKey' | 'manifestId'>;

/**
 * The names of roles for a reader. A name the owner gave a role stays as they
 * wrote it; a name its app's manifest gave it is the edit people made for that
 * app (for that install, then every install), else the manifest's word in the
 * reader's language, else the name as stored.
 */
export async function roleNamesFor(meta: MetaDb, roles: readonly NamedRole[], locale: string): Promise<Map<string, string>> {
  const ids = [...new Set(roles.map((role) => role.manifestId).filter((id): id is string => id !== null))];
  const installs = new Map<string, string>();
  if (ids.length > 0) {
    for (const row of await meta.db.selectFrom('adminium_manifests').select(['id', 'manifestKey', 'instanceSlug']).where('id', 'in', ids).execute()) {
      installs.set(row.id, grantKeyOf(row));
    }
  }
  const out = new Map<string, string>();
  for (const role of roles) {
    const edits = role.appKey === null ? NO_EDITS : await labelEdits(meta, packageScope('app', role.appKey), role.manifestId === null ? EVERY_INSTALL : (installs.get(role.manifestId) ?? EVERY_INSTALL), locale);
    out.set(
      role.id,
      roleNameFor(role, (names) => labelFor(edits, englishOf(names) ?? role.names?.from, sameLanguage(names, locale))),
    );
  }
  return out;
}

/** One role's name for a reader; {@link roleNamesFor} for several. */
export async function roleNameOf(meta: MetaDb, role: NamedRole, locale: string): Promise<string> {
  return (await roleNamesFor(meta, [role], locale)).get(role.id) ?? role.name;
}

/**
 * The fallback of a word that has a message key, in the reader's language.
 * The key is the word's one source: a screen shows the key's word, and an
 * edit is made to the key, never here. This is only what a screen shows when
 * the key has no word at all.
 */
export function keyedFallback(words: Readonly<Record<string, string>> | undefined, locale: string): string | undefined {
  return readerWords(words, locale);
}

/** The edits of the package an install row is (`adminium_manifests.id`), for a reader; none for a missing row or another kind. */
export async function labelEditsOfInstall(meta: MetaDb, manifestId: string | null, locale: string): Promise<LabelEdits> {
  if (manifestId === null) return NO_EDITS;
  const row = await meta.db.selectFrom('adminium_manifests').select(['manifestKey', 'instanceSlug', 'kind']).where('id', '=', manifestId).executeTakeFirst();
  if (row === undefined || (row.kind !== 'app' && row.kind !== 'add-on')) return NO_EDITS;
  return labelEdits(meta, packageScope(row.kind, row.manifestKey), grantKeyOf(row), locale);
}

/**
 * A manifest's label map for a reader: the edit people made of its English,
 * else the map's word in the reader's language, else its English, else any.
 */
export function labelIn(edits: LabelEdits, labels: Readonly<Record<string, string>>, locale: string, id?: string): string | undefined {
  return labelFor(edits, englishOf(labels), pickLabel(labels, locale), id);
}

/**
 * A manifest's label map in the reader's own language, or none: the edit
 * people made of its English, else the map's word in their language (another
 * region of it counts). Never English for a reader of another language.
 */
export function ownLanguageLabel(edits: LabelEdits, labels: Readonly<Record<string, string>>, locale: string): string | undefined {
  return labelFor(edits, englishOf(labels), readerWords(labels, locale));
}

/**
 * The words people changed for a package in one language, for a reader: the
 * given parts merged in order (a later part over an earlier), the edit for
 * every install under the install's own. `public` leaves out AI drafts nobody
 * approved, unless the language shows customers its drafts. Flat keys as the package's `translations/` folder writes them.
 */
export async function packageWords(
  meta: MetaDb,
  scope: string,
  install: string,
  locale: string,
  parts: readonly string[],
  audience: 'staff' | 'public',
): Promise<Record<string, string>> {
  const repo = translationsRepo(meta);
  const stored = storeLocaleOf(bcp47(locale));
  const installs = install === EVERY_INSTALL ? [EVERY_INSTALL] : [EVERY_INSTALL, install];
  const out: Record<string, string> = {};
  const hideDrafts = audience === 'public' && !(await aiDraftsShown(meta, stored));
  for (const part of parts) {
    for (const one of installs) {
      for (const row of await repo.listBundle(stored, part, { scope, install: one })) {
        if (hideDrafts && row.origin === 'ai' && row.approvedAt === null) continue;
        out[row.key] = row.value;
      }
    }
  }
  return out;
}

/**
 * A package's label map with the edit written in for the reader's language,
 * for a screen that picks from the map itself (the automation builder's
 * steps): the map as it came when nobody changed the word, else a copy whose
 * reader's language says what was written here.
 */
export function withEdit<T extends Readonly<Record<string, string>> | undefined>(edits: LabelEdits, labels: T, locale: string): T {
  if (labels === undefined || edits.words.size === 0) return labels;
  const english = englishOf(labels);
  if (english === undefined) return labels;
  const edited = edits.words.get(manifestWordKey(english));
  return edited === undefined ? labels : ({ ...labels, [bcp47(locale)]: edited } as T);
}
