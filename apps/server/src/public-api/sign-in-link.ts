// SPDX-License-Identifier: MIT
/**
 * Signing in by an emailed link: a person types only their address, and a
 * one-use link (with a six-digit code for another device) goes to it.
 *
 * ── THE SAME ANSWER FOR ANY ADDRESS ────────────────────────────────────────
 * The request answers 202 before anything depends on the address: whether
 * mail is set up and the app has a public address are asked first, the same
 * for everyone, and the rest — the caps, the lookup, the challenge, the mail —
 * runs later, in a job on the meta queue. An address that is nobody's gets a
 * DECOY challenge in the same shape as a real one (a code nobody was sent, a
 * token nobody holds), so everything a caller can reach afterwards — the caps,
 * the code path's tries, its day lock — behaves the same for a client and a
 * stranger. Every count is keyed by the address's keyed hash, never by the
 * person's row: a miss is capped and locked exactly as a hit is.
 *
 * ── THE NUMBERS ────────────────────────────────────────────────────────────
 * Per address: three links in fifteen minutes and ten a day, at most three
 * live at once, each for twenty minutes and one use. Five tries per code; ten
 * wrong codes in a day lock the CODE path only — a link's 256-bit token cannot
 * be guessed, so the link in the person's mailbox still works. A new link
 * never takes back an earlier one: a stranger who knows the address can make
 * it receive mail, but cannot void the link its owner is about to press.
 *
 * ── WHAT THE LINK OPENS ────────────────────────────────────────────────────
 * The link names the app's own guest side (`guest-base.ts`), never the host a
 * request came in on, and carries the token in the fragment (`/c#<token>`) so
 * no server or proxy log holds it. Opening it shows a page asking to
 * continue: reading the first name (`peek`) spends nothing, and only the
 * continue (`verify`) uses the link and opens a session — at `verified`, the
 * one way a session begins for such a person. The link stays valid only while
 * the address on the person's row is still the one it was sent to.
 */
import type { RememberDefinition } from './remember.js';
import { createHash, randomBytes } from 'node:crypto';

import type { Outbox } from '@adminium/manifest';
import {
  appOutboxesRepo,
  publicChallengesRepo,
  publicKeysRepo,
  publicScopesRepo,
  settingsRepo,
  connectionTenantConfig,
  customerSurfaceId,
  type MetaDb,
  type PublicChallenge,
} from '@adminium/meta';
import { sql, type Kysely } from 'kysely';
import { z } from 'zod';

import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import type { DsnCrypto } from '@adminium/meta';
import { compileFilter } from '../crud/filters.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { SIGN_IN_LINK_TEMPLATE_KEY, enqueueEmail } from '../email/send.js';
import type { JobRegistry } from '../jobs/registry.js';
import { appContact } from '../outbox/sender.js';
import { CODE_TRIES, DAY_MS, codeBinding, codeMatches, hashAddress, hashCode, newCode, normaliseAddress } from './claim-code.js';
import { MAIN_SURFACE } from '../surfaces/customer-surfaces.js';
import { guestBaseOfKey } from './guest-base.js';
import { mandatoryAt } from './relative-filters.js';
import type { PublicViews } from './runtime.js';
import { compileScope, type CompiledResource, type CompiledScope, type TableColumnLookup } from './scope.js';

/** The challenge purpose a link and its code are stored under. */
export const LINK_PURPOSE = 'link';
/**
 * A link an app's own email carries (`sign-in-link-minter.ts`): the same link,
 * with no code, counted toward no caps.
 */
export const LINK_MAIL_PURPOSE = 'link-mail';
/** Every purpose a link that opens a session is stored under. */
const OPENING_PURPOSES: ReadonlySet<string> = new Set([LINK_PURPOSE, LINK_MAIL_PURPOSE]);
/** How long a link (and its code) lasts. */
export const LINK_TTL_MS = 20 * 60_000;
/** Per address: links in fifteen minutes, links a day, links live at once. */
export const LINK_SENDS_15M = 3;
export const LINK_SENDS_DAY = 10;
export const LINK_LIVE_MAX = 3;
/** Wrong codes a day that lock an address's code path (never its links). */
export const LINK_CODE_FAILURES_DAY = 10;
/** How long after it was sent a link may ask for a new one (once). */
export const LINK_RESEND_WITHIN_MS = DAY_MS;
/** A link's session lasts this long idle, and never longer than the cap. */
export const LINK_SESSION_IDLE_MS = 30 * 60_000;
export const LINK_SESSION_MAX_MS = 12 * 60 * 60_000;

