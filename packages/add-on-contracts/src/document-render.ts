// SPDX-License-Identifier: MIT
/**
 * `document-render@1` (Appendices A and B) — the fourth contract, and the
 * first one Adminium ITSELF consumes.
 *
 * It provides KINDS OF DOCUMENT an add-on can describe — an outline of slots,
 * every label written in all eight compiled locales — and render to BYTES. The
 * consumer is the engine document pipeline (profiles, the record trigger, the
 * `document.render` job, the `/documents` routes), which is the first
 * production read of `runtime.providers`: a provider is selected by the
 * profile's add-on key, never by `resolveProvider`'s lowest-key choice.
 *
 * ── THE SUBJECT IS THE ONLY DOOR (31 A.1's rule, applied to a contract) ─────
 *
 * A provider receives VALUES and returns BYTES. It gets no database handle, no
 * network, and — the one that gets forgotten — no clock: `subject.now` is the
 * only time it may read, which is what makes byte-identical claim testable
 * rather than aspirational. `describeDocumentRenderer` renders twice and
 * compares every byte.
 *
 * ── BYTES, NOT A `FileRef` ─────────────────────────────────────────────────
 *
 * {@link RenderedDocument.bytes} is a `Uint8Array`. `FileRef.bytes`
 * (`common.ts:14,22`) is a COUNT, and a provider that returned one would be
 * claiming it had already stored the file — which it cannot do, having no file
 * seam. The engine stores what comes back; the provider never does.
 *
 * ── PER-KIND `formats` AND `coverage`, AND WHY THEY ARE ON THE KIND ────────
 *
 * "HTML always, PDF always" is NOT this contract's law. `label-sheet` is
 * `['pdf']` with nothing to say in HTML; `receipt` draws on 80 mm paper no A4
 * consumer wants. And a writer that draws Helvetica's WinAnsi repertoire
 * cannot draw Arabic or Han — so a kind declares the glyphs it covers and
 * REFUSES what it cannot draw, typed, as {@link DocumentError} `LATIN_ONLY`
 * carrying the offending glyphs. A silent drop would ship an invoice with a
 * customer's name missing letters.
 *
 * ── THE `body` CHANNEL IS A ONE-WAY DOOR, AND IT IS OPEN ───────────────────
 *
 * This module ships verbatim into eighteen repos before the first
 * provider exists, so a field added later is a second eighteen-repo ceremony
 * plus a second contract release. {@link RenderInput.body} is therefore here in
 * the first release. Its shape was ruled on 2026-09-07: an opaque
 * `Readonly<Record<string, unknown>>` whose schema the PROVIDER owns. A
 * typed union would have frozen the redesigned comp's 27 block kinds
 * (`Invoice Builder.dc.html` blockOrder:1114, custom:1266-1272) into a
 * contract eighteen repos vendor, making every later block a contract release.
 *
 * A starter is a TEMPLATE PRESET, not a kind (the same ruling) — which is why
 * `kinds()` stays at three for the invoices provider while the surface offers
 * twelve starters over eight titles.
 */

import { z } from 'zod';

/**
 * The eight compiled locales, HYPHENATED — the spelling the add-ons repo
 * already writes (`barcode-labels/src/i18n/strings.ts`, and the `LOCALES`
 * array repeated in `host/src/app-neutral.test.ts:435`).
 *
 * **[DEP-33 — a departure from Appendix B, forced and minimal.]** Appendix B
 * names this type `BuiltinLocaleId`. `@adminium/i18n` ALREADY exports a
 * `BuiltinLocaleId` (`locales.ts:82`) and its members are the UNDERSCORE
 * spellings — `en_US`, `ar_EG`. Two same-named unions with different members
 * is not a nuisance, it is a data bug waiting in `apps/server`, which will
 * import both the moment 34b wires the pipeline: `'en-US'` assigned where
 * `'en_US'` is meant fails no compile and produces a missing translation at
 * run time. So the contract's type is named for the contract. The MEMBERS are
 * Appendix B's, unchanged.
 */
export const DOCUMENT_LOCALE_IDS = [
  'ar-EG',
  'cs-CZ',
  'da-DK',
  'de-DE',
  'en-US',
  'fr-FR',
  'zh-CN',
  'zh-TW',
] as const;

export type DocumentLocaleId = (typeof DOCUMENT_LOCALE_IDS)[number];

