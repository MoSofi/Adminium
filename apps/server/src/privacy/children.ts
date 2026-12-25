// SPDX-License-Identifier: MIT
/**
 * A CHILD WITH NO ADDRESS, FOUND THROUGH THEIR GUARDIAN.
 *
 * A child a guardian (or the office) added has a name and a birth date and
 * nothing to be found by. So the Privacy page lists them under the guardian's
 * own address, by the app's links (`guardians`), and each can then be
 * downloaded or erased by itself: their one row is the way in, and all that
 * hangs on it goes as anybody's does (`erase.ts`). The guardian's own data is
 * not touched, nor another child's.
 *
 * A child is reached this way alone. The guardian's address is asked for again
 * with every step, and only a child it still finds is answered: a request that
 * names some other row of the people table finds nobody. One who has an
 * address of their own is not listed: they are found by it.
 *
 * Somebody who shares the address is reached the same way (`whose.ts`): one of
 * several people a family's address may mean, chosen by name and then
 * downloaded or erased by themself.
 *
 * Their membership, which the guardian pays for, ends with the period paid
 * for, and stays the guardian's record. Every link to them is ended with the
 * erasure, so nobody acts for somebody who is gone.
 */
import { guardianLinkTables, type Guardians } from '@adminium/manifest';
import { appTablesRepo, manifestsRepo, realTableOf, type MetaDb } from '@adminium/meta';
import { sql, type Kysely } from 'kysely';

import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { bindWriteValue } from '../crud/write-values.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import { NotFoundError } from '../errors.js';
import { parseRecordId } from '../crud/records.js';
import { rowKeyOf } from '../payments/payables.js';
import { addressColumnsOf, keyColumnOf } from '../people/declared.js';
import { peopleTablesOf } from '../people/tables-of.js';
import { eraseRowPerson, previewRowErasure, type EraseDeps, type ErasePreview, type EraseResult, type EraseScope } from './erase.js';
import { inScope, type AppScope } from './scope.js';
import { addressIs, NO_SECRETS, PRESENT, searchAddress, tableOf, type RowTarget } from './sources.js';
import { again } from './again.js';
import { isAddress } from './values.js';
import { holdersOf, personAt, personOfRow, sameRow, type AddressHolder, type Person } from './whose.js';

/** A child somebody follows, or followed: what the page shows, and what names them in the next request. */
export interface GuardedChild extends AddressHolder {
  /** `waiting`: the link was never confirmed; `ended`: it reached them once. */
  link: 'active' | 'waiting' | 'ended';
}

/** Somebody chosen by name under an address: one who shares it, or a child found through it. */
export type NamedPerson = AddressHolder;

interface Links {
  connectionId: string;
  db: Kysely<SourceDatabase>;
  view: SnapshotView;
  app: string;
  spec: Guardians;
  people: ResolvedTable;
  /** The columns that hold an address of a person, and the one they are known by (`people/declared.ts`). */
  emails: string[];
  known: string | null;
  name: string | null;
  links: ResolvedTable;
}

/** Every app that says who follows whom, within the scope, with its tables as they are here. */
async function linksOf(meta: MetaDb, manager: Pick<ConnectionManager, 'data'>, scope: AppScope | undefined, only?: string): Promise<Links[]> {
  const out: Links[] = [];
  for (const entry of await manifestsRepo(meta, NO_SECRETS).list('app')) {
    const { connectionId } = entry.row;
    if (connectionId === null || (only !== undefined && only !== connectionId) || !PRESENT.has(entry.row.status) || !inScope(scope, entry.row.id)) continue;
    const access = (entry.document as { publicAccess?: { table: string; guardians?: Guardians }[] }).publicAccess ?? [];
    const declared = guardianLinkTables(access);
    if (declared.size === 0) continue;
    const view = await loadSnapshotView(meta, connectionId, { forPrivacy: true }).catch(() => null);
    if (view === null) continue;
    const records = (await appTablesRepo(meta).forConnection(connectionId)).filter((record) => record.appKey === entry.row.manifestKey && record.state !== 'dropped');
    const real = (ref: string): ResolvedTable | null => {
      const record = records.find((one) => one.ref === ref);
      return record === undefined ? null : tableOf(view, realTableOf(record));
    };
    const { db } = await manager.data(connectionId);
    for (const [linkRef, { identity, guardians }] of declared) {
      const links = real(linkRef);
      const people = real(identity);
      const said = people === null ? undefined : (await peopleTablesOf(meta).all(connectionId, view.model)).find((one) => one.appKey === entry.row.manifestKey && one.kind === 'people' && tableOf(view, one.table)?.id === people.id);
      if (links === null || people === null || said === undefined || addressColumnsOf(said).length === 0 || people.primaryKey.length !== 1 || links.primaryKey.length !== 1) continue;
      out.push({ connectionId, db, view, app: entry.row.manifestKey, spec: guardians, people, emails: addressColumnsOf(said), known: keyColumnOf(said), name: typeof said.name === 'string' ? said.name : null, links });
    }
  }
  return out;
}

