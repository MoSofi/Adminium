// SPDX-License-Identifier: MIT
/**
 * Zod schemas for the public namespace.
 *
 * Every `/api/` route must declare a schema or `buildServer` throws at boot
 * (`app.ts`), so these are load-bearing rather than documentation.
 *
 * ── THE WIRE CARRIES CODES, NOT PROSE ─────────────────────────────── The
 * error envelope here is `{ code, params }` with a developer-facing `message`
 * that is explicitly NOT for display. The frontend renders from its own
 * catalogue keyed by the code. That is what makes the localization constraint
 * free on this surface instead of deferred — there is no English on the wire
 * to translate later — and it avoids serving translation bundles to anonymous
 * callers, which `routes/i18n/index.ts` refuses in writing.
 */
import { SHOPPER_OPS } from '@adminium/manifest';
import { z } from 'zod';

import { calendarDay } from '../../crud/calendar-day.js';
import { PUBLIC_ACTIONS, PUBLIC_RESPONSE_SHAPES } from '../../public-api/scope.js';
import { rowValues } from '../../security/nul-bytes.js';

/** Mirrors `recordListQuery` (routes/data/schema.ts), narrowed for this surface. */
export const publicListQuery = z.object({
  /**
   * Present for shape-compatibility with the dashboard's list DSL and IGNORED:
   * the scope's `expose` set is the complete column list and a request cannot
   * widen it. Accepted rather than rejected so a generated client can share one
   * query builder across both surfaces.
   */
  select: z.string().max(2048).optional(),
  where: z.string().max(4096).optional(),
  q: z.string().max(256).optional(),
  order: z.string().max(256).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
  /** On a shopper's list that filters through another ref's rows: the conditions ONE of those rows must hold, in `where`'s grammar (AND only). */
  via: z.string().max(4096).optional(),
  offset: z.coerce.number().int().min(0).optional(),
  cursor: z.string().max(2048).optional(),
  // No `count`: the vocabulary is `none` and nothing else.
  /** Named only to be refused: a code a guest types is sent in the `x-adminium-code` header, never in a URL. */
  code: z.string().max(64).optional(),
});
export type PublicListQuery = z.infer<typeof publicListQuery>;

const day = calendarDay;

/**
 * What an availability read asks, in one of two forms, told apart by the
 * table's rule:
 *
 *  - a CAPACITY table (a restaurant): `date` and the `party` asking;
 *  - a BOOKING table (a clinic): the `kind` of visit, the `resource` — one
 *    person's key, or `any` — and either one `date` (every time of that day)
 *    or `from` + `days` (a strip of days, up to 31). `exclude` names a row the
 *    asker's own session reaches, so moving their visit is not blocked by it.
 *
 * One object rather than a union, because a querystring schema is one object;
 * the route refuses a mixture.
 */
export const publicAvailabilityQuery = z
  .object({
    date: day.optional(),
    party: z.coerce.number().int().min(1).max(1000).optional(),
    kind: z.string().min(1).max(200).optional(),
    resource: z.string().min(1).max(200).optional(),
    from: day.optional(),
    days: z.coerce.number().int().min(1).max(31).optional(),
    exclude: z.string().min(1).max(400).optional(),
    /** A limit's pools: the last day of a stay's nights (exclusive), the guests a room must sleep, how far to look for the earliest arrival. */
    to: day.optional(),
    guests: z.coerce.number().int().min(1).max(50).optional(),
    earliest: z.coerce.number().int().min(1).max(90).optional(),
    /** A parent limit: the rows under this value of the entry's `under` column — or several values, comma-separated — and how many a page wants. */
    under: z.string().min(1).max(2400).optional(),
    qty: z.coerce.number().int().min(1).max(50).optional(),
    /** A typed code that unlocks rows only it shows. */
    code: z.string().min(1).max(64).optional(),
  })
  .strict();
export type PublicAvailabilityQuery = z.infer<typeof publicAvailabilityQuery>;

/**
 * Each time of the day, free or full — or, for a strip of days, how many
 * times each day has free and whether it is open, full or closed. Nothing
 * more: no row, no name, no count per person.
 */
export const publicAvailabilityReply = z.object({
  data: z.union([
    // A paused time is a slot limit's with pauses; a released one says free or full only.
    z.array(z.object({ time: z.string(), state: z.enum(['free', 'full', 'paused']) })),
    z.array(z.object({ date: z.string(), open: z.number().int(), state: z.enum(['open', 'full', 'closed']), lastBookable: z.literal(true).optional() })),
    // A parent limit's rows (ticket types), and a night limit's pools (room types): `left` only when the entry shows it.
    z.array(z.object({ id: z.string(), state: z.enum(['on', 'soon', 'ended', 'soldout']), left: z.number().int().optional() })),
    z.array(
      z.object({ pool: z.string(), state: z.enum(['open', 'full', 'closed']), left: z.number().int().optional(), earliest: z.string().nullable().optional() }),
    ),
    // An entry answered by an add-on's stock words: each row asked about, in the order asked; `left` only where the owner shows it.
    z.array(z.object({ id: z.string(), state: z.enum(['in', 'low', 'out']), left: z.number().int().optional() })),
  ]),
  /** A night limit asked with `earliest`: the first arrival of the same length where any fitting pool is open. */
  earliest: z.string().nullable().optional(),
});

export const publicRefParams = z.object({
  ref: z.string().min(1).max(64),
});

export const publicRecordParams = z.object({
  ref: z.string().min(1).max(64),
  id: z.string().min(1).max(512),
});

/** `GET /public/legal/versions/:number`: one of the install's published versions. */
export const publicLegalVersionParams = z.object({ number: z.coerce.number().int().min(1).max(1_000_000) });

/**
 * `GET /public/legal` — the install's legal texts as its customers read them:
 * the newest published version (or the one asked for), each kind's text,
 * whose it is and the language it is written in, and the business they deal
 * with. No version yet: `version` null and no texts.
 */