/**
 * A string in every one of the eight locales. There is no fallback and no
 * partial: a record missing one locale fails `describeDocumentRenderer`
 * (0.3 trap 19), because the Studio profile editor renders these labels
 * directly and a hole in one language becomes a raw slot id on somebody's
 * screen. The server half of an add-on carries its own strings — the engine
 * needs no bundle from it.
 */
export type LocalizedText = Readonly<Record<DocumentLocaleId, string>>;

export const localizedTextSchema = z
  .object(
    Object.fromEntries(
      DOCUMENT_LOCALE_IDS.map((id) => [id, z.string().min(1)]),
    ) as Record<DocumentLocaleId, z.ZodString>,
  )
  .strict();

/** What a kind may be rendered to. */
export const DOCUMENT_FORMATS = ['html', 'pdf'] as const;
export type DocumentFormat = (typeof DOCUMENT_FORMATS)[number];

/**
 * What a kind can hand over beside its formats, for a program to read: the
 * XML of an e-invoice. Not a format, so a host that does not know it never
 * asks for it and never keeps a file nobody finds.
 */
export const DOCUMENT_DATA_FORMATS = ['xml'] as const;
export type DocumentDataFormat = (typeof DOCUMENT_DATA_FORMATS)[number];

/** The paper a kind is drawn for. `a6` is a card (105 × 148 mm); `receipt-80mm` is a till roll, not a sheet. */
export const DOCUMENT_PAPERS = ['a4', 'letter', 'a6', 'receipt-80mm'] as const;
export type DocumentPaper = (typeof DOCUMENT_PAPERS)[number];

/**
 * Which glyphs the kind's PDF writer can draw.
 *
 * `ascii` — 0x20..0x7E only (barcode-labels' scaffold: every byte is ASCII, so
 * `String.length` is the byte length and the xref offsets are exact).
 * `winansi` — the 224 drawable code points of WinAnsiEncoding, which is base-14
 * Helvetica's repertoire: Latin-1 plus €, the smart quotes and the dashes.
 * `all` — no refusal is possible; nothing claims it yet.
 */
export const DOCUMENT_COVERAGES = ['ascii', 'winansi', 'all'] as const;
export type DocumentCoverage = (typeof DOCUMENT_COVERAGES)[number];

export interface DocumentKind {
  /** `invoice` | `receipt` | `credit-note` | `label-sheet` | … */
  id: string;
  label: LocalizedText;
  /** PER KIND. `label-sheet` is `['pdf']`; "html always" is not the law. */
  formats: readonly DocumentFormat[];
  paper: readonly DocumentPaper[];
  /** The suite's `é ß ø €` assertion runs only where coverage includes them. */
  coverage: DocumentCoverage;
  /**
   * What an ORIGINAL of this kind can carry as a file of its own, for a
   * program to read. The host asks for it with `RenderInput.data`, only
   * together with `original`: a copy and an ordinary draw have none.
   */
  data?: readonly DocumentDataFormat[];
}

export const documentKindSchema = z
  .object({
    id: z.string().regex(/^[a-z][a-z0-9-]*$/, 'kind id must be kebab-case'),
    label: localizedTextSchema,
    formats: z.array(z.enum(DOCUMENT_FORMATS)).min(1),
    paper: z.array(z.enum(DOCUMENT_PAPERS)).min(1),
    coverage: z.enum(DOCUMENT_COVERAGES),
    data: z.array(z.enum(DOCUMENT_DATA_FORMATS)).min(1).optional(),
  })
  .strict();

/** The value types a slot can carry. `money` is integer minor units; `percent` is basis points. */
export const OUTLINE_SLOT_TYPES = [
  'text',
  'text[]',
  'date',
  'email',
  'money',
  'percent',
  'currency',
  'number',
  'collection',
  'qr',
  'picture',
] as const;
export type OutlineSlotType = (typeof OUTLINE_SLOT_TYPES)[number];

/**
 * A `qr` slot's value, made by the host (a provider needs no encoder): the
 * text it encodes, its modules as rows of `0` and `1` with no quiet zone
 * around them (a provider draws them as squares), and the same code as a PNG
 * data URL (for a provider that draws HTML). A provider that declares a `qr`
 * slot needs a host that knows the type.
 */
export interface DocumentQrValue {
  text: string;
  modules: readonly string[];
  png: string;
}

