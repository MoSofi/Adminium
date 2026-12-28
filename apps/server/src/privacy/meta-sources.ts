// SPDX-License-Identifier: MIT
/**
 * WHERE ADMINIUM ITSELF KEEPS A PERSON: the meta store's own copies, found by
 * the person's address and by the rows of theirs the app tables gave.
 *
 *   - campaign mail: the send ledger keeps a copy of the address and the name
 *     of every recipient of a campaign; a row of an app table is found by it
 *     too, whatever address it was sent to;
 *   - a campaign's failure list (`{to, error}`);
 *   - rendered documents (a quote, an invoice): of one of their rows, or with
 *     their address in what was rendered;
 *   - designer invoices whose body holds their address;
 *   - payments of one of their rows, or of one of their documents; and the
 *     payment services' own messages holding their address;
 *   - the rules' run history: a run started by one of their rows, or whose
 *     trigger holds their address;
 *   - notifications to staff about one of their rows, or naming their address;
 *   - files attached to one of their rows; of a row that is theirs only as a
 *     copy, the files of their copies alone (`copyFileIds`), as the erasure
 *     takes them;
 *   - parcels booked for one of their orders, and whether a label is held.
 *     A label file is listed here and not under files.
 *
 * Addresses are compared as `normaliseAddress` spells them (trimmed, lower
 * case), never as the stop list folds them (`+tag`, Gmail's dots): that
 * would hand one person's data to another. A JSON store is narrowed in SQL
 * by a plain text match and then checked string by string here
 * (`holdsAddress`), so `xmarta@…` never stands for `marta@…`.
 *
 * Every store is read a batch at a time, in id order.
 *
 * A request narrowed to some apps (`byAddress: false`) reads only what is
 * kept about the rows found there: a store matched by the address alone (a
 * campaign's failure list, a designer invoice, a payment service's message,
 * a send, a document, a run or a notification that only names the address)
 * is no app's, and is left to whoever manages privacy for the whole
 * workspace.
 */
import { sql, type RawBuilder } from 'kysely';
import { SHIPPING_LABEL_FILE_KIND, escapeLikeBang, readJson, type MetaDb } from '@adminium/meta';

import type { Others } from './others.js';
import type { FoundSource } from './types.js';
import { holdsAddress, isAddress, jsonHoldsAddress, plainRow, plainValue } from './values.js';

/** A row of an app table found to be the person's (their row, a copy of them, their outbox mail). */
export interface FoundRow {
  connectionId: string;
  /** The table's snapshot id, and its bare name (stores keep either). */
  table: string;
  tableName: string;
  key: string;
  /** A row of theirs only as a copy (a design's version): its files are the ones `copyFileIds` says, never every file attached to it. */
  copy?: boolean;
}

/** How many rows of one store are read at a time. */
const BATCH = 500;
/** The most rows one source keeps for the download; the count goes on past it. */
export const ROWS_MAX = 2_000;

/** One row more of a source: counted whatever happens, kept for the download while there is room. */
export function addFound(source: Pick<FoundSource, 'count' | 'keys' | 'rows'>, key: string, row: () => Record<string, unknown>, most: number = ROWS_MAX): void {
  source.count += 1;
  if (source.keys.length >= most) return;
  source.keys.push(key);
  source.rows.push(row());
}

/** LIKE's wildcards escaped with `!`, named in the query's ESCAPE clause (the one spelling all three engines read alike). */
/** `%…%` with the pattern's own wildcards taken literally; the query says `escape '!'`. */
function likeOf(text: string): string {
  return `%${escapeLikeBang(text)}%`;
}

/** A JSON (or text) column as lower-case text, as each engine spells the cast. */
function lowerText(meta: MetaDb, column: string): RawBuilder<string> {
  const ref = sql.ref(column);
  if (meta.dialect === 'postgres') return sql<string>`lower(cast(${ref} as text))`;
  if (meta.dialect === 'mysql') return sql<string>`lower(cast(${ref} as char))`;
  return sql<string>`lower(${ref})`;
}

