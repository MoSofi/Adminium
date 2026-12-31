// SPDX-License-Identifier: MIT
/**
 * Kysely `MetaDB` interface — one table interface per adminium_* table
 * (BRIEF: 32 names, 31 physical tables + the `adminium_migrations` ledger;
 * `adminium_dashboards` is NOT a physical table — dashboards are
 * `adminium_pages` rows with `type='page-dashboard'`).
 *
 * The meta Kysely instance runs with `CamelCasePlugin`, so properties here are
 * camelCase while physical columns are snake_case.
 *
 * Column-type conventions:
 * - ids: type-prefixed ULIDs in char(36) → `string`
 * - ts:  epoch milliseconds UTC → `number`
 * - json: stored serialized; repos write strings and parse reads → {@link JsonColumn}
 * - bool: PG boolean / MySQL tinyint / SQLite integer → {@link BoolColumn}
 */

import type { ColumnType } from 'kysely';

/** Type-prefixed ULID (`usr_01J…`) in a char(36) column. */
export type Id = string;

/** Epoch milliseconds UTC. PG pools must parse int8 to number (values < 2^53). */
export type Ts = number;

/**
 * Opaque JSON payload. Writes are always `JSON.stringify(...)` strings
 * (portable across jsonb/json/text); reads may come back parsed (PG jsonb)
 * or as a string (SQLite) — repos normalize via `readJson()`.
 */
export type JsonColumn = ColumnType<unknown, string, string>;

/** Boolean column; SQLite/MySQL round-trip as 0/1 — repos coerce via `readBool()`. */
export type BoolColumn = ColumnType<boolean | 0 | 1, boolean | 0 | 1, boolean | 0 | 1>;

// ---------------------------------------------------------------------------
// wave 0001 — core auth
// ---------------------------------------------------------------------------

/** migration ledger — owned exclusively by the runner. */
export interface AdminiumMigrationsTable {
  /** PK; migration basename, e.g. `0001_core_auth`. */
  name: string;
  /** SHA-256 of the migration contents at apply time. */
  checksum: string;
  appliedAt: Ts;
  durationMs: number;
  adminiumVersion: string;
}

/** global defaults — explicit super-admin overrides only. */
/** A record class's period as the owner set it (0153). */
export interface AdminiumRecordPeriodsTable {
  connectionId: string;
  appKey: string;
  classKey: string;
  n: number;
  /** days | months | years */
  unit: 'days' | 'months' | 'years';
  reason: string;
  changedBy: string;
  changedAt: number;
}

/** One look for files nothing names any more (0285), and the deletion a person asked for of what it found. */
export interface AdminiumLeftLooksTable {
  id: Id;
  startedAt: Ts;
  finishedAt: Ts | null;
  /** looking | looked | failed | deleting */
  state: string;
  /** What could not be read, so no file it could name is listed: `LeftUnread[]`. */
  unread: JsonColumn;
  askedBy: Id | null;
  askedLabel: string | null;
  goneAt: Ts | null;
  goneFiles: number;
  goneBytes: number;
  keptFiles: number;
}

/** A file the last look found named nowhere (0285). */
export interface AdminiumLeftFilesTable {
  fileId: Id;
  lookId: Id;
  /** Set while a deletion has it in the bin and asks once more. */
  takenAt: Ts | null;
}

/** One nightly retention sweep (0152). */
export interface AdminiumSweepRunsTable {
  id: string;
  startedAt: number;
  finishedAt: number | null;
  /** ran | did-not-run | partial */
  state: string;
  reason: string | null;
  /** Per class: action, count, failed. */
  classes: JsonColumn;
}

/** A person whose records the sweep must leave alone (0151). */
export interface AdminiumHoldsTable {
  id: string;
  connectionId: string;
  appKey: string;
  personTable: string;
  personKey: string;
  userId: string | null;
  reason: string;
  placedBy: string;
  placedAt: number;
  liftedBy: string | null;
  liftedAt: number | null;
  /** Whose "delete my details" it refused: JSON, `ForgetAsk[]` (0284). */
  forgetAsked: ColumnType<string | null, string | null | undefined, string | null>;
}

/** A landing page's version 1 copy, kept when its install's pages moved to the site format (0162). */
export interface AdminiumLandingV1Table {
  id: string;
  /** The landing pages add-on's install (`adminium_manifests.id`). */
  installId: string;
  /** The page row's key, as text. */
  rowKey: string;
  /** The draft and the published copy as they were stored, as JSON text; null where the row held none. */
  draft: string | null;
  published: string | null;
  copiedAt: number;
}

/** A package's bytes as told to the server's operator, and the operator's verdict on them (0156). */
export interface AdminiumPackageReviewsTable {
  id: string;
  /** `add-on` | `app`. */
  kind: string;
  packageKey: string;
  version: string;
  /** `sha512-<base64>` of the package's tarball: the verdict covers these bytes only. */
  sha512: string;
  /** `pending` | `passed` | `refused`. */
  state: string;
  /** `upload` | `installed` (an install found at start with no verdict: restored, put back, or from before the switch). */
  source: string;
  /** The operator's words on a refusal. */
  reason: string | null;
  uploadedBy: string | null;
  createdAt: number;
  decidedAt: number | null;
}

/** The held person's row keys, as last read from the source database (0151). */
export interface AdminiumHoldKeysTable {
  holdId: string;
  connectionId: string;
  tableRef: string;
  rowKey: string;
}

/** Who opened whose record (0150). Keys only, never a value. */
export interface AdminiumReadLogTable {
  id: string;
  at: number;
  /** The UTC day for a list, the UTC hour otherwise: a repeat inside one writes nothing. */
  bucket: number;
  actorId: string;
  actorLabel: string;
  connectionId: string;
  tableRef: string;
  rowKey: string;
  subjectKey: string | null;
  door: string;
}

export interface AdminiumSettingsTable {
  /** PK; namespaced key, e.g. `appearance.accent`. */
  key: string;
  value: JsonColumn;
  updatedAt: Ts;
  updatedBy: Id | null;
}

/** One row per person who can sign in. */
export interface AdminiumUsersTable {
  id: Id;
  /** Lowercased; unique. */
  email: string;
  name: string;
  /** argon2id; NULL while status='invited'. Hashing happens in the server. */
  passwordHash: string | null;
  /** active | invited | suspended */
  status: string;
  totpSecretEncrypted: string | null;
  totpEnabled: BoolColumn;
  /**
   * A person's own Figma token, encrypted under its own purpose key (0061). Read only by `figmaTokenOf`,
   * never into `User`. Left out of an insert: a person starts with none, and a store migrated to an
   * older wave (a migration's own test) has no such columns.
   */
  figmaTokenEncrypted: ColumnType<string | null, string | null | undefined, string | null>;
  /** The moment access ends by itself, a UTC instant (wave 0141). Left out of an insert, like the columns below. */
  accessEndsAt: ColumnType<Ts | null, Ts | null | undefined, Ts | null>;
  /** Who last held a working sign-in link for this account, and when (wave 0142). */
  credentialIssuedBy: ColumnType<Id | null, Id | null | undefined, Id | null>;
  credentialIssuedAt: ColumnType<Ts | null, Ts | null | undefined, Ts | null>;
  figmaHandle: ColumnType<string | null, string | null | undefined, string | null>;
  /** Whose Figma account the token is: the Figma user `/v1/me` named. */
  figmaUserId: ColumnType<string | null, string | null | undefined, string | null>;
  /** Epoch ms until which the Designer's own Figma reads are paused for this Figma user; dated when Figma said when. */
  figmaPausedUntil: ColumnType<Ts | null, Ts | null | undefined, Ts | null>;
  figmaPauseDated: ColumnType<boolean | 0 | 1, boolean | 0 | 1 | undefined, boolean | 0 | 1>;
  /** JSON array of argon2id hashes. */
  recoveryCodes: JsonColumn | null;
  /** Soft ref → adminium_files (created in a later wave; no FK). */
  avatarFileId: Id | null;
  lastLoginAt: Ts | null;
  createdAt: Ts;
  updatedAt: Ts;
}

/** one row per user; NULL axis = inherit. */
export interface AdminiumUserPrefsTable {
  /** PK; FK → adminium_users CASCADE. */
  userId: Id;
  theme: string | null;
  accent: string | null;
  density: string | null;
  locale: string | null;
  /** ltr | rtl; NULL = derived from locale. */
  dir: string | null;
  uiState: JsonColumn | null;
  /** The workspace the person last chose: the start for a new tab, never a filter (wave 0075). */
  workspaceId: ColumnType<Id | null, Id | null | undefined, Id | null>;
  updatedAt: Ts;
}

/** opaque session tokens — only the SHA-256 of the cookie value is stored. */
export interface AdminiumSessionsTable {
  id: Id;
  tokenHash: string;
  userId: Id;
  createdAt: Ts;
  expiresAt: Ts;
  lastSeenAt: Ts;
  ip: string | null;
  userAgent: string | null;
  revokedAt: Ts | null;
  /**
   * "Keep me signed in" (wave 0041): true ⇒ the cookie carries `Max-Age`,
   * false ⇒ a browser-session cookie. 2FA challenge rows carry it through to
   * the session they become.
   */
  persistent: BoolColumn;
  /** This session's own idle limit in ms (wave 0143); empty means the server's. */
  idleMs: ColumnType<number | null, number | null | undefined, number | null>;
}

/** password-reset + invite-activation tokens. */
export interface AdminiumPasswordResetsTable {
  id: Id;
  userId: Id;
  /** reset | invite */
  kind: string;
  tokenHash: string;
  expiresAt: Ts;
  usedAt: Ts | null;
  createdAt: Ts;
}

/** Which account is which person row of an app (wave 0140). */
export interface AdminiumPersonLinksTable {
  id: Id;
  installId: Id;
  tableRef: string;
  rowKey: string;
  userId: Id;
  /** `userId` while the link stands, empty once it has ended. */
  liveUserId: Id | null;
  /** The invitation that carries it; no foreign key, the token sweep removes spent ones. */
  resetId: Id | null;
  /** For an account that already exists: its holder must confirm. Only the hash is kept. */
  confirmHash: string | null;
  confirmExpiresAt: Ts | null;
  /** Empty until the person's row holds the account. */
  linkedAt: Ts | null;
  endedAt: Ts | null;
  createdBy: Id | null;
  createdAt: Ts;
}

/** A staff account's new sign-in address, waiting for the link mailed to it (wave 0103). */
export interface AdminiumEmailChangesTable {
  userId: Id;
  newEmail: string;
  tokenHash: string;
  expiresAt: Ts;
  sentCount: number;
  windowAt: Ts;
  createdAt: Ts;
}

// ---------------------------------------------------------------------------
// wave 0002 — rbac
// ---------------------------------------------------------------------------

/** Named permission bundles; the built-ins ship with the store. */
export interface AdminiumRolesTable {
  id: Id;
  /** unique; built-ins: super-admin, admin, editor, viewer. */
  slug: string;
  name: string;
  description: string | null;
  isBuiltin: BoolColumn;
  createdAt: Ts;
  updatedAt: Ts;
  /** The app whose manifest created this role (wave 0039); null for every other role. */
  appKey: string | null;
  /** Opens the app's own screens and never the dashboard (wave 0039). */
  screensOnly: BoolColumn;
  /** JSON array of the parts of its app the role belongs to (wave 0058); null when it names none. */
  modules: JsonColumn | null;
  /** `{from, names}`: the name it was installed under and that name in other languages (wave 0058). */
  names: JsonColumn | null;
  /** The install whose manifest made this role (wave 0076); SET NULL when it goes. */
  manifestId: ColumnType<Id | null, Id | null | undefined, Id | null>;
  /** Grants nothing to a person without a second factor (wave 0230): `secondFactor` in the app's manifest. */
  secondFactor: ColumnType<boolean | 0 | 1, boolean | 0 | 1 | undefined, boolean | 0 | 1>;
}

/** per-table / per-page / system permission matrix. */
export interface AdminiumRolePermissionsTable {
  id: Id;
  roleId: Id;
  /** table | page | system */
  resourceKind: string;
  /** table: `<connectionId>/<schema.table>` · page: page id · system: action key. */
  resourceRef: string;
  actions: JsonColumn;
}

/** composite PK (user_id, role_id). */
export interface AdminiumUserRolesTable {
  userId: Id;
  roleId: Id;
  grantedBy: Id | null;
  createdAt: Ts;
}

/** Stripe-style keys; secret shown once, only hash stored. */
export interface AdminiumApiKeysTable {
  id: Id;
  name: string;
  /** Display fragment, e.g. `adm_live_4f2…`. */
  prefix: string;
  tokenHash: string;
  /** The key acts with this role's permissions. */
  roleId: Id;
  createdBy: Id | null;
  lastUsedAt: Ts | null;
  expiresAt: Ts | null;
  revokedAt: Ts | null;
  createdAt: Ts;
}

// ---------------------------------------------------------------------------
// wave 0003 — connections & schema
// ---------------------------------------------------------------------------

/** metadata for binaries Adminium itself stores. */
export interface AdminiumFilesTable {
  id: Id;
  /**
   * The driver that wrote the bytes, informational since 0024 —
   * `destination_id` is the authority. `'local'` on every pre-0024 row and
   * on every row that still lives on this server's disk.
   */
  storage: string;
  storageKey: string;
  filename: string;
  mime: string;
  sizeBytes: number;
  sha256: string;
  /** upload | export | import | branding | schema | archive */
  kind: string;
  /** RecordRef soft reference. */
  entity: JsonColumn | null;
  uploadedBy: Id | null;
  createdAt: Ts;
  deletedAt: Ts | null;
  // ── wave 0024 ─────────────────────────────────────────────────────────────
  /** NULL = this server's disk, the implicit destination. */
  destinationId: Id | null;
  /** NULL = an upload no record claims yet; the sweep collects it. */
  attachedAt: Ts | null;
  /** Sidecar linkage, 0016's denormalised `keysOf` shape plus the connection. */
  entityConnectionId: Id | null;
  entityTable: string | null;
  entityId: string | null;
  // ── wave 0182 ─────────────────────────────────────────────────────────────
  /** What the owner's malware scanner said of a stranger's file: `clean`, `not-scanned`, or null (no scanner, or not a stranger's). */
  scan: string | null;
  // ── wave 0237 ─────────────────────────────────────────────────────────────
  /** That AI made the file, and with what: `{ by: 'ai', service, model, at, preset? }`; null for every other file. */
  made: JsonColumn | null;
  // ── wave 0282 ─────────────────────────────────────────────────────────────
  /** It goes with its row, which the nightly deletion is taking: `row`, or `column:<name>`; null on any other day. */
  leaving: string | null;
}

/** Where bytes may be written. */
export interface AdminiumStorageDestinationsTable {
  id: Id;
  name: string;
  /** local | s3 | webdav */
  driver: string;
  /** Non-secret driver config; Zod-validated in the repo. */
  config: JsonColumn;
  /** `enc:v1:` token; NULL for `local`, which has no credential. */
  secretEncrypted: string | null;
  isDefault: BoolColumn;
  /** untested | ok | error */
  status: string;
  lastTestedAt: Ts | null;
  lastError: string | null;
  /** Disabled ≠ deleted: takes no new files, still serves the ones it holds. */
  disabledAt: Ts | null;
  createdBy: Id | null;
  createdAt: Ts;
  updatedAt: Ts;
}

/** one row per configured source database. */
export interface AdminiumConnectionsTable {
  id: Id;
  name: string;
  /** postgres | mysql | sqlite */
  engine: string;
  /** dsn | schema-file */
  sourceKind: string;
  introspectDsnEncrypted: string | null;
  dataDsnEncrypted: string | null;
  schemaFileId: Id | null;
  readOnly: BoolColumn;
  ssl: JsonColumn | null;
  settings: JsonColumn;
  /** unconfigured | connected | error */
  status: string;
  lastTestedAt: Ts | null;
  lastLatencyMs: number | null;
  lastError: string | null;
  /** Adapter remediation hint for {@link lastError} — never a secret. */
  lastErrorHint: string | null;
  /**
   * The BUSINESS's IANA zone — never the READER's. A `timestamptz` rendered
   * through the reader's zone puts a 15:00 booking at 16:00 with no error
   * anywhere, so a browser zone is never written here.
   *
   * `null` means "not configured". New rows rarely carry it: `create` seeds the
   * server's own zone so a hosted surface has something to render (0018), and
   * {@link timezoneSource} is what separates that seed from a real decision.
   */
  timezone: string | null;
  /**
   * Who chose {@link timezone}: `'operator'`, `'host'` (seeded from the server's
   * zone), or `null` for unknown — every row predating wave 0018 — which must
   * render as no claim rather than as a guess (see the migration).
   */
  timezoneSource: string | null;
  /** ISO-4217. Null when this business's data carries no money. */
  currency: string | null;
  /**
   * When an operator PAUSED this source (wave 0019); null while it is serving.
   *
   * Deliberately not a {@link status} value: status is a probe's reading and is
   * overwritten by the next test, whereas a pause is an intent that has to
   * survive one — see the migration.
   */
  disabledAt: Ts | null;
  /**
   * What the last capability probe said about DDL on this connection's role
   * (wave 0023). `null` = never probed, which every pre-0023 row is.
   *
   * A **UI hint**, not a guard: the Studio hides schema authoring without a
   * round trip. Whether a given step may run is decided per target at plan
   * time, because a role can own one table and not another and one boolean
   * cannot say so.
   */
  canDdl: BoolColumn | null;
  /**
   * Manual ER-diagram node positions. Per connection rather than per
   * user — the diagram is a shared map — and its own column rather than a key
   * in {@link settings}, which is written whole under `connections.manage`.
   */
  diagramLayout: JsonColumn | null;
  /**
   * The key a project's `adminium.config.ts` names this database by (wave
   * 0033), e.g. `main`. Null when the connection belongs to no project.
   */
  projectKey: string | null;
  createdBy: Id | null;
  createdAt: Ts;
  updatedAt: Ts;
}

/**
 * One applied (or attempted) DDL plan.
 *
 * The row is written `running` BEFORE the first statement (D3/): an apply is
 * re-runnable rather than transactional, because MySQL commits every DDL
 * statement implicitly, so a crash halfway must leave evidence rather than a
 * status that claims a state the database is not in.
 */
export interface AdminiumSchemaChangesTable {
  id: Id;
  connectionId: Id;
  /** The plan checksum the apply was authorised against. */
  planChecksum: string;
  /** running | applied | partial | failed */
  status: string;
  /** The ordered steps with their outcomes — Zod-validated in the repo. */
  steps: JsonColumn;
  /** Worst hazard in the plan, denormalised so a history list needs no parse. */
  hazard: string;
  baseSnapshotId: Id | null;
  /** The snapshot re-introspection produced; null until it does. */
  resultSnapshotId: Id | null;
  error: string | null;
  /**
   * Rows the operator confirmed they had seen before a rewrite ran.
   *
   * NULL is the common case and is meaningful: most plans warn about no rows at
   * all, and 0 would read as "they acknowledged zero rows", which is a
   * different claim. Migration `0025`.
   */
  acknowledgedRows: number | null;
  createdBy: Id | null;
  startedAt: Ts;
  finishedAt: Ts | null;
}

/** immutable record of one introspection / schema-import run. */
export interface AdminiumSchemaSnapshotsTable {
  id: Id;
  connectionId: Id;
  /** introspection | schema-import */
  source: string;
  importFormat: string | null;
  engineVersion: string | null;
  /** Normalized schema model — opaque here. */
  schema: JsonColumn;
  stats: JsonColumn | null;
  checksum: string;
  /** Exactly one active per connection (app-enforced in a transaction). */
  isActive: BoolColumn;
  createdBy: Id | null;
  createdAt: Ts;
}

/** one row = one correction op layered over the active snapshot. */
export interface AdminiumSchemaOverridesTable {
  id: Id;
  connectionId: Id;
  op: string;
  tableName: string;
  columnName: string | null;
  value: JsonColumn;
  /** user | llm */
  origin: string;
  /** Soft ref → adminium_llm_runs (created in a later wave; no FK). */
  llmRunId: Id | null;
  /** active | disabled */
  status: string;
  /**
   * Per-suggestion model confidence for `origin: 'llm'` rows (0008); NULL for
   * user-remap rows. Insert-optional so `overridesRepo` need not set it.
   */
  confidence: ColumnType<number | null, number | null | undefined, number | null>;
  createdBy: Id | null;
  createdAt: Ts;
  updatedAt: Ts;
}

// ---------------------------------------------------------------------------
// wave 0004 — pages & views
// ---------------------------------------------------------------------------

/** every navigable page of the Generated App, dashboards included. */
export interface AdminiumPagesTable {
  id: Id;
  /** NULL for connection-independent pages. */
  connectionId: Id | null;
  slug: string;
  /** Page-template id, e.g. page-dashboard, page-crud, … */
  type: string;
  title: string;
  icon: string | null;
  navGroup: string | null;
  navOrder: number;
  /** Opaque validated envelope — validation lives at the server route layer. */
  config: JsonColumn;
  /** generated | user | manifest | system */
  origin: string;
  /** Soft ref → adminium_manifests (created in a later wave; no FK). */
  manifestId: Id | null;
  generatedFromSnapshotId: Id | null;
  /** Optimistic concurrency: writes send expected revision. */
  revision: number;
  isEnabled: BoolColumn;
  createdBy: Id | null;
  createdAt: Ts;
  updatedAt: Ts;
  /** Where a board shows: NULL (its menu group), `analytics` or `overview` (0172). */
  place: ColumnType<string | null, string | null | undefined, string | null>;
}

