// SPDX-License-Identifier: MIT
/**
 * The documents a new version opens to customers in fewer states than the
 * version that runs here (`publicAccess[].documents[].when`). A customer may
 * then no longer find one they could open before, so the update's check says
 * which: a change nobody has to allow, and one the office will be asked about.
 *
 * A kind an entry stops naming altogether is not said here: it was taken out,
 * as an entry may be.
 */
import { CUSTOMER_KEY, publicDocumentsOf, type AppManifest, type Manifest } from '@adminium/manifest';

type When = ReturnType<typeof publicDocumentsOf>[number]['when'];

/** One kind, on one of the app's tables, with the name the app prints it under. */
export interface DocumentNarrowed {
  kind: string;
  table: string;
  name: string | Readonly<Record<string, string>>;
}

/** Whether every row that opened a kind before still does. */
function asOpen(before: When, after: When): boolean {
  if (after === null) return true;
  if (before === null) return false;
  return Object.entries(after).every(([column, values]) => before[column]?.every((value) => values.includes(value)) === true);
}

function opened(manifest: AppManifest): { at: string; table: string; kind: string; when: When }[] {
  return (manifest.publicAccess ?? []).flatMap((entry) => publicDocumentsOf(entry).map(({ kind, when }) => ({ at: JSON.stringify([entry.key ?? CUSTOMER_KEY, entry.table, kind]), table: entry.table, kind, when })));
}

export function documentsNarrowedBy(running: Manifest | null, next: Manifest): DocumentNarrowed[] {
  if (running?.kind !== 'app' || next.kind !== 'app') return [];
  const after = opened(next);
  const out = new Map<string, DocumentNarrowed>();
  for (const before of opened(running)) {
    const now = after.filter((one) => one.at === before.at);
    if (now.length === 0 || now.some((one) => asOpen(before.when, one.when))) continue;
    const document = (next.documents ?? []).find((one) => one.kind === before.kind && one.table === before.table);
    out.set(`${before.table} ${before.kind}`, { kind: before.kind, table: before.table, name: document?.name ?? before.kind });
  }
  return [...out.values()];
}
