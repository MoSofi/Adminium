// SPDX-License-Identifier: MIT
/**
 * `@adminiumjs/public-client` — the browser client for Adminium's scoped public
 * API.
 *
 * ── ZERO DEPENDENCIES, ON PURPOSE ──────────────────────────────────────────
 * This ships inside fifteen separate app bundles, every one of them a static
 * SPA with its own budget. A validation library here would be paid for fifteen
 * times over to re-check a shape the server already guarantees. `fetch`, and
 * nothing else.
 *
 * ── IT RETURNS null RATHER THAN THROWING WHEN THERE IS NO SERVER ───────────
 * `createPublicClient` returns `null` when the base URL or key is absent, so a
 * demo build takes the fallback branch STRUCTURALLY rather than through a
 * catch. The hosted marketplace demos are static clones with nothing behind
 * them and must keep working byte-identically; a client that throws on a
 * missing env var would break every one of them.
 *
 * ── TIME IS THE TENANT'S, NEVER THE READER'S ───────────────────────────────
 * `toTenantDay` and `toTenantMinutes` exist because the alternative — the
 * obvious `new Date(value).getHours()` — reads the VISITOR's clock. A booking
 * made at 15:00 in London renders at 16:00 for a visitor in Berlin, silently.
 * That bug was found in a real browser, not in a test, which is why these are
 * the only supported way to turn an API timestamp into a day and a time.
 */

import { gateOfCode, type Gate } from './gate.js';

export type { Gate } from './gate.js';

/* --------------------------------------------------------------- errors */

/**
 * Every code the surface can emit. Mirrors the server's own list, so an
 * unhandled code is a TypeScript error in the app rather than a surprise at
 * runtime.
 *
 * Several are deliberately indistinguishable from one another — an unknown
 * resource and a forbidden one answer identically — so do not build UI that
 * tries to tell those apart.
 */
export const PUBLIC_ERROR_CODES = [
  'PUBLIC_API_DISABLED',
  'PUBLIC_KEY_INVALID',
  'PUBLIC_REF_NOT_FOUND',
  'PUBLIC_ACTION_NOT_ALLOWED',
  'PUBLIC_QUERY_REFUSED',
  'PUBLIC_RATE_LIMITED',
  'PUBLIC_ORIGIN_REFUSED',
  'PUBLIC_CLAIM_NO_MATCH',
  'PUBLIC_CLAIM_UNAVAILABLE',
  'PUBLIC_WRITE_REFUSED',
  /**
   * The Adminium project's own code refused the write. Unlike every other
   * code, `message` here is meant for people: it is the project's own text.
   */
  'PUBLIC_WRITE_REJECTED',
  /**
   * The time a booking asks for has no room left, or another guest is booking
   * it this instant (`BUSY`: try again in a moment).
   */
  'PUBLIC_SLOT_FULL',
  'PUBLIC_SLOT_BUSY',
  /**
   * What a line asks for is sold out: tickets of a type, today's portions of
   * a dish (409). `error.params.column` names the line's column; on a create
   * with child rows, `error.soldOut` says which line.
   */
  'PUBLIC_SOLD_OUT',
  /** No room of the type asked for is free on one of the nights (409). */
  'PUBLIC_NO_ROOM',
  /**
   * What a line asks for is out of stock (409). On a create with child rows,
   * `error.params.child`, `index` and `path` name the line; `left` says how
   * much there is only where the venue shows it.
   */
  'PUBLIC_OUT_OF_STOCK',
  /**
   * A gift card or a voucher code was refused (409). `error.params.reason`
   * is always `not-valid`; `error.params.column` names where it was typed.
   */
  'PUBLIC_CARD_REFUSED',
  /**
   * Too late for this change online — a cancellation, a refund, a check-in
   * past its window (409); the venue still can. `error.params.at`, when
   * present, is when the window closed.
   */
  'PUBLIC_TOO_LATE',
  /**
   * The order came to another price than the one shown (409): nothing was
   * saved; `error.priceChanged` holds the new total and each line's figures.
   */
  'PUBLIC_PRICE_CHANGED',
  /**
   * Too early for this change — a kiosk check-in more than an hour before the
   * visit, a door scan before the doors open (409). `error.tooEarly` holds the
   * time the window is counted from (the visit, the doors) and when it opens;
   * say them in the venue's zone (`toTenantMinutes`).
   */
  'PUBLIC_TOO_EARLY',
  /**
   * The resource needs a VERIFIED session and this one only found the person
   * (403): ask for the emailed code with `requestCode`, then `verifyCode`.
   */
  'PUBLIC_CLAIM_LEVEL',
  /** The record's document is being made (409): ask for it again in a few seconds. */
  'PUBLIC_DOCUMENT_BEING_MADE',
  /** The signed-in person already holds as many open rows here as the app allows (409). */
  'PUBLIC_LIMIT_REACHED',
  /** The app switched this off in its own settings — online booking, say (403). */
  'PUBLIC_SWITCHED_OFF',
  'PUBLIC_PAY_REFUSED',
  /**
   * A membership could not be started or changed (409; 503 for
   * `service-away`): `params.reason` is `way-off`, `quantity`, `trial-used`,
   * `already-a-member`, `service-away`, `not-now`, `not-supported`,
   * `same-plan`, `not-an-upgrade` or `right-ended` (a recorded plan's right of
   * withdrawal ended at first access; Adminium 0.4.0-rc.17).
   */
  'PUBLIC_MEMBERSHIP_REFUSED',
  /**
   * `forgetMe()` while the person still pays for a membership, their own or a child's (409; Adminium 0.4.10):
   * `params.reason` is `running` (show them where to cancel it), `ends-later` (cancelled, and paid until
   * `params.until`) or `starting` (a payment left open may still go through, until `params.until`).
   */
  'PUBLIC_MEMBERSHIP_RUNNING',
  /**
   * "Delete my details" cannot be done right now. Nothing was deleted, and the
   * person's request has reached the team: say both. The answer never says why.
   */
  'PUBLIC_FORGET_LATER',
  /**
   * An entry open only to members (or to holders of a row the app keeps),
   * asked by a person who holds none, or for a row their plan does not cover
   * (403): offer them the plans that do.
   */
  'PUBLIC_NOT_HOLDING',
  /** A guardian asked for a student no active link of theirs reaches (403): show their links instead. */
  'PUBLIC_NOT_GUARDIAN',
  /**
   * Something to pay for, asked by a person who may not buy (403; Adminium 0.4.9): `params.reason` is `minor` (their
   * guardian buys for them) or `age-unknown` (ask for their date of birth, then try again: `client.family.age`).
   */
  'PUBLIC_BUYER_REFUSED',
  /** A seat refused (409): `params.reason` is `closed`, `full`, `invites`, `taken` or `moved`. */
  'PUBLIC_SEATS_REFUSED',
  /** An enrolment refused (409): `params.reason` is `way`, `person`, `membership`, `plan`, `credits` or `exists`. */
  'PUBLIC_ENROL_REFUSED',
  /** A place in a class not booked, or not cancelled, through the booking door (409): `params.reason` says why, as a {@link BookRefusal}. */
  'PUBLIC_BOOK_REFUSED',
  'PUBLIC_WITHDRAW_REFUSED',
  /** A guardian invitation past its end (409): the school sends a new one. */
  'PUBLIC_GUARDIAN_INVITATION_ENDED',
  /**
   * A kiosk's key used without its staff member signed in on this screen
   * (403). One code for every reason, so do not try to tell them apart.
   */
  'PUBLIC_STAFF_REQUIRED',
  /** The app switched this key off — the kiosk switch (503). */
  'PUBLIC_KEY_OFF',
  /** The person has no address a code could go to (409): send them to the desk. */
  'PUBLIC_CLAIM_NO_EMAIL',
  /** Too many wrong codes for this person today (403); the desk can lift it. */
  'PUBLIC_CLAIM_LOCKED',
  /** A code was sent a moment ago (429); `retryAfterSeconds` says how long to wait. */
  'PUBLIC_CODE_TOO_SOON',
  /** This session has asked for as many codes as it may (429). */
  'PUBLIC_CODE_LIMIT',
  /** The last code died of wrong tries and this session waits (429, `retryAfterSeconds`). */
  'PUBLIC_CODE_LOCKED',
  /** That code is not right (403). `verifyCode` answers it as a result, with the tries left. */
  'PUBLIC_CODE_WRONG',
  /** No code is open for this session: it expired, was used or was replaced (410). */
  'PUBLIC_CODE_EXPIRED',
  /** No code can be sent from this server right now (503). */
  'PUBLIC_CODE_UNAVAILABLE',
  /** Changing the address needs a code confirmed in the last few minutes (403). */
  'PUBLIC_CODE_STEP_UP',
  /** Deleting one's details asks what becomes of what one made: send one of `params.choices` (400). Nothing was changed. */
  'PUBLIC_FORGET_CHOICE',
  /** The address was changed today already (429). */
  'PUBLIC_EMAIL_CHANGE_LIMIT',
  /**
   * The human check is missing, wrong, expired or already used (403). The
   * client answers it itself on `create` and `claim` — once — so a page only
   * sees it when a fresh proof was refused too.
   */
  'PUBLIC_PROOF_REQUIRED',
  /**
   * A file `upload` sent was not taken, `params.reason` saying why: `too-big`
   * (413), `kind` (415: its bytes are no kind the column takes), `cap` (429:
   * this visitor sent the day's files), `quota` (507: no room is left for
   * guests' files right now), `found` (422: the owner's malware scanner found
   * something in it, and it was not kept), `column` (400: the entry takes no
   * upload there).
   */
  'PUBLIC_UPLOAD_REFUSED',
  'PUBLIC_UPSTREAM_UNAVAILABLE',
  /**
   * The app that made this key at install is switched off (503), or its
   * customer side is. Nothing is wrong with the key or the request; it
   * answers again once the app is switched back on.
   */
  'APP_DISABLED',
  'SURFACE_OFF',
  /**
   * The customer surface this page is on is switched off, or its address
   * names one the shop no longer has (403). Draw "this shop is closed" with
   * the legal pages: only the entries the app keeps open on every surface
   * answer there. `params.surface` names it.
   */
  'SURFACE_CLOSED',
  /**
   * The customer surface is coming soon (404): its owner has not opened it
   * yet, and every visitor is shown the server's own coming-soon page. Only
   * the legal texts answer, and the owner's preview. `params.surface` names it.
   */
  'SURFACE_COMING_SOON',
  /**
   * The customer surface is open to signed-in customers (or to a group), and
   * this page holds no signed-in session opened on it (401). Show the
   * sign-in. `params.surface` names it.
   */
  'SURFACE_SIGN_IN_REQUIRED',
  /**
   * The customer surface is open to its invited customers, and the signed-in
   * person is not on its list (403): "ask the shop to invite you".
   * `params.surface` names it.
   */
  'SURFACE_NOT_MEMBER',
  /**
   * `openLink` (or `verifyLinkCode`) with a sign-in link, or its code, for
   * another customer surface of this shop, on this page's address (409).
   * Nothing was spent and nobody signed in: `error.elsewhere` says where it
   * opens; send the page to `<home>/c#<token>`, the same link (or to `home`,
   * to type the same code there).
   */
  'SURFACE_ELSEWHERE',
  /** An invitation's customer record could not be made (409): the shop's log says why. */
  'SURFACE_INVITE_REFUSED',
  /**
   * A sign-in link (or a shared link) that cannot open anything any more: used,
   * expired, stopped or taken back (410). Offer "Email me a new link".
   */
  'LINK_EXPIRED',
  /** A customer's review: the row was reviewed already (409). */
  'PUBLIC_REVIEW_DONE',
  /** A customer's review: the row cannot be reviewed yet, an order not shipped (409). */
  'PUBLIC_REVIEW_NOT_YET',
  /**
   * The quiz door refused a start, a save or a hand-in (409). `error.params.reason`: `not-open`, `closed`,
   * `no-tries`, `unavailable`, `time-up`, `sign-in-again` (sign in again first: the session ends before
   * the go would) or `not-open-attempt` (handed in already).
   */
  'PUBLIC_QUIZ_REFUSED',
  /**
   * The health door did not keep, confirm or show something. `error.params.reason`: `age-unknown` (ask for the date of
   * birth), `guardian-only`, `self-only`, `consent` (the box was not ticked), `version` (the consent was reworded: read
   * it again), `both` (answer again, so both agree), `nothing`, `not-asked`, `changed` (look again).
   */
  'PUBLIC_HEALTH_REFUSED',
  /**
   * The legal texts version an order sent is not one this install takes now
   * (409): someone published new texts while the page was open.
   * `error.legalVersionMoved.latest` is the newest number: read the texts
   * again (`legal()`), show them, and ask for the order again.
   */
  'LEGAL_VERSION_MOVED',
  /** The legal texts an order was placed under are written once (409): a change naming another version. */
  'LEGAL_VERSION_FIXED',
  /** "Keep me signed in" is not offered on this key (403): sign in without it. */
  'PUBLIC_REMEMBER_REFUSED',
  /** The device kept signed in is signed out (401): ask the person to sign in again. */
  'PUBLIC_DEVICE_SIGNED_OUT',
  /** Another tab renewed the device a moment ago (409): `renew()` reads its token again by itself. */
  'PUBLIC_DEVICE_RACED',
  /** The call needs a signed-in session (401). */
  'PUBLIC_SESSION_REQUIRED',
  /** Not from the server: the network never answered. */
  'PUBLIC_NETWORK_UNAVAILABLE',
] as const;
export type PublicErrorCode = (typeof PUBLIC_ERROR_CODES)[number];

/**
 * What a `PUBLIC_TOO_EARLY` refusal carries, as instants (ISO strings): the
 * row's own time, and the moment the change will be taken.
 */
export interface PublicTooEarly {
  at: string;
  from: string;
}

/**
 * A failed request.
 *
 * `code` is the contract; render your own copy from it. `message` is a
 * developer string from the server and is explicitly NOT for display — the wire
 * carries no translatable prose, which is what keeps the localization story
 * free rather than deferred.
 */
export class PublicApiError extends Error {
  readonly code: PublicErrorCode;
  readonly status: number;
  /**
   * How long to wait before asking again: the `Retry-After` header on a rate
   * limit, or the reply's own `retryAfter` on a code asked for too soon.
   */
  readonly retryAfterSeconds: number | null;
  /** What the server said beside the code — `triesLeft`, `retryAfter`. Empty when it said nothing. */
  readonly params: Readonly<Record<string, unknown>>;

  constructor(
    code: PublicErrorCode,
    status: number,
    message: string,
    retryAfterSeconds?: number,
    params?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'PublicApiError';
    this.code = code;
    this.status = status;
    this.params = params ?? {};
    const told = this.params['retryAfter'];
    this.retryAfterSeconds = retryAfterSeconds ?? (typeof told === 'number' ? told : null);
  }

  /**
   * True when retrying later could plausibly work.
   *
   * `PUBLIC_API_DISABLED` is deliberately NOT here. The operator turned the
   * surface off; the server is answering correctly and a retry loop just
   * hammers it. Use `isDisabled` and fall back to demo content instead.
   */
  get isTransient(): boolean {
    return (
      this.code === 'PUBLIC_RATE_LIMITED' ||
      this.code === 'PUBLIC_SLOT_BUSY' ||
      this.code === 'PUBLIC_DOCUMENT_BEING_MADE' ||
      this.code === 'PUBLIC_UPSTREAM_UNAVAILABLE' ||
      this.code === 'PUBLIC_NETWORK_UNAVAILABLE'
    );
  }

  /** True when the surface is off — the signal to fall back to demo content. */
  get isDisabled(): boolean {
    return this.code === 'PUBLIC_API_DISABLED';
  }

  /**
   * True when the session found the person but this needs them VERIFIED: ask
   * for the emailed code (`requestCode`), or — on an app that signs people in
   * by link — sign in again by link.
   */
  get needsVerifiedSession(): boolean {
    return this.code === 'PUBLIC_CLAIM_LEVEL';
  }

  /** On a `PUBLIC_SOLD_OUT` refusal, which line it names; null on any other. */
  /**
   * What a line asked for is out of stock: which line of a create with child
   * rows (`child`, `index`, `path`), and how many are left — only where the
   * venue chose to show it. Null for any other refusal.
   */
  get outOfStock(): { child?: string; index?: number; path?: (string | number)[]; left?: string } | null {
    if (this.code !== 'PUBLIC_OUT_OF_STOCK') return null;
    const { child, index, path, left } = this.params;
    return {
      ...(typeof child === 'string' ? { child } : {}),
      ...(typeof index === 'number' ? { index } : {}),
      ...(Array.isArray(path) ? { path: path as (string | number)[] } : {}),
      ...(typeof left === 'string' ? { left } : {}),
    };
  }

  /**
   * A gift card or a voucher code was refused: `column` names where it was
   * typed, when the server says. Never why — the answer is the same for a
   * card that does not exist and one that is empty. Null for any other refusal.
   */
  get cardRefused(): { column?: string } | null {
    if (this.code !== 'PUBLIC_CARD_REFUSED') return null;
    const { column } = this.params;
    return typeof column === 'string' ? { column } : {};
  }

  get soldOut(): PublicSoldOut | null {
    if (this.code !== 'PUBLIC_SOLD_OUT') return null;
    const { child, index, path, column } = this.params;
    return {
      ...(typeof child === 'string' ? { child } : {}),
      ...(typeof index === 'number' ? { index } : {}),
      ...(Array.isArray(path) ? { path: path as (string | number)[] } : {}),
      ...(typeof column === 'string' ? { column } : {}),
    };
  }

  /**
   * On a `SURFACE_ELSEWHERE` refusal of `openLink` or `verifyLinkCode`, the
   * customer surface the link opens on and its address (`home`, an origin
   * with any path, no trailing `/`): the page goes to `<home>/c#<token>`, or
   * to `home` for the code to be typed there. Null on any other.
   */
  get elsewhere(): LinkElsewhere | null {
    if (this.code !== 'SURFACE_ELSEWHERE') return null;
    const { surface, home } = this.params;
    return typeof surface === 'string' && typeof home === 'string' && home !== '' ? { surface, home } : null;
  }

  /**
   * On a `LEGAL_VERSION_MOVED` refusal, the newest version's number (`latest`,
   * null when the server named none): read the texts again with `legal()`,
   * show them, and send that number with the order. Null on any other code.
   */
  get legalVersionMoved(): { latest: number | null } | null {
    if (this.code !== 'LEGAL_VERSION_MOVED') return null;
    const { latest } = this.params;
    return { latest: typeof latest === 'number' && Number.isSafeInteger(latest) ? latest : null };
  }

  /** On a `PUBLIC_TOO_EARLY` refusal, the times it carries; null on any other. */
  get tooEarly(): PublicTooEarly | null {
    if (this.code !== 'PUBLIC_TOO_EARLY') return null;
    const { at, from } = this.params;
    return typeof at === 'string' && typeof from === 'string' ? { at, from } : null;
  }

  /*
   * ── A create with its child rows ────────────────────────────────────────
   */

  /**
   * On a `PUBLIC_WRITE_REFUSED`, which row and why, as far as the server
   * says: `child` and `index` name the row (the deepest list), `path` its
   * whole place (`['order_items', 3, 'order_item_modifiers', 1]`), `column`
   * and `reason` the value. Null on any other code.
   */
  get refused(): TreeRefusal | null {
    if (this.code !== 'PUBLIC_WRITE_REFUSED') return null;
    return treeRefusalOf(this.params);
  }

  /** On a `PUBLIC_PRICE_CHANGED`, the total it would have saved and each line's figures; null on any other. */
  get priceChanged(): PriceChanged | null {
    if (this.code !== 'PUBLIC_PRICE_CHANGED') return null;
    const { total, lines, applied } = this.params;
    return {
      total: typeof total === 'string' ? total : null,
      lines: typeof lines === 'object' && lines !== null ? (lines as Record<string, TreeReplyRow[]>) : {},
      applied: Array.isArray(applied) ? (applied as AppliedReduction[]) : [],
    };
  }

}

/** Where in a create with child rows a refusal is about, and why. */
export interface TreeRefusal {
  child: string | null;
  index: number | null;
  path: (string | number)[] | null;
  column: string | null;
  reason: string | null;
  /** A group of choices out of bounds (a size left out): the group row's key. */
  group: string | number | null;
  /** For a code under its minimum (`needs-minimum`): the minimum, as text. Null otherwise. */
  amount: string | null;
}

function treeRefusalOf(params: Readonly<Record<string, unknown>>): TreeRefusal {
  const { child, index, path, column, reason, group, amount } = params;
  return {
    child: typeof child === 'string' ? child : null,
    index: typeof index === 'number' ? index : null,
    path: Array.isArray(path) ? (path as (string | number)[]) : null,
    column: typeof column === 'string' ? column : null,
    reason: typeof reason === 'string' ? reason : null,
    group: typeof group === 'string' || typeof group === 'number' ? group : null,
    amount: typeof amount === 'string' ? amount : null,
  };
}

/** What a `PUBLIC_PRICE_CHANGED` says: the total the order came to, its lines' figures, and the reductions that total has. */
export interface PriceChanged {
  total: string | null;
  lines: Record<string, TreeReplyRow[]>;
  /** Empty when the order asks no price of an offers add-on. */
  applied: AppliedReduction[];
}

/**
 * One reduction of an order, as a quote and a save answer it: what it is
 * called (in the language the request asked for), what kind it is, how much
 * it takes off, and whether the customer typed it. `line` is the reduced
 * line's place in the request (`order_lines/2`); null for a reduction spread
 * over several lines. `codeLast4`: for a voucher, the last four characters
 * of the code as typed. `name` is empty for a reduction staff gave by hand
 * (`kind: 'staff'`): the page says its own word for one.
 */
export interface AppliedReduction {
  line: string | null;
  name: string;
  kind: 'offer' | 'code' | 'voucher' | 'pack' | 'staff';
  amount: string;
  typed: boolean;
  codeLast4?: string;
}

/** Said beside a typed code that was not needed: another offer took more off. `column` is where the code was typed (`order_codes/0/typed`). */
export interface ToldOfCode {
  column: string;
  note: 'better-offer-applied';
  name: string;
}

/** The rows a create carries below it, by the list name the entry declares; one more level below each. */
export type TreeRows = Record<string, { values: Row; children?: Record<string, { values: Row }[]> }[]>;

/** One row of a create's reply below the created one: its shown columns, and its own rows. */
export interface TreeReplyRow<T = Row> {
  data: T;
  children?: Record<string, { data: Row }[]>;
}

/**
 * A new row's own link, answered once by the create that made it: the key
 * (by the purpose the app names it) that opens it, the code the page keeps in
 * its URL fragment (`/o#<token>`), and a session already open on the row
 * through that key — hand it to a client of that key with `adoptSession`, so
 * the confirmation page needs no claim. Keep the session: sent back as
 * `replaces` with the next hold, it lets this one go.
 */
export interface CreatedLink {
  key: string;
  token: string;
  session: string | null;
  expiresAt: number | null;
}

/** A created row with the rows written below it. */
export interface TreeCreated<T = Row> {
  data: T;
  children: Record<string, TreeReplyRow[]>;
  /** Null when the endpoint does not rank. */
  rank: number | null;
  /** A retry of an order already made (the same retry key): nothing new was written. */
  replayed: boolean;
  /** The new row's own link; null on a replay (the email carries it) and where the entry answers none. */
  link: CreatedLink | null;
  /** The reductions the order was saved with. Empty when it asks no price of an offers add-on. */
  applied: AppliedReduction[];
  told: ToldOfCode[];
  /** What a gift card (or any payment whose amount the server decides) took, and what is still to pay; null when the order had none. */
  payment: DecidedPayment | null;
  /**
   * Where the customer pays for the new row, on an entry that answers a pay
   * link, when the shop takes payments online right now; null otherwise (show
   * the other ways), and always null on a replay.
   */
  payUrl: string | null;
}