export const publicLegalReply = z.object({
  data: z.object({
    version: z.number().int().nullable(),
    publishedAt: z.string().nullable(),
    // `language`: the language the text is written in (a BCP 47 tag): the one it was published in, else the server's own.
    texts: z.partialRecord(z.enum(['legal_notice', 'privacy', 'terms', 'withdrawal_info', 'accessibility']), z.object({ body: z.string(), source: z.enum(['own', 'server']), language: z.string() })),
    identity: z
      .object({
        name: z.string().optional(),
        address: z.string().optional(),
        email: z.string().optional(),
        phone: z.string().optional(),
        representative: z.string().optional(),
        vatId: z.string().optional(),
        register: z.string().optional(),
        profession: z.object({ title: z.string().optional(), chamber: z.string().optional(), state: z.string().optional(), rulesUrl: z.string().optional() }).optional(),
      })
      .nullable(),
  }),
});

/** One child table in `/public/config`, and the one level below it. */
const publicConfigGrandchild = z.object({ writable: z.array(z.string()), select: z.array(z.string()), max: z.number().int() });
const publicConfigChild = publicConfigGrandchild.extend({ children: z.record(z.string(), publicConfigGrandchild).optional() });

/** `GET /public/config` — what this key may do. Carries no rows. */
export const publicConfigReply = z.object({
  data: z.object({
    version: z.literal(1),
    side: z.enum(['staff', 'customer']),
    /** IANA zone. The client builds every day/minute conversion from this. */
    timezone: z.string(),
    /** The server's clock when this was answered (ISO): a page whose device clock is wrong still asks for the venue's today. */
    now: z.string(),
    /** ISO-4217, or null when this scope serves no money. */
    currency: z.string().nullable(),
    claim: z
      .object({
        /**
         * `email-link`: the person asks for a link by address and nothing
         * else opens a session. `token`: a shared link opens one row
         * (`POST /public/claim/token`).
         */
        strategy: z.enum(['lookup', 'email-code', 'external', 'email-link', 'token']),
        ref: z.string(),
        match: z.array(z.string()),
        /**
         * `email-code`: a found session can be raised to `verified` by a code
         * emailed to the person. `email-link`: sessions come only from a link.
         */
        verify: z.enum(['email-code', 'email-link']).optional(),
        /**
         * `email-link`: the page may offer "keep me signed in on this device"
         * (unticked), lasting at most `days` from the sign-in and `idleDays`
         * unused; a school may hold its devices to less.
         */
        remember: z.object({ days: z.number().int(), idleDays: z.number().int() }).optional(),
        /** What a person may answer as they delete their details: `DELETE /public/account` takes one of these names, and is refused without. */
        forgetChoices: z.array(z.string()).optional(),
      })
      .nullable(),
    /**
     * Whether this key may ask for a document to be drawn. Declared because
     * the serializer parses through this schema and drops what it does not
     * name — `publicConfigOf` returning a field is not enough to send it.
     */
    documents: z.object({ create: z.boolean() }),
    /** Where this key's pictures are asked for (`<base>/<ref>/<rowId>/<column>/<fileId>`); absent when it shows none. */
    pictures: z.string().optional(),
    /** Where this key's product assets are asked for (`<base>/<ref>/<rowId>/<column>/<fileId>`); absent when it serves none. */
    assets: z.string().optional(),
    /** Where this app's customer side is counted (`app:<key>`): what `pageSeen` names. Absent off a customer surface. */
    door: z.string().optional(),
    /** The ids of the app's modules that are on, on this key's install. Absent for a key of no app, or an app with no modules. */
    modules: z.array(z.string()).optional(),
    /** Present on the owner's preview of a surface (coming soon, or a look not live yet): never on a customer's read. */
    preview: z.literal(true).optional(),
    /** On the owner's preview only: where Studio keeps the legal texts of this install (the server's own address when it has no public one). */
    console: z.object({ legal: z.string() }).optional(),
    /**
     * The legal texts this key's install keeps with Adminium: whose (`scope`,
     * the install), the newest version's number, and — by ref — where a
     * create sends the number it showed. A ref not named takes none: send
     * nothing there. Absent for an app that keeps no legal texts here.
     */
    legal: z
      .object({
        scope: z.string(),
        version: z.number().int().nullable(),
        legalVersion: z.record(z.string(), z.string()).optional(),
      })
      .optional(),
    refs: z.record(
      z.string(),
      z.object({
        actions: z.array(z.enum(PUBLIC_ACTIONS)),
        expose: z.array(z.string()),
        filterable: z.array(z.string()),
        searchable: z.array(z.string()),
        orderable: z.array(z.string()),
        writable: z.array(z.string()),
        limit: z.number().int(),
        /**
         * A shopper's list: the operators each filterable column takes (no
         * `or`, no pattern); what may be asked of another ref's rows through
         * `via` (sent as `via=`, all of it held by ONE of those rows); and
         * whether the first page says how many rows there are (`count`).
         */
        shopper: z
          .object({
            ops: z.record(z.string(), z.array(z.enum(SHOPPER_OPS))),
            via: z.object({ ref: z.string(), ops: z.record(z.string(), z.array(z.enum(SHOPPER_OPS))) }).optional(),
            count: z.literal(true).optional(),
          })
          .optional(),
        /** How a list of this ref answers. */
        response: z.object({ shape: z.enum(PUBLIC_RESPONSE_SHAPES) }),
        /** Present on an availability ref: ask `/availability/<ref>`, never `/records`. */
        kind: z.literal('availability').optional(),
        /** On an availability ref: the kind of limit it answers — a slot, a parent's pool, or nights. */
        capacity: z.enum(['slot', 'parent', 'night']).optional(),
        /** The child rows a create may carry, by name: what each writes and shows, and how many at most. */
        children: z.record(z.string(), publicConfigChild).optional(),
        /** The create (or change) may be tried without writing (`…/dry-run`). */
        dryRun: z.literal(true).optional(),
        /** Rows listed only with the code that unlocks them, sent in the `x-adminium-code` header; none without one. */
        unlock: z.literal(true).optional(),
        /** Image columns any visitor may see, at `/public/pictures`. */
        pictures: z.array(z.string()).optional(),
        /** Picture columns only signed-in people see: ask `POST /public/picture-links/:ref` for their addresses. */
        memberPictures: z.array(z.string()).optional(),
        /** File columns of product assets any visitor's browser may load, at `/public/assets`. */
        assets: z.array(z.string()).optional(),
        /** Answers on every customer surface, a closed one too (the app's legal pages, "Cancel a contract"). */
        everySurface: z.literal(true).optional(),
      }),
    ),
  }),
});

