// SPDX-License-Identifier: MIT
/**
 * Wire DTOs for `/api/v1/add-ons`.
 *
 * Every `/api/` route in this server must carry a zod `schema` or registration
 * throws at boot (`app.ts`), so these are load-bearing rather than
 * documentation. They are also the OpenAPI source, which is generated from the
 * built output — see the route module's header for the regeneration order.
 *
 * THE SECRET RULE IS ENFORCED BY THE REPLY SHAPE. None of the DTOs below
 * carries a `settings` value, a credential, or anything derived from one.
 * `connected` is a boolean and `expiresAt` a number, both readable from
 * `credentialStatus()` without decrypting a thing.
 */

import { z } from 'zod';

import { skinEntrySchema } from '../../skins/catalog.js';
import { publicWideningChange } from '../public-admin/schema.js';

/** The manifest key grammar, restated for the wire (`@adminium/manifest`). */
const addOnKey = z.string().regex(/^[a-z][a-z0-9-]{1,79}$/);

/** A host app's `manifest_key` — what an add-on attaches TO. */
const hostKey = z.string().regex(/^[a-z][a-z0-9-]{1,79}$/);

export const addOnKeyParams = z.object({ key: addOnKey });

/**
 * A bundle request. `file` is the manifest-relative path of a shipped asset —
 * matched against the paths the manifest DECLARES rather than accepted as a
 * path, so the route cannot be used to read an arbitrary file out of a package
 * even before the store's own containment check sees it.
 */
/** `GET /add-ons/:key/pages/:ref/bundle`. */
export const addOnPageBundleParams = z.object({ key: addOnKey, ref: z.string().min(1).max(80) });

/** A file shipped beside a page's code (a font, a picture), by its path under the page's folder. */
export const addOnPageFileParams = z.object({ key: addOnKey, ref: z.string().min(1).max(80), '*': z.string().min(1).max(200) });

/** A record panel's code, asked for one row: the add-on and the panel, then the record it is drawn on. */
export const addOnPanelBundleParams = z.object({ key: addOnKey, id: z.string().min(1).max(80) });
export const addOnPanelBundleQuery = z.object({ connection: z.string().min(1).max(200), table: z.string().min(1).max(300), row: z.string().min(1).max(500) });

/**
 * The pin a slot file's address carries (`?v=`, the first 16 hex of its
 * sha256), as the add-ons list hands it out. With the pin the bytes have now,
 * the reply may be kept: a host that fetches the file to hash it and then
 * imports it asks the server once. Any other value, or none, is served too,
 * and kept by nobody.
 */
export const addOnBundleQuery = z.object({ v: z.string().max(64).optional() });

export const addOnBundleParams = z.object({
  key: addOnKey,
  /**
   * Fastify's wildcard param, carrying the nested path (`dist/client.js`).
   *
   * It has to be NAMED in this schema: zod strips unknown keys, so a params
   * schema that listed only `key` would hand the handler an object with the
   * wildcard removed — and the route would 404 on every real request while
   * every other test still passed.
   */
  '*': z.string().min(1).max(200),
});

/** A feature of an app that works only with an add-on: its id and its label per language. */
export const featureNeedDto = z.object({ id: z.string(), label: z.record(z.string(), z.string()) });

/** One installed app's need of an add-on. */
export const appNeedDto = z.object({
  app: hostKey,
  appName: z.string(),
  /** `installed`, `disabled` or `installing` — a switched-off app still holds its need. */
  status: z.string(),
  /** `requires` (it cannot run without), `feature` (a feature stops), `suggests`. */
  need: z.enum(['requires', 'feature', 'suggests']),
  /** The add-on versions the app works with. */
  range: z.string().nullable(),
  features: z.array(featureNeedDto),
});

/**
 * One host this add-on is mounted on, and whether it is on there.
 *
 * An add-on may be installed once per database, so two rows of the list may
 * share a key. Each attachment says which copy it is of (`installId`, its
 * database and address slug) and which install of the host it joins
 * (`hostInstall`): a side keeps the attachments whose `hostInstall` is its
 * own install. Absent from a server older than 0.3.49.
 */
export const addOnAttachmentDto = z.object({
  attachedTo: hostKey,
  /** What that app is called; absent for the dashboard itself. */
  name: z.string().optional(),
  enabled: z.boolean(),
  /** The add-on's install this attachment is of. */
  installId: z.string().optional(),
  /** That install's database; null for a copy kept once per server. */
  connectionId: z.string().nullable().optional(),
  /** That install's address slug: `''` for the bare one. */
  slug: z.string().optional(),
  /** The host's install it joins; `''` while the host is not installed. */
  hostInstall: z.string().optional(),
});

/** The server operator's check of an uploaded package: `pending` until its verdict; `unreviewed` when it was never told. */
export const packageReviewDto = z.object({
  id: z.string(),
  state: z.enum(['pending', 'passed', 'refused', 'unreviewed']),
  reason: z.string().nullable(),
});

/**
 * One installed add-on.
 *
 * `slots` and `provides` are lifted out of the stored manifest so a host does
 * not have to parse the whole document to know what to mount — this is the
 * reply `AddOnHost` reads in connected mode.
 */