/** `column` holds any of `needles` as plain text. */
export function holdsAny(meta: MetaDb, column: string, needles: readonly string[]): RawBuilder<boolean> {
  return sql<boolean>`(${sql.join(
    needles.map((needle) => sql`${lowerText(meta, column)} like ${likeOf(needle.toLowerCase())} escape '!'`),
    sql` or `,
  )})`;
}

/** The found rows as keys: `connection, table, row`, by the table's id and by its name. */
function rowIndex(rows: readonly FoundRow[]): Set<string> {
  const out = new Set<string>();
  for (const row of rows) {
    out.add(`${row.connectionId}\u0000${row.table}\u0000${row.key}`);
    out.add(`${row.connectionId}\u0000${row.tableName}\u0000${row.key}`);
  }
  return out;
}

const isOneOf = (index: Set<string>, connectionId: unknown, table: unknown, key: unknown): boolean =>
  typeof connectionId === 'string' && typeof table === 'string' && key !== null && key !== undefined && index.has(`${connectionId}\u0000${table}\u0000${String(key)}`);

/** A record reference (`{connectionId, table, pk}`) as its row key: the value of a one-column key, else the JSON tuple. */
function refKey(pk: unknown): string | null {
  if (pk === null || typeof pk !== 'object') return null;
  const values = Object.values(pk as Record<string, unknown>);
  if (values.length === 0) return null;
  return values.length === 1 ? String(values[0]) : JSON.stringify(values);
}

function source(kind: FoundSource['kind'], group: FoundSource['group']): FoundSource {
  return { id: kind, kind, group, connectionId: null, table: null, app: null, ref: null, label: null, keptByLaw: null, count: 0, keys: [], rows: [] };
}

function add(found: FoundSource, key: string, row: Record<string, unknown>): void {
  found.count += 1;
  if (found.keys.length < ROWS_MAX) {
    found.keys.push(key);
    found.rows.push(row);
  }
}

/** Every row of `table` matching `where`, a batch at a time in id order. */
async function* batches<T extends { id: string }>(read: (after: string | null) => Promise<T[]>): AsyncGenerator<T[]> {
  let after: string | null = null;
  for (;;) {
    const rows = await read(after);
    if (rows.length === 0) return;
    yield rows;
    if (rows.length < BATCH) return;
    after = rows.at(-1)!.id;
  }
}

