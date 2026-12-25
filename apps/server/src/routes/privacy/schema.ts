// SPDX-License-Identifier: MIT
/**
 * The privacy routes' bodies and replies (`routes/privacy/index.ts`).
 */
import { WEBSITES_MAX } from '@adminium/add-on-contracts/forms/websites';
import { EMBED_MODES, KEPT_BY_LAW_REASONS } from '@adminium/manifest';
import { BANNER_LOCALES, bannerWordsSchema, KEEPING_MONTHS, PRIVACY_EXPORT_STATUSES } from '@adminium/meta';
import { z } from 'zod';

import { REACHABILITY_STATES } from '../../payments/reachability.js';
import { DESK_ERASE_ITEMS } from '../../desk/erase.js';
import { DESK_WITHHOLD_MAX } from '../../privacy/export.js';
import { SOURCE_KINDS } from '../../privacy/sources.js';

/** An address as typed into the search; checked as an address by the route. */
const addressField = z.string().trim().min(3).max(320);

/** `itself`: where the address also stands on other people's rows for letters, the person whose own address it is (`privacy/whom.ts`). */
const itselfField = z.boolean().optional();
export const privacyAddressBody = z.object({ address: addressField, itself: itselfField });

/** A number as typed; read as one exact number by the erasure. */
const phoneField = z.string().trim().min(3).max(64);
export const phoneEraseBody = z.object({ phone: phoneField }).strict();
/** The erasure by phone, confirmed by the number typed again. */
export const phoneEraseConfirmBody = z.object({ phone: phoneField, confirm: phoneField }).strict();

/** Each field is cleared by null or an empty text; the route checks what is left (an address must be https). */
export const privacyNoticeBody = z.object({
  businessName: z.string().trim().max(120).nullable(),
  noticeUrl: z.string().trim().max(500).nullable(),
  /** Whom a person writes to about their details (a data privacy officer): one plain e-mail address. Left out: unchanged. */
  dpoContact: z.string().trim().max(254).nullable().optional(),
});

export const privacyNoticeReply = z.object({
  data: z.object({
    businessName: z.string().nullable(),
    noticeUrl: z.string().nullable(),
    /** Both are set: new public forms and chat may open. */
    ready: z.boolean(),
    /** The name every page a stranger sees uses now (the pay page's, then this, then the workspace's). */
    shownName: z.string(),
    /** Whom a person writes to about their details; null while not set. */
    dpoContact: z.string().nullable(),
    /**
     * What the notice must also name while an add-on keeps the people its
     * sources find: each such add-on, the sources a person's details may
     * come from, and the services it asks (who receives what is searched).
     */
    peopleFound: z.array(
      z.object({
        addOn: z.object({ key: z.string(), name: z.string() }),
        sources: z.array(z.object({ id: z.string(), name: z.string(), hosts: z.array(z.string()), website: z.boolean() })),
        recipients: z.array(z.string()),
      }),
    ),
  }),
});

export const publicNoticeReply = z.object({
  data: z.object({
    /** The name every page a stranger sees uses. */
    businessName: z.string(),
    noticeUrl: z.string().nullable(),
  }),
});

/** "Download everything" for an address; a desk's notes the person who asked read and held back. */
export const privacyExportBody = privacyAddressBody.extend({
  withhold: z.array(z.object({ connectionId: z.string().min(1).max(64), table: z.string().min(1).max(200), key: z.string().min(1).max(64) }).strict()).max(DESK_WITHHOLD_MAX).optional(),
});

export const postalAddressBody = z.object({ postalAddress: z.string().trim().max(300).nullable() });
export const postalAddressReply = z.object({ data: z.object({ postalAddress: z.string().nullable() }) });

const sourceView = z.object({
  id: z.string(),
  kind: z.enum(SOURCE_KINDS),
  group: z.enum(['gave', 'agreed', 'held']),
  connectionId: z.string().nullable(),
  table: z.string().nullable(),
  app: z.string().nullable(),
  ref: z.string().nullable(),
  label: z.string().nullable(),
  keptByLaw: z.enum(KEPT_BY_LAW_REASONS).nullable(),
  /** Something they hold on an add-on's table (a card, a pass), not a copy of their details. */
  held: z.enum(['row', 'trail']).optional(),
  count: z.number(),
  /** The rows' keys (record keys for an app table; ids for Adminium's own stores), at most 2,000. */
  keys: z.array(z.string()),
});

