// SPDX-License-Identifier: MIT
/**
 * Settings registry: every global settings key with its Zod schema, code
 * default, and secret flag. `adminium_settings` stores explicit overrides
 * only — unset keys fall back to these defaults, so new releases can change
 * defaults without data migrations.
 */

import { z } from 'zod';

import { accentSchema, densitySchema, localeSchema, themeSchema } from './json-payloads.js';
import { TRACKING_OFF, analyticsTrackingSchema, type AnalyticsTracking } from './analytics-tracking.js';

export interface SettingDef<T = unknown> {
  schema: z.ZodType<T>;
  default: T;
  /** Sensitive fields stored encrypted; redacted in API reads (write-only from the UI). */
  secret?: boolean;
  /**
   * May this key travel in a config bundle (`adminium export-zip`)?
   *
   * DEFAULT FALSE — the flag is opt-IN, so a key added by a future wave is NOT
   * exportable until someone reads this comment and decides it is. That default
   * is the point. The export used to name the *non*-portable keys instead
   * (`INSTANCE_IDENTITY_SETTINGS`, a deny-list of two), and it rotted inside the
   * same wave that added it: `system.superAdminCreatedAt` — the once-only
   * first-boot CLAIM whose mere presence permanently closes `/setup/*` — was not
   * on it, so a full-instance bundle carried the claim into fresh installs and
   * bricked them (zero users, setup closed forever, no account creatable). See
   * `apps/server/src/export/redaction.ts`, whose own header argues exactly this:
   * a deny-list rots, an allow-list fails closed.
   *
   * The bar for `portable: true` is "this is CONFIGURATION the operator authored
   * and would want on another instance" — not instance identity, not a bootstrap
   * claim, not anything whose meaning is "something already happened here".
   */
  portable?: boolean;
  description: string;
}

interface DefOptions {
  secret?: boolean;
  portable?: boolean;
}

function def<T>(
  schema: z.ZodType<T>,
  dflt: T,
  description: string,
  opts: DefOptions = {},
): SettingDef<T> {
  return {
    schema,
    default: dflt,
    description,
    ...(opts.secret === undefined ? {} : { secret: opts.secret }),
    ...(opts.portable === undefined ? {} : { portable: opts.portable }),
  };
}

/** Shorthand for the common case: operator-authored config that a bundle carries. */
const P: DefOptions = { portable: true };

/**
 * The video players a customer page may embed, a fixed list: each names the
 * player's own frame origins in `apps/server/src/public-api/media-players.ts`.
 * Growing it is a release, never a setting.
 */
export const MEDIA_PLAYER_KEYS = ['youtube', 'vimeo', 'bunny', 'mux', 'wistia', 'loom', 'cloudflare'] as const;
export type MediaPlayerKey = (typeof MEDIA_PLAYER_KEYS)[number];

/** Where the owner's clamd listens: a socket on this machine, or a host and port. */
export const fileScannerSchema = z
  .discriminatedUnion('via', [
    z.object({ via: z.literal('socket'), path: z.string().min(1).max(1024) }).strict(),
    z.object({ via: z.literal('host'), host: z.string().min(1).max(253), port: z.number().int().min(1).max(65_535) }).strict(),
  ])
  .nullable();

/**
 * `retention.recordClassStarts`: for each record class, how far the nightly
 * pass has looked, and what it last said it would delete and from which day
 * (`retention/counted-first.ts` in the server). Which rows were said is in
 * `adminium_records_said`.
 */
const stoppedAtSchema = z.object({
  /** The table, as the database names it, and the last key of it that was gone over; without one, how many of its rows were passed. */
  table: z.string(),
  after: z.union([z.string(), z.number()]).optional(),
  skip: z.number().int(),
});
const recordClassStartSchema = z.object({
  /** The install, the class and the period this is about. */
  print: z.string(),
  /** When it was last looked at. */
  since: z.number(),
  /** From this day (`YYYY-MM-DD`) what falls due goes the same night; left out by versions before 0.4.14. */
  free: z.string().optional(),
  /** Rows dated before this day were due the last time the class was gone over whole; left out by versions before 0.4.14. */
  seen: z.string().optional(),
  /** The first day the rows said last go (`YYYY-MM-DD`); empty when none ever were. */
  from: z.string(),
  rows: z.number().int(),
  why: z.enum(['new', 'import', 'many']),
  /** Those rows by table, as the database names it; left out where it was not said by table. */
  of: z.array(z.object({ table: z.string(), rows: z.number().int() })).optional(),
  /** Where the last night stopped, of a class one night was too short for: the next goes on there. With what it found so far, and the day (`seen`) the first of these nights went by. */
  swept: stoppedAtSchema.extend({ seen: z.string(), stays: z.number().int(), by: z.array(z.string()), waits: z.number().int(), waitsFor: z.array(z.string()) }).optional(),
  /** And where counting what is said ahead stopped. */
  told: stoppedAtSchema.optional(),
});
export type RecordClassStart = z.infer<typeof recordClassStartSchema>;

/**
 * `retention.recordClassStays`: for each record class, the rows past their
 * time that the last nightly pass had to leave because another record needs
 * them (`retention/stays.ts` in the server). Those that would stay for ever are
 * said once to whoever looks after privacy. A class with none has no entry.
 */
const recordClassStaysSchema = z.object({
  /** The install, the class and the period this was said for. */
  print: z.string(),
  /** When it was said; null while none would stay for ever. */
  since: z.number().nullable(),
  /** The rows that would stay for ever. */
  rows: z.number().int(),
  /** The tables of the records that need them, as the database names them. */
  by: z.array(z.string()),
  /** The rows that go once a record of another class has gone in its own time, and the tables of those records. */
  waits: z.number().int(),
  waitsFor: z.array(z.string()),
  /** Files of rows that are not there any more: an earlier version deleted the rows and left them. */
  files: z.number().int(),
  /** Rows at add-ons, of rows of this class that are gone, that stay because they may be somebody's who is on hold; and their tables. */
  copies: z.object({ rows: z.number().int(), by: z.array(z.string()) }).optional(),
});
export type RecordClassStays = z.infer<typeof recordClassStaysSchema>;

/**
 * `llm.yoursAssist`. `undo` is the apply's before-image (`ApplyUndo` in the
 * server): ids and the rows an apply replaced, kept as JSON.
 */
const yoursAssistSchema = z.object({
  /** `waiting`: the operator's AI refused it before answering (a 429); it starts again by itself at `until`. */
  state: z.enum(['running', 'waiting', 'applied', 'failed', 'undone', 'interrupted']),
  runId: z.string().nullable(),
  connectionId: z.string(),
  at: z.number(),
  /** What was applied, by kind. */
  counts: z.record(z.string(), z.number()).nullable(),
  undo: z.unknown().nullable(),
  /** Why it failed or waits, as a short code (`no-model`, `provider`, `invalid`, `apply`; `busy`, `cap`). */
  reason: z.string().max(60).nullable(),
  /** While it waits: when it starts again (ms since the epoch). */
  until: z.number().nullable().optional(),
});
export type YoursAssistRecord = z.infer<typeof yoursAssistSchema>;

/** The months a keeping row may be set to (Privacy → How long we keep things). */
export const KEEPING_MONTHS: readonly number[] = [3, 6, 12, 13, 24, 36];

/** The languages the visitor banner is written in: the `/x/` pages' eight. */
export const BANNER_LOCALES = ['en-US', 'de-DE', 'fr-FR', 'cs-CZ', 'da-DK', 'ar-EG', 'zh-CN', 'zh-TW'] as const;
export type BannerLocale = (typeof BANNER_LOCALES)[number];

/** The longest words of the banner the owner may write. */
export const BANNER_WIDTHS = { title: 80, text: 500, yes: 30, no: 30 } as const;

/** The owner's banner in one language: each field set replaces the engine's default; a field left out keeps it. */
export const bannerWordsSchema = z
  .object({
    title: z.string().trim().min(1).max(BANNER_WIDTHS.title).optional(),
    text: z.string().trim().min(1).max(BANNER_WIDTHS.text).optional(),
    yes: z.string().trim().min(1).max(BANNER_WIDTHS.yes).optional(),
    no: z.string().trim().min(1).max(BANNER_WIDTHS.no).optional(),
  })
  .strict();
export type BannerWords = z.infer<typeof bannerWordsSchema>;

/**
 * An app-instance slug: the URL segment naming ONE tenant of a hosted app.
 *
 * Lowercase kebab, because it is typed into a URL bar and read back off one.
 * `staff` and `customer` are refused by name — the slug sits in the same
 * position as the SIDE, and a slug called `staff` would make
 * `/apps/clients/staff/` mean two things at once. Refusing them here is the
 * whole reason that ambiguity cannot occur rather than merely being unlikely.
 */
export const surfaceInstanceSlug = z
  .string()
  .min(1)
  .max(32)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'must be lowercase letters, digits and single hyphens')
  .refine((v) => v !== 'staff' && v !== 'customer', {
    message: '`staff` and `customer` are reserved — they name a side, not an instance',
  });

/**
 * A customer surface's id: what a domain, a session, a sign-in link and an
 * app's own per-surface settings name it by. `main` is surface one, which
 * every install has.
 */
export const customerSurfaceId = z
  .string()
  .min(1)
  .max(32)
  .regex(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/, 'must start with a letter, then lowercase letters, digits and single hyphens');

/** The id of surface one: an install's customer side as it always was. */
export const MAIN_SURFACE = 'main';
/** The most customer surfaces one install may have, surface one included. */
export const CUSTOMER_SURFACES_MOST = 8;
/** The longest name an owner may give a surface. */
export const CUSTOMER_SURFACE_NAME_MOST = 60;
/** Who may open a customer surface. */
export const SURFACE_AUDIENCES = ['open', 'signed-in', 'group'] as const;
export type SurfaceAudience = (typeof SURFACE_AUDIENCES)[number];

