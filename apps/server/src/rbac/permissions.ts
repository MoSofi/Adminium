// SPDX-License-Identifier: MIT
/**
 * RBAC permission grammar and its mapping onto the
 * `adminium_role_permissions` matrix rows.
 *
 * Grant strings:
 *
 * ```
 * system:<area>:<verb>                      // closed set — meta SYSTEM_ACTION_KEYS,
 *                                           // e.g. system:users:manage ⇔ `users.manage`
 * table:<connectionId>:<table>:<action>     // action: read|create|update|delete|export|import|read_pii|history
 * page:<pageId>:<view|edit>
 * app:<appKey>:staff                        // an installed app's staff screens
 * addOn:<addOnKey>:settings                 // one add-on's non-secret settings
 * ```
 *
 * Wildcards: `*` may stand in for any single segment of a stored `table:` or
 * `page:` grant (`table:*:*:read`), with one exception: a `*` ACTION never
 * stands for `read_pii` or `history`. Seeing people's phone numbers and
 * addresses, or what happened to a row of a table that keeps that to itself,
 * is given by name (`table:*:*:read_pii` names it for every table), so a role
 * handed "everything on this table" does not quietly gain it, and no grant
 * stored before the action existed changes meaning. Permissions *checked* at enforcement time
 * are always concrete. `system:` grants are always concrete and validated
 * against the v1 closed set. Deny-by-default: anything unparseable never
 * matches anything.
 *
 * Reserved keys: meta's `RESERVED_SYSTEM_ACTION_KEYS` (automations.manage,
 * webhooks.manage, sql.run) are deferred features with no enforcement point in
 * v1. `manifests.manage` left that list on 2026-08-29 when the
 * `/api/v1/add-ons` routes landed to check it. The grammar here still accepts them — stored grants
 * must keep round-tripping — but no permissions UI may offer them; grantable lists come from meta's
 * `GRANTABLE_SYSTEM_ACTION_KEYS`.
 */

import {
  SYSTEM_ACTION_KEYS,
  type PageActions,
  type PermissionActions,
  type ResourceKind,
  type RolePermission,
  type TableActions,
} from '@adminium/meta';

/**
 * Table matrix actions (`actions` payload). `read_pii` shows the table's
 * personal columns in clear (crud/mask.ts); without it they read as `null`.
 * `history` is asked only of a table whose history is `named`
 * (rbac/row-history.ts): elsewhere whoever reads a row reads its history.
 */
export const TABLE_ACTIONS = ['read', 'create', 'update', 'delete', 'export', 'import', 'read_pii', 'history'] as const;
export type TableAction = (typeof TABLE_ACTIONS)[number];

/** The actions given by name only (see the header). */
const byNameOnly = (action: string): action is 'read_pii' | 'history' => action === 'read_pii' || action === 'history';

/** What a `*` action stands for: every action but the ones given by name. */
export const WILDCARD_TABLE_ACTIONS = TABLE_ACTIONS.filter((action): action is Exclude<TableAction, 'read_pii' | 'history'> => !byNameOnly(action));

export const PAGE_ACTIONS = ['view', 'edit'] as const;
export type PageAction = (typeof PAGE_ACTIONS)[number];

