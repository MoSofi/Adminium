// SPDX-License-Identifier: MIT
/**
 * Zod schemas for the JSON payloads stored in adminium_* json columns.
 * Repos validate every JSON write against these — an invalid payload
 * never reaches the database (acceptance #7).
 *
 * Page config (`adminium_pages.config`) is deliberately opaque here: the
 * envelope schema is owned by `@adminium/engine/config` and validated at the
 * server route layer; `pagesRepo` persists already-validated JSON.
 */

import { z } from 'zod';

// --- shared -----------------------------------------------------------------

/** A soft reference to a source record — never a cross-boundary FK. */
export const recordRefSchema = z.object({
  connectionId: z.string(),
  /** Qualified source name, e.g. `public.orders`. */
  table: z.string(),
  /** Full PK map — supports composite keys. */
  pk: z.record(z.string(), z.unknown()),
  /** Display snapshot taken at write time. */
  label: z.string(),
});
export type RecordRef = z.infer<typeof recordRefSchema>;

/**
 * Width of the denormalized `adminium_audit_log.entity_table` / `entity_id`
 * columns (WS-A). 200 chars keeps the composite index inside MySQL's
 * 3072-byte InnoDB cap under utf8mb4 (2 × 200 × 4 + 8).
 */
export const AUDIT_ENTITY_KEY_MAX = 200;

/**
 * Canonical clamp for one audit entity key part. Applied on the WRITE side
 * (append + backfill) and again on the QUERY side, so an over-long id still
 * matches the row it wrote — truncation is consistent, never one-sided.
 */
export function auditEntityKeyPart(value: string): string {
  return value.length > AUDIT_ENTITY_KEY_MAX ? value.slice(0, AUDIT_ENTITY_KEY_MAX) : value;
}

/**
 * The denormalized per-record audit key derived from a RecordRef (30 WS-A).
 *
 * `entityId` reproduces the canonical `:recordId` string both sides already
 * use — `pkLabel` on the server, `rowIdOf` in the grid: a single-column PK is
 * its stringified value, a composite PK is the JSON tuple of its values in pk
 * insertion order (the order both writers build the map in).
 */
export function auditEntityKeyOf(ref: Pick<RecordRef, 'table' | 'pk'>): {
  entityTable: string;
  entityId: string;
} {
  const values = Object.values(ref.pk);
  const id = values.length === 1 ? String(values[0]) : JSON.stringify(values);
  return { entityTable: auditEntityKeyPart(ref.table), entityId: auditEntityKeyPart(id) };
}

/** The eight COMPILED locales. Still a closed set — see `builtinLocaleSchema`. */
export const LOCALES = ['en_US', 'de_DE', 'ar_EG', 'zh_CN', 'zh_TW', 'cs_CZ', 'da_DK', 'fr_FR'] as const;
export const builtinLocaleSchema = z.enum(LOCALES);
export type BuiltinLocale = z.infer<typeof builtinLocaleSchema>;

/** Canonical locale-id shape — mirrors `LOCALE_ID_RE` in `@adminium/i18n`. */
export const LOCALE_ID_RE = /^[a-z]{2,3}(_[A-Za-z0-9]{2,8}){0,2}$/;

/**
 * A locale id. SHAPE only: once admins can create locales, a stored id is not
 * drawn from a closed set and an enum here would reject every custom locale
 * at the persistence boundary.
 *
 * Widening this removes the only existence check that used to be free, so
 * EXISTENCE is now a contextual check the callers must make — and they must
 * make it on the config-bundle IMPORT path too, not only on the routes:
 * `settings['locale.default']` is `portable: true`, so a bundle exported from
 * an instance with a custom locale would otherwise set every user's effective
 * locale to an id that has no row and no bundle on the target instance.
 */
export const localeSchema = z.string().min(2).max(35).regex(LOCALE_ID_RE);
export type Locale = z.infer<typeof localeSchema>;

export const themeSchema = z.enum(['light', 'dark', 'system']);
export const accentSchema = z.enum(['indigo', 'blue', 'teal', 'violet', 'rose', 'red', 'orange', 'black']);
export const densitySchema = z.enum(['comfortable', 'compact']);
export const dirSchema = z.enum(['ltr', 'rtl']);

// --- users / prefs ----------------------------------------------

/**
 * `sample`: a person an app's sample data made. Never signs in, is
 * never mailed, and goes when the sample is removed; nobody sets it by hand.
 */
export const userStatusSchema = z.enum(['active', 'invited', 'suspended', 'sample']);
export type UserStatus = z.infer<typeof userStatusSchema>;

/** Array of argon2id hashes. */
export const recoveryCodesSchema = z.array(z.string());

/** Non-theming client state: sidebar collapse, last-visited page, dismissed hints. */
export const uiStateSchema = z.record(z.string(), z.unknown());

// --- rbac --------------------------------------------------------------

export const resourceKindSchema = z.enum(['table', 'page', 'system', 'app']);
export type ResourceKind = z.infer<typeof resourceKindSchema>;

/**
 * What an update grant on one table may write, when it may not write
 * everything: these columns and, for the ones listed in `writableValues`,
 * only these values. An app's role carries it (a clinician moves a visit
 * along and does nothing else to it). The names follow the public-access
 * entries' `writable` / `writableValues`.
 */
export const updateLimitSchema = z.object({
  writable: z.array(z.string().min(1)).min(1),
  writableValues: z.record(z.string(), z.array(z.union([z.string(), z.number(), z.boolean()])).min(1)).optional(),
  /** The rows the update reaches at all: only one whose column holds, now, one of these values. Never set on a create's limit. */
  writableFrom: z.record(z.string(), z.array(z.union([z.string(), z.number(), z.boolean()])).min(1)).optional(),
});
export type UpdateLimit = z.infer<typeof updateLimitSchema>;

/**
 * What a read grant on one table shows, when it may not show everything:
 * these columns (the key is always shown; a link only when listed). An
 * app's role carries it (housekeeping reads a stay's room and dates, never
 * its guest or its money).
 */
export const readLimitSchema = z.object({
  readable: z.array(z.string().min(1)).min(1),
});
export type ReadLimit = z.infer<typeof readLimitSchema>;

/**
 * How far one action on a table reaches, when it does not reach every row:
 * the person's own rows, those of the teams they lead, or every row — and,
 * on top, the rows nobody owns, only while a column holds some value, and
 * only those a staff column of the row names them in (`by`).
 * Whose a row is, is the table's to say (`table.belongs`).
 */
/** A listing counted only while its row holds a value (`RowReach.listedWhile`). */
export const listedWhileSchema = z.union([
  z.object({ table: z.string().min(1).max(300), column: z.string().min(1).max(64), in: z.array(z.union([z.string(), z.number(), z.boolean()])).min(1).max(32) }).strict(),
  z.object({ table: z.string().min(1).max(300), column: z.string().min(1).max(64), isNull: z.boolean() }).strict(),
]);
export type ListedWhile = z.infer<typeof listedWhileSchema>;

export const rowReachSchema = z
  .object({
    reach: z.enum(['own', 'team', 'all']),
    unowned: z.literal(true).optional(),
    while: z.object({ column: z.string().min(1), in: z.array(z.union([z.string(), z.number(), z.boolean()])).min(1).max(32) }).strict().optional(),
    /** And only the rows this staff column names them in (or, with `team`, somebody they lead): the notes they wrote, on deals they reach. */
    by: z.string().min(1).max(64).optional(),
    /** And never the rows this staff column (or `<link>.<staff column>`) names the person in: a manager's own target. A change only. */
    notBy: z.string().regex(/^[^.]{1,64}(\.[^.]{1,64})?$/).optional(),
    /** With `by`: the link to the row this one hangs off, and `by` a staff column of THAT row, which alone judges the row. */
    via: z.string().min(1).max(64).optional(),
    /**
     * And not counting these listings (each a table's id): a `through` way of the table, or of a row it hangs off, whose
     * table is one of them makes no row the person's for this reach. A helper on a deal changes nothing of it. A change only.
     */
    notThrough: z.union([z.string().min(1).max(300), z.array(z.string().min(1).max(300)).min(1).max(4)]).optional(),
    /**
     * On an add-on's table (plan 92, LA18): the rows the app's own rows link to, of those the person reaches. `table` is
     * the app table's id, `column` its link, `via` this table's column the link is compared with (its key when absent);
     * `reach` is judged on the app's rows. Nothing else of the reach goes beside it.
     */
    host: z.object({ table: z.string().min(1).max(300), column: z.string().min(1).max(64), via: z.string().min(1).max(64).optional() }).strict().optional(),
    /**
     * Listings (each by its table's id) that count for this reach only while their row holds one of some values, or a
     * column empty or not (plan 92, LA5): a teacher listed on a course changes its marks where the listing says they grade.
     */
    listedWhile: z.array(listedWhileSchema).min(1).max(4).optional(),
  })
  .strict();
export type RowReach = z.infer<typeof rowReachSchema>;

/** The listings a reach's `notThrough` names, as a list, however it is stored. */
export function notThroughOf(reach: Pick<RowReach, 'notThrough'>): readonly string[] {
  const written = reach.notThrough;
  return written === undefined ? [] : typeof written === 'string' ? [written] : written;
}

/** One action's reach, or several of which any one is enough (an app's account manager: every won deal, or an open one he is on). */
export const rowReachesSchema = z.union([rowReachSchema, z.array(rowReachSchema).min(1).max(4)]);
export type RowReaches = z.infer<typeof rowReachesSchema>;

/** An action's reaches as a list, however it is stored: one, or several. */
export function rowReachList(reaches: RowReaches | null | undefined): RowReach[] {
  return reaches === undefined || reaches === null ? [] : Array.isArray(reaches) ? reaches : [reaches];
}

/** Which rows a grant's read, update and delete reach, each on its own; an action left out reaches every row. */
export const rowLimitSchema = z.object({ read: rowReachesSchema.optional(), update: rowReachesSchema.optional(), delete: rowReachesSchema.optional() }).strict();
export type RowLimit = z.infer<typeof rowLimitSchema>;

export const tableActionsSchema = z.object({
  read: z.boolean(),
  create: z.boolean(),
  update: z.boolean(),
  delete: z.boolean(),
  export: z.boolean(),
  import: z.boolean(),
  /*
   * Personal columns in clear. Optional because every row written before it
   * existed lacks it, and a missing key reads as not granted.
   */
  read_pii: z.boolean().optional(),
  /** What happened to the rows it reads, on a table that keeps that to who names it (`table.history`). Missing: not granted. */
  history: z.boolean().optional(),
  /** Narrows `update` on this row; absent, the grant writes every column. */
  updateLimit: updateLimitSchema.optional(),
  /** Narrows `create` on this row: the columns a new row may be given, and their values. Absent: any. */
  createLimit: updateLimitSchema.optional(),
  /** Narrows `read` on this row; absent, the grant reads every column. */
  readLimit: readLimitSchema.optional(),
  /** Narrows which ROWS `read`, `update` and `delete` reach; absent, every row. */
  rowLimit: rowLimitSchema.optional(),
  /** Of `rowLimit`, what the owner set by hand: an app's update keeps it, and it waits here while the action is away. */
  ownerRows: rowLimitSchema.optional(),
});
export type TableActions = z.infer<typeof tableActionsSchema>;

export const pageActionsSchema = z.object({
  view: z.boolean(),
  edit: z.boolean(),
});
export type PageActions = z.infer<typeof pageActionsSchema>;

/** An installed app (resource_ref is its key, or `*` for every app): its staff screens. */
export const appActionsSchema = z.object({
  staff: z.boolean(),
});
export type AppActions = z.infer<typeof appActionsSchema>;

/** resource_ref IS the action; the value is a single grant. */
export const systemActionsSchema = z.object({
  allowed: z.boolean(),
});
export type SystemActions = z.infer<typeof systemActionsSchema>;

export type PermissionActions = TableActions | PageActions | SystemActions | AppActions;

/** v1 closed set of system action keys, extended per milestone. */
export const SYSTEM_ACTION_KEYS = [
  'users.manage',
  'roles.manage',
  'settings.manage',
  'connections.manage',
  'schema.remap',
  'llm.run',
  'automations.manage', // rules + runs — gates BOTH pages, every rule write and every run read
  'webhooks.manage', // reserved — deferred feature, no v1 enforcement (RESERVED_SYSTEM_ACTION_KEYS)
  'api-keys.manage',
  'manifests.manage', // add-on + micro-SaaS install/connect/uninstall
  'audit.read',
  'sql.run', // reserved — deferred feature, no v1 enforcement (RESERVED_SYSTEM_ACTION_KEYS)
  // M7 wave 2 — data-io + scheduled reports. `exports.manage` /
  // `imports.manage` gate seeing/downloading OTHER users' artifacts (lists are
  // mine-only without them); `reports.manage` gates the scheduled-reports
  // admin verbs. Email templates deliberately add NO key: PUT rides the
  // existing `settings.manage` (T6 supersedes the builders track's assumption)
  // — and campaigns ride it too.
  'exports.manage',
  'imports.manage',
  'reports.manage',
  // Jobs visibility/management: `jobs.read` gates GET /jobs and
  // reading/subscribing to OTHER users' jobs (owners always see their own via
  // the payload.userId convention); `jobs.manage` gates POST /jobs and
  // cancelling other users' jobs. Enforced by routes/jobs and the realtime
  // hub's jobs:<id> channel authorizer.
  'jobs.read',
  'jobs.manage',
  // Page lifecycle: create/rename/retemplate/duplicate/delete a page
  // and reorder the sidebar, via Studio → Pages. Distinct from the per-page
  // `page:<id>:edit` grant, which authorizes editing ONE page's stored layout
  // and is what `canEditLayout` reports; this one authorizes changing which
  // pages exist at all, so it is workspace-scoped rather than page-scoped.
  'pages.manage',
  // Schema authoring: create, alter, rename and
  // drop tables, columns and foreign keys on a connected database. Deliberately
  // NOT `schema.remap`, which changes only what Adminium displays and is undone
  // by deleting a row; this one changes the customer's database and is not.
  // Destructive steps additionally require Super Admin, the same
  // asymmetry the PII-unmask guard already enforces.
  'schema.ddl',
  // Files & storage. TWO keys, not one, and
  // neither is `settings.manage`:
  //
  //   `files.manage` is about OTHER PEOPLE'S FILES — seeing them, downloading
  //   them, restoring and deleting them, emptying the trash, the Files page.
  //   Without it a list is mine-only, exactly as `exports.manage` works. It is
  //   NOT what authorises uploading: that is the entity table's own
  //   create/update grant, because a file attached to a record is that
  //   record's data and inherits its authority.
  //
  //   `storage.manage` is about WHERE BYTES LIVE — creating a destination,
  //   testing it, making it the default, moving files between destinations.
  //   That is infrastructure with a credential attached, and an admin who may
  //   tidy up other people's uploads has no business pointing the whole
  //   instance's storage at a bucket they control.
  'files.manage',
  'storage.manage',
  // Project folders: reading what a server changed so a developer can pull it
  // into the project (`GET /project/export`, the `pull --from` source). Read
  // only, but it reads every page and schema customization at once, which is
  // why it is a key of its own rather than riding `pages.manage`.
  'project.read',
  // The page assistant. A key of its own rather than `llm.run`, which gates
  // schema enrichment: opening the assistant sends the page's documents — and
  // the rows the operator can already read — to a third-party model, and
  // withholding THAT from a role without also withholding enrichment is an
  // authority an operator must be able to exercise. It is checked by every
  // `/api/v1/assistant/*` route in the same change that adds it here, so it is
  // grantable from the start (see RESERVED_SYSTEM_ACTION_KEYS below for the
  // rule). Saving what the assistant drafts is NOT this key: that rides
  // `settings.manage`, the same grant the three host pages' own saves ride.
  'assistant.use',
  // Adminium Designer: describing an app to a model that writes it into the
  // project folder. The model writes hooks and actions too, which this server
  // then runs, so this is code execution as the server's user (plan 65, B5):
  // a key of its own, held by Super Admin only unless granted on purpose.
  'designer.use',
  // Payments. `payments.manage` sets up the payment services, the ways to pay,
  // what can be paid and the pay page; `payments.refund` gives money back;
  // `payments.view` reads Activity and exports it, and acts on nothing (a
  // bookkeeper). No built-in role but the Super Admin holds any of them.
  // Connecting a service and refunding are for a signed-in person only.
  'payments.manage',
  'payments.refund',
  'payments.view',
  // Shipping: which carrier a shop uses, its Ship from address and asking for
  // rates. A key of its own because a carrier account spends real money. Held
  // as the payments keys are: only the Super Admin, unless granted on purpose.
  'shipping.manage',
  // Connecting the business's text message provider: its key spends the business's money.
  'sms.manage',
  // Customers' texts and the answers to them: reading every conversation, and replying or texting a record's
  // number. What a customer writes can be anything, so only the Super Admin holds either unless it is granted on
  // purpose; an app's own role reads and answers its app's conversations alone (`texts:@:read`, `texts:@:reply`).
  'texts.read',
  'texts.reply',
  // A person's data: finding everything kept about one address, downloading
  // it for them, and the privacy notice. It reads every people table whole,
  // past any role's table and row limits, so it is a key of its own. Only the
  // Super Admin holds it unless it is granted on purpose (as payments).
  'privacy.manage',
  // A person's data alone: finding everything kept about one address,
  // downloading it, and erasing them; never the privacy notice nor the
  // websites. What a shop's owner needs to answer a customer's request, and
  // the one privacy right an app's role may carry (`privacy:@:people`).
  'privacy.people',
  // Record keeping: open the page, read who opened what, place and lift holds.
  'privacy.records',
  // Analytics: the Analytics place's Visitors tab, visitor figures on boards, and a read-only view of what is
  // counted. Visitor counts read no table, so a key of their own; only the Super Admin holds it unless granted.
  'analytics.view',
  // Translations: editing the words of the core, apps, add-ons and skins, importing and exporting them, and making a
  // file to send words back. A key of its own rather than `settings.manage`, so a translator can be given the words
  // and nothing else of the workspace's settings.
  'translations.manage',
  // Filling missing words with AI, through the instance's default AI connection and up to the cap the admin sets.
  // Apart from `llm.run`, which picks a connection or a model: a translator may fill words without choosing what pays.
  'translations.ai',
  'reviews.delete',
  // Making texts and pictures with Adminium Studio's presets from an add-on's page (`/api/v1/ai/studio/*`): the
  // record columns a preset names and the person's pictures go to adminium.app, and each run spends the account's AI
  // credits. Admin and Super Admin hold it; an owner may give it to Editors. Saving a result is the table's own write.
  'ai.make',
  // The books (`/api/v1/books/*`): seeing what went to them, and apart from it matching, switching on, sending and
  // leaving out. Connecting the bookkeeping service itself stays `manifests.manage`.
  'books.read',
  'books.manage',
] as const;
export type SystemActionKey = (typeof SYSTEM_ACTION_KEYS)[number];
export const systemActionKeySchema = z.enum(SYSTEM_ACTION_KEYS);

/**
 * Reserved keys — deferred features (automations, webhooks, manifest
 * administration, raw-SQL console; deferred per the v1-free pivot) with ZERO
 * enforcement points in v1: no route or realtime authorizer checks them. They
 * stay in {@link SYSTEM_ACTION_KEYS} because the grammar is a closed set that
 * stored grants round-trip through (removing a key would orphan persisted
 * `adminium_role_permissions` rows and break forward-compat), but no
 * permissions UI may OFFER them — letting an admin grant a key nothing checks
 * is misleading security UI. Author grantable lists from {@link
 * GRANTABLE_SYSTEM_ACTION_KEYS}; move a key out of here in the same change
 * that lands its first enforcement point.
 */
export const RESERVED_SYSTEM_ACTION_KEYS = [
  'webhooks.manage',
  // `manifests.manage` UN-RESERVED 2026-08-29
  // in the same change that landed its first enforcement point — the
  // `/api/v1/add-ons` routes. `automations.manage` UN-RESERVED 2026-09-08
  // in the same change that
  // landed ITS first enforcement point — the `/api/v1/automations` and
  // `/api/v1/automation-runs` routes. That is the rule this list documents,
  // honoured rather than quoted: a key becomes grantable when something checks
  // it, and not one commit earlier.
  'sql.run',
  // `translations.ai` UN-RESERVED with the fill routes (`/api/v1/i18n/fill`, `/api/v1/i18n/runs`), its first
  // enforcement point; the Admin role is seeded with it in the same change.
] as const satisfies readonly SystemActionKey[];
export type ReservedSystemActionKey = (typeof RESERVED_SYSTEM_ACTION_KEYS)[number];

/**
 * What a role editor / permissions surface may offer: the closed set minus
 * {@link RESERVED_SYSTEM_ACTION_KEYS}. Derived, so the two lists cannot
 * drift. (No dashboard roles page exists yet — apps/dashboard has no
 * `@adminium/meta` dependency — so when that page or its catalog endpoint
 * lands, THIS is the list it must be fed, not `SYSTEM_ACTION_KEYS`.)
 */
export const GRANTABLE_SYSTEM_ACTION_KEYS: readonly Exclude<
  SystemActionKey,
  ReservedSystemActionKey
>[] = SYSTEM_ACTION_KEYS.filter(
  (key): key is Exclude<SystemActionKey, ReservedSystemActionKey> =>
    !(RESERVED_SYSTEM_ACTION_KEYS as readonly string[]).includes(key),
);

