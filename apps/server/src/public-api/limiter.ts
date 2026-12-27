// SPDX-License-Identifier: MIT
/**
 * The public namespace's own rate limiter.
 *
 * ── WHY THIS IS NOT `RATE_BUCKETS` ─────────────────────────────────────────
 * `plugins/core.ts`'s `principalKey` cannot see a publishable key. Its own
 * comment forbids reading a decoration that `plugins/rbac.ts` registers later,
 * and an `adm_pub_` token never becomes an rbac principal at all, by construction — so
 * a `keyBy: 'public'` branch there would silently fall through to `ip:`. Behind
 * the shipped Caddy, with `ADMINIUM_TRUST_PROXY` off, that is a SINGLE bucket
 * shared by every anonymous caller on earth: one scraper starves every real
 * customer, and the limiter looks like it is working the whole time.
 *
 * ── THE KEY LADDER ─────────────────────────────────────────────────────────
 * Two counts per request, one on each side of key resolution:
 *
 *     before:  flood|ip:<addr>                        every class, one ceiling
 *     after:   pubs:<session row id>                  a VERIFIED session
 *          or  pub:<keyId>:ip:<addr>                  everyone else, and EVERY claim
 *
 * The first count runs before anything is verified, so it keys on nothing the
 * caller chose: `<addr>` is `request.ip` (the address the
 * trusted proxy wrote), with IPv6 collapsed to its /64 — one subscriber is
 * handed a whole /64, and per-address counting would give them 2^64 buckets.
 * It used to key on the first 16 characters of the token and on the session
 * header's raw value, and both are free to vary: a fresh random value per
 * request was a fresh bucket per request, which reset the 5-a-minute claim
 * guard below on every attempt.
 *
 * The rungs after resolution are the real limits. A session counts on its own
 * rung only once `sessions.findValid` has returned its row, and by the row's
 * id, so a claimed customer gets their own allowance and cannot be starved by
 * an anonymous flood on the same key. `public-claim` never uses the session
 * rung: a claim is the brute-force guard on possession of a reference, and
 * nothing the caller holds may widen it.
 *
 * The key-and-address rung is the working one. Keying on the key alone would
 * let one abuser exhaust every visitor's allowance; keying on IP alone
 * collapses under NAT and behind a proxy. The pair costs one more map entry
 * and is the only combination that degrades sensibly under both. (The flood
 * guard IS keyed on the address alone, which is why its ceiling sits above
 * everything one address can spend after resolution.)
 *
 * ── THE WHOLE-KEY RUNG ─────────────────────────────────────────────────────
 * A browser key sits in a page anyone can read, so the per-visitor rungs
 * alone let many addresses together spend without bound: a thousand
 * addresses booking a venue's every slot in a minute each stay inside their
 * own allowance. After the per-visitor rung passes, a browser key's request
 * also counts on the key alone —
 *
 *     pubkey:<keyId>:read   3000 a minute, at most 250 of them from one address
 *     pubkey:<keyId>:write   300 a minute, at most  25 of them from one address
 *     pubkey:<keyId>:claim    60 a minute (each claim is a guess at a person)
 *     pubkey:<keyId>:link    120 a minute (sign-in links asked for)
 *     pubkey:<keyId>:linkVerify 300 a minute (links opened, codes typed)
 *     pubkey:<keyId>:token   120 a minute (rows opened by a shared link)
 *
 * — the write rung a tenth of the read one, since a busy page reads far more
 * than it writes. A server key is one backend, whose endpoint rate is already
 * key-wide. It counts requests, not rows: a batch's rows are its endpoint's
 * own limit to count. Like that limit, a refused request adds nothing.
 *
 * ── NO ONE ADDRESS SPENDS THE KEY ──────────────────────────────────────────
 * A whole-key rung shared by everyone is a switch anyone can pull: spend it,
 * and every other visitor of the venue is refused. So no rung may be spent
 * by fewer than {@link KEY_SHARE_VISITORS} visitors. The claim, link, token
 * and code-guess rungs already are, by the visitor's own class limit (5
 * claims of 60, 5 links of 120, 10 tokens of 120, 5 code misses of 60). Reads
 * and writes are not — an endpoint with its own `rate` counts per ref, so one
 * address could spend the key through a few refs — and so each address (a
 * staff screen: its staff sign-in) holds a share of them of its own
 * ({@link PUBLIC_KEY_SHARES}), sized above what one visitor's class limit
 * allows (120 reads, 20 writes), so nobody inside that limit is ever held by
 * it.
 *
 * And they are charged for work done, never for a refusal. A read or a write
 * holds its place on the key when it passes the gate, and is handed it back
 * when it is answered as refused (any 4xx but a 409, which is a write that
 * reached the database and lost): an unknown ref, a missing row, a filter the
 * scope refuses, a write the rules refuse. Held before, handed back after, so
 * requests arriving together are held to the count as surely as requests one
 * after another. A refusal still costs the address its own rungs.
 *
 * ── AN ENDPOINT'S OWN LIMIT ────────────────────────────────────────────────
 * A resource that states a `rate` (every endpoint made in the builder does)
 * is limited by that number INSTEAD of its class bucket:
 *
 *     browser key:  ep|<keyId>:<ref>:s:<session row id>   a verified session
 *               or  ep|<keyId>:<ref>:ip:<addr>             everyone else
 *     server key:   ep|<keyId>:<ref>                       key-wide
 *
 * For a browser key the operator's number means "per visitor": keyed on the
 * key alone, one person who copied the key out of a page could spend
 * everybody's allowance and take `/orders` down for every shopper. A server
 * key is one backend or one fleet, so its number is the fleet's total. A
 * resource with no `rate` — every scope that predates this feature — keeps the
 * class limits above exactly as they were.
 *
 * An app's own entry is read 60 times a minute where its author names no rate.
 * A person signed in at `verified` reads it at {@link SIGNED_IN_READS_A_MINUTE}
 * instead; a number the author names, 60 too, is kept for everybody.
 *
 * The flood guard still runs first and still caps one address at 450 a
 * minute, and the core `public` bucket caps it at 600 (`plugins/core.ts`):
 * an endpoint's "5,000 a minute" is reachable by a server key's fleet, never
 * by one address. A request's COST can exceed one — a batch spends its row
 * count — and a request is allowed only if it fits whole; a refused one adds
 * nothing, so a batch too big to ever fit cannot burn the window by retrying.
 *
 * ── FAILED RESOLUTION ──────────────────────────────────────────────────────
 * A random token costs a `findByPrefix` round trip. After 30 failed
 * resolutions in a minute from one address, that address is refused BEFORE
 * the lookup until its window opens — the bounded replacement for a
 * negative cache, which a fresh random token would never hit.
 *
 * ── WHAT THIS DOES NOT FIX ─────────────────────────────────────────────────
 * It is an in-process `Map`, exactly like the one in `plugins/core.ts`. N
 * replicas means N× every ceiling here. That is a stated non-goal of this wave
 * and it is recorded rather than papered over: an operator running two
 * instances behind a load balancer gets double the published numbers.
 */

