// SPDX-License-Identifier: MIT
/**
 * Connected accounts: one outside account per row of an app (a team member's
 * calendar) or per install, signed in by the person it belongs to.
 *
 * ─── THE WAY IN ─────────────────────────────────────────────────────────────
 * Everyone comes through one door (`routes/connect-door`), signed in or not.
 *
 *  1. A LINK says which row, which add-ons and why. 256 random bits, kept as a
 *     hash, seven days, one per row. Opening it spends nothing, because a mail
 *     scanner opens every link. It is spent by a successful connect only.
 *  2. START, a POST from the door page, sets a `__Host-` cookie and stores its
 *     nonce's hash with the flow. An authorize address copied to someone else
 *     then ends in "Nothing was connected" in their browser.
 *  3. The provider sends the browser to the FIXED callback, whose GET does no
 *     work. The door page POSTs the code to COMPLETE, the only writer.
 *
 * ─── WHAT A CONNECT PROVES ──────────────────────────────────────────────────
 * The account's stable id comes from the sign-in itself. An account already on
 * the row can only be replaced by the same account; the one that reaches the
 * business's books may pass to another person, which is told. A short grant, an answer
 * with no refresh token, or one that does not say who signed in connects
 * nothing, and the link still works for another try.
 *
 * ─── ENDING ONE ─────────────────────────────────────────────────────────────
 * {@link ConnectedAccounts.end} is the one pipeline, used by a disconnect, an
 * uninstall and the sweep for rows that are gone or switched off: cleanups
 * first (they need a working token), then revoke, then the tokens go. What
 * could not be undone at the provider is reported, never hidden.
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

import { ACCOUNTING_PROVIDER_CONTRACT, DEMO_CALENDAR_SUBJECT_PREFIX } from '@adminium/add-on-contracts';
import { connectedAccountsSchema, isAddOnManifest, validateManifest, type AddOnManifest, type ConnectedAccountsRule } from '@adminium/manifest';
import {
  appTablesRepo,
  usersRepo,
  type User,
  auditRepo,
  connectedAccountsRepo,
  installTarget,
  INSTALL_ACCOUNT_TABLE,
  manifestsRepo,
  realTableOf,
  type AccountTarget,
  type ConnectedAccount,
  type ConnectLink,
  type CredentialCrypto,
  type InstalledManifest,
  type MetaDb,
} from '@adminium/meta';

import type { AddOnHttpClient } from '../add-ons/egress.js';
import { AddOnOAuthError, exchangeAuthorizationCode } from '../add-ons/oauth.js';
import { strangerBusiness } from '../forms/view.js';
import { installOnConnection } from '../installs/resolve.js';
import type { IdentityDeps } from '../legal/identity.js';
import type { Reachability } from '../payments/reachability.js';
import { ownBusinessName } from '../privacy/business.js';
import { addressDigest } from '../reviews/link.js';
import { addressKey } from '../surfaces/settings.js';
import { mailConnected, mailConnectLink, tellAccessStands, tellClientRefused, tellConnected, tellSecretEnding, type AccountNoticeDeps } from './notices.js';
import {
  accountSpecOf,
  connectReachOf,
  CONNECT_DOOR_PATH,
  endpointsFor,
  identityOf,
  missingScopes,
  redirectUriFor,
  registrationOf,
  type AccountSpec,
  type AppRegistration,
  type ConnectReach,
} from './spec.js';
import { AccountTokenError, createTokenService, type AccountInstall, type TokenService } from './tokens.js';

/** How long a mailed or copied link works. */
export const CONNECT_LINK_DAYS = 7;
const LINK_LIFETIME_MS = CONNECT_LINK_DAYS * 86_400_000;
/** A link minted for the person pressing "Connect" right now. */
const SELF_LINK_LIFETIME_MS = 30 * 60_000;
/** How long a started sign-in stays completable. */
export const FLOW_LIFETIME_MS = 10 * 60_000;
/** A refresh token that ends this soon after connecting means the provider's app is still in testing. */
const TESTING_GRANT_MS = 8 * 86_400_000;

export type Row = Record<string, unknown>;

/** How the engine reads the app's rows. */
export interface AccountRows {
  /** The row, read as the engine. Undefined: it is not there. Throws when the database cannot answer. */
  read(connectionId: string, table: string, rowKey: string): Promise<Row | undefined>;
  /** The id the database's snapshot gives a table of an app's record (`realTableOf`), or null when it has none. */
  tableId(connectionId: string, real: string): Promise<string | null>;
  /** Up to `limit` rows of a table with their keys, read as the engine. A caller judges who may see each. */
  list(connectionId: string, table: string, limit: number): Promise<{ rowKey: string; row: Row }[]>;
}

/** What "Check my setup" can truly know about the client ID and secret, with nobody signed in. */
export type AppCheck = 'accepted' | 'refused' | 'expired' | 'not-set-up' | 'unknown' | 'unreachable';

/** A code no provider ever issued: a right ID and secret get `invalid_grant` for it, a wrong pair `invalid_client`. */
const SETUP_CHECK_CODE = 'adminium-setup-check';
/** Microsoft's own number for a client secret past its end date. */
const SECRET_EXPIRED_CODE = 7000222;
const SECRET_NOTICE_MS = 30 * 86_400_000;
/** The most left-behind calendars an install remembers, oldest dropped first. */
const KEPT_CALENDARS_MAX = 500;
const keptKey = (subject: string): string => createHash('sha256').update(subject).digest('hex').slice(0, 32);

/** A table whose rows may connect. */
export interface AccountTable {
  appKey: string;
  rule: ConnectedAccountsRule;
  /** The columns that name the row's Adminium account (`table.belongs`). */
  staff?: readonly string[];
}

/**
 * Why an account is ended although its row still stands. `handed-over`: the
 * row's address changed from the one with this digest. `login-removed`: the
 * person's Adminium account was removed, or their row handed to a colleague.
 */
export type AccountEndWhy = { kind: 'handed-over'; from: string } | { kind: 'login-removed' };

const staffColumnsOf = (declared: { belongs?: unknown } | undefined): string[] =>
  Array.isArray(declared?.belongs) ? declared.belongs.flatMap((one: { column?: unknown }) => (typeof one?.column === 'string' ? [one.column] : [])) : [];

/**
 * How long a connection on its way out keeps its grant so that a failed clean
 * up can be tried again. The hourly tick is the retry, so this is about six
 * tries. It is measured from the moment it began to end, which the store
 * keeps, so a restart neither loses the wait nor starts it over.
 */
export const CONNECTION_END_WAIT_MS = 6 * 3_600_000;

