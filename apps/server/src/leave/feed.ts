// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A PERSON'S LEAVE FEED: their own days away, as a colleague is told of them,
 * as whole days for a calendar service to fetch (`feed-lines.ts` says what).
 * Its own source: it never reads a booking rule, and a booking link never opens
 * it (the sealed link's kind is its own).
 *
 * The link is a bearer key that an outside service keeps and fetches for as
 * long as it lives, so:
 *  - it is sealed (`email/sealed-link.ts`) and names the account, the app, the
 *    database and the random nonce the account's feed holds now. "Renew"
 *    replaces the nonce and the old link stops at once;
 *  - on every fetch the account is read again: one whose access has ended
 *    (the end date, read through `usersRepo`), suspended, deleted, erased or
 *    not yet signed in, an account that may no longer read the app's leave, an
 *    app switched off or removed, and a made-up link all get the same answer;
 *  - an entry is "Away" and its days: no type, no reason, no state, no return
 *    date and no link that opens the request. "Away", and the calendar's
 *    name, are in the holder's language: their account's, else the install's.
 */
import { createHash } from 'node:crypto';

import { createServerI18n } from '@adminium/i18n/server';
import { calendarFeedsRepo, LEAVE_FEED_TABLE, manifestsRepo, settingsRepo, usersRepo, type MetaDb } from '@adminium/meta';

import type { TableLeaveRule } from '../connections/effective-schema.js';
import type { ConnectionManager } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { WriteTarget } from '../crud/write-context.js';
import { feedUrl } from '../calendar/feed.js';
import { feedFile, type CalendarEvent } from '../calendar/ics.js';
import { mailLinkKeys } from '../email/link-keys.js';
import { openLink, sealLink } from '../email/sealed-link.js';
import { storedPublicOrigin } from '../email/door-reach.js';
import { recipientLocale } from '../i18n/server-i18n.js';
import { permissionSetAllows, resolvePermissionSet } from '../rbac/resolver.js';
import type { LeaveFeedLine } from './door-types.js';
import { appKeyOfTable } from './runtime.js';
import type { LeaveRuntime } from './types.js';

const KIND = 'leave-feed';
/** An entry's one title, which is also what the calendar is called in the reader's list. */
const AWAY_KEY = 'email:leaveFeed.away';
const DAY_MS = 86_400_000;

export interface LeaveFeedClaim {
  install: string;
  app: string;
  connection: string;
  /** The account the feed is: it stops while they cannot sign in, and for good once they are gone. */
  user: string;
  nonce: string;
}

export function makeLeaveFeedToken(key: string, claim: LeaveFeedClaim): string {
  return sealLink(key, KIND, { v: 1, ...claim });
}

export function readLeaveFeedToken(keys: readonly string[], install: string, token: unknown): LeaveFeedClaim | null {
  const read = openLink(keys, KIND, token);
  if (read === null || read['v'] !== 1 || read['install'] !== install) return null;
  const { app, connection, user, nonce } = read;
  if (typeof app !== 'string' || typeof connection !== 'string' || typeof user !== 'string' || typeof nonce !== 'string') return null;
  return { install, app, connection, user, nonce };
}

/** The nonce row of one account's leave feed on one app's database. */
export const leaveFeedKey = (connectionId: string, appKey: string, userId: string) => ({ connectionId, appKey, tableName: LEAVE_FEED_TABLE, rowKey: userId });

export interface LeaveFeedDeps {
  meta: MetaDb;
  secret: string;
  manager: ConnectionManager;
  viewFor: (connectionId: string) => Promise<SnapshotView | null>;
  leave: () => LeaveRuntime | undefined;
  now?: (() => number) | undefined;
}

/** The app's leave table on this database, with its rule: the first one, as the leave routes read it. */
export async function appLeaveTable(meta: MetaDb, view: SnapshotView, appKey: string): Promise<{ table: ResolvedTable; rule: TableLeaveRule } | null> {
  for (const one of view.model.tables) {
    if (one.leave === undefined) continue;
    let table: ResolvedTable;
    try {
      table = view.table(one.id);
    } catch {
      continue;
    }
    const rule = table.table?.leave;
    if (rule !== undefined && (await appKeyOfTable(meta, view.connectionId, table.id)) === appKey) return { table, rule };
  }
  return null;
}

const NO_SECRETS = {
  encrypt: (): string => {
    throw new Error('reading an app for its leave feed never stores a credential');
  },
  decrypt: (): string => {
    throw new Error('reading an app for its leave feed never reads a credential');
  },
};

/** One entry, as whole days. Its UID is a digest of who, which days and what kind, so it says nothing and stays put. */
function eventOf(claim: LeaveFeedClaim, line: LeaveFeedLine, title: string): CalendarEvent {
  const after = new Date(Date.parse(`${line.last}T00:00:00Z`) + DAY_MS).toISOString().slice(0, 10);
  const uid = createHash('sha256').update(JSON.stringify([claim.app, claim.connection, line.person, line.first, line.last, line.part, line.key])).digest('base64url').slice(0, 32);
  return {
    uid: `leave-${uid}@${claim.install}`,
    sequence: 0,
    start: new Date(`${line.first}T00:00:00Z`),
    end: new Date(`${after}T00:00:00Z`),
    allDay: { from: line.first, toExclusive: after },
    summary: title,
    description: '',
  };
}

export interface LeaveFeed {
  /** A feed's text and its version tag (which ignores the moment it was made), or null for a link that opens nothing. */
  render(token: string): Promise<{ body: string; etag: string } | null>;
  /** What a genuine link is counted by for its rate: the feed it opens. Null for anything else. */
  subject(token: string): Promise<string | null>;
  /** The account's own link on this server's public address, made the first time it is asked for; null with no public address. */
  link(input: { connectionId: string; appKey: string; userId: string }): Promise<string | null>;
  /** A new link: the old one stops now. */
  renew(input: { connectionId: string; appKey: string; userId: string }): Promise<string | null>;
}

export function createLeaveFeed(deps: LeaveFeedDeps): LeaveFeed {
  // "Away" in each language, from the compiled catalogue, made once.
  const away = new Map<string, Promise<string>>();
  const awayIn = async (userId: string): Promise<string> => {
    const locale = await recipientLocale(deps.meta, userId);
    let made = away.get(locale);
    if (made === undefined) {
      made = createServerI18n({ locale }).then((i18n) => i18n.t(AWAY_KEY));
      away.set(locale, made);
      made.catch(() => away.delete(locale));
    }
    return made;
  };
  const install = async (): Promise<string | null> => {
    const id = await settingsRepo(deps.meta).get('system.instanceId');
    return typeof id === 'string' && id !== '' ? id : null;
  };
  const claimOf = async (token: string): Promise<LeaveFeedClaim | null> => {
    const id = await install();
    return id === null ? null : readLeaveFeedToken(await mailLinkKeys(deps.meta, deps.secret).feedAll(), id, token);
  };
  const linkWith = async (key: { connectionId: string; appKey: string; userId: string }, nonce: string | null): Promise<string | null> => {
    const [origin, id] = [await storedPublicOrigin(deps.meta), await install()];
    if (origin === null || id === null || nonce === null) return null;
    return feedUrl(origin, makeLeaveFeedToken(await mailLinkKeys(deps.meta, deps.secret).feed(), { install: id, app: key.appKey, connection: key.connectionId, user: key.userId, nonce }));
  };

  /** What a live claim opens, or null: every reason there is none reads the same. */
  async function live(claim: LeaveFeedClaim) {
    // `findById` reads the end date as suspended: an ended account's feed stops on the minute.
    const holder = await usersRepo(deps.meta).findById(claim.user);
    if (holder === null || holder.status !== 'active') return null;
    const held = await calendarFeedsRepo(deps.meta).nonceOf(leaveFeedKey(claim.connection, claim.app, claim.user));
    if (held === null || held !== claim.nonce) return null;
    const installed = await manifestsRepo(deps.meta, NO_SECRETS).findInScope(claim.app, claim.connection);
    if (installed === null || installed.row.status !== 'installed' || installed.row.connectionId !== claim.connection) return null;
    const runtime = deps.leave();
    const view = await deps.viewFor(claim.connection);
    if (runtime?.door === undefined || view === null) return null;
    const found = await appLeaveTable(deps.meta, view, claim.app);
    if (found === null) return null;
    // Whoever may no longer read the app's leave reads none of it here either.
    const set = await resolvePermissionSet(deps.meta, { kind: 'user', id: holder.id, label: holder.name });
    if (!permissionSetAllows(set, `table:${claim.connection}:${found.table.id}:read`)) return null;
    const { db, dialect } = await deps.manager.data(claim.connection);
    const target = { connectionId: claim.connection, view, table: found.table, db, dialect } as unknown as WriteTarget;
    return { door: runtime.door, target, rule: found.rule };
  }

  return {
    async render(token) {
      const claim = await claimOf(token);
      if (claim === null) return null;
      const open = await live(claim);
      if (open === null) return null;
      const answer = await open.door.feed(open.target, open.rule, claim.user);
      if (answer === null) return null;
      const stamp = new Date(deps.now?.() ?? Date.now());
      const title = await awayIn(claim.user);
      const body = feedFile({ name: title, uid: `leave-feed.${createHash('sha256').update(JSON.stringify([claim.app, claim.connection, claim.user])).digest('base64url').slice(0, 32)}@${claim.install}`, events: answer.lines.map((line) => eventOf(claim, line, title)), stamp });
      // The moment it was made changes on every fetch and says nothing about the days.
      const etag = `"${createHash('sha256').update(body.replace(/^DTSTAMP:.*\r\n/gm, '')).digest('base64url')}"`;
      return { body, etag };
    },
    async subject(token) {
      const claim = await claimOf(token);
      return claim === null ? null : createHash('sha256').update(JSON.stringify([KIND, claim.connection, claim.app, claim.user, claim.nonce])).digest('base64url');
    },
    async link(key) {
      return linkWith(key, await calendarFeedsRepo(deps.meta).ensure(leaveFeedKey(key.connectionId, key.appKey, key.userId), deps.now?.() ?? Date.now()));
    },
    async renew(key) {
      return linkWith(key, await calendarFeedsRepo(deps.meta).renew(leaveFeedKey(key.connectionId, key.appKey, key.userId), key.userId, deps.now?.() ?? Date.now()));
    },
  };
}