/**
 * Paying online from the app's own screens. `available` says whether the app
 * takes payments online right now: show "Pay now" only when it is true, and
 * the screens as they always were when it is not. `start` answers the pay link
 * of a record the visitor can read through `ref` (a 409 `PUBLIC_PAY_REFUSED`
 * with `params.reason` off / nothing-due / not-now / not-payable otherwise).
 * The amount is always the record's own, never sent from the page. `test`
 * is true while someone who manages payments rehearses the checkout on this
 * address (a test payment, on a sample row): show the TEST band. A rehearsal's
 * writes carry the staff session's CSRF token, which the customer side's
 * config hands out as `rehearsal.csrfToken` to that person only (pass it as
 * `csrfToken`).
 *
 * `state` answers how the newest online payment of a record the visitor can
 * read through `ref` stands, for the customer who comes back from the pay
 * page — one word and nothing else (a 404 `PUBLIC_REF_NOT_FOUND` for a record
 * the visitor cannot read):
 *
 * - `none`: no payment was started online for it;
 * - `open`: a checkout is open at the service, which has not said yet (show
 *   "Checking your payment…" and ask again in a few seconds);
 * - `confirming`: the bank is confirming it, which some ways take days for
 *   (say so, and that they should not pay again);
 * - `paid`: the money arrived (read the record again for what it now says);
 * - `failed`: it did not finish; nothing was taken;
 * - `expired`: the time to pay on the service's page ran out; nothing was taken.
 *
 * `test` is true for a rehearsal's test payment.
 */
export interface PublicPayments {
  available(signal?: AbortSignal): Promise<{ online: boolean; test?: true }>;
  start(ref: string, id: string): Promise<{ payUrl: string }>;
  state(ref: string, id: string, signal?: AbortSignal): Promise<PublicPaymentState>;
  /**
   * Withdraw from the signed-in buyer's own purchase, on an entry whose payable says `withdraw`: Adminium writes the
   * withdrawal, moves the purchase, and starts a refund of what the app gives back (`refund`, decimal text, or null).
   * Refused as `PUBLIC_WITHDRAW_REFUSED` with `params.reason`: `window`, `no-right`, `not-paid` or `already`.
   */
  withdraw(ref: string, id: string | number, input?: { legal?: { name?: string; email?: string; language?: string } }): Promise<{ withdrawal: Row; refund: string | null }>;
}

/**
 * Texts from the app's own screens. `ready` says whether a text can come at
 * all (a provider and a sender are set, and texts are not switched off): draw
 * a box for texts only when it is true. `standing` says where the signed-in
 * person stands on the app's texts, for their Prefs: it needs a VERIFIED
 * session (a 403 `PUBLIC_CLAIM_LEVEL` otherwise).
 */
export interface PublicTexts {
  ready(signal?: AbortSignal): Promise<boolean>;
  standing(signal?: AbortSignal): Promise<PublicTextStanding>;
}

/** A plan a person may join, as `memberships.available` answers it. Amounts are decimal strings in `currency`. */
export interface PublicMembershipPlan {
  key: string;
  name: string;
  amount: string;
  currency: string;
  period: 'day' | 'week' | 'month' | 'year';
  /** Every how many periods it renews (2 with `month`: every two months). */
  periodCount: number;
  /** Days free before the first charge; 0 while trials are off. */
  trialDays: number;
  /** A one-off fee with the first charge, or null. */
  joiningFee: string | null;
  /** The periods a member is held to before a cancel takes effect, or null. */
  minimumPeriods: number | null;
  /** Months of notice a member gives once the first term is over; null when a cancel ends with what is paid. From Adminium 0.4.14. */
  noticeMonths?: number | null;
  /** The periods it runs for and then ends ("3 monthly payments"), or null for until cancelled. */
  maxPeriods: number | null;
  maxQuantity: number;
  /** The least a member pays by doing nothing (one place): the price over the minimum term (one period at least) and the joining fee. Adminium 0.4.3. */
  minimumTotal: string;
  /** How many days before a renewal a reminder goes where the rules ask for one (a yearly plan's a month at least). Adminium 0.4.3. */
  reminderDays: number;
}

/**
 * What the cancel page sends (§ 312k BGB): the type of cancellation (ordinary
 * unless said) and, for an extraordinary one, the reason; the name and the
 * address; the plan where a person may hold two; and the day it should end
 * (`YYYY-MM-DD`), or none for the earliest possible. Use the words of
 * `@adminiumjs/legal-kit`'s `CANCEL_PAGE_WORDS` and check with its
 * `checkCancellation` before sending.
 */
export interface PublicCancelFormInput {
  members?: string;
  kind?: 'ordinary' | 'extraordinary';
  reason?: string;
  name: string;
  email: string;
  plan?: string;
  /**
   * The member's first name, where the person cancelling pays for several of one plan (a parent for two children;
   * Adminium 0.4.4). Ask it as free text next to the plan; never list members' names on the page.
   */
  member?: string;
  endsOn?: string;
  locale?: string;
}

/**
 * The same answer for any address: where the receipt goes (masked), when the
 * cancellation arrived (an ISO instant), and what was sent. Show it with
 * a way to print or save it (§ 312k(3) BGB); it never says whether a
 * membership matched.
 */
export interface PublicCancelFormReceipt {
  sentTo: string;
  receivedAt: string;
  kind: 'ordinary' | 'extraordinary';
  endsOn: string | null;
  plan: string | null;
}

/** Which ways of joining are open now: all false while no live payment service is on, so show no Join button. */
export interface PublicMembershipWays {
  /** Paid by a payment service that charges each period. */
  provider: boolean;
  /** A free trial, with no card taken. */
  trial: boolean;
  /** A free trial that takes a card first, charged when it ends. */
  trialWithCard: boolean;
  /** Paid each period by a pay link. */
  link: boolean;
  /** Whether a free trial without a card gives the plan's credits (the business's switch, where the app can). */
  trialCredits: boolean;
}

/** `scheduled` (Adminium 0.4.9): joined, and starting on a later day (`startsAt`): it gives nothing and nothing is charged before. */
export type PublicMembershipStatus = 'pending' | 'scheduled' | 'trialing' | 'active' | 'past_due' | 'lapsed' | 'paused' | 'cancelling' | 'ended';
/** What a person may do with one membership now. `upgrade`: change plan at once (see `memberships.preview`). */
export type PublicMembershipAction = 'pay' | 'cancel' | 'undo-cancel' | 'manage' | 'change' | 'upgrade' | 'join' | 'withdraw' | 'accept-price' | 'pause' | 'pay-pause' | 'resume';

/** One membership the signed-in person holds, as `memberships.mine` answers it. Moments are ISO instants. */
export interface PublicMembership {
  id: string;
  /**
   * Whom it is for, by their key, where the signed-in person pays for somebody else (a guardian for a child); null for
   * their own. Absent before Adminium 0.4.9.
   */
  for?: string | null;
  /** Somebody else pays for it (a guardian): the signed-in person is its member, and `actions` is empty. Absent before Adminium 0.4.9. */
  paidByOther?: boolean;
  status: PublicMembershipStatus;
  /** Whether it gives access now (what members-only entries go by). */
  current: boolean;
  /** The plan's key, as `available` names it. */
  plan: string;
  /** A plan booked for the next renewal, or null. */
  nextPlan: string | null;
  quantity: number;
  way: 'provider' | 'trial' | 'link';
  paidThrough: string | null;
  renewsAt: string | null;
  trialEndsAt: string | null;
  /** When it ends (cancelled at its period's end), or ended. */
  endsAt: string | null;
  /** When it was taken out. */
  startedAt: string;
  /**
   * The day it starts and is first charged, where that is after the day it was taken out (Adminium 0.4.9): a person
   * who did not ask to start inside the withdrawal period, in an app that keeps a start. Null otherwise.
   */
  startsAt?: string | null;
  /** The payment service that charges it (an add-on's key), or null when it is paid by link or is a no-card trial. */
  service: string | null;
  /** When a past-due membership's grace ends under the business's rule; null outside a grace. */
  graceEndsAt: string | null;
  /** When a pause booked begins, or began; null with no pause. */
  pausesAt: string | null;
  /** When a cancel asked now would take effect: the end of what was paid, or of the minimum term; null when it cannot be cancelled. */
  cancelTakesAt: string | null;
  /** What a cancel asked now would give back on that day (a notice after the first term); null for nothing. From Adminium 0.4.14. */
  cancelGivesBack?: { amount: string; currency: string } | null;
  /** What goes back on the day it ends, once it is cancelled; null for nothing, and for the member somebody else pays for. From Adminium 0.4.14. */
  givesBack?: { amount: string; currency: string } | null;
  /**
   * A dearer price offered that changes only with the member's yes (Adminium 0.4.4): the price per period now and
   * offered, its currency, and the renewal it would be charged from. Show both prices and `accept-price`
   * (`memberships.acceptPrice`); whoever never accepts keeps `previous`. Null when none waits. Absent before 0.4.4.
   */
  priceOffer?: { amount: string; previous: string; currency: string; from: string } | null;
  /** Until when `withdraw` stands for a UK renewal cooling-off (14 days after a yearly renewal or a trial's first charge); null outside one. Absent before 0.4.4. */
  coolingOffUntil?: string | null;
  /**
   * The member's own pause (Adminium 0.4.9): `unpaid` waits for its fee (`payPause`), `booked` has not begun, `running`
   * ends by itself on `until`, `declined` is over with the card declined (change the card, then `resume`). Null for
   * none, and for a pause the business made, which only `pausesAt` tells.
   */
  pause?: { state: 'unpaid' | 'booked' | 'running' | 'declined'; from: string; until: string; fee: string | null; movesTerm: boolean } | null;
  actions: PublicMembershipAction[];
}

/** What a pause would be, before the member confirms it (Adminium 0.4.9). Moments are ISO instants. */
export interface PublicMembershipPauseTerms {
  /** The renewal it begins at, and the day it resumes and is charged again. */
  from: string;
  until: string;
  /** Its length in the plan's periods, and the lengths the plan allows. */
  periods: number;
  shortest: number;
  longest: number;
  /** Pauses left in the twelve months this one falls in, itself counted. */
  left: number;
  /** Paid before it is booked; null for nothing. */
  fee: string | null;
  currency: string;
  /** Whether the end of the minimum term moves, and that end before and after. Say it before the member confirms. */
  movesTerm: boolean;
  termEndsAt: string | null;
  termEndsAfter: string | null;
  /** Send it with `pause`: the pause is booked only as it was read. */
  quote: string;
}

/** What an upgrade at once would charge now, before the member confirms it. */
export interface PublicMembershipPreview {
  /** Charged now, in `currency`. */
  amount: string;
  currency: string;
  /** The end of the paid period the charge runs to; null in a trial. */
  until: string | null;
  /** What each period costs after it. */
  then: string;
}

/**
 * Memberships from the app's own screens. `members` names the member table
 * where an app has more than one; leave it out otherwise.
 *
 * - `available` reads the plans and the ways open; it needs no sign-in.
 * - Every other call but `cancelForm` needs a session that proved the
 *   person's mailbox (signed in by link or by an e-mailed code): a session
 *   that only found them by their details is refused `PUBLIC_CLAIM_LEVEL`.
 * - `start` owes a proof (solved here). It answers `next: 'page'` with the
 *   payment service's page (or the pay page) to send the person to, or
 *   `next: 'trialing'` when a no-card trial began at once. `next: 'scheduled'`
 *   (Adminium 0.4.9): joined, nothing to pay before `startsAt`; a `page` may
 *   carry a `startsAt` too, the day the service first charges.
 * - Coming back from the service's page, read `mine` again: a sign-up still
 *   open is asked how it stands before it answers.
 * - The actions answer `url`, a page to send the person to (the service's
 *   card page, an approval, the pay page of a period now due), or null.
 * - A refusal is `PUBLIC_MEMBERSHIP_REFUSED` with `params.reason`.
 * - `cancelForm` is the cancel page for anyone, with no sign-in (§ 312k BGB):
 *   the type and its reason, a name, an address, the plan, the end day (it
 *   owes a proof). It answers the same for every address, with that address
 *   masked, the moment it arrived and what was sent; the receipt goes by
 *   e-mail.
 */
export interface PublicMemberships {
  /**
   * `ukRules` (Adminium 0.4.3): whether the UK subscription rules apply to what is joined here now. When true, show
   * the key information right above the join button, together and set apart: that it continues until ended, any
   * minimum term, the trial's end and first charge, how often and how much, `minimumTotal`, how to end it, and that a
   * reminder goes `reminderDays` before each renewal the rules name.
   *
   * `admitted` (Adminium 0.4.14; left out before): whether the app let the signed-in person join, null while nobody is
   * signed in. On false, `start` is refused `not-admitted`: say that they cannot join yet, and offer no plan.
   */
  available(options?: { members?: string; signal?: AbortSignal }): Promise<{ plans: PublicMembershipPlan[]; ways: PublicMembershipWays; ukRules: boolean; admitted?: boolean | null }>;
  /** `for` (Adminium 0.4.9): the key of a child the signed-in guardian follows. The child is the member, the guardian pays; refused `PUBLIC_NOT_GUARDIAN` without a link that reaches. */
  start(input: { members?: string; plan: string; way: 'provider' | 'trial' | 'link'; for?: string; quantity?: number; legal?: { version: string; earlyStart: boolean }; locale?: string }): Promise<{ id: string; next: 'page' | 'trialing' | 'scheduled'; url: string | null; startsAt?: string | null }>;
  mine(options?: { members?: string; signal?: AbortSignal }): Promise<{ member: boolean; memberships: PublicMembership[] }>;
  pay(id: string): Promise<{ url: string | null }>;
  cancel(id: string, options?: { locale?: string }): Promise<{ url: string | null }>;
  undoCancel(id: string): Promise<{ url: string | null }>;
  manage(id: string, options?: { locale?: string }): Promise<{ url: string | null }>;
  change(id: string, plan: string, when: 'renewal' | 'now'): Promise<{ url: string | null }>;
  preview(id: string, plan: string): Promise<PublicMembershipPreview>;
  join(id: string, options?: { locale?: string }): Promise<{ url: string | null }>;
  /**
   * Withdraws inside the withdrawal period; from Adminium 0.4.14 also from a membership that ended in it, by the
   * business or by a cancel of the member's own. `refund` (0.4.14): what still comes back, as decimal text in the
   * membership's currency, beyond what was given back before. Null: nothing more does, so say that. `pending`: a payment
   * is still on its way at the member's bank, and goes back once it arrives. Both are absent before 0.4.14.
   */
  withdraw(id: string): Promise<{ url: string | null; refund?: string | null; pending?: boolean }>;
  /** What a pause of so many periods would be (the shortest when left out). Changes nothing. */
  previewPause(id: string, periods?: number): Promise<PublicMembershipPauseTerms>;
  /** The pause as `previewPause` told it. With a fee, `url` is its pay page, and the pause is booked once it is paid. Refused `not-now` when its dates have changed: preview it again. */
  pause(id: string, terms: Pick<PublicMembershipPauseTerms, 'periods' | 'quote'>): Promise<{ url: string | null }>;
  /** The pay page of a pause still waiting for its fee. */
  payPause(id: string): Promise<{ url: string | null }>;
  /** Takes a pause back before it begins, ends one running (a fresh period is charged now), or tries a declined card again. */
  resume(id: string): Promise<{ url: string | null }>;
  /** A dearer price offered, accepted (Adminium 0.4.4): it is charged from the renewal `priceOffer.from` names, or the next one after now. */
  acceptPrice(id: string): Promise<{ url: string | null }>;
  cancelForm(input: PublicCancelFormInput): Promise<PublicCancelFormReceipt>;
}

/** One guardian link as the signed-in person reads it: the other person, where its proofs stand, and whether it reaches. */
export interface PublicGuardianLink {
  id: string;
  state: string;
  /**
   * The other person. In an app whose families invite by address (Adminium 0.4.9), `key` is empty and `name` null until
   * that person has acted.
   */
  person: { key: string; name: string | null };
  guardianProved: boolean;
  studentAccepted: boolean;
  officeConfirmed: boolean;
  /** Acting for the child works now: pass `person.key` as `for`. */
  reaches: boolean;
  ended: boolean;
  invitationEndsAt?: string | null;
  invitationEnded?: boolean;
  /** The guardian added this child themself. */
  added?: boolean;
  /** A sign-in asked for this child and not used yet: the address, half hidden, and until when it may be. `takeBackLogin` stops it. */
  loginAsked?: { to: string; until: string };
  /** The child is of age: without their `accept`, the link ends then. */
  endsUnlessAgreed?: string;
}

/**
 * A family's own doors: who may buy, a child added, a child's own sign-in, and the links between them.
 *
 * - `age`: `unknown` with `asks: true` means ask for the date of birth and send it with `giveBirthDate`. It is taken
 *   once; staff change it afterwards. Anything to pay for is refused `PUBLIC_BUYER_REFUSED` until then, and to a minor.
 * - `addChild`, `inviteLogin`, `invite`, `prove`, `accept` and `end` need the mailbox proved within ten minutes: on `PUBLIC_CODE_STEP_UP`, send a code
 *   (`requestCode`, then `verifyCode`) and call them again.
 */
export interface PublicFamily {
  /** Whether the signed-in person, or a child of theirs, is of age. */
  age(options?: { for?: string; signal?: AbortSignal }): Promise<{ age: 'minor' | 'of-age' | 'unknown'; asks: boolean }>;
  /** A date of birth (`YYYY-MM-DD`), kept once. Refused with `reason` `kept` (staff change it) or `guardian` (their guardian gives it). */
  giveBirthDate(born: string, options?: { for?: string }): Promise<{ age: 'minor' | 'of-age' | 'unknown'; asks: boolean }>;
  /** Whom I follow, and who follows me. */
  links(signal?: AbortSignal): Promise<{ following: PublicGuardianLink[]; followedBy: PublicGuardianLink[] }>;
  /** As the guardian of an invited link (a child the office added): my mailbox is mine. With the office's check there, the link reaches at once. */
  prove(link: string): Promise<PublicGuardianLink>;
  /** As a grown child: yes. Also the answer when a link asks again at coming of age. */
  accept(link: string): Promise<PublicGuardianLink>;
  end(link: string): Promise<PublicGuardianLink>;
  /** Adds a child of mine, under age. `key` works as `for` at once. The same name and day again answers the same child. */
  addChild(input: { name: string; born: string }): Promise<{ key: string; name: string; link: string; created: boolean }>;
  /** Mails the child a link that makes this address their own sign-in, once they accept it. Refused with `reason` `too-young`, `age-unknown`, `has-login` or `own-address`. */
  inviteLogin(child: string, email: string): Promise<{ sentTo: string }>;
  /** Takes that back while nobody has used it. Every guardian of the child is mailed when one is asked for, and any of them may. Refused with `reason` `has-login` once it was used: then the office puts it right. */
  takeBackLogin(child: string): Promise<{ takenBack: true }>;
  /** Asks somebody to follow a child with me (`as: 'guardian'`), or a child who has an account (`as: 'child'`). The answer is the same whoever the address belongs to. */
  invite(input: { as: 'guardian'; for: string; email: string } | { as: 'child'; email: string }): Promise<{ sentTo: string }>;
}

/** One pass of the signed-in person's, or of a child's. */
export interface PublicPass {
  /** What the picture holds, and nothing else (`qrSvg(code)`); null while there is none to show. */
  code: string | null;
  /** Why there is none: used already, no place held, or over. */
  why: 'in' | 'none' | 'over' | null;
  /** It lets in from then, until then, there. */
  from: string | null;
  until: string | null;
  place: string | null;
}

/** What a screen by a door says of a code it read. A refusal names nobody. */
export type PublicEntry =
  | { ok: true; first: string; startsAt: string | null; place: string | null; record: Record<string, unknown> }
  | {
      ok: false;
      why: 'unknown' | 'elsewhere' | 'in' | 'none' | 'over' | 'early' | 'rules';
      /** When it opens (`early`), or when somebody came in on it (`in`). */
      at: string | null;
      place: string | null;
      /** With `rules`: the text to show, when it may be agreed to on this screen; null sends them to the desk. */
      sign: { text: string } | null;
    };

/** Passes at the door (`lookUp`). */
export interface PublicPasses {
  /** The pass of one row of mine, or of a child's. */
  of(id: string | number, options?: { for?: string; signal?: AbortSignal }): Promise<PublicPass>;
  /**
   * On a screen signed in by a staff member (its own key, `publicKeys`, with `csrfToken`): reads a code, or an address where
   * the app takes one, and lets them in, in one step. After `rules`, the same again with the name typed under that text.
   */
  enter(value: string, sign?: { name: string; text: string }): Promise<PublicEntry>;
}

/** The health questions of an app as they stand: a form's own vocabulary (`@adminium/add-on-contracts/forms`). */
export interface PublicHealthForm {
  title: Record<string, string>;
  intro?: Record<string, string>;
  sections: unknown[];
  questions: unknown[];
  languages: string[];
  defaultLanguage: string;
  /** Its own box, drawn alone and unticked under the questions, and the version that is sent with a yes. */
  consent: { words: Record<string, string>; version: number };
}

export interface PublicHealthKept {
  /** `waiting`: for a second yes, and read by no one on the staff until it comes. */
  state: 'waiting' | 'kept';
  /** The questions as they were asked, and what was said. */
  asked: unknown[];
  values: Record<string, unknown>;
  language: string;
  consentVersion: number;
  givenBy: 'self' | 'guardian';
  givenAt: string | null;
  confirmedAt: string | null;
  /** Without a word from anybody they are deleted then; sooner where nothing holds them any more. */
  confirmBy: string | null;
  /** Stands for these answers as they were read: send it back with `agree` and `confirm`. */
  seen: string;
  /** The yes that is waited for is this reader's. */
  yours: boolean;
}

export interface PublicHealthState {
  form: PublicHealthForm | null;
  kept: PublicHealthKept | null;
  may: { answer: boolean; why: string | null; both: boolean };
}

/**
 * Health questions a signed-in person may answer about themself, or a guardian
 * for a child they follow (`for`: the child's key). From Adminium 0.4.9.
 *
 * Never a condition of anything: draw them apart from joining and booking, and
 * let a person go on without them. Nothing is kept without `consent: true`,
 * from a box nobody ticked for them. `withdraw` has deleted the answers when
 * it answers. A refusal is `PUBLIC_HEALTH_REFUSED` with `params.reason`; an
 * answer a question does not take is `PUBLIC_WRITE_REJECTED` with
 * `params.questions`, a code by question id. An app that asks nothing now
 * answers `mine` with `form` and `kept` null and `may.why` `not-asked` (before
 * Adminium 0.4.11 with `PUBLIC_REF_NOT_FOUND`, as an app with no health
 * questions at all still does).
 */