import { createHmac, randomBytes } from 'node:crypto';
import { hasVisitorReach, type PublicKeyKind } from './keys.js';
import { isIPv4, isIPv6 } from 'node:net';
import { VisitorMap } from '../demo/per-visitor.js';

/** Fixed-window counters. */
export const PUBLIC_LIMITS = {
  /** Reads. Generous — a page load fans out across several refs. */
  'public-read': { max: 120, windowMs: 60_000 },
  /** Writes. An order, a booking, a ticket — human-paced by nature. */
  'public-write': { max: 20, windowMs: 60_000 },
  /**
   * Claims. The containment property for the `lookup` tier: possession of a
   * reference IS the credential, so the only thing standing between a
   * sequential reference space and enumeration is how fast it can be walked.
   * Deliberately the tightest bucket in the product.
   */
  'public-claim': { max: 5, windowMs: 60_000 },
  /**
   * Asking for an emailed code, and typing it back. Only a found session gets
   * this far, so it counts per session (a person typing a code), and never on
   * the whole key: an anonymous flood of claims must not stop the patients
   * who already found themselves from confirming. The code's own tries and
   * the per-person caps are the guard against guessing.
   */
  'public-code': { max: 10, windowMs: 60_000 },
  /**
   * Claims through a staff-bound key (a kiosk): every patient in the waiting
   * room shares one address, so they count per staff sign-in — the tablet —
   * not per address, and a stolen staff cookie is still held to this.
   */
  'public-staff-claim': { max: 30, windowMs: 60_000 },
  /**
   * Asking for a sign-in link by address (and "Email me a new link"). Its
   * own rung, never the claim's: the per-address caps keep a mailbox from
   * being flooded, and this keeps one visitor from asking for every address.
   */
  'public-link': { max: 5, windowMs: 60_000 },
  /**
   * Opening a link (the name on its page, then Continue) and typing its code
   * on another device. A link's token cannot be guessed; the code has its
   * own tries and the per-address day lock.
   */
  'public-link-verify': { max: 10, windowMs: 60_000 },
  /**
   * Opening a row shared by link. Each is a guess at an 80-bit code, so a
   * visitor gets few; a guess costs the same whatever it hits.
   */
  'public-token': { max: 10, windowMs: 60_000 },
} as const;

export type PublicLimit = keyof typeof PUBLIC_LIMITS;

