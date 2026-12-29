// SPDX-License-Identifier: MIT
/**
 * WHICH KINDS OF DOCUMENT AN APP'S CUSTOMERS MAY OPEN, ENTRY BY ENTRY.
 *
 * The app's entries say it (`publicAccess[].documents`): a kind by its name,
 * or with `when`, the states of the row it is theirs in: an invoice once the
 * order is paid. The public doors ask it before they draw or show one, and a
 * document keeps it when it is drawn (`holders.ts`), so that one the office
 * drew of an unpaid order never opens to the customer because the order was
 * paid later, and one drawn while it was paid stays theirs when it is
 * cancelled.
 */
import { publicDocumentsOf, type AppManifest } from '@adminium/manifest';
import { appTablesRepo, manifestsRepo, type MetaDb } from '@adminium/meta';

import { planPublicEndpoints } from '../apps/manifest-public.js';
import type { RecordFilter } from '../crud/filters.js';

/** The kinds one entry opens, each with what its row must be, or null where any row will do. */
export type DeclaredKinds = ReadonlyMap<string, RecordFilter | null>;

const NO_SECRETS = {
  encrypt: (): string => {
    throw new Error('documents never store a credential');
  },
  decrypt: (): string => {
    throw new Error('documents never read a credential');
  },
};

/** The states a kind is a customer's in, as a filter of its row. */
export function documentCondition(when: Readonly<Record<string, readonly (string | number | boolean | null)[]>> | null): RecordFilter | null {
  if (when === null) return null;
  const conditions = Object.entries(when).map(([column, among]): RecordFilter => {
    // `null` is "still empty": a value never equals null, so it is asked apart.
    const values = among.filter((value): value is string | number | boolean => value !== null);
    const either: RecordFilter[] = [
      ...(values.length === 0 ? [] : [{ column, op: 'in', value: values } as RecordFilter]),
      ...(values.length === among.length ? [] : [{ column, op: 'is_null' } as RecordFilter]),
    ];
    return either.length === 1 ? either[0]! : { or: either };
  });
  return conditions.length === 1 ? conditions[0]! : { and: conditions };
}

/** What an installed app's entries open, by the ref its install gave each; nothing for an app that is not on this connection. */
export async function declaredDocuments(meta: MetaDb, app: string, connectionId: string): Promise<ReadonlyMap<string, DeclaredKinds>> {
  const out = new Map<string, DeclaredKinds>();
  const installed = await manifestsRepo(meta, NO_SECRETS).findInScope(app, connectionId);
  const manifest = installed?.document as AppManifest | undefined;
  // The app's own install, on this connection, and nothing else.
  if (installed === null || installed === undefined || installed.row.connectionId !== connectionId || manifest?.kind !== 'app') return out;
  if (!(manifest.publicAccess ?? []).some((entry) => entry.documents !== undefined)) return out;
  const planned = planPublicEndpoints(manifest, await appTablesRepo(meta).realNames(connectionId, app), null);
  (manifest.publicAccess ?? []).forEach((entry, index) => {
    const ref = planned[index]?.ref;
    const kinds = publicDocumentsOf(entry);
    if (ref !== undefined && kinds.length > 0) out.set(ref, new Map(kinds.map(({ kind, when }) => [kind, documentCondition(when)])));
  });
  return out;
}
