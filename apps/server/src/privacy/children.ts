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
import type { MetaDb } from '@adminium/meta';
import { sql } from 'kysely';

import type { ConnectionManager } from '../connections/manager.js';
import type { Row } from '../crud/mask.js';
import { parseRecordId } from '../crud/records.js';
import { NotFoundError } from '../errors.js';
import { rowKeyOf } from '../payments/payables.js';
import { linksOf } from './child-links.js';
import { eraseRowPerson, previewRowErasure, type EraseDeps, type ErasePreview, type EraseResult, type EraseScope } from './erase.js';
import type { AppScope } from './scope.js';
import { addressIs, searchAddress, type RowTarget } from './sources.js';
import { isAddress } from './values.js';
import { holdersOf, personAt, personOfRow, sameRow, type AddressHolder, type Person } from './whose.js';

/** A child somebody follows, or followed: what the page shows, and what names them in the next request. */
export interface GuardedChild extends AddressHolder {
  /** `waiting`: the link was never confirmed; `ended`: it reached them once. */
  link: 'active' | 'waiting' | 'ended';
}

/** Somebody chosen by name under an address: one who shares it, or a child found through it. */
export type NamedPerson = AddressHolder;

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

/** Erases the child, and ends every link to them (`asked`: the address they were found through). Run again, it goes on where it stopped. */
export async function eraseChild(deps: EraseDeps, child: NamedPerson, scope: EraseScope, asked: string): Promise<EraseResult> {
  return eraseRowPerson(deps, child, { ...scope, asked: { address: asked, name: child.name, child } });
}