export const publicListReply = z.object({
  data: z.array(z.record(z.string(), z.unknown())),
  page: z
    .object({
      limit: z.number().int(),
      offset: z.number().int(),
      /** Always null on this surface. */
      total: z.number().int().nullable(),
    })
    .optional(),
  cursor: z.object({ next: z.string().nullable() }).optional(),
  /** A shopper's list that counts: on its first page, the rows it holds, to a thousand (`atLeast`: a thousand or more). */
  count: z.object({ rows: z.number().int(), atLeast: z.boolean() }).optional(),
});

/**
 * A list's three shapes: `wrapped` above, the bare rows, or one
 * bare row. Which one a ref answers is on `/public/config`.
 */
export const publicListShapes = z.union([
  // Strict, so a single row that happens to hold a `data` column is not read
  // as the wrapped shape and stripped of its other columns.
  publicListReply.strict(),
  z.array(z.record(z.string(), z.unknown())),
  z.record(z.string(), z.unknown()),
]);

/**
 * The reductions a price came to, one named entry each, in the reader's
 * language: a name, a kind, an amount, whether they typed it, and for a
 * voucher the last four characters of what was typed. `line` is the reduced
 * line's place (`order_lines/2`), or null for one over several lines. What
 * staff took off by hand (`kind: 'staff'`) has an empty name here.
 */
export const publicApplied = z.array(
  z.object({
    line: z.string().nullable(),
    name: z.string(),
    kind: z.enum(['offer', 'code', 'voucher', 'pack', 'staff']),
    amount: z.string(),
    typed: z.boolean(),
    codeLast4: z.string().optional(),
  }),
);
/** A payment's decided amount and what is still due: nothing else of a card leaves a public reply. */
export const publicPayment = z.object({ amount: z.string(), due: z.string() });
/** Said beside a typed code that was not needed: another offer was better. */
export const publicTold = z.array(z.object({ column: z.string(), note: z.literal('better-offer-applied'), name: z.string() }));

export const publicRecordReply = z.object({
  data: z.record(z.string(), z.unknown()),
  /** Which reductions the row's order has, when the write asked its price. */
  applied: publicApplied.optional(),
  told: publicTold.optional(),
  /** What a payment whose amount Adminium decided (a gift card, as far as it goes) took, and what is still to pay. */
  payment: publicPayment.optional(),
  /**
   * A create on an endpoint that ranks: how many matching rows are ordered at
   * or before the new one ("you are 3rd on the list"). No other row is told.
   */
  rank: z.number().int().optional(),
});

/**
 * The error envelope. `code` is the contract and never translates.
 *
 * Kept structurally identical for every failure so that a 404 for an unknown
 * ref and a 404 for a forbidden one are byte-identical (enumeration rule) — the
 * dashboard's envelope carries `details` and a `requestId`, both of which would
 * distinguish them.
 */
/**
 * `GET /public/session`: the session this page holds, as the server knows it,
 * or null for none: its level, the customer surface it was opened on, and the
 * address it proved (a verified sign-in's only; null otherwise).
 */
export const publicSessionReply = z.object({
  data: z
    .object({
      level: z.enum(['lookup', 'verified']),
      surface: z.string(),
      email: z.string().nullable(),
    })
    .nullable(),
});

export const publicErrorReply = z.object({
  error: z.object({
    code: z.string(),
    params: z.record(z.string(), z.unknown()).optional(),
    /** For a developer reading a network tab. Never rendered to an end user. */
    message: z.string(),
  }),
});

export type PublicErrorReply = z.infer<typeof publicErrorReply>;

/**
 * `DELETE /public/account`: what becomes of what the person made, by one of the names the config lists
 * (`claim.forgetChoices`). No body where the app asks nothing.
 */
export const publicForgetBody = z.object({ choice: z.string().min(1).max(32).optional() }).strict().nullish();

/** `POST /public/records/:ref` and `PATCH …/:id` — writes. */
export const publicWriteBody = z.object({
  /**
   * Column → value. Allow-listed against the scope's `writable` set, and any
   * column the scope declares a `default` for is OVERWRITTEN server-side
   * regardless of what arrives here — that is what makes a default immutable
   * rather than merely suggested. Left to the write service for U+0000,
   * which names the column (`security/nul-bytes.ts`).
   */
  values: rowValues(z.record(z.string(), z.unknown())),
});

/*
 * ── A CREATE WITH ITS CHILD ROWS ─────────────────────────────────────────
 * The rows below the created one, by the name the wire uses, two levels at
 * most (spelled out, so the schema has no recursion); two hundred rows per
 * list here, and two hundred in all where the write is judged.
 */
const treeValues = rowValues(z.record(z.string(), z.unknown()));
const publicTreeGrandchildren = z.record(z.string().min(1).max(64), z.array(z.object({ values: treeValues }).strict()).max(200));
export const publicTreeChildren = z.record(
  z.string().min(1).max(64),
  z.array(z.object({ values: treeValues, children: publicTreeGrandchildren.optional() }).strict()).max(200),
);
export type PublicTreeChildren = z.infer<typeof publicTreeChildren>;