/** saved filters/layouts. NULL user_id = shared workspace view. */
export interface AdminiumViewsTable {
  id: Id;
  pageId: Id;
  userId: Id | null;
  /** `'filters'` (saved page-crud grid state) | `'layout'` (per-user dashboard override). */
  kind: string;
  name: string;
  config: JsonColumn;
  isDefault: BoolColumn;
  createdAt: Ts;
  updatedAt: Ts;
}

// ---------------------------------------------------------------------------
// wave 0005 — ops (jobs / audit / notifications)
// ---------------------------------------------------------------------------

/** table-backed job queue (no Redis). */
export interface AdminiumJobsTable {
  id: Id;
  kind: string;
  payload: JsonColumn;
  /** pending | running | succeeded | failed | cancelled */
  status: string;
  priority: number;
  runAt: Ts;
  attempts: number;
  maxAttempts: number;
  /** Worker id `<hostname>:<pid>`. */
  lockedBy: string | null;
  /** Stale after 5 min ⇒ reclaimable. */
  lockedAt: Ts | null;
  /** Unique (NULLs exempt); cleared on completion. */
  dedupeKey: string | null;
  lastError: string | null;
  createdAt: Ts;
  startedAt: Ts | null;
  finishedAt: Ts | null;
}

/** append-only audit trail; actor label denormalized. */
export interface AdminiumAuditLogTable {
  id: Id;
  createdAt: Ts;
  /** user | api-key | system | automation */
  actorKind: string;
  /** No FK — retention outlives principals. */
  actorId: string | null;
  actorLabel: string;
  category: string;
  /** Dotted verb, e.g. `record.update`. */
  action: string;
  connectionId: string | null;
  /** RecordRef. */
  entity: JsonColumn | null;
  /**
   * Denormalized from `entity` at write time (WS-A) so the per-record
   * activity feed is an indexed lookup, not a JSON scan: the ref's qualified
   * table and its canonical record-id string (`pkLabel` form), both clamped
   * by `auditEntityKeyPart`. Null when the entry has no record entity.
   */
  entityTable: string | null;
  entityId: string | null;
  /** { before, after }; capped at 16 KB serialized. */
  changes: JsonColumn | null;
  ip: string | null;
  userAgent: string | null;
  requestId: string | null;
  /** A screens-only person's sign-in event: kept 30 days, whatever the setting says (0154). */
  shortKeep?: BoolColumn;
}

/** One in-app notification, per user. */
export interface AdminiumNotificationsTable {
  id: Id;
  userId: Id;
  kind: string;
  actorLabel: string;
  /** The account `actorLabel` names, when a person did it (0144): what an erasure finds their name by. */
  actorId: ColumnType<Id | null, Id | null | undefined, Id | null>;
  title: string;
  body: string | null;
  entity: JsonColumn | null;
  actionUrl: string | null;
  readAt: Ts | null;
  createdAt: Ts;
}

/** composite PK (user_id, event_key). */
export interface AdminiumNotificationPrefsTable {
  userId: Id;
  eventKey: string;
  channels: JsonColumn;
  updatedAt: Ts;
}

// ---------------------------------------------------------------------------
// wave 0006 — platform (llm / automation / delivery / marketplace)
// ---------------------------------------------------------------------------

/**
 * One enrichment attempt (provider API or BYO paste). Columns through
 * `duration_ms` ship in 0006; 0007_llm_runs adds the run-lifecycle machine
 * (`status`), the builder inputs (`sections`, `locales`, `sampling`), chunk
 * progress, the flattened `prompt_text`, and the `review` id-lists. `mode`
 * ('provider' | 'byo') is the path discriminator the doc calls `path`;
 * `validation_status` is kept as a secondary validation-outcome signal (see
 * json-payloads.ts).
 */
export interface AdminiumLlmRunsTable {
  id: Id;
  connectionId: Id;
  snapshotId: Id;
  /** provider | byo — the `path` discriminator. */
  mode: string;
  /** NULL for BYO runs — never recorded (telemetry-free guarantee). */
  provider: string | null;
  model: string | null;
  promptVersion: string;
  promptHash: string;
  /** Full flattened prompt(s); enables re-download of BYO prompts (0007). */
  promptText: string | null;
  /** Requested decision groups — json string array (0007). */
  sections: JsonColumn | null;
  /** Requested output locales — json string array (0007). */
  locales: JsonColumn | null;
  /** Sampling opt-in: null = sample-free; else `{ maxValuesPerColumn }` (0007).
   * */
  sampling: JsonColumn | null;
  /** 1/1 when unchunked (0007). */
  chunksTotal: number;
  chunksReceived: number;
  responseRaw: string | null;
  responseJson: JsonColumn | null;
  /**
   * draft | running | awaiting_response | validated | applied |
   * partially_applied | failed | discarded — the machine
   * (0007).
   */
  status: string;
  /** pending | valid | partial | invalid — last-validation outcome (0006). */
  validationStatus: string;
  validationErrors: JsonColumn | null;
  /** Accepted/rejected suggestion-id lists — json (0007). */
  review: JsonColumn | null;
  appliedAt: Ts | null;
  appliedBy: Id | null;
  tokensIn: number | null;
  tokensOut: number | null;
  durationMs: number | null;
  createdBy: Id | null;
  createdAt: Ts;
}

/** trigger→condition→action rules. */
export interface AdminiumAutomationsTable {
  id: Id;
  /** NULL = meta-level automation. */
  connectionId: Id | null;
  name: string;
  description: string | null;
  enabled: BoolColumn;
  trigger: JsonColumn;
  graph: JsonColumn;
  lastRunAt: Ts | null;
  /** Next schedule tick; NULL for record-triggered rules (0028). */
  nextRunAt: Ts | null;
  /** `{ value, frontierPk }` — the watch poller's keyset position (0028). */
  watchCursor: JsonColumn | null;
  /** The comp's ROI segment; NULL = not stated (0028, 42 F6). */
  timeSavedMinutes: number | null;
  createdBy: Id | null;
  /** The app or add-on that shipped the rule (its manifest key); NULL for a rule an owner made (0051). */
  managedBy: string | null;
  /** The install that shipped it (wave 0076); NULL with `managedBy`. */
  installId: ColumnType<Id | null, Id | null | undefined, Id | null>;
  /** The name the manifest gave the rule; one a manifest and a database (0051). */
  templateKey: string | null;
  /** The part of its app a shipped rule belongs to (wave 0058). */
  module: string | null;
  /** A fingerprint of what was written for the manifest: a rule that no longer matches it was edited (0051). */
  contentHash: string | null;
  /** A figure rule's side of its line (`above`, `below`; `''` before its first read), compared and set (0163). */
  figureSide: ColumnType<string, string | undefined, string>;
  /** What a figure rule last read (`AutomationFigureState`); NULL for every other rule (0163). */
  figureState: ColumnType<JsonColumn | null, JsonColumn | null | undefined, JsonColumn | null>;
  createdAt: Ts;
  updatedAt: Ts;
}

/** One run of one automation, with its outcome. */
export interface AdminiumAutomationRunsTable {
  id: Id;
  automationId: Id;
  /** Soft ref — job rows are GC'd sooner. */
  jobId: string | null;
  /** pending | running | waiting | succeeded | failed | skipped | cancelled. */
  status: string;
  triggerEvent: JsonColumn;
  trace: JsonColumn | null;
  error: string | null;
  /** UNIQUE occurrence identity; NULL = nothing to collapse on (0028). */
  dedupeKey: string | null;
  /** When a pending/waiting run resumes (0028). */
  wakeAt: Ts | null;
  /** Sum of step durations, waits excluded (0028). */
  durationMs: number | null;
  /** dashboard | public | bulk | watch | schedule | test | automation (0028). */
  origin: string;
  startedAt: Ts;
  finishedAt: Ts | null;
}

/** A page, on a schedule, delivered as a file. */
export interface AdminiumScheduledReportsTable {
  id: Id;
  pageId: Id;
  name: string;
  schedule: JsonColumn;
  recipients: JsonColumn;
  /** pdf | png */
  format: string;
  /** `table` (a data snapshot) | `board` (the board email, 0166). */
  kind: ColumnType<string, string | undefined, string>;
  /** What a board email carries (`ReportBoardOptions`); NULL on a table report (0166). */
  boardOptions: JsonColumn | null;
  enabled: BoolColumn;
  lastRunAt: Ts | null;
  nextRunAt: Ts | null;
  createdBy: Id | null;
  createdAt: Ts;
  updatedAt: Ts;
}

/** One export job and the artifact it produced. */
export interface AdminiumExportsTable {
  id: Id;
  connectionId: Id | null;
  requestedBy: Id;
  source: JsonColumn;
  /** csv | json | xlsx */
  format: string;
  /** processing | ready | failed | cancelled | expired */
  status: string;
  fileId: Id | null;
  rowCount: number | null;
  error: string | null;
  createdAt: Ts;
  completedAt: Ts | null;
  expiresAt: Ts | null;
}

/** import wizard state. */
export interface AdminiumImportsTable {
  id: Id;
  connectionId: Id;
  tableName: string;
  requestedBy: Id;
  fileId: Id;
  mapping: JsonColumn;
  options: JsonColumn;
  /** validating | ready | running | succeeded | failed | cancelled */
  status: string;
  stats: JsonColumn | null;
  errorReportFileId: Id | null;
  createdAt: Ts;
  startedAt: Ts | null;
  finishedAt: Ts | null;
}

/**
 * Email documents — templates AND campaigns; unique (key, locale). Wave 0026 added everything after
 * `updatedBy`. Status is derived, never stored: a template's Draft/Live is
 * `enabled`, a campaign's is its latest `adminium_email_runs` row.
 */
export interface AdminiumEmailTemplatesTable {
  id: Id;
  key: string;
  locale: string;
  name: string;
  subject: string;
  blocks: JsonColumn;
  enabled: BoolColumn;
  isBuiltinCopy: BoolColumn;
  updatedBy: Id | null;
  createdAt: Ts;
  updatedAt: Ts;
  /** template | campaign */
  kind: string;
  /** transactional | lifecycle | marketing */
  category: string;
  /** Which starter minted the family; NULL for blank and built-in documents. */
  starter: string | null;
  needsTranslation: BoolColumn;
  /** When the assistant last wrote this mail, while no person has looked at it since; NULL otherwise. */
  assistantWroteAt: Ts | null;
  /** Delete is archive. */
  archivedAt: Ts | null;
  preheader: string;
  /** NULL reads as '' (MySQL forbids a DEFAULT on text). */
  footer: string | null;
  /** `EmailBrand`; NULL = workspace defaults. */
  brand: JsonColumn | null;
  /** `EmailAttachment[]`; NULL reads as []. */
  attachments: JsonColumn | null;
  createdBy: Id | null;
  /** The app that shipped the template (wave 0042); NULL for the operator's and the built-ins. */
  managedBy: string | null;
  /** The install that shipped it (wave 0076). */
  installId: ColumnType<Id | null, Id | null | undefined, Id | null>;
  /** `all` | `chosen` (wave 0075): the workspaces whose lists show it. Never stops a send. */
  shownIn: ColumnType<string, string | undefined, string>;
  /** The hash of what the app shipped; a row that no longer hashes to it was edited. */
  contentHash: string | null;
  /** "Send as" (wave 0080): NULL = by the record's workspace, `server`, or a workspace id. One value per key. */
  sendAs: ColumnType<string | null, string | null | undefined, string | null>;
}

/** An app's or an operator's text-message template, one row per key and language (wave 0120). */
export interface AdminiumTextTemplatesTable {
  key: string;
  locale: string;
  name: string;
  body: string;
  enabled: BoolColumn;
  /** The app that shipped it; NULL for the operator's. */
  managedBy: ColumnType<string | null, string | null | undefined, string | null>;
  installId: ColumnType<Id | null, Id | null | undefined, Id | null>;
  /** The hash of what the app shipped; a row that no longer hashes to it was edited. */
  contentHash: ColumnType<string | null, string | null | undefined, string | null>;
  updatedBy: Id | null;
  createdAt: Ts;
  updatedAt: Ts;
}

/** Saved reusable email blocks, workspace-wide. */
export interface AdminiumEmailBlocksTable {
  id: Id;
  name: string;
  /** One `{ id, block, data, style }` record. */
  block: JsonColumn;
  createdBy: Id | null;
  createdAt: Ts;
  updatedAt: Ts;
}

/** One row per campaign send; its recipients are `adminium_email_sends` rows (wave 0067). */
export interface AdminiumEmailRunsTable {
  id: Id;
  /** NULL once the campaign is deleted: the run and its send log stay (wave 0067). */
  templateId: Id | null;
  /** scheduled | running | sent | failed | cancelled */
  status: string;
  /** `EmailAudience` */
  audience: JsonColumn;
  scheduledAt: Ts;
  startedAt: Ts | null;
  finishedAt: Ts | null;
  total: number;
  sent: number;
  failed: number;
  skipped: number;
  /** ≤100 `{ to, error }` records. */
  failures: JsonColumn | null;
  jobId: Id | null;
  createdBy: Id | null;
  createdAt: Ts;
  updatedAt: Ts;
  /** Wave 0067. At most this many an hour; NULL = as fast as the mail server allows. */
  ratePerHour: number | null;
  /** running | paused | stopped | done; NULL on a run made before wave 0067. */
  state: string | null;
  /** marketing | service, filled by later work. */
  mailClass: string | null;
  /** consent | existing-customers, filled by later work. */
  basis: string | null;
  /** The frozen content (`adminium_email_run_contents`) the run sends. */
  contentId: Id | null;
  /** Wave 0069. Whether the run counts clicks (signed links); off unless its sender switched it on. */
  trackClicks: BoolColumn;
}

/**
 * The AUTHORED invoice source behind `/invoices` (wave 0027): one row per
 * template or invoice, the same envelope in `body`. Not the render register
 * (`adminium_documents`, — a later wave). `(topic, lang)` names one member of
 * a language family; `position` is the manager's sort key; `origin_id` is a
 * soft ref with no FK.
 */
/**
 * The operator's answer to "which columns of which table make one of these
 * documents". Generated in Studio from the provider's own
 * `describe(kind)`, so the slot ids inside `mapping` are the PROVIDER's
 * vocabulary and this table never has an opinion about them.
 */
export interface AdminiumDocumentProfilesTable {
  id: Id;
  /** SOFT ref to `manifests.manifestKey` — no FK, so uninstall cannot cascade. */
  addOnKey: string;
  /** The provider's kind: `invoice`, `receipt`, `label-sheet`. */
  kind: string;
  name: string;
  connectionId: Id;
  /** Qualified source name, e.g. `public.orders`. */
  table: string;
  /** `{ slotId → {column} | {ref, column} | {collection: {...}} }`. */
  mapping: JsonColumn;
  /** Prefix, paper, formats, locale. */
  options: JsonColumn;
  /** `{event, when?}` or NULL when nothing fires this profile. */
  trigger: JsonColumn | null;
  /** `{store, email?, writeBack?}`. */
  deliver: JsonColumn;
  enabled: BoolColumn;
  createdBy: Id | null;
  createdAt: Ts;
  updatedAt: Ts;
  /** The app whose install made this profile (wave 0044); NULL for an operator's own. */
  ownerApp: string | null;
  /** The column a document's lines are listed by (wave 0044). */
  orderBy: string | null;
  /** The install of the add-on that renders it (wave 0076). */
  installId: ColumnType<Id | null, Id | null | undefined, Id | null>;
}

/**
 * THE REGISTER: what was ISSUED, frozen.
 *
 * Not `adminium_invoice_documents`, which holds what a person typed and can
 * edit again. A row here carries the whole `subject` it was rendered from, so
 * a document stays what it was after the source row is edited, archived or
 * deleted — which is the only behaviour an issued document can have.
 */
export interface AdminiumDocumentsTable {
  id: Id;
  /** SET NULL, never CASCADE — a deleted profile must not unmake a document. */
  profileId: Id | null;
  addOnKey: string;
  kind: string;
  connectionId: Id | null;
  /** The full `RecordRef`; NULL for a request-shaped intent. */
  entity: JsonColumn | null;
  /** Denormalised from `entity` for the index (the 0016 pattern). */
  entityTable: string | null;
  entityId: string | null;
  /** The frozen `DocumentSubject`. */
  subject: JsonColumn;
  /** NULL until a render succeeds and the CAS claims one. */
  number: string | null;
  fileId: Id | null;
  htmlFileId: Id | null;
  /** The file for programs beside an original: an e-invoice's XML (0296). */
  xmlFileId: ColumnType<Id | null, Id | null | undefined, Id | null>;
  locale: string;
  format: string;
  /** rendered | failed | voided | skipped */
  status: string;
  error: string | null;
  /** sent | pending-review | not-sent:smtp-unconfigured | not-sent:no-email | skipped */
  delivery: string | null;
  sentAt: Ts | null;
  /** Soft ref — a job row is pruned long before the document is. */
  jobId: Id | null;
  requestedBy: Id | null;
  /** user | system | api-key */
  actorKind: string;
  /** `{column, value}`, stamped LAST for an intent row. */
  claim: JsonColumn | null;
  renderedAt: Ts | null;
  voidedAt: Ts | null;
  voidReason: string | null;
  createdAt: Ts;
  /** Profile, row, a hash of its values and any period: a render to reuse (wave 0044). */
  reuseKey: string | null;
  /** The install of the add-on that rendered it (wave 0076). */
  installId: ColumnType<Id | null, Id | null | undefined, Id | null>;
  /** The one original of an issued row: the row, the kind and what it was issued as, by a digest; UNIQUE (wave 0293). */
  originalKey: ColumnType<string | null, string | null | undefined, string | null>;
  /** What kind of original (`zugferd`, `pdf`); it stays when the key is let go of (wave 0293). */
  originalFormat: ColumnType<string | null, string | null | undefined, string | null>;
  originalProfile: ColumnType<string | null, string | null | undefined, string | null>;
  /** Which row an original belongs to, by what a row made again under the same id does not share with it (wave 0294). */
  originalRow: ColumnType<string | null, string | null | undefined, string | null>;
  /** When its keeping time ended, and its files and what it printed were deleted (wave 0294). */
  clearedAt: ColumnType<Ts | null, Ts | null | undefined, Ts | null>;
}

/** What an original that is still to be made is made from, as it stood when its row was issued (wave 0294). */
export interface AdminiumOriginalDuesTable {
  id: Id;
  /** The key its original will have; UNIQUE. */
  dueKey: string;
  profileId: Id;
  kind: string;
  connectionId: Id;
  /** The full `RecordRef`. */
  entity: JsonColumn;
  entityTable: string;
  entityId: string;
  /** As `original_row` of a document. */
  entityRow: string | null;
  number: string;
  frozen: string | null;
  /** writing | waiting | held | failed */
  state: string;
  attempts: number;
  nextAt: Ts;
  error: string | null;
  createdAt: Ts;
}

/** The number an original is being made under: one row at a time (wave 0297). */
export interface AdminiumOriginalNumbersTable {
  /** The digest of the number and of the tables that share its series. */
  claimKey: string;
  /** The digest of the row it is made of. */
  holder: string;
  /** This one hold: another each time the number is taken up anew. */
  token: string;
  madeAt: Ts;
}

/**
 * The number source, claimed by compare-and-set. `key` is a profile id, or
 * `<addOnKey>:<kind>:<connectionId>` for a profile-less intent.
 */
export interface AdminiumDocumentSequencesTable {
  key: string;
  next: number;
  updatedAt: Ts;
}

/**
 * An add-on's own NON-SECRET values — the settings panel's store.
 *
 * A secret never lands here: it belongs in 0021's encrypted credentials
 * table, and the repo refuses a key the manifest marks `secret` so a mistake
 * at the route layer cannot put one in a table read back in clear.
 */
export interface AdminiumAddOnSettingsTable {
  /** PK; the install (wave 0076), FK CASCADE. */
  manifestId: Id;
  /** The install's key, for reading; never the key the row is found by. */
  addOnKey: string;
  values: JsonColumn;
  updatedBy: Id | null;
  updatedAt: Ts;
}

export interface AdminiumInvoiceDocumentsTable {
  id: Id;
  /** template | invoice */
  kind: string;
  name: string;
  /** draft | sent | paid | live | overdue — the comp's five, shared by both kinds. */
  status: string;
  /** recurring | services | receipts | sales | logistics | other */
  topic: string;
  /** en | de | fr | es | pt | ja */
  lang: string;
  /** Denormalised from `body.number`. */
  number: string;
  /** Which starter minted it; NULL for blank documents. */
  starter: string | null;
  /** The template an invoice was built from; no FK on purpose. */
  originId: Id | null;
  position: number;
  /** The envelope (`InvoiceBody` on the server). */
  body: JsonColumn;
  /** `InvoiceSummary` — the card facts, written on every save. */
  summary: JsonColumn;
  createdBy: Id | null;
  createdAt: Ts;
  updatedAt: Ts;
  /** `all` | `chosen` (wave 0075): the workspaces whose lists show it. */
  shownIn: ColumnType<string, string | undefined, string>;
}

