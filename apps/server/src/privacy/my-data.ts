// SPDX-License-Identifier: MIT
/**
 * "MY DATA": what somebody who proved an address on a public page is handed.
 *
 * What is kept under the address, and their own row with what hangs on it. An
 * address may be a family's, so a row that says another name than theirs is
 * left out, with what hangs on it; where their own row says no name, every
 * named row but theirs is. A row that says no name stays in: nothing on it
 * says whose it is, so the file says of it that the address alone led to it
 * ({@link MyData.byAddressAlone}), and that the business can be asked about
 * the rest.
 */
import { strToU8 } from 'fflate';

import type { I18nInstance } from '@adminium/i18n/server';

import { peopleAt, type PeopleListDeps } from './people-list.js';
import type { ZipFile } from './person-files.js';
import { sameRow, type RowTarget } from './reading.js';
import type { AppScope } from './scope.js';
import { findPerson, type FoundSource, type PersonFound } from './sources.js';
import { personAt } from './whose.js';

export interface AloneSource {
  /** The file's name in the download, without its ending. */
  file: string;
  count: number;
  /** Which rows of it; empty when it is all of them. */
  keys: string[];
}

export interface MyData {
  found: PersonFound;
  /** What nothing but the address leads to. */
  byAddressAlone: AloneSource[];
}

/** How many rows of one file are named one by one. */
const KEYS_MAX = 50;

const placeOf = (source: FoundSource): string => JSON.stringify([source.kind, source.connectionId, source.table, source.held ?? null]);

/** What is kept of whoever proved this address (normalised), `own` being their row, within the scope. */
export async function myDataOf(deps: PeopleListDeps, { address, own }: { address: string; own: RowTarget }, scope: AppScope): Promise<MyData> {
  const { people } = await peopleAt(deps, address, scope);
  const mine = people.find((line) => line.by !== 'child' && line.rows.some((row) => sameRow(row, own)));
  const others = people.filter((line) => line.by === 'own' && line !== mine).flatMap((line) => line.rows);
  const person = await personAt(deps, address, scope, [own]);
  const found = await findPerson(deps, { ...person, except: [...person.except, ...others.filter((row) => !sameRow(row, own))] }, scope);
  // The same by their rows alone: those with their name, or only their own where it says none.
  const theirs = mine?.by === 'own' ? [own, ...mine.rows.filter((row) => !sameRow(row, own))] : [own];
  const byRows = new Map((await findPerson(deps, { address: '', known: address, rows: theirs, except: [] }, scope)).sources.map((source) => [placeOf(source), new Set(source.keys)]));
  const byAddressAlone = found.sources.flatMap((source): AloneSource[] => {
    const held = byRows.get(placeOf(source));
    const keys = source.keys.filter((key) => held?.has(key) !== true);
    if (source.rows.length === 0 || keys.length === 0) return [];
    return [{ file: source.id, count: keys.length, keys: keys.length === source.keys.length ? [] : keys }];
  });
  return { found, byAddressAlone };
}

/** What the download says of itself, in the language of whoever asked. */
export function aboutMyData(t: I18nInstance['t'], byAddressAlone: readonly AloneSource[]): ZipFile {
  const lines = byAddressAlone.map(({ file, count, keys }) => {
    const named = keys.length === 0 ? '' : ` (${keys.slice(0, KEYS_MAX).join(', ')}${keys.length > KEYS_MAX ? ', …' : ''})`;
    return `- ${file}: ${t('dataio:myData.entries', { count, defaultValue: '{count, plural, one {# entry} other {# entries}}' })}${named}`;
  });
  const parts = [
    t('dataio:myData.about', { defaultValue: 'This download holds what is kept under the email address you signed in with.' }),
    ...(lines.length === 0
      ? []
      : [`${t('dataio:myData.alone', { defaultValue: 'These entries were found by the address alone. Nothing on them says whose they are, so if somebody else uses the address too, they may be theirs:' })}\n${lines.join('\n')}`]),
    t('dataio:myData.others', { defaultValue: 'Entries with another person’s name on them are not included. To find out whether anything else is kept about you, ask the business.' }),
  ];
  const bytes = strToU8(`${parts.join('\n\n')}\n`);
  return { path: 'read-me.txt', read: () => Promise.resolve(bytes) };
}
