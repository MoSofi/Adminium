// SPDX-License-Identifier: MIT
/**
 * WHEN THIS STORE KNOWS OF NO SERVER.
 *
 * A server cannot see that an older backup of its own store was put back:
 * everything in the store is whole, only the last hours or weeks are not in
 * it. What gives it away is time. A running server writes the moment into the
 * store every minute, so a store that was put back has a span in which, as
 * far as it knows, no server ran. The app's rows are in another database, and
 * a moment the server itself stamped on one of them within that span says
 * that one did: what the store knew of that row is lost.
 *
 * A server that was simply switched off leaves such a span too, but no row
 * with a stamp in it. So a row is never taken for a lost one because of what
 * was, or was not, set up when it was issued: it was issued while the store
 * watched, and what was decided of it then holds.
 *
 * It is written from the first original this store holds, and then for good:
 * a server whose add-ons make none has nothing to lose and writes nothing. It
 * never pauses, also not while the add-on is off: a pause would look like a
 * span without a server, and the ordinary rows issued in it like lost ones.
 *
 * Both ends of a span are cut by {@link MARGIN_MS}: a server that stops has
 * worked a little longer than it last wrote, and one that slept with its
 * computer works a little before it writes again.
 */
import { documentsRepo, paymentSettingsRepo, type MetaDb } from '@adminium/meta';
import { z } from 'zod';

const BEAT = 'store:beat';
const AWAY = 'store:away';
export const BEAT_MS = 60_000;
export const MARGIN_MS = 5 * BEAT_MS;
/** While it cannot be written, that is said this often. */
const WARN_MS = 60 * BEAT_MS;
/** A computer switched off every night, for more than a year: an older span is forgotten, and then nothing is said. */
const MOST = 500;

/** `at`: the last moment written. `high`: the latest one ever written, which a clock that was far behind for a moment does not lower. */
const beatSchema = z.object({ at: z.number(), high: z.number() }).strict();
const awaySchema = z.object({ spans: z.array(z.tuple([z.number(), z.number()])) }).strict();

/** Whether this store is one to write it into: it has been, or it holds an original. A store that was put back says so itself. */
const begun = async (meta: MetaDb): Promise<boolean> => (await paymentSettingsRepo(meta).get(BEAT, beatSchema)) !== null || (await documentsRepo(meta).anyOriginal());

/** Writes that a server runs at `at`, and before that the span since the last one wrote so. */
export async function beatStore(meta: MetaDb, at: number): Promise<void> {
  const kept = paymentSettingsRepo(meta);
  // Read from the store each time: it can be put back under a server that goes on running.
  const before = await kept.get(BEAT, beatSchema);
  const high = before?.high ?? at;
  if (before !== null && at < before.at) {
    // The clock was ahead, and is not any more: a span that is not over yet was never one.
    const spans = (await kept.get(AWAY, awaySchema))?.spans ?? [];
    const past = spans.filter(([, to]) => to <= at);
    if (past.length < spans.length) await kept.set(AWAY, awaySchema, { spans: past }, at);
  }
  // Up to the latest moment written a server was there: in doubt no span, whichever way the clock was wrong.
  const [from, to] = [high + MARGIN_MS, at - MARGIN_MS];
  if (from < to) {
    const spans = (await kept.get(AWAY, awaySchema))?.spans ?? [];
    await kept.set(AWAY, awaySchema, { spans: [...spans, [from, to] as [number, number]].slice(-MOST) }, at);
  }
  await kept.set(BEAT, beatSchema, { at, high: Math.max(high, at) }, at);
}

/** Whether, as far as this store knows, no server ran at `moment`. */
export async function wasAway(meta: MetaDb, moment: number): Promise<boolean> {
  return ((await paymentSettingsRepo(meta).get(AWAY, awaySchema))?.spans ?? []).some(([from, to]) => from < moment && moment < to);
}

/** Beats once now, so that a server that runs for a moment only is known too, and then every minute until stopped; nothing before the first original. */
export async function startBeats(meta: MetaDb, warn: (error: unknown) => void, now: () => number = Date.now): Promise<() => void> {
  let warned: number | null = null;
  const beat = async (): Promise<void> => {
    const at = now();
    try {
      if (await begun(meta)) await beatStore(meta, at);
    } catch (error) {
      if (warned !== null && Math.abs(at - warned) < WARN_MS) return;
      warned = at;
      warn(error);
    }
  };
  await beat();
  const timer = setInterval(() => void beat(), BEAT_MS);
  timer.unref();
  return () => clearInterval(timer);
}