/**
 * What a signed-in person reads of one list of an app a minute. Somebody
 * reading a community or a course opens one list again and again (each page,
 * each filter, each return to it), where a stranger looks once. It costs no
 * more than before: the person is still held to their share of the key over
 * all lists together ({@link PUBLIC_KEY_SHARES}).
 */
export const SIGNED_IN_READS_A_MINUTE = 120;

/** An entry's own limit for this request: a signed-in person's reads of an app's list whose author named no rate are given the higher one. */
export function readRateFor(rate: { max: number; windowMs: number; usual?: true | undefined } | null, on: { limit: PublicLimit; app: boolean; verified: boolean }): { max: number; windowMs: number } | null {
  if (rate === null || rate.usual !== true || on.limit !== 'public-read' || !on.app || !on.verified) return rate;
  return { max: Math.max(rate.max, SIGNED_IN_READS_A_MINUTE), windowMs: rate.windowMs };
}

/**
 * The count before the key is resolved: every request, any class, per address.
 *
 * A flood guard, not a limit. Its job is to bound what an UNVERIFIED caller can
 * make the server do — a random-token flood costs a `findByPrefix` round trip
 * per request — so it must sit above everything a legitimate address can spend
 * after resolution, or it would bind before the limits it guards: the anonymous
 * rung's classes (120 + 20 + 5 + 10 for reads, writes, claims and codes; 5 + 10
 * for sign-in links asked for and opened; 10 for rows opened by a shared link)
 * plus one claimed session's (120 + 20 + 10) is 330, and a kiosk's claims (30)
 * on the same address make 360 — 415 counted the way the ladder test counts,
 * every class twice. And below the core `public` backstop (600,
 * `plugins/core.ts`), which does not collapse IPv6 and so is no bound at all
 * against a /64.
 */
export const PUBLIC_FLOOD_GUARD = { max: 450, windowMs: 60_000 } as const;

/** The whole-key rung for a browser key: every visitor together. */
export const PUBLIC_KEY_LIMITS = {
  /** A page load fans out across several refs, and an on-sale brings hundreds of visitors a minute. */
  read: { max: 3000, windowMs: 60_000 },
  /** An order, a booking, a ticket: an on-sale's peak minute, every buyer together. */
  write: { max: 300, windowMs: 60_000 },
  /**
   * Claims on their own rung: each is a guess at a person's details, bounded
   * key-wide — and apart from writes, so a dozen addresses spending it cannot
   * stop the bookings.
   */
  claim: { max: 60, windowMs: 60_000 },
  /**
   * Sign-in links asked for, and links opened or codes typed, each on a rung
   * of its own — so a flood of one never stops the others, and neither stops
   * the lookups a claim rung counts.
   */
  link: { max: 120, windowMs: 60_000 },
  linkVerify: { max: 300, windowMs: 60_000 },
  /** Shared links opened, every visitor together. */
  token: { max: 120, windowMs: 60_000 },
  /** Pictures anyone may see, every visitor together (a picture already seen costs nothing: see the route). */
  picture: { max: 6000, windowMs: 60_000 },
} as const;

export type PublicKeySide = keyof typeof PUBLIC_KEY_LIMITS;

/** The fewest visitors that can spend any whole-key rung between them. */
export const KEY_SHARE_VISITORS = 12;

/**
 * What one visitor may spend of the reads and writes of a browser key: a
 * signed-in person by their session, a staff screen by its staff sign-in,
 * anyone else by their address. Signed-in people behind one shared address
 * (a venue's Wi-Fi, a mobile carrier) each hold their own; anonymous traffic
 * from it shares one. In the key's window, in the key's window: a
 * {@link KEY_SHARE_VISITORS}th of each, and above one visitor's class limit.
 */
export const PUBLIC_KEY_SHARES = {
  read: PUBLIC_KEY_LIMITS.read.max / KEY_SHARE_VISITORS,
  write: PUBLIC_KEY_LIMITS.write.max / KEY_SHARE_VISITORS,
} as const;

/** The rungs a visitor holds a share of, charged for work done (`holdKey`). */
export type PublicKeyShared = keyof typeof PUBLIC_KEY_SHARES;

/** Who a share is held by: a staff screen's staff sign-in, else the verified session, else the address. */
export interface KeyShareIdentity {
  ip: string;
  staffSessionId?: string | undefined;
  /** The request's public session, once the gate has verified it. */
  sessionId?: string | undefined;
  /** The seats of a classroom the key names at this address: an address's share is one a seat. */
  seats?: number | null | undefined;
}

/** A place held on the whole key: handed back when the request was refused. */
export interface KeyTicket {
  giveBack: () => void;
}

/** The whole-key counter identity. */
export function keyRateKeyFor(keyId: string, side: PublicKeySide): string {
  return `pubkey:${keyId}:${side}`;
}