export const addOnDto = z.object({
  key: addOnKey,
  name: z.string(),
  version: z.string(),
  /** This copy's install: two copies of one add-on are two rows with one key. Absent from a server older than 0.3.49. */
  installId: z.string().optional(),
  /** This copy's database; null for a copy kept once per server. */
  connectionId: z.string().nullable().optional(),
  /** This copy's address slug: `''` for the bare one. */
  slug: z.string().optional(),
  /** This copy's database by the name it was given, so two copies are told apart; null for a copy kept once per server. */
  connectionName: z.string().nullable().optional(),
  /** `none` | `api-key` | `oauth2` — what connecting this add-on requires. */
  connectKind: z.enum(['none', 'api-key', 'oauth2']),
  /** Each person connects their own account through one saved app. */
  connectAccounts: z.boolean().optional(),
  /** Whether a credential is stored. Never the credential itself. */
  connected: z.boolean(),
  /**
   * Installed according to the meta store, but its files are not on this
   * server, so none of it loads.
   *
   * This list used to be a pure meta read, so a redeploy on a host with no disk
   * left it describing an add-on that was entirely gone — its version, its
   * slots, and `connected: true`, because the credential row survives the
   * volume. Everything else in this DTO stays as the meta store has it: it is
   * what WAS installed, which is what the operator needs in order to put it
   * back.
   */
  missing: z.boolean(),
  /**
   * The parts of its code the server did not load, and why: `UNTRUSTED_PROVIDER`
   * (code Adminium imports, from a package nobody vouches for: one this build
   * does not bundle and the catalogue did not name), `UNTRUSTED_DECIDER` (the
   * same, for code that decides inside a save), `TREE_MODIFIED`,
   * `IMPORT_FAILED` and the rest. `contract` is the contract it provides, or
   * null for its event code. Empty when everything loaded; absent from an
   * older server.
   */
  notLoaded: z.array(z.object({ reason: z.string(), contract: z.string().nullable() })).optional(),
  /**
   * Uploaded as a file before uploads had to be `local` with a `local-` key,
   * and not a package Adminium vouches for: it keeps working, and
   * Studio says to upload it again under a `local-` key. Absent otherwise.
   */
  uploadedNotLocal: z.literal(true).optional(),
  /**
   * The server's host provides it (`ADMINIUM_OPERATOR_ADD_ONS`): installed and kept up to date at
   * every boot, never uninstalled by an admin (its page can still be switched off). Absent otherwise.
   */
  providedByHost: z.literal(true).optional(),
  /** Held for the server operator's check (`ADMINIUM_PACKAGE_REVIEW=operator`): not served to visitors until it passes. Absent otherwise. */
  review: packageReviewDto.optional(),
  /** A shop's own skin package: the app it skins and the contract it is written for. Absent otherwise. */
  skin: z.object({ app: z.string(), contract: z.string() }).optional(),
  /** Epoch ms; null for a credential that does not expire, or none at all. */
  connectionExpiresAt: z.number().nullable(),
  attachments: z.array(addOnAttachmentDto),
  slots: z.array(z.object({ slot: z.string(), client: z.string(), order: z.number() })),
  provides: z.array(z.object({ contract: z.string(), version: z.number() })),
  /** Exact-hostname egress the manifest declares. */
  networkAllow: z.array(z.string()),
  /** An add-on with sources: each source and the hosts it may contact (none for the website, which Adminium reads itself). */
  sources: z.array(z.object({ source: z.string(), hosts: z.array(z.string()), readsWebsites: z.boolean() })).optional(),
  /**
   * Every client bundle this add-on ships, with the URL to fetch it from and
   * the SRI value to pin it to.
   *
   * The URL is SERVED here rather than assembled by the host: the host reads
   * this list and uses what it is given, so the asset path is not a contract it
   * hardcodes and can move without breaking every host at once.
   *
   * `integrity` is derived from the sha256 the store recorded when the package
   * was unpacked — the same hash the serve path re-checks the bytes against, so
   * what a host pins and what the server refuses to serve cannot disagree.
   */
  /**
   * What this add-on's settings panel is FOR — the manifest's own `settings[]`
   * declaration, plus the non-secret values currently stored.
   *
   * ─── Why the declaration travels with the DTO ──────────────────────────
   *
   * Studio's settings form used to be one hard-coded `api_key` input, which
   * broke the moment an add-on declared two secrets — `shipping-dhl` has done
   * since wave 4, and its connect could not be completed from the page. A form
   * generated from the manifest fixes that class of defect rather than that
   * one instance, and the manifest is where the declaration already lives.
   *
   * ─── AND WHY `values` CARRIES NO SECRET ────────────────────────────────
   *
   * A secret belongs in the encrypted credentials table and is written through
   * CONNECT, never through the settings PUT. The repo refuses a key the
   * manifest marks `secret`, and this DTO never carries one back: `values` is
   * the non-secret half, read in clear because it IS in clear.
   */
  settings: z.array(
    z.object({
      key: z.string(),
      type: z.string(),
      required: z.boolean(),
      secret: z.boolean(),
      /** `{key, fallback}` — rendered only when the add-on's messages are registered. */
      label: z.object({ key: z.string(), fallback: z.string() }).nullable(),
      help: z.object({ key: z.string(), fallback: z.string() }).nullable(),
      /** For `enum`; empty otherwise. */
      options: z.array(z.string()),
    }),
  ),
  /** The stored NON-SECRET values. Never a credential. */
  settingValues: z.record(z.string(), z.unknown()),
  /** The time zone its database counts days in; only for an add-on with a settings control of its own. */
  timezone: z.string().optional(),
  /**
   * What the add-on's pages are built against: 1, or 2 when they also need the
   * data kit — a host loads the kit for those, and for no other.
   */
  hostApi: z.union([z.literal(1), z.literal(2)]),
  bundles: z.array(
    z.object({
      path: z.string(),
      url: z.string(),
      integrity: z.string().regex(/^sha256-[A-Za-z0-9+/]+={0,2}$/),
      /**
       * Set on the code of one page that is kept behind its own permission:
       * the page's ref. Its `url` is that page's own, and answers 403 to a
       * reader who may not open the page. Absent on a slot fill, and on the
       * pages of an add-on from before, which share their file's address.
       */
      ref: z.string().optional(),
      /**
       * Set on the code of one record panel: the panel's id. Its `url` is the
       * panel's own, which takes the record it is drawn on (`connection`,
       * `table`, `row`) and answers 404 or 403 to a reader who may not see the
       * panel there. Listed only to who holds the panel's permission.
       */
      panel: z.string().optional(),
    }),
  ),
  /**
   * The installed apps that name this add-on, and how — read BEFORE a click,
   * so the page can say "Point of Sale's Emailed receipts will switch off"
   * instead of learning it from a refusal. An app that `requires` it (in any
   * status, a switched-off one included) makes removing it a 409.
   */
  usedBy: z.array(appNeedDto),
});

