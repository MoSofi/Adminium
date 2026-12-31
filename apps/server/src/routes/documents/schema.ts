// SPDX-License-Identifier: MIT
/**
 * `/api/v1/documents` wire shapes.
 *
 * ─── `subject` IS NULLABLE IN THE REPLY, AND THAT IS THE REDACTION ─────────
 *
 * A document's subject is a frozen copy of somebody's data — a customer, an
 * address, what they bought and what it cost. Whether a caller may read it
 * depends on grants over the tables the profile MAPPED, which can be more than
 * the one the record page is showing. So the list and get replies carry
 * `redacted: boolean` and a nullable `subject`, and a caller who may not read
 * every mapped table gets the row WITHOUT it.
 *
 * The row itself is still returned. "Three invoices were issued for this order
 * and you may not read them" is useful and true; hiding their existence would
 * make the record page lie about what happened.
 */

import { workspaceIdQuery } from '../../workspaces/list-filter.js';
import { z } from 'zod';

import { STATEMENT_PERIODS } from '../../documents/statement.js';
import { recordChildrenBody, recordDryRunBody } from '../data/schema.js';

export const documentIdParams = z.object({ id: z.string().min(1).max(36) }).strict();
/** Of a document's files, the one a program reads: an e-invoice's XML, always as a download. Left out: the document itself. */
export const documentContentQuery = z.object({ format: z.literal('xml').optional() });

/** A `RecordRef` as a query string: `<connectionId>|<table>|<pkJson>`. */
export const documentsListQuery = z
  .object({
    /** Qualified source name — with `entityId`, "documents for this row". */
    entityTable: z.string().max(200).optional(),
    entityId: z.string().max(200).optional(),
    profileId: z.string().max(36).optional(),
    limit: z.coerce.number().int().min(1).max(500).optional(),
  })
  .strict();

/** One thing that holds an original back, and whose it is to put right. */
export const documentReason = z.object({ code: z.string(), about: z.enum(['customer', 'invoice', 'settings']), text: z.record(z.string(), z.string()) });

export const documentReply = z.object({
  id: z.string(),
  profileId: z.string().nullable(),
  addOnKey: z.string(),
  kind: z.string(),
  connectionId: z.string().nullable(),
  entityTable: z.string().nullable(),
  entityId: z.string().nullable(),
  /** Null when the caller may not read every mapped table — see the header. */
  subject: z.unknown().nullable(),
  number: z.string().nullable(),
  locale: z.string(),
  format: z.string(),
  status: z.string(),
  error: z.string().nullable(),
  delivery: z.string().nullable(),
  renderedAt: z.number().nullable(),
  voidedAt: z.number().nullable(),
  voidReason: z.string().nullable(),
  createdAt: z.number(),
  /** True when this read withheld `subject`, `entity` and `claim`. */
  redacted: z.boolean(),
  /** Whether bytes exist to download. */
  hasContent: z.boolean(),
  /** Whether its content can be asked for as XML too (`?format=xml`): the data of an e-invoice, for a program. */
  hasXml: z.boolean(),
  /** When its keeping time ended, and its files and what it printed were deleted; null otherwise. */
  clearedAt: z.number().nullable(),
  /** It has amounts without a currency (or was not made for want of one), and its connection still has none. */
  noCurrency: z.boolean(),
  /**
   * A later draw of the same row stands in its place: the row was drawn
   * again under the same number (an edit, another language). Said only by
   * the register's list; a single document's own reply says false.
   */
  replaced: z.boolean(),
  /** The one original of its row: the same file for ever, and what kind of file. */
  original: z.object({ format: z.string(), profile: z.string().nullable(), madeAt: z.number() }).nullable(),
  /** Drawn beside an original, as the row stood then. */
  copy: z.boolean(),
  /** Why its add-on made no original yet, in every language, and the empty columns of its record that may be filled in for it although the record is locked; null otherwise. */
  held: z.object({ says: z.record(z.string(), z.string()), reasons: z.array(documentReason), open: z.array(z.string()) }).nullable(),
  /** Drawn for a row whose original should be here and is not (an older backup was put back): what its add-on says, in every language. */
  originalMissing: z.record(z.string(), z.string()).nullable(),
});

export const documentsListReply = z.object({ documents: z.array(documentReply) });

/**
 * What Studio's profile editor reads.
 *
 * The outline comes from the PROVIDER's own `describe(kind)` — labels in all
 * eight locales, which is why the engine needs no bundle from an add-on.
 */
export const documentKindsReply = z.object({
  kinds: z.array(
    z.object({
      addOnKey: z.string(),
      kind: z.string(),
      label: z.record(z.string(), z.string()),
      formats: z.array(z.string()),
      paper: z.array(z.string()),
      coverage: z.string(),
      outline: z.object({ slots: z.array(z.unknown()) }),
    }),
  ),
});

/** What the record page and `PageCrud` read to show or hide Documents. */
export const documentProvidersReply = z.object({
  installed: z.boolean(),
  addOnKeys: z.array(z.string()),
});

