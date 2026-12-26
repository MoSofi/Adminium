// SPDX-License-Identifier: MIT
/**
 * WHETHER THIS BROWSER KEEPS A PAGE for use without a signal, and for whom:
 * a person's id in `localStorage`, and nothing about what is kept.
 *
 * In the first load, so it stays this small. A browser without the mark never
 * fetches a line of the rest (`./open.ts`), and starts as it always did.
 */
const KEY = 'adminium-offline';

export function keptFor(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

let began = false;

/** Whether this page load began from what the phone keeps: it does so once, and to its end. */
export const beganKept = (): boolean => began;
export const beginKept = (is: boolean): void => {
  began = is;
};

export function markKept(person: string | null): void {
  try {
    if (person === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, person);
  } catch {
    // A browser that refuses storage keeps no page either.
  }
}
