// SPDX-License-Identifier: MIT
/**
 * WHAT BECAME OF AN ENTRY A LATER VERSION HAS NO MORE, written on its stored
 * endpoint (`origin`), so that a later deploy and every start know it and the
 * start log and the app's page can say it:
 *
 *  - `until`: another takes its place and waits for a yes; it goes on so long;
 *  - `sign-in`: another waits in its place, but it could not go on, because
 *    the version has no more what it was opened through;
 *  - `doubt`: the version adds others, and which of them takes its place
 *    cannot be told: closed;
 *  - `taken-out`: nothing takes its place: closed.
 *
 * Each names what it depends on by a hash: the entry that waits (`wordsOf`),
 * or for `taken-out` the list of the version. When that is no longer so, the
 * mark says nothing any more.
 */
import { shortHash, wordsOf } from './entry-moves.js';
import type { PublicEndpointDefinition } from './endpoint.js';

export type EntryFate = 'until' | 'sign-in' | 'doubt' | 'taken-out';
export type ClosedWhy = Exclude<EntryFate, 'until'>;
export interface EntryMark {
  fate: EntryFate;
  of: string;
}

const LETTER: Readonly<Record<EntryFate, string>> = { until: 'u', 'sign-in': 's', doubt: 'd', 'taken-out': 'x' };

/** 16 characters: what the column holds. */
export const printMark = (mark: EntryMark): string => `${LETTER[mark.fate]}:${mark.of}`;

export function readMark(origin: string): EntryMark | null {
  const fate = (Object.keys(LETTER) as EntryFate[]).find((one) => origin.startsWith(`${LETTER[one]}:`));
  return fate === undefined ? null : { fate, of: origin.slice(2) };
}

/** Stands for all a version asks for. */
export const listMark = (planned: readonly { ref: string; owner: string; key: string; definition: PublicEndpointDefinition | null }[]): string =>
  shortHash(planned.map((one) => [one.ref, one.definition === null ? null : wordsOf({ ...one, definition: one.definition })]));