export const addOnListReply = z.object({ addOns: z.array(addOnDto) });

/** What installing WOULD do — the consent dialog's document. */
export const installPlanDto = z.object({
  addOnKey,
  version: z.string(),
  installable: z.boolean(),
  touchesData: z.boolean(),
  create: z.array(
    z.object({
      ref: z.string(),
      columns: z.array(z.object({ ref: z.string(), type: z.string() })),
    }),
  ),
  reuse: z.array(z.object({ ref: z.string(), missingColumns: z.array(z.string()) })),
  references: z.array(
    z.object({
      fromTable: z.string(),
      fromColumn: z.string(),
      to: z.string(),
      resolution: z.enum(['internal', 'host', 'unresolved']),
    }),
  ),
  problems: z.array(
    z.object({
      code: z.string(),
      message: z.string(),
      table: z.string(),
      column: z.string().optional(),
    }),
  ),
  /**
   * True when applying this plan needs DDL on the data source.
   *
   * Surfaced separately from `installable` because it is what the consent
   * dialog needs in order to say "this will create tables in your database"
   * BEFORE anyone agrees to it — which is a different question from whether the
   * install can proceed at all.
   */
  requiresSchemaChange: z.boolean(),
  /**
   * For an add-on that keeps tables of its own: each table's real name in the
   * database, by its short name (`items` → `inventory_items`).
   */
  names: z.record(z.string(), z.string()).optional(),
  /**
   * Advice that does not stop the install: the manifest names app keys this
   * server does not know (every published add-on names apps an instance may
   * never install).
   */
  warnings: z.array(z.string()).optional(),
  /** The status pages that show personal data to whoever holds a private link: each page's name, and what it shows, by its labels in every language. Absent when none does. */
  personalStatusPages: z.array(z.object({ page: z.string(), title: z.record(z.string(), z.string()), shows: z.array(z.object({ label: z.record(z.string(), z.string()), column: z.string() })) })).optional(),
  /** Its pages show maps and nobody has said yet whether this server shows them: the install takes the answer as `maps`. Absent otherwise. */
  maps: z.literal(true).optional(),
});

/**
 * For an add-on that keeps tables of its own: the database the plan was made
 * against and the plan's identity, which the install takes back
 * (`planChecksum`) so a database that moved in between is said, not built on.
 */
/**
 * What an install makes beside tables, named so a person can agree to it
 * before it happens: the pages (generated ones and the add-on's own), the
 * roles, the lists of choices, how many document layouts, and whether its
 * tables start with rows. Only for an add-on that installs like an app.
 */
export const installMakes = z.object({
  pages: z.array(z.object({ ref: z.string(), title: z.string() })),
  roles: z.array(z.object({ key: z.string(), name: z.string() })),
  lists: z.array(z.string()),
  documents: z.number(),
  seeds: z.boolean(),
});

/** What one app's key gained, lost and was not given when an add-on it names moved. */
export const settledAccess = z.object({
  /** Entries put on the app's key: only with `publicAccess: true`, by someone who may manage API keys. */
  granted: z.array(z.string()),
  /** Entries taken off it: the add-on no longer gives them to this app. */
  withdrawn: z.array(z.string()),
  /** Entries left off it, each with why. */
  skipped: z.array(z.object({ ref: z.string(), reason: z.string() })),
});

/** What an add-on would open publicly: its entries, what each app that names it would gain, and its own link key. */
export const addOnPublicPlan = z.object({
  endpoints: z.array(z.unknown()),
  /** By app: the entries its key would gain (`adds`) and the ones it holds already (`held`). */
  byApp: z.record(z.string(), z.object({ adds: z.array(z.string()), held: z.array(z.string()) })),
  /** The add-on's one key of its own: a link that opens one row, and changes it only as the row's own link. */
  linkKey: z.string().optional(),
  /** Whether the person asking may allow it (`system:apikeys:manage`). */
  canGrant: z.boolean(),
});

/** Whether what the add-on opens publicly is allowed. Absent or false: nothing new is opened, and the reply says what was left out. */
const publicConsent = z.boolean().optional();

export const installPlanReply = z.object({
  plan: installPlanDto,
  publicAccess: addOnPublicPlan.optional(),
  connectionId: z.string().nullable().optional(),
  /** That database's name, for the sentence that says where the tables go. */
  connectionName: z.string().nullable().optional(),
  checksum: z.string().optional(),
  makes: installMakes.optional(),
  /** True when the package carries code that decides inside a save and nobody vouches for its bytes: it installs, and that code does not run. */
  codeWillNotRun: z.literal(true).optional(),
  /** True when the package carries other code Adminium imports (a contract's provider, an event's server half) and nobody vouches for its bytes: it installs, and that code does not run. */
  providerWillNotRun: z.literal(true).optional(),
  /** True when the package declares forms and nobody vouches for its bytes: it installs, and no stranger is served its forms. */
  formsWillNotServe: z.literal(true).optional(),
});

