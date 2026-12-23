// SPDX-License-Identifier: MIT
/** What the nightly pass over record classes remembers between nights, for tests that play several of them at one moment. */
import { settingsRepo, type MetaDb } from '@adminium/meta';

const STARTS = 'retention.recordClassStarts';

/** Forgets what was counted and said, and when a class was looked at: the next night is a class's first. */
export async function forgetStarts(meta: MetaDb): Promise<void> {
  await settingsRepo(meta).set(STARTS, {}, { updatedBy: null });
  await meta.db.deleteFrom('adminium_records_said').execute();
}

/** What is remembered of every class, by `<connection>/<app>/<class>`. */
export const startsOf = (meta: MetaDb) => settingsRepo(meta).get(STARTS);

/** The day of everything that was said has come, and every class has stood for its week. */
export async function weekIsOver(meta: MetaDb, at = Date.now()): Promise<void> {
  const today = new Date(at).toISOString().slice(0, 10);
  const by = (day: string): string => (day > today ? today : day);
  await settingsRepo(meta).set(STARTS, Object.fromEntries(Object.entries(await startsOf(meta)).map(([name, one]) => [name, { ...one, from: by(one.from), ...(one.free === undefined ? {} : { free: by(one.free) }) }])), { updatedBy: null });
  await meta.db.updateTable('adminium_records_said').set({ goesOn: today }).where('goesOn', '>', today).execute();
}

/** The apps were installed long ago: what falls due goes the same night from the first look on. */
export const longInstalled = (meta: MetaDb, at = Date.now()): Promise<unknown> => meta.db.updateTable('adminium_manifests').set({ updatedAt: at - 400 * 86_400_000 }).execute();