/** Canonical permission constants used by route guards in this wave. */
export const PERMISSIONS = {
  usersManage: 'system:users:manage',
  rolesManage: 'system:roles:manage',
  settingsManage: 'system:settings:manage',
  auditRead: 'system:audit:read',
  apiKeysManage: 'system:api-keys:manage',
  // M7 wave 2 (T5 data-io + T6 scheduled reports). The routes carry local
  // constants (EXPORTS_MANAGE_PERMISSION / IMPORTS_MANAGE_PERMISSION /
  // REPORTS_MANAGE_PERMISSION); these are the canonical spellings.
  exportsManage: 'system:exports:manage',
  importsManage: 'system:imports:manage',
  reportsManage: 'system:reports:manage',
  // Jobs. The routes/realtime hub carry local constants
  // (JOBS_READ_PERMISSION / JOBS_MANAGE_PERMISSION in realtime/hub.ts);
  // these are the canonical spellings.
  jobsRead: 'system:jobs:read',
  jobsManage: 'system:jobs:manage',
  // M16 / — the add-on runtime. Deliberately NOT `settingsManage`:
  // installing an add-on and changing a workspace setting are not the same
  // authority, was amended to say so.
  manifestsManage: 'system:manifests:manage',
  // `filesManage` gates seeing and acting on
  // files somebody else uploaded (lists are mine-only without it); uploading is
  // authorised by the entity table's own grant, never by this. `storageManage`
  // gates the destinations themselves.
  filesManage: 'system:files:manage',
  storageManage: 'system:storage:manage',
  // ONE key this wave, gating both pages, every rule write and every
  // run read. A read-only `automations.read` is a residual: while
  // only super-admins and explicitly-granted admins author rules, a second
  // key would be a switch with nothing behind it.
  automationsManage: 'system:automations:manage',
  // Project folders: what `pull --from` reads (`GET /project/export`).
  projectRead: 'system:project:read',
  // Schema enrichment and the Settings -> AI page. The canonical spelling of
  // the constant `routes/llm/index.ts` carries locally.
  llmRun: 'system:llm:run',
  // The page assistant: opening it and running a turn. Saving what it drafts
  // is NOT this key — that rides `settingsManage`, the same grant the host
  // pages' own saves ride, so a role can be given the assistant without being
  // given the authority to change what the workspace sends out.
  assistantUse: 'system:assistant:use',
  // Adminium Designer: starting and stopping turns, answering its cards,
  // adding a model to the project's .env. Its model writes code this server
  // runs, so only Super Admin holds it unless it is granted on purpose.
  designerUse: 'system:designer:use',
  // Payments: setting up services, ways to pay, payables and the pay page;
  // giving money back; reading Activity (and exporting it) without acting.
  paymentsManage: 'system:payments:manage',
  paymentsRefund: 'system:payments:refund',
  paymentsView: 'system:payments:view',
  // Shipping: the shop's carrier, its Ship from address and asking for rates.
  shippingManage: 'system:shipping:manage',
  // Text messages: connecting the business's own provider account, its sender and a test text. The key spends the
  // business's money, so only the Super Admin holds it unless it is granted on purpose.
  smsManage: 'system:sms:manage',
  // Customers' texts: reading every conversation, and replying or texting a record's number. What a customer writes
  // can be anything, so only the Super Admin holds these unless they are granted on purpose.
  textsRead: 'system:texts:read',
  textsReply: 'system:texts:reply',
  // A person's data, by address: find, download, the privacy notice. Read past
  // every role's table and row limits, so only the Super Admin holds it unless
  // granted on purpose.
  privacyManage: 'system:privacy:manage',
  // A person's data alone: find, download, erase. Never the notice or the
  // websites. What an app's role may carry (`privacy:@:people`), as an owner
  // answers a customer; `privacy.manage` holds it too.
  privacyPeople: 'system:privacy:people',
  // Record keeping: what is kept, who opened what, and holds. Never from an app's manifest.
  privacyRecords: 'system:privacy:records',
  // Analytics: who visited and from where (the Visitors tab, visitor figures on boards) and a read-only view of what
  // is counted. Reads no table; changing what is counted stays `privacy.manage`.
  analyticsView: 'system:analytics:view',
  // Translations: editing, importing and exporting the words of the core and every package, and the file that sends
  // them back. Apart from `settingsManage`, so a translator is given the words alone.
  translationsManage: 'system:translations:manage',
  // Filling a language's missing words with AI, through the default connection and up to the per-run limit an admin
  // sets for the role. Choosing the connection or the model is `llmRun` besides.
  translationsAi: 'system:translations:ai',
  // Deleting a customer's review for good, with a reason: no undo, so the Super Admin and Admin alone unless granted.
  // Publishing, hiding and replying stay the reviews table's own update.
  reviewsDelete: 'system:reviews:delete',
  // Making texts and pictures with Adminium Studio's presets (`/api/v1/ai/studio/*`): a record's named columns and the
  // person's pictures leave the server, and each run spends the account's AI credits.
  aiMake: 'system:ai:make',
  // The books: seeing what went to them, customers' names on an invoice included; and apart from it, matching,
  // switching on, sending and leaving out. Connecting the bookkeeping service itself stays `manifestsManage`.
  booksRead: 'system:books:read',
  booksManage: 'system:books:manage',
} as const;

/**
 * `addOn:<key>:settings` — edit ONE add-on's non-secret settings.
 *
 * Its own grant because `manifests.manage`, the only other door to those
 * settings, also installs and removes add-ons: code that runs in this
 * process. A person who keeps the business name on the invoices up to date
 * needs neither. Always concrete — `addOn:*:settings` is no grant — so a role
 * is given the add-ons it may configure by name.
 */
export function addOnSettingsPermission(addOnKey: string): string {
  return `addOn:${addOnKey}:settings`;
}

/**
 * How the settings grant is stored until the matrix has a kind of its own: an
 * `app` row whose ref is `add-on/<key>`. A `/` is never part of an app key
 * segment, so such a row can never answer an `app:<key>:staff` check.
 */
const ADD_ON_SETTINGS_REF_PREFIX = 'add-on/';

/**
 * `payments:<appKey>:refund` — give back the money paid online for ONE
 * app's records: the refund right an app's role is given (`payments:@:refund`),
 * never the install's `system:payments:refund`, which reaches every payable.
 * Stored, like an add-on's settings grant, as an `app` row whose ref has a `/`
 * no app key can hold.
 *
 * Keyed by the app, not the install, and still one install's: every refund
 * asks first for the payment's record by its database (`table:<connection>:…`,
 * `routes/payments/refunds.ts` `reachable`, and the write guard of the row
 * itself), which an install's role holds on its own database alone. Held by
 * `test/partner-installs-privacy.test.ts`. One string for every install, so it
 * is taken from every role with the key's LAST install (`apps/removal.ts`).
 */
export function appRefundPermission(appKey: string): string {
  return `payments:${appKey}:refund`;
}
const APP_REFUND_REF_PREFIX = 'payments-refund/';

/** What an app's role may do with a carrier: three rights, because a packer who books is promised never to cancel. */
export const SHIPPING_ACTIONS = ['book', 'cancel', 'customs'] as const;
export type ShippingAction = (typeof SHIPPING_ACTIONS)[number];

