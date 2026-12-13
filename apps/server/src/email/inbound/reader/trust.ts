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
 * A source that receives through a service's API rather than as mail (Resend)
 * gets the service's own verdict, which the source itself writes as the
 * stored mail's FIRST line (`X-Adminium-Resend-Auth`) after taking out any
 * copy the mail carried: only line one is believed, and a second copy
 * anywhere makes it `unknown`.
 * A source with no rule (a plain mailbox whose server writes no results, a
 * way in not yet proved) gives `unknown`. So does anything short of a clear
 * `pass` or `fail`.
 *
 * `fail` also covers a `From` this server cannot read as exactly one plain
 * address, and a `From` the parser read differently from the header reader:
 * two readings of one header is how a forged sender hides (duplicate `From`
 * lines, quoted local parts, comments in the domain).
 *
 * Microsoft 365 is read its own way (`microsoft-365`): its
 * `Authentication-Results` has no server ID, so a copy a sender wrote looks
 * the same. Its verdict is believed only on mail Exchange itself stamped as
 * from outside, `X-MS-Exchange-Organization-AuthAs: Anonymous`, exactly once.
 * Exchange takes every `X-MS-Exchange-Organization-` header out of mail
 * arriving from outside, and adds its own results above the mail's on
 * receipt. So that mail's topmost results are Exchange's, and a second
 * header of the same shape below them is a sender's copy: `unknown`. Mail from
 * inside the organisation (another stamp, or none) is `unknown`.
 *
 * A mailbox's own server's name is learnt from the plain test mail this
 * server sent it ({@link senderCheckOf}): that mail carried no results when it
 * left, so the topmost ones it arrived with are the receiving server's.
 *
 * What each value lets the mail do is the thread's to decide. This only says
 * how far its sender can be believed.
 */
import { domainToASCII } from 'node:url';

export const SENDER_TRUSTS = ['pass', 'unknown', 'fail'] as const;
export type SenderTrust = (typeof SENDER_TRUSTS)[number];

/** Where a source's verdict comes from. */
export type MailTrustRule =
  /** Microsoft 365's own results, on mail Exchange stamped as from outside (see the header). */
  | { kind: 'microsoft-365' }
  /** The topmost `Authentication-Results`, when its server ID is one of these. */
  | { kind: 'authentication-results'; authservIds: readonly string[] }
  /** The first line a receiving service's source writes, `X-Adminium-Resend-Auth: spf=…; dkim=…; dmarc=…`, and only it. */
  | { kind: 'resend-auth' }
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
  | 'results-repeated'
  /** Microsoft 365: no single `X-MS-Exchange-Organization-AuthAs` stamp. */
  | 'exchange-unstamped'
  /** Microsoft 365: stamped as from inside the organisation (or a partner), where its results are not written the same way. */
  | 'exchange-internal';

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

/** The `method=result prop=value…` segments of a header, as results. */
function resultsOf(segments: readonly string[]): AuthResult[] {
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
  return results;
}

/** The value's segments, comments out, split on `;` outside quotes. */
const segmentsOf = (value: string): string[] => splitOutsideQuotes(withoutComments(value), /;/u).map((one) => one.trim());

/** Reads one `Authentication-Results` value, or null when it has no server ID. */
export function parseAuthResults(value: string): AuthResults | null {
  const segments = segmentsOf(value);
  const head = segments.shift() ?? '';
  // `authserv-id [version]`.
  const authservId = (head.split(/\s+/u)[0] ?? '').toLowerCase();
  if (authservId === '' || authservId.includes('=')) return null;
  return { authservId, results: resultsOf(segments) };
}

/**
 * Reads an `Authentication-Results` value written with no server ID, as
 * Microsoft 365 writes it (`spf=pass (…) smtp.mailfrom=…; dmarc=pass …`), or
 * null when it starts with one.
 */