export function permissionActionsSchemaFor(kind: ResourceKind): z.ZodType<PermissionActions> {
  switch (kind) {
    case 'table':
      return tableActionsSchema;
    case 'page':
      return pageActionsSchema;
    case 'system':
      return systemActionsSchema;
    case 'app':
      return appActionsSchema;
  }
}

// --- audit -------------------------------------------------------------

export const actorKindSchema = z.enum(['user', 'api-key', 'system', 'automation']);
export type ActorKind = z.infer<typeof actorKindSchema>;

export const auditCategorySchema = z.enum([
  'auth',
  'data',
  'schema',
  'settings',
  'rbac',
  'connection',
  'llm',
  'automation',
  'export',
  'system',
  // Add-on acquisition and lifecycle: catalog
  // refresh, download, verify- and unpack-refusals, upload, staged, deleted,
  // upgraded. Its own category rather than a `system` action because an add-on
  // ships a server half that runs in-process — "what code arrived on
  // this deployment, from where, and did anything refuse it" is the question an
  // operator asks on its own, and it should not have to be sieved out of the
  // system log.
  'add-on',
  // Installing a micro-SaaS app: staged, installed,
  // uninstalled, and the two refusals. Its own category on the same argument
  // the add-on one is made on — an app surface is served at the dashboard's own
  // origin, inside the session boundary, so "what code arrived on this
  // deployment, from where, and did anything refuse it" is asked of apps too.
  'app',
  // Payments: a service connected, a key replaced or removed, the account a
  // key belongs to changing, a rule changed, a pay link minted or revoked, a
  // refund, a flag resolved, the switch to live. Its own category because
  // "who touched where the money goes" is asked on its own.
  'payments',
  // Finding companies and people: a search, a company added or filled in, people kept, a source's key, an objection.
  'leads',
]);
export type AuditCategory = z.infer<typeof auditCategorySchema>;

/** `{ before, after }` images; PII-masked upstream; capped at 16 KB serialized. */
export const auditChangesSchema = z.object({
  before: z.record(z.string(), z.unknown()).nullish(),
  after: z.record(z.string(), z.unknown()).nullish(),
  _truncated: z.literal(true).optional(),
  /** The conversation with the assistant a write was confirmed in. */
  via: z.object({ assistant: z.object({ sessionId: z.string(), turnId: z.string() }) }).optional(),
});
export type AuditChanges = z.infer<typeof auditChangesSchema>;

/** Serialized-size cap for `adminium_audit_log.changes`. */
export const AUDIT_CHANGES_MAX_BYTES = 16 * 1024;

// --- jobs ---------------------------------------------------------------

export const jobStatusSchema = z.enum(['pending', 'running', 'succeeded', 'failed', 'cancelled']);
export type JobStatus = z.infer<typeof jobStatusSchema>;

/** Kind-specific; the worker validates the concrete shape. */
export const jobPayloadSchema = z.record(z.string(), z.unknown());

// --- connections ---------------------------------------------------------

export const connectionEngineSchema = z.enum(['postgres', 'mysql', 'sqlite']);
export const connectionSourceKindSchema = z.enum(['dsn', 'schema-file']);
export const connectionStatusSchema = z.enum(['unconfigured', 'connected', 'error']);

export const connectionSslSchema = z.object({
  mode: z.enum(['require', 'verify-full', 'disable']),
  caFileId: z.string().nullish(),
});

export const connectionSettingsSchema = z.object({
  includedTables: z.array(z.string()).optional(),
  intent: z.enum(['full-admin', 'read-only-analytics', 'crud', 'support-console']).optional(),
  highVolumeUnchecked: z.boolean().optional(),
  placeholderRows: z.boolean().optional(),
  /**
   * Read-only whatever a probe finds: the operator opened this database read-only (the user's own database in an
   * operator project, `ADMINIUM_YOUR_DATABASE`). `recordTestResult` never lowers `readOnly` while it is set.
   */
  readOnlyForced: z.boolean().optional(),
});
export type ConnectionSettings = z.infer<typeof connectionSettingsSchema>;

// --- schema overrides: one row = one op ----------------------------------

const toneSchema = z.string();

/** A value a state action writes: a scalar, or the moment the action is made. */
const actionSet = z.record(z.string().min(1), z.union([z.string(), z.number(), z.boolean(), z.object({ now: z.literal(true) }).strict()]));
const actionId = z.string().regex(/^[a-z][a-z0-9-]{0,39}$/);
const actionTone = z.enum(['primary', 'neutral', 'danger']);
/** What a hand-over carries with the row: a child table's rows that name the old person (`state-actions.ts` in the manifest). */
const carryCondition = z
  .object({
    column: z.string().min(1),
    eq: z.union([z.string(), z.number(), z.boolean()]).optional(),
    in: z.array(z.union([z.string(), z.number(), z.boolean()])).min(1).max(32).optional(),
    isNull: z.boolean().optional(),
    gt: z.number().optional(),
    gte: z.number().optional(),
    lt: z.number().optional(),
    lte: z.number().optional(),
  })
  .strict();
const storedCarries = () =>
  z
    .array(z.object({ table: z.string().min(1), via: z.string().min(1), column: z.string().min(1), from: z.string().min(1).optional(), where: z.array(carryCondition).min(1).max(8).optional() }).strict())
    .min(1)
    .max(8);
const actionWords = () =>
  z.union([z.string().min(1).max(300), z.record(localeSchema, z.string().min(1).max(300)).refine((labels) => Object.keys(labels).length > 0, 'a label needs at least one locale')]);

/**
 * A button of a generated record page, as the manifest spells it: a move, a
 * write that moves nothing, a link to another page, or a small form adding a
 * child row (its table by its id in the snapshot). Every object is strict: a
 * key left out here would be dropped from the stored rule without a word.
 */
const storedStateAction = () =>
  z.union([
    z
      .object({
        id: actionId,
        label: actionWords(),
        move: z.object({ to: z.string().min(1).max(40) }).strict(),
        tone: actionTone.optional(),
        confirm: actionWords().optional(),
        set: actionSet.optional(),
        ask: z.array(z.string().min(1)).min(1).max(4).optional(),
        /* Hands the row over: a staff column it asks for may name any person. */
        handOver: z.literal(true).optional(),
        /* …and moves the old person's child rows to the new one, in the same write. */
        carries: storedCarries().optional(),
      })
      .strict(),
    z
      .object({
        id: actionId,
        label: actionWords(),
        set: actionSet,
        in: z.array(z.string().min(1).max(40)).min(1).max(16),
        tone: actionTone.optional(),
        confirm: actionWords().optional(),
        ask: z.array(z.string().min(1)).min(1).max(4).optional(),
        handOver: z.literal(true).optional(),
        carries: storedCarries().optional(),
      })
      .strict(),
    z
      .object({
        id: actionId,
        label: actionWords(),
        link: z.object({ page: z.string().min(1).max(80).optional(), addOnPage: z.string().min(1).max(161).optional(), param: z.string().regex(/^[a-z][a-z0-9_]{0,23}$/) }).strict(),
        in: z.array(z.string().min(1).max(40)).min(1).max(16),
        tone: actionTone.optional(),
      })
      .strict(),
    z
      .object({
        id: actionId,
        label: actionWords(),
        child: z.object({ table: z.string().min(1), via: z.string().min(1), form: z.array(z.string().min(1)).max(6) }).strict(),
        set: z.record(z.string().min(1), z.union([z.string(), z.number(), z.boolean()])).optional(),
        in: z.array(z.string().min(1).max(40)).min(1).max(16),
        tone: actionTone.optional(),
        confirm: actionWords().optional(),
      })
      .strict(),
  ]);

/**
 * A label as a person reads it: one string, or one per locale (`{en_US: …,
 * de_DE: …}`) for an app that ships its tables' names in every language it
 * speaks. The read path resolves either (`effective-schema.ts`).
 */
const labelTextSchema = z.union([
  z.string().min(1),
  z
    .record(localeSchema, z.string().min(1).max(256))
    .refine((labels) => Object.keys(labels).length > 0, 'a label needs at least one locale'),
]);

/** A number the rule states, or the column of a one-row settings table (its id in the snapshot). */
const capacitySetting = z.object({ table: z.string().min(1).max(256), column: z.string().min(1).max(128) });
const capacityNumber = z.union([z.number().int().nonnegative(), capacitySetting]);
const capacityTime = z.union([z.string().regex(/^\d{2}:\d{2}$/), capacitySetting]);

/**
 * Where a rule reads a value when it runs: a column of a one-row settings
 * table (its id in the snapshot), or a setting of an add-on.
 */
const ruleSetting = z.union([
  capacitySetting,
  z.object({ addOn: z.string().min(1).max(80), setting: z.string().min(1).max(80) }),
]);

/** A setting of an app or an add-on by its key (`{addOn: <key>, setting}`), kept by Adminium. */
const appSetting = z.object({ addOn: z.string().min(1).max(80), setting: z.string().min(1).max(80) }).strict();

/** A column of the booking table, or of a table the booking rule names. */
const bookingName = z.string().min(1).max(128);

/** A column name inside a rule. */
const ruleColumn = z.string().min(1).max(128);
/** A table a rule names, by its id in the snapshot. */
const ruleTable = z.string().min(1).max(256);
const hashChild = z.object({ table: ruleTable, via: ruleColumn, columns: z.array(ruleColumn).min(1).max(24), orderBy: ruleColumn.optional() });
const stampTrigger = z.union([
  z.literal('create'),
  z.object({
    column: ruleColumn,
    values: z.array(z.union([z.string().max(256), z.number(), z.boolean()])).min(1).max(16),
  }),
  z.object({ column: ruleColumn, filled: z.literal(true) }),
  /** Whenever one of these columns changes. */
  z.object({ columns: z.array(ruleColumn).min(1).max(8) }).strict(),
]);
const stateName = z.string().min(1).max(64);
const stateCondition = z.object({
  column: ruleColumn,
  eq: z.union([z.string().max(256), z.number(), z.boolean()]).optional(),
  in: z.array(z.union([z.string().max(256), z.number(), z.boolean()])).min(1).max(32).optional(),
  isNull: z.boolean().optional(),
  gt: z.number().optional(),
  gte: z.number().optional(),
  lt: z.number().optional(),
  lte: z.number().optional(),
});
/*
 * A moment a rule reads (a date or a time of the row, or of the row one of
 * its links points at, at a wall time, shifted, with fallbacks), as stored:
 * every table by its id in the snapshot. Strict at every level, so a key the
 * store does not know is refused, never dropped.
 */
const momentSetting = z.object({ table: ruleTable, column: ruleColumn }).strict();
const momentAmount = z.union([z.number().int().min(0).max(1_000_000), momentSetting]);
const momentOffset = z.object({ minutes: momentAmount.optional(), hours: momentAmount.optional(), days: momentAmount.optional() }).strict();
const clockTime = z.union([z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), momentSetting]);
const wallTime = z.union([
  clockTime,
  z
    .object({
      hours: z.object({ table: ruleTable, weekday: ruleColumn, open: ruleColumn.optional(), opens: ruleColumn.optional(), closes: ruleColumn }).strict(),
      edge: z.enum(['opens', 'closes']),
    })
    .strict(),
  // A time of day kept on the row the moment's column is read from.
  z.object({ column: ruleColumn }).strict(),
]);
const momentFields = {
  column: ruleColumn,
  via: ruleColumn.optional(),
  time: wallTime.optional(),
  plus: momentOffset.optional(),
  minus: momentOffset.optional(),
};
const storedMoment = z.object({ ...momentFields, or: z.array(z.object(momentFields).strict()).min(1).max(3).optional() }).strict();
/** A moment a move waits for: with `latest`, the latest of it and its fallbacks. */
const storedBound = z.object({ ...momentFields, or: z.array(z.object(momentFields).strict()).min(1).max(3).optional(), latest: z.literal(true).optional() }).strict();
/** What a move waits for beyond its own row: a linked row, the clock, the settings row. */
const moveConditions = {
  linked: z.array(z.object({ via: ruleColumn, where: z.array(stateCondition).min(1).max(8) }).strict()).min(1).max(4).optional(),
  time: z.object({ after: storedBound.optional(), before: storedBound.optional() }).strict().optional(),
  setting: z
    .array(z.object({ table: ruleTable, column: ruleColumn, eq: z.union([z.string().max(256), z.number(), z.boolean()]) }).strict())
    .min(1)
    .max(4)
    .optional(),
};
/** Once means once, late moves, timed moves and the moves of a linked row a move sets off. */
/** A date kept on one side of another: `when` it holds, and whether the same day is `strict`ly out (see the manifest). */
const storedDateBound = z
  .object({
    column: ruleColumn,
    via: ruleColumn.optional(),
    when: z.array(stateCondition.strict()).min(1).max(8).optional(),
    strict: z.union([z.literal(true), z.array(stateCondition.strict()).min(1).max(8)]).optional(),
    /** On a date: the other date moved by so many days (an end at most a year after its start). */
    days: z.number().int().min(1).max(36_600).optional(),
  })
  .strict();

const statesTiming = {
  strict: z.union([z.literal(true), z.object({ show: z.array(ruleColumn).min(1).max(4) }).strict()]).optional(),
  late: z
    .array(
      z
        .object({
          to: stateName,
          from: z.array(stateName).min(1).max(16).optional(),
          moment: storedMoment,
          within: momentOffset,
          mode: z.enum(['flag', 'refuse']),
          flag: ruleColumn.optional(),
          refuse: z.enum(['public', 'everyone']).optional(),
          where: z.array(stateCondition.strict()).min(1).max(8).optional(),
        })
        .strict(),
    )
    .min(1)
    .max(4)
    .optional(),
  timed: z
    .array(
      z
        .object({
          from: stateName,
          to: stateName,
          at: storedMoment,
          /** Fixed values the timed move writes to other columns of the row. */
          set: z.record(ruleColumn, z.union([z.string().max(256), z.number(), z.boolean(), z.null()])).optional(),
          /** Waits while a payment for the row is on its way. */
          waitsForPayment: z.literal(true).optional(),
        })
        .strict(),
    )
    .min(1)
    .max(8)
    .optional(),
  effects: z
    .array(
      z.union([
        z.object({ on: z.object({ to: stateName }).strict(), via: ruleColumn, set: z.record(ruleColumn, stateName) }).strict(),
        // A changed link: the row it pointed at moves by `old`, the row it points at now by `new`.
        z
          .object({
            on: z.object({ change: ruleColumn, in: z.array(stateName).min(1).max(16).optional() }).strict(),
            old: z.object({ set: z.record(ruleColumn, stateName) }).strict().optional(),
            new: z.object({ set: z.record(ruleColumn, stateName) }).strict().optional(),
          })
          .strict(),
        // Two linked rows change what they hold in a column, each found to hold what this row says.
        z
          .object({
            on: z.object({ to: stateName }).strict(),
            where: z.array(stateCondition.strict()).min(1).max(4).optional(),
            exchange: z
              .object({
                column: ruleColumn,
                between: z.tuple([z.object({ via: ruleColumn, holds: ruleColumn }).strict(), z.object({ via: ruleColumn, holds: ruleColumn }).strict()]),
                while: z.array(stateName).min(1).max(16).optional(),
              })
              .strict(),
          })
          .strict(),
        // One linked row gets a value of this row, or loses the one it has (`null`: nothing).
        z
          .object({
            on: z.object({ to: stateName }).strict(),
            where: z.array(stateCondition.strict()).min(1).max(4).optional(),
            hand: z
              .object({
                via: ruleColumn,
                column: ruleColumn,
                holds: ruleColumn.nullable(),
                gives: ruleColumn.nullable(),
                while: z.array(stateName).min(1).max(16).optional(),
                set: z.record(ruleColumn, stateName).optional(),
              })
              .strict(),
          })
          .strict(),
      ]),
    )
    .min(1)
    .max(8)
    .optional(),
  /** What a new row must meet to be created: the conditions a move waits for. */
  create: z
    .object({
      requires: z
        .object({ where: z.array(stateCondition.strict()).min(1).max(8).optional(), ...moveConditions })
        .strict(),
    })
    .strict()
    .optional(),
  /** A new row moves the earlier rows sharing its link `by` that are in one of `from` to `to`, by the table's own listed moves. */
  supersedes: z.object({ by: ruleColumn, from: z.array(stateName).min(1).max(16), to: stateName }).strict().optional(),
};
/** Stamps of a moment: now plus minutes or hours, a deadline, a moment of the row or a linked row. */
const momentStamps = [
  z.object({ addMinutes: z.object({ minutes: momentAmount.optional(), hours: momentAmount.optional(), notAfter: storedMoment.optional() }).strict() }).strict(),
  z.object({ deadline: z.object({ days: momentAmount, time: clockTime, notAfter: storedMoment.optional() }).strict() }).strict(),
  z.object({ moment: storedMoment }).strict(),
] as const;

/** A table the booking rule reads, by its id in the snapshot. */
const bookingTable = z.string().min(1).max(256);
/** A weekly-hours table's columns: the weekday and `HH:MM` text times. */
const bookingHours = {
  weekday: bookingName,
  opens: bookingName,
  closes: bookingName,
  breakStart: bookingName.optional(),
  breakEnd: bookingName.optional(),
};

/*
 * A table's limits as they are stored: one rule, or `{rules: [...]}` for up
 * to three. Every object is strict and complete, so a key an app writes is
 * kept or refused, never dropped (a dropped key would change the rule's hash
 * and leave the table less guarded than the app asked). A rule with no
 * `kind` is a slot rule, stored exactly as a released app writes it.
 */
const capacityCount = z
  .object({ column: ruleColumn, values: z.array(z.string().min(1)).min(1), via: ruleColumn.optional() })
  .strict();
const capacityCountWhere = z.union([capacityCount, z.array(capacityCount).min(1).max(2)]);
const capacityHoldEnd = z.object({ column: ruleColumn, via: ruleColumn.optional() }).strict();
const capacityHold = z
  .object({
    column: z.union([
      ruleColumn,
      z.object({ column: ruleColumn, via: ruleColumn.optional(), or: z.array(capacityHoldEnd).min(1).max(2).optional() }).strict(),
    ]),
    states: z.array(stateName).min(1).max(8),
    via: ruleColumn.optional(),
  })
  .strict();
const capacitySize = z.union([capacityNumber, z.object({ column: ruleColumn, onDay: ruleColumn.optional() }).strict()]);
const capacityAmount = z.union([ruleColumn, z.number().int().min(1).max(1000)]);
const capacityOutOfService = z
  .object({ table: ruleTable, room: ruleColumn, from: ruleColumn, to: ruleColumn, active: ruleColumn.optional() })
  .strict();
const capacityNightDate = z.union([ruleColumn, z.object({ via: ruleColumn, column: ruleColumn }).strict()]);
const storedCapacityRule = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('slot').optional(),
      slot: ruleColumn,
      amount: capacityAmount,
      perSlot: capacityNumber,
      countWhere: capacityCountWhere.optional(),
      slotMinutes: capacityNumber,
      windowDays: capacityNumber.optional(),
      opens: capacityTime.optional(),
      closes: capacityTime.optional(),
      resource: ruleColumn.optional(),
      cancelHours: capacityNumber.optional(),
      hours: z
        .object({ table: ruleTable, weekday: ruleColumn, open: ruleColumn.optional(), opens: ruleColumn, closes: ruleColumn })
        .strict()
        .optional(),
      closures: z.object({ table: ruleTable, from: ruleColumn, to: ruleColumn, active: ruleColumn.optional() }).strict().optional(),
      pauses: z.object({ table: ruleTable, slot: ruleColumn, active: ruleColumn.optional() }).strict().optional(),
      noticeMinutes: capacityNumber.optional(),
      hold: capacityHold.optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal('parent'),
      via: ruleColumn,
      size: capacitySize,
      amount: capacityAmount.optional(),
      countWhere: capacityCountWhere.optional(),
      window: z.object({ opens: ruleColumn.optional(), closes: ruleColumn.optional() }).strict().optional(),
      perWrite: z.object({ max: capacitySize, within: ruleColumn }).strict().optional(),
      also: z
        .array(
          z
            .object({ via: ruleColumn, size: z.union([capacitySize, z.object({ via: ruleColumn, column: ruleColumn }).strict()]) })
            .strict(),
        )
        .min(1)
        .max(2)
        .optional(),
      day: z.union([ruleColumn, z.object({ column: ruleColumn, via: ruleColumn.optional() }).strict()]).optional(),
      lockBy: ruleColumn.optional(),
      hold: capacityHold.optional(),
      reserved: z.object({ states: z.array(stateName).min(1).max(8), via: ruleColumn.optional(), releaseTo: stateName.optional() }).strict().optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal('night'),
      from: capacityNightDate,
      to: capacityNightDate,
      countWhere: capacityCountWhere.optional(),
      pool: z.union([
        z
          .object({
            via: ruleColumn,
            count: z.object({ table: ruleTable, column: ruleColumn, outOfService: capacityOutOfService.optional() }).strict(),
            fits: z.object({ column: ruleColumn }).strict().optional(),
            given: z.object({ via: ruleColumn, column: ruleColumn }).strict().optional(),
          })
          .strict(),
        z
          .object({
            via: ruleColumn,
            size: z.union([z.literal(1), z.object({ column: ruleColumn }).strict()]),
            outOfService: capacityOutOfService.optional(),
          })
          .strict(),
      ]),
      nights: z
        .object({
          min: capacityNumber.optional(),
          max: capacityNumber.optional(),
          minByArrival: z.partialRecord(z.enum(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']), z.number().int().min(1).max(60)).optional(),
          aheadDays: capacityNumber.optional(),
        })
        .strict()
        .optional(),
      hold: capacityHold.optional(),
      /** The states of a stay that has begun: a change of it is judged from the venue's today on. */
      arrived: z.object({ states: z.array(stateName).min(1).max(8), via: ruleColumn.optional() }).strict().optional(),
    })
    .strict(),
]);