/**
 * `shipping:<install grant key>:book|cancel|customs` — one app install's
 * labels, as an app's role is given them (`shipping:@:book`). Keyed by the
 * install (`grantKeyOf`), because a carrier account is per database: a right
 * on one shop's labels never reaches another's. Stored as an `app` row whose
 * ref has a `/` no app key can hold.
 */
export function appShippingPermission(grantKey: string, action: ShippingAction): string {
  return `shipping:${grantKey}:${action}`;
}
const APP_SHIPPING_REF_PREFIX = 'shipping-';
const shippingRefOf = (grantKey: string, action: ShippingAction) => `${APP_SHIPPING_REF_PREFIX}${action}/${grantKey}`;
function shippingGrantOfRef(ref: string): string | null {
  for (const action of SHIPPING_ACTIONS) {
    const prefix = `${APP_SHIPPING_REF_PREFIX}${action}/`;
    if (ref.startsWith(prefix) && ref.length > prefix.length) return appShippingPermission(ref.slice(prefix.length), action);
  }
  return null;
}

/** What a person may do about a row's connected account, for ONE app: named so an app's role can be given each alone. */
export const ACCOUNT_ACTIONS = ['connect', 'send-link', 'disconnect'] as const;
export type AccountAction = (typeof ACCOUNT_ACTIONS)[number];

/**
 * `accounts:<appKey>:<action>`. Stored like the refund right, as an `app` row
 * whose ref holds a `/` no app key can. Concrete only: one app's accounts.
 * The row itself is still judged by the person's row limits on every route,
 * after its table's grant on its own database (`table:<connection>:…`), so a
 * role of one install never reaches another's rows (held by
 * `test/partner-installs-privacy.test.ts`). Like the refund right, it goes
 * from every role with the key's last install.
 */
export function appAccountsPermission(appKey: string, action: AccountAction): string {
  return `accounts:${appKey}:${action}`;
}
const APP_ACCOUNTS_REF = /^accounts-(connect|send-link|disconnect)\/(.+)$/;

/** What an app's role may do with the app's own conversations: read them, or read and answer them. */
export const TEXT_ACTIONS = ['read', 'reply'] as const;
export type TextAction = (typeof TEXT_ACTIONS)[number];

/**
 * `texts:<install grant key>:read|reply`: ONE install's conversations, as its
 * role is given them (`texts:@:reply`). Keyed by the install (`grantKeyOf`),
 * because a text, its conversation and its delivery name their app so
 * (`shop~b`): one shop's owner never reads another's customers. Stored like
 * the refund right, as an `app` row whose ref holds a `/` no app key can.
 * Concrete only: a conversation that belongs to no app is read by the
 * console's own keys alone.
 */
export function appTextsPermission(grantKey: string, action: TextAction): string {
  return `texts:${grantKey}:${action}`;
}
const APP_TEXTS_REF = /^texts-(read|reply)\/(.+)$/;
/**
 * `people:<grantKey>:manage`: invite, suspend and issue a sign-in link for the
 * app's ordinary staff, through the app's own door. Keyed by install (`hr~kiln`
 * is its own), and stored like the refund right, as an `app` row whose ref holds
 * a `/` no app key can. Concrete only, so no wildcard ever reaches it, and never
 * an `app:<key>:people`: an `app` grant ignores its action.
 */
export function appPeoplePermission(grantKey: string, action: 'manage' = 'manage'): string {
  return `people:${grantKey}:${action}`;
}
const APP_PEOPLE_REF_PREFIX = 'people-manage/';

/**
 * `leave:<grantKey>:report`: make and download the accountant's leave report
 * for one install. Stored like the refund right, as an `app` row whose ref
 * holds a `/` no app key can. Concrete only, so no wildcard ever reaches it.
 */
export function appLeaveReportPermission(grantKey: string): string {
  return `leave:${grantKey}:report`;
}
const APP_LEAVE_REPORT_REF_PREFIX = 'leave-report/';

/** What only some of a desk's staff may do, for ONE install: named so an app's role can be given each alone. */
export const DESK_ACTIONS = ['assign', 'merge', 'release', 'macros', 'reports', 'settings', 'intake'] as const;
export type DeskAction = (typeof DESK_ACTIONS)[number];

/**
 * `desk:<grantKey>:assign|merge|release|macros|reports|settings|intake`: what a
 * help desk's verbs ask of a person beyond reaching the ticket — assigning it to
 * anyone, merging, releasing held mail, the team's shared saved replies, the
 * reports, and which inbox a mailbox feeds — and, for a key alone, opening its
 * requests through the trusted door (`routes/desk/intake.ts`). Keyed by install (`grantKeyOf`), as
 * an app's role is given it (`desk:@:merge`), and stored like the refund right,
 * as an `app` row whose ref holds a `/` no app key can. Concrete only, so no
 * wildcard ever reaches it. Each right is still judged with the person's row
 * reach: a lead who may merge merges only the tickets they reach.
 */
export function appDeskPermission(grantKey: string, action: DeskAction): string {
  return `desk:${grantKey}:${action}`;
}
const APP_DESK_REF = /^desk-(assign|merge|release|macros|reports|settings|intake)\/(.+)$/;

