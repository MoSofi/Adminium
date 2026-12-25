// SPDX-License-Identifier: MIT
/**
 * consentConfirmationsRepo — adminium_consent_confirmations (0155): a public
 * tick waiting for the click in its mail.
 *
 * A row moves one way: `waiting` (made by the tick) → `sent` (its mail went)
 * → `confirmed` (the person pressed Confirm), or to `void` (no mail could go,
 * or a newer mail replaced it). Each move is one UPDATE from the state before,
 * so two presses at the same moment confirm once. Addresses arrive already
 * hashed: the keys and the hashing are the server's (`apps/server/src/consent/`).
 */

import type { Expression, ExpressionBuilder, SqlBool } from 'kysely';

import type { MetaDb } from '../connect.js';
import { newId } from '../ids.js';
import {
  CONSENT_CONFIRMATION_COLUMN_MAX,
  CONSENT_CONFIRMATION_DETAIL_MAX,
  CONSENT_CONFIRMATION_KEY_MAX,
  CONSENT_CONFIRMATION_WORDING_MAX,
} from '../migrations/0155_consent_confirmations.js';
import type { AdminiumConsentConfirmationsTable, MetaDB } from '../schema/tables.js';
import type { AddressHash, ConsentPerson, ConsentPurpose, ConsentSubject } from './consent.js';
import { MetaValidationError } from './util.js';

export { CONSENT_CONFIRMATION_COLUMN_MAX, CONSENT_CONFIRMATION_DETAIL_MAX, CONSENT_CONFIRMATION_KEY_MAX, CONSENT_CONFIRMATION_WORDING_MAX };

export const CONSENT_CONFIRMATION_STATES = ['waiting', 'sent', 'confirmed', 'void'] as const;
export type ConsentConfirmationState = (typeof CONSENT_CONFIRMATION_STATES)[number];

export interface ConsentConfirmationInput {
  person: ConsentPerson;
  address: AddressHash;
  purpose: ConsentPurpose;
  /** The row the tick was on, and its column (the tick's own, set once it is confirmed). */
  entry: { table: string; key: string; column: string } | null;
  /** The form, as the consent log names it. */
  detail: string | null;
  wording: { text: string; version: string };
  /** The language the person ticked in, as a tag (`de-DE`): the mail's and the page's. */
  language: string;
  ip: string | null;
  userAgent: string | null;
}

export interface ConsentConfirmation extends Omit<ConsentConfirmationInput, 'entry'> {
  id: string;
  entry: { table: string; key: string; column: string } | null;
  state: ConsentConfirmationState;
  tickedAt: number;
  sentAt: number | null;
  confirmedAt: number | null;
  confirmedIp: string | null;
  confirmedUserAgent: string | null;
}

const WIDTH = { wordingVersion: 40, language: 35, ip: 64, userAgent: 512 } as const;

const cut = (value: string | null | undefined, width: number): string | null => (value === null || value === undefined ? null : value.slice(0, width));
const orNull = (value: number | string | null | undefined): number | null => (value === null || value === undefined ? null : Number(value));

/** A key or a name that must be kept whole: cut, two would be one. */
function whole(value: string, what: string, max: number): string {
  if (value.length === 0 || value.length > max) throw new MetaValidationError(`A confirmation's ${what} must be 1 to ${String(max)} characters long.`);
  return value;
}

function decode(row: AdminiumConsentConfirmationsTable): ConsentConfirmation {
  return {
    id: row.id,
    person: { connectionId: row.connectionId, table: row.personTable, key: row.personKey },
    address: { hash: row.addressHash, version: Number(row.keyVersion) },
    purpose: row.purpose as ConsentPurpose,
    entry: row.entryTable !== null && row.entryKey !== null && row.entryColumn !== null ? { table: row.entryTable, key: row.entryKey, column: row.entryColumn } : null,
    detail: row.detail,
    wording: { text: row.wording, version: row.wordingVersion },
    language: row.language,
    ip: row.ip,
    userAgent: row.userAgent,
    state: row.state as ConsentConfirmationState,
    tickedAt: Number(row.tickedAt),
    sentAt: orNull(row.sentAt),
    confirmedAt: orNull(row.confirmedAt),
    confirmedIp: row.confirmedIp,
    confirmedUserAgent: row.confirmedUserAgent,
  };
}

type ConfirmationsEb = ExpressionBuilder<MetaDB, 'adminium_consent_confirmations'>;

const namesSomeone = (subject: ConsentSubject): boolean => subject.person != null || (subject.hashes?.length ?? 0) > 0;

/** The rows of a subject: its row, or its address under any version given. */
function subjectWhere(eb: ConfirmationsEb, subject: ConsentSubject): Expression<SqlBool> {
  const person = subject.person;
  return eb.or([
    ...(person == null ? [] : [eb.and([eb('connectionId', '=', person.connectionId), eb('personTable', '=', person.table), eb('personKey', '=', person.key)])]),
    ...(subject.hashes ?? []).map((one) => eb.and([eb('addressHash', '=', one.hash), eb('keyVersion', '=', one.version)])),
  ]);
}