/** What a step may do at the end of a connection, before the tokens go (sync adds its own). */
export interface AccountCleanup {
  /**
   * Best effort: returns what it removed, or throws, and the pipeline goes on.
   * `retry`: something it must take out could not be reached, so the grant is
   * kept and this runs again. Ignored on the `lastTry`, when the step says what
   * it could not do, because the grant goes next.
   */
  run(input: { account: ConnectedAccount; tokens: TokenService; lastTry: boolean }): Promise<{ removed: number; retry?: boolean }>;
}

export interface EndResult {
  /** Removed at the provider by the cleanups. */
  removed: number;
  /** A cleanup could not finish, so some of what was written stays there. */
  incomplete: boolean;
  /** Whether the grant was given back at the provider. Null: it declares no way to, or it is still kept (`waiting`). */
  revoked: boolean | null;
  /** The books' provider did not confirm it: a person ends the access there, on `url` where the add-on names the page. */
  byHand?: { service: string; url: string | null };
  /** Still on its way out: the grant is kept, for deleting only, until a later try. */
  waiting?: true;
}

export type DoorOutcome =
  | { outcome: 'connected'; address: string | null; addressDiffers: boolean; testing: boolean }
  | { outcome: 'partial'; missing: string[] }
  | { outcome: 'different-account' }
  | { outcome: 'other-provider' }
  | { outcome: 'denied' }
  | { outcome: 'needs-admin' }
  | { outcome: 'setup' }
  /** Nothing was connected: a stale or foreign flow, or an answer that could not be used. */
  | { outcome: 'nothing' };

export interface OpenedLink {
  link: ConnectLink;
  business: string;
  /** Where the person may write to the business. */
  contact: string | null;
  person: string | null;
  /** The address the link was made for, shown so a person can see it is theirs. */
  address: string | null;
  /** Who sent it, by name. */
  sentBy: string | null;
  /** What the calendar kept in their account is called, where a sync serves this row. */
  calendar: string | null;
  /** What the account is for, so the page speaks of that. */
  about: 'calendar' | 'books';
  /** The add-on's own first page in the dashboard, for the business's own account. Null: whoever signs in here has no business there. */
  home: string | null;
  providers: { key: string; name: string }[];
}

export class ConnectRefusedError extends Error {
  override readonly name = 'ConnectRefusedError';
  readonly code: 'CANNOT_CONNECT_HERE' | 'NO_PROVIDER' | 'NOT_SET_UP' | 'NO_ADDRESS' | 'MAIL_OFF';
  constructor(code: ConnectRefusedError['code'], message: string) {
    super(message);
    this.code = code;
  }
}