export const documentRenderBody = z
  .object({
    profileId: z.string().min(1).max(36),
    /** The source row's primary key. */
    pk: z.record(z.string(), z.unknown()),
    locale: z.string().max(16).optional(),
    /** A statement's period: everything, this year, or the last twelve months — never a date. */
    period: z.enum(STATEMENT_PERIODS).optional(),
  })
  .strict();

// --- an app's own screen asks for a document --------------------------------

export const appDocumentParams = z.object({ key: z.string().min(1).max(80) }).strict();

/**
 * `POST /apps/:key/documents/render`: a kind of document for one of the app's
 * rows, named the way the app names it — its table ref and the row's key.
 */
export const appDocumentRenderBody = z
  .object({
    kind: z.string().regex(/^[a-z][a-z0-9-]*$/).max(40),
    /** The app's own name for the table (`invoices`), not the real one. */
    ref: z.string().regex(/^[a-z][a-z0-9_]*$/).max(64),
    /** The row's primary key, by column. */
    pk: z.record(z.string().max(128), z.union([z.string().max(200), z.number()])),
    period: z.enum(STATEMENT_PERIODS).optional(),
    locale: z.string().max(35).optional(),
    /**
     * Values for slots the document's profile does not map (a label sheet's
     * `count`), by slot id. Typed by the add-on's outline; a mapped slot, a
     * list, or a slot the outline does not have is refused.
     */
    values: z
      .record(z.string().regex(/^[A-Za-z][A-Za-z0-9_]*$/).max(64), z.union([z.string().max(2000), z.number().finite(), z.boolean()]))
      .refine((values) => Object.keys(values).length <= 32, 'at most 32 values')
      .optional(),
    /** The document as the row stands today, where the row has an original: drawn beside it, as a copy. */
    copy: z.boolean().optional(),
  })
  .strict();

/**
 * What would hold a row's original back, and what is only worth a look: asked
 * before the row is issued, nothing is drawn. The row is a stored one (`pk`),
 * or one that is not saved (`values`, with the rows below it, as a create
 * takes them).
 */
export const appDocumentCheckBody = appDocumentRenderBody
  .pick({ kind: true, ref: true })
  .extend({ pk: appDocumentRenderBody.shape.pk.optional(), values: recordDryRunBody.shape.values.optional(), children: recordChildrenBody })
  .strict()
  .refine((body) => (body.pk === undefined) !== (body.values === undefined), 'name a stored row (pk), or give the values of one that is not saved')
  .refine((body) => body.children === undefined || body.values !== undefined, { message: 'only a row that is not saved is sent with its rows', path: ['children'] });
export const appDocumentCheckReply = z.object({ reasons: z.array(documentReason), hints: z.array(documentReason) });

export const appDocumentRenderReply = z.object({
  id: z.string(),
  /** Where the bytes are, for the person who asked (the register's own content route). */
  contentUrl: z.string(),
  /** The HTML copy, sandboxed for printing. */
  printUrl: z.string(),
  /** True when an unchanged row answered with the document already drawn. */
  reused: z.boolean(),
  document: documentReply,
});

export const documentRenderReply = z.object({ jobId: z.string() });

export const documentVoidBody = z
  .object({ reason: z.string().min(1).max(40).default('operator') })
  .strict();

export const documentSendReply = z.object({ delivery: z.string() });

// --- profiles ---------------------------------------------------------------

export const documentProfileReply = z.object({
  id: z.string(),
  addOnKey: z.string(),
  kind: z.string(),
  name: z.string(),
  connectionId: z.string(),
  table: z.string(),
  mapping: z.record(z.string(), z.unknown()),
  options: z.record(z.string(), z.unknown()),
  trigger: z.unknown().nullable(),
  deliver: z.record(z.string(), z.unknown()),
  enabled: z.boolean(),
  /** What it draws has amounts, and nothing says in which currency: not the connection, the mapping, or what is paid. */
  noCurrency: z.boolean(),
  createdAt: z.number(),
  updatedAt: z.number(),
});

export const documentProfilesListQuery = z
  .object({ connectionId: z.string().max(36).optional(), addOnKey: z.string().max(80).optional(), workspaceId: workspaceIdQuery })
  .strict();

export const documentProfilesListReply = z.object({
  profiles: z.array(documentProfileReply),
});

export const documentProfileCreateBody = z
  .object({
    addOnKey: z.string().min(1).max(80),
    kind: z.string().min(1).max(40),
    name: z.string().min(1).max(120),
    connectionId: z.string().min(1).max(36),
    table: z.string().min(1).max(200),
    mapping: z.record(z.string(), z.unknown()),
    options: z.record(z.string(), z.unknown()).optional(),
    trigger: z
      .object({
        event: z.enum(['record.created', 'record.updated', 'record.deleted']),
        // "Only when this column changes" — and, with a value, "…to this": see `trigger-sync.ts`.
        when: z
          .object({ column: z.string().min(1).max(128), op: z.string().max(20), value: z.unknown().optional() })
          .nullable()
          .optional(),
      })
      .nullable()
      .optional(),
    deliver: z.record(z.string(), z.unknown()).optional(),
    enabled: z.boolean().optional(),
  })
  .strict();

export const documentProfilePatchBody = documentProfileCreateBody
  .partial()
  .omit({ addOnKey: true, kind: true, connectionId: true, table: true })
  .strict();
