// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The mailboxes this server reads, kept in `adminium_mailboxes`.
 *
 * Read through a parse, never a cast: a kind this version does not know, or
 * a stored word it cannot read, never reaches code that trusts it. A kind it
 * cannot read keeps its row (and is listed as one it cannot read), so a newer
 * server's mailbox is never lost by an older one.
 *
 * Every person's write names the revision it read: of two saves at once, the
 * slower one changes nothing. A poll's own writes (where reading stands, its
 * health) do not bump the revision, because they never race a person's form;
 * they name only the account they read, so a poll that ends after the mailbox
 * was pointed at another account writes nothing.
 */
import { newId, type MetaDb } from '@adminium/meta';
import { z } from 'zod';

import { API_FAILURES, type ApiFailureCode } from './api-http.js';
import { IMAP_FAILURES, IMAP_STEPS, type ImapFailureCode, type ImapStep } from './imap-client.js';

/** `imap` reads with a password; `microsoft` and `google` with the owner's sign-in, through Graph and the Gmail API. */
export const MAILBOX_KINDS = ['imap', 'microsoft', 'google'] as const;
export type MailboxKind = (typeof MAILBOX_KINDS)[number];

/** Every stable reason a mailbox's last read failed. */
export const MAILBOX_FAILURES = [...new Set([...IMAP_FAILURES, ...API_FAILURES, 'numbering-changed'] as const)] as readonly (ImapFailureCode | ApiFailureCode | 'numbering-changed')[];
export type MailboxFailureCode = ImapFailureCode | ApiFailureCode | 'numbering-changed';

/** Why reading stopped until a person decides. */
export const MAILBOX_PAUSES = [
  /** The mailbox's numbering changed: every message looks new, so none is read until a person says from where. */
  'numbering-changed',
  /** Reading was off long enough that older mail waits: bring it in, or start from now. */
  'gap',
] as const;
export type MailboxPause = (typeof MAILBOX_PAUSES)[number];

/** Why a poll read less than it could. */
export const MAILBOX_HOLDS = [
  /** Enough of its mail waits to be read that more would only queue: it is read once the queue shrinks. */
  'backpressure',
  /** No app reads it, so its mail stays in the mailbox. */
  'no-reader',
] as const;
export type MailboxHold = (typeof MAILBOX_HOLDS)[number];

export type PlusAddressing = 'unknown' | 'yes' | 'no';

/**
 * What the last plain test mail showed of the mailbox server's sender checks
 * (`reader/trust.ts`): `found`, a name its verdicts are believed under; `none`,
 * no `Authentication-Results` at all; `no-dmarc`, one without a DMARC verdict;
 * `unclear`, more than one under its name, or one that cannot be read.
 */
export const MAILBOX_SENDER_CHECKS = ['found', 'none', 'no-dmarc', 'unclear'] as const;
export type MailboxSenderCheckState = (typeof MAILBOX_SENDER_CHECKS)[number];
export interface MailboxSenderCheck {
  state: MailboxSenderCheckState;
  /** The server's name, with `found` only. */
  server: string | null;
  at: number;
}

export interface MailboxRow {
  id: string;
  revision: number;
  kind: MailboxKind;
  address: string;
  accountKey: string;
  host: string;
  port: number;
  username: string;
  sealedSecret: string;
  reader: string | null;
  paused: { reason: MailboxPause; at: number; count: number | null } | null;
  uidValidity: string | null;
  lastUid: number | null;
  uidNext: number | null;
  baselineAt: number;
  movedAt: number;
  checkedAt: number | null;
  okAt: number | null;
  lastMessageAt: number | null;
  backlog: number;
  heldBack: MailboxHold | null;
  error: { code: MailboxFailureCode; step: ImapStep | null; detail: string | null; at: number } | null;
  failingSince: number | null;
  alertedAt: number | null;
  plusAddressing: PlusAddressing;
  test: { hash: string; sentAt: number; fromUid: number; plainAt: number | null; plusAt: number | null } | null;
  createdBy: string | null;
  createdAt: number;
  updatedAt: number;
  /** A Microsoft or Google mailbox: the provider's stable id for the account that signed in. */
  subject: string | null;
  /** A Microsoft or Google mailbox: where reading stands, in the provider's terms. */
  cursor: string | null;
  /** When the provider ends the sign-in by itself, when it said. */
  signInEndsAt: number | null;
  /** IMAP: what the last plain test mail showed of its server's sender checks; null before any. */
  senderCheck: MailboxSenderCheck | null;
}

