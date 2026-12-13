// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0178 — mailboxes read with a Microsoft or Google sign-in.
 *
 * - `mailbox_apps`: the owner's own app at Microsoft or Google, one per
 *   provider, which every mailbox of that provider signs in through. Its
 *   client secret is sealed and never read back out to a screen.
 * - `mailbox_sign_ins`: a sign-in in progress. Kept in the database so it
 *   survives a restart, and so the provider's return (often in another
 *   browser, from the desktop app) finds it. It holds the state's hash and a
 *   sealed PKCE verifier, never the client secret, and keeps how it ended
 *   until it expires, so the screen that started it can ask.
 * - three columns on `mailboxes`: the provider's stable id for the account
 *   (`subject`), where reading stands in the provider's own terms (`cursor`:
 *   a Graph delta link or a Gmail history id), and when the provider ends the
 *   sign-in by itself (`sign_in_ends_at`, Google's 7 days for an app still in
 *   testing). For these mailboxes `sealed_secret` holds the sealed tokens and
 *   `username` the address that signed in.
 * - `mail_send_grants`: the server's own mail going out through a Microsoft or
 *   Google sign-in instead of an SMTP password. One row at most. Its own
 *   sign-in and its own tokens, apart from any mailbox's: a grant to send is
 *   never a grant to read, nor the other way round. `email.smtp` names the
 *   provider; the tokens are only here, sealed, and never in a config export.
 *
 * A sign-in's person is a named, table-level foreign key, CASCADE: a sign-in
 * started by someone who is gone can never be finished. The app's is SET NULL.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists, createIndexUnlessMade } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const mailboxes = metaTable('mailboxes');
  if (!(await columnExists(db, c.dialect, mailboxes, 'subject'))) await db.schema.alterTable(mailboxes).addColumn('subject', c.str(255)).execute();
  if (!(await columnExists(db, c.dialect, mailboxes, 'cursor'))) await db.schema.alterTable(mailboxes).addColumn('cursor', c.text).execute();
  if (!(await columnExists(db, c.dialect, mailboxes, 'sign_in_ends_at'))) await db.schema.alterTable(mailboxes).addColumn('sign_in_ends_at', c.ts).execute();

  const apps = metaTable('mailbox_apps');
  await db.schema
    .createTable(apps)
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    // `microsoft` or `google`.
    .addColumn('provider', c.str(16), (col) => col.notNull())
    .addColumn('revision', c.int, (col) => col.notNull())
    .addColumn('client_id', c.str(255), (col) => col.notNull())
    .addColumn('sealed_secret', c.text, (col) => col.notNull())
    // `work` or `personal` at Microsoft; `any` at Google.
    .addColumn('audience', c.str(16), (col) => col.notNull())
    // The directory a work app signs in through: its id or domain.
    .addColumn('tenant', c.str(128))
    .addColumn('created_by', c.id)
    .addColumn('created_at', c.ts, (col) => col.notNull())
    .addColumn('updated_at', c.ts, (col) => col.notNull())
    .addForeignKeyConstraint('fk_adminium_mailbox_apps_created_by', ['created_by'], metaTable('users'), ['id'], (cb) => cb.onDelete('set null'))
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'uq_adminium_mailbox_apps_provider', apps, ['provider'], { unique: true });

  const signIns = metaTable('mailbox_sign_ins');
  await db.schema
    .createTable(signIns)
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('state_hash', c.str(64), (col) => col.notNull())
    .addColumn('provider', c.str(16), (col) => col.notNull())
    // `read` (a mailbox) or `send` (the server's own mail going out).
    .addColumn('purpose', c.str(8), (col) => col.notNull())
    // The mailbox signed in again; null for a new one.
    .addColumn('mailbox_id', c.id)
    .addColumn('address', c.str(254), (col) => col.notNull())
    .addColumn('shared', c.bool, (col) => col.notNull())
    .addColumn('verifier_sealed', c.text, (col) => col.notNull())
    // The address the sign-in was started with: the exchange repeats it exactly.
    .addColumn('redirect_uri', c.str(2048), (col) => col.notNull())
    .addColumn('created_by', c.id, (col) => col.notNull())
    // How it ended, once it has: a stable word, the address that signed in, the mailbox it made or signed in again.
    .addColumn('outcome', c.str(24))
    .addColumn('outcome_address', c.str(254))
    .addColumn('outcome_mailbox', c.id)
    .addColumn('expires_at', c.ts, (col) => col.notNull())
    .addColumn('created_at', c.ts, (col) => col.notNull())
    .addForeignKeyConstraint('fk_adminium_mailbox_sign_ins_created_by', ['created_by'], metaTable('users'), ['id'], (cb) => cb.onDelete('cascade'))
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'uq_adminium_mailbox_sign_ins_state', signIns, ['state_hash'], { unique: true });
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_mailbox_sign_ins_expires', signIns, ['expires_at']);

  const grants = metaTable('mail_send_grants');
  await db.schema
    .createTable(grants)
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('provider', c.str(16), (col) => col.notNull())
    // The account that signed in: the address mail goes out as.
    .addColumn('account', c.str(254), (col) => col.notNull())
    // The provider's stable id for it.
    .addColumn('subject', c.str(255), (col) => col.notNull())
    .addColumn('sealed_tokens', c.text, (col) => col.notNull())
    .addColumn('sign_in_ends_at', c.ts)
    // Why sending stopped (`signed-out`, `app-refused`), and since when; null while it goes.
    .addColumn('error', c.str(24))
    .addColumn('error_at', c.ts)
    .addColumn('created_by', c.id)
    .addColumn('created_at', c.ts, (col) => col.notNull())
    .addColumn('updated_at', c.ts, (col) => col.notNull())
    .addForeignKeyConstraint('fk_adminium_mail_send_grants_created_by', ['created_by'], metaTable('users'), ['id'], (cb) => cb.onDelete('set null'))
    .execute();
}