/** Check a staged package before installing it: what it would make, and where. */
export const planAddOnBody = z.object({
  key: addOnKey,
  version: z.string().min(1).max(64).optional(),
  attachTo: z.array(hostKey).default([]),
  /** The database its tables go in, when it keeps any and there is a choice. */
  connectionId: z.string().min(1).max(64).optional(),
});

/**
 * Install takes a STAGED-PACKAGE REFERENCE, never a manifest body
 * (amended seam).
 *
 * The bytes must already be on local disk in the add-on store, verified
 * against the hash the packument and the release ledger agreed on. A route that
 * accepted a manifest document would be a route that installs code nobody
 * checked — runs an add-on's server half in this process.
 */
export const installAddOnBody = z.object({
  key: addOnKey,
  version: z.string().min(1).max(64),
  /** Host app keys to attach on install; each must be in the manifest's `attaches`. */
  attachTo: z.array(hostKey).default([]),
  /** The database its tables go in, when it keeps any and there is a choice (409 `ADD_ON_SCHEMA_CONNECTION` lists them). */
  connectionId: z.string().min(1).max(64).optional(),
  /** The `checksum` of the plan the person looked at; a database that moved since answers 409 `SCHEMA_DRIFT`. */
  planChecksum: z.string().min(1).max(128).optional(),
  publicAccess: publicConsent,
  /** The answer to the plan's `maps`: whether maps are shown on this server. Shown when it is not said; ignored once it was answered. */
  maps: z.boolean().optional(),
});

export const installAddOnReply = z.object({
  addOn: addOnDto,
  plan: installPlanDto,
  /** True when the package carries code that decides inside a save and nobody vouches for its bytes: it installs, and that code does not run. */
  codeWillNotRun: z.literal(true).optional(),
  /** True when the package carries other code Adminium imports (a contract's provider, an event's server half) and nobody vouches for its bytes: it installs, and that code does not run. */
  providerWillNotRun: z.literal(true).optional(),
  /** True when the package declares forms and nobody vouches for its bytes: it installs, and no stranger is served its forms. */
  formsWillNotServe: z.literal(true).optional(),
  /** Where its tables are; null for an add-on that keeps none. */
  connectionId: z.string().nullable().optional(),
  /** The tables this install made, and the ones it found and took as they were. */
  schema: z.object({ created: z.array(z.string()), reused: z.array(z.string()) }).optional(),
  /** What an add-on that keeps tables of its own wrote beside them, each as its writer reports it (the app install's own shapes). */
  pages: z.unknown().optional(),
  rules: z.unknown().optional(),
  roles: z.unknown().optional(),
  outbox: z.unknown().optional(),
  documents: z.unknown().optional(),
  /** The rows its tables started with at this install, by its own short table name (its one settings row among them). */
  seeds: z.unknown().optional(),
  /** Its tables that already held a row, and so were given none. */
  seedsKept: z.unknown().optional(),
  /** Its endpoints and its own link key, as the public step reports them. */
  publicAccess: z.unknown().optional(),
  /** The key of each app it was attached to. */
  /** By app: what its key gained, lost and was not given (`settledAccess`). */
  publicAccessByApp: z.unknown().optional(),
});

/** Enable or disable on one host (PATCH). */
export const patchAddOnBody = z.object({
  attachedTo: hostKey,
  enabled: z.boolean(),
  /** On switching back on: whether the app's key may hold the add-on's public entries again. */
  publicAccess: publicConsent,
});

export const patchAddOnReply = z.object({
  addOn: addOnDto,
  /** Switched off for an app that used it for a feature: the features that stop. */
  features: z.array(appNeedDto).optional(),
  /** The app's key: what the switch took off it, or put back on it. */
  publicAccess: settledAccess.optional(),
  /** What the app's roles hold of the add-on's tables after the switch, entry by entry; on a switch-off, nothing. */
  roleTables: z
    .array(
      z.object({
        role: z.string(),
        addOn: z.string(),
        table: z.string(),
        actions: z.array(z.string()),
        /** The columns each action reaches now. Absent: every column (only on an add-on that sets no `appGrants`). */
        readable: z.array(z.string()).optional(),
        writable: z.array(z.string()).optional(),
        creatable: z.array(z.string()).optional(),
        /** What the app asked for and the role does not get, by name. */
        narrowed: z.object({ actions: z.array(z.string()), readable: z.array(z.string()).optional(), writable: z.array(z.string()).optional(), creatable: z.array(z.string()).optional() }).optional(),
        skipped: z.string().optional(),
      }),
    )
    .optional(),
});

/** `POST /add-ons/:key/attachments` — mount an installed add-on on one more host. */
export const attachAddOnBody = z
  .object({
    app: hostKey,
    /** Which database holds its tables, when an add-on installed before that was recorded is found in several (409 `ADD_ON_SCHEMA_CONNECTION` lists them). */
    connectionId: z.string().min(1).max(64).optional(),
    publicAccess: publicConsent,
  })
  .strict();

export const attachAddOnReply = z.object({
  addOn: addOnDto,
  /** `attached` (a new host), `enabled` (switched back on there), or null (already so). */
  change: z.enum(['attached', 'enabled']).nullable(),
  /** The app's key, when the add-on has public entries. */
  publicAccess: settledAccess.optional(),
});