/** The authored report source behind `/report-builder`. */
export interface AdminiumReportDocumentsTable {
  id: Id;
  /** template | report */
  kind: string;
  name: string;
  /** draft | sent | live — the comp's three, shared by both kinds. */
  status: string;
  /** Which starter minted it; NULL for blank documents. */
  starter: string | null;
  /** The template a report was built from; no FK on purpose. */
  originId: Id | null;
  position: number;
  /** The envelope (`ReportBody` on the server) — header plus a block ARRAY. */
  body: JsonColumn;
  /** `ReportSummary` — the card facts, written on every save. */
  summary: JsonColumn;
  createdBy: Id | null;
  createdAt: Ts;
  updatedAt: Ts;
  /** `all` | `chosen` (wave 0075): the workspaces whose lists show it. */
  shownIn: ColumnType<string, string | undefined, string>;
}

/**
 * Runtime locale registry. SPARSE: a built-in locale has a row only when an
 * admin deviates from the compiled defaults, and on such a row only
 * `enabled`/`sortOrder` are writable (the rest are read from the compiled
 * registry). Custom locales carry the full record.
 */
export interface AdminiumLocalesTable {
  id: Id;
  locale: string;
  isBuiltin: BoolColumn;
  enabled: BoolColumn;
  sortOrder: number;
  english: string | null;
  native: string | null;
  /** 'ltr' | 'rtl' — custom locales only. */
  dir: string | null;
  /** latin | arabic | cjk — custom locales only. */
  fontHint: string | null;
  /** Real BCP-47 tag a custom locale borrows Intl behaviour from. */
  intlTag: string | null;
  pluralCategories: JsonColumn | null;
  /** A model's unapproved drafts are shown to customers in this language. */
  aiDrafts: ColumnType<boolean | 0 | 1, boolean | 0 | 1 | undefined, boolean | 0 | 1>;
  updatedBy: Id | null;
  createdAt: Ts;
  updatedAt: Ts;
}

/**
 * Sparse UI-string override overlay; unique (scope, locale,
 * namespace, key). No row = built-in; row with text = override; row
 * with '' = deliberately blank.
 */
/** A string column with a default in the database: optional on insert. */
export type DefaultedString = ColumnType<string, string | undefined, string>;

export interface AdminiumTranslationsTable {
  id: Id;
  /** Whose words: `workspace` (the core), `app:<key>`, `addon:<key>`, `skin:<key>`, `kit:legal`. */
  scope: DefaultedString;
  /** The install's grant key (`shop`, `shop~b`); `''` is every install, and every core word. */
  install: DefaultedString;
  locale: string;
  namespace: string;
  key: string;
  value: string;
  /** en-US source this override was authored against (staleness badge). */
  sourceText: string | null;
  /** Who wrote it: `person`, `ai`, `import`, `accepted`, `instance`. */
  origin: DefaultedString;
  /** The fill run that wrote it; null for every other writer. */
  runId: Id | null;
  approvedBy: Id | null;
  approvedAt: Ts | null;
  /** When an update of the package stopped using the key. */
  unusedSince: Ts | null;
  updatedBy: Id | null;
  createdAt: Ts;
  updatedAt: Ts;
}

/** One fill of one language of one package by a model. */
export interface AdminiumTranslationRunsTable {
  id: Id;
  scope: string;
  install: string;
  locale: string;
  connectionId: Id | null;
  model: string | null;
  capTokens: number;
  reservedTokens: number;
  spentIn: number;
  spentOut: number;
  /** `queued`, `running`, `paused`, `done`, `cancelled`, `failed`. */
  status: string;
  failedKeys: JsonColumn | null;
  startedBy: Id | null;
  createdAt: Ts;
  updatedAt: Ts;
  finishedAt: Ts | null;
  /** The batch job at the head of the run's chain: only it may work on the run. */
  jobId: Id | null;
  /** The run's working state (words to fill, written, needing a person, terms); read and written whole. */
  detail: JsonColumn | null;
}

/** A package's words: the version a browser caches them by, and how long they are kept after its last install. */
export interface AdminiumTranslationScopesTable {
  scope: string;
  version: number;
  keptUntil: Ts | null;
  updatedAt: Ts;
}

/** An outbound webhook subscription. */
export interface AdminiumWebhooksTable {
  id: Id;
  name: string;
  url: string;
  secretEncrypted: string;
  events: JsonColumn;
  enabled: BoolColumn;
  createdBy: Id | null;
  createdAt: Ts;
  updatedAt: Ts;
}

/** One delivery attempt of one webhook, with its response. */
export interface AdminiumWebhookDeliveriesTable {
  id: Id;
  webhookId: Id;
  event: string;
  payload: JsonColumn;
  attempt: number;
  success: BoolColumn;
  statusCode: number | null;
  responseMs: number | null;
  error: string | null;
  createdAt: Ts;
}

/** Feature flags, evaluated per workspace. */
export interface AdminiumFeatureFlagsTable {
  id: Id;
  key: string;
  name: string;
  description: string | null;
  environments: JsonColumn;
  createdBy: Id | null;
  createdAt: Ts;
  updatedAt: Ts;
}

/** installed micro-SaaS modules. */
export interface AdminiumManifestsTable {
  id: Id;
  manifestKey: string;
  version: string;
  /** marketplace | file */
  source: string;
  manifest: JsonColumn;
  /**
   * 17 defers licences BY NAME, so nothing reads or writes this. Shipped in
   * 0006 and left in place by 0020 rather than dropped: it is empty, and
   * dropping a column is the one thing a migration cannot take back.
   */
  licenseKeyEncrypted: string | null;
  connectionId: Id | null;
  /** installed | disabled | error */
  status: string;
  /** app | add-on (`@adminium/manifest` MANIFEST_KINDS). Added by 0020. */
  kind: string;
  /**
   * `sha512-<base64>` of the copy held in the storage destination, or NULL when
   * no copy is held — no destination configured, or a row predating 0037.
   *
   * The destination's own listing cannot stand in for this: it is not a record
   * of what was installed, so a pruned or edited bucket would be obeyed rather
   * than detected. Added by 0037.
   */
  packageIntegrity: string | null;
  /**
   * The `adminium_files` row holding that copy (`kind = 'package'`, which keeps
   * it out of the upload sweep). NULL exactly when `packageIntegrity` is.
   * Added by 0037.
   */
  packageFileId: Id | null;
  /** `{defs, on}`: the parts of the app and the owner's switch for each (wave 0058); null for an app with none. */
  modules: JsonColumn | null;
  /**
   * The database this install is for — its connection id — or `server` for
   * an add-on kept once per server (wave 0076). Unique with the key.
   */
  scopeKey: string;
  /**
   * `''` = the bare addresses (`/a/<key>`, `/apps/<key>/<side>/`, the bare
   * grants); otherwise the slug a later install was given, never changed
   * (wave 0076). Unique with the key.
   */
  instanceSlug: string;
  installedBy: Id | null;
  installedAt: Ts;
  updatedAt: Ts;
  /**
   * The owner's own copy (wave 0159): `{ app?, customer? }`, each saying who
   * made it, when and from which version, and for the customer screens the
   * build that serves them. Null while the install follows its publisher.
   * Read with `readAppFork`.
   */
  fork: ColumnType<unknown, string | null | undefined, string | null>;
}

/**
 * Which host apps an installed add-on is attached to, and whether it is on for
 * each (as amended, O3 resolved to a join table — see `0020`'s header).
 *
 * `attached_to` holds the HOST's `manifest_key` by value rather than by FK: a
 * generated app is not necessarily a row in `adminium_manifests` (only an
 * INSTALLED micro-SaaS is), so an FK here would refuse the ordinary case.
 */
export interface AdminiumManifestAttachmentsTable {
  id: Id;
  manifestId: Id;
  /** The host app's `manifest_key`. */
  attachedTo: string;
  /** The host install (wave 0076); `''` while that key is not installed. */
  hostInstall: ColumnType<string, string | undefined, string>;
  /** `crosses` (wave 0076): found joining two databases at the upgrade; only a server-wide add-on may. */
  flag: ColumnType<string | null, string | null | undefined, string | null>;
  /** NULL = enabled on this host; epoch ms when it was switched off. */
  disabledAt: Ts | null;
  createdAt: Ts;
}

/**
 * The secret a connected add-on was given — one row per connected add-on, never
 * per attachment (see `0021`'s header).
 *
 * `payload` is AES-256-GCM ciphertext over the whole envelope; `expiresAt` and
 * `scopes` sit outside it because deciding whether to refresh must not require
 * decrypting a token. Deleted on disconnect, which keeps every table the add-on
 * brought.
 */
export interface AdminiumAddOnCredentialsTable {
  id: Id;
  manifestId: Id;
  /** api-key | oauth2 */
  kind: string;
  /** AES-256-GCM ciphertext. Never logged, never served to a browser. */
  payload: string;
  expiresAt: Ts | null;
  scopes: JsonColumn | null;
  /** The provider refused this install's client (wave 0100): the install's state, not each person's. */
  refusedCode: string | null;
  refusedAt: Ts | null;
  createdAt: Ts;
  updatedAt: Ts;
}

/** One person's outside account on an add-on install (wave 0100). Tokens are sealed in `payload`. */
export interface AdminiumConnectedAccountsTable {
  id: Id;
  manifestId: Id;
  connectionId: string;
  tableName: string;
  rowKey: string;
  subject: string;
  address: string | null;
  /** AES-256-GCM ciphertext. NULL after an export or a restore under another secret. */
  payload: string | null;
  expiresAt: Ts | null;
  refreshExpiresAt: Ts | null;
  scopes: JsonColumn | null;
  state: string;
  stateSince: Ts;
  version: number;
  leaseUntil: Ts | null;
  connectedAt: Ts;
  updatedAt: Ts;
}

/** One connected calendar's sync state (wave 0102). */
export interface AdminiumCalendarSyncTable {
  accountId: Id;
  connectionId: string;
  bookingTable: string;
  calendarId: string | null;
  calendarName: string | null;
  readCalendars: JsonColumn | null;
  countAllDay: boolean | number;
  detail: string;
  ownCursor: string | null;
  readStartedAt: Ts | null;
  lastSyncedAt: Ts | null;
  nextPollAt: Ts;
  noticeAt: Ts | null;
  connectingSince: Ts | null;
  holdUntil: Ts | null;
  staleDroppedAt: Ts | null;
  calendarLostAt: Ts | null;
  calendarLostCount: number;
  paused: string | null;
  calendarLeaseUntil: Ts | null;
  busyHash: string | null;
  silentToldAt: Ts | null;
  lastError: string | null;
  updatedAt: Ts;
}

/** The event mirror (wave 0102): the provider's id and a hash, never a title. */
export interface AdminiumCalendarEventsTable {
  id: Id;
  accountId: Id;
  connectionId: string;
  tableName: string;
  rowKey: string;
  generation: number;
  remoteId: string | null;
  etag: string | null;
  appliedHash: string | null;
  startAt: Ts | null;
  endAt: Ts | null;
  detail: string | null;
  tries: number;
  lastError: string | null;
  updatedAt: Ts;
}

/** A row whose calendar events may be out of date (wave 0102). */
export interface AdminiumCalendarDirtyTable {
  id: Id;
  connectionId: string;
  tableName: string;
  rowKey: string;
  markedAt: Ts;
  mark: number;
}

/** A push channel (wave 0102). The secret is sealed. */
export interface AdminiumCalendarChannelsTable {
  id: Id;
  accountId: Id;
  provider: string;
  target: string;
  state: string;
  secretSealed: string;
  remoteChannelId: string | null;
  resourceId: string | null;
  address: string;
  expiresAt: Ts;
  lastNoticeAt: Ts | null;
  createdAt: Ts;
}

/** A clash told or kept (wave 0102), keyed on the clipped overlap. */
export interface AdminiumCalendarClashesTable {
  id: Id;
  connectionId: string;
  tableName: string;
  rowKey: string;
  overlapStart: Ts;
  overlapEnd: Ts;
  toldAt: Ts | null;
  keptAt: Ts | null;
  keptBy: string | null;
}

/** A one-time connect link (wave 0100): its hash, what it may connect, until when. */
export interface AdminiumConnectLinksTable {
  id: Id;
  connectionId: string;
  tableName: string;
  rowKey: string;
  providers: JsonColumn;
  purpose: string;
  tokenHash: string;
  createdBy: string | null;
  /** Wave 0103: a digest of the address on the row when the link was made. */
  addressDigest: string | null;
  expiresAt: Ts;
  createdAt: Ts;
}

/** A sign-in in progress (wave 0100). Never holds the client secret. */
export interface AdminiumOauthFlowsTable {
  id: Id;
  stateHash: string;
  nonceHash: string;
  manifestId: Id;
  connectionId: string;
  tableName: string;
  rowKey: string;
  linkId: string;
  verifierSealed: string;
  redirectUri: string;
  expiresAt: Ts;
  createdAt: Ts;
}

/** drives the sidebar "what's new" badge. PK user_id. */
export interface AdminiumChangelogSeenTable {
  userId: Id;
  version: string;
  seenAt: Ts;
}

/**
 * The scope document.
 *
 * One row per (connection, side) the operator publishes. `document` holds the
 * resources, their logical refs, the `expose` allow-list and the mandatory
 * predicate; it is re-validated by `compileScope` on every read from disk and
 * never trusted.
 */
export interface AdminiumPublicScopesTable {
  id: Id;
  connectionId: Id;
  /** `staff` | `customer` — the `frontends[]` side this scope serves. */
  side: string;
  name: string;
  /**
   * IANA zone. A COLUMN rather than a `document` field because the serializer
   * needs it without parsing the whole document first.
   */
  timezone: string;
  document: string;
  /** Manifest key this was seeded from, or null when authored in Studio. */
  proposedFromManifest: string | null;
  /**
   * The key whose grants this document was compiled from, or null for a
   * scope an operator wrote by hand. No foreign key, by design (wave 0038).
   */
  derivedForKey: Id | null;
  createdBy: Id | null;
  createdAt: Ts;
  updatedAt: Ts;
}

/**
 * The publishable key.
 *
 * Separate from `adminium_api_keys` on two load-bearing properties: the secret
 * is re-readable (it lives in a public bundle and must survive a rebuild), and
 * a token from this table is never an `RbacPrincipal`, which is what makes it
 * inert on every other route by construction.
 */
export interface AdminiumPublicKeysTable {
  id: Id;
  name: string;
  /** Display fragment, e.g. `adm_pub_4f2a91cd`. */
  prefix: string;
  tokenHash: string;
  /** AES-GCM envelope — the re-readable copy. Never leaves the server as-is. */
  tokenEncrypted: string;
  scopeId: Id;
  side: string;
  /**
   * Manifest key of the hosted app surface this key is bound to, or null for a
   * key that serves no hosted surface (standalone builds, integrations). Read
   * by the `surface-config.json` route to pick the newest live customer key
   * for an app; never a principal, like the key itself.
   */
  appKey: string | null;
  /** JSON string array narrowing `ADMINIUM_PUBLIC_API_ORIGINS`; `[]` = no narrowing. */
  origins: string;
  /**
   * JSON `{ endpointId: Method[] }` — what the key was granted, or
   * null for a key bound to a hand-written scope. The repo reads it back as
   * text on every store.
   */
  access: string | null;
  /** `browser` (`adm_pub_`, re-readable) | `server` (`adm_srv_`, hash only). */
  kind: string;
  /**
   * Which of an app's browser keys this is (wave 0042): `customer` for the
   * public side, or the name the manifest gave a second one (`kiosk`).
   */
  purpose: string;
  /** JSON `{appKey, roleSlug}`: every request must also carry that staff member's session. */
  requiresStaff: string | null;
  /** JSON `{table, column}`: a bool in the app's settings row that switches the key off. */
  enabledBy: string | null;
  /** The key's budget a minute at its app's peak (wave 0048); null for Adminium's own. */
  peakReads: number | null;
  peakWrites: number | null;
  /** JSON `[{ address, seats, label }]`: the addresses a class sits behind, each counted as that many visitors (wave 0216). */
  classrooms: ColumnType<string | null, string | null | undefined, string | null>;
  expiresAt: Ts | null;
  revokedAt: Ts | null;
  lastUsedAt: Ts | null;
  createdBy: Id | null;
  createdAt: Ts;
  updatedAt: Ts;
  /** The app key that created it at install (wave 0039); null when an operator did. */
  managedBy: string | null;
  /** The install that created it (wave 0076). */
  installId: ColumnType<Id | null, Id | null | undefined, Id | null>;
}

/**
 * The end-customer session.
 *
 * There is deliberately no `userId`: an end customer is not an
 * `adminium_users` row, and this table is the whole of what a claimed customer
 * is. `grants` is stored RESOLVED so editing a scope cannot retroactively widen
 * a session already in someone's browser.
 */
export interface AdminiumPublicSessionsTable {
  id: Id;
  keyId: Id;
  tokenHash: string;
  grants: string;
  expiresAt: Ts;
  createdAt: Ts;
  lastSeenAt: Ts | null;
  /** `lookup` | `verified` (wave 0042): whether an emailed code was typed back. */
  level: string;
  /** `claim` | `account`. */
  kind: string;
  /** What the session is about — for a claim, the claimed row. */
  subject: string | null;
  /** When the session was ended before its expiry (wave 0046): signed out everywhere, or forgotten. */
  endedAt: Ts | null;
  /** `elsewhere` | `forgotten`, with `endedAt`. */
  endedReason: string | null;
  /** The customer surface it was opened on (wave 0157); null is surface one, `main`. */
  surface?: string | null;
  /** The remembered device that minted it (wave 0225, LA13); null for a session opened by a sign-in. */
  deviceId?: string | null;
}

/**
 * A device its person asked to keep signed in on (wave 0225, LA13). Its token
 * only mints short sessions and is replaced on every use; the one it replaced
 * presented again after a short grace ends the device (`reused`).
 */
export interface AdminiumPublicDevicesTable {
  id: Id;
  keyId: Id;
  tokenHash: string;
  previousHash: string | null;
  rotatedAt: Ts | null;
  /** The resolved claim, as a session's. */
  grants: string;
  subject: string;
  surface: string | null;
  label: string | null;
  idleMs: number;
  /** Never past: its sign-in plus the limit. */
  capAt: Ts;
  expiresAt: Ts;
  createdAt: Ts;
  lastUsedAt: Ts;
  endedAt: Ts | null;
  /** `elsewhere` | `forgotten` | `ended` | `reused`, with `endedAt`. */
  endedReason: string | null;
}

/** A row of an app that is on an add-on's row another one had made (wave 0288). */
export interface AdminiumSharedRowsTable {
  /** The add-on's row and this source, by their digest. */
  id: string;
  rowId: string;
  sourceTable: string;
  sourceKey: string;
  handedAt: Ts;
}

/** A move that gives money back, until its refund is under way (wave 0289). */
export interface AdminiumRefundNotesTable {
  /** The record, by its digest: one row each. */
  id: string;
  /** The move that wrote the row: a later one of the same record has another. */
  token: string;
  connectionId: string;
  tableName: string;
  rowKey: string;
  fromState: string;
  toState: string;
  /** `refund` | `owed` | `later`. */
  verdict: string;
  amount: string | null;
  /** The payments still to be seen to, a JSON list of their ids; null for all. */
  waitsFor: ColumnType<unknown, string | null, string | null>;
  movedAt: Ts;
}

/** The customer surface a row was made through (wave 0158), when not surface one. */
export interface AdminiumRowSurfacesTable {
  connectionId: Id;
  tableRef: string;
  rowKey: string;
  surface: string;
  createdAt: Ts;
}

/**
 * One address invited to a customer surface's group (wave 0157), per install.
 * `addressHash` is the keyed hash a customer's session carries once it proved
 * that mailbox; the public API reads it on every request of a group's surface.
 */
export interface AdminiumSurfaceMembersTable {
  id: Id;
  installId: Id;
  surface: string;
  addressHash: string;
  email: string;
  invitedBy: Id | null;
  invitedAt: Ts;
}

/**
 * A public endpoint someone decided on (wave 0038): saved in the builder, or
 * granted to a key. An endpoint nobody touched is computed from the schema and
 * never stored. `definition` is text so it reads back byte for byte.
 */
export interface AdminiumPublicEndpointsTable {
  id: Id;
  connectionId: Id;
  ref: string;
  /** `generated` | `custom`. */
  origin: string;
  definition: string;
  createdBy: Id | null;
  createdAt: Ts;
  updatedAt: Ts;
  /** The app key that created it at install (wave 0039); null when an operator did. */
  managedBy: string | null;
  /** The install that created it (wave 0076). */
  installId: ColumnType<Id | null, Id | null | undefined, Id | null>;
}

/**
 * One table an installed app uses on one connection (wave 0039): its short
 * name, the real table it resolved to, and whether this install created it.
 */
export interface AdminiumAppTablesTable {
  id: Id;
  appKey: string;
  /** SET NULL on uninstall; a reinstall re-attaches by `appKey`. */
  manifestId: Id | null;
  connectionId: Id;
  ref: string;
  tableName: string;
  schemaName: string | null;
  owned: BoolColumn;
  /** `pending | created | adopted | shared | released | dropped`. */
  state: string;
  /** `app | sample-ledger`. */
  role: string;
  prefix: string | null;
  shape: string | null;
  /** JSON array of the column rules the installer wrote. */
  rules: JsonColumn | null;
  /** `<addOn>/<shape>@<version>#<part>` for a table built on an add-on's shape (wave 0044). */
  builtOn: string | null;
  /** JSON array of the column names the shape owns (wave 0044). */
  shapeColumns: string | null;
  /** The part of its app the table belongs to (wave 0058). */
  module: string | null;
  createdAt: Ts;
  updatedAt: Ts;
  releasedAt: Ts | null;
  /** The last uninstall whose dropped rows a later start looked for old receipts of (wave 0283). */
  receiptsLookedAt: ColumnType<number | null, number | null | undefined, number | null>;
}