export function consentConfirmationsRepo(meta: MetaDb) {
  const { db } = meta;
  const table = 'adminium_consent_confirmations' as const;
  return {
    /** A tick held for its click: `waiting` until its mail goes. */
    async create(input: ConsentConfirmationInput, at: number): Promise<ConsentConfirmation> {
      if (input.wording.text.length > CONSENT_CONFIRMATION_WORDING_MAX) throw new MetaValidationError(`A confirmation's wording is ${String(CONSENT_CONFIRMATION_WORDING_MAX)} characters at most.`);
      const row: AdminiumConsentConfirmationsTable = {
        id: newId('ccf'),
        connectionId: input.person.connectionId,
        personTable: whole(input.person.table, 'person table', CONSENT_CONFIRMATION_KEY_MAX),
        personKey: whole(input.person.key, 'person key', CONSENT_CONFIRMATION_KEY_MAX),
        addressHash: input.address.hash,
        keyVersion: input.address.version,
        purpose: input.purpose,
        entryTable: input.entry === null ? null : whole(input.entry.table, 'row table', CONSENT_CONFIRMATION_KEY_MAX),
        entryKey: input.entry === null ? null : whole(input.entry.key, 'row key', CONSENT_CONFIRMATION_KEY_MAX),
        entryColumn: input.entry === null ? null : whole(input.entry.column, 'column', CONSENT_CONFIRMATION_COLUMN_MAX),
        detail: cut(input.detail, CONSENT_CONFIRMATION_DETAIL_MAX),
        wording: input.wording.text,
        wordingVersion: cut(input.wording.version, WIDTH.wordingVersion) ?? '',
        language: cut(input.language, WIDTH.language) ?? '',
        ip: cut(input.ip, WIDTH.ip),
        userAgent: cut(input.userAgent, WIDTH.userAgent),
        state: 'waiting',
        tickedAt: at,
        sentAt: null,
        confirmedAt: null,
        confirmedIp: null,
        confirmedUserAgent: null,
      };
      await db.insertInto(table).values(row).execute();
      return decode(row);
    },

    async byId(id: string): Promise<ConsentConfirmation | null> {
      const row = await db.selectFrom(table).selectAll().where('id', '=', id).executeTakeFirst();
      return row === undefined ? null : decode(row as AdminiumConsentConfirmationsTable);
    },

    /** Its mail went. False when it is no longer waiting. */
    async markSent(id: string, at: number): Promise<boolean> {
      const res = await db.updateTable(table).set({ state: 'sent', sentAt: at }).where('id', '=', id).where('state', '=', 'waiting').executeTakeFirst();
      return Number(res.numUpdatedRows) === 1;
    },

    /** Pressed: once, from `sent`. False when it was not waiting for the press (pressed already, replaced). */
    async markConfirmed(id: string, from: { ip: string | null; userAgent: string | null }, at: number): Promise<boolean> {
      const res = await db
        .updateTable(table)
        .set({ state: 'confirmed', confirmedAt: at, confirmedIp: cut(from.ip, WIDTH.ip), confirmedUserAgent: cut(from.userAgent, WIDTH.userAgent) })
        .where('id', '=', id)
        .where('state', '=', 'sent')
        .executeTakeFirst();
      return Number(res.numUpdatedRows) === 1;
    },

    /** No mail went, or the press found nothing left to confirm: never confirmable. */
    async markVoid(id: string): Promise<void> {
      await db.updateTable(table).set({ state: 'void' }).where('id', '=', id).where('state', 'in', ['waiting', 'sent']).execute();
    },

    /** A newer mail went to the same person for the same purpose: the older links stop working. Answers how many. */
    async voidOthers(keep: ConsentConfirmation): Promise<number> {
      const res = await db
        .updateTable(table)
        .set({ state: 'void' })
        .where('connectionId', '=', keep.person.connectionId)
        .where('personTable', '=', keep.person.table)
        .where('personKey', '=', keep.person.key)
        .where('purpose', '=', keep.purpose)
        .where('state', '=', 'sent')
        .where('id', '!=', keep.id)
        .executeTakeFirst();
      return Number(res.numUpdatedRows);
    },

    /** A person's rows, by their row or their address under the versions given, oldest first: what their data's download lists. */
    async listFor(subject: ConsentSubject): Promise<ConsentConfirmation[]> {
      if (!namesSomeone(subject)) return [];
      const rows = await db.selectFrom(table).selectAll().where((eb) => subjectWhere(eb, subject)).orderBy('tickedAt').orderBy('id').execute();
      return rows.map((row) => decode(row as AdminiumConsentConfirmationsTable));
    },

    /** The erasure: every row of the person, and of their address under the versions given; `until`: none ticked after it. */
    async deleteForPerson(subject: ConsentSubject, except: readonly ConsentPerson[] = [], until?: number): Promise<number> {
      if (!namesSomeone(subject)) return 0;
      let gone = db
        .deleteFrom(table)
        .where((eb) => subjectWhere(eb, subject))
        .where((eb) => eb.and(except.map((row) => eb.or([eb('connectionId', '!=', row.connectionId), eb('personTable', '!=', row.table), eb('personKey', '!=', row.key)]))));
      if (until !== undefined) gone = gone.where('tickedAt', '<=', until);
      const res = await gone.executeTakeFirst();
      return Number(res.numDeletedRows);
    },

    /** The sweep: every tick nobody confirmed, made before `before`. Answers how many. */
    async sweep(before: number): Promise<number> {
      const res = await db.deleteFrom(table).where('state', '!=', 'confirmed').where('tickedAt', '<', before).executeTakeFirst();
      return Number(res.numDeletedRows);
    },
  };
}

export type ConsentConfirmationsRepo = ReturnType<typeof consentConfirmationsRepo>;