export const uninstallAddOnReply = z.object({
  key: addOnKey,
  /**
   * Stated back to the caller because it is the promise the confirm dialog
   * made, and a reply that merely said `ok` would leave the UI asserting it
   * on its own.
   */
  tablesKept: z.boolean(),
  packageRemoved: z.boolean(),
  /** The apps that used it for a feature, and the features that stopped. */
  features: z.array(appNeedDto).optional(),
  /** For an add-on that kept tables of its own: how much of what it declared went, by kind. */
  removed: z.object({ pages: z.number(), roles: z.number(), rules: z.number(), emails: z.number(), endpoints: z.number(), keys: z.number() }).optional(),
  /** What stays: the pages somebody edited (now the owner's own), and its tables. */
  kept: z.object({ pages: z.array(z.string()), tables: z.array(z.string()) }).optional(),
  /** The tables that were dropped, when that was asked for. */
  dropped: z.array(z.string()).optional(),
});

/** `DELETE /add-ons/:key`: nothing, or the deliberate drop of the tables it made. */
export const uninstallAddOnBody = z
  .object({
    /** Also delete the tables it made, with their rows. Super Admin only. */
    dropTables: z.boolean().optional(),
    /** The add-on's key, typed. */
    confirmKey: z.string().max(80).optional(),
  })
  // A removal with nothing to say sends no body at all, as it always did.
  .nullish();

/** `GET /add-ons/:key/uninstall-plan`: what a removal would take, keep and may drop, and what stands in its way. */
export const uninstallAddOnPlanReply = z.object({
  key: addOnKey,
  version: z.string(),
  likeApp: z.boolean(),
  pages: z.object({ removed: z.array(z.string()), kept: z.array(z.string()) }),
  roles: z.array(z.object({ slug: z.string(), members: z.number() })),
  tables: z.array(z.object({ table: z.string(), droppable: z.boolean() })),
  inUse: z.object({
    postings: z.array(z.object({ table: z.string(), posting: z.string() })),
    features: z.array(z.object({ app: z.string(), name: z.string(), feature: z.string() })),
  }),
  /** The apps that require it: while any does, it cannot be removed at all. */
  requiredBy: z.array(z.object({ app: z.string(), name: z.string() })),
});

/**
 * Connect. One route shape for all three kinds; this wave serves `api-key`
 * and refuses `oauth2` as not-yet.
 *
 * `credentials` is a flat map of the add-on's OWN `secret: true` setting keys to
 * their values — `{ api_key: "…", account_number: "…" }` for shipping-dhl. Keys
 * are validated against the manifest, so an unrecognised one is refused rather
 * than stored: a credential store that accepts whatever it is sent is a
 * credential store nobody can audit.
 *
 * There is no reply DTO carrying any of it back. The only readable facts about a
 * connection are `connected`, `connectionExpiresAt` and the granted scopes — all
 * on `addOnDto`, all derivable without decrypting anything.
 */
export const connectAddOnBody = z.object({
  credentials: z.record(
    z.string().regex(/^[a-z][a-z0-9_]*$/),
    z.string().min(1).max(4096),
  ),
});

export const connectAddOnReply = z.object({ addOn: addOnDto });

export const disconnectAddOnReply = z.object({
  key: addOnKey,
  /**
   * Said back for the same reason uninstall says it: the confirm dialog
   * promised it, and a reply that only said `ok` would leave the UI asserting
   * the promise on its own.
   */
  credentialsDeleted: z.boolean(),
  tablesKept: z.boolean(),
});

// ─── Acquisition ────────────────────────────────────────────────────────────

/**
 * One row of the browse surface: an add-on this deployment could install.
 *
 * `source` says where the bytes would come from, and it is the field that makes
 * the page honest on an air-gapped install — `bundled` needs no network at all,
 * `catalog` needs the online toggle. `state` says whether anything has to be
 * downloaded first.
 */
export const catalogEntryDto = z.object({
  key: addOnKey,
  name: z.string(),
  version: z.string(),
  source: z.enum(['bundled', 'catalog']),
  /**
   * `installed` — already running here.
   * `staged` — bytes verified and on disk, nothing installed yet.
   * `available` — would have to be downloaded.
   * `missing` — installed according to the meta store, but its files are not
   *   on this server, so none of it loads. A redeploy on a host with
   *   no disk is how this happens. Before this state existed such a row was
   *   either labelled `installed`, or — when the cached feed did not carry it
   *   either, which is every uploaded add-on and every air-gapped install —
   *   left out of the reply altogether while the meta store still said
   *   installed.
   */
  state: z.enum(['installed', 'staged', 'available', 'missing']),
  /**
   * Set when an installed add-on has a NEWER version staged or offered.
   *
   * Never a version this server is too old for: the button acts on this, and
   * the download route refuses such a release, so offering it would be an
   * action that cannot succeed. That case is `needsNewerAdminium` instead.
   */
  upgradeTo: z.string().nullable(),
  /** Whether the package of `upgradeTo` is on this server; false: it is downloaded before the update. */
  upgradeStaged: z.boolean(),
  /**
   * A catalogue release this server cannot take, and the version it needs.
   *
   * Either the row itself (nothing installed, and the only release offered is
   * above this server's version) or an installed add-on's newer release.
   * LISTED RATHER THAN HIDDEN, the app shelf's ruling: an operator who cannot
   * find an add-on the site advertises has no way to discover that the answer
   * is an Adminium upgrade, while a row that says which version it needs is a
   * decision they can act on.
   */
  needsNewerAdminium: z
    .object({ version: z.string(), minAdminiumVersion: z.string() })
    .nullable(),
  /**
   * One line about what it does, in the CALLER'S locale where the feed has one.
   * Null rather than a placeholder when neither the cached feed nor the staged
   * manifest has anything — the card drops the line instead of printing an
   * apology for it.
   */
  tagline: z.string().nullable(),
  /**
   * Category slugs, VERBATIM (vocabulary: artwork, delivery, payments, email,
   * data). Not an enum: the feed types these `z.array(z.string())` and a future
   * add-on may carry a slug this build has no label for. The dashboard renders
   * an unknown slug as itself rather than dropping the row.
   */
  categories: z.array(z.string()),
  /**
   * Whether installing will ask for a credential — the one permission-shaped
   * fact a card carries. Everything else about what an add-on may reach belongs
   * to the install plan, which is the security surface.
   */
  connectKind: z.enum(['none', 'api-key', 'oauth2']),
  /**
   * `coming-soon`: the site lists it and there is nothing to download yet —
   * the card says so in place of an Install button.
   */
  availability: z.enum(['installable', 'coming-soon']),
  /** From the cached catalog: who publishes it. Null when only the disk knows the row. */
  author: z.string().nullable(),
  /** The catalog's two-letter tile for it. */
  monogram: z.string().nullable(),
  /** When the site last saw it change (its newest release, or an edit), ISO 8601. */
  lastUpdatedAt: z.string().nullable(),
});