export const documentQrValueSchema = z
  .object({
    text: z.string().min(1).max(64),
    // Version 1 (21 modules) to version 40 (177), square.
    modules: z.array(z.string().regex(/^[01]+$/)).min(21).max(177),
    png: z.string().regex(/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/),
  })
  .strict()
  .refine((value) => value.modules.every((row) => row.length === value.modules.length), {
    message: 'a QR code is square: as many modules in each row as there are rows',
    path: ['modules'],
  });

/**
 * The kinds of picture a `picture` slot carries: the two every HTML page and
 * every PDF writer draws without a decoder of its own (a PNG's own compressed
 * rows go into an image object as they are, a JPEG as `DCTDecode`).
 */
export const DOCUMENT_PICTURE_MEDIA_TYPES = ['image/png', 'image/jpeg'] as const;
export type DocumentPictureMediaType = (typeof DOCUMENT_PICTURE_MEDIA_TYPES)[number];

/** The most pixels a picture is on either side (the host refuses a larger one). */
export const DOCUMENT_PICTURE_MAX_SIDE = 8192;

/**
 * A `picture` slot's value, made by the HOST from a file a column of the
 * document's own row holds (a customer's drawn signature). A provider never
 * reads the file store: it is handed the picture, or nothing.
 *
 * WHAT THE HOST HAS ALREADY JUDGED, so a provider need not:
 *
 *  - the file is the row's own (attached to that very record), alive, and in
 *    a column that holds files (`rules.file`), one picture, not a list;
 *  - whoever the document is drawn for may read that row and that column — a
 *    staff door draws nothing for a person whose role does not read the
 *    column, and a guest's door blanks a column withheld from them, so the
 *    slot is then empty;
 *  - its bytes are a PNG or a JPEG by their own signature (never by the name),
 *    at most the column's own size limit and 5 MiB, at most
 *    {@link DOCUMENT_PICTURE_MAX_SIDE} pixels a side, and cleaned of what a
 *    camera writes beside the picture (the place, the device).
 *
 * Anything short of that is NO value: the slot is left out of
 * `subject.fields`, and a `required` picture slot is then a missing slot.
 *
 * `dataUrl` is `data:<mediaType>;base64,<the bytes>`: an HTML writer puts it
 * in an `<img src>`, and a PDF writer decodes the base64 after the comma.
 * `width` and `height` are the picture's own pixels, read from its header,
 * so a writer sizes it without parsing it. A slot of this type is never a
 * column of a `collection`.
 *
 * The register keeps what was printed WITHOUT the bytes: a stored subject's
 * picture is `{ mediaType, width, height, sha256 }` (the document's own file
 * holds the picture as drawn).
 */
export interface DocumentPictureValue {
  mediaType: DocumentPictureMediaType;
  dataUrl: string;
  width: number;
  height: number;
}

export const documentPictureValueSchema = z
  .object({
    mediaType: z.enum(DOCUMENT_PICTURE_MEDIA_TYPES),
    dataUrl: z.string().regex(/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/),
    width: z.number().int().min(1).max(DOCUMENT_PICTURE_MAX_SIDE),
    height: z.number().int().min(1).max(DOCUMENT_PICTURE_MAX_SIDE),
  })
  .strict()
  .refine((value) => value.dataUrl.startsWith(`data:${value.mediaType};base64,`), {
    message: 'the data URL holds the picture of the kind it names',
    path: ['dataUrl'],
  });

/**
 * Where an unmapped slot's value comes from, if anywhere.
 *
 * `sequence` — the engine's CAS document number, minted after render.
 * `connection` — the connection's currency. `setting` — one of the add-on's
 * own non-secret settings. `now` — `subject.now.iso`, never the provider's own
 * clock. `pay-link` — the record's own live pay link (a `text` slot), or the
 * same link as a code to scan (a `qr` slot, only when it is short enough),
 * when the record can be paid online right now; otherwise the slot stays empty.
 * A `date` slot of `pay-link` takes the day that same link stops opening, on
 * the venue's clock (`YYYY-MM-DD`): what a printed document says under the
 * link ("Works until …"). It is filled only beside a link, from Adminium
 * 0.3.61; an earlier Adminium puts the link's text in it, so a provider prints
 * the day only when the value is a `YYYY-MM-DD` day.
 */
export const OUTLINE_SLOT_DEFAULTS = ['sequence', 'connection', 'setting', 'now', 'pay-link'] as const;
export type OutlineSlotDefault = (typeof OUTLINE_SLOT_DEFAULTS)[number];

