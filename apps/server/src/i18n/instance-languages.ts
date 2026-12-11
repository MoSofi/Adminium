// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The languages this server offers, as a package reads them: each one's tag, its own name, its direction and the
 * plural categories its words are written with. Built-in languages come from the compiled registry, a language made
 * here from its row; a switched-off one is left out. The order is the pickers' (`sortOrder`, then the locale id).
 */
import { LOCALES, isBuiltinLocaleId, tagFromLocaleId } from '@adminium/i18n';
import { localesRepo, type LocaleRow, type MetaDb } from '@adminium/meta';

export interface InstanceLanguage {
  /** BCP 47, as a package's words are filed (`de-DE`). */
  tag: string;
  /** The language's name in itself (`Deutsch`). */
  name: string;
  dir: 'ltr' | 'rtl';
  /** The plural categories its words take (`one`, `other`…), from `Intl.PluralRules`. */
  plurals: string[];
}

export interface InstanceLanguages {
  languages: InstanceLanguage[];
  /** Every shipped language on, none made here, none moved: what a package already has without being told. */
  shipped: boolean;
}

/** At most this many languages ride in a skin or a site. */
export const PACKAGE_LANGUAGES_MAX = 16;

/** CLDR's order: `Intl` gives the categories in no order of its own. */
const PLURAL_ORDER = ['zero', 'one', 'two', 'few', 'many', 'other'];
const inOrder = (categories: readonly string[]): string[] => [...categories].sort((a, b) => PLURAL_ORDER.indexOf(a) - PLURAL_ORDER.indexOf(b));

function pluralsOf(tag: string): string[] {
  try {
    return inOrder(new Intl.PluralRules(tag).resolvedOptions().pluralCategories);
  } catch {
    return ['other'];
  }
}

/** The rows of the locale table laid over the compiled registry. Pure: the store is read by the caller. */
export function languagesOf(rows: readonly LocaleRow[]): InstanceLanguages {
  const byLocale = new Map(rows.map((row) => [row.locale, row]));
  const all: { id: string; sortOrder: number; enabled: boolean; language: InstanceLanguage }[] = [];
  for (const compiled of LOCALES) {
    const row = byLocale.get(compiled.id);
    all.push({ id: compiled.id, sortOrder: row?.sortOrder ?? 0, enabled: row?.enabled ?? true, language: { tag: compiled.tag, name: compiled.native, dir: compiled.dir, plurals: pluralsOf(compiled.tag) } });
  }
  for (const row of rows) {
    if (row.isBuiltin || isBuiltinLocaleId(row.locale)) continue;
    const tag = tagFromLocaleId(row.locale);
    all.push({ id: row.locale, sortOrder: row.sortOrder, enabled: row.enabled, language: { tag, name: row.native ?? row.locale, dir: row.dir ?? 'ltr', plurals: row.pluralCategories === null ? pluralsOf(row.intlTag ?? tag) : inOrder(row.pluralCategories) } });
  }
  all.sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
  const shipped = all.every((one) => (isBuiltinLocaleId(one.id) ? one.enabled && one.sortOrder === 0 : !one.enabled));
  return { languages: all.filter((one) => one.enabled).map((one) => one.language), shipped };
}

export async function instanceLanguages(meta: MetaDb): Promise<InstanceLanguages> {
  return languagesOf(await localesRepo(meta).list());
}

/**
 * Which languages a skin or a site carries: its own first, then this server's that have words for it, in the
 * server's order, up to the limit; the rest are left out, and named so Translations can say so.
 */
export function packageLanguages(own: readonly string[], server: readonly string[], hasWords: (tag: string) => boolean, max: number = PACKAGE_LANGUAGES_MAX): { carried: string[]; leftOut: string[] } {
  const carried = [...new Set(own)].slice(0, max);
  const leftOut: string[] = [];
  for (const tag of server) {
    if (carried.includes(tag) || !hasWords(tag)) continue;
    if (carried.length < max) carried.push(tag);
    else leftOut.push(tag);
  }
  return { carried, leftOut };
}