export const catalogBrowseReply = z.object({
  addOns: z.array(catalogEntryDto),
  /**
   * When the online catalog was last fetched, or null on a deployment that has
   * never browsed online — which is the air-gapped steady state, not an error.
   */
  catalogFetchedAt: z.number().nullable(),
  /** Whether browsing online is switched on at all. */
  onlineEnabled: z.boolean(),
  /** Whether the list is being fetched right now: a page that opens before the first fetch has answered reads again. */
  refreshing: z.boolean(),
  /**
   * Uploads the server's operator refused in the last 30 days, newest first,
   * with its words; their files are gone. Only where the operator checks
   * uploads (`ADMINIUM_PACKAGE_REVIEW=operator`).
   */
  refusedUploads: z.array(z.object({ key: z.string(), version: z.string(), reason: z.string().nullable(), decidedAt: z.number() })).optional(),
});

export const refreshCatalogReply = z.object({ jobId: z.string() });

/** "Use on…": a staged skin package, and the installs (addresses: `<app>` or `<app>~<slug>`) to wear it. */
export const useSkinBody = z.object({ version: z.string().min(1).max(64), installs: z.union([z.literal('all'), z.array(z.string().min(1).max(160)).min(1).max(200)]) }).strict();
export const useSkinReply = z.object({ key: z.string(), version: z.string(), app: z.string(), installs: z.array(z.object({ address: z.string(), change: z.enum(['installed', 'attached', 'enabled', 'unchanged']) })) });

/** The every-install switch: a skin package for every install of the app, or off. */
export const everyInstallParams = z.object({ appKey: z.string().regex(/^[a-z][a-z0-9-]{1,79}$/) });
export const everyInstallBody = z.object({ skin: z.object({ key: z.string().regex(/^[a-z][a-z0-9-]{1,79}$/), version: z.string().min(1).max(64) }).strict().nullable() }).strict();
export const everyInstallReply = z.object({
  appKey: z.string(),
  skin: z.object({ key: z.string(), version: z.string() }).nullable(),
  /** Each install of the app: the surfaces it reaches, and those keeping their own pick. */
  installs: z.array(z.object({ address: z.string(), follows: z.array(z.string()), keeps: z.array(z.object({ id: z.string(), skin: z.string().nullable() })) })),
});

/** `GET /add-ons/skins`: the apps to keep skins for, and whether to fetch the list again. */
export const skinsQuery = z.object({ app: z.string().max(2000).optional(), refresh: z.enum(['true', 'false']).optional() }).strict();
export const skinsReply = z.object({
  online: z.boolean(),
  fetchedAt: z.number().int().nullable(),
  /** Why a refresh asked for failed (`CATALOG_UNREACHABLE`…); the kept list is still given. */
  refusal: z.string().nullable(),
  skins: z.array(
    skinEntrySchema.extend({
      /** Whether it fits the app this server serves: `NO_APP` (the app isn't here) or `CONTRACT` (the app's build speaks another contract). */
      fit: z.object({ fits: z.boolean(), speaks: z.string().nullable(), why: z.enum(['NO_APP', 'CONTRACT']).nullable() }),
      /** The versions of it installed on this server. */
      installed: z.array(z.string()),
      /** The shops (installs of its app) whose database has it, any version: what an update changes. */
      shops: z.array(z.string()),
    }),
  ),
  /** Each app's installs (shops) on this server, by address: what "Use on…" chooses from. */
  installs: z.record(z.string(), z.array(z.string())),
  withdrawn: z.array(z.object({ key: z.string(), app: z.string(), at: z.string(), reason: z.string() })),
  /** The every-install switch, per app. */
  everyInstall: z.record(z.string(), z.object({ key: z.string(), version: z.string() })),
});

/**
 * The online-catalog switch.
 *
 * A settings-registry boolean (`addOns.catalogEnabled`) with a route of its
 * own rather than a row in `/settings/*`, and the reason is: those routes are
 * gated on `settings.manage`, and the whole point of un-reserving
 * `manifests.manage` was that installing an add-on is not the same authority as
 * changing a workspace setting. A switch that decides whether this deployment
 * talks to a registry belongs with the add-on routes and their permission.
 */
export const catalogSettingsBody = z.object({ enabled: z.boolean() });

export const catalogSettingsReply = z.object({
  /**
   * What the switch is now — which is NOT always what was asked for.
   *
   * `ADMINIUM_NETWORK_FEATURES=off` and desktop air-gap mode veto the setting
   * outright, so an operator can turn this on and have it stay off. The
   * reply says the effective state so the page can show that rather than a
   * toggle that springs back with no explanation.
   */
  onlineEnabled: z.boolean(),
  /** True when an environment veto is overriding the stored setting. */
  vetoed: z.boolean(),
});

export const downloadAddOnBody = z.object({
  key: addOnKey,
  version: z.string().min(1).max(64),
});

export const downloadAddOnReply = z.object({ jobId: z.string() });

