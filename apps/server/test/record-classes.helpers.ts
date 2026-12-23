// SPDX-License-Identifier: MIT
/** What the nightly pass over record classes remembers between nights, for tests that play several of them at one moment. */
import { settingsRepo, type MetaDb } from '@adminium/meta';

const STARTS = 'retention.recordClassStarts';

/** Forgets what was counted and when a class was looked at: the next night is a class's first. */
export const forgetStarts = (meta: MetaDb): Promise<unknown> => settingsRepo(meta).set(STARTS, {}, { updatedBy: null });

/** What is remembered of every class, by `<connection>/<app>/<class>`. */
export const startsOf = (meta: MetaDb) => settingsRepo(meta).get(STARTS);

/** The day a waiting class was given has come. */
export async function weekIsOver(meta: MetaDb): Promise<void> {
  const today = new Date().toISOString().slice(0, 10);
  await settingsRepo(meta).set(STARTS, Object.fromEntries(Object.entries(await startsOf(meta)).map(([name, one]) => [name, { ...one, from: one.from > today ? today : one.from }])), { updatedBy: null });
}
