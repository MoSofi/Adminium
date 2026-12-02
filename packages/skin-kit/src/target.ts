// SPDX-License-Identifier: MIT
/**
 * AN OWNER-TYPED LINK, CHECKED before any slot is given it.
 *
 * An owner types a link on the dashboard (an announcement's, a footer
 * link's); a slot may only ever be given one of:
 *   - a route id the app allows here (`routes`: an allow-list, or the app's
 *     own test; there is no "every route" default, so an app names the pages
 *     an owner may link to, never a rules screen or a token route);
 *   - an `https:` address with a host and no user or password, given back as
 *     the browser writes it (`new URL(raw).href`, so a lookalike host shows as
 *     its `xn--` form);
 *   - a `mailto:` address: something without a space, `@`, `?`, `#` or `/`, an
 *     `@`, and a host with a dot; nothing after it (no query), no encoded
 *     control character (`%0d`, `%0a`: a header slipped in), at most 300
 *     characters. Letters outside ASCII are allowed in both halves;
 *   - a `tel:` number, only when the app asks (`tel: true`).
 * Anything else is null, and the slot is given no link. The app's route test
 * is only ever asked about something that can't be followed as an address of
 * its own: never a control or hidden character, a space, a backslash, a
 * leading `/` (a path, or `//host`), nor a scheme (`javascript:`, `data:`,
 * `http:`, any case). A scoped route id (`product:<code>`: a short lowercase
 * name, one colon, a plain code) is the one written like a scheme that is
 * still asked, unless its name is a scheme a browser acts on.
 *
 * Pure.
 */

/** Which route ids an owner's link may name: a list, or the app's own test. */
export type TargetRoutes = readonly string[] | ((id: string) => boolean);

export interface TargetOptions {
  routes: TargetRoutes;
  /** Allow `tel:` numbers. Default false. */
  tel?: boolean;
}

/** The longest link kept. */
export const TARGET_MAX = 2048;
/** The longest `mailto:` link kept. */
export const MAILTO_MAX = 300;

const MAIL = /^mailto:[^\s@?#/]+@[^\s@?#/]+\.[^\s@?#/]+$/;
const TEL = /^tel:\+?[0-9][0-9-]{2,30}$/;
/** An encoded control character (`%0d`, `%0a`, `%00`, `%7f`). */
const ENCODED_CONTROL = /%(?:[01][0-9a-f]|7f)/i;
/** Control characters, line and paragraph separators, and the invisible format marks (zero-width spaces, direction overrides); the joiners some scripts spell words with are kept. */
const HIDDEN = /[\p{Cc}\p{Zl}\p{Zp}]|(?![‌‍])\p{Cf}/u;
/** Anything a browser would read as a scheme. */
const SCHEME = /^[a-z][a-z0-9+.-]*:/i;
/** A route id with a scope: `product:<code>`. */
const SCOPED_ROUTE = /^([a-z][a-z0-9-]{0,31}):[A-Za-z0-9][A-Za-z0-9._~-]{0,199}$/;
/** Schemes a browser acts on itself: never a route id's scope. */
const BROWSER_SCHEMES = new Set(['about', 'blob', 'callto', 'chrome', 'data', 'file', 'filesystem', 'ftp', 'http', 'https', 'intent', 'javascript', 'jar', 'livescript', 'mailto', 'sms', 'tel', 'view-source', 'vbscript', 'ws', 'wss']);

/** Whether a value is free of what no link holds: empty, too long, a space or a hidden character, a backslash, a leading slash. */
function plain(value: string): boolean {
  return value !== '' && value.length <= TARGET_MAX && !/\s/.test(value) && !HIDDEN.test(value) && !value.includes('\\') && !value.startsWith('/');
}

function scopedRoute(value: string): boolean {
  const scope = SCOPED_ROUTE.exec(value)?.[1];
  return scope !== undefined && !BROWSER_SCHEMES.has(scope);
}

/** An `https:`, `mailto:` or (when allowed) `tel:` address as kept, null when it is one of those but not well formed, undefined when it is none of them. */
function addressOf(value: string, tel: boolean): string | null | undefined {
  if (/^https:/i.test(value)) {
    if (!/^https:\/\//i.test(value)) return null;
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && url.hostname !== '' && url.username === '' && url.password === '' ? url.href : null;
    } catch {
      return null;
    }
  }
  if (/^mailto:/i.test(value)) {
    const mail = `mailto:${value.slice('mailto:'.length)}`;
    return mail.length <= MAILTO_MAX && MAIL.test(mail) && !ENCODED_CONTROL.test(mail) ? mail : null;
  }
  if (tel && /^tel:/i.test(value)) {
    const number = `tel:${value.slice('tel:'.length)}`;
    return TEL.test(number) ? number : null;
  }
  return undefined;
}

/** An owner-typed link as a slot may be given it, or null. */
export function checkTarget(raw: string | null | undefined, options: TargetOptions): string | null {
  const value = (raw ?? '').trim();
  if (!plain(value)) return null;
  if (SCHEME.test(value)) {
    const address = addressOf(value, options.tel === true);
    if (address !== undefined) return address;
    if (!scopedRoute(value)) return null;
  }
  const allowed = typeof options.routes === 'function' ? options.routes : (id: string) => (options.routes as readonly string[]).includes(id);
  return allowed(value) ? value : null;
}

/**
 * Whether a link value has a shape that is safe to follow: a well-formed
 * `https:`, `mailto:` or `tel:` address, or something that can only be a
 * route id (never a hidden character, a space, a backslash, a leading `/`, or
 * another scheme, in any case). The renderer's last word on a link it was
 * handed; it knows no routes, so it is no substitute for `checkTarget`.
 */
export function linkShapeSafe(value: string): boolean {
  if (!plain(value)) return false;
  if (!SCHEME.test(value)) return true;
  const address = addressOf(value, true);
  return address === undefined ? scopedRoute(value) : address !== null;
}
