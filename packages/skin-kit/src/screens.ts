// SPDX-License-Identifier: MIT
/**
 * WHICH SCREENS A SKIN DRAWS ON, failing closed.
 *
 * A contract lists its rules screens (pay, sign, accept, a legal text: only
 * the rules slots draw, and the main content keeps the app's faces) and its
 * bare screens (no slot at all). `screenKind` in `./react` reads any other
 * view as free. That is open by default: a screen the contract forgot is a
 * screen the skin dresses. `screenKindOf` closes it: the app names its free
 * screens too, and a view in none of the three lists is a rules screen.
 * `screenListProblems` is the test each app runs over its router's views.
 *
 * Pure.
 */
import type { SkinContract } from './contract.js';

export type ScreenKind = 'free' | 'rules' | 'bare';

/** A view's kind: bare or rules as the contract lists it, free only when the app lists it free, else rules. */
export function screenKindOf(contract: Pick<SkinContract, 'screens'>, view: string, free: readonly string[]): ScreenKind {
  if (contract.screens.bare.includes(view)) return 'bare';
  if (contract.screens.rules.includes(view)) return 'rules';
  return free.includes(view) ? 'free' : 'rules';
}

/** Every view of the app's router that is in none, or more than one, of rules, bare and free; empty when each is in one. */
export function screenListProblems(contract: Pick<SkinContract, 'screens'>, views: readonly string[], free: readonly string[]): string[] {
  const out: string[] = [];
  for (const view of new Set([...views, ...free])) {
    const lists = [contract.screens.rules.includes(view) ? 'rules' : null, contract.screens.bare.includes(view) ? 'bare' : null, free.includes(view) ? 'free' : null].filter((x) => x !== null);
    if (!views.includes(view)) out.push(`"${view}" is listed free but the app has no such view`);
    else if (lists.length === 0) out.push(`"${view}" is in none of rules, bare and free`);
    else if (lists.length > 1) out.push(`"${view}" is in ${lists.join(' and ')}`);
  }
  return out;
}