const rowField = z.object({ connectionId: z.string(), table: z.string(), key: z.string() });

export const privacyFindReply = z.object({
  data: z.object({
    address: z.string(),
    found: z.boolean(),
    person: z.object({ name: z.string().nullable(), company: z.string().nullable() }).nullable(),
    /** The address they sign in with, masked, where that is not the one searched by: what is kept under it is found too. */
    signsInAs: z.string().optional(),
    sources: z.array(sourceView),
    /** The children with no address of their own whom this person follows, or followed: each is downloaded and erased by itself. */
    children: z.array(z.object({ connectionId: z.string(), table: z.string(), key: z.string(), app: z.string(), label: z.string(), name: z.string().nullable(), link: z.enum(['active', 'waiting', 'ended']) })),
    /** An erasure about this address was cut short, and is not finished yet: `POST /privacy/erase` with `finish: true` goes on with it. */
    unfinished: z.boolean(),
    /**
     * The people this address may mean, when it stands for several: nothing is
     * found until one is picked. `itself`: the person whose own address it is
     * (asked for with `itself: true`; `row` is null when only what is kept
     * under the address is left); the others by their row, as a child is.
     */
    sharing: z.array(
      z.object({
        itself: z.literal(true).optional(),
        row: rowField.nullable(),
        app: z.string().nullable(),
        /** The list the row is on: the table's label. */
        label: z.string().nullable(),
        name: z.string().nullable(),
        /** Other rows of the same person. */
        also: z.array(z.object({ app: z.string(), label: z.string(), name: z.string().nullable() })).optional(),
      }),
    ),
    /** With somebody found: the others whose row names this address for letters. They stay untouched. */
    others: z.array(z.object({ connectionId: z.string(), table: z.string(), key: z.string(), app: z.string(), label: z.string(), name: z.string().nullable() })),
  }),
});

/** One thing an erasure leaves, and why (`privacy/what-stays.ts`). */
const staysItem = z.object({
  kind: z.enum(['app-rows', 'documents', 'invoices', 'payments', 'payment-events', 'shipping-bookings', 'automation-runs', 'notifications', 'campaign-failures', 'exports', 'do-not-email', 'held-values', 'memberships']),
  reason: z.enum([...KEPT_BY_LAW_REASONS, 'issued-document', 'payment-records', 'carrier-records', 'kept-a-while', 'objection', 'live-balance', 'live-membership']),
  count: z.number().nullable(),
  keptDays: z.number().nullable(),
  forever: z.boolean(),
  connectionId: z.string().optional(),
  table: z.string().optional(),
  app: z.string().optional(),
  label: z.string().optional(),
});

export const whatStaysReply = z.object({ data: z.object({ items: z.array(staysItem) }) });

/** The erasure, confirmed by the address typed again (any case, spaces around it or not). */
export const eraseBody = z.object({
  address: addressField,
  confirm: addressField,
  itself: itselfField,
  /** Go on with the erasure about this address that was cut short (`unfinished` in the search), and with nothing else. */
  finish: z.boolean().optional(),
});
/** A child with no address, named by the guardian's and by what the search answered of them; or one of the people who share the address. */
export const childBody = z.object({ address: addressField, child: z.object({ connectionId: z.string().min(1).max(64), table: z.string().min(1).max(200), key: z.string().min(1).max(200) }).strict() }).strict();
/** Confirmed by the child's name typed again (their key, for one with no name). */
export const childEraseBody = childBody.extend({ confirm: z.string().trim().min(1).max(320) }).strict();

/** A column of theirs that cannot be emptied (not null, and neither text nor yes/no): left as it is. */
const leftColumn = z.object({ connectionId: z.string(), table: z.string(), column: z.string(), rows: z.number() });

/** A support desk's part of an erasure (`desk/erase.ts`). */
const deskErasePart = z.object({
  tickets: z.number(),
  agentReplies: z.number(),
  notesToCheck: z.number(),
  openTickets: z.array(z.string()),
  items: z.record(z.enum(DESK_ERASE_ITEMS), z.number()),
  mailboxCopies: z.array(z.object({ mailbox: z.string(), count: z.number() })),
});

