// SPDX-License-Identifier: MIT
/**
 * DSN parsing, masking, and the connection-string SSRF guard. Scheme
 * allowlist `postgres|mysql|sqlite`, and a query-parameter allowlist per
 * engine so the string names one host only; cloud-metadata addresses are always
 * refused. Loopback blocking is production-only by default — a DB on the
 * same box is the normal self-host case. `ADMINIUM_NETWORK_POLICY=strict`
 * also refuses the server's own network (private ranges). A production server
 * reaches a source on its own loopback, and a strict one a source on its own
 * network, only when the operator names that host and port in
 * `ADMINIUM_DATABASE_HOSTS` ({@link DatabaseHost}).
 */

import { existsSync } from 'node:fs';
import { isIP } from 'node:net';

import { databaseEndpointFromDsn, type DatabaseEndpoint } from '@adminium/engine/adapter';

import { AppError, HostLookupFailedError, ValidationFailedError, withLogged } from '../errors.js';
import { addressKind, canonicalHost, checkHost, hostSpelling, METADATA_NAME, type HostCheck, type HostLookup, type HostPolicy } from '../net/address-guard.js';
import { addressDenied, isUserHost, type DenyRange, type UserHost } from './user-host.js';

export { canonicalHost } from '../net/address-guard.js';

export interface ParsedDsn {
  scheme: 'postgres' | 'mysql' | 'sqlite';
  host: string | null;
  port: number | null;
  database: string | null;
  user: string | null;
  /** SQLite: the file path. */
  file: string | null;
}

const SCHEME_ALIASES: Readonly<Record<string, ParsedDsn['scheme']>> = {
  postgres: 'postgres',
  postgresql: 'postgres',
  mysql: 'mysql',
  mariadb: 'mysql',
  sqlite: 'sqlite',
  file: 'sqlite',
};

const DEFAULT_PORTS: Readonly<Record<ParsedDsn['scheme'], number | null>> = {
  postgres: 5432,
  mysql: 3306,
  sqlite: null,
};

/** Split a DSN into its parts without judging its parameters (masking, comparison). */
function readDsn(dsn: string): { parsed: ParsedDsn; url: URL | null } {
  const schemeMatch = /^([a-z][a-z0-9+.-]*):/i.exec(dsn);
  const rawScheme = schemeMatch?.[1]?.toLowerCase();
  const scheme = rawScheme === undefined ? undefined : SCHEME_ALIASES[rawScheme];
  if (scheme === undefined) {
    throw new ValidationFailedError('Unsupported DSN scheme — postgres, mysql, or sqlite only.', {
      allowed: ['postgres', 'mysql', 'sqlite'],
    });
  }
  if (scheme === 'sqlite') {
    const file = dsn.replace(/^(sqlite:\/\/|sqlite:|file:)/i, '');
    return { parsed: { scheme, host: null, port: null, database: null, user: null, file }, url: null };
  }
  let url: URL;
  try {
    url = new URL(dsn);
  } catch {
    throw new ValidationFailedError('Malformed DSN.', {});
  }
  const port = url.port.length > 0 ? Number(url.port) : DEFAULT_PORTS[scheme];
  return {
    parsed: {
      scheme,
      host: url.hostname.length > 0 ? url.hostname : null,
      port,
      database: url.pathname.replace(/^\//, '') || null,
      user: url.username.length > 0 ? decodeURIComponent(url.username) : null,
      file: null,
    },
    url,
  };
}

/**
 * The query parameters a DSN may carry, per engine. Anything else is refused.
 *
 * The drivers copy query parameters into their config, and several of them
 * outrank the URL: `pg` dials `?host=` and `?port=` in place of the host the
 * guard checked (a unix socket too, `?host=/var/run/postgresql`) and reads
 * `sslcert`, `sslkey` and `sslrootcert` from disk; `mysql2` dials
 * `?socketPath=` and takes `flags`, `localAddress` and `multipleStatements`.
 * So the guard cannot check "the host" unless the string can name only one.
 * The lists hold what managed providers and ORMs put in the strings they hand
 * out (Neon's `channel_binding`, Prisma's `schema` and `pgbouncer`), none of
 * which moves the connection elsewhere.
 */
const ALLOWED_PARAMETERS: Readonly<Record<'postgres' | 'mysql', ReadonlySet<string>>> = {
  postgres: new Set([
    'sslmode',
    'ssl',
    'sslnegotiation',
    'channel_binding',
    'uselibpqcompat',
    'application_name',
    'fallback_application_name',
    'connect_timeout',
    'options',
    'search_path',
    'pgbouncer',
    'schema',
    'connection_limit',
    'pool_timeout',
    'sslaccept',
  ]),
  // Prisma's `sslaccept`, `connection_limit` and `pool_timeout` are not mysql2 options: it warns and ignores them.
  mysql: new Set(['ssl', 'sslmode', 'charset', 'timezone', 'connectTimeout', 'sslaccept', 'connection_limit', 'pool_timeout']),
};

const PG_SSLMODES = new Set(['disable', 'allow', 'prefer', 'require', 'verify-ca', 'verify-full', 'no-verify']);
const PG_SSL_FLAGS = new Set(['true', 'false', '1', '0', 'no-verify']);

/**
 * mysql2 parses `?ssl=` as JSON when it can. A profile name or a bare boolean
 * passes; an object may only switch certificate checking, because every other
 * TLS option it could carry (`ca`, `servername`, `checkServerIdentity`) changes
 * what the connection trusts or where it believes it is.
 */
function mysqlSslAllowed(value: string): boolean {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return true; // a profile name: mysql2 refuses an unknown one itself
  }
  if (typeof parsed === 'boolean') return true;
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
  return Object.entries(parsed).every(([key, v]) => key === 'rejectUnauthorized' && typeof v === 'boolean');
}