/** Hourly request counts per key and ref (wave 0038). No foreign key, by design. */
export interface AdminiumPublicRequestStatsTable {
  keyId: Id;
  ref: string;
  /** Start of the hour, epoch ms. */
  bucket: Ts;
  requests: number;
  errors: number;
}

/** The public surface's one-row revision (wave 0038), `id = 'public'`. */
export interface AdminiumPublicApiStateTable {
  id: string;
  revision: number;
  updatedAt: Ts;
}

/** One-time challenge for the `email-code` tier. */
export interface AdminiumPublicChallengesTable {
  id: Id;
  keyId: Id;
  ref: string;
  /** Hashed, not stored plain — a challenge table is otherwise a customer address list. */
  destinationHash: string;
  codeHash: string;
  /** On the row, not in the in-process limiter, so the bound survives a restart. */
  attempts: number;
  consumedAt: Ts | null;
  expiresAt: Ts;
  createdAt: Ts;
  /** The session the code belongs to (wave 0042). */
  sessionId: Id | null;
  /** `verify` | `email-change`. */
  purpose: string;
  /** An `email-change` challenge's new address, encrypted until it is confirmed. */
  newDestinationEnc: string | null;
  /** The claimed row the code was sent for, so the caps count per person. */
  subject: string | null;
  /** Set when the desk lifts the lock; a cleared row no longer counts toward it. */
  clearedAt: Ts | null;
  /** A sign-in link's token, as its SHA-256 (wave 0044); NULL for a code alone. */
  tokenHash: string | null;
  /** The customer surface a sign-in link was asked for (wave 0157); null is surface one, `main`. */
  surface?: string | null;
}

/** An installed app's outbox (wave 0042), its table names made real. */
export interface AdminiumAppOutboxesTable {
  id: Id;
  appKey: string;
  manifestId: Id;
  connectionId: Id;
  /** JSON text of the definition. */
  definition: string;
  scannedAt: Ts | null;
  createdAt: Ts;
  updatedAt: Ts;
}

/** A human check's proof, used once (wave 0042). The id IS the proof's id. */
export interface AdminiumPublicProofsTable {
  id: string;
  keyId: Id;
  purpose: string;
  expiresAt: Ts;
  createdAt: Ts;
}

// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// wave 0034 — project files
// ---------------------------------------------------------------------------

/**
 * What this instance last applied from a project folder, one row per file
 * (`pages/<slug>.json`, `schema/<database>.json`). See migration 0034.
 */
export interface AdminiumProjectFilesTable {
  /** The file path inside the project, with `/`. */
  path: string;
  /** Hash of the version last applied or written; `''` when none was agreed on. */
  hash: string;
  appliedAt: Ts;
  /** When this server first noticed its copy differs from `hash`; NULL while they agree. */
  serverEditedAt: Ts | null;
  /** Hash of this server's copy at that time, or `deleted`; NULL while they agree. */
  serverHash: string | null;
}

// ---------------------------------------------------------------------------
// wave 0049 — apps a project folder carries
// ---------------------------------------------------------------------------

/**
 * What this instance last applied of an app under a project's `apps/<key>/`.
 * See migration 0049.
 */
export interface AdminiumProjectAppsTable {
  appKey: string;
  /** Hash of the manifest last applied in full; NULL before the first. */
  appliedHash: string | null;
  appliedAt: Ts | null;
  /** `{ stage, message, hash }` when the newest manifest was not applied. */
  failure: JsonColumn | null;
  /** `{ hash, changes }`: a removal that would lose data, waiting for an answer. */
  removals: JsonColumn | null;
  /** The manifest whose removal was answered "keep the data". */
  declinedHash: string | null;
  updatedAt: Ts;
}

// ---------------------------------------------------------------------------
// wave 0035 — option lists
// ---------------------------------------------------------------------------

/**
 * A named set of answers a column accepts. Referenced by `key`,
 * never by id, because a `column.options` rule travels in a project file and
 * plan 49's gate refuses an instance id in one.
 */
export interface AdminiumOptionListsTable {
  id: string;
  /** The slug a rule names, unique in the workspace. */
  key: string;
  name: string;
  /** JSON `[{ value, label?, tone?, description? }]`, in the order they render. */
  items: string;
  /** `custom`, or `copy:<builtin key>` for an editable copy of a built-in. */
  origin: string;
  createdAt: Ts;
  updatedAt: Ts;
}

// ---------------------------------------------------------------------------
// wave 0036 — the page assistant
// ---------------------------------------------------------------------------

/**
 * One open assistant modal. See migration 0036 for why these are rows and why
 * nothing lists them.
 */
export interface AdminiumAssistantSessionsTable {
  id: Id;
  /** `email` | `invoice-template` | `invoices` | `report`. */
  context: string;
  /** `{ documentId?, tab?, connectionIds[] }` — what the page was showing. */
  host: JsonColumn;
  /** The editor page's on-screen, unsaved document; NULL from a manager. */
  draft: JsonColumn | null;
  provider: string | null;
  model: string | null;
  tokensIn: number;
  tokensOut: number;
  /** `open` | `closed`. */
  status: string;
  createdBy: Id | null;
  createdAt: Ts;
  updatedAt: Ts;
  closedAt: Ts | null;
  /** `modal` (one window, closed with it) or `panel` (the conversation that stays open across pages) (0052). The column's default is `modal`. */
  kind: ColumnType<string, string | undefined, string>;
}

/** One exchange inside a session: what was asked, what ran, what came back. */
/** What a person has used of the assistant on one UTC day (0053). Added to, never rewritten. */
export interface AdminiumAssistantUseTable {
  userId: Id;
  /** The UTC day, `YYYY-MM-DD`. */
  day: string;
  tokens: ColumnType<number, number | undefined, number>;
  turns: ColumnType<number, number | undefined, number>;
  voiceSeconds: ColumnType<number, number | undefined, number>;
  /** Pictures made with AI this day. */
  picturesMade: ColumnType<number, number | undefined, number>;
}

/** Pictures made with AI by everybody, one row a UTC day. */
/** Where a signed-in person stopped in a film (wave 0217): one row per key, person, entry, row and column. */
export interface AdminiumMediaPositionsTable {
  id: Id;
  keyId: string;
  /** A hash of the session's claim: the row it names, never an address. */
  person: string;
  ref: string;
  rowId: string;
  columnRef: string;
  seconds: number;
  durationSeconds: number | null;
  updatedAt: Ts;
}

/**
 * A film kept by a streaming video service (wave 0239): what a media column's `vid_` id names, the record it was
 * uploaded for, and the state the service last said.
 */
export interface AdminiumVideoAssetsTable {
  id: Id;
  /** The service's own name (`adminium-video`, `mux`): the contract's `provider`. */
  provider: string;
  /** The service's id for the film. */
  assetId: string;
  /** What a player plays it by; null until the service made it ready. */
  playbackId: string | null;
  /** `waiting` | `processing` | `ready` | `errored` | `deleted`. */
  state: string;
  durationMs: number | null;
  /** The service's word when it could not make the film. */
  error: string | null;
  connectionId: Id;
  /** The record it was uploaded for, as a file's own record is kept (`auditEntityKeyPart`). */
  entityTable: string;
  entityId: string;
  columnRef: string;
  title: string | null;
  createdBy: Id | null;
  /** When the daily sweep first found it in no row; null while a row holds it. */
  unusedSince: Ts | null;
  createdAt: Ts;
  updatedAt: Ts;
}

/** A streaming video service this server talks to (wave 0239): the signing key it made there, and the last usage state. */
export interface AdminiumVideoProvidersTable {
  provider: string;
  signingKeyId: string | null;
  /** The private half, sealed with this server's secret. */
  signingKeyEncrypted: string | null;
  usageMetric: string | null;
  usageState: string | null;
  usageAt: Ts | null;
  createdAt: Ts;
  updatedAt: Ts;
}

/**
 * An Adminium Studio run this server started (wave 0238): whose it is, and once a poll found it
 * done, its results as kept here (each picture or file by its file id), answered to every later poll.
 */
export interface AdminiumStudioRunsTable {
  /** Studio's id for the run. */
  id: string;
  userId: Id;
  preset: string;
  /** The app whose short table names the preset uses; null for a preset for any app. */
  appKey: string | null;
  /** The database its pictures and files are kept for. */
  connectionId: Id | null;
  /** `running` | `storing` | `done` | `failed` | `refused` | `expired`. */
  state: string;
  results: JsonColumn | null;
  fileIds: JsonColumn | null;
  notes: JsonColumn | null;
  createdAt: Ts;
  /** The poll keeping its results now (`storing`). */
  claimedAt: Ts | null;
  finishedAt: Ts | null;
}

/** What a connection's weekly timetables still have to do (wave 0240): work while `wanted` is not `done`, or on a new day. */
export interface AdminiumTimetableRunsTable {
  connectionId: Id;
  /** A new mark at every ask. */
  wanted: string;
  /** The mark the last run that finished had started with. */
  done: string | null;
  /** The venue's day of that run. */
  day: string | null;
  changedAt: Ts;
}

/** A point to check of an install (its manifest's `points`), marked as checked at a rev (wave 0245). */
export interface AdminiumPointMarksTable {
  /** The install (`adminium_manifests.id`). */
  manifestId: Id;
  point: string;
  rev: number;
  /** Who looked at it, as typed. */
  checkedBy: string;
  /** The day they did, `YYYY-MM-DD`. */
  checkedOn: string;
  note: string | null;
  markedAt: Ts;
  markedBy: Id | null;
}

/** One line from this install to one place outside (wave 0280). */
export interface AdminiumOutsideChannelsTable {
  id: Id;
  kind: string;
  remoteKey: string;
  remoteName: string;
  manifestId: string | null;
  accountId: string | null;
  mark: string;
  instanceId: string;
  origin: string | null;
  startDay: string;
  state: string;
  hold: string | null;
  holdSince: Ts | null;
  holdToldAt: Ts | null;
  holdAbout: string | null;
  trouble: string | null;
  troubleSince: Ts | null;
  troubleToldAt: Ts | null;
  notBefore: Ts;
  lease: string | null;
  leaseUntil: Ts | null;
  tickedAt: Ts | null;
  awaySince: Ts | null;
  sentAt: Ts | null;
  lookedAt: Ts | null;
  lookToldAt: Ts | null;
  /** What the last comparison of a whole month came to: counts as JSON (wave 0291). */
  compared: string | null;
  createdBy: string | null;
  createdAt: Ts;
  updatedAt: Ts;
}

/** One thing sent outside exactly once (wave 0280). Figures and a digest, never a name. */
export interface AdminiumOutsideSendsTable {
  id: Id;
  channelId: Id;
  kind: string;
  source: string;
  number: string;
  day: string;
  /** Another day than its own, chosen by a person. */
  asDay: string | null;
  currency: string;
  total: number;
  tax: number | null;
  mark: string;
  bodyHash: string;
  state: string;
  approvedBy: string | null;
  approvedAt: Ts | null;
  needsId: string | null;
  correctsId: string | null;
  nextAt: Ts;
  tries: number;
  claim: string | null;
  claimUntil: Ts | null;
  /** A create was asked for and its end is not known. */
  putAt: Ts | null;
  puts: number;
  /** How often the place refused to make it (wave 0291). Null: never. */
  keyTurn: number | null;
  code: string | null;
  part: string | null;
  ref: string | null;
  /** The numbers of the orders it is stuck for, one a line (wave 0291). */
  blamed: string | null;
  remoteId: string | null;
  remoteVersion: string | null;
  /** The page of the document outside (wave 0291). */
  remoteUrl: string | null;
  how: string | null;
  sentAt: Ts | null;
  drift: string | null;
  driftAt: Ts | null;
  /** What was found changed outside, the same for the same change (wave 0291). */
  driftAs: string | null;
  /** The change outside that a person has seen, with their name. */
  driftSeen: string | null;
  driftSeenBy: string | null;
  driftSeenAt: Ts | null;
  lookedAt: Ts | null;
  toldAt: Ts | null;
  reason: string | null;
  settledBy: string | null;
  createdAt: Ts;
  updatedAt: Ts;
}

/** An app's row inside a send (wave 0280): in one send of a channel for each aspect. */
export interface AdminiumOutsidePartsTable {
  id: Id;
  channelId: Id;
  sendId: Id;
  connectionId: string;
  tableName: string;
  rowKey: string;
  aspect: string;
  /** What of the row was booked: whole minor units by line. */
  figures: JsonColumn | null;
  /** Whose matter the row was when it went: an app's order (wave 0291). */
  owner: string | null;
}

/** Where a line goes in one company's books (wave 0281). */
export interface AdminiumBooksMatchesTable {
  id: Id;
  channelId: Id;
  line: string;
  account: string;
  taxCode: string | null;
  setBy: string | null;
  setAt: Ts;
  /** The rate of its tax code when it was matched, in hundredths of a percent (wave 0291). */
  rateBp: ColumnType<number | null, number | null | undefined, number | null>;
}

/** An order of which something was noticed on a day that is not its own (wave 0291). */
export interface AdminiumBooksNotesTable {
  /** What it says, by its digest. */
  id: string;
  channelId: Id;
  place: string;
  day: string;
  entry: string;
  rowKey: string;
  createdAt: Ts;
}

/** An order that only a test payment stands for, and a person says it is a real sale (wave 0291). */
export interface AdminiumBooksRealTable {
  id: string;
  channelId: Id;
  place: string;
  entry: string;
  rowKey: string;
  setBy: Id;
  setName: string;
  setAt: Ts;
}

/** A line of the comparison with the books that a person has seen to by hand (wave 0291). */
export interface AdminiumBooksSeenTable {
  id: string;
  channelId: Id;
  place: string;
  /** `month`, or `undated`: it stands beside the months. */
  scope: string;
  why: string;
  connectionId: string;
  tableName: string;
  rowKey: string;
  /** The order whose matter it is, as in `outside_parts`. */
  owner: string | null;
  label: string;
  currency: string;
  figures: string;
  parts: string | null;
  seen: string;
  nth: number;
  note: string | null;
  setBy: Id;
  setName: string;
  setAt: Ts;
}

/** A file made for an adviser, as it was made (wave 0291). */
export interface AdminiumBooksFilesTable {
  id: Id;
  channelId: Id;
  service: string;
  name: string;
  fromDay: string;
  toDay: string;
  /** The kinds of document in it, with commas. */
  kinds: string;
  /** Which file of these days it is, from 1. */
  part: number;
  /** Base64. */
  bytes: string;
  sha256: string;
  lineCount: number;
  /** What its writer says of it as a whole, as JSON: `[{"code": …, "ref": …}]`. */
  notes: string | null;
  madeBy: string | null;
  madeAt: Ts;
  handedBy: string | null;
  handedAt: Ts | null;
}

/** A switch of the books (wave 0281). None: off. */
export interface AdminiumBooksRulesTable {
  id: Id;
  channelId: Id;
  rule: string;
  gear: string;
  sinceDay: string;
  /** The last day up to which this app's days were put together, without a gap (wave 0291). */
  doneTo: string | null;
  setBy: string | null;
  setAt: Ts;
}

/** What only the owner knows, with their name and the moment (wave 0281). */
export interface AdminiumBooksAnswersTable {
  id: Id;
  channelId: Id;
  question: string;
  answer: string | null;
  about: string | null;
  setBy: string | null;
  setName: string | null;
  setAt: Ts | null;
  toldAbout: string | null;
  toldAt: Ts | null;
}

/** A row of a record class somebody was told of before it goes, by a digest (wave 0282). */
export interface AdminiumRecordsSaidTable {
  id: string;
  classId: string;
  /** The first day it may go (`YYYY-MM-DD`). */
  goesOn: string;
}

export interface AdminiumPictureUseTable {
  day: string;
  made: ColumnType<number, number | undefined, number>;
}

/** A named set of people (0057): a role's rows can reach "those of the teams this person leads". */
export interface AdminiumTeamsTable {
  id: Id;
  /** Unique. */
  name: string;
  createdAt: Ts;
  updatedAt: Ts;
}

/** composite PK (team_id, user_id); both cascade. */
export interface AdminiumTeamMembersTable {
  teamId: Id;
  userId: Id;
  /** Leads the team: reaches the rows of its other members. */
  lead: BoolColumn;
  createdAt: Ts;
}

/** A rule's spell for one row (wave 0059): composite PK (automation_id, row_key); goes with its rule. */
export interface AdminiumAutomationSpellsTable {
  automationId: Id;
  /** The row's key, as a run's own key spells it. */
  rowKey: string;
  /** The number of the spell the row is in, from 1. */
  spell: number;
  /** Whether the row still matched at the last tick. */
  open: BoolColumn;
  lastTick: Ts;
}

/** When a person is told (wave 0059): one row a person who set something. */
export interface AdminiumNotificationSchedulesTable {
  userId: Id;
  /** IANA zone; null follows the database's own. */
  timezone: string | null;
  /** JSON: the quiet hours of each weekday (`notificationQuietSchema`); null for none. */
  quiet: JsonColumn | null;
  /** 0 (Sunday) to 6; null sends a summary when its rule runs. */
  digestDay: number | null;
  /** `HH:MM` in the person's zone; null sends a summary when its rule runs. */
  digestTime: string | null;
  /** Quiet hours switched off, the hours kept for when they are on again (wave 0060). */
  quietOff: BoolColumn;
  /** "Not me": no rule's summary is made for this person (wave 0060). */
  summariesOff: BoolColumn;
  updatedAt: Ts;
}

export interface AdminiumAssistantTurnsTable {
  id: Id;
  sessionId: Id;
  /** 1-based position; the transcript replays in this order. */
  seq: number;
  askText: string | null;
  picks: JsonColumn | null;
  /** queued | running | awaiting_picks | done | failed | cancelled. */
  status: string;
  jobId: Id | null;
  /** The provider messages of this turn — what the NEXT turn replays. */
  transcript: JsonColumn;
  steps: JsonColumn;
  say: string | null;
  ask: JsonColumn | null;
  result: JsonColumn | null;
  /** More than one shape lands here — a validation list, a provider failure. */
  error: JsonColumn | null;
  tokensIn: number | null;
  tokensOut: number | null;
  durationMs: number | null;
  createdAt: Ts;
  finishedAt: Ts | null;
  /** The page this turn was asked on; NULL means the session's (0052). */
  context: string | null;
  /** What that page was showing; NULL means the session's (0052). */
  host: JsonColumn | null;
  /** The editor's unsaved document when the question was asked (0052). */
  draft: JsonColumn | null;
  /** What the turn ended with besides its words and its draft: what was read, what was suggested (0052). */
  answer: JsonColumn | null;
  /** When a confirm took this turn's proposal; NULL until one does (0055). */
  proposalClaimedAt: Ts | null;
  /** When that confirm had written its outcome (0055). */
  proposalDoneAt: Ts | null;
}

// ---------------------------------------------------------------------------
// wave 0062 — payments
// ---------------------------------------------------------------------------

/** One try to pay one payable at one provider. Moves only by compare-and-set (0062). */
export interface AdminiumPaymentAttemptsTable {
  /** PK, and the idempotency key every provider call for this attempt carries. */
  id: Id;
  /** The provider add-on's key (`demo` for the built-in demo provider). */
  provider: string;
  mode: string;
  accountId: string | null;
  payableKind: string;
  connectionId: Id | null;
  tableName: string | null;
  rowKey: string;
  payableLabel: string;
  /** Decimal text, never a number. */
  amount: string;
  currency: string;
  state: string;
  /** Set until the payment is recorded or refused; NULL after (one open attempt per payable). */
  openKey: string | null;
  linkId: Id | null;
  nonce: string;
  providerRef: string | null;
  checkoutUrl: string | null;
  paymentRef: string | null;
  takenAmount: string | null;
  takenCurrency: string | null;
  paidWith: JsonColumn | null;
  /** What the service kept for itself (0227, LA16): a decimal and its currency; null when it said nothing. */
  feeAmount?: ColumnType<string | null, string | null | undefined, string | null>;
  feeCurrency?: ColumnType<string | null, string | null | undefined, string | null>;
  problem: JsonColumn | null;
  recordedKey: string | null;
  createdBy: Id | null;
  createdAt: Ts;
  updatedAt: Ts;
  settledAt: Ts | null;
  recordedAt: Ts | null;
  flaggedAt: Ts | null;
  checkedAt: Ts | null;
  checkedBy: string | null;
  checkNote: string | null;
  /** `problem`'s code, for queries; and the problem code a check covered. */
  problemCode: ColumnType<string | null, string | null | undefined, string | null>;
  checkCode: ColumnType<string | null, string | null | undefined, string | null>;
  /** When the provider was last asked about it. */
  lookedAt: Ts | null;
  /** Which capture try a two-step provider's next capture is (its key changes after a decline). */
  captureTry: ColumnType<number, number | undefined, number>;
  /** Declines the provider's events reported; and how many the link's failure count already holds. */
  failEvents: ColumnType<number, number | undefined, number>;
  failCounted: ColumnType<number, number | undefined, number>;
  /** What refunds have promised back from the money taken (decimal text). */
  refundCommitted: ColumnType<string, string | undefined, string>;
  /** A dispute the provider told of: `open`, then `closed`. */
  disputeState: ColumnType<string | null, string | null | undefined, string | null>;
  disputedAt: ColumnType<number | null, number | null | undefined, number | null>;
  disputeClosedAt: ColumnType<number | null, number | null | undefined, number | null>;
  /** How a closed dispute ended, when the provider said: `won` or `lost` (0063). */
  disputeOutcome: ColumnType<string | null, string | null | undefined, string | null>;
  /** Who looked at the dispute, when, and what they wrote (0271): apart from the check of `problem`. */
  disputeCheckedAt: ColumnType<number | null, number | null | undefined, number | null>;
  disputeCheckedBy: ColumnType<string | null, string | null | undefined, string | null>;
  disputeCheckNote: ColumnType<string | null, string | null | undefined, string | null>;
  /** What is asked again once the bank has decided (0271): `AttemptWait[]`. */
  owedWaits: ColumnType<unknown, string | null | undefined, string | null>;
  /** What the bank took with the lost dispute (0271): `DisputeTook`. */
  disputeTook: ColumnType<unknown, string | null | undefined, string | null>;
  /** What was given back otherwise than by a refund here (0273): `GivenOtherwise[]`. */
  owedGiven: ColumnType<unknown, string | null | undefined, string | null>;
  /** A keyed hash of the address a public checkout started from (0090), cleared after the breakers' window; NULL otherwise. */
  startAddress: ColumnType<string | null, string | null | undefined, string | null>;
  /** Wave 0092 — a payment taken on a card reader: `reader` (NULL is a pay page's); its reader; the reader's id while its charge is on its way. */
  channel: ColumnType<string | null, string | null | undefined, string | null>;
  readerId: ColumnType<string | null, string | null | undefined, string | null>;
  readerBusyKey: ColumnType<string | null, string | null | undefined, string | null>;
  /** What the till asked, and the tip added on the reader; the bank's approval code and the card's last four; an Interac card. */
  askedAmount: ColumnType<string | null, string | null | undefined, string | null>;
  tipAmount: ColumnType<string | null, string | null | undefined, string | null>;
  approvalCode: ColumnType<string | null, string | null | undefined, string | null>;
  cardLast4: ColumnType<string | null, string | null | undefined, string | null>;
  interac: ColumnType<number | boolean | null, number | boolean | null | undefined, number | boolean | null>;
}