/** One visitor's share of a whole-key rung: by a staff screen's sign-in, a session, or the address (IPv6 by its /64). */
export function keyShareKeyFor(keyId: string, side: PublicKeyShared, visitor: KeyShareIdentity): string {
  const who =
    visitor.staffSessionId !== undefined
      ? `staff:${visitor.staffSessionId}`
      : visitor.sessionId !== undefined
        ? `session:${visitor.sessionId}`
        : `ip:${rateAddress(visitor.ip)}`;
  return `${keyRateKeyFor(keyId, side)}:${who}`;
}

/** Failed key resolutions one address may cause in a window. */
export const PUBLIC_FAILED_RESOLUTION = { max: 30, windowMs: 60_000 } as const;

/**
 * Pictures anyone may see, per address — before any key is resolved, and in
 * place of the flood guard, which a menu page's photos would outrun: a
 * restaurant's Wi-Fi puts many diners behind one address. IPv6 counts by its
 * /64, as every public counter does.
 */
export const PUBLIC_PICTURES = { max: 1200, windowMs: 60_000 } as const;

/**
 * A film's pieces asked by a signed media link (`routes/public/media.ts`),
 * per address — before any key is read, and in place of the flood guard: a
 * player asks for a film piece by piece, a few times a second while it
 * fills its buffer. A classroom's address counts {@link MEDIA_SEAT_BUDGET} a seat.
 */
export const PUBLIC_MEDIA = { max: 1200, windowMs: 60_000 } as const;
/** What one seat of a classroom adds to its address's media count, a minute. */
export const MEDIA_SEAT_BUDGET = 120;

/**
 * Codes a guest types (a discount, a presale code): each MISS is a guess at a
 * code, so misses are counted — per visitor (the address), and on the whole
 * key on a rung of its own, apart from claims and writes.
 *
 * A guess is RESERVED before its code is looked up, on both counts at once,
 * and given back when the code worked (or nothing was looked up): so however
 * many arrive together, no more are looked up than the count has room for —
 * a count read before the lookup and added to after it let every request in
 * flight through. A code that works costs nothing, so a buyer re-quoting a
 * cart with STUDENT10 in it is never stopped by their own page.
 *
 * Once either count is spent, every code typed is refused until the window
 * opens. A visitor's own code that already worked (by key, address and the
 * code spelled as codes are kept, for an hour) is not held against the key's
 * count, nor reserved — it is counted only if it misses now (gone by date or
 * by uses since) — so misses from many addresses cannot take a code out of a
 * cart that holds it, and a page asking several things with it at once is
 * not refused. The visitor's own misses still stop it. The residual: a
 * visitor typing a code for the first time while the key's misses are spent
 * waits for the window.
 */
export const PUBLIC_CODE_GUESSES = {
  visitor: { max: 5, windowMs: 60_000 },
  key: { max: 60, windowMs: 60_000 },
} as const;

/**
 * The rungs wrong codes are counted on, each with the limits above. A code
 * that is money (a gift card, a voucher) has a rung of its own, so guessing
 * at cards never spends the tries a discount code has, nor the other way.
 */
export const PUBLIC_GUESS_RUNGS = { code: 'guess', card: 'guess-card' } as const;
export type PublicGuessRung = keyof typeof PUBLIC_GUESS_RUNGS;

/** How long a code that worked is remembered for its visitor. */
export const PUBLIC_CODE_KNOWN_MS = 60 * 60_000;

/**
 * Where a code that worked is remembered: a keyed hash of the key, the
 * visitor and the code, under a secret made fresh for each process — so the
 * memory never holds a code a guest typed, and nothing outside it can tell
 * which codes are there.
 */
export function knownCodeKey(secret: Buffer, keyId: string, ip: string, code: string): string {
  return `known|${createHmac('sha256', secret).update(JSON.stringify([keyId, rateAddress(ip), code])).digest('base64url')}`;
}

/** A guess held while its code is looked up: given back when it was no miss. */
export interface GuessTicket {
  /** The code worked, or nothing was looked up: the guess is handed back (once). */
  giveBack: () => void;
  /** The code missed: the guess is kept (a code that had worked before is counted now). */
  keep: () => void;
}

export interface RateDecision {
  allowed: boolean;
  /** Seconds until the window opens again — the `Retry-After` value. */
  retryAfterSeconds: number;
  limit: number;
  remaining: number;
}

interface Window {
  count: number;
  resetAt: number;
}

/** Sweep trigger, mirroring `plugins/core.ts`'s bound on key churn. */
const SWEEP_SIZE = 10_000;
/** A full sweep runs at most this often, however fast keys churn. */
const SWEEP_EVERY_MS = 1_000;
/**
 * Past this many live windows in one map, the oldest are dropped. Dropping
 * resets somebody's allowance, which is the lesser harm: the alternative is a
 * map an attacker can grow without bound.
 */
