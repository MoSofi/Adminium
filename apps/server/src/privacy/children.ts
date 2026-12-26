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
 * One who has an address of their own is not listed: they are found by it.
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
import { rowKeyOf } from '../payments/payables.js';
import { linksOf } from './child-links.js';
import type { AppScope } from './scope.js';
import { addressIs, sameRow } from './reading.js';
import { isAddress } from './values.js';
import type { AddressHolder, Person } from './whose.js';

/** A child somebody follows, or followed: what the page shows, and what names them in the next request. */
export interface GuardedChild extends AddressHolder {
  /** `waiting`: the link was never confirmed; `ended`: it reached them once. */
  link: 'active' | 'waiting' | 'ended';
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
        name: one.name === null || blank(child[one.name]) ? null : String(child[one.name]),
        link: state === one.spec.state.active ? 'active' : state === one.spec.state.ended ? 'ended' : 'waiting',
      };
      const key = JSON.stringify([found.connectionId, found.table, found.key]);
      // Linked twice (once ended, once again): as it stands best.
      if (!out.has(key) || found.link === 'active') out.set(key, found);
    }
  }
  return [...out.values()].sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '') || a.key.localeCompare(b.key));
}