export interface ConnectedAccountsDeps {
  meta: MetaDb;
  crypto: CredentialCrypto;
  secret: string;
  httpFor(manifest: AddOnManifest): AddOnHttpClient;
  rows: AccountRows;
  /** This server's public address, read from settings. Never a request's. */
  publicOrigin(): Promise<string | null>;
  /** Whether the outside can reach this server, for a request or with none. */
  reach(forwarded: boolean): Promise<Reachability>;
  /** The server says that it is for tests or development: a sign-in may come back to `localhost`. Never by default. */
  development?(): boolean;
  notices?: Omit<AccountNoticeDeps, 'meta' | 'secret'>;
  /** Reads the business's name from an app's own settings. */
  identity?: Omit<IdentityDeps, 'meta'>;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

export const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex');

function sameHash(a: string, b: string): boolean {
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  return left.length === right.length && timingSafeEqual(left, right);
}

/** Text of a cell, or null when it holds none. */
function textOf(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text === '' ? null : text;
}

/** A column read as off. Databases hand a boolean back as `false`, `0` or `'0'`. */
function isOff(value: unknown): boolean {
  return value === false || value === 0 || value === '0' || value === 'f' || value === 'false';
}

export function parseAddOn(document: unknown): AddOnManifest | null {
  const read = validateManifest(document);
  return read.ok && isAddOnManifest(read.manifest) ? read.manifest : null;
}

const providerName = (manifest: AddOnManifest): string => manifest.name;

/** An account that reaches the business's books. It is the business's own, whoever signed in: another person may take it over. */
const isForBooks = (manifest: AddOnManifest): boolean => (manifest.addOn.provides ?? []).some((entry) => entry.contract === ACCOUNTING_PROVIDER_CONTRACT);

export function createConnectedAccounts(deps: ConnectedAccountsDeps) {
  const { meta, crypto } = deps;
  const repo = connectedAccountsRepo(meta, crypto);
  const manifests = manifestsRepo(meta, crypto);
  const now = deps.now ?? Date.now;
  const noticeDeps: AccountNoticeDeps = { meta, secret: deps.secret, ...deps.notices, ...(deps.now === undefined ? {} : { now: deps.now }) };
  const cleanups: AccountCleanup[] = [];
  const onConnected: ((account: ConnectedAccount) => Promise<void>)[] = [];
  let calendarNamer: ((target: AccountTarget) => Promise<string | null>) | null = null;

  /**
   * The table's rule, from the installed app that declares it. `unsure`: an app
   * declares connected accounts on a table the schema snapshot does not show
   * now, so "this table declares none" cannot be said (a re-sync under a role
   * that lost its rights looks just like that).
   */
  async function lookUpTable(connectionId: string, table: string): Promise<{ table: AccountTable | null; unsure: boolean }> {
    const records = (await appTablesRepo(meta).forConnection(connectionId)).filter((record) => record.role === 'app' && record.state !== 'released' && record.state !== 'dropped' && record.state !== 'pending');
    let unsure = false;
    for (const record of records) {
      const app = record.manifestId === null ? await manifests.findInScope(record.appKey, connectionId) : await manifests.findById(record.manifestId);
      if (app === null || app.row.kind !== 'app') continue;
      const tables = (app.document as { requiredSchema?: { tables?: { ref?: unknown; connectedAccounts?: unknown; belongs?: unknown }[] } }).requiredSchema?.tables ?? [];
      const entry = tables.find((one) => one.ref === record.ref);
      const declared = entry?.connectedAccounts;
      if (declared === undefined) continue;
      const id = await deps.rows.tableId(connectionId, realTableOf(record));
      if (id === null) {
        unsure = true;
        continue;
      }
      if (id !== table) continue;
      const parsed = connectedAccountsSchema.safeParse(declared);
      if (parsed.success) return { table: { appKey: record.appKey, rule: parsed.data, staff: staffColumnsOf(entry) }, unsure: false };
    }
    return { table: null, unsure };
  }

  const tableOf = async (connectionId: string, table: string): Promise<AccountTable | null> => (await lookUpTable(connectionId, table)).table;

  /** Every table on a database whose rows may connect through this add-on. */
  async function tablesFrom(connectionId: string, addOnKey: string): Promise<{ id: string; table: AccountTable }[]> {
    const records = (await appTablesRepo(meta).forConnection(connectionId)).filter((record) => record.role === 'app' && record.state !== 'released' && record.state !== 'dropped' && record.state !== 'pending');
    const out: { id: string; table: AccountTable }[] = [];
    for (const record of records) {
      const app = record.manifestId === null ? await manifests.findInScope(record.appKey, connectionId) : await manifests.findById(record.manifestId);
      if (app === null || app.row.kind !== 'app') continue;
      const tables = (app.document as { requiredSchema?: { tables?: { ref?: unknown; connectedAccounts?: unknown }[] } }).requiredSchema?.tables ?? [];
      const parsed = connectedAccountsSchema.safeParse(tables.find((one) => one.ref === record.ref)?.connectedAccounts);
      if (!parsed.success || !parsed.data.from.includes(addOnKey)) continue;
      const id = await deps.rows.tableId(connectionId, realTableOf(record));
      if (id !== null) out.push({ id, table: { appKey: record.appKey, rule: parsed.data } });
    }
    return out;
  }

  /** The add-on install a row's connection goes through: named by the rule, attached to the app and switched on. */
  async function providerOn(target: AccountTarget, table: AccountTable, addOnKey: string): Promise<{ install: InstalledManifest; manifest: AddOnManifest; spec: AccountSpec } | null> {
    if (!table.rule.from.includes(addOnKey)) return null;
    const install = await installOnConnection(manifests, addOnKey, target.connectionId);
    if (install === null || install.row.status !== 'installed') return null;
    if (!install.attachments.some((attachment) => attachment.attachedTo === table.appKey && attachment.disabledAt === null)) return null;
    const manifest = parseAddOn(install.document);
    const spec = manifest === null ? null : accountSpecOf(manifest);
    return manifest === null || spec === null || spec.per !== 'row' ? null : { install, manifest, spec };
  }

  async function installOf(manifestId: string): Promise<(AccountInstall & { manifest: AddOnManifest }) | null> {
    const install = await manifests.findById(manifestId);
    if (install === null) return null;
    const manifest = parseAddOn(install.document);
    const spec = manifest === null ? null : accountSpecOf(manifest);
    if (manifest === null || spec === null) return null;
    let registration: AppRegistration | null = null;
    try {
      registration = registrationOf(await manifests.getCredential(manifestId));
    } catch {
      // Sealed under another secret: as good as none, and said as such on the install's page.
    }
    return { spec, registration, http: deps.httpFor(manifest), manifest };
  }

  const tokens: TokenService = createTokenService({
    repo,
    installOf,
    onClientRefused: async (manifestId) => {
      const install = await manifests.findById(manifestId).catch(() => null);
      const manifest = install === null ? null : parseAddOn(install.document);
      if (manifest === null) return;
      const appKeys = new Set((install?.attachments ?? []).map((attachment) => attachment.attachedTo));
      // Told to the managers of each app it serves, and to Super Admins through any of them.
      for (const appKey of appKeys.size === 0 ? [null] : appKeys) await tellClientRefused(noticeDeps, { appKey, provider: providerName(manifest) });
    },
    ...(deps.now === undefined ? {} : { now: deps.now }),
    ...(deps.sleep === undefined ? {} : { sleep: deps.sleep }),
  });

  /** The row's own address and name, as its rule names them. */
  function personOf(row: Row | undefined, rule: ConnectedAccountsRule): { address: string | null; name: string | null } {
    const address = rule.address === undefined ? null : textOf(row?.[rule.address]);
    return { address: address !== null && address.includes('@') ? address : null, name: rule.name === undefined ? null : textOf(row?.[rule.name]) };
  }

  const rowIsLive = (row: Row | undefined, rule: ConnectedAccountsRule): boolean => row !== undefined && (rule.active === undefined || !isOff(row[rule.active]));

  async function assertCanConnect(forwarded: boolean): Promise<string> {
    const answer = await deps.reach(forwarded);
    if (connectReachOf(answer, deps.development?.() === true) === 'cannot-connect') {
      throw new ConnectRefusedError('CANNOT_CONNECT_HERE', `This server has no public https address (${answer.state}), so a provider's sign-in cannot come back to it.`);
    }
    const origin = await deps.publicOrigin();
    if (origin === null) throw new ConnectRefusedError('CANNOT_CONNECT_HERE', 'This server has no public address yet.');
    return origin;
  }

  /** The add-ons a link for this row may offer, set up and on. */
  async function offeredFor(target: AccountTarget, table: AccountTable): Promise<string[]> {
    const offered: string[] = [];
    for (const key of table.rule.from) {
      const found = await providerOn(target, table, key);
      if (found === null) continue;
      const held = await installOf(found.install.row.id);
      if (held?.registration != null) offered.push(key);
    }
    return offered;
  }

  /**
   * Makes a link. With `deliver`, it is queued first: a new link retires the
   * row's last, so one that could not be sent must not cost the person the
   * link they already hold.
   */
  async function mint(
    target: AccountTarget,
    providers: string[],
    lifetime: number,
    createdBy: string | null,
    origin: string,
    manifestIds: readonly string[],
    /** The address on the row now: the link opens only while the row still holds it. */
    onFile: string | null,
    deliver?: (url: string, about: string) => Promise<boolean>,
  ): Promise<{ url: string; link: ConnectLink }> {
    const token = randomBytes(32).toString('base64url');
    const tokenHash = hashToken(token);
    // In the fragment: no server, proxy or referrer ever holds it.
    const url = `${origin}${CONNECT_DOOR_PATH}#${token}`;
    if (deliver !== undefined && !(await deliver(url, tokenHash.slice(0, 32)))) {
      throw new ConnectRefusedError('MAIL_OFF', 'Mail is not set up, so the link could not be sent.');
    }
    const held = await repo.forTarget(target);
    const purpose = held.some((account) => manifestIds.includes(account.manifestId)) ? 'reconnect' : 'connect';
    const at = now();
    const link = await repo.mintLink({ ...target, providers, purpose, tokenHash, createdBy, addressDigest: onFile === null ? null : addressDigest(onFile), expiresAt: at + lifetime }, at);
    return { url, link };
  }

  type HeldInstall = AccountInstall & { manifest: AddOnManifest };

  /** Gives a grant back at the provider. Best effort: false when it could not, or did not say that it is over. */
  async function revokeAt(install: HeldInstall, refreshToken: string): Promise<boolean> {
    const url = install.spec.revokeUrl;
    if (url === null) return false;
    if (!isForBooks(install.manifest)) return (await askRevoke(install, url, refreshToken, null)) === 'over';
    // Xero and Intuit ask who is asking (RFC 7009): without the client's own ID and secret the grant would live on.
    if (install.registration === null) return false;
    const { clientId, clientSecret } = install.registration;
    const client = `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`;
    // The token is gone after this, so no answer at all is asked for once more.
    const first = await askRevoke(install, url, refreshToken, client);
    return (first === 'silent' ? await askRevoke(install, url, refreshToken, client) : first) === 'over';
  }

  async function askRevoke(install: AccountInstall, url: string, refreshToken: string, client: string | null): Promise<'over' | 'refused' | 'silent'> {
    try {
      const response = await install.http(url, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json', ...(client === null ? {} : { authorization: client }) },
        body: new URLSearchParams({ token: refreshToken }).toString(),
      });
      await response.body?.cancel().catch(() => undefined);
      return response.ok ? 'over' : response.status >= 500 ? 'silent' : 'refused';
    } catch {
      return 'silent';
    }
  }