export const HARD_CAP = 100_000;
/** A whole key's own counter (`keyRateKeyFor`, and its code guesses), never one visitor's share of it. */
const WHOLE_KEY_COUNTER = /^(?:guess\|)?pubkey:[^:|]+(?::[A-Za-z]+)?$/;

export interface PublicRateLimiter {
  /**
   * Before resolution. Takes the address and nothing the caller chose; `seats`, the largest classroom a live key names
   * at that address (`classrooms.ts`), raises the ceiling by a seat's budget each.
   */
  hitUnverified: (ip: string, seats?: number | null) => RateDecision;
  /** After resolution, on the ladder in the header. */
  hit: (limit: PublicLimit, identity: RateIdentity) => RateDecision;
  /** An endpoint's own `rate`, instead of the class bucket. `cost` defaults to 1. */
  hitEndpoint: (identity: EndpointRateIdentity, rate: { max: number; windowMs: number }, cost?: number) => RateDecision;
  /** A browser key's whole-key rung, after the per-visitor one. `cost` defaults to 1. */
  hitKey: (keyId: string, side: PublicKeySide, cost?: number) => RateDecision;
  /**
   * Hold one place on a browser key's read or write rung, within the
   * visitor's share of it; refused (nothing counted) when either is spent.
   * The ticket hands both back, once, for a request that was refused.
   */
  /** `max`: the key's own budget a minute at its app's peak (`publicKeys.<key>.peak`); absent, Adminium's. */
  holdKey: (keyId: string, side: PublicKeyShared, visitor: KeyShareIdentity, max?: number) => { refused: RateDecision } | { ticket: KeyTicket };
  /** Whether this address has used up its failed resolutions; counts nothing. */
  resolutionBlocked: (ip: string) => RateDecision | null;
  /** One more failed resolution from this address. */
  failedResolution: (ip: string) => void;
  /**
   * Reserve one guess before a typed code is looked up, on the visitor's
   * count and the key's; refused (nothing counted) when either is spent. When
   * every code typed already worked for this visitor, only the visitor's
   * count is asked and nothing is reserved: the guess is counted if it is
   * kept (a miss).
   */
  /** `rung`: which count the miss is held against — a discount code's, or a card's (`PUBLIC_GUESS_RUNGS`); a code's when not said. */
  reserveGuess: (keyId: string, ip: string, codes: readonly string[], rung?: PublicGuessRung) => { refused: RateDecision } | { ticket: GuessTicket };
  /** These codes worked for this visitor: remembered, so they are not held back again. */
  knownCodes: (keyId: string, ip: string, codes: readonly string[]) => void;
  /** A picture asked for, per address, before any key is resolved. */
  hitPicture: (ip: string) => RateDecision;
  /** A film's piece asked by a signed media link, per address, before any key is read; a classroom's address by its seats. */
  hitMedia: (ip: string, seats?: number | null) => RateDecision;
  /** Test seam only. */
  reset: () => void;
}

export interface RateIdentity {
  /** A RESOLVED key's id — never anything cut from the presented token. */
  keyId: string;
  ip: string;
  /**
   * A VERIFIED session's row id — never the presented header. Ignored for
   * `public-claim`.
   */
  sessionId?: string | undefined;
  /** A staff-bound key's staff sign-in: the device every waiting patient shares. */
  staffSessionId?: string | undefined;
  /**
   * The seats of a classroom the RESOLVED key names at this address (`classrooms.ts`): its per-address count is
   * multiplied by them, a claim's never.
   */
  seats?: number | null | undefined;
}

export interface EndpointRateIdentity extends RateIdentity {
  ref: string;
  /** A key with a visitor's reach (`browser`, `app`) counts per visitor; `server` counts key-wide. */
  kind: PublicKeyKind;
}

/** The counter identity for an endpoint's own limit. See the header. */
export function endpointRateKeyFor(id: EndpointRateIdentity): string {
  if (!hasVisitorReach(id.kind)) return `ep|${id.keyId}:${id.ref}`;
  if (id.sessionId !== undefined) return `ep|${id.keyId}:${id.ref}:s:${id.sessionId}`;
  return `ep|${id.keyId}:${id.ref}:ip:${rateAddress(id.ip)}`;
}

/**
 * The address a bucket counts: IPv4 as written, IPv6 as its /64.
 *
 * An IPv4-mapped address (`::ffff:198.51.100.7`, what a dual-stack socket
 * reports) is ONE IPv4 client and is keyed as that address. Collapsing it to
 * its /64 would put every IPv4 caller of a dual-stack listener in one bucket,
 * `0:0:0:0`. Anything that is not an address is used as written. A visitor
 * who hung up before the request was read has no address left (`request.ip`
 * is undefined, whatever its type says): all of them count as one, and none
 * is there to be told so.
 */
