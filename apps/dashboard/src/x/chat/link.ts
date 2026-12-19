// SPDX-License-Identifier: MIT
/**
 * A chat window drawn in the website loader's frame (`/x/embed.js` with
 * `data-adminium-chat`), talking to it by `postMessage`.
 *
 * THE HANDSHAKE is the forms frame's (`../frame.ts`): the frame says it is
 * ready (`adminium:ready`, nothing in it); the loader answers
 * `adminium:hello`, and that hello is taken only from the frame's own parent
 * and only from one of the websites the owner listed (`frameOrigins`). It
 * carries the host page's viewport, which side of it the launcher sits on
 * (the host page's own direction), and the page the visitor is on (origin
 * and path only, kept for the first message's "came from").
 *
 * AFTER IT, both ways, to that one origin only:
 *  - the frame sends `adminium:size` (the box the window needs, or the whole
 *    viewport for the phone sheet), `adminium:open` and `adminium:close`
 *    (the loader locks the page's scrolling under the sheet, and gives focus
 *    back to the frame on close), and `adminium:unread` (how many replies
 *    came while the window was closed);
 *  - the loader sends `adminium:viewport` when the page is resized, and
 *    `adminium:open` / `adminium:close` when the website opens or closes the
 *    chat itself (`adminium.chat.open()`).
 *
 * SIGNED-IN VISITORS. The window asks the loader who is signed in on the
 * website (`adminium:who`, nothing in it, a number to match the answer) only
 * when it needs to: before a chat starts, before a question left outside
 * hours, on every restore of a kept conversation, and every ten minutes while
 * one is open. The loader answers `adminium:identity` with the website's
 * short-lived token, or none, and whether the website hands identities over
 * at all (`provider`). It is taken only from the linked website, never before
 * the hello, and never kept: the window sends it once to its own host. With
 * no answer in a few seconds (an older loader, a website that hands nothing
 * over), nobody is signed in. `adminium:forget` (the website's sign-out)
 * drops the kept conversation.
 *
 * Nothing is sent before the hello: until then the loader keeps the frame at
 * no size at all, so a chat that is not available never shows.
 */
import { HELLO, READY } from '../frame.js';

export const SIZE = 'adminium:size';
export const OPEN = 'adminium:open';
export const CLOSE = 'adminium:close';
export const UNREAD = 'adminium:unread';
export const VIEWPORT = 'adminium:viewport';
export const WHO = 'adminium:who';
export const IDENTITY = 'adminium:identity';
export const FORGET = 'adminium:forget';

/** How long the window waits for the loader's answer to `who`. */
export const WHO_WAIT_MS = 4_000;
/** How long the window waits for the hello before it asks nothing of the website. */
export const HELLO_WAIT_MS = 5_000;

/** What the website said of who is signed in: a token to send once, or none; and whether it hands identities over at all. */
export interface WhoAnswer {
  token: string | null;
  provider: boolean;
  /** The loader did not ask now (one call at a time, six a minute): the window keeps what it has. */
  busy?: boolean;
}

const NOBODY: WhoAnswer = { token: null, provider: false };

/** The host page, as the loader describes it. */
export interface HostView {
  /** The page's own viewport, in CSS pixels. */
  width: number;
  height: number;
  /** The side the launcher sits on: the page's own end side. */
  side: 'left' | 'right';
}

export interface ChatLink {
  /** The host page's origin once a listed website said hello; null until then. */
  parentOrigin(): string | null;
  /** Where the visitor is: the host page's origin and path, as the loader said it. */
  page(): string | null;
  /** The box the window needs (`sheet`: the whole viewport). Sent only when it changed. */
  size(width: number, height: number, sheet: boolean): void;
  opened(sheet: boolean): void;
  closed(): void;
  unread(count: number): void;
  /** Who is signed in on the website, as its loader says (see the header); nobody before the hello or without an answer. */
  who(): Promise<WhoAnswer>;
  stop(): void;
}

export interface ChatLinkEvents {
  /** The loader said hello, or the page was resized. */
  view(view: HostView): void;
  /** The website asked the chat to open or close. */
  open(): void;
  close(): void;
  /** The website's person signed out: the kept conversation goes. */
  forget?(): void;
}

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0 && value < 100_000;