function assertDsnParameters(scheme: 'postgres' | 'mysql', url: URL): void {
  const allowed = ALLOWED_PARAMETERS[scheme];
  for (const [name, value] of url.searchParams) {
    if (!allowed.has(name)) {
      throw new ValidationFailedError(
        `The connection string's "${name}" parameter is not allowed. Remove it from the string; the host, port and database go before the "?".`,
        { parameter: name, allowed: [...allowed] },
      );
    }
    const valueOk =
      scheme === 'postgres'
        ? (name !== 'sslmode' || PG_SSLMODES.has(value)) && (name !== 'ssl' || PG_SSL_FLAGS.has(value))
        : name !== 'ssl' || mysqlSslAllowed(value);
    if (!valueOk) {
      throw new ValidationFailedError(`The connection string's "${name}" parameter has a value that is not allowed.`, {
        parameter: name,
      });
    }
  }
  // Both drivers percent-decode the host before they dial it, so
  // `%31%32%37.0.0.1` reaches 127.0.0.1 and `%2Fvar%2Frun%2Fpostgresql` a unix
  // socket while the guard reads neither. No real host name needs a `%`.
  if (url.hostname.includes('%')) {
    throw new ValidationFailedError('The connection string\'s host may not be percent-encoded.', {});
  }
}

/** Parse + allowlist a DSN; throws 422 `VALIDATION_FAILED` outside the grammar. */
export function parseDsn(dsn: string): ParsedDsn {
  const { parsed, url } = readDsn(dsn);
  if (url !== null && parsed.scheme !== 'sqlite') assertDsnParameters(parsed.scheme, url);
  return parsed;
}

export interface DsnGuardOptions {
  /** Default: `NODE_ENV === 'production'` at the call site. */
  blockLoopback?: boolean | undefined;
  /**
   * Refuse the server's own network (private ranges) too: what
   * `ADMINIUM_NETWORK_POLICY=strict` asks. A string can only be judged by an
   * address written as numbers; a name is judged where it is looked up.
   */
  blockPrivate?: boolean | undefined;
}

/** What the guard knows about a host from how it is written: no lookup. */
const classifyHost = hostSpelling;