/** A trigger that renews a code: a column that changed, or one moved to one of `values`. */
const codeRenewTrigger = z.union([
  z.object({ column: ruleColumn, changed: z.literal(true) }).strict(),
  z.object({ column: ruleColumn, values: z.array(z.union([z.string().max(256), z.number(), z.boolean()])).min(1).max(16) }).strict(),
]);

/** Which rows of a codes table a typed code may find (see `column.lookup`). */
const codeWhere = z
  .array(
    z.union([
      z.object({ column: ruleColumn, eq: z.union([z.string().max(256), z.number(), z.boolean()]) }).strict(),
      z.object({ column: ruleColumn, notBefore: z.enum(['now', 'today']), orEmpty: z.literal(true).optional() }).strict(),
      z.object({ column: ruleColumn, notAfter: z.enum(['now', 'today']), orEmpty: z.literal(true).optional() }).strict(),
    ]),
  )
  .max(4);

/** A table of an add-on: the add-on's key and the table's short name. */
const addOnTable = z.object({ addOn: z.string().min(1).max(80), table: ruleColumn }).strict();

/** A ledger, action, posting or feature id. */
const ledgerId = z.string().min(1).max(40);
const postingScalar = z.union([z.string().max(256), z.number(), z.boolean()]);

/** The moment a posting's phase fires (the manifest's `Point`). */
const storedPostingPoint = z.union([
  z.object({ create: z.literal(true) }).strict(),
  z.object({ to: z.array(stateName).min(1).max(16), from: z.array(stateName).min(1).max(16).optional() }).strict(),
  z.object({ column: ruleColumn, in: z.array(postingScalar).min(1).max(16), from: z.array(postingScalar).min(1).max(16).optional(), own: z.literal(true).optional() }).strict(),
  z.object({ column: ruleColumn, set: z.literal(true), own: z.literal(true).optional() }).strict(),
]);

/** What an input is filled from (the manifest's `Mapping`). */
const storedPostingMapping = z.union([
  ruleColumn,
  z.object({ row: z.literal(true) }).strict(),
  z.object({ parent: ruleColumn }).strict(),
  z.object({ setting: ruleColumn }).strict(),
  z.object({ value: postingScalar }).strict(),
]);

const storedPostingPhase = z.object({ on: storedPostingPoint }).strict();

/** One posting as it is stored: the manifest's own keys, every one of them. */
export const storedPosting = z
  .object({
    id: ledgerId,
    into: z.object({ addOn: z.string().min(1).max(80), ledger: ledgerId, action: ledgerId }).strict(),
    needs: ledgerId.optional(),
    via: ruleColumn.optional(),
    reserve: storedPostingPhase.optional(),
    post: storedPostingPhase.optional(),
    reverse: storedPostingPhase.extend({ map: z.record(z.string().min(1).max(40), storedPostingMapping).optional() }).strict().optional(),
    map: z.record(z.string().min(1).max(40), storedPostingMapping),
    multipliers: z.record(z.string().min(1).max(40), storedPostingMapping).optional(),
    heldUntil: storedPostingMapping.optional(),
    refuses: z
      .array(z.object({ table: ruleTable.optional(), via: ruleColumn.optional(), column: ruleColumn, set: z.literal(true) }).strict())
      .min(1)
      .max(4)
      .optional(),
    unlessSet: ruleColumn.optional(),
    only: z
      .union([
        z.object({ column: ruleColumn, eq: postingScalar }).strict(),
        z.object({ column: ruleColumn, in: z.array(postingScalar).min(1).max(16) }).strict(),
        z.object({ column: ruleColumn, set: z.literal(true) }).strict(),
      ])
      .optional(),
    onChange: z.literal('repost').optional(),
    hears: z.record(ruleColumn, ruleColumn).optional(),
    receipt: ruleColumn.optional(),
  })
  .strict();
export type StoredPosting = z.infer<typeof storedPosting>;

const adjustWhat = z.object({ column: ruleColumn, as: z.enum(['item', 'category', 'type', 'tag']) }).strict();
const adjustOnly = z.union([z.object({ column: ruleColumn, eq: postingScalar }).strict(), z.object({ column: ruleColumn, in: z.array(postingScalar).min(1).max(16) }).strict()]);

/** An order line's design rule as it is stored: the manifest's own keys, the paid features' child table by its id in the snapshot. */
export const storedCheck = z
  .object({
    by: z.object({ addOn: z.string().min(1).max(80) }).strict(),
    needs: ledgerId.optional(),
    design: ruleColumn,
    paid: z.object({ table: ruleTable, via: ruleColumn, feature: ruleColumn }).strict().optional(),
  })
  .strict();