export const erasePreviewReply = z.object({
  data: z.object({
    address: z.string(),
    found: z.boolean(),
    /** What goes: their rows, copies of them, their mail, consent entries, campaign sends, files on their rows. */
    goes: z.array(
      z.object({
        kind: z.enum(['people', 'special', 'copy', 'outbox', 'consent', 'consent-confirmations', 'campaign-mail', 'files', 'shipping-labels', 'form-answers', 'form-invitations', 'form-files', 'chat-conversations', 'page-visits', 'found-people', 'reviews', 'text-records', 'surface-invites', 'received-mail', 'status-links', 'desk']),
        count: z.number(),
        connectionId: z.string().optional(),
        table: z.string().optional(),
        app: z.string().optional(),
        label: z.string().optional(),
        /** Something they hold (a card, a pass), not a copy of their details. */
        held: z.literal(true).optional(),
      }),
    ),
    stays: z.array(staysItem),
    left: z.array(leftColumn),
    /** Their numbers another person's row still holds, masked: only what links to this person goes from the number's records. */
    sharedNumbers: z.array(z.string()),
    /** What a support desk loses of them, as its own screens show it; null when no desk is in scope. */
    desk: deskErasePart.nullable().optional(),
    /** The address they sign in with, masked, where that is not the one they were asked for by: what is kept under it goes too. */
    signsInAs: z.string().optional(),
  }),
});

/** A staff person, by their account: never a made-up address. */
const userIdField = z.string().trim().min(1).max(64);
export const staffPersonBody = z.object({ userId: userIdField }).strict();
/** The erasure of a staff person, confirmed by their sign-in name or address typed again (never the display name). */
export const staffEraseBody = z.object({ userId: userIdField, confirm: z.string().trim().min(1).max(320) }).strict();
export const staffFindQuery = z.object({ q: z.string().trim().min(1).max(120) }).strict();

/** The staff accounts a search finds: who they are, and whether they could still sign in. */
export const staffFindReply = z.object({
  data: z.array(z.object({ id: z.string(), name: z.string(), signInName: z.string().nullable(), email: z.string().nullable(), status: z.string(), erased: z.boolean() })),
});

export const staffErasePreviewReply = z.object({
  data: erasePreviewReply.shape.data.extend({
    /** Who they will read as in the logs. */
    pseudonym: z.string(),
  }),
});

export const staffEraseReply = z.object({
  data: z.object({ counts: z.record(z.string(), z.number()), left: z.array(leftColumn), filesFailed: z.number(), pseudonym: z.string() }),
});

export const eraseReply = z.object({
  data: z.object({
    /** Rows or entries changed, by source (`people-crm-contacts`, `consent`, `audit`, …). */
    counts: z.record(z.string(), z.number()),
    left: z.array(leftColumn),
    /** Files whose bytes could not be deleted. */
    filesFailed: z.number(),
    /** Whether nothing is left to do. When false the erasure goes on by itself within a quarter of an hour; asked for again, it goes on at once. */
    done: z.boolean(),
  }),
});

export const keepingReply = z.object({
  data: z.object({
    rows: z.array(
      z.object({
        key: z.string(),
        fixed: z.boolean(),
        keptFor: z.union([z.literal('forever'), z.literal('until-erased'), z.literal('until-removed'), z.literal('ninety-days'), z.literal('until-read'), z.number()]),
        options: z.array(z.number()),
        /** A row an add-on keeps (its form answers, its chat conversations): the add-on, whose own settings say how long. */
        addOn: z.object({ key: z.string(), name: z.string() }).optional(),
      }),
    ),
  }),
});

const exportView = z.object({
  id: z.string(),
  status: z.enum(PRIVACY_EXPORT_STATUSES),
  counts: z.record(z.string(), z.number()).nullable(),
  createdAt: z.number(),
  completedAt: z.number().nullable(),
  expiresAt: z.number().nullable(),
});

export const privacyExportCreateReply = z.object({ data: exportView.extend({ jobId: z.string() }) });
export const privacyExportReply = z.object({ data: exportView });
export const privacyExportListReply = z.object({ data: z.array(exportView) });
export const privacyExportParams = z.object({ id: z.string().min(1).max(64) });