/**
 * `legal:<grantKey>:edit`: write and publish one install's legal texts and
 * the business its customers read. Stored like the refund right, as an `app`
 * row whose ref holds a `/` no app key can. Concrete only, so no wildcard
 * ever reaches it, and never the server's own texts.
 */
export function appLegalPermission(grantKey: string): string {
  return `legal:${grantKey}:edit`;
}
const APP_LEGAL_REF_PREFIX = 'legal-edit/';

const APP_LEGAL_GRANT = /^legal:([^:]+):edit$/;

/**
 * `memberships:<grantKey>:manage`: the front desk's daily work on one
 * install's members — pause, resume, cancel at the period's end, change at
 * renewal, a desk payment for a period due. The money decisions (switching
 * on, the admin's settings, cancel now, price moves, ending trials, ending
 * every membership) stay `payments.manage`; refunds stay the refund right.
 * Stored like the refund right, as an `app` row whose ref holds a `/` no app
 * key can. Concrete only, so no wildcard ever reaches it.
 */
export function appMembershipsPermission(grantKey: string): string {
  return `memberships:${grantKey}:manage`;
}
const APP_MEMBERSHIPS_REF_PREFIX = 'memberships-manage/';

/**
 * `holds:<grantKey>:enrol`: making, and moving the columns of, the rows one
 * install's course gate is held by — an enrolment, a credit, an accepted
 * application, a class place — from the dashboard, a person's import or an
 * undo (`crud/holds-source-door.ts`). The payments engine and the app's own
 * rules need no right. Stored like the memberships right, as an `app` row
 * whose ref holds a `/` no app key can. Concrete only.
 */
export function appHoldsEnrolPermission(grantKey: string): string {
  return `holds:${grantKey}:enrol`;
}
const APP_HOLDS_ENROL_REF_PREFIX = 'holds-enrol/';

/**
 * `answers:<grantKey>:note`: noting an answer a customer gave in person, by
 * phone or in a message, to something one install's status page asks
 * (`status/answer.ts`): the same record a press on the page makes, in the name
 * of whoever noted it. Stored like the right above. Concrete only.
 */
export function appAnswersNotePermission(grantKey: string): string {
  return `answers:${grantKey}:note`;
}
const APP_ANSWERS_NOTE_REF_PREFIX = 'answers-note/';

/** The installs (by grant key) whose legal texts a set of grants lets this person write. */
export function legalAppGrants(grants: Iterable<string>): string[] {
  const apps = new Set<string>();
  for (const grant of grants) {
    const match = APP_LEGAL_GRANT.exec(grant);
    if (match !== null) apps.add(match[1]!);
  }
  return [...apps].sort((a, b) => a.localeCompare(b));
}

/** The matrix row ref an add-on's settings grant is stored under. */
export function addOnSettingsRef(addOnKey: string): string {
  return `${ADD_ON_SETTINGS_REF_PREFIX}${addOnKey}`;
}

export type ParsedGrant =
  | { kind: 'system'; area: string; verb: string }
  | { kind: 'table'; connectionId: string; table: string; action: TableAction | '*' }
  | { kind: 'page'; pageId: string; action: PageAction | '*' }
  /** `app:<key>:staff` — an installed app's staff screens; `app:*:staff` is every app's. */
  | { kind: 'app'; appKey: string; action: 'staff' }
  | { kind: 'addOn'; addOnKey: string; action: 'settings' }
  | { kind: 'payments'; appKey: string; action: 'refund' }
  | { kind: 'accounts'; appKey: string; action: AccountAction }
  | { kind: 'people'; appKey: string; action: 'manage' }
  | { kind: 'leave'; appKey: string; action: 'report' }
  | { kind: 'legal'; appKey: string; action: 'edit' }
  | { kind: 'memberships'; appKey: string; action: 'manage' }
  | { kind: 'holds'; appKey: string; action: 'enrol' }
  | { kind: 'answers'; appKey: string; action: 'note' }
  | { kind: 'shipping'; appKey: string; action: ShippingAction }
  | { kind: 'texts'; appKey: string; action: TextAction }
  | { kind: 'desk'; appKey: string; action: DeskAction };

/** A concrete (wildcard-free) permission, as passed to `can()`/`require()`. */
export type ParsedPermission =
  | { kind: 'system'; area: string; verb: string }
  | { kind: 'table'; connectionId: string; table: string; action: TableAction }
  | { kind: 'page'; pageId: string; action: PageAction }
  | { kind: 'app'; appKey: string; action: 'staff' }
  | { kind: 'addOn'; addOnKey: string; action: 'settings' }
  | { kind: 'payments'; appKey: string; action: 'refund' }
  | { kind: 'accounts'; appKey: string; action: AccountAction }
  | { kind: 'people'; appKey: string; action: 'manage' }
  | { kind: 'leave'; appKey: string; action: 'report' }
  | { kind: 'legal'; appKey: string; action: 'edit' }
  | { kind: 'memberships'; appKey: string; action: 'manage' }
  | { kind: 'holds'; appKey: string; action: 'enrol' }
  | { kind: 'answers'; appKey: string; action: 'note' }
  | { kind: 'shipping'; appKey: string; action: ShippingAction }
  | { kind: 'texts'; appKey: string; action: TextAction }
  | { kind: 'desk'; appKey: string; action: DeskAction };