/** A webhook, or a status change a poll found, unique per provider, mode and event id (0062). */
export interface AdminiumPaymentEventsTable {
  id: Id;
  provider: string;
  mode: string;
  eventId: string;
  type: string;
  kind: string;
  checkoutRef: string | null;
  paymentRef: string | null;
  refundRef: string | null;
  attemptId: Id | null;
  source: string;
  body: JsonColumn | null;
  receivedAt: Ts;
  processedAt: Ts | null;
}

/** A payment Adminium keeps itself; `attemptId` unique so recording is insert-first (0062). */
export interface AdminiumPaymentsTable {
  id: Id;
  payableKind: string;
  connectionId: Id | null;
  tableName: string | null;
  rowKey: string;
  payableKey: string;
  number: string | null;
  amount: string;
  currency: string;
  refundedAmount: ColumnType<string, string | undefined, string>;
  method: string;
  methodNote: string | null;
  provider: string | null;
  mode: string;
  attemptId: Id | null;
  requestKey: ColumnType<string | null, string | null | undefined, string | null>;
  approvalCode: string | null;
  cardLast4: string | null;
  note: string | null;
  paidOn: Ts;
  recordedBy: string;
  recordedByUser: Id | null;
  voided: ColumnType<boolean | 0 | 1, boolean | 0 | 1 | undefined, boolean | 0 | 1>;
  voidReason: string | null;
  voidedAt: Ts | null;
  createdAt: Ts;
}

/** A refund, its idempotency key minted at the confirm step (0062). */
export interface AdminiumRefundsTable {
  id: Id;
  attemptId: Id | null;
  paymentId: Id | null;
  provider: string;
  mode: string;
  paymentRef: string;
  amount: string;
  currency: string;
  reason: string;
  note: string | null;
  state: string;
  idempotencyKey: string;
  providerRefundId: string | null;
  source: string;
  requestedBy: Id | null;
  failureMessage: string | null;
  createdAt: Ts;
  updatedAt: Ts;
  settledAt: Ts | null;
  appliedAt: Ts | null;
  undoneAt: Ts | null;
  problemCode: string | null;
  checkedAt: Ts | null;
  checkedBy: string | null;
  checkNote: string | null;
  /** The app's refund row it was asked for (0091), NULL for a refund asked in Adminium, made at the provider, or a lost dispute. */
  appConnection: ColumnType<string | null, string | null | undefined, string | null>;
  appTable: ColumnType<string | null, string | null | undefined, string | null>;
  appRowKey: ColumnType<string | null, string | null | undefined, string | null>;
  /** When the payment service says it was made (0226, LA21); null when it said none. */
  occurredAt: ColumnType<number | null, number | null | undefined, number | null>;
  /** When it was first asked of the payment service under the key it is asked with (0295); null for one from before. */
  sentAt: ColumnType<number | null, number | null | undefined, number | null>;
  /** The key it is asked with, where that is not its own any more (0295). */
  sentAs: ColumnType<string | null, string | null | undefined, string | null>;
  /** Whether nothing was sent so far, because the service could not be asked (0295); null for every other. */
  unsent: ColumnType<number | boolean | null, number | boolean | null | undefined, number | boolean | null>;
  /** Why it is closed, as a fixed word, where the service did not refuse it (0295). */
  failedAs: ColumnType<string | null, string | null | undefined, string | null>;
}

/** A pay link: its token hashed and sealed, one current per payable (0062). */
export interface AdminiumPaymentLinksTable {
  id: Id;
  tokenHash: string;
  tokenSealed: string;
  payableKind: string;
  connectionId: Id | null;
  tableName: string | null;
  rowKey: string;
  mode: string;
  currentKey: string | null;
  expiresAt: Ts;
  revokedAt: Ts | null;
  revokeReason: ColumnType<string | null, string | null | undefined, string | null>;
  createdBy: Id | null;
  createdAt: Ts;
  /** `public` for a link a public start made (0090); NULL for a link staff or the system made. */
  audience: ColumnType<string | null, string | null | undefined, string | null>;
}

/** A table an admin marked payable, and how (0062). */
export interface AdminiumPayableProfilesTable {
  id: Id;
  connectionId: Id;
  tableName: string;
  mapping: JsonColumn;
  ownerApp: string | null;
  enabled: ColumnType<boolean | 0 | 1, boolean | 0 | 1 | undefined, boolean | 0 | 1>;
  createdBy: Id | null;
  createdAt: Ts;
  updatedAt: Ts;
}

/** A way to pay and its per-market rules (0062). */
export interface AdminiumPaymentMethodsTable {
  id: Id;
  source: string;
  method: string;
  label: JsonColumn | null;
  enabled: ColumnType<boolean | 0 | 1, boolean | 0 | 1 | undefined, boolean | 0 | 1>;
  rules: JsonColumn;
  details: JsonColumn | null;
  position: ColumnType<number, number | undefined, number>;
  createdAt: Ts;
  updatedAt: Ts;
}

/** Small payment documents under a name: the pay page, the address, cursors, read counts, health (0062). */
export interface AdminiumPaymentSettingsTable {
  name: string;
  value: JsonColumn;
  updatedAt: Ts;
}

/** Card-testing caps: hits per bucket per hour window (0062). */
export interface AdminiumPaymentCountersTable {
  bucket: string;
  windowStart: Ts;
  hits: number;
}

// wave 0064 — the rows a table keeps of its removed rows

/** One removed row, under one row it linked to (0064): the facts of its removal and the row as it was, masked. */
export interface AdminiumRemovedRowsTable {
  id: Id;
  connectionId: Id;
  entityTable: string;
  entityId: string;
  pk: string;
  via: string;
  parentTable: string;
  parentValue: string;
  removedAt: Ts;
  actorKind: string;
  actorId: string | null;
  actorLabel: string;
  reason: string | null;
  image: string;
}

// wave 0065 — the consent log, and the keys addresses are hashed under

/** A key addresses are hashed under, by version (0065): 32 random bytes, `enc:v1:` under the server's secret. */
export interface AdminiumAddressKeysTable {
  version: number;
  keyEncrypted: string;
  createdAt: Ts;
}

/** One consent event (0065): never changed, deleted only with its person. */
export interface AdminiumConsentLogTable {
  id: Id;
  connectionId: Id | null;
  personTable: string | null;
  personKey: string | null;
  addressHash: string | null;
  keyVersion: number | null;
  purpose: string | null;
  state: string;
  source: string;
  detail: string | null;
  how: string | null;
  note: string | null;
  staffId: Id | null;
  staffLabel: string | null;
  wording: string | null;
  wordingVersion: string | null;
  ip: string | null;
  userAgent: string | null;
  at: Ts;
  confirmedAt: Ts | null;
}

/**
 * One scope of legal texts (0161): `'server'`, or an install's own (its id).
 * `installId` is the link to the install, set null when it is uninstalled;
 * the row keeps its app key, address and database. `identity` is the
 * business the install's customers read (name, address, e-mail, and what a
 * regulated trade adds).
 */
export interface AdminiumLegalSourcesTable {
  scope: string;
  installId: Id | null;
  appKey: string | null;
  address: string | null;
  connectionId: string | null;
  identity: JsonColumn | null;
  identityUpdatedAt: Ts | null;
  identityUpdatedBy: Id | null;
  createdAt: Ts;
}

/** The text being written for one scope and kind (0161), and an install's "use this server's text" switch for it. */
export interface AdminiumLegalDraftsTable {
  scope: string;
  kind: string;
  body: string | null;
  followsServer: BoolColumn;
  /** The language the text is written in, a BCP 47 tag (0183); null: none picked, the server's default stands in. */
  language: string | null;
  updatedAt: Ts;
  updatedBy: Id | null;
  updatedByName: string | null;
}

/** A published, locked set of a scope's legal texts (0161): one number per scope, gapless. */
export interface AdminiumLegalVersionsTable {
  id: Id;
  scope: string;
  number: number;
  /** `publish` | `server` (the server's text copied in) | `follow` | `import`. */
  cause: string;
  publishedAt: Ts;
  publishedBy: Id | null;
  publishedByName: string | null;
}

/** One kind's text in a published version (0161); a text copied from the server names the server's version. */
export interface AdminiumLegalTextsTable {
  versionId: Id;
  kind: string;
  body: string;
  fromServerNumber: number | null;
  /** The language the text was published in (0183); null on texts from before, and where none was picked. */
  language: string | null;
}

/** Whether an install's earlier legal texts were copied into Adminium (0161): one row per install, tried again until done. */
export interface AdminiumLegalImportsTable {
  installId: Id;
  /** `settings` | `versions`. */
  source: string;
  /** `done` | `failed`. */
  state: string;
  /** `published` | `drafts` | `nothing`, once done. */
  outcome: string | null;
  versions: number;
  error: string | null;
  triedAt: Ts;
  doneAt: Ts | null;
}

/** How many messages of a capped producer one install let go on one day (0161). */
export interface AdminiumOutboxDayCountsTable {
  manifestId: Id;
  kind: string;
  /** `YYYY-MM-DD` on the venue's clock. */
  day: string;
  amount: number;
}

/**
 * A public tick waiting for its confirmation (0155): whose it is, what the
 * log keeps once it is confirmed (the tick's own words, address and browser),
 * and the click's moment and browser.
 */
export interface AdminiumConsentConfirmationsTable {
  id: Id;
  connectionId: Id;
  personTable: string;
  personKey: string;
  addressHash: string;
  keyVersion: number;
  purpose: string;
  entryTable: string | null;
  entryKey: string | null;
  entryColumn: string | null;
  detail: string | null;
  wording: string;
  wordingVersion: string;
  language: string;
  ip: string | null;
  userAgent: string | null;
  /** `waiting` (made, no mail yet) | `sent` | `confirmed` | `void`. */
  state: string;
  tickedAt: Ts;
  sentAt: Ts | null;
  confirmedAt: Ts | null;
  confirmedIp: string | null;
  confirmedUserAgent: string | null;
}

// wave 0066 — the stop list

/** One stopped address (0066): its keyed hash, and its address encrypted until its person is erased. */
export interface AdminiumStopListTable {
  id: Id;
  addressHash: string;
  keyVersion: number;
  addressEncrypted: string | null;
  reason: string;
  origin: string | null;
  addedAt: Ts;
  addedById: Id | null;
  addedByLabel: string | null;
  erasedAt: Ts | null;
}

// wave 0068 — what marketing mail keeps secret

/** A mail service's notice address and what proves its calls (0068). */
export interface AdminiumEmailNoticeEndpointsTable {
  id: Id;
  service: string;
  tokenHash: string;
  tokenEncrypted: string;
  secretEncrypted: string | null;
  secretSetAt: Ts | null;
  publicKey: string | null;
  topicArn: string | null;
  confirmedAt: Ts | null;
  lastNoticeAt: Ts | null;
  noticeCount: ColumnType<number, number | undefined, number>;
  createdBy: Id | null;
  createdAt: Ts;
  updatedAt: Ts;
}

/** A sending domain's DKIM key (0068): the private key encrypted, the public key as the DNS record shows it. */
export interface AdminiumEmailDkimKeysTable {
  id: Id;
  domain: string;
  selector: string;
  privateKeyEncrypted: string;
  publicKey: string;
  createdBy: Id | null;
  createdAt: Ts;
}

// wave 0067 — the campaign send ledger

/** A campaign run's content, frozen when it starts (wave 0067). */
export interface AdminiumEmailRunContentsTable {
  id: Id;
  runId: Id;
  name: string;
  templateKey: string;
  /** `EmailRunContentVariant[]` */
  variants: JsonColumn;
  createdAt: Ts;
}

/** One recipient of one campaign run: the send ledger and the send log (wave 0067). */
export interface AdminiumEmailSendsTable {
  id: Id;
  runId: Id;
  seq: number;
  address: string;
  name: string;
  language: string | null;
  connectionId: Id | null;
  personTable: string | null;
  personKey: string | null;
  /** `EmailSendState` */
  state: string;
  reason: string | null;
  attempts: number;
  claimToken: string | null;
  claimedAt: Ts | null;
  sentAt: Ts | null;
  jobId: Id | null;
  clicks: number;
  createdAt: Ts;
  updatedAt: Ts;
}

/** Campaign messages handed over per hour, shared by every run (wave 0067). */
export interface AdminiumEmailSendCountersTable {
  bucket: string;
  windowStart: Ts;
  hits: number;
}

/** Wave 0070 — a person's data downloaded: who asked, whose (a keyed hash), and the .zip. */
export interface AdminiumPrivacyExportsTable {
  id: Id;
  requestedBy: Id;
  addressHash: string;
  keyVersion: number;
  /** processing | ready | failed | expired */
  status: string;
  fileId: Id | null;
  /** `{ <source>: <rows> }` */
  counts: JsonColumn | null;
  error: string | null;
  createdAt: Ts;
  completedAt: Ts | null;
  expiresAt: Ts | null;
}

/** Wave 0186 — one membership of one customer in an app's member table: never deleted, only ended. */
export interface AdminiumMembershipsTable {
  id: Id;
  connectionId: Id;
  appKey: string;
  membersTable: string;
  memberKey: string | null;
  customerKey: string;
  /** `provider`, `link` or `trial`. */
  way: string;
  provider: string | null;
  mode: string;
  signupRef: string | null;
  signupExpiresAt: Ts | null;
  subscriptionRef: string | null;
  customerRef: string | null;
  planKey: string;
  priceId: Id | null;
  priceRef: string | null;
  /** Decimal text, never a number. */
  priceAmount: string;
  currency: string;
  quantity: number;
  status: string;
  paidThrough: Ts | null;
  renewsOn: Ts | null;
  cancelAtPeriodEnd: BoolColumn;
  nextPlanKey: string | null;
  trialEndsAt: Ts | null;
  trialWithCard: BoolColumn;
  /** The failed-renewal rule in force since it turned past due. */
  rule: string | null;
  graceEndsAt: Ts | null;
  pauseFrom: Ts | null;
  priceMoveFrom: Ts | null;
  forgottenAt: Ts | null;
  startAddress: string | null;
  declines: number;
  legalVersion: string | null;
  legalAcceptedAt: Ts | null;
  earlyStart: BoolColumn;
  /** The first gated read that returned rows through it (wave 0231); null until then. */
  firstAccessAt: ColumnType<number | null, number | null | undefined, number | null>;
  /** The later end the member asked for on the cancel page (wave 0232); null for the earliest. */
  endsOn: ColumnType<number | null, number | null | undefined, number | null>;
  /** How a cancel that stands arrived (wave 0235): `form`, `letter`, or null. */
  cancelledBy: ColumnType<string | null, string | null | undefined, string | null>;
  /** When that cancel arrived (wave 0235). */
  cancelReceivedAt: ColumnType<number | null, number | null | undefined, number | null>;
  /** When it starts (wave 0241), where that is not when it was made; null otherwise. */
  startsAt: ColumnType<number | null, number | null | undefined, number | null>;
  /** The day a notice ends it (wave 0270), before what is paid for does; null for every other cancel. */
  noticeEnd: ColumnType<number | null, number | null | undefined, number | null>;
  /** Ended by a withdrawal (wave 0244), or by a notice (wave 0270): `contract`, `renewal`, `notice`, or null. */
  withdrawal: ColumnType<string | null, string | null | undefined, string | null>;
  /** When the member withdrew (wave 0272): after its end, where that came first. */
  withdrawnAt: ColumnType<number | null, number | null | undefined, number | null>;
  /** The day a member's own pause ends (wave 0242); null for one staff made. */
  pauseUntil: ColumnType<number | null, number | null | undefined, number | null>;
  /** What its pauses added to the minimum term, in milliseconds (wave 0242). */
  termMovedBy: ColumnType<number | null, number | null | undefined, number | null>;
  /** The joining fee agreed, for a pay-link membership that starts later (wave 0241); decimal text. */
  joiningFee: ColumnType<string | null, string | null | undefined, string | null>;
  /** The row of who pays (wave 0241), where that is not the member; null otherwise. */
  payerKey: ColumnType<string | null, string | null | undefined, string | null>;
  needsLook: BoolColumn;
  needsLookReason: string | null;
  /** Unique while live; null once ended. */
  liveSlot: string | null;
  version: number;
  createdAt: Ts;
  updatedAt: Ts;
  endedAt: Ts | null;
}

/** Wave 0186 — one period of a membership, paid or owed. */
export interface AdminiumMembershipPeriodsTable {
  id: Id;
  membershipId: Id;
  kind: string;
  attemptId: Id | null;
  providerRef: string | null;
  periodKey: string | null;
  amount: string;
  currency: string;
  startsAt: Ts;
  endsAt: Ts;
  state: string;
  recordedKey: string | null;
  /** Wave 0187 — the service's words for the last failed charge, and when a dispute was opened. */
  failureMessage: string | null;
  disputedAt: Ts | null;
  /** What staff give back of its charge as they end the membership (0271), written before the end. */
  endRefund: ColumnType<string | null, string | null | undefined, string | null>;
  /** When that was written down first (0274): every refund from then on is a part of it. */
  endRefundAt: ColumnType<Ts | null, Ts | null | undefined, Ts | null>;
  createdAt: Ts;
  updatedAt: Ts;
}

/** Wave 0186 — a service's price for one set of terms, made once. */
export interface AdminiumMembershipPricesTable {
  id: Id;
  connectionId: Id;
  appKey: string;
  provider: string;
  mode: string;
  productKey: string;
  planKey: string;
  amount: string;
  currency: string;
  period: string;
  periodCount: number;
  maxCycles: number | null;
  termsHash: string;
  productRef: string;
  priceRef: string;
  cyclesEnforced: BoolColumn;
  createdAt: Ts;
}

/** Wave 0186 — an event a service sent about a membership, once per service and mode. */
export interface AdminiumMembershipEventsTable {
  id: Id;
  provider: string;
  mode: string;
  eventId: string;
  type: string;
  membershipId: Id | null;
  body: JsonColumn;
  receivedAt: Ts;
  processedAt: Ts | null;
  tries: number;
  nextTryAt: Ts | null;
  lastError: string | null;
}

/** Wave 0186 — memberships of one app's member table: the switch, the rule, trials, upgrades, the ways. */
export interface AdminiumMembershipSettingsTable {
  id: Id;
  connectionId: Id;
  appKey: string;
  membersTable: string;
  mapping: JsonColumn;
  enabled: BoolColumn;
  upgradesAtOnce: BoolColumn;
  trialsOn: BoolColumn;
  trialsNeedCard: BoolColumn;
  trialCredits: BoolColumn;
  failedRule: string | null;
  graceDays: number | null;
  linkGraceDays: number | null;
  renewDaysBefore: number | null;
  ways: string;
  /** Whether the UK subscription rules apply (wave 0232): `on`, `off`, or null for the business's country. */
  ukRules: ColumnType<string | null, string | null | undefined, string | null>;
  /** Whether a dearer price waits for the member's yes (wave 0235): `on`, `off`, or null for the business's country. */
  priceConsent: ColumnType<string | null, string | null | undefined, string | null>;
  /** Whether the US second price notice goes out (wave 0235): `on`, `off`, or null for the business's country. */
  usNotices: ColumnType<string | null, string | null | undefined, string | null>;
  version: number;
  updatedBy: Id | null;
  createdAt: Ts;
  updatedAt: Ts;
}