export interface PublicHealth {
  mine(options?: { for?: string; signal?: AbortSignal }): Promise<PublicHealthState>;
  /** In place of whatever was there. `waiting` where a second person's yes is needed. */
  answer(input: { for?: string; language: string; values: Record<string, unknown>; consent: boolean; version: number }): Promise<{ state: 'waiting' | 'kept'; version: number }>;
  /** The second yes, by the one who did not answer: to the answers they were shown (`kept.seen`). Refused `changed` when they were given again since: show them again. */
  agree(input: { for?: string; consent: boolean; version: number; seen: string }): Promise<{ state: 'waiting' | 'kept'; version: number }>;
  /** "Still right": kept another year, as they were shown (`kept.seen`). */
  confirm(input: { for?: string; consent: boolean; version: number; seen: string }): Promise<{ state: 'waiting' | 'kept'; version: number }>;
  withdraw(options?: { for?: string }): Promise<{ withdrawn: boolean }>;
}

/** Whether a proof is taken for a row now: until when, of which kinds and how large, and whether one is there. */
export interface PublicProofState {
  open: boolean;
  until: string | null;
  given: boolean;
  kinds: string[];
  maxBytes: number;
}

/**
 * One file for one row of the app's, by the person that row names (a letter
 * for a request that waits for a decision). `table` is the app's short name
 * for the row's table. The file is opened by the business's owner alone, never
 * handed back here, and deleted with the decision. From Adminium 0.4.9.
 */
export interface PublicProofs {
  state(table: string, id: string | number, signal?: AbortSignal): Promise<PublicProofState>;
  /** The file, in place of an earlier one. Refused `PUBLIC_UPLOAD_REFUSED` with `params.reason` (`closed`, `too-big`, `kind`, `found`, `cap`, `quota`, `changed`). */
  give(table: string, id: string | number, file: Blob, signal?: AbortSignal): Promise<PublicProofState>;
  takeBack(table: string, id: string | number): Promise<PublicProofState>;
}

/** What a support desk's customer sees of one request (`client.desk`). `state` is the customer's state, never the staff's. */
export interface PublicDeskRequest {
  code: string | null;
  subject: string;
  state: string;
  topicId: string | null;
  language: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  solvedAt: string | null;
  closedAt: string | null;
  /** The earlier request this one follows on from, when that one is the asker's too. */
  followsUp: string | null;
  /** Until when "Reopen" works, after a solve; null when it doesn't. */
  reopenUntil: string | null;
  /** Whether "This is solved" may be pressed now. */
  canSolve: boolean;
  /** Whether a reply now starts a linked follow-up instead of reopening. */
  replyFollowsUp: boolean;
  /** The app's `products` row the request is about, when its tickets name one. Absent from servers before 0.4.0-rc.4. */
  productId?: string | null;
}

/** One message of a request's public thread, with its files. A file is read through the row it belongs to. */
export interface PublicDeskMessage {
  id: string;
  side: 'customer' | 'agent';
  /** The name the agent signs with; null for the customer's own. */
  author: string | null;
  body: string;
  at: string | null;
  files: { id: string; name: string | null; type: string | null; size: number | null; scanned: string | null }[];
}

/** A help article as search and "Popular" list it. */
export interface PublicDeskArticle {
  id: string;
  title: string;
  summary: string | null;
  slug: string | null;
  language: string | null;
}

/** Why the desk refused a web form, before anything was written. `mail`: this server can't send the guest's confirm mail now. */
export type PublicDeskFormRefusal = 'off' | 'mail' | 'topic' | 'column' | 'language' | 'address' | 'files';

/** A web form's request. A guest gives `name` and `email`; a signed-in customer's own sign-in address is used instead. */
export interface PublicDeskForm {
  subject: string;
  body: string;
  name?: string;
  email?: string;
  topicId?: string;
  /** The app's own ticket columns the form shows, at most eight. */
  columns?: Record<string, string | number | boolean | null>;
  language?: string;
  /** Files sent first with {@link PublicDesk.uploadFile}, by the ids it answered: at most twenty. An id that no longer waits is refused `files`. */
  files?: string[];
  /** A key the page made ({@link newClientKey}); sending the same form again with it is safe. */
  retryKey: string;
}

/**
 * The request a confirm press opened: a short session (30 minutes) on the
 * app's key of purpose `key`, the one whose own link reads a ticket. Hand
 * `session` and `expiresAt` to that key's client with `adoptSession`, then
 * read the request by `code`. The link's own code is never handed out.
 */
export interface PublicDeskOpened {
  code: string;
  key: string;
  session: string;
  expiresAt: number;
}

export type PublicDeskFormOutcome =
  | { ok: true; code: string | null; created: boolean; waitsForConfirm: boolean }
  | { ok: false; reason: PublicDeskFormRefusal };

/**
 * A support desk's customer side: the signed-in customer's (or a ticket's
 * own link's) requests and their public threads, the web form, the guest's
 * confirm link, and the help centre's search. Who asks is the session the
 * client holds, never something passed here.
 */
export interface PublicDesk {
  /** The asker's requests, newest first. Throws `PUBLIC_CLAIM_LEVEL` when nobody is signed in. */
  requests(signal?: AbortSignal): Promise<PublicDeskRequest[]>;
  /** One request with its public thread; null for one that isn't the asker's or doesn't exist (the same answer). */
  request(code: string, signal?: AbortSignal): Promise<{ request: PublicDeskRequest; messages: PublicDeskMessage[] } | null>;
  /** A reply from the customer. `followsUp` names the request it followed on from when it started a new one. */
  reply(code: string, input: { body: string; retryKey: string; files?: string[] }): Promise<{ code: string | null; followsUp: string | null; created: boolean }>;
  /** "This is solved". Throws `PUBLIC_WRITE_REFUSED` (`params.reason: 'state'`) when it can't be now. */
  solve(code: string): Promise<{ state: string }>;
  /** "Reopen", inside the window. */
  reopen(code: string): Promise<{ state: string }>;
  /** The web form. A guest's costs a human check, solved here. */
  send(form: PublicDeskForm): Promise<PublicDeskFormOutcome>;
  /** A guest's confirm mail again, by the form's retry key: always answered the same, mailed only to the address on the request. */
  confirmAgain(retryKey: string): Promise<void>;
  /** A guest's waiting request taken back ("Wrong address?"). */
  withdraw(retryKey: string): Promise<boolean>;
  /** Published public articles holding every word (at most six); a search with none is counted for the owner. */
  search(query: string, options?: { language?: string; signal?: AbortSignal }): Promise<PublicDeskArticle[]>;
  /** The most read articles; empty while views aren't counted or none is read enough. */
  popular(options?: { language?: string; signal?: AbortSignal }): Promise<PublicDeskArticle[]>;
  /** Whether a confirm link still works, spending nothing: what its page shows before the press. */
  peekConfirm(token: string): Promise<boolean>;
  /** The press that confirms the address. False for a link that has ended or was used. */
  confirm(token: string): Promise<boolean>;
  /**
   * The same press, answering the request it opened too: null for a link
   * that has ended or was used; `{ request: null }` when confirmed but nothing
   * opens (merged, closed to the portal, or a server before 0.4.0-rc.4).
   */
  confirmAndOpen(token: string): Promise<{ request: PublicDeskOpened | null } | null>;
  /**
   * One file for the next web form or reply: the body is the file. A guest
   * proves a person sent it first; a signed-in customer or a ticket's link
   * owes nothing. Its type is judged by its bytes, as a mail's file is.
   */
  uploadFile(file: Blob, options?: { name?: string; signal?: AbortSignal }): Promise<UploadedFile>;
  /** A file of a message the request's thread shows, for whoever reads the request. A picture the server wrote again comes `inline`. */
  file(code: string, id: string, signal?: AbortSignal): Promise<PrivateFile>;
  /** A file of a public, published help article, by its files row. */
  helpFile(id: string, signal?: AbortSignal): Promise<PrivateFile>;
  /** A new personal link, asked for with an ended one's code: sent only to the request's own address, always answered the same. */
  renewLink(code: string): Promise<void>;
}

/**
 * Where a person stands on one purpose of the app's texts: `yes`, `no`,
 * `not-asked`, `stopped` (see {@link PublicTextStanding.stopped}), or
 * `no-phone` (their row holds no number a text can reach).
 */
export interface PublicTextPurpose {
  state: 'yes' | 'no' | 'not-asked' | 'stopped' | 'no-phone';
  /** The answer that makes it so: when, from where (`form`, `staff`, `person`, `reply`, `provider`) and its wording's version. */
  answer: { at: number; source: string; how: string | null; by: { id: string; label: string } | null; wordingVersion: string | null } | null;
}

/**
 * A verified person's own standing on the app's texts. `stopped` is set while
 * their number is on the stop list: no yes lifts it. When `liftBy` is
 * `start` (they replied STOP), say they text START to the business's number
 * to lift it; `business`: they ask the business; `never`: it stays.
 */
export interface PublicTextStanding {
  ready: boolean;
  /** Their number as `+49 ••• 789`; null when their row holds none. */
  masked: string | null;
  service: PublicTextPurpose;
  marketing: PublicTextPurpose;
  stopped: { since: number; reason: string; liftBy: 'start' | 'business' | 'never' } | null;
}

/** How a record's newest online payment stands, as `payments.state` answers it. */
export interface PublicPaymentState {
  state: 'none' | 'open' | 'confirming' | 'paid' | 'failed' | 'expired';
  test?: true;
}

/** A payment whose amount the server decided: a gift card pays what is due as far as it goes. Nothing else of the card is ever answered. */
export interface DecidedPayment {
  amount: string;
  due: string;
}

/**
 * What a quote says of one add-on ledger the rows would hand something to
 * (stock, a gift card): whether the save would go through. Refused, only
 * what the save itself would say: `out-of-stock` (with the line, and how many
 * are left where the venue shows it), `not-valid` for a card or a code, or
 * `too-much` for more than one save from outside may hand over.
 */
export interface QuotePosting {
  ledger: string;
  state: 'ok' | 'refused' | 'unavailable';
  reason?: 'out-of-stock' | 'not-valid' | 'too-much';
  path?: (string | number)[];
  line?: number;
  left?: string;
}

/** What a dry run answers: every figure the save would write, and how the places it takes stand. Nothing is kept. */
export interface Quote<T = Row> {
  /** What each add-on ledger would say of the order. Empty when it hands nothing to any. */
  postings: QuotePosting[];
  data: T;
  children: Record<string, TreeReplyRow[]>;
  capacity: { pool: string; state: 'available' | 'full'; at?: string }[];
  /** False when the app runs its own code on a table of the order: the save may come out otherwise. */
  exact: boolean;
  /** A row priced by the night (a stay): each night, its rate, and the names of what was added to it. Empty otherwise. */
  nights: QuoteNight[];
  /** The reductions the order would be saved with. Empty when it asks no price of an offers add-on. */
  applied: AppliedReduction[];
  told: ToldOfCode[];
  /** What a gift card would take, and what would still be to pay; null when the order has none. */
  payment: DecidedPayment | null;
}

/** One night of a row priced by the night, as a quote answers it. */
export interface QuoteNight {
  date: string;
  rate: string;
  /** The night's rate before what was added to it (a weekend's raise): "was" beside a raised night. */
  base: string;
  tags: string[];
}

/** What a dry run of a change answers: the row as the change would leave it. Nothing is kept. */
export interface ChangeQuote<T = Row> {
  /** What each add-on ledger would say of the change. Empty when it hands nothing to any. */
  postings: QuotePosting[];
  data: T;
  /** False when the app runs its own code on the change: the save may come out otherwise. */
  exact: boolean;
  /** A row priced by the night: the nights the change would leave it with. Empty otherwise. */
  nights: QuoteNight[];
  /** The rows below it the change moves (extras that follow a stay's nights), as it would leave them, by the ref each is read through. Empty otherwise. */
  children: Record<string, { data: Row }[]>;
  /** The reductions the row's order would then have. Empty when it asks no price of an offers add-on. */
  applied: AppliedReduction[];
  told: ToldOfCode[];
}

/**
 * A retry key for one order — mint one per cart and keep it until the order
 * is made: a save sent again with it (a reply lost to the network) answers
 * the order already made. 32 random bytes, base64url; never a cart id.
 */