function viewOf(data: Record<string, unknown>): HostView | null {
  if (!isNumber(data['w']) || !isNumber(data['h'])) return null;
  return { width: data['w'], height: data['h'], side: data['side'] === 'left' ? 'left' : 'right' };
}

/** A page address as kept for "came from": an http(s) origin and path, nothing else; null for anything other. */
function pageOf(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length > 4096) return null;
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' || url.protocol === 'http:' ? `${url.origin}${url.pathname}` : null;
  } catch {
    return null;
  }
}

/** A token as the loader hands it: a short string of the JWS's characters, or none. */
const tokenOf = (raw: unknown): string | null => (typeof raw === 'string' && raw.length > 0 && raw.length <= 2048 && /^[A-Za-z0-9_.-]+$/.test(raw) ? raw : null);

export function linkChatToLoader(win: Window, allowed: readonly string[], on: ChatLinkEvents, opts: { setTimeout?: typeof setTimeout } = {}): ChatLink {
  let origin: string | null = null;
  let page: string | null = null;
  let last = '';
  const later = opts.setTimeout ?? setTimeout;
  /** Who waits for the hello, and who waits for an answer to `who`, by its number. */
  const hello: (() => void)[] = [];
  const asked = new Map<number, (answer: WhoAnswer) => void>();
  let asks = 0;
  const listen = (event: MessageEvent): void => {
    if (event.source !== win.parent || win.parent === win) return;
    const data = event.data as Record<string, unknown> | null;
    if (data === null || typeof data !== 'object') return;
    if (origin === null) {
      if (data['type'] !== HELLO || !allowed.includes(event.origin)) return;
      origin = event.origin;
      page = pageOf(data['page']);
      const view = viewOf(data);
      if (view !== null) on.view(view);
      for (const wake of hello.splice(0)) wake();
      return;
    }
    // Once linked, only the linked website is listened to.
    if (event.origin !== origin) return;
    if (data['type'] === VIEWPORT) {
      const view = viewOf(data);
      if (view !== null) on.view(view);
    } else if (data['type'] === OPEN) on.open();
    else if (data['type'] === CLOSE) on.close();
    else if (data['type'] === FORGET) on.forget?.();
    else if (data['type'] === IDENTITY && typeof data['n'] === 'number') {
      const answer = asked.get(data['n']);
      if (answer === undefined) return;
      asked.delete(data['n']);
      answer({ token: tokenOf(data['token']), provider: data['provider'] === true, ...(data['busy'] === true ? { busy: true } : {}) });
    }
  };
  /** The hello, or nothing after a while. */
  const linked = (): Promise<boolean> =>
    origin !== null
      ? Promise.resolve(true)
      : new Promise((resolve) => {
          const timer = later(() => resolve(origin !== null), HELLO_WAIT_MS);
          hello.push(() => {
            clearTimeout(timer);
            resolve(true);
          });
        });
  win.addEventListener('message', listen);
  // Nothing in it: any page may learn that a frame is ready.
  if (win.parent !== win) win.parent.postMessage({ type: READY }, '*');
  const send = (message: Record<string, unknown>): void => {
    if (origin !== null) win.parent.postMessage(message, origin);
  };
  return {
    parentOrigin: () => origin,
    page: () => page,
    size(width, height, sheet) {
      const key = `${String(Math.ceil(width))}x${String(Math.ceil(height))}${sheet ? 's' : ''}`;
      if (origin === null || key === last) return;
      last = key;
      send({ type: SIZE, w: Math.ceil(width), h: Math.ceil(height), sheet });
    },
    opened: (sheet) => send({ type: OPEN, sheet }),
    closed: () => send({ type: CLOSE }),
    unread: (count) => send({ type: UNREAD, n: count }),
    async who() {
      if (win.parent === win || !(await linked()) || origin === null) return NOBODY;
      asks += 1;
      const n = asks;
      return new Promise<WhoAnswer>((resolve) => {
        const timer = later(() => {
          asked.delete(n);
          resolve(NOBODY);
        }, WHO_WAIT_MS);
        asked.set(n, (answer) => {
          clearTimeout(timer);
          resolve(answer);
        });
        send({ type: WHO, n });
      });
    },
    stop: () => win.removeEventListener('message', listen),
  };
}
