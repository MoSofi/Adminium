// SPDX-License-Identifier: MIT
/**
 * `{{status_link}}`: the private link to the status page of the row a message
 * is about, made as the message goes, for the kinds the outbox names
 * (`outbox.statusLinks`) and for no other.
 *
 * The second message about a row carries the same link as the first, so an
 * old mail still opens. A message whose link would open nothing (the row is
 * gone, the page is off or has closed, the server has no public address) is
 * not sent, and its row says why.
 */
import { statusLinkColumn, type Outbox, type StatusLinkKind, type StatusPage } from '@adminium/manifest';
import type { MetaDb } from '@adminium/meta';
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { fetchByPk } from '../crud/records.js';
import { storedPublicOrigin } from '../email/door-reach.js';
import { giveStatusLink, STATUS_PATH, statusUrl } from '../status/links.js';
import { statusPageFor } from '../status/pages.js';

export const STATUS_LINK_SKIPS = {
  noRow: 'Not sent: the message names no row its status link could open',
  off: 'Not sent: the status page its link opens is switched off',
  closed: 'Not sent: the status page of its row has closed',
  noOrigin: 'Not sent: this server has no public address for the status link (set it in Settings)',
} as const;

interface StatusManifest {
  statusPages?: readonly StatusPage[] | undefined;
  outbox?: Outbox | undefined;
  requiredSchema?: { tables: readonly { ref: string; columns: readonly { ref: string }[] }[] } | undefined;
}

/** What the outbox says of a kind's status link; undefined for a kind that carries none. */
export function statusLinkKind(manifest: unknown, kind: string): StatusLinkKind | undefined {
  return (manifest as StatusManifest).outbox?.statusLinks?.find((entry) => entry.kind === kind);
}

/** The status link one message carries, or why it is not sent. */
export async function statusLinkFor(
  ctx: { meta: MetaDb; secret: string; db: Kysely<SourceDatabase>; view: SnapshotView; now: number },
  input: {
    installId: string;
    manifest: unknown;
    entry: StatusLinkKind;
    message: Row;
    /** A test of the mail, sent to staff: it says where the link would be, and opens nobody's page. */
    rehearsal: boolean;
  },
): Promise<{ link: string } | { skip: string }> {
  const origin = await storedPublicOrigin(ctx.meta);
  if (origin === null) return { skip: STATUS_LINK_SKIPS.noOrigin };
  if (input.rehearsal) return { link: `${origin.replace(/\/+$/, '')}${STATUS_PATH}` };
  const manifest = input.manifest as StatusManifest;
  const found = statusLinkColumn(manifest, input.entry, { column: (table, column) => manifest.requiredSchema?.tables.find((one) => one.ref === table)?.columns.find((one) => one.ref === column) as never });
  const key = 'why' in found ? undefined : input.message[found.column];
  if (key === null || key === undefined) return { skip: STATUS_LINK_SKIPS.noRow };
  const live = await statusPageFor({ meta: ctx.meta, viewFor: () => Promise.resolve(ctx.view) }, { installId: input.installId, page: input.entry.page });
  if (live === null) return { skip: STATUS_LINK_SKIPS.off };
  const row = await fetchByPk(ctx.db, live.table, { [live.table.primaryKey[0]!]: key });
  if (row === undefined) return { skip: STATUS_LINK_SKIPS.noRow };
  const given = await giveStatusLink({ meta: ctx.meta, secret: ctx.secret, now: ctx.now }, live, row, { by: null });
  return given === null ? { skip: STATUS_LINK_SKIPS.closed } : { link: statusUrl(origin, given.token) };
}