export function newClientKey(): string {
  const bytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(bytes);
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/* ---------------------------------------------------------------- types */

export type PublicSide = 'staff' | 'customer';
/**
 * What a key may do to a ref. `replace`, `delete` and `batch` arrived with
 * PUT, DELETE and `POST …/batch`; an older server never sends
 * them.
 */
export type PublicAction = 'read' | 'create' | 'update' | 'replace' | 'delete' | 'batch';

/**
 * How the LIST route answers for a ref. `wrapped` is the
 * original `{ data, page, cursor }`; `array` is the bare rows with the next
 * cursor in `X-Next-Cursor`; `single` is exactly one row. `list()` hands every
 * one of them back as a {@link ListResult}, so an app never branches on it.
 */
export type PublicResponseShape = 'wrapped' | 'array' | 'single';

export interface PublicRefConfig {
  actions: PublicAction[];
  expose: string[];
  filterable: string[];
  searchable: string[];
  orderable: string[];
  writable: string[];
  limit: number;
  /**
   * What the reader of this list may ask, on an entry whose manifest says so
   * (a catalogue, or a member's list): the operators each filterable column
   * takes, what may be asked through another list's rows, and whether the
   * first page counts. From 0.3.68.
   */
  shopper?: {
    ops: Record<string, PublicFilterAsk[]>;
    via?: { ref: string; ops: Record<string, PublicFilterAsk[]> };
    count?: true;
  };
  /** Absent from a server that predates response shapes: read it as `wrapped`. */
  response?: { shape: PublicResponseShape };
  /** Present on an availability ref: ask `availability` or `bookingTimes`, never `list`. */
  kind?: 'availability';
  /**
   * On an availability ref over a limit, which kind it answers: `slot` (ask
   * `availability` or `slotDays`), `parent` (`parentAvailability`) or `night`
   * (`nightAvailability`). Absent on a booking ref, and from an older server.
   */
  capacity?: 'slot' | 'parent' | 'night';
  /** Rows listed only with the code that unlocks them: pass `code` to `list`, `get` or `parentAvailability`. */
  unlock?: true;
  /** Image columns any visitor may see: `pictureUrl` builds each one's address. */
  pictures?: string[];
  /** Picture columns only signed-in people see (0.4.14): `pictureLinks` gives their addresses. */
  memberPictures?: string[];
  /** File columns of product assets (models, fonts, SVG pieces) any visitor's browser may load: `assetUrls` builds their addresses. */
  assets?: string[];
  /**
   * Answers on every customer surface of the app, a closed one too (its legal
   * pages, "Cancel a contract"). On a closed surface the config names only
   * these refs.
   */
  everySurface?: true;
}

/** The kinds of legal text an install keeps with Adminium. */
/** A picture only signed-in people see, for an `<img src>` (`POST /public/picture-links/...`). */
export interface PublicPictureLink {
  /** The row, as it was asked for. */
  id: string;
  /** Which picture of the row: 0 for a column of one. */
  n: number;
  url: string;
  /** The same, at most 640 pixels a side, for a list. */
  small: string;
  /** When the address ends (epoch ms): ask again for a picture shown later. */
  expiresAt: number;
}

/** A signed link to a film, a recording or captions kept as a file (`POST /public/media/...`). */
export interface PublicFileMediaLink {
  kind: 'file';
  /** The full address a player plays. */
  url: string;
  /** Epoch ms after which it is refused: ask again before. */
  expiresAt: number;
  mime: string;
  sizeBytes: number;
  /** The film's length, when its own index says it. */
  durationMs: number | null;
}

/**
 * A film kept by a streaming video service (Adminium 0.4.8): an HLS address
 * with a token in it, once the service has made the film; its state before.
 */
export interface PublicVideoMediaLink {
  kind: 'provider';
  /** `ready`; `processing` while the service makes it (ask again in a while); `errored` when it could not. */
  state: 'ready' | 'processing' | 'errored';
  /** The service's name, `adminium-video` for Adminium Video. */
  provider: string;
  /** The HLS master playlist a player plays; null unless ready. */
  url: string | null;
  /** The film's picture; null unless ready. */
  thumbnailUrl: string | null;
  /** Small pictures for the time bar (WebVTT; a `<track kind="metadata" label="thumbnails">`); null unless ready. */
  storyboardUrl: string | null;
  /** Epoch ms after which the address is refused: ask again before, and set the new one at the second reached. Null unless ready. */
  expiresAt: number | null;
  durationMs: number | null;
}

/** What a player is handed for a media column: a file's link, or a film on a video service. */
export type PublicMediaLink = PublicFileMediaLink | PublicVideoMediaLink;

/** Where a person stopped in one media column of one row. */
export interface PublicMediaPosition {
  ref: string;
  rowId: string;
  column: string;
  seconds: number;
  durationSeconds?: number | null;
}

export type PublicLegalKind = 'legal_notice' | 'privacy' | 'terms' | 'withdrawal_info' | 'accessibility';

/**
 * Where this key's install keeps its legal texts (`config().legal`): whose
 * they are (`scope`, the install), the newest version's number (null while
 * nothing is published), and, by ref, the column a create sends the number
 * it showed in. Send a number only to a ref named in `legalVersion`: one
 * customer build serves every install of the app, and an install on an
 * older version of the app takes none.
 */
export interface PublicLegalConfig {
  scope: string;
  version: number | null;
  legalVersion?: Record<string, string>;
}

/** The business the customers deal with, as the install's legal texts name it. Every field is optional. */
export interface PublicLegalIdentity {
  name?: string;
  address?: string;
  email?: string;
  phone?: string;
  representative?: string;
  vatId?: string;
  register?: string;
  profession?: { title?: string; chamber?: string; state?: string; rulesUrl?: string };
}

/**
 * The install's legal texts as its customers read them (`legal()`): one
 * published version, its texts by kind (`source`: written for this install,
 * or the server's own), and the business. `version` null and no texts while
 * nothing is published.
 */
export interface PublicLegalTexts {
  version: number | null;
  /** When the version was published (ISO); null with no version. */
  publishedAt: string | null;
  /**
   * Each kind's text, whose it is, and the language it is written in (a BCP 47
   * tag such as `de-DE`): mark the text up as that language (`lang`), and say
   * so when it is not the reader's. Absent from servers before 0.4.0-rc.4.
   */
  texts: Partial<Record<PublicLegalKind, { body: string; source: 'own' | 'server'; language?: string }>>;
  identity: PublicLegalIdentity | null;
}

export interface PublicConfig {
  version: 1;
  side: PublicSide;
  /** IANA zone. Build every day and time from this, never from the browser. */
  timezone: string;
  /**
   * The server's clock when the config was answered (ISO). The config is
   * fetched once, so read the time now with `now()`, which keeps the
   * difference. Absent from servers up to 0.3.4.
   */
  now?: string;
  /**
   * ISO-4217, or null when this scope serves no money.
   *
   * A `money` column arrives as a bare decimal string (`"45.00"`) with no
   * currency attached, so formatting one without this is a guess.
   */
  currency: string | null;
  /** Where this key's pictures are asked for (`pictureUrl` builds each one's address); absent when it shows none. */
  pictures?: string;
  /** Where this key's product assets are asked for (`assetUrls` builds their addresses); absent when it serves none. Needs Adminium 0.3.43. */
  assets?: string;
  /** Where this app's customer side is counted (`app:<key>`): what `pageSeen` names. Absent off a customer surface, and from servers before 0.3.98. */
  door?: string;
  /**
   * The ids of the app's modules that are on, on this key's install: a build picks its menus by them. Absent for a key
   * of no app, an app with no modules, and from servers before 0.4.0-rc.17 (treat absent as "not known").
   */
  modules?: string[];
  /**
   * Present on the owner's preview of a surface that is not open to customers yet (or of a look not live yet), never on
   * a customer's read: draw the owner's empty states there ("Preview: not live"). From 0.4.0-rc.17.
   */
  preview?: true;
  /** On the owner's preview only: where Studio keeps this install's legal texts ("Open Studio › Legal texts"). From 0.4.0-rc.17. */
  console?: { legal: string };
  claim: {
    /**
     * `email-link`: the person asks for a link by address (`requestLink`), and
     * nothing else signs them in. `token`: a shared link opens one row
     * (`openShared`). `lookup` finds a person by their details (`claim`).
     */
    strategy: 'lookup' | 'email-code' | 'external' | 'email-link' | 'token';
    ref: string;
    match: string[];
    /**
     * `email-code`: a found session can be raised to `verified` by a code
     * emailed to the person. `email-link`: sessions come only from a link.
     */
    verify?: 'email-code' | 'email-link';
    /**
     * What a person may answer as they delete their details: `forgetMe({ choice })` takes one of these names, and is
     * refused without one (`PUBLIC_FORGET_CHOICE`). Offer every one of them, in words of your own, with none picked
     * for them. Absent where the app asks nothing, and from servers before 0.4.14.
     */
    forgetChoices?: string[];
  } | null;
  /**
   * Whether this key may ask for a document to be drawn.
   *
   * A capability, so a page can decide whether to OFFER "email me a copy"
   * rather than discovering the refusal by being refused. Optional on the type
   * because no server up to and including 0.3.0-rc.2 sends it — the reply
   * schema did not declare it, so the serializer stripped it even on servers
   * that computed it — and an app compiled against this client must keep
   * working against one. Treat absent as "not offered".
   */
  documents?: { create: boolean };
  /** Where this key's install keeps its legal texts; absent for an app that keeps none with Adminium, and from servers before 0.3.86. */
  legal?: PublicLegalConfig;
  refs: Record<string, PublicRefConfig>;
}

export type Row = Record<string, unknown>;

export interface ListResult<T = Row> {
  data: T[];
  page?: { limit: number; offset: number; total: number | null };
  cursor?: { next: string | null };
  /** On the first page of a list that counts (`count` on its entry): how many rows match, for this reader. */
  count?: ListCount;
}

/** How many rows a list holds for its reader: counted to a thousand, then `atLeast` is true ("1,000+"). */
export interface ListCount {
  rows: number;
  atLeast: boolean;
}

/** The filter grammar, narrowed to what the public surface accepts. */
export type FilterOp =
  | 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte'
  | 'in' | 'like' | 'ilike' | 'is_null' | 'not_null' | 'between';

/** The operators such a list may name for a column. */
export type PublicFilterAsk = 'eq' | 'in' | 'gte' | 'lte' | 'gt' | 'lt';

export type PublicFilter =
  | { column: string; op: FilterOp; value?: unknown }
  | { and: PublicFilter[] }
  | { or: PublicFilter[] };

/** What a filter through another list may ask: conditions ANDed, never `or`, never a pattern. */
export type PublicViaFilter =
  | { column: string; op: PublicFilterAsk; value: unknown }
  | { and: PublicViaFilter[] };

export interface ListOptions {
  where?: PublicFilter;
  /**
   * Conditions on the rows of the list this entry's `via` names (a product's
   * variants), on the columns and operators it declares. Every condition must
   * hold on ONE of those rows: "Slate and M" finds a product only when one
   * variant is both. A list that declares no `via` refuses it.
   */
  via?: PublicViaFilter;
  q?: string;
  order?: string;
  limit?: number;
  offset?: number;
  cursor?: string;
  signal?: AbortSignal;
  /**
   * A code the guest typed, for a ref shown only with one (`unlock` in its
   * config): sent in a header, never the URL. A code that unlocks nothing
   * lists nothing, and counts as one of the visitor's few guesses a minute.
   */
  code?: string;
}

export interface PublicClientOptions {
  baseUrl: string;
  publishableKey: string;
  /** Injectable for tests; `globalThis.fetch` otherwise. */
  fetch?: typeof fetch;
  /**
   * The human check on `create` and `claim`.
   *
   * Absent, the client answers the server: it sends without a proof and, when
   * refused for want of one, solves a challenge and sends again. `true` solves
   * one before every create and claim — a page that knows its refs ask saves
   * the refused round trip. `false` never solves one, and the refusal reaches
   * the page as `PUBLIC_PROOF_REQUIRED`. The object form names what is known
   * to ask, and answers the server for the rest.
   */
  humanCheck?: boolean | { refs?: readonly string[]; claim?: boolean };
  /**
   * The signed-in staff member's CSRF token, for a key bound to staff (a
   * kiosk). Sent on every write, never on a read.
   *
   * A kiosk page reads both halves from its staff `surface-config.json`: the
   * token from `csrfToken`, and the key from `publicKeys[purpose]` as
   * `publishableKey`. A getter is read on each request, so a token that
   * changes with a new sign-in is picked up without a new client.
   *
   * The key's other condition is the staff cookie, which a same-origin fetch
   * sends by default: this client never sets `credentials`, and must not.
   */
  csrfToken?: string | (() => string | null | undefined);
  /**
   * Called when the server says the session held was ended — signed out on
   * another device (`elsewhere`), or the person's details deleted
   * (`forgotten`). The client has already dropped it; the page says so.
   */
  onSessionEnded?: (reason: SessionEnded) => void;
  /**
   * Called when the server refuses a request for the customer surface's own
   * reason (`SURFACE_SIGN_IN_REQUIRED`, `SURFACE_NOT_MEMBER`,
   * `SURFACE_CLOSED`), with the gate it draws, before the error is thrown:
   * the page moves its gate once, wherever the request came from. Hand it a
   * gate's `refused` (`@adminiumjs/public-client/gate`). From 0.3.91.
   */
  onSurfaceRefused?: (gate: Gate) => void;
  /**
   * A session this page kept from before a reload (what `session()` handed
   * it), held from the start as if it had just been opened. One already past
   * its `expiresAt` is not held. `signOut()` ends it on the server too.
   */
  session?: HeldSession;
  /**
   * Called whenever the session held changes — opened, adopted, raised,
   * ended or dropped (then with null) — so a page can keep it across a
   * reload (in `sessionStorage`, say) and hand it back as `session`.
   */
  onSessionChange?: (session: HeldSession | null) => void;
  /**
   * Where the token of "keep me signed in on this device" is kept (LA13,
   * from 0.4.0-rc.17): read fresh before every renewal and written the moment
   * a new one comes back, since each is used once. Default: this page's
   * `localStorage` (one per publishable key), or memory where there is none.
   * The session itself stays in memory (and in `onSessionChange`).
   */
  deviceStore?: DeviceStore;
  /**
   * This page runs in a frame on the owner's website (`./frame`): a payment
   * started here opens in a tab beside the frame, and that tab ends with "you
   * can close this tab" instead of a way back.
   */
  framed?: boolean;
}

/** Where a remembered device's token is kept (LA13). */
export interface DeviceStore {
  get(): string | null;
  set(token: string | null): void;
}

/**
 * How a person enrols through an entry's enrol door: free, by a credit (of a named membership, else the first with one
 * left), or by a membership whose plan opens the course (a named one, else the first that does).
 */
export interface EnrolInput {
  way: 'free' | 'credit' | 'membership';
  /** The member row's key of the membership to spend a credit of, or to enrol by. */
  membership?: string | undefined;
}

/** What the enrol door answers: the enrolment as the entry shows it, the way, and whether this ask made it. */
export interface EnrolResult {
  enrolment: Row;
  way: 'free' | 'credit' | 'membership';
  created: boolean;
}

/** What pays for a place in a class. */
export type BookWay = 'membership' | 'pack' | 'single' | 'free';

/** Why a place cannot be booked, or was not: about the class, the person, what they hold, or the places. */
export type BookRefusal =
  | 'closed' | 'started'
  | 'person' | 'booked' | 'rules' | 'blocked' | 'owes' | 'age' | 'age-unknown' | 'overlap' | 'opens'
  | 'nothing' | 'no-membership' | 'starts' | 'ends' | 'cover' | 'week' | 'month'
  | 'no-pack' | 'pack-cover' | 'pack-from' | 'pack-ends' | 'used-up' | 'pack'
  | 'not-sold' | 'minor' | 'pays-off' | 'held' | 'not-free' | 'ask' | 'total'
  | 'full' | 'spot-needed' | 'spot' | 'spot-taken'
  | 'late' | 'key' | 'not-booked' | 'paying' | 'override'
  | 'list-off' | 'list-over' | 'list-most' | 'not-full' | 'not-waiting';

/** What a cancel now would cost: a class of a pack or of the week, the price; a mark; and a flat fee, as text. */
export interface BookLoss {
  kind: 'credit' | 'count' | 'price' | null;
  mark: boolean;
  fee: string | null;
}

/** A place booked, as the person sees it. */
export interface BookedPlace {
  id: string;
  /** The app's own word for its state. */
  state: string;
  way: BookWay | null;
  /** The name of the membership's plan or the pack that pays. */
  name: string | null;
  spot: string | null;
  freeUntil: string;
  /** A cancel now is late, and costs `loses`. */
  late: boolean;
  loses: BookLoss;
}

/** One thing a person could pay with: the best first; one that does not pay says why. */
export interface BookChoice {
  way: BookWay;
  id: string | null;
  name?: string;
  canBook: boolean;
  reason?: BookRefusal;
  params?: Record<string, unknown>;
  /** A pack: how many are left, of how many, and its last day. */
  left?: number;
  of?: number | null;
  until?: string | null;
  /** A membership: classes used this week or month, of how many (null: no limit), and the day it is counted anew. */
  used?: { per: 'week' | 'month'; count: number; of: number | null; resets: string | null };
  price?: string | null;
  /** The first name of who bought it for them. */
  from?: string;
}

/** Where somebody stands on a class's waiting list. */
export interface BookWait {
  state: 'waiting' | 'offered';
  /** 1: the next in line. */
  position: number;
  since: string | null;
  /** The place is theirs until then: `place` takes it, `leave` gives it up. */
  offer: { until: string; at: string | null; spot: string | null } | null;
  /** They let an offer go by, or it went to somebody else since. It is not made again. */
  ended: 'late' | 'taken' | null;
  /** Why they were passed over once, as a {@link BookRefusal}; `offer`: they let one go by. They go on waiting. */
  passed: string | null;
}

/** A class's waiting list, for one person. */
export interface BookLine {
  on: boolean;
  waiting: number;
  /** The last moment a place that frees books the next in line by itself; null: it no longer does. */
  until: string | null;
  me: BookWait | null;
  /** What they would be booked by; null: nothing they hold pays, and a place would be offered to buy. */
  uses: { way: string; name: string | null } | null;
}

/** A class for one person, before they book it. */
export interface BookSheet {
  session: string;
  state: 'open' | 'soon' | 'full' | 'started' | 'closed';
  opensAt: string | null;
  refusal: { reason: BookRefusal; params: Record<string, unknown> } | null;
  booking: BookedPlace | null;
  /** A late cancel that can be taken back, for nothing more. */
  back: { way: BookWay | null } | null;
  ways: BookChoice[];
  rules: { signed: boolean };
  /** By the spots' keys; null: no spot is picked. */
  spots: { taken: string[]; out: { id: string; until: string | null }[] } | null;
  cancel: { freeUntil: string; fee: string | null };
  /** Null: the class has no waiting list. */
  list: BookLine | null;
  /** Whether an intro offer is for them; null: none is sold. */
  newcomer: boolean | null;
  /** Whether they may buy for themself; `ask-born`: once their date of birth is known. */
  buys: 'yes' | 'no' | 'ask-born';
}

export interface BookInput {
  /** Absent: the best of what they hold, never a price. */
  way?: BookWay | undefined;
  /** The membership or pack, by the sheet's `id`. */
  id?: string | undefined;
  spot?: string | undefined;
  /** One key an ask ({@link newClientKey}): sent again, it answers the first. */
  key: string;
  /** The price shown: another one books nothing (`total`). */
  total?: string | undefined;
}

/** For whom: a child the signed-in guardian follows, by their key. */
export interface BookFor {
  for?: string | number | undefined;
}

/** The booking door: `ref` is the entry that reads the person's bookings, `session` the class's key. */
export interface BookDoor {
  sheet(ref: string, session: string | number, opts?: BookFor): Promise<BookSheet>;
  place(ref: string, session: string | number, input: BookInput, opts?: BookFor): Promise<{ booking: Row; created: boolean; used: { way: BookWay | null; name: string | null }; payUrl?: string }>;
  /** `accept: 'free'` cancels only while it costs nothing: past that it is refused as `late`, with what it would cost. */
  cancel(ref: string, session: string | number, input: { accept: 'free' | 'late'; reasonToShow?: true | undefined }, opts?: BookFor): Promise<{ booking: Row; late: boolean; gaveBack: { kind: 'credit' | 'count' | 'price'; by: 'adminium' | 'studio' } | null; loses: BookLoss }>;
  mine(ref: string, opts?: BookFor): Promise<(BookedPlace & { session: string; startsAt: string })[]>;
  /** Waits for a full class; `joined: false`: they did already. */
  wait(ref: string, session: string | number, opts?: BookFor): Promise<{ joined: boolean; list: BookLine | null }>;
  leave(ref: string, session: string | number, opts?: BookFor): Promise<{ joined: boolean; list: BookLine | null }>;
  /** Whether they may buy for themself, and whether an intro offer is for them (null: none is sold). */
  me(ref: string, opts?: BookFor): Promise<{ newcomer: boolean | null; buys: 'yes' | 'no' | 'ask-born' }>;
  /** What they wait for. */
  waiting(ref: string, opts?: BookFor): Promise<(BookWait & Pick<BookLine, 'until' | 'uses'> & { session: string; startsAt: string })[]>;
}

/** A device its person is kept signed in on, as `devices()` lists them. */
export interface KeptDevice {
  id: string;
  /** "Firefox on Windows", or null. */
  label: string | null;
  signedInAt: number;
  lastUsedAt: number;
  expiresAt: number;
  /** The device this page runs on. */
  current: boolean;
}

/** How far a claim session reaches: `lookup` found the person, `verified` proved their mailbox. */
export type ClaimLevel = 'lookup' | 'verified';

/** The claim session a client holds, without its token. */
export interface PublicSession {
  level: ClaimLevel;
  /** Epoch ms. */
  expiresAt: number;
}

/** The claim session a client holds, with the token that carries it: what a page keeps across a reload. */
export interface HeldSession extends PublicSession {
  token: string;
}

/** A day of a strip of days, as a booking availability ref answers it. */
export interface DayAvailability {
  /** `YYYY-MM-DD` on the tenant's calendar. */
  date: string;
  /** How many of the day's times are free. */
  open: number;
  state: 'open' | 'full' | 'closed';
  /** The last day the booking window reaches (itself closed, if it ends on a weekend): a "later" control stops here. */
  lastBookable?: true;
}

/** What a booking availability read asks, whichever form. */
export interface BookingQuery {
  /** The kind of visit — its key, as the table knows it. */
  kind: string;
  /** One person's key, or `any` (the default). */
  resource?: string;
  /**
   * The id of a row this session reaches — the visit being moved — so its
   * own time is not counted against it. Ignored for a row the session cannot
   * read, so it tells a stranger nothing.
   */
  exclude?: string;
}

/**
 * What `requestCode` asks for. `verify` goes to the address the person
 * already has; `email-change` goes to the NEW address, and needs a verified
 * session that confirmed a code in the last few minutes.
 */
export type CodeRequest = { purpose: 'verify' } | { purpose: 'email-change'; email: string };

/** A code is on its way. */
export interface CodeSent {
  /** The address, masked (`l•••@e•••.com`): show it so the person knows where to look. */
  sentTo: string;
  /** Seconds before another code may be asked for. */
  resendAfter: number;
  /** Epoch ms after which this code no longer works. */
  expiresAt: number;
}

/**
 * The answer to a typed-back code.
 *
 * A wrong code is an ordinary outcome, like a claim that does not match, so it
 * is a result rather than an exception. `ended` is true after an address
 * change: every session of that person ends, this one too, and the client has
 * already dropped it — the page asks them to find themselves again.
 */
export type VerifyCodeResult =
  | { ok: true; level: ClaimLevel; expiresAt: number; ended: boolean; email?: string }
  | { ok: false; triesLeft: number };

/** A created row, and where it stands when the endpoint ranks ("you are 3rd on the list"). */
export interface Created<T = Row> {
  data: T;
  /** Null when the endpoint does not rank. */
  rank: number | null;
  /** The new row's own link, when the entry answers one. */
  link: CreatedLink | null;
}

/** Why a session was ended before it lapsed: signed out from another device, or the person's details deleted. */
export type SessionEnded = 'elsewhere' | 'forgotten' | 'ended' | 'reused';

/** One drawn document, as a claimed visitor may see it. */
export interface PublicDocument {
  id: string;
  kind: string;
  number: string | null;
  status: string;
  /**
   * `pending-review` on an intent the visitor asked for: nothing is emailed
   * unattended, so a page should say "we will send this shortly" rather than
   * "sent".
   */
  delivery: string | null;
  format: string;
  locale: string;
  createdAt: number;
  hasContent: boolean;
  /** Its data can be downloaded as XML too (`contentUrl(id, 'xml')`): an e-invoice, for a program to read. Absent from a server that keeps none. */
  hasXml?: boolean;
  /**
   * The one original of its row — an issued invoice's, say: the same file for
   * ever, however the row changes. Null for any other document; absent from a
   * server that makes none yet.
   */
  original?: { format: string; profile: string | null; madeAt: number } | null;
  /** Drawn beside an original, as the row stood then (`render({ copy: true })`). */
  copy?: boolean;
}

/** Which documents to list, newest first: one row's, one kind, a page at a time. */
export interface DocumentListOptions {
  /** With `id`: only the documents of that row of that ref. */
  ref?: string;
  id?: string | number;
  kind?: string;
  /** 1–100; the server's 50 when absent. */
  limit?: number;
  /** The `next` of the page before. */
  cursor?: string;
  signal?: AbortSignal;
}

/** A page of documents, and the cursor to the next — null on the last. */
export interface DocumentPage {
  data: PublicDocument[];
  next: string | null;
}

/**
 * A document drawn from a row the claim reaches, named by the KIND the key's
 * entry declares (an app's key). A statement names its period in one of three
 * words — never dates, which the server works out.
 */
export interface RenderForRow {
  kind: string;
  ref: string;
  id: string | number;
  period?: 'all' | 'year' | '12m';
  locale?: string;
  /** The document as the row stands today, where the row has an original: drawn beside it, as a copy. */
  copy?: boolean;
}

export interface PublicDocuments {
  /**
   * The documents this claim reaches. With no argument (or a signal), the
   * first page as an array — as before; with options, a {@link DocumentPage}
   * whose `next` asks for the following one. Empty without a claim, never an
   * error.
   */
  list: {
    (signal?: AbortSignal): Promise<PublicDocument[]>;
    (options: DocumentListOptions): Promise<DocumentPage>;
  };
  get: (id: string, signal?: AbortSignal) => Promise<PublicDocument>;
  /**
   * Ask for one to be drawn — from a row this claim reaches, or from values.
   *
   * The VALUES form never sets the letterhead, the clock, the currency or the
   * number: the server stamps all four, which is what stops the door being a
   * way to put a stranger's text under the operator's name.
   */
  render: (
    input:
      | { profileId: string; ref: string; id: string | number; locale?: string; copy?: boolean }
      | RenderForRow
      | {
          kind: string;
          locale?: string;
          fields: Record<string, unknown>;
          collections: Record<string, Record<string, unknown>[]>;
        },
  ) => Promise<PublicDocument & { reused: boolean }>;
  /**
   * Send a copy to the address this session was claimed with.
   *
   * Takes NO address, and that is the point: the visitor decides whether, never
   * where. An address in the request would make this a way to send somebody
   * else's document anywhere.
   */
  email: (id: string) => Promise<PublicDocument>;
  /** The same-origin bytes URL — an `<a download>`, never an `<iframe>`. With `'xml'`: the data of an e-invoice, where the document says `hasXml`. */
  contentUrl: (id: string, format?: 'xml') => string;
}

/* --------------------------------------------------------------- client */

const SESSION_HEADER = 'x-adminium-public-session';
/** The reply header that says the session sent was ended, and why. */
const SESSION_ENDED_HEADER = 'x-adminium-session-ended';
/** The header a typed code travels in: a URL is kept by every log and proxy on its way. */
const CODE_HEADER = 'x-adminium-code';
const PROOF_HEADER = 'x-adminium-proof';

/** The desk's web form and its renew, as the proof memory names them (never a ref: a ref can't hold a colon). */
const DESK_FORM = 'desk:form';
const DESK_RENEW = 'desk:renew';
const DESK_FORM_REFUSALS = ['off', 'mail', 'topic', 'column', 'language', 'address', 'files'] as const;

/** The staff member's token on a kiosk's writes — the dashboard's own CSRF header. */
const CSRF_HEADER = 'x-adminium-csrf';
const SAFE_METHODS: ReadonlySet<string> = new Set(['GET', 'HEAD', 'OPTIONS']);
/** Where a claim that asked for a proof is remembered — a symbol, so no ref name can be it. */
const CLAIM = Symbol('claim');
/** Where an upload that asked for a proof is remembered, beside the refs and the claim. */
const UPLOAD = Symbol('upload');

/** One time of a day, as an availability ref answers it. */
export interface SlotAvailability {
  /** `HH:mm` on the tenant's clock; {@link fromTenantLocal} turns it into the instant to book. */
  time: string;
  /** `paused`: the venue paused the slot (a busy kitchen). A released slot limit never says it. */
  state: 'free' | 'full' | 'paused';
}

/** One row a parent limit is held on (a ticket type, a dish), as its availability ref answers it. */
export interface ParentAvailability {
  id: string;
  /** `soon` before its sales open, `ended` after they close, `soldout` when fewer are left than asked. */
  state: 'on' | 'soon' | 'ended' | 'soldout';
  /** How many are left — only when few are, and the ref says so. */
  left?: number;
}

/** What a parent limit's availability asks. */
export interface ParentQuery {
  /**
   * The value of the ref's `under` column the rows share (an event's id) — or
   * several, to read a page of events' rows in one request (a server from
   * 0.3.9; an older one answers an empty list for more than one).
   */
  under?: string | readonly string[];
  /** `YYYY-MM-DD`: the venue day asked (a dish's portions); today when absent. */
  date?: string;
  /** How many the page wants; answered sold out when fewer are left. */
  qty?: number;
  /** A row of this session's own (its held order), left out of the count. */
  exclude?: string;
  /** A code the guest typed: the rows it unlocks are counted too (sent in a header, never the URL). */
  code?: string;
}

/** One pool of a night limit (a room type), over the nights asked. */
export interface NightPoolAvailability {
  pool: string;
  /** `closed`: the dates are not a stay the venue sells; `full`: a night has no room left. */
  state: 'open' | 'full' | 'closed';
  left?: number;
  /** The first arrival after `from`, of the same length, when this pool is open (asked with `earliest`). */
  earliest?: string | null;
}

/** What a night limit's availability asks. */
export interface NightQuery {
  from: string;
  to: string;
  /** Leaves out the pools that sleep fewer. */
  guests?: number;
  /** Search this many days after `from` for the first arrival of the same length with room. */
  earliest?: number;
  exclude?: string;
}

export interface NightAvailability {
  pools: NightPoolAvailability[];
  /** With `earliest`: the first arrival of the same length where any fitting pool is open, or null. */
  earliest: string | null;
}

/** Which line of a create was sold out: `column`, and — on a create with child rows — its child, index and path. */
export interface PublicSoldOut {
  child?: string;
  index?: number;
  path?: (string | number)[];
  column?: string;
}

/** A sign-in link's email is on its way — to the address typed, if it is anyone's. */
export interface LinkRequested {
  /** The address as typed, masked (`l•••@e•••.com`). The same answer for any address. */
  sentTo: string;
}

/**
 * A sign-in link opened: the session the client now holds is a session on
 * `surface` (the customer surface the link was asked on; `main` is surface
 * one). `home` is that surface's address when the server names one the page
 * is not on; null otherwise.
 */
export interface LinkOpened {
  surface: string;
  home: string | null;
}

/** The session a page holds, as the server knows it: `signedInAs()`. */
export interface SignedInAs {
  level: ClaimLevel;
  /** The customer surface it was opened on; `main` is surface one. */
  surface: string;
  /** The address the session proved; null where it proved none. */
  email: string | null;
}

/** Where a sign-in link for another customer surface opens: `PublicApiError.elsewhere`. */
export interface LinkElsewhere {
  surface: string;
  home: string;
}

/**
 * What a sign-in link's page reads from `location.hash`: the token, and where
 * to go once signed in — a path under the app, never a URL.
 */
export interface LinkFragment {
  token: string;
  to: string | null;
}

/** A file of a row this session reaches, as downloaded. */
export interface PrivateFile {
  blob: Blob;
  filename: string | null;
  /** An image or a PDF the page may draw; anything else is a download. */
  inline: boolean;
}

/** A file `upload` sent, as the server took it. */
export interface UploadedFile {
  /** What the guest's next write names in the column (kept for a day). */
  id: string;
  /** The name kept: cleaned of paths and control characters. */
  name: string;
  size: number;
  /** What the file's bytes were found to be: `jpg`, `png`, `pdf`, `text`, `tiff` or `svg` (kept cleaned). */
  kind: string;
}

/** What "delete my details" could not reach: a count and a yes/no, never a code or a value. */
export interface ForgetMeResult {
  /** Packs, gift cards or store credit of this person's that still hold a balance, and so keep their name and address. */
  keptBalances: number;
  /** True where Offers is installed: a gift card someone else bought this person is not linked to their account. */
  giftsNotLinked: boolean;
}

/** What a visitor is asked about, grouped as the visit banner asks: measuring, being remembered, linking to an account. */
export type VisitGroup = 'measure' | 'remember' | 'link';

/** A visitor's answer for each group they answered. */
export type VisitAnswers = Partial<Record<VisitGroup, 'yes' | 'no'>>;

/**
 * The visit banner's words, in the language asked for: the server's (the same
 * ones its own pages use), never the app's. `{list}` in `withYes` and `{date}`
 * in `yesSince` are filled in by whoever draws them.
 */
export interface VisitBannerWords {
  title: string;
  text: string;
  acceptAll: string;
  rejectAll: string;
  choose: string;
  save: string;
  groups: Record<VisitGroup, { name: string; text: string; doing: string }>;
  footerLink: string;
  optOut: string;
  deleteHistory: string;
  lead: string;
  withYes: string;
  sheetTitle: string;
  sheetText: string;
  sheetFoot: string;
  close: string;
  panelText: string;
  yes: string;
  yesSince: string;
  no: string;
  panelHelp: string;
  change: string;
  noticeLine: string;
  how: string;
  sayNo: string;
  saved: string;
  optedOut: string;
  deleted: string;
  failed: string;
  privacyNotice: string;
}

/** What this browser said, and what it is asked, on this app's customer side. */
export interface VisitChoiceHere {
  state: 'ok';
  /** Where the app's customer side is counted (`app:<key>`). */
  door: string;
  /** Groups that ask this visitor first and that they have not answered: what a banner asks. */
  ask: VisitGroup[];
  /** Groups that ask or tell at all here, for this visitor's region: the Choose sheet's rows. */
  groups: VisitGroup[];
  said: VisitAnswers;
  /** "Don't measure my visits" is on. */
  optOut: boolean;
  /** Global Privacy Control or Do Not Track was sent and is honoured. */
  gpc: boolean;
  /** A measure beyond plain page views is on here: "Visit counting" belongs in the footer. */
  footer: boolean;
  /** A measure here only tells the visitor and lets them say no. */
  notice: boolean;
  /** What each measure does for this visitor now: `count`, `ask` or `skip`. */
  decisions: Partial<Record<string, string>>;
  /** This browser holds an answer. */
  held: boolean;
  /** When each "yes" was given (epoch ms). */
  since: Partial<Record<VisitGroup, number>>;
  /** The server holds its banner words back until they have had a legal read: nothing is drawn meanwhile. */
  awaitingLegalRead: boolean;
  /** The banner's words, when a language was asked for and the server gives them. */
  words?: VisitBannerWords;
  /** The business's privacy notice (an https page), sent with the words. */
  privacyNotice?: string | null;
}

/**
 * Visits are not counted here, so there is nothing to ask: outside a browser
 * (`no-browser`), off a customer surface or on a server before 0.3.98, whose
 * config names no door (`no-door`), or a server that does not serve the
 * choice (`not-served`).
 */
export interface VisitChoiceNotCounted {
  state: 'not-counted';
  reason: 'no-browser' | 'no-door' | 'not-served';
}

/** The read or the answer did not go through (offline, refused, too many): nothing changed. */
export interface VisitChoiceFailed {
  state: 'failed';
}

export type VisitChoice = VisitChoiceHere | VisitChoiceNotCounted | VisitChoiceFailed;

export interface PublicClient {
  /** The scope, fetched once and cached. */
  config: () => Promise<PublicConfig>;
  /**
   * Says this page now shows one of its screens, by the name the app's
   * manifest gives it (a key of its customer side's `routes`), for the
   * owner's "App screens". Does nothing — sends nothing — unless the page's
   * own `GET /x/choice` says app screens are counted here and this browser
   * said yes to measuring; never waits, never throws. Asked again at most
   * once a minute. From Adminium 0.3.98.
   */
  pageSeen: (name: string) => void;
  /**
   * "Delete my history": forgets this browser's remembered visits and its
   * visitor cookie (`DELETE /x/consent/visit`), for a visitor known only by
   * that cookie. Answers whether the server took it. From Adminium 0.3.98.
   */
  deleteMyHistory: () => Promise<boolean>;
  /**
   * What this browser said and is asked on this app's customer side
   * (`GET /x/choice` on the page's own host, with its cookies): the groups
   * asked, the answers held, and, with `language`, the banner's words in that
   * language and the privacy notice. `not-counted` where visits are not
   * counted (no browser, no door in the config, a server before 0.3.98);
   * `failed` when the read did not go through. Never throws. From Adminium
   * 0.3.98.
   */
  visitChoice: (options?: { language?: string }) => Promise<VisitChoice>;
  /**
   * The visit banner's answers (`POST /x/choice`): each group given, yes or
   * no; the others are kept as they were. Answers what is asked now, as
   * {@link PublicClient.visitChoice} would (`held` true, `since` moved, the
   * words of the last read kept). `pageSeen` asks the choice again after it,
   * so a yes to measuring counts the next screen. Never throws.
   */
  answerVisitChoice: (groups: VisitAnswers) => Promise<VisitChoice>;
  /**
   * "Don't measure my visits" (`POST /x/choice` with `optOut`): on by
   * default, `false` takes it back. Answers as
   * {@link PublicClient.answerVisitChoice} does.
   */
  dontMeasureMyVisits: (optOut?: boolean) => Promise<VisitChoice>;
  /**
   * The install's legal texts: the newest published version, or, with
   * `version`, that one (`PUBLIC_REF_NOT_FOUND` when the install never
   * published it). Open on every customer surface, a closed one too. Never
   * cached: a publish shows on the next read. Needs Adminium 0.3.86.
   */
  legal: (options?: { version?: number; signal?: AbortSignal }) => Promise<PublicLegalTexts>;
  list: <T = Row>(ref: string, options?: ListOptions) => Promise<ListResult<T>>;
  get: <T = Row>(ref: string, id: string, signal?: AbortSignal, options?: { code?: string }) => Promise<T>;
  /**
   * One record with the reductions its order took, as its save said them. `applied` is null where nothing is told of
   * them (a record no price rule reads, a rule that is off, an entry that does not show what the order was reduced by)
   * — which is not the same as an order that took none (`[]`).
   */
  getPriced: <T = Row>(ref: string, id: string, signal?: AbortSignal, options?: { code?: string }) => Promise<{ data: T; applied: AppliedReduction[] | null }>;
  create: <T = Row>(ref: string, values: Row) => Promise<T>;
  /**
   * `create`, with where the new row stands. Its own verb so that `create`
   * keeps answering the bare row every app already reads.
   */
  createWithRank: <T = Row>(ref: string, values: Row) => Promise<Created<T>>;
  /**
   * Change a row. With `expect`, the change is saved only at that price: a
   * different one is refused (`PUBLIC_PRICE_CHANGED`) and nothing changes.
   */
  update: <T = Row>(ref: string, id: string, values: Row, options?: { expect?: { total: string } }) => Promise<T>;
  /**
   * A create with the rows below it — an order, its lines, each line's
   * options — as one write: every row or none. With `expect`, only at that
   * total. Proves a person is there when the entry asks, as `create` does.
   */
  createTree: <T = Row>(ref: string, write: { values: Row; children?: TreeRows; expect?: { total: string }; replaces?: string }) => Promise<TreeCreated<T>>;
  /** The same create tried without writing: every figure it would come to. Costs a read; no human check. */
  quote: <T = Row>(ref: string, write: { values: Row; children?: TreeRows }) => Promise<Quote<T>>;
  /** A change to a row tried without writing: the row as the change would leave it. */
  quoteChange: <T = Row>(ref: string, id: string, values: Row) => Promise<ChangeQuote<T>>;
  /**
   * Replace the row's writable columns — every one of them must be present (a
   * nullable one may be `null`). PUT, where `update` is PATCH.
   */
  replace: <T = Row>(ref: string, id: string, values: Row) => Promise<T>;
  /** Delete the row with this primary key. A row outside the scope is the same 404 as a missing one. */
  remove: (ref: string, id: string) => Promise<void>;
  /**
   * Write 1–500 rows in one transaction: all of them, or none. A row without
   * its primary key is inserted; a row with its whole key updates that row.
   */
  batch: (ref: string, rows: Row[]) => Promise<{ count: number }>;
  /**
   * Which of a day's times have room for a party, from an availability ref:
   * `HH:mm` on the tenant's clock, free or full, and nothing more. A claimed
   * visitor's own booking is not counted against them.
   */
  availability: (ref: string, day: string, party: number, signal?: AbortSignal) => Promise<SlotAvailability[]>;
  /**
   * The times of one day, from an availability ref on a BOOKING table (a
   * clinic): a kind of visit, with one person or anyone.
   */
  bookingTimes: (ref: string, query: BookingQuery & { date: string }, signal?: AbortSignal) => Promise<SlotAvailability[]>;
  /** A strip of up to 31 days from `from` under a slot limit: each open, full or closed, and how many times are free. */
  slotDays: (ref: string, query: { from: string; days: number; party?: number }, signal?: AbortSignal) => Promise<DayAvailability[]>;
  /** The rows a parent limit is held on (ticket types of an event), each on sale, sold out, soon or ended. */
  parentAvailability: (ref: string, query?: ParentQuery, signal?: AbortSignal) => Promise<ParentAvailability[]>;
  /** The pools of a night limit (room types) over a stay's nights, and the earliest arrival with room. */
  nightAvailability: (ref: string, query: NightQuery, signal?: AbortSignal) => Promise<NightAvailability>;
  /** A strip of up to 31 days from `from`, each open, full or closed, from the same ref. */
  bookingDays: (
    ref: string,
    query: BookingQuery & { from: string; days: number },
    signal?: AbortSignal,
  ) => Promise<DayAvailability[]>;
  /** Identify the visitor. Returns false when the details did not match. */
  claim: (match: Record<string, unknown>) => Promise<boolean>;
  /** Email the claimed person a code — to raise the session, or to confirm a new address. */
  requestCode: (request: CodeRequest) => Promise<CodeSent>;
  /**
   * Type the code back. On success the session the client holds takes the new
   * level and expiry; after an address change it is dropped (see
   * {@link VerifyCodeResult}).
   */
  verifyCode: (input: { purpose?: CodeRequest['purpose']; code: string }) => Promise<VerifyCodeResult>;
  /**
   * Email a sign-in link (and a code for another device) to an address.
   * Answers the same for every address — whether it is a client's is never
   * said. Throws `PUBLIC_CODE_UNAVAILABLE` when this server cannot
   * send mail, or (from 0.4.15) the app has no public address a link could open: say so, for nothing is on its way.
   */
  requestLink: (input: { email: string; lang?: string }) => Promise<LinkRequested>;
  /**
   * The first name a link's page greets its person by, spending nothing; null
   * for a link used, expired or taken back. Reading it signs nobody in.
   */
  peekLink: (token: string) => Promise<string | null>;
  /**
   * Continue: use the link, once, and hold a VERIFIED session; answers the
   * customer surface it is a session on (and `home`, when the server names
   * one). False for a link used, expired or taken back — offer "Email me a
   * new link". A link for another customer surface of the shop, opened on
   * this page's address, throws `SURFACE_ELSEWHERE` having spent nothing:
   * `error.elsewhere.home` is where the same link opens.
   */
  openLink: (token: string, opts?: { remember?: boolean }) => Promise<LinkOpened | false>;
  /**
   * The code from the email, typed on another device. A wrong code is an
   * ordinary result, with the tries left; a code path locked for the day
   * throws `PUBLIC_CLAIM_LOCKED` (the link in the email still works). The
   * code of a link for another customer surface of the shop, typed on this
   * page's address, throws `SURFACE_ELSEWHERE` having used nothing:
   * `error.elsewhere.home` is where the same code is typed.
   */
  verifyLinkCode: (input: { email: string; code: string; remember?: boolean }) => Promise<VerifyCodeResult>;
  /**
   * "Keep me signed in on this device" (LA13): with no live session held and
   * a device token kept (`remember: true` at `openLink` or `verifyLinkCode`,
   * where `config().claim.remember` offers it), take a new short session for
   * it. True when one is held after; false when the device is signed out
   * (the token is dropped, and `onSessionEnded` hears why when it was ended).
   * Call it when the page loads and when a call says to sign in.
   */
  resume: () => Promise<boolean>;
  /** The page is still in use with nothing to ask (a video playing, a quiz being thought over): the session and its device stay alive. */
  keepAlive: () => Promise<void>;
  /** The devices the signed-in person is kept signed in on. */
  devices: () => Promise<KeptDevice[]>;
  /** Sign one of them out. */
  endDevice: (id: string) => Promise<void>;
  /** "Email me a new link", from an old one: to that link's own address, always the same answer. */
  resendLink: (token: string) => Promise<void>;
  /**
   * Enrol the signed-in person on a course (the target `id`), free or by a credit of their own current membership,
   * through the entry `ref` that reads their enrolments (its `enrol` door). Adminium writes the credit and the
   * enrolment; an enrolment already there is answered (`created: false`). Refused as `PUBLIC_ENROL_REFUSED` with a
   * `reason`: `way`, `person`, `membership`, `plan`, `credits` or `exists`. Needs Adminium 0.4.0-rc.19.
   */
  enrol: (ref: string, id: string | number, input: EnrolInput) => Promise<EnrolResult>;
  /**
   * Places in a class, booked by what the person holds, through the entry that reads their bookings (its `book` door).
   * Refused as `PUBLIC_BOOK_REFUSED` with a `reason` ({@link BookRefusal}). Needs Adminium 0.4.9.
   */
  book: BookDoor;
  /**
   * Open a row shared by link with the code from its fragment: `opened` holds
   * a session on it, `unknown` is a code that opens nothing, `closed` a link
   * stopped or expired.
   */
  openShared: (token: string) => Promise<'opened' | 'unknown' | 'closed'>;
  /**
   * A file a row of this session names, by the ref, the row's id and the
   * column the key offers for download. Fetched with the session, so it is
   * handed back as a Blob — a plain link would carry neither the key nor the
   * session.
   */
  file: (ref: string, id: string | number, column: string, signal?: AbortSignal) => Promise<PrivateFile>;
  /**
   * Upload one file for a file column the entry `ref` lets a guest upload
   * into (`column`, or `<child>.<column>` for a child row's: an order line's
   * artwork). Answers the upload's `id`, which the guest's next `create` or
   * `update` through the entry names in that column (in a list column, as
   * one of the list); kept for a day until then. The human check is solved
   * first unless the client holds a session.
   */
  upload: (ref: string, column: string, file: Blob, name?: string, signal?: AbortSignal) => Promise<UploadedFile>;
  /**
   * Addresses for the pictures only signed-in people see (Adminium 0.4.14),
   * for up to 100 rows of a list at once: set `small` or `url` as an `<img>`'s
   * source. A row this person may not read, or with no picture, is not in the
   * answer. An address lasts ten to fifteen minutes and shows nothing once
   * they may no longer read the row. Two hundred pictures at most.
   */
  pictureLinks: (ref: string, column: string, ids: readonly (string | number)[], signal?: AbortSignal) => Promise<PublicPictureLink[]>;
  /**
   * A link a player plays a `media` column's film, recording or captions
   * from (Adminium 0.4.0-rc.16): set `url` as the `<video>`, `<audio>` or
   * `<track>` source. It needs no header, lasts the film's length and half an
   * hour, and stops with the session; when the player is refused, ask again
   * and set `currentTime` back to where it was. A film kept by a video
   * service (`kind: 'provider'`, 0.4.8) gives an HLS address instead, or its
   * `state` while it is being made: play it with an HLS player
   * (`@adminium/public-client/player`).
   */
  mediaLink: (ref: string, id: string | number, column: string, signal?: AbortSignal) => Promise<PublicMediaLink>;
  /** Keep where this session's person stopped, up to 20 places at once (a later save wins). */
  saveMediaPositions: (positions: readonly PublicMediaPosition[], signal?: AbortSignal) => Promise<void>;
  /** Where this session's person stopped, for up to 100 rows of one entry; none without a session. */
  mediaPositions: (ref: string, ids: readonly (string | number)[], signal?: AbortSignal) => Promise<(PublicMediaPosition & { updatedAt: number })[]>;
  /**
   * The settings an add-on the app needs marks for a browser (payment
   * instructions), for a VERIFIED session; `PUBLIC_REF_NOT_FOUND` otherwise.
   */
  addOnSettings: (key: string, signal?: AbortSignal) => Promise<Record<string, unknown>>;
  /**
   * Who is signed in on this page, as the server knows the session held: its
   * level, the customer surface it was opened on, and the address it proved
   * (null for a session that only found the person by their details). Null
   * when no session is held. Answered on a surface for invited customers to a
   * session whose address is not on the list too, so the gate can say who is
   * signed in. Needs Adminium 0.3.91 (an older server refuses it).
   */
  signedInAs: (signal?: AbortSignal) => Promise<SignedInAs | null>;
  signOut: () => Promise<void>;
  /**
   * Sign the person out on every device, this one too, and take back any
   * sign-in link still open to their address. Needs a verified session of
   * the person (not a row's own link).
   */
  signOutEverywhere: () => Promise<void>;
  /**
   * The person's own data, as a .zip: what the install keeps under their proved address (a JSON and a CSV file per
   * kind of record). Opened by the identity entry's `download`; needs a mailbox proved minutes ago, as `forgetMe`
   * does (`PUBLIC_CODE_STEP_UP` asks for a fresh sign-in first). Needs Adminium 0.4.0-rc.17.
   */
  downloadMyData: (signal?: AbortSignal) => Promise<PrivateFile>;
  /**
   * Delete the person's details: their own row is emptied (their bookings
   * and tickets stay, and still open by their links), every session ends and
   * the old address gets one last email. Needs a mailbox proved minutes ago:
   * `PUBLIC_CODE_STEP_UP` asks for a fresh sign-in link first.
   *
   * Answers what the delete could not reach: `keptBalances` counts the packs,
   * gift cards and store credit that keep the person's name and address until
   * they are used up or expire; `giftsNotLinked` says a gift card someone else
   * bought them is not linked to this account, so it was not touched.
   *
   * Where the config's `claim.forgetChoices` lists names, the person says what becomes of what they made: send the one
   * they picked as `choice`. Without it the delete is refused (`PUBLIC_FORGET_CHOICE`). Needs Adminium 0.4.14.
   */
  forgetMe: (answer?: { choice: string }) => Promise<ForgetMeResult>;
  /**
   * "Make a new link" for one of the signed-in person's rows (a verified
   * session, never a row's own link): the row's own link stops opening it —
   * every session it opened too — and the new link is emailed to the person.
   * The new link never comes back here. `PUBLIC_LIMIT_REACHED` after so many
   * a day for one row.
   */
  newLink: (ref: string, id: string | number) => Promise<void>;
  /** Take a session a reply handed over — a new row's own link (`link.session`), for a client of that link's key. */
  adoptSession: (session: { token: string; expiresAt: number; level?: ClaimLevel }) => void;
  /** Why the server last ended the session this client held, or null. */
  sessionEnded: () => SessionEnded | null;
  /** Is a claim session currently held? */
  isClaimed: () => boolean;
  /**
   * The claim session held, or null — with its token, so a page can keep it
   * across a reload and hand it back as the `session` option.
   */
  session: () => HeldSession | null;
  /**
   * The server's clock now: the device's clock set right by the difference
   * `config()` saw (the config says the server's time). The device's own clock
   * when the server did not say.
   */
  now: () => Promise<Date>;
  /**
   * The documents this visitor may see and ask for.
   *
   * Every verb here needs a CLAIM: a document belongs either to the intent the
   * visitor asked for or to a row their claim reaches, and an unclaimed caller
   * sees an empty list rather than a refusal. `render` additionally needs the
   * key's `documents.create` flag, which `config()` reports.
   */
  documents: PublicDocuments;
  /** Paying online from the app's own screens (see {@link PublicPayments}). */
  payments: PublicPayments;
  /** Texts: whether they can come, and where the signed-in person stands (see {@link PublicTexts}). */
  texts: PublicTexts;
  /** Who may buy, and a guardian's children (see {@link PublicFamily}). */
  family: PublicFamily;
  /** Passes: a person's own, and the screen by the door (see {@link PublicPasses}). */
  passes: PublicPasses;
  /** Health questions a person may answer about themself, or for their child (see {@link PublicHealth}). */
  health: PublicHealth;
  /** One file for one row, by the person it is about (see {@link PublicProofs}). */
  proofs: PublicProofs;
  /** A support desk's customer side (see {@link PublicDesk}). */
  desk: PublicDesk;
  /** Memberships: the plans, joining, and what the signed-in person holds (see {@link PublicMemberships}). */
  memberships: PublicMemberships;
  /**
   * Assert the live scope carries what this app needs.
   *
   * Call it at boot. An operator can narrow a scope at any time, and the
   * failure that produces is a 403 in production on a page nobody was looking
   * at. This turns it into a legible startup error naming exactly what is
   * missing.
   */
  assertRefs: (required: Record<string, string[]>) => Promise<void>;
}

const WRAPPED_KEYS = new Set(['data', 'page', 'cursor', 'count']);

/** A list's count as the server sends it: `{ rows, atLeast }`, never a row's own column named `count`. */
function isListCount(value: unknown): value is ListCount {
  return typeof value === 'object' && value !== null && typeof (value as ListCount).rows === 'number' && typeof (value as ListCount).atLeast === 'boolean';
}

/** A create's `link` as the wire carries it. */
interface WireLink {
  key: string;
  token: string;
  session?: string;
  expiresAt?: number;
}

function linkOf(link: WireLink | undefined): CreatedLink | null {
  if (link === undefined || typeof link.token !== 'string') return null;
  return { key: link.key, token: link.token, session: link.session ?? null, expiresAt: link.expiresAt ?? null };
}

/** An AbortSignal rather than options — the older form of `documents.list`. */
function isSignal(value: AbortSignal | DocumentListOptions): value is AbortSignal {
  return typeof (value as AbortSignal).aborted === 'boolean' && typeof (value as AbortSignal).addEventListener === 'function';
}

/**
 * A sign-in link's (or a shared link's) fragment — `#<token>` or
 * `#<token>&to=<path>` — as its page reads `location.hash`. `to` is kept only
 * when it is a plain path under the app (letters, digits, `-._~/`), never a
 * URL: a page must not send a person off-site from a link it did not make.
 * Null when the fragment holds no token.
 */
/** The Adminium file a column's value names: a bare id, or a content address from any origin. */
const PICTURE_FILE = /^(?:file_[0-9ABCDEFGHJKMNPQRSTVWXYZ]{26}$|.*\/api\/v1\/files\/(file_[0-9ABCDEFGHJKMNPQRSTVWXYZ]{26})\/content\/?(?:\?.*)?$)/;


/** An address with the slashes at its end taken off, read from the end: no pattern to back-track over a long run of them. */
function withoutTrailingSlashes(address: string): string {
  let end = address.length;
  while (end > 0 && address.charCodeAt(end - 1) === 47) end -= 1;
  return address.slice(0, end);
}
/**
 * The address of a picture anyone may see — for an `<img src>`, with no key
 * and no session — or null when the ref shows no picture in that column, or
 * the value names no file Adminium keeps (a link elsewhere, nothing): show
 * the page's own tile then.
 */
export function pictureUrl(baseUrl: string, config: Pick<PublicConfig, 'pictures' | 'refs'>, ref: string, rowId: string | number, column: string, value: unknown): string | null {
  if (config.pictures === undefined || !(config.refs[ref]?.pictures ?? []).includes(column) || typeof value !== 'string') return null;
  const match = PICTURE_FILE.exec(value.trim());
  if (match === null) return null;
  const fileId = match[1] ?? value.trim();
  return `${withoutTrailingSlashes(baseUrl)}${config.pictures}/${encodeURIComponent(ref)}/${encodeURIComponent(String(rowId))}/${encodeURIComponent(column)}/${fileId}`;
}

/**
 * The addresses of the product assets a column's value names — a model for a
 * 3D viewer to `fetch`, a font for `@font-face`, the SVG pieces of a list —
 * with no key and no session, in the value's order. Empty when the ref
 * serves no assets in that column, or the value names no file Adminium keeps.
 */
export function assetUrls(baseUrl: string, config: Pick<PublicConfig, 'assets' | 'refs'>, ref: string, rowId: string | number, column: string, value: unknown): string[] {
  if (config.assets === undefined || !(config.refs[ref]?.assets ?? []).includes(column)) return [];
  let named: unknown = value;
  if (typeof value === 'string' && value.trim().startsWith('[')) {
    try {
      named = JSON.parse(value) as unknown;
    } catch {
      return [];
    }
  }
  const values = Array.isArray(named) ? named : [named];
  const out: string[] = [];
  for (const one of values) {
    if (typeof one !== 'string') continue;
    const match = PICTURE_FILE.exec(one.trim());
    if (match === null) continue;
    const fileId = match[1] ?? one.trim();
    out.push(`${withoutTrailingSlashes(baseUrl)}${config.assets}/${encodeURIComponent(ref)}/${encodeURIComponent(String(rowId))}/${encodeURIComponent(column)}/${fileId}`);
  }
  return out;
}

export function linkFromFragment(hash: string): LinkFragment | null {
  const [token = '', ...rest] = hash.replace(/^#/, '').split('&');
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(token)) return null;
  const raw = rest.find((part) => part.startsWith('to='))?.slice(3);
  const to = raw === undefined ? null : raw.replace(/^\//, '');
  const safe = to !== null && /^[A-Za-z0-9][A-Za-z0-9._~-]*(\/[A-Za-z0-9][A-Za-z0-9._~-]*)*$/.test(to);
  return { token, to: safe ? to : null };
}

/**
 * Every list shape as one {@link ListResult}, read off the
 * reply itself so that it costs no `/config` request and works against a
 * server that predates shapes:
 * - a bare array is `array`, its next cursor in `X-Next-Cursor`;
 * - `{ data: [...] }` with nothing beyond `page` / `cursor` / `count` is `wrapped`;
 * - any other object is the one row of a `single` endpoint.
 */
function asListResult<T>(body: unknown, headers: Headers): ListResult<T> {
  if (Array.isArray(body)) return { data: body as T[], cursor: { next: headers.get('x-next-cursor') } };
  if (typeof body === 'object' && body !== null) {
    const record = body as Record<string, unknown>;
    if (Array.isArray(record['data']) && Object.keys(record).every((k) => WRAPPED_KEYS.has(k)) && (record['count'] === undefined || isListCount(record['count']))) {
      return body as ListResult<T>;
    }
    return { data: [body as T] };
  }
  return { data: [] };
}

/**
 * Build a client, or `null` when this build has no server to talk to.
 *
 * The `null` is the demo-mode branch and it is deliberate — see the header.
 */
/** How long what `/x/choice` said of app screens is trusted: a minute. */
const SEEN_FRESH_MS = 60_000;

export function createPublicClient(
  options: Partial<PublicClientOptions> | undefined,
): PublicClient | null {
  const baseUrl = options?.baseUrl === undefined ? undefined : withoutTrailingSlashes(options.baseUrl);
  const key = options?.publishableKey;
  if (baseUrl === undefined || baseUrl === '' || key === undefined || key === '') return null;

  const doFetch = options?.fetch ?? globalThis.fetch.bind(globalThis);
  const humanCheck = options?.humanCheck;
  const csrfToken = options?.csrfToken;
  const onSessionEnded = options?.onSessionEnded;
  const onSurfaceRefused = options?.onSurfaceRefused;
  const onSessionChange = options?.onSessionChange;
  const seeded = options?.session;
  let session: HeldSession | null =
    seeded !== undefined && typeof seeded.token === 'string' && seeded.token !== '' && Number(seeded.expiresAt) > Date.now()
      ? { token: seeded.token, level: seeded.level === 'lookup' ? 'lookup' : 'verified', expiresAt: Number(seeded.expiresAt) }
      : null;
  /** Where the device token is kept (LA13): the page's own store, else `localStorage` by key, else memory. */
  const deviceStore: DeviceStore = options?.deviceStore ?? defaultDeviceStore(key);
  /** How far the server's clock is ahead of this device's, in ms, as the config said; 0 until then. */
  let clockSkew = 0;
  let ended: SessionEnded | null = null;
  let cachedConfig: Promise<PublicConfig> | null = null;
  /** Refs that asked for a proof under the session held now, and {@link CLAIM} when a claim did. */
  const asked = new Set<string | typeof CLAIM | typeof UPLOAD>();

  /**
   * The only way the session changes. What asked for a proof is forgotten
   * with it: a signed-in person is excused the proof on a ref that caps what
   * they hold, so what asked of a stranger need not ask of them.
   */
  const holdSession = (next: HeldSession | null): void => {
    const changed = session !== next;
    session = next;
    asked.clear();
    if (changed) onSessionChange?.(next === null ? null : { ...next });
  };

  /** A device token the server handed back (LA13): kept at once, since it is used once. */
  const keepDevice = (device: { token: string } | undefined): void => {
    if (device !== undefined && typeof device.token === 'string' && device.token !== '') deviceStore.set(device.token);
  };

  /** The error a refused reply carries, as the client throws it. */
  const errorOf = async (res: Response): Promise<PublicApiError> => {
    let code: PublicErrorCode = 'PUBLIC_UPSTREAM_UNAVAILABLE';
    let message = `HTTP ${String(res.status)}`;
    let params: Record<string, unknown> | undefined;
    try {
      const body = (await res.json()) as {
        error?: { code?: string; message?: string; params?: Record<string, unknown> };
      };
      const got = body.error?.code;
      if (typeof got === 'string' && (PUBLIC_ERROR_CODES as readonly string[]).includes(got)) {
        code = got as PublicErrorCode;
      }
      if (typeof body.error?.message === 'string') message = body.error.message;
      if (typeof body.error?.params === 'object' && body.error.params !== null) params = body.error.params;
    } catch {
      /* a non-JSON error body — the status is all there is */
    }
    const retry = res.headers.get('retry-after');
    return new PublicApiError(code, res.status, message, retry === null ? undefined : Number(retry), params);
  };

  /** One request, with the reply's headers — `list()` reads `X-Next-Cursor`. */
  const send = async <T>(
    path: string,
    init: RequestInit = {},
    extra: Record<string, string> = {},
  ): Promise<{ body: T; headers: Headers; status: number }> => {
    const csrf = typeof csrfToken === 'function' ? csrfToken() : csrfToken;
    const writes = init.method !== undefined && !SAFE_METHODS.has(init.method.toUpperCase());
    const headers: Record<string, string> = {
      authorization: `Bearer ${key}`,
      ...(init.body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(session === null ? {} : { [SESSION_HEADER]: session.token }),
      ...(options?.framed === true ? { 'x-adminium-framed': '1' } : {}),
      // Only on a write: the server checks it only there, and a token in every
      // read is one more place for it to be logged.
      ...(writes && typeof csrf === 'string' && csrf !== '' ? { [CSRF_HEADER]: csrf } : {}),
      ...extra,
    };

    let res: Response;
    try {
      res = await doFetch(`${baseUrl}${path}`, { ...init, headers });
    } catch (cause) {
      // A refused connection, a CORS rejection, an offline device. The server
      // said nothing, so there is no code to read — supply one.
      throw new PublicApiError(
        'PUBLIC_NETWORK_UNAVAILABLE',
        0,
        `could not reach ${baseUrl}: ${cause instanceof Error ? cause.message : String(cause)}`,
      );
    }

    // The session this client held was ended elsewhere: dropped, and the page told why — on any reply.
    const why = res.headers.get(SESSION_ENDED_HEADER);
    if ((why === 'elsewhere' || why === 'forgotten' || why === 'ended' || why === 'reused') && session !== null) {
      holdSession(null);
      ended = why;
      onSessionEnded?.(why);
    }
    if (!res.ok) {
      const error = await errorOf(res);
      const gate = gateOfCode(error.code);
      if (gate !== null) onSurfaceRefused?.(gate);
      throw error;
    }
    return { body: (await res.json()) as T, headers: res.headers, status: res.status };
  };

  const request = async <T>(path: string, init: RequestInit = {}, extra?: Record<string, string>): Promise<T> =>
    (await send<T>(path, init, extra)).body;

  /** A challenge fetched and solved, as the header value that carries it. */
  const prove = async (purpose: ProofPurpose): Promise<string> => {
    const out = await request<{ data: ProofChallenge }>(`/api/v1/public/challenge?purpose=${purpose}`);
    return `${out.data.id}.${await solveChallenge(out.data)}`;
  };

  /** Is this create (a ref) or the claim (null) known to ask for a proof before it is sent? */
  const knownToAsk = (ref: string | null): boolean => {
    if (humanCheck === true || asked.has(ref ?? CLAIM)) return true;
    if (typeof humanCheck !== 'object') return false;
    return ref === null ? humanCheck.claim === true : (humanCheck.refs ?? []).includes(ref);
  };

  /**
   * A create or a claim, with the human check it may owe.
   *
   * Unless it is known to ask, it goes WITHOUT a proof first and answers the
   * server. That is the one choice right on every key: the config does not
   * say which refs ask, a kiosk's key is never asked, and a signed-in person
   * is excused on a ref that caps what they hold. It costs a refused round
   * trip where a proof was owed, against a second of a cheap phone's time on
   * every write where it was not. A ref that asked once solves first after
   * that, until the session changes.
   *
   * The challenge is fetched here, at the moment of sending, and never
   * earlier: it lives two minutes, and one fetched when the form opened can be
   * dead by the time the visitor presses the button.
   *
   * A refusal is retried ONCE with a fresh proof, never in a loop: a second
   * refusal is a real one — a key whose clock or secret disagrees — and
   * solving again would only spend the visitor's battery on it.
   */
  const withProof = async <T>(
    purpose: ProofPurpose,
    ref: string | null,
    attempt: (proof: Record<string, string>) => Promise<T>,
  ): Promise<T> => {
    if (humanCheck === false) return attempt({});
    const first = knownToAsk(ref) ? { [PROOF_HEADER]: await prove(purpose) } : {};
    try {
      return await attempt(first);
    } catch (error) {
      if (!(error instanceof PublicApiError) || error.code !== 'PUBLIC_PROOF_REQUIRED') throw error;
      asked.add(ref ?? CLAIM);
      return attempt({ [PROOF_HEADER]: await prove(purpose) });
    }
  };

  /** A file read with the key and the session, as a blob with the name and the inline-or-attachment the server sent. */
  const download = async (path: string, signal?: AbortSignal): Promise<PrivateFile> => {
    const headers: Record<string, string> = {
      authorization: `Bearer ${key}`,
      ...(session === null ? {} : { [SESSION_HEADER]: session.token }),
    };
    let res: Response;
    try {
      res = await doFetch(`${baseUrl}${path}`, { headers, ...(signal === undefined ? {} : { signal }) });
    } catch (cause) {
      throw new PublicApiError('PUBLIC_NETWORK_UNAVAILABLE', 0, `could not reach ${baseUrl}: ${cause instanceof Error ? cause.message : String(cause)}`);
    }
    if (!res.ok) throw await errorOf(res);
    const disposition = res.headers.get('content-disposition') ?? '';
    const named = /filename\*=UTF-8''([^;]+)/.exec(disposition)?.[1];
    return {
      blob: await res.blob(),
      filename: named === undefined ? null : decodeURIComponent(named),
      inline: disposition.startsWith('inline'),
    };
  };

  /**
   * One file posted as the body, with the upload proof it may owe. The body is
   * the file: a refusal before it is read still cost its sending, so a proof is
   * solved first unless a session may excuse it.
   */
  const sendFile = async (path: string, file: Blob, signal?: AbortSignal): Promise<UploadedFile> => {
    const attempt = async (proof: Record<string, string>) => {
      const init: RequestInit = { method: 'POST', body: file, ...(signal === undefined ? {} : { signal }) };
      const out = await request<{ data: UploadedFile }>(path, init, { 'content-type': file.type === '' ? 'application/octet-stream' : file.type, ...proof });
      return out.data;
    };
    if (humanCheck === false) return attempt({});
    const first = session === null || asked.has(UPLOAD) ? { [PROOF_HEADER]: await prove('upload') } : {};
    try {
      return await attempt(first);
    } catch (error) {
      if (!(error instanceof PublicApiError) || error.code !== 'PUBLIC_PROOF_REQUIRED' || PROOF_HEADER in first) throw error;
      asked.add(UPLOAD);
      return attempt({ [PROOF_HEADER]: await prove('upload') });
    }
  };

  const insert = <T>(ref: string, values: Row): Promise<{ data: T; rank?: number; link?: WireLink }> =>
    withProof('write', ref, (proof) =>
      request<{ data: T; rank?: number; link?: WireLink }>(
        `/api/v1/public/records/${ref}`,
        { method: 'POST', body: JSON.stringify({ values }) },
        proof,
      ),
    );

  /** A booking availability read, in either form. */
  const booking = async <T>(ref: string, query: Record<string, string | number | undefined>, signal?: AbortSignal, code?: string) => {
    const init: RequestInit = {};
    if (signal !== undefined) init.signal = signal;
    const p = new URLSearchParams();
    for (const [name, value] of Object.entries(query)) if (value !== undefined) p.set(name, String(value));
    const out = await request<{ data: T[] }>(`/api/v1/public/availability/${ref}?${p.toString()}`, init, codeHeader(code));
    return out.data;
  };

  /** A code a guest typed, as the header that carries it; nothing when there is none. */
  const codeHeader = (code: string | undefined): Record<string, string> => (code === undefined || code.trim() === '' ? {} : { [CODE_HEADER]: code.trim() });

  /**
   * Query-string encoder.
   *
   * `where` and `via` are JSON, because the server parses them as JSON.
   * Building one by hand in each app is how a filter ends up subtly wrong in
   * one of fifteen places — and the server would refuse it anyway, opaquely.
   */
  const encode = (options: ListOptions | undefined): string => {
    if (options === undefined) return '';
    const p = new URLSearchParams();
    if (options.where !== undefined) p.set('where', JSON.stringify(options.where));
    if (options.via !== undefined) p.set('via', JSON.stringify(options.via));
    if (options.q !== undefined && options.q !== '') p.set('q', options.q);
    if (options.order !== undefined) p.set('order', options.order);
    if (options.limit !== undefined) p.set('limit', String(options.limit));
    if (options.offset !== undefined) p.set('offset', String(options.offset));
    if (options.cursor !== undefined) p.set('cursor', options.cursor);
    const s = p.toString();
    return s === '' ? '' : `?${s}`;
  };

  /** The page's own origin: where its `/x/` doors and its choice cookie are. Null outside a browser. */
  const pageOrigin = (): string | null => {
    const where = (globalThis as { location?: { origin?: unknown } }).location;
    return typeof where?.origin === 'string' && where.origin !== 'null' ? where.origin : null;
  };
  /** The door screens are counted at, while this browser lets them be; asked again after {@link SEEN_FRESH_MS}. */
  let seenDoor: { at: number; door: Promise<string | null> } | null = null;
  const seenDoorNow = (origin: string): Promise<string | null> => {
    if (seenDoor !== null && Date.now() - seenDoor.at < SEEN_FRESH_MS) return seenDoor.door;
    const door = (async () => {
      const told = (await client.config()).door;
      if (typeof told !== 'string' || told === '') return null;
      const res = await doFetch(`${origin}/x/choice?door=${encodeURIComponent(told)}`, { credentials: 'same-origin', headers: { accept: 'application/json' } });
      if (!res.ok) return null;
      const body = (await res.json()) as { decisions?: Record<string, unknown>; said?: Record<string, unknown> };
      return body.decisions?.['appScreens'] === 'count' && body.said?.['measure'] === 'yes' ? told : null;
    })().catch(() => null);
    seenDoor = { at: Date.now(), door };
    return door;
  };

  /** The last visit-choice read or answer: an answer keeps its words, and is sent in its language. */
  let lastChoice: VisitChoiceHere | null = null;
  let choiceLanguage: string | undefined;
  /** Where the visit choice is asked on this page, or why it is not. */
  const visitDoor = async (): Promise<{ origin: string; door: string } | VisitChoiceNotCounted | VisitChoiceFailed> => {
    const origin = pageOrigin();
    if (origin === null) return { state: 'not-counted', reason: 'no-browser' };
    let told: unknown;
    try {
      told = (await client.config()).door;
    } catch {
      return { state: 'failed' };
    }
    return typeof told === 'string' && told !== '' ? { origin, door: told } : { state: 'not-counted', reason: 'no-door' };
  };
  /** A `/x/choice` reply, read: a server that does not serve it answers 404, or a page that is not its answer. */
  const choiceOf = async (res: Response, door: string): Promise<VisitChoiceHere | VisitChoiceNotCounted | VisitChoiceFailed> => {
    if (res.status === 404 || res.status === 405) return { state: 'not-counted', reason: 'not-served' };
    if (!res.ok) return { state: 'failed' };
    const body = (await res.json().catch(() => null)) as Partial<VisitChoiceHere> | null;
    if (body?.state !== 'ok' || !Array.isArray(body.ask) || !Array.isArray(body.groups)) return { state: 'not-counted', reason: 'not-served' };
    return { ...body, state: 'ok', door, held: body.held === true, since: body.since ?? {} } as VisitChoiceHere;
  };
  const answerChoice = async (body: { groups?: VisitAnswers; optOut?: boolean }): Promise<VisitChoice> => {
    const where = await visitDoor();
    if (!('door' in where)) return where;
    try {
      const res = await doFetch(`${where.origin}/x/choice`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { accept: 'application/json', 'content-type': 'application/json' },
        body: JSON.stringify({ door: where.door, ...body, ...(choiceLanguage === undefined ? {} : { language: choiceLanguage }) }),
      });
      const reply = await choiceOf(res, where.door);
      // Asked again: a yes to measuring counts the next screen, a no stops it.
      seenDoor = null;
      if (reply.state !== 'ok') return reply;
      const at = Date.now();
      const since = { ...lastChoice?.since };
      for (const [group, said] of Object.entries(body.groups ?? {}) as [VisitGroup, 'yes' | 'no'][]) {
        if (said === 'yes') since[group] ??= at;
        else delete since[group];
      }
      const kept = lastChoice?.words === undefined ? {} : { words: lastChoice.words, privacyNotice: lastChoice.privacyNotice ?? null };
      lastChoice = { ...reply, held: true, since, ...kept };
      return lastChoice;
    } catch {
      return { state: 'failed' };
    }
  };

  const client: PublicClient = {
    async visitChoice(options) {
      const where = await visitDoor();
      if (!('door' in where)) return where;
      const language = options?.language;
      choiceLanguage = language;
      const query = `door=${encodeURIComponent(where.door)}${language === undefined ? '' : `&language=${encodeURIComponent(language)}`}`;
      try {
        const res = await doFetch(`${where.origin}/x/choice?${query}`, { credentials: 'same-origin', headers: { accept: 'application/json' } });
        const read = await choiceOf(res, where.door);
        if (read.state === 'ok') lastChoice = read;
        return read;
      } catch {
        return { state: 'failed' };
      }
    },

    answerVisitChoice(groups) {
      return answerChoice({ groups });
    },

    dontMeasureMyVisits(optOut = true) {
      return answerChoice({ optOut });
    },

    pageSeen(name) {
      const origin = pageOrigin();
      if (origin === null || typeof name !== 'string' || name === '' || name.length > 64) return;
      void seenDoorNow(origin)
        .then(async (door) => {
          if (door === null) return;
          await doFetch(`${origin}/x/m`, { method: 'POST', keepalive: true, credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ door, screen: name }) });
        })
        .catch(() => undefined);
    },

    async deleteMyHistory() {
      const origin = pageOrigin();
      if (origin === null) return false;
      try {
        const res = await doFetch(`${origin}/x/consent/visit`, { method: 'DELETE', credentials: 'same-origin' });
        // Asked again: what was allowed went with the history.
        seenDoor = null;
        return res.ok;
      } catch {
        return false;
      }
    },

    config() {
      // One fetch per client, shared by every concurrent caller — a boot that
      // renders six components must not make six identical requests.
      cachedConfig ??= (async () => {
        const sentAt = Date.now();
        const out = await request<{ data: PublicConfig }>('/api/v1/public/config');
        const told = typeof out.data.now === 'string' ? Date.parse(out.data.now) : Number.NaN;
        // Measured against the middle of the round trip: the server answered somewhere inside it.
        if (Number.isFinite(told)) clockSkew = told - (sentAt + Date.now()) / 2;
        return out.data;
      })();
      // A failed fetch is not kept: the next caller asks again.
      cachedConfig.catch(() => {
        cachedConfig = null;
      });
      return cachedConfig;
    },

    async legal(options = {}) {
      const { version, signal } = options;
      if (version !== undefined && (!Number.isSafeInteger(version) || version < 1)) {
        throw new RangeError('A legal texts version is a whole number from 1.');
      }
      const path = version === undefined ? '/api/v1/public/legal' : `/api/v1/public/legal/versions/${String(version)}`;
      const out = await request<{ data: PublicLegalTexts }>(path, signal === undefined ? {} : { signal });
      return out.data;
    },

    async now() {
      await client.config().catch(() => undefined);
      return new Date(Date.now() + clockSkew);
    },

    async list<T = Row>(ref: string, options?: ListOptions) {
      const init: RequestInit = {};
      if (options?.signal !== undefined) init.signal = options.signal;
      const reply = await send<unknown>(`/api/v1/public/records/${ref}${encode(options)}`, init, codeHeader(options?.code));
      return asListResult<T>(reply.body, reply.headers);
    },

    async availability(ref: string, day: string, party: number, signal?: AbortSignal) {
      const init: RequestInit = {};
      if (signal !== undefined) init.signal = signal;
      const query = new URLSearchParams({ date: day, party: String(party) });
      const out = await request<{ data: SlotAvailability[] }>(`/api/v1/public/availability/${ref}?${query.toString()}`, init);
      return out.data;
    },

    bookingTimes(ref, query, signal) {
      // Named one by one rather than spread: the server refuses a mixture of
      // the two forms, and a caller's stray `from` would be one.
      const { kind, resource, exclude, date } = query;
      return booking<SlotAvailability>(ref, { kind, resource, date, exclude }, signal);
    },

    bookingDays(ref, query, signal) {
      const { kind, resource, exclude, from, days } = query;
      return booking<DayAvailability>(ref, { kind, resource, from, days, exclude }, signal);
    },

    slotDays(ref, query, signal) {
      const { from, days, party } = query;
      return booking<DayAvailability>(ref, { from, days, party }, signal);
    },

    parentAvailability(ref, query = {}, signal) {
      const { under, date, qty, exclude, code } = query;
      return booking<ParentAvailability>(ref, { under: typeof under === 'string' || under === undefined ? under : under.join(','), date, qty, exclude }, signal, code);
    },

    async nightAvailability(ref, query, signal) {
      const init: RequestInit = {};
      if (signal !== undefined) init.signal = signal;
      const p = new URLSearchParams();
      const { from, to, guests, earliest, exclude } = query;
      for (const [name, value] of Object.entries({ from, to, guests, earliest, exclude })) if (value !== undefined) p.set(name, String(value));
      // The whole answer: the pools, and the earliest arrival beside them.
      const out = await request<{ data: NightPoolAvailability[]; earliest?: string | null }>(`/api/v1/public/availability/${ref}?${p.toString()}`, init);
      return { pools: out.data, earliest: out.earliest ?? null };
    },

    async get<T = Row>(ref: string, id: string, signal?: AbortSignal, options?: { code?: string }) {
      const init: RequestInit = {};
      if (signal !== undefined) init.signal = signal;
      const out = await request<{ data: T }>(
        `/api/v1/public/records/${ref}/${encodeURIComponent(id)}`,
        init,
        codeHeader(options?.code),
      );
      return out.data;
    },

    /**
     * One record with the reductions its order took, as the save that priced
     * it said them: for an order whose price an add-on lowers (a receipt page
     * opened again). `applied` is null where nothing is told of them.
     */
    async getPriced<T = Row>(ref: string, id: string, signal?: AbortSignal, options?: { code?: string }): Promise<{ data: T; applied: AppliedReduction[] | null }> {
      const init: RequestInit = {};
      if (signal !== undefined) init.signal = signal;
      const out = await request<{ data: T; applied?: AppliedReduction[] }>(`/api/v1/public/records/${ref}/${encodeURIComponent(id)}`, init, codeHeader(options?.code));
      return { data: out.data, applied: out.applied ?? null };
    },

    async create<T = Row>(ref: string, values: Row) {
      return (await insert<T>(ref, values)).data;
    },

    async createWithRank<T = Row>(ref: string, values: Row) {
      const out = await insert<T>(ref, values);
      return { data: out.data, rank: typeof out.rank === 'number' ? out.rank : null, link: linkOf(out.link) };
    },

    async update<T = Row>(ref: string, id: string, values: Row, options?: { expect?: { total: string } }) {
      const out = await request<{ data: T }>(
        `/api/v1/public/records/${ref}/${encodeURIComponent(id)}`,
        { method: 'PATCH', body: JSON.stringify(options?.expect === undefined ? { values } : { values, expect: options.expect }) },
      );
      return out.data;
    },

    async createTree<T = Row>(ref: string, write: { values: Row; children?: TreeRows; expect?: { total: string }; replaces?: string }) {
      const out = await withProof('write', ref, (proof) =>
        request<{ data: T; children?: Record<string, TreeReplyRow[]>; rank?: number; replayed?: true; link?: WireLink; applied?: AppliedReduction[]; told?: ToldOfCode[]; payment?: DecidedPayment; payUrl?: string }>(
          `/api/v1/public/records/${ref}`,
          { method: 'POST', body: JSON.stringify(write) },
          proof,
        ),
      );
      return {
        data: out.data,
        children: out.children ?? {},
        rank: typeof out.rank === 'number' ? out.rank : null,
        replayed: out.replayed === true,
        link: linkOf(out.link),
        applied: out.applied ?? [],
        told: out.told ?? [],
        payment: out.payment ?? null,
        payUrl: out.replayed === true ? null : (out.payUrl ?? null),
      };
    },

    async quote<T = Row>(ref: string, write: { values: Row; children?: TreeRows }) {
      const out = await request<Partial<Quote<T>> & { data: T }>(`/api/v1/public/records/${ref}/dry-run`, { method: 'POST', body: JSON.stringify(write) });
      return { data: out.data, children: out.children ?? {}, capacity: out.capacity ?? [], exact: out.exact !== false, nights: out.nights ?? [], postings: out.postings ?? [], applied: out.applied ?? [], told: out.told ?? [], payment: out.payment ?? null };
    },

    async quoteChange<T = Row>(ref: string, id: string, values: Row) {
      const out = await request<{ data: T; exact?: boolean; nights?: QuoteNight[]; children?: Record<string, { data: Row }[]>; postings?: QuotePosting[]; applied?: AppliedReduction[]; told?: ToldOfCode[] }>(
        `/api/v1/public/records/${ref}/${encodeURIComponent(id)}/dry-run`,
        { method: 'POST', body: JSON.stringify({ values }) },
      );
      return { data: out.data, exact: out.exact !== false, nights: out.nights ?? [], children: out.children ?? {}, postings: out.postings ?? [], applied: out.applied ?? [], told: out.told ?? [] };
    },

    async replace<T = Row>(ref: string, id: string, values: Row) {
      const out = await request<{ data: T }>(
        `/api/v1/public/records/${ref}/${encodeURIComponent(id)}`,
        { method: 'PUT', body: JSON.stringify({ values }) },
      );
      return out.data;
    },

    async remove(ref: string, id: string) {
      await request<{ data: Record<string, never> }>(`/api/v1/public/records/${ref}/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },

    async batch(ref: string, rows: Row[]) {
      const out = await request<{ data: { count: number } }>(`/api/v1/public/records/${ref}/batch`, {
        method: 'POST',
        body: JSON.stringify({ rows }),
      });
      return { count: out.data.count };
    },

    async claim(match: Record<string, unknown>) {
      try {
        const out = await withProof('claim', null, (proof) =>
          request<{ data: { session: string; expiresAt: number } }>(
            '/api/v1/public/claim',
            { method: 'POST', body: JSON.stringify({ match }) },
            proof,
          ),
        );
        // A claim finds the person; only a code raises it to `verified`.
        holdSession({ token: out.data.session, level: 'lookup', expiresAt: out.data.expiresAt });
        return true;
      } catch (error) {
        /*
         * A failed claim is an ORDINARY outcome, not an exception — the visitor
         * mistyped something. Anything else still throws.
         *
         * The server cannot tell you WHICH factor was wrong and neither can
         * this: one code covers no match, several matches, a missing field and
         * an extra one, because anything finer turns a two-factor check into
         * two one-factor ones.
         */
        if (error instanceof PublicApiError && error.code === 'PUBLIC_CLAIM_NO_MATCH') return false;
        throw error;
      }
    },

    async requestCode(input: CodeRequest) {
      // Exactly the two shapes the server takes; it refuses any other key.
      const body = input.purpose === 'verify' ? { purpose: 'verify' } : { purpose: input.purpose, email: input.email };
      const out = await request<{ data: CodeSent }>('/api/v1/public/claim/code', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      return out.data;
    },

    async verifyCode(input) {
      const purpose = input.purpose ?? 'verify';
      let out: { data: { level: ClaimLevel; expiresAt: number; email?: string } };
      try {
        out = await request('/api/v1/public/claim/verify', {
          method: 'POST',
          body: JSON.stringify({ purpose, code: input.code }),
        });
      } catch (error) {
        // A mistyped code is an ordinary outcome, like a claim that does not
        // match; everything else — expired, locked — still throws.
        if (error instanceof PublicApiError && error.code === 'PUBLIC_CODE_WRONG') {
          const left = error.params['triesLeft'];
          return { ok: false, triesLeft: typeof left === 'number' ? left : 0 };
        }
        throw error;
      }
      const { level, expiresAt, email } = out.data;
      /*
       * An address change ends every session of the person, this one too, and
       * its reply's `expiresAt` is the moment it ended. Holding on to the
       * token would only turn the next request into a puzzling 401.
       */
      const ended = purpose === 'email-change' || expiresAt <= Date.now();
      if (ended) holdSession(null);
      else if (session !== null) holdSession({ token: session.token, level, expiresAt });
      return { ok: true, level, expiresAt, ended, ...(email === undefined ? {} : { email }) };
    },

    async requestLink(input) {
      const out = await withProof('claim', null, (proof) =>
        request<{ data: LinkRequested }>(
          '/api/v1/public/claim/link',
          { method: 'POST', body: JSON.stringify(input.lang === undefined ? { email: input.email } : { email: input.email, lang: input.lang }) },
          proof,
        ),
      );
      return out.data;
    },

    async peekLink(token) {
      try {
        const out = await request<{ data: { firstName: string } }>('/api/v1/public/claim/link/peek', {
          method: 'POST',
          body: JSON.stringify({ token }),
        });
        return out.data.firstName;
      } catch (error) {
        if (error instanceof PublicApiError && error.code === 'LINK_EXPIRED') return null;
        throw error;
      }
    },

    async openLink(token, opts) {
      try {
        const out = await request<{ data: { session: string; expiresAt: number; surface?: string; home?: string; device?: { token: string } } }>('/api/v1/public/claim/link/verify', {
          method: 'POST',
          body: JSON.stringify(opts?.remember === true ? { token, remember: true } : { token }),
        });
        keepDevice(out.data.device);
        holdSession({ token: out.data.session, level: 'verified', expiresAt: out.data.expiresAt });
        const { surface, home } = out.data;
        return { surface: typeof surface === 'string' && surface !== '' ? surface : 'main', home: typeof home === 'string' && home !== '' ? home : null };
      } catch (error) {
        if (error instanceof PublicApiError && error.code === 'LINK_EXPIRED') return false;
        throw error;
      }
    },

    async verifyLinkCode(input) {
      let out: { data: { session: string; expiresAt: number; device?: { token: string } } };
      try {
        out = await request('/api/v1/public/claim/link/verify', {
          method: 'POST',
          body: JSON.stringify(input.remember === true ? { email: input.email, code: input.code, remember: true } : { email: input.email, code: input.code }),
        });
      } catch (error) {
        if (error instanceof PublicApiError && error.code === 'PUBLIC_CODE_WRONG') {
          const left = error.params['triesLeft'];
          return { ok: false, triesLeft: typeof left === 'number' ? left : 0 };
        }
        throw error;
      }
      keepDevice(out.data.device);
      holdSession({ token: out.data.session, level: 'verified', expiresAt: out.data.expiresAt });
      return { ok: true, level: 'verified', expiresAt: out.data.expiresAt, ended: false };
    },

    async resume() {
      if (session !== null && session.expiresAt > Date.now() + 5_000) return true;
      // Read fresh each try: another tab may have renewed and kept a newer token.
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const device = deviceStore.get();
        if (device === null) return false;
        const res = await doFetch(`${baseUrl}/api/v1/public/session/renew`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${key}`, ...(options?.framed === true ? { 'x-adminium-framed': '1' } : {}) },
          body: JSON.stringify({ device }),
        });
        if (res.ok) {
          const out = (await res.json()) as { data: { session: string; expiresAt: number; device: { token: string } } };
          deviceStore.set(out.data.device.token);
          holdSession({ token: out.data.session, level: 'verified', expiresAt: out.data.expiresAt });
          return true;
        }
        if (res.status === 409) {
          await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
          continue;
        }
        if (res.status === 401) {
          deviceStore.set(null);
          const why = res.headers.get(SESSION_ENDED_HEADER);
          if (why === 'elsewhere' || why === 'forgotten' || why === 'ended' || why === 'reused') onSessionEnded?.(why);
          return false;
        }
        throw await errorOf(res);
      }
      return false;
    },

    async keepAlive() {
      if (session === null) return;
      await request('/api/v1/public/session/alive', { method: 'POST', body: JSON.stringify({}) });
    },

    async devices() {
      const out = await request<{ data: KeptDevice[] }>('/api/v1/public/session/devices');
      return out.data;
    },

    async endDevice(id) {
      await request(`/api/v1/public/session/devices/${encodeURIComponent(id)}`, { method: 'DELETE' });
    },

    async enrol(ref, id, input) {
      const out = await request<{ data: EnrolResult }>(`/api/v1/public/enrol/${encodeURIComponent(ref)}/${encodeURIComponent(String(id))}`, {
        method: 'POST',
        body: JSON.stringify({ way: input.way, ...(input.membership === undefined ? {} : { membership: input.membership }) }),
      });
      return out.data;
    },

    book: {
      async sheet(ref, session, opts) {
        return (await request<{ data: BookSheet }>(bookPath(ref, session), {}, bookFor(opts))).data;
      },
      async place(ref, session, input, opts) {
        const { way, id, spot, key: once, total } = input;
        const body = JSON.stringify({ key: once, ...(way === undefined ? {} : { way }), ...(id === undefined ? {} : { id }), ...(spot === undefined ? {} : { spot }), ...(total === undefined ? {} : { total }) });
        return (await request<{ data: Awaited<ReturnType<BookDoor['place']>> }>(bookPath(ref, session), { method: 'POST', body }, bookFor(opts))).data;
      },
      async cancel(ref, session, input, opts) {
        const body = JSON.stringify({ accept: input.accept, ...(input.reasonToShow === true ? { reasonToShow: true } : {}) });
        return (await request<{ data: Awaited<ReturnType<BookDoor['cancel']>> }>(`${bookPath(ref, session)}/cancel`, { method: 'POST', body }, bookFor(opts))).data;
      },
      async mine(ref, opts) {
        return (await request<{ data: Awaited<ReturnType<BookDoor['mine']>> }>(`/api/v1/public/book/${encodeURIComponent(ref)}/mine`, {}, bookFor(opts))).data;
      },
      async wait(ref, session, opts) {
        return (await request<{ data: Awaited<ReturnType<BookDoor['wait']>> }>(`${bookPath(ref, session)}/wait`, { method: 'POST' }, bookFor(opts))).data;
      },
      async leave(ref, session, opts) {
        return (await request<{ data: Awaited<ReturnType<BookDoor['leave']>> }>(`${bookPath(ref, session)}/wait`, { method: 'DELETE' }, bookFor(opts))).data;
      },
      async me(ref, opts) {
        return (await request<{ data: Awaited<ReturnType<BookDoor['me']>> }>(`/api/v1/public/book/${encodeURIComponent(ref)}/me`, {}, bookFor(opts))).data;
      },
      async waiting(ref, opts) {
        return (await request<{ data: Awaited<ReturnType<BookDoor['waiting']>> }>(`/api/v1/public/book/${encodeURIComponent(ref)}/waiting`, {}, bookFor(opts))).data;
      },
    },

    async resendLink(token) {
      await withProof('claim', null, (proof) =>
        request<{ data: Record<string, never> }>('/api/v1/public/claim/link/resend', { method: 'POST', body: JSON.stringify({ token }) }, proof),
      );
    },

    async openShared(token) {
      try {
        const out = await request<{ data: { session: string; expiresAt: number; level?: ClaimLevel } }>('/api/v1/public/claim/token', {
          method: 'POST',
          body: JSON.stringify({ token }),
        });
        // A row's own link opens a verified session; a shared one a lookup.
        holdSession({ token: out.data.session, level: out.data.level === 'verified' ? 'verified' : 'lookup', expiresAt: out.data.expiresAt });
        return 'opened';
      } catch (error) {
        if (error instanceof PublicApiError && error.code === 'PUBLIC_REF_NOT_FOUND') return 'unknown';
        if (error instanceof PublicApiError && error.code === 'LINK_EXPIRED') return 'closed';
        throw error;
      }
    },

    async file(ref, id, column, signal) {
      return download(`/api/v1/public/files/${encodeURIComponent(ref)}/${encodeURIComponent(String(id))}/${encodeURIComponent(column)}`, signal);
    },

    async pictureLinks(ref, column, ids, signal) {
      if (ids.length === 0) return [];
      const out = await request<{ data: PublicPictureLink[] }>(`/api/v1/public/picture-links/${encodeURIComponent(ref)}`, { method: 'POST', body: JSON.stringify({ column, ids }), ...(signal === undefined ? {} : { signal }) });
      return out.data.map((one) => ({ ...one, url: `${baseUrl}${one.url}`, small: `${baseUrl}${one.small}` }));
    },

    async mediaLink(ref, id, column, signal) {
      const init: RequestInit = { method: 'POST', ...(signal === undefined ? {} : { signal }) };
      const out = await request<{ data: (Omit<PublicFileMediaLink, 'url' | 'kind'> & { kind?: 'file'; path: string }) | (Omit<PublicVideoMediaLink, 'url'> & { hlsUrl: string | null }) }>(
        `/api/v1/public/media/${encodeURIComponent(ref)}/${encodeURIComponent(String(id))}/${encodeURIComponent(column)}`,
        init,
      );
      if (out.data.kind === 'provider') {
        const { hlsUrl, ...video } = out.data;
        return { ...video, url: hlsUrl };
      }
      // A server before 0.4.8 says no kind: its links are all files.
      const { path, kind: _kind, ...rest } = out.data;
      return { kind: 'file', url: `${baseUrl}/api/v1${path}`, ...rest };
    },

    async saveMediaPositions(positions, signal) {
      await request('/api/v1/public/media/positions', { method: 'PUT', body: JSON.stringify({ positions }), ...(signal === undefined ? {} : { signal }) });
    },

    async mediaPositions(ref, ids, signal) {
      if (ids.length === 0) return [];
      const query = new URLSearchParams({ ref, rowIds: ids.map(String).join(',') });
      const out = await request<{ data: { positions: (PublicMediaPosition & { updatedAt: number })[] } }>(`/api/v1/public/media/positions?${query.toString()}`, signal === undefined ? {} : { signal });
      return out.data.positions;
    },

    async upload(ref, column, file, name, signal) {
      const query = new URLSearchParams({ ref, column, ...(name === undefined ? {} : { name }) });
      return sendFile(`/api/v1/public/uploads?${query.toString()}`, file, signal);
    },

    async addOnSettings(addOnKey, signal) {
      const init: RequestInit = {};
      if (signal !== undefined) init.signal = signal;
      const out = await request<{ data: { settings: Record<string, unknown> } }>(`/api/v1/public/add-ons/${encodeURIComponent(addOnKey)}/settings`, init);
      return out.data.settings;
    },

    async signedInAs(signal) {
      if (session === null) return null;
      const init: RequestInit = {};
      if (signal !== undefined) init.signal = signal;
      const out = await request<{ data: { level?: unknown; surface?: unknown; email?: unknown } | null }>('/api/v1/public/session', init);
      if (out.data === null) return null;
      const { level, surface, email } = out.data;
      return {
        level: level === 'lookup' ? 'lookup' : 'verified',
        surface: typeof surface === 'string' && surface !== '' ? surface : 'main',
        email: typeof email === 'string' && email !== '' ? email : null,
      };
    },

    async signOut() {
      const device = deviceStore.get();
      // Signed out here: the device kept signed in here is forgotten too, and ended on the server.
      deviceStore.set(null);
      if (session === null) return;
      try {
        await request('/api/v1/public/session', device === null ? { method: 'DELETE' } : { method: 'DELETE', body: JSON.stringify({ device }) });
      } finally {
        // Dropped locally whatever the server said: a visitor who clicked sign
        // out must not still be holding a session because a request failed.
        holdSession(null);
      }
    },

    async signOutEverywhere() {
      await request('/api/v1/public/session/revoke-all', { method: 'POST', body: JSON.stringify({}) });
      deviceStore.set(null);
      holdSession(null);
    },

    async downloadMyData(signal) {
      return download('/api/v1/public/account/data', signal);
    },

    async forgetMe(answer) {
      const out = await request<{ data: ForgetMeResult }>('/api/v1/public/account', { method: 'DELETE', ...(answer === undefined ? {} : { body: JSON.stringify({ choice: answer.choice }) }) });
      deviceStore.set(null);
      holdSession(null);
      return out.data;
    },

    async newLink(ref, id) {
      await request(`/api/v1/public/records/${ref}/${encodeURIComponent(String(id))}/new-link`, { method: 'POST', body: JSON.stringify({}) });
    },

    adoptSession(next) {
      ended = null;
      holdSession({ token: next.token, level: next.level ?? 'verified', expiresAt: next.expiresAt });
    },

    sessionEnded() {
      return ended;
    },

    isClaimed() {
      return session !== null;
    },

    session() {
      return session === null ? null : { token: session.token, level: session.level, expiresAt: session.expiresAt };
    },

    async assertRefs(required) {
      const config = await client.config();
      const missing: string[] = [];
      for (const [ref, columns] of Object.entries(required)) {
        const found = config.refs[ref];
        if (found === undefined) {
          missing.push(`${ref} (no such resource in the scope)`);
          continue;
        }
        for (const column of columns) {
          if (!found.expose.includes(column)) missing.push(`${ref}.${column}`);
        }
      }
      if (missing.length > 0) {
        throw new PublicApiError(
          'PUBLIC_REF_NOT_FOUND',
          404,
          `the live scope does not expose: ${missing.join(', ')}. ` +
            'Widen it in Admin → Public API, or stop reading these.',
        );
      }
    },

    payments: {
      async available(signal?: AbortSignal) {
        const out = await request<{ data: { online: boolean; test?: boolean } }>('/api/v1/public/payments/available', signal === undefined ? {} : { signal });
        return { online: out.data.online === true, ...(out.data.test === true ? { test: true as const } : {}) };
      },
      // Starting a payment always owes a visitor's key a proof: solved first, never tried without.
      async start(ref: string, id: string) {
        const proof = humanCheck === false ? {} : { [PROOF_HEADER]: await prove('pay-start') };
        const out = await request<{ data: { payUrl: string } }>('/api/v1/public/payments/start', { method: 'POST', body: JSON.stringify({ ref, id }) }, proof);
        return { payUrl: out.data.payUrl };
      },
      async state(ref: string, id: string, signal?: AbortSignal) {
        const query = new URLSearchParams({ ref, id }).toString();
        const out = await request<{ data: { state: PublicPaymentState['state']; test?: boolean } }>(`/api/v1/public/payments/state?${query}`, signal === undefined ? {} : { signal });
        return { state: out.data.state, ...(out.data.test === true ? { test: true as const } : {}) };
      },
      async withdraw(ref: string, id: string | number, input: { legal?: { name?: string; email?: string; language?: string } } = {}) {
        const out = await request<{ data: { withdrawal: Row; refund: string | null } }>(`/api/v1/public/records/${encodeURIComponent(ref)}/${encodeURIComponent(String(id))}/withdraw`, {
          method: 'POST',
          body: JSON.stringify(input.legal === undefined ? {} : { legal: input.legal }),
        });
        return out.data;
      },
    },

    texts: {
      async ready(signal?: AbortSignal) {
        const out = await request<{ data: { ready: boolean } }>('/api/v1/public/texts', signal === undefined ? {} : { signal });
        return out.data.ready === true;
      },
      async standing(signal?: AbortSignal) {
        const out = await request<{ data: PublicTextStanding }>('/api/v1/public/texts/standing', signal === undefined ? {} : { signal });
        return out.data;
      },
    },

    memberships: (() => {
      const base = '/api/v1/public/memberships';
      const tableQuery = (members: string | undefined) => (members === undefined ? '' : `?${new URLSearchParams({ members }).toString()}`);
      const signalled = (signal?: AbortSignal): RequestInit => (signal === undefined ? {} : { signal });
      const post = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) });
      const act = async (path: string, body: Record<string, unknown>) => ({ url: (await request<{ data: { url: string | null } }>(`${base}/${path}`, post(body))).data.url });
      const memberships: PublicMemberships = {
        async available(options) {
          const data = (await request<{ data: { plans: PublicMembershipPlan[]; ways: PublicMembershipWays; ukRules?: boolean } }>(`${base}/available${tableQuery(options?.members)}`, signalled(options?.signal))).data;
          // An Adminium before 0.4.3 says nothing of the UK rules: read as not applying.
          return { ...data, ukRules: data.ukRules === true };
        },
        // Joining always owes a visitor's key a proof: solved first, never tried without.
        async start(input) {
          const proof = humanCheck === false ? {} : { [PROOF_HEADER]: await prove('pay-start') };
          return (await request<{ data: { id: string; next: 'page' | 'trialing' | 'scheduled'; url: string | null; startsAt?: string | null } }>(`${base}/start`, post(input), proof)).data;
        },
        async mine(options) {
          return (await request<{ data: { member: boolean; memberships: PublicMembership[] } }>(`${base}/mine${tableQuery(options?.members)}`, signalled(options?.signal))).data;
        },
        pay: (id) => act('pay', { id }),
        cancel: (id, options) => act('cancel', { id, ...(options?.locale === undefined ? {} : { locale: options.locale }) }),
        undoCancel: (id) => act('undo-cancel', { id }),
        manage: (id, options) => act('manage', { id, ...(options?.locale === undefined ? {} : { locale: options.locale }) }),
        change: (id, plan, when) => act('change', { id, plan, when }),
        async preview(id, plan) {
          return (await request<{ data: PublicMembershipPreview }>(`${base}/preview`, post({ id, plan }))).data;
        },
        join: (id, options) => act('join', { id, ...(options?.locale === undefined ? {} : { locale: options.locale }) }),
        async withdraw(id) {
          const { url, refund, pending } = (await request<{ data: { url: string | null; refund?: string | null; pending?: boolean } }>(`${base}/withdraw`, post({ id }))).data;
          return { url, ...(refund === undefined ? {} : { refund }), ...(pending === undefined ? {} : { pending }) };
        },
        acceptPrice: (id) => act('accept-price', { id }),
        async previewPause(id, periods) {
          return (await request<{ data: PublicMembershipPauseTerms }>(`${base}/pause-preview`, post({ id, ...(periods === undefined ? {} : { periods }) }))).data;
        },
        pause: (id, terms) => act('pause', { id, periods: terms.periods, quote: terms.quote }),
        payPause: (id) => act('pause', { id }),
        resume: (id) => act('resume', { id }),
        async cancelForm(input) {
          return (await withProof('claim', null, (proof) => request<{ data: PublicCancelFormReceipt }>(`${base}/cancel-form`, post(input), proof))).data;
        },
      };
      return memberships;
    })(),

    family: ((): PublicFamily => {
      const base = '/api/v1/public';
      const send = async <T>(path: string, input: Record<string, unknown> = {}): Promise<T> => (await request<{ data: T }>(`${base}${path}`, { method: 'POST', body: JSON.stringify(input) })).data;
      const move = (link: string, verb: string) => send<PublicGuardianLink>(`/guardians/${encodeURIComponent(link)}/${verb}`);
      return {
        async age(options) {
          const query = options?.for === undefined ? '' : `?${new URLSearchParams({ for: options.for }).toString()}`;
          return (await request<{ data: { age: 'minor' | 'of-age' | 'unknown'; asks: boolean } }>(`${base}/age${query}`, options?.signal === undefined ? {} : { signal: options.signal })).data;
        },
        giveBirthDate: (born, options) => send('/age', { born, ...(options?.for === undefined ? {} : { for: options.for }) }),
        async links(signal) {
          return (await request<{ data: { following: PublicGuardianLink[]; followedBy: PublicGuardianLink[] } }>(`${base}/guardians`, signal === undefined ? {} : { signal })).data;
        },
        prove: (link) => move(link, 'prove'),
        accept: (link) => move(link, 'accept'),
        end: (link) => move(link, 'end'),
        addChild: (input) => send('/guardians/children', { name: input.name, born: input.born }),
        inviteLogin: (child, email) => send(`/guardians/children/${encodeURIComponent(child)}/login`, { email }),
        takeBackLogin: async (child) => (await request<{ data: { takenBack: true } }>(`${base}/guardians/children/${encodeURIComponent(child)}/login`, { method: 'DELETE' })).data,
        invite: (input) => send('/guardians/invites', { ...input }),
      };
    })(),

    passes: {
      async of(id, options) {
        const query = options?.for === undefined ? '' : `?${new URLSearchParams({ for: options.for }).toString()}`;
        return (await request<{ data: PublicPass }>(`/api/v1/public/passes/${encodeURIComponent(String(id))}${query}`, options?.signal === undefined ? {} : { signal: options.signal })).data;
      },
      async enter(value, sign) {
        return (await request<{ data: PublicEntry }>('/api/v1/public/passes/enter', { method: 'POST', body: JSON.stringify({ value, ...(sign === undefined ? {} : { sign }) }) })).data;
      },
    } satisfies PublicPasses,

    health: {
      async mine(options) {
        const query = options?.for === undefined ? '' : `?${new URLSearchParams({ for: options.for }).toString()}`;
        return (await request<{ data: PublicHealthState }>(`/api/v1/public/health${query}`, options?.signal === undefined ? {} : { signal: options.signal })).data;
      },
      async answer(input) {
        return (await request<{ data: { state: 'waiting' | 'kept'; version: number } }>('/api/v1/public/health', { method: 'PUT', body: JSON.stringify(input) })).data;
      },
      async agree(input) {
        return (await request<{ data: { state: 'waiting' | 'kept'; version: number } }>('/api/v1/public/health/agree', { method: 'POST', body: JSON.stringify(input) })).data;
      },
      async confirm(input) {
        return (await request<{ data: { state: 'waiting' | 'kept'; version: number } }>('/api/v1/public/health/confirm', { method: 'POST', body: JSON.stringify(input) })).data;
      },
      async withdraw(options) {
        const query = options?.for === undefined ? '' : `?${new URLSearchParams({ for: options.for }).toString()}`;
        return (await request<{ data: { withdrawn: boolean } }>(`/api/v1/public/health${query}`, { method: 'DELETE' })).data;
      },
    } satisfies PublicHealth,

    proofs: {
      async state(table, id, signal) {
        return (await request<{ data: PublicProofState }>(`/api/v1/public/proofs/${encodeURIComponent(table)}/${encodeURIComponent(String(id))}`, signal === undefined ? {} : { signal })).data;
      },
      async give(table, id, file, signal) {
        // Their session is the check: no human proof is owed.
        const init: RequestInit = { method: 'POST', body: file, ...(signal === undefined ? {} : { signal }) };
        return (await request<{ data: PublicProofState }>(`/api/v1/public/proofs/${encodeURIComponent(table)}/${encodeURIComponent(String(id))}`, init, { 'content-type': file.type === '' ? 'application/octet-stream' : file.type })).data;
      },
      async takeBack(table, id) {
        return (await request<{ data: PublicProofState }>(`/api/v1/public/proofs/${encodeURIComponent(table)}/${encodeURIComponent(String(id))}`, { method: 'DELETE' })).data;
      },
    } satisfies PublicProofs,

    desk: (() => {
      const base = '/api/v1/public/desk';
      const signalled = (signal?: AbortSignal): RequestInit => (signal === undefined ? {} : { signal });
      const post = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) });
      const at = (code: string) => `${base}/requests/${encodeURIComponent(code)}`;
      const query = (q: Record<string, string | undefined>) => {
        const p = new URLSearchParams();
        for (const [name, value] of Object.entries(q)) if (value !== undefined) p.set(name, value);
        const text = p.toString();
        return text === '' ? '' : `?${text}`;
      };
      const desk: PublicDesk = {
        async requests(signal) {
          return (await request<{ data: PublicDeskRequest[] }>(`${base}/requests`, signalled(signal))).data;
        },
        async request(code, signal) {
          try {
            return (await request<{ data: { request: PublicDeskRequest; messages: PublicDeskMessage[] } }>(at(code), signalled(signal))).data;
          } catch (error) {
            if (error instanceof PublicApiError && error.code === 'PUBLIC_REF_NOT_FOUND') return null;
            throw error;
          }
        },
        async reply(code, input) {
          return (await request<{ data: { code: string | null; followsUp: string | null; created: boolean } }>(`${at(code)}/reply`, post(input))).data;
        },
        async solve(code) {
          return (await request<{ data: { state: string } }>(`${at(code)}/solve`, { method: 'POST' })).data;
        },
        async reopen(code) {
          return (await request<{ data: { state: string } }>(`${at(code)}/reopen`, { method: 'POST' })).data;
        },
        async send(form) {
          try {
            // A guest proves a person sent it; a signed-in customer owes nothing, and the server says which.
            const out = await withProof('write', DESK_FORM, (proof) =>
              request<{ data: { code: string | null; created: boolean; waitsForConfirm: boolean } }>(`${base}/requests`, post(form), proof),
            );
            return { ok: true, ...out.data };
          } catch (error) {
            const reason = error instanceof PublicApiError ? error.params['reason'] : undefined;
            if (typeof reason === 'string' && (DESK_FORM_REFUSALS as readonly string[]).includes(reason)) return { ok: false, reason: reason as PublicDeskFormRefusal };
            throw error;
          }
        },
        async confirmAgain(retryKey) {
          await request<{ data: Record<string, never> }>(`${base}/requests/confirm-again`, post({ retryKey }));
        },
        async withdraw(retryKey) {
          return (await request<{ data: { withdrawn: boolean } }>(`${base}/requests/withdraw`, post({ retryKey }))).data.withdrawn === true;
        },
        async search(q, options) {
          return (await request<{ data: PublicDeskArticle[] }>(`${base}/help/search${query({ q, language: options?.language })}`, signalled(options?.signal))).data;
        },
        async popular(options) {
          return (await request<{ data: PublicDeskArticle[] }>(`${base}/help/popular${query({ language: options?.language })}`, signalled(options?.signal))).data;
        },
        async peekConfirm(token) {
          try {
            await request('/api/v1/public/claim/row-confirm/peek', post({ token }));
            return true;
          } catch (error) {
            if (error instanceof PublicApiError && error.code === 'LINK_EXPIRED') return false;
            throw error;
          }
        },
        async confirm(token) {
          return (await desk.confirmAndOpen(token)) !== null;
        },
        async confirmAndOpen(token) {
          try {
            const out = await request<{ data: { confirmed: true; request?: PublicDeskOpened } }>('/api/v1/public/claim/row-confirm/take', post({ token }));
            return { request: out.data.request ?? null };
          } catch (error) {
            if (error instanceof PublicApiError && error.code === 'LINK_EXPIRED') return null;
            throw error;
          }
        },
        async uploadFile(file, options) {
          return sendFile(`${base}/files${query({ name: options?.name })}`, file, options?.signal);
        },
        async file(code, id, signal) {
          return download(`${at(code)}/files/${encodeURIComponent(id)}`, signal);
        },
        async helpFile(id, signal) {
          return download(`${base}/help/files/${encodeURIComponent(id)}`, signal);
        },
        async renewLink(code) {
          await withProof('claim', DESK_RENEW, (proof) => request<{ data: Record<string, never> }>('/api/v1/public/claim/row-link/renew', post({ code }), proof));
        },
      };
      return desk;
    })(),

    documents: {
      list: (async (options?: AbortSignal | DocumentListOptions) => {
        const paged = options !== undefined && !isSignal(options);
        const signal = paged ? options.signal : options;
        const init: RequestInit = {};
        if (signal !== undefined) init.signal = signal;
        const p = new URLSearchParams();
        if (paged) {
          if (options.ref !== undefined) p.set('ref', options.ref);
          if (options.id !== undefined) p.set('id', String(options.id));
          if (options.kind !== undefined) p.set('kind', options.kind);
          if (options.limit !== undefined) p.set('limit', String(options.limit));
          if (options.cursor !== undefined) p.set('cursor', options.cursor);
        }
        const query = p.toString();
        const out = await send<{ data: PublicDocument[] }>(`/api/v1/public/documents${query === '' ? '' : `?${query}`}`, init);
        return paged ? { data: out.body.data, next: out.headers.get('x-next-cursor') } : out.body.data;
      }) as PublicDocuments['list'],

      async get(id: string, signal?: AbortSignal) {
        const init: RequestInit = {};
        if (signal !== undefined) init.signal = signal;
        const out = await request<{ data: PublicDocument }>(
          `/api/v1/public/documents/${encodeURIComponent(id)}`,
          init,
        );
        return out.data;
      },

      async render(input) {
        // 201 is a new document; 200 the one already drawn for this row, unchanged since.
        const out = await send<{ data: PublicDocument }>('/api/v1/public/documents/render', {
          method: 'POST',
          body: JSON.stringify(input),
        });
        return { ...out.body.data, reused: out.status === 200 };
      },

      async email(id: string) {
        // No body. The address is the session's, and there is nothing else to
        // decide — see the interface.
        const out = await request<{ data: PublicDocument }>(
          `/api/v1/public/documents/${encodeURIComponent(id)}/email`,
          { method: 'POST' },
        );
        return out.data;
      },

      contentUrl(id: string, format?: 'xml') {
        /*
         * A URL rather than the bytes, because the browser fetches this one:
         * the response is `attachment` + `nosniff` and belongs in a link, not
         * in memory. It carries no key — the route reads the session header,
         * which a plain navigation does NOT send, so this is for a fetch or a
         * download the app makes itself.
         */
        return `${baseUrl}/api/v1/public/documents/${encodeURIComponent(id)}/content${format === undefined ? '' : `?format=${format}`}`;
      },
    },
  };

  return client;
}