/** The price a guest was shown, as a decimal string: the save refuses a different one. */
const publicExpect = z.object({ total: z.string().regex(/^-?\d{1,15}(?:\.\d{1,6})?$/) }).strict();

/** `POST /public/records/:ref` — a create, with the rows below it and the price expected. */
export const publicCreateBody = publicWriteBody.extend({
  children: publicTreeChildren.optional(),
  expect: publicExpect.optional(),
  /**
   * The page's own-link session for the hold the new one replaces (a
   * checkout changed before it was confirmed): that hold is let go in the
   * same write, and the session moves to the new hold. Only a session opens
   * it — never a typed address.
   */
  replaces: z.string().min(8).max(128).optional(),
});

/** `POST /public/records/:ref/dry-run` — the same create, tried without writing. */
export const publicDryRunBody = publicWriteBody.extend({
  children: publicTreeChildren.optional(),
  /** Refused: a price check goes with the save, never with a quote (read so that it is refused, not dropped). */
  expect: publicExpect.optional(),
  /** The page's own-link session for the hold the create would replace: judged as let go, never moved. */
  replaces: z.string().min(8).max(128).optional(),
});

/** `PATCH …/:id` — a change, and the price expected after it. */
export const publicUpdateBody = publicWriteBody.extend({ expect: publicExpect.optional() });

/** One written row of a tree as a reply carries it: its shown columns, and its own rows below. */
const publicTreeReplyGrandchildren = z.record(z.string(), z.array(z.object({ data: z.record(z.string(), z.unknown()) })));
export const publicTreeReplyChildren = z.record(
  z.string(),
  z.array(z.object({ data: z.record(z.string(), z.unknown()), children: publicTreeReplyGrandchildren.optional() })),
);

/** A create's reply: the row, the rows written below it, and — for a retry of one already made — `replayed`. */
/**
 * The new row's own link, answered once by the create that made it: the key
 * that opens it, its code, and a session already open on it for this page (so
 * a confirmation page opens the row without claiming the code first).
 */
export const publicCreatedLink = z.object({
  key: z.string(),
  token: z.string(),
  session: z.string().optional(),
  expiresAt: z.number().int().optional(),
});

export const publicCreateReply = publicRecordReply.extend({
  children: publicTreeReplyChildren.optional(),
  replayed: z.literal(true).optional(),
  link: publicCreatedLink.optional(),
  /** Where the customer pays for the new row, on an entry that says `pay`: only in the create's first reply, never a replay's. */
  payUrl: z.string().optional(),
});

/**
 * What a quote says of each add-on ledger the rows would hand something to:
 * whether it would go through. Refused, a customer is told only what a save
 * would tell them — out of stock (with the line, and how many are left only
 * where the venue shows it) or a card not valid — never of what, never why.
 */
export const publicPostingAnswers = z.array(
  z.object({
    ledger: z.string(),
    state: z.enum(['ok', 'refused', 'unavailable']),
    reason: z.enum(['out-of-stock', 'not-valid', 'too-much']).optional(),
    path: z.array(z.union([z.string(), z.number()])).optional(),
    line: z.number().int().min(0).optional(),
    left: z.string().optional(),
  }),
);

/** A dry run's reply: every figure a save would write, and how the limits it takes from stand. */
export const publicDryRunReply = z.object({
  applied: publicApplied.optional(),
  told: publicTold.optional(),
  payment: publicPayment.optional(),
  postings: publicPostingAnswers.optional(),
  data: z.record(z.string(), z.unknown()),
  children: publicTreeReplyChildren.optional(),
  capacity: z.array(z.object({ pool: z.string(), state: z.enum(['available', 'full']), at: z.string().optional() })),
  /** False when a before hook runs on a table of the write: a dry run runs none, so a save may differ. */
  exact: z.boolean(),
  /** A row priced by the night: each night, its rate and the names of what was added to it. */
  nights: z.array(z.object({ date: z.string(), rate: z.string(), base: z.string(), tags: z.array(z.string()) })).optional(),
});

/** A dry run of a change: the row as the change would leave it. */
export const publicChangeQuoteReply = z.object({
  applied: publicApplied.optional(),
  told: publicTold.optional(),
  postings: publicPostingAnswers.optional(),
  data: z.record(z.string(), z.unknown()),
  /** False when a before hook runs on the change: a dry run runs none, so the save may differ. */
  exact: z.boolean(),
  /** A row priced by the night: the nights the change would leave it with. */
  nights: z.array(z.object({ date: z.string(), rate: z.string(), base: z.string(), tags: z.array(z.string()) })).optional(),
  /** The rows below it a change moves (extras that follow a stay's nights), as it would leave them: by the ref each is read through. */
  children: z.record(z.string(), z.array(z.object({ data: z.record(z.string(), z.unknown()) }))).optional(),
});

/** `POST /public/claim` — the end-customer identity check. */
export const publicClaimBody = z.object({
  /**
   * Exactly the columns the scope's `claim.match` declares, no more and no
   * fewer. Compared with equality only; `resolveClaim` refuses anything else.
   */
  match: z.record(z.string(), z.unknown()),
});

export const publicClaimReply = z.object({
  data: z.object({
    /** `adm_pubs_…`. The client sends it back in `x-adminium-public-session`. */
    session: z.string(),
    expiresAt: z.number().int(),
    /** A row's own link opens its session `verified`; said so the page knows what it may read. */
    level: z.enum(['lookup', 'verified']).optional(),
  }),
});

/**
 * `POST /public/claim/code`: a code to the claimed person's address (`verify`)
 * or to a new one (`email-change`, from a verified session).
 */
export const publicCodeBody = z.discriminatedUnion('purpose', [
  z.object({ purpose: z.literal('verify') }).strict(),
  z.object({ purpose: z.literal('email-change'), email: z.string().min(3).max(254) }).strict(),
]);

