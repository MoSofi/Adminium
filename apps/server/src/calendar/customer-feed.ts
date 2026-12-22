// SPDX-License-Identifier: MIT
/**
 * A PERSON'S OWN CALENDAR FEED: the third kind beside a team member's
 * bookings (`feed.ts`) and their leave. The sign-in entry of an app's key
 * names it (`publicAccess[].calendar`); a signed-in person who proved their
 * mailbox asks for their link, renews it or stops it (`routes/public`), and a
 * calendar service fetches it at the same address as the other two kinds.
 *
 * The link is a bearer key a service keeps for as long as it lives, so, as the
 * staff feeds:
 *  - it is sealed and names the app, the person's row, a digest of the address
 *    on it and the nonce their feed holds now: renew or stop, and the old link
 *    opens nothing; a row that comes to hold another address opens nothing;
 *  - every reason a link opens nothing answers the same;
 *  - a row the person could not read in the app now is not in it: where a list
 *    of the table is open only to holders, the feed asks what they hold on
 *    every fetch (`feed-gate.ts`);
 *  - an entry carries the row's title, its times and its place, nothing else:
 *    no other person's name (the install refuses a personal column), no link.
 */
import { createHash } from 'node:crypto';

import { appTablesRepo, calendarFeedsRepo, manifestsRepo, settingsRepo, type MetaDb } from '@adminium/meta';
import type { CustomerFeed } from '@adminium/manifest';
import type { Kysely } from 'kysely';

import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { wallTimesAsInstants } from '../crud/instants.js';
import { compileFilter } from '../crud/filters.js';
import { fetchByPk } from '../crud/records.js';
import { bindWriteValue } from '../crud/write-values.js';
import { mailLinkKeys } from '../email/link-keys.js';
import { openLink, sealLink } from '../email/sealed-link.js';
import { tableIdIn } from '../installs/table-id.js';
import { walkHops } from '../outbox/each.js';
import { settingReader } from '../outbox/timing.js';
import { pkOfRowKey } from '../payments/payables.js';
import type { ResolvedKey } from '../public-api/resolve.js';
import { addressDigest } from '../reviews/link.js';
import { FEED_DAYS_AHEAD, FEED_DAYS_BACK, FEED_MAX_ENTRIES } from './feed.js';
import { feedGateOf } from './feed-gate.js';
import { feedFile, type CalendarEvent } from './ics.js';

const KIND = 'customer-feed';
const DAY_MS = 86_400_000;
/** The nonce's table name in `adminium_calendar_feeds`: `@` is in no table's id, so it is never a booked table's. */
const NONCE_TABLE = (identity: string) => `@customer:${identity}`.slice(0, 200);

export interface CustomerFeedClaim {
  install: string;
  app: string;
  connection: string;
  /** The sign-in table's real id, and the person's row key in it. */
  table: string;
  row: string;
  /** A digest of the address on that row when the link was made. */
  address: string;
  nonce: string;
}

export function makeCustomerFeedToken(key: string, claim: CustomerFeedClaim): string {
  return sealLink(key, KIND, { v: 1, ...claim });
}

export function readCustomerFeedToken(keys: readonly string[], install: string, token: unknown): CustomerFeedClaim | null {
  const read = openLink(keys, KIND, token);
  if (read === null || read['v'] !== 1 || read['install'] !== install) return null;
  const { app, connection, table, row, address, nonce } = read;
  if (typeof app !== 'string' || typeof connection !== 'string' || typeof table !== 'string' || typeof row !== 'string' || typeof address !== 'string' || typeof nonce !== 'string') return null;
  return { install, app, connection, table, row, address, nonce };
}

const NO_SECRETS = {
  encrypt: (): string => {
    throw new Error('reading an app for its feed never stores a credential');
  },
  decrypt: (): string => {
    throw new Error('reading an app for its feed never reads a credential');
  },
};

export interface CustomerFeedDeps {
  meta: MetaDb;
  secret: string;
  manager: ConnectionManager;
  viewFor: (connectionId: string) => Promise<SnapshotView | null>;
  /** The key the app's customers read with on this database, resolved as the public API does; null when there is none. */
  customerKeyOf: (app: string, connectionId: string) => Promise<ResolvedKey | null>;
  now?: (() => number) | undefined;
}