  /** The books' provider kept the access: whoever manages the add-ons ends it there. */
  async function accessStands(install: HeldInstall, account: string): Promise<{ service: string; url: string | null }> {
    const there = { service: providerName(install.manifest), url: install.spec.accessUrl };
    await tellAccessStands(noticeDeps, { provider: there.service, account, url: there.url });
    return there;
  }

  /**
   * Whether this provider account is connected on another row, here or through
   * another database's install of this add-on. A provider's revoke ends the account's whole grant to this app, so
   * giving one back would cut that other connection too.
   */
  async function subjectHeldElsewhere(manifestId: string, subject: string, except: string | null): Promise<boolean> {
    if ((await repo.forInstall(manifestId)).some((account) => account.subject === subject && account.id !== except)) return true;
    // The grant is the OAuth client's, so another database's install under the same client holds it too.
    const clientOf = async (id: string): Promise<string | null> => {
      try {
        return registrationOf(await manifests.getCredential(id))?.clientId ?? null;
      } catch {
        return null;
      }
    };
    const install = await manifests.findById(manifestId);
    if (install === null) return false;
    const mine = await clientOf(manifestId);
    for (const other of await manifests.listByKey(install.row.manifestKey)) {
      if (other.row.id === manifestId) continue;
      const theirs = await clientOf(other.row.id);
      // Unreadable reads as the same: a grant left standing can be removed, a colleague's cut connection cannot be put back.
      if (mine !== null && theirs !== null && theirs !== mine) continue;
      if ((await repo.forInstall(other.row.id)).some((account) => account.subject === subject)) return true;
    }
    return false;
  }

  /** A sign-in that connected nothing leaves no grant behind, unless that account is connected here already. */
  async function giveBack(install: HeldInstall, manifestId: string, who: { subject: string; address: string | null }, refreshToken: string): Promise<void> {
    if (await subjectHeldElsewhere(manifestId, who.subject, null)) return;
    if (!(await revokeAt(install, refreshToken)) && isForBooks(install.manifest)) await accessStands(install, who.address ?? who.subject);
  }

  /** What a link opens, while its row is still there and on. */
  async function resolveLink(link: ConnectLink): Promise<{ person: string | null; address: string | null; appKey: string | null; rule: ConnectedAccountsRule | null; books: boolean; home: string | null; providers: { key: string; name: string; manifestId: string }[] } | null> {
    if (link.tableName === INSTALL_ACCOUNT_TABLE) {
      const held = await installOf(link.rowKey);
      if (held === null || !link.providers.includes(held.spec.key)) return null;
      const first = held.manifest.addOn.pages?.[0]?.ref;
      const slug = (await manifests.findById(link.rowKey))?.row.instanceSlug;
      const home = first === undefined ? null : `/add-ons/${encodeURIComponent(addressKey(held.spec.key, slug))}/${encodeURIComponent(first)}`;
      return { person: null, address: null, appKey: null, rule: null, books: isForBooks(held.manifest), home, providers: [{ key: held.spec.key, name: providerName(held.manifest), manifestId: link.rowKey }] };
    }
    const table = await tableOf(link.connectionId, link.tableName);
    if (table === null) return null;
    const row = await deps.rows.read(link.connectionId, link.tableName, link.rowKey);
    if (!rowIsLive(row, table.rule)) return null;
    const person = personOf(row, table.rule);
    // A row that came to hold someone else: an address corrected, or a deleted row's key used again.
    if (link.addressDigest !== (person.address === null ? null : addressDigest(person.address))) return null;
    const providers: { key: string; name: string; manifestId: string }[] = [];
    for (const key of link.providers) {
      const found = await providerOn(link, table, key);
      if (found !== null) providers.push({ key, name: providerName(found.manifest), manifestId: found.install.row.id });
    }
    return { person: person.name, address: person.address, appKey: table.appKey, rule: table.rule, books: false, home: null, providers };
  }

  /**
   * Whether an account's row still stands. `unknown` (the database did not
   * answer, or the snapshot lost the table) ends nothing: a revoke cannot be
   * taken back, and a passing failure must never cost people their connection.
   */
  async function standingOf(account: ConnectedAccount): Promise<'live' | 'gone' | 'unknown'> {
    if (account.tableName === INSTALL_ACCOUNT_TABLE) return 'live';
    try {
      const found = await lookUpTable(account.connectionId, account.tableName);
      if (found.table === null) return found.unsure ? 'unknown' : 'gone';
      const install = await manifests.findById(account.manifestId);
      // A demo calendar hangs off the app itself, having no add-on (`calendar-sync/`).
      const demo = account.subject.startsWith(DEMO_CALENDAR_SUBJECT_PREFIX) && install?.row.manifestKey === found.table.appKey;
      if (!demo && (install === null || !found.table.rule.from.includes(install.row.manifestKey))) return 'gone';
      const row = await deps.rows.read(account.connectionId, account.tableName, account.rowKey);
      return rowIsLive(row, found.table.rule) ? 'live' : 'gone';
    } catch {
      return 'unknown';
    }
  }

  /**
   * Whether the owner has switched this account's add-on off for its app, or
   * the add-on as a whole (all there is to switch for an install's account). Its connections stay, and make no call until it is
   * back on. Unknown reads as on: a passing failure is not an owner's choice.
   */
  async function switchedOff(account: ConnectedAccount): Promise<boolean> {
    try {
      const install = await manifests.findById(account.manifestId);
      if (install === null) return false;
      if (install.row.status !== 'installed') return true;
      if (account.tableName === INSTALL_ACCOUNT_TABLE) return false;
      const { table } = await lookUpTable(account.connectionId, account.tableName);
      return table !== null && install.attachments.some((attachment) => attachment.attachedTo === table.appKey && attachment.disabledAt !== null);
    } catch {
      return false;
    }
  }