export const publicCodeReply = z.object({
  data: z.object({
    /** The address, masked: `l•••@e•••.com`, the whole domain only for the big mail providers. */
    sentTo: z.string(),
    /** Seconds before another code may be asked for. */
    resendAfter: z.number().int(),
    expiresAt: z.number().int(),
  }),
});

/** `GET /public/challenge`: a proof of work for a write or a claim. */
export const publicChallengeQuery = z.object({ purpose: z.enum(['write', 'claim', 'upload', 'pay-start']) }).strict();

/** Whether the key's app takes payments online right now. */
export const publicPayAvailableReply = z.object({ data: z.object({ online: z.boolean(), /** A rehearsal: test mode, for the signed-in person alone. */ test: z.boolean().optional() }) });
/** A record to pay, by the entry it is read through and its id. */
export const publicPayStartBody = z.object({ ref: z.string().min(1).max(200), id: z.string().min(1).max(200) }).strict();
/** Where the customer pays: the record's pay link. */
export const publicPayStartReply = z.object({ data: z.object({ payUrl: z.string() }) });
/** A record whose payment state is asked, by the entry it is read through and its id. */
export const publicPayStateQuery = z.object({ ref: z.string().min(1).max(200), id: z.string().min(1).max(200) }).strict();
/**
 * How the record's newest online payment stands, in one word, and nothing else
 * of it: `none`, `open`, `confirming`, `paid`, `failed` or `expired`.
 */
export const publicPayStateReply = z.object({
  data: z.object({
    state: z.enum(['none', 'open', 'confirming', 'paid', 'failed', 'expired']),
    /** A rehearsal's test payment: show the TEST band. */
    test: z.boolean().optional(),
  }),
});

export const publicChallengeReply = z.object({
  data: z.object({
    /** Sent back as `x-adminium-proof: <id>.<nonce>`. */
    id: z.string(),
    salt: z.string(),
    /** Leading zero bits `sha256(salt + nonce)` must start with. */
    difficulty: z.number().int(),
    expiresAt: z.number().int(),
  }),
});

/** `POST /public/claim/verify`: the code typed back. */
export const publicVerifyBody = z
  .object({ purpose: z.enum(['verify', 'email-change']).default('verify'), code: z.string().min(1).max(12) })
  .strict();

export const publicVerifyReply = z.object({
  data: z.object({
    level: z.enum(['lookup', 'verified']),
    expiresAt: z.number().int(),
    /** An address change: the new address, masked. */
    email: z.string().optional(),
  }),
});