const kindOf = z.enum(MAILBOX_KINDS);
const pauseOf = z.enum(MAILBOX_PAUSES);
const holdOf = z.enum(MAILBOX_HOLDS);
const errorOf = z.enum(MAILBOX_FAILURES as unknown as [MailboxFailureCode, ...MailboxFailureCode[]]);
const stepOf = z.enum(IMAP_STEPS);
const plusOf = z.enum(['unknown', 'yes', 'no']);
const senderCheckOf = z.enum(MAILBOX_SENDER_CHECKS);

const num = (value: unknown): number | null => (value === null || value === undefined ? null : Number(value));

type Stored = Awaited<ReturnType<ReturnType<typeof selectAll>['executeTakeFirst']>>;

function selectAll(meta: MetaDb) {
  return meta.db.selectFrom('adminium_mailboxes').selectAll();
}

/** A stored row, or null when its kind is not one this version reads. */
function decode(row: NonNullable<Stored>): MailboxRow | null {
  const kind = kindOf.safeParse(row.kind);
  if (!kind.success) return null;
  const pause = pauseOf.safeParse(row.pausedReason);
  const hold = holdOf.safeParse(row.heldBack);
  const error = errorOf.safeParse(row.errorCode);
  const step = stepOf.safeParse(row.errorStep);
  const plus = plusOf.safeParse(row.plusAddressing);
  const testSentAt = num(row.testSentAt);
  const testFromUid = num(row.testFromUid);
  const check = senderCheckOf.safeParse(row.senderCheck);
  const checkAt = num(row.senderCheckAt);
  const checkServer = row.senderCheckServer ?? null;
  return {
    id: row.id,
    revision: Number(row.revision),
    kind: kind.data,
    address: row.address,
    accountKey: row.accountKey,
    host: row.host,
    port: Number(row.port),
    username: row.username,
    sealedSecret: row.sealedSecret,
    reader: row.reader,
    paused: pause.success ? { reason: pause.data, at: num(row.pausedAt) ?? 0, count: num(row.pausedCount) } : null,
    uidValidity: row.uidValidity,
    lastUid: num(row.lastUid),
    uidNext: num(row.uidNext),
    baselineAt: Number(row.baselineAt),
    movedAt: Number(row.movedAt),
    checkedAt: num(row.checkedAt),
    okAt: num(row.okAt),
    lastMessageAt: num(row.lastMessageAt),
    backlog: Number(row.backlog),
    heldBack: hold.success ? hold.data : null,
    error: error.success ? { code: error.data, step: step.success ? step.data : null, detail: row.errorDetail, at: num(row.errorAt) ?? 0 } : null,
    failingSince: num(row.failingSince),
    alertedAt: num(row.alertedAt),
    plusAddressing: plus.success ? plus.data : 'unknown',
    test:
      row.testHash !== null && testSentAt !== null && testFromUid !== null
        ? { hash: row.testHash, sentAt: testSentAt, fromUid: testFromUid, plainAt: num(row.testPlainAt), plusAt: num(row.testPlusAt) }
        : null,
    createdBy: row.createdBy,
    createdAt: Number(row.createdAt),
    updatedAt: Number(row.updatedAt),
    subject: row.subject ?? null,
    cursor: row.cursor ?? null,
    signInEndsAt: num(row.signInEndsAt),
    // A name is only ever believed with `found`; a `found` that lost its name is no check at all.
    senderCheck:
      check.success && checkAt !== null && (check.data !== 'found' || (checkServer !== null && checkServer !== ''))
        ? { state: check.data, server: check.data === 'found' ? checkServer : null, at: checkAt }
        : null,
  };
}

/** What a new mailbox is connected with: where reading starts is "now", as the connect found it. */
export interface MailboxConnectFields {
  kind: MailboxKind;
  address: string;
  host: string;
  port: number;
  username: string;
  sealedSecret: string;
  /** IMAP: the numbering, and the newest UID there is at connect: reading starts after it. Null for the others. */
  uidValidity: string | null;
  lastUid: number | null;
  uidNext: number | null;
  /** Microsoft and Google: who signed in, where reading starts, and when the sign-in ends by itself. */
  subject?: string | null | undefined;
  cursor?: string | null | undefined;
  signInEndsAt?: number | null | undefined;
}

