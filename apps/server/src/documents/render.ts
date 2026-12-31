// SPDX-License-Identifier: MIT
/**
 * THE RENDER PIPELINE.
 *
 * One function, called from two places, and that is the whole shape of the
 * file:
 *
 *   · `jobs/document-render.ts` — the queued path. A manual
 *     `POST /documents/render`, a public request-shaped intent, a retry.
 *   · `automations/actions/document-render.ts` — the triggered path, running
 *     inside an automation's own run job (D55: a profile's trigger IS an
 *     automation, so the render is a step in that run rather than a second
 *     job behind it).
 *
 * Two entry points and ONE implementation, for the reason the add-on's own
 * `renderSync` exists: "the same profile produces the same document however it
 * was asked for" is a fact when there is one code path and a hope when there
 * are two.
 *
 * ─── THE ORDER OF OPERATIONS IS THE DESIGN ─────────────────────────────────
 *
 *   1. Load the profile. Disabled or gone → SKIP with a reason, never a
 *      failure: an operator who turned a profile off has not caused an error.
 *      Nor has one whose app has its add-on switched off: an app's document
 *      is drawn only while its feature is on, whichever door asks.
 *   2. Find the provider BY THE PROFILE'S ADD-ON KEY. Not `resolveProvider`,
 *      which picks the lowest key and would render an invoice through a
 * barcode add-on (trap 11).
 *   3. Read the source row and its children with the REQUESTER'S grants —
 *      never with ambient authority, because a triggered render runs
 *      as whoever wrote the row.
 *   4. Build the subject and freeze it into a register row. The row exists
 *      BEFORE the bytes, with status `failed`, so a crash between here and
 *      the end leaves a record of an attempt rather than silence.
 *   5. Render. A refusal from the provider is DATA — it lands on the row.
 *   6. Claim the number, then store the bytes.
 *
 * ─── THE NUMBER IS PRINTED, AND A FAILED DRAW STILL BURNS NONE ─────────────
 *
 * A document has to show its own number, so the number must exist before
 * the provider draws. But a render that fails must not burn one either. So
 * the draw uses the number the register WOULD hand out next (a peek), and the
 * claim comes after a successful draw: when the claim returns that same
 * number — the ordinary case — the bytes are already right; when another
 * render took it in between, the document is drawn once more with the number
 * actually claimed. A failure before the claim costs nothing; only a failure
 * of that second draw leaves a gap, which the register allows.
 *
 * A row that carries its OWN number (an invoice numbered when it was made)
 * prints that, and the register's counter is never touched: two numbers for
 * one invoice is the one thing a numbered document may not have.
 *
 * ─── AN UNCHANGED ROW IS DRAWN ONCE ────────────────────────────────────────
 *
 * Every render records a reuse key — the profile, the row, and a hash of
 * everything the document was drawn from. A caller that asks for reuse (the
 * public surface, where a client presses "download" as often as they like)
 * gets the stored document back while that key still matches, instead of a
 * new file and a new register row per click.
 *
 * ─── A REQUEST'S OWN VALUES ARE THE REQUEST'S ─────────────────────────────
 *
 * The app's own screen may send values for the few slots the app lists
 * (`requestValues`: a label sheet's count), and for nothing else. A document
 * drawn with them is that request's: the register row names the slots they
 * filled, its key says so, it is never emailed on its own (a person settles
 * it, as a stranger's is), and a later draw of the same row never takes
 * anything from it — so no request can make a day, or anything else, stick.
 *
 * ─── AN ISSUED ROW MAY HAVE ONE ORIGINAL ───────────────────────────────────
 *
 * Asked before anything else is drawn (`originals.ts`): the row has one, and
 * it is handed out, whoever asks and in whatever language; or the row is
 * owed one since it was issued, and its add-on is asked for THE original —
 * drawn from what was kept then, in the customer's language. Any other row,
 * issued or not, has none and never gets one afterwards. The files
 * are stored first and one statement makes the row the original, so a stop
 * in between leaves none, and of two at once one stands and the other is
 * taken back. Everything else is drawn as it always was.
 */

import { createHash } from 'node:crypto';

import { currencyScale } from '@adminium/manifest';

import { DOCUMENT_LOCALE_IDS } from '@adminium/add-on-contracts';
import {
  ASKED_KEY_MARK,
  CUSTOMER_KEY_PURPOSE,
  HOLDERS_KEPT,
  auditRepo,
  documentSequencesRepo,
  documentsRepo,
  WITHHELD_FOR,
  documentProfilesRepo,
  filesRepo,
  newId,
  originalDuesRepo,
  originalNumbersRepo,
  type DocumentProfile,
  type DocumentHolders,
  type DocumentRow,
  type MetaDb,
  type NumberHold,
  type OriginalDue,
  type RecordRef,
} from '@adminium/meta';

import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import { packageScope, packageWords } from '../i18n/label-for.js';

import type { RecordFilter } from '../crud/filters.js';
import type { FileStore } from '../files/store.js';
import { providerByKey, providersFor, type AddOnRuntimeState } from '../add-ons/runtime.js';
import type { EmailLogger } from '../email/send.js';
import { AppError } from '../errors.js';
import { withholdRulesOf, type TableWithholds, type WithholdReader } from '../public-api/withhold.js';
import { withholdsOn } from '../public-api/withholds-on.js';
import { owedPaper, stillNames, type DocumentHoldersAsk, type Holding, type Paper } from './holders.js';
import { ownedDocumentOff } from './app-documents.js';
import { drawnWith, NO_CURRENCY, refusedWithout } from './currency.js';
import { filesOf, notMailedOf, withinSize, XML_MIME, type DocumentFileFormat } from './files.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import type { SnapshotView } from '../crud/identifiers.js';
import { moneyCodeOf } from './money-code.js';
import { emailDocument, type DocumentDelivery } from './deliver.js';
import { completed, completedLetterhead, completedSource, empty, freeze, keptAs, unfreeze, type Frozen, type Together } from './frozen.js';
import {
  DOCUMENT_RENDER_CONTRACT,
  DOCUMENT_RENDER_VERSION,
  renderingProviderOf,
  type IssuedState,
  type RenderingProvider,
} from './provider.js';
import { dayOn, type StatementPeriod, type StatementRead } from './statement.js';
import { wasAway } from './store-away.js';
import { picturesFor, recordedPictures, type MadePicture } from './picture.js';
import { buildSubject, coerceSlot, mappedTables, neverDrawn, type BuiltSubject, type ProfileMapping, type SubjectSlot } from './subject.js';
import { sameValue } from '../crud/write-values.js';
import type { NotificationPublisher } from '../notifications/notify.js';
import { documentFirst, hintsOf, issuedElsewhere, markOf, missingOf, numberedTogether, numberTaken, originalKeyOf, originalSeriesOf, printedNumberOf, reasonsOf, saidOf, sameRow, tableSince, tellElsewhere, tellMissing, tellNotMade, type CreditedDocument, type HeldReason, type IssuedAs, type SaidInEach } from './originals.js';

/**
 * What a public reader may read of one table: a filter, nothing (the table
 * whole), or a narrowing already built — rows visible only with a parent,
 * which no single-table filter can say.
 */
export type ReadFilter = RecordFilter | null | ((query: unknown) => unknown);

export { DOCUMENT_RENDER_CONTRACT, DOCUMENT_RENDER_VERSION };

/** A rendered document as the contract returns it. */
interface RenderedDocument {
  /** `xml` beside an original only, and only where it was asked for. */
  format: DocumentFileFormat;
  filename: string;
  mediaType: string;
  bytes: Uint8Array;
  locale: string;
  warnings: readonly string[];
  /** The add-on's word that this is the row's original (`originals.ts`). */
  original?: unknown;
  /** The number it prints, where that is not the one it was handed (`originals.ts`). */
  number?: unknown;
  /** `false`: a mail that carries the document leaves this file out (`files.ts`). */
  mailed?: unknown;
}


/** Which install of an add-on a document is drawn by: named on its profile, else the one on its database. */
export interface DocumentInstall {
  installId: string | null;
  connectionId: string | null;
  /** The app the document is of: its own name for the business heads a document whose add-on was told none. */
  ownerApp?: string | null | undefined;
  /** The save it is asked within: everything is read through its connection. */
  db?: Kysely<SourceDatabase> | undefined;
}

export interface RenderDeps {
  meta: MetaDb;
  /** Whether an address is a found person's who has not been told yet: a drawn document is not e-mailed to them first. */
  untold?: ((address: string) => Promise<boolean>) | undefined;
  storage: FileStore;
  runtime: () => AddOnRuntimeState | null;
  /** Read the source row and its children with the requester's own grants. */
  readSource: (input: {
    profile: DocumentProfile;
    pk: Readonly<Record<string, unknown>>;
    tables: readonly string[];
    /** A statement's period; the others ignore it. */
    period?: StatementPeriod | undefined;
    /** The language the document is drawn in: what an add-on kept in several (the name of a reduction) is read in this one. */
    locale?: string | undefined;
    /** The render's own clock, so a statement's "today" is the render's. */
    at: number;
    /**
     * What a public caller may read of the tables the document reads beside
     * its own row, by table id: a filter narrows those rows, null reads them
     * whole. Absent: a staff or triggered render, read with its own grants.
     */
    readFilters?: ReadonlyMap<string, ReadFilter> | undefined;
    /** Columns kept for a row's holder, emptied for whoever the document is drawn for (see `RenderRequest.withhold`). */
    withhold?: DocumentWithhold | undefined;
    /**
     * The staff member the document is drawn for, when one asked for it: the
     * row and the tables beside it are theirs to read only as far as their
     * roles reach rows (`documents/row-reach.ts`). Absent: a rule's render, an
     * outbox's, a public door's — read with their own rules.
     */
    reader?: string | undefined;
    /** The save the row was written in, while that is still open: read through it, as it stands there. */
    db?: Kysely<SourceDatabase> | undefined;
  }) => Promise<SourceRead | null>;
  /**
   * One install's own non-secret settings: the add-on installed on the
   * document's database (each business keeps its own), else a server-wide one.
   */
  settingsFor: (addOnKey: string, where: DocumentInstall) => Promise<Record<string, unknown>>;
  /**
   * The record's live pay link, for a slot whose default is `pay-link`; null
   * when it cannot be paid online now. With the moment it stops opening, a
   * `date` slot of that default prints the day.
   */
  payLinkFor?: ((entity: RecordRef) => Promise<string | { url: string; expiresAt: number } | null>) | undefined;
  /**
   * The deployment's business identity, for a profile that maps none.
   *
   * Takes the add-on key so the ADD-ON'S own letterhead settings win over the
   * workspace's name — they are the ones somebody typed for documents.
   */
  business: (addOnKey?: string, where?: DocumentInstall) => Promise<{
    name: string;
    lines: readonly string[];
    logoDataUrl?: string;
    taxNumber?: string;
    paymentInstructions?: string;
    footer?: string;
  }>;
  /** Whom a row's documents are drawn for (`holders.ts`). Absent: nothing is kept of it, and a customer is shown one only as the log proves it theirs. */
  holders?: DocumentHoldersAsk | undefined;
  now?: () => number;
  /** What a row was issued as, where its table keeps books: what its original hangs on. Absent or null: it has none. */
  issuedAs?: ((input: { profile: DocumentProfile; row: Readonly<Record<string, unknown>>; tables: readonly string[]; db?: Kysely<SourceDatabase> | undefined }) => Promise<IssuedAs | null>) | undefined;
  /** Whether a row is one of the app's sample rows: such a row was never issued to anybody. */
  isSample?: ((connectionId: string, table: string, pk: Readonly<Record<string, unknown>>) => Promise<boolean>) | undefined;
  /** Where a notice to the owners is announced. */
  hub?: NotificationPublisher | undefined;
  /**
   * The connection's own currency and timezone, for a render that does NOT
   * read a source row. The mapped path gets both from `readSource`, which has
   * the connection open anyway; an intent has no row to read.
   */
  connectionFacts?: (
    connectionId: string | null,
  ) => Promise<{ currency: string | null; timezone: string }>;
  /**
   * Where step 8's delivery reports itself.
   *
   * Optional because the outcome is written to the register row either way —
   * the log is for an operator watching a queue, and its absence costs
   * diagnostics rather than a fact.
   */
  logger?: EmailLogger | undefined;
}

export interface SourceRead {
  row: Readonly<Record<string, unknown>>;
  collections: Readonly<Record<string, readonly Readonly<Record<string, unknown>>[]>>;
  lookups: Readonly<Record<string, unknown>>;
  /** The prefix each mapped code column keeps its codes with, keyed as `lookups` is (`subject.ts`). */
  codePrefixes?: Readonly<Record<string, string>> | undefined;
  entity: RecordRef;
  /** The record's own currency, else the connection's; null where neither has one (`currency.ts`). And the connection's timezone. */
  currency: string | null;
  timezone: string;
  /**
   * Present when the profile numbers documents by the row's own number: the
   * number (null while the row has none yet). Absent: the register counts.
   */
  ownNumber?: string | null | undefined;
  /** A statement's period, read by its own function. */
  statement?: StatementRead | undefined;
}

/** The source could not be read as the document needs it (too many lines, say). */
export class DocumentReadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DocumentReadError';
  }
}

/** Columns a `withhold` keeps for a row's holder, and who the document is drawn for (null: nobody's, every held row's columns emptied). */
export interface DocumentWithhold {
  rules: TableWithholds;
  reader: WithholdReader | null;
  /** The key a person reader reads through: a rule's `when` declared on another key is not theirs to meet (none: every one applies). */
  readerKey?: string | undefined;
}

/**
 * Who a document was drawn for, when the tables it reads carry a `withhold`:
 * `''` for nobody, else the reader's table and key. Null when nothing it reads
 * is withheld from anybody (the document is anyone's who reaches its row).
 */
