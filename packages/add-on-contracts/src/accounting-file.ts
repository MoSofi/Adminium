// SPDX-License-Identifier: MIT
/**
 * `accounting-file@1` — a month of the books as a file, for a service that is
 * read in by hand: the business gives the file to its adviser.
 *
 * ─── PURE ───────────────────────────────────────────────────────────────────
 * No sign-in, no network, no clock and no chance: `madeAt` is handed in, and
 * the same question gives the same bytes. The core collects, asks the owner
 * and proves the documents just as for a service it can call; the add-on only
 * writes them down.
 *
 * ─── NOTHING IS LEFT OUT IN SILENCE ─────────────────────────────────────────
 * Every document that was handed in is either in the file, with the line it
 * begins on, or named under `problems`, and never both. That line is the proof
 * the core keeps, because nobody can ask a file later what is in it.
 *
 * ─── NOBODY'S NAME UNASKED ──────────────────────────────────────────────────
 * A document says nothing of the customer. A format that needs something of
 * them names it field by field under `about().customer`; the owner sees that
 * list and agrees to it before the first file, and those fields alone are
 * handed in. A document's number is the business's own text all the same: it
 * is written so that no program runs it.
 *
 * ─── ANSWERS ARE DATA ───────────────────────────────────────────────────────
 * Every answer is parsed with the strict schema below. A throw and an answer
 * outside it both read as null: no file.
 */
import { z } from 'zod';

import { accountingAccountSchema, accountingDocumentSchema, accountingTaxCodeSchema, ACCOUNTING_DOCUMENT_KINDS, documentProblems, type AccountingDocument, type AccountingDocumentKind } from './accounting-provider.js';

export const ACCOUNTING_FILE_CONTRACT = 'accounting-file';
export const ACCOUNTING_FILE_VERSION = 1;
/** The name an add-on's server module exports its writer under. */
export const ACCOUNTING_FILE_WRITER = 'accountingFile';
/** The most documents one file is asked for, and the most bytes it may have. */
export const ACCOUNTING_FILE_DOCUMENTS_MAX = 20_000;
export const ACCOUNTING_FILE_BYTES_MAX = 16 * 1024 * 1024;
export const ACCOUNTING_FILE_NOTES_MAX = 20;

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** A word of the add-on for what is wrong. The words people read are the add-on's or the core's own. */
const code = z.string().regex(/^[a-z][a-z0-9-]{0,47}$/);
const key = z.string().min(1).max(64);

/** The add-on's settings as the owner filled them in, without any secret one. */
export type AccountingFileSettings = Readonly<Record<string, string | number | boolean | null>>;

/** What of a customer a format may need. */
export const ACCOUNTING_FILE_CUSTOMER_FIELDS = ['name', 'email', 'address', 'taxNumber', 'country'] as const;
export type AccountingFileCustomerField = (typeof ACCOUNTING_FILE_CUSTOMER_FIELDS)[number];

/** Only the fields that were asked for and agreed to are in it at all. */
export const accountingFileCustomerSchema = z
  .object({
    name: z.string().min(1).max(256).optional(),
    email: z.string().min(3).max(320).nullable().optional(),
    address: z.array(z.string().min(1).max(256)).max(6).optional(),
    taxNumber: z.string().min(1).max(64).nullable().optional(),
    country: z.string().regex(/^[A-Z]{2}$/).nullable().optional(),
  })
  .strict();
export type AccountingFileCustomer = z.infer<typeof accountingFileCustomerSchema>;

/** What the settings come to. */
export const accountingFileAboutSchema = z
  .object({
    /** Whose books: such as adviser and client number together. Null: the settings do not say yet. */
    company: z.object({ id: z.string().min(1).max(191), name: z.string().min(1).max(256), currency: z.string().regex(/^[A-Z]{3}$/).nullable() }).strict().nullable(),
    /** What is wrong with a setting, by its name. */
    problems: z.array(z.object({ setting: z.string().min(1).max(64), code }).strict()).max(50),
    /** The kinds of document that share a file. Every kind stands in one of them. */
    files: z.array(z.array(z.enum(ACCOUNTING_DOCUMENT_KINDS)).min(1)).min(1).max(ACCOUNTING_DOCUMENT_KINDS.length),
    /** What of a customer the format cannot do without. Most need nothing: an empty list. */
    customer: z.array(z.enum(ACCOUNTING_FILE_CUSTOMER_FIELDS)).max(ACCOUNTING_FILE_CUSTOMER_FIELDS.length),
    /** Start values to match with: no list can be asked, so a person may type another account. */
    accounts: z.array(accountingAccountSchema).max(5_000),
    taxCodes: z.array(accountingTaxCodeSchema).max(1_000),
  })
  .strict();
