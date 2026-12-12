// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHETHER A LANGUAGE SHOWS CUSTOMERS THE WORDS A MODEL DRAFTED that nobody
 * approved yet: a switch per language, off unless a person turns it on
 * (Studio › Translations › Languages). Staff always see the drafts; a page a
 * customer reads shows them only where the switch is on.
 *
 * Read for every public word lookup, so it is kept per meta store under the
 * words' version, which the switch moves.
 */
import { localesRepo, readI18nVersion, type MetaDb } from '@adminium/meta';

const memos = new WeakMap<MetaDb, { version: number; shown: Map<string, boolean> }>();

/** Whether customers see the AI drafts in `locale` (as the store files it: `pl_PL`). */
export async function aiDraftsShown(meta: MetaDb, locale: string): Promise<boolean> {
  const version = await readI18nVersion(meta.db);
  let memo = memos.get(meta);
  if (memo === undefined || memo.version !== version) memos.set(meta, (memo = { version, shown: new Map() }));
  const held = memo.shown.get(locale);
  if (held !== undefined) return held;
  const shown = (await localesRepo(meta).get(locale))?.aiDrafts ?? false;
  memo.shown.set(locale, shown);
  return shown;
}
