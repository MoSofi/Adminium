// SPDX-License-Identifier: MIT
/**
 * `{{status_link}}`: the private link to the status page of the row a message
 * is about, made as the message goes, for the kinds the outbox names
 * (`outbox.statusLinks`) and for no other.
 *
 * The second message about a row carries the same link as the first, so an
 * old mail still opens. A message whose link would open nothing (the row is
 * gone, the page is off or has closed, strangers cannot reach this server) is
 * not sent, and its row says why. A kind that says `orWithout` goes all the
 * same where strangers cannot reach this server, and there alone: with no link,
 * after every other question was asked, and its row says that it did.
 *
 * Whoever holds the link reads the page, so it goes only to an address the
 * row's own people hold: the person the page names, or the row itself. A page
 * that names nobody goes to whoever its row links. A message to an address
 * somebody typed (their own), to a setting's, to somebody else the row links
 * (a supplier), or to somebody the row belonged to before, is not sent either.
 */
import { statusLinkColumn, type Outbox, type StatusLinkKind, type StatusPage } from '@adminium/manifest';
import type { MetaDb } from '@adminium/meta';
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { fetchByPk } from '../crud/records.js';
import { doorShutWhy, mailDoorReach, type MailDoorReachFacts } from '../email/door-reach.js';
import { giveStatusLink, STATUS_PATH, statusLinkEnds, statusUrl } from '../status/links.js';
import { statusPageFor, type LiveStatusPage } from '../status/pages.js';
import { referenced } from './recipient.js';

export const STATUS_LINK_SKIPS = {
  noRow: 'Not sent: the message names no row its status link could open',
  off: 'Not sent: the status page its link opens is switched off',
  closed: 'Not sent: the status page of its row has closed',
  otherAddress: 'Not sent: a status link goes only to the address of the person its row names',
} as const;

/** A message whose link would open for nobody, with the reason the page's own door gives. */
export const statusLinkShut = (why: string): string => `Not sent: its status link would open for nobody, because ${why}`;

const WITHOUT = 'Sent without its status link: it would open for nobody, because ';

/** What the row of a message that went without its link says, beside `sent`. */
export const statusLinkWithout = (why: string): string => `${WITHOUT}${why}`;

/** Whether the error column of a row says only that: the message went. */
export const wentWithoutLink = (error: unknown): boolean => typeof error === 'string' && error.startsWith(WITHOUT);

interface StatusManifest {
  statusPages?: readonly StatusPage[] | undefined;
  outbox?: Outbox | undefined;
  requiredSchema?: { tables: readonly { ref: string; columns: readonly { ref: string }[] }[] } | undefined;
}

/** What the outbox says of a kind's status link; undefined for a kind that carries none. */
export function statusLinkKind(manifest: unknown, kind: string): StatusLinkKind | undefined {
  return (manifest as StatusManifest).outbox?.statusLinks?.find((entry) => entry.kind === kind);
}

/** The row that holds the address a message goes to. */
export interface AddressHolder {
  table: string;
  id: unknown;
}

/** Whether a row holding the address is the page's own row, or its person: the one the page names, or for a page that names none, one the row links. */
function isOfRow(view: SnapshotView, live: LiveStatusPage, row: Row, holder: AddressHolder): boolean {
  const same = (held: unknown) => held !== null && held !== undefined && String(held) === String(holder.id);
  if (holder.table === live.table.id) return same(row[live.table.primaryKey[0]!]);
  const { person } = live.page;
  if (person !== undefined) return referenced(view, live.table.id, person) === holder.table && same(row[person]);
  return view.model.relations.some((relation) => relation.through === null && relation.from.tableId === live.table.id && relation.from.columns.length === 1 && relation.to.tableId === holder.table && same(row[relation.from.columns[0]!]));
}

/** The status link one message carries, why it goes without one (`orWithout`), or why it is not sent. */
export async function statusLinkFor(
  ctx: { meta: MetaDb; secret: string; db: Kysely<SourceDatabase>; view: SnapshotView; now: number; reach: MailDoorReachFacts },
  input: {
    installId: string;
    manifest: unknown;
    entry: StatusLinkKind;
    message: Row;
    /** Every row the address was read from; none for one somebody typed, or a setting's. */
    holders: readonly AddressHolder[];
    /** A test of the mail, sent to staff: it says where the link would be, and opens nobody's page. */
    rehearsal: boolean;
  },
): Promise<{ link: string } | { without: string } | { skip: string }> {
  const door = await mailDoorReach(ctx.meta, ctx.reach);
  const shut = doorShutWhy(door);
  // Where the link would open; null while nobody could open it, for the reason in `without`.
  const origin = shut === null ? door.origin : null;
  const without = shut ?? 'this server has no public address';
  if (origin === null && input.entry.orWithout !== true) return { skip: statusLinkShut(without) };
  if (input.rehearsal) return origin === null ? { without } : { link: `${origin.replace(/\/+$/, '')}${STATUS_PATH}` };
  const manifest = input.manifest as StatusManifest;
  const found = statusLinkColumn(manifest, input.entry, { column: (table, column) => manifest.requiredSchema?.tables.find((one) => one.ref === table)?.columns.find((one) => one.ref === column) as never });
  const key = 'why' in found ? undefined : input.message[found.column];
  if (key === null || key === undefined) return { skip: STATUS_LINK_SKIPS.noRow };
  const live = await statusPageFor({ meta: ctx.meta, viewFor: () => Promise.resolve(ctx.view) }, { installId: input.installId, page: input.entry.page });
  if (live === null) return { skip: STATUS_LINK_SKIPS.off };
  const row = await fetchByPk(ctx.db, live.table, { [live.table.primaryKey[0]!]: key });
  if (row === undefined) return { skip: STATUS_LINK_SKIPS.noRow };
  if (input.holders.length === 0 || !input.holders.every((holder) => isOfRow(ctx.view, live, row, holder))) return { skip: STATUS_LINK_SKIPS.otherAddress };
  // Nobody could open it, so none is made; a page that has closed stops the message as it does anywhere.
  if (origin === null) return statusLinkEnds(live, row, ctx.now) <= ctx.now ? { skip: STATUS_LINK_SKIPS.closed } : { without };
  const given = await giveStatusLink({ meta: ctx.meta, secret: ctx.secret, now: ctx.now }, live, row, { by: null });
  return given === null ? { skip: STATUS_LINK_SKIPS.closed } : { link: statusUrl(origin, given.token) };
}
