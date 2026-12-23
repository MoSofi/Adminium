// SPDX-License-Identifier: MIT
/**
 * A STATUS PAGE'S PRIVATE LINK: made, given again, replaced, ended.
 *
 * The link is `<public address>/x/status#<token>`. The token is 24 random
 * bytes, and it stands behind `#`, which no browser sends: it is in no access
 * log, no proxy's log and no referrer, and a mail scanner that fetches the
 * address gets an empty page.
 *
 * What is kept is the token's hash, by which the door finds the row, and the
 * token sealed with a key made of the server's secret, so that a second mail
 * and "Copy link" give the same link. A stolen copy of the database opens no
 * page. When the secret was changed or lost, the seal opens nothing any more:
 * the next one who asks is given a new link, and the old one stops.
 *
 * A row has one live link a page. It ends at the first of: the page's `until`
 * (so many days after a moment of the row; while that moment is empty the
 * link works on), a year after it was made, the row being somebody else's
 * than when it was made (nobody's before is not somebody else's), a new link
 * in its place, staff ending it, and the person being erased.
 */
import { createHash, randomBytes } from 'node:crypto';

import { STATUS_LINK_DAYS, STATUS_LINK_DAYS_MAX } from '@adminium/manifest';
import { statusLinksRepo, type MetaDb, type StatusLink } from '@adminium/meta';

import { decryptSecret, deriveKey, encryptSecret } from '../config/secrets.js';
import type { Row } from '../crud/mask.js';
import { readDay, readInstant } from '../crud/moments.js';
import { rowKeyOf } from '../payments/payables.js';
import type { LiveStatusPage } from './pages.js';

const DAY_MS = 86_400_000;
const SALT = 'adminium:status-link:v1';

/** The page every status link opens. */
export const STATUS_PATH = '/x/status';
/** A token as a link carries it. */
export const STATUS_TOKEN = /^[A-Za-z0-9_-]{32}$/;

export const statusTokenHash = (token: string): string => createHash('sha256').update(token, 'utf8').digest('hex');

export const statusUrl = (origin: string, token: string): string => `${origin.replace(/\/+$/, '')}${STATUS_PATH}#${token}`;

/** The token a stored link was made with, or null when this server's secret does not open it. */
function tokenOf(link: Pick<StatusLink, 'sealed' | 'tokenHash'>, secret: string): string | null {
  try {
    const token = decryptSecret(link.sealed, deriveKey(secret, SALT));
    return statusTokenHash(token) === link.tokenHash ? token : null;
  } catch {
    return null;
  }
}

/** Whose row it is, as the page names it; null for a page that names nobody, and for a row that is nobody's. */
export function personKeyOf(live: Pick<LiveStatusPage, 'page'>, row: Row): string | null {
  const held = live.page.person === undefined ? null : row[live.page.person];
  return held === null || held === undefined ? null : String(held);
}

/** When the page of this row closes for good, by its own `until`; null while its moment is empty. */
function untilOf(live: Pick<LiveStatusPage, 'page' | 'table'>, row: Row): number | null {
  const { after, days = STATUS_LINK_DAYS } = live.page.until;
  const held = row[after];
  if (held === null || held === undefined || held === '') return null;
  const whole = live.table.columns.get(after)?.logicalType === 'date';
  const day = whole ? readDay(held) : null;
  // A day counts to its end. A value that is no moment closes the page: a link is never open by mistake.
  const from = whole ? (day === null ? Number.NaN : Date.parse(`${day}T00:00:00Z`) + DAY_MS) : (readInstant(held)?.getTime() ?? Number.NaN);
  return Number.isNaN(from) ? 0 : from + days * DAY_MS;
}

/** When a link of this row stops, as the row stands now. */
export function statusLinkEnds(live: Pick<LiveStatusPage, 'page' | 'table'>, row: Row, createdAt: number): number {
  const until = untilOf(live, row);
  const year = createdAt + STATUS_LINK_DAYS_MAX * DAY_MS;
  return until === null ? year : Math.min(until, year);
}

/**
 * How a stored link stands to this row of this page: `open`; `moved`, when
 * the row is somebody else's than the link was made for; `over` for every
 * other end. A link made while the row was nobody's (a walk-in the desk adds
 * later) goes on with the first person named.
 */
export function statusLinkState(live: LiveStatusPage, row: Row, link: StatusLink, now: number): 'open' | 'moved' | 'over' {
  const same =
    link.installId === live.installId && link.page === live.page.id && link.connectionId === live.connectionId && link.tableName === live.table.id && link.rowKey === rowKeyOf(live.table, row) && now < statusLinkEnds(live, row, link.createdAt);
  if (!same) return 'over';
  return link.personKey === null || link.personKey === personKeyOf(live, row) ? 'open' : 'moved';
}

/**
 * Whether a stored link still opens this row of this page. One made for
 * nobody is noted as the person's the row names now, so that it ends when
 * the row is given to somebody else after them.
 */
export async function statusLinkStands(meta: MetaDb, live: LiveStatusPage, row: Row, link: StatusLink, now: number): Promise<boolean> {
  if (statusLinkState(live, row, link, now) !== 'open') return false;
  const person = personKeyOf(live, row);
  if (link.personKey !== null || person === null) return true;
  return (await statusLinksRepo(meta).claim(link.tokenHash, person))?.personKey === person;
}

export interface StatusLinkDeps {
  meta: MetaDb;
  secret: string;
  now: number;
}

/** A link's token and when it stops, and whether this call made it. */
export interface GivenStatusLink {
  token: string;
  endsAt: number;
  made: boolean;
}

/**
 * The link of one row: the live one, or a new one where there is none, where
 * the old one no longer stands or cannot be read with this server's secret,
 * and where a new one is asked for. Null when the page has closed for this
 * row, so that no link would open it.
 */
export async function giveStatusLink(deps: StatusLinkDeps, live: LiveStatusPage, row: Row, options: { by: string | null; renew?: boolean }): Promise<GivenStatusLink | null> {
  const repo = statusLinksRepo(deps.meta);
  if (statusLinkEnds(live, row, deps.now) <= deps.now) return null;
  const key = { installId: live.installId, page: live.page.id, rowKey: rowKeyOf(live.table, row) };
  let held = await repo.byRow(key);
  if (held !== null && options.renew !== true && (await statusLinkStands(deps.meta, live, row, held, deps.now))) {
    const token = tokenOf(held, deps.secret);
    if (token !== null) return { token, endsAt: statusLinkEnds(live, row, held.createdAt), made: false };
  }
  // Two who ask at once are given one link. A second pass only when the one that landed cannot be read either.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const token = randomBytes(24).toString('base64url');
    const values = { connectionId: live.connectionId, tableName: live.table.id, personKey: personKeyOf(live, row), tokenHash: statusTokenHash(token), sealed: encryptSecret(token, deriveKey(deps.secret, SALT)), createdBy: options.by };
    const landed = await repo.put(key, values, held, deps.now);
    if (landed === null) return null;
    const given = tokenOf(landed, deps.secret);
    if (given !== null && (await statusLinkStands(deps.meta, live, row, landed, deps.now))) return { token: given, endsAt: statusLinkEnds(live, row, landed.createdAt), made: given === token };
    held = landed;
  }
  return null;
}

declare module 'fastify' {
  interface FastifyInstance {
    /** Ends every link of a row's key, as the row is deleted and as one is made: a key may be given again. Never throws. */
    statusLinks: { endForKey(connectionId: string, tableName: string, rowKey: string): Promise<void> };
  }
}