/* ------------------------------------------------------------------ time */

/**
 * The tenant's calendar day for an API timestamp, as `YYYY-MM-DD`.
 *
 * Uses `Intl` with an explicit `timeZone`, which is the only way to get this
 * right without a date library. `en-CA` because its short date format is
 * already ISO order — a small trick, and the alternative is assembling parts by
 * hand for no benefit.
 */
export function toTenantDay(iso: string, timezone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(iso));
}

/** Minutes since midnight in the tenant's zone. */
export function toTenantMinutes(iso: string, timezone: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(iso));
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  // `en-GB` renders midnight as 24 in some ICU versions; normalise it.
  return (hour % 24) * 60 + minute;
}

/**
 * The instant a tenant-local wall time names, as an ISO string — the inverse
 * of {@link toTenantDay} and {@link toTenantMinutes}. A guest picks "7 pm on
 * Friday" on the venue's calendar; this is what the API is sent, whatever
 * zone the guest's own device is in.
 *
 * A time the clocks skip in spring reads as the hour after; one they pass
 * twice in autumn, as the first.
 */
export function fromTenantLocal(day: string, minutes: number, timezone: string): string {
  const naive = Date.parse(`${day}T00:00:00Z`) + Math.round(minutes) * 60_000;
  const offsetAt = (instant: number): number => {
    const localDay = toTenantDay(new Date(instant).toISOString(), timezone);
    const localMinutes = toTenantMinutes(new Date(instant).toISOString(), timezone);
    return (Date.parse(`${localDay}T00:00:00Z`) + localMinutes * 60_000 - Math.floor(instant / 60_000) * 60_000) / 60_000;
  };
  // The offsets either side of the day: equal on most days; across a clock
  // change, each names one reading of the wall time.
  const readings = [naive - offsetAt(naive - 43_200_000) * 60_000, naive - offsetAt(naive + 43_200_000) * 60_000];
  const exact = readings.filter(
    (instant) =>
      toTenantDay(new Date(instant).toISOString(), timezone) === day &&
      toTenantMinutes(new Date(instant).toISOString(), timezone) === Math.round(minutes),
  );
  // Twice in autumn: the first. Never in spring: the earlier offset, an hour on.
  return new Date(exact.length > 0 ? Math.min(...exact) : readings[0]!).toISOString();
}

