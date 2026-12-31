// SPDX-License-Identifier: MIT
/**
 * documentsRepo — adminium_documents (wave 0031).
 *
 * THE REGISTER: what was issued, frozen. Not `adminium_invoice_documents`,
 * which holds what a person typed and can edit again. A row here carries the
 * whole `subject` it was rendered from, so the document stays what it was
 * after the source row is edited, archived or deleted — which is the only
 * behaviour an issued document can have.
 *
 * ─── REDACTION IS A READ MODE, NOT A SECOND QUERY ──────────────────────────
 *
 * A document's `subject` is a frozen copy of somebody's data: a customer's
 * name, their address, what they bought and what it cost. Whether a caller
 * may see that depends on grants over the tables the profile MAPPED — which
 * this repo cannot resolve, because grants live in RBAC and mapped tables
 * live in the profile.
 *
 * So the repo does not decide. It offers `redacted: true` on every read, and
 * the route resolves the grants and asks for the mode it is entitled to. That
 * split matters: a repo that took a caller and resolved grants itself would
 * be a second RBAC implementation, and a repo that always returned everything
 * would leave redaction to whichever route remembered.
 *
 * A REDACTED ROW IS STILL A ROW. It keeps its id, kind, number, status,
 * delivery and timestamps and loses `subject`, `entity` and `claim`. That is
 * deliberate: "three invoices were issued for this order, and you may not read
 * them" is useful and true, while hiding their existence would make the record
 * page lie about what happened.
 *
 * ─── THE ORIGINAL ──────────────────────────────────────────────────────────
 *
 * An issued row may have ONE original: the document that is handed out for
 * ever, whatever happens to the row afterwards. `original_key` is unique, so
 * the database decides which of two draws that ran at once is it. A copy
 * drawn later is an ordinary document, and never stands in its place.
 */

import type { Kysely, Selectable } from 'kysely';

import type { MetaDb } from '../connect.js';
import { newId } from '../ids.js';
import { AUDIT_ENTITY_KEY_MAX, type RecordRef } from '../schema/json-payloads.js';
import type { AdminiumDocumentsTable, MetaDB } from '../schema/tables.js';
import type { NumberHold } from './original-numbers.js';
import { affected, inIdOrder, isDuplicateKeyError, packJson, readJson, readJsonOrNull } from './util.js';

export type DocumentStatus = 'rendered' | 'failed' | 'voided' | 'skipped';

/**
 * What stands between a profile's id and the hash in the reuse key of a
 * document drawn with a request's own values (`<profile>:asked:<hash>`, where
 * every other key is `<profile>:<hash>`). Such a document is that request's,
 * and `drawnFor` never hands it to a later draw.
 */
export const ASKED_KEY_MARK = ':asked:';

export interface DocumentRow {
  id: string;
  profileId: string | null;
  addOnKey: string;
  kind: string;
  connectionId: string | null;
  /** Null for a request-shaped intent, and null on a REDACTED read. */
  entity: RecordRef | null;
  entityTable: string | null;
  entityId: string | null;
  /** The frozen subject. Absent on a redacted read — never an empty object. */
  subject: Record<string, unknown> | null;
  number: string | null;
  fileId: string | null;
  htmlFileId: string | null;
  /** The file for programs beside an original (an e-invoice's XML); null for every other document. */
  xmlFileId: string | null;
  locale: string;
  format: string;
  status: DocumentStatus;
  error: string | null;
  delivery: string | null;
  sentAt: number | null;
  jobId: string | null;
  requestedBy: string | null;
  actorKind: string;
  claim: DocumentClaim | null;
  renderedAt: number | null;
  voidedAt: number | null;
  voidReason: string | null;
  createdAt: number;
  /** Profile, row, a hash of its values and any period: what makes a render reusable. */
  reuseKey: string | null;
  /** The row's original, and what kind of one; null for every ordinary document. */
  original: DocumentOriginal | null;
  /** Drawn as a copy, while the row had an original. */
  copy: boolean;
  /** When its keeping time ended: its files and what it printed are gone, and `subject` holds its day, currency and amounts alone. */
  clearedAt: number | null;
  /** True when this read withheld `subject`, `entity` and `claim`. */
  redacted: boolean;
}

export interface DocumentOriginal {
  /** What it is the original of; null once that was let go of (the table it was made from is gone). */
  key: string | null;
  /** `zugferd`, `pdf`, … */
  format: string;
  /** `en16931`, … */
  profile: string | null;
  /** Which row it belongs to, beside its key (`documents/originals.ts` in the server); null where nothing was known. */
  row: string | null;
}

/** The mark of an original whose row is gone: a row made again under its key is another one. */
export const ENDED_ROW = '{"ended":true}';

/** Eight years, counted from the end of the year: how long an issued invoice is kept by law. */
const ORIGINAL_YEARS = 8;

/**
 * The moment an original may go: the end of the eighth year after the year
 * it was made. The year is the one it is anywhere on earth, so no time zone
 * shortens it.
 */
export function originalKeptUntil(madeAt: number): number {
  const year = new Date(madeAt + 14 * 3_600_000).getUTCFullYear();
  return Date.UTC(year + ORIGINAL_YEARS + 1, 0, 1) + 12 * 3_600_000;
}

/** The register's mark on a document drawn for one reader (`claim.column`): never a column name, so never a claim a session makes. */
export const WITHHELD_FOR = '$withheld-for';

/** Stands for the reader of a cleared document that was drawn for one: no reader's mark is this. */
const NOBODYS = '$cleared';

/**
 * Who may read an intent document through the public surface: the claim's
 * column and value, and (since documents were scoped to their key) the
 * publishable key that asked for it. A claim written before then has no
 * `keyId`, and the route decides what that means.
 */