/** The installed app's feed for its sign-in table `identity` (a real id), its tables real: null when the app names none, or is not installed. */
export async function customerFeedOf(deps: Pick<CustomerFeedDeps, 'meta'>, view: SnapshotView, connection: string, app: string, identity: string): Promise<{ feed: CustomerFeed; email: string } | null> {
  const installed = await manifestsRepo(deps.meta, NO_SECRETS).findInScope(app, connection);
  if (installed === null || installed.row.status !== 'installed' || installed.row.connectionId !== connection) return null;
  const names = await appTablesRepo(deps.meta).realNames(connection, app);
  const realId = (ref: string): string => {
    const real = names[ref];
    return real === undefined ? ref : tableIdIn(view.model, real);
  };
  const entries = ((installed.document as { publicAccess?: unknown[] } | undefined)?.publicAccess ?? []) as { table?: string; calendar?: CustomerFeed; claim?: { email?: string; by?: string } }[];
  const entry = entries.find((one) => one.calendar !== undefined && typeof one.table === 'string' && realId(one.table) === identity && one.claim !== undefined && one.claim.by !== 'token');
  if (entry?.calendar === undefined || typeof entry.claim?.email !== 'string') return null;
  const feed = entry.calendar;
  return {
    email: entry.claim.email,
    feed: {
      ...feed,
      table: realId(feed.table),
      through: feed.through.map((hop) => ({ ...hop, table: realId(hop.table) })),
      ...(feed.name === undefined ? {} : { name: { ...feed.name, table: realId(feed.name.table) } }),
    },
  };
}

/** The nonce of a person's feed: made the first time it is asked for (`ensure`), renewed, or stopped. */
export function customerFeedNonces(meta: MetaDb) {
  const repo = calendarFeedsRepo(meta);
  const key = (input: { connection: string; app: string; table: string; row: string }) => ({ connectionId: input.connection, appKey: input.app, tableName: NONCE_TABLE(input.table), rowKey: input.row });
  return {
    ensure: (input: { connection: string; app: string; table: string; row: string }, at: number) => repo.ensure(key(input), at),
    renew: (input: { connection: string; app: string; table: string; row: string }, at: number) => repo.renew(key(input), null, at),
    stop: (input: { connection: string; app: string; table: string; row: string }) => repo.deleteFor(key(input)),
    nonceOf: (input: { connection: string; app: string; table: string; row: string }) => repo.nonceOf(key(input)),
  };
}

