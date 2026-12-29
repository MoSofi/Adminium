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
  documentProfilesRepo,
  filesRepo,
  newId,
  type DocumentProfile,
  type DocumentRow,
  type MetaDb,
  type RecordRef,
} from '@adminium/meta';

import { packageScope, packageWords } from '../i18n/label-for.js';

import type { RecordFilter } from '../crud/filters.js';
import type { FileStore } from '../files/store.js';
import { providerByKey, providersFor, type AddOnRuntimeState } from '../add-ons/runtime.js';
import type { EmailLogger } from '../email/send.js';
import { AppError } from '../errors.js';
import { withholdRulesOf, type TableWithholds, type WithholdReader } from '../public-api/withhold.js';
import { withholdsOn } from '../public-api/withholds-on.js';
import type { DocumentHoldersAsk } from './holders.js';
import { ownedDocumentOff } from './app-documents.js';
import { drawnWith, NO_CURRENCY, refusedWithout } from './currency.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import { moneyCodeOf } from './money-code.js';
import { emailDocument, type DocumentDelivery } from './deliver.js';
import {
  DOCUMENT_RENDER_CONTRACT,
  DOCUMENT_RENDER_VERSION,
  renderingProviderOf,
} from './provider.js';
import type { StatementPeriod, StatementRead } from './statement.js';
import { picturesFor, recordedPictures, type MadePicture } from './picture.js';
import { buildSubject, coerceSlot, mappedTables, type ProfileMapping, type SubjectSlot } from './subject.js';
import { sameValue } from '../crud/write-values.js';

/**
 * What a public reader may read of one table: a filter, nothing (the table
 * whole), or a narrowing already built — rows visible only with a parent,
 * which no single-table filter can say.
 */
export type ReadFilter = RecordFilter | null | ((query: unknown) => unknown);

export { DOCUMENT_RENDER_CONTRACT, DOCUMENT_RENDER_VERSION };

/** A rendered document as the contract returns it. */
interface RenderedDocument {
  format: 'html' | 'pdf';
  filename: string;
  mediaType: string;
  bytes: Uint8Array;
  locale: string;
  warnings: readonly string[];
}


