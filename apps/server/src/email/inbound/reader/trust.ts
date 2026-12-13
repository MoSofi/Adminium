// SPDX-License-Identifier: AGPL-3.0-only
/**
 * SENDER TRUST: how far a mail's `From` may be believed, as `pass`,
 * `unknown` or `fail`, from one trusted source per way in.
 *
 * A `From` is whatever the sender typed. Only DMARC ties the visible `From`
 * to a domain that authorised the mail, and only the receiving server can
 * check it. That server writes its verdict into an `Authentication-Results`
 * header (RFC 8601), which anyone can also write into the mail they send. So
 * a verdict is read only:
 *   - from the TOPMOST `Authentication-Results` (each receiving server adds
 *     its own above what it received);
 *   - when that header's server ID is the one this source trusts: recorded
 *     for a mailbox when it was connected, `mx.google.com` for Gmail;
 *   - when no second header claims that same ID (a forged copy got through,
 *     so neither can be told from the other);
 *   - for DMARC, aligned with the `From` this server read: the verdict's
 *     `header.from` names the same domain.
 * A source with no rule (a plain mailbox whose server writes no results, a
 * way in not yet proved) gives `unknown`. So does anything short of a clear
 * `pass` or `fail`.
 *
 * `fail` also covers a `From` this server cannot read as exactly one plain
 * address, and a `From` the parser read differently from the header reader:
 * two readings of one header is how a forged sender hides (duplicate `From`
 * lines, quoted local parts, comments in the domain).
 *
 * What each value lets the mail do is the thread's to decide. This only says
 * how far its sender can be believed.
 */
import { domainToASCII } from 'node:url';

export const SENDER_TRUSTS = ['pass', 'unknown', 'fail'] as const;
export type SenderTrust = (typeof SENDER_TRUSTS)[number];

/** Where a source's verdict comes from. */
export type MailTrustRule =
  /** The topmost `Authentication-Results`, when its server ID is one of these. */
  | { kind: 'authentication-results'; authservIds: readonly string[] }
  /** Nothing this server can believe: every mail is `unknown`. */
  | { kind: 'none' };

/** A stable word for why: safe in a log and on a held message, never an address. */
export type TrustWhy =
  | 'dmarc-pass'
  | 'dmarc-fail'
  | 'dmarc-none'
  | 'dmarc-error'
  | 'dmarc-other'
  | 'dmarc-absent'
  | 'dmarc-unaligned'
  | 'dmarc-mixed'
  | 'from-unreadable'
  | 'from-disagrees'
  | 'no-rule'
  | 'no-results'
  | 'untrusted-server'
  | 'results-repeated';

export interface TrustVerdict {
  trust: SenderTrust;
  why: TrustWhy;
}

/** One method's result in an `Authentication-Results` header. */
export interface AuthResult {
  method: string;
  result: string;
  /** `header.from`, `smtp.mailfrom` and the like, names lower case. */
  props: Record<string, string>;
}

export interface AuthResults {
  /** The server that wrote it, lower case. */
  authservId: string;
  results: AuthResult[];
}

/** The header's value with comments taken out, quoted strings kept. Comments nest, as RFC 5322 allows. */
function withoutComments(value: string): string {
  let out = '';
  let depth = 0;
  let quoted = false;
  for (let at = 0; at < value.length; at += 1) {
    const char = value[at]!;
    if (char === '\\' && (quoted || depth > 0)) {
      if (depth === 0) out += value.slice(at, at + 2);
      at += 1;
      continue;
    }
    if (depth === 0 && char === '"') quoted = !quoted;
    if (!quoted && char === '(') {
      depth += 1;
      out += depth === 1 ? ' ' : '';
      continue;
    }
    if (!quoted && char === ')' && depth > 0) {
      depth -= 1;
      continue;
    }
    if (depth === 0) out += char;
  }
  return out;
}

/** Splits on `sep` outside quoted strings. */
function splitOutsideQuotes(value: string, sep: RegExp): string[] {
  const out: string[] = [];
  let current = '';
  let quoted = false;
  for (let at = 0; at < value.length; at += 1) {
    const char = value[at]!;
    if (char === '\\' && quoted) {
      current += value.slice(at, at + 2);
      at += 1;
      continue;
    }
    if (char === '"') quoted = !quoted;
    if (!quoted && sep.test(char)) {
      out.push(current);
      current = '';
      continue;
    }
    current += char;
  }
  out.push(current);
  return out;
}

const unquote = (value: string): string => (value.startsWith('"') && value.endsWith('"') && value.length >= 2 ? value.slice(1, -1).replace(/\\(.)/gu, '$1') : value);