  /** The Adminium accounts a row names: by its staff columns, and by its address. Read as they are now. */
  async function loginsOfRow(account: ConnectedAccount): Promise<{ users: User[]; address: string | null } | null> {
    if (account.tableName === INSTALL_ACCOUNT_TABLE) return null;
    const { table } = await lookUpTable(account.connectionId, account.tableName);
    if (table === null) return null;
    const row = await deps.rows.read(account.connectionId, account.tableName, account.rowKey);
    if (row === undefined) return null;
    const people = usersRepo(meta);
    const users: User[] = [];
    for (const column of table.staff ?? []) {
      const id = row[column];
      const named = typeof id === 'string' && id !== '' ? await people.findById(id) : null;
      if (named !== null) users.push(named);
    }
    const address = personOf(row, table.rule).address;
    const byAddress = address === null ? null : await people.findByEmail(address);
    if (byAddress !== null && !users.some((user) => user.id === byAddress.id)) users.push(byAddress);
    return { users, address };
  }

  /**
   * Whether the person behind this row has a suspended Adminium account. Their
   * calendar then gets no call: nothing written, read, refreshed or renewed,
   * and it catches up if they are reinstated. Unknown reads as not stopped: a
   * passing failure is nobody's suspension.
   */
  async function holderStopped(account: ConnectedAccount): Promise<boolean> {
    try {
      return (await loginsOfRow(account))?.users.some((user) => user.status === 'suspended') === true;
    } catch {
      return false;
    }
  }

  /** Whether the reason an account was to end still holds, for a row that still stands. */
  async function stillLeft(account: ConnectedAccount, why: AccountEndWhy | undefined): Promise<boolean> {
    if (why === undefined) return false;
    if (why.kind === 'login-removed') return true;
    try {
      const { table } = await lookUpTable(account.connectionId, account.tableName);
      if (table === null) return false;
      const address = personOf(await deps.rows.read(account.connectionId, account.tableName, account.rowKey), table.rule).address;
      return address === null || addressDigest(address) !== why.from;
    } catch {
      return false;
    }
  }

  /** Thirty days before the client secret's written end date: one notice, per date. */
  async function warnSecretEnding(manifestId: string): Promise<void> {
    const held = await installOf(manifestId);
    const date = held?.registration?.secretEndsOn ?? null;
    if (held === null || held.registration === null || date === null || held.registration.secretToldFor === date) return;
    if (Date.parse(`${date}T00:00:00Z`) - now() > SECRET_NOTICE_MS) return;
    // Marked first: a second process must not tell everyone again.
    await manifests.setCredential(manifestId, { kind: 'oauth2', secret: { ...held.registration, secretToldFor: date } });
    const install = await manifests.findById(manifestId);
    const appKeys = new Set((install?.attachments ?? []).map((attachment) => attachment.attachedTo));
    for (const appKey of appKeys.size === 0 ? [null] : appKeys) await tellSecretEnding(noticeDeps, { appKey, provider: providerName(held.manifest), date });
  }

  /** `final`: this is the last try, whatever is left. */
  async function end(accountId: string, options: { final?: boolean } = {}): Promise<EndResult | null> {
    const account = await repo.find(accountId);
    if (account === null) return null;
    const leaving = account.state === 'disconnecting';
    // Its links go as it starts to end. Not on a later try: by then a link may be the next person's.
    if (!leaving) await repo.removeLinksOnTarget(account);
    // From here no call may use it, and a second end finds it on its way out.
    await repo.setState(account.id, 'disconnecting', now());
    const lastTry = options.final === true || (leaving && now() - account.stateSince >= CONNECTION_END_WAIT_MS);
    let removed = 0;
    let incomplete = false;
    let retry = false;
    for (const cleanup of cleanups) {
      try {
        const done = await cleanup.run({ account, tokens, lastTry });
        removed += done.removed;
        if (done.retry === true && !lastTry) retry = true;
      } catch {
        incomplete = true;
      }
    }
    // The grant stays, for deleting only. The hourly tick comes back for it (`sweep`).
    if (retry) return { removed, incomplete: true, revoked: null, waiting: true };
    let revoked: boolean | null = null;
    const install = await installOf(account.manifestId).catch(() => null);
    let byHand: EndResult['byHand'];
    if (install !== null) {
      const books = isForBooks(install.manifest);
      const elsewhere = (install.spec.revokeUrl !== null || books) && (await subjectHeldElsewhere(account.manifestId, account.subject, account.id));
      if (install.spec.revokeUrl !== null) {
        revoked = false;
        const held = await repo.tokensOf(account.id).catch(() => null);
        if (held !== null && !elsewhere) revoked = await revokeAt(install, held.refreshToken);
      }
      if (books && !elsewhere && revoked !== true) byHand = await accessStands(install, account.address ?? account.subject);
    }
    await repo.remove(account.id);
    return { removed, incomplete, revoked, ...(byHand === undefined ? {} : { byHand }) };
  }

