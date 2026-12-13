// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Resend account this server receives mail through, kept in
 * `adminium_resend_accounts`: at most one row.
 *
 * Read through a parse, never a cast: a stored word this version cannot read
 * is read as nothing, never trusted. Every person's write names the revision
 * it read, so of two saves at once the slower one changes nothing. A poll's
 * own writes (where reading stands, its health) do not bump the revision,
 * because they never race a person's form; they name the account they read,
 * so a poll that ends after the key was replaced by another team's writes
 * nothing.
 */
import { newId, type MetaDb } from '@adminium/meta';
import { z } from 'zod';

import { RESEND_FAILURES, type ResendFailureCode } from './api.js';

const SLOT = 'resend';

/** Why a poll read less than it could. */
export const RESEND_HOLDS = [
  /** Enough of its mail waits for the reader that more would only queue. */
  'backpressure',
  /** No app reads it, so its mail waits at Resend. */
  'no-reader',
] as const;
export type ResendHold = (typeof RESEND_HOLDS)[number];

/** A poll's failure: Resend's, or more mail since the last read than one poll lists. */
export const RESEND_ERRORS = [...RESEND_FAILURES, 'too-many'] as const;
export type ResendErrorCode = ResendFailureCode | 'too-many';

export interface ResendRow {
  id: string;
  revision: number;
  accountKey: string;
  sealedKey: string;
  keyHint: string;
  address: string | null;
  webhook: { id: string; sealedSecret: string } | null;
  reader: string | null;
  baselineAt: number;
  /** Where reading stands: the received time and id of the newest mail stored with every earlier one stored too. */
  watermark: { at: number; id: string | null };
  checkedAt: number | null;
  okAt: number | null;
  lastMessageAt: number | null;
  waitingSince: number | null;
  backlog: number;
  heldBack: ResendHold | null;
  error: { code: ResendErrorCode; detail: string | null; at: number } | null;
  failingSince: number | null;
  alertedAt: number | null;
  windowAlertedAt: number | null;
  gmail: { sealedCode: string; at: number } | null;
  createdBy: string | null;
  createdAt: number;
  updatedAt: number;
}

const holdOf = z.enum(RESEND_HOLDS);
const errorOf = z.enum(RESEND_ERRORS);
const num = (value: unknown): number | null => (value === null || value === undefined ? null : Number(value));

function selectAll(meta: MetaDb) {
  return meta.db.selectFrom('adminium_resend_accounts').selectAll();
}

type Stored = NonNullable<Awaited<ReturnType<ReturnType<typeof selectAll>['executeTakeFirst']>>>;

function decode(row: Stored): ResendRow {
  const hold = holdOf.safeParse(row.heldBack);
  const error = errorOf.safeParse(row.errorCode);
  const gmailAt = num(row.gmailCodeAt);
  return {
    id: row.id,
    revision: Number(row.revision),
    accountKey: row.accountKey,
    sealedKey: row.sealedKey,
    keyHint: row.keyHint,
    address: row.address,
    webhook: row.webhookId !== null && row.sealedWebhookSecret !== null ? { id: row.webhookId, sealedSecret: row.sealedWebhookSecret } : null,
    reader: row.reader,
    baselineAt: Number(row.baselineAt),
    watermark: { at: Number(row.watermarkAt), id: row.watermarkId },
    checkedAt: num(row.checkedAt),
    okAt: num(row.okAt),
    lastMessageAt: num(row.lastMessageAt),
    waitingSince: num(row.waitingSince),
    backlog: Number(row.backlog),
    heldBack: hold.success ? hold.data : null,
    error: error.success ? { code: error.data, detail: row.errorDetail, at: num(row.errorAt) ?? 0 } : null,
    failingSince: num(row.failingSince),
    alertedAt: num(row.alertedAt),
    windowAlertedAt: num(row.windowAlertedAt),
    gmail: row.sealedGmailCode !== null && gmailAt !== null ? { sealedCode: row.sealedGmailCode, at: gmailAt } : null,
    createdBy: row.createdBy,
    createdAt: Number(row.createdAt),
    updatedAt: Number(row.updatedAt),
  };
}

export class ResendConflictError extends Error {
  override readonly name = 'ResendConflictError';
}

/** What a poll writes: only what it learnt. Absent fields are left alone. */
export interface ResendPollFields {
  watermark?: { at: number; id: string | null };
  checkedAt?: number;
  okAt?: number;
  lastMessageAt?: number;
  waitingSince?: number | null;
  backlog?: number;
  heldBack?: ResendHold | null;
  error?: { code: ResendErrorCode; detail: string | null; at: number } | null;
  failingSince?: number | null;
  alertedAt?: number | null;
  windowAlertedAt?: number | null;
  gmail?: { sealedCode: string; at: number } | null;
}

function pollColumns(fields: ResendPollFields): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (fields.watermark !== undefined) {
    out.watermarkAt = fields.watermark.at;
    out.watermarkId = fields.watermark.id;
  }
  for (const name of ['checkedAt', 'okAt', 'lastMessageAt', 'waitingSince', 'backlog', 'heldBack', 'failingSince', 'alertedAt', 'windowAlertedAt'] as const) {
    if (fields[name] !== undefined) out[name] = fields[name];
  }
  if (fields.error !== undefined) {
    out.errorCode = fields.error?.code ?? null;
    out.errorDetail = fields.error?.detail ?? null;
    out.errorAt = fields.error?.at ?? null;
  }
  if (fields.gmail !== undefined) {
    out.sealedGmailCode = fields.gmail?.sealedCode ?? null;
    out.gmailCodeAt = fields.gmail?.at ?? null;
  }
  return out;
}