export interface OutlineSlot {
  id: string;
  /** The Studio mapping editor's row label — never a raw id on a screen. */
  label: LocalizedText;
  help?: LocalizedText;
  type: OutlineSlotType;
  required: boolean;
  default?: OutlineSlotDefault;
  /** For `collection` only — the columns of one row. Never nested twice. */
  columns?: readonly OutlineSlot[];
}

const outlineSlotShape = {
  id: z.string().regex(/^[A-Za-z][A-Za-z0-9_]*$/, 'slot id must be an identifier'),
  label: localizedTextSchema,
  help: localizedTextSchema.optional(),
  type: z.enum(OUTLINE_SLOT_TYPES),
  required: z.boolean(),
  default: z.enum(OUTLINE_SLOT_DEFAULTS).optional(),
};

/**
 * One column of a `collection`. A column is never itself a collection (it
 * has no `columns`), and never a picture: a list of a thousand lines is no
 * place to read a thousand files.
 */
export const outlineLeafSlotSchema = z
  .object(outlineSlotShape)
  .strict()
  .refine((slot) => slot.type !== 'picture', {
    message: 'a collection column is never a picture',
    path: ['type'],
  });

/**
 * The depth limit is in the SCHEMA, not in a comment.
 *
 * `OutlineSlot.columns` is typed `readonly OutlineSlot[]` (Appendix B), which
 * would admit a collection of collections; nothing maps one, no renderer draws
 * one, and the Studio mapping editor has no row for one. So the validator
 * accepts exactly two levels and refuses the third — a provider that returns a
 * nested collection fails `describeDocumentRenderer` with a parse error naming
 * the slot, rather than passing here and rendering an empty table later.
 */
export const outlineSlotSchema = z
  .object({ ...outlineSlotShape, columns: z.array(outlineLeafSlotSchema).optional() })
  .strict();

export interface DocumentOutline {
  slots: readonly OutlineSlot[];
}

export const documentOutlineSchema = z
  .object({ slots: z.array(outlineSlotSchema) })
  .strict();

/**
 * A soft reference to the record a document was issued for.
 *
 * Structurally the same object as `@adminium/meta`'s `recordRefSchema`
 * (`json-payloads.ts:17-25`), which is the AUTHORITY for the shape; it is
 * restated here because this package has no `node:` and no meta dependency by
 * design. A file that imports both should alias one — they are two
 * declarations of one shape, not two shapes.
 */
export interface RecordRef {
  connectionId: string;
  /** Qualified source name, e.g. `public.orders`. */
  table: string;
  /** Full PK map — composite keys included. */
  pk: Readonly<Record<string, unknown>>;
  /** Display snapshot taken at write time. */
  label: string;
}

/**
 * What a PUBLIC caller may send: values, and nothing that decides anything.
 * The server stamps `business`, `now`, `currency`, `entity: null` and
 * `number: null` itself — a request that carries one of them is refused
 * `INVALID_REQUEST` rather than quietly overwritten, so a customer cannot
 * post a document that claims to come from a different business or to have
 * been issued last year.
 *
 * `customerEmail` is stored on the row and NEVER sent unattended: delivery
 * starts `pending-review` and a person presses send.
 */
export interface PublicDocumentRequest {
  kind: string;
  locale?: string;
  /** Scalar slots by id. Money arrives as a decimal string, coerced server-side. */
  fields: Readonly<Record<string, unknown>>;
  collections: Readonly<Record<string, readonly Readonly<Record<string, unknown>>[]>>;
  customerEmail?: string;
}

export const publicDocumentRequestSchema = z
  .object({
    kind: z.string().min(1),
    locale: z.string().min(2).optional(),
    fields: z.record(z.string(), z.unknown()),
    collections: z.record(z.string(), z.array(z.record(z.string(), z.unknown()))),
    // Loose on purpose, the way `emailTestSendBody` is
    // (`apps/server/src/routes/email-templates/schema.ts:160-165`): the SMTP
    // relay is the real authority on what it will accept, and this address is
    // stored for a person to review before anything is sent.
    customerEmail: z.string().trim().min(3).max(320).optional(),
  })
  .strict();