/** Every code this surface can emit. Exported so the client can mirror it. */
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
   * A project hook refused the write. The one code whose `message` is meant
   * for people: it is the project's own text, passed through unchanged.
   */
  'PUBLIC_WRITE_REJECTED',
  /**
   * The time a booking asks for has no room left (409), or another guest is
   * booking it this instant (`BUSY`, try again). Says no more than that
   * time's availability does.
   */
  'PUBLIC_SLOT_FULL',
  'PUBLIC_SLOT_BUSY',
  /**
   * What a line asks for is sold out (409): tickets of a type, today's
   * portions of a dish. `params.column` names the line's column; on a create
   * with child rows, `child`, `index` and `path` name the row. Never how many
   * are left.
   */
  'PUBLIC_SOLD_OUT',
  /** No room of the type asked for is free on one of the nights (409). `params.column` names it. */
  'PUBLIC_NO_ROOM',
  /**
   * What a line asks for is out of stock (409): an add-on's stock ledger
   * refused it. On a create with child rows, `child`, `index` and `path` name
   * the row; `left` says how much there is only where the owner lets it.
   */
  'PUBLIC_OUT_OF_STOCK',
  /**
   * A card or a voucher code was refused (409): `params.reason` is always
   * `not-valid`, whatever the cause — never its balance, status or expiry.
   * `params.column` names the column the code was typed into.
   */
  'PUBLIC_CARD_REFUSED',
  /** A guest cancelling closer to the time than the venue allows online (409). */
  'PUBLIC_TOO_LATE',
  /**
   * The write came to a different price than the one the guest was shown
   * (409): `params.total` is what it would have saved, `params.lines` its
   * rows' figures. Nothing was written.
   */
  'PUBLIC_PRICE_CHANGED',
  /**
   * The caller's own row is not yet inside the endpoint's time window (409):
   * `params.at` is the row's time and `params.from` when the window opens,
   * both instants. Said only when nothing but the window stood in the way.
   */
  'PUBLIC_TOO_EARLY',
  /**
   * The resource needs a VERIFIED session and this one only found the person
   * (403): confirm the emailed code first. Said only to a session the resource
   * would otherwise take.
   */
  'PUBLIC_CLAIM_LEVEL',
  /**
   * Deleting one's details asks what becomes of what one made (400): `params.choices` names the answers, and nothing
   * was changed.
   */
  'PUBLIC_FORGET_CHOICE',
  /** The record's document is being made (409): ask again in a moment. Nothing is wrong with it. */
  'PUBLIC_DOCUMENT_BEING_MADE',
  /** A signed-in person already holds as many open rows here as the endpoint allows (409). */
  'PUBLIC_LIMIT_REACHED',
  /** The app has switched this off in its settings (online booking, new patients online) (403). */
  'PUBLIC_SWITCHED_OFF',
  /**
   * A payment could not be started for this record (409): `params.reason` is
   * `off` (the app takes no payments online right now), `nothing-due`,
   * `not-now` (not in a state it is paid in) or `not-payable`. Never more.
   */
  'PUBLIC_PAY_REFUSED',
  /**
   * A membership could not be started or changed (409; 503 for
   * `service-away`): `params.reason` is `way-off`, `quantity`, `trial-used`,
   * `already-a-member`, `service-away`, `not-now`, `not-supported`,
   * `same-plan`, `not-an-upgrade`, `pauses-used` (no pause left this year, from
   * 0.4.9), `not-admitted` (the app has not let this person join: never
   * why, from 0.4.14) or `right-ended` (a recorded plan's right of
   * withdrawal ended at first access, from 0.4.0-rc.17), or, with 403,
   * `not-payer` (somebody else pays for it, a guardian: only they change it,
   * from 0.4.9). Never more.
   */
  'PUBLIC_MEMBERSHIP_REFUSED',
  /**
   * A person deleting their details while they still pay for a membership, their own or a child's (409):
   * `params.reason` is `running` (they cancel it first), `ends-later` (cancelled, and paid until `params.until`) or
   * `starting` (a payment they left open may still go through, until `params.until`). Never more.
   */
  'PUBLIC_MEMBERSHIP_RUNNING',
  /**
   * "Delete my details", which cannot be done right now. Nothing was deleted,
   * and the request has reached the team. Never why.
   */
  'PUBLIC_FORGET_LATER',
  /**
   * An entry open only to members (or to holders of a row the app keeps, an
   * enrolment or a ticket), asked by a person who holds none, or for a row
   * their plan does not cover (403). Never more.
   */
  'PUBLIC_NOT_HOLDING',
  /**
   * A guardian's request for a student (`x-adminium-public-for`) whom no
   * active link of theirs reaches: not linked, still invited, ended, or
   * proved on one side only (403). Never more.
   */
  'PUBLIC_NOT_GUARDIAN',
  /**
   * A door that sells, asked by a person who may not buy, in an app that tells its minors by their birth date (403):
   * `params.reason` is `minor` (their guardian buys for them) or `age-unknown` (they give their date of birth first).
   */
  'PUBLIC_BUYER_REFUSED',
  /**
   * A seat a buyer hands out, or frees, refused (409): `params.reason` is `closed` (the purchase is not open), `full`
   * (every seat is held), `invites` (today's invitations for the purchase are spent), `taken` (the address holds a
   * seat already) or `moved` (a taken seat moved as often as a period allows). Never more.
   */
  'PUBLIC_SEATS_REFUSED',
  'PUBLIC_ENROL_REFUSED',
  /** A place not booked, or not cancelled, through the booking door: `params.reason` says why (`book/judge.ts`). */
  'PUBLIC_BOOK_REFUSED',
  /** A buyer's withdrawal from their purchase refused (409): `params.reason` is `window`, `no-right`, `not-paid` or `already`. */
  'PUBLIC_WITHDRAW_REFUSED',
  'PUBLIC_GUARDIAN_INVITATION_ENDED',
  /**
   * A staff-bound key (a kiosk's) used without its staff member signed in on
   * this screen, from this page, holding the key's role (403). One code for
   * every reason.
   */
  'PUBLIC_STAFF_REQUIRED',
  /** A key the app switched off in its settings row (the kiosk switch) (503). */
  'PUBLIC_KEY_OFF',
  /** The customer surface this request is on is switched off, or gone (403): only what the app keeps open everywhere answers. */
  'SURFACE_CLOSED',
  /** The customer surface this request is on is coming soon (404): only its legal texts answer, and its owner's preview. */
  'SURFACE_COMING_SOON',
  /** The customer surface is open to signed-in customers only, and this request has no signed-in session there (401). */
  'SURFACE_SIGN_IN_REQUIRED',
  /** The customer surface is open to its invited group only, and this signed-in person is not on its list (403). */
  'SURFACE_NOT_MEMBER',
  /** An invitation's customer record could not be made in the app's people table (409): the shop is told in its log. */
  'SURFACE_INVITE_REFUSED',
  /**
   * A sign-in link for another customer surface of this install, opened on
   * this one's address (409): nothing was spent and nobody signed in.
   * `params.home` is that surface's address and `params.surface` its id: open
   * the same link there.
   */
  'SURFACE_ELSEWHERE',
  /** The claimed person has no address a code could go to (409): ring the desk. */
  'PUBLIC_CLAIM_NO_EMAIL',
  /** Too many wrong codes for this person today (403): the desk can lift it. */
  'PUBLIC_CLAIM_LOCKED',
  /** Another code was sent a moment ago (429, `retryAfter` seconds). */
  'PUBLIC_CODE_TOO_SOON',
  /** This session has asked for as many codes as it may (429). */
  'PUBLIC_CODE_LIMIT',
  /** The last code died of wrong tries; this session waits (429, `retryAfter`). */
  'PUBLIC_CODE_LOCKED',
  /** That code is not right (403, `triesLeft`). */
  'PUBLIC_CODE_WRONG',
  /** No code is open for this session: expired, used or replaced (410). */
  'PUBLIC_CODE_EXPIRED',
  /** No code can be sent from this server right now (503). */
  'PUBLIC_CODE_UNAVAILABLE',
  /** Changing the address needs a code confirmed in the last few minutes (403). */
  'PUBLIC_CODE_STEP_UP',
  /** The address was changed today already (429). */
  'PUBLIC_EMAIL_CHANGE_LIMIT',
  /** A proof of work is missing, wrong, expired or already used (403): ask for a challenge. */
  'PUBLIC_PROOF_REQUIRED',
  /**
   * A guest's file was not taken (`POST /public/uploads`), `params.reason`
   * saying why: `too-big` (413), `kind` (415: not a kind the column takes, by
   * its bytes), `cap` (429: this address sent its day's files or bytes),
   * `quota` (507: the space kept for guests' files is full), `column` (400:
   * the entry takes no upload into that column).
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
  /** A sign-in or shared link that opens nothing any more: used, expired, stopped or taken back (410). */
  'LINK_EXPIRED',
  // A customer's review (`reviews/`): the row was reviewed already; it cannot be reviewed yet (the order is not shipped).
  'PUBLIC_REVIEW_DONE',
  'PUBLIC_REVIEW_NOT_YET',
  /**
   * The quiz door refused a start, a save or a hand-in (409): `params.reason` says why — `not-open`, `closed`,
   * `no-tries`, `unavailable`, `time-up`, `sign-in-again` (the session ends before the go would), `not-open-attempt`.
   */
  'PUBLIC_QUIZ_REFUSED',
  /**
   * The health door did not keep, confirm or show something: `params.reason` says why — `age-unknown`, `guardian-only`,
   * `self-only` (403), `consent` (400), `version`, `nothing`, `both`, `not-asked`, `changed` (409).
   */
  'PUBLIC_HEALTH_REFUSED',
  /**
   * The legal texts version an order sent is not one this install takes now
   * (409, `params.latest` the newest number): the page reads the texts again
   * and shows them before the order is placed again.
   */
  'LEGAL_VERSION_MOVED',
  /** The legal texts an order was placed under are written once (409). */
  'LEGAL_VERSION_FIXED',
  /**
   * A film's link (`/public/media/<token>`) has run out, or its key has gone
   * (410): ask `POST /public/media/...` for a new one and set it as the
   * player's source again at the second it reached.
   */
  'PUBLIC_MEDIA_EXPIRED',
  /** The session a film's link was made for has ended (401): sign in again, then ask for a new link. */
  'PUBLIC_MEDIA_SESSION_ENDED',
  /** "Keep me signed in" (LA13): this key keeps nobody signed in (403): a shared screen, a row's link, or the app does not offer it. */
  'PUBLIC_REMEMBER_REFUSED',
  /** A device token that renews nothing (401): unknown, lapsed, ended, or found copied. Sign in again; `x-adminium-session-ended` says why when it was ended. */
  'PUBLIC_DEVICE_SIGNED_OUT',
  /** A device token another tab replaced a moment ago (409): read the token that tab kept and renew with it. */
  'PUBLIC_DEVICE_RACED',
  /** The call needs a signed-in session and this request carries none (401). */
  'PUBLIC_SESSION_REQUIRED',
] as const;
export type PublicErrorCode = (typeof PUBLIC_ERROR_CODES)[number];