/**
 * Is a zone a real, canonical IANA name?
 *
 * `new Intl.DateTimeFormat({ timeZone })` does NOT throw for legacy aliases —
 * it remaps them. `BST` resolves to `Asia/Dhaka`, six hours from the British
 * Summer Time somebody meant; `EST` resolves to a zone that never observes
 * daylight saving. So membership in the canonical list is the test, and the
 * server refuses a scope that fails it.
 */
/**
 * Format a money value the API returned, in the tenant's currency.
 *
 * The value is a STRING because `numeric` serializes as one — parsing it to a
 * float here would reintroduce the rounding the string exists to avoid, so it
 * is parsed once, at the last moment, for display only. Never do arithmetic on
 * the result.
 */
export function formatTenantMoney(
  value: string | number,
  currency: string | null,
  locale?: string,
): string {
  const amount = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(amount)) return String(value);
  if (currency === null) {
    // No currency in the scope: render the number and let the caller decide.
    return new Intl.NumberFormat(locale).format(amount);
  }
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount);
}

export function isCanonicalTimeZone(timezone: string): boolean {
  if (timezone.toUpperCase() === 'UTC') return true;
  const supported =
    typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [];
  if (supported.length === 0) return timezone.includes('/');
  return supported.includes(timezone);
}