/** Wave 0232 — a notice the law asks for, sent once per membership, kind and moment. */
export interface AdminiumMembershipNoticesTable {
  id: Id;
  membershipId: Id;
  /** `ending`, `reminder`, `cooling-off`. */
  kind: string;
  /** The moment it is about: the end, or the renewal. */
  about: number;
  sentAt: Ts;
}

/** Wave 0235 — an extraordinary cancel waiting for the owner's decision. */
export interface AdminiumMembershipCancelRequestsTable {
  id: Id;
  membershipId: Id;
  connectionId: Id;
  appKey: string;
  membersTable: string;
  /** `form` (the cancel page) or `letter` (recorded by staff). */
  source: string;
  /** The serious reason, sealed. */
  reason: string;
  /** The address it came from, sealed; null for one recorded by staff (the member's address on file). */
  address: string | null;
  locale: string;
  receivedAt: Ts;
  /** The day the member asked it to end, as its last moment; null for the earliest. */
  wishedOn: Ts | null;
  /** The ordinary end set at once as the member's fallback. */
  fallbackAt: Ts | null;
  /** `open`, `accepted`, `refused`. */
  state: string;
  /** The end the owner accepted: now, or the day asked. */
  endsAt: Ts | null;
  refund: string | null;
  /** The refusal's reason, as staff wrote it. */
  note: string | null;
  decidedBy: Id | null;
  decidedAt: Ts | null;
  /** When an accepted end was carried out. */
  /** The app's row that tells it of the request (wave 0243), and what that row says: `open` or `decided`. */
  rowKey: ColumnType<string | null, string | null | undefined, string | null>;
  rowState: ColumnType<string | null, string | null | undefined, string | null>;
  doneAt: Ts | null;
  version: number;
  createdAt: Ts;
  updatedAt: Ts;
}

/** Wave 0242 — a pause a member made themself, and where it stands. */
export interface AdminiumMembershipPausesTable {
  id: Id;
  membershipId: Id;
  connectionId: Id;
  pauseKey: string | null;
  periods: number;
  fromAt: Ts;
  untilAt: Ts;
  movesTerm: BoolColumn;
  fee: string | null;
  currency: string;
  attemptId: Id | null;
  /** `unpaid`, `booked`, `running`, `over` or `dropped`. */
  state: string;
  /** The membership's id while the pause is open; null once it is not. */
  openSlot: string | null;
  toldAt: Ts | null;
  tries: number;
  nextTryAt: Ts | null;
  createdAt: Ts;
  updatedAt: Ts;
  endedAt: Ts | null;
}

/** Wave 0235 — a dearer price offered to a member, and their yes. */
export interface AdminiumMembershipPriceOffersTable {
  id: Id;
  membershipId: Id;
  amount: string;
  previous: string;
  currency: string;
  /** The first renewal the price would be charged at. */
  movesFrom: Ts;
  offeredBy: Id | null;
  offeredAt: Ts;
  acceptedAt: Ts | null;
  /** Taken back, or overtaken by another offer. */
  closedAt: Ts | null;
}

/** Wave 0186 — who had a trial of an app, as a keyed hash of the address. */
export interface AdminiumTrialHistoryTable {
  id: Id;
  connectionId: Id;
  appKey: string;
  addressHash: string;
  createdAt: Ts;
}

/** What a stranger's answer to a form is counted by (0073). */
/** Wave 0185 — why the filter held a review or flagged it, as codes, and whether it was taken private. */
export interface AdminiumReviewHoldsTable {
  id: Id;
  connectionId: Id;
  app: string;
  subjectTable: string;
  subjectKey: string;
  /** A comma list of codes; empty: nothing found. Never the words that matched. */
  reasons: string;
  /** `site-off` or `not-allowed`: never published. Null: it may be. */
  private: string | null;
  /** How reviews went out when it came: `check`, `hold` or `open`. */
  mode: string;
  /** Whether it was kept waiting for the filter's reasons. */
  held: BoolColumn;
  createdAt: Ts;
}

/** Wave 0200 — a quiz's answer key, by its form: never in the add-on's own tables. */
export interface AdminiumQuizKeysTable {
  id: Id;
  connectionId: Id;
  addOn: string;
  /** The form row's primary key, as text. */
  formKey: string;
  /** The key, as JSON (`@adminium/add-on-contracts/forms` `quizKeySchema`). */
  key: string;
  /** SHA-256 of the key as stored, hex: what the audit log keeps of it. */
  hash: string;
  /** Came with an app's sample rows: a live exam refuses it until it is written again. */
  sample: BoolColumn;
  updatedBy: Id | null;
  updatedAt: Ts;
}

/** Wave 0200 — one attempt's copy of a quiz: what it was asked, the key it is scored by, its saved answers. */
export interface AdminiumQuizDrawsTable {
  id: Id;
  connectionId: Id;
  /** The app's install key, and the attempts table's ref in it. */
  app: string;
  attemptTable: string;
  attemptKey: string;
  addOn: string;
  formKey: string;
  /** The questions as drawn and their key, as JSON. */
  copy: string;
  copyHash: string;
  /** The saved answers, as JSON; null before the first save. */
  answers: string | null;
  savedAt: Ts | null;
  /** The points a person gave the questions they grade, by question, as JSON. */
  graded: string | null;
  createdAt: Ts;
}

/** Wave 0185 — a review deleted: its reason, its stars, who and when; never its words or its name. */
export interface AdminiumReviewDeletionsTable {
  id: Id;
  connectionId: Id;
  app: string;
  subjectTable: string;
  subjectKey: string;
  reason: string;
  stars: number;
  deletedBy: Id | null;
  deletedAt: Ts;
}

export interface AdminiumFormMarksTable {
  id: Id;
  /** A keyed hash or an id: never an address in clear. */
  subject: string;
  purpose: string;
  createdAt: Ts;
}

/** Wave 0083 — an install whose "After you install" list was hidden once everything was done. */
export interface AdminiumAppAfterInstallHiddenTable {
  /** The install (`adminium_manifests.id`). */
  manifestId: Id;
  hiddenBy: Id | null;
  hiddenAt: Ts;
}

/** Wave 0088 — what the server's operator holds back on this instance, by name (`public-pages`). */
export interface AdminiumOperatorHoldsTable {
  name: string;
  held: BoolColumn;
  /** The operator's reason, shown to the instance's owner; null without one. */
  reason: string | null;
  changedAt: Ts;
}

/** Wave 0092 — a card reader paired with a service, for the tills. */
export interface AdminiumPaymentReadersTable {
  id: Id;
  provider: string;
  mode: string;
  readerRef: string;
  label: string;
  locationId: string | null;
  locationName: string | null;
  model: string | null;
  online: number | boolean;
  lastSeenAt: Ts | null;
  createdBy: Id | null;
  createdAt: Ts;
  updatedAt: Ts;
}

/** Wave 0236 — a person's "Available" switch on one website chat install (`installId`: its `adminium_manifests.id`). */
export interface AdminiumChatAvailableTable {
  installId: string;
  userId: Id;
  /** Boolean as each engine stores one: read with `readBool`. */
  available: number | boolean;
  changedAt: Ts;
}

/** Wave 0094 — what a website chat's automatic answerer spent on one UTC day, per install and add-on. */
export interface AdminiumChatAiDaysTable {
  installId: string;
  addOn: string;
  /** `YYYY-MM-DD`, UTC. */
  day: string;
  tokensSpent: number;
  /** What the calls running now hold, let go when each settles. */
  tokensReserved: number;
  changedAt: Ts;
}

/** Wave 0099 — the calls one source of a lead source add-on was asked on one UTC day, per spender (a staff id, `step`, or `*` for the day's total). */
/** A person's private calendar feed: the nonce its link carries (0101). */
export interface AdminiumCalendarFeedsTable {
  connectionId: string;
  appKey: string;
  tableName: string;
  rowKey: string;
  nonce: string;
  changedAt: Ts;
  changedBy: string | null;
}

/** The tablets of a PIN door (0286): each known by the hash of its token, from the moment it took its pairing code. */
export interface AdminiumPinDevicesTable {
  id: Id;
  installId: Id;
  door: string;
  label: string;
  placeKey: string;
  language: string | null;
  pairHash: string | null;
  pairUntil: Ts | null;
  tokenHash: string | null;
  createdBy: string | null;
  createdAt: Ts;
  pairedAt: Ts | null;
  lastSeenAt: Ts | null;
  endedAt: Ts | null;
  /** Since when it says no more whether a PIN was right. */
  alikeAt: Ts | null;
  /** When somebody last said it is fine again: wrong tries are counted from there. */
  fineAt: Ts | null;
}

/** A person's PIN at a door (0286), as a hash, with the tries that missed it. */
export interface AdminiumPinCodesTable {
  installId: Id;
  door: string;
  whoKey: string;
  hash: string | null;
  /** How many digits the PIN has. */
  digits: number | null;
  round: number;
  setAt: Ts | null;
  resetBy: string | null;
  resetAt: Ts | null;
  toldAt: Ts | null;
  misses: number;
  dayMisses: number;
  dayFrom: Ts;
  lockedUntil: Ts | null;
  stoppedAt: Ts | null;
  setupHash: string | null;
  setupUntil: Ts | null;
}

/** A press at a PIN door that was noted and not written (0286). */
export interface AdminiumPinNotedTable {
  id: Id;
  installId: Id;
  door: string;
  deviceId: Id;
  whoKey: string | null;
  rowKey: string | null;
  act: string | null;
  press: string;
  saidAt: Ts;
  receivedAt: Ts;
  /** `held` until somebody may judge it, then what it was found to be. */
  why: string;
  /** `right`: judged, and its row is still to be written. */
  verdict: string | null;
  sealedPin: string | null;
  doubt: string | null;
  late: BoolColumn;
  settledBy: string | null;
  settledAt: Ts | null;
  outcome: string | null;
}

/** The live link of a row's status page (0260): the hash it is found by, and the link sealed to this server's key. */
export interface AdminiumStatusLinksTable {
  installId: Id;
  page: string;
  rowKey: string;
  connectionId: Id;
  tableName: string;
  personKey: string | null;
  tokenHash: string;
  sealed: string;
  createdAt: Ts;
  createdBy: string | null;
}

/** Which member of staff was last handed which status link, and when (0260). */
export interface AdminiumStatusLinkCopiesTable {
  tokenHash: string;
  userId: string;
  copiedAt: Ts;
}

// waves 0125–0128 — SMS: the account, text consent, inbound events, deliveries

/** The server's one SMS provider account (0125). */
export interface AdminiumSmsAccountsTable {
  id: Id;
  slot: string;
  revision: number;
  provider: string;
  /** `enc:v1:` under the SMS key: the provider's keys. */
  sealedCredentials: string;
  accountName: string | null;
  accountHint: string;
  accountType: string | null;
  senderKind: string | null;
  senderValue: string | null;
  defaultCountry: string | null;
  checkOk: number | boolean;
  checkReason: string | null;
  checkAt: Ts;
  savedAt: Ts;
  savedBy: Id | null;
  createdAt: Ts;
  updatedAt: Ts;
}

/** A number that must get no text, by its keyed hash (0126). */
export interface AdminiumTextStopListTable {
  id: Id;
  phoneHash: string;
  keyVersion: number;
  /** The display copy, sealed under a key from the address keys. Empty once erased. */
  phoneEncrypted: string | null;
  reason: string;
  origin: string | null;
  addedAt: Ts;
  addedById: Id | null;
  addedByLabel: string | null;
  erasedAt: Ts | null;
}

/** One yes, no or START about texts (0126). */
export interface AdminiumTextConsentLogTable {
  id: Id;
  connectionId: string | null;
  personTable: string | null;
  personKey: string | null;
  phoneHash: string | null;
  keyVersion: number | null;
  purpose: string | null;
  state: string;
  source: string;
  detail: string | null;
  how: string | null;
  note: string | null;
  staffId: string | null;
  staffLabel: string | null;
  wording: string | null;
  wordingVersion: string | null;
  ip: string | null;
  userAgent: string | null;
  at: Ts;
  confirmedAt: Ts | null;
}

/** One event a provider handed this server, stored once (0127). */
export interface AdminiumInboundEventsTable {
  id: Id;
  channel: string;
  account: string;
  /** A keyed digest of the provider's id, never the id. */
  providerId: string;
  source: string;
  kind: string;
  state: string;
  subjectHash: string | null;
  keyVersion: number | null;
  /** The event, sealed under a key from the address keys. Gone once it finishes. */
  sealedBody: string | null;
  /** How `sealedBody` is read (0176): NULL text, `bytes`, `text-file`, `bytes-file`. */
  bodyForm: string | null;
  /** Where a body kept in a file is, plain, so the file can go after the body has (0176). */
  bodyFile: string | null;
  /** What a list may read without the body (mail: its header lines), sealed as the body is (0176). */
  sealedHead: string | null;
  attempts: number;
  /** Claims that never came back, because the process died with them. */
  lostClaims: number;
  reason: string | null;
  occurredAt: Ts | null;
  receivedAt: Ts;
  claimedAt: Ts | null;
  finishedAt: Ts | null;
  retainUntil: Ts | null;
}

/** A file that came with a received mail, kept or refused (0179). */
export interface AdminiumMailFilesTable {
  id: Id;
  /** The stored mail it came with. */
  eventId: string;
  /** Its place among the mail's parts; -1 is the mail's whole text. */
  part: number;
  /** Its `adminium_files` row (kind `mail`); null when refused or removed. */
  fileId: string | null;
  name: string;
  size: number;
  /** What its bytes are, sniffed. */
  typeKey: string | null;
  /** `waiting`, `held`, `attached`, `refused`, `removed`. */
  state: string;
  refused: string | null;
  /** `clean`, `none`, `not-scanned`, `found`. */
  scan: string;
  scanName: string | null;
  preview: boolean | number;
  related: boolean | number;
  ownerConnectionId: string | null;
  ownerTable: string | null;
  ownerKey: string | null;
  ownerColumn: string | null;
  heldAt: Ts | null;
  attachedAt: Ts | null;
  expiresAt: Ts | null;
  createdAt: Ts;
}

/** A mailbox this server reads mail from (0177). */
export interface AdminiumMailboxesTable {
  id: Id;
  revision: number;
  kind: string;
  address: string;
  /** What its stored mail is filed under: a new one when it is pointed at another account. */
  accountKey: string;
  host: string;
  port: number;
  username: string;
  /** `enc:v1:` under the mailbox key: its password. */
  sealedSecret: string;
  reader: string | null;
  pausedReason: string | null;
  pausedAt: Ts | null;
  pausedCount: number | null;
  uidValidity: string | null;
  lastUid: number | string | null;
  uidNext: number | string | null;
  baselineAt: Ts;
  movedAt: Ts;
  checkedAt: Ts | null;
  okAt: Ts | null;
  lastMessageAt: Ts | null;
  backlog: number;
  heldBack: string | null;
  errorCode: string | null;
  errorStep: string | null;
  errorDetail: string | null;
  errorAt: Ts | null;
  failingSince: Ts | null;
  alertedAt: Ts | null;
  plusAddressing: string;
  /** A hash of the plus-address test's secret, never the secret. */
  testHash: string | null;
  testSentAt: Ts | null;
  testFromUid: number | string | null;
  testPlainAt: Ts | null;
  testPlusAt: Ts | null;
  createdBy: Id | null;
  createdAt: Ts;
  updatedAt: Ts;
  /** The provider's stable id for the account that signed in (0178); null over IMAP. */
  subject: string | null;
  /** Where reading stands in the provider's own terms (0178): a Graph delta link or a Gmail history id. */
  cursor: string | null;
  /** When the provider ends the sign-in by itself (0178). */
  signInEndsAt: Ts | null;
  /** What the last plain test mail showed of this mailbox's server's sender checks (0180): `found`, `none`, `no-dmarc` or `unclear`. */
  senderCheck: string | null;
  /** The name that server writes its checks under, with `found` only (0180). */
  senderCheckServer: string | null;
  senderCheckAt: Ts | null;
}

/** The owner's own app at Microsoft or Google, which its mailboxes sign in through (0178). */
export interface AdminiumMailboxAppsTable {
  id: Id;
  provider: string;
  revision: number;
  clientId: string;
  /** `enc:v1:` under the mailbox key: the client secret. Never shown again. */
  sealedSecret: string;
  audience: string;
  tenant: string | null;
  createdBy: Id | null;
  createdAt: Ts;
  updatedAt: Ts;
}

/** A mailbox sign-in in progress, and how it ended (0178). */
export interface AdminiumMailboxSignInsTable {
  id: Id;
  stateHash: string;
  provider: string;
  /** `read` or `send`. */
  purpose: string;
  mailboxId: Id | null;
  address: string;
  shared: boolean | number;
  /** The PKCE verifier, sealed. */
  verifierSealed: string;
  redirectUri: string;
  createdBy: Id;
  outcome: string | null;
  outcomeAddress: string | null;
  outcomeMailbox: Id | null;
  expiresAt: Ts;
  createdAt: Ts;
}

/** The server's own mail going out through a Microsoft or Google sign-in (0178). One row at most. */
export interface AdminiumMailSendGrantsTable {
  id: Id;
  provider: string;
  account: string;
  subject: string;
  /** The refresh and access tokens, sealed. */
  sealedTokens: string;
  signInEndsAt: Ts | null;
  error: string | null;
  errorAt: Ts | null;
  createdBy: Id | null;
  createdAt: Ts;
  updatedAt: Ts;
}

/** The Resend account this server receives mail through: at most one row (0181). */
export interface AdminiumResendAccountsTable {
  id: Id;
  /** Always `resend`, unique: the one row. */
  slot: string;
  revision: number;
  /** What its stored mail is filed under: a new one for a key of another team. */
  accountKey: string;
  /** `enc:v1:` under the Resend key: the API key. */
  sealedKey: string;
  /** The key's last four characters. */
  keyHint: string;
  address: string | null;
  webhookId: string | null;
  /** `enc:v1:` under the Resend key: the webhook's signing secret. */
  sealedWebhookSecret: string | null;
  reader: string | null;
  baselineAt: Ts;
  /** The received time of the newest mail stored with every earlier one stored too. */
  watermarkAt: Ts;
  /** The id of the mail stored at `watermarkAt`. */
  watermarkId: string | null;
  checkedAt: Ts | null;
  okAt: Ts | null;
  lastMessageAt: Ts | null;
  /** The received time of the oldest mail waiting at Resend unread. */
  waitingSince: Ts | null;
  backlog: number;
  heldBack: string | null;
  errorCode: string | null;
  errorDetail: string | null;
  errorAt: Ts | null;
  failingSince: Ts | null;
  alertedAt: Ts | null;
  windowAlertedAt: Ts | null;
  /** `enc:v1:` under the Resend key: Gmail's forwarding code, until mail is forwarded or a day passes. */
  sealedGmailCode: string | null;
  gmailCodeAt: Ts | null;
  createdBy: Id | null;
  createdAt: Ts;
  updatedAt: Ts;
}

/** What became of one text. Holds no body and no number (0128). */
export interface AdminiumTextDeliveriesTable {
  id: Id;
  claimHash: string;
  messageHash: string;
  openMessageHash: string | null;
  phoneHash: string | null;
  keyVersion: number | null;
  phoneMasked: string | null;
  textClass: string;
  state: string;
  reason: string | null;
  provider: string | null;
  providerMessageId: string | null;
  providerStatus: string | null;
  providerErrorCode: string | null;
  segments: number | null;
  priceAmount: string | null;
  priceCurrency: string | null;
  estimatedSegments: number;
  encoding: string;
  version: number;
  attempts: number;
  attemptStartedAt: Ts | null;
  attemptAccount: string | null;
  mayHaveGoneAt: Ts | null;
  mayHaveGoneAccount: string | null;
  slotDay: string | null;
  stopOwedAt: Ts | null;
  reportTarget: string | null;
  settleOwedAt: Ts | null;
  createdAt: Ts;
  updatedAt: Ts;
  /** The app that sent it, and its template (0136). Null for a text no app sent. */
  aboutApp: string | null;
  aboutTemplate: string | null;
}

/** The daily limit's count for one business day (0128). */
export interface AdminiumTextSendDaysTable {
  day: string;
  used: number;
  updatedAt: Ts;
}

// waves 0130–0132 — marketing texts: runs, who each reaches, double opt-in

/** One marketing text run: a template sent to the people of one table (0130). */
export interface AdminiumTextRunsTable {
  id: Id;
  name: string;
  templateKey: string;
  /** The template's languages as they were when the run was made: JSON `{ locale: body }`. */
  content: string;
  connectionId: Id;
  personTable: string;
  viewId: Id | null;
  status: string;
  reason: string | null;
  scheduledAt: Ts;
  startedAt: Ts | null;
  finishedAt: Ts | null;
  waitingUntil: Ts | null;
  jobId: Id | null;
  createdBy: Id;
  cancelledBy: Id | null;
  createdAt: Ts;
  updatedAt: Ts;
}

/** One person a marketing text run judged. Holds no number and no word of the message (0131). */
export interface AdminiumTextRunRecipientsTable {
  id: Id;
  runId: Id;
  connectionId: Id;
  personTable: string;
  personKey: string;
  name: string | null;
  phoneHash: string | null;
  keyVersion: number | null;
  phoneMasked: string | null;
  country: string | null;
  locale: string | null;
  state: string;
  reason: string | null;
  deliveryId: Id | null;
  tries: number;
  claim: string | null;
  createdAt: Ts;
  updatedAt: Ts;
}

