// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE MEASURING SCRIPT — its own small chunk under `/x/assets/`, loaded by the visit counting slot only on a site's
 * page, only after this browser said yes to measuring and the server says a script measure counts here.
 *
 *  - Where `measure` counts: the window's width, the time the page was looked at and how far down it was read, sent
 *    once when the page is left (`pagehide`). The server turns each into a range and keeps the ranges as totals.
 *  - Where `clicks` counts: a click on a button or link the site marks (`data-measure="<name>"`), by its name alone.
 *    The server counts it only under a name the published site gives, and takes an outside link's host from the
 *    page, never from here. Clicks wait for the page to be left and go with the measures: the first in the same
 *    send, each other in its own (the door reads one click a send); at most {@link CLICKS_MAX} a page.
 *
 * On a landing page (the pages door) only clicks are measured, each sent with the page's address, under which the
 * server finds the names that page gives.
 *
 * Every send is `POST /x/m`, by `sendBeacon` (a fetch kept alive where there is none). Nothing names the visitor;
 * nothing is stored in the browser. A page shown again from the back-forward cache measures again from then.
 */

/** The longest look the server takes, in milliseconds: a page left open longer is sent as a day. */
const DAY = 86_400_000;
/** The most clicks one look at a page sends. */
const CLICKS_MAX = 20;
/** The longest name the server reads. */
const NAME_MAX = 40;

/** What this page measures. */
export interface Measuring {
  /** Width, time and scroll. */
  sizes: boolean;
  /** Clicks on marked buttons and links. */
  clicks: boolean;
}

/** What ends the listeners: set while measuring. */
let running: AbortController | null = null;

/** How far down the page has been read, in percent of what can be scrolled (a page that cannot scroll: all of it). */
function depthNow(): number {
  const root = document.documentElement;
  const room = root.scrollHeight - window.innerHeight;
  return room <= 0 ? 100 : Math.min(100, Math.max(0, Math.round((window.scrollY / room) * 100)));
}

function send(body: object): void {
  const text = JSON.stringify(body);
  try {
    if (navigator.sendBeacon('/x/m', text)) return;
  } catch {
    // No beacon here: the fetch below.
  }
  void fetch('/x/m', { method: 'POST', keepalive: true, credentials: 'same-origin', headers: { 'content-type': 'text/plain' }, body: text }).catch(() => undefined);
}

export function startMeasuring(door: string, what: Measuring = { sizes: true, clicks: false }, now: () => number = () => performance.now(), page?: string): void {
  if (running !== null || (!what.sizes && !what.clicks)) return;
  running = new AbortController();
  const signal = running.signal;
  let from = now();
  let deepest = depthNow();
  let sent = false;
  let clicks: string[] = [];
  if (what.sizes) {
    window.addEventListener(
      'scroll',
      () => {
        const depth = depthNow();
        if (depth > deepest) deepest = depth;
      },
      { passive: true, signal },
    );
  }
  if (what.clicks) {
    document.addEventListener(
      'click',
      (event) => {
        const marked = event.target instanceof Element ? event.target.closest('[data-measure]') : null;
        const name = marked?.getAttribute('data-measure') ?? '';
        if (name !== '' && name.length <= NAME_MAX && clicks.length < CLICKS_MAX) clicks.push(name);
      },
      { capture: true, signal },
    );
  }
  window.addEventListener(
    'pagehide',
    () => {
      if (sent) return;
      sent = true;
      const [first, ...rest] = clicks;
      clicks = [];
      const sizes = what.sizes ? { width: Math.round(window.innerWidth), time: Math.min(DAY, Math.max(0, Math.round(now() - from))), scroll: deepest } : {};
      const on = page === undefined ? {} : { page };
      if (what.sizes || first !== undefined) send({ door, ...on, ...sizes, ...(first === undefined ? {} : { click: first }) });
      for (const click of rest) send({ door, ...on, click });
    },
    { signal },
  );
  window.addEventListener(
    'pageshow',
    (event) => {
      if (!event.persisted) return;
      // Shown again from the back-forward cache: a new look at the page.
      sent = false;
      from = now();
      deepest = depthNow();
    },
    { signal },
  );
}

/** Stops measuring and forgets it started: tests only. */
export function stopMeasuringForTests(): void {
  running?.abort();
  running = null;
}