/* ----------------------------------------------------------- human check */

const bookPath = (ref: string, session: string | number): string => `/api/v1/public/book/${encodeURIComponent(ref)}/${encodeURIComponent(String(session))}`;
const bookFor = (opts: BookFor | undefined): Record<string, string> => (opts?.for === undefined ? {} : { 'x-adminium-public-for': String(opts.for) });

/** What a proof is asked for: a create, a claim, or one file uploaded. */
export type ProofPurpose = 'write' | 'claim' | 'upload' | 'pay-start';

/** A challenge, as `GET /public/challenge` hands it out. */
export interface ProofChallenge {
  /** Sent back as `x-adminium-proof: <id>.<nonce>`. */
  id: string;
  salt: string;
  /** Leading zero bits `sha256(salt + nonce)` must start with. */
  difficulty: number;
  /** Epoch ms. Two minutes after it was handed out. */
  expiresAt: number;
}

interface ProofKernel {
  sha256: (input: string | Uint8Array) => Uint8Array;
  leadingZeroBits: (bytes: Uint8Array) => number;
  search: (salt: string, difficulty: number, start: number, count: number) => string | null;
}

/**
 * The work, as one function that reaches for nothing outside itself.
 *
 * Self-contained because it is shipped twice: called here, and turned back
 * into source text for the worker. A helper it named from outside would be
 * missing in the worker, which has only what the text carries. That is also
 * why the SHA-256 is written out rather than taken from `crypto.subtle`: that
 * one is async, and a promise per attempt makes the ~65,000 attempts of a
 * sixteen-bit proof many times slower than hashing them straight through.
 *
 * A bundler told to keep function names (esbuild's `keepNames`) wraps each
 * inner function in a helper of its own, which the worker's text does not
 * carry. That worker then fails to start and the search runs on the page
 * instead — slower, never wrong.
 */