/** What a poll writes: only what it learnt. Absent fields are left alone. */
export interface MailboxPollFields {
  uidValidity?: string;
  lastUid?: number;
  uidNext?: number;
  movedAt?: number;
  checkedAt?: number;
  okAt?: number;
  lastMessageAt?: number;
  backlog?: number;
  heldBack?: MailboxHold | null;
  error?: { code: MailboxFailureCode; step: ImapStep | null; detail: string | null; at: number } | null;
  failingSince?: number | null;
  alertedAt?: number | null;
  paused?: { reason: MailboxPause; at: number; count: number | null } | null;
  testPlainAt?: number;
  testPlusAt?: number;
  plusAddressing?: PlusAddressing;
  /** Microsoft and Google: where reading stands now. */
  cursor?: string;
  /** Microsoft and Google: renewed tokens, sealed. */
  sealedSecret?: string;
  /** IMAP: what the plain test mail showed of the server's sender checks. */
  senderCheck?: MailboxSenderCheck;
}

function pollColumns(fields: MailboxPollFields): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (fields.uidValidity !== undefined) out.uidValidity = fields.uidValidity;
  if (fields.lastUid !== undefined) out.lastUid = fields.lastUid;
  if (fields.uidNext !== undefined) out.uidNext = fields.uidNext;
  if (fields.movedAt !== undefined) out.movedAt = fields.movedAt;
  if (fields.checkedAt !== undefined) out.checkedAt = fields.checkedAt;
  if (fields.okAt !== undefined) out.okAt = fields.okAt;
  if (fields.lastMessageAt !== undefined) out.lastMessageAt = fields.lastMessageAt;
  if (fields.backlog !== undefined) out.backlog = fields.backlog;
  if (fields.heldBack !== undefined) out.heldBack = fields.heldBack;
  if (fields.error !== undefined) {
    out.errorCode = fields.error?.code ?? null;
    out.errorStep = fields.error?.step ?? null;
    out.errorDetail = fields.error?.detail ?? null;
    out.errorAt = fields.error?.at ?? null;
  }
  if (fields.failingSince !== undefined) out.failingSince = fields.failingSince;
  if (fields.alertedAt !== undefined) out.alertedAt = fields.alertedAt;
  if (fields.paused !== undefined) {
    out.pausedReason = fields.paused?.reason ?? null;
    out.pausedAt = fields.paused?.at ?? null;
    out.pausedCount = fields.paused?.count ?? null;
  }
  if (fields.testPlainAt !== undefined) out.testPlainAt = fields.testPlainAt;
  if (fields.testPlusAt !== undefined) out.testPlusAt = fields.testPlusAt;
  if (fields.plusAddressing !== undefined) out.plusAddressing = fields.plusAddressing;
  if (fields.cursor !== undefined) out.cursor = fields.cursor;
  if (fields.sealedSecret !== undefined) out.sealedSecret = fields.sealedSecret;
  if (fields.senderCheck !== undefined) {
    out.senderCheck = fields.senderCheck.state;
    out.senderCheckServer = fields.senderCheck.state === 'found' ? fields.senderCheck.server : null;
    out.senderCheckAt = fields.senderCheck.at;
  }
  return out;
}

export class MailboxConflictError extends Error {
  override readonly name = 'MailboxConflictError';
}