export interface CustomerSurfaceSetting {
  id: string;
  /** The owner's name for it. Absent only on surface one: the app's own name is used. */
  name?: string | undefined;
  /** Absent is `open`. */
  audience?: SurfaceAudience | undefined;
  /** Switched off: only what an app keeps open on every surface answers. */
  off?: true | undefined;
  /** A skin package attached to this install; null is none; absent is the install's own. */
  skin?: string | null | undefined;
}

export const customerSurfaceSchema = z
  .object({
    id: customerSurfaceId,
    name: z.string().trim().min(1).max(CUSTOMER_SURFACE_NAME_MOST).optional(),
    audience: z.enum(SURFACE_AUDIENCES).optional(),
    off: z.literal(true).optional(),
    skin: z.string().min(1).max(80).nullable().optional(),
  })
  .strict();

/** The longest message an owner may show on a coming-soon page. */
export const COMING_SOON_MESSAGE_MOST = 280;

/** A calendar day as `YYYY-MM-DD` that is a real day (no 31 February). */
export function isCalendarDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const day = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(day.getTime()) && day.toISOString().slice(0, 10) === value;
}

/** What a customer address that is "coming soon" shows: the owner's short message and the day it opens, both optional. */
export interface ComingSoonSetting {
  message?: string | undefined;
  /** `YYYY-MM-DD`. */
  opensOn?: string | undefined;
}

export const comingSoonSchema = z
  .object({
    message: z.string().trim().min(1).max(COMING_SOON_MESSAGE_MOST).optional(),
    opensOn: z.string().refine(isCalendarDay, 'must be a day as YYYY-MM-DD').optional(),
  })
  .strict();

/**
 * True when `value` is a web address a stranger's browser opens safely:
 * `https://`, a host, no user name or password in it.
 */
export function isHttpsPageUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname !== '' && url.username === '' && url.password === '';
  } catch {
    return false;
  }
}

/** True when `value` is exactly the origin `URL` serializes for it. */
function isHttpOrigin(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.origin === value;
  } catch {
    return false;
  }
}

const smtpSchema = z
  .object({
    host: z.string(),
    port: z.number().int().min(1).max(65535),
    user: z.string(),
    passEncrypted: z.string(),
    from: z.string(),
    secure: z.boolean(),
    /**
     * Mail goes out through a Microsoft or Google sign-in instead (Graph
     * `sendMail`, Gmail `messages.send`), with `user` the account that signed
     * in and no password. Its tokens are not here: `adminium_mail_send_grants`.
     */
    signIn: z.enum(['microsoft', 'google']).optional(),
  })
  .nullable();

/**
 * One configured From address. A document's `brand.fromEmail` must be one of
 * these or `email.smtp.from` — a relay refuses or spam-folders an arbitrary
 * From (SPF/DKIM), so the choice is a list an operator curates, not a text
 * field a template fills.
 */
const emailSenderSchema = z.object({
  name: z.string().max(120),
  address: z
    .string()
    .trim()
    .min(3)
    .max(320)
    .refine((value) => value.includes('@'), 'must be an email address'),
});
export type EmailSender = z.infer<typeof emailSenderSchema>;

const llmProviderSchema = z
  .enum(['anthropic', 'openai', 'openai-compatible', 'ollama', 'adminium-managed'])
  .nullable();

/**
 * One row of the desktop capability grant table.
 *
 * A grant is the record that an installed micro-SaaS manifest was consented to a
 * host capability — `{ manifestId, capabilityId }` is its identity, `grantedAt`
 * its audit trail. The desktop `CapabilityHost` reads these to decide whether a
 * `capabilities.invoke` may reach a provider; a call with no matching grant is
 * refused with `CAPABILITY_NOT_GRANTED`. The dashboard's consent step writes one
 * and its revoke control removes one.
 *
 * Bounds, not free strings: `capabilityId` is a dotted id from a closed host
 * vocabulary (`printer.escpos`, …) and `manifestId` a reverse-DNS app id, so both
 * are short. This is the meta-store boundary; the route validates `capabilityId`
 * against the known set on top of it.
 */
export const capabilityGrantSchema = z.object({
  manifestId: z.string().min(1).max(200),
  capabilityId: z.string().min(1).max(120),
  grantedAt: z.number().int().nonnegative(),
});
export const capabilityGrantsSchema = z.array(capabilityGrantSchema);

/** One consented desktop capability grant. */
export type CapabilityGrant = z.infer<typeof capabilityGrantSchema>;

const automationFirstStartsSchema = z.object({
  since: z.number().int(),
  connections: z.array(z.string()),
  rules: z.record(z.string(), z.object({ matches: z.number().int(), at: z.number().int(), updatedAt: z.number().int() })),
  by: z.object({ id: z.string(), at: z.number().int() }).nullable(),
});

const workedOutAgainSchema = z.object({
  left: z.array(z.string()),
  by: z.object({ id: z.string(), at: z.number().int() }).nullable(),
  /** Databases where a hold kept a row as it was, with the holds there were: looked through again once one of them has ended. */
  held: z.array(z.object({ connection: z.string(), holds: z.array(z.string()) })).optional(),
  /** Databases that refused a row or could not be read to their end: how often, and what was done so far. */
  tries: z.array(z.object({ connection: z.string(), times: z.number().int(), rows: z.number().int(), audit: z.number().int(), removedRows: z.number().int() })).optional(),
  /** Rows that may be a removed person's, for a person to decide on: their keys and columns, never a value. */
  maybe: z.array(z.object({ connection: z.string(), table: z.string(), key: z.string(), columns: z.array(z.string()) })).optional(),
  /** Rows of that list somebody said are right, kept while their database may be looked through again. */
  right: z.array(z.object({ connection: z.string(), table: z.string(), key: z.string() })).optional(),
  /** How many such rows of a database the list has no room for: looked for again once those on it are decided. */
  more: z.array(z.object({ connection: z.string(), count: z.number().int() })).optional(),
});

const copiesLeftSchema = z.object({
  by: z.object({ id: z.string(), at: z.number().int() }).nullable(),
  /** The add-ons looked through, each with a hash of what it said then that its rows hold of people. */
  seen: z.array(z.object({ connection: z.string(), addOn: z.string(), says: z.string() })),
  /** Those where a hold kept a row as it was, with the holds there were. */
  held: z.array(z.object({ connection: z.string(), addOn: z.string(), holds: z.array(z.string()) })).optional(),
  /** Those that could not be looked through to their end, and how often. */
  tries: z.array(z.object({ connection: z.string(), addOn: z.string(), times: z.number().int() })).optional(),
  /** Rows that may be a removed person's, for a person to decide on: keys and columns, never a value. `source`: the row of the app each was made of. */
  maybe: z.array(z.object({ connection: z.string(), addOn: z.string(), app: z.string(), table: z.string(), key: z.string(), columns: z.array(z.string()), source: z.object({ table: z.string(), key: z.string() }).nullable() })).optional(),
  /** Rows of that list somebody said are right. */
  right: z.array(z.object({ connection: z.string(), table: z.string(), key: z.string() })).optional(),
  /** How many such rows of an app's people the list has no room for: looked for again once those on it are decided. */
  more: z.array(z.object({ connection: z.string(), addOn: z.string(), app: z.string(), count: z.number().int() })).optional(),
});

/** How one MySQL connection reads its `DATETIME`s: this server's zone, and what a day in January and one in July come out as. */
const clockSchema = z.object({ zone: z.string(), reads: z.array(z.number().int()) });