/**
 * The sideload upload's query.
 *
 * The TARBALL is the raw request body — this server has no `@fastify/multipart`
 * and its established idiom for a binary upload is a scoped content-type parser
 * plus a route-scoped `bodyLimit` (`routes/imports`). So the scalars that would
 * have been the other multipart parts travel as query parameters instead.
 *
 * The package names itself: its key and version are read from its own
 * `manifest.json`, inside the bytes `expectedSha512` verifies. They used to be
 * typed, and a typed key that differed from the manifest staged and installed
 * under a key the add-on's own bundle URLs do not use, so it served nothing.
 * `key` and `version` remain as optional ASSERTIONS for a scripted caller: given
 * and different from the manifest, the upload is refused before anything is
 * written.
 *
 * `expectedSha512` is the operator's, and D4 is honest about what that is worth:
 * for a tarball of unknown origin it is self-referential, and the hardened
 * unpack is the only defence left — which is exactly why the unpack is
 * unconditional rather than trusted-source-skippable.
 */
export const uploadAddOnQuery = z.object({
  key: addOnKey.optional(),
  version: z.string().min(1).max(64).optional(),
  expectedSha512: z.string().regex(/^sha512-[A-Za-z0-9+/]+={0,2}$/),
});

export const stagedPackageReply = z.object({
  /** Held for the server operator's check (`ADMINIUM_PACKAGE_REVIEW=operator`): installable once it passes. */
  review: packageReviewDto.optional(),
  key: addOnKey,
  version: z.string(),
  /** The manifest's display name, so the operator sees what was read. */
  name: z.string(),
  /** How many files the verified tree holds — the receipt for an unpack. */
  files: z.number(),
  integrity: z.string(),
  /**
   * True when the package carries code Adminium imports (a contract's
   * provider, an event's server half) and nobody vouches for its bytes: it is
   * stored and installs, and that code does not run. (Code that decides
   * inside a save is refused louder: 422 `ADD_ON_UNTRUSTED`.)
   */
  providerWillNotRun: z.literal(true).optional(),
});

export const stagedParams = z.object({
  key: addOnKey,
  version: z.string().min(1).max(64),
});

export const discardStagedReply = z.object({
  key: addOnKey,
  version: z.string(),
  discarded: z.boolean(),
});

/**
 * The say on what a new version gives apps' roles MORE of the add-on's tables
 * (its `appGrants` widened; the update's check lists each as `roleTables`).
 * Only `true` allows it; without it such an update is refused (422
 * `ROLE_TABLES_WIDER`) before anything moves.
 */
const roleTablesConsent = z.boolean().optional();

/** The old upgrade door takes what was seen of roles, and no body at all as before. */
/** The mark of the list the check showed (`tablesClosedMark`): a yes to that list and to no other. */
export const tablesClosedSeen = z.string().min(1).max(64).optional();

export const upgradeAddOnBody = z.object({ roleTables: roleTablesConsent, tablesClosed: tablesClosedSeen }).nullish();

/** One public endpoint a new version would widen for the keys that already use it. */
export const publicWidening = z.object({
  ref: z.string(),
  /** Whose entry it is: the app, or an add-on. */
  owner: z.string(),
  /** Columns it would newly show. */
  columns: z.array(z.string()),
  /** Methods it would newly take. */
  methods: z.array(z.string()),
  /** Columns visitors could newly fill or change. Absent: none. */
  writes: z.array(z.string()).optional(),
  /** A filter, or a limit on what may be written, loosened. */
  rows: z.boolean(),
  /** Everything else that would be wider, a change at a time. Absent: nothing. */
  changes: z.array(publicWideningChange).optional(),
  /** The table it serves, by its manifest's short name. Absent for a status page. */
  table: z.string().optional(),
  /** Each widening in words. */
  reasons: z.array(z.string()),
});

/** One table a new version keeps from roles that reach it today (`access: 'named'`), and what each loses; with `opens`, one it no longer keeps, and what each gains. */
export const tableClosed = z.object({
  addOn: z.string(),
  addOnName: z.string(),
  /** The table's short name in the add-on, and its name in the database. */
  table: z.string(),
  name: z.string(),
  opens: z.literal(true).optional(),
  roles: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      actions: z.array(z.string()),
      /** How many people, and how many API keys, hold the role. */
      people: z.number().int(),
      keys: z.number().int(),
    }),
  ),
});

/** One role of an attached app that the new version lets do more with one of the add-on's tables. */
const widerRoleTable = z.object({
  /** The app whose role it is. */
  app: z.string(),
  appName: z.string(),
  role: z.string(),
  roleName: z.string(),
  addOn: z.string(),
  table: z.string(),
  /** What the role will hold under the new version. */
  actions: z.array(z.string()),
  /** The columns each action reaches. Absent: every column (only on an add-on that sets no `appGrants`). */
  readable: z.array(z.string()).optional(),
  writable: z.array(z.string()).optional(),
  creatable: z.array(z.string()).optional(),
  /** What it holds that it did not under the running version (`*`: every column). */
  wider: z.object({ actions: z.array(z.string()), columns: z.array(z.string()) }),
});

export const upgradeAddOnReply = z.object({
  addOn: addOnDto,
  from: z.string(),
  to: z.string(),
  /** Older version directories removed once the upgrade verified. */
  pruned: z.array(z.string()),
});