/**
 * Shared outbound-host SSRF guard. Cloud-metadata endpoints (169.254.0.0/16,
 * IPv6 link-local, metadata.google.internal, the AWS IPv6 IMDS fd00:ec2::254)
 * are ALWAYS blocked — that is the credential-theft target; loopback is
 * blocked only per {@link DsnGuardOptions}. The host is read as the resolver
 * reads it ({@link canonicalHost}). Used for both source DSNs and any
 * user-configurable outbound URL (e.g. the LLM provider baseUrl). Throws 422.
 */
export function assertOutboundHostAllowed(host: string, opts: DsnGuardOptions = {}): void {
  const h = classifyHost(host);
  if (h.metadata) {
    throw new ValidationFailedError('Host resolves to a blocked address range.', { host: h.host });
  }
  if (h.loopback && opts.blockLoopback === true) {
    throw new ValidationFailedError('Loopback hosts are not allowed in production.', { host: h.host });
  }
  if (opts.blockPrivate === true && isIP(h.host) !== 0 && addressKind(h.host) === 'private') {
    throw new ValidationFailedError(`The host ${h.host} is on this server's own network, which ADMINIUM_NETWORK_POLICY=strict does not call.`, {
      host: h.host,
      variable: 'ADMINIUM_NETWORK_POLICY',
    });
  }
}

/**
 * One `ADMINIUM_DATABASE_HOSTS` entry: a database host a production server may
 * reach although it is on loopback. Source connections only (data and
 * introspect DSNs, the `ADMINIUM_SOURCE_URL` seed, a project's databases),
 * never the meta store, storage, webhooks or AI addresses.
 *
 * Host AND port, because loopback on a one-server install is every service on
 * the box: naming `localhost:5432` lets Postgres through and leaves Redis on
 * 6379 and the box's own admin ports refused. A cloud-metadata address is never
 * an entry ({@link parseDatabaseHost} refuses it) and never passes the guard
 * even if a list holds one.
 */
export interface DatabaseHost {
  /** Lowercase, no trailing dot, no IPv6 brackets, as the resolver reads it. A wildcard's suffix after `*.`. */
  host: string;
  /** Null: the engine's own port (5432 / 3306), decided when a DSN is matched. */
  port: number | null;
  /** `*.suffix`: any name under the suffix (not the suffix itself, never an address). */
  wildcard: boolean;
}

export type DatabaseHostParse = { ok: true; entry: DatabaseHost } | { ok: false; reason: 'invalid' | 'metadata' };