export function parseIdlessAuthResults(value: string): AuthResult[] | null {
  const segments = segmentsOf(value);
  const first = (segments[0] ?? '').split(/\s+/u)[0] ?? '';
  if (!first.includes('=')) return null;
  return resultsOf(segments);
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

/** The header a receiving service's source writes as the stored mail's first line. */
export const SERVICE_AUTH_HEADER = 'x-adminium-resend-auth';

/**
 * The service's own DMARC verdict, from the first header line only. The
 * service checked DMARC on the `From` it received, which is the one read here
 * (a second reading of `From` already failed above).
 */
function serviceVerdict(headers: TrustInput['headers']): TrustVerdict {
  const first = headers[0];
  if (first?.name !== SERVICE_AUTH_HEADER) return { trust: 'unknown', why: 'no-results' };
  if (headers.filter((one) => one.name === SERVICE_AUTH_HEADER).length > 1) return { trust: 'unknown', why: 'results-repeated' };
  const dmarc = /(?:^|;)\s*dmarc=([a-z_]+)\s*(?:;|$)/u.exec(first.value.toLowerCase())?.[1];
  if (dmarc === undefined) return { trust: 'unknown', why: 'dmarc-absent' };
  if (dmarc === 'pass') return { trust: 'pass', why: 'dmarc-pass' };
  if (dmarc === 'fail') return { trust: 'fail', why: 'dmarc-fail' };
  if (dmarc === 'processing_failed') return { trust: 'unknown', why: 'dmarc-error' };
  return { trust: 'unknown', why: 'dmarc-other' };
}

/** The verdict (see the header). */
export function senderTrust(input: TrustInput): TrustVerdict {
  if (input.from === null) return { trust: 'fail', why: 'from-unreadable' };
  const parsed = input.parsedFrom.map((one) => one.address.trim().toLowerCase());
  if (parsed.length !== 1 || parsed[0] !== input.from.toLowerCase()) return { trust: 'fail', why: 'from-disagrees' };
  if (input.rule.kind === 'microsoft-365') return microsoftVerdict({ ...input, from: input.from });
  if (input.rule.kind === 'none') return { trust: 'unknown', why: 'no-rule' };
  if (input.rule.kind === 'resend-auth') return serviceVerdict(input.headers);

  const trusted = new Set(input.rule.authservIds.map((one) => one.trim().toLowerCase()).filter((one) => one !== ''));
  const all = input.headers.filter((one) => one.name === 'authentication-results').map((one) => parseAuthResults(one.value));
  const top = all[0];
  if (top === undefined) return { trust: 'unknown', why: 'no-results' };
  if (top === null || !trusted.has(top.authservId)) return { trust: 'unknown', why: 'untrusted-server' };
  if (all.filter((one) => one !== null && trusted.has(one.authservId)).length > 1) return { trust: 'unknown', why: 'results-repeated' };

  return dmarcVerdict(top.results, input.from);
}

/** The DMARC verdict among a trusted header's results, for the `From` this server read. */
function dmarcVerdict(results: readonly AuthResult[], from: string): TrustVerdict {
  const dmarc = results.filter((one) => one.method === 'dmarc');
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
  if ((named.includes('@') ? domainOf(named) : asciiDomain(named)) !== domainOf(from)) return { trust: 'fail', why: 'dmarc-unaligned' };
  return { trust: 'pass', why: 'dmarc-pass' };
}

/** The stamp Exchange gives mail by how its sender reached it; taken out of any mail arriving from outside. */
export const MICROSOFT_AUTH_AS = 'x-ms-exchange-organization-authas';

/** Microsoft 365's verdict (see the header). */
function microsoftVerdict(input: TrustInput & { from: string }): TrustVerdict {
  const stamps = input.headers.filter((one) => one.name === MICROSOFT_AUTH_AS);
  if (stamps.length !== 1) return { trust: 'unknown', why: 'exchange-unstamped' };
  if (stamps[0]!.value.trim().toLowerCase() !== 'anonymous') return { trust: 'unknown', why: 'exchange-internal' };
  const all = input.headers.filter((one) => one.name === 'authentication-results');
  const top = all[0];
  if (top === undefined) return { trust: 'unknown', why: 'no-results' };
  const results = parseIdlessAuthResults(top.value);
  if (results === null) return { trust: 'unknown', why: 'untrusted-server' };
  if (all.filter((one) => parseIdlessAuthResults(one.value) !== null).length > 1) return { trust: 'unknown', why: 'results-repeated' };
  return dmarcVerdict(results, input.from);
}

/** A server name as `Authentication-Results` gives it: a host name, nothing that could be read two ways. */
const AUTHSERV_ID = /^[a-z0-9](?:[a-z0-9._-]{0,253}[a-z0-9])?$/u;

/**
 * What a test mail shows of the server that received it: the name its
 * topmost `Authentication-Results` is written under, when that is one clear
 * header with a DMARC verdict. The mail must be one this server sent itself,
 * carrying no such header when it left.
 */
export function senderCheckOf(headers: readonly { name: string; value: string }[]): { state: 'found'; server: string } | { state: 'none' | 'no-dmarc' | 'unclear'; server: null } {
  const all = headers.filter((one) => one.name === 'authentication-results');
  if (all.length === 0) return { state: 'none', server: null };
  const top = parseAuthResults(all[0]!.value);
  if (top === null || !AUTHSERV_ID.test(top.authservId)) return { state: 'unclear', server: null };
  if (all.filter((one) => parseAuthResults(one.value)?.authservId === top.authservId).length > 1) return { state: 'unclear', server: null };
  if (!top.results.some((one) => one.method === 'dmarc')) return { state: 'no-dmarc', server: null };
  return { state: 'found', server: top.authservId };
}