/** A table's price rule as it is stored: the manifest's own keys, every one of them; a child table by its id in the snapshot. */
export const storedAdjust = z
  .object({
    by: z.object({ addOn: z.string().min(1).max(80) }).strict(),
    needs: ledgerId.optional(),
    lines: z
      .array(
        z.union([
          z
            .object({
              table: ruleTable,
              via: ruleColumn,
              price: ruleColumn,
              quantity: ruleColumn.optional(),
              discount: ruleColumn,
              what: z.array(adjustWhat).min(1).max(4),
              excludes: z.object({ column: ruleColumn, set: z.literal(true) }).strict().optional(),
              paidBy: z.object({ column: ruleColumn }).strict().optional(),
              only: adjustOnly.optional(),
              unlessSet: ruleColumn.optional(),
            })
            .strict(),
          z
            .object({
              self: z.literal(true),
              price: ruleColumn,
              quantity: ruleColumn.optional(),
              discount: ruleColumn,
              what: z.array(adjustWhat).max(4),
              nights: z.object({ from: ruleColumn, to: ruleColumn, rate: ruleColumn }).strict().optional(),
            })
            .strict(),
        ]),
      )
      .min(1)
      .max(3),
    order: z
      .object({
        discount: ruleColumn,
        customer: z
          .object({ link: ruleColumn, address: ruleColumn, proved: ruleColumn, counts: z.object({ column: ruleColumn, in: z.array(postingScalar).min(1).max(16) }).strict().optional() })
          .strict()
          .optional(),
        staff: z.object({ kind: ruleColumn, value: ruleColumn, reason: ruleColumn, by: ruleColumn }).strict().optional(),
        currency: storedPostingMapping.optional(),
      })
      .strict(),
    codes: z.object({ table: ruleTable, via: ruleColumn, typed: ruleColumn, code: ruleColumn, voucher: ruleColumn, removed: ruleColumn.optional() }).strict().optional(),
    uses: ledgerId.optional(),
    frozen: z
      .union([
        z.object({ to: z.array(stateName).min(1).max(16) }).strict(),
        z.object({ column: ruleColumn, in: z.array(postingScalar).min(1).max(16) }).strict(),
        z.object({ column: ruleColumn, set: z.literal(true) }).strict(),
      ])
      .optional(),
    expect: ruleColumn.optional(),
    refunds: z
      .object({
        table: ruleTable,
        via: ruleColumn,
        amount: ruleColumn,
        tax: ruleColumn.optional(),
        of: ruleColumn,
        taxOf: ruleColumn.optional(),
        against: ruleColumn.optional(),
        lines: z.object({ table: ruleTable, via: ruleColumn, line: ruleColumn, quantity: ruleColumn }).strict().optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
export type StoredAdjust = z.infer<typeof storedAdjust>;
export type StoredCheck = z.infer<typeof storedCheck>;

/** One list of a row made from a template, as it is stored: its two tables by their ids. */
const storedTemplateList = z.object({ column: z.string().min(1).max(128), tasks: z.string().min(1).max(300), children: z.string().min(1).max(300), copy: z.array(z.string().min(1).max(128)).min(1).max(16) }).strict();

/**
 * One way a person belongs to a row, as it is stored: the manifest's shape
 * (`@adminium/manifest` `belongsWaySchema`) with every table a real table's
 * id. `through.table` is the only table a way names; a `via` and a `person`
 * are found through the link column they name.
 */
const storedBelongsWay = z.union([
  z
    .object({
      column: ruleColumn,
      person: ruleColumn.optional(),
      set: z.enum(['self', 'team', 'anyone']).optional(),
      identity: z.literal(true).optional(),
      // Who may put another person there: holders of these roles (by slug) listed at the row's place, and only somebody `among` lists there.
      standIn: z
        .object({ roles: z.array(z.string().min(1).max(200)).min(1).max(8), place: ruleColumn, among: z.object({ table: z.string().min(1), link: ruleColumn, place: ruleColumn }).strict() })
        .strict()
        .optional(),
    })
    .strict(),
  z
    .object({
      through: z
        .object({
          table: z.string().min(1),
          link: ruleColumn,
          on: ruleColumn.optional(),
          // Whom it lists: a staff column, or the people of the row its own link points at (`via`).
          user: ruleColumn.optional(),
          person: ruleColumn.optional(),
          via: ruleColumn.optional(),
          from: ruleColumn.optional(),
          to: ruleColumn.optional(),
          // Counts around the day of a moment it holds, on the business's calendar.
          near: z.object({ column: ruleColumn, daysBefore: z.number().int().min(0).max(31), daysAfter: z.number().int().min(0).max(31) }).strict().optional(),
          // Counts only while a column of the listing holds one of some values, or is empty (or not).
          while: z
            .union([
              z.object({ column: ruleColumn, in: z.array(z.union([z.string(), z.number(), z.boolean()])).min(1).max(32) }).strict(),
              z.object({ column: ruleColumn, isNull: z.boolean() }).strict(),
            ])
            .optional(),
        })
        .strict(),
    })
    .strict(),
  z.object({ via: ruleColumn }).strict(),
]);
export type StoredBelongsWay = z.infer<typeof storedBelongsWay>;

/** The kinds a file column may take past 100 MiB, none of them read whole: the manifest's MEDIA_PLAY_KINDS. */
const FILMS_AND_RECORDINGS: ReadonlySet<string> = new Set(['mp4', 'webm', 'mp3', 'm4a', 'wav', 'ogg']);

export const overridePatchSchema = z.discriminatedUnion('op', [
  // Labels are min(1): the engine's `TableModel.label` forbids '' and an empty
  // rename is meaningless (the remap UI drops the op instead of staging '').
  // Rejecting at write time keeps last-write-wins + user>llm provenance
  // free of empty-string special cases on the read path.
  z.object({
    op: z.literal('table.label'),
    value: z.object({
      label: labelTextSchema,
      labelPlural: z.union([z.string(), labelTextSchema]).optional(),
      icon: z.string().optional(),
    }),
  }),
  z.object({ op: z.literal('table.exclude'), value: z.object({ excluded: z.boolean() }) }),
  z.object({ op: z.literal('table.keyField'), value: z.object({ column: z.string() }) }),
  /*
   * The owner's word on a table an app declares as people (its `people`
   * entry): whether campaigns may mail it, and which columns hold the address
   * and the name, when the owner's differ from the app's. On a companies
   * table, also which columns a company's details go in (`lead`: its number,
   * website, phone, address, activity, about and owner). A key left out
   * keeps the app's.
   */
  z.object({
    op: z.literal('table.people'),
    value: z
      .object({
        canEmail: z.boolean().optional(),
        email: z.string().min(1).max(128).optional(),
        name: z.string().min(1).max(128).optional(),
        lead: z
          .object({
            number: z.string().min(1).max(128).optional(),
            website: z.string().min(1).max(128).optional(),
            phone: z.string().min(1).max(128).optional(),
            address: z
              .object({
                lines: z.string().min(1).max(128).optional(),
                town: z.string().min(1).max(128).optional(),
                region: z.string().min(1).max(128).optional(),
                postalCode: z.string().min(1).max(128).optional(),
                country: z.string().min(1).max(128).optional(),
              })
              .strict()
              .optional(),
            activity: z.string().min(1).max(128).optional(),
            about: z.string().min(1).max(128).optional(),
            owner: z.string().min(1).max(128).optional(),
          })
          .strict()
          .refine((lead) => Object.keys(lead).length > 0, 'the owner\'s word on a company\'s details names at least one column')
          .optional(),
      })
      .strict()
      .refine((value) => Object.keys(value).length > 0, 'the owner\'s word on a people table says canEmail, email, name or lead'),
  }),
  /*
   * The owner's switch "Existing customers may get marketing mail without
   * ticking a box" on a people table, and their tick "I offered a way to say
   * no when we took their address", which switching it on needs. The row's
   * `created_by` and `created_at` say who and when; the newest active row
   * stands (turning it off writes another row).
   */
  z.object({
    op: z.literal('table.existingCustomers'),
    value: z
      .object({ on: z.boolean(), optOutOffered: z.boolean() })
      .strict()
      .refine((value) => !value.on || value.optOutOffered, 'existing customers are switched on only with the tick "I offered a way to say no"'),
  }),
  z.object({ op: z.literal('column.label'), value: z.object({ label: labelTextSchema }) }),
  z.object({
    op: z.literal('column.semanticType'),
    value: z.object({ semanticType: z.string(), currency: z.string().optional() }),
  }),
  z.object({
    op: z.literal('column.enumLabels'),
    value: z.object({
      /*
       * Each value's label is a plain string (the operator's, and every row
       * written before apps shipped theirs in several languages) or one per
       * locale, as a column's name is. The read path resolves either shape
       * for its reader, so older rows need no migration.
       */
      labels: z.record(z.string(), z.union([z.string(), labelTextSchema])),
      tones: z.record(z.string(), toneSchema).optional(),
    }),
  }),
  z.object({
    op: z.literal('column.pii'),
    value: z.object({ masked: z.boolean(), kind: z.string().optional() }),
  }),
  z.object({ op: z.literal('column.hidden'), value: z.object({ hidden: z.boolean() }) }),
  /*
   * Whether the column is a secret no response carries, overriding the
   * classifier's guess from its name — an app's `share_token` that holds the
   * link it sends is `false`, and any column can be made one with `true`.
   */
  z.object({ op: z.literal('column.secret'), value: z.object({ secret: z.boolean() }) }),
  /*
   * ─── The four column RULES ───────────────────────────────────────────────
   *
   * An override row is `(op, value)` with `value` as JSON, so these need no
   * migration — the store has carried arbitrary ops since 0003. What they are
   * NOT is display: every other `column.*` op changes what a reader sees, and
   * these four change what the WRITE PATH does. That is why they are enforced
   * inside `crud/write-service.ts` rather than by the form, and why the
   * dialog, a CSV import, an automation and the public API all obey them.
   */
  z.object({
    op: z.literal('column.default'),
    value: z.object({
      /**
       * `database` and `none` store no value and exist to be SAID: `database`
       * is "a trigger or an expression fills this, leave it alone" and `none`
       * switches an implicit fill off. Both are settings, not values.
       * `from` fills a create from elsewhere: the connection's currency, a
       * settings row, or an add-on's setting (after a copy that came back empty).
       */
      kind: z.enum(['now', 'uuid', 'literal', 'current-user', 'database', 'none', 'from']),
      /** `from` only. */
      from: z.union([z.literal('connection.currency'), ruleSetting]).optional(),
      /** `literal` only. */
      text: z.string().max(1024).optional(),
      /** `current-user` only. */
      userField: z.enum(['id', 'name']).optional(),
      /** Fill on an update too — an `updated_at`. */
      onUpdate: z.boolean().optional(),
    }),
  }),
  z.object({
    op: z.literal('column.options'),
    /*
     * Either a named list (phase F's store, referenced BY KEY so a project file
     * carries it) or the values themselves. 500 is the ceiling because a list
     * longer than that is a lookup table, and the form says so.
     */
    value: z.union([
      z.object({ list: z.string().min(1).max(120) }),
      z.object({
        values: z
          .array(
            z.object({
              value: z.string().min(1).max(256),
              /*
               * A plain string (the operator's, and every row written before
               * apps kept theirs per language) or one per locale, read for
               * each reader as a value label is. No migration for either.
               */
              label: z.union([z.string().max(256), labelTextSchema]).optional(),
              tone: toneSchema.optional(),
              description: z.string().max(512).optional(),
            }),
          )
          .min(1)
          .max(500),
      }),
    ]),
  }),
  /*
   * `required: true` only. "Not required" is the absence of the row, not a
   * row saying false: a stored `false` would read as "this column is optional",
   * which is a claim about the DATABASE that an override cannot make — the
   * column's own NOT NULL still decides.
   */
  z.object({ op: z.literal('column.required'), value: z.object({ required: z.literal(true) }) }),
  /*
   * Required only while another column of the same row holds one of `in`
   * (`person_id` when `kind` is `away`): the row as a write leaves it is
   * judged, whichever of the two columns the write changes.
   */
  z.object({
    op: z.literal('column.requiredWhen'),
    value: z.object({
      column: ruleColumn,
      in: z.array(z.union([z.string().max(256), z.number(), z.boolean()])).min(1).max(32),
    }),
  }),
  z.object({
    op: z.literal('column.validation'),
    value: z.object({
      format: z.enum(['email', 'url', 'phone']).optional(),
      min: z.number().optional(),
      max: z.number().optional(),
      minLength: z.number().int().nonnegative().optional(),
      maxLength: z.number().int().positive().optional(),
      /** Numbers refused, both ends counted, and what is said then, by language. */
      not: z
        .object({ from: z.number(), to: z.number(), say: z.record(z.string().max(35), z.string().min(1).max(300)).refine((words) => words['en-US'] !== undefined, { message: 'the words must include en-US' }) })
        .optional(),
    }),
  }),
  /*
   * ─── The columns Adminium DECIDES ────────────────────────────────────────
   *
   * Filled by the write path whoever writes — a till, a guest, an import — so
   * a browser never picks a price, a running number or a code. A public
   * endpoint may not list one as writable.
   */
  z.object({
    op: z.literal('column.copy'),
    value: z.object({
      /** This table's foreign-key column. */
      via: z.string().min(1).max(128),
      /** The column of the row it points at. */
      from: z.string().min(1).max(128),
      /** `default`: a value the writer sends wins. `always`: it never does. */
      mode: z.enum(['default', 'always']).optional(),
      /** Kept in step when the linked row's column changes later (with `mode: 'always'`). */
      follow: z.literal(true).optional(),
      /** An update that empties the link empties this column too (with `follow`, on a nullable column). */
      clearsWithLink: z.literal(true).optional(),
    }),
  }),
  z.object({
    op: z.literal('column.sequence'),
    value: z.object({
      start: z.number().int().min(1).optional(),
      /**
       * Taken inside the write that creates the row, so the series never skips
       * or repeats; `scope` numbers per parent row (its foreign key column),
       * `startSetting` reads the first number from a setting.
       */
      gapless: z.literal(true).optional(),
      /** The app's sample rows may take numbers in the series; read by the manifest's check of a sample file, not by a write. */
      sample: z.literal(true).optional(),
      startSetting: ruleSetting.optional(),
      scope: ruleColumn.optional(),
    }),
  }),
  z.object({
    op: z.literal('column.code'),
    value: z.object({
      prefix: z
        .string()
        .regex(/^[A-Z][A-Z0-9]{0,5}-?$/)
        .optional(),
      length: z.number().int().min(4).max(16),
      /** A new code in the same write when a column changes, or moves to one of `values`. */
      renew: z.object({ on: z.union([codeRenewTrigger, z.array(codeRenewTrigger).min(2).max(3)]) }).strict().optional(),
      /** A code no desk hands out: left out of every staff read. */
      hiddenFromStaff: z.literal(true).optional(),
    }),
  }),
  /** A text column written from a running number of the row: prefix + padded digits (`INV-2042`). */
  z.object({
    op: z.literal('column.format'),
    value: z.object({
      from: ruleColumn,
      prefix: z.string().regex(/^[A-Za-z0-9_/.-]{0,12}$/).optional(),
      prefixSetting: ruleSetting.optional(),
      pad: z.number().int().min(0).max(12).optional(),
    }),
  }),
  /**
   * A value worked out from the row's other columns on every write (a line's
   * amount, a document's total). The expression's grammar is the manifest's
   * `formula`, checked in full where a rule is written; here only its outline.
   */
  z.object({
    op: z.literal('column.formula'),
    value: z.object({ formula: z.union([z.number(), z.string().min(1).max(128), z.record(z.string(), z.unknown())]) }),
  }),
  /** A text value stored trimmed (`trim`), or trimmed and in lower case (`email`), whoever writes it. */
  z.object({ op: z.literal('column.normalize'), value: z.object({ normalize: z.enum(['trim', 'email', 'code']) }) }),
  /** The column a staff create keeps its retry key in (a hash): the retry answers the row the first save made. */
  z.object({ op: z.literal('column.retryKey'), value: z.object({ retryKey: z.literal(true) }).strict() }),
  /**
   * The legal texts a row (an order) was placed under: a version's id, taken
   * once from the number the customer was shown; `acceptedAt` and `assumed`
   * are the same table's columns Adminium writes beside it.
   */
  z.object({
    op: z.literal('column.legalVersion'),
    value: z
      .object({
        legalVersion: z.union([
          z.literal(true),
          z.object({ acceptedAt: z.string().min(1).max(128).optional(), assumed: z.string().min(1).max(128).optional() }).strict(),
        ]),
      })
      .strict(),
  }),
  /**
   * A foreign key filled from a code a person types into `from`: the one row
   * of `table` (its id in the snapshot) whose `column` holds it, among the
   * rows `where` allows and, with `scope`, those of the same parent.
   */
  z.object({
    op: z.literal('column.lookup'),
    value: z
      .object({
        from: ruleColumn,
        /** A table by its id in the snapshot; or a table of an add-on by the add-on's key and the table's short name, found when the rule is read. */
        table: z.union([ruleTable, addOnTable]),
        column: ruleColumn,
        where: codeWhere.optional(),
        /** The address column a row named `held:<key>` is held to. */
        held: ruleColumn.optional(),
        scope: z
          .array(z.object({ column: ruleColumn, equals: ruleColumn, orEmpty: z.literal(true).optional() }).strict())
          .min(1)
          .max(2)
          .optional(),
      })
      .strict(),
  }),
  /**
   * A foreign key filled with the band a number of the row falls in: of the
   * rows of `table` (its id in the snapshot) whose `min` is at most the row's
   * `value`, within `scope`, the one with the greatest `min`; past its `max`
   * the write is refused or the link left empty (`over`).
   */
  z.object({
    op: z.literal('column.band'),
    value: z
      .object({
        table: ruleTable,
        min: ruleColumn,
        max: ruleColumn.optional(),
        value: ruleColumn,
        scope: z.array(z.object({ column: ruleColumn, equals: ruleColumn }).strict()).min(1).max(2).optional(),
        over: z.enum(['refuse', 'empty']).optional(),
      })
      .strict(),
  }),
  /**
   * A foreign key filled with the one row of `table` (its id in the snapshot)
   * whose `on` columns hold what this row's `equals` columns hold: a unique key
   * of that table, so one row or none (plan 92 LA38).
   */
  z.object({
    op: z.literal('column.linkBy'),
    value: z
      .object({
        table: ruleTable,
        on: z.array(z.object({ column: ruleColumn, equals: ruleColumn }).strict()).min(1).max(3),
      })
      .strict(),
  }),
  /**
   * A date kept within dates: never later than today on the venue's calendar,
   * and never earlier than another date — of the same row, or (with `via`, a
   * foreign key of the row) of the row it points at.
   */
  z.object({
    op: z.literal('column.bounds'),
    value: z
      .object({
        notAfter: z.union([z.literal('today'), storedDateBound]).optional(),
        /** `now`: a new row's moment is not in the past (a create only, never one that brings history). */
        notBefore: z.union([z.literal('now'), storedDateBound]).optional(),
      })
      .refine((v) => v.notAfter !== undefined || v.notBefore !== undefined, { message: 'a bound says notAfter or notBefore' }),
  }),
  /**
   * The places a decimal keeps: 0–4, or `currency` — the decimals of the row's
   * own currency column, else the connection's. Totals and formulas round to it.
   */
  z.object({
    op: z.literal('column.scale'),
    value: z.object({ scale: z.union([z.number().int().min(0).max(4), z.literal('currency')]) }),
  }),
  /*
   * A wall time with no zone, read on the venue's clock: a booking's "7 pm"
   * typed at a till or sent by a guest is 7 pm where the venue is. Only on a
   * column that says so — never applied globally, so no install shifts.
   */
  z.object({ op: z.literal('column.venueLocal'), value: z.object({ venueLocal: z.literal(true) }) }),
  /*
   * A whole-number column that holds a yes or a no. Postgres has a boolean
   * type and MySQL's `tinyint(1)` is read as one; SQLite keeps a yes/no as
   * `integer`, and nothing in the database says which integers are answers.
   * An app's manifest does (`type: "bool"`), and this is how that is kept: the
   * column is read, written and shown as a yes/no on every engine.
   */
  z.object({ op: z.literal('column.yesNo'), value: z.object({ yesNo: z.literal(true) }) }),
  /*
   * A value written when something happens: the moment, or who did it, on a
   * create or when another column of the row changes to one of `values`
   * (`checked_in_at` when `status` becomes `checked_in`). `byOrigin` writes
   * one word for a public write and another for staff. A public write never
   * stamps a person: a browser key is nobody.
   */
  z.object({
    op: z.literal('column.stamp'),
    value: z.object({
      set: z.union([
        z.enum(['now', 'today', 'user-name', 'user-id']),
        /** No `staff`: a staff writer's own value stands. */
        z.object({ byOrigin: z.object({ public: z.string().min(1).max(256), staff: z.string().min(1).max(256).optional() }) }),
        /** Another column of the same row, as it stands when the stamp is written. */
        z.object({ copy: ruleColumn }),
        /** A column of the signed-in person's own row; `staff` says what a staff write stamps instead. */
        z.object({ claim: ruleColumn, staff: z.enum(['user-name', 'user-id']).optional() }),
        /** Yes when the link it names is the person this write proved (a verified session's own claim, a user naming them); no otherwise. */
        z.object({ proved: ruleColumn }),
        /** A date so many days after another; `map` gives each value of a choice column its days. */
        z.object({
          addDays: z.object({
            date: ruleColumn,
            days: z.union([ruleColumn, z.number().int().min(0).max(3650)]),
            map: z.record(z.string(), z.number().int().min(0).max(3650)).optional(),
          }),
        }),
        /** A fingerprint: SHA-256 of the named columns, child rows and a linked row, canonically. */
        z.object({
          hashOf: z.object({
            columns: z.array(ruleColumn).min(1).max(24),
            children: z.array(hashChild).max(4).optional(),
            linked: z
              .array(z.object({ via: ruleColumn, table: ruleTable, columns: z.array(ruleColumn).min(1).max(24), children: z.array(hashChild).max(4).optional() }))
              .max(4)
              .optional(),
          }),
        }),
        ...momentStamps,
        /**
         * A date so many working days after a moment on the venue's clock: the
         * week and the cut-off stated, or read from the app's own settings
         * (`{addOn: <app key>, setting}`); the days a closures table (its id in
         * the snapshot) holds, skipped.
         */
        z
          .object({
            addWorkingDays: z
              .object({
                from: z.union([z.literal('now'), ruleColumn]),
                days: z.union([ruleColumn, z.number().int().min(0).max(3650)]),
                map: z.record(z.string(), z.number().int().min(0).max(3650)).optional(),
                weekdays: z.union([z.array(z.enum(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'])).min(1).max(7), appSetting]),
                cutoff: z.union([z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), appSetting]).optional(),
                closures: z.object({ table: ruleTable, from: ruleColumn, to: ruleColumn, active: ruleColumn.optional() }).strict().optional(),
              })
              .strict(),
          })
          .strict(),
      ]),
      on: z.union([stampTrigger, z.array(stampTrigger).min(2).max(3)]),
      /** Emptied again when a move marked `undo` takes the row back out of a state it watches. */
      clearOnBack: z.literal(true).optional(),
      /** Always the server's: a value a writer sends is dropped, and a brought file's line carrying one is refused. */
      strict: z.literal(true).optional(),
      /** Never earlier than the date the column holds: the later of the two is written. */
      notEarlier: z.literal(true).optional(),
      /** Fired again when a followed copy rewrites the date it counts from, except on a row whose `unless` column is filled. */
      follows: z.object({ unless: ruleColumn.optional() }).strict().optional(),
    }),
  }),
  z.object({
    op: z.literal('column.rollup'),
    value: z.object({
      /** The child table (its id in the snapshot), its link back, what to add up. */
      from: z.string().min(1).max(256),
      via: z.string().min(1).max(128),
      /** What to add up; or `count: true` to count the child rows instead (one of the two). */
      sum: z.string().min(1).max(128).optional(),
      count: z.literal(true).optional(),
      /** Or the newest child row's value: `of` of the row whose `by` is greatest; `row`, a column of this table, holds that row's key. */
      latest: z
        .object({ of: z.string().min(1).max(128), by: z.string().min(1).max(128), row: z.string().min(1).max(128).optional() })
        .strict()
        .optional(),
      /** Multiplied into `sum` per child row, e.g. a quantity. */
      times: z.string().min(1).max(128).optional(),
      /** The child's percentage: each one's sum times it is rounded once, and those are added up (a tax by rate). */
      percentBy: z.string().min(1).max(128).optional(),
      /** A child row whose column holds a value is left out, e.g. a voided line. */
      unlessSet: z.string().min(1).max(128).optional(),
      /** Only child rows whose column equals the value are added up (`voided = false`). */
      where: z.object({ column: z.string().min(1).max(128), eq: z.union([z.string().max(256), z.number(), z.boolean()]) }).optional(),
      /** Only child rows whose date `column` falls between this row's `from` and `to`, both ends counted. */
      within: z.object({ column: z.string().min(1).max(128), from: z.string().min(1).max(128), to: z.string().min(1).max(128) }).strict().optional(),
      /**
       * A second column of this row kept in step, `of − Σminus − total`
       * (`balance = fee − waived − paid`). Adminium writes it; nobody else may.
       */
      balance: z
        .object({
          column: z.string().min(1).max(128),
          of: z.string().min(1).max(128),
          minus: z.array(z.string().min(1).max(128)).max(4).optional(),
        })
        .optional(),
      /** A write that would take the balance below zero is refused. */
      cap: z.literal(true).optional(),
      /** With `cap`: not judged for a row whose yes/no column is true. */
      capUnless: z.object({ column: z.string().min(1).max(128) }).strict().optional(),
    }).refine((v) => [v.sum, v.count, v.latest].filter((kind) => kind !== undefined).length === 1, { message: 'a total adds up `sum`, counts rows (`count: true`) or takes the newest row\'s value (`latest`): one of the three' }),
  }),
  /*
   * A price worked out night by night from `from` to the day before `to`:
   * the rate read through `rate.via`, plus each adjustment row (its table by
   * its id in the snapshot) that matches the night. Each night is rounded;
   * the column holds their sum.
   */
  z.object({
    op: z.literal('column.perNight'),
    value: z.object({
      from: ruleColumn,
      to: ruleColumn,
      rate: z.object({ via: ruleColumn, column: ruleColumn }),
      /** A part of another row's price by the night: its link, and that row's priced column. */
      of: z.object({ via: ruleColumn, column: ruleColumn }).optional(),
      adjust: z
        .object({
          table: ruleTable,
          match: z.object({ via: ruleColumn.optional(), weekdays: ruleColumn.optional(), from: ruleColumn.optional(), to: ruleColumn.optional() }),
          add: ruleColumn,
          name: ruleColumn,
          where: z.object({ column: ruleColumn, eq: z.union([z.string().max(256), z.number(), z.boolean()]) }).optional(),
        })
        .optional(),
    }),
  }),
  /*
   * The booking guard: how much of a slot the table's rows may take. A number
   * here is fixed; `{table, column}` reads the one row of a settings table at
   * write time, so a venue changes its capacity without a new release.
   */
  z.object({
    op: z.literal('table.capacity'),
    value: z.union([storedCapacityRule, z.object({ rules: z.array(storedCapacityRule).min(1).max(3) }).strict()]),
  }),
  /*
   * Booking PEOPLE: no two counted rows of one resource (a clinician) may
   * overlap, inside that resource's weekly hours and outside its closures.
   * Every table it names is its id in the snapshot, nested ones included —
   * the installer maps an app's short names to the real ones before it writes
   * the rule, so the guard never reads a table by a name that does not exist.
   */
  /*
   * A row takes a resource for a time (`table.occupies`): no two counted rows
   * of one resource overlap, and with `hours` the row lies within the
   * resource's own week. The hours table is its id in the snapshot.
   */
  z.object({
    op: z.literal('table.occupies'),
    value: z
      .object({
        /** One resource, or the two a row takes at once. */
        resource: z.union([bookingName, z.tuple([bookingName, bookingName])]),
        start: bookingName.optional(),
        minutes: bookingName.optional(),
        end: bookingName.optional(),
        day: bookingName.optional(),
        /** With `day`: the last day of a span of whole days; empty in a row = no end. */
        until: bookingName.optional(),
        countWhere: z.object({ column: bookingName, values: z.array(z.string().min(1)).min(1) }).strict().optional(),
        shared: z.literal(true).optional(),
        hours: z.object({ table: bookingTable, resource: bookingName, weekday: bookingName, opens: bookingName.optional(), closes: bookingName.optional() }).strict().optional(),
      })
      .strict(),
  }),
  /*
   * A place booked by what a person holds (`table.book`): which column is what,
   * and what may pay. Its tables are ids in the snapshot; what each part says
   * is the manifest package's grammar, judged against the model before it is stored.
   */
  z.object({
    op: z.literal('table.book'),
    value: z
      .object({
        session: z.record(z.string(), z.unknown()),
        person: z.record(z.string(), z.unknown()),
        by: bookingName,
        payer: bookingName,
        stands: bookingName,
        returned: z.record(z.string(), z.unknown()),
        key: bookingName,
        fills: bookingName,
        refilled: bookingName,
        freeUntil: bookingName.optional(),
        ...Object.fromEntries(['excused', 'membership', 'pack', 'single', 'free', 'spot', 'signed', 'owes', 'marks', 'desk', 'list', 'newcomer'].map((part) => [part, z.record(z.string(), z.unknown()).optional()])),
        state: z.record(z.string(), bookingName),
        way: z.record(z.string(), z.unknown()),
        channel: z.record(z.string(), bookingName),
      })
      .strict(),
  }),
  /*
   * Dated rows made from a weekly timetable (`table.timetable`): the app's
   * word as its manifest checked it, every table it names by its id in the
   * snapshot. The manifest package holds the shape; here only its bounds.
   */
  z.object({
    op: z.literal('table.timetable'),
    value: z
      .object({
        slots: z.record(z.string().min(1).max(32), z.string().min(1).max(256)),
        time: z.object({ start: bookingName, end: bookingName, byHand: bookingName }).strict(),
        carries: z.array(z.object({ byHand: bookingName, columns: z.array(z.object({ column: bookingName, from: bookingName }).strict()).min(1).max(8), kept: z.literal(true).optional() }).strict()).max(8).optional(),
        person: z.object({ column: bookingName, from: bookingName, usual: bookingName }).strict().optional(),
        ahead: z.union([z.number().int().min(1).max(52), z.object({ table: bookingTable, column: bookingName }).strict()]),
        state: z.object({ column: bookingName, open: z.string().min(1), cancelled: z.string().min(1) }).strict(),
        held: z.array(bookingName).min(1).max(4),
        place: bookingName.optional(),
        closures: z.object({ table: bookingTable, from: bookingName, to: bookingName, active: bookingName.optional(), place: bookingName.optional() }).strict().optional(),
        refusals: z
          .object({
            table: bookingTable,
            link: bookingName,
            day: bookingName,
            reason: bookingName,
            reasons: z.array(z.object({ resource: bookingName, value: z.string().min(1) }).strict()).max(2),
            other: z.string().min(1),
            detail: bookingName.optional(),
            seen: bookingName.optional(),
          })
          .strict(),
        refresh: z.array(bookingName).min(1).max(4).optional(),
        rules: z.array(z.record(z.string().min(1).max(32), z.unknown())).min(1).max(16).optional(),
      })
      .strict(),
  }),
  /*
   * The table of leave requests (`table.leave`): the app's leave tables, each
   * by its id in the snapshot. Their columns are fixed by the manifest package.
   */
  /*
   * The table of tickets (`table.desk`): the desk's tables, each by its id in
   * the snapshot. Their columns are fixed by the manifest package.
   */
  z.object({
    op: z.literal('table.desk'),
    value: z
      .object({
        version: z.literal(1),
        tables: z.record(z.string().min(1), z.string().min(1)),
        /** The app's own person columns, each by its table's id. */
        workload: z
          .array(z.object({ table: z.string().min(1), column: z.string().min(1).max(128) }).strict())
          .max(40)
          .optional(),
        /** The help centre's tables: its articles and its missed searches, each by its id. */
        help: z.object({ articles: z.string().min(1), misses: z.string().min(1) }).strict().optional(),
      })
      .strict(),
  }),
  /*
   * An app's member table or its periods (`table.membership`): the columns
   * its `memberships` word maps, written by the membership door alone, and
   * of those the payable's status a payment's own writes move.
   */
  z.object({
    op: z.literal('table.membership'),
    value: z
      .object({
        role: z.enum(['members', 'periods', 'pauses', 'requests']),
        columns: z.array(z.string().min(1).max(128)).max(40),
        paymentMoves: z.array(z.string().min(1).max(128)).max(4).optional(),
      })
      .strict(),
  }),
  /*
   * A table of a status page's answers (`table.answers`): the record, which
   * the answer door alone writes, or what is answered, whose move out of its
   * open states into the answered one is that door's alone.
   */
  z.object({
    op: z.literal('table.answers'),
    value: z.union([
      z.object({ part: z.literal('record') }).strict(),
      z.object({ part: z.literal('asked'), state: z.string().min(1).max(128), open: z.array(z.string().min(1).max(64)).min(1).max(4), to: z.string().min(1).max(64) }).strict(),
    ]),
  }),
  /*
   * An app's attempts table (`table.quiz`, plan 92 LA5): the columns its
   * `quiz` word names, made and moved by the quiz door alone, and the states
   * staff may move an attempt to.
   */
  /*
   * A forms add-on's forms or answers table (`table.formsPart`, plan 92
   * LA18): a quiz among its rows, or an answer to one, is reached only
   * through an app's rows that link to it, or by the Super Admin. On the
   * answers table, the forms table's id and the link to it.
   */
  z.object({
    op: z.literal('table.formsPart'),
    value: z.union([
      z.object({ part: z.literal('forms') }).strict(),
      // The answers to health questions, apart from every other: read one at a time, through an app's rows.
      z.object({ part: z.literal('health') }).strict(),
      z.object({ part: z.literal('answers'), forms: z.string().min(1).max(300), link: z.string().min(1).max(128) }).strict(),
    ]),
  }),
  z.object({
    op: z.literal('table.quiz'),
    value: z
      .object({
        columns: z.array(z.string().min(1).max(128)).max(40),
        state: z.string().min(1).max(128),
        staffMoves: z.array(z.string().min(1).max(64)).max(8),
      })
      .strict(),
  }),
  z.object({
    op: z.literal('table.leave'),
    value: z
      .object({
        version: z.literal(1),
        tables: z.record(z.string().min(1), z.string().min(1)),
        sampleAsOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        absenceByTeam: z.object({ table: z.string().min(1), column: z.string().min(1) }).strict().optional(),
      })
      .strict(),
  }),
  z.object({
    op: z.literal('table.booking'),
    value: z.object({
      start: bookingName,
      minutes: bookingName,
      buffer: bookingName.optional(),
      resource: bookingName,
      kind: bookingName,
      countWhere: z.object({ column: bookingName, values: z.array(z.string().min(1)).min(1) }),
      eligible: z.object({
        table: bookingTable,
        resource: bookingName,
        kind: bookingName,
        order: z
          .object({ table: bookingTable, column: bookingName, active: bookingName.optional(), public: bookingName.optional() })
          .optional(),
      }),
      hours: z.object({
        practice: z.object({ table: bookingTable, open: bookingName.optional(), ...bookingHours }),
        own: z.object({ table: bookingTable, resource: bookingName, ...bookingHours, within: z.literal('practice').optional() }).optional(),
      }),
      closures: z
        .object({ table: bookingTable, from: bookingName, to: bookingName, resource: bookingName.optional(), active: bookingName.optional() })
        .optional(),
      busy: z
        .array(
          z.object({
            table: bookingTable,
            resource: bookingName,
            start: bookingName,
            end: bookingName,
            countWhere: z.object({ column: bookingName, values: z.array(z.string().min(1)).min(1) }).optional(),
            engine: z.object({ account: bookingName }).optional(),
          }),
        )
        .min(1)
        .max(4)
        .optional(),
      anyone: z
        .object({
          pick: z.union([z.enum(['order', 'even']), z.object({ column: bookingName })]),
          made: bookingName.optional(),
          flag: bookingName.optional(),
        })
        .optional(),
      sync: z
        .object({
          when: z.object({ column: bookingName, values: z.array(z.string().min(1)).min(1).max(16) }),
          calendarName: z.union([z.string().min(1).max(100), z.object({ table: bookingTable, column: bookingName })]),
          title: z.object({ service: z.string().min(1).max(256), person: z.string().min(1).max(256).optional() }),
          detail: z.object({ default: z.enum(['first-name+initial', 'none']), max: z.enum(['first-name+initial', 'none']) }).optional(),
        })
        .optional(),
      grid: capacityNumber,
      windowDays: capacityNumber.optional(),
      windowFor: z.enum(['everyone', 'guests']).optional(),
      placedFrom: z.array(z.string().min(1)).min(1).max(8).optional(),
      noticeMinutes: capacityNumber.optional(),
      cancel: z
        .object({
          hours: capacityNumber,
          mode: z.enum(['refuse', 'flag']),
          flag: bookingName.optional(),
          when: z.object({ column: bookingName, to: z.string().min(1) }),
        })
        .optional(),
      // The booking as a calendar entry: what its invitation and a person's feed may say (`calendar/`).
      calendar: z
        .object({
          revision: bookingName,
          title: z.array(bookingName).min(1).max(3),
          code: bookingName.optional(),
          person: z.array(bookingName).min(1).max(3).optional(),
          studio: z.object({
            name: z.object({ table: bookingTable, column: bookingName }),
            address: z.object({ table: bookingTable, column: bookingName }).optional(),
            website: z.object({ table: bookingTable, column: bookingName }).optional(),
          }),
          notice: z.record(z.string().min(2).max(35), z.string().min(1).max(200)),
          feed: z
            .object({
              own: bookingName,
              active: bookingName.optional(),
              detail: z.object({ table: bookingTable, column: bookingName }).optional(),
              customer: z.array(bookingName).min(1).max(3).optional(),
            })
            .optional(),
        })
        .optional(),
    }),
  }),
  /*
   * A document's life, kept for every writer: its states and the moves
   * between them, what stays open once it is locked, the child tables tied to
   * its state (each by its id in the snapshot), and when it may never be
   * deleted.
   */
  z.object({
    op: z.literal('table.states'),
    value: z.object({
      column: ruleColumn,
      initial: stateName,
      /** Other states a new row may be made in (an order made already waiting for its payment). */
      starts: z.array(stateName).min(1).max(4).optional(),
      moves: z.record(
        stateName,
        z
          .array(
            z.union([
              stateName,
              z.object({
                to: stateName,
                requires: z
                  .object({
                    children: z.record(ruleTable, z.number().int().min(1).max(1000)).optional(),
                    where: z.array(stateCondition).min(1).max(8).optional(),
                    ...moveConditions,
                    /** A date column of the row the move is not made after: refused once today, where the business is, is later. */
                    notPast: ruleColumn.optional(),
                    /** Refused while a payment for the row is on its way. */
                    noPaymentInFlight: z.literal(true).optional(),
                  })
                  .optional(),
                roles: z.array(z.string().min(1).max(64)).min(1).max(8).optional(),
                /** The move takes back the listed one the other way: made only naming the state it saw. */
                undo: z.literal(true).optional(),
                /** An undo's further columns it empties, open to the lock for that move only. */
                clears: z.array(ruleColumn).min(1).max(8).optional(),
                /** Made only by a ledger's own planned update: no person, no role, no button, no timed rule. */
                planned: z.literal(true).optional(),
              }),
            ]),
          )
          .max(16),
      ),
      lock: z.object({ when: z.array(stateName).min(1).max(16), except: z.array(ruleColumn).max(32).optional() }).optional(),
      children: z
        .record(
          ruleTable,
          z.object({
            via: ruleColumn,
            lock: z.literal(true).optional(),
            parentIn: z.array(stateName).min(1).max(16).optional(),
            /** Apart from `parentIn`: the states a new child is added in, and those a child is changed or deleted in. */
            createIn: z.array(stateName).min(1).max(16).optional(),
            changeIn: z.array(stateName).min(1).max(16).optional(),
            clearOnCreate: z.array(ruleColumn).min(1).max(8).optional(),
            /** A new child moves this row to this state, by this table's own listed move; a row already there is left as it is. */
            moveOnCreate: stateName.optional(),
            release: z.object({ when: z.array(stateName).min(1).max(16), columns: z.array(ruleColumn).min(1).max(8) }).optional(),
            lockLinked: z.record(ruleColumn, z.array(ruleColumn).min(1).max(16)).optional(),
          }),
        )
        .optional(),
      lockedWhenReferencedBy: z
        .array(z.object({ table: ruleTable, via: ruleColumn, in: z.array(stateName).min(1).max(16) }))
        .min(1)
        .max(4)
        .optional(),
      noDelete: z.object({ when: z.union([z.literal('numbered'), z.array(stateName).min(1).max(16)]) }).optional(),
      onlyLater: z
        .array(z.union([ruleColumn, z.object({ column: ruleColumn, in: z.array(stateName).min(1).max(16) }).strict()]))
        .min(1)
        .max(8)
        .optional(),
      /** The buttons a record page offers on a row. */
      actions: z.array(storedStateAction()).min(1).max(12).optional(),
      ...statesTiming,
    }),
  }),
  /*
   * What a row of the table hands to an add-on's ledger, and when. Kept as
   * the manifest spells it; a sibling table a posting names (`refuses`) is its
   * id in the snapshot. Every key is listed: a key left out here would be
   * dropped from the stored rule without a word.
   */
  z.object({
    op: z.literal('table.postings'),
    value: z.object({ postings: z.array(storedPosting).min(1).max(6) }).strict(),
  }),
  /* Where an add-on's offers and codes lower the price of this table's rows: one rule a table. */
  z.object({ op: z.literal('table.adjust'), value: storedAdjust }),
  /* Whether an order line's design may be ordered, asked of an add-on inside the save: one rule a table. */
  z.object({ op: z.literal('table.check'), value: storedCheck }),
  /* The owner's switch on a posting (or on the price rule), apart from the rule so an app update never switches it back on. */
  z.object({
    op: z.literal('table.switchedOff'),
    value: z.object({ postings: z.array(ledgerId).max(6), adjust: z.literal(true).optional() }).strict(),
  }),
  /* A formula column over one of its row's totals whose change is told after the save. */
  z.object({ op: z.literal('column.announce'), value: z.object({ announce: z.literal(true) }).strict() }),
  /* A column of an add-on's own that only its ledger's code writes. */
  z.object({ op: z.literal('column.ledgerOnly'), value: z.object({ ledgerOnly: z.literal(true) }).strict() }),
  /* A text column holding a table's stored name, rewritten when the table is renamed. */
  z.object({ op: z.literal('column.tableRef'), value: z.object({ tableRef: z.literal(true) }).strict() }),
  /* A link into a table of an add-on, by the add-on's key and the table's short name: no foreign key, found when the rule is read. */
  z.object({ op: z.literal('column.addOnLink'), value: addOnTable }),
  /* The last four characters of the code in `of`, written by Adminium. */
  z.object({ op: z.literal('column.codeLast4'), value: z.object({ of: ruleColumn }).strict() }),
  /* Whether the staff member the `user` column names has a second factor, yes or no: written by Adminium. */
  z.object({ op: z.literal('column.secondFactor'), value: z.object({ user: ruleColumn }).strict() }),
  /* Text that may hold no link and no address: a name (`true`), or how many digits and characters a note may hold. */
  z.object({
    op: z.literal('column.plainText'),
    value: z.object({ plainText: z.union([z.literal(true), z.object({ digits: z.number().int().min(0).max(20).optional(), max: z.number().int().min(1).max(1000).optional() }).strict()]) }).strict(),
  }),
  /* A keyed hash of the address in `of`, written by Adminium. */
  z.object({ op: z.literal('column.customerKey'), value: z.object({ of: ruleColumn }).strict() }),
  /* A text column that holds a staff member's id: the only kind a table's `belongs` reads a person from. */
  z.object({ op: z.literal('column.staff'), value: z.object({ staff: z.literal(true) }).strict() }),
  /* A text column in which people are mentioned; `about` is the link to the record a mention there is about (a comment's deal). */
  z.object({ op: z.literal('column.mentions'), value: z.object({ mentions: z.union([z.literal(true), z.object({ about: ruleColumn }).strict()]) }).strict() }),
  /* A json column that holds a position on the map (`{ lat, lng, by }`), and one that holds an area (a GeoJSON polygon). */
  z.object({ op: z.literal('column.place'), value: z.object({ place: z.literal(true) }).strict() }),
  z.object({ op: z.literal('column.area'), value: z.object({ area: z.literal(true) }).strict() }),
  /*
   * A foreign key that may name only a row meeting these conditions, read on
   * the row it names (a price-list line still offered). Each condition says
   * one test, as a move's `linked` does.
   */
  z.object({
    op: z.literal('column.linkable'),
    value: z
      .object({
        where: z
          .array(stateCondition.strict().refine((c) => [c.eq, c.in, c.isNull, c.gt, c.gte, c.lt, c.lte].filter((part) => part !== undefined).length === 1, { message: 'a condition says one of eq, in, isNull, gt, gte, lt or lte' }))
          .min(1)
          .max(8)
          .optional(),
        /** A column of the named row that holds what this row holds in `as`: a column of its own, or `<link>.<column>` of the row a link of it names. */
        same: z
          .array(z.object({ column: z.string().min(1).max(128), as: z.string().regex(/^[^.]{1,128}(\.[^.]{1,128})?$/) }).strict())
          .min(1)
          .max(4)
          .optional(),
      })
      .strict()
      .refine((value) => value.where !== undefined || value.same !== undefined, { message: 'a link says which rows it may name: where, same, or both' }),
  }),
  /*
   * A column that holds files a signed-in person uploaded for it: the kinds
   * it takes (the server's names for what a file's bytes are), the size of
   * each, and, for a json column, how many it holds. A kind's name may carry
   * digits (`mp4`, `mp3`, and `3mf`, which starts with one), never digits
   * alone; which names
   * mean something is the manifest's FILE_COLUMN_KINDS, checked where an app
   * or Studio writes the rule.
   */
  z.object({
    op: z.literal('column.file'),
    value: z
      .object({
        accept: z.array(z.string().regex(/^(?=[a-z0-9]*[a-z])[a-z0-9]{2,10}$/)).min(1).max(32),
        /* Up to 2 GiB for films and recordings (the manifest's FILE_COLUMN_MEDIA_MAX_BYTES), 100 MiB for any other: see below. */
        maxBytes: z.number().int().min(1024).max(2_147_483_648),
        maxCount: z.number().int().min(1).max(20).optional(),
        /* What a guest may upload into the column through a public entry: kinds by the upload words (`jpg`, `tiff`…), no fewer than the manifest has. */
        upload: z
          .object({
            kinds: z.array(z.string().regex(/^[a-z][a-z0-9]{1,9}$/)).min(1).max(16),
            maxBytes: z.number().int().min(1024).max(104_857_600),
            maxCount: z.number().int().min(1).max(20).optional(),
          })
          .strict()
          .optional(),
      })
      .strict()
      /* A picture or a document is read whole, so a column that takes one stays at 100 MiB. A project's file is judged by this alone. */
      .refine((rule) => rule.maxBytes <= 104_857_600 || rule.accept.every((kind) => FILMS_AND_RECORDINGS.has(kind)), {
        path: ['maxBytes'],
        message: 'only a column of films and recordings takes files of more than 104857600 bytes',
      }),
  }),
  /*
   * When, and by whom, a column may change: to some values only from others,
   * only while another column of the row holds a value (or is empty, or not),
   * only by the person a staff column (or `<link>.<staff column>`) names,
   * never by the people others name. Every guard that holds a change is met.
   */
  z.object({
    op: z.literal('column.changes'),
    value: z
      .object({
        guards: z
          .array(
            z
              .object({
                to: z.array(z.union([z.string().max(256), z.number(), z.boolean()])).min(1).max(32).optional(),
                from: z.array(z.union([z.string().max(256), z.number(), z.boolean()])).min(1).max(32).optional(),
                while: z
                  .union([
                    z.object({ column: ruleColumn, in: z.array(z.union([z.string().max(256), z.number(), z.boolean()])).min(1).max(32) }).strict(),
                    z.object({ column: ruleColumn, isNull: z.boolean() }).strict(),
                  ])
                  .optional(),
                by: z.string().regex(/^[^.]{1,128}(\.[^.]{1,128})?$/).optional(),
                notBy: z.array(z.string().regex(/^[^.]{1,128}(\.[^.]{1,128})?$/)).min(1).max(4).optional(),
                /** On a link to a row of the same table: no change makes a row its own ancestor. */
                notLoop: z.literal(true).optional(),
              })
              .strict()
              .refine((guard) => guard.from !== undefined || guard.while !== undefined || guard.by !== undefined || guard.notBy !== undefined || guard.notLoop === true, { message: 'a guard says what a change waits for: from, while, by or notBy' }),
          )
          .min(1)
          .max(8),
      })
      .strict(),
  }),
  /* How a person belongs to a row of the table, each way with its table names as the real tables' ids. */
  z.object({ op: z.literal('table.belongs'), value: z.object({ ways: z.array(storedBelongsWay).min(1).max(6) }).strict() }),
  /* Rows read by the people they belong to, and by nobody and nothing else. */
  z.object({ op: z.literal('table.private'), value: z.object({ private: z.literal(true) }).strict() }),
  /* Only a role that names the table reaches it: no wildcard grant does. */
  z.object({ op: z.literal('table.access'), value: z.object({ access: z.literal('named') }).strict() }),
  /* When, how and by whom a row was changed is read only by a role holding `history` on the table by name. */
  z.object({ op: z.literal('table.history'), value: z.object({ history: z.literal('named') }).strict() }),
  /* Every open of a row is logged first; `subject` is the column naming whose record it is. */
  z.object({ op: z.literal('table.readLog'), value: z.object({ subject: z.string().min(1).max(128) }).strict() }),
  /*
   * What the law protects most: the logged door is the only way to a row, and
   * nobody writes one by hand. `proof`: one file for one row of `table`,
   * which the row's `for` links to, given by the person that row names in the
   * first of `person` that is filled, while `open` holds and for `days`.
   */
  z.object({
    op: z.literal('table.special'),
    value: z
      .object({
        subject: z.string().min(1).max(128),
        proof: z
          .object({
            table: z.string().min(1).max(300),
            file: z.string().min(1).max(128),
            for: z.string().min(1).max(128),
            person: z.array(z.string().min(1).max(128)).min(1).max(3),
            open: z.object({ column: z.string().min(1).max(128), in: z.array(z.string().min(1).max(64)).min(1).max(8) }).strict(),
            from: z.string().min(1).max(128),
            days: z.number().int().min(1).max(90),
          })
          .strict()
          .optional(),
      })
      .strict(),
  }),
  /* A row made with `column` filled gets one `children` row per `tasks` row of that template, with the `copy` columns: tables by their ids. Several lists are `{lists}`; one stays the object it always was. */
  z.object({
    op: z.literal('table.fromTemplate'),
    value: z.union([storedTemplateList, z.object({ lists: z.array(storedTemplateList).min(2).max(4) }).strict()]),
  }),
  /* Each morning the holders of a read-logged table are told how many rows' `column` falls within `days`, and the first date. */
  z.object({ op: z.literal('table.expiryNotice'), value: z.object({ column: z.string().min(1).max(128), days: z.number().int().min(1).max(366) }).strict() }),
  /* What a removal of a row takes (a reason, asked or required) and keeps (the removed row's history, read through a row it linked to). */
  z.object({
    op: z.literal('table.removal'),
    value: z
      .object({ reason: z.union([z.literal(true), z.literal('required')]).optional(), history: z.literal(true).optional() })
      .strict()
      .refine((value) => value.reason !== undefined || value.history !== undefined, { message: 'a removal rule says reason, history, or both' }),
  }),
  /* A column whose earlier values only the audit log keeps: record history, a rule's was, a removed row's history and live frames leave them out. */
  z.object({ op: z.literal('column.history'), value: z.object({ history: z.literal('audit') }).strict() }),
  z.object({
    op: z.literal('relation.add'),
    value: z.object({
      fromColumn: z.string(),
      toTable: z.string(),
      toColumn: z.string(),
      cardinality: z.enum(['many-to-one', 'one-to-one', 'one-to-many', 'many-to-many']),
    }),
  }),
  z.object({
    op: z.literal('relation.remove'),
    value: z.object({ fromColumn: z.string(), toTable: z.string() }),
  }),
  z.object({
    op: z.literal('relation.label'),
    value: z.object({ fromColumn: z.string(), label: z.string() }),
  }),
]);
export type OverridePatch = z.infer<typeof overridePatchSchema>;
export type OverrideOp = OverridePatch['op'];

/**
 * Provenance of an override row. The order is user > llm > heuristic, but
 * only the first two were ever representable — so the introspector's
 * auto-proposed PII masks were stored as `user`, and the LLM apply's
 * user-lock ("a user edit is never superseded") then made every machine guess
 * permanently uncorrectable. `auto` is that third tier: a proposal the engine
 * made, which an LLM apply may supersede and a user edit still outranks.
 *
 * Stored in a `varchar(6)` column (0003), which is why this is `auto` and not
 * the spec's longer word.
 */
/**
 * Who wrote a rule. `app`: an installed app's manifest, recorded
 * with a value hash so the app's update and uninstall touch only rules nobody
 * has changed. Fits the `varchar(6)` column.
 */
export const overrideOriginSchema = z.enum(['user', 'llm', 'auto', 'app']);
export const overrideStatusSchema = z.enum(['active', 'disabled']);

// --- pages -----------------------------------------------------------

export const pageOriginSchema = z.enum(['generated', 'user', 'manifest', 'system', 'llm']);
export const navGroupSchema = z.enum(['workspace', 'library', 'planning', 'people', 'account']);

/**
 * Opaque: envelope validation is owned by `@adminium/engine/config` and runs
 * at the server route layer before the repo is called.
 */
export const pageConfigSchema = z.record(z.string(), z.unknown());

/** Saved-view payload. */
export const viewConfigSchema = z.object({
  filters: z.array(z.unknown()).optional(),
  sort: z.unknown().optional(),
  visibleColumns: z.array(z.string()).optional(),
  grouping: z.unknown().nullish(),
  widgetState: z.record(z.string(), z.unknown()).optional(),
});

// --- notifications ----------------------------------------------------

export const notificationChannelsSchema = z.object({
  inApp: z.boolean(),
  email: z.boolean(),
  push: z.boolean(),
  /** "Always tell me": this kind of notice reaches the person at once, also in their quiet hours. */
  always: z.boolean().optional(),
});
export type NotificationChannels = z.infer<typeof notificationChannelsSchema>;

const quietTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'a time such as 19:00');
/**
 * A person's quiet hours: for each weekday (0 = Sunday) a window that starts
 * that day at `from` and ends at `to` — the same day, or the next when `to`
 * is not after `from` (19:00 to 08:00). A weekday left out has none.
 */
export const notificationQuietSchema = z.partialRecord(z.enum(['0', '1', '2', '3', '4', '5', '6']), z.object({ from: quietTime, to: quietTime }).strict());
export type NotificationQuiet = z.infer<typeof notificationQuietSchema>;

// --- llm runs -----------------------------------------

export const llmRunModeSchema = z.enum(['provider', 'byo']);

/**
 * `validation_status` — the outcome of the LAST response validation, kept from
 * 0006 as a secondary signal (drives the "some suggestions dropped" hint in the
 * run-history UI). Orthogonal to the run-lifecycle `status` machine below, which
 * 0007 adds as the authoritative state.
 */
export const llmValidationStatusSchema = z.enum(['pending', 'valid', 'partial', 'invalid']);

/**
 * `status` — the authoritative run-lifecycle machine. Transitions (enforced
 * by the server run-service, not the repo): draft → running |
 * awaiting_response running | awaiting_response → validated | failed |
 * discarded validated → applied | partially_applied | discarded applied |
 * partially_applied | failed | discarded → (terminal, immutable)
 */
export const llmRunStatusSchema = z.enum([
  'draft',
  'running',
  'awaiting_response',
  'validated',
  'applied',
  'partially_applied',
  'failed',
  'discarded',
]);
export type LlmRunStatus = z.infer<typeof llmRunStatusSchema>;

/** Builder inputs echoed onto the run — opaque here, validated upstream by
 * `buildPrompt`. */
export const llmRunSectionsSchema = z.array(z.string());
export const llmRunLocalesSchema = z.array(z.string()).min(1);
export const llmRunSamplingSchema = z
  .object({ maxValuesPerColumn: z.number().int().positive() })
  .nullable();

/** `review` — accepted/rejected suggestion-id lists persisted across re-review.
 * */
export const llmRunReviewSchema = z.object({
  accepted: z.array(z.string()),
  rejected: z.array(z.string()),
});
export type LlmRunReview = z.infer<typeof llmRunReviewSchema>;

// --- automations ---------------

/**
 * A rule's stored shape is deliberately PERMISSIVE about completeness and
 * strict about structure.
 *
 * The step picker inserts a node before anyone has said which template it
 * sends or which table it writes, and that half-built rule has to survive a
 * save — the whole point of explicit save is that a person can put a
 * flow down and come back to it. So every setting an action needs is
 * nullable here, and "is this rule complete enough to switch on?" is a
 * SEPARATE predicate (`automationValidation.ts` on the server,
 * `model/validate.ts` in the dashboard) that the enable path runs and the
 * save path does not.
 *
 * What IS enforced here is shape that no later check could recover from:
 * one trigger, first; no branch inside a branch; unique node ids; the node
 * ceiling; a wait inside its bounds; an operator whose operand shape matches.
 */

/** Units a wait, a relative-time operand and the comp's DELAY node all share. */
export const automationDurationUnitSchema = z.enum(['minutes', 'hours', 'days']);
export type AutomationDurationUnit = z.infer<typeof automationDurationUnitSchema>;

const UNIT_MS: Record<AutomationDurationUnit, number> = {
  minutes: 60_000,
  hours: 3_600_000,
  days: 86_400_000,
};

/** Milliseconds for `{ amount, unit }` — one arithmetic, shared by waits and relative ops. */
export function automationDurationMs(amount: number, unit: AutomationDurationUnit): number {
  return amount * UNIT_MS[unit];
}

/** A wait may not exceed 30 days — longer than an operator can see in the Jobs
 * list. */
export const AUTOMATION_MAX_WAIT_MS = 30 * UNIT_MS.days;

/** Nodes per rule, branch children included. */
export const AUTOMATION_MAX_NODES = 40;

/**
 * The comp's five operators (Automation Rules 128-134), plus emptiness and
 * the four relative-time ops a schedule scan needs. Relative ops exist only
 * on date/time columns; the server refuses one on any other column, because
 * only a date column has bounds to compute.
 */
export const automationConditionOpSchema = z.enum([
  'is',
  'is_not',
  'contains',
  'gt',
  'lt',
  'is_empty',
  'not_empty',
  'within_next',
  'within_last',
  'more_than_ago',
  'more_than_ahead',
]);
export type AutomationConditionOp = z.infer<typeof automationConditionOpSchema>;

const RELATIVE_OPS = ['within_next', 'within_last', 'more_than_ago', 'more_than_ahead'] as const;
const NO_OPERAND_OPS = ['is_empty', 'not_empty'] as const;
/** A count is a number: `contains` and the relative ops are meaningless on one.
 * */
const COUNT_OPS = ['is', 'is_not', 'gt', 'lt'] as const;

export function isRelativeAutomationOp(op: AutomationConditionOp): boolean {
  return (RELATIVE_OPS as readonly string[]).includes(op);
}

/**
 * `{ amount: 2, unit: 'hours' }` — the operand of a relative-time op. 3650 days caps it at a decade.
 * `setting`: the amount is read from a whole-number column of a settings row (its table's first
 * row) when the conditions are read; `amount` is used while that holds no amount from 1 to 3650.
 */
export const automationRelativeOperandSchema = z.object({
  amount: z.number().int().min(1).max(3650),
  unit: automationDurationUnitSchema,
  setting: z.object({ table: z.string().max(200), column: z.string().max(128) }).optional(),
});
export type AutomationRelativeOperand = z.infer<typeof automationRelativeOperandSchema>;

const automationOperandSchema = z.union([
  z.string().max(2000),
  z.number(),
  automationRelativeOperandSchema,
]);

/** A count's own condition reads no setting: its amount is written. (One level shallower too, so its type is declared whole.) */
const automationCountOperandSchema = z.union([
  z.string().max(2000),
  z.number(),
  z.object({ amount: z.number().int().min(1).max(3650), unit: automationDurationUnitSchema }),
]);

/** A column of the record being processed. Empty = the person has not chosen one yet. */
const automationFieldLeftSchema = z.object({ field: z.string().max(128) });

/**
 * FILL F5 — "related records": count the rows of `<table>` whose
 * `<matchColumn>` equals this record's `<equalsField>`, optionally narrowed
 * by one more leaf. This is the owner's "has this customer missed an
 * appointment before?" and "did they claim the offer?", and it is the only
 * shape of related-record question v1 answers — which is why `where` is ONE
 * leaf and not a list: a second one has never been needed by an example, and
 * an unbounded nest here would need its own editor.
 */
const automationCountLeafSchema = z.object({
  left: automationFieldLeftSchema,
  op: automationConditionOpSchema,
  right: automationCountOperandSchema.optional(),
});

const automationCountLeftSchema = z.object({
  count: z.object({
    table: z.string().max(200),
    /** The column on the counted table. */
    matchColumn: z.string().max(128),
    /** The column on THIS record it must equal. */
    equalsField: z.string().max(128),
    where: automationCountLeafSchema.optional(),
  }),
});

/**
 * An add-on's words about the row a link of the record names (`words`:
 * `<add-on key>:<words id>`; `of`: the link column), compared with `is` or
 * `is_not` and `in`, `low` or `out`. An app's shipped rule asks them in a
 * condition or branch step; the runner answers false when the add-on cannot
 * (see `automations/words-condition.ts`).
 */
const automationWordsLeftSchema = z.object({
  words: z.string().regex(/^[a-z][a-z0-9-]{1,79}:[a-z][a-z0-9-]{0,39}$/),
  of: z.string().max(128),
});
export const AUTOMATION_WORDS_STATES = ['in', 'low', 'out'] as const;

function refineOperandShape(
  condition: { left: unknown; op: AutomationConditionOp; right?: unknown },
  ctx: z.RefinementCtx,
): void {
  const { op, right } = condition;
  if ((NO_OPERAND_OPS as readonly string[]).includes(op)) {
    if (right !== undefined) {
      ctx.addIssue({ code: 'custom', path: ['right'], message: `${op} takes no value` });
    }
    return;
  }
  // `undefined` is "not filled in yet", which a draft is allowed to be.
  if (right === undefined) return;
  const relative = isRelativeAutomationOp(op);
  const isOperandObject = typeof right === 'object' && right !== null;
  if (relative && !isOperandObject) {
    ctx.addIssue({ code: 'custom', path: ['right'], message: `${op} needs an amount and a unit` });
  }
  if (!relative && isOperandObject) {
    ctx.addIssue({ code: 'custom', path: ['right'], message: `${op} needs a plain value` });
  }
}

export const automationConditionSchema = z
  .object({
    left: z.union([automationFieldLeftSchema, automationCountLeftSchema, automationWordsLeftSchema]),
    op: automationConditionOpSchema,
    right: automationOperandSchema.optional(),
  })
  .superRefine((condition, ctx) => {
    refineOperandShape(condition, ctx);
    if ('words' in condition.left) {
      if (condition.op !== 'is' && condition.op !== 'is_not') ctx.addIssue({ code: 'custom', path: ['op'], message: `an add-on's words are compared with is or is_not, not ${condition.op}` });
      if (condition.right !== undefined && !(AUTOMATION_WORDS_STATES as readonly unknown[]).includes(condition.right)) ctx.addIssue({ code: 'custom', path: ['right'], message: `an add-on's words are ${AUTOMATION_WORDS_STATES.join(', ')}` });
    }
    if ('count' in condition.left) {
      if (!(COUNT_OPS as readonly string[]).includes(condition.op)) {
        ctx.addIssue({ code: 'custom', path: ['op'], message: `${condition.op} cannot compare a count` });
      }
      const nested = condition.left.count.where;
      if (nested) refineOperandShape(nested, ctx);
    }
  });
export type AutomationCondition = z.infer<typeof automationConditionSchema>;

// --- the trigger ------------------------------------------------------------

export const automationRecordEventSchema = z.enum(['created', 'updated', 'deleted']);
export type AutomationRecordEvent = z.infer<typeof automationRecordEventSchema>;

/** The interval kinds the trigger inspector offers, as strings so the select round-trips. */
export const automationIntervalSchema = z.enum(['5', '10', '15', '30', '60']);

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export const automationScheduleSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('interval'), everyMinutes: automationIntervalSchema }),
  z.object({
    kind: z.enum(['daily', 'weekly', 'monthly']),
    time: z.string().regex(HHMM),
    /** 0 = Sunday; weekly only. */
    dayOfWeek: z.number().int().min(0).max(6).nullish(),
    /** 1-28 only — no rule may silently skip February (the reports precedent). */
    dayOfMonth: z.number().int().min(1).max(28).nullish(),
    timezone: z.string().max(64),
  }),
]);
export type AutomationSchedule = z.infer<typeof automationScheduleSchema>;

/**
 * FILL F1 — the comp draws domain triggers ("A user signs up", "Payment
 * fails") that no product primitive can produce. What Adminium actually
 * observes is a record write and a clock, so those are the two kinds; the
 * sign-up example becomes "a record is created in users", and `watch`
 * is what makes that true for rows the customer's own app wrote.
 */
/** How often a figure is checked: a schedule, never more often than every 15 minutes. */
export const automationFigureScheduleSchema = automationScheduleSchema.refine((schedule) => schedule.kind !== 'interval' || Number(schedule.everyMinutes) >= 15, {
  message: 'a figure is checked at most every 15 minutes',
  path: ['everyMinutes'],
});

/**
 * Plan 89 R1 — "a figure crosses a line": a card's figure (its query
 * descriptor, checked by the server: one number of one table) read on a
 * schedule as the person who saved the rule reads it, and the rule run when
 * it goes above (or below) `line`. Once per crossing: it runs again only after
 * the figure has been back on the other side. Never in an app's manifest (its
 * own trigger list has no such kind).
 */
export const automationFigureTriggerSchema = z.object({
  kind: z.literal('figure'),
  connectionId: z.string().min(1),
  /** The figure: a `single-metric` (or `metric+delta`) query descriptor, as a card binds it. */
  descriptor: z.record(z.string(), z.unknown()),
  /**
   * `above` / `below`: the figure comes over or under `line`. `change`: the figure moved by `line` percent or more
   * against the period before (up or down), its descriptor a `metric+delta`.
   */
  crosses: z.enum(['above', 'below', 'change']),
  line: z.number().finite(),
  schedule: automationFigureScheduleSchema,
  /** The board and card it was set on, for the way back; absent when set elsewhere. */
  pageId: z.string().max(64).optional(),
  widgetId: z.string().max(128).optional(),
});

export const automationTriggerSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('record'),
    event: automationRecordEventSchema,
    connectionId: z.string(),
    table: z.string().max(200),
    /** D4 — also poll for rows written outside Adminium. Ignored for `deleted` (no tombstones). */
    watch: z.boolean().default(true),
    /** `updated` only: fire only when THIS column's value changed. */
    changedColumn: z.string().max(128).nullish(),
    when: z.array(automationConditionSchema).max(8).optional(),
  }),
  z.object({
    kind: z.literal('schedule'),
    /** NULL only for a bare tick with no `forEach` — nothing to read. */
    connectionId: z.string().nullable(),
    schedule: automationScheduleSchema,
    forEach: z
      .object({
        table: z.string().max(200),
        where: z.array(automationConditionSchema).max(8),
        /**
         * `true`: a record that matched before is not run again (the dedupe key
         * drops the tick stamp). `'per-spell'`: it is run once for each spell it
         * matches — stopping and matching again later starts a new one.
         */
        once: z.union([z.boolean(), z.literal('per-spell')]),
      })
      .optional(),
  }),
  automationFigureTriggerSchema,
]);
export type AutomationTrigger = z.infer<typeof automationTriggerSchema>;
export type AutomationFigureTrigger = z.infer<typeof automationFigureTriggerSchema>;

