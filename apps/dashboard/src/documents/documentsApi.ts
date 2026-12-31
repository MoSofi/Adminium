// SPDX-License-Identifier: MIT
/**
 * The `/api/v1/documents` client.
 *
 * ─── `installed` IS A QUERY, NOT A BUILD FLAG ──────────────────────────────
 *
 * Every surface that shows documents asks first, because whether a deployment
 * can draw one depends on what is INSTALLED — and an add-on can be installed
 * or removed while somebody has the page open. `GET /documents/providers`
 * answers `{installed: false}` rather than 404ing, so a build with no provider
 * is a quiet no rather than an error somebody has to interpret.
 *
 * ─── A REDACTED ROW IS STILL A ROW ─────────────────────────────────────────
 *
 * `subject` comes back null when the caller may not read every table the
 * document's mapping uses. The panel shows the row anyway — three invoices
 * exist for this order and you may not read them is useful and true, and
 * hiding them would make the page lie.
 */

import { api } from '../app/api.js';

const BASE = '/api/v1/documents';

export interface DocumentRow {
  id: string;
  profileId: string | null;
  addOnKey: string;
  kind: string;
  connectionId: string | null;
  entityTable: string | null;
  entityId: string | null;
  subject: unknown;
  number: string | null;
  locale: string;
  format: string;
  status: string;
  error: string | null;
  delivery: string | null;
  renderedAt: number | null;
  voidedAt: number | null;
  voidReason: string | null;
  createdAt: number;
  redacted: boolean;
  hasContent: boolean;
  /** An e-invoice's XML can be downloaded beside it. */
  hasXml?: boolean;
  /** When its keeping time ended, and its files and what it printed were deleted. */
  clearedAt?: number | null;
  /** It has amounts without a currency, and its connection still has none. */
  noCurrency?: boolean;
  /** The one original of its record: the same file for ever. */
  original?: { format: string; profile: string | null; madeAt: number } | null;
  /** Drawn beside an original, as the record stood then. */
  copy?: boolean;
  /** Why no original was made yet, in every language; `open`: the empty fields of its record that may be filled in for it, although the record is locked. */
  held?: { says: Record<string, string>; open?: string[] } | null;
  /** Its record should have an original, and it is gone (an older backup was put back): what is said of that, in every language. */
  originalMissing?: Record<string, string> | null;
}

export interface DocumentProfileSummary {
  id: string;
  addOnKey: string;
  kind: string;
  name: string;
  connectionId: string;
  table: string;
  enabled: boolean;
}

export async function fetchDocumentProviders(): Promise<{
  installed: boolean;
  addOnKeys: string[];
}> {
  return await api.get(`${BASE}/providers`);
}

export async function fetchDocumentsForEntity(input: {
  entityTable: string;
  entityId: string;
}): Promise<DocumentRow[]> {
  const query = new URLSearchParams({
    entityTable: input.entityTable,
    entityId: input.entityId,
  });
  const reply = await api.get<{ documents: DocumentRow[] }>(`${BASE}?${query.toString()}`);
  return reply.documents;
}

/**
 * The mappings that can draw a document from THIS table.
 *
 * Filtered client-side from the profiles list, because the server's filter is
 * by connection and add-on — the table is what a record page knows, and adding
 * a third query parameter for one caller is a route that grows a parameter per
 * screen.
 */
export async function fetchProfilesForTable(input: {
  connectionId: string;
  table: string;
}): Promise<DocumentProfileSummary[]> {
  const query = new URLSearchParams({ connectionId: input.connectionId });
  const reply = await api.get<{ profiles: DocumentProfileSummary[] }>(
    `${BASE}/profiles?${query.toString()}`,
  );
  return reply.profiles.filter((profile) => profile.table === input.table && profile.enabled);
}

export async function renderDocumentFor(input: {
  profileId: string;
  pk: Record<string, unknown>;
}): Promise<{ jobId: string } | { printUrl: string; ephemeral: true }> {
  // A document that is kept nowhere (a gift card's) answers the address that prints it once, in place of a job.
  return await api.post(`${BASE}/render`, input);
}

/**
 * The register's key for a source row — `entityKeyOf` in
 * `packages/meta/src/repos/documents.ts`, restated for the caller's side.
 *
 * SORTED BY KEY and joined with `|`, because `jsonb` reorders object keys on
 * PostgreSQL and MySQL: a composite key written on one dialect would not match
 * the same row's key read on another. The server imposes the order for that
 * reason and a caller that builds the key itself has to impose the same one.
 *
 * Restated rather than imported because the dashboard does not depend on
 * `@adminium/meta` — the server's own tests pin the format, and this file's
 * test pins that these two agree.
 */
export function entityKey(pk: Readonly<Record<string, unknown>>): string {
  return Object.keys(pk)
    .sort()
    .map((column) => `${column}=${String(pk[column])}`)
    .join('|');
}

/** Same-origin content path — never a storage destination's own URL. */
export function documentContentPath(id: string): string {
  return `${BASE}/${encodeURIComponent(id)}/content`;
}

/** The data of an e-invoice, for a program: always a download. */
export function documentXmlPath(id: string): string {
  return `${documentContentPath(id)}?format=xml`;
}

/** The sandboxed print view. Opened in a new tab, never embedded. */
export function documentPrintPath(id: string): string {
  return `${BASE}/${encodeURIComponent(id)}/print`;
}
