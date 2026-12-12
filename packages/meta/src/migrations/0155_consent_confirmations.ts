// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0155 — a public tick waiting for its confirmation (double opt-in).
 *
 * One row per tick an app's public entry holds for a click in a mail
 * (`publicAccess[].consent.confirm`): whose it is (the person's row, and their
 * address's keyed hash under a version of the consent keys, never the address),
 * the purpose, the row the tick was on and its column, and what the consent log
 * will keep once it is confirmed: the sentence shown in the language shown, its
 * version, the network address and the browser of the tick itself. Then the
 * mail's moment, and, once the person presses Confirm, when and from what
 * browser. The link in the mail names the row and nothing else; the yes itself
 * is a row of the consent log, with `confirmed_at`.
 *
 * Deleted with the person when they are erased, and by the sweep once a tick
 * nobody confirmed is past its link's thirty days.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { createIndexUnlessMade } from './probe.js';

/** As long as the consent log's person table and key. */
export const CONSENT_CONFIRMATION_KEY_MAX = 200;
/** A column name of the row the tick was on. */
export const CONSENT_CONFIRMATION_COLUMN_MAX = 128;
/** The form's name, as the consent log keeps it (`app:table`). */
export const CONSENT_CONFIRMATION_DETAIL_MAX = 255;
/** The sentence shown beside the box (the manifest's own limit). */
export const CONSENT_CONFIRMATION_WORDING_MAX = 500;

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const confirmations = metaTable('consent_confirmations');
  await db.schema
    .createTable(confirmations)
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('connection_id', c.id, (col) => col.notNull())
    .addColumn('person_table', c.str(CONSENT_CONFIRMATION_KEY_MAX), (col) => col.notNull())
    .addColumn('person_key', c.str(CONSENT_CONFIRMATION_KEY_MAX), (col) => col.notNull())
    .addColumn('address_hash', c.str(64), (col) => col.notNull())
    .addColumn('key_version', c.int, (col) => col.notNull())
    .addColumn('purpose', c.str(16), (col) => col.notNull())
    .addColumn('entry_table', c.str(CONSENT_CONFIRMATION_KEY_MAX))
    .addColumn('entry_key', c.str(CONSENT_CONFIRMATION_KEY_MAX))
    .addColumn('entry_column', c.str(CONSENT_CONFIRMATION_COLUMN_MAX))
    .addColumn('detail', c.str(CONSENT_CONFIRMATION_DETAIL_MAX))
    .addColumn('wording', c.str(CONSENT_CONFIRMATION_WORDING_MAX), (col) => col.notNull())
    .addColumn('wording_version', c.str(40), (col) => col.notNull())
    .addColumn('language', c.str(35), (col) => col.notNull())
    .addColumn('ip', c.str(64))
    .addColumn('user_agent', c.str(512))
    .addColumn('state', c.str(12), (col) => col.notNull())
    .addColumn('ticked_at', c.ts, (col) => col.notNull())
    .addColumn('sent_at', c.ts)
    .addColumn('confirmed_at', c.ts)
    .addColumn('confirmed_ip', c.str(64))
    .addColumn('confirmed_user_agent', c.str(512))
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_consent_confirmations_person', confirmations, ['connection_id', 'person_table', 'person_key']);
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_consent_confirmations_address', confirmations, ['address_hash', 'key_version']);
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_consent_confirmations_state', confirmations, ['state', 'ticked_at']);
}
