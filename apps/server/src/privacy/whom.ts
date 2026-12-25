// SPDX-License-Identifier: MIT
/**
 * WHOM A MEMBER OF STAFF MEANS BY AN ADDRESS (`whose.ts` says who an address
 * may stand for). Most stand for one person, and that is who is found. Where
 * an address is somebody's own and also stands on other people's rows for
 * letters, or on several rows for letters alone, everybody is named, with
 * their app, and one is picked:
 *
 *  - `itself`: the person whose address it is, with everything kept under it;
 *  - one of the others, by their row (`children.ts`).
 *
 * Whoever is not picked stays untouched, and is named beside what is found
 * (`others`).
 */
import { ConflictError } from '../errors.js';
import type { AppScope } from './scope.js';
import { findPerson, type PrivacyFindDeps } from './sources.js';
import { holdersOf, personOfRow, type AddressHolder, type Person } from './whose.js';

/** One of the people to pick from. */
export interface PickedFrom {
  /** The person whose own address it is; absent, a row it stands on for letters. */
  itself?: true;
  /** Their row; none where only what is kept under the address itself is left (an unlinked order). */
  row: { connectionId: string; table: string; key: string } | null;
  app: string | null;
  /** The list the row is on. */
  label: string | null;
  name: string | null;
  /** Other rows of the same person, in this app or another. */
  also?: { app: string; label: string; name: string | null }[];
}

export interface Whom {
  /** Who is meant; null while one has to be picked. */
  person: Person | null;
  /** Everybody it may be, when one has to be picked. */
  sharing: PickedFrom[];
  /** With somebody found: the others the address stands for, who stay untouched. */
  others: AddressHolder[];
}

const rowOf = ({ connectionId, table, key }: AddressHolder) => ({ connectionId, table, key });

/** Whom an address (normalised) means, within the scope; `itself`: the person whose address it is, picked before. */
export async function whomOf(deps: PrivacyFindDeps, address: string, scope: AppScope | undefined, itself = false): Promise<Whom> {
  const { own, letters } = await holdersOf(deps, address, scope);
  const theirs: Person = { address, rows: [], except: letters.map(rowOf) };
  if (letters.length === 0 || itself) return { person: theirs, sharing: [], others: letters };
  // On the do-not-email list alone, an address is still nobody's.
  const holds = own.length > 0 || (await findPerson(deps, theirs, scope)).sources.some((source) => source.kind !== 'stop-list');
  if (!holds && letters.length === 1) return { person: await personOfRow(deps, letters[0]!, scope), sharing: [], others: [] };
  const [first, ...also] = own;
  const self: PickedFrom = { itself: true, row: first === undefined ? null : rowOf(first), app: first?.app ?? null, label: first?.label ?? null, name: first?.name ?? null, ...(also.length === 0 ? {} : { also: also.map(({ app, label, name }) => ({ app, label, name })) }) };
  return { person: null, sharing: [...(holds ? [self] : []), ...letters.map((one): PickedFrom => ({ row: rowOf(one), app: one.app, label: one.label, name: one.name }))], others: [] };
}

/** The person meant, or a refusal: one of several has to be picked first. */
export function meant(whom: Whom): Person {
  if (whom.person === null) throw new ConflictError('This address belongs to several people. Choose one of them.', 'CONFLICT', { reason: 'address-shared', people: whom.sharing.length });
  return whom.person;
}