const SYSTEM_KEY_SET: ReadonlySet<string> = new Set(SYSTEM_ACTION_KEYS);
const TABLE_ACTION_SET: ReadonlySet<string> = new Set(TABLE_ACTIONS);
const PAGE_ACTION_SET: ReadonlySet<string> = new Set(PAGE_ACTIONS);

/** Segments may not be empty and may not contain `:`, `/`, or whitespace. */
function validSegment(segment: string): boolean {
  return segment.length > 0 && !/[:\s/]/.test(segment);
}

/**
 * Parse a grant string (wildcards allowed on table/page segments).
 * Returns `null` for anything outside the grammar — never throws.
 */
export function parseGrant(input: string): ParsedGrant | null {
  const segments = input.split(':');
  const kind = segments[0];

  if (kind === 'system' && segments.length === 3) {
    const [, area, verb] = segments as [string, string, string];
    if (!validSegment(area) || !validSegment(verb)) return null;
    if (area === '*' || verb === '*') return null; // system grants are concrete
    if (!SYSTEM_KEY_SET.has(`${area}.${verb}`)) return null; // v1 closed set
    return { kind: 'system', area, verb };
  }

  if (kind === 'table' && segments.length === 4) {
    const [, connectionId, table, action] = segments as [string, string, string, string];
    if (!validSegment(connectionId) || !validSegment(table)) return null;
    if (action !== '*' && !TABLE_ACTION_SET.has(action)) return null;
    return { kind: 'table', connectionId, table, action: action as TableAction | '*' };
  }

  if (kind === 'page' && segments.length === 3) {
    const [, pageId, action] = segments as [string, string, string];
    if (!validSegment(pageId)) return null;
    if (action !== '*' && !PAGE_ACTION_SET.has(action)) return null;
    return { kind: 'page', pageId, action: action as PageAction | '*' };
  }

  if (kind === 'app' && segments.length === 3) {
    const [, appKey, action] = segments as [string, string, string];
    if (!validSegment(appKey) || action !== 'staff') return null;
    return { kind: 'app', appKey, action: 'staff' };
  }

  if (kind === 'addOn' && segments.length === 3) {
    const [, addOnKey, action] = segments as [string, string, string];
    // Concrete only: a wildcard would hand out every add-on's settings,
    // including ones installed after the role was written.
    if (!validSegment(addOnKey) || addOnKey === '*' || action !== 'settings') return null;
    return { kind: 'addOn', addOnKey, action: 'settings' };
  }

  if (kind === 'payments' && segments.length === 3) {
    const [, appKey, action] = segments as [string, string, string];
    // Concrete only: one app's payments, never "every app's".
    if (!validSegment(appKey) || appKey === '*' || action !== 'refund') return null;
    return { kind: 'payments', appKey, action: 'refund' };
  }

  if (kind === 'shipping' && segments.length === 3) {
    const [, appKey, action] = segments as [string, string, string];
    // Concrete only: one shop's labels, never "every shop's".
    if (!validSegment(appKey) || appKey === '*' || !(SHIPPING_ACTIONS as readonly string[]).includes(action)) return null;
    return { kind: 'shipping', appKey, action: action as ShippingAction };
  }
  if (kind === 'accounts' && segments.length === 3) {
    const [, appKey, action] = segments as [string, string, string];
    // Concrete only: one app's accounts, never "every app's".
    if (!validSegment(appKey) || appKey === '*' || !(ACCOUNT_ACTIONS as readonly string[]).includes(action)) return null;
    return { kind: 'accounts', appKey, action: action as AccountAction };
  }
  if (kind === 'texts' && segments.length === 3) {
    const [, appKey, action] = segments as [string, string, string];
    // Concrete only: one app's conversations, never "every app's".
    if (!validSegment(appKey) || appKey === '*' || !(TEXT_ACTIONS as readonly string[]).includes(action)) return null;
    return { kind: 'texts', appKey, action: action as TextAction };
  }

  if (kind === 'desk' && segments.length === 3) {
    const [, appKey, action] = segments as [string, string, string];
    // Concrete only: one install's desk, never "every app's".
    if (!validSegment(appKey) || appKey.includes('*') || !(DESK_ACTIONS as readonly string[]).includes(action)) return null;
    return { kind: 'desk', appKey, action: action as DeskAction };
  }

  if (kind === 'people' && segments.length === 3) {
    const [, appKey, action] = segments as [string, string, string];
    // Concrete only: one install's people, never "every app's".
    if (!validSegment(appKey) || appKey.includes('*') || action !== 'manage') return null;
    return { kind: 'people', appKey, action: 'manage' };
  }

  if (kind === 'leave' && segments.length === 3) {
    const [, appKey, action] = segments as [string, string, string];
    // Concrete only: one install's report, never "every app's".
    if (!validSegment(appKey) || appKey.includes('*') || action !== 'report') return null;
    return { kind: 'leave', appKey, action: 'report' };
  }

  if (kind === 'legal' && segments.length === 3) {
    const [, appKey, action] = segments as [string, string, string];
    // Concrete only: one install's texts, never "every app's".
    if (!validSegment(appKey) || appKey.includes('*') || action !== 'edit') return null;
    return { kind: 'legal', appKey, action: 'edit' };
  }

  if (kind === 'memberships' && segments.length === 3) {
    const [, appKey, action] = segments as [string, string, string];
    // Concrete only: one install's members, never "every app's".
    if (!validSegment(appKey) || appKey.includes('*') || action !== 'manage') return null;
    return { kind: 'memberships', appKey, action: 'manage' };
  }

  if (kind === 'holds' && segments.length === 3) {
    const [, appKey, action] = segments as [string, string, string];
    // Concrete only: one install's gate, never "every app's".
    if (!validSegment(appKey) || appKey.includes('*') || action !== 'enrol') return null;
    return { kind: 'holds', appKey, action: 'enrol' };
  }

  if (kind === 'answers' && segments.length === 3) {
    const [, appKey, action] = segments as [string, string, string];
    // Concrete only: one install's customers, never "every app's".
    if (!validSegment(appKey) || appKey.includes('*') || action !== 'note') return null;
    return { kind: 'answers', appKey, action: 'note' };
  }

  return null;
}