// --- actions -----------------------------------

/**
 * A value written to a column: a literal (which may carry `{{record.x}}`
 * tokens — D16) or `{ now: true }`, which is NOT a JS timestamp. Three
 * dialects have three different right answers for "now", and picking one in
 * JavaScript is how a value that works on SQLite writes garbage on MySQL
 * (the `$generate` lesson); the runner resolves this marker through the same
 * coercion the generated defaults use.
 */
const automationSettingRefSchema = z.object({ table: z.string().max(200), column: z.string().max(128) }).strict();

export const automationWriteValueSchema = z.union([
  z.string().max(4000),
  z.object({ now: z.literal(true) }),
  /**
   * What a column of the app's settings row (its row with the lowest key)
   * holds when the step runs, read as the rule reads the connection. A staff
   * column filled so is left empty unless it names somebody who signs in.
   */
  z
    .object({
      setting: automationSettingRefSchema,
      /** Who a staff column is given when the setting names nobody who signs in: a staff column of the record, or one link further. */
      else: z.object({ staff: z.string().max(260) }).strict().optional(),
    })
    .strict(),
  /**
   * A day so many days after a date column of the record (`column`) or after
   * the run (`now`), on the business's calendar: `days`, or the whole number
   * a setting holds when it holds one from 1 to 3650. `at`: the wall time on
   * that day, for a column that holds a moment (else the time it counts from).
   */
  z
    .object({
      daysAfter: z
        .object({
          column: z.string().max(128).optional(),
          now: z.literal(true).optional(),
          days: z.number().int().min(0).max(3650),
          setting: automationSettingRefSchema.optional(),
          at: z.string().regex(HHMM).optional(),
        })
        .strict()
        .refine((after) => (after.column === undefined) !== (after.now === undefined), { message: 'days after a column of the record or after now, one of the two' }),
    })
    .strict(),
]);
export type AutomationWriteValue = z.infer<typeof automationWriteValueSchema>;

