// SPDX-License-Identifier: MIT
/**
 * AN ADD-ON WHOSE CODE RAN OUT OF TIME AS IT WAS LOADED IS LOADED AGAIN.
 *
 * Deciding code is held to a short time (`decide.ts`). A server that starts
 * on a computer busy with something else may give it none, and the add-on
 * would be missing until something else rebuilt the runtime, or until the next
 * start. So it is loaded again a little later, it alone, and again with longer
 * waits, until every add-on that was late is there. Code that never ends is
 * tried once an hour at last, and stops the process no longer than one call
 * of it may.
 */

/** The waits before each new try; the last one from there on. */
export const LOAD_AGAIN_MS: readonly number[] = [2_000, 5_000, 15_000, 60_000, 5 * 60_000, 15 * 60_000, 60 * 60_000];

export interface LoadAgain {
  /** Told after every build and every new try: the add-ons that ran out of time. */
  heard: (late: readonly string[]) => void;
  stop: () => void;
}

export function createLoadAgain(deps: {
  /** Loads these again, and tells `heard` which of them were late once more. */
  load: (late: readonly string[]) => Promise<void>;
  log: { info: (fields: Record<string, unknown>, message: string) => void; warn: (fields: Record<string, unknown>, message: string) => void };
  waits?: readonly number[];
}): LoadAgain {
  const waits = deps.waits ?? LOAD_AGAIN_MS;
  let tries = 0;
  let waiting: readonly string[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;
  const heard = (late: readonly string[]): void => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    const there = waiting.filter((key) => !late.includes(key));
    if (there.length > 0) deps.log.info({ addOns: there, tries }, 'add-ons that ran out of time before are loaded now, or gone');
    waiting = [...new Set(late)];
    if (waiting.length === 0) {
      tries = 0;
      return;
    }
    if (stopped) return;
    const wait = waits[Math.min(tries, waits.length - 1)]!;
    tries += 1;
    deps.log.warn({ addOns: waiting, tries, againInMs: wait }, 'add-ons ran out of time as they were loaded; they are loaded again');
    timer = setTimeout(() => {
      timer = null;
      deps.load(waiting).catch((error: unknown) => {
        deps.log.warn({ err: error, addOns: waiting }, 'add-ons that ran out of time could not be loaded again yet');
        // A try that failed told nothing: the next try is still to come.
        if (timer === null) heard(waiting);
      });
    }, wait);
    timer.unref();
  };
  return {
    heard,
    stop: () => {
      stopped = true;
      if (timer !== null) clearTimeout(timer);
      timer = null;
    },
  };
}