/** Parse a concrete permission for an enforcement check — no wildcards. */
export function parsePermission(input: string): ParsedPermission | null {
  const parsed = parseGrant(input);
  if (parsed === null) return null;
  if (parsed.kind === 'table') {
    if (parsed.connectionId === '*' || parsed.table === '*' || parsed.action === '*') return null;
    return parsed as ParsedPermission;
  }
  if (parsed.kind === 'page') {
    if (parsed.pageId === '*' || parsed.action === '*') return null;
    return parsed as ParsedPermission;
  }
  if (parsed.kind === 'app') {
    if (parsed.appKey === '*') return null;
    return parsed;
  }
  return parsed;
}

function segmentMatches(grantSegment: string, requiredSegment: string): boolean {
  return grantSegment === '*' || grantSegment === requiredSegment;
}

/** Does one stored grant satisfy one concrete required permission? */
export function grantMatches(grant: string, required: string): boolean {
  const g = parseGrant(grant);
  const r = parsePermission(required);
  if (g === null || r === null || g.kind !== r.kind) return false;
  switch (r.kind) {
    case 'system': {
      const gs = g as Extract<ParsedGrant, { kind: 'system' }>;
      return gs.area === r.area && gs.verb === r.verb;
    }
    case 'table': {
      const gt = g as Extract<ParsedGrant, { kind: 'table' }>;
      if (gt.action === '*' && byNameOnly(r.action)) return false; // given by name only
      return (
        segmentMatches(gt.connectionId, r.connectionId) &&
        segmentMatches(gt.table, r.table) &&
        segmentMatches(gt.action, r.action)
      );
    }
    case 'page': {
      const gp = g as Extract<ParsedGrant, { kind: 'page' }>;
      return segmentMatches(gp.pageId, r.pageId) && segmentMatches(gp.action, r.action);
    }
    case 'app': {
      const ga = g as Extract<ParsedGrant, { kind: 'app' }>;
      return segmentMatches(ga.appKey, r.appKey);
    }
    case 'addOn': {
      const go = g as Extract<ParsedGrant, { kind: 'addOn' }>;
      return go.addOnKey === r.addOnKey;
    }
    case 'payments': {
      const gp = g as Extract<ParsedGrant, { kind: 'payments' }>;
      return gp.appKey === r.appKey;
    }
    case 'shipping': {
      const gs = g as Extract<ParsedGrant, { kind: 'shipping' }>;
      return gs.appKey === r.appKey && gs.action === r.action;
    }
    case 'accounts': {
      const ga = g as Extract<ParsedGrant, { kind: 'accounts' }>;
      return ga.appKey === r.appKey && ga.action === r.action;
    }
    case 'people': {
      const gp = g as Extract<ParsedGrant, { kind: 'people' }>;
      return gp.appKey === r.appKey && gp.action === r.action;
    }
    case 'leave': {
      const gl = g as Extract<ParsedGrant, { kind: 'leave' }>;
      return gl.appKey === r.appKey && gl.action === r.action;
    }
    case 'legal': {
      const gg = g as Extract<ParsedGrant, { kind: 'legal' }>;
      return gg.appKey === r.appKey && gg.action === r.action;
    }
    case 'memberships': {
      const gm = g as Extract<ParsedGrant, { kind: 'memberships' }>;
      return gm.appKey === r.appKey && gm.action === r.action;
    }
    case 'holds': {
      const gh = g as Extract<ParsedGrant, { kind: 'holds' }>;
      return gh.appKey === r.appKey && gh.action === r.action;
    }
    case 'answers': {
      const ga = g as Extract<ParsedGrant, { kind: 'answers' }>;
      return ga.appKey === r.appKey && ga.action === r.action;
    }
    case 'texts': {
      const gt = g as Extract<ParsedGrant, { kind: 'texts' }>;
      return gt.appKey === r.appKey && gt.action === r.action;
    }
    case 'desk': {
      const gd = g as Extract<ParsedGrant, { kind: 'desk' }>;
      return gd.appKey === r.appKey && gd.action === r.action;
    }
  }
}

/**
 * Whether a concrete permission is on a table that only a role naming it
 * reaches (`access: 'named'`). `named` holds `<connection>:<table>` in both of
 * a table's spellings, its id and its bare name, since a file may keep either.
 */