export function withheldReaderMark(withhold: DocumentWithhold | undefined, tables: readonly string[]): string | null {
  if (withhold === undefined || !tables.some((table) => withholdRulesOf(withhold.rules, table).length > 0)) return null;
  const reader = withhold.reader;
  const person = reader === null || reader.value === null || reader.value === undefined ? '' : `${reader.table}\u0000${String(reader.value)}`;
  // Drawn through a key other than the people's own (a row's own link): that key's too, so it is shown on that key alone.
  const key = withhold.readerKey;
  return key === undefined || key === CUSTOMER_KEY_PURPOSE ? person : `${person}\u0001${key}`;
}

/**
 * Whether a document drawn for nobody (`''`) may be shown on a key: not on a
 * row's own link that withholds, while a condition holds, a column of what it
 * draws (a pending friend's ticket) — a document drawn for nobody does not
 * meet that link's rule.
 */
export function nobodysDocumentShownOn(rules: TableWithholds, tables: readonly string[], key: string): boolean {
  return !tables.some((table) => withholdRulesOf(rules, table).some((rule) => rule.ownLink === true && rule.key === key && rule.when !== undefined));
}

export interface RenderRequest {
  profileId: string;
  pk: Readonly<Record<string, unknown>>;
  /** Who asked. A triggered render carries the actor that wrote the row. */
  requestedBy?: string | null;
  actorKind?: string;
  jobId?: string | null;
  /** Overrides the profile's own locale option. */
  locale?: string;
  /** Answer with the stored document while the row is unchanged. */
  reuse?: boolean;
  /** A statement's period (`all` when absent). */
  period?: StatementPeriod | undefined;
  /** What a public caller may read beside the row (see `RenderDeps.readSource`). */
  readFilters?: ReadonlyMap<string, ReadFilter> | undefined;
  /**
   * Whoever the document is drawn for, when that is not the desk: a signed-in
   * guest, the person an email goes to. Every row the document reads — its
   * own, its lines, a linked row — has the columns a `withhold` keeps for its
   * holder emptied unless the holder is this reader (a ticket the buyer sent
   * on shows the buyer no new code). A document drawn so is the reader's: it
   * is reused only for the same reader, and the register says whose it is.
   */
  withhold?: DocumentWithhold | undefined;
  /**
   * Values from whoever asked, for the slots the profile lets a request fill
   * (`options.requestValues`, from the app's manifest) — a label sheet's
   * count, from the screen that prints it — typed by the outline. Anything
   * else is refused (400, naming the slot) before anything is written: a slot
   * not listed, one the outline does not have, a mapped one, one the
   * profile's own typed values fill, one the add-on fills itself (a
   * `default`), one that is not a number or a text, or a value its type
   * cannot hold.
   */
  values?: Readonly<Record<string, string | number | boolean>> | undefined;
  /**
   * The paper whoever asked wants this one drawn on (a card on A6, the same
   * card as a till strip): first in the chain — before the profile's own
   * option and the kind's first — and only one the kind lists; any other is
   * refused by name (`paper`) before anything is written. Part of what makes
   * a document reusable: the same row on another paper is another document.
   */
  paper?: string | undefined;
  /**
   * The print of a row by whoever made it a moment ago, on the token that
   * save handed them (a cashier prints the card they just sold): drawn
   * whatever rows their role reaches. Set by the print-once door alone.
   */
  byMaker?: true | undefined;
  /** The document as it stands today, though the row has an original: drawn as a copy. Without an original it asks for nothing. */
  copy?: boolean | undefined;
  /**
   * Whether an original is the asker's (`holders.ts`). Somebody the row went
   * to after it was issued is drawn nothing, not a copy either: it would be a
   * second document under one number, for somebody else than the first.
   * Answered `not-theirs`. Absent: whoever asks may see any.
   */
  isTheirs?: ((original: Paper) => Promise<boolean>) | undefined;
  /** Asked on a row's own link. The office is told when that opens no original: its reader may have no other way to it. */
  byLink?: true | undefined;
  /** Set by `renderEphemeral` alone: draw it and keep nothing. `renderDocument` never honours it from a caller. */
  ephemeral?: boolean | undefined;
}

/** A value a render request carries for a slot, refused: the slot is named. */
export class DocumentValueError extends AppError {
  override readonly name = 'DocumentValueError';

  constructor(slot: string, message: string) {
    super(400, 'DOCUMENT_VALUE_REFUSED', message, { slot });
  }
}

/** The slots a document cannot be made without, by name; the currency by its own reason, where nobody set one. */
const missingSlots = (what: string, slots: readonly SubjectSlot[], missing: readonly string[], currency: string | null): string =>
  currency === null && slots.some((slot) => slot.type === 'currency' && missing.includes(slot.id)) ? NO_CURRENCY : `${what}: ${missing.join(', ')}`;

/**
 * A request's values, each typed as its slot's type — or the first one that
 * may not be sent, or cannot be typed. Typed here, before the reuse key is
 * made, so `"12"` and `12` are the same sheet.
 *
 * FAIL-SAFE: a slot is accepted only when the profile lists it, and then only
 * while the outline still says what made it safe to list — no default, a
 * number or a text — since an add-on update may have changed the outline
 * since the app was installed. A profile nobody listed any slot on (every
 * operator's own) takes no value from a request at all.
 */
function typedValues(
  values: Readonly<Record<string, string | number | boolean>>,
  slots: readonly SubjectSlot[],
  profile: { kind: string; mapping: ProfileMapping; requestValues: readonly string[]; literals: Readonly<Record<string, unknown>> },
  currency: string | null,
  timezone: string,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [id, value] of Object.entries(values)) {
    const slot = slots.find((candidate) => candidate.id === id);
    if (slot === undefined) throw new DocumentValueError(id, `A ${profile.kind} has no slot "${id}".`);
    if (profile.mapping[id] !== undefined) {
      throw new DocumentValueError(id, `"${id}" is read from the row, so a value sent for it would print something the row does not say.`);
    }
    if (!profile.requestValues.includes(id)) {
      throw new DocumentValueError(id, `"${id}" is not a value this ${profile.kind} takes from whoever asks for it.`);
    }
    if (profile.literals[id] !== undefined && profile.literals[id] !== null && profile.literals[id] !== '') {
      throw new DocumentValueError(id, `"${id}" is typed into the document's profile, and a request does not change it.`);
    }
    if (slot.default !== undefined) {
      throw new DocumentValueError(id, `"${id}" is filled by the add-on itself (${slot.default}), so a request may not fill it.`);
    }
    if (slot.type !== 'number' && slot.type !== 'text') {
      throw new DocumentValueError(id, `"${id}" holds ${slot.type}, and a request may fill only a number or a text.`);
    }
    const typed = coerceSlot(slot.type, value, currencyScale(currency), timezone);
    if (typed === null || typed === '') throw new DocumentValueError(id, `"${id}" cannot hold ${JSON.stringify(value)}.`);
    out[id] = typed;
  }
  return out;
}

export type RenderOutcome =
  | { status: 'rendered'; document: DocumentRow; reused?: boolean }
  | { status: 'skipped'; reason: string }
  /** `waiting`: its original is on its way — nothing is wrong with it, and it is made without anybody doing anything. */
  | { status: 'failed'; document: DocumentRow | null; error: string; held?: Held; waiting?: true };

/** Why the add-on makes no original of a row yet, in every language. */
export interface Held {
  says: SaidInEach;
  reasons: HeldReason[];
  /** The columns of the row that may be filled in although it is locked. */
  open?: string[];
}

/** A document drawn and kept nowhere: the bytes, for whoever asked, this once — or why there are none. */
export type EphemeralOutcome = { status: 'drawn'; rendered: RenderedDocument[]; paper: string } | { status: 'skipped'; reason: string } | { status: 'failed'; error: string };

const MIME = { html: 'text/html; charset=utf-8', pdf: 'application/pdf', xml: XML_MIME } as const;

/**
 * The language a document is drawn in: one of the languages documents are
 * written in, never whatever a caller typed.
 *
 * The asked-for language is made canonical (`EN-gb` → `en-GB`) and matched to
 * a document language — exactly, else by its language alone (`de` → `de-DE`,
 * `en-GB` → `en-US`; Chinese by its script or region). Anything else — an
 * unknown or malformed tag — falls back to the profile's own language, then
 * US English. Bounded on purpose: each language is a different file, and a
 * caller free to name any tag could ask for a new one on every request.
 */
export function documentLocale(requested: string | undefined, fallback: string | undefined): string {
  for (const candidate of [requested, fallback]) {
    if (candidate === undefined || candidate === '' || candidate === 'viewer') continue;
    let canonical: string | undefined;
    try {
      canonical = Intl.getCanonicalLocales(candidate)[0];
    } catch {
      continue;
    }
    if (canonical === undefined) continue;
    const exact = DOCUMENT_LOCALE_IDS.find((id) => id === canonical);
    if (exact !== undefined) return exact;
    const language = canonical.split('-')[0]!.toLowerCase();
    if (language === 'zh') return /-(Hant|TW|HK|MO)\b/.test(canonical) ? 'zh-TW' : 'zh-CN';
    const same = DOCUMENT_LOCALE_IDS.find((id) => id.split('-')[0] === language);
    if (same !== undefined) return same;
  }
  return 'en-US';
}