export interface DocumentSubject {
  /** The only clock the provider may read. */
  now: { iso: string; timezone: string };
  locale: string;
  /** ISO-4217. */
  currency: string;
  /**
   * The letterhead, from the rendering add-on's own settings. The last three
   * are optional and additive: a business's tax number, how to pay it, and a
   * line for the foot of the page — an older server never sends them, and a
   * provider draws each only when it is there.
   */
  business: {
    name: string;
    lines: readonly string[];
    logoDataUrl?: string;
    taxNumber?: string;
    paymentInstructions?: string;
    footer?: string;
  };
  /** `null` for request-shaped intents. */
  entity: RecordRef | null;
  /** `null` until minted; a re-render carries the number it already has. */
  number: string | null;
  /** Scalar slots by id. Money is INTEGER MINOR UNITS; percent is BASIS POINTS. */
  fields: Readonly<Record<string, unknown>>;
  collections: Readonly<Record<string, readonly Readonly<Record<string, unknown>>[]>>;
}

export const documentSubjectSchema = z
  .object({
    now: z.object({ iso: z.string().min(1), timezone: z.string().min(1) }).strict(),
    locale: z.string().min(2),
    currency: z.string().length(3),
    business: z
      .object({
        name: z.string().min(1),
        lines: z.array(z.string()),
        logoDataUrl: z.string().optional(),
        taxNumber: z.string().max(80).optional(),
        paymentInstructions: z.string().max(2000).optional(),
        footer: z.string().max(500).optional(),
      })
      .strict(),
    entity: z
      .object({
        connectionId: z.string(),
        table: z.string(),
        pk: z.record(z.string(), z.unknown()),
        label: z.string(),
      })
      .strict()
      .nullable(),
    number: z.string().nullable(),
    fields: z.record(z.string(), z.unknown()),
    collections: z.record(z.string(), z.array(z.record(z.string(), z.unknown()))),
  })
  .strict();

export interface RenderInput {
  kind: string;
  subject: DocumentSubject;
  formats: readonly DocumentFormat[];
  paper: DocumentPaper;
  /** The add-on's own non-secret values. A secret never reaches a renderer. */
  settings: Readonly<Record<string, unknown>>;
  /**
   * The authored composition, when there is one — the redesigned comp makes a
   * document's BODY per-record data (`blockOrder`, the 18 `*Show` flags, the
   * `custom[]` entries and ~70 authored fields), and none of that can be drawn
   * from `subject`, which is a slot map.
   *
   * OPAQUE BY RULING (2026-09-07): the provider owns the schema and
   * validates it. Absent for a purely mapped render.
   */
  body?: Readonly<Record<string, unknown>>;
  /**
   * The words the people running this server changed for the add-on, in
   * `subject.locale`: flat keys as the add-on's `translations/` folder writes
   * them (its `customer` part over its `shared` part), each to be drawn in
   * place of the add-on's own word for that key. Only words a person wrote or
   * approved: a document reaches a customer. Absent from a server that keeps
   * no such words, and when nobody changed any; a provider that does not read
   * it draws its own words, as before.
   */
  words?: Readonly<Record<string, string>>;
  /**
   * What comes back may become THE ORIGINAL of this row: the one document of
   * the kind that is kept and handed out for ever. Sent only for a kind the
   * provider lists in `originals()`, for a row in that state that has no
   * original yet. The subject is then the whole row, whoever asked, in the
   * customer's language, and it and the settings are those of the moment the
   * row was issued: whether it has an original is decided by them, once. Only
   * after a `HELD` answer is what was missing of either filled in since.
   *
   * The provider answers in one of three ways: with a file that carries
   * `original`, the PDF or the XML asked for with `data` (all of them are
   * kept); with no such mark, which says this row has no
   * original (the answer is thrown away, and the document is drawn again
   * without this word); or with a `HELD` refusal (nothing is handed out). It
   * may be asked more than once for one row, so the answer depends on this
   * input alone.
   */
  original?: {
    /**
     * The other originals of the same row; of a credit note, that of the
     * document it is written on. Whom that one names, this one names: of the
     * slots both kinds have, the host hands over what they said there, also
     * where this one's own mapping reads none.
     */
    others: readonly DocumentOriginalRef[];
    /**
     * Of an original that was held back and is tried again: the slots and
     * settings that were empty when the row was issued and stay so, because
     * the rest of what they belong to (`DocumentOriginalKind.together`) says
     * something else today. Filling them in cannot help any more.
     */
    parted?: readonly string[];
    /**
     * Only to `check`: the row is issued and has a number, and the host has
     * neither an original of it nor anything kept to make one from. The answer
     * is one reason `original-missing` where it should have one by today's
     * settings, else an empty list. `notBefore`: the latest day of which the
     * host knows that the row was not issued before it (for a kind made of void
     * rows: not voided before it), in the time zone the document is dated in,
     * `YYYY-MM-DD`.
     */
    missing?: { notBefore: string };
    /**
     * Only to `check`: the save that asks is the one that issues the row
     * (`DocumentOriginalKind.askFirst`). It looks issued already, and is not:
     * whatever is wrong can still be put right on it. From 0.4.33 on.
     */
    first?: true;
  };
  /**
   * The row HAS an original, and somebody asked for the document as it stands
   * today: it says that it is a copy, with the day. Never sent with
   * `original`.
   */
  copy?: true;
  /**
   * The files for programs this host can keep, hand over and mail, of those
   * the kind lists in its own `data`. Sent only together with `original`. The
   * provider returns each of them or leaves it out: this customer wants none.
   */
  data?: readonly DocumentDataFormat[];
}