// ── "Your websites" and the reach card ───────────────────────────────────────

/** One listed website, with the name of who listed it (null once they are gone). */
const websiteView = z.object({
  origin: z.string(),
  addedBy: z.object({ id: z.string(), name: z.string() }).nullable(),
  addedAt: z.number(),
  /** Its signed-in visitors' key, by its fingerprint only (never the key itself); null: none. */
  identityKey: z.object({ fingerprint: z.string(), addedBy: z.object({ id: z.string(), name: z.string() }).nullable(), addedAt: z.number() }).nullable(),
});

export const websitesReply = z.object({
  data: z.object({
    websites: z.array(websiteView),
    /** The most the list holds. */
    max: z.number(),
  }),
});

const embedWords = z.union([z.string(), z.record(z.string(), z.string())]);

/** What the snippet maker may offer: the apps with screens for a website (`privacy/embeds.ts`). */
export const embedsReply = z.object({
  data: z.object({
    apps: z.array(
      z.object({
        app: z.string(),
        name: embedWords,
        mount: z.string(),
        modes: z.array(z.enum(EMBED_MODES)),
        screens: z.array(
          z.object({
            path: z.string(),
            label: embedWords.nullable(),
            choose: z
              .object({
                query: z.string(),
                title: embedWords.nullable(),
                any: embedWords.nullable(),
                values: z.array(z.object({ value: z.string(), label: z.string() })),
              })
              .nullable(),
          }),
        ),
      }),
    ),
  }),
});

/** Several lines at once, all or none. A line too long for any address is refused by its check, not here. */
export const websitesAddBody = z.object({ lines: z.array(z.string().max(2_000)).min(1).max(WEBSITES_MAX) });

export const websiteRemoveBody = z.object({ origin: z.string().min(1).max(300) });

/** A website's signed-in visitors' key: a PEM block or the SPKI in base64; null removes it. */
export const websiteKeyBody = z.object({ origin: z.string().min(1).max(300), key: z.string().min(1).max(2_000).nullable() });

export const reachReply = z.object({
  data: z.object({
    state: z.enum(REACHABILITY_STATES),
    /** This server's public address, as the answer read it; null when none is set. */
    origin: z.string().nullable(),
    /** When the facts were read (ms). */
    checkedAt: z.number(),
    /**
     * True when this request cannot tell whether strangers come through a
     * proxy: the server trusts none and this request came with no forwarding
     * header. The card words the doubt under "reachable".
     */
    proxyUnchecked: z.boolean(),
  }),
});

/** The keeping rows a person may change: each one's months, from its offered choices. */
export const keepingBody = z.object({
  rows: z
    .array(z.object({ key: z.string().min(1).max(64), months: z.number().int().refine((months) => KEEPING_MONTHS.includes(months), 'one of the offered months') }))
    .min(1)
    .max(20),
});

/** The owner's banner words, per language (each field left out keeps the default). */
const bannerField = z.partialRecord(z.enum(BANNER_LOCALES), bannerWordsSchema);
const bannerWordsView = z.object({ title: z.string(), text: z.string(), yes: z.string(), no: z.string() });

/** The counting tab ("Visitor counting"). */
export const countingReply = z.object({
  data: z.object({
    level: z.enum(['off', 'counts', 'visitor']),
    countingSince: z.number().nullable(),
    viewCountsMonths: z.number(),
    visitsMonths: z.number(),
    banner: bannerField.nullable(),
    /** The engine's default words per language: the editor's placeholders. */
    defaults: z.partialRecord(z.enum(BANNER_LOCALES), bannerWordsView),
    noticeReady: z.boolean(),
    /** What going down from "Per visitor" would delete now. */
    kept: z.object({ visitors: z.number(), visits: z.number() }),
    /** What the last change deleted, going down from "Per visitor". */
    deleted: z.object({ visitors: z.number(), visits: z.number() }).nullable().optional(),
  }),
});

export const countingBody = z.object({
  level: z.enum(['off', 'counts', 'visitor']),
  /** The owner's words; left out: as they are; null: the defaults everywhere. */
  banner: bannerField.nullable().optional(),
});