/** A moment as read back from any engine. */
function instant(value: unknown): Date | null {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === 'number') return Number.isFinite(value) ? new Date(value) : null;
  const text = String(value);
  const parsed = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(text) ? text : `${text.replace(' ', 'T')}Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function tableOf(view: SnapshotView, id: string): ResolvedTable | null {
  try {
    return view.table(id);
  } catch {
    return null;
  }
}

/** The feed's text and its version tag, or null for a link that opens nothing. */
export async function renderCustomerFeed(deps: CustomerFeedDeps, token: string): Promise<{ body: string; etag: string } | null> {
  const install = await settingsRepo(deps.meta).get('system.instanceId');
  if (typeof install !== 'string' || install === '') return null;
  const claim = readCustomerFeedToken(await mailLinkKeys(deps.meta, deps.secret).feedAll(), install, token);
  if (claim === null) return null;
  const view = await deps.viewFor(claim.connection);
  if (view === null) return null;
  const found = await customerFeedOf(deps, view, claim.connection, claim.app, claim.table);
  if (found === null) return null;
  const held = await customerFeedNonces(deps.meta).nonceOf({ connection: claim.connection, app: claim.app, table: claim.table, row: claim.row });
  if (held === null || held !== claim.nonce) return null;
  const people = tableOf(view, claim.table);
  const rowsTable = tableOf(view, found.feed.table);
  if (people === null || rowsTable === null || rowsTable.primaryKey.length !== 1) return null;
  const pk = pkOfRowKey(people, claim.row);
  if (pk === null) return null;
  const { db, dialect } = await deps.manager.data(claim.connection);
  const person = await fetchByPk(db, people, pk);
  if (person === undefined) return null;
  // The person it was made for: a row that holds another address now opens nothing.
  const own = person[found.email];
  if (typeof own !== 'string' || own.trim() === '' || addressDigest(own) !== claim.address) return null;
  const now = deps.now?.() ?? Date.now();
  const zone = 'UTC';
  // What a list of these rows would show them now: a membership that ended, or a fee overdue, empties their calendar too.
  const gate = await feedGateOf({ meta: deps.meta, key: await deps.customerKeyOf(claim.app, claim.connection), view, db, dialect, people, person, rows: rowsTable, now });
  const keys = gate.kind === 'none' ? [] : await walkHops({ db, view, dialect, start: [person[people.primaryKey[0]!]], through: found.feed.through, timezone: zone, now, most: FEED_MAX_ENTRIES * 10 });
  const events: CalendarEvent[] = [];
  if (keys !== 'too-many' && keys.length > 0) {
    const key = rowsTable.primaryKey[0]!;
    const starts = rowsTable.columns.get(found.feed.starts);
    if (starts === undefined) return null;
    const chunks: unknown[][] = [];
    for (let i = 0; i < keys.length; i += 200) chunks.push(keys.slice(i, i + 200));
    const rows: Row[] = [];
    const shown = gate.kind === 'only' ? gate.filter : null;
    for (const chunk of chunks) {
      rows.push(
        ...((await (db as Kysely<SourceDatabase>)
          .selectFrom(rowsTable.id)
          .selectAll()
          .where(db.dynamic.ref(key), 'in', chunk as never)
          .$if(shown !== null, (query) => query.where((eb) => compileFilter(eb as never, { view, table: rowsTable, canReadPii: true, dynamic: db.dynamic as never, dialect }, shown!) as never))
          .where(db.dynamic.ref(found.feed.starts), '>=', bindWriteValue(starts, new Date(now - FEED_DAYS_BACK * DAY_MS).toISOString(), dialect) as never)
          .where(db.dynamic.ref(found.feed.starts), '<=', bindWriteValue(starts, new Date(now + FEED_DAYS_AHEAD * DAY_MS).toISOString(), dialect) as never)
          .limit(FEED_MAX_ENTRIES)
          .execute()) as Row[]),
      );
    }
    for (const stored of rows) {
      // As the engine keeps a moment: SQLite a wall time on this server's clock, the others an instant.
      const row = wallTimesAsInstants(stored, rowsTable.columns, dialect);
      const start = instant(row[found.feed.starts]);
      const end = instant(row[found.feed.ends]);
      if (start === null || end === null || end < start) continue;
      const location = found.feed.location === undefined ? '' : String(row[found.feed.location] ?? '').trim();
      events.push({
        uid: `${claim.app}.${encodeURIComponent(rowsTable.name)}.${encodeURIComponent(String(row[key]))}@${install}`,
        sequence: 0,
        start,
        end,
        summary: String(row[found.feed.title] ?? '').trim(),
        description: '',
        ...(location === '' ? {} : { location }),
      });
      if (events.length >= FEED_MAX_ENTRIES) break;
    }
    events.sort((a, b) => a.start.getTime() - b.start.getTime());
  }
  const named = found.feed.name === undefined ? '' : String((await settingReader(deps.meta, db, view, claim.connection)(found.feed.name)) ?? '').trim();
  const body = feedFile({ name: named === '' ? 'Calendar' : named, uid: `feed.customer.${claim.app}.${encodeURIComponent(claim.connection)}.${encodeURIComponent(claim.row)}@${install}`, events, stamp: new Date(now) });
  const etag = `"${createHash('sha256').update(body.replace(/^DTSTAMP:.*\r\n/gm, '')).digest('base64url')}"`;
  return { body, etag };
}

/** What a link is counted by in the feed door's rate limit: the feed it opens, never its text. */
export async function customerFeedSubject(deps: Pick<CustomerFeedDeps, 'meta' | 'secret'>, token: string): Promise<string | null> {
  const install = await settingsRepo(deps.meta).get('system.instanceId');
  if (typeof install !== 'string' || install === '') return null;
  const claim = readCustomerFeedToken(await mailLinkKeys(deps.meta, deps.secret).feedAll(), install, token);
  if (claim === null) return null;
  return createHash('sha256').update(JSON.stringify(['customer', claim.connection, claim.app, claim.table, claim.row, claim.nonce])).digest('base64url');
}