/** A name's label; `_` is allowed because Docker service and container names carry it. */
const HOST_LABEL = /^[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?$/;

/**
 * Read one `host[:port]` entry: a name, an IPv4 address, an IPv6 address (in
 * brackets when it has a port), or `*.suffix` with at least two labels after
 * the `*.` (the `ADMINIUM_CSP_IMG_HOSTS` rule: `*.com` is not a host).
 */
export function parseDatabaseHost(raw: string): DatabaseHostParse {
  const invalid = { ok: false, reason: 'invalid' } as const;
  const text = raw.trim().toLowerCase();
  let host: string;
  let portText: string | undefined;
  let wildcard = false;
  const bracketed = /^\[([0-9a-f:.]+)\](?::(\d{1,5}))?$/.exec(text);
  if (bracketed !== null) {
    host = bracketed[1] ?? '';
    portText = bracketed[2];
    if (isIP(host) !== 6) return invalid;
  } else if ((text.match(/:/g) ?? []).length > 1) {
    // A bare IPv6 address takes no port: `::1:5432` is an address, not `::1` port 5432.
    host = text;
    if (isIP(host) !== 6) return invalid;
  } else {
    const match = /^(\*\.)?([a-z0-9_.-]+)(?::(\d{1,5}))?$/.exec(text);
    if (match === null) return invalid;
    wildcard = match[1] !== undefined;
    host = (match[2] ?? '').replace(/\.$/, '');
    portText = match[3];
    const labels = host.split('.');
    if (!labels.every((label) => HOST_LABEL.test(label))) return invalid;
    // `*.0.0.1` would read as every address ending in .0.0.1.
    if (wildcard && (labels.length < 2 || /^\d+$/.test(labels.at(-1) ?? ''))) return invalid;
  }
  const port = portText === undefined ? null : Number(portText);
  if (port !== null && (port < 1 || port > 65535)) return invalid;
  if (wildcard) {
    if (METADATA_NAME.endsWith(`.${host}`)) return { ok: false, reason: 'metadata' };
    return { ok: true, entry: { host, port, wildcard } };
  }
  const h = classifyHost(host);
  if (h.metadata) return { ok: false, reason: 'metadata' };
  return { ok: true, entry: { host: h.host.replace(/\.$/, ''), port, wildcard } };
}

/**
 * Whether a parsed DSN's host and port are on the list. Read from the parsed
 * DSN, whose parameters {@link parseDsn} has already held to the allow-list,
 * so the host matched is the one the driver dials: a `?host=` cannot sit
 * behind a listed name.
 */
export function databaseHostListed(
  hosts: readonly DatabaseHost[] | undefined,
  parsed: Pick<ParsedDsn, 'scheme' | 'host' | 'port'>,
): boolean {
  if (hosts === undefined || hosts.length === 0 || parsed.host === null || parsed.scheme === 'sqlite') return false;
  const defaultPort = DEFAULT_PORTS[parsed.scheme];
  const host = canonicalHost(parsed.host).replace(/\.$/, '');
  const port = parsed.port ?? defaultPort;
  const address = isIP(host) !== 0;
  return hosts.some(
    (entry) =>
      (entry.port ?? defaultPort) === port &&
      (entry.wildcard ? !address && host.endsWith(`.${entry.host}`) : host === entry.host),
  );
}

/** `localhost:5432`, `[::1]:5432`: the entry that would list this DSN's host and port. */
function databaseHostEntry(parsed: ParsedDsn): string {
  const host = canonicalHost(parsed.host ?? '').replace(/\.$/, '');
  const port = parsed.port ?? DEFAULT_PORTS[parsed.scheme];
  return `${host.includes(':') ? `[${host}]` : host}:${String(port)}`;
}

/**
 * The `ADMINIUM_DATABASE_HOSTS` entry a DSN on loopback still needs, or null
 * when it needs none (not loopback, already listed, SQLite, or not a DSN at
 * all: those are someone else's error). For the boot's fail-fast row.
 */
export function unlistedLoopbackEntry(dsn: string, hosts: readonly DatabaseHost[] | undefined): string | null {
  let parsed: ParsedDsn;
  try {
    parsed = parseDsn(dsn);
  } catch {
    return null;
  }
  if (parsed.scheme === 'sqlite' || parsed.host === null) return null;
  const h = classifyHost(parsed.host);
  if (h.metadata || !h.loopback || databaseHostListed(hosts, parsed)) return null;
  return databaseHostEntry(parsed);
}

/**
 * SSRF guard for a user-configurable outbound http(s) URL — the LLM provider
 * baseUrl (openai-compatible accepts an arbitrary one). Rejects non-http(s)
 * schemes and applies {@link assertOutboundHostAllowed}. Throws 422.
 */
export function guardOutboundUrl(rawUrl: string, opts: DsnGuardOptions = {}): void {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new ValidationFailedError('Invalid URL.', { url: rawUrl });
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new ValidationFailedError('Only http and https URLs are allowed.', { protocol: url.protocol });
  }
  assertOutboundHostAllowed(url.hostname, opts);
}