/** A marketing yes waiting for its confirmation (0132). */
export interface AdminiumTextConfirmationsTable {
  id: Id;
  consentEventId: Id;
  phoneHash: string;
  keyVersion: number;
  phoneMasked: string | null;
  connectionId: Id | null;
  personTable: string | null;
  personKey: string | null;
  language: string | null;
  state: string;
  requestedAt: Ts;
  requestedBy: Id | null;
  confirmedAt: Ts | null;
  ip: string | null;
  userAgent: string | null;
}

/** A conversation with one number, for one app (0134). */
export interface AdminiumTextThreadsTable {
  id: Id;
  phoneHash: string;
  keyVersion: number;
  /** Empty when no app texted the number. */
  appKey: string;
  /** The number, sealed under a key from the address keys. */
  phoneEncrypted: string | null;
  phoneMasked: string | null;
  /** The business's own number the customer wrote to. */
  line: string | null;
  recordConnection: string | null;
  recordTable: string | null;
  recordKey: string | null;
  lastAt: Ts;
  lastDirection: string;
  lastKind: string;
  unread: number;
  readAt: Ts | null;
  readById: string | null;
  readByLabel: string | null;
  createdAt: Ts;
  updatedAt: Ts;
}

/** One message of a conversation (0134). */
export interface AdminiumTextThreadMessagesTable {
  id: Id;
  threadId: string;
  direction: string;
  kind: string;
  /** The words, sealed under a key from the address keys. */
  sealedBody: string | null;
  eventId: string | null;
  deliveryId: string | null;
  outcome: string | null;
  byId: string | null;
  byLabel: string | null;
  at: Ts;
  createdAt: Ts;
}

/** Whether one app's replies are read, as a person set it (0135). */
export interface AdminiumTextReplySwitchesTable {
  appKey: string;
  replies: string;
  changedById: string | null;
  changedByLabel: string | null;
  changedAt: Ts;
}

/** When a number last got the "this number is not read" answer (0135). */
export interface AdminiumTextAutoAnswersTable {
  id: Id;
  phoneHash: string;
  keyVersion: number;
  answeredAt: Ts;
}

export interface AdminiumSourceDaysTable {
  installId: string;
  source: string;
  /** `YYYY-MM-DD`, UTC. */
  day: string;
  spender: string;
  calls: number;
  /** The calls running now, let go when each settles. */
  held: number;
  changedAt: Ts;
}

/**
 * Wave 0107 — one app install's shipping choices: its carrier and its Ship
 * from address (JSON, parsed by the engine with a schema).
 */
export interface AdminiumShippingSettingsTable {
  installId: string;
  activeCarrier: string | null;
  shipFrom: ColumnType<unknown, string | null | undefined, string | null>;
  /** Wave 0110: the label size this shop asks carriers for. */
  labelSize: ColumnType<string | null, string | null | undefined, string | null>;
  /** Wave 0113: the countries this shop delivers to and its customs defaults. */
  international: ColumnType<unknown, string | null | undefined, string | null>;
  updatedBy: string | null;
  updatedAt: Ts;
}

/**
 * Wave 0107 — the one live quote of an order slot. Holds a keyed hash of what
 * it was given for, never a name, an address or a phone.
 */
export interface AdminiumShippingQuotesTable {
  id: Id;
  installId: string;
  connectionId: string;
  tableRef: string;
  rowKey: string;
  purpose: string;
  parcelNumber: number;
  carrierKey: string;
  /** Wave 0108: the account the quote was priced under. */
  accountFingerprint: ColumnType<string | null, string | null | undefined, string | null>;
  /** Wave 0109: what was weighed and measured, so a purchase names only a quote and a rate. */
  parcel: ColumnType<unknown, string | null | undefined, string | null>;
  /** Wave 0113: what the person who ticked the customs declaration chose. */
  customs: ColumnType<unknown, string | null | undefined, string | null>;
  detailsHash: string;
  rates: JsonColumn;
  createdBy: string | null;
  createdAt: Ts;
  expiresAt: Ts;
}

/**
 * Wave 0108 — what a carrier said of the key saved for one carrier install.
 * The key itself is in the encrypted credential store; this holds its last
 * four characters and keyed hashes.
 */
export interface AdminiumShippingAccountsTable {
  carrierInstallId: string;
  mode: string;
  fingerprint: string;
  keyHash: string;
  keyHint: string;
  state: string;
  carriers: JsonColumn;
  checkedBy: string | null;
  checkedAt: Ts;
}

/** Wave 0108 — what one app install lets people spend who do not manage shipping. */
export interface AdminiumShippingLimitsTable {
  installId: string;
  labelLimit: string | null;
  labelCurrency: string | null;
  dailyLabels: number | null;
  packersAbroad: ColumnType<unknown, boolean, boolean>;
  updatedBy: string | null;
  updatedAt: Ts;
}

/** Wave 0111 — one carrier install's webhook, its health and its refresh pace. The token is held only as a keyed hash. */
export interface AdminiumShippingTrackInstallsTable {
  carrierInstallId: string;
  tokenHash: ColumnType<string | null, string | null | undefined, string | null>;
  tokenHint: ColumnType<string | null, string | null | undefined, string | null>;
  tokenMadeAt: ColumnType<Ts | null, number | null | undefined, number | null>;
  firstAt: ColumnType<Ts | null, number | null | undefined, number | null>;
  lastAt: ColumnType<Ts | null, number | null | undefined, number | null>;
  lastBadAt: ColumnType<Ts | null, number | null | undefined, number | null>;
  refreshedAt: ColumnType<Ts | null, number | null | undefined, number | null>;
  pollOnAt: ColumnType<Ts | null, number | null | undefined, number | null>;
  pollMonth: ColumnType<string | null, string | null | undefined, string | null>;
  pollCalls: number;
  updatedAt: Ts;
}

/** Wave 0111 — where one booked parcel is. */
export interface AdminiumShippingParcelsTable {
  bookingId: string;
  carrierInstallId: string;
  status: ColumnType<string | null, string | null | undefined, string | null>;
  statusRank: number;
  statusAt: ColumnType<Ts | null, number | null | undefined, number | null>;
  triedAt: ColumnType<Ts | null, number | null | undefined, number | null>;
  checkedAt: ColumnType<Ts | null, number | null | undefined, number | null>;
  polledAt: ColumnType<Ts | null, number | null | undefined, number | null>;
  flag: ColumnType<string | null, string | null | undefined, string | null>;
  numberChangedAt: ColumnType<Ts | null, number | null | undefined, number | null>;
  numberAt: ColumnType<Ts | null, number | null | undefined, number | null>;
  oldNumbers: ColumnType<string | null, string | null | undefined, string | null>;
  updatedAt: Ts;
}

/** Wave 0111 — what a webhook said, stored once. Never an address or a name. */
export interface AdminiumShippingTrackEventsTable {
  id: Id;
  carrierInstallId: string;
  dedupeHash: string;
  kind: string;
  tracking: string | null;
  transactionId: string | null;
  rateRef: string | null;
  status: string;
  statusAt: Ts | null;
  trackingUrl: string | null;
  state: string;
  outcome: ColumnType<string | null, string | null | undefined, string | null>;
  receivedAt: Ts;
  processedAt: ColumnType<Ts | null, number | null | undefined, number | null>;
}

/**
 * Wave 0109 — one attempt to buy a label, written before the carrier is
 * called. Holds a keyed hash of the shipment, never a name or an address.
 */
export interface AdminiumShippingBookingsTable {
  id: Id;
  installId: string;
  carrierInstallId: string;
  carrierKey: string;
  connectionId: string;
  tableRef: string;
  tableName: string;
  rowKey: string;
  purpose: string;
  parcelNumber: number;
  reference: string;
  openKey: string | null;
  state: string;
  mode: string;
  accountFingerprint: string;
  detailsHash: string;
  service: string;
  rateCode: string;
  handleSealed: string | null;
  quotedAmount: string;
  quotedCurrency: string;
  amount: string | null;
  currency: string | null;
  chargeDiffers: ColumnType<unknown, boolean, boolean>;
  carrierShipmentId: string | null;
  tracking: string | null;
  carrierName: string | null;
  carrierToken: string | null;
  trackingUrl: string | null;
  labelRef: string | null;
  /** Wave 0110: the stored customs invoice, the size asked for and got, and when the label's file stops being kept. */
  customsRef: ColumnType<string | null, string | null | undefined, string | null>;
  /** Wave 0113: the carrier said this label has a customs invoice. */
  customsDue: ColumnType<unknown, boolean | null | undefined, boolean | null>;
  labelSize: ColumnType<string | null, string | null | undefined, string | null>;
  labelSizeGot: ColumnType<string | null, string | null | undefined, string | null>;
  labelClockAt: ColumnType<Ts | null, number | null | undefined, number | null>;
  labelGoneAt: ColumnType<Ts | null, number | null | undefined, number | null>;
  labelGoneWhy: ColumnType<string | null, string | null | undefined, string | null>;
  voidState: ColumnType<string | null, string | null | undefined, string | null>;
  voidBy: ColumnType<string | null, string | null | undefined, string | null>;
  voidAskedAt: ColumnType<number | null, number | null | undefined, number | null>;
  voidHeardAt: ColumnType<number | null, number | null | undefined, number | null>;
  voidSettledAt: ColumnType<number | null, number | null | undefined, number | null>;
  voidReference: ColumnType<string | null, string | null | undefined, string | null>;
  voidAmount: ColumnType<string | null, string | null | undefined, string | null>;
  voidCurrency: ColumnType<string | null, string | null | undefined, string | null>;
  voidMessage: ColumnType<string | null, string | null | undefined, string | null>;
  countedDay: string | null;
  countHeld: ColumnType<unknown, boolean, boolean>;
  reason: string | null;
  duplicates: number;
  createdBy: string | null;
  releasedBy: string | null;
  createdAt: Ts;
  calledAt: ColumnType<number | null, number | null | undefined, number | null>;
  answeredAt: ColumnType<number | null, number | null | undefined, number | null>;
  releasedAt: ColumnType<number | null, number | null | undefined, number | null>;
  checkedAt: ColumnType<number | null, number | null | undefined, number | null>;
  copiedAt: ColumnType<number | null, number | null | undefined, number | null>;
  appliedAt: ColumnType<number | null, number | null | undefined, number | null>;
  updatedAt: Ts;
}

/** Wave 0108 — the labels counted against one app install's daily limit, per shop day. */
export interface AdminiumShippingDayLabelsTable {
  installId: string;
  day: string;
  labels: number;
}

/**
 * Wave 0095 (made again over 0094's) — one model call the chat answerer made
 * for a network address (a keyed hash, never the address), with no
 * conversation id: read for three hours, then swept.
 */
export interface AdminiumChatAiAddressesTable {
  id: Id;
  installId: string;
  addOn: string;
  addressHash: string;
  /** 1 when the call was the first of a new conversation for this address, else 0. */
  first: number;
  /** The tokens the call held, then what it spent. */
  tokens: number;
  createdAt: Ts;
}

/** Wave 0096 — how many times strangers saw a page or a form on one day (the business's day), per install, kind, thing and place. */
export interface AdminiumViewDaysTable {
  installId: string;
  /** `page`, `form-page`, `form-opened` or `form-sent`. */
  kind: string;
  /** The counted row's key, as text. */
  thing: string;
  /** The page key a form sat on; `''` for none. */
  place: string;
  /** `YYYY-MM-DD`, in the business's time zone. */
  day: string;
  views: number;
}

/** Wave 0169 — one door's different visitors of one day, as a HyperLogLog sketch (base64; `view-sketch.ts`). */
export interface AdminiumViewVisitorsTable {
  installId: string;
  kind: string;
  door: string;
  day: string;
  sketch: string;
}

/** Wave 0171 — one counted look of a signed-in customer at a row. */
export interface AdminiumCustomerActivityTable {
  id: string;
  installId: string;
  /** The entry's ref. */
  entry: string;
  /** The customer's own row: its table and key. */
  claimedTable: string;
  claimedRow: string;
  /** The row looked at, its key as text. */
  thing: string;
  at: number;
}

/** Wave 0170 — monthly totals kept forever: a thing's views, a door's visitor-days, or one value of where visitors came from. */
export interface AdminiumViewMonthsTable {
  installId: string;
  kind: string;
  /** `''` on a door's and a dimension's rows. */
  thing: string;
  place: string;
  /** `''` for a thing of an install removed since. */
  door: string;
  /** `YYYY-MM`. */
  month: string;
  /** `''` on a thing's and a door's rows. */
  dim: string;
  value: string;
  views: number;
  visitorDays: number;
}

/** Wave 0170 — the last day rolled into the months. */
export interface AdminiumViewRollupTable {
  name: string;
  rolledThrough: string;
}

/** Wave 0169 — one install's random salt of one day: deleted as soon as the day has ended in the business's zone. */
export interface AdminiumViewSaltsTable {
  installId: string;
  day: string;
  salt: string;
}

/**
 * Wave 0164 — a board's Insights lines: one row per board and figure, the board's own row with figure `''`.
 */
export interface AdminiumInsightsTable {
  boardId: string;
  /** A layout item's instance id; `''` for the board's own row. */
  figureId: string;
  /** A figure's line as the nightly job read it (`InsightLine`); NULL on the board's own row. */
  line: JsonColumn | null;
  computedAt: ColumnType<number, number | undefined, number>;
  viewedAt: ColumnType<number, number | undefined, number>;
}

/**
 * Wave 0167 — what Milo changed on a board, so it can be undone: the board's history, the newest 10 per
 * board. `configBefore` is the page config before the change (NULL for a board Milo made).
 */
export interface AdminiumBoardChangesTable {
  id: string;
  pageId: string;
  userId: string;
  /** The tool that made it: `make_board`, `add_figure`, … */
  tool: string;
  /** What changed, as ids and titles a screen words (`BoardChangeSummary`). */
  summary: JsonColumn | null;
  configBefore: JsonColumn | null;
  revisionAfter: number;
  createdAt: number;
  undoneAt: ColumnType<number, number | undefined, number>;
  undoneRevision: ColumnType<number, number | undefined, number>;
}

/**
 * Wave 0165 — what one door's counted views were, per day, by one dimension: `source` (the site a visitor
 * came from, folded), `utm_source`, `utm_medium`, `utm_campaign`; each view measured writes one value per dimension.
 */
export interface AdminiumViewFacetsTable {
  installId: string;
  kind: string;
  /** The public place: `pages`, `forms`, `site:<app>`, `app:<app>`. */
  door: string;
  /** `YYYY-MM-DD`, in the business's time zone. */
  day: string;
  dim: string;
  value: string;
  views: number;
}

/** Wave 0168 — one version of a visitor banner group's words: when it was shown, and what it covered. */
export interface AdminiumViewLedgerTable {
  choiceGroup: string;
  version: string;
  fromAt: number;
  toAt: number | null;
  /** JSON as text: the setting's part the version covered. */
  snapshot: string;
}

/** Wave 0168 — how many said yes and no to one version of a group's words, on one day (UTC). */
export interface AdminiumViewLedgerDaysTable {
  choiceGroup: string;
  version: string;
  day: string;
  yesCount: number;
  noCount: number;
}

/** Wave 0097 — a visitor who said yes to "Per visitor": a keyed hash of their cookie's random id, never the id. */
export interface AdminiumVisitorsTable {
  id: string;
  host: string;
  saidYesAt: Ts;
  wordingVersion: string;
  /** The address of a form they sent, as the address keys hash it; null until they send one. */
  addressHash: string | null;
  keyVersion: number | null;
  lastSeenAt: Ts;
}

/** Wave 0097 — one counted view of a visitor who said yes. */
export interface AdminiumVisitsTable {
  id: Id;
  visitorId: string;
  installId: string;
  kind: string;
  thing: string;
  at: Ts;
}

/** Wave 0089 — a whole number the server counts for its operator, by name (operator AI tokens, the start prompt run). */
export interface AdminiumOperatorTalliesTable {
  name: string;
  amount: number;
  changedAt: Ts;
}

/** Wave 0079 — a value an app's deployment-wide part wrote, and what was there before it. */
export interface AdminiumAppInstanceUndoTable {
  id: Id;
  /** The install (`adminium_manifests.id`). */
  manifestId: Id;
  /** `setting` | `word` | `email` | `locale`. */
  kind: string;
  /** The value's name in its store: a setting key, `<locale>:<namespace>:<key>`, `<key>/<locale>`, a language id. */
  item: string;
  /** `{ v }` as it was before the first install wrote it; null when nothing was set. */
  before: JsonColumn | null;
  /** `{ v }` as the install last wrote it. */
  applied: JsonColumn;
  createdAt: Ts;
  updatedAt: Ts;
}

/** Wave 0078 — an app update that moved its version and has not finished writing what it brings. */
export interface AdminiumAppUpdatesTable {
  /** The install (`adminium_manifests.id`): one unfinished update each at most. */
  manifestId: Id;
  fromVersion: string;
  toVersion: string;
  /** JSON array of the table refs the version before had. */
  fromTables: JsonColumn;
  /** The step it stopped at; null while it runs. */
  stoppedAt: string | null;
  startedAt: Ts;
  updatedAt: Ts;
}

/** Wave 0077 — a row an install made of a part its file carries (a report, an invoice layout, a scheduled report). */
export interface AdminiumAppPartsTable {
  id: Id;
  /** The install (`adminium_manifests.id`). */
  manifestId: Id;
  /** `report` | `invoice-layout` | `scheduled-report`. */
  kind: string;
  /** The entry's key in the file. */
  partKey: string;
  /** The row it made. */
  targetId: Id;
  /** A fingerprint of what it wrote: a row whose own no longer matches was changed by somebody. */
  contentHash: string;
  createdAt: Ts;
  updatedAt: Ts;
}

/** Wave 0074 — a file a stranger uploaded: what it was taken for, from where (a keyed hash), and whose it became. */
export interface AdminiumPublicUploadsTable {
  id: string;
  bindingKind: string;
  bindingKey: string;
  addressKey: string;
  /** NULL once the sweep took an unattached file away. */
  name: string | null;
  size: number;
  kind: string;
  fileId: Id | null;
  createdAt: Ts;
  expiresAt: Ts | null;
  attachedAt: Ts | null;
  ownerConnectionId: Id | null;
  ownerTable: string | null;
  ownerKey: string | null;
  removedAt: Ts | null;
}

/** One Save as app (wave 0075): a version of a key is saved once. */
export interface AdminiumAppSavesTable {
  id: Id;
  appKey: string;
  version: string;
  /** Drawn on the first save of a dashboard; never an instance id. */
  lineage: string;
  connectionId: Id | null;
  /** Where it was made, as the person named it; never a hostname. */
  label: string;
  savedBy: Id | null;
  savedAt: Ts;
  /** `sha512-<base64>` of the file. */
  integrity: string;
  bytes: number;
  /** The kept copy, for "Download again". */
  fileId: Id | null;
  /** The app's name and description as saved (wave 0086); null on a save from before it. */
  name: string | null;
  description: string | null;
  icon: string | null;
  /**
   * What the file carried that needs the saver's own rights (wave 0087):
   * `{ rows: { <tableId>: [columns] }, personal: [tableIds], files, instance }`.
   * "Download again" asks the same of whoever downloads it. Null on a save
   * from before the wave: only its saver downloads it again.
   */
  carried: JsonColumn | null;
}

/** What an install still needs from a person (wave 0075). */
export interface AdminiumAppAfterInstallTable {
  id: Id;
  /** The install, FK CASCADE. */
  manifestId: Id;
  appKey: string;
  kind: string;
  item: string;
  field: string;
  done: BoolColumn;
  doneBy: Id | null;
  doneAt: Ts | null;
  createdAt: Ts;
}

/** A named group of databases on one server (wave 0075). */
export interface AdminiumWorkspacesTable {
  id: Id;
  /** Unique, at most 80. */
  name: string;
  /** Drives the switcher, the link rule and the sender rule. */
  position: number;
  /** The workspace's own sender; NULL = the server's. */
  senderName: string | null;
  senderFrom: string | null;
  senderReplyTo: string | null;
  senderPostal: string | null;
  createdBy: Id | null;
  createdAt: Ts;
  updatedAt: Ts;
}

/** Which databases a workspace holds; both FKs CASCADE (wave 0075). */
export interface AdminiumWorkspaceConnectionsTable {
  workspaceId: Id;
  connectionId: Id;
  createdAt: Ts;
}

/** The chosen workspaces of an item whose `shown_in` is `chosen` (wave 0075). */
export interface AdminiumItemWorkspacesTable {
  /** `email-template` | `report` | `invoice` */
  kind: string;
  itemId: Id;
  workspaceId: Id;
}

/** A whole workspace saved as one file (wave 0075). */
export interface AdminiumWorkspaceSavesTable {
  id: Id;
  workspaceId: Id | null;
  name: string;
  label: string;
  savedBy: Id | null;
  savedAt: Ts;
  integrity: string;
  bytes: number;
  /** JSON array of `app_saves.id`, in the file's order. */
  appSaveIds: JsonColumn;
  /** The `workspace.json` as written. */
  document: string;
}

/** The install of a workspace file, surviving a reload (wave 0075). */
export interface AdminiumWorkspaceInstallsTable {
  id: Id;
  integrity: string;
  staged: string;
  name: string;
  apps: JsonColumn;
  workspaceChoice: JsonColumn | null;
  /** staged | running | stopped | done | discarded */
  state: string;
  runLock: string | null;
  lockedAt: Ts | null;
  /** The file's `workspace.json` as uploaded (0082). */
  document: string | null;
  createdBy: Id | null;
  createdAt: Ts;
  updatedAt: Ts;
}