export interface DocumentClaim {
  column: string;
  value: string;
  keyId?: string | undefined;
  /** The identity (the resource) the claim was made through. */
  ref?: string | undefined;
  /** Who a document of rows a `withhold` covers was drawn for: `''` nobody, else the reader's table and key. */
  withheldFor?: string | undefined;
  /** Whom a document of a row was drawn for, by each way the row's customers read it; absent on one from before it was kept. */
  holders?: DocumentHolders | undefined;
}

/**
 * Whom a document's row belonged to when it was drawn, under each reading of
 * it (`documents/holders.ts` in the server names them): the people it was
 * theirs, each as a hash with `salt`, and none where that reading did not show
 * the row — a draft.
 */
export interface DocumentHolders {
  salt: string;
  by: Record<string, string[]>;
  /**
   * An original, which is made once: whose its row was when it was issued,
   * whether or not customers were shown it. `by` then names each way to the
   * row's people without its conditions; `to` is the one column its app names
   * for whom the row is for (`table`: a person's, by their key, else it holds
   * an address; `via`: it stands on the row this column leads to; `of`: of a
   * credit note, the column that leads to its document, whose word it is), what it
   * held (`is`), and what the row's own column held (`held`), both as hashes,
   * empty for nothing. No `to`: the app names none. A copy of an original, and
   * what cancels it, carry the same as that one.
   */
  issued?: { to?: { column: string; via?: string | undefined; of?: string | undefined; table?: string | undefined; is: string; held: string } | undefined } | undefined;
}

/** The claim column of a document that carries only {@link DocumentHolders}: never a column name, so never a claim a session makes. */
export const HOLDERS_KEPT = '$holders';

/** Documents of reached rows read a time: each carries its whole subject. */
const ROWS_PAGE = 100;

/** Where a page of a claim's documents ends: the last row's time and id. */
export interface DocumentCursor {
  createdAt: number;
  id: string;
}

/** The 0016 clamp, applied on the WRITE side and again on the query side. */
export function clampKey(value: string): string {
  return value.length > AUDIT_ENTITY_KEY_MAX ? value.slice(0, AUDIT_ENTITY_KEY_MAX) : value;
}

/**
 * A stable string for a `RecordRef`'s primary key.
 *
 * SORTED BY KEY, because `jsonb` reorders object keys on PostgreSQL and MySQL
 * and a composite pk read back from one dialect would not match the same row's
 * key written on another. That is not hypothetical — it is a defect this
 * repository has already met once — so the ordering is imposed here rather
 * than inherited from whatever the driver hands back.
 */
export function entityKeyOf(pk: Readonly<Record<string, unknown>>): string {
  const parts = Object.keys(pk)
    .sort()
    .map((column) => `${column}=${String(pk[column])}`);
  return clampKey(parts.join('|'));
}

/** What the register still says of a document whose keeping time is over: when it was made, its currency and its amounts. Every text it printed is gone. */
function clearedSubject(subject: Record<string, unknown> | null): Record<string, unknown> {
  const { now, locale, currency, number, copy } = subject ?? {};
  const fields = Object.fromEntries(Object.entries((subject?.['fields'] as Record<string, unknown> | null | undefined) ?? {}).filter(([, value]) => typeof value === 'number'));
  return { ...(now === undefined ? {} : { now }), ...(locale === undefined ? {} : { locale }), ...(currency === undefined ? {} : { currency }), ...(number === undefined ? {} : { number }), fields, collections: {}, ...(copy === true ? { copy } : {}) };
}

function hydrate(row: Selectable<AdminiumDocumentsTable>, redacted: boolean): DocumentRow {
  const subject = readJson<Record<string, unknown>>(row.subject);
  return {
    id: row.id,
    profileId: row.profileId,
    addOnKey: row.addOnKey,
    kind: row.kind,
    connectionId: row.connectionId,
    entity: redacted ? null : readJsonOrNull<RecordRef>(row.entity),
    entityTable: row.entityTable,
    entityId: row.entityId,
    subject: redacted ? null : subject,
    number: row.number,
    fileId: row.fileId,
    htmlFileId: row.htmlFileId,
    xmlFileId: row.xmlFileId ?? null,
    locale: row.locale,
    format: row.format,
    status: row.status as DocumentStatus,
    error: row.error,
    delivery: row.delivery,
    sentAt: row.sentAt,
    jobId: row.jobId,
    requestedBy: row.requestedBy,
    actorKind: row.actorKind,
    claim: redacted ? null : readJsonOrNull<DocumentClaim>(row.claim),
    renderedAt: row.renderedAt,
    voidedAt: row.voidedAt,
    voidReason: row.voidReason,
    createdAt: row.createdAt,
    reuseKey: row.reuseKey,
    original: row.originalFormat == null ? null : { key: row.originalKey, format: row.originalFormat, profile: row.originalProfile, row: row.originalRow ?? null },
    copy: (subject as Record<string, unknown> | null)?.['copy'] === true,
    clearedAt: row.clearedAt ?? null,
    redacted,
  };
}

export interface CreateDocumentInput {
  profileId: string | null;
  addOnKey: string;
  kind: string;
  connectionId: string | null;
  entity: RecordRef | null;
  subject: Record<string, unknown>;
  locale: string;
  format: string;
  requestedBy?: string | null | undefined;
  actorKind?: string | undefined;
  jobId?: string | null | undefined;
  claim?: DocumentClaim | null | undefined;
  delivery?: string | null | undefined;
  reuseKey?: string | null | undefined;
  /** The install of the add-on that renders it (wave 0076). */
  installId?: string | null | undefined;
}

