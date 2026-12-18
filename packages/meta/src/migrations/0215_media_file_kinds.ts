// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0215 — a saved upload list takes captions and a phone's recordings.
 *
 * `files.allowedTypes` is the security boundary every upload passes: a type
 * not on it is refused whatever a column takes. A new install reads the
 * registry's default, which names `m4a` (audio alone in an MP4 box) and `vtt`
 * (a video's captions) from this release. An install whose owner saved the
 * list keeps their row, so it would never take either: a school's captions
 * file and a student's voice memo would be refused by a list nobody chose to
 * narrow that way.
 *
 * So each is added to a SAVED list explicitly, and only where the list
 * already takes its nearest kin: `m4a` where it takes MP3, `vtt` where it
 * takes plain text. An owner who struck audio or text off keeps it struck.
 * A list with no row (the default) is not touched; a value that is not a
 * list of names is left as it is.
 */
import { sql, type Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';

/** Each new kind, with the kind a list must already take for it to be added. */
export const MEDIA_KIND_KIN = [
  { kind: 'm4a', kin: 'mp3' },
  { kind: 'vtt', kin: 'text' },
] as const;

/** The list with the new kinds its kin lets in, or null when nothing changes. */
export function widenedTypes(value: unknown): string[] | null {
  if (!Array.isArray(value) || !value.every((entry) => typeof entry === 'string')) return null;
  const list = value as string[];
  const added = MEDIA_KIND_KIN.filter(({ kind, kin }) => list.includes(kin) && !list.includes(kind)).map(({ kind }) => kind);
  return added.length === 0 ? null : [...list, ...added];
}

export async function up(db: Kysely<unknown>, _c: ColumnHelpers, now: number = Date.now()): Promise<void> {
  const settings = metaTable('settings');
  const held = await sql<{ value: unknown }>`SELECT ${sql.ref('value')} FROM ${sql.table(settings)} WHERE ${sql.ref('key')} = ${'files.allowedTypes'}`.execute(db);
  const raw = held.rows[0]?.value;
  if (raw === undefined || raw === null) return;
  // Text on SQLite; already decoded by the Postgres and MySQL drivers.
  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return;
    }
  }
  const widened = widenedTypes(parsed);
  if (widened === null) return;
  await sql`UPDATE ${sql.table(settings)} SET ${sql.ref('value')} = ${JSON.stringify(widened)}, updated_at = ${now} WHERE ${sql.ref('key')} = ${'files.allowedTypes'}`.execute(db);
}