export interface ResendStore {
  get(): Promise<ResendRow | null>;
  byAccount(accountKey: string): Promise<ResendRow | null>;
  /** The account, read from now. Throws {@link ResendConflictError} when one is already connected. */
  create(fields: { sealedKey: string; keyHint: string; webhook: { id: string; sealedSecret: string } | null }, by: string | null, at: number): Promise<ResendRow>;
  /**
   * A new key. `fresh`: it is another team's, so the account gets a new
   * account key and starts again from now; the old place is dropped.
   */
  replaceKey(revision: number, fields: { sealedKey: string; keyHint: string; webhook: { id: string; sealedSecret: string } | null; fresh: boolean }, at: number): Promise<ResendRow>;
  setAddress(revision: number, address: string | null, at: number): Promise<ResendRow>;
  setReader(revision: number, reader: string | null, at: number): Promise<ResendRow>;
  /** A webhook registered or lost after the fact: not a person's form, so no revision. */
  setWebhook(accountKey: string, webhook: { id: string; sealedSecret: string } | null, at: number): Promise<boolean>;
  /** A poll's writes, for the account it read. False when the account has gone or reads another team now. */
  record(accountKey: string, fields: ResendPollFields, at: number): Promise<boolean>;
  remove(): Promise<ResendRow | null>;
}

export function createResendStore(meta: MetaDb): ResendStore {
  const { db } = meta;

  async function get(): Promise<ResendRow | null> {
    const row = await selectAll(meta).where('slot', '=', SLOT).executeTakeFirst();
    return row === undefined ? null : decode(row);
  }

  async function bump(revision: number, values: Record<string, unknown>, at: number): Promise<ResendRow> {
    const result = await db
      .updateTable('adminium_resend_accounts')
      .set({ ...values, revision: revision + 1, updatedAt: at })
      .where('slot', '=', SLOT)
      .where('revision', '=', revision)
      .executeTakeFirst();
    if (Number(result.numUpdatedRows) !== 1) throw new ResendConflictError('The Resend account was changed meanwhile.');
    const row = await get();
    if (row === null) throw new ResendConflictError('The Resend account was removed meanwhile.');
    return row;
  }

  async function stillThere(accountKey: string): Promise<boolean> {
    // MySQL counts a row whose values did not change as not updated: ask whether it is still there.
    const row = await db.selectFrom('adminium_resend_accounts').select('id').where('accountKey', '=', accountKey).executeTakeFirst();
    return row !== undefined;
  }

  const fresh = (at: number) => ({
    accountKey: newId('rsd'),
    baselineAt: at,
    watermarkAt: at,
    watermarkId: null,
    lastMessageAt: null,
    waitingSince: null,
    backlog: 0,
    heldBack: null,
    windowAlertedAt: null,
    sealedGmailCode: null,
    gmailCodeAt: null,
  });

  return {
    get,

    async byAccount(accountKey) {
      const row = await selectAll(meta).where('accountKey', '=', accountKey).executeTakeFirst();
      return row === undefined ? null : decode(row);
    },

    async create(fields, by, at) {
      if ((await get()) !== null) throw new ResendConflictError('A Resend account is already connected.');
      try {
        await db
          .insertInto('adminium_resend_accounts')
          .values({
            id: newId('rsd'),
            slot: SLOT,
            revision: 1,
            ...fresh(at),
            sealedKey: fields.sealedKey,
            keyHint: fields.keyHint,
            address: null,
            webhookId: fields.webhook?.id ?? null,
            sealedWebhookSecret: fields.webhook?.sealedSecret ?? null,
            reader: null,
            checkedAt: at,
            okAt: at,
            errorCode: null,
            errorDetail: null,
            errorAt: null,
            failingSince: null,
            alertedAt: null,
            createdBy: by,
            createdAt: at,
            updatedAt: at,
          })
          .execute();
      } catch (error) {
        // The unique slot: a second connect at the same moment.
        if ((await get()) !== null) throw new ResendConflictError('A Resend account is already connected.');
        throw error;
      }
      const row = await get();
      if (row === null) throw new Error('The Resend account just made cannot be read.');
      return row;
    },

    replaceKey: (revision, fields, at) =>
      bump(
        revision,
        {
          sealedKey: fields.sealedKey,
          keyHint: fields.keyHint,
          webhookId: fields.webhook?.id ?? null,
          sealedWebhookSecret: fields.webhook?.sealedSecret ?? null,
          ...(fields.fresh ? fresh(at) : {}),
          okAt: at,
          checkedAt: at,
          errorCode: null,
          errorDetail: null,
          errorAt: null,
          failingSince: null,
          alertedAt: null,
        },
        at,
      ),

    setAddress: (revision, address, at) => bump(revision, { address }, at),

    setReader: (revision, reader, at) => bump(revision, { reader }, at),

    async setWebhook(accountKey, webhook, at) {
      const result = await db
        .updateTable('adminium_resend_accounts')
        .set({ webhookId: webhook?.id ?? null, sealedWebhookSecret: webhook?.sealedSecret ?? null, updatedAt: at })
        .where('accountKey', '=', accountKey)
        .executeTakeFirst();
      return Number(result.numUpdatedRows) === 1 || stillThere(accountKey);
    },

    async record(accountKey, fields, at) {
      const result = await db
        .updateTable('adminium_resend_accounts')
        .set({ ...pollColumns(fields), updatedAt: at })
        .where('accountKey', '=', accountKey)
        .executeTakeFirst();
      return Number(result.numUpdatedRows) === 1 || stillThere(accountKey);
    },

    async remove() {
      const before = await get();
      if (before === null) return null;
      await db.deleteFrom('adminium_resend_accounts').where('id', '=', before.id).execute();
      return before;
    },
  };
}
