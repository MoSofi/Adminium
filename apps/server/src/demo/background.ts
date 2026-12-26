// SPDX-License-Identifier: MIT
/**
 * What a public demo does for its visitors in the background: the jobs their
 * actions queued, and the schedules that make an app move by itself
 * (reminders, automations, timed moves), each run AS the visitor, on their
 * own copy. For the content everybody starts from nothing runs.
 *
 *  - A visitor is looked at when they changed something, when a job of theirs
 *    falls due, and at a schedule's tick. A copy nobody uses is not dialled.
 *  - Only for who is about: {@link ABOUT_MS} after their last request a copy
 *    rests, and goes on where it stopped when they come back.
 *  - At most {@link AT_ONCE} visitors at a time, so that work nobody waits for
 *    leaves room for the pages somebody does.
 *  - A schedule not in {@link DEMO_SCHEDULES} does not fire: a copy lives a day
 *    at most, so nightly clean-ups have nothing to do, and what asks another
 *    service has nobody to ask.
 */
import { runAs, type Visitor } from './context.js';

export const ABOUT_MS = 10 * 60_000;
export const LOOK_MS = 1_000;
const AT_ONCE = 4;
/** Jobs one look runs for one visitor, before the others have their turn. */
const JOBS_A_LOOK = 20;
/** After a look that failed. */
const AGAIN_MS = 30_000;

/** The schedules that fire in a demo, each once for every visitor who is about. */
export const DEMO_SCHEDULES: ReadonlySet<string> = new Set([
  'automation-watch',
  'automation-schedule',
  'automation-figures',
  'app-outbox-sweep',
  'app-outbox-reminders',
  'app-timed-moves',
  'ledger-catch-up',
  'app-timetable',
  'app-bookings',
  'payments-record-pickup',
]);

export interface DemoBackgroundDeps {
  /** The visitors with a request in the last `ms`. */
  about(ms: number): Visitor[];
  now?: (() => number) | undefined;
  onError(error: unknown, what: string): void;
}

/** The job worker, as this asks it: one pass over what is due for whoever is current, and when the next is. */
export interface DemoQueue {
  runOnce(): Promise<number>;
  nextDue(): Promise<number | null>;
}

export interface DemoBackground {
  /** Whether a schedule fires here at all. */
  held(schedule: string): boolean;
  /** Runs `tick` once as each visitor who is about. */
  each(tick: () => Promise<unknown>): Promise<void>;
  /** This visitor changed something, or is here for the first time since the start: look at their queue. */
  wake(who: Visitor): void;
  /** Whether this visitor's queue was ever looked at by this server. */
  known(who: Visitor): boolean;
  /** One look at every queue that is due; resolves once they are done. */
  look(): Promise<void>;
  start(queue: DemoQueue): void;
  /** No new look, and the ones under way are waited for a moment. */
  stop(waitMs?: number): Promise<void>;
}

export function createDemoBackground(deps: DemoBackgroundDeps): DemoBackground {
  const now = deps.now ?? Date.now;
  /** When each visitor's queue is looked at next; `Infinity`: once they do something. Goes with the visitor. */
  const due = new WeakMap<Visitor, number>();
  const looking = new WeakSet<Visitor>();
  const running = new Set<Promise<unknown>>();
  const waiting: (() => void)[] = [];
  let busy = 0;
  let queue: DemoQueue | null = null;
  let timer: NodeJS.Timeout | null = null;

  /** One of the {@link AT_ONCE} places, first come first served. */
  async function placed<T>(run: () => Promise<T>): Promise<T> {
    if (busy >= AT_ONCE) await new Promise<void>((resolve) => waiting.push(resolve));
    else busy += 1;
    try {
      return await run();
    } finally {
      const next = waiting.shift();
      if (next === undefined) busy -= 1;
      else next();
    }
  }

  function kept<T>(work: Promise<T>): Promise<T> {
    running.add(work);
    void work.catch(() => undefined).finally(() => running.delete(work));
    return work;
  }

  async function lookAt(who: Visitor, from: DemoQueue): Promise<void> {
    // Said again while this look runs: looked at once more.
    due.set(who, Number.POSITIVE_INFINITY);
    let next: number | null;
    try {
      next = await runAs(who, async () => {
        for (let ran = 0; ran < JOBS_A_LOOK; ) {
          const count = await from.runOnce();
          if (count === 0) return from.nextDue();
          ran += count;
        }
        return now();
      });
    } catch (error) {
      deps.onError(error, 'a demo visitor’s jobs could not be run; tried again in half a minute');
      next = now() + AGAIN_MS;
    }
    due.set(who, Math.min(due.get(who) ?? Number.POSITIVE_INFINITY, next ?? Number.POSITIVE_INFINITY));
  }

  const background: DemoBackground = {
    held: (schedule) => !DEMO_SCHEDULES.has(schedule),

    async each(tick) {
      await Promise.all(
        deps.about(ABOUT_MS).map((who) =>
          kept(
            placed(async () => {
              try {
                await runAs(who, tick);
              } catch (error) {
                deps.onError(error, 'a schedule could not run for a demo visitor');
              }
              background.wake(who);
            }),
          ),
        ),
      );
    },

    wake: (who) => void due.set(who, now()),
    known: (who) => due.has(who),

    async look() {
      const from = queue;
      if (from === null) return;
      const at = now();
      const ready = deps.about(ABOUT_MS).filter((who) => !looking.has(who) && (due.get(who) ?? Number.POSITIVE_INFINITY) <= at);
      await Promise.all(
        ready.map((who) => {
          looking.add(who);
          return kept(placed(() => lookAt(who, from)).finally(() => looking.delete(who)));
        }),
      );
    },

    start(from) {
      queue = from;
      if (timer !== null) return;
      timer = setInterval(() => void background.look(), LOOK_MS);
      timer.unref();
    },

    async stop(waitMs = 5_000) {
      if (timer !== null) clearInterval(timer);
      timer = null;
      queue = null;
      if (running.size === 0) return;
      let late: NodeJS.Timeout | undefined;
      await Promise.race([Promise.allSettled([...running]), new Promise((resolve) => (late = setTimeout(resolve, waitMs)))]);
      clearTimeout(late);
    },
  };
  return background;
}