const automationValuesSchema = z.record(z.string().max(128), automationWriteValueSchema);

const automationEmailRecipientSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('field'), column: z.string().max(128) }),
  z.object({ kind: z.literal('fixed'), addresses: z.array(z.string().max(320)).max(20) }),
  /** The person a staff column of the record names (`owner_id`, or `<link>.<staff column>`): Adminium looks their address up. */
  z.object({ kind: z.literal('staff'), column: z.string().max(260) }),
  /**
   * The people a table that lists people against the record names for it
   * (a `belongs` way of the record's table `through` that table, by its id):
   * one mail each, to those of them who can open the record when it goes.
   */
  z.object({ kind: z.literal('listed'), table: z.string().max(200) }),
]);

/** One section of a summary: the rows of a table whose `owner` is the person written to, or one of the people they lead. */
export const automationDigestSectionSchema = z.object({
  key: z.string().regex(/^[a-z][a-z0-9-]{0,39}$/),
  table: z.string().max(200),
  /** A staff column of that table; none for a section of every row its reader reaches (`reach: 'readable'`). */
  owner: z.string().max(128).optional(),
  where: z.array(automationConditionSchema).max(8).default([]),
  orderBy: z.object({ column: z.string().max(128), dir: z.enum(['asc', 'desc']).default('asc') }).nullable().default(null),
  limit: z.number().int().min(1).max(50).default(20),
  /**
   * Whose rows: the person's own (the default), or `team`: theirs and those
   * of the people they lead when the summary is sent. There is no "all": a
   * summary never reads further than the person and the people they lead,
   * and never further than their own roles reach either. `readable`: every
   * row the person's roles reach, whoever's it is, with no owner column (an
   * office's count of the whole school); still only as far as they reach.
   */
  reach: z.enum(['own', 'team', 'readable']).optional(),
  /** Columns added up over EVERY row of the section, not over the rows it lists: `{{sum.<section>.<column>}}`. */
  sum: z.array(z.string().max(128)).max(4).optional(),
  /** One line a person instead of one a row: their name, how many rows, each sum. */
  by: z.literal('owner').optional(),
  /**
   * What one of the sums is measured against: the `column` of the rows of
   * `table` whose `owner` staff column names the same people, read as the
   * recipient reads that table. `year`: a whole-number column that holds the
   * calendar year, of which only this year's rows count.
   */
  target: z
    .object({
      table: z.string().max(200),
      owner: z.string().max(128),
      column: z.string().max(128),
      year: z.string().max(128).optional(),
      /** Which of the section's sums is divided by it. */
      of: z.string().max(128),
    })
    .optional(),
  /**
   * Only the rows whose date or time `column` falls in the current calendar
   * year (`this: 'year'`), or in the last `lastDays` days (today and the days
   * before it), on the business's calendar: the connection's time zone, from
   * its midnight. Counted from when the rule ran, like the conditions.
   * `orEmpty`: a row whose column is empty counts too.
   */
  within: z
    .union([
      z.object({ column: z.string().max(128), this: z.literal('year'), orEmpty: z.literal(true).optional() }).strict(),
      z.object({ column: z.string().max(128), lastDays: z.number().int().min(1).max(366), orEmpty: z.literal(true).optional() }).strict(),
    ])
    .optional(),
});
export type AutomationDigestSection = z.infer<typeof automationDigestSectionSchema>;

export const automationActionSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('email'),
    /** A LIVE template's key; the runner refuses an archived one rather than
     * falling back. */
    templateKey: z.string().max(120).nullable().default(null),
    to: automationEmailRecipientSchema.nullable().default(null),
    /**
     * Where a reply goes: the person a staff column of the record names
     * (`owner_id`, or `<link>.<staff column>`), by the address they sign in
     * with, looked up when the mail goes. Nobody there, or somebody who
     * cannot sign in: no Reply-To. Never an address somebody typed.
     */
    replyTo: z.object({ staff: z.string().max(260) }).strict().optional(),
    /**
     * Marketing or service mail, said only of a mail to the record's own
     * address (`to.kind` `field`): the do-not-email list stops marketing mail
     * and never service mail. A mail to staff (`staff`, `listed`) or to
     * addresses the rule's maker typed (`fixed`) has no class and is never
     * stopped. A step that says none is service, as it was before.
     */
    class: z.enum(['marketing', 'service']).optional(),
    /**
     * Why a marketing mail writes to them ("Why you're writing"): the purpose
     * whose answer in the consent log lets it go (`CONSENT_PURPOSES`, held
     * equal by `automation-email-purpose.test.ts`). Said only of a marketing mail; one
     * that says none writes about the newsletter, as before it could say.
     */
    purpose: z.enum(['newsletter', 'surveys']).optional(),
    /**
     * What fills a placeholder of the template that the record does not:
     * the placeholder's name → a text, which may carry `{{record.x}}` tokens
     * like every other field of a rule. A name the record already fills is
     * overridden by its entry here.
     */
    vars: z
      .record(z.string().regex(/^[A-Za-z0-9_.-]{1,120}$/), z.string().max(2000))
      .refine((value) => Object.keys(value).length <= 60, 'At most 60 placeholders')
      .default({}),
  })
    .refine((action) => action.class === undefined || action.to?.kind === 'field', { message: 'a class is said of a mail to the record\'s own address (to.kind "field")', path: ['class'] })
    .refine((action) => action.purpose === undefined || action.class === 'marketing', { message: 'a purpose is said of a marketing mail only', path: ['purpose'] }),
  z.object({
    kind: z.literal('notification'),
    to: z
      .union([
        z.object({ roles: z.array(z.string()).max(20) }),
        z.object({ users: z.array(z.string()).max(50) }),
        /**
         * The person a staff column of the record names (`owner_id`, or `<link>.<staff column>`).
         * `lead`: instead, whoever leads a team that person is in (never the person), of those
         * who can open the record. `else`: the roles told when that names nobody; a lead has one.
         */
        z.object({ column: z.string().max(260), lead: z.literal(true).optional(), else: z.object({ roles: z.array(z.string()).min(1).max(20) }).optional() }),
        /**
         * The people a table that lists people against the record names for it (a `belongs` way
         * of the record's table `through` that table, by its id), of those only who can open the
         * record when the step runs.
         */
        z.object({ listed: z.string().max(200) }),
      ])
      .nullable()
      .default(null),
    title: z.string().max(200).default(''),
    body: z.string().max(2000).nullable().default(null),
    /**
     * The notice in other languages, by BCP 47 tag (`de-DE`), as an app's
     * manifest ships it: each person is told in their own language when it is
     * here (or another of the same language), and in `title` and `body`
     * otherwise. Picked when the notice is written, one row per reader.
     */
    locales: z
      .record(z.string().regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/), z.object({ title: z.string().min(1).max(200), body: z.string().max(2000).nullable().default(null) }))
      .refine((value) => Object.keys(value).length <= 40, 'At most 40 languages')
      .optional(),
    /** Told at once, also in the person's quiet hours. */
    urgent: z.boolean().optional(),
    /**
     * How each person is told: in Adminium and/or by email. Absent: as each person's own notification settings say.
     * A person's own figure alert says it (their notice, their email, or both).
     */
    by: z.object({ notice: z.boolean(), email: z.boolean() }).optional(),
  }),
  z.object({
    kind: z.literal('record.create'),
    table: z.string().max(200).nullable().default(null),
    values: automationValuesSchema.default({}),
    /** What later steps call the row this one makes: `{{steps.<name>.<column>}}`. */
    name: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/).optional(),
  }),
  z.object({
    /** A summary for each person who holds one of the roles: one email each, of the rows that are theirs. */
    kind: z.literal('digest'),
    templateKey: z.string().max(120).nullable().default(null),
    to: z.object({ roles: z.array(z.string()).max(20) }).nullable().default(null),
    sections: z.array(automationDigestSectionSchema).max(6).default([]),
    /** Sent also to a person none of whose sections lists a row. */
    sendEmpty: z.boolean().default(false),
  }),
  z.object({
    /** Writes back to THIS record; a related row is a residual. */
    kind: z.literal('record.update'),
    values: automationValuesSchema.default({}),
  }),
  z.object({
    /*
     * DRAW A DOCUMENT (as ruled by D55).
     *
     * A separate `adminium_record_triggers` table was designed with its own
     * matcher. It was not built: plan 42 had already shipped the indexed
     * lookup, the `when` condition, the 60 s undo window, the per-row dedupe
     * key and the delay-by-origin rule that specified, and O4's only
     * objection to reusing them — that `automations.manage` was still
     * reserved — went away when 42 un-reserved it. So a document profile's
     * trigger IS a rule, and this is the step it runs.
     *
     * ONE FIELD, and that is the point: everything about HOW the document is
     * made — the mapping, the paper, the formats, the number prefix, the
     * provider — lives on the profile, where an operator edits it in Studio
     * with the provider's own slot labels in front of them. Copying any of it
     * into the rule would give a document two sources of truth.
     */
    kind: z.literal('document.render'),
    /** `adminium_document_profiles.id`. Null while the step is being authored. */
    profileId: z.string().max(36).nullable().default(null),
  }),
  z.object({
    kind: z.literal('webhook'),
    url: z.string().max(2000).nullable().default(null),
    method: z.enum(['POST', 'PUT']).default('POST'),
    /** `slack` is a webhook with a `{ text }` body and a host check — D10. */
    bodyKind: z.enum(['json', 'text', 'slack']).default('json'),
    body: z.string().max(8000).nullable().default(null),
    headerName: z.string().max(120).nullable().default(null),
    /**
     * Sealed with the webhook key (AES-256-GCM) when the rule is saved; only
     * the server writes it, and a reply always carries null here.
     */
    // Room for the longest value a step can hold, sealed: 4000 characters of
    // up to four UTF-8 bytes each, plus the IV and tag, in base64.
    headerValueEncrypted: z.string().max(24000).nullable().default(null),
    /** WRITE-ONLY: a new value for the header, sealed on save and never stored as sent. */
    headerValue: z.string().max(2000).optional(),
    /** READ-ONLY: whether a value is stored — what a reply says in its place. */
    headerValueSet: z.boolean().optional(),
  }),
  z.object({
    /*
     * A STEP AN ADD-ON GIVES (its manifest's `addOn.steps`): a named write of
     * one row of one of the add-on's own tables. The rule keeps only the two
     * keys and what fills each input; which row is written, and how, is read
     * from the installed add-on at the save and again at every run, so an
     * add-on that is updated or taken away is met as it is that day.
     */
    kind: z.literal('add-on.step'),
    addOn: z.string().max(80).default(''),
    step: z.string().max(80).default(''),
    /** The add-on's name when the step was added: what the step says of itself once the add-on is gone. Never read to find anything. */
    addOnName: z.string().max(120).default(''),
    /** What fills each of the step's inputs: text, which may carry `{{record.<column>}}`. */
    inputs: z.record(z.string().max(80), z.string().max(2000)).default({}),
  }),
  z.object({
    /*
     * SEND A TEXT: one installed text template (`adminium_text_templates`),
     * to the phone number in a column of the record or of the row a link of
     * it names. It goes through the same send path as an outbox text, so the
     * consent, stop list, country, send window and daily limit are that
     * path's. Service texts only: marketing texts have their own release.
     */
    kind: z.literal('text'),
    /** `adminium_text_templates.key`. Null while the step is being written. */
    templateKey: z.string().max(120).nullable().default(null),
    /** The column that holds the number: `mobile`, or `<link>.<column>` of the row a link names. */
    to: z.object({ kind: z.literal('field'), column: z.string().max(260) }).nullable().default(null),
    /** What fills a placeholder of the template that the record does not, as on an email step. */
    vars: z
      .record(z.string().regex(/^[A-Za-z0-9_.-]{1,120}$/), z.string().max(2000))
      .refine((value) => Object.keys(value).length <= 60, 'At most 60 placeholders')
      .default({}),
    /** A date-and-time column of the record this text is about (the visit): it is never sent after that moment. */
    notAfter: z.string().max(128).optional(),
  }),
  z.object({
    /*
     * FILL IN THE COMPANY: the record's EMPTY company details, from the free
     * registers of a lead source add-on, by the company number, else its
     * name and town. Never a website, never a paid source, never a people
     * source: a rule runs with nobody there, often on a row a stranger's form
     * made. On its own small daily budget per source.
     */
    kind: z.literal('company.fill'),
    /** The add-on's key; '' while the step is being written. */
    addOn: z.string().max(80).default(''),
    /** The registers asked, in this order, until one finds the company: free ones only (judged again at every run). */
    sources: z.array(z.string().max(32)).max(8).default([]),
    /** The add-on's name when the step was added: what the step says of itself once the add-on is gone. */
    addOnName: z.string().max(120).default(''),
  }),
]);
export type AutomationAction = z.infer<typeof automationActionSchema>;