export function isNamedPermission(named: ReadonlySet<string>, required: string): boolean {
  const parsed = parsePermission(required);
  return parsed?.kind === 'table' && named.has(`${parsed.connectionId}:${parsed.table}`);
}

/**
 * {@link grantMatches}, for a person whose named tables are known: on a named
 * table only the very grant applies. Every limit asks this as well as the door,
 * or a wildcard from a second role would lift the limit of the role that names it.
 */
export function grantApplies(grant: string, required: string, named: ReadonlySet<string> | undefined): boolean {
  return named !== undefined && named.size > 0 && isNamedPermission(named, required) ? grant === required : grantMatches(grant, required);
}

/**
 * Deny-by-default union check: exact set hit first, then the wildcard scan,
 * which a named table is out of reach of. `grants` must contain normalized
 * grant strings (as produced by {@link grantsFromMatrixRows}).
 */
export function isGranted(grants: ReadonlySet<string>, required: string, named?: ReadonlySet<string>): boolean {
  if (parsePermission(required) === null) return false;
  if (grants.has(required)) return true;
  if (named !== undefined && named.size > 0 && isNamedPermission(named, required)) return false;
  for (const grant of grants) {
    if (grant.includes('*') && grantMatches(grant, required)) return true;
  }
  return false;
}

// --- matrix-row ⇄ grant-string mapping ---------------------------------------

/** `table` resource_ref is `<connectionId>/<schema.table>`. */
function splitTableRef(resourceRef: string): { connectionId: string; table: string } | null {
  const slash = resourceRef.indexOf('/');
  if (slash <= 0 || slash === resourceRef.length - 1) return null;
  return { connectionId: resourceRef.slice(0, slash), table: resourceRef.slice(slash + 1) };
}

/** `system` resource_ref is the dotted action key, e.g. `users.manage`. */
function splitSystemRef(resourceRef: string): { area: string; verb: string } | null {
  const dot = resourceRef.indexOf('.');
  if (dot <= 0 || dot === resourceRef.length - 1) return null;
  return { area: resourceRef.slice(0, dot), verb: resourceRef.slice(dot + 1) };
}

/** Expand matrix rows into the flat, normalized grant-string union. */
export function grantsFromMatrixRows(rows: readonly RolePermission[]): string[] {
  const grants: string[] = [];
  for (const row of rows) {
    if (row.resourceKind === 'system') {
      const ref = splitSystemRef(row.resourceRef);
      if (ref !== null && (row.actions as { allowed?: boolean }).allowed === true) {
        grants.push(`system:${ref.area}:${ref.verb}`);
      }
      continue;
    }
    if (row.resourceKind === 'table') {
      const ref = splitTableRef(row.resourceRef);
      if (ref === null) continue;
      const actions = row.actions as TableActions;
      for (const action of TABLE_ACTIONS) {
        if (actions[action] === true) grants.push(`table:${ref.connectionId}:${ref.table}:${action}`);
      }
      continue;
    }
    if (row.resourceKind === 'app') {
      if ((row.actions as { staff?: boolean }).staff !== true) continue;
      const accounts = APP_ACCOUNTS_REF.exec(row.resourceRef);
      const texts = APP_TEXTS_REF.exec(row.resourceRef);
      const desk = APP_DESK_REF.exec(row.resourceRef);
      if (accounts !== null) {
        grants.push(appAccountsPermission(accounts[2]!, accounts[1] as AccountAction));
      } else if (row.resourceRef.startsWith(APP_PEOPLE_REF_PREFIX)) {
        grants.push(appPeoplePermission(row.resourceRef.slice(APP_PEOPLE_REF_PREFIX.length)));
      } else if (row.resourceRef.startsWith(APP_LEAVE_REPORT_REF_PREFIX)) {
        grants.push(appLeaveReportPermission(row.resourceRef.slice(APP_LEAVE_REPORT_REF_PREFIX.length)));
      } else if (row.resourceRef.startsWith(APP_LEGAL_REF_PREFIX)) {
        grants.push(appLegalPermission(row.resourceRef.slice(APP_LEGAL_REF_PREFIX.length)));
      } else if (row.resourceRef.startsWith(APP_MEMBERSHIPS_REF_PREFIX)) {
        grants.push(appMembershipsPermission(row.resourceRef.slice(APP_MEMBERSHIPS_REF_PREFIX.length)));
      } else if (row.resourceRef.startsWith(APP_HOLDS_ENROL_REF_PREFIX)) {
        grants.push(appHoldsEnrolPermission(row.resourceRef.slice(APP_HOLDS_ENROL_REF_PREFIX.length)));
      } else if (row.resourceRef.startsWith(APP_ANSWERS_NOTE_REF_PREFIX)) {
        grants.push(appAnswersNotePermission(row.resourceRef.slice(APP_ANSWERS_NOTE_REF_PREFIX.length)));
      } else if (texts !== null) {
        grants.push(appTextsPermission(texts[2]!, texts[1] as TextAction));
      } else if (desk !== null) {
        grants.push(appDeskPermission(desk[2]!, desk[1] as DeskAction));
      } else if (row.resourceRef.startsWith(APP_REFUND_REF_PREFIX)) {
        grants.push(appRefundPermission(row.resourceRef.slice(APP_REFUND_REF_PREFIX.length)));
      } else if (shippingGrantOfRef(row.resourceRef) !== null) {
        grants.push(shippingGrantOfRef(row.resourceRef)!);
      } else if (row.resourceRef.startsWith(ADD_ON_SETTINGS_REF_PREFIX)) {
        grants.push(addOnSettingsPermission(row.resourceRef.slice(ADD_ON_SETTINGS_REF_PREFIX.length)));
      } else {
        grants.push(`app:${row.resourceRef}:staff`);
      }
      continue;
    }
    const actions = row.actions as PageActions;
    for (const action of PAGE_ACTIONS) {
      if (actions[action] === true) grants.push(`page:${row.resourceRef}:${action}`);
    }
  }
  return grants;
}

