// SPDX-License-Identifier: MIT
/**
 * WHAT AN ERASURE KEEPS OF SOMEBODY, AND WHY, by kind and number and never
 * with the data itself: said before it (the preview, "What stays"), in its
 * result, and in its audit entry. One reading for all of them:
 *
 *  - what the law and the set times keep (`what-stays.ts`);
 *  - what they still hold with a balance (`held-values.ts`), and a membership
 *    paid for (`memberships/privacy.ts`), until it ends;
 *  - what stands elsewhere under the address their letters go to, by their
 *    name or by none. They never proved that address (`whose.ts`), so it is
 *    not taken; whoever erases them is told that it is there, and can look
 *    that address up. Under somebody else's name it is somebody else's, and
 *    not said;
 *  - what holds a number of theirs on a row that names somebody and has
 *    neither an address nor a link: in doubt it is somebody else's, so it is
 *    not taken, and said for the same reason.
 */
import type { MetaDb } from '@adminium/meta';

import type { ConnectionManager } from '../connections/manager.js';
import { normaliseAddress } from '../public-api/claim-code.js';
import type { LiveMembers, PersonRow } from '../memberships/privacy.js';
import { storedDefaultCountry } from '../sms/country.js';
import { phoneColumnsOf } from './copy-rows.js';
import { countHeldOf } from './held-values.js';
import { searchedNumber, type SearchedNumber } from './number-rows.js';
import { peopleAt, peopleWith, sameName, type PeopleListDeps } from './people-list.js';
import { sameRow, type RowTarget } from './reading.js';
import type { AppScope } from './scope.js';
import { findPerson, ownRowsOf } from './sources.js';
import { whatStays, type StaysItem } from './what-stays.js';
import { holderOf, tablesOf, type Person } from './whose.js';

export interface KeptDeps extends PeopleListDeps {
  meta: MetaDb;
  manager: Pick<ConnectionManager, 'data'>;
  now?: (() => number) | undefined;
}

/** What is kept, as the result and the audit entry say it. */
export type KeptItem = Omit<StaysItem, 'connectionId'>;

export const keptItems = (items: readonly StaysItem[]): KeptItem[] =>
  items.map(({ connectionId: _connectionId, ...item }) => item);

/** The memberships that go on, asked by the erasure's own door. */
type LiveMemberships = (rows: readonly PersonRow[]) => Promise<LiveMembers[]>;

/** Everything of a person that an erasure keeps. Read before it: afterwards nothing says any more whose it is. */
export async function staysOf(deps: KeptDeps, person: Person, apps: AppScope, memberships?: LiveMemberships): Promise<StaysItem[]> {
  const found = await findPerson(deps, person, apps);
  // Nothing is said of them where nothing says who they are: a number alone.
  const items = person.address === '' && person.rows.length === 0 ? [] : await whatStays(deps.meta, found, apps === null && person.address !== '');
  const rows = found.sources.filter((source) => (source.kind === 'people' || source.kind === 'copy') && source.connectionId !== null && source.table !== null).flatMap((source) => source.keys.map((key) => ({ connectionId: source.connectionId!, table: source.table!, key })));
  for (const one of memberships === undefined ? [] : await memberships(rows)) {
    // Their own row, where the membership only links to it, is emptied by the erasure itself: what stays of them is the address on the membership.
    const emptied = one.person !== undefined && found.sources.some((source) => source.kind === 'people' && source.connectionId === one.connectionId && source.table === one.person && source.keptByLaw === null);
    const holds = !emptied ? undefined : one.paidByOther === true ? 'payer' : 'address';
    items.push({ kind: 'memberships', reason: 'live-membership', count: one.count, keptDays: null, forever: false, connectionId: one.connectionId, table: one.table, ...(one.app === undefined ? {} : { app: one.app }), ...(one.label === undefined ? {} : { label: one.label }), ...(holds === undefined ? {} : { holds }) });
  }
  for (const one of await countHeldOf({ meta: deps.meta, manager: deps.manager, now: deps.now ?? Date.now }, person, apps)) {
    if (one.kept > 0) items.push({ kind: 'held-values', reason: 'live-balance', count: one.kept, keptDays: null, forever: false, connectionId: one.connectionId, table: one.table, app: one.addOn, label: one.label });
  }
  return [...items, ...(await elsewhere(deps, person, apps))];
}