export const SETTINGS_REGISTRY = {
  'appearance.theme': def<z.infer<typeof themeSchema>>(themeSchema, 'system', 'Default UI theme', P),
  'appearance.accent': def<z.infer<typeof accentSchema>>(accentSchema, 'indigo', 'Default accent color', P),
  'appearance.density': def<z.infer<typeof densitySchema>>(densitySchema, 'comfortable', 'Default layout density', P),
  'locale.default': def<z.infer<typeof localeSchema>>(localeSchema, 'en_US', 'Default locale', P),
  /**
   * How the menu shows workspaces, for everyone on the server (the admin's
   * choice): `all` — each workspace a block in one menu (the default: making
   * a second workspace takes nobody's pages away), or `one` — one workspace at
   * a time behind a switcher. Read only once a workspace exists.
   */
  'ui.workspaceView': def<'one' | 'all'>(z.enum(['one', 'all']), 'all', 'How the menu shows workspaces', P),
  /**
   * Monotonic stamp over the runtime-translation tables. Every mutation
   * bumps it inside its own transaction, and clients key their bundle
   * cache / ETag on it.
   *
   * NOT `MAX(updated_at)` over the rows: reset-to-built-in is a hard DELETE,
   * so the most common admin operation is invisible to a max-timestamp — the
   * cache would go stale exactly when an admin undoes a bad edit.
   *
   * NOT portable. This is instance state, not authored configuration: a
   * counter from another install means nothing here, and carrying it would
   * let an imported bundle push a target instance's clients into believing
   * they already hold the newest strings.
   */
  'i18n.version': def(z.number().int().min(0), 0, 'Runtime-translation version stamp'),
  /**
   * The most tokens one AI fill of a language may spend, per role, for a
   * person who may fill words with AI (`translations.ai`) but not choose the
   * connection or model (`llm.run`): their fill runs on the default
   * connection and its cap is this, read-only. A role not named here has the
   * server's default limit. Keyed by role id, so not portable.
   */
  'translations.aiRunLimits': def<Record<string, number>>(
    z.record(z.string().max(40), z.number().int().min(1_000).max(50_000_000)),
    {},
    'Tokens one AI fill of a language may spend, per role without llm.run',
  ),
  'branding.appName': def(z.string().min(1).max(60), 'Adminium', 'Application display name', P),
  'branding.logoFileId': def<string | null>(z.string().nullable(), null, 'Logo file id', P),
  /**
   * The `v<version>` chip in the sidebar rail. On by default — knowing which
   * build you are looking at is a support handshake — but a white-labelled
   * deployment is entitled to hide the fact that it is Adminium underneath.
   */
  'branding.showVersion': def(z.boolean(), true, 'Show the app version in the sidebar', P),
  'branding.faviconFileId': def<string | null>(z.string().nullable(), null, 'Favicon file id', P),
  'offline.pages': def(z.boolean(), true, 'Whether pages that say so open again without a signal. Off, every phone empties what it kept', P),
  'auth.sessionTtlHours': def(z.number().int().min(1).max(8760), 720, 'Session lifetime in hours', P),
  /**
   * ADVISORY, NOT A PERIMETER — the name overpromises, so read this before
   * relying on it. Exactly two things in the product read this flag:
   *
   * 1. `apps/server/src/routes/auth/handlers.ts` — `needsTwoFactorSetup` puts
   *    `twoFactorSetupRequired` on the login reply and on `GET /auth/session`
   *    when the account has no TOTP. That is a SIGNAL for the client to route
   *    into the enroll flow, deliberately not a denial: `/auth/2fa/enroll` and
   *    `/auth/2fa/activate` are themselves `requireAuth`, so refusing the
   *    session would leave the user no door to enroll through.
   * 2. Same file, `disable2faHandler` — `POST /auth/2fa/disable` throws
   *    ForbiddenError while the flag is on, so an account that IS enrolled
   *    cannot opt back out.
   *
   * NOTHING ELSE READS IT. In as many words: no server-side preHandler blocks
   * an un-enrolled principal. A caller that simply ignores the signal — any
   * API client that is not our dashboard — holds a full session and can call
   * every route without ever enrolling. API-key principals are outside the
   * question structurally: `apps/server/src/plugins/auth.ts` resolves an
   * `Authorization: Bearer adm_…` key and returns before a session exists, so
   * no session-conditioned gate could reach them even if one were added. What
   * this flag hardens is enrollment (you cannot leave once in), not access.
   *
   * Marked `P`, so a config bundle carries it: `adminium import-zip` replays
   * settings through `settingsRepo.set` (see the import service under
   * `apps/server/src/export/`), which can land `true` on an instance where
   * nobody has TOTP enrolled. Survivable precisely BECAUSE it is not a
   * perimeter — everyone can still log in — so the recovery is to turn it off
   * at Settings → Security (`PUT /settings/security`, needs `settings.manage`).
   * If no admin UI is reachable, the floor is SQL; there is no
   * `adminium settings` subcommand to do it with:
   *
   *     DELETE FROM adminium_settings WHERE key = 'auth.require2fa';
   *
   * Deleting the row suffices — `packages/meta/src/repos/settings.ts` `get()`
   * returns the registry default when no row exists, and that default is
   * `false`.
   */
  'auth.require2fa': def(z.boolean(), false, 'Require TOTP for all users', P),
  'auth.allowSignup': def(z.boolean(), false, 'Allow self-signup (default invite-only)', P),

  /*
   * The public API's runtime off switch (level 2).
   *
   * DEFAULT FALSE, and deliberately NOT `portable`. It is an instance-level
   * decision about whether this database is reachable from the internet, and
   * carrying it in a config bundle would turn "I replayed my setup on a new
   * box" into "I published a database I had not scoped yet". That is the same
   * class of mistake as `system.superAdminCreatedAt` travelling in a bundle,
   * which is the incident this file's `portable` comment was written for.
   *
   * Level 1 (`ADMINIUM_PUBLIC_API_ORIGINS`) still gates registration, so this
   * key does nothing on an instance that never opted in — two independent
   * switches, both of which must be on.
   */
  'publicApi.enabled': def(z.boolean(), false, 'Serve the scoped public API at /api/v1/public'),
  /*
   * Whether maps are shown: one switch for the whole install. `null` until
   * somebody answers — the install of the first app that shows maps asks,
   * with the tick on. NOT portable: showing a map makes each browser fetch
   * map pictures from a map server, which is this install's own decision.
   */
  // The video players a customer page may embed in a frame (plan 92, LA3): names from Adminium's own fixed list
  // (`MEDIA_PLAYER_KEYS`), switched on by the owner in Studio; their origins go into `frame-src` on customer pages
  // only. An origin off the list can never be stored: the list is the schema.
  'media.players': def<MediaPlayerKey[]>(z.array(z.enum(MEDIA_PLAYER_KEYS)).max(MEDIA_PLAYER_KEYS.length), [], 'Video players customer pages may embed', P),
  'maps.enabled': def<boolean | null>(z.boolean().nullable(), null, 'Show maps (their pictures come from the map server)'),
  /*
   * Whether the SERVER asks the routing server for a route along roads. Off
   * until somebody switches it on in Settings → Maps: it sends the ordered
   * positions of a route's stops to another server. NOT portable, for the
   * same reason as the switch above.
   */
  'maps.routing': def(z.boolean(), false, 'Ask the routing server for routes along roads'),
  /*
   * The public API documentation page, `/api-docs`. It shows anyone
   * the endpoints that live keys can call. DEFAULT FALSE and NOT portable, for
   * the reason above: publishing a description of this database is an
   * instance-level decision, and a config bundle replayed onto a new box must
   * not make it.
   */
  'publicApi.docsEnabled': def(z.boolean(), false, 'Serve the public API documentation page at /api-docs'),

  /*
   * WHERE a hosted app's surfaces appear.
   *
   * `surfaces.apps` — per app key, whether the STAFF surface is blended into
   * this dashboard (`internal`, the default whenever a staff surface exists) or
   * left as its own thing (`external`). Hosted is the normal case and "we do
   * not need another surface" is the point of the whole wave, so external is
   * the OPT-OUT, not the default.
   *
   * `connectionId` on the same record is WHICH DATABASE that staff surface
   * reads. A customer surface already answers this: its publishable key names a
   * scope and a scope names a connection, `NOT NULL` since wave 0014. The staff
   * side has no key by design — it reads through the operator's session — and
   * the key was also the thing carrying that identity, so nothing replaced it.
   * The app was left to infer its database from "the only one serving", which
   * is a guess that holds until an instance has two connections and then fails
   * as a schema mismatch against somebody else's tables.
   *
   * Optional, and absent keeps the old inference: a single-connection instance
   * — nearly all of them — needs no answer here, and demanding one would make
   * every existing surface stop booting on upgrade.
   *
   * `instances` serves the SAME app over MORE THAN ONE database — the shape the
   * dashboard's own generated pages have always had, where every page carries a
   * `connectionId` and two connections simply produce two sets. Each entry adds
   * a mount at `/apps/<appKey>/<slug>/<side>/` reading its own connection; the
   * unslugged `/apps/<appKey>/<side>/` stays exactly where it is, reading
   * `connectionId` above, so no existing URL moves.
   *
   * THE SLUG GOES BEFORE THE SIDE, and that is not cosmetic. After it —
   * `/apps/clients/staff/<slug>` — the segment collides with the app's own
   * routes, and `/apps/clients/staff/invoices` becomes a question with two
   * answers. Before it, the only values in that position are `staff`, `customer`
   * and slugs, so refusing those two names as slugs makes the ambiguity
   * impossible rather than merely unlikely.
   *
   * `name` is what the operator CALLS this app, overriding the name the app
   * was built with. Every app ships its own — "Outline", "Wren House" — baked
   * into its bundle as an i18n string and emitted into `surface.json` in all
   * eight locales. That is a fine default and a poor permanent answer: the
   * name belongs to the business running the app, not to the sample it was
   * shipped as, and rebuilding a bundle to change a word is not something an
   * operator can do.
   *
   * ONE STRING, NOT EIGHT. The app's own labels are localized because the app
   * ships them; this one is typed by an operator who has one name for their
   * business and uses it in every language. Absent means "use what the app
   * ships", which is why it is optional rather than seeded with the app's
   * label — a stored copy would silently stop tracking the app's own name
   * across upgrades.
   *
   * `surfaces.domains` — `host → {appKey, side}`. A request whose `Host`
   * matches serves that surface at `/` instead of the dashboard.
   *
   * NEITHER IS PORTABLE, and a domain map is the clearest case in this file.
   * It names one instance's DNS. Carrying it in a config bundle would point a
   * fresh install at a domain it does not own and take the dashboard away from
   * whoever restored the bundle — the `system.superAdminCreatedAt` lesson in
   * this file's own header, with a worse blast radius.
   *
   * Both are read on a HOT path (Host routing runs per request), so both go
   * through the same short-TTL cache as `publicApi.enabled` rather than a
   * meta-store SELECT per request.
   */
  'surfaces.apps': def<
    Record<
      string,
      {
        staff?: 'internal' | 'external' | undefined;
        name?: string | undefined;
        connectionId?: string | undefined;
        instances?: { slug: string; connectionId: string }[] | undefined;
        /** Sides switched off: not served, and their pages say "not available". */
        off?: ('staff' | 'customer')[] | undefined;
        /** The install's customer surfaces beyond (or describing) surface one, `main`. */
        customerSurfaces?: CustomerSurfaceSetting[] | undefined;
      }
    >
  >(
    z.record(
      z.string(),
      z.object({
        staff: z.enum(['internal', 'external']).optional(),
        name: z.string().trim().min(1).max(60).optional(),
        connectionId: z.string().min(1).optional(),
        instances: z
          .array(
            z.object({
              slug: surfaceInstanceSlug,
              connectionId: z.string().min(1),
            }),
          )
          .max(32)
          .refine(
            (list) => new Set(list.map((i) => i.slug)).size === list.length,
            { message: 'instance slugs must be unique within an app' },
          )
          .optional(),
        /*
         * In the zod schema AND the type above: the repo parses on read and
         * write, and a key only the type knows is stripped without a word.
         */
        off: z
          .array(z.enum(['staff', 'customer']))
          .max(2)
          .refine((list) => new Set(list).size === list.length, { message: 'each side once' })
          .optional(),
        customerSurfaces: z
          .array(customerSurfaceSchema)
          .max(CUSTOMER_SURFACES_MOST)
          .refine((list) => new Set(list.map((surface) => surface.id)).size === list.length, { message: 'each surface id once' })
          .optional(),
      }),
    ),
    {},
    'Per-app surface placement, display name, connection binding, extra instances and switched-off sides',
  ),
  'surfaces.domains': def<
    Record<string, { appKey: string; side: 'staff' | 'customer'; instance?: string | undefined; surface?: string | undefined; primary?: true | undefined }>
  >(
    z.record(
      z.string(),
      z.object({
        appKey: z.string().min(1),
        side: z.enum(['staff', 'customer']),
        /*
         * Which INSTANCE this host serves. Absent is the app's own mount,
         * which is what every existing mapping means and keeps meaning. A host
         * is the only signal a mapped domain has — the app cannot read the
         * mapping — so the server has to answer with it rather than expect the
         * bundle to work it out.
         */
        instance: surfaceInstanceSlug.optional(),
        /*
         * Which of the install's CUSTOMER surfaces this host serves. Absent is
         * surface one (`main`), which is what every mapping from before
         * surfaces means. `primary` marks the host a surface's mail links use.
         */
        surface: customerSurfaceId.optional(),
        primary: z.literal(true).optional(),
      }),
    ),
    {},
    'Host → app surface mapping; the operator points DNS and their proxy at this instance',
  ),
  /*
   * Hosts an UNINSTALLED app was mapped to. Uninstall takes the mapping away
   * (a stale one refuses every later domains save), but the DNS still points
   * here: without this, the shop's own address fell through to the admin
   * panel's sign-in. A retired host answers 503 until it is mapped again.
   */
  'surfaces.retiredHosts': def<Record<string, { appKey: string; side: 'staff' | 'customer' }>>(
    z.record(z.string(), z.object({ appKey: z.string().min(1), side: z.enum(['staff', 'customer']) })),
    {},
    'Hosts of an uninstalled app: they answer 503, never the dashboard, until mapped again',
  ),
  /*
   * Hosts that serve the add-on pages a stranger sees (`/x/…`: forms today),
   * each with its home page, where `/` sends a visitor. Kept apart from
   * `surfaces.domains` so everything that reads an app's hosts there reads
   * exactly what it always did. A host is in one map or the other, never
   * both (the domains editor saves both at once and refuses a host twice).
   * Not portable, for the reason `surfaces.domains` is not.
   */
  'surfaces.pageHosts': def<Record<string, { home: string }>>(
    z.record(z.string().min(1).max(255), z.object({ home: z.string().min(4).max(200).regex(/^\/x\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/, 'must be a page address under /x/') })),
    {},
    'Hosts that serve the add-on pages (/x/), each with its home page',
  ),
  /*
   * Customer addresses that are COMING SOON, by install address then surface
   * id: every public door of the address answers the engine's coming-soon
   * page until the owner sets it live (`surfaces/coming-soon.ts`). A key of
   * its own rather than a field of `surfaces.apps`' surfaces: that schema is
   * strict, so a server older than 0.3.90 would refuse the whole map (and
   * every mapped domain with it) over one field it does not know; this key
   * it simply never reads. Not portable, for the reason the domains are not.
   */
  'surfaces.comingSoon': def<Record<string, Record<string, ComingSoonSetting>>>(
    z.record(z.string().min(1).max(160), z.record(customerSurfaceId, comingSoonSchema)),
    {},
    'Customer addresses that answer a coming-soon page, with the owner’s message and opening day',
  ),
  /*
   * The every-install switch of Studio's Skins view: per app, the skin
   * package (key and exact version) every install of that app wears, on
   * each surface set to "Same as the install". A read-time override
   * (`plugins/surfaces.ts`, `skinPackageOf`): no install's own pick is
   * rewritten, so switching it off brings each install's own choice back.
   * Not portable: the packages it names are this server's.
   */
  'skins.everyInstall': def<Record<string, { key: string; version: string }>>(
    z.record(z.string().regex(/^[a-z][a-z0-9-]{1,79}$/), z.object({ key: z.string().regex(/^[a-z][a-z0-9-]{1,79}$/), version: z.string().min(1).max(64) }).strict()),
    {},
    'Per app, the skin package every install of it wears on surfaces that follow the install',
  ),
  /*
   * Each shop's own skin choice: per install (its manifest row id), the skin
   * package key its surfaces set to "Same as the install" wear, while that
   * package is attached to it and switched on. Set by "Use on this shop" and
   * "Use on…"; read after the every-install switch and before "the first
   * attached" (`plugins/surfaces.ts`, `skinPackageOf`). A surface with a pick
   * of its own keeps it. Not portable: the installs it names are this server's.
   */
  'skins.installChoice': def<Record<string, string>>(
    z.record(z.string().min(1).max(80), z.string().regex(/^[a-z][a-z0-9-]{1,79}$/)),
    {},
    'Per install, the skin package its surfaces that follow the install wear',
  ),
  'auth.passwordMinLength': def(z.number().int().min(8).max(128), 10, 'Minimum password length', P),
  'email.smtp': def<z.infer<typeof smtpSchema>>(smtpSchema, null, 'SMTP transport; email features degrade gracefully when unset', { secret: true, portable: true }),
  // ── email documents ───────────────────────────────────────────────────────
  //
  // `email.senders` is the From addresses a document may choose beyond
  // `email.smtp.from` (which is always the implicit first entry). Portable:
  // it is configuration the operator authored, not a secret and not identity.
  'email.senders': def<EmailSender[]>(z.array(emailSenderSchema).max(50), [], 'Configured From addresses a document may send from', P),
  // The cap on one message's attachments, enforced when a document is saved
  // and re-checked when it is queued. 10 MiB is where most relays start
  // refusing; the floor keeps a PDF possible and the ceiling stays under the
  // 50 MiB the strictest common providers accept.
  'email.maxAttachmentBytes': def(z.number().int().min(262_144).max(52_428_800), 10_485_760, 'Largest total attachment payload per message, in bytes', P),
  /**
   * The build and translation stamp the built-in templates were last seeded
   * from. A boot that finds the same stamp skips the seed, which would
   * otherwise load every locale's words into memory on each start. Instance
   * state, so not portable.
   */
  'email.builtinsSeededFor': def<string | null>(z.string().max(200).nullable(), null, 'What the built-in email templates were last seeded from'),
  /**
   * The languages the e-mail templates are kept in, one row per template and
   * language. Null until the first account is made (then: the language chosen
   * there), and on an install from before the setting (then: the languages its
   * rows are in). A mail to a person who reads another language uses the
   * shipped text of that language, with no row.
   */
  'email.templateLanguages': def<string[] | null>(z.array(z.string().max(35)).min(1).max(100).nullable(), null, 'Languages the e-mail templates are kept in', P),
  'llm.provider': def<z.infer<typeof llmProviderSchema>>(llmProviderSchema, null, 'LLM provider', P),
  'llm.apiKey': def<string | null>(z.string().nullable(), null, 'LLM provider API key', { secret: true, portable: true }),
  'llm.model': def<string | null>(z.string().nullable(), null, 'LLM model override (null = provider default)', P),
  'llm.baseUrl': def<string | null>(z.string().nullable(), null, 'Base URL for openai-compatible / ollama', P),
  'llm.maxOutputTokens': def<number | null>(z.number().int().positive().nullable(), null, 'Max output tokens (null = provider default)', P),
  /**
   * The schema assistant's one run on the user's own database (`yours`, an
   * operator project): which run, how it ended, and the before-image of its
   * apply, so the owner can undo it later (`POST /llm/yours-assist/undo`).
   * Written only by the server. Instance state: never portable.
   */
  'llm.yoursAssist': def<YoursAssistRecord | null>(yoursAssistSchema.nullable(), null, "The schema assistant's first run on the user's database, and its undo"),
  'retention.auditLogDays': def(z.number().int().min(30).max(3650), 365, 'Audit log retention in days', P),
  // Not portable: a bundle must not shorten who-opened-what. The sweep never keeps it under a year (`retention/floors.ts`).
  'retention.readLogDays': def(z.number().int().min(365).max(3650), 730, 'Read log retention in days'),
  // Written only by the nightly pass. Never portable: another server has counted nothing yet.
  'retention.recordClassStarts': def<Record<string, RecordClassStart>>(z.record(z.string(), recordClassStartSchema), {}, 'What the nightly pass said each record class will delete, and from when'),
  'retention.recordClassStays': def<Record<string, RecordClassStays>>(z.record(z.string(), recordClassStaysSchema), {}, 'The rows past their time the nightly pass had to leave, by record class, and since when that was said.'),
  'retention.exportsDays': def(z.number().int().min(1).max(365), 30, 'Export artifact retention in days', P),
  'retention.webhookDeliveriesDays': def(z.number().int().min(1), 30, 'Webhook delivery log retention in days', P),
  'retention.automationRunsDays': def(z.number().int().min(1), 90, 'Automation run retention in days', P),
  'retention.notificationsDays': def(z.number().int().min(1), 90, 'Read-notification retention in days', P),
  'retention.llmRunsDays': def(z.number().int().min(1), 90, 'Unapplied LLM run retention in days', P),
  'retention.jobsDays': def(z.number().int().min(1), 30, 'Finished job retention in days', P),
  // Hourly public API request counts. The keys page shows the last
  // 24 hours; the rest is kept for this many days.
  'retention.publicRequestStatsDays': def(z.number().int().min(1).max(365), 30, 'Public API request count retention in days', P),
  'retention.paymentEventsDays': def(z.number().int().min(7).max(3650), 90, 'Days a handled payment event is kept (attempts, payments and refunds are kept)', P),
  // ── the page assistant ────────────────────────────────────────────────────
  //
  // What the assistant is called wherever it introduces itself. Portable: it
  // is a name the operator chose, and it means the same on any instance.
  'assistant.name': def(z.string().min(1).max(40), 'Milo', 'What the page assistant is called', P),
  /*
   * May the assistant's tools read ROWS from a connected database — masked,
   * grant-checked per table and capped per call — or only documents and schema?
   *
   * NOT portable, and that is the whole point of the flag being opt-in. This
   * is one instance's privacy policy about its own customers' data. Importing
   * a bundle somebody else exported must never be what switches it on.
   */
  'assistant.rowData': def(z.boolean(), true, 'Let the page assistant read masked rows from a connection'),
  /*
   * How much of the assistant one person may use in a day, in tokens (what a
   * provider bills by), counted over the UTC day. 0 means no limit. The
   * default is about 25 of the largest turns measured, and many more plain
   * questions. Portable: it is a number an operator chose.
   */
  'assistant.dailyTokens': def(z.number().int().min(0).max(1_000_000_000), 500_000, 'Tokens a person may use with the page assistant in a UTC day (0 = no limit)', P),
  /**
   * Speaking to the assistant. Off until somebody with the settings permission
   * turns it on: a recording leaves the browser (to the workspace's own model
   * service, or to the browser's speech service), and that is a decision.
   * NOT portable: another workspace's choice must not switch a microphone on here.
   */
  'assistant.voice.input': def(z.boolean(), false, 'Let people speak to the page assistant'),
  /** Minutes a person may dictate in a UTC day (0 = no limit). Portable: a number an operator chose. */
  'assistant.voice.dailyMinutes': def(z.number().int().min(0).max(1_440), 30, 'Minutes a person may dictate to the page assistant in a UTC day (0 = no limit)', P),
  /** The assistant reading its replies aloud, with the browser's own voice: nothing leaves the browser. */
  'assistant.voice.output': def(z.boolean(), true, 'Let the page assistant read its replies aloud', P),
  /**
   * Whether the assistant's button is put on an app's own staff address (a
   * staff side opened by itself, or on a mapped host), for the people who may
   * use the assistant. Off keeps it to the dashboard without touching roles.
   * Portable: it is a choice an operator made.
   */
  'assistant.staffAddresses': def(z.boolean(), true, 'Show the page assistant on an app’s own staff addresses', P),
  /**
   * What the assistant may DO, beyond reading: four switches, each off until
   * somebody with the settings permission turns it on. Off, the assistant is
   * not offered the action at all, and a confirm of one is refused whatever a
   * proposal says. A person still needs their own grant on the table or the
   * page, and still confirms each time.
   *
   * NOT portable: importing another workspace's settings must never switch
   * writing on here.
   */
  'assistant.abilities': def(
    z.object({ create: z.boolean(), change: z.boolean(), send: z.boolean(), delete: z.boolean() }).strict(),
    { create: false, change: false, send: false, delete: false },
    'What the page assistant may do beyond reading: create, change, send, delete',
  ),
  /**
   * The most rows one confirmation may write. 50 is the ceiling until a larger
   * confirm has been measured: each row is its own full write.
   */
  'assistant.maxRows': def(z.number().int().min(1).max(50), 50, 'Rows one confirmation of the page assistant may write', P),
  'retention.assistantSessionsDays': def(z.number().int().min(1), 30, 'Closed assistant session retention in days', P),
  // ── Adminium Designer ─────────────────────────────────────────────────────
  //
  // The limits a building turn runs under, shown to the person on the page.
  // A step is one call to the model; tokens are input and output together,
  // as the provider reports them (estimated when it reports none). The
  // session's ceiling is what keeps a long session from spending without end.
  'designer.maxSteps': def(z.number().int().min(5).max(500), 60, 'Model calls one Designer turn may make', P),
  'designer.turnTokens': def(z.number().int().min(10_000).max(5_000_000), 1_500_000, 'Tokens after which a Designer turn warns the person (it ends nothing)', P),
  'designer.sessionTokens': def(z.number().int().min(100_000).max(50_000_000), 15_000_000, 'Tokens after which a Designer session warns the person (it ends nothing)', P),
  // ── pictures made with AI ──
  // Each picture is charged to the account of the key it is made with, so none of these is portable: another
  // workspace's choice must never spend a key here. The service is chosen by someone who may set up AI
  // (`llm.run`); until then nothing is made. `keyHash` ties the choice to the key it was made for.
  'designer.pictures.maker': def<{ id: string; provider: string; keyHash: string; model: string } | null>(
    z.object({ id: z.string().max(40), provider: z.string().max(40), keyHash: z.string().max(64), model: z.string().max(120) }).strict().nullable(),
    null,
    'The service and model that make pictures with AI in the Designer',
  ),
  // Counted in pictures, a UTC day at a time. 0 turns making off (not "no limit", unlike voice).
  'designer.pictures.perDay': def(z.number().int().min(0).max(10_000), 20, 'Pictures a person may make with AI in a UTC day (0 = off)'),
  'designer.pictures.perDayAll': def(z.number().int().min(0).max(100_000), 100, 'Pictures everybody together may make with AI in a UTC day (0 = off)'),
  'designer.pictures.perTurn': def(z.number().int().min(0).max(50), 8, 'Pictures one Designer chat turn may make (0 = the chat makes none)'),
  'designer.pictures.chat': def(z.boolean(), true, 'Let the Designer make pictures in the chat'),
  // The owner `adminium design` made with no password; null once `adminium owner set` gave them one.
  // Not portable: it is this instance's own user id, and it is what lets the design link sign them in.
  // The live Designer's switch (a Super Admin's, in Settings → AI), and the id written into the project folder when
  // it was switched on: a folder that comes back without it was not kept, and the switch goes off. Not portable.
  'designer.live': def(z.boolean(), false, 'Adminium Designer is switched on for this server'),
  'designer.liveId': def<string | null>(z.string().max(80).nullable(), null, 'The id the live Designer wrote into the project folder'),
  'designer.localOwnerId': def<string | null>(z.string().nullable(), null, 'The owner adminium design made, until they have a password'),
  // Kept when the one above is cleared: who the project was made for. A host on the person's own computer (the
  // desktop app) signs this owner in there whether or not they have a password; nothing else reads it to sign in.
  'designer.ownerId': def<string | null>(z.string().nullable(), null, 'The owner adminium design made, kept once they have a password'),
  // ── files & storage ───────────────────────────────────────────────────────
  //
  // `files.maxBytes` default is 200 MiB figure, which is also the number the
  // File Manager comp puts in front of the user. The hard ceiling is 2 GiB and
  // is below S3's 5 GiB single-PUT limit by design: one request, one
  // spool, one PUT, no multipart.
  'files.maxBytes': def(z.number().int().min(1024).max(2_147_483_648), 209_715_200, 'Largest single upload, in bytes', P),
  // The SECURITY BOUNDARY, not a convenience list. A type absent from
  // here is refused whatever the file claims to be and whatever a column's
  // `accept` allows — a column narrows this, it never widens it.
  'files.allowedTypes': def(
    z.array(z.string().min(1).max(20)),
    // TIFF (kept, handed back as a download), and a shop's models and web fonts (each read whole as it is uploaded),
    // since the release that knows them; a phone's recording (M4A) and a video's captions (WebVTT) since plan 92's,
    // added to a list an owner already saved by migration 0215 (where it took MP3 or text).
    ['pdf', 'png', 'jpeg', 'gif', 'webp', 'heic', 'svg', 'zip', 'office', 'mp4', 'mp3', 'wav', 'webm', 'ogg', 'csv', 'text', 'markdown', 'json', 'tiff', 'glb', 'stl', '3mf', 'woff2', 'm4a', 'vtt'],
    'File types accepted on upload (the sniffed type must be one of these)',
    P,
  ),
  // The owner's own malware scanner (ClamAV's clamd), a stranger's files handed to it before they are kept: its local
  // socket, or a host and port (the mail server's guard decides which hosts may be called). Null: none set up, and a
  // stranger's file is kept with the type check alone. A machine's own setting, so not portable.
  'files.scanner': def<z.infer<typeof fileScannerSchema>>(fileScannerSchema, null, "The malware scanner a stranger's files are handed to"),
  // When everyone who manages storage was told files are being kept unscanned; cleared by the scanner's next answer.
  'files.scannerToldAt': def<number | null>(z.number().int().nullable(), null, 'When the people who manage storage were told the malware scanner did not answer'),
  /**
   * How far the sweep that scans "not scanned" files again has gone: the id of
   * the last one it sent to the scanner. Ids sort by when the file was made, so
   * each file is sent once. Instance state, not portable.
   */
  'files.rescanAfter': def<string | null>(z.string().max(64).nullable(), null, 'The last file the malware scanner was asked about again'),
  /**
   * The file the sweep stopped at because the scanner gave no answer for it,
   * and how many runs in a row it did. Past a few, the sweep passes it over
   * (`files.rescanSkipped`), so one file never stops the rest. Instance state.
   */
  'files.rescanTries': def<{ id: string; tries: number } | null>(
    z.object({ id: z.string().max(64), tries: z.number().int().min(1).max(100) }).strict().nullable(),
    null,
    'The file the malware scanner last failed on when asked again, and how many times',
  ),
  // The files passed over that way, newest last: still "not scanned", a download only, and named on the scanner's card.
  'files.rescanSkipped': def<string[]>(z.array(z.string().max(64)).max(200), [], 'Files the malware scanner failed on again and again, passed over'),
  'files.scannerTimeoutSeconds': def(z.number().int().min(5).max(300), 30, 'Seconds one file may take at the malware scanner before it is kept as not scanned'),
  // An upload nobody attached is litter: the create form was abandoned, the
  // tab was closed. 24 hours is long enough that a form left open over lunch
  // still saves, and short enough that the litter does not accumulate.
  'files.unattachedHours': def(z.number().int().min(1).max(720), 24, 'Hours an unattached upload is kept before it is moved to trash', P),
  // Files strangers upload (a form's file question, a guest's file for an app's column): the bytes of those waiting to
  // be attached, shared between the two pools (`columnsShare` percent to app columns, the rest to forms, so a flood on
  // one never stops the other), and how many files and bytes one network address may send in a day. Past any, an
  // upload is refused and the owner is told (once an hour).
  'publicUploads.quotaBytes': def(z.number().int().min(1_048_576).max(1_099_511_627_776), 2_147_483_648, 'Most bytes of files strangers uploaded, waiting to be attached', P),
  'publicUploads.perAddressDaily': def(z.number().int().min(1).max(10_000), 30, 'Most files one network address may upload in a day', P),
  'publicUploads.columnsShare': def(z.number().int().min(1).max(99), 50, "Percent of the strangers' upload space kept for guests' files in an app's columns (the rest is for forms)", P),
  'publicUploads.perAddressDailyBytes': def(z.number().int().min(1_048_576).max(1_099_511_627_776), 524_288_000, 'Most bytes one network address may upload in a day', P),
  'retention.filesTrashDays': def(z.number().int().min(1).max(365), 30, 'Days a trashed file is kept before its bytes are deleted', P),
  /*
   * NULL BY DEFAULT — kept forever. Every other retention key here has a
   * window because what it sweeps is a BYPRODUCT: a trashed file, an audit
   * batch, an export somebody already downloaded. An issued document is not a
   * byproduct. It went to a customer, it may be the only record of a
   * transaction, and a product that quietly deleted one after ninety days
   * would be destroying business records on a default nobody chose.
   *
   * SCOPE, because O15's own re-read narrowed it: this sweeps the REGISTER —
   * `adminium_documents` and the bytes behind it. Authored templates
   * (`adminium_invoice_documents`) are not expiring business records and are
   * explicitly out of its reach.
   */
  'retention.documentsDays': def(z.number().int().min(1).max(3650).nullable(), null, 'Days an issued document is kept before its file and what it printed are deleted; empty keeps them forever', P),
  // Above this, a grid cell shows the chip rather than the image. There is no
  // server-side resizing — the thumbnail IS the original, rendered
  // small — so the cap is what stops a 40 px box from downloading 12 MB.
  'files.thumbnailMaxBytes': def(z.number().int().min(0).max(52_428_800), 2_097_152, 'Largest image rendered as a grid thumbnail, in bytes', P),
  'retention.auditArchive': def(z.boolean(), false, 'Archive audit batches to adminium_files before deleting', P),
  'telemetry.enabled': def(z.boolean(), false, 'Anonymous telemetry (opt-in)', P),
  // Separate from telemetry.enabled and likewise OFF by default: an update
  // check is an outbound call that discloses the instance's IP + version to
  // the vendor, so a self-hosted instance opts into it explicitly rather than
  // inheriting consent from the telemetry answer.
  'updates.checkEnabled': def(z.boolean(), false, 'Check for new releases (opt-in outbound call)', P),
  // The add-on catalog's switch. ON by default since 0.3.16 (owner's ruling, plan 65
  // C1): a new install lists what adminium.dev offers from its first start, and
  // one click installs an item. Asking for the list tells adminium.dev (and
  // Cloudflare in front of it) this deployment's address, the time and its
  // Adminium version; an install names the item and its version. An install
  // made before 0.3.16 that never stored a value keeps off: migration 0050
  // writes `false` for it, so upgrading starts no outbound call.
  // `ADMINIUM_NETWORK_FEATURES=off` and the desktop's no-network mode both
  // override it downward; nothing overrides it up.
  'addOns.catalogEnabled': def(z.boolean(), true, 'List and install add-ons from adminium.dev (an outbound call)', P),
  // The app catalog's own switch (two switches, not one), on the same terms.
  'apps.catalogEnabled': def(z.boolean(), true, 'List and install apps from adminium.dev (an outbound call)', P),
  // The templates list's own switch, on the same terms. Asked only when someone
  // opens the list or remixes a template, never in the background, so an
  // upgraded install needs no stored `false` to stay quiet.
  'templates.catalogEnabled': def(z.boolean(), true, 'List and remix templates from adminium.dev (an outbound call)', P),
  // ── NOT portable ──────────────────────────────────────────────────────────
  // Everything below identifies THIS instance, records that something already
  // happened to it, or answers a question about the MACHINE it runs on. A
  // bundle that carried any of them would fuse two installs into one identity,
  // decide one device's login policy from another's, or — worst, for the claim —
  // hand a fresh install a "setup already done" flag it can never clear. See
  // `SettingDef.portable`.
  /**
   * "Allow databases on this server" (Studio → Settings → Connections): a
   * source connection may reach any database on this server's own loopback,
   * as well as the hosts the operator names in `ADMINIUM_DATABASE_HOSTS`. A
   * Super Admin switches it on with their password; the operator can lock it
   * off (`ADMINIUM_LOCAL_DATABASES=off`), and then this value is ignored.
   *
   * NEVER portable: loopback is a question about THIS machine (with host
   * networking it is every service on the box), so a bundle, an archive or a
   * config import must never switch it on somewhere else. Its row's
   * `updatedBy` / `updatedAt` are who switched it, and when.
   */
  'connections.allowLocalDatabases': def(z.boolean(), false, 'Source connections may reach databases on this server’s own loopback'),
  /**
   * The desktop shell's answer, mirrored out of `<userData>/config.json`
   * (`singleUser`) at every boot by the composition root. `POST
   * /api/v1/auth/desktop-session` reads THIS — the route refuses while it is
   * false, which is what the "Require login on this device" toggle turns off.
   *
   * NAMING: the store's key is `desktop.single_user`. This registry's convention
   * is `<domain>.<camelCase>` for all 30 of its siblings, and the key is a TS
   * literal type here rather than a string in a doc, so it follows the code.
   *
   * DEFAULT FALSE — i.e. "ask for the password" — even though `config.json`
   * default is `true` checkbox ships ticked. That is not a contradiction, because
   * THIS DEFAULT IS ONLY EVER REACHED WHEN THE MIRROR DID NOT RUN. When the
   * desktop shell passes `ADMINIUM_DESKTOP_SINGLE_USER`, every boot overwrites
   * this row with the user's real answer and the default is dead code; the only
   * world where it decides anything is one where the wrapper failed to tell the
   * server what the user chose.
   *
   * In that world the two candidate defaults fail in opposite directions:
   *
   *   true  ⇒ a user who explicitly turned ON "Require login on this device" is
   *           silently auto-logged-in anyway. The control fails OPEN, against
   *           exactly the threat it exists for (someone else at this keyboard),
   *           and nothing anywhere says so.
   *   false ⇒ auto-login stops working and the user sees the standard login
   *           screen. A visible missing convenience, and their password still
   *           opens the app.
   *
   * A broken promise about a password beats a broken promise about a shortcut, so
   * the unmirrored case fails closed and loudly rather than open and silently.
   *
   * NEVER portable: it is per-DEVICE policy. A bundle that carried it would
   * answer "may this machine skip its login?" using another machine's answer.
   */
  'desktop.singleUser': def(z.boolean(), false, 'Desktop: skip login on this computer'),
  /**
   * The desktop capability grant table. Written by the consent step on manifest
   * install and cleared by its revoke control; read by the main-process
   * `CapabilityHost` on every `capabilities.invoke` to gate a call against a
   * real, revocable grant.
   *
   * NAMING: the `adminium_settings` key is `desktop.capability_grants`.
   * This registry's convention is `<domain>.<camelCase>` — the same override
   * `desktop.singleUser` makes over `desktop.single_user`, and for the same
   * reason: the key is a TS literal type here, so it follows the code.
   *
   * NEVER portable: a grant is a per-DEVICE authorization to touch THIS machine's
   * hardware. A bundle that carried it would silently pre-authorize an app to
   * reach a receipt printer on a machine whose owner never consented.
   */
  'desktop.capabilityGrants': def<z.infer<typeof capabilityGrantsSchema>>(
    capabilityGrantsSchema,
    [],
    'Desktop: consented capability grants',
  ),
  'system.instanceId': def<string | null>(z.string().nullable(), null, 'Stable instance identity (seeded at bootstrap)'),
  'system.bootstrappedAt': def<number | null>(z.number().nullable(), null, 'First-run timestamp (epoch ms)'),
  /**
   * The first-super-admin CLAIM. Its row's PRESENCE — not its value — is the
   * once-only gate: `createFirstSuperAdmin` INSERTs it inside the same
   * transaction that creates the user, so the `key` PRIMARY KEY makes a second
   * (or concurrent) bootstrap attempt fail atomically on every dialect. Never
   * `set()` this key from application code.
   *
   * NEVER portable, for the same reason it is never `set()`: importing it into
   * an instance with zero users closes `/setup/*` (409) forever, so no super
   * admin can be created and nobody can log in. The instance is scrap.
   */
  'system.superAdminCreatedAt': def<number | null>(z.number().nullable(), null, 'First-super-admin bootstrap claim (epoch ms)'),
  /**
   * The one-time setup token's salt and hash (`setup-token.ts`), never the
   * token. Present only while setup is open on a server that asks for one;
   * `createFirstSuperAdmin` deletes it in the transaction that claims the first
   * account. Never portable: it means "this instance is waiting for its owner".
   */
  'system.setupToken': def<{ salt: string; hash: string } | null>(
    z.object({ salt: z.string().regex(/^[0-9a-f]{32}$/), hash: z.string().regex(/^[0-9a-f]{64}$/) }).nullable(),
    null,
    'One-time setup token salt + hash, while first-run setup is open',
  ),
  /*
   * The first-boot source-connection seed, in two keys because the seed has two
   * distinct facts to remember and collapsing them into one produces a dead
   * end.
   *
   * `system.sourceConnectionId` — WHICH row the seed made. Written on the first
   * attempt whether it worked or not, so a retry updates that row instead of
   * inserting a second one every time the container restarts.
   *
   * `system.sourceSeededAt` — that a HEALTHY seed happened. Written only after
   * the DSN probes OK, and it is the once-only gate: set, the seed never runs
   * again, so a connection the operator later deletes STAYS deleted rather than
   * reappearing on the next `docker compose up`.
   *
   * Why not one key. A single claim written on failure too would strand the
   * common mistake — a typo in `ADMINIUM_SOURCE_URL`. `PATCH /connections/:id`
   * takes `name` and `settings` and NOT a DSN (routes/connections/schema.ts),
   * so a stored bad DSN cannot be corrected anywhere in the product; the
   * operator's fix is to correct compose, which the seed must therefore still
   * be listening for. Split, the retry path is "no healthy seed yet" and the
   * once-only path is "there was one" — neither borrows the other's meaning.
   *
   * Neither is portable (the default). Both mean "something already happened
   * here", which is the exact bar the `portable` comment above sets, and
   * `system.superAdminCreatedAt` is the incident it was written for: a bundle
   * carrying `sourceConnectionId` would name a connection row that does not
   * exist in the target, and one carrying `sourceSeededAt` would suppress the
   * new instance's own seed — booting it to an empty dashboard with no
   * indication why.
   */
  /*
   * Which (built-in role, system key) pairs the seed has EVER granted, as
   * `"<role slug>:<key>"` strings.
   *
   * It exists because the seed runs at every boot and used to grant any listed
   * key whose row was missing — and Team → Roles revokes by DELETING that row.
   * So taking a capability away from the built-in Admin lasted until the next
   * restart, silently, which is the opposite of what a revocable permission
   * means. With this ledger the seed asks "have I ever given this?" instead of
   * "is it there now?": a revocation stays revoked, and a key a later version
   * adds is still delivered to an existing install, because its pair has never
   * been seeded.
   *
   * Not portable — it records what already happened on THIS instance, the bar
   * the `portable` comment above sets. Carrying it into a fresh install would
   * tell that install's seed it had already run, leaving every built-in role
   * with no system grants at all.
   */
  'system.seededRoleGrants': def<string[]>(z.array(z.string()), [], 'Built-in (role, system key) pairs the seed has already granted once'),
  /**
   * `<role slug>|<placeholder>` pairs an app's install has already granted
   * once: an update seeds only what a new version adds, so an operator's
   * narrowing of an app role survives it.
   */
  'system.seededAppRoleGrants': def<string[]>(z.array(z.string()), [], 'App role (role, grant) pairs an install has already granted once'),
  /** Installs whose stored row limits are not sorted yet into the app's and the owner's: until then no update changes them. */
  'system.ownerRowLimitsPending': def<string[]>(z.array(z.string()), [], 'Installs whose stored row limits are still to be sorted'),
  'system.sourceConnectionId': def<string | null>(z.string().nullable(), null, 'Connection id the first-boot source seed created'),
  'system.sourceSeededAt': def<number | null>(z.number().nullable(), null, 'First-boot source-connection seed claim, healthy probes only (epoch ms)'),
  /**
   * The bundle FORMAT version of this store. Not portable: the target records
   * its own, and the version a bundle was written at already travels in the
   * manifest (`BundleManifest.configVersion`), which is what replay reads.
   * Copying the source's value would let an old bundle silently downgrade the
   * number a newer target reports about itself.
   */
  'system.configVersion': def(z.number().int().min(1), 1, 'Config bundle format version'),
  /**
   * Where this instance answers, as links in outbound email must spell it:
   * `https://admin.example.com`. Read by `security/public-origin.ts` in the
   * server, which explains the whole mechanism.
   *
   * WHY IT EXISTS. Those links used to be built from the request that caused
   * the mail, and `POST /auth/password/forgot` is unauthenticated. Its caller
   * chose the host a real reset token was mailed under (password-reset
   * poisoning). Nothing a request carries can say where the instance really
   * answers, so this key does.
   *
   * WHO WRITES IT: an admin in Studio, or the server itself, once, from the
   * browser `Origin` of an admin who can manage settings while the key is still
   * unset. Unset means "not learned yet", never "use the request's Origin".
   *
   * NEVER portable. It is this instance's address, not configuration. Imported
   * into another instance, it would send that instance's reset tokens to this
   * one's host.
   *
   * Stored already normalized: the schema accepts exactly what `URL#origin`
   * serializes (lower case, no default port, no path, no trailing slash), so a
   * value read back can be concatenated with a path as-is.
   */
  'system.publicOrigin': def<string | null>(
    z
      .string()
      .max(255)
      .refine(isHttpOrigin, 'must be an http(s) origin with no path, such as https://admin.example.com')
      .nullable(),
    null,
    'Public origin that links in outbound email point at',
  ),
  /*
   * The add-on packages whose deciding code may run here, beside the ones the
   * build bundles: `<key>@<version>` → the hash of the tarball, written when
   * the bundled seed stages one and when a catalogue download has verified
   * one against the feed. A package uploaded by hand is never written here.
   * Not portable: it describes this server's store, not its configuration.
   */
  'addOns.deciderTrust': def<Record<string, string>>(
    z.record(z.string().regex(/^[a-z][a-z0-9-]{1,79}@[0-9A-Za-z.+-]{1,64}$/), z.string().regex(/^sha512-[A-Za-z0-9+/=]{20,120}$/)),
    {},
    'Add-on packages trusted to run deciding code: key@version → tarball hash',
  ),
  // ── the privacy notice and the sender's postal address ─────────────────────
  //
  // Who the business is, as the people whose details it keeps read it: the
  // controller's name, where its privacy notice is, and the postal address
  // every marketing mail must carry. Portable: configuration the owner wrote,
  // and the same business on any instance it moves to. Empty means not set:
  // the business name then falls back (pay page, then the workspace's name),
  // a marketing mail is refused without the postal address, and a public form
  // or chat without the notice's address.
  'privacy.businessName': def<string | null>(z.string().trim().min(1).max(120).nullable(), null, 'The business that keeps people\'s details (the controller), as strangers read it', P),
  'privacy.noticeUrl': def<string | null>(
    z.string().trim().max(500).refine(isHttpsPageUrl, 'must be an https:// address, such as https://www.example.com/privacy').nullable(),
    null,
    'Where the business\'s privacy notice is (https only)',
    P,
  ),
  'email.postalAddress': def<string | null>(z.string().trim().min(1).max(300).nullable(), null, 'The sender\'s postal address, printed in every marketing mail', P),
  // Where replies to marketing mail go: the Reply-To of every campaign mail,
  // and of an app's or a rule's marketing mail that names no reply address of
  // its own. Empty means not set: replies then go to the From address.
  'email.marketingReplyTo': def<string | null>(
    z.string().trim().min(3).max(254).regex(/^[^\s@,;:<>"()[\]\\]+@[^\s@,;:<>"()[\]\\]+\.[^\s@,;:<>"()[\]\\]+$/, 'must be one plain e-mail address').nullable(),
    null,
    'Where replies to marketing mail go (its Reply-To)',
    P,
  ),
  // Whom a person writes to about their details (a data privacy officer, or the business's privacy address): named in
  // the mail that tells a found person where their details came from, and on the page they object on. Optional.
  'privacy.dpoContact': def<string | null>(
    z.string().trim().min(3).max(254).regex(/^[^\s@,;:<>"()[\]\\]+@[^\s@,;:<>"()[\]\\]+\.[^\s@,;:<>"()[\]\\]+$/, 'must be one plain e-mail address').nullable(),
    null,
    'Whom a person writes to about their details (a data privacy officer), as one plain e-mail address',
    P,
  ),
  // The country a local phone number is read in, where nothing narrower says: the SMS account's own
  // choice comes first. Unset, only numbers written with a `+` can be read, and a text to any other is
  // refused. Not portable: it describes this business, and a bundle may land at another one's.
  'phone.defaultCountry': def<string | null>(
    z.string().regex(/^[A-Z]{2}$/, 'must be a two-letter country code').nullable(),
    null,
    'The country a local phone number is read in, as a two-letter code',
  ),
  // Texts: the required daily limit and the service hours, on the business's clock (Studio → Texts → Setup).
  // Null reads as the defaults, 500 a day and 08:00 to 21:00, and the send path falls back to them for any
  // value it cannot read, so a damaged setting never means "no limit". Not portable: it guards this business's bill.
  'sms.sendPolicy': def<{ dailyLimit: number; serviceHours: { from: string; to: string } } | null>(
    z
      .object({
        dailyLimit: z.number().int().min(1).max(100_000),
        serviceHours: z.object({ from: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/), to: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/) }).strict(),
      })
      .strict()
      .nullable(),
    null,
    'The daily text limit and the service hours for texts',
  ),
  // Texts: when a signed reply first reached this server at its reply address, and which address that was (a
  // digest of it, never the address, which holds a token). Until it is set for the address in use now, nobody
  // knows the provider was given it, so no text promises "Reply STOP". Instance state: not portable.
  'sms.replyHeard': def<{ door: string; at: number } | null>(
    z.object({ door: z.string().regex(/^[0-9a-f]{64}$/), at: z.number().int().nonnegative() }).strict().nullable(),
    null,
    'When a signed reply first reached this server for texts',
  ),
  // Texts: how far the provider's message list has been read through in whole days, for the catch-up that finds
  // replies a webhook missed. It moves only past a day read to its end, so it can never hide one. Instance state.
  'sms.catchUpMark': def<{ account: string; day: string; next: string | null } | null>(
    z
      .object({
        account: z.string().regex(/^[0-9a-f]{1,64}$/),
        day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        next: z.string().max(2048).nullable(),
      })
      .strict()
      .nullable(),
    null,
    'How far the text catch-up has read the provider\'s message list',
  ),
  // ── "Your websites": the sites that may show a form in a frame ────────────
  //
  // Each an origin (`https://shop.example`: lower case, no path, no default
  // port), with who listed it and when. It feeds the `frame-ancestors` of a
  // form drawn for a frame and the origins the frame answers the website
  // loader from, and nothing else: never the public API's origins, never the
  // credentialed CORS list. At most fifty. Not portable: it names staff by
  // their ids on this install, and another install's websites are its own.
  //
  // A website may hold one signed-in visitors' key (`identityKey`): the
  // public half of an Ed25519 pair the website signs its visitors' chat
  // identities with, as SPKI DER in base64url. Only the Privacy page's own
  // route writes it (`forms/websites.ts`), and it goes with its website. An
  // engine older than the key strips it on its next change of the list.
  'publicPages.websites': def<{ origin: string; addedBy: string | null; addedAt: number; identityKey?: { spki: string; addedBy: string | null; addedAt: number } | null | undefined }[]>(
    z
      .array(
        z.object({
          origin: z.string().max(255).refine((value) => value.startsWith('https://') && isHttpOrigin(value), 'must be an https origin with no path, such as https://shop.example'),
          addedBy: z.string().min(1).max(64).nullable(),
          addedAt: z.number().int().nonnegative(),
          identityKey: z
            .object({
              // An Ed25519 SPKI is 44 bytes: 59 characters of base64url. A little room, no more.
              spki: z.string().regex(/^[A-Za-z0-9_-]{40,120}$/),
              addedBy: z.string().min(1).max(64).nullable(),
              addedAt: z.number().int().nonnegative(),
            })
            .nullable()
            .optional(),
        }),
      )
      .max(50)
      .refine((list) => new Set(list.map((site) => site.origin)).size === list.length, { message: 'each website once' }),
    [],
    'Websites that may show a form in a frame (Privacy → Your websites)',
  ),
  // ── visitor counting (Privacy → Visitor counting) ──────────────────────────
  //
  // How strangers' views of landing pages and forms are counted: `off`
  // (nothing), `counts` (views per day, no cookie, no banner; the default) or
  // `visitor` (after a "yes" on the banner, the pages one visitor saw, joined
  // to them if they send a form). Per server, one banner and one notice for
  // all: portable, configuration the owner chose. "Per visitor" is refused
  // while the privacy notice is not set (the routes say so).
  'privacy.tracking': def<'off' | 'counts' | 'visitor'>(z.enum(['off', 'counts', 'visitor']), 'counts', 'How visitors are counted: off, counts only, or per visitor (a mirror of analytics.tracking)'),
  // What is counted, measure by measure, place by place and region by region (`views/signals.ts`): the one
  // setting the counter reads. `privacy.tracking` and the two keeping months above and below are its mirror, written
  // only by `writeTracking` (`apps/server/src/views/tracking.ts`). Unset it is Off; a fresh install and an updated one
  // are given theirs once at boot (`seedSystemSettings`). Instance state, not portable: an import never changes what a
  // server counts.
  'analytics.tracking': def<AnalyticsTracking>(analyticsTrackingSchema, TRACKING_OFF, 'What visitors are counted, per measure, place and region'),
  // How long one figure on a board may run on its source before it is stopped and reads "This figure took too long"
  // (`apps/server/src/widget-data/time-limit.ts`), in milliseconds: 2 to 60 seconds. PostgreSQL and MySQL
  // only; SQLite has no way to stop a statement and refuses the heavy figures instead. Instance state: what one
  // server's databases bear says nothing of another's.
  'analytics.queryMs': def<number>(z.number().int().min(2_000).max(60_000), 10_000, 'How long one figure may run on its source, in ms (2–60 s)'),
  // The privacy-notice paragraph for counting visits the admin last copied: its version, when, by whom.
  // Tracking says "Your notice paragraph is out of date" while the paragraph built now has another version. Instance
  // state, not portable: another server's switches make another paragraph.
  'analytics.noticeCopied': def<{ version: string; at: number; by: string | null } | null>(
    z.object({ version: z.string().regex(/^n-[0-9a-f]{16}$/), at: z.number().int().nonnegative(), by: z.string().max(64).nullable() }).strict().nullable(),
    null,
    'The privacy-notice paragraph for counting visits last copied: its version, when and by whom',
  ),
  // When counting last started: set the first time counting is on (on boot,
  // when unset) and each time it goes up from Off. What "Counting started on"
  // reads, since a day with no views has no row. Instance state: not portable.
  'privacy.countingSince': def<number | null>(z.number().int().nonnegative().nullable(), null, 'When counting last started (epoch ms)'),
  // How long the counts and one visitor's pages are kept, in months, from the
  // keeping table's choices; the daily sweep reads the same keys.
  'privacy.viewCountsMonths': def<number>(
    z.number().int().refine((months) => KEEPING_MONTHS.includes(months), 'must be one of 3, 6, 12, 13, 24 or 36 months'),
    13,
    'How long view counts are kept, in months (a mirror of analytics.tracking)',
  ),
  'privacy.visitsMonths': def<number>(
    z.number().int().refine((months) => KEEPING_MONTHS.includes(months), 'must be one of 3, 6, 12, 13, 24 or 36 months'),
    6,
    'How long the pages one visitor saw are kept, in months (a mirror of analytics.tracking)',
  ),
  // The owner's own words for the "Per visitor" banner, per language (the
  // `/x/` pages' eight); a language or a field not set reads the engine's
  // default words. Null: the defaults everywhere.
  'privacy.banner': def<Partial<Record<BannerLocale, BannerWords>> | null>(
    z.partialRecord(z.enum(BANNER_LOCALES), bannerWordsSchema).nullable(),
    null,
    'The owner\'s words for the visitor banner, per language',
    P,
  ),
  /*
   * The kept copies (`adminium_manifests.package_integrity`) of add-on
   * packages whose own bytes were trusted when the copy was packed:
   * `<key>@<version>` → the hash of the copy. A copy is a repack, so its hash
   * is never the one `addOns.deciderTrust` or the bundle holds; this is what
   * lets a package put back from its copy be trusted as its original was. A
   * copy of a package uploaded by hand is never written here. Not portable,
   * and never archived, for the same reasons as `addOns.deciderTrust`.
   */
  'addOns.keptCopyTrust': def<Record<string, string>>(
    z.record(z.string().regex(/^[a-z][a-z0-9-]{1,79}@[0-9A-Za-z.+-]{1,64}$/), z.string().regex(/^sha512-[A-Za-z0-9+/=]{20,120}$/)),
    {},
    'Kept copies of trusted add-on packages: key@version → the copy\'s hash',
  ),
  /*
   * Whether the add-on packages installed before every provider's code
   * needed a vouched package (0.3.66) have been carried over: at the first
   * boot of that release, each installed tree that loaded before and verifies
   * as unpacked is recorded in `addOns.deciderTrust`, once, so nothing that
   * ran stops running at the update. A package staged after is never carried
   * over. Instance state: not portable, and never archived.
   */
  'addOns.trustCarriedOver': def<boolean>(z.boolean(), false, 'Whether add-on packages installed before vouching was widened were carried over'),
  /**
   * The connections whose times worked out from a followed copy (the evening
   * before a show, on its tickets) were looked through once, and those left
   * behind before 0.4.11 put right (`crud/followed-moments-right.ts`).
   * Instance state: not portable, and never archived.
   */
  'apps.followedMomentsRight': def<string[]>(z.array(z.string()), [], 'The connections whose times worked out from a followed column were put right'),
  /**
   * What each installed add-on's updates left to be worked out for the rows
   * already there, as `table.column`, by the install's id: empty once it is
   * all done, and absent until a server of 0.4.33 or later has looked at the
   * install (`apps/worked-out-later.ts`). Instance state: not portable, and
   * never archived.
   */
  'addOns.workedOutDue': def<Record<string, string[]>>(z.record(z.string(), z.array(z.string())), {}, 'The columns still to be worked out for the rows an add-on had before its update'),
  /**
   * The rules on the clock whose rows SQLite did not find before 0.4.17, for
   * a `_`, `%` or backslash in what they ask (`automations/old-matches.ts`),
   * and whose old rows are still to be taken as seen. Null until a server of
   * that version starts for the first time. An archive carries it: a copy of
   * an older server has none, and is looked through when it starts.
   */
  'automations.oldMatches': def<string[] | null>(z.array(z.string()).nullable(), null, 'Rules on the clock whose rows from before 0.4.17 are still to be taken as seen'),
  /**
   * The scheduled automations that could never start on a SQLite database
   * before 0.4.17 and were held back once (`automations/first-starts.ts`):
   * rules changed before `since` are looked at, `connections` are done, `rules`
   * are those switched off, each with how many records it matched and the
   * rule's own last change (its page says so while that has not moved), and
   * `by` is the server at work now. Instance state: not portable. A full
   * archive keeps it, so what is restored is not looked through again.
   */
  'automations.firstStarts': def<z.infer<typeof automationFirstStartsSchema> | null>(automationFirstStartsSchema.nullable(), null, 'Which scheduled automations that could never start were held back'),
  /**
   * The databases still to be looked through for people removed before
   * 0.4.20, whose worked-out columns are worked out again once
   * (`privacy/worked-out-again.ts`); `by` is the server at work now, `held` where
   * a hold kept a row as it was, `maybe` the rows only a person can decide on. Null
   * until a server of that version starts for the first time. Not portable;
   * a full archive keeps it, so what is restored is not looked through again.
   */
  'privacy.workedOutAgain': def<z.infer<typeof workedOutAgainSchema> | null>(workedOutAgainSchema.nullable(), null, 'Which databases are still to be looked through for people removed earlier'),
  /**
   * Which add-ons were looked through for what they still hold of people
   * removed while they didn't say what their rows hold (`privacy/copies-left.ts`),
   * and the rows only a person can decide on. Not portable; a full archive keeps it.
   */
  'privacy.copiesLeft': def<z.infer<typeof copiesLeftSchema> | null>(copiesLeftSchema.nullable(), null, 'Which add-ons were looked through for copies of people removed earlier'),
  /**
   * By connection: how its times with no zone were read at the last start, and on
   * the clocks before it, the oldest first (`connections/clock.ts`). Not portable; a full archive
   * keeps it, so a server in another zone that is restored from it says so.
   */
  'connections.clocks': def<Record<string, z.infer<typeof clockSchema> & { before?: z.infer<typeof clockSchema>[] | undefined }>>(z.record(z.string(), clockSchema.extend({ before: z.array(clockSchema).max(8).optional() })), {}, 'Which clock the times of each MySQL connection were read on'),
} as const;

export type SettingsRegistry = typeof SETTINGS_REGISTRY;
export type SettingKey = keyof SettingsRegistry;
export type SettingValue<K extends SettingKey> = SettingsRegistry[K] extends SettingDef<infer T> ? T : never;

export const SETTING_KEYS = Object.keys(SETTINGS_REGISTRY) as SettingKey[];

export function isSettingKey(key: string): key is SettingKey {
  return Object.prototype.hasOwnProperty.call(SETTINGS_REGISTRY, key);
}

export function isSecretSettingKey(key: SettingKey): boolean {
  return SETTINGS_REGISTRY[key].secret === true;
}

/**
 * True when the registry declares `key` safe to carry in a config bundle.
 * Opt-in, so an undeclared (i.e. new) key is never exported — see
 * {@link SettingDef.portable}.
 */
export function isPortableSettingKey(key: SettingKey): boolean {
  return SETTINGS_REGISTRY[key].portable === true;
}