/** Reads one `Authentication-Results` value, or null when it has no server ID. */
export function parseAuthResults(value: string): AuthResults | null {
  const segments = splitOutsideQuotes(withoutComments(value), /;/u).map((one) => one.trim());
  const head = segments.shift() ?? '';
  // `authserv-id [version]`.
  const authservId = (head.split(/\s+/u)[0] ?? '').toLowerCase();
  if (authservId === '' || authservId.includes('=')) return null;
  const results: AuthResult[] = [];
  for (const segment of segments) {
    if (segment === '' || segment.toLowerCase() === 'none') continue;
    const words = splitOutsideQuotes(segment, /\s/u).filter((one) => one !== '');
    const first = words.shift();
    const eq = first?.indexOf('=') ?? -1;
    if (first === undefined || eq <= 0) continue;
    const method = first.slice(0, eq).split('/')[0]!.toLowerCase();
    const result = unquote(first.slice(eq + 1)).toLowerCase();
    const props: Record<string, string> = {};
    for (const word of words) {
      const at = word.indexOf('=');
      if (at <= 0) continue;
      const key = word.slice(0, at).toLowerCase();
      if (!(key in props)) props[key] = unquote(word.slice(at + 1));
    }
    results.push({ method, result, props });
  }
  return { authservId, results };
}

/** A domain as DNS reads it: A-labels, lower case, no trailing dot. */
function asciiDomain(domain: string): string {
  const bare = domain.trim().replace(/\.$/u, '').toLowerCase();
  return domainToASCII(bare) || bare;
}

/** The domain of an address, as DNS reads it. */
function domainOf(address: string): string | null {
  const at = address.lastIndexOf('@');
  return at <= 0 ? null : asciiDomain(address.slice(at + 1));
}

export interface TrustInput {
  /** The mail's header lines in order, names lower case. */
  headers: readonly { name: string; value: string }[];
  /** The one address the header reader found in `From`, normalised, or null. */
  from: string | null;
  /** What the MIME parser read in `From`, flattened. */
  parsedFrom: readonly { address: string }[];
  rule: MailTrustRule;
}

/** The verdict (see the header). */
export function senderTrust(input: TrustInput): TrustVerdict {
  if (input.from === null) return { trust: 'fail', why: 'from-unreadable' };
  const parsed = input.parsedFrom.map((one) => one.address.trim().toLowerCase());
  if (parsed.length !== 1 || parsed[0] !== input.from.toLowerCase()) return { trust: 'fail', why: 'from-disagrees' };
  if (input.rule.kind === 'none') return { trust: 'unknown', why: 'no-rule' };

  const trusted = new Set(input.rule.authservIds.map((one) => one.trim().toLowerCase()).filter((one) => one !== ''));
  const all = input.headers.filter((one) => one.name === 'authentication-results').map((one) => parseAuthResults(one.value));
  const top = all[0];
  if (top === undefined) return { trust: 'unknown', why: 'no-results' };
  if (top === null || !trusted.has(top.authservId)) return { trust: 'unknown', why: 'untrusted-server' };
  if (all.filter((one) => one !== null && trusted.has(one.authservId)).length > 1) return { trust: 'unknown', why: 'results-repeated' };

  const dmarc = top.results.filter((one) => one.method === 'dmarc');
  if (dmarc.length === 0) return { trust: 'unknown', why: 'dmarc-absent' };
  const verdicts = new Set(dmarc.map((one) => one.result));
  if (verdicts.size > 1) return verdicts.has('fail') ? { trust: 'fail', why: 'dmarc-mixed' } : { trust: 'unknown', why: 'dmarc-mixed' };
  const [only] = dmarc;
  const result = only!.result;
  if (result === 'fail') return { trust: 'fail', why: 'dmarc-fail' };
  if (result !== 'pass') {
    if (result === 'none') return { trust: 'unknown', why: 'dmarc-none' };
    if (result === 'temperror' || result === 'permerror') return { trust: 'unknown', why: 'dmarc-error' };
    return { trust: 'unknown', why: 'dmarc-other' };
  }
  // A pass is for the domain it names. Another domain than the From read here: two readings of one header.
  const named = only!.props['header.from'];
  if (named === undefined || named.trim() === '') return { trust: 'unknown', why: 'dmarc-unaligned' };
  if ((named.includes('@') ? domainOf(named) : asciiDomain(named)) !== domainOf(input.from)) return { trust: 'fail', why: 'dmarc-unaligned' };
  return { trust: 'pass', why: 'dmarc-pass' };
}