/** `POST /add-ons/:key/update/plan` and `/update`: the version to move to (the newest staged when absent). */
export const updateAddOnPlanBody = z.object({ to: z.string().min(1).max(64).optional() }).default({});
export const updateAddOnBody = z
  .object({
    to: z.string().min(1).max(64).optional(),
    /** The `checksum` of the plan that was read: a database that moved since answers 409 `SCHEMA_DRIFT`. */
    planChecksum: z.string().min(1).max(128).optional(),
    /** Which database holds its tables, when an add-on installed before that was recorded is found in several (409 `ADD_ON_SCHEMA_CONNECTION` lists them). */
    connectionId: z.string().min(1).max(64).optional(),
    publicAccess: publicConsent,
    roleTables: roleTablesConsent,
    /**
     * The say on what the version would widen for the keys already using its
     * public endpoints (the check lists each as `publicWider`). Only `true`
     * allows it, and only from someone who may manage API keys; without it
     * such an update is refused (422 `PUBLIC_WIDER`) before anything moves.
     */
    publicWider: z.boolean().optional(),
    /**
     * The check's list of tables the version keeps from roles that reach them
     * today, or opens to them (`tablesClosed`), was seen: its mark
     * (`tablesClosedMark`). Without it, or once the list is another, such an
     * update is refused (422 `TABLES_CLOSED`) before anything moves.
     */
    tablesClosed: tablesClosedSeen,
  })
  .default({});

/** What an update would change, before it does: the version's tables against the database the add-on lives in. */
export const updateAddOnPlanReply = z.object({
  plan: installPlanDto,
  from: z.string(),
  to: z.string(),
  connectionId: z.string().nullable(),
  checksum: z.string().optional(),
  publicAccess: addOnPublicPlan.optional(),
  /** What the version gives apps' roles more of the add-on's tables: the update gives it only with `"roleTables": true`. Absent when nothing widens. */
  roleTables: z.array(widerRoleTable).optional(),
  /** What the version would widen for the keys already using its public endpoints: the update gives it only with `"publicWider": true`. Absent when nothing widens. */
  publicWider: z.array(publicWidening).optional(),
  /** The tables the version keeps from roles that reach them today, or opens to them: the update goes on only with this list's mark as `tablesClosed`. Both absent when there are none. */
  tablesClosed: z.array(tableClosed).optional(),
  tablesClosedMark: z.string().optional(),
});

/** An update's reply: the upgrade's, and — for an add-on that keeps tables of its own — what the update made and wrote. */
export const updateAddOnReply = upgradeAddOnReply.extend({
  connectionId: z.string().nullable().optional(),
  schema: z.object({ created: z.array(z.string()), reused: z.array(z.string()) }).optional(),
  pages: z.unknown().optional(),
  rules: z.unknown().optional(),
  roles: z.unknown().optional(),
  outbox: z.unknown().optional(),
  documents: z.unknown().optional(),
  seeds: z.unknown().optional(),
  seedsKept: z.unknown().optional(),
  publicAccess: z.unknown().optional(),
  /** By app: what its key gained, lost and was not given (`settledAccess`). */
  publicAccessByApp: z.unknown().optional(),
  /** Endpoints of its the version dropped: removed, or kept because a key made by hand still holds one. */
  publicAccessRemoved: z.unknown().optional(),
});

/**
 * Start an OAuth connect.
 *
 * The client id and secret are the OPERATOR's — they come from registering an
 * application with the third party, so they are per-deployment and cannot ship
 * in a manifest. Adminium holds them; the add-on never receives the secret
 * (acceptance #2).
 */
export const startOAuthBody = z.object({
  clientId: z.string().min(1).max(512),
  clientSecret: z.string().min(1).max(4096),
  /** Where the provider sends the browser back. Echoed into the exchange. */
  redirectUri: z.string().url().max(2048),
});

export const startOAuthReply = z.object({
  /** Send the browser here. Carries the PKCE challenge, never the verifier. */
  authorizeUrl: z.string(),
  state: z.string(),
});

/**
 * Complete an OAuth connect.
 *
 * A POST rather than a GET callback on purpose: the provider redirects the
 * browser to a dashboard page, which reads the query and posts it here. That
 * keeps the side-effecting route a POST — so it carries CSRF protection, the
 * audit marker and rate limiting — instead of a GET that mutates, which this
 * server's route ratchets would not even see.
 */
export const completeOAuthBody = z.object({
  state: z.string().min(1).max(512),
  code: z.string().min(1).max(4096),
});

export type AddOnDto = z.infer<typeof addOnDto>;
export type InstallPlanDto = z.infer<typeof installPlanDto>;

/**
 * `PUT /add-ons/:key/settings` — the non-secret half of an add-on's
 * configuration.
 *
 * A PARTIAL patch, because the panel edits one field at a time and a full
 * replace would mean every panel sending the whole object back — which is how
 * one tab's stale copy silently reverts another's save.
 */
export const addOnSettingsBody = z
  .object({ values: z.record(z.string(), z.unknown()) })
  .strict();

export const addOnSettingsReply = z.object({
  key: addOnKey,
  values: z.record(z.string(), z.unknown()),
  updatedAt: z.number(),
});

/** A skin package's state on each shop it is attached to. */
export const skinStateReply = z.object({
  key: z.string(),
  /** The contract the skin is written for. */
  wants: z.string(),
  /** The installs (shops) of its app, by address, it is attached to in no way yet: each can be given it (`POST …/skins/:key/use`). */
  free: z.array(z.string()),
  shops: z.array(
    z.object({
      app: z.string(),
      hostInstall: z.string(),
      /** The install's address name; '' for an app's first install. */
      slug: z.string(),
      connectionId: z.string().nullable(),
      enabled: z.boolean(),
      /** Attached, switched on, and passing every check: the shop wears it. */
      wears: z.boolean(),
      /** The contract the app's served build speaks; null when it takes no skin. */
      speaks: z.string().nullable(),
      problems: z.array(z.object({ path: z.string(), message: z.string() })),
    }),
  ),
});