// --- documents --------------------------

export const publicDocumentParams = z.object({ id: z.string().min(1).max(40) });
/** Of a document's files, the one a program reads: an e-invoice's XML. Left out: the document itself. */
export const publicDocumentContentQuery = z.object({ format: z.literal('xml').optional() });

/**
 * What a claimed caller may see of their own document.
 *
 * NOT the subject. A document's frozen subject carries every mapped table's
 * values, including ones the operator never meant a customer to read — the
 * staff route redacts it per grant and there is no equivalent grant here.
 * What a customer needs is what it is, when, and where the bytes are.
 */
export const publicDocumentReply = z.object({
  data: z.object({
    id: z.string(),
    kind: z.string(),
    number: z.string().nullable(),
    status: z.string(),
    delivery: z.string().nullable(),
    format: z.string(),
    locale: z.string(),
    createdAt: z.number(),
    hasContent: z.boolean(),
    /** Whether its content can be asked for as XML too (`?format=xml`): the data of an e-invoice, for a program. */
    hasXml: z.boolean(),
    /** The one original of its row: the same file for ever, and what kind of file. */
    original: z.object({ format: z.string(), profile: z.string().nullable(), madeAt: z.number() }).nullable(),
    /** Drawn beside an original, as the row stood then. */
    copy: z.boolean(),
  }),
});

export const publicDocumentsReply = z.object({
  data: z.array(publicDocumentReply.shape.data),
});

/** The most rows one batch may carry (the comp's number). */
export const PUBLIC_BATCH_MAX = 500;

/**
 * `POST /public/records/:ref/batch`. The array's own bound is loose on
 * purpose: 0 or more than {@link PUBLIC_BATCH_MAX} rows is the write refusal
 * the caller's code handles, not the query refusal a malformed body gets.
 */
export const publicBatchBody = z.object({
  /** Each row's values, left to the write service for U+0000; a row's key is judged by the route. */
  rows: z.array(rowValues(z.record(z.string(), z.unknown()))).max(PUBLIC_BATCH_MAX * 4),
});

// --- signing in by an emailed link, and a row shared by link --------------

/** A link's token as the page read it from the fragment: 32 bytes, base64url. */
const tokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/, 'a sign-in link token');

/** `POST /public/claim/link` — the address, and the language the email is written in. */
export const linkStartBody = z
  .object({
    email: z.string().min(3).max(254),
    /** A language tag (`fr`, `pt-BR`); the browser's own when absent. */
    lang: z.string().min(2).max(35).optional(),
  })
  .strict();

/** The same answer for any address: where it went, masked as the caller typed it. */
export const linkStartReply = z.object({ data: z.object({ sentTo: z.string() }) });

/** `POST /public/claim/link/peek` and `/resend`: the token alone. */
export const linkTokenBody = z.object({ token: tokenSchema }).strict();

/** `POST /public/claim/link/verify`: the link's token, or the address and the code on another device. */
export const linkVerifyBody = z.union([
  z.object({ token: tokenSchema, remember: z.boolean().optional() }).strict(),
  z.object({ email: z.string().min(3).max(254), code: z.string().min(1).max(12), remember: z.boolean().optional() }).strict(),
]);

/** The name the link's page greets its person by — the first name, and nothing else. */
/** `newLogin`: the link makes the address a child's own sign-in (their guardian asked for it): Continue is their yes. */
export const linkPeekReply = z.object({ data: z.object({ firstName: z.string(), newLogin: z.literal(true).optional() }) });

export const linkVerifyReply = z.object({
  data: z.object({
    /** `adm_pubs_…`, sent back in `x-adminium-public-session`. */
    session: z.string(),
    expiresAt: z.number().int(),
    level: z.literal('verified'),
    /** The customer surface the session is on: the one the link was asked on. */
    surface: z.string().optional(),
    /** That surface's address, when the link was opened on another surface's host: the page goes there. */
    home: z.string().optional(),
    /**
     * "Keep me signed in" ticked (LA13): `adm_dev_…`, kept by the page on
     * this device and sent once to `POST /public/session/renew`, which
     * answers a new session and a new device token. Until `expiresAt`, then
     * the person signs in again.
     */
    device: z.object({ token: z.string(), expiresAt: z.number().int() }).optional(),
  }),
});