  return {
    repo,
    tokens,
    tableOf,
    installOf,
    personOf,
    switchedOff,
    holderStopped,
    rowIsLive,

    /** The address on an account's row, as the rule names it; null when there is none or it cannot be read. */
    async rowAddressOf(account: ConnectedAccount): Promise<string | null> {
      return (await loginsOfRow(account).catch(() => null))?.address ?? null;
    },

    /** The accounts on rows this person holds: named by a staff column, or by their address. Asked before their rows are handed on. */
    async accountsOfPerson(person: { id: string; email: string }): Promise<string[]> {
      const held: string[] = [];
      let after: string | null = null;
      for (;;) {
        const page: ConnectedAccount[] = await repo.page(after, 200);
        if (page.length === 0) break;
        for (const account of page) {
          after = account.id;
          const logins = await loginsOfRow(account).catch(() => null);
          if (logins?.users.some((user) => user.id === person.id || user.email === person.email) === true) held.push(account.id);
        }
        if (page.length < 200) break;
      }
      return held;
    },

    /** The row, read as the engine. */
    readRow: (target: AccountTarget) => deps.rows.read(target.connectionId, target.tableName, target.rowKey),

    /** A later piece's step at the end of a connection (stopping channels, deleting future events). */
    addCleanup(cleanup: AccountCleanup): void {
      cleanups.push(cleanup);
    },

    /** A later piece's step when an account connects or reconnects. */
    addOnConnected(hook: (account: ConnectedAccount) => Promise<void>): void {
      onConnected.push(hook);
    },

    tablesFrom,

    /** Up to `limit` rows of a table that may connect, with their keys. */
    listRows: (connectionId: string, table: string, limit: number) => deps.rows.list(connectionId, table, limit),

    /**
     * "Check my setup": whether the provider accepts this ID and secret, and
     * nothing else. Only the `error` word and the numbered codes are read from
     * its answer, and any token it hands back is dropped unread.
     */
    async checkApp(manifestId: string, input: { grant: 'pair' | 'app'; scope?: string | undefined; clientId?: string | undefined; clientSecret?: string | undefined; tenant?: string | null | undefined }): Promise<AppCheck> {
      const held = await installOf(manifestId);
      if (held === null) return 'not-set-up';
      const { spec } = held;
      // What is about to be saved, asked about before it replaces what works.
      const clientId = input.clientId ?? held.registration?.clientId;
      const clientSecret = input.clientSecret ?? held.registration?.clientSecret;
      if (clientId === undefined || clientSecret === undefined) return 'not-set-up';
      const registration = { clientId, clientSecret, tenant: input.tenant === undefined ? (held.registration?.tenant ?? null) : input.tenant };
      const directory = registration.tenant ?? spec.tenantDefault;
      // An app's own sign-in needs a named directory: Microsoft refuses it on `common`.
      if (input.grant === 'app' && (directory === null || ['common', 'organizations', 'consumers'].includes(directory.toLowerCase()) || input.scope === undefined)) return 'unknown';
      const origin = await deps.publicOrigin();
      const form: Record<string, string> =
        input.grant === 'app'
          ? { grant_type: 'client_credentials', client_id: registration.clientId, client_secret: registration.clientSecret, scope: input.scope ?? '' }
          : { grant_type: 'authorization_code', client_id: registration.clientId, client_secret: registration.clientSecret, code: SETUP_CHECK_CODE, redirect_uri: redirectUriFor(origin ?? 'https://adminium.invalid', spec.key) };
      let response: Response;
      try {
        response = await held.http(endpointsFor(spec, registration).tokenUrl, {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
          body: new URLSearchParams(form).toString(),
        });
      } catch {
        return 'unreachable';
      }
      if (response.ok) {
        await response.body?.cancel().catch(() => undefined);
        return 'accepted';
      }
      if (response.status >= 500) {
        await response.body?.cancel().catch(() => undefined);
        return 'unreachable';
      }
      const body = (await response.json().catch(() => null)) as { error?: unknown; error_codes?: unknown } | null;
      const codes = Array.isArray(body?.error_codes) ? body.error_codes : [];
      if (codes.includes(SECRET_EXPIRED_CODE)) return 'expired';
      if (body?.error === 'invalid_client' || body?.error === 'unauthorized_client') return 'refused';
      if (input.grant === 'pair' && body?.error === 'invalid_grant') return 'accepted';
      return 'unknown';
    },

    /** The crypto the account store seals with, for a piece that shares it. */
    crypto,

    /** How the link page learns what the person's calendar will be called. */
    setCalendarNamer(namer: (target: AccountTarget) => Promise<string | null>): void {
      calendarNamer = namer;
    },

    /** Remembers the calendar a person leaves in their account when a connection ends. */
    async rememberCalendar(manifestId: string, subject: string, calendarId: string): Promise<void> {
      const held = await installOf(manifestId);
      if (held?.registration == null) return;
      const key = keptKey(subject);
      const others = Object.entries(held.registration.keptCalendars).filter(([one]) => one !== key);
      const keptCalendars = Object.fromEntries([...others, [key, calendarId]].slice(-KEPT_CALENDARS_MAX));
      await manifests.setCredential(manifestId, { kind: 'oauth2', secret: { ...held.registration, keptCalendars } });
    },

    /** The calendar this person left here before, once: it is theirs again from now on. */
    async takeCalendar(manifestId: string, subject: string): Promise<string | null> {
      const held = await installOf(manifestId);
      if (held?.registration == null) return null;
      const key = keptKey(subject);
      const calendarId = held.registration.keptCalendars[key];
      if (calendarId === undefined) return null;
      const { [key]: _taken, ...keptCalendars } = held.registration.keptCalendars;
      await manifests.setCredential(manifestId, { kind: 'oauth2', secret: { ...held.registration, keptCalendars } });
      return calendarId;
    },

    /** Whether people can connect through this server at all. */
    async reachNow(forwarded: boolean): Promise<ConnectReach> {
      return connectReachOf(await deps.reach(forwarded), deps.development?.() === true);
    },

    /** The address to register at the provider, built only from the stored public origin. */
    async redirectUri(addOnKey: string): Promise<string | null> {
      const origin = await deps.publicOrigin();
      return origin === null ? null : redirectUriFor(origin, addOnKey);
    },

    /** A link for a row, for the add-ons it may use. A new one retires the row's last. */
    async linkForRow(target: AccountTarget, table: AccountTable, input: { createdBy: string | null; forwarded: boolean; self?: boolean; only?: string; deliver?: (url: string, about: string) => Promise<boolean> }): Promise<{ url: string; link: ConnectLink; address: string | null; person: string | null }> {
      const origin = await assertCanConnect(input.forwarded);
      const row = await deps.rows.read(target.connectionId, target.tableName, target.rowKey);
      if (!rowIsLive(row, table.rule)) throw new ConnectRefusedError('NO_PROVIDER', 'This row cannot connect an account.');
      const offered = await offeredFor(target, table);
      const providers = input.only === undefined ? offered : offered.filter((key) => key === input.only);
      if (providers.length === 0) throw new ConnectRefusedError('NOT_SET_UP', 'No connected-account add-on is set up for this row yet.');
      const ids: string[] = [];
      for (const key of providers) {
        const found = await providerOn(target, table, key);
        if (found !== null) ids.push(found.install.row.id);
      }
      const person = personOf(row, table.rule);
      const minted = await mint(target, providers, input.self === true ? SELF_LINK_LIFETIME_MS : LINK_LIFETIME_MS, input.createdBy, origin, ids, person.address, input.deliver);
      return { ...minted, address: person.address, person: person.name };
    },

    /** A link for an install-level account. */
    async linkForInstall(manifestId: string, addOnKey: string, input: { createdBy: string | null; forwarded: boolean }): Promise<{ url: string; link: ConnectLink }> {
      const origin = await assertCanConnect(input.forwarded);
      const held = await installOf(manifestId);
      if (held === null || held.spec.per !== 'install') throw new ConnectRefusedError('NO_PROVIDER', `"${addOnKey}" keeps no install-level account.`);
      if (held.registration === null) throw new ConnectRefusedError('NOT_SET_UP', `"${addOnKey}" has no app registration yet.`);
      return mint(installTarget(manifestId), [addOnKey], SELF_LINK_LIFETIME_MS, input.createdBy, origin, [manifestId], null);
    },

    /** Sends a row's link to the row's own address. Never to one typed by whoever asks. */
    async sendLink(target: AccountTarget, table: AccountTable, input: { createdBy: string | null; forwarded: boolean }): Promise<{ sentTo: string }> {
      const row = await deps.rows.read(target.connectionId, target.tableName, target.rowKey);
      const person = personOf(row, table.rule);
      if (person.address === null) throw new ConnectRefusedError('NO_ADDRESS', 'This row has no e-mail address to send a link to.');
      const address = person.address;
      const { business } = await strangerBusiness(meta);
      await this.linkForRow(target, table, {
        createdBy: input.createdBy,
        forwarded: input.forwarded,
        deliver: (link, about) => mailConnectLink(noticeDeps, { to: address, business: business.name, person: person.name ?? address, link, days: CONNECT_LINK_DAYS, about }),
      });
      return { sentTo: person.address };
    },

    // ─── The door ───────────────────────────────────────────────────────────

    /** What a link opens. Null reads the same for unknown, retired, spent, expired and a row that is gone. */
    async open(token: string): Promise<OpenedLink | null> {
      const link = await repo.linkByHash(hashToken(token), now());
      if (link === null) return null;
      const resolved = await resolveLink(link).catch(() => null);
      if (resolved === null || resolved.providers.length === 0) return null;
      const { business } = await strangerBusiness(meta);
      const name = resolved.books ? await ownBusinessName(meta, { origin: await deps.publicOrigin(), identity: deps.identity }).catch(() => business.name) : business.name;
      const sender = link.createdBy === null ? null : await usersRepo(meta).findById(link.createdBy).catch(() => null);
      return {
        link,
        business: name,
        contact: business.email,
        person: resolved.person,
        address: resolved.address,
        sentBy: sender?.name ?? null,
        calendar: resolved.rule === null || calendarNamer === null ? null : await calendarNamer(link).catch(() => null),
        about: resolved.books ? 'books' : 'calendar',
        home: resolved.home,
        providers: resolved.providers.map(({ key, name }) => ({ key, name })),
      };
    },

    /** Starts a sign-in from the door page. Returns where to send the browser and the nonce for its cookie. */
    async start(input: { token: string; provider: string; forwarded: boolean }): Promise<{ authorizeUrl: string; nonce: string } | null> {
      const link = await repo.linkByHash(hashToken(input.token), now());
      if (link === null) return null;
      const resolved = await resolveLink(link).catch(() => null);
      const provider = resolved?.providers.find((one) => one.key === input.provider);
      if (resolved === null || resolved === undefined || provider === undefined) return null;
      const origin = await assertCanConnect(input.forwarded);
      const held = await installOf(provider.manifestId);
      if (held === null || held.registration === null) return null;

      const endpoints = endpointsFor(held.spec, held.registration);
      const state = randomBytes(32).toString('base64url');
      const nonce = randomBytes(32).toString('base64url');
      const verifier = randomBytes(48).toString('base64url');
      const redirectUri = redirectUriFor(origin, held.spec.key);
      const at = now();
      await repo.putFlow(
        {
          stateHash: hashToken(state),
          nonceHash: hashToken(nonce),
          manifestId: provider.manifestId,
          connectionId: link.connectionId,
          tableName: link.tableName,
          rowKey: link.rowKey,
          linkId: link.id,
          verifierSealed: crypto.encrypt(verifier),
          redirectUri,
          expiresAt: at + FLOW_LIFETIME_MS,
        },
        at,
      );

      const url = new URL(endpoints.authorizeUrl);
      for (const [name, value] of Object.entries(held.spec.authorizeParams)) url.searchParams.set(name, value);
      url.searchParams.set('response_type', 'code');
      url.searchParams.set('client_id', held.registration.clientId);
      url.searchParams.set('redirect_uri', redirectUri);
      url.searchParams.set('state', state);
      url.searchParams.set('code_challenge', createHash('sha256').update(verifier).digest('base64url'));
      url.searchParams.set('code_challenge_method', 'S256');
      if (held.spec.scopes.length > 0) url.searchParams.set('scope', held.spec.scopes.join(' '));
      if (resolved.address !== null) url.searchParams.set('login_hint', resolved.address);
      return { authorizeUrl: url.href, nonce };
    },

    /** Finishes a sign-in: the one place an account is written. */
    async complete(input: { state: string; code: string | null; error: string | null; nonce: string | null; token: string | null }): Promise<DoorOutcome> {
      const flow = await repo.flowByState(hashToken(input.state), now());
      // A wrong browser leaves the flow in place: it cannot burn the right one's sign-in.
      if (flow === null || input.nonce === null || !sameHash(flow.nonceHash, hashToken(input.nonce))) return { outcome: 'nothing' };
      // The cookie says which browser; the link, held only by the tab that pressed Connect, says this answer is that tab's.
      // Without it, someone who signed in on a copied authorize address could send this browser back with their own code.
      const holder = input.token === null ? null : await repo.linkByHash(hashToken(input.token), now());
      if (holder === null || holder.id !== flow.linkId) return { outcome: 'nothing' };
      if (!(await repo.takeFlow(flow.id))) return { outcome: 'nothing' };

      if (input.error !== null) {
        if (input.error === 'access_denied') return { outcome: 'denied' };
        if (input.error === 'consent_required' || input.error === 'interaction_required') return { outcome: 'needs-admin' };
        return { outcome: 'nothing' };
      }
      if (input.code === null) return { outcome: 'nothing' };

      const link = await repo.linkById(flow.linkId, now());
      if (link === null) return { outcome: 'nothing' };
      const resolved = await resolveLink(link).catch(() => null);
      if (resolved === null || resolved === undefined || !resolved.providers.some((one) => one.manifestId === flow.manifestId)) return { outcome: 'nothing' };
      const held = await installOf(flow.manifestId);
      if (held === null || held.registration === null) return { outcome: 'setup' };

      let result;
      try {
        result = await exchangeAuthorizationCode({
          http: held.http,
          connect: endpointsFor(held.spec, held.registration),
          allow: held.spec.allow,
          addOnKey: held.spec.key,
          flow: { codeVerifier: crypto.decrypt(flow.verifierSealed), clientId: held.registration.clientId, clientSecret: held.registration.clientSecret, redirectUri: flow.redirectUri },
          code: input.code,
          now: now(),
        });
      } catch (error) {
        if (error instanceof AddOnOAuthError && (error.providerCode === 'invalid_client' || error.providerCode === 'unauthorized_client')) {
          if (await repo.markRefused(flow.manifestId, error.providerCode, now())) {
            await tellClientRefused(noticeDeps, { appKey: resolved.appKey, provider: providerName(held.manifest) });
          }
          return { outcome: 'setup' };
        }
        return { outcome: 'nothing' };
      }

      const identity = identityOf(held.spec, result.idToken, held.registration.clientId);
      const refreshToken = result.envelope.refreshToken;
      // Saved without one it would read "Connected" and die within the hour.
      if (identity === null || refreshToken === null) return { outcome: 'nothing' };
      const missing = missingScopes(held.spec.requiredScopes, result.scopes);
      if (missing.length > 0) {
        await giveBack(held, flow.manifestId, identity, refreshToken);
        return { outcome: 'partial', missing };
      }

      const target: AccountTarget = { connectionId: flow.connectionId, tableName: flow.tableName, rowKey: flow.rowKey };
      // Someone else connecting a row whose last connection is still on its way out: that one has its last try now.
      for (const old of await repo.forTarget(target)) {
        if (old.state === 'disconnecting' && (old.manifestId !== flow.manifestId || old.subject !== identity.subject)) await end(old.id, { final: true }).catch(() => undefined);
      }
      const already = await repo.forTarget(target);
      const here = already.find((account) => account.manifestId === flow.manifestId);
      if (already.some((account) => account.manifestId !== flow.manifestId)) {
        await giveBack(held, flow.manifestId, identity, refreshToken);
        return { outcome: 'other-provider' };
      }
      const tookOver = here !== undefined && here.subject !== identity.subject ? here : null;
      if (tookOver !== null && !resolved.books) {
        await giveBack(held, flow.manifestId, identity, refreshToken);
        return { outcome: 'different-account' };
      }

      const before = tookOver === null ? null : await repo.tokensOf(tookOver.id).catch(() => null);
      const account = await repo.connect(
        {
          manifestId: flow.manifestId,
          target,
          subject: identity.subject,
          address: identity.address,
          tokens: { accessToken: result.envelope.accessToken, refreshToken },
          expiresAt: result.expiresAt,
          refreshExpiresAt: result.refreshExpiresAt,
          scopes: result.scopes,
          state: 'connected',
        },
        link.id,
        now(),
      );
      // The link went while the provider was answering: a disconnect or a newer link stands.
      if (account === null) {
        await giveBack(held, flow.manifestId, identity, refreshToken);
        return { outcome: 'nothing' };
      }
      await repo.clearRefused(flow.manifestId);
      // A later piece's first steps for a new connection (T08: the first read). Never undoes the connect.
      for (const hook of onConnected) await hook(account).catch(() => undefined);
      // The one before has no business here any more, so its grant goes too.
      if (tookOver !== null && before !== null) await giveBack(held, flow.manifestId, tookOver, before.refreshToken);

      // The door runs as nobody, so the record says what was connected, for which row, through which link.
      await auditRepo(meta)
        .append({
          actorKind: 'system',
          actorId: link.createdBy,
          actorLabel: 'connect link',
          category: 'add-on',
          action: 'connected-account.connected',
          connectionId: target.connectionId,
          changes: { after: { addOn: held.spec.key, table: target.tableName, row: target.rowKey, account: identity.address, reconnect: here !== undefined, ...(tookOver === null ? {} : { before: tookOver.address }) } },
        })
        .catch(() => undefined);

      const address = identity.address;
      const onFile = resolved.address;
      // An account that proves no address is not known to match: the desk is told, as for one that differs.
      const addressDiffers = onFile !== null && (address === null || onFile.toLowerCase() !== address.toLowerCase());
      if (here === undefined || tookOver !== null) {
        const { business } = await strangerBusiness(meta).catch(() => ({ business: { name: '' } }));
        const person = resolved.person ?? onFile ?? held.manifest.name;
        const shown = address ?? identity.subject;
        await tellConnected(noticeDeps, { appKey: resolved.appKey, provider: providerName(held.manifest), person, account: shown });
        if (onFile !== null) await mailConnected(noticeDeps, { to: onFile, business: business.name, person, provider: providerName(held.manifest), account: shown, about: `${account.id}:${account.version}` });
      }
      return {
        outcome: 'connected',
        address,
        addressDiffers,
        testing: result.refreshExpiresAt !== null && result.refreshExpiresAt - now() <= TESTING_GRANT_MS,
      };
    },

    // ─── Ending ─────────────────────────────────────────────────────────────

    end,

    /**
     * Ended by the engine, once its row is still gone when the job runs: the
     * sweep's answer may be an hour old. With the record a person's disconnect
     * writes for itself.
     */
    async endBySystem(accountId: string, why?: AccountEndWhy): Promise<EndResult | null> {
      const account = await repo.find(accountId);
      if (account === null) return null;
      if (account.state !== 'disconnecting' && (await standingOf(account)) !== 'gone' && !(await stillLeft(account, why))) return null;
      const ended = await end(accountId);
      if (ended !== null && ended.waiting !== true) {
        await auditRepo(meta)
          .append({ actorKind: 'system', actorId: null, actorLabel: 'connected accounts', category: 'add-on', action: 'connected-account.ended', connectionId: account.connectionId, changes: { after: { table: account.tableName, row: account.rowKey, ...ended } } })
          .catch(() => undefined);
      }
      return ended;
    },

    /** Every account of an install, before it is removed. */
    async endInstall(manifestId: string): Promise<void> {
      // The install is going, and its grants' client with it: there is no later try.
      for (const account of await repo.forInstall(manifestId)) await end(account.id, { final: true }).catch(() => undefined);
    },

    /**
     * What the tick does: clears what expired, and returns the accounts whose
     * row is gone or switched off, or whose table no longer declares them.
     * A database that cannot answer, or a snapshot that lost the table, ends nothing.
     */
    async sweep(): Promise<{ flows: number; links: number; ending: string[] }> {
      const cleared = await repo.sweep(now());
      const ending: string[] = [];
      const installs = new Set<string>();
      let after: string | null = null;
      for (;;) {
        const page: ConnectedAccount[] = await repo.page(after, 200);
        if (page.length === 0) break;
        for (const account of page) {
          after = account.id;
          installs.add(account.manifestId);
          if (account.state === 'disconnecting' || (await standingOf(account)) === 'gone') ending.push(account.id);
        }
        if (page.length < 200) break;
      }
      for (const manifestId of installs) await warnSecretEnding(manifestId).catch(() => undefined);
      return { ...cleared, ending };
    },
  };
}

export type ConnectedAccounts = ReturnType<typeof createConnectedAccounts>;
export { AccountTokenError };