/** What is kept that may be theirs, where nothing proves it. */
export const elsewhere = async (deps: KeptDeps, person: Person, apps: AppScope): Promise<StaysItem[]> => [...(await underLetters(deps, person, apps)), ...(await underNumbers(deps, person, apps))];

/** What stands under the addresses their letters go to, as theirs by its name, or nobody's. */
async function underLetters(deps: KeptDeps, person: Person, apps: AppScope): Promise<StaysItem[]> {
  const items = new Map<string, StaysItem>();
  const seen = new Set<string>();
  for (const one of await tablesOf(deps, apps)) {
    const { entry, table, connectionId } = one;
    if (entry.signIn === undefined || entry.email === null) continue;
    for (const row of await ownRowsOf(one.db, { connectionId, entry, table, address: person.address, named: person.rows, except: person.except })) {
      const own: RowTarget = { connectionId, table: table.id, key: holderOf(one, row).key };
      const raw = row[entry.email];
      const letters = typeof raw === 'string' ? normaliseAddress(raw) : '';
      if (letters === '' || letters === person.address || letters === person.known || seen.has(letters)) continue;
      seen.add(letters);
      const name = sameName(holderOf(one, row, true).name);
      for (const line of (await peopleAt(deps, letters, apps)).people) {
        if ((line.by !== 'own' && line.by !== 'address') || (line.name !== null && sameName(line.name) !== name) || line.rows.some((other) => sameRow(other, own))) continue;
        for (const source of (await findPerson(deps, line.person, apps)).sources) {
          if (source.kind === 'stop-list') continue;
          const held = items.get(source.id);
          if (held !== undefined) held.count = (held.count ?? 0) + source.count;
          else items.set(source.id, { kind: 'other-address', reason: 'not-proved', count: source.count, keptDays: null, forever: false, source: source.kind, ...(source.connectionId === null ? {} : { connectionId: source.connectionId }), ...(source.table === null ? {} : { table: source.table }), ...(source.app === null ? {} : { app: source.app }), ...(source.label === null ? {} : { label: source.label }) });
        }
      }
    }
  }
  return [...items.values()];
}

/** The named rows that hold a number of theirs, with no address and no link to anybody. */
async function underNumbers(deps: KeptDeps, person: Person, apps: AppScope): Promise<StaysItem[]> {
  const country = await storedDefaultCountry(deps.meta)();
  const numbers = new Map<string, SearchedNumber>();
  const theirs: RowTarget[] = [...person.rows, ...person.except];
  for (const one of await tablesOf(deps, apps, true)) {
    const { entry, table, connectionId } = one;
    const phones = phoneColumnsOf(table, entry.phone);
    for (const row of await ownRowsOf(one.db, { connectionId, entry, table, address: person.address, named: person.rows, except: person.except })) {
      theirs.push({ connectionId, table: table.id, key: holderOf(one, row).key });
      for (const column of phones) {
        const number = typeof row[column] === 'string' ? searchedNumber(row[column], country) : null;
        if (number !== null && (number.e164 === null || number.e164 !== person.phone?.e164)) numbers.set(number.e164 ?? number.digits, number);
      }
    }
  }
  const items = new Map<string, StaysItem>();
  const seen: RowTarget[] = [];
  for (const number of numbers.values()) {
    for (const line of (await peopleWith(deps, number, apps)).people) {
      const [row] = line.rows;
      const place = line.places[0];
      if (line.by !== 'own' || line.person.address !== '' || line.person.known !== undefined || row === undefined || place === undefined) continue;
      if ([...theirs, ...seen].some((other) => sameRow(other, row))) continue;
      seen.push(row);
      const held = items.get(`${row.connectionId}\u0000${row.table}`);
      if (held !== undefined) held.count = (held.count ?? 0) + 1;
      else items.set(`${row.connectionId}\u0000${row.table}`, { kind: 'other-number', reason: 'not-proved', count: 1, keptDays: null, forever: false, source: 'copy', connectionId: row.connectionId, table: row.table, ...place });
    }
  }
  return [...items.values()];
}