// --- the graph (the comp's nested-list model, not a DAG) --------------------

const automationNodeIdSchema = z.string().min(1).max(40);
const automationNodeTitleSchema = z.string().max(120);
const automationNodeSubSchema = z.string().max(200).nullish();

const automationNodeBase = {
  id: automationNodeIdSchema,
  title: automationNodeTitleSchema,
  sub: automationNodeSubSchema,
};

const automationTriggerNodeSchema = z.object({ ...automationNodeBase, kind: z.literal('trigger') });

const automationActionNodeSchema = z.object({
  ...automationNodeBase,
  kind: z.literal('action'),
  /** The comp's "Continue on error" toggle card (115-149). */
  onError: z.boolean().default(false),
  action: automationActionSchema,
});

/** The comp's "Only continue if" — a filter, not a fork. */
const automationFilterNodeSchema = z.object({
  ...automationNodeBase,
  kind: z.literal('condition'),
  onError: z.boolean().default(false),
  condition: automationConditionSchema,
});

const automationWaitNodeSchema = z
  .object({
    ...automationNodeBase,
    kind: z.literal('wait'),
    amount: z.number().int().min(1).max(3650),
    unit: automationDurationUnitSchema,
  })
  .superRefine((node, ctx) => {
    if (automationDurationMs(node.amount, node.unit) > AUTOMATION_MAX_WAIT_MS) {
      ctx.addIssue({ code: 'custom', path: ['amount'], message: 'A wait may not exceed 30 days' });
    }
  });

const automationStopNodeSchema = z.object({ ...automationNodeBase, kind: z.literal('stop') });

/** Everything a BRANCH may contain — which is everything but a trigger and another branch (comp 570). */
const automationBranchChildSchema = z.discriminatedUnion('kind', [
  automationActionNodeSchema,
  automationFilterNodeSchema,
  automationStopNodeSchema,
]).or(automationWaitNodeSchema);

const automationBranchSchema = z.object({
  id: automationNodeIdSchema,
  label: z.string().max(60),
  nodes: z.array(automationBranchChildSchema).max(20),
});
export type AutomationBranch = z.infer<typeof automationBranchSchema>;

const automationBranchNodeSchema = z.object({
  ...automationNodeBase,
  kind: z.literal('branch'),
  condition: automationConditionSchema,
  /** Two, as drawn — branch 0 on true, branch 1 on false. */
  branches: z.tuple([automationBranchSchema, automationBranchSchema]),
});

export const automationNodeSchema = z
  .discriminatedUnion('kind', [
    automationTriggerNodeSchema,
    automationActionNodeSchema,
    automationFilterNodeSchema,
    automationStopNodeSchema,
    automationBranchNodeSchema,
  ])
  .or(automationWaitNodeSchema);
export type AutomationNode = z.infer<typeof automationNodeSchema>;

function collectNodeIds(nodes: readonly AutomationNode[], out: string[]): void {
  for (const node of nodes) {
    out.push(node.id);
    if (node.kind === 'branch') {
      for (const branch of node.branches) {
        out.push(branch.id);
        collectNodeIds(branch.nodes as readonly AutomationNode[], out);
      }
    }
  }
}

export const automationGraphSchema = z
  .object({
    version: z.literal(1),
    nodes: z.array(automationNodeSchema).min(1).max(AUTOMATION_MAX_NODES),
  })
  .superRefine((graph, ctx) => {
    const triggers = graph.nodes.filter((node) => node.kind === 'trigger');
    if (triggers.length !== 1) {
      ctx.addIssue({ code: 'custom', path: ['nodes'], message: 'A rule has exactly one trigger' });
    } else if (graph.nodes[0]?.kind !== 'trigger') {
      ctx.addIssue({ code: 'custom', path: ['nodes', 0], message: 'The trigger is the first node' });
    }
    const ids: string[] = [];
    collectNodeIds(graph.nodes, ids);
    if (ids.length > AUTOMATION_MAX_NODES) {
      ctx.addIssue({
        code: 'custom',
        path: ['nodes'],
        message: `A rule holds at most ${AUTOMATION_MAX_NODES} steps`,
      });
    }
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({ code: 'custom', path: ['nodes'], message: 'Step ids must be unique' });
    }
  });
export type AutomationGraph = z.infer<typeof automationGraphSchema>;

// --- runs -----------------------------------------------------------

/**
 * DEPARTURE D9 — seven statuses where Workflow Logs draws three. `pending`
 * and `waiting` are forced by D7's undo window and D8's suspended waits (a
 * run that sleeps for two days is neither running nor finished); `cancelled`
 * is a rule switched off mid-wait. The comp's three FILTERS still cover them:
 * "Running" counts pending + running + waiting.
 */
export const automationRunStatusSchema = z.enum([
  'pending',
  'running',
  'waiting',
  'succeeded',
  'failed',
  'skipped',
  'cancelled',
]);
export type AutomationRunStatus = z.infer<typeof automationRunStatusSchema>;

/**
 * Who caused the event — the undo mapping queries this as a column (0028).
 * `hook` and `action` are writes a project's own code made.
 */
export const automationOriginSchema = z.enum([
  'dashboard',
  'public',
  'bulk',
  'watch',
  'schedule',
  'test',
  'automation',
  'hook',
  'action',
  // A payment a customer made online, recorded by Adminium.
  'payment',
]);
export type AutomationOrigin = z.infer<typeof automationOriginSchema>;

export const automationEventNameSchema = z.enum([
  'record.created',
  'record.updated',
  'record.deleted',
  'schedule.tick',
  'test',
]);

/** What the run was started BY. `snapshot` is PII-masked at this boundary. */
export const automationTriggerEventSchema = z.object({
  event: automationEventNameSchema,
  origin: automationOriginSchema,
  /** Set when `origin` is `automation` — the rule whose write caused this. */
  ruleId: z.string().nullish(),
  /** Loop guard: refused above 3. */
  hops: z.number().int().min(0).max(16).default(0),
  record: recordRefSchema.nullable(),
  /** The row as the trace keeps it: masked, no code (read in Workflow Logs). */
  snapshot: z.record(z.string(), z.unknown()).nullable(),
  /**
   * A DELETED row as it was, for the run's actions — there is no row left to
   * read again. Never served (the runs route leaves it out) and cleared once
   * the run ends; the trace reads `snapshot`.
   */
  values: z.record(z.string(), z.unknown()).nullish(),
  /**
   * An UPDATED row as it was before the change, for a rule that reads it
   * (`{{was.<column>}}`). Never served and cleared once the run ends, as
   * `values` is.
   */
  before: z.record(z.string(), z.unknown()).nullish(),
  /**
   * The tables the run read, by id: written down as it walks, so what its trace
   * says is judged by them whatever its rule reads later. Never served.
   */
  reads: z.array(z.string()).optional(),
  occurredAt: z.number().int(),
  /**
   * The conversation with the assistant in which the write that started this
   * run was confirmed. A row the run then writes says so in its audit entry.
   */
  via: z.object({ assistant: z.object({ sessionId: z.string(), turnId: z.string() }) }).optional(),
});
export type AutomationTriggerEvent = z.infer<typeof automationTriggerEventSchema>;

export const automationTraceStatusSchema = z.enum(['ok', 'fail', 'run', 'skip', 'wait']);

export const automationTraceStepSchema = z.object({
  nodeId: automationNodeIdSchema,
  /** The node's title AS IT WAS when the run happened — the rule may be edited later. */
  name: z.string().max(200),
  kind: z.enum(['trigger', 'action', 'condition', 'branch', 'wait', 'stop']),
  status: automationTraceStatusSchema,
  startedAt: z.number().int(),
  durationMs: z.number().int().nullable(),
  /** The comp's log box — "250 OK · delivered to …", "evaluated → true". */
  log: z.string().max(2000).nullable(),
  /**
   * The row a named "create a row" step made: its name, its table, its key
   * and its values as text, so a later step reads `{{steps.<name>.<column>}}`
   * — also after a wait, when the run comes back as a new job with nothing
   * else to remember by. `standIn` marks a test run's row, which was never made.
   */
  made: z
    .object({
      name: z.string().max(40),
      table: z.string().max(200),
      pk: z.record(z.string().max(128), z.unknown()),
      values: z.record(z.string().max(128), z.string().max(4000)),
      standIn: z.boolean().optional(),
    })
    .optional(),
});
export type AutomationTraceStep = z.infer<typeof automationTraceStepSchema>;

export const automationTraceSchema = z.object({
  version: z.literal(1),
  steps: z.array(automationTraceStepSchema).max(400),
  /** Where a suspended run picks up: the index path into the graph. */
  resume: z.array(z.number().int()).max(8).nullable(),
});
export type AutomationTrace = z.infer<typeof automationTraceSchema>;

/**
 * The watch poller's position — a KEYSET, not a scalar.
 *
 * Ten rows can carry the same `created_at` to the millisecond, and a cursor
 * of "the last timestamp I saw" either loses nine of them (`>`) or re-reads
 * all ten every minute for ever (`>=`). So the position is the pair the query
 * actually orders by: the column's value AND the primary key of the last row
 * consumed at that value. The next tick asks for
 * `col > value OR (col = value AND pk > frontier)`, which makes progress
 * unconditionally — even when a tie block is larger than one batch.
 */
export const automationWatchCursorSchema = z.object({
  column: z.string().max(128),
  value: z.union([z.string(), z.number()]).nullable(),
  /** Full pk map of the last row read AT `value`; null before the first row. */
  frontierPk: z.record(z.string(), z.unknown()).nullable(),
});
export type AutomationWatchCursor = z.infer<typeof automationWatchCursorSchema>;

/**
 * What a figure rule last read, kept beside it
 * (`figure_state`, 0163). Its side is a column of its own (`figure_side`),
 * so the flip is a compare-and-set.
 */
export const automationFigureStateSchema = z.object({
  /** The figure last read; null when it had none (an empty table's average). */
  value: z.number().nullable(),
  /** When it was last read, and how long that took. */
  at: z.number().int(),
  durationMs: z.number().int().min(0),
  /** Reads that failed one after another; three pause the rule. */
  failures: z.number().int().min(0),
  /** What the last failure said. */
  error: z.string().max(500).nullable(),
  /** The venue's day of `fired`, and how many times the rule ran on it (at most 10). */
  day: z.string().max(10),
  fired: z.number().int().min(0),
  /** When a crossing last ran the rule ("last fired"); absent or null while it never has. */
  firedAt: z.number().int().nullable().optional(),
  /** Why the rule was paused; null while it runs. */
  paused: z.enum(['failures', 'lost-read', 'no-saver']).nullable(),
});
export type AutomationFigureState = z.infer<typeof automationFigureStateSchema>;

// --- scheduled reports
// ---------------------------------------------------------

export const reportScheduleSchema = z.object({
  frequency: z.enum(['daily', 'weekly', 'monthly']),
  dayOfWeek: z.number().int().min(0).max(6).nullish(),
  dayOfMonth: z.number().int().min(1).max(31).nullish(),
  time: z.string(),
  timezone: z.string(),
});

export const reportRecipientsSchema = z.array(z.string());
export const reportFormatSchema = z.enum(['pdf', 'png']);
/** A scheduled report's kind: a data snapshot of the page's table, or the board email. */
export const reportKindSchema = z.enum(['table', 'board']);
/** The most people one board email goes to. */
export const BOARD_EMAIL_RECIPIENTS_MAX = 50;
/**
 * The span a board email's figures cover, when they follow the board's
 * period: the 7 or the 30 days before the day it is sent, or the calendar
 * month before. A figure with a window of its own keeps it, as on the board.
 */
export const BOARD_EMAIL_PERIODS = ['7-days-before', '30-days-before', 'month-before'] as const;
export const boardEmailPeriodSchema = z.enum(BOARD_EMAIL_PERIODS);
export type BoardEmailPeriod = z.infer<typeof boardEmailPeriodSchema>;
/** The span a board email covers when it says none. */
export const BOARD_EMAIL_PERIOD_DEFAULT: BoardEmailPeriod = '7-days-before';
/**
 * What a board email carries. `figures`: the board's cards it mails (their
 * layout ids), in the board's order; absent, every number card of the board.
 * `period`: the span the figures that follow the board's period cover;
 * absent, {@link BOARD_EMAIL_PERIOD_DEFAULT}.
 */
export const reportBoardOptionsSchema = z
  .object({
    figures: z.array(z.string().min(1).max(64)).min(1).max(40).optional(),
    period: boardEmailPeriodSchema.optional(),
  })
  .strict();
export type ReportBoardOptions = z.infer<typeof reportBoardOptionsSchema>;

// --- exports / imports ------------------------------------------------------

/**
 * One column of an export DEFINITION: the row key
 * it reads and the header it is written under, plus — for a projection — the
 * same `lookup` / `reverse` / `derived` block a `page-crud` column carries.
 * Shape only; the server resolves every name against the snapshot.
 */
export const exportColumnSchema = z.object({
  name: z.string().min(1).max(64),
  label: z.string().min(1).max(120),
  lookup: z
    .object({ path: z.array(z.string().min(1)).min(1).max(3), select: z.string().min(1) })
    .optional(),
  reverse: z
    .object({ table: z.string().min(1), fkColumn: z.string().min(1), agg: z.literal('count') })
    .optional(),
  derived: z.object({ ref: z.string().min(1) }).optional(),
});

export const exportOptionsSchema = z.object({
  headerRow: z.boolean().optional(),
  fileName: z.string().max(120).optional(),
});

export const exportSourceSchema = z.object({
  /** `leave-report` is the accountant's file: written and opened only by its own door (`routes/leave/report.ts`). */
  kind: z.enum(['table', 'view', 'page', 'leave-report']),
  table: z.string().nullish(),
  viewId: z.string().nullish(),
  filters: z.array(z.unknown()).optional(),
  // The builder's definition, all optional so every stored row (and every
  // scheduled report) parses exactly as before.
  columns: z.array(exportColumnSchema).max(64).optional(),
  /** A `CrudDerivedConfig`; meta cannot import the leaf, the server validates it. */
  derived: z.unknown().optional(),
  options: exportOptionsSchema.optional(),
});
export const exportFormatSchema = z.enum(['csv', 'json', 'xlsx']);
export const exportStatusSchema = z.enum(['processing', 'ready', 'failed', 'cancelled', 'expired']);

export const importMappingSchema = z.object({
  columns: z.array(
    z.object({
      from: z.string(),
      to: z.string().nullable(),
      /**
       * On a link column: the cell names the linked row by this column of its table, one no two rows share (a
       * student's e-mail, a course's code), never by its key. A cell that names no row refuses its line.
       */
      by: z.string().min(1).max(128).optional(),
    }),
  ),
});
export const importOptionsSchema = z.object({
  /** `skip` matches as `upsert` does and leaves a line that is already here as it is. */
  mode: z.enum(['insert', 'upsert', 'skip']).optional(),
  matchColumn: z.string().nullish(),
  skipInvalid: z.boolean().optional(),
  /** A file of people, made at an app's people door and run only from there: the install whose `personImport` it follows. */
  people: z.object({ installId: z.string().min(1).max(64) }).strict().optional(),
});
export const importStatsSchema = z.object({
  total: z.number().int(),
  inserted: z.number().int().optional(),
  updated: z.number().int().optional(),
  skipped: z.number().int().optional(),
  /** The lines of a `skip` import left alone because their row was already here: part of `skipped`. */
  alreadyHere: z.number().int().optional(),
});
export const importStatusSchema = z.enum(['validating', 'ready', 'running', 'succeeded', 'failed', 'cancelled']);

// --- files
// --------------------------------------------------------------------------

/**
 * What a stored file IS. `document` joined on 2026-09-10: the bytes a
 * `document-render@1` provider produced for one register row.
 *
 * A KIND RATHER THAN A FLAG ON `export`, because the two differ in every way
 * that matters downstream: an export is a snapshot of a query somebody ran and
 * is disposable, while a document is a thing that was ISSUED to somebody and
 * may have to be produced again years later. They get different retention
 * (`retention.documentsDays`, default null — kept forever), different routes,
 * and different answers to "may this be swept".
 */
export const fileKindSchema = z.enum([
  'upload',
  'export',
  'import',
  'branding',
  'schema',
  'archive',
  'document',
  /*
   * A copy of an installed package, kept so a host that empties its data
   * directory on every deploy can put the package back (0037).
   *
   * NOT `upload`, and the distinction is load-bearing: the daily sweep collects
   * unattached uploads after 24 hours, and a package copy is attached to no
   * record by design. Written as an upload it would be deleted overnight and
   * the loss discovered only by the redeploy it existed to survive.
   */
  'package',
  /*
   * A file a stranger uploaded (a form's file question): 0074's
   * `adminium_public_uploads` says what it is for and whose it became.
   *
   * NOT `upload`, for both of the reasons a package copy is not: the files
   * routes serve `upload` to anyone who reads its record or holds
   * `files.manage`, and the daily sweep bins an unattached upload after a
   * day. A stranger's file is opened only through its owner's grant, and its
   * own sweep removes it two hours after it came unless a write took it.
   *
   * A guest's upload into an app's file column is a `stranger` file only until
   * the write that names it commits: it is then ADOPTED, becoming an ordinary
   * `upload` attached to that row (`apps/server/src/public-uploads/`), which
   * every files route, the guest's own read and the bin then treat as any
   * other.
   */
  'stranger',
  /*
   * A landing page's own picture: a copy made for that page, cleaned (raster
   * only, the camera's notes taken out) and attached to the page's row. Not
   * `upload`: the files routes serve uploads to whoever reads their record,
   * and a page's picture is served to strangers by the pages door alone,
   * while a live page names it (`apps/server/src/landing/pictures.ts`).
   */
  'landing',
  /*
   * A carrier's label or customs invoice: a customer's name, address and
   * perhaps phone. Not `upload`, because the files routes serve an upload to
   * anyone who reads its record, and a person who may read an order without
   * its personal columns must not get the address on its label. It is served
   * only by the shipping label route, and goes by `shipping/labels.ts`'s rules.
   * Short because the column holds twelve characters.
   */
  'ship-label',
  /*
   * A file that came with a received mail (0179's `adminium_mail_files` says
   * which mail, and what was checked). Not `upload`: a stranger chose its
   * bytes, so it is shown on a page only when it is a picture the server read
   * and wrote again, and a write may name it only while it is held for that
   * write (`apps/server/src/email/inbound/attachments/`). It keeps this kind
   * once an app's row holds it, so no other row can be made to take it.
   */
  'mail',
]);

// --- storage destinations --------------------------------------

export const storageDriverSchema = z.enum(['local', 's3', 'webdav']);
export type StorageDriverKind = z.infer<typeof storageDriverSchema>;

