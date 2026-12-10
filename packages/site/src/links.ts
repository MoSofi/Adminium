// SPDX-License-Identifier: MIT
/**
 * The shapes of what a document names: link addresses, page addresses, ids,
 * picture references, settings, entries and columns. One place, read by the
 * parser when a document is written and by the renderer when it draws
 * (`hrefOf` checks every address again at render).
 *
 * Pure.
 */
import { CLICK_NAME_MAX, SITE_TEXT_MAX } from './document.js';

// C0 and C1 controls and DEL; a line break is let into a paragraph by its own rule.
// eslint-disable-next-line no-control-regex
export const CONTROL_RE = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/;
export const LINE_BREAK_RE = /[\n\r\t]/;
/** The bidi overrides and isolates a spoofed line would use. */
export const BIDI_RE = /[‪-‮⁦-⁩]/;

/** A node's or a page's id. */
export const NODE_ID_RE = /^[A-Za-z0-9_-]{1,40}$/;
/** A word key. */
export const WORD_KEY_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;
/** A language tag. */
export const LANGUAGE_RE = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,3}$/;
/** A page's address: the Landing slug rule. */
export const ADDRESS_RE = /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/;
/** A Pages row's key, or a Landing file's id. */
export const ROW_KEY_RE = /^[A-Za-z0-9_-]{1,64}$/;
export const FILE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
/** A picture spot of a site app. */
export const SPOT_RE = /^[a-z][a-z0-9-]{0,39}$/;
/** A picture file of a package: lower-case folders, a name, a picture's extension. */
export const PACKAGE_PICTURE_RE = /^(?:[a-z0-9][a-z0-9_-]{0,31}\/){0,3}[A-Za-z0-9][A-Za-z0-9_-]{0,63}(?:\.[A-Za-z0-9_-]{1,16})*\.(png|jpg|jpeg|webp|avif)$/;
/** An address on the serving site: a path, never `//host`, never a backslash, no space. */
export const SAME_SITE_PATH_RE = /^\/(?![/\\])[^\s\\]{0,511}$/;
/** An app's route id. */
export const ROUTE_RE = /^[a-z][a-z0-9-]{0,31}$/;
/** A setting's key, a public-access entry's name, a column's name. */
export const SETTING_RE = /^[a-z][a-zA-Z0-9_.]{0,79}$/;
export const ENTRY_RE = /^[a-z][a-z0-9_-]{0,63}$/;
export const COLUMN_RE = /^[a-z_][a-z0-9_]{0,63}$/;
/** An add-on's key. */
export const ADD_ON_RE = /^[a-z][a-z0-9-]{1,79}$/;
/** A font family name. */
export const FAMILY_RE = /^[A-Za-z0-9]+( [A-Za-z0-9]+){0,5}$/;

/**
 * Addresses no page may have: what a sign-in, staff or billing page is known
 * by, and the words of a shop's legal pages, so a page can never pass for the
 * owner's own terms or a sign-in.
 */
export const ADDRESSES_RESERVED: readonly string[] = [
  'api',
  'assets',
  'login',
  'log-in',
  'logon',
  'signin',
  'sign-in',
  'account',
  'password',
  'reset',
  'verify',
  'verification',
  'auth',
  'oauth',
  'sso',
  '2fa',
  'admin',
  'wp-admin',
  'billing',
  'payment',
  'payments',
  'invoice',
  'support',
  'security',
  'terms',
  'privacy',
  'legal',
  'legal-notice',
  'imprint',
  'impressum',
  'withdrawal',
  'withdraw',
  'cookies',
  'returns',
  'agb',
  'datenschutz',
  'widerruf',
];

/** Whether a page may have this address. */
export function isSiteAddress(address: unknown): address is string {
  return typeof address === 'string' && ADDRESS_RE.test(address) && !ADDRESSES_RESERVED.includes(address);
}

/**
 * Whether a link may go to this address: absolute, `https:`, with a host and
 * no user or password, read by the URL parser as a browser reads it (so
 * `JAVASCRIPT:`, a leading space or a tab inside the scheme are what they are).
 */
export function isSiteHref(text: unknown): text is string {
  if (typeof text !== 'string' || text.length > SITE_TEXT_MAX.href || text !== text.trim() || CONTROL_RE.test(text) || LINE_BREAK_RE.test(text)) return false;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return false;
  }
  return url.protocol === 'https:' && url.hostname !== '' && url.username === '' && url.password === '';
}

/** Which way a language is written, by its first part. */
const RIGHT_TO_LEFT: ReadonlySet<string> = new Set(['ar', 'arc', 'ckb', 'dv', 'fa', 'he', 'iw', 'ks', 'ku', 'ps', 'sd', 'ug', 'ur', 'yi']);
export function directionOf(language: string | undefined): 'ltr' | 'rtl' {
  return language !== undefined && RIGHT_TO_LEFT.has(language.split('-')[0]!.toLowerCase()) ? 'rtl' : 'ltr';
}

/** Whether a mail address taken from a setting may become a `mailto:`: one plain address, nothing after it. */
export function isMailAddress(text: unknown): text is string {
  return typeof text === 'string' && text.length <= 254 && /^[^\s@?&#%<>"'\\/:,;]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,62}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,62}[A-Za-z0-9])?)+$/.test(text);
}

/** Whether a number taken from a setting may become a `tel:`: digits, spaces, `+`, `-`, `(`, `)`, `.`. */
export function isPhoneNumber(text: unknown): text is string {
  return typeof text === 'string' && text.length <= 40 && /^\+?[0-9 ().-]{3,39}$/.test(text) && /[0-9]{3}/.test(text.replace(/[^0-9]/g, ''));
}

/** Whether a counted button's or link's name is one it may carry: one line of 1 to {@link CLICK_NAME_MAX}. */
export function isClickName(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= CLICK_NAME_MAX && !CONTROL_RE.test(value) && !LINE_BREAK_RE.test(value) && !BIDI_RE.test(value) && /\S/.test(value) && value.trim() === value;
}