/** The job that does everything an address decides, after the request has answered. */
export const SIGN_IN_LINK_JOB_KIND = 'public.sign-in-link';

/** Who a link's counts are kept against: the address, by its keyed hash — a hit and a miss alike. */
export function linkSubject(destinationHash: string): string {
  return `addr:${destinationHash}`;
}

/** A fresh token (32 random bytes) and the SHA-256 the challenge keeps instead of it. */
export function newLinkToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, hash: hashLinkToken(token) };
}

export function hashLinkToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** What a link challenge opens: the person's row by its key, or nothing (a decoy). */
interface LinkPointer {
  v: 1;
  row: string | number | null;
}

export function sealPointer(crypto: DsnCrypto, row: unknown): string {
  const value = typeof row === 'number' || typeof row === 'string' ? row : row === null || row === undefined ? null : String(row);
  return crypto.encrypt(JSON.stringify({ v: 1, row: value } satisfies LinkPointer));
}

/** The row a challenge opens, or null for a decoy or anything unreadable. */
export function openPointer(crypto: DsnCrypto, sealed: string | null): string | number | null {
  if (sealed === null) return null;
  try {
    const parsed = JSON.parse(crypto.decrypt(sealed)) as Partial<LinkPointer>;
    return parsed.v === 1 && (typeof parsed.row === 'string' || typeof parsed.row === 'number') ? parsed.row : null;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------ the identity */

/** The identity a key signs people in through by link, as the request path needs it. */
export interface LinkIdentity {
  ref: string;
  resource: CompiledResource;
  /** The column holding the address. */
  email: string;
  /** The column a session is pinned to (the row's key). */
  column: string;
  /** "Keep me signed in on this device" (LA13), when the app offers it. */
  remember?: RememberDefinition | undefined;
}

/** The link identity of a compiled scope, or null when the key signs nobody in that way. */
export function linkIdentityOf(scope: CompiledScope): LinkIdentity | null {
  const claim = scope.claim;
  if (claim === null || claim === undefined || claim.strategy !== 'email-link' || claim.verify !== 'email-link' || claim.email === undefined) return null;
  const resource = scope.byRef.get(claim.ref);
  const column = resource?.claim?.column;
  if (resource === undefined || column === undefined) return null;
  return { ref: claim.ref, resource, email: claim.email, column, ...(claim.remember === undefined ? {} : { remember: claim.remember }) };
}

/** The identity's table rows, narrowed by the identity's own filters — what a claim would see. */
function identityQuery(db: Kysely<SourceDatabase>, view: SnapshotView, table: ResolvedTable, identity: LinkIdentity, timezone: string, dialect: Parameters<typeof compileFilter>[1]['dialect']) {
  let query = db.selectFrom(table.id as never).selectAll();
  const mandatory = mandatoryAt(identity.resource.where, table, timezone);
  if (mandatory !== null) {
    const ctx = { view, table, canReadPii: true, dynamic: db.dynamic, dialect };
    query = query.where((eb) => compileFilter(eb as never, ctx, mandatory));
  }
  return query;
}

/**
 * The one person whose address this is, or null for nobody — or for two,
 * which is nobody's.
 *
 * The database finds the candidates, and the address's own keyed hash
 * decides: a MySQL collation reads `adà@` as `ada@`, and a look-alike
 * spelling must be a stranger's address — counted, capped and answered as
 * one — never a second way to mail a client.
 */
export async function personByAddress(input: {
  db: Kysely<SourceDatabase>;
  view: SnapshotView;
  table: ResolvedTable;
  identity: LinkIdentity;
  timezone: string;
  dialect: Parameters<typeof compileFilter>[1]['dialect'];
  address: string;
  addressSecret: Buffer;
}): Promise<Row | null> {
  const typed = hashAddress(input.addressSecret, input.address);
  const candidates = (await identityQuery(input.db, input.view, input.table, input.identity, input.timezone, input.dialect)
    .where(sql`lower(trim(${sql.ref(input.identity.email)}))`, '=', normaliseAddress(input.address) as never)
    .limit(20)
    .execute()) as Row[];
  const rows = candidates.filter((row) => {
    const email = row[input.identity.email];
    return typeof email === 'string' && hashAddress(input.addressSecret, email) === typed;
  });
  return rows.length === 1 ? (rows[0] as Row) : null;
}

/** The person a link names, by their key, while the identity still shows them. */
export async function personByKey(input: {
  db: Kysely<SourceDatabase>;
  view: SnapshotView;
  table: ResolvedTable;
  identity: LinkIdentity;
  timezone: string;
  dialect: Parameters<typeof compileFilter>[1]['dialect'];
  value: string | number;
}): Promise<Row | null> {
  const rows = (await identityQuery(input.db, input.view, input.table, input.identity, input.timezone, input.dialect)
    .where(input.db.dynamic.ref(input.identity.column), '=', input.value as never)
    .limit(2)
    .execute()) as Row[];
  return rows.length === 1 ? (rows[0] as Row) : null;
}

/**
 * The column a link's page greets its person from, or null for none.
 *
 * The page is shown before anyone has proved anything, so it reads one
 * column, and only one the entry already shows (`select`): the name the app
 * DECLARES for this person (the outbox recipient's `name`, when the outbox
 * writes to the same table), else the first text column the entry shows that
 * is not the address. Never a number, a date or a code, never the address,
 * never a key (the row's own, the one a session is pinned to, or one naming
 * another row: a text `id` would greet "Hi 3f2a…"), never a column the entry
 * does not show, and never a masked or secret one.
 * A declared name the entry does not show greets nobody by name: the app said
 * which column is the name, and another text column (a company) is not it.
 */
export function greetingColumn(identity: LinkIdentity, table: ResolvedTable, declared: string | null): string | null {
  const isKey = (name: string): boolean =>
    name === identity.column ||
    table.primaryKey.includes(name) ||
    table.table.columns.some((column) => column.name === name && (column.isPrimaryKey || column.references !== null));
  const greets = (name: string): boolean => {
    const column = table.columns.get(name);
    return (
      column !== undefined &&
      column.textish &&
      !column.masked &&
      !column.secret &&
      !column.isPrimaryKey &&
      !isKey(name) &&
      name !== identity.email &&
      identity.resource.expose.includes(name)
    );
  };
  if (declared !== null) return greets(declared) ? declared : null;
  return identity.resource.expose.find(greets) ?? null;
}

/** The first name a link's page greets its person by: the first word of the greeting column, and nothing else. */
export function firstNameOf(row: Row, identity: LinkIdentity, table: ResolvedTable, declared: string | null): string {
  const column = greetingColumn(identity, table, declared);
  const value = column === null ? null : row[column];
  return typeof value === 'string' ? (value.trim().split(/\s+/)[0] ?? '') : '';
}

/**
 * The name column the app's outbox declares for the person a link identity
 * signs in (`outbox.recipient.name`), or null: when the key is not an app's,
 * the app has no outbox on this connection, or its recipient lives in
 * another table.
 */
export async function declaredNameColumn(
  meta: MetaDb,
  view: SnapshotView,
  key: { managedBy: string | null; connectionId: string },
  table: ResolvedTable,
): Promise<string | null> {
  if (key.managedBy === null) return null;
  const stored = await appOutboxesRepo(meta).findOnConnection(key.managedBy, key.connectionId);
  if (stored === null) return null;
  try {
    const recipient = (JSON.parse(stored.definition) as Pick<Outbox, 'recipient'>).recipient;
    if (recipient.name === undefined || view.table(recipient.table).id !== table.id) return null;
    return recipient.name;
  } catch {
    return null;
  }
}

/* -------------------------------------------------------- the key, by id */

export interface KeyedScope {
  keyId: string;
  connectionId: string;
  managedBy: string | null;
  scope: CompiledScope;
}

/**
 * A key's compiled scope, by the key's id — what a job needs, since it holds
 * no token. Null for a key revoked, expired or gone, or a scope that no
 * longer compiles: a link is never sent for a key that could not serve it.
 */
export async function scopeOfKey(meta: MetaDb, views: PublicViews, keyId: string, now: number = Date.now()): Promise<KeyedScope | null> {
  const key = await publicKeysRepo(meta).findById(keyId);
  if (key === null || key.revokedAt !== null || (key.expiresAt !== null && key.expiresAt <= now)) return null;
  const scopeRow = await publicScopesRepo(meta).findById(key.scopeId);
  if (scopeRow === null) return null;
  const view = await views.viewFor(scopeRow.connectionId);
  const columnsOf: TableColumnLookup | undefined =
    view === null
      ? undefined
      : (table) => {
          try {
            return new Set(view.table(table).columns.keys());
          } catch {
            return null;
          }
        };
  try {
    const inherited = (await connectionTenantConfig(meta, scopeRow.connectionId)) ?? undefined;
    const scope = compileScope(JSON.parse(scopeRow.document) as unknown, columnsOf, inherited, { derived: (scopeRow.derivedForKey ?? null) !== null });
    return { keyId: key.id, connectionId: scopeRow.connectionId, managedBy: key.managedBy ?? null, scope };
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------ the job */

export const signInLinkJobSchema = z.discriminatedUnion('mode', [
  // `surface`: the customer surface the link was asked on, whose primary host the link names (absent: surface one).
  z.object({ mode: z.literal('start'), keyId: z.string().min(1).max(64), address: z.string().min(1).max(4096), locale: z.string().min(2).max(16), surface: customerSurfaceId.optional() }).strict(),
  z.object({ mode: z.literal('resend'), keyId: z.string().min(1).max(64), tokenHash: z.string().regex(/^[0-9a-f]{64}$/), locale: z.string().min(2).max(16) }).strict(),
]);
export type SignInLinkJob = z.infer<typeof signInLinkJobSchema>;

export interface SignInLinkDeps {
  meta: MetaDb;
  manager: ConnectionManager;
  views: PublicViews;
  /** Addresses in a job's payload and a challenge's pointer are sealed with this. */
  crypto: DsnCrypto;
  addressSecret: Buffer;
  codeSecret: Buffer;
  hostFor?: ((appKey: string) => Promise<string | undefined>) | undefined;
  /** An address that is one of this install's own (a mailbox a desk reads, its reply addresses): never sent a link, as if nobody had it. */
  ownAddress?: ((address: string) => Promise<boolean>) | undefined;
  /** Asked of an address nobody has, once its answer is given and its asking counted: a child's sign-in that waits for it is sent again (`child-login.ts`). */
  waiting?: ((asked: { keyed: KeyedScope; identity: LinkIdentity; view: SnapshotView; table: ResolvedTable; address: string; locale: string; surface: string; now: number }) => Promise<void>) | undefined;
  logger?: { warn(obj: Record<string, unknown>, msg?: string): void; info(obj: Record<string, unknown>, msg?: string): void } | undefined;
  now?: () => number;
}

/** The payload of a link asked for by address: the address sealed, never plain in the queue. */
export function startPayload(crypto: DsnCrypto, keyId: string, address: string, locale: string, surface: string = MAIN_SURFACE): SignInLinkJob {
  return { mode: 'start', keyId, address: crypto.encrypt(address.trim()), locale, ...(surface === MAIN_SURFACE ? {} : { surface }) };
}

/**
 * Everything an address decides, in one path for a hit and a miss: the caps
 * (by the address), the lookup, the challenge — real or decoy — and, for a
 * person, the email. A resend is the same, for the address a link was sent to
 * and only while it is still that person's address.
 */
export async function runSignInLinkJob(deps: SignInLinkDeps, job: SignInLinkJob): Promise<void> {
  const now = deps.now?.() ?? Date.now();
  const challenges = publicChallengesRepo(deps.meta);
  const keyed = await scopeOfKey(deps.meta, deps.views, job.keyId, now);
  const identity = keyed === null ? null : linkIdentityOf(keyed.scope);
  if (keyed === null || identity === null) return;
  const view = await deps.views.viewFor(keyed.connectionId);
  if (view === null) return;
  let table: ResolvedTable;
  try {
    table = view.table(identity.resource.table);
  } catch {
    return;
  }
  const { db, dialect } = await deps.manager.data(keyed.connectionId);
  const found = { db, view, table, identity, timezone: keyed.scope.timezone, dialect };

  let address: string;
  let known: Row | null = null;
  let resent = false;
  // A resent link names the surface its first one did.
  let surface = job.mode === 'start' ? (job.surface ?? MAIN_SURFACE) : MAIN_SURFACE;
  if (job.mode === 'start') {
    address = deps.crypto.decrypt(job.address);
  } else {
    /*
     * "Email me a new link": to that link's own address, while it is still
     * the person's — once per link, and only within a day of it being sent,
     * so a forwarded old email is not a lever to keep mailing its owner.
     */
    const earlier = await challenges.findByTokenHash(job.tokenHash);
    if (earlier === null || !OPENING_PURPOSES.has(earlier.purpose) || earlier.keyId !== keyed.keyId) return;
    const pointer = openPointer(deps.crypto, earlier.newDestinationEnc);
    if (pointer === null || !(await challenges.takeResend(earlier.id, LINK_RESEND_WITHIN_MS, now))) return;
    surface = earlier.surface ?? MAIN_SURFACE;
    const row = await personByKey({ ...found, value: pointer });
    const current = row?.[identity.email];
    if (row === null || typeof current !== 'string' || hashAddress(deps.addressSecret, current) !== earlier.destinationHash) return;
    address = current;
    known = row;
    resent = true;
  }

  // One of our own addresses signs nobody in: a stranger's ticket would read the link.
  if (deps.ownAddress !== undefined && (await deps.ownAddress(address))) {
    deps.logger?.info({ keyId: keyed.keyId }, 'sign-in link not sent: the address is one this install reads mail at');
    return;
  }
  const destinationHash = hashAddress(deps.addressSecret, address);
  const subject = linkSubject(destinationHash);
  // The caps, before anything about the address is looked up.
  if (
    (await challenges.sentSince(subject, now - 15 * 60_000, LINK_PURPOSE)) >= LINK_SENDS_15M ||
    (await challenges.sentSince(subject, now - DAY_MS, LINK_PURPOSE)) >= LINK_SENDS_DAY ||
    (await challenges.liveLinks(subject, now)) >= LINK_LIVE_MAX
  ) {
    deps.logger?.info({ keyId: keyed.keyId, resent }, 'sign-in link held: this address has had as many as it may for now');
    return;
  }
  const person = known ?? (await personByAddress({ ...found, address, addressSecret: deps.addressSecret }));
  const { token, hash } = newLinkToken();
  const code = newCode();
  await challenges.create(
    {
      keyId: keyed.keyId,
      ref: identity.ref,
      destinationHash,
      codeHash: hashCode(deps.codeSecret, codeBinding({ sessionId: null, purpose: LINK_PURPOSE, createdAt: now }), code),
      expiresAt: now + LINK_TTL_MS,
      sessionId: null,
      purpose: LINK_PURPOSE,
      newDestinationEnc: sealPointer(deps.crypto, person === null ? null : person[identity.column]),
      subject,
      tokenHash: hash,
      ...(surface === MAIN_SURFACE ? {} : { surface }),
    },
    now,
  );
  if (person === null) {
    // The decoy above stands as for any stranger: a code typed is answered the same whether an invitation waits or not.
    await deps.waiting?.({ keyed, identity, view, table, address, locale: job.locale, surface, now });
    return;
  }

  /*
   * From here a failure sends nothing and closes nothing: the real link stays
   * open as a stranger's decoy stays open, so no answer a caller can reach
   * afterwards — a code typed, a link peeked — tells a client from a stranger.
   */
  // The install the key was made for: a later install's link opens its own guest side, at its own address.
  // A link names its surface: it opens that surface's primary host, never the host it was asked on.
  const base = await guestBaseOfKey({ meta: deps.meta, hostFor: deps.hostFor }, keyed, surface);
  const to = person[identity.email];
  if (base === null || typeof to !== 'string') {
    deps.logger?.warn({ keyId: keyed.keyId, app: keyed.managedBy }, 'sign-in link not sent: the app has no public address');
    return;
  }
  const contact = keyed.managedBy === null ? null : await appContact(deps.meta, deps.manager, keyed.managedBy, keyed.connectionId);
  const vars = {
    appName: contact?.name ?? String((await settingsRepo(deps.meta).get('branding.appName')) ?? 'Adminium'),
    link: `${base}/c#${token}`,
    code,
  };
  // In the digits of the language the email is sent in.
  const counts = { minutes: LINK_TTL_MS / 60_000 };
  const logger = deps.logger === undefined ? {} : { logger: deps.logger as never };
  const send = (locale: string) => enqueueEmail({ meta: deps.meta, ...logger }, { to: to.trim(), templateKey: SIGN_IN_LINK_TEMPLATE_KEY, locale, vars, counts });
  // A language whose template is switched off still signs its person in: in US English.
  if ((await send(job.locale)) === null && job.locale !== 'en_US' && (await send('en_US')) === null) {
    deps.logger?.warn({ keyId: keyed.keyId, app: keyed.managedBy }, 'sign-in link not sent: no sign-in link template could be sent');
  }
}

/** Registers the job on the shared queue — internal: only the link routes enqueue it. */
export function registerSignInLinkJob(registry: JobRegistry, deps: SignInLinkDeps): void {
  if (registry.has(SIGN_IN_LINK_JOB_KIND)) return;
  registry.registerJobHandler(SIGN_IN_LINK_JOB_KIND, signInLinkJobSchema, async (payload) => runSignInLinkJob(deps, payload), { internal: true });
}

/* ---------------------------------------------------- opening a link */

/**
 * The live link a token names on this key, and the person it opens — or
 * null for a token used, expired, taken back, a decoy's, another key's, or
 * one whose person's address has since changed. One answer for all of them.
 */
export async function openLink(input: {
  deps: Pick<SignInLinkDeps, 'meta' | 'crypto' | 'addressSecret'>;
  keyId: string;
  token: string;
  identity: LinkIdentity;
  found: { db: Kysely<SourceDatabase>; view: SnapshotView; table: ResolvedTable; timezone: string; dialect: Parameters<typeof compileFilter>[1]['dialect'] };
  now: number;
}): Promise<{ challenge: PublicChallenge; person: Row } | { challenge: PublicChallenge; person: Row | null; invited: string } | null> {
  const challenge = await liveLinkChallenge({ meta: input.deps.meta, keyId: input.keyId, token: input.token, now: input.now });
  if (challenge === null) return null;
  if (challenge.purpose === INVITE_LINK_PURPOSE || challenge.purpose === OWN_ACCOUNT_PURPOSE) return inviteOfChallenge(input, challenge);
  // A child's own sign-in is opened by its own reading (`child-login.ts`), never as a link of somebody on file.
  if (challenge.purpose === CHILD_LINK_PURPOSE) return null;
  return personOfChallenge(input, challenge);
}

/**
 * The live link challenge a token names on this key, before anything about
 * its person is read: a decoy's is as live as a client's, so what is decided
 * on it alone (which surface the link opens on) tells nobody which it is.
 * Null for a token used, expired, taken back, another key's or no link's.
 */
export async function liveLinkChallenge(input: { meta: MetaDb; keyId: string; token: string; now: number }): Promise<PublicChallenge | null> {
  const challenge = await publicChallengesRepo(input.meta).findByTokenHash(hashLinkToken(input.token));
  if (challenge === null || !(OPENING_PURPOSES.has(challenge.purpose) || challenge.purpose === INVITE_LINK_PURPOSE || challenge.purpose === CHILD_LINK_PURPOSE || challenge.purpose === OWN_ACCOUNT_PURPOSE) || challenge.keyId !== input.keyId) return null;
  if (challenge.consumedAt !== null || challenge.expiresAt <= input.now) return null;
  return challenge;
}

/** An invitation's purpose (`surface-invite.ts`): it carries an address, and opens for someone not on file yet. */
const INVITE_LINK_PURPOSE = 'invite';
/** A child's own sign-in (`child-login.ts`). */
const CHILD_LINK_PURPOSE = 'child-login';
/** An account of one's own, offered beside a child's sign-in that waits for the address: it carries the address, as an invitation does. */
export const OWN_ACCOUNT_PURPOSE = 'own-account';

/**
 * The address an invitation was sent to, and the person on file with it, or
 * none yet: the continue makes them. Null when the sealed address no longer
 * hashes to what the challenge was made for.
 */
async function inviteOfChallenge(
  input: { deps: Pick<SignInLinkDeps, 'crypto' | 'addressSecret'>; identity: LinkIdentity; found: { db: Kysely<SourceDatabase>; view: SnapshotView; table: ResolvedTable; timezone: string; dialect: Parameters<typeof compileFilter>[1]['dialect'] } },
  challenge: PublicChallenge,
): Promise<{ challenge: PublicChallenge; person: Row | null; invited: string } | null> {
  const address = openPointer(input.deps.crypto, challenge.newDestinationEnc);
  if (typeof address !== 'string' || hashAddress(input.deps.addressSecret, address) !== challenge.destinationHash) return null;
  const person = await personByAddress({ ...input.found, identity: input.identity, address, addressSecret: input.deps.addressSecret });
  return { challenge, person, invited: address };
}

/** The person a link challenge opens, while the address it was sent to is still theirs. */
export async function personOfChallenge(
  input: {
    deps: Pick<SignInLinkDeps, 'crypto' | 'addressSecret'>;
    identity: LinkIdentity;
    found: { db: Kysely<SourceDatabase>; view: SnapshotView; table: ResolvedTable; timezone: string; dialect: Parameters<typeof compileFilter>[1]['dialect'] };
  },
  challenge: PublicChallenge,
): Promise<{ challenge: PublicChallenge; person: Row } | null> {
  const pointer = openPointer(input.deps.crypto, challenge.newDestinationEnc);
  if (pointer === null) return null;
  const person = await personByKey({ ...input.found, identity: input.identity, value: pointer });
  const current = person?.[input.identity.email];
  if (person === null || typeof current !== 'string' || hashAddress(input.deps.addressSecret, current) !== challenge.destinationHash) return null;
  return { challenge, person };
}

/**
 * A code typed on another device, against the links open for an address.
 * Every open code takes one of its five tries BEFORE it is compared, and only
 * a code that took one is compared — so no code is ever compared more than
 * five times, however many links are open or guesses in flight, and a right
 * code from an older email still works. (The day's count of guesses is the
 * route's, taken first.) A decoy's code matches nothing a person was sent.
 */
export async function tryLinkCode(input: {
  meta: MetaDb;
  codeSecret: Buffer;
  open: readonly PublicChallenge[];
  code: string;
  now: number;
  /**
   * Asked of the right code's link before it is used: true keeps it unused
   * and answers `kept` (a link for another customer surface, typed on this
   * one's address). Asked of the link alone, before its person is read.
   */
  keep?: (matched: PublicChallenge) => Promise<boolean>;
}): Promise<{ outcome: 'right'; challenge: PublicChallenge } | { outcome: 'kept'; challenge: PublicChallenge } | { outcome: 'wrong'; triesLeft: number } | { outcome: 'expired' }> {
  const challenges = publicChallengesRepo(input.meta);
  const charged: { challenge: PublicChallenge; tries: number }[] = [];
  for (const challenge of input.open) {
    const tries = await challenges.charge(challenge.id, CODE_TRIES);
    if (tries !== null) charged.push({ challenge, tries });
  }
  if (charged.length === 0) return { outcome: 'expired' };
  let matched: PublicChallenge | null = null;
  for (const { challenge } of charged) {
    // Every charged code compared, whichever matches: the time taken says nothing about which.
    if (codeMatches(input.codeSecret, codeBinding(challenge), input.code, challenge.codeHash) && matched === null) matched = challenge;
  }
  // A code out of tries takes no more (`charge` refuses it), but its LINK is not
  // used up: guessing at a person's code must never void the link in their mailbox.
  if (matched === null) return { outcome: 'wrong', triesLeft: Math.max(CODE_TRIES - Math.min(...charged.map((c) => c.tries)), 0) };
  if (input.keep !== undefined && (await input.keep(matched))) return { outcome: 'kept', challenge: matched };
  return (await challenges.consume(matched.id, input.now)) ? { outcome: 'right', challenge: matched } : { outcome: 'expired' };
}