/**
 * A base URL under which this destination's objects are readable WITHOUT
 * Adminium — a CDN in front of a public bucket, a WebDAV share behind a
 * reverse proxy. Optional everywhere and used for ONE thing: minting a `url`
 * reference to store in the user's own column. It is never used to render
 * an `<img>` — the dashboard's CSP is `default-src 'self'` and a
 * cross-origin thumbnail is blocked — and never as a read path for Adminium
 * itself, which always goes back through the driver.
 */
const publicBaseUrl = z.string().url().max(400).optional();

/**
 * A key prefix inside the destination. `invoices/` and `avatars/` on one
 * bucket are two destinations that differ only here, which is the cheap way to
 * share a bucket without sharing a namespace.
 */
const keyPrefix = z
  .string()
  .max(120)
  .regex(/^[A-Za-z0-9][A-Za-z0-9._/-]*$/, 'a prefix is path-safe characters and may not start with a separator')
  .optional();

export const localDestinationConfigSchema = z.object({
  /**
   * Absolute path to the storage root. This is the "host it on the server, in
   * a directory I choose" case (a mounted volume, an SMB mount, a NAS path) —
   * NOT this server's default disk, which is the implicit destination and has
   * no row at all.
   */
  root: z.string().min(1).max(400),
});

export const s3DestinationConfigSchema = z.object({
  /**
   * Full origin of the S3-compatible API, e.g.
   * `https://nyc3.digitaloceanspaces.com`, `https://<id>.r2.cloudflarestorage.com`,
   * `http://127.0.0.1:9000`. Empty means AWS itself, whose endpoint is derived
   * from the region.
   */
  endpoint: z.string().url().max(400).optional(),
  /** `auto` for R2 and Tigris; a real region for AWS and Spaces. */
  region: z.string().min(1).max(60),
  bucket: z.string().min(1).max(200),
  prefix: keyPrefix,
  /**
   * `<endpoint>/<bucket>/<key>` rather than `<bucket>.<endpoint>/<key>`. True
   * for MinIO, Garage and most self-hosted targets; false for AWS and the
   * managed providers that issue per-bucket hostnames.
   */
  forcePathStyle: z.boolean(),
  publicBaseUrl,
});

export const webdavDestinationConfigSchema = z.object({
  /** Collection URL, e.g. `https://nas.example.com/remote.php/dav/files/ava`. */
  url: z.string().url().max(400),
  prefix: keyPrefix,
  publicBaseUrl,
});

/**
 * Discriminating on the driver is done by the repo (which knows the row's
 * `driver` column) rather than by a Zod union on the payload: the config has
 * no `driver` field of its own, and duplicating one inside the json would give
 * two places to disagree about what a row is.
 */
export const storageDestinationConfigSchema = z.union([
  localDestinationConfigSchema,
  s3DestinationConfigSchema,
  webdavDestinationConfigSchema,
]);

export type LocalDestinationConfig = z.infer<typeof localDestinationConfigSchema>;
export type S3DestinationConfig = z.infer<typeof s3DestinationConfigSchema>;
export type WebdavDestinationConfig = z.infer<typeof webdavDestinationConfigSchema>;
export type StorageDestinationConfig = z.infer<typeof storageDestinationConfigSchema>;

export const storageDestinationStatusSchema = z.enum(['untested', 'ok', 'error']);
export type StorageDestinationStatus = z.infer<typeof storageDestinationStatusSchema>;

/** Per-driver config parser — the repo's single entry point. */
export function parseStorageDestinationConfig(
  driver: StorageDriverKind,
  value: unknown,
): StorageDestinationConfig {
  switch (driver) {
    case 'local':
      return localDestinationConfigSchema.parse(value);
    case 's3':
      return s3DestinationConfigSchema.parse(value);
    case 'webdav':
      return webdavDestinationConfigSchema.parse(value);
  }
}

// --- email templates / webhooks / flags / manifests
// -----------------------------

/**
 * Block array — the OPEN envelope. The concrete per-kind data shapes are owned
 * by `apps/server/src/email/document.ts`: an unknown kind must round-trip
 * through the repo byte-identical so a row a newer server wrote is never
 * rejected by an older one.
 */
export const emailBlocksSchema = z.array(z.record(z.string(), z.unknown()));

// --- email documents ----------------------------

/** `template` (bound to a flow, sent by the product) | `campaign` (a send-out).
 * */
export const emailDocumentKindSchema = z.enum(['template', 'campaign']);
export type EmailDocumentKind = z.infer<typeof emailDocumentKindSchema>;

/** The comp's three categories (receipt · sprout · megaphone). */
export const emailCategorySchema = z.enum(['transactional', 'lifecycle', 'marketing']);
export type EmailCategory = z.infer<typeof emailCategorySchema>;

/**
 * The twelve logo marks the comp's Branding panel offers (comp 1559), plus
 * `logo` for the workspace's own logo when one is set. Each of the twelve
 * ships as a white PNG the renderer attaches by CID — SVG does not render
 * in mail — so the set is closed here rather than "any Lucide name".
 */
export const EMAIL_MARKS = [
  'hexagon',
  'circle',
  'square',
  'triangle',
  'gem',
  'zap',
  'flame',
  'leaf',
  'star',
  'heart',
  'command',
  'box',
] as const;
export const emailMarkSchema = z.enum([...EMAIL_MARKS, 'logo']);
export type EmailMark = z.infer<typeof emailMarkSchema>;

/** Per-document brand & sender. `fromEmail` must be a configured sender —
 * checked by the server, not here. */
export const emailBrandSchema = z.object({
  name: z.string().max(80),
  mark: emailMarkSchema,
  /** Six-digit hex; the mail's `bgcolor` and the canvas's gradient. */
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  fromName: z.string().max(120),
  fromEmail: z.string().max(320),
});
export type EmailBrand = z.infer<typeof emailBrandSchema>;

/**
 * What travels with every send. A `file` attachment names a library file whose
 * bytes are read at delivery; a `generated` one names a `{{token}}` the caller
 * fills with a file id per recipient.
 */
export const emailAttachmentSchema = z.discriminatedUnion('kind', [
  z.object({ id: z.string().min(1).max(40), kind: z.literal('file'), fileId: z.string().min(1).max(36) }),
  z.object({
    id: z.string().min(1).max(40),
    kind: z.literal('generated'),
    label: z.string().max(120),
    token: z.string().max(80),
  }),
]);
export type EmailAttachment = z.infer<typeof emailAttachmentSchema>;
export const emailAttachmentsSchema = z.array(emailAttachmentSchema).max(20);

/** The eight style axes of one block, the comp's defaults being the absent value (comp 1407-1419). */
export const emailBlockStyleSchema = z.object({
  pad: z.enum(['none', 's', 'm', 'l']).optional(),
  bg: z.enum(['none', 'soft', 'tint', 'accent', 'dark']).optional(),
  fg: z.enum(['auto', 'strong', 'muted', 'accent', 'white']).optional(),
  size: z.enum(['s', 'm', 'l']).optional(),
  align: z.enum(['start', 'center', 'end']).optional(),
  border: z.enum(['none', 'thin', 'dashed']).optional(),
  radius: z.enum(['none', 'md', 'lg']).optional(),
  full: z.boolean().optional(),
});
export type EmailBlockStyle = z.infer<typeof emailBlockStyleSchema>;

/**
 * A structural edit the editor mirrors onto a document's other language
 * variants (collected in the session, applied by the save). The algebra is
 * the comp's `applyOp` (comp 1317-1323); `applyEmailBlockOps` in the repo
 * is its implementation.
 */
export const emailMirrorOpSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('insert'),
    index: z.number().int().min(0),
    block: z.record(z.string(), z.unknown()),
  }),
  z.object({ kind: z.literal('delete'), index: z.number().int().min(0) }),
  z.object({ kind: z.literal('move'), from: z.number().int().min(0), to: z.number().int().min(0) }),
]);
export type EmailMirrorOp = z.infer<typeof emailMirrorOpSchema>;
export const emailMirrorOpsSchema = z.array(emailMirrorOpSchema).max(200);

/**
 * Who a campaign goes to: the workspace's own people (`users`), or the people
 * of a table an installed app declares as people (`table`), narrowed by a
 * saved view of it ("Only these"), mailed for one purpose, and, when the
 * owner switched it on for the table, also its existing customers who never
 * ticked a box. The table is its id in the connection's snapshot.
 */
export const emailAudienceSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('users'), roleIds: z.array(z.string().min(1)).max(50).optional() }),
  z
    .object({
      kind: z.literal('table'),
      connectionId: z.string().min(1).max(64),
      table: z.string().min(1).max(200),
      viewId: z.string().min(1).max(64).nullable().optional(),
      // The consent log's purposes (`CONSENT_PURPOSES`, repos/consent.ts), spelled here so this file imports no repo.
      purpose: z.enum(['newsletter', 'surveys']),
      existingCustomers: z.boolean().optional(),
    })
    .strict(),
]);
export type EmailAudience = z.infer<typeof emailAudienceSchema>;

export const emailRunStatusSchema = z.enum(['scheduled', 'running', 'sent', 'failed', 'cancelled']);
export type EmailRunStatus = z.infer<typeof emailRunStatusSchema>;

/** How many `{ to, error }` records a run keeps — enough to diagnose, never a per-recipient ledger. */
export const EMAIL_RUN_FAILURES_MAX = 100;
export const emailRunFailuresSchema = z
  .array(z.object({ to: z.string(), error: z.string().max(500) }))
  .max(EMAIL_RUN_FAILURES_MAX);
export type EmailRunFailure = z.infer<typeof emailRunFailuresSchema>[number];

/**
 * What a run is told to do (wave 0067), apart from `status`, which says where
 * it is: `running` goes on, `paused` waits for "go on", `stopped` leaves the
 * rest unsent for good, `done` has nobody left. NULL on an older run.
 */
export const emailRunStateSchema = z.enum(['running', 'paused', 'stopped', 'done']);
export type EmailRunState = z.infer<typeof emailRunStateSchema>;

/** marketing | service: what kind of mail a run sends (filled by later work). */
export const emailRunClassSchema = z.enum(['marketing', 'service']);
export type EmailRunClass = z.infer<typeof emailRunClassSchema>;

/** The ground a marketing run stands on (filled by later work). */
export const emailRunBasisSchema = z.enum(['consent', 'existing-customers']);
export type EmailRunBasis = z.infer<typeof emailRunBasisSchema>;

/**
 * One recipient's place in the send ledger (wave 0067). `sending` is claimed
 * by a batch and not yet handed over; `sent` is handed to the mail queue.
 */
export const emailSendStateSchema = z.enum([
  'queued',
  'sending',
  'sent',
  'skipped-stop',
  'skipped-consent',
  'bounced',
  'spam',
  'failed',
  'unsubscribed',
]);
export type EmailSendState = z.infer<typeof emailSendStateSchema>;

/** One language of a campaign as a run froze it: the document a message is drawn from. */
export const emailRunContentVariantSchema = z.object({
  templateId: z.string(),
  locale: z.string(),
  name: z.string(),
  subject: z.string(),
  preheader: z.string(),
  blocks: emailBlocksSchema,
  footer: z.string(),
  brand: emailBrandSchema.nullable(),
  attachments: emailAttachmentsSchema,
});
export type EmailRunContentVariant = z.infer<typeof emailRunContentVariantSchema>;
export const emailRunContentVariantsSchema = z.array(emailRunContentVariantSchema).min(1);

// --- invoice documents ---------------------------------------

/** `template` (a reusable design) | `invoice` (a document built from one, or from scratch). */
export const invoiceDocumentKindSchema = z.enum(['template', 'invoice']);
export type InvoiceDocumentKind = z.infer<typeof invoiceDocumentKindSchema>;

/** The comp's five-value vocabulary, shared by both kinds (comp 1393, 1579). */
export const invoiceStatusSchema = z.enum(['draft', 'sent', 'paid', 'live', 'overdue']);
export type InvoiceStatus = z.infer<typeof invoiceStatusSchema>;

/**
 * The family key (comp `topics()`, 1173-1180) plus `other` for a row that
 * names none. The first key is `recurring`, not the comp's word — 34 Appendix
 * D.2 renames the key as well as the label, because a key leaks into group
 * anchors and every row's summary.
 */
export const invoiceTopicSchema = z.enum(['recurring', 'services', 'receipts', 'sales', 'logistics', 'other']);
export type InvoiceTopic = z.infer<typeof invoiceTopicSchema>;

/**
 * The six DOCUMENT languages (comp `langs()` 1183-1192) — the
 * customer's, not the admin UI's locale. The enum's order IS the comp's
 * fixed order (1185-1190): language groups always run this way.
 */
export const invoiceLangSchema = z.enum(['en', 'de', 'fr', 'es', 'pt', 'ja']);
export type InvoiceLang = z.infer<typeof invoiceLangSchema>;
export const INVOICE_LANG_ORDER: readonly InvoiceLang[] = invoiceLangSchema.options;

/**
 * The envelope — the OPEN record. The per-field shape is owned by
 * `apps/server/src/invoices/document.ts` (the email rule, `emailBlocksSchema`
 * above): a body a newer server wrote must round-trip through the repo
 * byte-identical so an older one never rejects it.
 */
export const invoiceBodySchema = z.record(z.string(), z.unknown());
export type InvoiceBodyRecord = z.infer<typeof invoiceBodySchema>;

/**
 * What the manager's card and row read without decoding the body, written
 * by the server on every save. Mirrors `InvoiceSummaryFacts` in the invoices
 * add-on page's `api.ts` exactly.
 */
export const invoiceSummarySchema = z.object({
  number: z.string(),
  customerName: z.string(),
  /** The sheet's title word — RECEIPT picks the receipt glyph (comp 1435). */
  title: z.string(),
  logoText: z.string(),
  logoIcon: z.string(),
  accent: z.string(),
  currency: z.string(),
  cents: z.boolean(),
  /** The ladder's total in integer minor units (the money law). */
  totalMinor: z.number(),
  /** How many line items — the thumbnail draws up to three rows (comp 1432). */
  itemCount: z.number().int(),
});
export type InvoiceSummary = z.infer<typeof invoiceSummarySchema>;

// --- report documents -----------------------------------------

/** `template` (a reusable layout) | `report` (a document built from one, or from scratch). */
export const reportDocumentKindSchema = z.enum(['template', 'report']);
export type ReportDocumentKind = z.infer<typeof reportDocumentKindSchema>;

/**
 * The comp's three-value vocabulary, shared by both kinds (comp `statusMeta`
 * 563). `sent` reads *Published* on the surface; the KEY is the comp's own
 * state key, kept the way 0027 kept its five.
 */
export const reportStatusSchema = z.enum(['draft', 'sent', 'live']);
export type ReportStatus = z.infer<typeof reportStatusSchema>;

/**
 * The envelope — the OPEN record. The per-field shape is owned by
 * `apps/server/src/report-documents/document.ts` (the email/invoice rule): a
 * body a newer server wrote must round-trip through the repo byte-identical
 * so an older one never rejects it.
 */
export const reportBodySchema = z.record(z.string(), z.unknown());
export type ReportBodyRecord = z.infer<typeof reportBodySchema>;

/**
 * What the manager's card and row draw without decoding the body, written by
 * the server on every save. Exactly the inputs of the comp's `cards`
 * (584-591) and `starters` (570-576) thumbnails. Mirrors `ReportSummaryFacts`
 * in `apps/dashboard/src/report-builder/api.ts`.
 */
export const reportSummarySchema = z.object({
  reportTitle: z.string(),
  kicker: z.string(),
  accent: z.string(),
  blockCount: z.number().int(),
  /** The comp draws at most three KPI boxes (`Math.min(3, kpis.length)`, 584). */
  kpiCount: z.number().int(),
  /** The first bar/line block's values, at most six (584-591). */
  series: z.array(z.number()),
  /** The starter's icon, carried on the row so a rename never changes it. */
  starterIcon: z.string(),
});
export type ReportSummary = z.infer<typeof reportSummarySchema>;

/** Event keys, same grammar as automations (`record.created`, `export.ready`, `*`). */
export const webhookEventsSchema = z.array(z.string());

export const featureFlagEnvironmentSchema = z.object({
  enabled: z.boolean(),
  rollout: z.number().min(0).max(100),
  rules: z.array(z.unknown()),
});
export const featureFlagEnvironmentsSchema = z.record(z.string(), featureFlagEnvironmentSchema);

/** Envelope only — the full manifest spec is frozen. */
export const manifestDocSchema = z
  .object({
    key: z.string(),
    name: z.string(),
    version: z.string(),
  })
  .loose();

// --- the page assistant (wave 0036) -----------------------------------------

/**
 * Which page an assistant session was opened from. Deliberately a copy of the
 * list `@adminium/llm` carries rather than an import of it: this store does not
 * depend on that package, and the value here is a stored enum whose job is to
 * keep round-tripping whatever an older server wrote.
 */
export const assistantContextSchema = z.enum(['email', 'invoice-template', 'invoices', 'report', 'automation', 'data', 'general']);
export type AssistantContextKey = z.infer<typeof assistantContextSchema>;

/** `open` while a modal holds it; `closed` once the operator leaves or the sweep gives up. */
export const assistantSessionStatusSchema = z.enum(['open', 'closed']);
export type AssistantSessionStatus = z.infer<typeof assistantSessionStatusSchema>;

/**
 * A turn's lifecycle. `awaiting_picks` is terminal for the JOB and not for the
 * turn: the work stopped to ask a question, and the answer arrives as the next
 * turn rather than as an edit to this one.
 */
export const assistantTurnStatusSchema = z.enum([
  'queued',
  'running',
  'awaiting_picks',
  'done',
  'failed',
  'cancelled',
]);
export type AssistantTurnStatus = z.infer<typeof assistantTurnStatusSchema>;

/**
 * One row of the working card, as it is STORED. The icon is a free string
 * here: the closed list of names a UI may draw belongs to the surface that
 * draws them, and a stored row written by a newer server must still read back
 * on an older one.
 */
export const assistantStepSchema = z.object({
  id: z.string(),
  /** started | done | failed — the last state this step reached. */
  state: z.string(),
  icon: z.string(),
  label: z.string(),
  detail: z.string(),
  /** `connection.table` names this step read. */
  tables: z.array(z.string()),
  /**
   * The page's named facts, on the one step the runner writes itself. Stored
   * so a reloaded session draws the card it drew live; worded by the
   * dashboard, never here.
   */
  facts: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
});
export type AssistantStepRow = z.infer<typeof assistantStepSchema>;

/** The steps of one turn, in the order they ran. */
export const assistantStepsSchema = z.array(assistantStepSchema);

/**
 * The result — the OPEN record, for the same reason the email, invoice and
 * report bodies are open: what a result holds is the drafted document in the
 * HOST page's own format, and only the server's context adapters know those.
 * The store's job is to hand back exactly what was written.
 */
export const assistantResultSchema = z.record(z.string(), z.unknown());
export type AssistantResultRecord = z.infer<typeof assistantResultSchema>;

/** The question back, stored as the surface sent it. Open, like the result. */
export const assistantAskSchema = z.record(z.string(), z.unknown());

/**
 * Why a turn failed. More than one shape lands here — a list of validation
 * errors, a scrubbed provider failure — exactly as `adminium_llm_runs
 * .validation_errors` does, so it is open and the reader parses a union.
 */
export const assistantErrorSchema = z.record(z.string(), z.unknown());

/** Where the session was opened: the document, the manager tab, the connections in view. */
export const assistantHostSchema = z.object({
  documentId: z.string().optional(),
  tab: z.string().optional(),
  connectionIds: z.array(z.string()).default([]),
  /** The tab's workspace, as the dashboard sent it. */
  workspaceId: z.string().optional(),
  /**
   * That workspace's databases, resolved by the server when the turn was
   * asked (never sent by a client): the assistant's databases are narrowed
   * to these. Absent: every database the person reaches, as before.
   */
  workspaceConnectionIds: z.array(z.string()).optional(),
  /**
   * A data page: which page. The table is the PAGE's and is read from it by
   * the server; nothing here names one.
   */
  pageId: z.string().optional(),
  /**
   * What that page is showing, in the list route's own spellings (`q`,
   * `order`, `where` as the JSON text the grid sent, link filters already
   * resolved into it), the rows the person ticked and the record they have
   * open. This is what "these" means in a question.
   */
  view: z
    .object({
      q: z.string().optional(),
      order: z.string().optional(),
      where: z.string().optional(),
      selectedIds: z.array(z.string()).optional(),
      recordId: z.string().optional(),
    })
    .optional(),
  /**
   * A screen with no context of its own: the dashboard router's route id
   * (`/settings/roles`, `/a/$appKey/$`), and over an app's framed staff side
   * the app's key. Said to the model as where the person is; read by no tool.
   */
  route: z.string().optional(),
  app: z.string().optional(),
  /**
   * One of an add-on's own screens: the add-on's key and the screen's ref.
   * Read to offer that add-on's starter questions there, and for nothing else.
   */
  addOn: z.string().optional(),
  addOnPage: z.string().optional(),
});
export type AssistantHost = z.infer<typeof assistantHostSchema>;

/** The provider messages of ONE turn — what the next turn replays as history. */
export const assistantTranscriptSchema = z.array(
  z.object({
    role: z.string(),
    content: z.string(),
  }),
);
export type AssistantTranscriptMessage = z.infer<typeof assistantTranscriptSchema>[number];
