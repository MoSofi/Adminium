// SPDX-License-Identifier: MIT
/**
 * WHO AN INSTALL'S CUSTOMERS DEAL WITH: the business identity of one install.
 *
 * The owner's own words in Studio first. While they wrote none, the app's
 * settings columns its `legal.identity` names, read live from the install's
 * own database, so there is no second copy of the shop's name to drift.
 * Never another install's, and never the server's: an install that has none
 * has none, and its owner is told (`missingKinds`, the needs read).
 *
 * The same live read answers whether the install sells to consumers in the
 * EU (`legal.eu`): a yes/no in its settings row; unreadable is "not known",
 * which counts the EU texts as needed. An empty value is "not said" (needed
 * too), except in a column Adminium works out (a `formula`, the legal kit's
 * `eu_on`: 1 while the EU parts show, empty while they do not), where empty
 * is the formula's "no". The kit's rule: no country set shows the EU parts;
 * a country outside the EU, unless the owner says yes, does not.
 */
import type { LegalIdentitySource } from '@adminium/manifest';
import { legalTextsRepo, snapshotsRepo, type LegalIdentity, type MetaDb } from '@adminium/meta';
import type { Kysely } from 'kysely';

import { resolveTableRef, tableRefIndex, type TableRefModel } from '../apps/table-ref.js';
import type { SourceDatabase } from '../connections/manager.js';
import { settingsRow } from '../crud/settings-row.js';
import type { LegalInstall } from './store.js';

export interface IdentityDeps {
  meta: MetaDb;
  /** An install's own database; without it nothing is read live. */
  dataFor?: ((connectionId: string) => Promise<Kysely<SourceDatabase>>) | undefined;
}

export interface EffectiveIdentity {
  /** `studio`: the owner wrote it; `app`: read from the app's own settings. */
  source: 'studio' | 'app';
  identity: LegalIdentity;
}

const text = (value: unknown): string | undefined => (typeof value === 'string' && value.trim() !== '' ? value.trim() : typeof value === 'number' ? String(value) : undefined);

/** Whether an identity names the business at all. */
export const named = (identity: LegalIdentity | null | undefined): identity is LegalIdentity & { name: string } => text(identity?.name) !== undefined;

/** The database table one of the install's own tables is, by the manifest's name for it; null when it is not there. */
export async function installTableOf(meta: MetaDb, install: LegalInstall, ref: string): Promise<string | null> {
  if (install.connectionId === null) return null;
  const snapshot = await snapshotsRepo(meta).latest(install.connectionId);
  if (snapshot === null) return null;
  const index = await tableRefIndex(meta, install.connectionId, snapshot.schema as TableRefModel);
  return resolveTableRef(index, `${install.key}:${ref}`)?.tableId ?? null;
}

/** The install's settings row, only the columns asked; null when it cannot be read. */
export async function settingsOf(deps: IdentityDeps, install: LegalInstall, table: string, columns: readonly string[]): Promise<Record<string, unknown> | null> {
  if (deps.dataFor === undefined || install.connectionId === null) return null;
  try {
    const id = await installTableOf(deps.meta, install, table);
    if (id === null) return null;
    return (await settingsRow(await deps.dataFor(install.connectionId), id, [...new Set(columns)])) ?? null;
  } catch {
    return null;
  }
}

/** What the app's own settings say of the business, read now; null when the app names no columns or they hold no name. */
export async function liveIdentityOf(deps: IdentityDeps, install: LegalInstall, source: LegalIdentitySource | undefined = install.legal?.identity): Promise<LegalIdentity | null> {
  if (source === undefined) return null;
  const columns = [source.name, ...(source.address ?? []), ...(source.email === undefined ? [] : [source.email]), ...(source.phone === undefined ? [] : [source.phone]), ...(source.vatId === undefined ? [] : [source.vatId])];
  const row = await settingsOf(deps, install, source.table, columns);
  if (row === null) return null;
  const address = (source.address ?? []).map((column) => text(row[column])).filter((line): line is string => line !== undefined);
  const identity: LegalIdentity = {
    name: text(row[source.name]),
    ...(address.length === 0 ? {} : { address: address.join('\n') }),
    ...(source.email === undefined || text(row[source.email]) === undefined ? {} : { email: text(row[source.email]) }),
    ...(source.phone === undefined || text(row[source.phone]) === undefined ? {} : { phone: text(row[source.phone]) }),
    ...(source.vatId === undefined || text(row[source.vatId]) === undefined ? {} : { vatId: text(row[source.vatId]) }),
  };
  return named(identity) ? identity : null;
}

/** The identity the install's customers read: the owner's from Studio, else the app's own settings; null when neither names the business. */
export async function identityOf(deps: IdentityDeps, install: LegalInstall): Promise<EffectiveIdentity | null> {
  const stored = (await legalTextsRepo(deps.meta).sourceOfInstall(install.id))?.identity ?? null;
  if (named(stored)) return { source: 'studio', identity: stored };
  const live = await liveIdentityOf(deps, install);
  return live === null ? null : { source: 'app', identity: live };
}

/** The numbers a business is taxed under. */
export interface SellerNumbers {
  taxNumber?: string | undefined;
  vatId?: string | undefined;
}

/**
 * The numbers an install's own documents name their seller by: the VAT ID the owner wrote under Legal texts, else the
 * app's settings. Apart from the identity customers read: a tax number is printed on an invoice and shown nowhere else.
 */
export async function sellerNumbersOf(deps: IdentityDeps, install: LegalInstall): Promise<SellerNumbers> {
  const source = install.legal?.identity;
  const columns = [source?.taxNumber, source?.vatId].filter((column): column is string => column !== undefined);
  const row = source === undefined || columns.length === 0 ? null : await settingsOf(deps, install, source.table, columns);
  const said = (column: string | undefined): string | undefined => (column === undefined || row === null ? undefined : text(row[column]));
  const taxNumber = said(source?.taxNumber);
  const vatId = text((await storedIdentityOf(deps.meta, install.id))?.vatId) ?? said(source?.vatId);
  return { ...(taxNumber === undefined ? {} : { taxNumber }), ...(vatId === undefined ? {} : { vatId }) };
}

/** The owner's own identity for an install, from Studio alone: what a caller with no database at hand reads. */
export async function storedIdentityOf(meta: MetaDb, installId: string): Promise<LegalIdentity | null> {
  const stored = (await legalTextsRepo(meta).sourceOfInstall(installId))?.identity ?? null;
  return named(stored) ? stored : null;
}

/** Whether the install sells to consumers in the EU, as its settings say now; null when it names no switch or it cannot be read. */
export async function sellsInEuOf(deps: IdentityDeps, install: LegalInstall): Promise<boolean | null> {
  const switched = install.legal?.eu;
  if (switched === undefined) return null;
  const row = await settingsOf(deps, install, switched.table, [switched.column]);
  if (row === null) return null;
  const value = row[switched.column];
  if (value === true || value === 1 || value === '1' || value === 't' || value === 'true') return true;
  if (value === false || value === 0 || value === '0' || value === 'f' || value === 'false') return false;
  if ((value === null || value === undefined || value === '') && install.euWorkedOut === true) return false;
  return null;
}
