// SPDX-License-Identifier: MIT
/**
 * WHO A MESSAGE LEAVES OUT (`except` on a producer): whoever a column of the
 * producing row names (its writer), and everybody with a row of the app's own
 * that names both (somebody who hid the writer). Asked when the message is
 * queued, and again when it goes, so a row added while it waited counts.
 */
import type { Except } from '@adminium/manifest';
import { sql, type Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';

export async function leftOut(db: Kysely<SourceDatabase>, view: SnapshotView, rules: readonly Except[] | undefined, record: Row, person: unknown): Promise<boolean> {
  if (rules === undefined || person === null || person === undefined) return false;
  for (const rule of rules) {
    const said = record[rule.is];
    if (said === null || said === undefined) continue;
    if (!('table' in rule)) {
      if (String(said) === String(person)) return true;
      continue;
    }
    const hit = await db
      .selectFrom(view.table(rule.table).id as never)
      .select(sql.lit(1).as('one'))
      .where(sql.ref(rule.person), '=', person as never)
      .where(sql.ref(rule.other), '=', said as never)
      .limit(1)
      .executeTakeFirst();
    if (hit !== undefined) return true;
  }
  return false;
}