/** Optional fields carry `| undefined`; see `CreateDocumentProfileInput`. */
export interface ListDocumentsFilter {
  entityTable?: string | undefined;
  entityId?: string | undefined;
  profileId?: string | undefined;
  addOnKey?: string | undefined;
  /** Claim-visible rows only — the public surface's read. */
  claim?: { column: string; value: string } | undefined;
  requestedBy?: string | undefined;
  limit?: number | undefined;
}

export function documentsRepo(meta: MetaDb) {
  const db = meta.db as unknown as Kysely<MetaDB>;

  async function findById(id: string, opts: { redacted?: boolean } = {}): Promise<DocumentRow | null> {
    const row = await db
      .selectFrom('adminium_documents')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst();
    return row === undefined ? null : hydrate(row, opts.redacted ?? false);
  }

  /**
   * Whole rows for ids a sorted read found, in its order. Every sorted read
   * here sorts ids alone and fetches the rows after: a document carries its
   * whole subject (an invoice's lines, a statement's rows), and a sort that
   * carries one larger than MySQL's sort buffer fails the whole read
   * (`inIdOrder`).
   */
  async function byIds(found: readonly { id: string }[]): Promise<Selectable<AdminiumDocumentsTable>[]> {
    const ids = found.map((row) => row.id);
    if (ids.length === 0) return [];
    return inIdOrder(ids, await db.selectFrom('adminium_documents').selectAll().where('id', 'in', ids).execute());
  }

  async function list(
    filter: ListDocumentsFilter = {},
    opts: { redacted?: boolean } = {},
  ): Promise<DocumentRow[]> {
    let query = db.selectFrom('adminium_documents').select('id');
    if (filter.entityTable !== undefined) {
      query = query.where('entityTable', '=', clampKey(filter.entityTable));
    }
    if (filter.entityId !== undefined) query = query.where('entityId', '=', clampKey(filter.entityId));
    if (filter.profileId !== undefined) query = query.where('profileId', '=', filter.profileId);
    if (filter.addOnKey !== undefined) query = query.where('addOnKey', '=', filter.addOnKey);
    if (filter.requestedBy !== undefined) query = query.where('requestedBy', '=', filter.requestedBy);

    const rows = await byIds(
      await query
        .orderBy('createdAt', 'desc')
        .limit(Math.min(filter.limit ?? 100, 500))
        .execute(),
    );

    const hydrated = rows.map((row) => hydrate(row, opts.redacted ?? false));
    if (filter.claim === undefined) return hydrated;

    /*
     * THE CLAIM MATCH IS DONE IN MEMORY, ON PURPOSE.
     *
     * A claim lives inside a json column, and matching it in SQL would mean a
     * json path expression written three ways for three dialects — the exact
     * portability trap the sequence's CAS avoided. The set being filtered is
     * already bounded by the query above, and a public caller's claim is one
     * value, so the cost is a scan of at most `limit` rows.
     *
     * The claim is read from the UNREDACTED row regardless of the read mode:
     * a caller that may not see the subject can still be the owner of the
     * claim, which is exactly the public surface's case.
     */
    const wanted = filter.claim;
    return hydrated.filter((_, at) => {
      const claim = readJsonOrNull<DocumentClaim>(rows[at]!.claim);
      return claim !== null && claim.column === wanted.column && claim.value === wanted.value;
    });
  }

  async function create(input: CreateDocumentInput, at = Date.now()): Promise<DocumentRow> {
    const entityTable = input.entity === null ? null : clampKey(input.entity.table);
    const entityId = input.entity === null ? null : entityKeyOf(input.entity.pk);
    const row = {
      id: newId('doc'),
      profileId: input.profileId,
      addOnKey: input.addOnKey,
      // Written only when given: a store not yet past 0076 has no such column.
      ...(input.installId === undefined || input.installId === null ? {} : { installId: input.installId }),
      kind: input.kind,
      connectionId: input.connectionId,
      entity: input.entity === null ? null : packJson(input.entity),
      entityTable,
      entityId,
      subject: packJson(input.subject),
      number: null,
      fileId: null,
      htmlFileId: null,
      locale: input.locale,
      format: input.format,
      // A row exists before its bytes do. `failed` is where a render that
      // never finishes stops, which is why the status starts here rather than
      // at `rendered` — nothing may look successful before it has succeeded.
      status: 'failed' as const,
      error: null,
      delivery: input.delivery ?? null,
      sentAt: null,
      jobId: input.jobId ?? null,
      requestedBy: input.requestedBy ?? null,
      actorKind: input.actorKind ?? 'system',
      claim: input.claim == null ? null : packJson(input.claim),
      renderedAt: null,
      voidedAt: null,
      voidReason: null,
      createdAt: at,
      reuseKey: input.reuseKey ?? null,
    };
    await db.insertInto('adminium_documents').values(row).execute();
    // Gone again already where another server just made this row's original: whoever draws this one hears so when it is done.
    return (await findById(row.id)) ?? hydrate(row as unknown as Selectable<AdminiumDocumentsTable>, false);
  }

  /**
   * The newest rendered, unvoided document with this reuse key on this
   * connection: the row it was drawn from has not changed since, so its file
   * answers a second request as well as a new render would. Never an
   * original: that one is its row's, and handed out as such or not at all.
   */
  async function findReusable(connectionId: string, reuseKey: string): Promise<DocumentRow | null> {
    const [row] = await byIds(
      await db
        .selectFrom('adminium_documents')
        .select('id')
        .where('connectionId', '=', connectionId)
        .where('reuseKey', '=', reuseKey)
        .where('status', '=', 'rendered')
        .where('originalFormat', 'is', null)
        // A document whose bytes the keeping period took is no render to hand out again.
        .where((eb) => eb.or([eb('fileId', 'is not', null), eb('htmlFileId', 'is not', null)]))
        .orderBy('createdAt', 'desc')
        .orderBy('id', 'desc')
        .limit(1)
        .execute(),
    );
    return row === undefined ? null : hydrate(row, false);
  }

  /**
   * The number a profile already gave one row: the newest rendered (not
   * voided) document of that profile for that row. A document drawn again —
   * in another language, after an edit — is the same document and keeps its
   * number; only a voided one is replaced by a new number.
   */
  async function numberFor(
    profileId: string,
    entity: { table: string; pk: Readonly<Record<string, unknown>> },
  ): Promise<string | null> {
    const row = await db
      .selectFrom('adminium_documents')
      .select('number')
      .where('profileId', '=', profileId)
      .where('entityTable', '=', clampKey(entity.table))
      .where('entityId', '=', entityKeyOf(entity.pk))
      .where('status', '=', 'rendered')
      .where('number', 'is not', null)
      .orderBy('createdAt', 'desc')
      .orderBy('id', 'desc')
      .executeTakeFirst();
    return row?.number ?? null;
  }

  /**
   * The newest rendered (not voided) document of a profile for one row — the
   * document a new draw of that row is drawing AGAIN. What it printed on its
   * own (the day it was made, say) is what the new draw prints too.
   *
   * Never one drawn with a request's own values ({@link ASKED_KEY_MARK}): what
   * a request sent is that request's, and a later draw taking anything from
   * it would let a request make a value stick.
   */
  async function drawnFor(
    profileId: string,
    entity: { table: string; pk: Readonly<Record<string, unknown>> },
  ): Promise<DocumentRow | null> {
    const [row] = await byIds(
      await db
        .selectFrom('adminium_documents')
        .select('id')
        .where('profileId', '=', profileId)
        .where('entityTable', '=', clampKey(entity.table))
        .where('entityId', '=', entityKeyOf(entity.pk))
        .where('status', '=', 'rendered')
        .where((eb) => eb.or([eb('reuseKey', 'is', null), eb('reuseKey', 'not like', `%${ASKED_KEY_MARK}%`)]))
        .orderBy('createdAt', 'desc')
        .orderBy('id', 'desc')
        .limit(1)
        .execute(),
    );
    return row === undefined ? null : hydrate(row, false);
  }

  /**
   * Of `ids`, the documents a later draw has REPLACED: a newer rendered
   * document of the same mapping for the same row exists. A row drawn again
   * is the same document under the same number, so a register that lists
   * both needs to say which one stands — two lines reading "INV-1 · sent"
   * were what a reader saw.
   */
  async function replacedAmong(ids: readonly string[]): Promise<Set<string>> {
    if (ids.length === 0) return new Set();
    const rows = await db
      .selectFrom('adminium_documents as d')
      .select('d.id as id')
      .where('d.id', 'in', [...ids])
      .where('d.status', '=', 'rendered')
      .where('d.profileId', 'is not', null)
      .where('d.entityId', 'is not', null)
      // An original is never replaced; it stands in the place of every other document of its row.
      .where('d.originalFormat', 'is', null)
      .where(({ exists, selectFrom, eb }) =>
        exists(
          selectFrom('adminium_documents as n')
            .select('n.id')
            .whereRef('n.profileId', '=', 'd.profileId')
            .whereRef('n.entityTable', '=', 'd.entityTable')
            .whereRef('n.entityId', '=', 'd.entityId')
            .where('n.status', '=', 'rendered')
            .where((inner) =>
              inner.or([
                inner('n.originalFormat', 'is not', null),
                inner('n.createdAt', '>', eb.ref('d.createdAt')),
                inner.and([inner('n.createdAt', '=', eb.ref('d.createdAt')), inner('n.id', '>', eb.ref('d.id'))]),
              ]),
            ),
        ),
      )
      .execute();
    return new Set(rows.map((row) => row.id));
  }

  /**
   * Whether an earlier draw of this same document was already emailed: this
   * one then replaces a copy somebody holds, and its email says so.
   */
  async function sentBefore(document: Pick<DocumentRow, 'id' | 'profileId' | 'entityTable' | 'entityId' | 'createdAt'>): Promise<boolean> {
    if (document.profileId === null || document.entityTable === null || document.entityId === null) return false;
    const row = await db
      .selectFrom('adminium_documents')
      .select('id')
      .where('profileId', '=', document.profileId)
      .where('entityTable', '=', document.entityTable)
      .where('entityId', '=', document.entityId)
      .where('id', '!=', document.id)
      .where('createdAt', '<=', document.createdAt)
      // A voided copy is replaced by a NEW number: nothing "under the same number" went before.
      .where('status', '=', 'rendered')
      .where('delivery', '=', 'sent')
      .limit(1)
      .executeTakeFirst();
    return row !== undefined;
  }

  /**
   * Mark a render successful and attach its bytes.
   *
   * `number` is passed in rather than claimed here: the sequence is claimed
   * only after the provider has returned bytes, so a failed render
   * burns no number, and this repo never touches the sequence at all.
   */
  async function markRendered(
    id: string,
    input: {
      number: string | null;
      fileId: string | null;
      htmlFileId: string | null;
      format: string;
      delivery?: string | null;
      /**
       * The subject as it was drawn, when it differs from the one frozen at
       * create: the number is printed, so the subject that carries it is the
       * true record of what the document says.
       */
      subject?: Record<string, unknown> | undefined;
    },
    at = Date.now(),
  ): Promise<DocumentRow | null> {
    const values: Record<string, unknown> = {
      status: 'rendered',
      error: null,
      number: input.number,
      fileId: input.fileId,
      htmlFileId: input.htmlFileId,
      format: input.format,
      renderedAt: at,
    };
    if (input.delivery !== undefined) values.delivery = input.delivery;
    if (input.subject !== undefined) values.subject = packJson(input.subject);
    const rows = await db
      .updateTable('adminium_documents')
      .set(values as never)
      .where('id', '=', id)
      .executeTakeFirst();
    return affected(rows.numUpdatedRows) === 0 ? null : await findById(id);
  }

  /**
   * Make a drawn document THE original: its files, its number and the key in
   * one statement, so there is no moment in which it is one without the
   * other. Null when the row has an original already — another draw was
   * first — and this one is then nothing.
   */
  async function markOriginal(
    id: string,
    input: { number: string | null; fileId: string | null; htmlFileId: string | null; xmlFileId?: string | null | undefined; format: string; subject: Record<string, unknown>; original: { key: string; format: string; profile: string | null; row?: string | null | undefined }; hold?: NumberHold | undefined },
    at = Date.now(),
  ): Promise<DocumentRow | null> {
    const { hold } = input;
    const write = async () =>
      hold === undefined
        ? await writeOn(db)
        : await db.transaction().execute(async (trx) => {
            // The number is given back by the very commit that writes the original. Taken over in between, this one is not written.
            // Written first: another server that made it of the same row finds that, and not the end of a hold they shared.
            const rows = await writeOn(trx);
            // Its row is gone: the one that was first has cleared away what the others had begun.
            if (affected(rows.numUpdatedRows) === 0) return rows;
            const held = await trx.deleteFrom('adminium_original_numbers').where('claimKey', '=', hold.key).where('holder', '=', hold.holder).executeTakeFirst();
            if (affected(held.numDeletedRows) === 0) throw new Error('the number of this original was taken over by another document while it was made');
            return rows;
          });
    const writeOn = (on: Kysely<MetaDB>) =>
      on
        .updateTable('adminium_documents')
        .set({
          status: 'rendered',
          error: null,
          number: input.number,
          fileId: input.fileId,
          htmlFileId: input.htmlFileId,
          xmlFileId: input.xmlFileId ?? null,
          format: input.format,
          subject: packJson(input.subject),
          renderedAt: at,
          originalKey: input.original.key,
          originalFormat: input.original.format,
          originalProfile: input.original.profile,
          originalRow: input.original.row ?? null,
        } as never)
        .where('id', '=', id)
        .executeTakeFirst();
    for (let attempt = 1; ; attempt += 1) {
      try {
        const rows = await write();
        return affected(rows.numUpdatedRows) === 0 ? null : await findById(id);
      } catch (error) {
        if (isDuplicateKeyError(error)) return null;
        // MySQL and PostgreSQL end one of two writers that wait for each other; asked again, that one finds the other's key.
        const { errno, code } = error as { errno?: unknown; code?: unknown };
        if ((errno !== 1213 && code !== '40P01') || attempt >= 5) throw error;
      }
    }
  }

  /** Whether this store holds an original of anything. */
  async function anyOriginal(): Promise<boolean> {
    return (await db.selectFrom('adminium_documents').select('id').where('originalKey', 'is not', null).limit(1).executeTakeFirst()) !== undefined;
  }

  /** The originals of one row, of every kind. */
  async function originalsOf(connectionId: string, entity: { table: string; pk: Readonly<Record<string, unknown>> }): Promise<DocumentRow[]> {
    const rows = await db
      .selectFrom('adminium_documents')
      .select('id')
      .where('connectionId', '=', connectionId)
      .where('entityTable', '=', clampKey(entity.table))
      .where('entityId', '=', entityKeyOf(entity.pk))
      .where('originalKey', 'is not', null)
      .where('status', '=', 'rendered')
      .orderBy('id')
      .execute();
    return (await byIds(rows)).map((row) => hydrate(row, false));
  }

  /**
   * The other rows of a table whose document of this kind carries a number,
   * each once: by its original, or by what was drawn since `since` (the table
   * was made then; a document older than its table is of one that was
   * deleted). An original that was let go of is no row's any more. `beside`:
   * other tables whose originals may not have the number either.
   */
  async function othersNumbered(input: {
    connectionId: string;
    addOnKey: string;
    kind: string;
    number: string;
    since: number;
    entity: { table: string; pk: Readonly<Record<string, unknown>> };
    beside?: readonly string[] | undefined;
  }): Promise<{ entity: RecordRef; original: boolean; at: number }[]> {
    const beside = (input.beside ?? []).filter((table) => table !== input.entity.table).map((table) => clampKey(table));
    const rows = await db
      .selectFrom('adminium_documents')
      .select(['entity', 'entityId', 'originalKey', 'renderedAt', 'createdAt'])
      .where('connectionId', '=', input.connectionId)
      .where((eb) =>
        eb.or([
          eb.and([eb('entityTable', '=', clampKey(input.entity.table)), eb('entityId', '!=', entityKeyOf(input.entity.pk))]),
          ...(beside.length === 0 ? [] : [eb.and([eb('entityTable', 'in', beside), eb('originalKey', 'is not', null)])]),
        ]),
      )
      .where('addOnKey', '=', input.addOnKey)
      .where('kind', '=', input.kind)
      .where('number', '=', input.number)
      .where('status', '=', 'rendered')
      .where((eb) => eb.or([eb('originalKey', 'is not', null), eb.and([eb('originalFormat', 'is', null), eb('createdAt', '>=', input.since)])]))
      .orderBy('id')
      .limit(50)
      .execute();
    const others = new Map<string, { entity: RecordRef; original: boolean; at: number }>();
    for (const row of rows) {
      const entity = readJsonOrNull<RecordRef>(row.entity);
      const key = `${entity?.table ?? ''} ${row.entityId ?? ''}`;
      if (entity === null || row.entityId === null || others.get(key)?.original === true) continue;
      others.set(key, { entity, original: row.originalKey !== null, at: row.renderedAt ?? row.createdAt });
    }
    return [...others.values()];
  }

  /** The original, now the document of `profileId`: an app installed again has a mapping of its own for the same row. */
  async function moveToProfile(id: string, profileId: string): Promise<DocumentRow | null> {
    await db.updateTable('adminium_documents').set({ profileId } as never).where('id', '=', id).execute();
    return findById(id);
  }

  /** Tables that were deleted: their rows' originals stay in the register and are nobody's any more, as a new table gives the same keys again. */
  async function letGoOfOriginals(connectionId: string, tables: readonly string[]): Promise<number> {
    if (tables.length === 0) return 0;
    const rows = await db
      .updateTable('adminium_documents')
      .set({ originalKey: null } as never)
      .where('connectionId', '=', connectionId)
      .where('entityTable', 'in', tables.map(clampKey))
      .where('originalKey', 'is not', null)
      .executeTakeFirst();
    return affected(rows.numUpdatedRows);
  }

  /** Rows that were no real records and were deleted (a sample taken out): their originals become ordinary documents, which hold no number and are not kept for the law. */
  async function letGoOfRows(connectionId: string, table: string, pks: readonly Readonly<Record<string, unknown>>[]): Promise<number> {
    let count = 0;
    for (let from = 0; from < pks.length; from += 200) {
      const rows = await db
        .updateTable('adminium_documents')
        .set({ originalKey: null, originalFormat: null, originalProfile: null } as never)
        .where('connectionId', '=', connectionId)
        .where('entityTable', '=', clampKey(table))
        .where('entityId', 'in', pks.slice(from, from + 200).map(entityKeyOf))
        .where('originalKey', 'is not', null)
        .executeTakeFirst();
      count += affected(rows.numUpdatedRows);
    }
    return count;
  }

  /** Rows that were made just now: an original under one of their keys belongs to a row that was there before, and to no row from now on. It keeps its number. */
  async function endRows(connectionId: string, table: string, pks: readonly Readonly<Record<string, unknown>>[]): Promise<void> {
    for (let from = 0; from < pks.length; from += 200) {
      const found = await db
        .selectFrom('adminium_documents')
        .select('id')
        .where('entityTable', '=', clampKey(table))
        .where('entityId', 'in', pks.slice(from, from + 200).map(entityKeyOf))
        .where('connectionId', '=', connectionId)
        .where('originalKey', 'is not', null)
        .execute();
      if (found.length === 0) continue;
      await db.updateTable('adminium_documents').set({ originalRow: ENDED_ROW } as never).where('id', 'in', found.map((row) => row.id)).execute();
    }
  }

  /** The row an original belongs to says something else of itself now (another customer): it is the same row all the same. */
  async function setOriginalRow(id: string, row: string | null): Promise<void> {
    await db.updateTable('adminium_documents').set({ originalRow: row } as never).where('id', '=', id).where('originalKey', 'is not', null).execute();
  }

  /** Of these files, the ones of an original the law still keeps: nothing may delete them. */
  async function keptFiles(ids: readonly string[], at = Date.now()): Promise<Set<string>> {
    const kept = new Set<string>();
    for (let from = 0; from < ids.length; from += 200) {
      const some = ids.slice(from, from + 200);
      const rows = await db
        .selectFrom('adminium_documents')
        .select(['fileId', 'htmlFileId', 'xmlFileId', 'renderedAt', 'createdAt'])
        .where('originalFormat', 'is not', null)
        .where((eb) => eb.or([eb('fileId', 'in', some), eb('htmlFileId', 'in', some), eb('xmlFileId', 'in', some)]))
        .execute();
      for (const row of rows) {
        if (originalKeptUntil(row.renderedAt ?? row.createdAt) <= at) continue;
        for (const id of [row.fileId, row.htmlFileId, row.xmlFileId]) if (id !== null && some.includes(id)) kept.add(id);
      }
    }
    return kept;
  }

  /** Take back the row of a draw that came second to an original: it never was a document. */
  async function takeBack(id: string): Promise<void> {
    await db.deleteFrom('adminium_documents').where('id', '=', id).where('status', '=', 'failed').where('originalKey', 'is', null).execute();
  }

  /** The tries of one row's document since a moment that came to nothing: gone, but for the last while there is no document yet. */
  async function takeBackFailed(profileId: string, entity: { table: string; pk: Readonly<Record<string, unknown>> }, since: number, keep: 'last' | 'none'): Promise<void> {
    const failed = await db
      .selectFrom('adminium_documents')
      .select('id')
      .where('profileId', '=', profileId)
      .where('entityTable', '=', clampKey(entity.table))
      .where('entityId', '=', entityKeyOf(entity.pk))
      .where('status', '=', 'failed')
      .where('originalKey', 'is', null)
      .where('createdAt', '>=', since)
      .orderBy('createdAt', 'desc')
      .orderBy('id', 'desc')
      .execute();
    for (const { id } of keep === 'last' ? failed.slice(1) : failed) await takeBack(id);
  }

  /** `subject`: what it printed as far as it came, with the reason in every language. */
  async function markFailed(id: string, error: string, subject?: Record<string, unknown>): Promise<DocumentRow | null> {
    const rows = await db
      .updateTable('adminium_documents')
      .set({ status: 'failed', error: error.slice(0, 2000), ...(subject === undefined ? {} : { subject: packJson(subject) }) } as never)
      .where('id', '=', id)
      .executeTakeFirst();
    return affected(rows.numUpdatedRows) === 0 ? null : await findById(id);
  }

  /**
   * Void a document, keeping every byte of it.
   *
   * VOID, NEVER DELETE. An issued document that turned out to be wrong is
   * still a thing that was issued; the correction is a credit note, not an
   * erasure. So the row keeps its number, its subject and its files, and
   * gains a reason — `source-undone` when the write it came from was taken
   * back inside the undo window, or an operator's own.
   */
  async function markVoided(
    id: string,
    reason: string,
    at = Date.now(),
  ): Promise<DocumentRow | null> {
    const rows = await db
      .updateTable('adminium_documents')
      .set({ status: 'voided', voidReason: reason.slice(0, 40), voidedAt: at } as never)
      .where('id', '=', id)
      // A document already voided stays as it was: the FIRST reason is the
      // true one, and a second void would overwrite it with a later story.
      .where('status', '!=', 'voided')
      .executeTakeFirst();
    return affected(rows.numUpdatedRows) === 0 ? null : await findById(id);
  }

  /**
   * Bind a drawn document to the claim that asked for it.
   *
   * SEPARATE from `create`, and called last, because a document that failed to
   * draw must not be claimable: a `failed` row a customer can list turns "your
   * invoice could not be made" from a sentence the operator says into a status
   * a stranger discovers.
   */
  async function stampClaim(id: string, claim: DocumentClaim): Promise<DocumentRow | null> {
    const rows = await db
      .updateTable('adminium_documents')
      .set({ claim: packJson(claim) } as never)
      .where('id', '=', id)
      .executeTakeFirst();
    return affected(rows.numUpdatedRows) === 0 ? null : await findById(id);
  }

  async function markDelivery(
    id: string,
    delivery: string,
    at: number | null = Date.now(),
  ): Promise<DocumentRow | null> {
    const rows = await db
      .updateTable('adminium_documents')
      .set({ delivery, sentAt: delivery === 'sent' ? at : null } as never)
      .where('id', '=', id)
      .executeTakeFirst();
    return affected(rows.numUpdatedRows) === 0 ? null : await findById(id);
  }

  /**
   * One page of the documents drawn for rows a claim reaches — the public
   * surface's list, asked as a query rather than filtered after one.
   *
   * The caller has already worked out WHICH rows (`entityIds`, the keys of
   * the rows its claim reads on `entityTable`) and which profiles are the
   * key's own; this narrows the register to exactly those, rendered ones
   * only, newest first, and keeps the LATEST document per profile and row: a
   * row drawn again after it changed is one document to its reader, not two
   * with the same number. The original of an issued row is its document,
   * however many copies were drawn after it.
   *
   * `shows` is what else the reader's door asks of a document (whom it was
   * drawn for). The latest is then the latest of those it shows: one drawn
   * later for somebody else neither appears nor hides an earlier one.
   *
   * Keyset-paged on (createdAt, id), so a page never shifts under a reader
   * while new documents are drawn. Every page is counted from the newest: only
   * from there is it known which document of a row is its latest.
   */
  async function listForRows(filter: {
    connectionId: string;
    entityTable: string;
    entityIds: readonly string[];
    profileIds: readonly string[];
    kinds?: readonly string[] | undefined;
    after?: DocumentCursor | undefined;
    limit: number;
    shows?: ((row: DocumentRow) => Promise<boolean>) | undefined;
  }): Promise<DocumentRow[]> {
    if (filter.entityIds.length === 0 || filter.profileIds.length === 0 || filter.kinds?.length === 0) return [];
    const limit = Math.min(Math.max(filter.limit, 1), 500);
    const out: DocumentRow[] = [];
    const settled = new Set<string>();
    const keyOf = (row: { profileId: string | null; entityId: string | null }): string => `${row.profileId ?? ''}\u0000${row.entityId ?? ''}`;
    const ofRows = () => {
      const query = db
        .selectFrom('adminium_documents')
        .select(['id', 'profileId', 'entityId', 'createdAt'])
        .where('connectionId', '=', filter.connectionId)
        .where('entityTable', '=', clampKey(filter.entityTable))
        .where('entityId', 'in', filter.entityIds.map(clampKey))
        .where('profileId', 'in', [...filter.profileIds])
        .where('status', '=', 'rendered');
      return filter.kinds === undefined ? query : query.where('kind', 'in', [...filter.kinds]);
    };
    const originals = new Map<string, string[]>();
    for (const row of await ofRows().where('originalFormat', 'is not', null).orderBy('createdAt', 'desc').orderBy('id', 'desc').execute()) originals.set(keyOf(row), [...(originals.get(keyOf(row)) ?? []), row.id]);
    const standing = new Map<string, string | null>();
    /** The original this reader is shown of a row, or null. */
    const originalOf = async (key: string): Promise<string | null> => {
      const known = standing.get(key);
      if (known !== undefined) return known;
      let found: string | null = null;
      for (const id of originals.get(key) ?? []) {
        const row = filter.shows === undefined ? null : await findById(id);
        if (filter.shows !== undefined && (row === null || !(await filter.shows(row)))) continue;
        found = id;
        break;
      }
      standing.set(key, found);
      return found;
    };
    let last: DocumentCursor | undefined;
    for (;;) {
      let query = ofRows();
      const from = last;
      if (from !== undefined) {
        query = query.where((eb) => eb.or([eb('createdAt', '<', from.createdAt), eb.and([eb('createdAt', '=', from.createdAt), eb('id', '<', from.id)])]));
      }
      const found = await query.orderBy('createdAt', 'desc').orderBy('id', 'desc').limit(ROWS_PAGE).execute();
      const open = found.filter((row) => !settled.has(keyOf(row)));
      for (const raw of await byIds(open)) {
        const row = hydrate(raw, false);
        if (settled.has(keyOf(row))) continue;
        const original = await originalOf(keyOf(row));
        if (original !== null ? row.id !== original : filter.shows !== undefined && !(await filter.shows(row))) continue;
        settled.add(keyOf(row));
        const after = filter.after;
        if (after !== undefined && (row.createdAt > after.createdAt || (row.createdAt === after.createdAt && row.id >= after.id))) continue;
        out.push(row);
        if (out.length === limit) return out;
      }
      if (found.length < ROWS_PAGE) return out;
      const end = found[found.length - 1]!;
      last = { createdAt: Number(end.createdAt), id: end.id };
    }
  }

  /**
   * A batch of the request-shaped documents on one connection that carry a
   * claim, newest first after `after` — for the public list to match against
   * a session. The claim is JSON, so the match itself is the caller's; this
   * bounds WHICH rows it reads (one connection, intents only, rendered).
   */
  async function listClaimedIntents(filter: {
    connectionId: string;
    after?: DocumentCursor | undefined;
    limit: number;
  }): Promise<DocumentRow[]> {
    let query = db
      .selectFrom('adminium_documents')
      .select('id')
      .where('connectionId', '=', filter.connectionId)
      .where('profileId', 'is', null)
      .where('claim', 'is not', null)
      .where('status', '=', 'rendered');
    const after = filter.after;
    if (after !== undefined) {
      query = query.where((eb) =>
        eb.or([eb('createdAt', '<', after.createdAt), eb.and([eb('createdAt', '=', after.createdAt), eb('id', '<', after.id)])]),
      );
    }
    const rows = await byIds(
      await query
        .orderBy('createdAt', 'desc')
        .orderBy('id', 'desc')
        .limit(Math.min(Math.max(filter.limit, 1), 500))
        .execute(),
    );
    return rows.map((row) => hydrate(row, false));
  }

  /** Every rendered document for one source row — the record page's panel. */
  async function listForEntity(
    entity: { table: string; pk: Readonly<Record<string, unknown>> },
    opts: { redacted?: boolean } = {},
  ): Promise<DocumentRow[]> {
    return await list(
      { entityTable: entity.table, entityId: entityKeyOf(entity.pk) },
      opts,
    );
  }

  /**
   * A document's keeping time is over, and its files are deleted: what it
   * printed goes with them, and with it whoever it was about. The register
   * keeps its kind, number, day, currency and amounts, the row it was made of
   * and when this was done.
   */
  async function clear(id: string, at: number): Promise<void> {
    const row = await db.selectFrom('adminium_documents').select(['subject', 'entity', 'entityId', 'claim']).where('id', '=', id).executeTakeFirst();
    if (row === undefined) return;
    const entity = readJsonOrNull<RecordRef>(row.entity);
    const claim = readJsonOrNull<DocumentClaim>(row.claim);
    const drawnFor = claim?.withheldFor ?? (claim?.column === WITHHELD_FOR ? claim.value : undefined);
    await db
      .updateTable('adminium_documents')
      .set({
        subject: packJson(clearedSubject(readJsonOrNull<Record<string, unknown>>(row.subject))),
        // A row is named by its key; its label can be a person's name.
        entity: entity === null ? null : packJson({ ...entity, label: row.entityId ?? '' }),
        // Whose request it was, or whom it was drawn for (an address, say). One that was somebody's alone is nobody else's now.
        claim: drawnFor === undefined ? null : packJson({ column: WITHHELD_FOR, value: NOBODYS, withheldFor: NOBODYS }),
        error: null,
        voidReason: null,
        fileId: null,
        htmlFileId: null,
        xmlFileId: null,
        clearedAt: at,
      })
      .where('id', '=', id)
      .execute();
  }

  /** Rows older than `before` not cleared yet (`retention.documentsDays`), oldest first; `skip` passes those a sweep left. */
  async function listExpiredBefore(before: number, limit = 100, skip = 0): Promise<DocumentRow[]> {
    const rows = await byIds(
      await db.selectFrom('adminium_documents').select('id').where('createdAt', '<', before).where('clearedAt', 'is', null).orderBy('createdAt', 'asc').orderBy('id', 'asc').offset(skip).limit(limit).execute(),
    );
    return rows.map((row) => hydrate(row, false));
  }

  /** The day the first document of a profile for one row was made, where what the later ones printed is no longer known. */
  async function firstDrawnAt(profileId: string, entity: { table: string; pk: Readonly<Record<string, unknown>> }): Promise<number | null> {
    const row = await db
      .selectFrom('adminium_documents')
      .select('createdAt')
      .where('profileId', '=', profileId)
      .where('entityTable', '=', clampKey(entity.table))
      .where('entityId', '=', entityKeyOf(entity.pk))
      .where('status', '=', 'rendered')
      .where((eb) => eb.or([eb('reuseKey', 'is', null), eb('reuseKey', 'not like', `%${ASKED_KEY_MARK}%`)]))
      .orderBy('createdAt', 'asc')
      .limit(1)
      .executeTakeFirst();
    return row === undefined ? null : Number(row.createdAt);
  }

  return {
    findById,
    list,
    listForEntity,
    listForRows,
    listClaimedIntents,
    listExpiredBefore,
    clear,
    firstDrawnAt,
    create,
    findReusable,
    numberFor,
    drawnFor,
    replacedAmong,
    sentBefore,
    markRendered,
    markOriginal,
    anyOriginal,
    originalsOf,
    othersNumbered,
    moveToProfile,
    letGoOfOriginals,
    letGoOfRows,
    endRows,
    setOriginalRow,
    keptFiles,
    takeBack,
    takeBackFailed,
    markFailed,
    markVoided,
    markDelivery,
    stampClaim,
  };
}

export type DocumentsRepo = ReturnType<typeof documentsRepo>;