export interface DsnCheckOptions extends DsnGuardOptions {
  /**
   * The engine the string will be handed to. The drivers do not look at the
   * scheme: `pg` and `mysql2` read a `sqlite:` string as a URL and dial its
   * host and parameters, which the guard skips for SQLite. So a string whose
   * scheme names a different engine is refused.
   */
  engine?: string | undefined;
  /**
   * `ADMINIUM_DATABASE_HOSTS`: a host and port on this list passes the loopback
   * check. Never the metadata check.
   */
  databaseHosts?: readonly DatabaseHost[] | undefined;
  /**
   * "Allow databases on this server" is on (`connections.allowLocalDatabases`,
   * `local-databases.ts`): any loopback host and port passes, as the list's
   * entries do. Never the metadata check.
   */
  localDatabases?: boolean | undefined;
  /**
   * `ADMINIUM_DATABASE_USER_HOST`, passed only while `ADMINIUM_YOUR_DATABASE`
   * is set (`connections/user-host.ts`): a DSN on this host and port is held
   * to the public internet on every lookup and re-check (no loopback, private,
   * reserved or metadata address, nothing on {@link denyAddresses}), never
   * listed, and gets the TLS defaults of {@link userHostTlsParams}.
   */
  userHost?: UserHost | null | undefined;
  /** `ADMINIUM_DATABASE_DENY_ADDRESSES`: addresses the user host may never resolve to. */
  denyAddresses?: readonly DenyRange[] | undefined;
  /**
   * Refuse reserved and special-purpose ranges for a host that is not the user host (`adminium check-source`).
   * The user host always refuses them; other sources, under `strict` too, are not held to it.
   */
  blockReserved?: boolean | undefined;
  /**
   * Trial and hosted mode: a refusal never repeats the address a name resolved
   * to (the person reading it is not the operator), in its message or details.
   */
  hideAddresses?: boolean | undefined;
}

/** The host policy the user's own host is held to: the public internet, and none of the fleet's addresses. */
export function userHostPolicy(deny: readonly DenyRange[] | undefined, lookup?: HostLookup): HostPolicy {
  return {
    blockLoopback: true,
    blockPrivate: true,
    blockReserved: true,
    listed: false,
    failClosed: true,
    denied: (address) => addressDenied(address, deny),
    lookup,
  };
}

/**
 * The user host's TLS when its URL says none: Postgres `sslmode=verify-full`
 * for a name and `require` (encrypted, the certificate not checked against an
 * address it cannot name) for an IP; MySQL `ssl={"rejectUnauthorized":true}`
 * for a name and `false` for an IP. Plain text only when the URL says
 * `sslmode=disable`. What the URL sets otherwise is kept.
 */
export function userHostTlsParams(scheme: 'postgres' | 'mysql', host: string, params: Readonly<Record<string, string>>): Record<string, string> {
  const address = isIP(canonicalHost(host)) !== 0;
  const next: Record<string, string> = { ...params };
  const mode = params['sslmode']?.toLowerCase();
  if (scheme === 'postgres') {
    if (mode === undefined) {
      if (params['ssl'] === 'no-verify') return next;
      if (address) {
        next['sslmode'] = 'require';
        // `pg` reads plain `require` as verify-full; libpq's meaning is the one asked for.
        next['uselibpqcompat'] = 'true';
      } else {
        next['sslmode'] = 'verify-full';
        delete next['uselibpqcompat'];
      }
    }
    return next;
  }
  if (mode === 'disable' || mode === 'disabled') {
    delete next['ssl'];
    return next;
  }
  const ssl = params['ssl'];
  let plain = ssl === undefined;
  if (ssl !== undefined) {
    try {
      plain = JSON.parse(ssl) === false;
    } catch {
      plain = false;
    }
  }
  if (plain) next['ssl'] = JSON.stringify({ rejectUnauthorized: !address });
  return next;
}

/**
 * The SSRF guard, run before any dial. Cloud-metadata is always blocked;
 * loopback per {@link DsnGuardOptions}, unless the host and port are on
 * `databaseHosts` or `localDatabases` is on; a scheme that does not match the engine is refused.
 * Throws 422.
 */
export function guardDsn(dsn: string, opts: DsnCheckOptions = {}): ParsedDsn {
  const parsed = parseDsn(dsn);
  if (opts.engine !== undefined && parsed.scheme !== opts.engine) {
    throw new ValidationFailedError(
      `This is a ${parsed.scheme} connection string, but the connection is for ${opts.engine}. Use a ${opts.engine} string, or pick ${parsed.scheme} as the engine.`,
      { scheme: parsed.scheme, engine: opts.engine },
    );
  }
  if (parsed.scheme === 'sqlite') return parsed;
  // No host means the driver's default, which is this machine.
  if (parsed.host === null && opts.blockLoopback === true) {
    throw new ValidationFailedError('The connection string names no host.', {});
  }
  const h = classifyHost(parsed.host ?? '');
  if (h.metadata) {
    throw new ValidationFailedError('Host resolves to a blocked address range.', { host: h.host });
  }
  if (h.loopback && opts.blockLoopback === true && opts.localDatabases !== true && !databaseHostListed(opts.databaseHosts, parsed)) {
    const entry = databaseHostEntry(parsed);
    throw new ValidationFailedError(
      `Loopback hosts are not allowed in production. If this database runs on this server, add ${entry} to ADMINIUM_DATABASE_HOSTS.`,
      { host: h.host, port: parsed.port, variable: 'ADMINIUM_DATABASE_HOSTS', entry },
    );
  }
  return parsed;
}