/** The meta store's sources for one person (see the header). Only sources with something in them are answered. */
export async function findInMeta(meta: MetaDb, address: string, rows: readonly FoundRow[], options: { byAddress?: boolean; copyFiles?: readonly string[]; parcelRows?: readonly FoundRow[]; others?: Others } = {}): Promise<FoundSource[]> {
  const { db } = meta;
  const byAddress = options.byAddress !== false;
  // Matched by the address alone: only for the whole workspace.
  // …and never what is about somebody else's row, which the address only stands on.
  const addressOf = (matches: boolean, connectionId?: unknown, table?: unknown, key?: unknown): boolean => byAddress && matches && options.others?.has(connectionId, table, key) !== true;
  const index = rowIndex(rows);
  const tables = [...new Set(rows.flatMap((row) => [row.table, row.tableName]))];
  const out: FoundSource[] = [];

  // ── campaign mail: the send ledger ────────────────────────────────────────
  const sends = source('campaign-mail', 'held');
  const people = rows;
  if (byAddress || people.length > 0) for await (const batch of batches((after) => {
    let query = db
      .selectFrom('adminium_email_sends')
      .select(['id', 'runId', 'address', 'name', 'language', 'connectionId', 'personTable', 'personKey', 'state', 'reason', 'sentAt', 'clicks', 'createdAt'])
      .where((eb) =>
        eb.or([
          ...(byAddress ? [eb(sql<string>`lower(trim(${sql.ref('address')}))`, '=', address)] : []),
          ...(people.length === 0
            ? []
            : [eb.and([eb('connectionId', 'in', [...new Set(people.map((row) => row.connectionId))]), eb('personTable', 'in', tables), eb('personKey', 'in', [...new Set(people.map((row) => row.key))])])]),
        ]),
      );
    if (after !== null) query = query.where('id', '>', after);
    return query.orderBy('id', 'asc').limit(BATCH).execute();
  })) {
    for (const row of batch) {
      if (!addressOf(isAddress(row.address, address), row.connectionId, row.personTable, row.personKey) && !isOneOf(index, row.connectionId, row.personTable, row.personKey)) continue;
      add(sends, row.id, plainRow({ ...row, connectionId: undefined, personTable: undefined, personKey: undefined }));
    }
  }
  out.push(sends);

  // ── a campaign's failure list ─────────────────────────────────────────────
  const failures = source('campaign-failures', 'held');
  if (byAddress) for await (const batch of batches((after) => {
    let query = db.selectFrom('adminium_email_runs').select(['id', 'failures', 'startedAt']).where(holdsAny(meta, 'failures', [address]));
    if (after !== null) query = query.where('id', '>', after);
    return query.orderBy('id', 'asc').limit(BATCH).execute();
  })) {
    for (const run of batch) {
      const list = readJson<unknown>(run.failures);
      if (!Array.isArray(list)) continue;
      list.forEach((item, at) => {
        const to = (item as { to?: unknown } | null)?.to;
        if (isAddress(to, address)) add(failures, `${run.id}#${String(at)}`, { runId: run.id, startedAt: plainValue(run.startedAt), to, error: (item as { error?: unknown }).error ?? null });
      });
    }
  }
  out.push(failures);

  // ── rendered documents ────────────────────────────────────────────────────
  const documents = source('documents', 'held');
  const documentIds: string[] = [];
  if (byAddress || tables.length > 0) for await (const batch of batches((after) => {
    let query = db
      .selectFrom('adminium_documents')
      .select(['id', 'addOnKey', 'kind', 'connectionId', 'entity', 'entityTable', 'entityId', 'subject', 'number', 'status', 'delivery', 'locale', 'format', 'renderedAt', 'sentAt', 'voidedAt', 'createdAt'])
      .where((eb) => eb.or([...(byAddress ? [holdsAny(meta, 'subject', [address])] : []), ...(tables.length === 0 ? [] : [eb('entityTable', 'in', tables)])]));
    if (after !== null) query = query.where('id', '>', after);
    return query.orderBy('id', 'asc').limit(BATCH).execute();
  })) {
    for (const row of batch) {
      const subject = readJson<unknown>(row.subject);
      // A document names its row by its whole key (`id=3`), where a person's rows are known by the value alone.
      const key = refKey(readJson<{ pk?: unknown } | null>(row.entity)?.pk);
      if (!isOneOf(index, row.connectionId, row.entityTable, key) && !addressOf(jsonHoldsAddress(subject, address), row.connectionId, row.entityTable, key)) continue;
      documentIds.push(row.id);
      const { subject: _subject, entity: _entity, ...kept } = row;
      add(documents, row.id, plainRow({ ...kept, fields: (subject as { fields?: unknown } | null)?.fields ?? null }));
    }
  }
  out.push(documents);

  // ── designer invoices ─────────────────────────────────────────────────────
  const invoices = source('invoices', 'held');
  if (byAddress) for await (const batch of batches((after) => {
    let query = db.selectFrom('adminium_invoice_documents').select(['id', 'kind', 'name', 'number', 'status', 'body', 'createdAt', 'updatedAt']).where('kind', '=', 'invoice').where(holdsAny(meta, 'body', [address]));
    if (after !== null) query = query.where('id', '>', after);
    return query.orderBy('id', 'asc').limit(BATCH).execute();
  })) {
    for (const row of batch) {
      const body = readJson<unknown>(row.body);
      if (!jsonHoldsAddress(body, address)) continue;
      add(invoices, row.id, plainRow({ ...row, body }));
    }
  }
  out.push(invoices);

  // ── payments, and the payment services' own messages ──────────────────────
  const payments = source('payments', 'held');
  if (tables.length > 0 || documentIds.length > 0) {
    for await (const batch of batches((after) => {
      let query = db
        .selectFrom('adminium_payments')
        .select(['id', 'payableKind', 'connectionId', 'tableName', 'rowKey', 'number', 'amount', 'currency', 'refundedAmount', 'method', 'provider', 'mode', 'paidOn', 'voided', 'createdAt'])
        .where((eb) =>
          eb.or([
            ...(tables.length === 0 ? [] : [eb('tableName', 'in', tables)]),
            ...(documentIds.length === 0 ? [] : [eb.and([eb('payableKind', '=', 'document'), eb('rowKey', 'in', documentIds)])]),
          ]),
        );
      if (after !== null) query = query.where('id', '>', after);
      return query.orderBy('id', 'asc').limit(BATCH).execute();
    })) {
      for (const row of batch) {
        const ofDocument = row.payableKind === 'document' && documentIds.includes(row.rowKey);
        if (!ofDocument && !isOneOf(index, row.connectionId, row.tableName, row.rowKey)) continue;
        add(payments, row.id, plainRow({ ...row, voided: row.voided === true || row.voided === 1 }));
      }
    }
  }
  out.push(payments);

  const events = source('payment-events', 'held');
  if (byAddress) for await (const batch of batches((after) => {
    let query = db.selectFrom('adminium_payment_events').select(['id', 'provider', 'mode', 'type', 'kind', 'body', 'receivedAt']).where(holdsAny(meta, 'body', [address]));
    if (after !== null) query = query.where('id', '>', after);
    return query.orderBy('id', 'asc').limit(BATCH).execute();
  })) {
    for (const row of batch) {
      const body = readJson<unknown>(row.body);
      if (!jsonHoldsAddress(body, address)) continue;
      add(events, row.id, plainRow({ ...row, body }));
    }
  }
  out.push(events);

  // ── the rules' run history ────────────────────────────────────────────────
  const runs = source('automation-runs', 'held');
  const tableNeedles = tables.map((table) => `"${table}"`);
  if (byAddress || tableNeedles.length > 0) for await (const batch of batches((after) => {
    let query = db.selectFrom('adminium_automation_runs').select(['id', 'automationId', 'status', 'triggerEvent', 'startedAt', 'finishedAt']).where(holdsAny(meta, 'triggerEvent', [...(byAddress ? [address] : []), ...tableNeedles]));
    if (after !== null) query = query.where('id', '>', after);
    return query.orderBy('id', 'asc').limit(BATCH).execute();
  })) {
    for (const row of batch) {
      const event = readJson<{ record?: { connectionId?: unknown; table?: unknown; pk?: unknown } | null; snapshot?: unknown; event?: unknown; occurredAt?: unknown } | null>(row.triggerEvent);
      const record = event?.record ?? null;
      const theirs = record !== null && isOneOf(index, record.connectionId, record.table, refKey(record.pk));
      if (!theirs && !addressOf(jsonHoldsAddress(event?.snapshot ?? null, address) || jsonHoldsAddress(event, address), record?.connectionId, record?.table, refKey(record?.pk))) continue;
      add(runs, row.id, plainRow({ id: row.id, automationId: row.automationId, status: row.status, event: event?.event ?? null, startedAt: row.startedAt, finishedAt: row.finishedAt, snapshot: event?.snapshot ?? null }));
    }
  }
  out.push(runs);

  // ── notifications to staff ────────────────────────────────────────────────
  const notifications = source('notifications', 'held');
  if (byAddress || tableNeedles.length > 0) for await (const batch of batches((after) => {
    let query = db
      .selectFrom('adminium_notifications')
      .select(['id', 'kind', 'title', 'body', 'entity', 'createdAt', 'readAt'])
      .where((eb) => eb.or([...(byAddress ? [holdsAny(meta, 'title', [address]), holdsAny(meta, 'body', [address])] : []), ...(tableNeedles.length === 0 ? [] : [holdsAny(meta, 'entity', tableNeedles)])]));
    if (after !== null) query = query.where('id', '>', after);
    return query.orderBy('id', 'asc').limit(BATCH).execute();
  })) {
    for (const row of batch) {
      const entity = readJson<{ connectionId?: unknown; table?: unknown; pk?: unknown } | null>(row.entity);
      const theirs = entity !== null && typeof entity === 'object' && isOneOf(index, entity.connectionId, entity.table, refKey(entity.pk));
      if (!theirs && !addressOf(holdsAddress(row.title, address) || holdsAddress(row.body ?? '', address), entity?.connectionId, entity?.table, refKey(entity?.pk))) continue;
      add(notifications, row.id, plainRow({ id: row.id, kind: row.kind, title: row.title, body: row.body, createdAt: row.createdAt, readAt: row.readAt }));
    }
  }
  out.push(notifications);

  // ── files attached to their rows ──────────────────────────────────────────
  const files = source('files', 'gave');
  // A copy row's files are theirs only as `copyFileIds` says: never another column's, nor a file the row merely names.
  const whole = rowIndex(rows.filter((row) => row.copy !== true));
  const ofCopies = new Set(options.copyFiles ?? []);
  const seen = new Set<string>();
  const fileRow = (row: Record<string, unknown>) =>
    plainRow({ id: row.id, filename: row.filename, mime: row.mime, sizeBytes: row.sizeBytes, kind: row.kind, table: row.entityTable, row: row.entityId, createdAt: row.createdAt, deletedAt: row.deletedAt });
  if (tables.length > 0) {
    for await (const batch of batches((after) => {
      let query = db
        .selectFrom('adminium_files')
        .select(['id', 'filename', 'mime', 'sizeBytes', 'kind', 'entityConnectionId', 'entityTable', 'entityId', 'createdAt', 'deletedAt'])
        .where('entityTable', 'in', tables)
        .where('entityId', 'in', [...new Set(rows.map((row) => row.key))])
        .where('kind', '!=', SHIPPING_LABEL_FILE_KIND);
      if (after !== null) query = query.where('id', '>', after);
      return query.orderBy('id', 'asc').limit(BATCH).execute();
    })) {
      for (const row of batch) {
        if (!ofCopies.has(row.id) && !isOneOf(whole, row.entityConnectionId, row.entityTable, row.entityId)) continue;
        seen.add(row.id);
        add(files, row.id, fileRow(row));
      }
    }
  }
  // A file a copy of theirs names that no row of theirs holds (an upload no record claimed yet).
  const rest = [...ofCopies].filter((id) => !seen.has(id)).sort();
  for (let at = 0; at < rest.length; at += BATCH) {
    const batch = await db
      .selectFrom('adminium_files')
      .select(['id', 'filename', 'mime', 'sizeBytes', 'kind', 'entityTable', 'entityId', 'createdAt', 'deletedAt'])
      .where('id', 'in', rest.slice(at, at + BATCH))
      .orderBy('id', 'asc')
      .execute();
    for (const row of batch) add(files, row.id, fileRow(row));
  }
  out.push(files);

  // ── parcels booked for their orders ───────────────────────────────────────
  const labels = source('shipping-labels', 'held');
  // Their rows, and the orders that point at them by a key alone.
  const parcelRows = [...rows, ...(options.parcelRows ?? [])];
  if (parcelRows.length > 0) {
    const parcelIndex = rowIndex(parcelRows);
    const parcelTables = [...new Set(parcelRows.flatMap((row) => [row.table, row.tableName]))];
    const rowKeys = [...new Set(parcelRows.map((row) => row.key))];
    for (let at = 0; at < rowKeys.length; at += BATCH) {
      const batch = await db
        .selectFrom('adminium_shipping_bookings')
        .select(['id', 'connectionId', 'tableName', 'rowKey', 'carrierKey', 'carrierName', 'service', 'state', 'mode', 'purpose', 'parcelNumber', 'tracking', 'labelRef', 'customsRef', 'labelGoneAt', 'createdAt'])
        .where('tableName', 'in', parcelTables)
        .where('rowKey', 'in', rowKeys.slice(at, at + BATCH))
        .orderBy('id', 'asc')
        .execute();
      for (const row of batch) {
        if (!isOneOf(parcelIndex, row.connectionId, row.tableName, row.rowKey)) continue;
        add(labels, row.id, plainRow({ id: row.id, carrier: row.carrierName ?? row.carrierKey, service: row.service, state: row.state, mode: row.mode, purpose: row.purpose, parcel: row.parcelNumber, tracking: row.tracking, labelHeld: row.labelRef !== null || row.customsRef !== null, labelDeletedAt: row.labelGoneAt, createdAt: row.createdAt }));
      }
    }
  }
  out.push(labels);

  return out.filter((one) => one.count > 0);
}
