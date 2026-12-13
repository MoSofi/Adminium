// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0180 — which server's sender checks a mailbox's mail can be judged by.
 *
 * A receiving server writes its verdict on a mail's sender into an
 * `Authentication-Results` header under its own name, and anyone can write
 * the same header into the mail they send. So a verdict is believed only under
 * the name this mailbox's own server is known to write. That name is learnt
 * from the plain test mail ("Send a test"), which this server sent itself, so
 * it carried no such header when it left.
 *
 * Three columns on `mailboxes`:
 *   - `sender_check`: what the last test mail showed, `found`, `none` (no
 *     header), `no-dmarc` (a header with no DMARC verdict) or `unclear` (more
 *     than one, or one that cannot be read); null before any test;
 *   - `sender_check_server`: the server's name, set only with `found`;
 *   - `sender_check_at`: when the test mail was read.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const mailboxes = metaTable('mailboxes');
  if (!(await columnExists(db, c.dialect, mailboxes, 'sender_check'))) await db.schema.alterTable(mailboxes).addColumn('sender_check', c.str(16)).execute();
  if (!(await columnExists(db, c.dialect, mailboxes, 'sender_check_server'))) await db.schema.alterTable(mailboxes).addColumn('sender_check_server', c.str(255)).execute();
  if (!(await columnExists(db, c.dialect, mailboxes, 'sender_check_at'))) await db.schema.alterTable(mailboxes).addColumn('sender_check_at', c.ts).execute();
}