export interface MatrixRowInput {
  resourceKind: ResourceKind;
  resourceRef: string;
  actions: PermissionActions;
}

export interface MatrixConversion {
  rows: MatrixRowInput[];
  /** Grant strings outside the grammar (or unknown system keys). */
  invalid: string[];
}

function emptyTableActions(): TableActions {
  return { read: false, create: false, update: false, delete: false, export: false, import: false };
}

/**
 * Group a `grants: string[]` payload (PUT /roles/:id/permissions) into matrix
 * rows, merging grants that land on the same (kind, ref) cell. Invalid grants
 * are collected instead of thrown so the route can 422 with the full list.
 */
export function matrixRowsFromGrants(grants: readonly string[]): MatrixConversion {
  const invalid: string[] = [];
  const tableRows = new Map<string, TableActions>();
  const pageRows = new Map<string, PageActions>();
  const systemRefs = new Set<string>();
  const appRefs = new Set<string>();

  for (const grant of grants) {
    const parsed = parseGrant(grant);
    if (parsed === null) {
      invalid.push(grant);
      continue;
    }
    if (parsed.kind === 'system') {
      systemRefs.add(`${parsed.area}.${parsed.verb}`);
      continue;
    }
    if (parsed.kind === 'app') {
      appRefs.add(parsed.appKey);
      continue;
    }
    if (parsed.kind === 'addOn') {
      appRefs.add(`${ADD_ON_SETTINGS_REF_PREFIX}${parsed.addOnKey}`);
      continue;
    }
    if (parsed.kind === 'payments') {
      appRefs.add(`${APP_REFUND_REF_PREFIX}${parsed.appKey}`);
      continue;
    }
    if (parsed.kind === 'shipping') {
      appRefs.add(shippingRefOf(parsed.appKey, parsed.action));
      continue;
    }
    if (parsed.kind === 'accounts') {
      appRefs.add(`accounts-${parsed.action}/${parsed.appKey}`);
      continue;
    }
    if (parsed.kind === 'people') {
      appRefs.add(`${APP_PEOPLE_REF_PREFIX}${parsed.appKey}`);
      continue;
    }
    if (parsed.kind === 'leave') {
      appRefs.add(`${APP_LEAVE_REPORT_REF_PREFIX}${parsed.appKey}`);
      continue;
    }
    if (parsed.kind === 'legal') {
      appRefs.add(`${APP_LEGAL_REF_PREFIX}${parsed.appKey}`);
      continue;
    }
    if (parsed.kind === 'memberships') {
      appRefs.add(`${APP_MEMBERSHIPS_REF_PREFIX}${parsed.appKey}`);
      continue;
    }
    if (parsed.kind === 'holds') {
      appRefs.add(`${APP_HOLDS_ENROL_REF_PREFIX}${parsed.appKey}`);
      continue;
    }
    if (parsed.kind === 'answers') {
      appRefs.add(`${APP_ANSWERS_NOTE_REF_PREFIX}${parsed.appKey}`);
      continue;
    }
    if (parsed.kind === 'texts') {
      appRefs.add(`texts-${parsed.action}/${parsed.appKey}`);
      continue;
    }
    if (parsed.kind === 'desk') {
      appRefs.add(`desk-${parsed.action}/${parsed.appKey}`);
      continue;
    }
    if (parsed.kind === 'table') {
      const ref = `${parsed.connectionId}/${parsed.table}`;
      const actions = tableRows.get(ref) ?? emptyTableActions();
      if (parsed.action === '*') {
        for (const action of WILDCARD_TABLE_ACTIONS) actions[action] = true;
      } else {
        actions[parsed.action] = true;
      }
      tableRows.set(ref, actions);
      continue;
    }
    const actions = pageRows.get(parsed.pageId) ?? { view: false, edit: false };
    if (parsed.action === '*') {
      actions.view = true;
      actions.edit = true;
    } else {
      actions[parsed.action] = true;
    }
    pageRows.set(parsed.pageId, actions);
  }

  const rows: MatrixRowInput[] = [];
  for (const ref of systemRefs) rows.push({ resourceKind: 'system', resourceRef: ref, actions: { allowed: true } });
  for (const [ref, actions] of tableRows) rows.push({ resourceKind: 'table', resourceRef: ref, actions });
  for (const [ref, actions] of pageRows) rows.push({ resourceKind: 'page', resourceRef: ref, actions });
  for (const ref of appRefs) rows.push({ resourceKind: 'app', resourceRef: ref, actions: { staff: true } });
  return { rows, invalid };
}
