// SPDX-License-Identifier: MIT
/**
 * An answer shared for a moment: a page's forty pictures, or a film's pieces,
 * ask the same question at the same time ("may this session still read
 * these rows?"), and the first asking answers for the rest.
 *
 * The time is how long somebody whose membership just ended may still be
 * answered, so it is counted from the ASKING, never from the last use: a link
 * asked for again and again does not keep its own answer alive. An asking that
 * failed is forgotten at once.
 */

/** How long an answer about a link in use is shared. */
export const LINK_ANSWER_MS = 2_000;

/** The most answers kept; the oldest goes first. */
const MOST = 5_000;

export interface BriefMemory<T> {
  ask(name: string, make: () => Promise<T>): Promise<T>;
}

export function briefMemory<T>(ms: number = LINK_ANSWER_MS, now: () => number = Date.now): BriefMemory<T> {
  const kept = new Map<string, { answer: Promise<T>; until: number }>();
  return {
    ask(name, make) {
      const at = now();
      const known = kept.get(name);
      if (known !== undefined && known.until > at) return known.answer;
      kept.delete(name);
      // In the order they were asked, so the ones that are over come first.
      for (const [other, one] of kept) {
        if (one.until > at && kept.size < MOST) break;
        kept.delete(other);
      }
      const mine = { answer: make(), until: at + ms };
      kept.set(name, mine);
      mine.answer.catch(() => {
        if (kept.get(name) === mine) kept.delete(name);
      });
      return mine.answer;
    },
  };
}