/** JSON with sorted keys and dates as ISO text, so one row hashes one way on every driver. */
function canonical(value: unknown): string {
  if (value === undefined) return 'null';
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (typeof value === 'bigint') return JSON.stringify(value.toString());
  if (value instanceof Uint8Array) return JSON.stringify(Buffer.from(value).toString('base64'));
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonical(record[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

/**
 * What makes a render reusable: the profile as it is now (an edited mapping
 * is a different document), the row and everything read around it, and the
 * letterhead and settings it would be drawn with. The profile id leads, so a
 * key is never shared between two profiles however their data compares.
 */
export function reuseKeyOf(profile: DocumentProfile, parts: Record<string, unknown>): string {
  const hash = createHash('sha256')
    .update(canonical({ profile: profile.id, edited: profile.updatedAt, ...parts }))
    .digest('hex');
  // A request's values mark the key, which is how the register leaves such a
  // document out of what a later draw of the row reads (`drawnFor`).
  return parts['values'] === undefined ? `${profile.id}:${hash}` : `${profile.id}${ASKED_KEY_MARK}${hash}`;
}


/**
 * The rendered formats, written to storage and to the files table.
 *
 * Shared by the mapped path and the intent path so that "a document's bytes are
 * a `kind: 'document'` library file with the source row's entity on it" is one
 * statement. The `kind` matters beyond bookkeeping: the unattached-upload sweep
 * is scoped to `kind = 'upload'`, so a document's file is not swept away for
 * never having been attached to anything.
 */
/**
 * The words people changed for the rendering add-on in the document's
 * language, as a provider reads them (`RenderInput.words`): none when nobody
 * changed any, so an unchanged render is the same call as before.
 */
async function wordsFor(meta: MetaDb, addOnKey: string, locale: string): Promise<{ words?: Record<string, string> }> {
  const words = await packageWords(meta, packageScope('add-on', addOnKey), '', locale, ['shared', 'customer'], 'public');
  return Object.keys(words).length === 0 ? {} : { words };
}

async function storeRendered(
  deps: RenderDeps,
  produced: readonly RenderedDocument[],
  entity: RecordRef | null,
  uploadedBy: string | null,
  at: number,
  data: readonly string[] = [],
): Promise<Partial<Record<DocumentFileFormat, string>>> {
  const files = filesRepo(deps.meta);
  const stored: Partial<Record<DocumentFileFormat, string>> = {};
  for (const rendered of produced) {
    // What nobody asked for has no place in the register: kept, it would be a file nobody finds.
    if (rendered.format === 'xml' && !data.includes('xml')) continue;
    const fileId = newId('file');
    const mime = rendered.format === 'xml' ? MIME.xml : rendered.mediaType || MIME[rendered.format];
    const written = await deps.storage.write({
      id: fileId,
      kind: 'document',
      filename: rendered.filename,
      mime,
      bytes: Buffer.from(rendered.bytes),
    });
    await files.create(
      {
        id: fileId,
        filename: rendered.filename,
        mime,
        sizeBytes: written.sizeBytes,
        sha256: written.sha256,
        kind: 'document',
        uploadedBy,
        storageKey: written.storageKey,
        destinationId: written.destinationId,
        storage: written.storage,
        ...(entity === null ? {} : { entity }),
      },
      at,
    );
    stored[rendered.format] = fileId;
  }
  return stored;
}

/** Files of a draw that came to nothing: bytes first, then the row. What cannot go now is found by the look for files left behind. */
async function dropFiles(deps: RenderDeps, ids: readonly string[]): Promise<void> {
  const files = filesRepo(deps.meta);
  for (const id of ids) {
    const file = await files.findById(id);
    if (file === null) continue;
    try {
      await deps.storage.remove(file);
      await files.purge(file.id);
    } catch (error) {
      deps.logger?.warn({ err: error, fileId: id }, 'the file of a second draw could not be deleted');
    }
  }
}

export async function renderDocument(deps: RenderDeps, request: RenderRequest): Promise<RenderOutcome> {
  const outcome = await renderCore(deps, { ...request, ephemeral: false });
  if (outcome.status === 'drawn' || outcome.status === 'checked') throw new Error('a stored render answered bytes');
  return outcome;
}

/**
 * DRAW IT AND KEEP NOTHING: no register row, no number taken, no stored
 * bytes. The one way a document that prints a money code is drawn. Whoever
 * calls has already decided the asker may have it.
 */
export async function renderEphemeral(deps: RenderDeps, request: RenderRequest): Promise<EphemeralOutcome> {
  const outcome = await renderCore(deps, { ...request, ephemeral: true, reuse: false });
  if (outcome.status === 'rendered' || outcome.status === 'checked') throw new Error('a draw that keeps nothing answered a stored document');
  return outcome.status === 'failed' ? { status: 'failed', error: outcome.error } : outcome;
}

async function renderCore(
  deps: RenderDeps,
  request: RenderRequest & { check?: true; owedOnly?: true },
): Promise<RenderOutcome | Extract<EphemeralOutcome, { status: 'drawn' }> | Checked> {
  const now = deps.now ?? Date.now;
  const at = now();
  const profiles = documentProfilesRepo(deps.meta);
  const documents = documentsRepo(deps.meta);
  // A look for what is owed comes again and again: that nothing could draw it is written down once, on what is owed.
  const audit = request.owedOnly === true ? { append: async () => undefined } : auditRepo(deps.meta);

  // 1 — the profile.
  const profile = await profiles.findById(request.profileId);
  if (profile === null) return { status: 'skipped', reason: 'profile-gone' };
  if (!profile.enabled) return { status: 'skipped', reason: 'profile-disabled' };
  /*
   * An app's document, with the app's add-on (or its feature's) switched off
   * or detached: off, on every door — not only the app's own screen, which
   * asks before it gets here, but the generic route, a queued job and an
   * automation step, which name the profile by id.
   */
  const off = await ownedDocumentOff(deps.meta, profile, deps.runtime);
  if (off !== null) {
    await audit.append(
      {
        actorKind: request.actorKind === 'user' ? 'user' : 'system',
        actorId: request.requestedBy ?? null,
        actorLabel: request.requestedBy ?? 'system',
        category: 'data',
        action: 'document.skipped',
        connectionId: profile.connectionId,
        changes: { after: { profileId: profile.id, addOnKey: profile.addOnKey, reason: 'feature-off' } },
      },
      at,
    );
    return { status: 'skipped', reason: 'feature-off' };
  }

  // 2 — the provider the PROFILE names.
  const runtime = deps.runtime();
  const entry =
    runtime === null
      ? null
      : providerByKey(
          runtime,
          DOCUMENT_RENDER_CONTRACT,
          DOCUMENT_RENDER_VERSION,
          profile.addOnKey,
        );
  const provider = entry === null ? null : renderingProviderOf(entry.module);
  if (provider === null) {
    /*
     * The add-on is uninstalled, disabled, or failed to load. SKIP, not fail:
     * A profile is disabled in the same transaction as an uninstall, so
     * reaching here means a job was already in flight when that happened —
     * an ordinary race, not a fault anybody can act on.
     */
    await audit.append(
      {
        actorKind: request.actorKind === 'user' ? 'user' : 'system',
        actorId: request.requestedBy ?? null,
        actorLabel: request.requestedBy ?? 'system',
        category: 'data',
        action: 'document.skipped',
        connectionId: profile.connectionId,
        changes: {
          after: { profileId: profile.id, addOnKey: profile.addOnKey, reason: 'provider-missing' },
        },
      },
      at,
    );
    return { status: 'skipped', reason: 'provider-missing' };
  }

  // 3 — the source row, with the requester's grants.
  const options = profile.options as { locale?: string };
  const tables = mappedTables(profile.mapping as ProfileMapping, profile.table);
  /*
   * A document the profile emails out goes to an address a slot holds, which
   * names no person the document knows: drawn for nobody, so a row that
   * changed hands (a ticket sent on) is printed without what its holder alone
   * reads. Drawn for a reader, it is that reader's.
   */
  const mailsOut = mailsItself(profile);
  const drawnFor = request.withhold ?? (mailsOut ? { rules: await withholdsOn(deps.meta, profile.connectionId), reader: null } : undefined);
  request = drawnFor === undefined ? request : { ...request, withhold: drawnFor };
  let source: SourceRead | null;
  // Whose the row is, asked before it is read and after: a document read across a change of hands is nobody's.
  const whose = async () => (request.ephemeral === true || deps.holders === undefined ? null : await deps.holders.holding(profile, request.pk));
  const before = await whose();
  try {
    source = await deps.readSource({
      profile,
      pk: request.pk,
      tables,
      period: request.period,
      locale: documentLocale(request.locale, options.locale),
      at,
      readFilters: request.readFilters,
      withhold: request.withhold,
      // A person asked: the rows are read as far as that person reaches them.
      ...(request.actorKind === 'user' && typeof request.requestedBy === 'string' && request.byMaker !== true ? { reader: request.requestedBy } : {}),
    });
  } catch (cause) {
    if (!(cause instanceof DocumentReadError) && !(cause instanceof Error && cause.name === 'StatementTooLargeError')) throw cause;
    // Too much to draw honestly: said, never drawn with lines missing.
    return { status: 'failed', document: null, error: cause.message };
  }
  if (source === null) {
    // The row was deleted between the trigger and the job — the undo window's
    // ordinary outcome, and one the register records rather than swallows.
    await audit.append(
      {
        actorKind: request.actorKind === 'user' ? 'user' : 'system',
        actorId: request.requestedBy ?? null,
        actorLabel: request.requestedBy ?? 'system',
        category: 'data',
        action: 'document.skipped',
        connectionId: profile.connectionId,
        changes: { after: { profileId: profile.id, reason: 'row-gone' } },
      },
      at,
    );
    return { status: 'skipped', reason: 'row-gone' };
  }
  // A document for some rows only (a receipt for money taken): any other row has none, through every door.
  const forRows = (profile.options as { where?: { column: string; in: unknown[] } }).where;
  const forRow = forRows === undefined || forRows.in.some((value) => sameValue(value, source!.row[forRows.column]));
  const all = profile.ownerApp === null ? [] : (provider.originals?.() ?? []);
  // Asked at once only where an add-on makes originals of credit notes: which of its kinds are meant hangs on the table.
  const read = all.some((one) => one.when === 'credited') ? ((await deps.issuedAs?.({ profile, row: source.row, tables })) ?? null) : undefined;
  const isCredit = read?.on !== undefined;
  const makes = all.filter((one) => (one.when === 'credited') === isCredit);
  /** The document this credit note is written on, whom it names, and whether that one's original is still owed. */
  const creditedNow = async (): Promise<Credited | undefined> => (read?.on == null ? undefined : await creditedOf(deps, profile, all, read.on));
  let credited = await creditedNow();
  // Whom it names is read before it is asked a second time whose the row is, like the row itself.
  const customer =
    credited === undefined
      ? undefined
      : await customerOf(deps, { profile, credited, at }, request, provider.describe(profile.kind).slots, {
          locale: documentLocale(request.locale, options.locale),
          business: await deps.business(profile.addOnKey, { installId: profile.installId, connectionId: profile.connectionId, ownerApp: profile.ownerApp }),
        });
  const holding = before === null ? null : await whose();
  // What it is owed since it was issued. An invoice is made also once its row is void, for the register: nobody is handed it by that.
  const dues = makes.some((one) => one.kind === profile.kind) && request.ephemeral !== true && Object.keys(request.values ?? {}).length === 0 ? await originalDuesRepo(deps.meta).ofRow(profile.connectionId, source.entity) : [];
  /*
   * Kept while its add-on did not run and could not say for which rows it
   * makes the kind: of one it makes for others, this row is owed nothing. An
   * invoice that was voided then is no invoice that was issued then. Nor was
   * it known what the document needs: without a detail the app does not name,
   * none can be made.
   */
  const unnamed = (due: OriginalDue): boolean =>
    due.kind === profile.kind && neverDrawn(provider.describe(due.kind).slots, (due.frozen === null ? null : unfreeze<SourceRead>(due.frozen)) ?? (profile as { mapping: object; options: object }));
  const strays = dues.filter((due) => unnamed(due) || (makes.some((one) => one.kind === due.kind) && !makes.some((one) => one.kind === due.kind && one.when === (keptAs(due) ?? one.when))));
  const owed = dues.filter((due) => !strays.includes(due));
  if (strays.length > 0 && request.check !== true) {
    await originalDuesRepo(deps.meta).remove(strays.map((one) => one.id));
    // Said, for it may be the add-on's fault: a new version that asks for one more detail ends what was owed before.
    for (const due of strays.filter(unnamed)) deps.logger?.warn({ connectionId: due.connectionId, kind: due.kind, number: due.number, addOnKey: profile.addOnKey }, 'an original that was owed will not be made: its add-on asks for a detail the app does not name');
    if (request.owedOnly === true && strays.some((one) => one.kind === profile.kind)) return { status: 'skipped', reason: 'no-original' };
  }
  if (!forRow && !(request.owedOnly === true && owed.some((one) => one.kind === profile.kind))) return { status: 'skipped', reason: 'not-for-row' };

  // A document that prints a money code is kept nowhere: drawn only by the door that keeps nothing.
  // (Read from the same stored schema the source was just read through: with none, there was no row to draw.)
  const schema = await loadSnapshotView(deps.meta, profile.connectionId).catch(() => null);
  const moneyCode = schema === null ? null : moneyCodeOf(schema, profile);
  if (moneyCode !== null && request.ephemeral !== true) {
    return { status: 'failed', document: null, error: `a ${profile.kind} prints a code that is shown once: it is printed when asked for, and kept nowhere` };
  }

  const mine = makes.find((one) => one.kind === profile.kind);
  const base: DrawBase = { profile, provider, tables, schema, at, together: mine?.together, fill: mine?.fill, credited, customer, ...(isCredit ? { number: read.number } : {}), held: before === null || holding === null ? null : { before, after: holding } };
  const series = seriesOf(profile, provider, source);
  // A draw that is kept nowhere, or prints what whoever asked sent, is never an original and never asks for one.
  if (request.ephemeral === true || Object.keys(request.values ?? {}).length > 0) return await drawRow(deps, base, request, source, { as: 'ordinary', series });

  const kept = await documents.originalsOf(profile.connectionId, source.entity);
  const issued = profile.ownerApp !== null && (mine !== undefined || kept.length > 0) ? (read ?? (await deps.issuedAs?.({ profile, row: source.row, tables })) ?? null) : null;
  // The originals of this very row, by what it was issued as (a draft was issued as nothing).
  const keyFor = (of: string): string | null => (issued === null || issued.number === null ? null : originalKeyOf(source.entity, of, issued.number));
  const theirsNow = async (): Promise<DocumentRow[]> => (await documents.originalsOf(profile.connectionId, source.entity)).filter((one) => one.original!.key === keyFor(one.kind) && sameRow(one.original!.row, issued?.row ?? null));
  const theirs = kept.filter((one) => one.original!.key === keyFor(one.kind) && sameRow(one.original!.row, issued?.row ?? null));
  const own = theirs.find((one) => one.kind === profile.kind);
  const refsOf = (among: readonly DocumentRow[]): OriginalRef[] =>
    [...among.filter((one) => one.kind !== profile.kind), ...(credited?.original == null ? [] : [credited.original])].map((one) => ({ kind: one.kind, format: one.original!.format, profile: one.original!.profile, number: one.number }));
  // A row that is a draft was never issued, or is so no more.
  const isOwed = (one: OriginalDue): boolean => issued?.state != null && one.key === keyFor(one.kind) && sameRow(one.entityRow, issued?.row ?? null);
  const due = own === undefined ? owed.find((one) => one.kind === profile.kind && isOwed(one)) : undefined;
  // The customer's own language, whoever asks: what is made is made once, for everybody.
  const language = documentLocale(options.locale, issued?.language ?? request.locale);
  if (request.check === true) {
    if (issued === null || own !== undefined || mine === undefined || provider.check === undefined) return { status: 'checked', reasons: [], hints: [] };
    // Issued without one, it gets none.
    if (due === undefined && (issued.state === mine.when || (issued.state === 'void' && mine.when === 'issued'))) return { status: 'checked', reasons: [], hints: [] };
    // Issued already and not made yet: what would be drawn is what was kept, not what the record says now.
    const kept = due?.frozen == null ? null : unfreeze<SourceRead>(due.frozen);
    const asked = { ...request, locale: kept?.locale ?? language, paper: undefined };
    if (kept === null) return await drawRow(deps, base, asked, source, { as: 'check', others: refsOf(theirs) });
    const then = await completedBy(deps, base, kept, source, mine.together, due!.state === 'held' ? 'settings too' : 'records');
    return await drawRow(deps, then.base, asked, then.source, { as: 'check', others: refsOf(theirs), parted: then.parted });
  }
  const key = keyFor(profile.kind);
  if (issued === null || key === null) return request.owedOnly === true ? { status: 'skipped', reason: 'nothing-owed' } : await drawRow(deps, base, request, source, { as: 'ordinary', series });

  // Whoever sits in front of the answer reads why; a customer, a rule or a mail does not, and the owner is told.
  const looking = request.actorKind === 'user' && (request.jobId ?? null) === null;
  const tell = async (error: string, held?: Held): Promise<void> => {
    if (!looking) await tellNotMade(deps, { entity: source.entity, number: issued.number!, error, says: held?.says ?? null, at });
  };

  /** Somebody asked whom it was not issued to. The office is told where only it can put that right, unless it reads so itself where a mail did not go. */
  const notTheirs = async ({ claim }: Pick<DocumentRow, 'claim'>) => {
    if (request.actorKind === 'api-key' && (request.byLink === true || (await deps.holders?.wentOn(profile, { entity: source.entity }, claim!.holders!)) !== false)) await tellElsewhere(deps, { entity: source.entity, number: issued.number!, at });
    return NOT_THEIRS;
  };

  if (own !== undefined) {
    if (request.owedOnly === true) return { status: 'rendered', document: own, reused: true };
    if ((await request.isTheirs?.(own)) === false) return await notTheirs(own);
    // Its bytes went after the years the law asks for: what is drawn now says that it is a copy.
    if (request.copy === true || filesOf(own).length === 0) return await drawRow(deps, base, request, source, { as: 'copy', of: own, series });
    return await handOut(deps, base, request, own);
  }
  if (kept.some((one) => one.kind === profile.kind && one.original!.key === key)) {
    // Made of a row that had this key and this number before: never this one's, whoever asks.
    const says = await numberTaken(deps.meta, issued.number!, null);
    await tell(says['en-US']!, { says, reasons: [] });
    return { status: 'failed', document: null, error: says['en-US']!, held: { says, reasons: [] } };
  }

  // Not made yet, and known already to be another's: whoever asks hears no more of it than of one that is there.
  const promised = due?.frozen == null ? null : (unfreeze(due.frozen)?.holders ?? null);
  if (due !== undefined && promised !== null && (await request.isTheirs?.(owedPaper(due, promised))) === false) return await notTheirs(owedPaper(due, promised));

  // A cancellation names what it cancels: that one's original is made first.
  if (mine?.when === 'void') {
    for (const first of owed.filter((one) => one.kind !== profile.kind && isOwed(one) && makes.some((other) => other.kind === one.kind && other.when === 'issued'))) {
      const outcome = await renderCore(deps, { profileId: first.profileId, pk: request.pk, actorKind: 'system', reuse: true, owedOnly: true });
      if (outcome.status === 'failed' && outcome.waiting === true) return { ...outcome, document: null };
    }
  }

  // So does a credit note, of the document it is written on.
  if (due !== undefined && credited?.due != null) {
    const outcome = await renderCore(deps, { profileId: credited.due.profileId, pk: credited.due.entity.pk, actorKind: 'system', reuse: true, owedOnly: true });
    if (outcome.status === 'failed' && outcome.waiting === true) return { ...outcome, document: null };
    credited = await creditedNow();
    base.credited = credited;
  }

  if (due !== undefined) {
    const others = (await theirsNow()).filter((one) => one.kind !== profile.kind);
    const made = await makeOwed(deps, base, request, due, { when: mine?.when ?? 'issued', together: mine?.together, others: refsOf(others), number: issued.number!, cancels: mine?.when === 'void' ? (others.find((one) => one.claim?.holders?.issued !== undefined) ?? null) : null, language, series, tell });
    if (made !== 'no-original') return made.status === 'rendered' && (await request.isTheirs?.(made.document)) === false ? await notTheirs(made.document) : made;
    return request.owedOnly === true ? { status: 'skipped', reason: 'no-original' } : await drawRow(deps, base, request, source, { as: 'ordinary', series });
  }
  if (request.owedOnly === true) return { status: 'skipped', reason: 'nothing-owed' };
  /*
   * Issued without an original, so it has none: whether a row gets one is
   * decided once, by the save that issued it (`dues.ts`). An original made
   * now would be another document under a number that was handed out before.
   */
  const states = mine !== undefined && (issued.state === mine.when || (issued.state === 'void' && mine.when === 'issued'));
  const since = states ? issued.notBefore[mine.when] : null;
  const lost = since === null ? null : await lostOriginal(deps, base, { ...request, locale: language }, source, since, refsOf(theirs));
  if (lost !== null) await tellMissing(deps, { app: profile.ownerApp!, entity: source.entity, number: issued.number!, says: lost, at });
  return await drawRow(deps, base, request, source, { as: 'ordinary', series, lost });
}

/**
 * What is to be said of an issued row that should have an original and has
 * none, or null. This server's own store can be older than the row: a backup
 * of it was put back, and what it knew of the row went with that. It is so
 * only of a row that was issued at a moment (`since`) at which, as far as the
 * store knows, no server ran (`store-away.ts`): any other was issued before
 * its eyes, and has none because that was decided then. Whether originals
 * were on for such a row is for the add-on to say, by its day and that
 * moment. Of a row whose table keeps no such moment nothing is asked: better
 * silent than wrong.
 * Never throws, and changes nothing about what is drawn.
 */
async function lostOriginal(deps: RenderDeps, base: DrawBase, request: RenderRequest, source: SourceRead, since: number, others: readonly OriginalRef[]): Promise<SaidInEach | null> {
  if (base.provider.check === undefined) return null;
  try {
    if (!(await wasAway(deps.meta, since))) return null;
    if ((await deps.isSample?.(base.profile.connectionId, base.profile.table, source.entity.pk)) === true) return null;
    const asked = await drawRow(deps, base, { ...request, paper: undefined, reuse: false }, source, { as: 'check', others, missing: { notBefore: dayOn(since, source.timezone) } });
    return typeof asked === 'object' && asked.status === 'checked' ? missingOf(asked.reasons) : null;
  } catch (error) {
    deps.logger?.warn({ err: error, profileId: base.profile.id }, 'an add-on could not say whether a row should have an original');
    return null;
  }
}

/** The answer to somebody the row went to after its original was made for another. */
const NOT_THEIRS = { status: 'skipped', reason: 'not-theirs' } as const;

/**
 * Whose the document is that this row was issued with, for the one that
 * cancels it: the original's word, or that of one still to be made. Null
 * where there is none, or it does not say.
 */
async function issuedHolders(deps: RenderDeps, profile: DocumentProfile, entity: RecordRef, number: string): Promise<DocumentHolders | null> {
  const isIt = (kind: string, key: string | null): boolean => kind !== profile.kind && key === originalKeyOf(entity, kind, number);
  const made = (await documentsRepo(deps.meta).originalsOf(profile.connectionId, entity)).find((one) => isIt(one.kind, one.original!.key))?.claim?.holders;
  if (made?.issued !== undefined) return made;
  const owed = (await originalDuesRepo(deps.meta).ofRow(profile.connectionId, entity)).find((one) => isIt(one.kind, one.key) && keptAs(one) === 'issued');
  const kept = owed?.frozen == null ? null : (unfreeze(owed.frozen)?.holders ?? null);
  return kept?.issued === undefined ? null : kept;
}

/** What a credit note has to follow of the document it is written on. */
interface Credited extends CreditedDocument {
  /** That one's original, which names whom this one is for. */
  original: DocumentRow | null;
  /** It is owed one, and has none yet. */
  due: OriginalDue | null;
  /** The mapping that one is drawn by: which details are a person's. */
  profile: DocumentProfile | null;
  together: Together | undefined;
}

async function creditedOf(deps: RenderDeps, profile: DocumentProfile, makes: readonly { kind: string; when: IssuedState; together?: Together }[], on: CreditedDocument): Promise<Credited> {
  const { entity, number, row } = on;
  const found: Credited = { entity, number, row, link: on.link, original: null, due: null, profile: null, together: undefined };
  const profiles = documentProfilesRepo(deps.meta);
  const theirs = (await profiles.listOwnedBy(profile.connectionId, profile.ownerApp!)).filter((one) => one.table === entity.table && one.addOnKey === profile.addOnKey && makes.some((other) => other.when === 'issued' && other.kind === one.kind));
  if (number !== null) {
    const isIt = (kind: string, key: string | null): boolean => makes.some((one) => one.when === 'issued' && one.kind === kind) && key === originalKeyOf(entity, kind, number);
    found.original = (await documentsRepo(deps.meta).originalsOf(profile.connectionId, entity)).find((one) => isIt(one.kind, one.original!.key) && sameRow(one.original!.row, row)) ?? null;
    if (found.original === null) found.due = (await originalDuesRepo(deps.meta).ofRow(profile.connectionId, entity)).find((one) => isIt(one.kind, one.key) && sameRow(one.entityRow, row) && (keptAs(one) ?? 'issued') === 'issued') ?? null;
  }
  // The mapping it was drawn by; of an app installed again, its own by now.
  found.profile = theirs.find((one) => one.id === found.original?.profileId) ?? theirs.find((one) => found.original === null || one.kind === found.original.kind) ?? null;
  found.together = makes.find((one) => one.when === 'issued' && one.kind === found.profile?.kind)?.together;
  return found;
}

/** Whose a credit note is: whom its document was issued to, where that one keeps it; else whose it is now. */
async function creditHolders(deps: RenderDeps, profile: DocumentProfile, on: CreditedDocument, pk: Readonly<Record<string, unknown>>, db?: Kysely<SourceDatabase>): Promise<DocumentHolders | null> {
  if (deps.holders === undefined) return null;
  const theirs = on.number === null ? null : await issuedHolders(deps, profile, on.entity, on.number);
  return theirs === null ? deps.holders.stampIssued(await deps.holders.issuedFor(profile, pk, db)) : await deps.holders.issuedWith(profile, pk, theirs, on.link, db);
}

/** The slots that never say whom a document is for: an amount, a list, a picture. */
const NOT_OF_A_PERSON: ReadonlySet<string> = new Set(['money', 'number', 'currency', 'collection', 'picture']);

/** The slots a mapping fills with what says whom its document is for. */
async function personsSlots(deps: RenderDeps, says: DocumentProfile, slots: readonly SubjectSlot[], together: Together | undefined): Promise<SubjectSlot[]> {
  const own = (await deps.holders?.recipientColumns(says)) ?? new Set<string>();
  const wholes = new Set((together?.slots ?? []).flat());
  return slots.filter((slot) => {
    const mapped = (says.mapping as ProfileMapping)[slot.id];
    if (mapped === undefined || NOT_OF_A_PERSON.has(slot.type)) return false;
    return wholes.has(slot.id) || 'ref' in mapped || ('column' in mapped && own.has(mapped.column));
  });
}

/** The slots a credit note's own mapping fills with a detail of whom it is for: from its own row, or over its link from the document's row or from a record that one leads to. */
async function creditsOwnSlots(deps: RenderDeps, profile: DocumentProfile, on: Credited, slots: readonly SubjectSlot[], together: Together | undefined): Promise<SubjectSlot[]> {
  const wholes = new Set((together?.slots ?? []).flat());
  const own = (await deps.holders?.recipientColumns(profile)) ?? new Set<string>();
  const ofDocument = on.profile === null ? new Set<string>() : ((await deps.holders?.recipientColumns(on.profile)) ?? new Set<string>());
  return slots.filter((slot) => {
    const mapped = (profile.mapping as ProfileMapping)[slot.id];
    if (mapped === undefined || NOT_OF_A_PERSON.has(slot.type)) return false;
    if (wholes.has(slot.id)) return true;
    if (!('column' in mapped)) return false;
    // The day or the number of the document is no detail of a person's; what any other link leads to is one.
    return 'ref' in mapped ? mapped.ref !== on.link || ofDocument.has(mapped.column) : own.has(mapped.column);
  });
}

/** Whom a credit note is for: `asked`, the slots its own mapping leaves open, and what the document it is written on says in them. */
interface Customer {
  asked: string[];
  said: Record<string, unknown>;
}

/**
 * Whom a credit note is for where its own mapping does not say it and its
 * document has no original: what that document's mapping reads of its row now.
 * `asked`: the slots it should have filled. `said`: what it found; a customer
 * is told nothing here, for what they may read was asked of the credit note's
 * own mapping alone.
 */
async function customerOf(deps: RenderDeps, base: Pick<DrawBase, 'credited' | 'profile' | 'at'>, request: RenderRequest & { copyOf?: true }, slots: readonly SubjectSlot[], as: { locale: string; business: Parameters<typeof buildSubject>[0]['business'] }): Promise<Customer> {
  const { credited, profile, at } = base;
  if (credited == null || credited.original !== null || credited.profile === null) return { asked: [], said: {} };
  const on = credited.profile;
  const asked = (await personsSlots(deps, on, slots, credited.together)).filter((slot) => (profile.mapping as ProfileMapping)[slot.id] === undefined);
  // A copy says what its own original said of them (`namedAs`), whomever the record names by now.
  if (asked.length === 0 || request.readFilters !== undefined || request.copyOf === true) return { asked: asked.map((slot) => slot.id), said: {} };
  const mapping = Object.fromEntries(asked.map((slot) => [slot.id, (on.mapping as ProfileMapping)[slot.id]!]));
  const source = await deps.readSource({
    profile: { ...on, mapping, options: {} },
    pk: credited.entity.pk,
    tables: mappedTables(mapping, on.table),
    locale: as.locale,
    at,
    withhold: request.withhold,
    ...(request.actorKind === 'user' && typeof request.requestedBy === 'string' && request.byMaker !== true ? { reader: request.requestedBy } : {}),
  });
  if (source === null) return { asked: asked.map((slot) => slot.id), said: {} };
  const { subject } = buildSubject({ slots: asked, mapping, row: source.row, collections: source.collections, lookups: source.lookups, now: { iso: new Date(at).toISOString(), timezone: source.timezone }, locale: as.locale, currency: source.currency, business: as.business, entity: source.entity, number: null });
  return { asked: asked.map((slot) => slot.id), said: Object.fromEntries(asked.flatMap(({ id }) => (subject.fields[id] === undefined ? [] : [[id, subject.fields[id]]]))) };
}

/**
 * The same document for whom another one was issued: what it says of them is
 * what that one said, a detail it did not have included. A copy and a
 * cancellation go under the number of an original, and one number names one
 * recipient. `on`: of a credit note, the document it is written on, whose
 * mapping says which details are a person's; the credit note's own need not
 * map them. Null where that one says nothing that can be read as such.
 */
async function namedAs(deps: RenderDeps, profile: DocumentProfile, slots: readonly SubjectSlot[], together: Together | undefined, built: BuiltSubject, original: DocumentRow, on: Credited | null = null): Promise<BuiltSubject | null> {
  const says = on === null ? profile : on.profile;
  if (says === null) return null;
  const ofDocument = await personsSlots(deps, says, slots, on === null ? together : on.together);
  // Of a credit note, what its own mapping alone reads of them as well: of the document's row that is a detail of whom the row names today.
  const theirs = on === null ? ofDocument : [...new Set([...ofDocument, ...(await creditsOwnSlots(deps, profile, on, slots, together))])];
  const said = (original.subject?.['fields'] ?? {}) as Readonly<Record<string, unknown>>;
  if (theirs.length === 0) return built;
  if (!theirs.some((slot) => said[slot.id] !== undefined)) return null;
  const fields = { ...built.subject.fields };
  const missing = new Set(built.missing);
  for (const slot of theirs) {
    if (said[slot.id] === undefined) {
      delete fields[slot.id];
      if (slot.required) missing.add(slot.id);
    } else {
      fields[slot.id] = said[slot.id];
      missing.delete(slot.id);
    }
  }
  return { ...built, subject: { ...built.subject, fields }, missing: [...missing] };
}

/** A request for the one document everybody gets: nobody's own language, paper or view of the rows. */
const forEverybody = (request: RenderRequest, locale: string): RenderRequest => ({ ...request, locale, paper: undefined, reuse: false, readFilters: undefined, withhold: undefined, isTheirs: undefined });

const MINUTE_MS = 60_000;
/** After a try that failed for a passing reason (no storage, no database): the next ones, and then the owner is told. */
const TRIED_AGAIN_MS = [10_000, 30_000, MINUTE_MS, 5 * MINUTE_MS, 15 * MINUTE_MS, 30 * MINUTE_MS] as const;
/** Held back, refused, or failing for long: looked at again this often, and whenever somebody asks. */
export const HELD_AGAIN_MS = 60 * MINUTE_MS;

/**
 * THE ORIGINAL THAT IS OWED, drawn from what its document said when the row
 * was issued. Whoever comes first makes it: the job, a customer, a mail. It
 * is owed until it is made, or until the add-on says that this row has none.
 *
 * Held back or refused, nothing was handed out, so a detail that was missing
 * may be filled in: what was empty then is taken from the record as it is
 * now, and what was filled stays (`frozen.ts`). Only a cancellation that is
 * still held then is drawn of the records as they are: nothing else could
 * ever put it right.
 */
async function makeOwed(
  deps: RenderDeps,
  base: DrawBase,
  request: RenderRequest & { owedOnly?: true },
  due: OriginalDue,
  about: { when: IssuedState; together: Together | undefined; others: readonly OriginalRef[]; number: string; cancels: DocumentRow | null; language: string; series: string | undefined; tell: (error: string, held?: Held) => Promise<void> },
): Promise<RenderOutcome | 'no-original'> {
  const { profile, tables, at } = base;
  const dues = originalDuesRepo(deps.meta);
  const documents = documentsRepo(deps.meta);
  let frozen = due.frozen === null ? null : unfreeze<SourceRead>(due.frozen);
  const again = due.state === 'held' || due.state === 'failed';
  const locale = frozen?.locale ?? about.language;
  const ask = forEverybody(request, locale);
  /** Of the tries that came to nothing, the register keeps the last. */
  const cleared = (keep: 'last' | 'none'): Promise<void> => documents.takeBackFailed(profile.id, due.entity, due.createdAt, keep);
  /** Nothing was made for good: the owner hears of a new reason at once, and is reminded of an old one only by somebody asking. */
  const notMade = async (state: 'held' | 'failed', outcome: Extract<RenderOutcome, { status: 'failed' }>): Promise<RenderOutcome> => {
    const news = !again || due.error !== outcome.error;
    const open = outcome.held?.open;
    const says = frozen === null || open === undefined ? {} : { frozen: freeze({ ...unfreeze<SourceRead>(due.frozen!)!, open }) };
    await dues.tried(due.id, { state, attempts: due.attempts + 1, nextAt: at + HELD_AGAIN_MS, error: outcome.error, ...says });
    if (outcome.document !== null) await cleared('last');
    if (news || request.owedOnly !== true) await about.tell(outcome.error, outcome.held);
    return outcome;
  };
  /** The row as it is now, and whose it is: both of one moment, as an original is only for whom it was drawn. */
  const readNow = async (): Promise<{ source: SourceRead; holders: DocumentHolders | null } | null> => {
    const whose = await deps.holders?.issuedFor(profile, request.pk);
    const source = await deps.readSource({ profile, pk: request.pk, tables, locale, at });
    if (source === null) return null;
    if (whose === undefined) return { source, holders: null };
    if (!deps.holders!.sameIssued(whose, await deps.holders!.issuedFor(profile, request.pk))) throw new Error('the row went to somebody else while its original was made');
    return { source, holders: deps.holders!.stampIssued(whose) };
  };
  try {
    const { credited } = base;
    if (credited?.due != null) {
      // Whom it names is said by the document it is written on, and that one is not made.
      const says = await documentFirst(deps.meta, credited.due.number);
      return await notMade('held', { status: 'failed', document: null, error: `HELD: ${says['en-US']!}`, held: { says, reasons: [] } });
    }
    // A cancellation is theirs whose the document it cancels is, and names them (`namedAs`). So is a credit note, of the document it is written on.
    const whose = about.when === 'void' ? await issuedHolders(deps, profile, due.entity, about.number) : credited === undefined ? null : (frozen?.holders ?? (await creditHolders(deps, profile, credited, request.pk)));
    const went = whose === null || deps.holders === undefined ? false : await deps.holders.wentOn(profile, { entity: due.entity }, whose);
    if (about.when === 'void' && whose !== null && about.cancels === null) {
      // What it cancels is not made yet, so whom that names cannot be said here: the row goes back to them first.
      if (went === true) {
        const says = await issuedElsewhere(deps.meta, about.number);
        return await notMade('held', { status: 'failed', document: null, error: `HELD: ${says['en-US']!}`, held: { says, reasons: [] } });
      }
      // It is back, and what was kept at the voiding still names the other.
      if (frozen !== null && frozen.source !== null && !stillNames(whose, frozen.source.row)) frozen = { ...frozen, source: null };
    }
    let read: Awaited<ReturnType<typeof readNow>> = null;
    if (frozen === null || frozen.source === null || again) {
      read = await readNow();
      if (read === null) return { status: 'skipped', reason: 'row-gone' };
    }
    let now = read?.source ?? null;
    const holders = whose ?? (frozen?.source == null ? read?.holders : frozen.holders) ?? null;
    const as: Extract<DrawAs, { as: 'original' }> = { as: 'original', holders, key: due.key, row: due.entityRow, others: about.others, namedAs: about.cancels, series: about.series, quiet: request.owedOnly === true };
    const drawnBy = async (then: { base: DrawBase; source: SourceRead; parted: readonly string[] }) => await drawRow(deps, then.base, ask, then.source, { ...as, parted: then.parted });
    const takeBack = async (one: RenderOutcome | 'no-original'): Promise<void> => {
      if (typeof one === 'object' && one.status === 'failed' && one.document !== null) await documents.takeBack(one.document.id);
    };
    const notWhole = (one: RenderOutcome | 'no-original'): boolean => typeof one === 'object' && one.status === 'failed';
    let made: RenderOutcome | 'no-original';
    if (frozen === null) made = await drawnBy({ base, source: now!, parted: [] });
    // Its add-on has said that the row has one; only what was missing of it is asked for again.
    else if (due.state === 'held') made = await drawnBy(await completedBy(deps, base, frozen, now, about.together, 'settings too'));
    else {
      // Whether it has one is its add-on's word about the settings it was issued under: until that is given, none filled in since is shown to it.
      made = await drawnBy({ ...asItStood(base, frozen, now), parted: [] });
      // Held: it has one, and something of it is missing. That may have been filled in since, so whoever asks first hears of the row as it is by now.
      const held = typeof made === 'object' && made.status === 'failed' && made.held !== undefined;
      if (held && now === null) now = await deps.readSource({ profile, pk: request.pk, tables, locale, at });
      if ((again || held) && now !== null && notWhole(made)) {
        await takeBack(made);
        made = await drawnBy(await completedBy(deps, base, frozen, now, about.together, held ? 'settings too' : 'records'));
      }
    }
    if (about.when !== 'issued' && again && frozen !== null && now !== null && typeof made === 'object' && made.status === 'failed' && made.held !== undefined) {
      // A void row cannot be voided and issued anew, nor a credit note written again under its number: what was wrong on it is put right in the records, or never.
      await takeBack(made);
      // Whom a credit note names is read of the invoice's row here, where that has no original: it goes back to them first, as with a cancellation.
      if (about.when === 'credited' && credited?.original == null && went === true) {
        const says = await issuedElsewhere(deps.meta, about.number);
        return await notMade('held', { status: 'failed', document: null, error: `HELD: ${says['en-US']!}`, held: { says, reasons: [] } });
      }
      const live = await drawRow(deps, { ...base, clock: frozen.at }, ask, now, { ...as, holders: whose ?? read?.holders ?? null, namedAs: went === false ? null : about.cancels });
      // Originals were switched off since: it is owed one all the same.
      made = typeof live === 'string' ? { ...made, document: null } : live;
    }
    if (typeof made === 'string') {
      await dues.remove([due.id]);
      return 'no-original';
    }
    if (made.status === 'failed') return await notMade(made.held === undefined ? 'failed' : 'held', made);
    await dues.remove([due.id]);
    await cleared('none');
    return made;
  } catch (cause) {
    const error = cause instanceof Error ? cause.message : String(cause);
    if (cause instanceof DocumentReadError) return await notMade('failed', { status: 'failed', document: null, error });
    const wait = TRIED_AGAIN_MS[due.attempts];
    deps.logger?.warn({ err: cause, dueId: due.id }, 'the original of an issued row could not be made');
    // The register's row of this try says it; those before it are one too many.
    await cleared('last');
    if (again || wait === undefined) return await notMade('failed', { status: 'failed', document: null, error });
    await dues.tried(due.id, { state: due.state, attempts: due.attempts + 1, nextAt: at + wait, error });
    return { status: 'failed', document: null, error, waiting: true };
  }
}

/** What a draw is given of a document that was kept, as it stood; `now` stands in for a row that could not be read then. */
function asItStood(base: DrawBase, kept: Frozen<SourceRead>, now: SourceRead | null): { base: DrawBase; source: SourceRead } {
  return {
    base: { ...base, clock: kept.at, profile: { ...base.profile, mapping: kept.mapping, options: kept.options } as DocumentProfile, given: { settings: kept.settings, business: kept.business as Awaited<ReturnType<RenderDeps['business']>>, words: kept.words } },
    source: kept.source ?? now!,
  };
}

/** The same, with what was empty in it taken from `now` where there is one; of the settings only once its add-on has said that the row has an original. */
async function completedBy(deps: RenderDeps, base: DrawBase, kept: Frozen<SourceRead>, now: SourceRead | null, together: Together | undefined, what: 'records' | 'settings too'): Promise<{ base: DrawBase; source: SourceRead; parted: readonly string[] }> {
  const then = asItStood(base, kept, now);
  if (now === null) return { ...then, parted: [] };
  const { source, parted: ofSource } = completedSource(then.source, now, kept.mapping, together?.slots);
  if (what === 'records') return { base: then.base, source, parted: ofSource };
  const { profile } = base;
  const where: DocumentInstall = { installId: profile.installId, connectionId: profile.connectionId, ownerApp: profile.ownerApp };
  const { value: settings, parted: ofSettings } = completed(kept.settings, await deps.settingsFor(profile.addOnKey, where), together?.settings);
  const business = completedLetterhead(kept.business, await deps.business(profile.addOnKey, where)) as Awaited<ReturnType<RenderDeps['business']>>;
  return { base: { ...then.base, given: { ...then.base.given!, settings, business } }, source, parted: [...ofSource, ...ofSettings] };
}

/** What a document of this row would be drawn with now, kept for later: read through the save that issues it. */
export async function keepForLater(
  deps: RenderDeps,
  input: { profile: DocumentProfile; pk: Readonly<Record<string, unknown>>; at: number; as: IssuedState; db: Kysely<SourceDatabase>; ownLanguage: string },
): Promise<{ frozen: string; row: string | null } | null> {
  const { profile, pk, at, as, db } = input;
  const tables = mappedTables(profile.mapping as ProfileMapping, profile.table);
  const options = profile.options as { locale?: string };
  let locale = documentLocale(options.locale, input.ownLanguage);
  let source = await deps.readSource({ profile, pk, tables, locale, at, db });
  if (source === null) return null;
  const issued = (await deps.issuedAs?.({ profile, row: source.row, tables, db })) ?? null;
  if (issued === null) return null;
  const language = documentLocale(options.locale, issued.language ?? input.ownLanguage);
  if (language !== locale) {
    locale = language;
    source = (await deps.readSource({ profile, pk, tables, locale, at, db })) ?? source;
  }
  // What cancels a document, or credits a part of it, is theirs whose that one is, wherever the row went in between.
  const cancelled =
    as === 'void' && issued.number !== null ? await issuedHolders(deps, profile, source.entity, issued.number) : as === 'credited' && issued.on != null ? await creditHolders(deps, profile, issued.on, pk, db) : null;
  const whose = cancelled === null ? await deps.holders?.issuedFor(profile, pk, db) : undefined;
  return { frozen: await frozenAs(deps, { profile, at, as, locale, source, db, holders: cancelled ?? (whose === undefined ? null : deps.holders!.stampIssued(whose)) }), row: issued.row };
}

async function frozenAs(deps: RenderDeps, input: { profile: DocumentProfile; at: number; as: IssuedState; locale: string; source: SourceRead | null; holders: DocumentHolders | null; db: Kysely<SourceDatabase> }): Promise<string> {
  const { profile, at, as, locale, source, holders, db } = input;
  const where: DocumentInstall = { installId: profile.installId, connectionId: profile.connectionId, ownerApp: profile.ownerApp, db };
  const { words } = await wordsFor(deps.meta, profile.addOnKey, locale);
  return freeze<SourceRead>({ v: 1, at, as, locale, source, mapping: profile.mapping as Record<string, unknown>, options: profile.options as Record<string, unknown>, settings: await deps.settingsFor(profile.addOnKey, where), business: await deps.business(profile.addOnKey, where), words: words ?? null, holders });
}

/** Of a row whose records cannot be read: what it was issued under, which decides whether it has an original. */
export async function keepWithoutSource(deps: RenderDeps, input: { profile: DocumentProfile; at: number; as: IssuedState; db: Kysely<SourceDatabase>; ownLanguage: string }): Promise<string> {
  return await frozenAs(deps, { profile: input.profile, at: input.at, as: input.as, locale: documentLocale((input.profile.options as { locale?: string }).locale, input.ownLanguage), source: null, holders: null, db: input.db });
}

/** The columns of the row that its add-on lets be filled in while the original is held back: those a slot reads of the row itself, and that are empty. What cannot help any more (`parted`) stays closed. */
function openColumns(base: DrawBase, source: SourceRead, parted: readonly string[]): string[] {
  const out = new Set<string>();
  for (const slot of base.fill ?? []) {
    const mapped = (base.profile.mapping as Record<string, unknown>)[slot] as { ref?: unknown; column?: unknown } | null | undefined;
    if (parted.includes(slot) || mapped === null || typeof mapped !== 'object' || typeof mapped.column !== 'string' || mapped.ref !== undefined) continue;
    if (empty(source.row[mapped.column])) out.add(mapped.column);
  }
  return [...out].sort();
}

/**
 * What would hold back the original of a row a save is about to issue, asked
 * inside that save, of what was just kept for it (`keepForLater`): the very
 * things it would be drawn from. Nothing where its add-on does not want to be
 * asked first. Everything is read through the save's own connection; nothing
 * is written.
 */
export async function heldAtOnce(deps: RenderDeps, input: AskedInside): Promise<HeldReason[]> {
  return (await askInside(deps, input, 'askFirst')).reasons;
}

/**
 * What would hold back, and what is worth a look on, the original of a row
 * that is not saved: asked inside a quote of its save, which is rolled back,
 * and of the very things the save would ask it of. Nothing is written.
 */
export async function checkUnsaved(deps: RenderDeps, input: Omit<AskedInside, 'frozen'> & { ownLanguage: string }): Promise<Checked | Extract<RenderOutcome, { status: 'failed' }>> {
  try {
    const kept = await keepForLater(deps, { ...input, at: (deps.now ?? Date.now)() });
    return kept === null ? { status: 'checked', reasons: [], hints: [] } : await askInside(deps, { ...input, frozen: kept.frozen }, 'whoever');
  } catch (cause) {
    if (!(cause instanceof DocumentReadError)) throw cause;
    return { status: 'failed', document: null, error: cause.message };
  }
}

interface AskedInside {
  profile: DocumentProfile;
  pk: Readonly<Record<string, unknown>>;
  as: IssuedState;
  frozen: string;
  db: Kysely<SourceDatabase>;
}

/** `askFirst`: only an add-on that wants to be asked before a row is issued. */
async function askInside(deps: RenderDeps, input: AskedInside, whom: 'askFirst' | 'whoever'): Promise<Checked> {
  const { profile, as, db } = input;
  const nothing: Checked = { status: 'checked', reasons: [], hints: [] };
  const kept = unfreeze<SourceRead>(input.frozen);
  const runtime = deps.runtime();
  const entry = runtime === null ? null : providerByKey(runtime, DOCUMENT_RENDER_CONTRACT, DOCUMENT_RENDER_VERSION, profile.addOnKey);
  const provider = entry === null ? null : renderingProviderOf(entry.module);
  const all = provider?.originals?.() ?? [];
  const mine = all.find((one) => one.kind === profile.kind && one.when === as);
  if (kept === null || kept.source === null || provider?.check === undefined || mine === undefined || (whom === 'askFirst' && mine.askFirst !== true)) return nothing;
  const tables = mappedTables(profile.mapping as ProfileMapping, profile.table);
  const read = as === 'credited' ? await deps.issuedAs?.({ profile, row: kept.source.row, tables, db }) : undefined;
  const credited = read?.on == null ? undefined : await creditedOf(deps, profile, all, read.on);
  if (credited?.due?.state === 'held') return { ...nothing, reasons: [{ code: 'document-first', about: 'invoice', text: await documentFirst(deps.meta, credited.due.number) }] };
  // No link is made for a row that may not be issued.
  const within: RenderDeps = { ...deps, readSource: (of) => deps.readSource({ ...of, db }), payLinkFor: undefined };
  const base: DrawBase = { profile, provider, tables, schema: await loadSnapshotView(deps.meta, profile.connectionId).catch(() => null), at: kept.at, together: mine.together, credited, ...(read === undefined ? {} : { number: read?.number ?? null }) };
  const then = asItStood(base, kept, null);
  const others = credited?.original == null ? [] : [credited.original].map((one) => ({ kind: one.kind, format: one.original!.format, profile: one.original!.profile, number: one.number }));
  return await drawRow(within, then.base, { profileId: profile.id, pk: input.pk, actorKind: 'system', locale: kept.locale }, then.source, { as: 'check', others, first: true });
}

/** The original one row is owed of a kind, made now if it can be: nothing else is drawn, handed out or mailed. */
export async function renderOwed(deps: RenderDeps, request: Pick<RenderRequest, 'profileId' | 'pk' | 'jobId'>): Promise<RenderOutcome> {
  const outcome = await renderCore(deps, { ...request, actorKind: 'system', reuse: true, owedOnly: true });
  if (outcome.status === 'drawn' || outcome.status === 'checked') throw new Error('an owed original answered bytes');
  return outcome;
}

/** What would hold this row's original back, asked of its add-on without drawing anything; nothing where it makes none. */
export async function checkOriginal(deps: RenderDeps, request: RenderRequest): Promise<Checked | Extract<RenderOutcome, { status: 'skipped' | 'failed' }>> {
  const outcome = await renderCore(deps, { ...request, ephemeral: false, reuse: false, check: true });
  if (outcome.status === 'rendered' || outcome.status === 'drawn') throw new Error('a check drew a document');
  return outcome;
}

/** What every draw of one request shares. */
interface DrawBase {
  profile: DocumentProfile;
  provider: RenderingProvider;
  tables: readonly string[];
  schema: SnapshotView | null;
  at: number;
  /** Whose the row was right before it was read and right after; null where nothing keeps it. */
  held?: { before: Holding; after: Holding } | null | undefined;
  /** The document's own clock, where that is not the draw's: the moment its row was issued. */
  clock?: number | undefined;
  /** What of the kind makes sense only as a whole, where it can have an original. */
  together?: Together | undefined;
  /** The slots whose empty column may be filled in while the original is held back. */
  fill?: readonly string[] | undefined;
  /** Of a credit note: the document it is written on. */
  credited?: Credited | undefined;
  /** Whom it is for, where its own mapping does not say it, as it was read for an ordinary draw ({@link customerOf}). */
  customer?: Customer | undefined;
  /** The number a credit note has in its own row, or null: none yet. */
  number?: string | null | undefined;
  /** What it is drawn with, where that was kept from then. */
  given?: { settings: Record<string, unknown>; business: Awaited<ReturnType<RenderDeps['business']>>; words: Record<string, string> | null } | undefined;
}

/** What is drawn: today's document; the row's original; or, beside an original, a copy. */
type DrawAs =
  | { as: 'check'; others: readonly OriginalRef[]; parted?: readonly string[]; missing?: { notBefore: string }; first?: true; series?: undefined }
  /** `lost`: it should have been the row's original, which is gone; what its add-on says of that. */
  | { as: 'ordinary'; series?: string | undefined; lost?: SaidInEach | null }
  | { as: 'copy'; of: DocumentRow; series?: string | undefined }
  /** `holders`: whose the row was when it was issued. `namedAs`: the original it cancels, which says whom it is for. `parted`: what can't be filled in any more. `quiet`: nobody asked for it, so it is mailed to nobody. */
  | { as: 'original'; key: string; row: string | null; holders: DocumentHolders | null; namedAs: DocumentRow | null; others: readonly OriginalRef[]; parted?: readonly string[]; series?: string | undefined; quiet?: boolean };

/** What an add-on asked for an original is told besides the row itself. */
const originalWord = (mode: { others: readonly OriginalRef[]; parted?: readonly string[]; missing?: { notBefore: string }; first?: true }) => ({
  others: mode.others,
  ...((mode.parted ?? []).length === 0 ? {} : { parted: mode.parted! }),
  ...(mode.first === true ? { first: true as const } : {}),
  ...(mode.missing === undefined ? {} : { missing: mode.missing }),
});

/** Another original of the same row, as the add-on is told of it. */
interface OriginalRef {
  kind: string;
  format: string;
  profile: string | null;
  number: string | null;
}

type Checked = { status: 'checked'; reasons: HeldReason[]; hints: HeldReason[] };

/** The series a document is numbered on: its mapping's, or, for a kind with originals whose rows bring no number, its table's. */
function seriesOf(profile: DocumentProfile, provider: RenderingProvider, source: SourceRead): string | undefined {
  if (source.ownNumber !== undefined || profile.ownerApp === null) return undefined;
  return provider.originals?.().some((one) => one.kind === profile.kind) === true ? originalSeriesOf(profile) : undefined;
}

/** The original, as it was made: to whoever asks, and once by mail where the mapping sends its documents and this one has not gone. */
async function handOut(deps: RenderDeps, base: DrawBase, request: RenderRequest, own: DocumentRow): Promise<RenderOutcome> {
  const { profile } = base;
  const documents = documentsRepo(deps.meta);
  let document = own;
  // The app was installed again since: its new mapping's document from now on, on every door that lists by mapping.
  if (document.profileId !== profile.id) document = (await documents.moveToProfile(document.id, profile.id)) ?? document;
  if (request.reuse !== true && document.delivery === null && mailsItself(profile)) {
    await emailDocument({ meta: deps.meta, runtime: deps.runtime, ...(deps.logger === undefined ? {} : { logger: deps.logger }), untold: deps.untold }, { document, profile });
    document = (await documents.findById(document.id)) ?? document;
  }
  return { status: 'rendered', document, reused: true };
}

/**
 * The document of another row that has this number, or null. An original
 * keeps its number for good, also once its row was deleted: the paper is out
 * and is kept under it. Any other document gives it up with its row.
 */
async function takenBy(deps: RenderDeps, base: DrawBase, entity: RecordRef, number: string): Promise<{ at: number; gone: boolean } | null> {
  const { profile, at } = base;
  const others = await documentsRepo(deps.meta).othersNumbered({ connectionId: profile.connectionId, addOnKey: profile.addOnKey, kind: profile.kind, number, since: await tableSince(deps.meta, profile), entity, beside: await numberedTogether(deps.meta, profile) });
  for (const other of others) {
    // A row that cannot be read is there.
    // The other may be of another table: a cancellation of the invoices', beside the credit notes' own.
    const there = await deps.readSource({ profile: other.entity.table === profile.table ? profile : { ...profile, table: other.entity.table, mapping: {}, options: {} }, pk: other.entity.pk, tables: [], locale: 'en-US', at }).catch(() => 'unread');
    if (there !== null || other.original) return { at: other.at, gone: there === null };
  }
  return null;
}

/** A server that stopped while it made a document: what it held is another's after this long. */
const HOLD_STALE_MS = 15 * MINUTE_MS;
/** So long whoever comes second waits for the first; then the document is tried again later, as after any passing trouble. */
const HOLD_TRIES = 20;
const HOLD_WAIT_MS = 250;

/** The number, held for this row alone while its document is made (`originalNumbersRepo`): one series over the tables whose documents share their numbers. */
async function holdNumber(deps: RenderDeps, base: DrawBase, entity: RecordRef, number: string): Promise<NumberHold> {
  const { profile } = base;
  const tables = [...new Set([entity.table, ...(await numberedTogether(deps.meta, profile))])].sort();
  const key = createHash('sha256').update(JSON.stringify([profile.connectionId, profile.addOnKey, profile.kind, number, tables])).digest('hex');
  const holder = createHash('sha256').update(JSON.stringify([entity.table, Object.entries(entity.pk).map(([column, value]) => [column, String(value)]).sort()])).digest('hex');
  const now = deps.now ?? Date.now;
  for (let asked = 0; asked < HOLD_TRIES; asked += 1) {
    if (asked > 0) await new Promise((resolve) => setTimeout(resolve, HOLD_WAIT_MS));
    const at = now();
    const hold = await originalNumbersRepo(deps.meta).hold({ key, holder }, at, at - HOLD_STALE_MS);
    if (hold !== null) return hold;
  }
  throw new Error(`another document of the number ${number} is being made at this moment`);
}

/** Whether a mapping emails what it draws. */
const mailsItself = (profile: DocumentProfile): boolean => typeof (profile.deliver as DocumentDelivery | null)?.emailSlot === 'string' && (profile.deliver as DocumentDelivery).emailSlot !== '';

async function drawRow(deps: RenderDeps, base: DrawBase, request: RenderRequest, source: SourceRead, mode: Extract<DrawAs, { as: 'original' }>): Promise<RenderOutcome | 'no-original'>;
async function drawRow(deps: RenderDeps, base: DrawBase, request: RenderRequest, source: SourceRead, mode: Extract<DrawAs, { as: 'check' }>): Promise<Checked>;
async function drawRow(deps: RenderDeps, base: DrawBase, request: RenderRequest, source: SourceRead, mode: Exclude<DrawAs, { as: 'original' | 'check' }>): Promise<RenderOutcome | Extract<EphemeralOutcome, { status: 'drawn' }>>;
async function drawRow(
  deps: RenderDeps,
  base: DrawBase,
  request: RenderRequest,
  read: SourceRead,
  mode: DrawAs,
): Promise<RenderOutcome | Extract<EphemeralOutcome, { status: 'drawn' }> | Checked | 'no-original'> {
  // The column its shape names is a credit note's number, whether or not the app has it made in a format of its own.
  const source: SourceRead = base.number === undefined || read.ownNumber !== undefined ? read : { ...read, ownNumber: base.number };
  const { profile, provider, tables, schema, at } = base;
  const documents = documentsRepo(deps.meta);
  const audit = auditRepo(deps.meta);

  // 4 — the subject, frozen into a row that exists before the bytes do.
  const options = profile.options as {
    locale?: string;
    paper?: string;
    formats?: string[];
    literals?: Record<string, unknown>;
    prefix?: string;
    requestValues?: string[];
  };
  const locale = documentLocale(request.locale, options.locale);
  const outline = provider.describe(profile.kind);
  const kind = provider.kinds().find((entry) => entry.id === profile.kind);
  const formats = (options.formats ?? kind?.formats ?? ['html']) as ('html' | 'pdf')[];
  if (request.paper !== undefined && !((kind?.paper ?? []) as readonly string[]).includes(request.paper)) {
    throw new DocumentValueError('paper', `A ${profile.kind} is not drawn on "${request.paper}".`);
  }
  // The files for programs its add-on can make beside an original, of those there is a place for.
  const data = mode.as === 'original' || mode.as === 'check' ? (kind?.data ?? []).filter((one) => one === 'xml') : [];
  const paper = (request.paper ?? options.paper ?? kind?.paper[0] ?? 'a4') as string;
  const where: DocumentInstall = { installId: profile.installId, connectionId: profile.connectionId, ownerApp: profile.ownerApp };
  const settings = base.given?.settings ?? (await deps.settingsFor(profile.addOnKey, where));
  const business = base.given?.business ?? (await deps.business(profile.addOnKey, where));
  const wordsIn = async (of: string): Promise<{ words?: Record<string, string> }> => (base.given === undefined ? await wordsFor(deps.meta, profile.addOnKey, of) : base.given.words === null ? {} : { words: base.given.words });
  const values =
    request.values === undefined || Object.keys(request.values).length === 0
      ? undefined
      : typedValues(
          request.values,
          outline.slots,
          {
            kind: profile.kind,
            mapping: profile.mapping as ProfileMapping,
            requestValues: Array.isArray(options.requestValues) ? options.requestValues : [],
            literals: options.literals ?? {},
          },
          source.currency,
          source.timezone,
        );
  // A picture slot's picture, made from the row's own file once nothing else can stop the draw (`picture.ts`).
  let pictures: Record<string, MadePicture> = {};
  // What the register says the request filled: the slot ids, beside what was printed — and each picture as what it was, never its bytes.
  const recorded = (subject: typeof built.subject): Record<string, unknown> => {
    const kept = { ...recordedPictures(subject as unknown as Record<string, unknown>, pictures), ...(built.noCurrency ? { noCurrency: true } : {}), ...(mode.as === 'copy' ? { copy: true } : {}), ...(mode.as === 'ordinary' && mode.lost != null ? { originalMissing: mode.lost } : {}) };
    return values === undefined ? kept : { ...kept, requestValues: Object.keys(values).sort() };
  };

  /** A copy whose original still says what it printed: whom it is for is taken from there. Once its keeping time has cleared that, the record says it, as long as it is theirs. */
  const ofCopy = mode.as === 'copy' && (Object.keys((mode.of.subject?.['fields'] ?? {}) as object).length > 0 || base.credited === undefined || mode.of.claim?.holders?.issued === undefined || (await deps.holders?.wentOn(profile, { entity: source.entity }, mode.of.claim.holders)) !== false) ? mode.of : null;
  const customer = mode.as === 'ordinary' && base.customer !== undefined ? base.customer : await customerOf(deps, base, ofCopy === null ? request : { ...request, copyOf: true }, outline.slots, { locale, business });

  // Drawn for one reader, from tables a `withhold` covers: reused for that reader alone.
  const readerMark = withheldReaderMark(request.withhold, tables);
  const reuseKey = reuseKeyOf(profile, {
    // Only when sent: a key that always held them would miss every document
    // drawn before, and draw each one again under a new number.
    ...(values === undefined ? {} : { values }),
    ...(readerMark === null ? {} : { withheldFor: readerMark }),
    ...(mode.as === 'copy' ? { copyOf: mode.of.id } : {}),
    ...(customer.asked.length === 0 ? {} : { customer: customer.said }),
    pk: source.entity.pk,
    row: source.row,
    collections: source.collections,
    lookups: source.lookups,
    statement: source.statement ?? null,
    currency: source.currency,
    settings,
    business,
    locale,
    formats,
    paper,
  });
  if (request.reuse === true) {
    const stored = await documents.findReusable(profile.connectionId, reuseKey);
    // Never one drawn for whoever the row belonged to before, or from its draft: it may print all the same and not be theirs to open.
    if (stored !== null && (base.held == null || (await deps.holders!.forTheSame(profile, stored, source.entity.pk, base.held.after)))) return { status: 'rendered', document: stored, reused: true };
  }

  /*
   * The number the document prints: the row's own; else the number this
   * profile already gave this row — a document drawn again (a new language,
   * an edited row) is the same document, and carries its number rather than
   * taking a new one; else the register's next.
   */
  const sequences = documentSequencesRepo(deps.meta);
  const prefix = options.prefix ?? '';
  // A copy is its original's, whatever that one printed.
  const ownNumber = mode.as === 'copy' && source.ownNumber !== undefined ? (mode.of.number ?? source.ownNumber) : source.ownNumber;
  // A copy is its original's, whichever mapping that was drawn by.
  const carried = ownNumber !== undefined ? null : mode.as === 'copy' ? mode.of.number : await documents.numberFor(profile.id, source.entity);
  const series = mode.series ?? profile.id;
  // The table's own series starts past what the mapping gave before it had one.
  if (series !== profile.id && ownNumber === undefined && carried === null) {
    const before = await sequences.peek(profile.id);
    if (before > (await sequences.peek(series))) await sequences.raiseTo(series, before, at);
  }
  let number: string | null =
    ownNumber !== undefined ? ownNumber : (carried ?? `${prefix}${String(await sequences.peek(series))}`);
  // Drawn again, it is the same document: a slot it filled by default (the day it was made) stays as it was.
  // An original is of the moment its row was issued, whatever a draft of it was drawn on.
  const earlier = mode.as === 'original' && base.clock !== undefined ? null : mode.as === 'copy' ? mode.of : await documents.drawnFor(profile.id, source.entity);
  const drawnBefore = earlier?.subject?.['fields'];
  // What it printed went with its keeping time; the day it was first made did not.
  const firstMade = earlier === null || earlier.clearedAt === null ? null : mode.as === 'copy' ? earlier.createdAt : await documents.firstDrawnAt(profile.id, source.entity);

  // A slot that prints the record's pay link: asked once, and a failure to ask is no link.
  const asked =
    deps.payLinkFor !== undefined && outline.slots.some((slot) => slot.default === 'pay-link')
      ? await deps.payLinkFor(source.entity).catch(() => null)
      : null;
  const payLink = typeof asked === 'string' ? asked : (asked?.url ?? null);
  const payLinkExpiresAt = asked !== null && typeof asked === 'object' ? asked.expiresAt : null;

  pictures = await picturesFor({ meta: deps.meta, storage: deps.storage, view: schema, profile, slots: outline.slots, row: source.row, pk: source.entity.pk });
  const pictureValues = Object.fromEntries(Object.entries(pictures).map(([slot, made]) => [slot, made.value]));

  // A copy says of its customer what the record says today, but never names another than the original does.
  const { credited } = base;
  // A credit note says of them what the original it is written on says, and a copy of it what its own did.
  const ofCredited = credited !== undefined && ((mode.as === 'copy' && ofCopy !== null) || (mode.as !== 'copy' && mode.as !== 'ordinary' && credited.original !== null)) ? credited : null;
  const original =
    credited !== undefined ? (ofCredited === null ? null : mode.as === 'copy' ? mode.of : ofCredited.original) : mode.as === 'original' ? mode.namedAs : mode.as === 'copy' && mode.of.claim?.holders?.issued !== undefined && deps.holders !== undefined && (await deps.holders.wentOn(profile, { entity: source.entity }, mode.of.claim.holders)) !== false ? mode.of : null;
  let isUnnamed = false;
  const subjectFor = async (printed: string | null): Promise<BuiltSubject> => {
    const asRead = readSubject(printed);
    if (original === null) return asRead;
    const named = await namedAs(deps, profile, outline.slots, base.together, asRead, original, ofCredited);
    isUnnamed = named === null;
    return named ?? asRead;
  };
  const readSubject = (printed: string | null): BuiltSubject => {
    const asMapped = mappedSubject(printed);
    return { ...asMapped, subject: { ...asMapped.subject, fields: { ...asMapped.subject.fields, ...customer.said } }, missing: asMapped.missing.filter((id) => customer.said[id] === undefined) };
  };
  const mappedSubject = (printed: string | null) =>
    buildSubject({
      payLink,
      payLinkExpiresAt,
      pictures: pictureValues,
      slots: outline.slots,
      mapping: profile.mapping as ProfileMapping,
      row: source.row,
      collections: source.collections,
      lookups: source.lookups,
      ...(source.codePrefixes === undefined ? {} : { codePrefixes: source.codePrefixes }),
      // The values somebody typed into the mapping rather than pointing at a
      // column, and a statement's figures: both fill only slots nothing maps.
      // A request's own values fill only slots neither of those does (they
      // are refused over a typed one); a statement's figures are read from
      // the data, and stand over both.
      ...(options.literals === undefined && values === undefined && source.statement === undefined
        ? {}
        : { values: { ...(values ?? {}), ...(options.literals ?? {}), ...(source.statement?.fields ?? {}) } }),
      ...(source.statement === undefined ? {} : { collectionValues: source.statement.collections }),
      ...(drawnBefore === undefined || drawnBefore === null ? {} : { drawnBefore: drawnBefore as Record<string, unknown> }),
      ...(firstMade === null ? {} : { firstMade: new Date(firstMade).toISOString() }),
      now: { iso: new Date(base.clock ?? at).toISOString(), timezone: source.timezone },
      locale,
      currency: source.currency,
      business,
      entity: source.entity,
      number: printed,
    });
  let built = await subjectFor(number);
  if (mode.as !== 'check' && customer.asked.length > 0) {
    // A credit note that names nobody is no paper for the books. An original's row that went to somebody else since would name them.
    const theirs = (await personsSlots(deps, credited!.profile!, outline.slots, credited!.together)).map((slot) => slot.id);
    if (mode.as === 'original' && mode.holders !== null && Object.keys(customer.said).length > 0 && (await deps.holders?.wentOn(profile, { entity: source.entity }, mode.holders)) === true) isUnnamed = true;
    else if (!theirs.some((id) => built.subject.fields[id] !== undefined)) return { status: 'failed', document: null, error: `INVALID_SUBJECT: this ${profile.kind} does not say whom it is for: ${customer.asked.join(', ')} ${customer.asked.length === 1 ? 'is' : 'are'} not in its mapping. Map ${customer.asked.length === 1 ? 'it' : 'them'} in the app's document "${profile.kind}", as its document "${credited!.profile!.kind}" does.` };
  }

  if (request.ephemeral === true) {
    // Drawn for this one ask: the row's own number if it has one, never one taken from the register.
    const once = await subjectFor(ownNumber ?? null);
    if (once.missing.length > 0) return { status: 'failed', document: null, error: missingSlots('unmapped or empty', outline.slots, once.missing, source.currency) };
    let produced: unknown;
    try {
      produced = withinSize(await drawnWith((input) => provider.render(input), { kind: profile.kind, subject: once.subject, formats, paper, settings, ...(await wordsIn(once.subject.locale)) }));
    } catch (cause) {
      return { status: 'failed', document: null, error: cause instanceof Error ? cause.message : String(cause) };
    }
    if (!Array.isArray(produced)) return { status: 'failed', document: null, error: refusedWithout(source.currency, (produced as { code?: string }).code ?? 'INVALID_SUBJECT') };
    return { status: 'drawn', rendered: produced as RenderedDocument[], paper };
  }

  // Whom it is drawn for: an original for whose the row was when it was issued, any other for whose it is now.
  const holders = mode.as === 'original' ? mode.holders : base.held == null ? null : mode.as === 'copy' && mode.of.claim?.holders?.issued !== undefined ? mode.of.claim.holders : deps.holders!.stamp(base.held.before, base.held.after);
  const register = (held?: Held) =>
    documents.create(
      {
        profileId: profile.id,
        addOnKey: profile.addOnKey,
        kind: profile.kind,
        connectionId: profile.connectionId,
        entity: source.entity,
        subject: held === undefined ? recorded(built.subject) : { ...recorded(built.subject), held },
        locale,
        format: formats.includes('pdf') ? 'pdf' : 'html',
        requestedBy: request.requestedBy ?? null,
        actorKind: request.actorKind ?? 'system',
        jobId: request.jobId ?? null,
        reuseKey,
        ...(holders === null ? {} : { claim: { column: HOLDERS_KEPT, value: '', holders } }),
      },
      at,
    );
  if (mode.as === 'check') {
    const input = { kind: profile.kind, subject: built.subject, formats, paper, settings, ...(await wordsIn(locale)), original: originalWord(mode), ...(data.length === 0 ? {} : { data }) };
    const says = await provider.check!(input);
    return { status: 'checked', reasons: reasonsOf(says), hints: hintsOf(says) };
  }
  if (isUnnamed) {
    const says = await issuedElsewhere(deps.meta, source.ownNumber ?? number ?? '');
    return { status: 'failed', document: null, error: `HELD: ${says['en-US']!}`, held: { says, reasons: [] } };
  }
  // An original's row is written once its add-on has said that there is one: an answer of "none" leaves nothing behind.
  // Without what the document cannot be made without there is nothing to ask it about.
  if (mode.as === 'original' && built.missing.length > 0) {
    const error = missingSlots('unmapped or empty', outline.slots, built.missing, source.currency);
    return { status: 'failed', document: await documents.markFailed((await register()).id, error), error };
  }
  let document = mode.as === 'original' ? null : await register();

  if (built.missing.length > 0 && document !== null) {
    // The mapping did not cover a required slot, or this row has nothing in
    // the column it names. Either way the operator is the one who can fix it,
    // and the row names which slots so they do not have to guess.
    const error = missingSlots('unmapped or empty', outline.slots, built.missing, source.currency);
    return { status: 'failed', document: await documents.markFailed(document.id, error), error };
  }

  // 5 — render. A refusal is DATA and lands on the row.
  const word = mode.as === 'original' ? { original: originalWord(mode), ...(data.length === 0 ? {} : { data }) } : mode.as === 'copy' && provider.originals !== undefined ? { copy: true as const } : {};
  const draw = async (subject: typeof built.subject): Promise<{ produced: RenderedDocument[] } | { error: string; held?: Held }> => {
    let produced: unknown;
    try {
      produced = withinSize(await drawnWith((input) => provider.render(input), { kind: profile.kind, subject, formats, paper, settings, ...(await wordsIn(subject.locale)), ...word }));
    } catch (cause) {
      return { error: cause instanceof Error ? cause.message : String(cause) };
    }
    if (!Array.isArray(produced)) {
      const refusal = produced as { code?: string; detail?: string; dropped?: string[]; says?: unknown; reasons?: unknown };
      const says = refusal.code === 'HELD' ? saidOf(refusal.says) : null;
      if (says !== null) return { error: `HELD: ${refusal.detail ?? says['en-US']!}`, held: { says, reasons: reasonsOf(refusal.reasons), ...(mode.as === 'original' ? { open: openColumns(base, source, mode.parted ?? []) } : {}) } };
      return {
        error: refusedWithout(
          source.currency,
          [refusal.code ?? 'INVALID_SUBJECT', refusal.detail, (refusal.dropped ?? []).join(' ')].filter((part) => part !== undefined && part !== '').join(': '),
        ),
      };
    }
    // An XML nobody asked for is no part of the answer: neither its mark nor its number counts.
    return { produced: (produced as RenderedDocument[]).filter((one) => one.format !== 'xml' || data.includes('xml')) };
  };

  let drawn = await draw(built.subject);
  const refused = async (error: string, held?: Held): Promise<RenderOutcome> => {
    document ??= await register(held);
    return { status: 'failed', document: await documents.markFailed(document.id, error, held === undefined ? undefined : { ...recorded(built.subject), held }), error, ...(held === undefined ? {} : { held }) };
  };
  if ('error' in drawn) return await refused(drawn.error, drawn.held);
  const mark = mode.as === 'original' ? markOf(drawn.produced) : null;
  // The add-on's answer that this row has none (originals are off, or it was issued before they were on).
  if (mark === 'none') return 'no-original';
  if (mode.as === 'original' && mark === null) return await refused('INVALID_SUBJECT: the add-on marked an original in a way that cannot be read');
  document ??= await register();

  // 6 — the number, claimed only now that the draw succeeded.
  if (ownNumber === undefined && carried === null) {
    const claimed = `${prefix}${String(await sequences.claim(series, at))}`;
    if (claimed !== number) {
      // Another render took the peeked number: draw again with the one claimed.
      number = claimed;
      built = await subjectFor(number);
      drawn = await draw(built.subject);
      if ('error' in drawn) {
        return await refused(`${drawn.error} (number ${number} was claimed and is not reused)`, drawn.held);
      }
    }
  }

  // What it says it prints is its number everywhere: on the paper, in the register, in a mail.
  const printed = printedNumberOf(drawn.produced);
  if (printed === null) return await refused('INVALID_SUBJECT: the add-on gave a printed number that cannot be read');
  number = printed ?? number;
  // An original's number is its row's alone, for good; so is one the add-on made, as long as the other row is there.
  // It is held from here until the document is written: another one of this number, on any server, waits and then finds it.
  const hold = number !== null && (mode.as === 'original' || printed !== undefined) ? await holdNumber(deps, base, source.entity, number) : null;
  const giveBack = async (): Promise<void> => {
    if (hold !== null) await originalNumbersRepo(deps.meta).release(hold);
  };
  if (number !== null && hold !== null) {
    const taken = await takenBy(deps, base, source.entity, number).catch(async (error: unknown) => {
      await giveBack();
      throw error;
    });
    if (taken !== null) {
      await giveBack();
      const says = await numberTaken(deps.meta, number, taken.gone ? { at: taken.at, timezone: source.timezone } : null);
      return await refused(says['en-US']!, { says, reasons: [] });
    }
  }

  const stored = await storeRendered(deps, drawn.produced, source.entity, request.requestedBy ?? null, at, data).catch(async (error: unknown) => {
    await giveBack();
    throw error;
  });

  const drawnAs = {
    number,
    fileId: stored.pdf ?? null,
    htmlFileId: stored.html ?? null,
    format: stored.pdf !== undefined ? 'pdf' : 'html',
    subject: { ...recorded(built.subject), ...(printed === undefined ? {} : { number }), ...notMailedOf(drawn.produced) },
  };
  const { id: drawnId } = document;
  /** The register could not be told: its files go, unless it was told all the same and only the answer was lost. */
  const untold = async (error: unknown): Promise<never> => {
    const told = await documents.findById(drawnId).catch(() => undefined);
    if (told === null || (told !== undefined && filesOf(told).length === 0)) await dropFiles(deps, Object.values(stored));
    await giveBack().catch(() => undefined);
    throw error;
  };
  let done: DocumentRow | null;
  if (mode.as === 'original' && mark !== null) {
    done = await documents.markOriginal(drawnId, { ...drawnAs, xmlFileId: stored.xml ?? null, original: { key: mode.key, row: mode.row, ...mark }, ...(hold === null ? {} : { hold }) }, at).catch(untold);
    if (done === null) {
      // Another draw of this row was first: this one never was a document, and its answer is the other's.
      await giveBack();
      await dropFiles(deps, Object.values(stored));
      await documents.takeBack(document.id);
      const first = (await documents.originalsOf(profile.connectionId, source.entity)).find((one) => one.original?.key === mode.key);
      if (first === undefined) return { status: 'failed', document: null, error: 'the original of this row was made and taken back at the same moment; ask again' };
      return await handOut(deps, base, { ...request, reuse: true }, first);
    }
  } else {
    done = await documents.markRendered(drawnId, drawnAs, at).catch(untold);
    await giveBack();
  }
  // Whose it is, once it is drawn: a guest's own door shows it to that reader alone.
  // Merged into a claim it already carries, never in its place.
  if (readerMark !== null) {
    const claim = done?.claim ?? null;
    done = (await documents.stampClaim(document.id, claim === null ? { column: WITHHELD_FOR, value: readerMark, withheldFor: readerMark } : { ...claim, withheldFor: readerMark })) ?? done;
  }

  await audit.append(
    {
      actorKind: request.actorKind === 'user' ? 'user' : 'system',
      actorId: request.requestedBy ?? null,
      actorLabel: request.requestedBy ?? 'system',
      category: 'data',
      action: 'document.rendered',
      connectionId: profile.connectionId,
      entity: source.entity,
      changes: {
        after: { documentId: document.id, number, kind: profile.kind, profileId: profile.id, ...(mode.as === 'original' ? { original: true } : {}) },
      },
    },
    at,
  );

  /*
   * 8 — DELIVERY, after the audit row and after the number.
   *
   * Last on purpose. Every earlier step is what makes the document exist, and
   * this one is about what happens to it afterwards: an email that cannot be
   * built must not be able to unmake a document that was drawn correctly. So
   * `emailDocument` records its own outcome on the row and returns, and the
   * render is `rendered` either way.
   *
   * A mapping that names no address slot is not asking for an email at all, so
   * it is not consulted — the alternative would stamp `not-sent:no-address` on
   * every document from every mapping that never wanted one.
   */
  const deliver = (profile.deliver ?? {}) as DocumentDelivery;
  if (values !== undefined && deliver.emailSlot !== null && deliver.emailSlot !== undefined && deliver.emailSlot !== '') {
    // Drawn with a request’s values: a person settles it, as a stranger’s request is.
    await documents.markDelivery(document.id, 'pending-review');
    return { status: 'rendered', document: (await documents.findById(document.id)) ?? done! };
  }
  if (!(mode.as === 'original' && mode.quiet === true) && deliver.emailSlot !== null && deliver.emailSlot !== undefined && deliver.emailSlot !== '') {
    await emailDocument(
      {
        meta: deps.meta,
        runtime: deps.runtime,
        ...(deps.logger === undefined ? {} : { logger: deps.logger }),
        untold: deps.untold,
      },
      { document: done!, profile },
    );
    return { status: 'rendered', document: (await documents.findById(document.id)) ?? done! };
  }

  return { status: 'rendered', document: done! };
}

// --- the request-shaped intent -----------------------------------------

export interface IntentRequest {
  /** Which kind to draw. The provider is resolved from it — see below. */
  kind: string;
  locale?: string | undefined;
  fields: Readonly<Record<string, unknown>>;
  collections: Readonly<Record<string, readonly Readonly<Record<string, unknown>>[]>>;
  /** The connection whose currency and number sequence this borrows. */
  connectionId: string | null;
  /** Stamped LAST, so a failure leaves no claimable row. */
  claim?: { column: string; value: string; keyId?: string | undefined } | undefined;
  requestedBy?: string | null;
  actorKind?: string;
}

/**
 * Draw a document from VALUES, with no mapping and no source row.
 *
 * ─── WHAT THE CALLER MAY NOT SET ───────────────────────────────────────────
 *
 * `business`, `now`, `currency`, `entity` and `number` are stamped here, from
 * settings and the connection. That list is the whole reason this function
 * exists instead of the public route calling `buildSubject` itself: a door that
 * let a stranger choose the letterhead and the clock is a way to put their text
 * under the operator's name, on the operator's SMTP (0.3 trap 17).
 *
 * ─── AND WHY `delivery` STARTS `pending-review` ────────────────────────────
 *
 * D15: an inline-request intent never auto-emails. A person settles it from
 * Studio or the record page. The row is written that way here rather than by
 * the route, so every producer of an intent inherits it.
 */
export async function renderIntent(
  deps: RenderDeps,
  request: IntentRequest,
): Promise<RenderOutcome> {
  const now = deps.now ?? Date.now;
  const at = now();
  const documents = documentsRepo(deps.meta);

  /*
   * The provider is resolved from the KIND, because an intent has no profile to
   * carry `add_on_key`. Exactly one provider must offer it: zero is a
   * deployment that cannot draw this, and two is a question only a human can
   * answer — drawing with whichever loaded first would make the document depend
   * on install order.
   */
  const state = deps.runtime();
  const offering =
    state === null
      ? []
      : providersFor(state, DOCUMENT_RENDER_CONTRACT, DOCUMENT_RENDER_VERSION)
          .map((entry) => ({ addOnKey: entry.addOnKey, provider: renderingProviderOf(entry.module) }))
          .filter((row) => row.provider !== null && row.provider.kinds().some((k) => k.id === request.kind));
  if (offering.length !== 1) {
    return { status: 'skipped', reason: offering.length === 0 ? 'provider-missing' : 'kind-ambiguous' };
  }
  const { addOnKey, provider } = offering[0]!;

  const locale = documentLocale(request.locale, undefined);
  const facts = (await deps.connectionFacts?.(request.connectionId)) ?? {
    currency: null,
    timezone: 'UTC',
  };
  const outline = provider!.describe(request.kind);
  const built = buildSubject({
    slots: outline.slots,
    // No mapping AT ALL: every value is the caller's, and every value goes
    // through the outline's own coercion before it reaches a provider.
    mapping: {},
    row: {},
    values: request.fields,
    collectionValues: request.collections,
    now: { iso: new Date(at).toISOString(), timezone: facts.timezone },
    locale,
    currency: facts.currency,
    business: await deps.business(addOnKey, { installId: null, connectionId: request.connectionId }),
    entity: null,
    number: null,
  });

  const kind = provider!.kinds().find((entry) => entry.id === request.kind);
  const formats = (kind?.formats ?? ['html']) as ('html' | 'pdf')[];
  const paper = (kind?.paper[0] ?? 'a4') as string;

  const document = await documents.create(
    {
      profileId: null,
      addOnKey,
      kind: request.kind,
      connectionId: request.connectionId,
      entity: null,
      subject: { ...(built.subject as unknown as Record<string, unknown>), ...(built.noCurrency ? { noCurrency: true } : {}) },
      locale,
      format: formats.includes('pdf') ? 'pdf' : 'html',
      requestedBy: request.requestedBy ?? null,
      actorKind: request.actorKind ?? 'api-key',
      jobId: null,
    },
    at,
  );

  if (built.missing.length > 0) {
    const error = missingSlots('missing', outline.slots, built.missing, facts.currency);
    return { status: 'failed', document: await documents.markFailed(document.id, error), error };
  }

  let produced: unknown;
  try {
    const answer = await drawnWith((input) => provider!.render(input), {
      kind: request.kind,
      subject: built.subject,
      settings: await deps.settingsFor(addOnKey, { installId: null, connectionId: request.connectionId }),
      formats,
      paper,
      ...(await wordsFor(deps.meta, addOnKey, built.subject.locale)),
    });
    produced = withinSize(answer);
  } catch (cause) {
    const error = cause instanceof Error ? cause.message : String(cause);
    return { status: 'failed', document: await documents.markFailed(document.id, error), error };
  }
  if (!Array.isArray(produced)) {
    const refusal = produced as { code?: string; detail?: string };
    const error = refusedWithout(facts.currency, [refusal.code ?? 'INVALID_SUBJECT', refusal.detail].filter(Boolean).join(': '));
    return { status: 'failed', document: await documents.markFailed(document.id, error), error };
  }

  const stored = await storeRendered(deps, produced as RenderedDocument[], null, request.requestedBy ?? null, at);

  /*
   * D11's profile-less sequence key. A number is still minted — an issued
   * document without one is not identifiable in a conversation — but it counts
   * on its own series rather than borrowing a mapping's.
   */
  const claimed = await documentSequencesRepo(deps.meta).claim(
    `intent:${addOnKey}:${request.kind}:${request.connectionId ?? 'none'}`,
    at,
  );

  const done = await documents.markRendered(
    document.id,
    {
      number: String(claimed),
      fileId: stored.pdf ?? null,
      htmlFileId: stored.html ?? null,
      format: stored.pdf !== undefined ? 'pdf' : 'html',
    },
    at,
  );

  // D15 — never auto-emailed. A person settles it.
  await documents.markDelivery(document.id, 'pending-review');

  /*
   * The CLAIM, last. A row that failed to draw must not be claimable: stamping
   * it first would leave a `failed` document a customer can list, and "your
   * invoice could not be made" is a sentence the operator should say, not a
   * status a stranger discovers.
   */
  if (request.claim !== undefined) {
    // Whom it was drawn for, kept beside the claim that asked for it.
    const drawnFor = (await documents.findById(document.id))?.claim?.withheldFor;
    await documents.stampClaim(document.id, drawnFor === undefined ? request.claim : { ...request.claim, withheldFor: drawnFor });
  }

  return { status: 'rendered', document: (await documents.findById(document.id)) ?? done! };
}
