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
 *     `@`, and a host with a dot; nothing after it (no query), at most 300
 *     characters. Letters outside ASCII are allowed in both halves;
 *   - a `tel:` number, only when the app asks (`tel: true`).
 * Anything else (`http:`, `javascript:`, a relative path, a space) is null,
 * and the slot is given no link.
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

/** An owner-typed link as a slot may be given it, or null. */
export function checkTarget(raw: string | null | undefined, options: TargetOptions): string | null {
  const value = (raw ?? '').trim();
  if (value === '' || value.length > TARGET_MAX || /\s/.test(value)) return null;
  const allowed = typeof options.routes === 'function' ? options.routes : (id: string) => (options.routes as readonly string[]).includes(id);
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value) && !/^(mailto|tel):/i.test(value) && allowed(value)) return value;
  if (/^https:\/\//i.test(value)) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && url.hostname !== '' && url.username === '' && url.password === '' ? url.href : null;
    } catch {
      return null;
    }
  }
  if (/^mailto:/i.test(value)) {
    const mail = `mailto:${value.slice('mailto:'.length)}`;
    return mail.length <= MAILTO_MAX && MAIL.test(mail) ? mail : null;
  }
  if (options.tel === true && /^tel:/i.test(value)) {
    const tel = `tel:${value.slice('tel:'.length)}`;
    return TEL.test(tel) ? tel : null;
  }
  return null;
}