/** `DELETE /public/session/devices/:id`. */
export const sessionDeviceParams = z.object({ id: z.string().min(1).max(64) });

/** `POST /public/session/renew`: the device token, used once. */
export const sessionRenewBody = z.object({ device: z.string().min(8).max(200) }).strict();

/** A new short session and the device's new token: the old one is spent. */
export const sessionRenewReply = z.object({
  data: z.object({
    session: z.string(),
    expiresAt: z.number().int(),
    level: z.literal('verified'),
    surface: z.string(),
    device: z.object({ token: z.string(), expiresAt: z.number().int() }),
  }),
});

/** `POST /public/session/alive`: the session slid, and until when it lasts unused. */
export const sessionAliveReply = z.object({ data: z.object({ expiresAt: z.number().int() }) });

/** `GET /public/session/devices`: the devices its person is kept signed in on. */
export const sessionDevicesReply = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      /** "Firefox on Windows", or null when the browser said nothing to go by. */
      label: z.string().nullable(),
      signedInAt: z.number().int(),
      lastUsedAt: z.number().int(),
      expiresAt: z.number().int(),
      /** The device this request came from. */
      current: z.boolean(),
    }),
  ),
});

/** `POST /public/claim/token`: the code from a shared link's fragment, as typed or pasted. */
export const tokenClaimBody = z.object({ token: z.string().min(8).max(40) }).strict();

/** A resend always answers the same: nothing about the link or its person. */
export const linkResendReply = z.object({ data: z.object({}) });

/** `POST /public/claim/row-confirm/peek`: the confirm link still works. */
export const rowConfirmPeekReply = z.object({ data: z.object({}) });

/** `POST /public/claim/row-confirm/take`: the address is proved (now, or already). */
/**
 * `POST /public/claim/row-confirm/take`: the address is proved. `request`,
 * when the app has a key that opens a request by its own link: the request's
 * code, that key (by its name), and a short session on it that opens this one
 * request, as `/public/claim/token` would.
 */
export const rowConfirmTakeReply = z.object({
  data: z.object({
    confirmed: z.literal(true),
    request: z.object({ code: z.string(), key: z.string(), session: z.string(), expiresAt: z.number().int() }).optional(),
  }),
});

/** `POST /public/claim/row-link/renew`: the code of a personal link, ended or not. */
export const rowLinkRenewBody = z.object({ code: z.string().min(8).max(64).regex(/^[0-9A-Za-z]+$/) }).strict();

/**
 * A customer's review of a row they read (`POST /public/records/:ref/:id/review`): whole stars, and plain words. Where
 * the app asks the person themselves, their own say: whether it may be shown (`mayShow`), and with their name
 * (`showName`); an app that asks nothing ignores both.
 */
export const publicReviewBody = z
  .object({
    stars: z.number().int().min(1).max(5),
    title: z.string().max(400).nullable().optional(),
    body: z.string().max(8_000).nullable().optional(),
    mayShow: z.boolean().optional(),
    showName: z.boolean().optional(),
  })
  .strict();
/** Whether a row may be reviewed now, when it was, and the name its review shows (`GET …/review`). */
export const publicReviewStateReply = z.object({ data: z.object({ open: z.boolean(), reviewedAt: z.string().nullable(), shownName: z.string() }) });
/** A review link from a mail, read (`POST /public/review-link`): the token rides in the body, never in a logged address. */
export const publicReviewLinkBody = z.object({ token: z.string().min(40).max(1600) }).strict();
/** What a review link shows: whether it may be used, for what, and in whose name. */
export const publicReviewLinkReply = z.object({ data: z.object({ open: z.boolean(), reviewedAt: z.string().nullable(), shownName: z.string(), about: z.string(), detail: z.string().nullable() }) });
/** A review sent through a mail's link (`POST /public/review-link/take`). */
export const publicReviewLinkTakeBody = publicReviewBody.extend({ token: z.string().min(40).max(1600) }).strict();
/** One booking as a calendar entry, for a page's "Add to calendar" (`GET /public/records/:ref/:id/calendar`). */
export const publicCalendarReply = z.object({ data: z.object({ ics: z.string(), google: z.string(), outlook: z.string() }) });
/** A review taken: the moment the row was stamped. */
/** A review taken: when, and whether it went on the site now (`published`) or waits to be checked (`waiting`, never why). */
export const publicReviewTakenReply = z.object({ data: z.object({ reviewedAt: z.string(), state: z.enum(['published', 'waiting']) }) });
/** A verified person's own standing on the app's texts (`GET /public/texts/standing`, `sms/consent/standing-view.ts`). */
const publicTextAnswer = z.object({ at: z.number(), source: z.string(), how: z.string().nullable(), by: z.object({ id: z.string(), label: z.string() }).nullable(), wordingVersion: z.string().nullable() });
const publicTextPurpose = z.object({ state: z.enum(['yes', 'no', 'not-asked', 'stopped', 'no-phone']), answer: publicTextAnswer.nullable() });
export const publicTextStandingReply = z.object({
  data: z.object({
    /** Whether a text can come at all: false while the business has no provider and sender, or texts are switched off. */
    ready: z.boolean(),
    masked: z.string().nullable(),
    service: publicTextPurpose,
    marketing: publicTextPurpose,
    stopped: z.object({ since: z.number(), reason: z.string(), liftBy: z.enum(['start', 'business', 'never']) }).nullable(),
  }),
});
/** Whether texts can come at all (`GET /public/texts`): a plain yes or no, nothing of the account. */
export const publicTextsReply = z.object({ data: z.object({ ready: z.boolean() }) });