export interface DsnResolveOptions extends DsnCheckOptions {
  /** Test seam: the lookup ({@link HostLookup}). */
  lookup?: HostLookup | undefined;
}

export interface CheckedDsn {
  parsed: ParsedDsn;
  /**
   * What the driver is built from (Postgres, MySQL): the DSN's fields, its
   * parameters already held to the allow-list, and, where the guard looked the
   * host up, the addresses that passed. Null for SQLite.
   */
  endpoint: DatabaseEndpoint | null;
}

/**
 * How long one re-check's answer serves new connections. A pool opens a burst
 * of sockets within milliseconds, and they share one lookup; past this, the
 * next socket looks the name up again. Five seconds is the TTL RDS and Aurora
 * put on their endpoints, so after a failover moves the name, new
 * connections follow it within about one TTL instead of dialling the old
 * primary until a restart. A lookup is cheap; staying on a stale address is
 * not.
 */
export const ADDRESS_RECHECK_MS = 5_000;

/** The error a connection fails with when the re-check refuses: `code` reads as a connection failure in both adapters. */
function recheckRefusal(check: Extract<HostCheck, { ok: false }>, hide = false): Error {
  const at = check.address === undefined || hide ? '' : ` (${check.address})`;
  const why =
    check.reason === 'unresolved'
      ? `The host ${check.host} could not be looked up.`
      : `The host ${check.host} now resolves to an address this server does not connect to${at}: ${check.reason}.`;
  return Object.assign(new Error(why), { code: 'ENOTFOUND', reason: check.reason });
}

/**
 * The guard's lookup, run again for each new connection under the SAME policy
 * as the first check (never a looser one): what the adapters dial through
 * (`DatabaseEndpoint.resolveAddresses`). One answer serves every socket asked
 * for within {@link ADDRESS_RECHECK_MS}, and sockets asking while a lookup is
 * in flight wait for it. A refusal is not kept: the next socket asks again.
 */
export function addressRechecker(
  host: string,
  policy: HostPolicy,
  first: readonly string[],
  now: () => number = () => Date.now(),
  hideAddresses = false,
): () => Promise<readonly string[]> {
  // An empty first answer (a name that did not resolve, let through outside production) is not reused.
  let held: { at: number; addresses: readonly string[] } | null = first.length > 0 ? { at: now(), addresses: first } : null;
  let pending: Promise<readonly string[]> | null = null;
  return () => {
    if (held !== null && now() - held.at < ADDRESS_RECHECK_MS) return Promise.resolve(held.addresses);
    if (pending !== null) return pending;
    pending = checkHost(host, policy)
      .then((check) => {
        if (!check.ok) throw recheckRefusal(check, hideAddresses);
        // Outside production an unresolved name passes with no address: the driver's own error, as before.
        if (check.addresses.length === 0) throw Object.assign(new Error(`getaddrinfo ENOTFOUND ${host}`), { code: 'ENOTFOUND', hostname: host });
        held = { at: now(), addresses: check.addresses };
        return check.addresses;
      })
      .finally(() => {
        pending = null;
      });
    return pending;
  };
}

