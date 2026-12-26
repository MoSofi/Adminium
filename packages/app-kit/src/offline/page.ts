// SPDX-License-Identifier: MIT
/**
 * ONE PAGE THAT OPENS WITHOUT A SIGNAL, put together: its worker, the frame it
 * is drawn with, and its kept rows, as one thing with one state.
 *
 * The order is what makes it safe. The worker's answer comes first: it says
 * that the files are here, for whom, and how long their sign-in could still
 * stand. Only then is a frame or a row written; and when the answer is that
 * there is nothing to keep, or that it is for somebody else, all of it goes.
 */
import { keepFrame, openKept, phoneKept, type Kept, type KeptLimits, type KeptOwner, type KeptStore } from './kept.js';
import { renewOffline, type OfflineAnswer, type OfflineState } from './worker.js';

export interface OfflinePageOptions {
  owner: KeptOwner;
  limits: KeptLimits;
  /** The tables whose rows may be kept (`KeptOptions.reads`). */
  reads?: readonly string[];
  /** What the page is drawn with before any row; written once the files are here, and with each newer version of them. Never a token, a key or an address. */
  frame: () => unknown;
  /** The phone's own clock. */
  now: () => Date;
  /** Whether saves still wait to be sent: a newer version of the page waits for them. */
  held?: () => boolean;
  /** This page was drawn from the phone, so the first files heard of may already be newer than it. One the server drew is the newest there is. */
  fromPhone?: boolean;
  store?: KeptStore;
  /** Asks the worker; its own way in a test. */
  renew?: typeof renewOffline;
  /** How long a question waits for the server before the kept answer is shown (ms). */
  wait?: number;
}

export interface OfflinePage {
  readonly kept: Kept;
  /** `starting` until the worker has answered once. */
  state(): OfflineState | 'starting';
  /** Whether this page would open here without a signal: false says "Nothing is kept on this phone now". */
  keeps(): boolean;
  /** Whether a newer version of the page is here, or waits: the page may offer to open it. */
  newer(): boolean;
  /** Asks the worker to look for the newest files: when the page opens, when the signal is back, when the last save has gone. */
  renew(): Promise<OfflineAnswer>;
  subscribe(listener: () => void): () => void;
}

export function openOfflinePage(options: OfflinePageOptions): OfflinePage {
  const store = options.store ?? phoneKept();
  const ask = options.renew ?? renewOffline;
  let ready: { left: number } | null = null;
  let state: OfflineState | 'starting' = 'starting';
  let newer = false;
  /** The version this page runs from, once the worker has named the newest. */
  let running: string | null | undefined;
  /** Everything of the page's was thrown away since its questions were asked. */
  let emptied = false;
  /** Whether the frame lies on the phone, once it was tried: without it nothing opens, whatever the worker holds. */
  let framed = true;
  let looking: Promise<OfflineAnswer> | null = null;
  const listeners = new Set<() => void>();
  const notify = (): void => {
    for (const listener of listeners) listener();
  };
  const kept = openKept({ owner: options.owner, limits: options.limits, now: options.now, ready: () => ready, store, ...(options.reads === undefined ? {} : { reads: options.reads }), ...(options.wait === undefined ? {} : { wait: options.wait }) });
  kept.subscribe(notify);

  async function look(): Promise<OfflineAnswer> {
    // Before the server is asked: a sign-out from here on counts against whatever it answers.
    const seen = await kept.seen();
    const wiped = seen !== null && seen !== (await kept.epoch);
    const heard = await ask(options.owner.scope, { held: options.held?.() === true });
    // Somebody else has signed in on this phone since the page was drawn: nothing of either is mixed.
    const answer: OfflineAnswer = (heard.state === 'kept' || heard.state === 'held') && heard.person !== options.owner.person ? { state: 'refused', why: 'another person' } : heard;
    if (answer.state === 'kept' || answer.state === 'held') {
      ready = { left: answer.left ?? 0 };
      const latest = answer.newest ?? (answer.state === 'kept' ? answer.version : undefined) ?? null;
      const moved = answer.state === 'held' || answer.changed === true;
      // A page the server has just drawn is the newest there is, whatever version the phone still holds.
      if (running === undefined) newer = options.fromPhone === true && moved;
      else newer ||= latest === null || running === null ? moved : latest !== running;
      if (running === undefined) running = latest;
      // Emptied from another tab (its sign-in page, a sign-out), and the server names this person since: kept anew.
      if (wiped && kept.anew(seen)) emptied = true;
      const written = await keepFrame(options.owner, answer.state === 'held' ? undefined : options.frame(), options.limits, ready.left, options.now(), store, { epoch: await kept.epoch, rights: answer.rights });
      framed = written !== false;
      await kept.flush();
      // Thrown away under an open page: its questions are asked anew, or it would say that it opens and open empty.
      if (emptied || written === 'narrowed') void kept.again();
      emptied = false;
    } else if (answer.state !== 'unheard') {
      ready = null;
      emptied = true;
      await kept.forget();
    } else if (wiped) {
      framed = false;
    }
    // A page that has heard nothing yet stays as it was: with no signal, what is kept still opens.
    if (answer.state !== 'unheard' || state === 'starting') state = answer.state;
    notify();
    return answer;
  }

  return {
    kept,
    state: () => state,
    keeps: () => kept.kind() === 'phone' && framed && (state === 'starting' || state === 'kept' || state === 'held' || state === 'unheard'),
    newer: () => newer,
    renew() {
      looking ??= look().finally(() => {
        looking = null;
      });
      return looking;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