const blank = (value: unknown): boolean => value === null || value === undefined || String(value).trim() === '';

/** The children with no address of their own whom this person follows, or followed. */
export async function childrenOf(deps: { meta: MetaDb; manager: Pick<ConnectionManager, 'data'> }, person: Person, scope?: AppScope): Promise<GuardedChild[]> {
  const { address } = person;
  if (address === '' && person.rows.length === 0) return [];
  const out = new Map<string, GuardedChild>();
  for (const one of await linksOf(deps.meta, deps.manager, scope)) {
    const id = one.people.primaryKey[0]!;
    const { known } = one;
    const byAddress = address === '' || known === null ? [] : ((await one.db.selectFrom(one.people.id as never).select([sql.ref(id).as('key'), sql.ref(known).as('address')] as never).where(addressIs(known, address)).execute()) as { key: unknown; address: unknown }[]).filter((row) => isAddress(row.address, address)).map((row) => row.key);
    const guardians = [...new Set([...byAddress, ...person.rows.filter((row) => sameRow(row, { connectionId: one.connectionId, table: one.people.id, key: row.key })).map((row) => parseRecordId(one.people, row.key)[id])])];
    if (guardians.length === 0) continue;
    const links = (await one.db.selectFrom(one.links.id as never).selectAll().where(sql.ref(one.spec.guardian), 'in', guardians as never).execute()) as Row[];
    for (const link of links) {
      const child = ((await one.db.selectFrom(one.people.id as never).selectAll().where(sql.ref(id), '=', link[one.spec.student] as never).limit(1).executeTakeFirst()) ?? null) as Row | null;
      if (child === null || one.emails.some((column) => !blank(child[column]))) continue;
      const state = link[one.spec.state.column];
      const found: GuardedChild = {
        connectionId: one.connectionId,
        table: one.people.id,
        key: rowKeyOf(one.people, child),
        app: one.app,
        label: one.people.table.label ?? one.people.name,
        // A people table whose reading is logged shows no name here: the download, which logs it, does.
        name: one.name === null || one.people.table.readLog !== undefined || blank(child[one.name]) ? null : String(child[one.name]),
        link: state === one.spec.state.active ? 'active' : state === one.spec.state.ended ? 'ended' : 'waiting',
      };
      const key = JSON.stringify([found.connectionId, found.table, found.key]);
      // Linked twice (once ended, once again): as it stands best.
      if (!out.has(key) || found.link === 'active') out.set(key, found);
    }
  }
  return [...out.values()].sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '') || a.key.localeCompare(b.key));
}

/** The child, or the one of several who share it, a request names: still found through that address; 404 for any other row. */
export async function childThrough(deps: { meta: MetaDb; manager: Pick<ConnectionManager, 'data'> }, rawAddress: string, target: RowTarget, scope?: AppScope): Promise<NamedPerson> {
  const address = searchAddress(rawAddress);
  const { letters } = await holdersOf(deps, address, scope);
  let found: NamedPerson | undefined = letters.find((one) => sameRow(one, target)) ?? (await childrenOf(deps, await personAt(deps, address, scope), scope)).find((one) => sameRow(one, target));
  // A child of somebody the address stands for by letters alone, who was found by it.
  for (const one of letters) found ??= (await childrenOf(deps, await personOfRow(deps, one, scope), scope)).find((child) => sameRow(child, target));
  if (found === undefined) throw new NotFoundError('There is no such child of this person.');
  return found;
}

/** What erasing the child would do (nothing is written). */
export async function previewChildErasure(deps: EraseDeps, child: NamedPerson, scope: EraseScope): Promise<ErasePreview> {
  return previewRowErasure(deps, child, scope);
}

/** Erases the child, and ends every link to them. Run again, it finds the same row and changes nothing. */
export async function eraseChild(deps: EraseDeps, child: NamedPerson, scope: EraseScope): Promise<EraseResult> {
  const result = await eraseRowPerson(deps, child, scope);
  let ended = 0;
  for (const one of await linksOf(deps.meta, deps.manager, scope.apps, child.connectionId)) {
    if (one.people.id !== child.table || one.spec.state.ended === undefined) continue;
    const at = one.spec.ended === undefined ? undefined : one.links.columns.get(one.spec.ended);
    const { dialect } = await deps.manager.data(one.connectionId);
    const done = await again(() => one.db
      .updateTable(one.links.id as never)
      .set({ [one.spec.state.column]: one.spec.state.ended, ...(at === undefined ? {} : { [at.name]: bindWriteValue(at, new Date((deps.now ?? Date.now)()).toISOString(), dialect) }) } as never)
      .where(sql.ref(one.spec.student), '=', child.key as never)
      .where(sql.ref(one.spec.state.column), '<>', one.spec.state.ended as never)
      .executeTakeFirst());
    ended += Number(done.numUpdatedRows ?? 0);
  }
  return ended === 0 ? result : { ...result, counts: { ...result.counts, 'guardian-links': ended } };
}