/**
 * {@link guardDsn}, then the lookup, for a DSN about to be dialled: run on
 * every new pool, not only when the connection is saved, because a name can
 * answer differently tomorrow.
 *
 * The host is looked up as the driver would look it up and EVERY address is
 * checked: cloud metadata always, everywhere; loopback where it is refused
 * (production) unless the host and port are on `databaseHosts`. The
 * addresses that passed go into the endpoint, and the driver connects to
 * checked addresses and nothing else, so a second lookup cannot swap them
 * (DNS rebinding). Each NEW connection of the pool runs the same check again
 * ({@link addressRechecker}), so a name that moves (a failover) is followed
 * and a name moved somewhere refused is refused on the next connection.
 *
 * Under `ADMINIUM_NETWORK_POLICY=strict` ({@link DsnGuardOptions.blockPrivate})
 * the same lookup also refuses the server's own network, unless the host and
 * port are on `databaseHosts`; it runs wherever strict is set, production or
 * not.
 *
 * Where loopback or private addresses are refused, a name that does not
 * resolve is refused: an answer that fails now may succeed with any address
 * the next time. Where neither is (the desktop app, `dev`), only metadata is
 * refused, and a name that does not resolve is let through for the driver to
 * report, so a machine offline still opens its own databases. Throws 422 for
 * a refusal, 502 `HOST_LOOKUP_FAILED` for a name that could not be looked up
 * where that fails closed.
 */
export async function checkDsn(dsn: string, opts: DsnResolveOptions = {}): Promise<CheckedDsn> {
  const parsed = guardDsn(dsn, opts);
  if (parsed.scheme === 'sqlite') return { parsed, endpoint: null };
  const built = databaseEndpointFromDsn(dsn, parsed.scheme === 'postgres' ? 'uri' : 'component');
  if (built === null) throw new ValidationFailedError('Malformed DSN.', {});
  if (parsed.host === null) return { parsed, endpoint: built };
  const user = isUserHost(opts.userHost, parsed.host, parsed.port);
  const endpoint = user ? { ...built, params: userHostTlsParams(parsed.scheme, parsed.host, built.params) } : built;
  const blockPrivate = opts.blockPrivate === true;
  const policy: HostPolicy = user
    ? userHostPolicy(opts.denyAddresses, opts.lookup)
    : {
        // "Allow databases on this server" lets any loopback address through; private and metadata are still checked.
        blockLoopback: opts.blockLoopback === true && opts.localDatabases !== true,
        blockPrivate,
        blockReserved: opts.blockReserved === true,
        listed: databaseHostListed(opts.databaseHosts, parsed),
        failClosed: opts.blockLoopback === true || blockPrivate,
        lookup: opts.lookup,
      };
  const hide = opts.hideAddresses === true;
  const check = await checkHost(parsed.host, policy);
  if (check.ok) {
    // An address needs no lookup: it was checked as written, and stays what it is.
    if (!check.looked) return { parsed, endpoint: { ...endpoint, addresses: check.addresses } };
    return {
      parsed,
      endpoint: { ...endpoint, addresses: check.addresses, resolveAddresses: addressRechecker(parsed.host, policy, check.addresses, undefined, hide) },
    };
  }
  const at = check.address === undefined || hide ? '' : ` (${check.address})`;
  const address = hide ? {} : { address: check.address };
  if (user) {
    // The user's own host: one refusal, in words that name no address and no operator variable.
    if (check.reason === 'unresolved') throw new HostLookupFailedError(check.host);
    // Why (denied, private, reserved…) is the operator's to read, in the server log; the person is told only that.
    throw withLogged(new ValidationFailedError(`The host ${check.host} resolves to an address this server does not connect to.`, { host: check.host, ...address }), {
      host: check.host,
      reason: check.reason,
    });
  }
  switch (check.reason) {
    case 'metadata':
    case 'denied':
      throw new ValidationFailedError('Host resolves to a blocked address range.', { host: check.host, ...address });
    case 'reserved':
      // Asked for by `check-source` only (`blockReserved`).
      throw new ValidationFailedError(`The host ${check.host} resolves to a reserved address range${at}, which this server does not connect to.`, { host: check.host, ...address });
    case 'loopback': {
      const entry = databaseHostEntry(parsed);
      throw new ValidationFailedError(
        `The host ${check.host} is on this server${at}. Loopback hosts are not allowed in production. If this database runs on this server, add ${entry} to ADMINIUM_DATABASE_HOSTS.`,
        { host: check.host, ...address, port: parsed.port, variable: 'ADMINIUM_DATABASE_HOSTS', entry },
      );
    }
    case 'private': {
      const entry = databaseHostEntry(parsed);
      throw new ValidationFailedError(
        `The host ${check.host} is on this server's own network${at}, which ADMINIUM_NETWORK_POLICY=strict does not connect to. If this database is meant to be reached, add ${entry} to ADMINIUM_DATABASE_HOSTS.`,
        { host: check.host, ...address, port: parsed.port, variable: 'ADMINIUM_DATABASE_HOSTS', entry, policy: 'strict' },
      );
    }
    case 'unresolved':
      throw new HostLookupFailedError(check.host);
  }
}