export function rateAddress(ip: string | undefined): string {
  if (ip === undefined) return 'gone';
  const bare = ip.split('%', 1)[0] as string; // an IPv6 zone names an interface, not a peer
  if (isIPv4(bare)) return bare;
  if (!isIPv6(bare)) return ip;
  const groups = ipv6Groups(bare);
  if (groups.slice(0, 5).every((g) => g === 0) && groups[5] === 0xffff) {
    const [hi, lo] = [groups[6] as number, groups[7] as number];
    return [hi >> 8, hi & 0xff, lo >> 8, lo & 0xff].join('.');
  }
  return `${groups
    .slice(0, 4)
    .map((g) => g.toString(16))
    .join(':')}::/64`;
}

/**
 * The wider IPv6 network a client's address sits in, a /56 or a /48, for a
 * cap that also counts by them (one free tunnel hands out a whole /48, so
 * counting by the /64 alone lets one person look like 65,536). Null for an
 * IPv4 client (an IPv4-mapped one included) and anything that is not an
 * address.
 */
export function ipv6Network(ip: string | undefined, bits: 48 | 56): string | null {
  if (ip === undefined) return null;
  const bare = ip.split('%', 1)[0] as string;
  if (!isIPv6(bare)) return null;
  const groups = ipv6Groups(bare);
  if (groups.slice(0, 5).every((g) => g === 0) && groups[5] === 0xffff) return null;
  const kept = bits === 48 ? groups.slice(0, 3) : [...groups.slice(0, 3), (groups[3] as number) & 0xff00];
  return `${kept.map((g) => g.toString(16)).join(':')}::/${String(bits)}`;
}