function proofKernel(): ProofKernel {
  const K = new Int32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const W = new Int32Array(64);
  const encoder = new TextEncoder();

  const sha256 = (input: string | Uint8Array): Uint8Array => {
    const bytes = typeof input === 'string' ? encoder.encode(input) : input;
    // The message, a 1 bit, zeros, and its length in bits as 64 big-endian
    // bits, filling a whole number of 64-byte blocks.
    const padded = new Uint8Array((((bytes.length + 8) >> 6) + 1) * 64);
    padded.set(bytes);
    padded[bytes.length] = 0x80;
    const view = new DataView(padded.buffer);
    view.setUint32(padded.length - 8, Math.floor(bytes.length / 0x20000000));
    view.setUint32(padded.length - 4, (bytes.length * 8) >>> 0);

    const H = new Int32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
    for (let offset = 0; offset < padded.length; offset += 64) {
      for (let i = 0; i < 16; i += 1) W[i] = view.getInt32(offset + i * 4);
      for (let i = 16; i < 64; i += 1) {
        const w15 = W[i - 15]!;
        const w2 = W[i - 2]!;
        const s0 = ((w15 >>> 7) | (w15 << 25)) ^ ((w15 >>> 18) | (w15 << 14)) ^ (w15 >>> 3);
        const s1 = ((w2 >>> 17) | (w2 << 15)) ^ ((w2 >>> 19) | (w2 << 13)) ^ (w2 >>> 10);
        W[i] = (W[i - 16]! + s0 + W[i - 7]! + s1) | 0;
      }
      let a = H[0]!, b = H[1]!, c = H[2]!, d = H[3]!, e = H[4]!, f = H[5]!, g = H[6]!, h = H[7]!;
      for (let i = 0; i < 64; i += 1) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const t1 = (h + S1 + ((e & f) ^ (~e & g)) + K[i]! + W[i]!) | 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const t2 = (S0 + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        h = g;
        g = f;
        f = e;
        e = (d + t1) | 0;
        d = c;
        c = b;
        b = a;
        a = (t1 + t2) | 0;
      }
      H[0] = (H[0]! + a) | 0;
      H[1] = (H[1]! + b) | 0;
      H[2] = (H[2]! + c) | 0;
      H[3] = (H[3]! + d) | 0;
      H[4] = (H[4]! + e) | 0;
      H[5] = (H[5]! + f) | 0;
      H[6] = (H[6]! + g) | 0;
      H[7] = (H[7]! + h) | 0;
    }
    const out = new Uint8Array(32);
    const outView = new DataView(out.buffer);
    for (let i = 0; i < 8; i += 1) outView.setInt32(i * 4, H[i]!);
    return out;
  };

  const leadingZeroBits = (bytes: Uint8Array): number => {
    let bits = 0;
    for (const byte of bytes) {
      if (byte !== 0) return bits + Math.clz32(byte) - 24;
      bits += 8;
    }
    return bits;
  };

  // The nonce is the counter in lowercase base 36 — the only spelling the
  // server's header pattern accepts.
  const search = (salt: string, difficulty: number, start: number, count: number): string | null => {
    for (let n = start; n < start + count; n += 1) {
      const nonce = n.toString(36);
      if (leadingZeroBits(sha256(salt + nonce)) >= difficulty) return nonce;
    }
    return null;
  };

  return { sha256, leadingZeroBits, search };
}

const kernel = /* @__PURE__ */ proofKernel();

/** SHA-256 of a string (as UTF-8) or of bytes, synchronously. */
export const sha256: (input: string | Uint8Array) => Uint8Array = kernel.sha256;

/** How many zero bits a hash starts with. */
export const leadingZeroBits: (bytes: Uint8Array) => number = kernel.leadingZeroBits;

/**
 * What the worker runs: the kernel, rebuilt from its own text, searching from
 * zero until it finds a nonce. Built as a string so that no bundler has to be
 * told about a worker file.
 */
export function proofWorkerSource(): string {
  return (
    `const kernel = (${proofKernel.toString()})();\n` +
    'self.onmessage = (event) => {\n' +
    '  const { salt, difficulty } = event.data;\n' +
    '  self.postMessage(kernel.search(salt, difficulty, 0, Number.MAX_SAFE_INTEGER));\n' +
    '};\n'
  );
}

/** Attempts between yields on the main thread: a few milliseconds of work on a phone. */
const CHUNK = 2_000;

/** The search off the main thread, or null where there is no worker to be had. */
function solveInWorker(challenge: ProofChallenge): Promise<string> | null {
  if (typeof Worker !== 'function' || typeof Blob !== 'function' || typeof URL.createObjectURL !== 'function') {
    return null;
  }
  let url: string | null = null;
  let worker: Worker;
  try {
    url = URL.createObjectURL(new Blob([proofWorkerSource()], { type: 'text/javascript' }));
    worker = new Worker(url);
  } catch {
    // A page whose CSP refuses `blob:` workers throws here, in some browsers.
    if (url !== null) URL.revokeObjectURL(url);
    return null;
  }
  const done = (): void => {
    worker.terminate();
    if (url !== null) URL.revokeObjectURL(url);
  };
  return new Promise((resolve, reject) => {
    worker.onmessage = (event: MessageEvent<unknown>) => {
      done();
      resolve(String(event.data));
    };
    // …and fires this instead, in others.
    worker.onerror = (event: ErrorEvent) => {
      event.preventDefault();
      done();
      reject(new Error('the proof worker could not run'));
    };
    worker.postMessage({ salt: challenge.salt, difficulty: challenge.difficulty });
  });
}

/**
 * Find the nonce a challenge asks for.
 *
 * In a Web Worker where there is one, so the page stays responsive through
 * the second a cheap phone spends on it. Where there is none — a test, a
 * server render, a CSP that refuses `blob:` workers — on this thread, in
 * small chunks that yield between them, so a click still lands meanwhile.
 */
export async function solveChallenge(challenge: ProofChallenge): Promise<string> {
  const offThread = solveInWorker(challenge);
  if (offThread !== null) {
    try {
      return await offThread;
    } catch {
      /* the worker would not run — do the work here instead */
    }
  }
  for (let start = 0; ; start += CHUNK) {
    const found = kernel.search(challenge.salt, challenge.difficulty, start, CHUNK);
    if (found !== null) return found;
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

/**
 * Where a remembered device's token is kept unless the page says otherwise
 * (LA13): `localStorage`, one entry per publishable key; memory where the
 * page has no storage (a worker, a test, storage switched off).
 */
export function defaultDeviceStore(publishableKey: string): DeviceStore {
  const name = `adminium.device.${publishableKey.slice(0, 24)}`;
  let memory: string | null = null;
  const storage = (): Storage | null => {
    try {
      return typeof globalThis.localStorage === 'undefined' ? null : globalThis.localStorage;
    } catch {
      return null;
    }
  };
  return {
    get() {
      const kept = storage();
      if (kept === null) return memory;
      try {
        return kept.getItem(name);
      } catch {
        return memory;
      }
    },
    set(token) {
      memory = token;
      const kept = storage();
      if (kept === null) return;
      try {
        if (token === null) kept.removeItem(name);
        else kept.setItem(name, token);
      } catch {
        // Full or refused: memory holds it for this page.
      }
    },
  };
}