/** The file a SQLite address names, when nothing is at that path; null for any other address, and for a file that is there. */
export function missingSqliteFile(dsn: string): string | null {
  const parsed = parseDsn(dsn);
  if (parsed.scheme !== 'sqlite' || parsed.file === null || parsed.file === ':memory:') return null;
  return existsSync(parsed.file) ? null : parsed.file;
}

/** `postgres://ava:secret@db.acme.io:5432/prod` → `postgres://ava@db.acme.io:5432/prod`. */
export function maskDsn(dsn: string | null): string | null {
  if (dsn === null) return null;
  let parsed: ParsedDsn;
  try {
    parsed = readDsn(dsn).parsed;
  } catch {
    return null; // never leak an unparseable (possibly credentialed) string
  }
  if (parsed.scheme === 'sqlite') return `sqlite:${parsed.file ?? ''}`;
  const auth = parsed.user === null ? '' : `${parsed.user}@`;
  const port = parsed.port === null ? '' : `:${String(parsed.port)}`;
  const db = parsed.database === null ? '' : `/${parsed.database}`;
  return `${parsed.scheme}://${auth}${parsed.host ?? ''}${port}${db}`;
}

/**
 * True when two DSNs point at the same physical database (host+port+db, or
 * the same SQLite file) — drives the meta-placement same-db check.
 */
export function sameDatabase(a: string | null, b: string | null): boolean {
  if (a === null || b === null) return false;
  let pa: ParsedDsn;
  let pb: ParsedDsn;
  try {
    pa = readDsn(a).parsed;
    pb = readDsn(b).parsed;
  } catch {
    return false;
  }
  if (pa.scheme !== pb.scheme) return false;
  if (pa.scheme === 'sqlite') return pa.file !== null && pa.file === pb.file;
  const hostA = pa.host?.toLowerCase() ?? '';
  const hostB = pb.host?.toLowerCase() ?? '';
  const localA = hostA === 'localhost' || hostA === '127.0.0.1' ? 'localhost' : hostA;
  const localB = hostB === 'localhost' || hostB === '127.0.0.1' ? 'localhost' : hostB;
  return localA === localB && pa.port === pb.port && pa.database === pb.database;
}

/** 409 `META_PLACEMENT_INVALID` (enforced server-side). */
export class MetaPlacementError extends AppError {
  override readonly name = 'MetaPlacementError';

  constructor(message: string, details?: unknown) {
    super(409, 'META_PLACEMENT_INVALID', message, details);
  }
}

/**
 * 409 `META_PREFIX_COLLISION` — the meta store points at a database that
 * ALREADY contains `adminium_*` tables Adminium did not create.
 *
 * The sibling of {@link MetaPlacementError}: both refuse a meta-store PLACEMENT
 * before anything is written, and both exist because the alternative is a
 * failure the operator cannot read. Placement's alternative is a migration that
 * dies on a permission error; this one's is a `CREATE TABLE adminium_users`
 * landing on somebody else's `adminium_users` — a mid-migration DDL error naming
 * one table, from a runner that has already committed the migrations before it
 * (is up-only, so there is no rollback to a clean state).
 *
 * Thrown by `ConnectionManager.assertMetaPrefixAvailable`, which is where the
 * remedy lives too — see that method for why the ledger is the discriminator.
 */
export class MetaPrefixCollisionError extends AppError {
  override readonly name = 'MetaPrefixCollisionError';

  constructor(message: string, details?: unknown) {
    super(409, 'META_PREFIX_COLLISION', message, details);
  }
}