export type AccountingFileAbout = z.infer<typeof accountingFileAboutSchema>;

/** A document for a file. Here `on` is the NUMBER of what a credit, a payment or a refund belongs to: a file knows no ids. */
export interface AccountingFileDocument extends Omit<AccountingDocument, 'party'> {
  /** Null: the document names nobody, or the format asked for nothing. */
  customer: AccountingFileCustomer | null;
  /** The core's own key for it, given back in the answer and never written into the file. */
  key: string;
}

export interface AccountingFileInput {
  settings: AccountingFileSettings;
  /** The days of the file, both in it. Never across two months. */
  from: string;
  to: string;
  /** In UTC (`2026-04-02T08:00:00.000Z`). */
  madeAt: string;
  /** Which file of these days it is: 1, and 2 for what came after the adviser had the first. */
  part: number;
  documents: readonly AccountingFileDocument[];
}

export const accountingFileAnswerSchema = z
  .object({
    /** A file name, without a folder. */
    name: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/),
    bytes: z.instanceof(Uint8Array),
    /** How many bookings are in it. */
    lines: z.number().int().min(0).max(1_000_000),
    /** The line of the file each document begins on, counted from 1 as an editor does. */
    placed: z.array(z.object({ document: key, line: z.number().int().min(1) }).strict()).max(ACCOUNTING_FILE_DOCUMENTS_MAX),
    /** What could not be written, and why. */
    problems: z.array(z.object({ document: key, code, ref: z.string().min(1).max(191).optional() }).strict()).max(ACCOUNTING_FILE_DOCUMENTS_MAX),
    /** What the adviser should know of the file as a whole. It is written all the same. The core keeps it with the file; the words are the add-on's. */
    notes: z.array(z.object({ code, ref: z.string().min(1).max(191).optional() }).strict()).max(ACCOUNTING_FILE_NOTES_MAX).optional(),
  })
  .strict();
export type AccountingFileAnswer = z.infer<typeof accountingFileAnswerSchema>;

/** Where each line goes, as the owner matched it. */
export interface AccountingFileMatch {
  line: string;
  account: string;
  taxCode: string | null;
}
/** Whether somebody has said that the adviser looked at these accounts. */
export const accountingFileAgreedSchema = z
  .object({
    /** The setting in which that is kept. */
    setting: z.string().min(1).max(64),
    /** It was said, and holds for each of these accounts. */
    holds: z.boolean(),
  })
  .strict();
export type AccountingFileAgreed = z.infer<typeof accountingFileAgreedSchema>;

/** What an add-on's server module exports as {@link ACCOUNTING_FILE_WRITER}. */
export interface AccountingFileWriter {
  readonly key: string;
  about(settings: AccountingFileSettings): AccountingFileAbout;
  build(input: AccountingFileInput): AccountingFileAnswer;
  /** For a format whose accounts an adviser has to look at first, of the lines there are. What holds for some accounts holds for fewer of them. Left out: this one does not ask for it. */
  agreed?(input: { settings: AccountingFileSettings; matches: readonly AccountingFileMatch[] }): AccountingFileAgreed;
}

/** The same, with every answer checked. Null: there is no file, or none that can be believed. */
export interface GuardedAccountingFileWriter {
  readonly key: string;
  about(settings: AccountingFileSettings): AccountingFileAbout | null;
  build(input: AccountingFileInput): AccountingFileAnswer | null;
  /** Null as well where the format does not ask for it. */
  agreed(input: { settings: AccountingFileSettings; matches: readonly AccountingFileMatch[] }): AccountingFileAgreed | null;
}