/** Which install of an add-on a document is drawn by: named on its profile, else the one on its database. */
export interface DocumentInstall {
  installId: string | null;
  connectionId: string | null;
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

/** The register's mark on a document drawn for one reader (`claim.column`): never a column name, so never a claim a session makes. */
export const WITHHELD_FOR = '$withheld-for';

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
  | { status: 'failed'; document: DocumentRow | null; error: string };

/** A document drawn and kept nowhere: the bytes, for whoever asked, this once — or why there are none. */
export type EphemeralOutcome = { status: 'drawn'; rendered: RenderedDocument[]; paper: string } | { status: 'skipped'; reason: string } | { status: 'failed'; error: string };

const MIME = { html: 'text/html; charset=utf-8', pdf: 'application/pdf' } as const;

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
): Promise<Partial<Record<'html' | 'pdf', string>>> {
  const files = filesRepo(deps.meta);
  const stored: Partial<Record<'html' | 'pdf', string>> = {};
  for (const rendered of produced) {
    const fileId = newId('file');
    const mime = rendered.mediaType || MIME[rendered.format];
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

export async function renderDocument(deps: RenderDeps, request: RenderRequest): Promise<RenderOutcome> {
  const outcome = await renderCore(deps, { ...request, ephemeral: false });
  if (outcome.status === 'drawn') throw new Error('a stored render answered bytes');
  return outcome;
}

/**
 * DRAW IT AND KEEP NOTHING: no register row, no number taken, no stored
 * bytes. The one way a document that prints a money code is drawn. Whoever
 * calls has already decided the asker may have it.
 */
export async function renderEphemeral(deps: RenderDeps, request: RenderRequest): Promise<EphemeralOutcome> {
  const outcome = await renderCore(deps, { ...request, ephemeral: true, reuse: false });
  if (outcome.status === 'rendered') throw new Error('a draw that keeps nothing answered a stored document');
  return outcome.status === 'failed' ? { status: 'failed', error: outcome.error } : outcome;
}

async function renderCore(
  deps: RenderDeps,
  request: RenderRequest,
): Promise<RenderOutcome | Extract<EphemeralOutcome, { status: 'drawn' }>> {
  const now = deps.now ?? Date.now;
  const at = now();
  const profiles = documentProfilesRepo(deps.meta);
  const documents = documentsRepo(deps.meta);
  const audit = auditRepo(deps.meta);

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
  const tables = mappedTables(profile.mapping as ProfileMapping, profile.table);
  /*
   * A document the profile emails out goes to an address a slot holds, which
   * names no person the document knows: drawn for nobody, so a row that
   * changed hands (a ticket sent on) is printed without what its holder alone
   * reads. Drawn for a reader, it is that reader's.
   */
  const mailsOut = typeof (profile.deliver as DocumentDelivery | null)?.emailSlot === 'string' && (profile.deliver as DocumentDelivery).emailSlot !== '';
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
      locale: documentLocale(request.locale, (profile.options as { locale?: string }).locale),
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
  const holding = before === null ? null : await whose();
  // A document for some rows only (a receipt for money taken): any other row has none, through every door.
  const forRows = (profile.options as { where?: { column: string; in: unknown[] } }).where;
  if (forRows !== undefined && !forRows.in.some((value) => sameValue(value, source!.row[forRows.column]))) {
    return { status: 'skipped', reason: 'not-for-row' };
  }

  // A document that prints a money code is kept nowhere: drawn only by the door that keeps nothing.
  // (Read from the same stored schema the source was just read through: with none, there was no row to draw.)
  const schema = await loadSnapshotView(deps.meta, profile.connectionId).catch(() => null);
  const moneyCode = schema === null ? null : moneyCodeOf(schema, profile);
  if (moneyCode !== null && request.ephemeral !== true) {
    return { status: 'failed', document: null, error: `a ${profile.kind} prints a code that is shown once: it is printed when asked for, and kept nowhere` };
  }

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
  const paper = (request.paper ?? options.paper ?? kind?.paper[0] ?? 'a4') as string;
  const where: DocumentInstall = { installId: profile.installId, connectionId: profile.connectionId };
  const settings = await deps.settingsFor(profile.addOnKey, where);
  const business = await deps.business(profile.addOnKey, where);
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
    const kept = { ...recordedPictures(subject as unknown as Record<string, unknown>, pictures), ...(built.noCurrency ? { noCurrency: true } : {}) };
    return values === undefined ? kept : { ...kept, requestValues: Object.keys(values).sort() };
  };

  // Drawn for one reader, from tables a `withhold` covers: reused for that reader alone.
  const readerMark = withheldReaderMark(request.withhold, tables);
  const reuseKey = reuseKeyOf(profile, {
    // Only when sent: a key that always held them would miss every document
    // drawn before, and draw each one again under a new number.
    ...(values === undefined ? {} : { values }),
    ...(readerMark === null ? {} : { withheldFor: readerMark }),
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
    if (stored !== null && (holding === null || (await deps.holders!.forTheSame(profile, stored, source.entity.pk, holding)))) return { status: 'rendered', document: stored, reused: true };
  }

  /*
   * The number the document prints: the row's own; else the number this
   * profile already gave this row — a document drawn again (a new language,
   * an edited row) is the same document, and carries its number rather than
   * taking a new one; else the register's next.
   */
  const sequences = documentSequencesRepo(deps.meta);
  const prefix = options.prefix ?? '';
  const ownNumber = source.ownNumber;
  const carried = ownNumber === undefined ? await documents.numberFor(profile.id, source.entity) : null;
  let number: string | null =
    ownNumber !== undefined ? ownNumber : (carried ?? `${prefix}${String(await sequences.peek(profile.id))}`);
  // Drawn again, it is the same document: a slot it filled by default (the day it was made) stays as it was.
  const drawnBefore = (await documents.drawnFor(profile.id, source.entity))?.subject?.['fields'];

  // A slot that prints the record's pay link: asked once, and a failure to ask is no link.
  const asked =
    deps.payLinkFor !== undefined && outline.slots.some((slot) => slot.default === 'pay-link')
      ? await deps.payLinkFor(source.entity).catch(() => null)
      : null;
  const payLink = typeof asked === 'string' ? asked : (asked?.url ?? null);
  const payLinkExpiresAt = asked !== null && typeof asked === 'object' ? asked.expiresAt : null;

  pictures = await picturesFor({ meta: deps.meta, storage: deps.storage, view: schema, profile, slots: outline.slots, row: source.row, pk: source.entity.pk });
  const pictureValues = Object.fromEntries(Object.entries(pictures).map(([slot, made]) => [slot, made.value]));

  const subjectFor = (printed: string | null) =>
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
      now: { iso: new Date(at).toISOString(), timezone: source.timezone },
      locale,
      currency: source.currency,
      business,
      entity: source.entity,
      number: printed,
    });
  let built = subjectFor(number);

  if (request.ephemeral === true) {
    // Drawn for this one ask: the row's own number if it has one, never one taken from the register.
    const once = subjectFor(ownNumber ?? null);
    if (once.missing.length > 0) return { status: 'failed', document: null, error: missingSlots('unmapped or empty', outline.slots, once.missing, source.currency) };
    let produced: unknown;
    try {
      produced = await drawnWith((input) => provider.render(input), { kind: profile.kind, subject: once.subject, formats, paper, settings, ...(await wordsFor(deps.meta, profile.addOnKey, once.subject.locale)) });
    } catch (cause) {
      return { status: 'failed', document: null, error: cause instanceof Error ? cause.message : String(cause) };
    }
    if (!Array.isArray(produced)) return { status: 'failed', document: null, error: refusedWithout(source.currency, (produced as { code?: string }).code ?? 'INVALID_SUBJECT') };
    return { status: 'drawn', rendered: produced as RenderedDocument[], paper };
  }

  const document = await documents.create(
    {
      profileId: profile.id,
      addOnKey: profile.addOnKey,
      kind: profile.kind,
      connectionId: profile.connectionId,
      entity: source.entity,
      subject: recorded(built.subject),
      locale,
      format: formats.includes('pdf') ? 'pdf' : 'html',
      requestedBy: request.requestedBy ?? null,
      actorKind: request.actorKind ?? 'system',
      jobId: request.jobId ?? null,
      reuseKey,
      ...(before === null || holding === null ? {} : { claim: { column: HOLDERS_KEPT, value: '', holders: deps.holders!.stamp(before, holding) } }),
    },
    at,
  );

  if (built.missing.length > 0) {
    // The mapping did not cover a required slot, or this row has nothing in
    // the column it names. Either way the operator is the one who can fix it,
    // and the row names which slots so they do not have to guess.
    const error = missingSlots('unmapped or empty', outline.slots, built.missing, source.currency);
    return { status: 'failed', document: await documents.markFailed(document.id, error), error };
  }

  // 5 — render. A refusal is DATA and lands on the row.
  const draw = async (subject: typeof built.subject): Promise<{ produced: RenderedDocument[] } | { error: string }> => {
    let produced: unknown;
    try {
      produced = await drawnWith((input) => provider.render(input), { kind: profile.kind, subject, formats, paper, settings, ...(await wordsFor(deps.meta, profile.addOnKey, subject.locale)) });
    } catch (cause) {
      return { error: cause instanceof Error ? cause.message : String(cause) };
    }
    if (!Array.isArray(produced)) {
      const refusal = produced as { code?: string; detail?: string; dropped?: string[] };
      return {
        error: refusedWithout(
          source.currency,
          [refusal.code ?? 'INVALID_SUBJECT', refusal.detail, (refusal.dropped ?? []).join(' ')].filter((part) => part !== undefined && part !== '').join(': '),
        ),
      };
    }
    return { produced: produced as RenderedDocument[] };
  };

  let drawn = await draw(built.subject);
  if ('error' in drawn) {
    return { status: 'failed', document: await documents.markFailed(document.id, drawn.error), error: drawn.error };
  }

  // 6 — the number, claimed only now that the draw succeeded.
  if (ownNumber === undefined && carried === null) {
    const claimed = `${prefix}${String(await sequences.claim(profile.id, at))}`;
    if (claimed !== number) {
      // Another render took the peeked number: draw again with the one claimed.
      number = claimed;
      built = subjectFor(number);
      drawn = await draw(built.subject);
      if ('error' in drawn) {
        const error = `${drawn.error} (number ${number} was claimed and is not reused)`;
        return { status: 'failed', document: await documents.markFailed(document.id, error), error };
      }
    }
  }

  const stored = await storeRendered(deps, drawn.produced, source.entity, request.requestedBy ?? null, at);

  let done = await documents.markRendered(
    document.id,
    {
      number,
      fileId: stored.pdf ?? null,
      htmlFileId: stored.html ?? null,
      format: stored.pdf !== undefined ? 'pdf' : 'html',
      subject: recorded(built.subject),
    },
    at,
  );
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
        after: { documentId: document.id, number, kind: profile.kind, profileId: profile.id },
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
  if (deliver.emailSlot !== null && deliver.emailSlot !== undefined && deliver.emailSlot !== '') {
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
    produced = await drawnWith((input) => provider!.render(input), {
      kind: request.kind,
      subject: built.subject,
      settings: await deps.settingsFor(addOnKey, { installId: null, connectionId: request.connectionId }),
      formats,
      paper,
      ...(await wordsFor(deps.meta, addOnKey, built.subject.locale)),
    });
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