/** An original kept of the same row under another kind (the invoice a cancellation cancels). */
export interface DocumentOriginalRef {
  kind: string;
  format: string;
  profile: string | null;
  number: string | null;
}

/** What kind of original a document is: `pdf` for an ordinary PDF that is kept all the same. */
export interface DocumentOriginalMark {
  /** `zugferd`, `pdf`, … */
  format: string;
  /** `en16931`, … */
  profile?: string;
}

export const documentOriginalMarkSchema = z
  .object({ format: z.string().regex(/^[a-z0-9][a-z0-9.-]*$/).max(40), profile: z.string().min(1).max(80).optional() })
  .strict();

export interface RenderedDocument {
  /** `xml` only where `RenderInput.data` asked for it. */
  format: DocumentFormat | DocumentDataFormat;
  filename: string;
  mediaType: string;
  /** The document itself. NOT a `FileRef` — that one's `bytes` is a count. */
  bytes: Uint8Array;
  locale: string;
  warnings: readonly string[];
  /** On one file of a draw that was asked for with `original`, the PDF or the XML: this is the original. */
  original?: DocumentOriginalMark;
  /**
   * `false`: a mail that carries this document leaves this file out. Said
   * nothing, a mail carries the PDF (the HTML where there is none) and the
   * XML beside it. So a customer gets the XML alone, both, or the PDF alone.
   * Where nothing would be left, the PDF goes.
   */
  mailed?: false;
  /**
   * The number it prints, where that is not `subject.number` (a cancellation
   * drawn from the invoice's row prints a number of its own). The register,
   * the mail and the customer's page then say this one. The same on every
   * file of one answer.
   */
  number?: string;
}

/** As long as the register keeps, with no blanks around it. */
export const documentNumberSchema = z.string().min(1).max(60).refine((number) => number === number.trim(), 'a number has no blanks around it');

export const renderedDocumentSchema = z
  .object({
    format: z.enum([...DOCUMENT_FORMATS, ...DOCUMENT_DATA_FORMATS]),
    filename: z.string().min(1),
    mediaType: z.string().min(1),
    bytes: z.instanceof(Uint8Array),
    locale: z.string().min(2),
    warnings: z.array(z.string()),
    original: documentOriginalMarkSchema.optional(),
    mailed: z.literal(false).optional(),
    number: documentNumberSchema.optional(),
  })
  .strict();

/**
 * A refusal is DATA, returned — never thrown, and never a silent partial
 * result. `shipping-carrier`'s `CarrierError` is a class because a carrier's
 * own words have to reach the screen verbatim; here every refusal is one of
 * a few things the engine can act on, so a union of codes is the honest shape.
 */
export const DOCUMENT_ERROR_CODES = [
  /** A glyph the kind's writer cannot draw. `dropped` names them. */
  'LATIN_ONLY',
  /** `render`/`describe` was called with a kind `kinds()` does not list. */
  'UNSUPPORTED_KIND',
  /** A slot the outline marks `required` had no value. */
  'MISSING_SLOT',
  /** The subject did not parse — a wrong type, a malformed body. */
  'INVALID_SUBJECT',
  /** Asked for with `original` only: the document must carry facts the row or the settings do not have. `says` tells which. */
  'HELD',
] as const;
export type DocumentErrorCode = (typeof DOCUMENT_ERROR_CODES)[number];