/** What is wrong with the days and documents a file is asked for. Empty: it may be written. */
export function accountingFileProblems(input: AccountingFileInput): string[] {
  const { from, to, part, documents, madeAt } = input;
  if (!day.safeParse(from).success || !day.safeParse(to).success || to < from || from.slice(0, 7) !== to.slice(0, 7)) return ['days'];
  if (!Number.isInteger(part) || part < 1 || Number.isNaN(Date.parse(madeAt))) return ['shape'];
  if (documents.length === 0 || documents.length > ACCOUNTING_FILE_DOCUMENTS_MAX || new Set(documents.map((one) => one.key)).size !== documents.length) return ['documents'];
  const found = new Set<string>();
  for (const { key: _key, customer, ...rest } of documents) {
    // Who an invoice is for is checked before it comes here, and is not in it.
    const document = { ...rest, party: rest.kind === 'invoice' || rest.kind === 'credit' ? { name: '-', email: null, taxNumber: null, address: [], country: null } : null };
    if (document.day < from || document.day > to) found.add('day');
    if (customer !== null && !accountingFileCustomerSchema.safeParse(customer).success) found.add('shape');
    if (!accountingDocumentSchema.safeParse(document).success) found.add('shape');
    else for (const problem of documentProblems(document)) found.add(problem);
  }
  return [...found];
}

/** A customer with these fields and no other. Null: none is left. */
export function customerWith(customer: AccountingFileCustomer | null, fields: readonly AccountingFileCustomerField[]): AccountingFileCustomer | null {
  const kept = Object.entries(customer ?? {}).filter(([field, value]) => value !== undefined && (fields as readonly string[]).includes(field));
  return kept.length === 0 ? null : (Object.fromEntries(kept) as AccountingFileCustomer);
}

export function guardAccountingFile(inner: AccountingFileWriter, log?: (message: string, fields: Record<string, unknown>) => void): GuardedAccountingFileWriter {
  const outside = (call: 'about' | 'build' | 'agreed'): null => {
    log?.('accounting file writer answered outside its contract', { key: inner.key, call });
    return null;
  };
  return {
    key: inner.key,
    about(settings) {
      try {
        const parsed = accountingFileAboutSchema.safeParse(inner.about({ ...settings }));
        if (!parsed.success) return outside('about');
        const kinds: AccountingDocumentKind[] = parsed.data.files.flat();
        return kinds.length === ACCOUNTING_DOCUMENT_KINDS.length && new Set(kinds).size === kinds.length ? parsed.data : outside('about');
      } catch {
        return outside('about');
      }
    },
    agreed(input) {
      if (inner.agreed === undefined) return null;
      try {
        const parsed = accountingFileAgreedSchema.safeParse(inner.agreed(structuredClone(input) as typeof input));
        return parsed.success ? parsed.data : outside('agreed');
      } catch {
        return outside('agreed');
      }
    },
    build(input) {
      if (accountingFileProblems(input).length > 0) return null;
      try {
        const about = accountingFileAboutSchema.safeParse(inner.about({ ...input.settings }));
        if (!about.success) return outside('about');
        // Whoever hands in more than the format asks for: it does not arrive.
        const documents = input.documents.map((one) => ({ ...one, customer: customerWith(one.customer, about.data.customer) }));
        const parsed = accountingFileAnswerSchema.safeParse(inner.build(structuredClone({ ...input, documents }) as AccountingFileInput));
        if (!parsed.success) return outside('build');
        const { bytes, placed, problems } = parsed.data;
        const [written, named] = [new Set(placed.map((one) => one.document)), new Set(problems.map((one) => one.document))];
        // Each one is in the file or named, never both and never neither, and never one nobody asked for.
        const whole = written.size === placed.length && written.size + named.size === input.documents.length && input.documents.every((one) => written.has(one.key) !== named.has(one.key));
        return whole && bytes.length <= ACCOUNTING_FILE_BYTES_MAX ? parsed.data : outside('build');
      } catch {
        return outside('build');
      }
    },
  };
}