/** The eight groups of an address `isIPv6` has already accepted. */
function ipv6Groups(address: string): number[] {
  let text = address.toLowerCase();
  // A trailing dotted quad is the last two groups written as IPv4.
  const quad = /(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(text);
  if (quad !== null) {
    const [a, b, c, d] = quad.slice(1).map(Number) as [number, number, number, number];
    text = `${text.slice(0, quad.index)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const [head = '', tail] = text.split('::');
  const left = head === '' ? [] : head.split(':');
  const right = tail === undefined || tail === '' ? [] : tail.split(':');
  const fill = tail === undefined ? 0 : 8 - left.length - right.length;
  return [...left, ...Array<string>(fill).fill('0'), ...right].map((g) => parseInt(g, 16));
}

/** The pre-resolution counter identity. */
export function floodKeyFor(ip: string): string {
  return `flood|ip:${rateAddress(ip)}`;
}

/**
 * The counter identity after resolution. See the ladder in the header.
 *
 * The bucket name is embedded so two limits can never collide in the shared
 * map — the same reason `plugins/core.ts` embeds it.
 */
export function rateKeyFor(limit: PublicLimit, id: RateIdentity): string {
  // A claim, and a sign-in link, count per address whatever session the caller holds.
  const bySession = limit !== 'public-claim' && limit !== 'public-staff-claim' && limit !== 'public-link' && limit !== 'public-link-verify' && limit !== 'public-token';
  if (id.sessionId !== undefined && bySession) return `${limit}|pubs:${id.sessionId}`;
  if (id.staffSessionId !== undefined) return `${limit}|staff:${id.keyId}:${id.staffSessionId}`;
  return `${limit}|pub:${id.keyId}:ip:${rateAddress(id.ip)}`;
}

/**
 * What one seat adds to the flood guard and the core backstop of its address,
 * a minute: about one signed-in student's classes (reads, writes, links)
 * with room for a page load's burst.
 */
export const CLASSROOM_SEAT_BUDGET = 150;

/** The flood guard's (and the core backstop's) ceiling for an address with this many seats: never below `base`. */
export function classroomFloodMax(base: number, seats: number | null): number {
  return seats === null ? base : Math.max(base, seats * CLASSROOM_SEAT_BUDGET);
}

/** The rungs a classroom never widens: a claim is a guess at a person, and a shared row's code a guess at that code, however many students sit behind the address. */
const ONE_ADDRESS_ALWAYS: ReadonlySet<PublicLimit> = new Set(['public-claim', 'public-staff-claim', 'public-token']);

/** The seats a count is multiplied by: a classroom's, on a count kept by the key and the address alone; else null. */
function classroomSeatsOf(limit: PublicLimit, identity: RateIdentity): number | null {
  const seats = identity.seats;
  if (seats === undefined || seats === null || seats <= 1 || ONE_ADDRESS_ALWAYS.has(limit)) return null;
  // Only the `pub:<key>:ip:<addr>` rung: a session or a staff sign-in counts on its own already.
  return rateKeyFor(limit, identity).includes(':ip:') ? seats : null;
}

/**
 * `scale` multiplies every limit (`ADMINIUM_RATE_LIMIT_SCALE`, a test server's setting); 1 keeps a real server's.
 */
export function createPublicRateLimiter(now: () => number = Date.now, scale = 1): PublicRateLimiter {
  /*
   * Two maps: the class and flood windows, and the endpoint windows, which
   * can be far more numerous (key × ref × visitor) and live up to an hour. A
   * sweep of one never scans the other.
   */
  const windows = new VisitorMap<string, Window>();
  const endpointWindows = new VisitorMap<string, Window>();
  const lastSweep = new WeakMap<Map<string, Window>, number>();

  const sweep = (map: Map<string, Window>, at: number): void => {
    if (map.size < SWEEP_SIZE) return;
    if (at - (lastSweep.get(map) ?? 0) >= SWEEP_EVERY_MS) {
      lastSweep.set(map, at);
      for (const [key, window] of map) {
        if (window.resetAt <= at) map.delete(key);
      }
    }
    if (map.size >= HARD_CAP) {
      // Insertion order is age order: drop the oldest tenth. Never a whole key's own count, which
      // lives longest and is few: dropped, a key spent by many would open again for everyone.
      let drop = Math.ceil(HARD_CAP / 10);
      for (const key of map.keys()) {
        if (drop <= 0) break;
        if (WHOLE_KEY_COUNTER.test(key)) continue;
        map.delete(key);
        drop -= 1;
      }
    }
  };

  const decide = (map: Map<string, Window>, key: string, given: { max: number; windowMs: number }, cost: number, commit: boolean): RateDecision => {
    const spec = { max: given.max * scale, windowMs: given.windowMs };
    const at = now();
    sweep(map, at);
    const existing = map.get(key);
    const window =
      existing === undefined || existing.resetAt <= at ? { count: 0, resetAt: at + spec.windowMs } : existing;
    const allowed = window.count + cost <= spec.max;
    if (commit && allowed) {
      window.count += cost;
      map.set(key, window);
    }
    return {
      allowed,
      // Always at least 1: a `Retry-After: 0` invites an immediate retry,
      // which is the opposite of what a refusal is for.
      retryAfterSeconds: Math.max(1, Math.ceil((window.resetAt - at) / 1000)),
      limit: spec.max,
      remaining: Math.max(0, spec.max - window.count),
    };
  };

  /*
   * The class and flood counters keep their original semantics — a refused
   * request still counts — so their behaviour for every existing scope is
   * byte-for-byte what it was.
   */
  const count = (key: string, given: { max: number; windowMs: number }): RateDecision => {
    const spec = { max: given.max * scale, windowMs: given.windowMs };
    const at = now();
    sweep(windows, at);
    const existing = windows.get(key);
    const window =
      existing === undefined || existing.resetAt <= at ? { count: 0, resetAt: at + spec.windowMs } : existing;
    window.count += 1;
    windows.set(key, window);
    const allowed = window.count <= spec.max;
    return {
      allowed,
      retryAfterSeconds: Math.max(1, Math.ceil((window.resetAt - at) / 1000)),
      limit: spec.max,
      remaining: Math.max(0, spec.max - window.count),
    };
  };

  const failKey = (ip: string): string => `fail|ip:${rateAddress(ip)}`;
  const guessCounters = (keyId: string, ip: string, rung: PublicGuessRung = 'code'): [string, { max: number; windowMs: number }][] => [
    [`${PUBLIC_GUESS_RUNGS[rung]}|pub:${keyId}:ip:${rateAddress(ip)}`, PUBLIC_CODE_GUESSES.visitor],
    [`${PUBLIC_GUESS_RUNGS[rung]}|pubkey:${keyId}`, PUBLIC_CODE_GUESSES.key],
  ];
  /** Codes that worked, by key, visitor and the code as typed: a window of an hour each, kept apart from every count. */
  const known = new VisitorMap<string, Window>();
  const knownSecret = randomBytes(32);
  const knownKey = (keyId: string, ip: string, code: string): string => knownCodeKey(knownSecret, keyId, ip, code);
  const isKnown = (keyId: string, ip: string, code: string): boolean => {
    const window = known.get(knownKey(keyId, ip, code));
    return window !== undefined && window.resetAt > now();
  };

  return {
    hitUnverified(ip, seats) {
      return count(floodKeyFor(ip), { max: classroomFloodMax(PUBLIC_FLOOD_GUARD.max, seats ?? null), windowMs: PUBLIC_FLOOD_GUARD.windowMs });
    },
    hit(limit, identity) {
      const spec = PUBLIC_LIMITS[limit];
      const seats = classroomSeatsOf(limit, identity);
      return count(rateKeyFor(limit, identity), seats === null ? spec : { max: spec.max * seats, windowMs: spec.windowMs });
    },
    hitEndpoint(identity, rate, cost = 1) {
      const key = endpointRateKeyFor(identity);
      // A classroom's address: an endpoint's own rate a seat, on the address rung only (a session counts on its own).
      const seats = identity.seats;
      const counted = seats !== undefined && seats !== null && seats > 1 && key.includes(':ip:') ? { max: rate.max * seats, windowMs: rate.windowMs } : rate;
      return decide(endpointWindows, key, counted, cost, true);
    },
    hitKey(keyId, side, cost = 1) {
      return decide(windows, keyRateKeyFor(keyId, side), PUBLIC_KEY_LIMITS[side], cost, true);
    },
    holdKey(keyId, side, visitor, max) {
      // An app's own peak raises the key's budget, and each visitor's twelfth of it with it.
      const spec = max === undefined ? PUBLIC_KEY_LIMITS[side] : { max, windowMs: PUBLIC_KEY_LIMITS[side].windowMs };
      const share = max === undefined ? PUBLIC_KEY_SHARES[side] : max / KEY_SHARE_VISITORS;
      // A classroom's address holds a share a seat, never more than the whole key (a signed-in student holds their own).
      const byAddress = visitor.staffSessionId === undefined && visitor.sessionId === undefined;
      const seats = byAddress && visitor.seats !== undefined && visitor.seats !== null && visitor.seats > 1 ? visitor.seats : 1;
      const counters: [string, { max: number; windowMs: number }][] = [
        [keyShareKeyFor(keyId, side, visitor), { max: Math.min(share * seats, spec.max), windowMs: spec.windowMs }],
        [keyRateKeyFor(keyId, side), spec],
      ];
      // Both judged before either is added to: a visitor over their share never counts as the key's.
      for (const [key, counter] of counters) {
        const decision = decide(windows, key, counter, 1, false);
        if (!decision.allowed) return { refused: decision };
      }
      const held: Window[] = [];
      for (const [key, counter] of counters) {
        decide(windows, key, counter, 1, true);
        held.push(windows.get(key)!);
      }
      let given = false;
      return {
        ticket: {
          giveBack: () => {
            if (given) return;
            given = true;
            // The window it was counted in; one that has since closed has nothing to give back.
            for (const window of held) window.count = Math.max(0, window.count - 1);
          },
        },
      };
    },
    resolutionBlocked(ip) {
      const decision = decide(windows, failKey(ip), PUBLIC_FAILED_RESOLUTION, 1, false);
      return decision.allowed ? null : decision;
    },
    failedResolution(ip) {
      decide(windows, failKey(ip), PUBLIC_FAILED_RESOLUTION, 1, true);
    },
    reserveGuess(keyId, ip, codes, rung) {
      const counters = guessCounters(keyId, ip, rung);
      if (codes.length > 0 && codes.every((code) => isKnown(keyId, ip, code))) {
        const own = decide(windows, counters[0]![0], counters[0]![1], 1, false);
        if (!own.allowed) return { refused: own };
        let settled = false;
        return {
          ticket: {
            giveBack: () => {
              settled = true;
            },
            keep: () => {
              if (settled) return;
              settled = true;
              for (const [key, spec] of counters) decide(windows, key, spec, 1, true);
            },
          },
        };
      }
      // Both counts judged before either is added to: one that is spent adds nothing to the other.
      for (const [key, spec] of counters) {
        const decision = decide(windows, key, spec, 1, false);
        if (!decision.allowed) return { refused: decision };
      }
      const held: Window[] = [];
      for (const [key, spec] of counters) {
        decide(windows, key, spec, 1, true);
        held.push(windows.get(key)!);
      }
      let given = false;
      return {
        ticket: {
          giveBack: () => {
            if (given) return;
            given = true;
            // The window it was counted in; one that has since closed has nothing to give back.
            for (const window of held) window.count = Math.max(0, window.count - 1);
          },
          keep: () => {
            given = true;
          },
        },
      };
    },
    knownCodes(keyId, ip, codes) {
      const at = now();
      sweep(known, at);
      for (const code of codes) {
        const key = knownKey(keyId, ip, code);
        known.delete(key);
        known.set(key, { count: 1, resetAt: at + PUBLIC_CODE_KNOWN_MS });
      }
    },
    hitPicture(ip) {
      return count(`picture|ip:${rateAddress(ip)}`, PUBLIC_PICTURES);
    },
    hitMedia(ip, seats) {
      const max = seats === undefined || seats === null ? PUBLIC_MEDIA.max : Math.max(PUBLIC_MEDIA.max, seats * MEDIA_SEAT_BUDGET);
      return count(`media|ip:${rateAddress(ip)}`, { max, windowMs: PUBLIC_MEDIA.windowMs });
    },
    reset() {
      windows.clear();
      endpointWindows.clear();
      known.clear();
    },
  };
}