/** The full meta-store database — every adminium_* table (BRIEF). */
export interface MetaDB {
  adminium_migrations: AdminiumMigrationsTable;
  adminium_settings: AdminiumSettingsTable;
  adminium_users: AdminiumUsersTable;
  adminium_user_prefs: AdminiumUserPrefsTable;
  adminium_sessions: AdminiumSessionsTable;
  adminium_password_resets: AdminiumPasswordResetsTable;
  adminium_email_changes: AdminiumEmailChangesTable;
  adminium_person_links: AdminiumPersonLinksTable;
  adminium_roles: AdminiumRolesTable;
  adminium_role_permissions: AdminiumRolePermissionsTable;
  adminium_user_roles: AdminiumUserRolesTable;
  adminium_api_keys: AdminiumApiKeysTable;
  adminium_files: AdminiumFilesTable;
  adminium_storage_destinations: AdminiumStorageDestinationsTable;
  adminium_connections: AdminiumConnectionsTable;
  adminium_schema_snapshots: AdminiumSchemaSnapshotsTable;
  adminium_schema_overrides: AdminiumSchemaOverridesTable;
  adminium_schema_changes: AdminiumSchemaChangesTable;
  adminium_pages: AdminiumPagesTable;
  adminium_views: AdminiumViewsTable;
  adminium_jobs: AdminiumJobsTable;
  adminium_audit_log: AdminiumAuditLogTable;
  adminium_notifications: AdminiumNotificationsTable;
  adminium_read_log: AdminiumReadLogTable;
  adminium_holds: AdminiumHoldsTable;
  adminium_package_reviews: AdminiumPackageReviewsTable;
  adminium_landing_v1: AdminiumLandingV1Table;
  adminium_hold_keys: AdminiumHoldKeysTable;
  adminium_sweep_runs: AdminiumSweepRunsTable;
  adminium_left_looks: AdminiumLeftLooksTable;
  adminium_left_files: AdminiumLeftFilesTable;
  adminium_record_periods: AdminiumRecordPeriodsTable;
  adminium_surface_members: AdminiumSurfaceMembersTable;
  adminium_row_surfaces: AdminiumRowSurfacesTable;
  adminium_shared_rows: AdminiumSharedRowsTable;
  adminium_refund_notes: AdminiumRefundNotesTable;
  adminium_notification_prefs: AdminiumNotificationPrefsTable;
  adminium_llm_runs: AdminiumLlmRunsTable;
  adminium_automations: AdminiumAutomationsTable;
  adminium_automation_runs: AdminiumAutomationRunsTable;
  adminium_scheduled_reports: AdminiumScheduledReportsTable;
  adminium_exports: AdminiumExportsTable;
  adminium_imports: AdminiumImportsTable;
  adminium_email_templates: AdminiumEmailTemplatesTable;
  adminium_text_templates: AdminiumTextTemplatesTable;
  adminium_email_blocks: AdminiumEmailBlocksTable;
  adminium_email_runs: AdminiumEmailRunsTable;
  adminium_invoice_documents: AdminiumInvoiceDocumentsTable;
  adminium_report_documents: AdminiumReportDocumentsTable;
  adminium_document_profiles: AdminiumDocumentProfilesTable;
  adminium_documents: AdminiumDocumentsTable;
  adminium_original_dues: AdminiumOriginalDuesTable;
  adminium_original_numbers: AdminiumOriginalNumbersTable;
  adminium_document_sequences: AdminiumDocumentSequencesTable;
  adminium_add_on_settings: AdminiumAddOnSettingsTable;
  adminium_webhooks: AdminiumWebhooksTable;
  adminium_webhook_deliveries: AdminiumWebhookDeliveriesTable;
  adminium_feature_flags: AdminiumFeatureFlagsTable;
  adminium_manifests: AdminiumManifestsTable;
  adminium_app_tables: AdminiumAppTablesTable;
  adminium_app_outboxes: AdminiumAppOutboxesTable;
  adminium_manifest_attachments: AdminiumManifestAttachmentsTable;
  adminium_add_on_credentials: AdminiumAddOnCredentialsTable;
  adminium_connected_accounts: AdminiumConnectedAccountsTable;
  adminium_calendar_sync: AdminiumCalendarSyncTable;
  adminium_calendar_events: AdminiumCalendarEventsTable;
  adminium_calendar_dirty: AdminiumCalendarDirtyTable;
  adminium_calendar_channels: AdminiumCalendarChannelsTable;
  adminium_calendar_clashes: AdminiumCalendarClashesTable;
  adminium_connect_links: AdminiumConnectLinksTable;
  adminium_oauth_flows: AdminiumOauthFlowsTable;
  adminium_changelog_seen: AdminiumChangelogSeenTable;
  adminium_locales: AdminiumLocalesTable;
  adminium_translations: AdminiumTranslationsTable;
  adminium_translation_runs: AdminiumTranslationRunsTable;
  adminium_translation_scopes: AdminiumTranslationScopesTable;
  adminium_public_scopes: AdminiumPublicScopesTable;
  adminium_public_keys: AdminiumPublicKeysTable;
  adminium_public_sessions: AdminiumPublicSessionsTable;
  adminium_public_devices: AdminiumPublicDevicesTable;
  adminium_public_challenges: AdminiumPublicChallengesTable;
  adminium_public_proofs: AdminiumPublicProofsTable;
  adminium_public_endpoints: AdminiumPublicEndpointsTable;
  adminium_public_request_stats: AdminiumPublicRequestStatsTable;
  adminium_public_api_state: AdminiumPublicApiStateTable;
  adminium_project_files: AdminiumProjectFilesTable;
  adminium_project_apps: AdminiumProjectAppsTable;
  adminium_option_lists: AdminiumOptionListsTable;
  adminium_assistant_sessions: AdminiumAssistantSessionsTable;
  adminium_assistant_turns: AdminiumAssistantTurnsTable;
  adminium_assistant_use: AdminiumAssistantUseTable;
  adminium_picture_use: AdminiumPictureUseTable;
  adminium_studio_runs: AdminiumStudioRunsTable;
  adminium_video_assets: AdminiumVideoAssetsTable;
  adminium_video_providers: AdminiumVideoProvidersTable;
  adminium_timetable_runs: AdminiumTimetableRunsTable;
  adminium_point_marks: AdminiumPointMarksTable;
  adminium_outside_channels: AdminiumOutsideChannelsTable;
  adminium_outside_sends: AdminiumOutsideSendsTable;
  adminium_outside_parts: AdminiumOutsidePartsTable;
  adminium_books_matches: AdminiumBooksMatchesTable;
  adminium_books_rules: AdminiumBooksRulesTable;
  adminium_books_answers: AdminiumBooksAnswersTable;
  adminium_books_notes: AdminiumBooksNotesTable;
  adminium_books_files: AdminiumBooksFilesTable;
  adminium_books_real: AdminiumBooksRealTable;
  adminium_books_seen: AdminiumBooksSeenTable;
  adminium_records_said: AdminiumRecordsSaidTable;
  adminium_media_positions: AdminiumMediaPositionsTable;
  adminium_teams: AdminiumTeamsTable;
  adminium_team_members: AdminiumTeamMembersTable;
  adminium_automation_spells: AdminiumAutomationSpellsTable;
  adminium_notification_schedules: AdminiumNotificationSchedulesTable;
  adminium_payment_attempts: AdminiumPaymentAttemptsTable;
  adminium_payment_events: AdminiumPaymentEventsTable;
  adminium_payments: AdminiumPaymentsTable;
  adminium_refunds: AdminiumRefundsTable;
  adminium_payment_links: AdminiumPaymentLinksTable;
  adminium_payable_profiles: AdminiumPayableProfilesTable;
  adminium_payment_methods: AdminiumPaymentMethodsTable;
  adminium_payment_settings: AdminiumPaymentSettingsTable;
  adminium_payment_counters: AdminiumPaymentCountersTable;
  adminium_removed_rows: AdminiumRemovedRowsTable;
  adminium_address_keys: AdminiumAddressKeysTable;
  adminium_consent_log: AdminiumConsentLogTable;
  adminium_consent_confirmations: AdminiumConsentConfirmationsTable;
  adminium_legal_sources: AdminiumLegalSourcesTable;
  adminium_legal_drafts: AdminiumLegalDraftsTable;
  adminium_legal_versions: AdminiumLegalVersionsTable;
  adminium_legal_texts: AdminiumLegalTextsTable;
  adminium_legal_imports: AdminiumLegalImportsTable;
  adminium_outbox_day_counts: AdminiumOutboxDayCountsTable;
  adminium_stop_list: AdminiumStopListTable;
  adminium_email_notice_endpoints: AdminiumEmailNoticeEndpointsTable;
  adminium_email_dkim_keys: AdminiumEmailDkimKeysTable;
  adminium_email_run_contents: AdminiumEmailRunContentsTable;
  adminium_email_sends: AdminiumEmailSendsTable;
  adminium_email_send_counters: AdminiumEmailSendCountersTable;
  adminium_privacy_exports: AdminiumPrivacyExportsTable;
  adminium_form_marks: AdminiumFormMarksTable;
  adminium_review_holds: AdminiumReviewHoldsTable;
  adminium_review_deletions: AdminiumReviewDeletionsTable;
  adminium_memberships: AdminiumMembershipsTable;
  adminium_membership_periods: AdminiumMembershipPeriodsTable;
  adminium_membership_prices: AdminiumMembershipPricesTable;
  adminium_membership_events: AdminiumMembershipEventsTable;
  adminium_membership_settings: AdminiumMembershipSettingsTable;
  adminium_membership_notices: AdminiumMembershipNoticesTable;
  adminium_membership_cancel_requests: AdminiumMembershipCancelRequestsTable;
  adminium_membership_price_offers: AdminiumMembershipPriceOffersTable;
  adminium_membership_pauses: AdminiumMembershipPausesTable;
  adminium_trial_history: AdminiumTrialHistoryTable;
  adminium_quiz_keys: AdminiumQuizKeysTable;
  adminium_quiz_draws: AdminiumQuizDrawsTable;
  adminium_chat_available: AdminiumChatAvailableTable;
  adminium_public_uploads: AdminiumPublicUploadsTable;
  adminium_app_saves: AdminiumAppSavesTable;
  adminium_app_after_install: AdminiumAppAfterInstallTable;
  adminium_workspaces: AdminiumWorkspacesTable;
  adminium_workspace_connections: AdminiumWorkspaceConnectionsTable;
  adminium_item_workspaces: AdminiumItemWorkspacesTable;
  adminium_workspace_saves: AdminiumWorkspaceSavesTable;
  adminium_workspace_installs: AdminiumWorkspaceInstallsTable;
  adminium_app_parts: AdminiumAppPartsTable;
  adminium_app_updates: AdminiumAppUpdatesTable;
  adminium_app_instance_undo: AdminiumAppInstanceUndoTable;
  adminium_app_after_install_hidden: AdminiumAppAfterInstallHiddenTable;
  adminium_operator_holds: AdminiumOperatorHoldsTable;
  adminium_operator_tallies: AdminiumOperatorTalliesTable;
  adminium_payment_readers: AdminiumPaymentReadersTable;
  adminium_chat_ai_days: AdminiumChatAiDaysTable;
  adminium_chat_ai_addresses: AdminiumChatAiAddressesTable;
  adminium_view_days: AdminiumViewDaysTable;
  adminium_view_facets: AdminiumViewFacetsTable;
  adminium_insights: AdminiumInsightsTable;
  adminium_board_changes: AdminiumBoardChangesTable;
  adminium_view_ledger: AdminiumViewLedgerTable;
  adminium_view_ledger_days: AdminiumViewLedgerDaysTable;
  adminium_view_salts: AdminiumViewSaltsTable;
  adminium_view_visitors: AdminiumViewVisitorsTable;
  adminium_view_months: AdminiumViewMonthsTable;
  adminium_view_rollup: AdminiumViewRollupTable;
  adminium_customer_activity: AdminiumCustomerActivityTable;
  adminium_visitors: AdminiumVisitorsTable;
  adminium_visits: AdminiumVisitsTable;
  adminium_source_days: AdminiumSourceDaysTable;
  adminium_shipping_settings: AdminiumShippingSettingsTable;
  adminium_shipping_quotes: AdminiumShippingQuotesTable;
  adminium_shipping_accounts: AdminiumShippingAccountsTable;
  adminium_shipping_limits: AdminiumShippingLimitsTable;
  adminium_shipping_day_labels: AdminiumShippingDayLabelsTable;
  adminium_shipping_bookings: AdminiumShippingBookingsTable;
  adminium_shipping_track_installs: AdminiumShippingTrackInstallsTable;
  adminium_shipping_parcels: AdminiumShippingParcelsTable;
  adminium_shipping_track_events: AdminiumShippingTrackEventsTable;
  adminium_calendar_feeds: AdminiumCalendarFeedsTable;
  adminium_pin_devices: AdminiumPinDevicesTable;
  adminium_pin_codes: AdminiumPinCodesTable;
  adminium_pin_noted: AdminiumPinNotedTable;
  adminium_status_links: AdminiumStatusLinksTable;
  adminium_status_link_copies: AdminiumStatusLinkCopiesTable;
  adminium_sms_accounts: AdminiumSmsAccountsTable;
  adminium_text_stop_list: AdminiumTextStopListTable;
  adminium_text_consent_log: AdminiumTextConsentLogTable;
  adminium_inbound_events: AdminiumInboundEventsTable;
  adminium_mailboxes: AdminiumMailboxesTable;
  adminium_mailbox_apps: AdminiumMailboxAppsTable;
  adminium_mailbox_sign_ins: AdminiumMailboxSignInsTable;
  adminium_mail_send_grants: AdminiumMailSendGrantsTable;
  adminium_mail_files: AdminiumMailFilesTable;
  adminium_resend_accounts: AdminiumResendAccountsTable;
  adminium_text_deliveries: AdminiumTextDeliveriesTable;
  adminium_text_send_days: AdminiumTextSendDaysTable;
  adminium_text_runs: AdminiumTextRunsTable;
  adminium_text_run_recipients: AdminiumTextRunRecipientsTable;
  adminium_text_confirmations: AdminiumTextConfirmationsTable;
  adminium_text_threads: AdminiumTextThreadsTable;
  adminium_text_thread_messages: AdminiumTextThreadMessagesTable;
  adminium_text_reply_switches: AdminiumTextReplySwitchesTable;
  adminium_text_auto_answers: AdminiumTextAutoAnswersTable;
}

/**
 * Every physical table name, each after every table its foreign keys point at.
 * Moving the meta store inserts in this order, and Postgres and MySQL check a
 * foreign key as each row lands: a new table goes after the tables it
 * references (the relocate order test reads the real keys and says which).
 */
export const META_TABLE_NAMES = [
  'adminium_migrations',
  'adminium_users',
  'adminium_workspaces',
  'adminium_user_prefs',
  'adminium_sessions',
  'adminium_password_resets',
  'adminium_email_changes',
  'adminium_person_links',
  'adminium_settings',
  'adminium_storage_destinations',
  'adminium_files',
  'adminium_connections',
  'adminium_manifests',
  'adminium_roles',
  'adminium_role_permissions',
  'adminium_user_roles',
  'adminium_api_keys',
  'adminium_schema_snapshots',
  'adminium_schema_overrides',
  'adminium_schema_changes',
  'adminium_pages',
  'adminium_views',
  'adminium_jobs',
  'adminium_audit_log',
  'adminium_notifications',
  'adminium_read_log',
  'adminium_holds',
  'adminium_hold_keys',
  'adminium_sweep_runs',
  'adminium_left_looks',
  'adminium_left_files',
  'adminium_record_periods',
  'adminium_notification_prefs',
  'adminium_llm_runs',
  'adminium_automations',
  'adminium_automation_runs',
  'adminium_scheduled_reports',
  'adminium_exports',
  'adminium_imports',
  'adminium_email_templates',
  'adminium_text_templates',
  'adminium_email_blocks',
  'adminium_email_runs',
  'adminium_invoice_documents',
  'adminium_report_documents',
  'adminium_document_profiles',
  'adminium_documents',
  'adminium_original_dues',
  'adminium_original_numbers',
  'adminium_document_sequences',
  'adminium_add_on_settings',
  'adminium_webhooks',
  'adminium_webhook_deliveries',
  'adminium_feature_flags',
  'adminium_app_tables',
  'adminium_app_outboxes',
  'adminium_manifest_attachments',
  'adminium_add_on_credentials',
  'adminium_connected_accounts',
  'adminium_connect_links',
  'adminium_oauth_flows',
  'adminium_changelog_seen',
  'adminium_locales',
  'adminium_translations',
  'adminium_public_scopes',
  'adminium_public_keys',
  'adminium_public_sessions',
  'adminium_public_devices',
  'adminium_public_challenges',
  'adminium_surface_members',
  'adminium_row_surfaces',
  'adminium_shared_rows',
  'adminium_public_proofs',
  'adminium_public_endpoints',
  'adminium_public_request_stats',
  'adminium_public_api_state',
  'adminium_project_files',
  'adminium_project_apps',
  'adminium_option_lists',
  'adminium_assistant_sessions',
  'adminium_assistant_turns',
  'adminium_assistant_use',
  'adminium_teams',
  'adminium_team_members',
  'adminium_automation_spells',
  'adminium_notification_schedules',
  'adminium_payment_attempts',
  'adminium_payment_events',
  'adminium_payments',
  'adminium_refunds',
  'adminium_refund_notes',
  'adminium_payment_links',
  'adminium_payable_profiles',
  'adminium_payment_methods',
  'adminium_payment_settings',
  'adminium_payment_counters',
  'adminium_removed_rows',
  'adminium_address_keys',
  'adminium_consent_log',
  'adminium_stop_list',
  'adminium_email_notice_endpoints',
  'adminium_email_dkim_keys',
  'adminium_email_run_contents',
  'adminium_email_sends',
  'adminium_email_send_counters',
  'adminium_privacy_exports',
  'adminium_form_marks',
  'adminium_public_uploads',
  'adminium_app_saves',
  'adminium_app_after_install',
  'adminium_workspace_connections',
  'adminium_item_workspaces',
  'adminium_workspace_saves',
  'adminium_workspace_installs',
  'adminium_app_parts',
  'adminium_app_updates',
  'adminium_app_instance_undo',
  'adminium_app_after_install_hidden',
  'adminium_operator_holds',
  'adminium_operator_tallies',
  'adminium_chat_ai_days',
  'adminium_chat_ai_addresses',
  'adminium_view_days',
  'adminium_view_facets',
  'adminium_insights',
  'adminium_board_changes',
  'adminium_view_ledger',
  'adminium_view_ledger_days',
  'adminium_view_salts',
  'adminium_view_visitors',
  'adminium_view_months',
  'adminium_view_rollup',
  'adminium_customer_activity',
  'adminium_visitors',
  'adminium_visits',
  'adminium_source_days',
  'adminium_shipping_settings',
  'adminium_shipping_quotes',
  'adminium_shipping_accounts',
  'adminium_shipping_limits',
  'adminium_shipping_day_labels',
  'adminium_shipping_bookings',
  'adminium_shipping_track_installs',
  'adminium_shipping_parcels',
  'adminium_shipping_track_events',
  'adminium_calendar_feeds',
  'adminium_pin_devices',
  'adminium_pin_codes',
  'adminium_pin_noted',
  'adminium_status_links',
  'adminium_status_link_copies',
  'adminium_sms_accounts',
  'adminium_text_stop_list',
  'adminium_text_consent_log',
  'adminium_inbound_events',
  'adminium_mailboxes',
  'adminium_mailbox_apps',
  'adminium_mailbox_sign_ins',
  'adminium_mail_send_grants',
  'adminium_mail_files',
  'adminium_resend_accounts',
  'adminium_text_deliveries',
  'adminium_text_send_days',
  'adminium_text_runs',
  'adminium_text_run_recipients',
  'adminium_text_confirmations',
  'adminium_text_threads',
  'adminium_text_thread_messages',
  'adminium_text_reply_switches',
  'adminium_text_auto_answers',
  'adminium_package_reviews',
  'adminium_consent_confirmations',
  'adminium_legal_sources',
  'adminium_legal_drafts',
  'adminium_legal_versions',
  'adminium_legal_texts',
  'adminium_legal_imports',
  'adminium_outbox_day_counts',
  'adminium_landing_v1',
  'adminium_review_holds',
  'adminium_review_deletions',
  'adminium_memberships',
  'adminium_membership_periods',
  'adminium_membership_prices',
  'adminium_membership_events',
  'adminium_membership_settings',
  'adminium_membership_notices',
  'adminium_membership_cancel_requests',
  'adminium_membership_price_offers',
  'adminium_membership_pauses',
  'adminium_trial_history',
  'adminium_quiz_keys',
  'adminium_quiz_draws',
  'adminium_chat_available',
  'adminium_studio_runs',
  'adminium_video_assets',
  'adminium_video_providers',
  'adminium_timetable_runs',
  'adminium_point_marks',
  'adminium_outside_channels',
  'adminium_outside_sends',
  'adminium_outside_parts',
  'adminium_books_matches',
  'adminium_books_rules',
  'adminium_books_answers',
  'adminium_books_notes',
  'adminium_books_files',
  'adminium_books_real',
  'adminium_books_seen',
  'adminium_records_said',
] as const satisfies readonly (keyof MetaDB)[];
