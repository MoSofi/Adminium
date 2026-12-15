// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A STAFF CREATE'S PERSON, FOUND BY THE ADDRESS TYPED: the same find-or-make a
 * guest's create runs (`crud/person.ts`), for an app entry that says staff too
 * (`publicAccess[].identity.staff`).
 *
 * A row staff make on the dashboard's own form (a walk-in's booking, typed in
 * at the desk) that leaves the person's link empty and holds an address is
 * linked to the person with that address, or a person is made with it and the
 * details the entry fills a new one with. What a person's link carries — their
 * review e-mail, their own rows, their "no" — then reaches the row as it does
 * one a guest made.
 *
 * Read from the app's installed manifest, as it stands: the entry on this
 * table whose identity says `staff`, and the address column of its person
 * table (`people`). Nothing is linked for a row that names its person already,
 * an address that is not one, or an address on file only in another case or
 * with spaces (a look-alike links nobody, as for a guest).
 */
import { appTablesRepo, manifestsRepo, realTableOf, type MetaDb } from '@adminium/meta';

import type { ResolvedTable, SnapshotView } from './identifiers.js';
import type { Row } from './mask.js';

/** What a staff create of a table finds its person by. */
export interface StaffPersonRule {
  /** The person table, as this database has it. */
  people: ResolvedTable;
  /** The person table's address column. */
  address: string;
  /** This table's column holding the address typed. */
  email: string;
  /** This table's link to the person. */
  link: string;
  /** The person table's columns a new person is filled with, from this table's. */
  fill: Readonly<Record<string, string>>;
}

type Doc = Readonly<Record<string, unknown>>;

const NO_SECRETS = {
  encrypt: (): string => {
    throw new Error('reading an app\'s entries never stores a credential');
  },
  decrypt: (): string => {
    throw new Error('reading an app\'s entries never reads a credential');
  },
};

const isDoc = (value: unknown): value is Doc => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null);

/** The rule a staff create of this table finds its person by, or null when its app says none. */
export async function staffPersonRuleOf(meta: MetaDb, view: SnapshotView, tableId: string): Promise<StaffPersonRule | null> {
  const resolve = (real: string): ResolvedTable | null => {
    try {
      return view.table(real);
    } catch {
      return null;
    }
  };
  const records = await appTablesRepo(meta).forConnection(view.connectionId);
  const own = records.find((record) => resolve(realTableOf(record))?.id === tableId);
  if (own === undefined) return null;
  const entry = (await manifestsRepo(meta, NO_SECRETS).list('app')).find(
    (one) => one.row.manifestKey === own.appKey && (one.row.connectionId === view.connectionId || one.row.connectionId === null) && one.row.status === 'installed',
  );
  if (entry === undefined || !isDoc(entry.document)) return null;
  const document = entry.document;
  const tableOf = (ref: string): ResolvedTable | null => {
    const record = records.find((one) => one.appKey === own.appKey && one.ref === ref);
    return record === undefined ? null : resolve(realTableOf(record));
  };
  const entries = Array.isArray(document['publicAccess']) ? document['publicAccess'] : [];
  for (const one of entries) {
    if (!isDoc(one) || one['table'] !== own.ref || !isDoc(one['identity']) || one['identity']['staff'] !== true) continue;
    const identity = one['identity'];
    const peopleRef = text(identity['table']);
    const email = text(identity['email']);
    const link = text(identity['link']);
    if (peopleRef === null || email === null || link === null) continue;
    const people = tableOf(peopleRef);
    const word = (Array.isArray(document['people']) ? document['people'] : []).find((p): p is Doc => isDoc(p) && p['table'] === peopleRef);
    const address = text(word?.['email']);
    if (people === null || address === null || people.primaryKey.length !== 1) continue;
    const thisTable = view.table(tableId);
    if (!thisTable.columns.has(email) || !thisTable.columns.has(link) || !people.columns.has(address)) continue;
    const fill: Record<string, string> = {};
    if (isDoc(identity['fill'])) {
      for (const [target, source] of Object.entries(identity['fill'])) if (typeof source === 'string' && people.columns.has(target) && thisTable.columns.has(source)) fill[target] = source;
    }
    return { people, address, email, link, fill };
  }
  return null;
}

/** The new person's columns, from the row's values (an empty one fills nothing). */
export function staffPersonFill(rule: StaffPersonRule, values: Readonly<Row>): Row {
  const out: Row = {};
  for (const [target, source] of Object.entries(rule.fill)) {
    const value = values[source];
    if (value !== null && value !== undefined && !(typeof value === 'string' && value.trim() === '')) out[target] = value;
  }
  return out;
}