export interface MailboxStore {
  list(): Promise<MailboxRow[]>;
  get(id: string): Promise<MailboxRow | null>;
  byAccount(accountKey: string): Promise<MailboxRow | null>;
  byAddress(address: string): Promise<MailboxRow | null>;
  /** A new mailbox, read from now. Throws {@link MailboxConflictError} when the address is already connected. */
  create(fields: MailboxConnectFields, by: string | null, at: number): Promise<MailboxRow>;
  /**
   * A person's change. `fresh`: the mailbox now reads another account, so it
   * gets a new account key and starts again from now, its old place dropped.
   */
  change(
    id: string,
    revision: number,
    fields: { host: string; port: number; username: string; sealedSecret: string; fresh: { uidValidity: string; lastUid: number; uidNext: number } | null },
    at: number,
  ): Promise<MailboxRow>;
  setReader(id: string, revision: number, reader: string | null, at: number): Promise<MailboxRow>;
  /** A person's "start from now": reading resumes after `lastUid` (or from `cursor`), the pause lifted. */
  restart(id: string, revision: number, place: { uidValidity: string | null; lastUid: number | null; uidNext: number | null; cursor?: string | undefined }, at: number): Promise<MailboxRow>;
  /**
   * The same account signed in again: its new tokens kept, its failure cleared,
   * where reading stands left as it was.
   */
  signedInAgain(id: string, fields: { sealedSecret: string; username: string; signInEndsAt: number | null }, at: number): Promise<MailboxRow>;
  /** A person's "bring them in": the pause lifted, reading resumes where it was (or after `lastUid`). */
  resume(id: string, revision: number, place: { uidValidity: string; lastUid: number } | null, at: number): Promise<MailboxRow>;
  /** A new plus-address test: the old one's arrivals forgotten, the answer kept until this one decides. */
  startTest(id: string, test: { hash: string; sentAt: number; fromUid: number }, at: number): Promise<void>;
  /** A poll's writes, for the account it read. False when the mailbox has gone or reads another account now. */
  record(id: string, accountKey: string, fields: MailboxPollFields, at: number): Promise<boolean>;
  remove(id: string): Promise<MailboxRow | null>;
}