/** One thing that holds a document back, and where a person puts it right. */
export interface DocumentReason {
  code: string;
  about: 'customer' | 'invoice' | 'settings';
  text: LocalizedText;
  /** Only from `check`: it holds nothing back, and is worth a look before the document is issued (a name the PDF can't print in its own letters). Known to a host from 0.4.33 on. */
  hint?: true;
}

export const documentReasonSchema = z
  .object({ code: z.string().regex(/^[a-z][a-z0-9-]*$/).max(60), about: z.enum(['customer', 'invoice', 'settings']), text: localizedTextSchema, hint: z.literal(true).optional() })
  .strict();

export interface DocumentError {
  code: DocumentErrorCode;
  detail?: string;
  /** `HELD` only: the whole reason in every language, as a person reads it. */
  says?: LocalizedText;
  /** `HELD` only: the same, one by one. */
  reasons?: readonly DocumentReason[];
  /** `LATIN_ONLY` only: the glyphs that could not be drawn. Never empty when set. */
  dropped?: readonly string[];
}

export const documentErrorSchema = z
  .object({
    code: z.enum(DOCUMENT_ERROR_CODES),
    detail: z.string().optional(),
    dropped: z.array(z.string()).optional(),
    says: localizedTextSchema.optional(),
    reasons: z.array(documentReasonSchema).min(1).max(20).optional(),
  })
  .strict()
  .refine((error) => (error.code === 'HELD') === (error.says !== undefined), { message: 'a HELD refusal says why, and no other does', path: ['says'] });

/** Narrows `render`'s union without a `code in x` incantation at every call site. */
export function isDocumentError(
  value: readonly RenderedDocument[] | DocumentError,
): value is DocumentError {
  return !Array.isArray(value);
}

export interface DocumentRenderer {
  /** The add-on's key — how a profile names the provider it wants. */
  readonly key: string;
  kinds(): readonly DocumentKind[];
  describe(kind: string): DocumentOutline;
  render(input: RenderInput): Promise<readonly RenderedDocument[] | DocumentError>;
  /**
   * The kinds that can have an original, and the state of the row it is made
   * in: `issued` and `void` as the shape the row's table is built on says them
   * (`books.document.when` and `.void`), and `credited` for a row of its
   * credit notes (`books.credits`), which is issued once it has its number. A
   * kind that is drawn of both, a credit note over the whole of an invoice
   * and one over a part of it, is listed once for each. A provider without it
   * is never sent `original` or `copy`.
   */
  originals?(): readonly DocumentOriginalKind[];
  /** What would hold the original of this row back, without drawing it; also of a draft. Nothing: an empty list. */
  check?(input: RenderInput): Promise<readonly DocumentReason[]>;
}

export interface DocumentOriginalKind {
  kind: string;
  /** `credited` is known to a host from 0.4.33 on; an earlier one makes no original of such a row. */
  when: 'issued' | 'void' | 'credited';
  /**
   * What makes sense only as a whole, by the names of its parts: slots of the
   * kind (`customerLines`, `customerPostcode`, `customerCity`), and settings
   * of the add-on (`iban`, `bic`). An original that was held back is made
   * once the missing detail is filled in; a part of such a whole is taken
   * only while the parts that were there still say the same to the letter, so
   * that no document names an address that never was. A text that was only
   * taken apart into the parts that were empty, no word more and none fewer,
   * is the same one and handed over as it is today; an account number is the
   * same whatever its groups. A name may be part of several wholes (the
   * customer's name: of their address and of their tax number); it then has to
   * be the same in each, and is never read as a text that was taken apart.
   * One that is part of a single whole says so with a whole of its own.
   */
  together?: { slots?: readonly (readonly string[])[]; settings?: readonly (readonly string[])[] };
  /**
   * Nobody issues a row whose original would be held back: where a person
   * issues it, the host asks `check` first, of the row as that save leaves
   * it, and refuses the save with the reasons. A number without
   * gaps that save would give is not used. A row issued by a payment, a customer or a rule
   * is issued all the same, and held. Known to a host from 0.4.33 on; so is
   * `fill`.
   */
  askFirst?: true;
  /**
   * While an original is held back: the slots whose column may still be
   * filled in on the row itself where it is empty, although the row is locked
   * since it was issued. Only what the document reads of its own row, and
   * only what is empty; once the original is made, nothing.
   */
  fill?: readonly string[];
}