export function createMailboxStore(meta: MetaDb): MailboxStore {
  const { db } = meta;

  async function one(id: string): Promise<MailboxRow | null> {
    const row = await selectAll(meta).where('id', '=', id).executeTakeFirst();
    return row === undefined ? null : decode(row);
  }

  async function bump(id: string, revision: number, values: Record<string, unknown>, at: number): Promise<MailboxRow> {
    const result = await db
      .updateTable('adminium_mailboxes')
      .set({ ...values, revision: revision + 1, updatedAt: at })
      .where('id', '=', id)
      .where('revision', '=', revision)
      .executeTakeFirst();
    if (Number(result.numUpdatedRows) !== 1) throw new MailboxConflictError('The mailbox was changed meanwhile.');
    const row = await one(id);
    if (row === null) throw new MailboxConflictError('The mailbox was removed meanwhile.');
    return row;
  }

  return {
    async list() {
      const rows = await selectAll(meta).orderBy('createdAt').orderBy('id').execute();
      return rows.map(decode).filter((row): row is MailboxRow => row !== null);
    },

    get: one,

    async byAccount(accountKey) {
      const row = await selectAll(meta).where('accountKey', '=', accountKey).executeTakeFirst();
      return row === undefined ? null : decode(row);
    },

    async byAddress(address) {
      const row = await selectAll(meta).where('address', '=', address).executeTakeFirst();
      return row === undefined ? null : decode(row);
    },

    async create(fields, by, at) {
      if ((await this.byAddress(fields.address)) !== null) throw new MailboxConflictError('That address is already connected.');
      const id = newId('mbx');
      try {
        await db
          .insertInto('adminium_mailboxes')
          .values({
            id,
            revision: 1,
            kind: fields.kind,
            address: fields.address,
            accountKey: newId('mbx'),
            host: fields.host,
            port: fields.port,
            username: fields.username,
            sealedSecret: fields.sealedSecret,
            reader: null,
            pausedReason: null,
            pausedAt: null,
            pausedCount: null,
            uidValidity: fields.uidValidity,
            lastUid: fields.lastUid,
            uidNext: fields.uidNext,
            baselineAt: at,
            movedAt: at,
            checkedAt: at,
            okAt: at,
            lastMessageAt: null,
            backlog: 0,
            heldBack: null,
            errorCode: null,
            errorStep: null,
            errorDetail: null,
            errorAt: null,
            failingSince: null,
            alertedAt: null,
            plusAddressing: 'unknown',
            testHash: null,
            testSentAt: null,
            testFromUid: null,
            testPlainAt: null,
            testPlusAt: null,
            createdBy: by,
            createdAt: at,
            updatedAt: at,
            subject: fields.subject ?? null,
            cursor: fields.cursor ?? null,
            signInEndsAt: fields.signInEndsAt ?? null,
            senderCheck: null,
            senderCheckServer: null,
            senderCheckAt: null,
          })
          .execute();
      } catch (error) {
        // The unique address: a second connect of the same address at the same moment.
        if ((await this.byAddress(fields.address)) !== null) throw new MailboxConflictError('That address is already connected.');
        throw error;
      }
      const row = await one(id);
      if (row === null) throw new Error('The mailbox just made cannot be read.');
      return row;
    },

    async change(id, revision, fields, at) {
      const before = await one(id);
      // Another server, or another account, writes its checks under its own name, if any: learnt again from a test.
      const forget =
        fields.fresh !== null || (before !== null && before.host.toLowerCase() !== fields.host.toLowerCase()) ? { senderCheck: null, senderCheckServer: null, senderCheckAt: null } : {};
      const fresh =
        fields.fresh === null
          ? {}
          : {
              accountKey: newId('mbx'),
              uidValidity: fields.fresh.uidValidity,
              lastUid: fields.fresh.lastUid,
              uidNext: fields.fresh.uidNext,
              baselineAt: at,
              movedAt: at,
              lastMessageAt: null,
              backlog: 0,
              pausedReason: null,
              pausedAt: null,
              pausedCount: null,
              // Another account answers differently.
              plusAddressing: 'unknown',
              testHash: null,
              testSentAt: null,
              testFromUid: null,
              testPlainAt: null,
              testPlusAt: null,
            };
      return bump(
        id,
        revision,
        { host: fields.host, port: fields.port, username: fields.username, sealedSecret: fields.sealedSecret, ...fresh, ...forget, okAt: at, checkedAt: at, errorCode: null, errorStep: null, errorDetail: null, errorAt: null, failingSince: null, alertedAt: null },
        at,
      );
    },

    setReader: (id, revision, reader, at) => bump(id, revision, { reader }, at),

    restart: (id, revision, place, at) =>
      bump(id, revision, { uidValidity: place.uidValidity, lastUid: place.lastUid, uidNext: place.uidNext, ...(place.cursor === undefined ? {} : { cursor: place.cursor }), baselineAt: at, movedAt: at, backlog: 0, pausedReason: null, pausedAt: null, pausedCount: null, errorCode: null, errorStep: null, errorDetail: null, errorAt: null, failingSince: null, alertedAt: null }, at),

    resume: (id, revision, place, at) =>
      bump(
        id,
        revision,
        { ...(place === null ? {} : { uidValidity: place.uidValidity, lastUid: place.lastUid }), movedAt: at, pausedReason: null, pausedAt: null, pausedCount: null, errorCode: null, errorStep: null, errorDetail: null, errorAt: null, failingSince: null, alertedAt: null },
        at,
      ),

    async signedInAgain(id, fields, at) {
      const before = await one(id);
      if (before === null) throw new MailboxConflictError('The mailbox was removed meanwhile.');
      return bump(
        id,
        before.revision,
        { sealedSecret: fields.sealedSecret, username: fields.username, signInEndsAt: fields.signInEndsAt, okAt: at, errorCode: null, errorStep: null, errorDetail: null, errorAt: null, failingSince: null, alertedAt: null },
        at,
      );
    },

    async startTest(id, test, at) {
      await db
        .updateTable('adminium_mailboxes')
        .set({ testHash: test.hash, testSentAt: test.sentAt, testFromUid: test.fromUid, testPlainAt: null, testPlusAt: null, updatedAt: at })
        .where('id', '=', id)
        .execute();
    },

    async record(id, accountKey, fields, at) {
      const values = pollColumns(fields);
      const result = await db
        .updateTable('adminium_mailboxes')
        .set({ ...values, updatedAt: at })
        .where('id', '=', id)
        .where('accountKey', '=', accountKey)
        .executeTakeFirst();
      if (Number(result.numUpdatedRows) === 1) return true;
      // MySQL counts a row whose values did not change as not updated: ask whether it is still there.
      const still = await db.selectFrom('adminium_mailboxes').select('id').where('id', '=', id).where('accountKey', '=', accountKey).executeTakeFirst();
      return still !== undefined;
    },

    async remove(id) {
      const before = await one(id);
      if (before === null) return null;
      await db.deleteFrom('adminium_mailboxes').where('id', '=', id).execute();
      return before;
    },
  };
}
