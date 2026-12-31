// SPDX-License-Identifier: MIT
/**
 * What an app's guests may do through the public API, as its manifest asks
 * (`publicAccess`) — made into endpoints and ONE browser key at install, both
 * marked as the app's, so switching the app off stops them and uninstalling
 * takes them back.
 *
 * Each entry becomes an endpoint on the real table:
 *  - ref: the real table name (`pos_booking_rules`); an entry that proves a
 *    guest's own row (`claim`), or reads a person's own rows (`claimedBy`),
 *    is `<table>_claimed` — `<table>_verified` when it asks for a verified
 *    session — since one table may be read publicly AND claimed, and two
 *    endpoints cannot share a ref;
 *  - `select` as asked, else every column the app declares for the table;
 *  - a claim becomes a `lookup` identity on the table's key: knowing the
 *    row's details (a booking code and a mobile) is what opens it;
 *  - a wrapped `data` response, fifty rows a page, sixty requests a minute.
 *
 * An `availability` entry answers free-or-full for each slot of a day, from
 * the table's booking limit, and never a row: `<table>_availability`, GET
 * only, asked at `/public/availability/<ref>`.
 *
 * The check step shows every endpoint with its own issues, and what would
 * stop the key working — the public API off, no `self` in the origin list,
 * a database with no time zone — before anything is written.
 */
import type { Remember } from '@adminium/manifest';
import type { RememberDefinition } from '../public-api/remember.js';
import { CHAT_KEY, chatKeyReserved, doorKeysOf, namesOnlyShown, SITE_KEY, siteKeyReserved, unservedKeysOf, hasPhoneSide, LOCAL_PUBLISHER_ID, openChild, ownLinksOfPerson, parentEntryIndex, publicReadFits, publicReadParentIndex, viaEntryIndex, SHOPPER_PAGE_MOST, shopperFilterColumn, shopperFilterOps, shopperLists, type Manifest, type PublicRead, type PublicReadEntry, type ShopperFilter, type ShopperOp } from '@adminium/manifest';
import {
  CUSTOMER_KEY_PURPOSE,
  connectionTenantConfig,
  keyEnabledBy,
  keyStaffBinding,
  publicApiStateRepo,
  publicEndpointsRepo,
  publicKeysRepo,
  settingsRepo,
  type DsnCrypto,
  type KeyEnabledBy,
  type KeyStaffBinding,
  type MetaDb,
} from '@adminium/meta';

import { SELF_ORIGIN_SENTINEL } from '../config/env.js';
import type { PublicWidening } from '../add-ons/public-wider.js';
import { confirmMailReason, type MailDoorReachFacts, type MailDoorShut } from '../email/door-reach.js';
import { isEmailConfigured } from '../email/send.js';
import type { SnapshotView } from '../crud/identifiers.js';
import { copyPlainText } from '../public-api/anonymous-caps.js';
import { ENDPOINT_REF_PATTERN, endpointIssues, parseDefinition, type PublicEndpointDefinition, type PublicMethod } from '../public-api/endpoint.js';
import { tableIdIn, tableOfReal } from '../installs/table-id.js';
import { EndpointSaveRefused, KeyCreateRefused, type EndpointService } from '../public-api/endpoint-service.js';
import { listMark, printMark, readMark, type ClosedWhy, type EntryMark } from '../public-api/entry-marks.js';
import { freeName, leansOn, takesPlaceOf, wordsOf } from '../public-api/entry-moves.js';
import { eachOnce, type WideningChange } from '../public-api/widening.js';
import { generatePublishableKey, isPhoneAppKey, managedKeyKind, sealPublishableKey } from '../public-api/keys.js';
import { managedGrantIssues } from '../public-api/managed-key.js';
import { guestBase, hasPublicOrigin, installSlugOn } from '../public-api/guest-base.js';
import { addAndReadRefusal, anonymousAddAndRead } from './anonymous-access.js';
import { installsOf, type InstallAddress } from '../installs/resolve.js';
import { roleSlugFor } from './manifest-roles.js';
import { mapTableRefs } from './real-refs.js';

export type { ClosedWhy };

export type PublicAccessEntry = NonNullable<Extract<Manifest, { kind: 'app' }>['publicAccess']>[number];

/**
 * The entries the public API serves: every one but those under the reserved
 * keys `forms` and `chat`, which open a table to a form's answers or to a
 * chat's question left outside hours, and `site`, which opens it to what an
 * app's site shows: each is read by its door alone. No
 * endpoint is planned for one and no key is made for it, so a request that
 * would reach one is answered as for a table nobody opened. Every reader that
 * numbers the entries into endpoints numbers these.
 *
 * `chat` and `site` are reserved only from the manifest's floor on
 * (`unservedKeysOf`): an app written for an older Adminium that named a key
 * either way keeps its entries.
 */
export function servedPublicEntries(manifest: { publicAccess?: readonly PublicAccessEntry[] | undefined; compatibility?: { minAdminiumVersion?: string | undefined } | undefined }): PublicAccessEntry[] {
  const doors = unservedKeysOf(manifest);
  return (manifest.publicAccess ?? []).filter((entry) => entry.key === undefined || !doors.includes(entry.key));
}

/** The one key an add-on may declare: a link that opens one row and only reads. Undefined for an app, or an add-on with none. */
export function linkKeyOf(manifest: Manifest): string | undefined {
  const name = manifest.kind === 'add-on' ? Object.keys(manifest.publicKeys ?? {})[0] : undefined;
  // `customer` is an app's key and never an add-on's own, whatever a manifest says.
  return name === CUSTOMER_KEY_PURPOSE ? undefined : name;
}

/** An add-on that is here for the app whose key is being settled: its manifest, and its tables' real names. */
export interface AddOnEntries {
  manifest: Manifest;
  names: Readonly<Record<string, string>>;
}

export interface PlannedPublicEndpoint {
  ref: string;
  /** The manifest that declares it: the app, or an add-on served through the app's key. The endpoint is its owner's. */
  owner: string;
  /** The manifest's short name for the table. */
  table: string;
  methods: PublicMethod[];
  select: string[];
  writable: string[];
  /** Opened by proving a row's details. */
  claim: string[] | null;
  /** `availability` answers free or full per slot, never a row. */
  kind: 'records' | 'availability';
  /** A guest's create here is confirmed by email. */
  confirms: boolean;
  /** Which of the app's browser keys serves it: `customer`, or a name from `publicKeys`. */
  key: string;
  /** Answered by a later release: listed, not made. None is, today. */
  pending: boolean;
  /** What stops the endpoint as defined (it cannot be made while any remain). */
  issues: string[];
  definition: PublicEndpointDefinition | null;
  /**
   * An app's read of an add-on's table (`publicReads`): that add-on. Made only while it is here for the app and lets
   * the table be read; one that cannot be made is left out and said, never stopping the app or the add-on.
   */
  addOn?: string;
}

/** Why a confirmation mail cannot go: see {@link PublicAccessPlan}'s `reason`. */
export type ConfirmMailReason = MailDoorShut | 'no-mail-server';

/** The reason in the server's own English (the studio words it in the reader's language). */
const CONFIRM_MAIL_WHY: Readonly<Record<ConfirmMailReason, string>> = {
  'no-mail-server': 'no mail server is set up',
  'not-set': 'no public address is set',
  'not-https': 'its public address is not https, so the link in the email would not open',
  'this-computer': 'its public address points at this computer, so the link in the email would not open',
  'private-network': 'its public address is on a private network, so the link in the email would not open',
  'dot-local': 'its public address is a .local name, so the link in the email would not open',
  'network-off': 'network features are switched off, so the link in the email would not open',
  desktop: 'the desktop app cannot be reached from the internet, so the link in the email would not open',
};

export interface PublicAccessPlan {
  endpoints: PlannedPublicEndpoint[];
  /** What would stop the key working, though the install goes ahead. */
  warnings: {
    code: 'PUBLIC_API_OFF' | 'ORIGIN_SELF_MISSING' | 'NO_TIME_ZONE' | 'NO_CURRENCY' | 'NO_EMAIL' | 'NO_EMAIL_SIGN_IN' | 'NO_PUBLIC_ADDRESS' | 'NO_EMAIL_CONFIRM';
    message: string;
    /**
     * `NO_EMAIL_CONFIRM` only: why the mail cannot go, for the studio to word
     * (`email/door-reach.ts` `confirmMailReason`): `no-mail-server`, or why the
     * page its link opens could not open (`not-set`, `not-https`,
     * `this-computer`, `private-network`, `dot-local`, `network-off`, `desktop`).
     */
    reason?: ConfirmMailReason;
  }[];
}

/**
 * Every table an entry names inside it — the settings a door waits on, a
 * confirmation's venue, the identity a person's rows are claimed by, the
 * parent they are seen with — mapped by the one mapper, with those it could
 * not find.
 */
export function nestedRefs(
  entry: PublicAccessEntry,
  idOf: (ref: string) => string | undefined,
): { value: Pick<PublicAccessEntry, 'requireSetting' | 'confirm' | 'claimedBy' | 'visibleWith' | 'writableWhen' | 'unlockBy' | 'identity' | 'children' | 'holds' | 'guardians' | 'sessionCode' | 'enrol'>; missing: string[] } {
  return mapTableRefs(
    {
      ...(entry.requireSetting === undefined ? {} : { requireSetting: entry.requireSetting }),
      ...(entry.confirm === undefined ? {} : { confirm: entry.confirm }),
      ...(entry.claimedBy === undefined ? {} : { claimedBy: entry.claimedBy }),
      ...(entry.visibleWith === undefined ? {} : { visibleWith: entry.visibleWith }),
      // A window read from a moment names the settings it reads, at any depth.
      ...(entry.writableWhen === undefined ? {} : { writableWhen: entry.writableWhen }),
      ...(entry.unlockBy === undefined ? {} : { unlockBy: entry.unlockBy }),
      // The person found by address, and each child table of a create (keyed by table, at both levels).
      ...(entry.identity === undefined ? {} : { identity: entry.identity }),
      ...(entry.children === undefined ? {} : { children: entry.children }),
      // The member table, the link table a plan covers through, the row that holds.
      ...(entry.holds === undefined ? {} : { holds: entry.holds }),
      // The link table that makes a person another's guardian.
      ...(entry.guardians === undefined ? {} : { guardians: entry.guardians }),
      // The sessions table a code is checked against.
      ...(entry.sessionCode === undefined ? {} : { sessionCode: entry.sessionCode }),
      // The enrol door's member table, plans table, credits table and the plans' cover table.
      ...(entry.enrol === undefined ? {} : { enrol: entry.enrol }),
    },
    idOf,
  );
}

/** "Keep me signed in" (LA13) as the endpoint keeps it: the settings it is lowered by, by their real tables. */
function rememberDefinition(remember: Remember, idOf: (ref: string) => string): RememberDefinition {
  const setting = (ref: { table: string; column: string } | undefined) => (ref === undefined ? undefined : { table: idOf(ref.table), column: ref.column });
  const days = setting(remember.setting?.days);
  const idleDays = setting(remember.setting?.idleDays);
  return {
    days: remember.days,
    idleDays: remember.idleDays,
    ...(days === undefined && idleDays === undefined ? {} : { setting: { ...(days === undefined ? {} : { days }), ...(idleDays === undefined ? {} : { idleDays }) } }),
  };
}

type ChildEntry = NonNullable<PublicAccessEntry['children']>[string];

/**
 * A create's child rows as the endpoint keeps them: by the manifest's name
 * for the table (the name the wire uses), each with its real table as
 * `source`, and the settings table a cap reads by its real id.
 */
function childDefinitions(children: Readonly<Record<string, ChildEntry>>, idOf: (ref: string) => string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [name, child] of Object.entries(children)) {
    out[name] = {
      source: idOf(name),
      via: child.via,
      writable: [...child.writable],
      ...(child.select === undefined ? {} : { select: [...child.select] }),
      ...(child.defaults === undefined ? {} : { defaults: { ...child.defaults } }),
      ...(child.writableValues === undefined ? {} : { writable_values: { ...child.writableValues } }),
      ...(child.requires === undefined ? {} : { requires: [...child.requires] }),
      ...(child.position === undefined ? {} : { position: child.position }),
      ...(child.min === undefined ? {} : { min: child.min }),
      max: child.max,
      ...(child.agrees === undefined ? {} : { agrees: structuredClone(child.agrees) }),
      ...(child.counts === undefined ? {} : { counts: structuredClone(child.counts) }),
      ...(child.plainText === undefined ? {} : { plain_text: copyPlainText(child.plainText) }),
      ...(child.uploads === undefined ? {} : { uploads: [...child.uploads] }),
      ...(child.sumMax === undefined
        ? {}
        : { sum_max: { column: child.sumMax.column, max: typeof child.sumMax.max === 'number' ? child.sumMax.max : { table: idOf(child.sumMax.max.table), column: child.sumMax.max.column } } }),
      ...('children' in child && child.children !== undefined ? { children: childDefinitions(child.children, idOf) } : {}),
    };
  }
  return out;
}

/**
 * A gate as the endpoint keeps it: a `via` that names its entry carries that entry's endpoint ref instead of the
 * name (the name is the manifest's handle; the gate finds the entry by its ref). An unnamed one is kept as it was, so
 * no endpoint made before changes.
 */
function holdsWire(holds: NonNullable<PublicAccessEntry['holds']>, viaRef: string | undefined): Record<string, unknown> {
  const out = structuredClone(holds) as Record<string, unknown> & { via?: { column: string; table: string; entry?: string | undefined } };
  if (out.via?.entry !== undefined) {
    const { entry: _named, ...via } = out.via;
    out.via = viaRef === undefined ? via : ({ ...via, ref: viaRef } as typeof via);
  }
  return out;
}

/** Whether an entry is a child of a list anyone reads (`openChild`), among the entries the manifest serves. */
function isOpenChild(manifest: Manifest, entry: PublicAccessEntry): boolean {
  if (entry.visibleWith === undefined) return false;
  const entries = servedPublicEntries(manifest);
  const at = entries.indexOf(entry);
  return at !== -1 && openChild(entries as never, at);
}

/** The endpoint an entry becomes, against the real table in `view`. */
function definitionOf(
  manifest: Manifest,
  entry: PublicAccessEntry,
  ref: string,
  tableId: string,
  primaryKey: readonly string[],
  /** The real id of another of the app's tables (the confirmation's venue). */
  idOf: (ref: string) => string = (other) => other,
  /** The ref of the identity endpoint a `claimedBy` entry is opened through. */
  identityRef?: string,
  /** The parent endpoint a `visibleWith` entry's rows are visible with, and the columns that link them. */
  parent?: { ref: string; localColumn: string; foreignColumn: string; holds?: true },
  /** A create that finds its person by address: the ref of the endpoint they sign in through, and the key an own link opens by. */
  person?: { identityRef?: string | undefined; shareKey?: string | undefined },
  /** A shopper's filter through another entry's rows: that entry's endpoint ref. */
  viaRef?: string,
  /** A row held through a named entry (`holds.via.entry`): that entry's endpoint ref, which the gate reads it by. */
  holdsViaRef?: string,
): PublicEndpointDefinition {
  const declared = manifest.requiredSchema?.tables.find((table) => table.ref === entry.table);
  const key = primaryKey[0] ?? 'id';
  // A child of a list anyone reads (LA24): read by anyone, as its parent is.
  const open = isOpenChild(manifest, entry);
  // The tables the entry names inside it, through the one mapper (`real-refs.ts`).
  const nested = nestedRefs(entry, idOf).value;
  if (entry.kind === 'availability') {
    // Free or full per slot: no column of a row is ever read out.
    return {
      path: `/${ref}`,
      source: tableId,
      methods: ['GET'],
      select: [key],
      filters: [],
      pagination: { default_limit: 50, max_limit: 200, order: `${key}.asc` },
      auth: { role: 'anon' },
      rate_limit: { requests: 60, window: '1m' },
      response: { shape: 'object', envelope: 'data' },
      kind: 'availability',
      ...(entry.rule === undefined ? {} : { capacity_rule: entry.rule }),
      ...(entry.showLeft === undefined
        ? {}
        : { show_left: 'below' in entry.showLeft ? { below: entry.showLeft.below } : { below_share: entry.showLeft.belowShare } }),
      ...(entry.under === undefined ? {} : { under: entry.under }),
      // Answered by an add-on's stock words: the add-on's key and the words' id, as the entry names them.
      ...(entry.words === undefined ? {} : { words: { add_on: entry.words.slice(0, entry.words.indexOf(':')), id: entry.words.slice(entry.words.indexOf(':') + 1) } }),
    } as PublicEndpointDefinition;
  }
  // No `select`: every column, but a code Adminium makes or a column the app keeps secret — shown only where named.
  const select = entry.select ?? (declared?.columns ?? []).filter((column) => column.rules?.code === undefined && column.rules?.secret !== true).map((column) => column.ref);
  // Ordered by the key when it is shown, else by the first column shown: an
  // order never reveals a column the endpoint does not.
  const order = select.includes(key) || select.length === 0 ? key : (select[0] as string);
  // Any file says its own pages (a file not made on an Adminium, at most a hundred a page); a file made on an Adminium, its rate and reply too.
  const pages = entry.pagination;
  const rate = entry.rateLimit;
  // A shopper's list pages a hundred at most, whatever else is said.
  const shopper = shopperLists(entry);
  const opsOf = (filters: readonly ShopperFilter[]): Record<string, ShopperOp[]> => Object.fromEntries(filters.map((filter) => [shopperFilterColumn(filter), [...shopperFilterOps(filter)]]));
  return {
    path: `/${ref}`,
    source: tableId,
    methods: [...entry.methods],
    select,
    // Passed on whole: a relative filter (`today`) is worked out on every
    // request, on the venue's clock.
    filters: (entry.filters ?? []).map((filter) => {
      // The manifest's `orEmpty` is the endpoint's `or_empty`.
      if (!('orEmpty' in filter)) return { ...filter };
      const { orEmpty, ...rest } = filter;
      return orEmpty === true ? { ...rest, or_empty: true as const } : rest;
    }),
    pagination:
      pages === undefined
        ? { default_limit: 50, max_limit: shopper ? SHOPPER_PAGE_MOST : 200, order: `${order}.asc` }
        : { default_limit: pages.defaultLimit, max_limit: pages.maxLimit, order: pages.order ?? `${order}.asc` },
    // A shopper's lists: the columns, each filter's operators, a filter through another entry's rows, a count.
    ...(entry.filterable === undefined ? {} : { filterable: entry.filterable.map(shopperFilterColumn) }),
    ...(entry.searchable === undefined ? {} : { searchable: [...entry.searchable] }),
    ...(entry.orderable === undefined ? {} : { orderable: [...entry.orderable] }),
    ...(shopper
      ? {
          shopper: {
            ops: opsOf(entry.filterable ?? []),
            ...(entry.via === undefined || viaRef === undefined ? {} : { via: { ref: viaRef, on: entry.via.on, ops: opsOf(entry.via.columns) } }),
            ...(entry.count === true ? { count: true as const } : {}),
          },
        }
      : {}),
    // Signed in to reach it — except a create a session is optional on. A read for a session alone needs one too.
    auth: {
      role:
        entry.claim !== undefined || (entry.visibleWith !== undefined && !open) || (entry.claimedBy !== undefined && entry.claimedBy.optional !== true) || entry.holds !== undefined || sessionOnly(entry)
          ? 'authenticated'
          : 'anon',
    },
    rate_limit: rate === undefined ? { requests: 60, window: '1m', usual: true } : { requests: rate.requests, window: rate.window },
    response: entry.response === 'array' ? { shape: 'array' } : entry.response === 'single' ? { shape: 'single' } : { shape: 'object', envelope: 'data' },
    // A child writes only what it names: never the default of every column shown.
    ...(entry.writable === undefined ? (entry.visibleWith === undefined ? {} : { writable: [] }) : { writable: [...entry.writable] }),
    ...(entry.writableValues === undefined ? {} : { writable_values: { ...entry.writableValues } }),
    ...(entry.requires === undefined ? {} : { requires: [...entry.requires] }),
    ...(entry.requiresWhen === undefined ? {} : { requires_when: structuredClone(entry.requiresWhen) }),
    ...(entry.files === undefined ? {} : { files: [...entry.files] }),
    ...(entry.uploads === undefined ? {} : { uploads: [...entry.uploads] }),
    ...(nested.writableWhen === undefined ? {} : { writable_when: structuredClone(nested.writableWhen) }),
    ...(entry.defaults === undefined ? {} : { defaults: { ...entry.defaults } }),
    ...(entry.claim === undefined
      ? {}
      : 'by' in entry.claim
        ? {
            // A row shared by link: its code opens it, while not stopped or expired.
            identity: {
              strategy: 'token',
              match: [entry.claim.column],
              column: key,
              ...(entry.claim.expires === undefined ? {} : { expires: entry.claim.expires }),
              ...(entry.claim.stopped === undefined ? {} : { stopped: entry.claim.stopped }),
              ...(entry.claim.own === true ? { own: true } : {}),
              ...(entry.claim.address === undefined ? {} : { address: typeof entry.claim.address === 'string' ? [entry.claim.address] : [...entry.claim.address] }),
            },
            // The owner's own link opens a verified session.
            ...(entry.claim.own === true ? { level: 'verified' } : {}),
          }
        : 'match' in entry.claim
        ? {
            identity: {
              strategy: 'lookup',
              match: [...entry.claim.match],
              column: key,
              ...(entry.claim.verify === undefined ? {} : { verify: entry.claim.verify, email: entry.claim.email }),
            },
          }
        : {
            // Signed in by an emailed link: the address is what the job looks a person up by.
            identity: {
              strategy: 'email-link',
              match: [entry.claim.email],
              column: key,
              verify: 'email-link',
              email: entry.claim.email,
              // "Keep me signed in" (LA13): the settings it reads by their real tables.
              ...(entry.claim.remember === undefined ? {} : { remember: rememberDefinition(entry.claim.remember, idOf) }),
            },
          }),
    ...(parent === undefined ? {} : { visible_with: { ...parent } }),
    // A person's own rows: opened by the value the identity's session carries.
    ...(entry.claimedBy === undefined
      ? {}
      : {
          claim: {
            column: entry.claimedBy.column,
            ...(identityRef === undefined ? {} : { ref: identityRef }),
            ...(entry.claimedBy.optional === true ? { optional: true } : {}),
          },
        }),
    ...(entry.level === undefined ? {} : { level: entry.level }),
    // A proof of work: before a session-less create here, or (on an identity) before every claim.
    ...(entry.humanCheck === true ? { human_check: true } : {}),
    // A create that answers the new row's pay link.
    ...(entry.pay === true ? { pay: true } : {}),
    // Open only while the app takes payments online for this table (or only while it does not).
    ...(entry.requirePayments === undefined ? {} : { require_payments: entry.requirePayments }),
    ...(nested.holds === undefined ? {} : { holds: holdsWire(nested.holds, holdsViaRef) }),
    // Guardians, on the identity: the link table by its real id; a guardian's reach on a person's own rows.
    ...(nested.guardians === undefined ? {} : { guardians: structuredClone(nested.guardians) }),
    ...(entry.guardian === undefined ? {} : { guardian: structuredClone(entry.guardian) }),
    ...(entry.family === undefined ? {} : { family: true as const }),
    ...(entry.ofStaff === undefined ? {} : { of_staff: true as const }),
    // A number the server measures between saves (time on a lesson).
    ...(entry.measured === undefined ? {} : { measured: { ...entry.measured } }),
    ...(entry.seats === undefined ? {} : { seats: structuredClone(entry.seats) }),
    ...(nested.enrol === undefined ? {} : { enrol: structuredClone(nested.enrol) }),
    ...(entry.book === undefined ? {} : { book: structuredClone(entry.book) }),
    ...(nested.sessionCode === undefined ? {} : { session_code: structuredClone(nested.sessionCode) }),
    ...(entry.sensitive === undefined ? {} : { sensitive: entry.sensitive }),
    ...(entry.onClaim === undefined ? {} : { on_claim: { clear: [...entry.onClaim.clear] } }),
    ...(entry.maxOpen === undefined ? {} : { max_open: { ...entry.maxOpen } }),
    ...(entry.requireSetting === undefined
      ? {}
      : { require_setting: (nested.requireSetting ?? []).map((setting) => ({ ...setting })) }),
    // From 0.4.14 on, what a plain create or a change names is a row its caller may see.
    ...(entry.methods.some((method) => method !== 'GET' && method !== 'DELETE') && namesOnlyShown(manifest) ? { names_shown: true as const } : {}),
    ...(entry.perPerson === undefined ? {} : { per_person: { ...entry.perPerson } }),
    ...(entry.anonymous === undefined
      ? {}
      : {
          anonymous: {
            ...(entry.anonymous.perValue === undefined ? {} : { per_value: { columns: [...entry.anonymous.perValue.columns], n: entry.anonymous.perValue.n } }),
            ...(entry.anonymous.perKeyHour === undefined ? {} : { per_key_hour: entry.anonymous.perKeyHour }),
            ...(entry.anonymous.perIpHour === undefined ? {} : { per_ip_hour: entry.anonymous.perIpHour }),
            ...(entry.anonymous.plainText === undefined ? {} : { plain_text: copyPlainText(entry.anonymous.plainText) }),
          },
        }),
    ...(entry.limits === undefined
      ? {}
      : {
          limits: {
            ...(entry.limits.perValue === undefined ? {} : { per_value: { columns: [...entry.limits.perValue.columns], n: entry.limits.perValue.n } }),
            ...(entry.limits.plainText === undefined ? {} : { plain_text: copyPlainText(entry.limits.plainText) }),
          },
        }),
    ...(entry.rank === undefined
      ? {}
      : { rank: { order_by: entry.rank.orderBy, ...(entry.rank.where === undefined ? {} : { where: { ...entry.rank.where } }) } }),
    ...(entry.confirm === undefined
      ? {}
      : {
          confirm: {
            ...entry.confirm,
            ...(nested.confirm?.venue === undefined ? {} : { venue: { ...nested.confirm.venue } }),
          },
        }),
    // The codes table by its real id; its conditions in the endpoint's own spelling.
    ...(entry.unlockBy === undefined
      ? {}
      : {
          unlock_by: {
            // A row opened by its own code: the codes table is the entry's own, found by its key.
            ...('self' in entry.unlockBy
              ? { table: idOf(entry.table), column: entry.unlockBy.column, link: key, self: true as const, ...(entry.unlockBy.length === undefined ? {} : { length: entry.unlockBy.length }) }
              : { table: (nested.unlockBy !== undefined && 'table' in nested.unlockBy ? nested.unlockBy.table : undefined) ?? idOf(entry.unlockBy.table), column: entry.unlockBy.column, link: entry.unlockBy.link }),
            ...(entry.unlockBy.where === undefined
              ? {}
              : {
                  where: entry.unlockBy.where.map((condition) =>
                    'eq' in condition
                      ? { column: condition.column, eq: condition.eq }
                      : 'notBefore' in condition
                        ? { column: condition.column, not_before: condition.notBefore, ...(condition.orEmpty === true ? { or_empty: true } : {}) }
                        : { column: condition.column, not_after: condition.notAfter, ...(condition.orEmpty === true ? { or_empty: true } : {}) },
                  ),
                }),
          },
        }),
    ...(entry.pictures === undefined ? {} : { pictures: [...entry.pictures] }),
    ...(entry.assets === undefined ? {} : { assets: [...entry.assets] }),
    ...(entry.media === undefined ? {} : { media: [...entry.media] }),
    // Open on every customer surface, a closed one too (the legal pages, "Cancel a contract").
    ...(entry.everySurface === true ? { every_surface: true } : {}),
    // A look at one row counted for the Visitors tab, under the entry's own name for its rows.
    ...(entry.counted === undefined ? {} : { counted: entry.counted }),
    // An add-on's entry held to the app whose key serves it.
    ...(entry.appColumn === undefined ? {} : { app_column: entry.appColumn }),
    ...(entry.heldBy === undefined ? {} : { held_by: entry.heldBy.address, ...(entry.heldBy.from === undefined ? {} : { held_from: entry.heldBy.from }) }),
    // A create with its child rows, and what it checks.
    ...(entry.children === undefined ? {} : { children: childDefinitions(entry.children, idOf) }),
    ...(entry.agrees === undefined ? {} : { agrees: structuredClone(entry.agrees) }),
    ...(entry.dryRun === true ? { dry_run: true } : {}),
    ...(entry.expect === undefined ? {} : { expect: entry.expect }),
    ...(entry.clientKey === undefined ? {} : { client_key: entry.clientKey }),
    // A person found by address, the new row's own link, a read for a session alone, forgetting.
    ...(entry.identity === undefined
      ? {}
      : {
          find_or_create: {
            identity_ref: person?.identityRef ?? idOf(entry.identity.table),
            email: entry.identity.email,
            link: entry.identity.link,
            ...(entry.identity.fill === undefined ? {} : { fill: { ...entry.identity.fill } }),
            // Found only on the save that moves the row to this state (the table's state column, by name).
            ...(entry.identity.on === undefined || declared?.states === undefined ? {} : { on: { column: declared.states.column, to: entry.identity.on.to } }),
          },
        }),
    // An add-on's own link is opened through its link key, not the app's: the endpoint says whose.
    ...(entry.shareLink === undefined
      ? {}
      : { share_link: { column: entry.shareLink, key: person?.shareKey ?? 'customer', ...(manifest.kind === 'add-on' && person?.shareKey !== undefined && person.shareKey !== CUSTOMER_KEY_PURPOSE ? { add_on: manifest.key } : {}) } }),
    ...(sessionOnly(entry) ? { session_only: true } : {}),
    ...(entry.download === true ? { download: true as const } : {}),
    ...(entry.forget === undefined
      ? {}
      : {
          forget: {
            columns: [...entry.forget.columns],
            ...(entry.forget.stamp === undefined ? {} : { stamp: entry.forget.stamp }),
            ...(entry.forget.copies === true ? { copies: true as const } : {}),
            // What becomes of what they made, by the choice they send: each table by its real id.
            ...(entry.forget.choices === undefined ? {} : { choices: Object.fromEntries(Object.entries(entry.forget.choices).map(([name, steps]) => [name, steps.map((step) => ({ ...structuredClone(step), table: idOf(step.table) }))])) }),
            // The app's yes/no columns: SQLite keeps them as numbers, and a forgetting sets them to no.
            ...(boolsOf(manifest, entry.table, entry.forget.columns).length === 0 ? {} : { flags: boolsOf(manifest, entry.table, entry.forget.columns) }),
            // The own links of the person's rows, stopped too: each table by its real id.
            ...(entry.forget.links === true
              ? { links: ownLinksOfPerson(manifest.publicAccess ?? [], entry.table).map((link) => ({ table: idOf(link.table), column: link.column, people: [...link.people] })) }
              : {}),
          },
        }),
    ...(entry.newLink === undefined
      ? {}
      : {
          new_link: {
            column: entry.newLink.column,
            kind: entry.newLink.kind,
            ...(entry.newLink.when === undefined ? {} : { when: structuredClone(entry.newLink.when) }),
            // Sent again through the row's own link: the yes/no that stops the link it makes again (a stopped one is never sent).
            ...(resentStopped(manifest, entry) === undefined ? {} : { stopped: resentStopped(manifest, entry) }),
          },
        }),
    // Columns left out of rows read through a parent, unless the row's holder is the session's own person.
    ...(entry.withhold === undefined
      ? {}
      : {
          withhold: {
            columns: [...entry.withhold.columns],
            ...(entry.withhold.unlessHolder === undefined ? {} : { unless_holder: entry.withhold.unlessHolder }),
            // A condition holds for that key's readers alone: the key it is served through goes with it.
            ...(entry.withhold.when === undefined ? {} : { when: structuredClone(entry.withhold.when), key: entry.key ?? CUSTOMER_KEY_PURPOSE }),
            // That key opens a row by its own link: its `when` is about whoever holds the link.
            ...(entry.withhold.when !== undefined && ownLinkKeys(manifest).has(entry.key ?? CUSTOMER_KEY_PURPOSE) ? { own_link: true } : {}),
          },
        }),
  } as PublicEndpointDefinition;
}

/**
 * The endpoint a `site` entry becomes against its real table: the same
 * mapping the public API's endpoints are made by, so the site door reads
 * through the very definition a key would (`sites/scope.ts`).
 */
export function siteEntryDefinition(manifest: Manifest, entry: PublicAccessEntry, ref: string, tableId: string, primaryKey: readonly string[]): PublicEndpointDefinition {
  return definitionOf(manifest, entry, ref, tableId, primaryKey);
}

/** Through a row's own link, the `stopped` column of the other own link its new link makes again, if that link has one. */
function resentStopped(manifest: Manifest, entry: PublicAccessEntry): string | undefined {
  if (entry.newLink === undefined || entry.claim === undefined || !('by' in entry.claim) || entry.claim.own !== true) return undefined;
  const key = entry.key ?? 'customer';
  const other = (manifest.publicAccess ?? []).find(
    (candidate) => candidate.table === entry.table && (candidate.key ?? 'customer') !== key && candidate.claim !== undefined && 'by' in candidate.claim && candidate.claim.column === entry.newLink!.column,
  );
  return other?.claim !== undefined && 'by' in other.claim ? other.claim.stopped : undefined;
}

/** The keys of an app that open a row by its own link (a token claim with `own`). */
function ownLinkKeys(manifest: Manifest): Set<string> {
  const entries = manifest.publicAccess ?? [];
  return new Set(entries.filter((e) => e.claim !== undefined && 'by' in e.claim && e.claim.own === true).map((e) => e.key ?? CUSTOMER_KEY_PURPOSE));
}

/** An entry read only by the holder of a live session: a level, and no claim of its own. */
/** Of `columns`, those the app declares `bool` on its table `ref`. */
function boolsOf(manifest: Manifest, ref: string, columns: readonly string[]): string[] {
  const declared = manifest.requiredSchema?.tables.find((table) => table.ref === ref)?.columns;
  return columns.filter((column) => declared?.some((candidate) => candidate.ref === column && candidate.type === 'bool') === true);
}

function sessionOnly(entry: PublicAccessEntry): boolean {
  // An entry open only to holders is read by whoever signed in: the gate finds their customer row by the session.
  return (entry.level !== undefined || entry.holds !== undefined) && entry.claim === undefined && entry.claimedBy === undefined && entry.visibleWith === undefined;
}

/**
 * A real table as the start of an endpoint ref. A name a ref may hold is kept
 * as it is, so no endpoint made before is renamed; a self-made app's
 * `sales.Order Lines` (a dot, a space) becomes `sales_order_lines`, which a
 * ref, and a URL, can carry. The same-named table of another schema
 * (`orders` beside `sales.orders`) keeps a ref of its own.
 */
function refBaseOf(real: string): string {
  if (ENDPOINT_REF_PATTERN.test(real)) return real;
  const plain = real.replace(/[^A-Za-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').toLowerCase();
  return /^[a-z]/.test(plain) ? plain : `t_${plain}`;
}

/**
 * The ref of the endpoint each `publicAccess` entry becomes, in order: the
 * real table name, with `_claimed`, `_verified`, `_unlocked` or
 * `_availability` as the entry asks, and `_2`, `_3`… for a second of the same.
 */
export function publicEntryRefs(entries: readonly PublicAccessEntry[], names: Readonly<Record<string, string>>): string[] {
  const taken = new Set<string>();
  return entries.map((entry, i) => {
    const real = refBaseOf(names[entry.table] ?? entry.table);
    // A child of a list anyone reads (LA24) is named as any list anyone reads.
    const open = entry.visibleWith !== undefined && openChild(entries as never, i);
    // An endpoint a file made on an Adminium names itself keeps its own address.
    const base =
      entry.path !== undefined
        ? entry.path.slice(1)
        : entry.kind === 'availability'
        ? `${real}_availability`
        : entry.unlockBy !== undefined
          ? `${real}_unlocked`
          : open
          ? real
          : entry.claim !== undefined || ((entry.claimedBy !== undefined || entry.visibleWith !== undefined || sessionOnly(entry)) && entry.level !== 'verified')
          ? `${real}_claimed`
          : entry.claimedBy !== undefined || entry.visibleWith !== undefined || sessionOnly(entry)
            ? `${real}_verified`
            : real;
    let ref = base;
    for (let n = 2; taken.has(ref); n += 1) ref = `${base}_${String(n)}`;
    taken.add(ref);
    return ref;
  });
}

/**
 * The endpoints the manifest asks for. With `view` null (the tables are not
 * made yet) each is listed with the table it will use and no issues checked.
 */
export function planPublicEndpoints(
  manifest: Manifest,
  names: Readonly<Record<string, string>>,
  view: SnapshotView | null,
  /**
   * At plan time a table the install will make is not there yet: listed,
   * checked at install. So are the columns it will add to a table it uses
   * (`columnsMadeLater`, by the app's short name).
   */
  opts: { tablesMadeLater?: boolean; columnsMadeLater?: ReadonlyMap<string, ReadonlySet<string>> } = {},
): PlannedPublicEndpoint[] {
  const entries = servedPublicEntries(manifest);
  // Refs first: a person's own rows are opened through their key's identity, by its ref.
  const refs = publicEntryRefs(entries, names);
  const identityRefOf = (entry: PublicAccessEntry): string | undefined => {
    const by = entry.claimedBy;
    if (by === undefined) return undefined;
    const at = entries.findIndex((other) => other.claim !== undefined && other.table === by.table && (other.key ?? 'customer') === (entry.key ?? 'customer'));
    return at === -1 ? undefined : refs[at];
  };
  const declared = (short: string) => manifest.requiredSchema?.tables.find((table) => table.ref === short);
  const keyOf = (short: string) => declared(short)?.columns.find((column) => column.role === 'pk')?.ref ?? 'id';
  const pointsAt = (from: string, column: string, to: string) => {
    const found = declared(from)?.columns.find((c) => c.ref === column) as { type?: string; references?: string } | undefined;
    return found?.type === 'fk' && found.references === to;
  };
  /*
   * The parent endpoint a `visibleWith` entry reads through — the one GET
   * entry on that table on the same key that reads rows (an availability
   * entry answers free or full, never a row) — and the columns that link them:
   * this table's key to the parent (a line's `invoice_id`), or the parent's
   * key to this table (a proposal's `terms_version_id`).
   */
  const parentOf = (entry: PublicAccessEntry): { ref: string; localColumn: string; foreignColumn: string; holds?: true } | undefined => {
    const v = entry.visibleWith;
    if (v === undefined) return undefined;
    // The one it names, else the one entry of that table on the key that reads rows (`parentEntryIndex`).
    const at = parentEntryIndex(entries as never, entries.indexOf(entry));
    if (at === -1) return undefined;
    const ref = refs[at] as string;
    return pointsAt(entry.table, v.via, v.table)
      ? { ref, localColumn: v.via, foreignColumn: keyOf(v.table), ...(v.holds === true ? { holds: true } : {}) }
      : { ref, localColumn: keyOf(entry.table), foreignColumn: v.via, ...(v.holds === true ? { holds: true } : {}) };
  };
  /**
   * For an entry that finds its person by address: the identity endpoint
   * they sign in through (by an emailed link to that table, this key's first),
   * and the key the new row's own link opens by (the token entry on the
   * table claiming its `shareLink` with `own`).
   */
  const personOf = (entry: PublicAccessEntry): { identityRef?: string; shareKey?: string } => {
    const out: { identityRef?: string; shareKey?: string } = {};
    if (entry.identity !== undefined) {
      const signsIn = (other: PublicAccessEntry) => other.table === entry.identity!.table && other.claim !== undefined && 'verify' in other.claim && other.claim.verify === 'email-link';
      const at = [entries.findIndex((other) => signsIn(other) && (other.key ?? 'customer') === (entry.key ?? 'customer')), entries.findIndex(signsIn)].find((i) => i !== -1);
      if (at !== undefined) out.identityRef = refs[at] as string;
    }
    if (entry.shareLink !== undefined) {
      const opener = entries.find((other) => other.table === entry.table && other.claim !== undefined && 'by' in other.claim && other.claim.column === entry.shareLink && other.claim.own === true);
      if (opener !== undefined) out.shareKey = opener.key ?? CUSTOMER_KEY_PURPOSE;
    }
    return out;
  };
  /** A shopper's filter through another entry's rows: the one GET entry reading rows of that table on the same key. */
  const viaRefOf = (entry: PublicAccessEntry): string | undefined => {
    const via = entry.via;
    if (via === undefined) return undefined;
    const at = entries.findIndex((other) => other !== entry && other.table === via.entry && (other.key ?? 'customer') === (entry.key ?? 'customer') && other.methods.includes('GET') && other.kind !== 'availability');
    return at === -1 ? undefined : refs[at];
  };
  /** A row held through a named entry: that entry's endpoint ref. */
  const holdsViaRefOf = (entry: PublicAccessEntry): string | undefined => {
    if (entry.holds?.via?.entry === undefined) return undefined;
    const at = viaEntryIndex(entries as never, entries.indexOf(entry));
    return at === -1 ? undefined : refs[at];
  };
  /** The entries that open a row by its own link (a token claim, whose code the manifest holds to 16 characters or more). */
  const longLinks = new Set(entries.flatMap((entry, index) => (entry.claim !== undefined && 'by' in entry.claim ? [refs[index] as string] : [])));
  /** The table the key's person is claimed on: what a child's denormalised copy points at. */
  const identityTableOf = (entry: PublicAccessEntry) =>
    entries.find((other) => other.claim !== undefined && (other.key ?? 'customer') === (entry.key ?? 'customer'))?.table;
  const plan = entries.map((entry, index): PlannedPublicEndpoint => {
    const real = names[entry.table] ?? entry.table;
    const ref = refs[index] as string;
    const parent = parentOf(entry);
    const pending = false;
    const planned: PlannedPublicEndpoint = {
      ref,
      owner: manifest.key,
      table: entry.table,
      methods: [...entry.methods],
      select: entry.select ?? [],
      writable: entry.writable ?? [],
      claim: entry.claim === undefined ? null : 'match' in entry.claim ? [...entry.claim.match] : [],
      kind: entry.kind === 'availability' ? 'availability' : 'records',
      confirms: entry.confirm !== undefined,
      key: entry.key ?? CUSTOMER_KEY_PURPOSE,
      pending,
      issues: [],
      definition: null,
    };
    if (pending) return planned;
    // What the app's own key may hold is known from the entry alone.
    const safety = managedGrantIssues(ref, definitionOf(manifest, entry, ref, real, ['id'], undefined, identityRefOf(entry), parent, personOf(entry), viaRefOf(entry), holdsViaRefOf(entry)), entry.methods, new Set(), {
      wider: (manifest.publisher as { id?: string } | undefined)?.id === LOCAL_PUBLISHER_ID,
    }).map(
      (issue) => issue.message,
    );
    /*
     * A child's copy of its person (`client_id` on a note) is the desk's, not
     * an authority: filled from the parent, never taken from a browser.
     */
    /*
     * A child the parent points at is read by the parent's column: nothing on
     * the key may write that column, or a person re-points their own row at
     * another person's child.
     */
    if (entry.visibleWith !== undefined && parent !== undefined && pointsAt(entry.visibleWith.table, entry.visibleWith.via, entry.table) && !pointsAt(entry.table, entry.visibleWith.via, entry.visibleWith.table)) {
      const via = entry.visibleWith.via;
      for (const other of entries) {
        if (other.table !== entry.visibleWith.table || (other.key ?? 'customer') !== (entry.key ?? 'customer')) continue;
        const writes = (other.writable ?? []).includes(via) || Object.prototype.hasOwnProperty.call(other.writableValues ?? {}, via) || Object.prototype.hasOwnProperty.call(other.defaults ?? {}, via);
        if (writes) safety.push(`"${entry.visibleWith.table}.${via}" is the link a child reads its rows by, so no browser writes it`);
      }
    }
    const identityTable = identityTableOf(entry);
    if (entry.visibleWith !== undefined && identityTable !== undefined) {
      /*
       * A child's create names its parent by its link (an extra added to the
       * stay its own link opened): that is no copy of the person but the row
       * it is made under, which the create proves the session reaches (and it
       * is the column the scope asks such a create to name). A create-only
       * entry may write it; an entry that changes rows never.
       */
      const namesParent = (column: string) => column === entry.visibleWith!.via && entry.methods.includes('POST') && !entry.methods.includes('PATCH');
      for (const column of entry.writable ?? []) {
        if (pointsAt(entry.table, column, identityTable) && !namesParent(column)) {
          safety.push(`"${entry.table}.${column}" points at the signed-in person's own table, so it is filled from the parent and never written publicly`);
        }
      }
    }
    if (view === null) return { ...planned, issues: safety };
    // A table made under a prefix is known by its record alone: with none, an entry never opens whatever table of the
    // database happens to carry the short name.
    const unrecorded = opts.tablesMadeLater !== true && (manifest.requiredSchema as { prefixed?: boolean } | undefined)?.prefixed === true && names[entry.table] === undefined;
    const table = unrecorded ? undefined : tableOfReal(view.model, real);
    if (table === undefined) {
      return opts.tablesMadeLater === true
        ? { ...planned, issues: safety }
        : { ...planned, issues: [`"${real}" is not a table of this connection`, ...safety] };
    }
    const found = (short: string) => tableOfReal(view.model, names[short] ?? short)?.id;
    const idOf = (short: string) => found(short) ?? short;
    // The live-model check every nested table gets: named, but not here, is an issue.
    const unfound = nestedRefs(entry, found).missing.map((short) => `"${entry.table}" names "${short}", which this app does not have here`);
    const definition = definitionOf(manifest, entry, ref, table.id, table.primaryKey, idOf, identityRefOf(entry), parent, personOf(entry), viaRefOf(entry), holdsViaRefOf(entry));
    const later = opts.columnsMadeLater?.get(entry.table);
    const issues = [
      ...endpointIssues(definition, { ref, view, grantedToAppBoundKey: true, longLinks })
        .filter((issue) => !(/(UNKNOWN_COLUMN|COLUMN_UNKNOWN)$/.test(issue.code) && issue.column !== undefined && later?.has(issue.column) === true))
        .map((issue) => issue.message),
      ...safety,
      ...unfound,
    ];
    return { ...planned, select: definition.select, issues, definition };
  });
  // Across entries: anyone adds through one, anyone reads through another.
  const split = new Set(anonymousAddAndRead(entries, doorKeysOf(manifest)));
  return split.size === 0 ? plan : plan.map((planned, index) => (split.has(index) ? { ...planned, issues: [...planned.issues, addAndReadRefusal(planned.table)] } : planned));
}

/**
 * Everything an app's keys may hold: its own entries, and — for each add-on
 * that is here for it — that add-on's entries, planned with the add-on's own
 * manifest and its own tables' names. An add-on's entry that names no key is
 * served through the app's `customer` key; one on the add-on's own link key
 * is no part of the app's set.
 */
export function plannedPublicEndpointsFor(
  app: Manifest,
  names: Readonly<Record<string, string>>,
  view: SnapshotView | null,
  opts: Parameters<typeof planPublicEndpoints>[3] = {},
  addOns: readonly AddOnEntries[] = [],
): PlannedPublicEndpoint[] {
  const out = planPublicEndpoints(app, names, view, opts);
  const taken = new Set(out.map((entry) => entry.ref));
  for (const addOn of addOns) {
    const linkKey = linkKeyOf(addOn.manifest);
    for (const entry of planPublicEndpoints(addOn.manifest, addOn.names, view, opts.tablesMadeLater === true ? { tablesMadeLater: true } : {})) {
      // Its tables carry its prefix, so no ref of its can be the app's; one that is, is the app's alone.
      if (entry.key === linkKey || taken.has(entry.ref)) continue;
      taken.add(entry.ref);
      out.push(entry);
    }
  }
  // The app's reads of an add-on's tables (LA54), after its own entries, whose refs they read through.
  if (app.kind === 'app') for (const read of app.publicReads ?? []) out.push(plannedRead(app, read, names, view, out, addOns, taken));
  return out;
}

/**
 * One of the app's reads of an add-on's table (`publicReads`), planned as a
 * child of the app's entry that reads the session's own row: the add-on's
 * rows whose `via` names the row that row's `link` names, read again at each
 * request through the parent's whole scope (`public-api/visible-with.ts`,
 * with the two links as the pair of columns). Pending while the add-on is not
 * here for the app; with an issue while it does not let the table be read so,
 * or the two links name no same row. Either way it goes on no key.
 */
function plannedRead(
  app: Manifest,
  read: PublicReadEntry,
  names: Readonly<Record<string, string>>,
  view: SnapshotView | null,
  planned: readonly PlannedPublicEndpoint[],
  addOns: readonly AddOnEntries[],
  taken: Set<string>,
): PlannedPublicEndpoint {
  const live = addOns.find((addOn) => addOn.manifest.key === read.addOn);
  const real = live?.names[read.table] ?? `${read.addOn}_${read.table}`;
  const base = `${refBaseOf(real)}_read`;
  let ref = base;
  for (let n = 2; taken.has(ref); n += 1) ref = `${base}_${String(n)}`;
  taken.add(ref);
  const out: PlannedPublicEndpoint = {
    ref,
    owner: app.key,
    table: read.table,
    methods: ['GET'],
    select: [...read.select],
    writable: [],
    claim: null,
    kind: 'records',
    confirms: false,
    key: CUSTOMER_KEY_PURPOSE,
    pending: live === undefined,
    issues: [],
    definition: null,
    addOn: read.addOn,
  };
  if (live === undefined) return out;
  const addOnTable = live.manifest.requiredSchema?.tables.find((table) => table.ref === read.table) as
    | { columns: readonly { ref: string; type?: string; references?: string }[]; publicRead?: PublicRead }
    | undefined;
  const issues: string[] = [];
  if (addOnTable === undefined) issues.push(`"${read.addOn}" has no table "${read.table}"`);
  else {
    const fit = publicReadFits(read, addOnTable.publicRead);
    if (fit !== null) issues.push(fit);
    // The app's link and the add-on's must name rows of one table of the add-on: the payee the affiliate row names.
    const appLink = app.requiredSchema?.tables.find((table) => table.ref === read.through.table)?.columns.find((column) => column.ref === read.through.link)?.rules?.addOnLink;
    const addOnLink = addOnTable.columns.find((column) => column.ref === read.through.via);
    if (appLink?.addOn !== read.addOn || addOnLink?.type !== 'fk' || addOnLink.references !== appLink.table) {
      issues.push(`"${read.through.table}.${read.through.link}" and "${read.table}.${read.through.via}" do not link rows of the same table of "${read.addOn}"`);
    }
  }
  const parentAt = publicReadParentIndex(servedPublicEntries(app) as never, read.through);
  const parent = parentAt === -1 ? undefined : planned[parentAt];
  if (parent === undefined) issues.push(`no one entry reads "${read.through.table}" on the app's key`);
  if (issues.length > 0 || view === null || parent === undefined) return { ...out, issues };
  const table = tableOfReal(view.model, real);
  if (table === undefined) return { ...out, issues: [`"${real}" is not a table of this connection`] };
  const parentEntry = servedPublicEntries(app)[parentAt]!;
  // As a child of the parent entry: read only, at the parent's level, of the columns it names.
  const entry = {
    table: read.table,
    methods: ['GET'],
    select: [...read.select],
    visibleWith: { table: read.through.table, via: read.through.via },
    ...(parentEntry.level === undefined ? {} : { level: parentEntry.level }),
  } as unknown as PublicAccessEntry;
  const definition = definitionOf(app, entry, ref, table.id, table.primaryKey, (short) => short, undefined, { ref: parent.ref, localColumn: read.through.via, foreignColumn: read.through.link });
  return { ...out, definition };
}

/** What the endpoint a version calls `ref` is called here until its names are changed (`movesFor`); undefined for one whose name another has now. */
export function nameBefore(moves: ReadonlyMap<string, string>, ref: string): string | undefined {
  for (const [from, to] of moves) if (to === ref) return from;
  return moves.has(ref) ? undefined : ref;
}

/**
 * Of the endpoints a version plans, each one stored here as its owner's whose
 * new definition would let a key that already uses it see or do more: an
 * update asks the operator before it saves any of them (`publicWider`). An
 * endpoint not made yet is no widening: a new entry is asked about as public
 * access is.
 */
export async function publicWideningsOf(
  service: Pick<EndpointService, 'managedWidening' | 'movesFor'>,
  meta: MetaDb,
  connectionId: string,
  planned: readonly PlannedPublicEndpoint[],
): Promise<PublicWidening[]> {
  // Each against the entry it was, whatever that is called now.
  const moves = await service.movesFor({ connectionId, planned });
  const owners = new Map((await publicEndpointsRepo(meta).listByConnection(connectionId)).map((endpoint) => [endpoint.ref, endpoint.managedBy]));
  const out: PublicWidening[] = [];
  for (const entry of planned) {
    const was = nameBefore(moves, entry.ref);
    if (entry.pending || entry.definition === null || was === undefined || owners.get(was) !== entry.owner || out.some((other) => other.ref === entry.ref)) continue;
    const found = await service.managedWidening({ connectionId, ref: entry.ref, definition: entry.definition, moves });
    if (found !== null) out.push({ ...found, owner: entry.owner, table: entry.table });
  }
  return out;
}

/**
 * WHAT VISITORS DO NOW AND CANNOT ANY MORE after an update that is run without
 * the yes for its public access: the entries an install's keys hold that the
 * version has no more, where another it adds takes over and waits for that yes
 * (a booking form with a new field, say); and the ones that stay, but are
 * opened through such a one. What the version simply takes out closes with the
 * yes too, so it is not said here. Each with the methods that end.
 */
export async function closesWithoutYes(input: {
  service: Pick<EndpointService, 'heldByKey' | 'movesFor'>;
  meta: MetaDb;
  connectionId: string;
  planned: readonly PlannedPublicEndpoint[];
  /** The live keys visitors use, with what each is for. */
  keys: readonly { id: string; purpose: string }[];
}): Promise<PlannedPublicEndpoint[]> {
  const { service, connectionId } = input;
  if (input.keys.length === 0) return [];
  const moves = await service.movesFor({ connectionId, planned: input.planned });
  const rows = (await publicEndpointsRepo(input.meta).listByConnection(connectionId)).flatMap((row) => {
    const parsed = parseDefinition(row.definition);
    return parsed.ok ? [{ ref: row.ref, owner: row.managedBy, definition: parsed.definition }] : [];
  });
  const out = new Map<string, PlannedPublicEndpoint>();
  for (const purpose of new Set(input.keys.map((key) => key.purpose))) {
    // By the names of this version, as the update calls them first.
    const held = new Map([...(await heldBy(service, connectionId, input.keys.filter((key) => key.purpose === purpose).map((key) => key.id)))].map(([ref, methods]) => [moves.get(ref) ?? ref, methods]));
    const declared = input.planned.filter((entry) => entry.key === purpose && !entry.pending);
    const waiting = waitingOf(declared, held);
    const add = (ref: string, was: (typeof rows)[number], methods: PublicMethod[], table: string) => {
      const { definition } = was;
      out.set(`${purpose} ${ref}`, {
        ref: was.ref,
        owner: was.owner!,
        table,
        methods,
        select: [...definition.select],
        writable: [...(definition.writable ?? [])],
        claim: definition.identity === undefined ? null : [...definition.identity.match],
        kind: definition.kind === 'availability' ? 'availability' : 'records',
        confirms: definition.confirm !== undefined,
        key: purpose,
        pending: false,
        issues: [],
        definition,
      });
    };
    const closed = new Set<string>();
    for (const was of rows) {
      const ref = moves.get(was.ref) ?? was.ref;
      const methods = held.get(ref);
      if (methods === undefined || was.owner === null || declared.some((entry) => entry.ref === ref)) continue;
      const instead = waiting.filter((entry) => entry.owner === was.owner && entry.definition.source === was.definition.source && entry.definition.kind === was.definition.kind);
      const ends = methods.filter((method) => instead.some((entry) => entry.methods.includes(method as PublicMethod))) as PublicMethod[];
      if (ends.length > 0) add(ref, was, ends, instead[0]!.table);
    }
    // One that stays is of no use while what it is opened through waits: a person's own list whose sign-in is a new one.
    for (let again = true; again; ) {
      again = false;
      for (const entry of declared) {
        const was = rows.find((row) => (moves.get(row.ref) ?? row.ref) === entry.ref);
        if (was === undefined || was.owner === null || closed.has(entry.ref) || !held.has(entry.ref) || entry.definition === null) continue;
        if (!leansOn(entry.definition).some((ref) => ref !== entry.ref && (closed.has(ref) || waiting.some((other) => other.ref === ref)))) continue;
        // It was open until now: one whose sign-in no key held did not work before either.
        if (!leansOn(was.definition).every((ref) => ref === was.ref || held.has(moves.get(ref) ?? ref))) continue;
        closed.add(entry.ref);
        add(entry.ref, was, entry.methods.filter((method) => held.get(entry.ref)!.includes(method)), entry.table);
        again = true;
      }
    }
  }
  return [...out.values()];
}

/** Whether a tick of an app's public entries waits for a click in a mail (`consent.confirm`). */
export function confirmsTicks(manifest: Manifest): boolean {
  return manifest.kind === 'app' && (manifest.publicAccess ?? []).some((entry) => entry.consent?.confirm !== undefined);
}

/** Whether an app signs its people in by an emailed link. */
export function signsInByLink(manifest: Manifest): boolean {
  return manifest.kind === 'app' && (manifest.publicAccess ?? []).some((entry) => entry.claim !== undefined && 'verify' in entry.claim && entry.claim.verify === 'email-link');
}

/** Whether an app declares a column of money on any of its tables. */
export function keepsMoney(manifest: Manifest): boolean {
  return manifest.kind === 'app' && (manifest.requiredSchema?.tables ?? []).some((table) => table.columns.some((column) => column.type === 'money'));
}

/**
 * Whether a sign-in link of the app's install on `connectionId` would have an
 * address to point at. Its own install's address when it is there; one not
 * made yet is the bare install when the key is installed nowhere, else a
 * later install, which no host is mapped to yet: the server's public address.
 */
async function guestSideReachable(meta: MetaDb, appKey: string, connectionId: string): Promise<boolean> {
  const slug = await installSlugOn(meta, appKey, connectionId);
  if (slug !== null) return (await guestBase({ meta }, appKey, slug)) !== null;
  // key-wide: whether the key is installed anywhere decides whether this one takes the bare addresses.
  const elsewhere = await meta.db.selectFrom('adminium_manifests').select('version').where('manifestKey', '=', appKey).where('kind', '=', 'app').executeTakeFirst();
  return elsewhere === undefined ? (await guestBase({ meta }, appKey)) !== null : await hasPublicOrigin(meta);
}

/** What would stop an app's key working on this instance, said before install. */
export async function publicAccessWarnings(
  meta: MetaDb,
  connectionId: string,
  configuredOrigins: readonly string[],
  /** The app confirms guests' bookings by email. */
  sendsEmail = false,
  /** The app (by key) signs its people in by an emailed link: the link needs mail and an address to point at. */
  signIn?: { appKey: string; byLink: boolean },
  /** The app keeps money: its amounts are shown in the connection's currency. */
  keepsMoney = false,
  /**
   * Whether anything of the app is served by the public API. An app whose
   * only entries open tables to forms (the key `forms`) has none: the forms
   * door answers strangers whether or not the public API is on, so neither
   * its switch nor its origins are said.
   */
  servesPublicApi = true,
  /**
   * A tick of the app's waits for a click in a mail (`consent.confirm`): the
   * mail needs a mail server, and the mail door's page its link opens must
   * open (an https public address the outside reaches, network features on).
   */
  confirmsTicks = false,
  /** The facts the mail door's rule reads; absent (a composition that says none), network features on and not the desktop app. */
  reach: MailDoorReachFacts = { networkFeatures: true, desktop: false, trustProxy: false },
): Promise<PublicAccessPlan['warnings']> {
  const out: PublicAccessPlan['warnings'] = [];
  // Nobody is signed up until the mail can go and its link can open: a tick held with no mail to confirm it is never a yes.
  const confirmBlocked = confirmsTicks ? await confirmMailReason(meta, null, reach) : null;
  if (confirmBlocked !== null) {
    out.push({ code: 'NO_EMAIL_CONFIRM', reason: confirmBlocked, message: `A sign-up on this app is confirmed by email, and this server cannot send that email yet (${CONFIRM_MAIL_WHY[confirmBlocked]}), so nobody is signed up until it can.` });
  }
  const byLink = signIn?.byLink === true;
  // Its own code when it is the sign-in link that cannot go: the studio words the two apart.
  if ((sendsEmail || byLink) && !(await isEmailConfigured(meta, null))) {
    out.push(
      byLink
        ? { code: 'NO_EMAIL_SIGN_IN', message: 'Email is not set up, so nobody can be sent a sign-in link.' }
        : { code: 'NO_EMAIL', message: 'Email is not set up, so guests will not be sent a confirmation.' },
    );
  }
  // A sign-in link names the app's own public address — never the address a request came in on.
  if (byLink && signIn !== undefined && !(await guestSideReachable(meta, signIn.appKey, connectionId))) {
    out.push({
      code: 'NO_PUBLIC_ADDRESS',
      message: 'This app has no public address, so no sign-in link can be sent. Map a domain to its customer side, or set the server’s public address.',
    });
  }
  if (servesPublicApi && !(await settingsRepo(meta).get('publicApi.enabled'))) {
    out.push({ code: 'PUBLIC_API_OFF', message: 'The public API is switched off, so these endpoints will not answer until it is on.' });
  }
  if (servesPublicApi && !configuredOrigins.includes(SELF_ORIGIN_SENTINEL)) {
    out.push({
      code: 'ORIGIN_SELF_MISSING',
      message: 'The allowed origins do not include "self", so the app’s own pages on this server cannot call them.',
    });
  }
  const tenant = await connectionTenantConfig(meta, connectionId);
  if (tenant?.timezone == null) {
    out.push({ code: 'NO_TIME_ZONE', message: 'This database has no time zone set, which the public API needs for dates and times.' });
  }
  /*
   * Nothing else ever asks. With no currency the dashboard's widgets fall back
   * to US dollars and an email prints a bare number, so a practice that bills
   * in pounds read "Taken $146.00" on its own Overview. Said here, before the
   * install, beside the time zone it is set next to.
   */
  if (keepsMoney && (tenant?.currency ?? null) === null) {
    out.push({
      code: 'NO_CURRENCY',
      message:
        'This database has no currency set, so the app’s money shows in US dollars on the dashboard and with no currency in its emails. Set one under Admin › Connections › Regional settings.',
    });
  }
  return out;
}

/**
 * Give a key add-on entries on top of what it keeps, one entry at a time in
 * effect: an entry the key cannot take is left out on its own, and never
 * takes another entry — the same add-on's or another's — with it.
 *
 * Asked whole first. Refused, the entries the refusal names are left out,
 * each with its own reasons, and the rest asked again; a refusal that names
 * none of them (or none any more) is settled by asking each entry alone. An
 * entry left out keeps what the key held of it before. `base` is what the
 * key holds whatever happens to them, and names none of `adding`.
 */
export async function grantEachEntry(input: {
  service: Pick<EndpointService, 'setManagedAccess'>;
  connectionId: string;
  keyId: string;
  base: readonly { ref: string; methods: readonly PublicMethod[] }[];
  adding: readonly { ref: string; methods: readonly PublicMethod[]; held: readonly PublicMethod[] }[];
  /** Told of each write the moment it is made, with what the key gained and lost by it. */
  onWritten?: ((change: { gained: string[]; lost: string[] }) => Promise<void>) | undefined;
}): Promise<{ gained: string[]; lost: string[]; refused: { ref: string; reason: string }[] }> {
  const given = new Set<string>();
  const gained = new Set<string>();
  const lost = new Set<string>();
  const refused: { ref: string; reason: string }[] = [];
  const set = async (trying: ReadonlySet<string>) => {
    const access = [
      ...input.base,
      ...input.adding.flatMap((entry) =>
        given.has(entry.ref) || trying.has(entry.ref) ? [{ ref: entry.ref, methods: entry.methods }] : entry.held.length > 0 ? [{ ref: entry.ref, methods: entry.held }] : [],
      ),
    ];
    const result = await input.service.setManagedAccess({ connectionId: input.connectionId, keyId: input.keyId, access });
    for (const ref of result.gained) gained.add(ref);
    for (const ref of result.lost) lost.add(ref);
    for (const ref of trying) given.add(ref);
    if (result.gained.length > 0 || result.lost.length > 0) await input.onWritten?.(result);
  };
  const said = (issues: readonly { message: string }[]) => [...new Set(issues.map((issue) => issue.message))].join('; ');
  const trying = new Set(input.adding.map((entry) => entry.ref));
  let named = true;
  while (trying.size > 0 && named) {
    try {
      await set(trying);
      trying.clear();
    } catch (error) {
      if (!(error instanceof KeyCreateRefused)) throw error;
      const its = [...trying].filter((ref) => error.issues.some((issue) => issue.ref === ref));
      named = its.length > 0;
      for (const ref of its) {
        refused.push({ ref, reason: said(error.issues.filter((issue) => issue.ref === ref)) });
        trying.delete(ref);
      }
    }
  }
  // Refused for something no entry is named in: each alone, so only the ones that cannot go stay out.
  for (const ref of [...trying]) {
    try {
      await set(new Set([ref]));
    } catch (error) {
      if (!(error instanceof KeyCreateRefused)) throw error;
      refused.push({ ref, reason: said(error.issues) });
    }
  }
  return { gained: [...gained], lost: [...lost], refused };
}

/**
 * Save the app's endpoints and make its browser keys — after its tables
 * exist and are introspected. Endpoints first: a key is made from them.
 * An endpoint the app already made is saved again (an update may change it).
 *
 * One key per purpose: `customer` for the public side, and one for each of
 * the manifest's `publicKeys` (a kiosk), made only when the app has none of
 * that purpose live. A second key is bound to a signed-in staff member
 * holding the role it names, and switched by its settings column — so its
 * token, served only to that staff member's screen, opens nothing alone.
 */
export async function installPublicAccess(input: {
  service: EndpointService;
  meta: MetaDb;
  crypto: DsnCrypto;
  manifest: Manifest;
  /** The install the endpoints and keys belong to. */
  install: InstallAddress;
  connectionId: string;
  names: Readonly<Record<string, string>>;
  view: SnapshotView;
  appName: string;
  actorId: string | null;
  /** The purposes the app already has a live key for. */
  livePurposes: ReadonlySet<string>;
  /** Purposes whose key the operator revoked: an update does not make them again. */
  withheld?: ReadonlySet<string> | undefined;
  /**
   * An update: the app's live keys of each purpose, by purpose. What the
   * version no longer declares was taken back before this runs
   * ({@link takeBackPublicAccess}); here each gains what the version adds,
   * when `grant` says the operator allowed it.
   */
  liveKeys?: ReadonlyMap<string, readonly string[]> | undefined;
  /**
   * Whether the operator allowed what this version adds (install: always).
   * Otherwise a new key is not made and a live one gains nothing, and each
   * entry left out is said in `skipped`, with `refusal` as its reason.
   */
  grant?: boolean | undefined;
  refusal?: string | undefined;
  /**
   * The manifest is the operator's own, in their project folder, and is being
   * edited there: with `grant`, an endpoint its key already holds may show
   * more or be reached another way. Never set for a published app's update.
   */
  ownFolder?: boolean | undefined;
  /**
   * The endpoints the operator allowed this update to widen for the keys
   * that already use them (`publicWider`), by ref: each is saved as the
   * version defines it. Any other endpoint a key uses that the version would
   * widen is left as it was, and said in `skipped`.
   */
  wider?: ReadonlyMap<string, readonly string[]> | undefined;
  /**
   * Told of each change the moment it is written — an endpoint saved, a key
   * made, a live key's grants changed — so it is audited and the resolver
   * forgets the key even when a later step of this call throws.
   */
  onCommitted?: ((change: PublicAccessCommit) => Promise<void>) | undefined;
  /** For an app: the add-ons that are here for it, whose entries its key may hold too. */
  addOns?: readonly AddOnEntries[] | undefined;
  /**
   * The phone app's key, for an app with a phone side: whether one is live
   * (it is then among `liveKeys`' `customer` keys and settled with them),
   * whether the operator took one back, and the live customer key whose
   * access a new one is made with.
   */
  phone?: { live: boolean; withheld: boolean; customerKeyId: string | null } | undefined;
}): Promise<{
  endpoints: string[];
  keyId: string | null;
  keys: Record<string, string>;
  skipped: { ref: string; reason: string }[];
  /** What the live keys gained, by purpose (an update the operator allowed). Absent when none did. */
  granted?: Record<string, string[]>;
  /**
   * Key by key, for the audit and the key loop: what each live key gained and
   * lost, and whether it now holds everything allowed (`settled`).
   */
  changedKeys: { keyId: string; purpose: string; gained: string[]; lost: string[]; settled: boolean }[];
}> {
  const every = plannedPublicEndpointsFor(input.manifest, input.names, input.view, {}, input.addOns ?? []).filter((entry) => !entry.pending);
  const unsound = (entry: PlannedPublicEndpoint) => entry.issues.length > 0 || entry.definition === null;
  // A read of an add-on's table that cannot be made waits on the add-on: left out and said, as a guest's entry is.
  const refused = every.filter((entry) => entry.owner === input.manifest.key && entry.addOn === undefined && unsound(entry));
  if (refused.length > 0) {
    throw new Error(`The public access this ${input.manifest.kind === 'app' ? 'app' : 'add-on'} asks for cannot be made: ${refused.flatMap((entry) => entry.issues).join('; ')}`);
  }
  // Each endpoint here is called as this version calls it, before any is saved over another.
  await input.service.moveEndpoints({ connectionId: input.connectionId, moves: await input.service.movesFor({ connectionId: input.connectionId, planned: every }) });
  const saved: string[] = [];
  const skipped: { ref: string; reason: string }[] = [];
  // An add-on's entry that cannot be made never stops its app: it is left out, and said.
  for (const entry of every.filter(unsound)) skipped.push({ ref: entry.ref, reason: entry.issues.join('; ') });
  /*
   * A guest entry — an add-on's, served through this app's key — and every
   * entry of an add-on's own install are held to more than the app's own: an
   * endpoint already stored under that name which is not its owner's (the
   * app's, another add-on's, one the owner made by hand) is never written
   * over, and one that cannot be saved is left out rather than stopping
   * whoever is being installed.
   */
  const guest = (entry: PlannedPublicEndpoint) => input.manifest.kind !== 'app' || entry.owner !== input.manifest.key || entry.addOn !== undefined;
  // By name whatever its case, as the check compares them.
  const storedOwner = new Map((await publicEndpointsRepo(input.meta).listByConnection(input.connectionId)).map((endpoint) => [endpoint.ref.toLowerCase(), endpoint.managedBy]));
  const planned: PlannedPublicEndpoint[] = [];
  const takenHere: string[] = [];
  for (const entry of every.filter((candidate) => !unsound(candidate))) {
    const name = entry.ref.toLowerCase();
    if (storedOwner.has(name) && storedOwner.get(name) !== entry.owner) {
      if (guest(entry)) {
        skipped.push({ ref: entry.ref, reason: `an endpoint "${entry.ref}" is here already and is not this add-on's: it is left as it is` });
        continue;
      }
      // The app's own entry is held to the same: another's endpoint is never written over (the check refused it already).
      takenHere.push(entry.ref);
    }
    planned.push(entry);
  }
  if (takenHere.length > 0) {
    throw new Error(`The public access this app asks for has the name of an endpoint here that is not the app's (${takenHere.map((ref) => `"${ref}"`).join(', ')}). It is never written over: rename or remove that endpoint first.`);
  }
  for (const entry of planned) {
    // The operator allowed this one to show more to the keys that use it (an update's `publicWider`).
    const allowedWider = input.wider?.has(entry.ref) === true;
    try {
      const result = await input.service.saveEndpoint({
        connectionId: input.connectionId,
        ref: entry.ref,
        definition: entry.definition!,
        origin: 'custom',
        actorId: input.actorId,
        managedBy: entry.owner,
        ...(entry.owner === input.manifest.key ? { installId: input.install.id } : {}),
        // The operator's own folder, being edited: the endpoint changes with the manifest.
        ...((input.ownFolder === true && input.grant !== false) || allowedWider ? { operatorAllowed: true } : {}),
      });
      saved.push(entry.ref);
      // Allowed to widen: said in the audit whatever it gained (a sign-in dropped gains no column), with why it was asked.
      const gains = allowedWider ? result.widened.flatMap((key) => key.gains).filter((gain) => gain.ref === entry.ref) : [];
      await input.onCommitted?.({
        kind: 'endpoint',
        ref: entry.ref,
        ...(allowedWider
          ? {
              widened: {
                columns: [...new Set(gains.flatMap((g) => g.columns))],
                methods: [...new Set(gains.flatMap((g) => g.methods))],
                ...(gains.some((g) => g.writes !== undefined) ? { writes: [...new Set(gains.flatMap((g) => g.writes ?? []))] } : {}),
                rows: gains.some((g) => g.rows),
                ...(gains.some((g) => g.changes !== undefined) ? { changes: eachOnce(gains.flatMap((g) => g.changes ?? [])) } : {}),
                reasons: [...(input.wider?.get(entry.ref) ?? [])],
              },
            }
          : {}),
      });
    } catch (error) {
      // An update may not widen the key the operator allowed at install unless
      // they allowed it on the check (`wider`): the endpoint stays as it was, and the reply says why.
      if (!(error instanceof EndpointSaveRefused)) throw error;
      if (!guest(entry) && !input.livePurposes.has(entry.key)) throw refusedInPlainWords(error.issues);
      skipped.push({ ref: entry.ref, reason: error.issues.map((issue) => issue.message).join('; ') });
    }
  }
  const keys: Record<string, string> = {};
  const manifest = input.manifest;
  const grant = input.grant !== false;
  const refusal = input.refusal ?? 'not allowed with this update';
  // An add-on has no key but its link's: what it serves through an app's key is given by that app's own settling.
  const ownLink = linkKeyOf(manifest);
  const mine = (entry: PlannedPublicEndpoint) => entry.owner === manifest.key;
  // A key is made for what the manifest itself declares: an app's key is never made for an add-on's entries alone.
  const purposes = [...new Set(planned.filter(mine).map((entry) => entry.key))].filter(
    (purpose) => !unservedKeysOf(manifest).includes(purpose) && (manifest.kind === 'app' || (purpose === ownLink && opensByToken(manifest, purpose))),
  );
  /*
   * The app's live keys, given what this version adds once the operator
   * allowed it — the safe list and the link rules checked again, as at
   * install. What it no longer declares was taken back already, before
   * anything here could fail; a key refused its new access keeps what it
   * holds, and the reply says why it gained nothing.
   */
  const changedKeys: { keyId: string; purpose: string; gained: string[]; lost: string[]; settled: boolean }[] = [];
  const refusedSave = new Set(skipped.map((entry) => entry.ref));
  const leftOut = (ref: string, reason: string) => {
    if (!skipped.some((s) => s.ref === ref)) skipped.push({ ref, reason });
  };
  const liveKeys = [...(input.liveKeys ?? new Map<string, readonly string[]>())].flatMap(([purpose, ids]) => ids.map((keyId) => [purpose, keyId] as const));
  for (const [purpose, keyId] of liveKeys) {
    const declared = planned.filter((entry) => entry.key === purpose);
    const held = await input.service.heldByKey(input.connectionId, keyId);
    const heldOf = (entry: PlannedPublicEndpoint) => entry.methods.filter((m) => (held.get(entry.ref) ?? []).includes(m));
    const short = (entry: PlannedPublicEndpoint) => heldOf(entry).length < entry.methods.length;
    if (!grant) {
      for (const entry of declared) if (short(entry) && !refusedSave.has(entry.ref)) leftOut(entry.ref, refusal);
      continue;
    }
    // What it declares, as allowed; an entry whose new definition was refused above stays as it was.
    const asAllowed = (entry: PlannedPublicEndpoint) => ({ ref: entry.ref, methods: refusedSave.has(entry.ref) ? heldOf(entry) : entry.methods });
    const own = declared.filter(mine).map(asAllowed);
    const guests = declared.filter((entry) => !mine(entry));
    // First the app's own, with its add-ons' entries exactly as the key holds them now: an add-on's entry can stop nothing of the app's.
    const keptGuests = guests.map((entry) => ({ ref: entry.ref, methods: heldOf(entry) })).filter((entry) => entry.methods.length > 0);
    let result: { gained: string[]; lost: string[] };
    try {
      result = await input.service.setManagedAccess({ connectionId: input.connectionId, keyId, access: [...own, ...keptGuests] });
    } catch (error) {
      if (!(error instanceof KeyCreateRefused)) throw error;
      const reason = error.issues.map((issue) => issue.message).join('; ');
      for (const entry of declared) if (short(entry)) leftOut(entry.ref, reason);
      continue;
    }
    // Then what its add-ons add, entry by entry: one refused is left out and said, and the app's own and every other entry stand.
    const adding = guests.filter(short);
    if (adding.length > 0) {
      const more = await grantEachEntry({
        service: input.service,
        connectionId: input.connectionId,
        keyId,
        base: [...own, ...guests.filter((entry) => !short(entry)).map(asAllowed)],
        adding: adding.map((entry) => ({ ...asAllowed(entry), held: heldOf(entry) })),
      });
      for (const { ref, reason } of more.refused) leftOut(ref, reason);
      result = { gained: [...new Set([...result.gained, ...more.gained])], lost: result.lost };
    }
    // Settled: it holds exactly what the version declares, as allowed.
    const change = { keyId, purpose, gained: result.gained, lost: result.lost, settled: true };
    changedKeys.push(change);
    await input.onCommitted?.({ kind: 'grant', ...change });
  }
  for (const purpose of purposes) {
    if (input.livePurposes.has(purpose)) continue;
    // An update never makes again a key the operator took back.
    if (input.withheld?.has(purpose) === true) continue;
    // Nor one the operator did not allow.
    if (!grant) {
      for (const entry of planned.filter((candidate) => candidate.key === purpose)) skipped.push({ ref: entry.ref, reason: refusal });
      continue;
    }
    const binding = staffBindingOf(manifest, purpose, input, input.install.slug);
    // A second key the manifest does not declare (the check refuses that) is never made unbound —
    // except a shared link's own key, which no staff signs in: its token is its lock.
    if (purpose !== CUSTOMER_KEY_PURPOSE && binding === null && !opensByToken(manifest, purpose)) continue;
    const generated = generatePublishableKey('browser');
    let made: Awaited<ReturnType<EndpointService['createKey']>>;
    try {
      made = await input.service.createKey({
        connectionId: input.connectionId,
        name: purpose === CUSTOMER_KEY_PURPOSE ? `${input.appName} · guests` : `${input.appName} · ${purpose}`,
        access: planned.filter((entry) => entry.key === purpose && mine(entry)).map((entry) => ({ ref: entry.ref, methods: entry.methods })),
        secret: { prefix: generated.prefix, tokenHash: generated.tokenHash, tokenEncrypted: sealPublishableKey(input.crypto, generated.token) },
        appKey: manifest.key,
        origins: [],
        kind: 'browser',
        actorId: input.actorId,
        managedBy: manifest.key,
        installId: input.install.id,
        // A key the app itself names `chat`, under a floor where that is an ordinary name.
        ...(purpose === CHAT_KEY && !chatKeyReserved(manifest) ? { chatOrdinary: true } : {}),
        ...(purpose === SITE_KEY && !siteKeyReserved(manifest) ? { siteOrdinary: true } : {}),
        purpose,
        ...(binding === null ? {} : binding),
      });
    } catch (error) {
      // Refused beside the connection's other keys (one writes the link a child here is read by, say): the install stops, in words.
      throw error instanceof KeyCreateRefused ? refusedInPlainWords(error.issues) : error;
    }
    keys[purpose] = made.key.id;
    // The key's own budget at the app's peak, when the manifest says one.
    const peak = manifest.kind === 'app' ? manifest.publicKeys?.[purpose]?.peak : undefined;
    if (peak !== undefined) await publicKeysRepo(input.meta).setPeak(made.key.id, peak);
    await input.onCommitted?.({ kind: 'key', purpose, keyId: made.key.id, access: [...saved] });
    // What the app's add-ons serve through this key, entry by entry: one refused is left out and said, and the key stands with the rest.
    const guests = planned.filter((entry) => entry.key === purpose && !mine(entry));
    if (guests.length > 0) {
      const more = await grantEachEntry({
        service: input.service,
        connectionId: input.connectionId,
        keyId: made.key.id,
        base: planned.filter((entry) => entry.key === purpose && mine(entry)).map((entry) => ({ ref: entry.ref, methods: entry.methods })),
        adding: guests.map((entry) => ({ ref: entry.ref, methods: entry.methods, held: [] })),
        onWritten: async ({ gained, lost }) => {
          if (gained.length > 0) await input.onCommitted?.({ kind: 'grant', keyId: made.key.id, purpose, gained, lost });
        },
      });
      for (const { ref, reason } of more.refused) leftOut(ref, reason);
    }
  }
  /*
   * The phone app's key: a key of its own kind with the customer key's
   * access, made once, when the app has a phone side and a customer key.
   * It is never made alone (no customer key, no phone key), never again
   * after the operator took it back, and only when the operator allowed
   * what the version adds.
   */
  const phoneFrom = keys[CUSTOMER_KEY_PURPOSE] ?? input.phone?.customerKeyId ?? null;
  if (hasPhoneSide(manifest) && input.phone !== undefined && !input.phone.live && !input.phone.withheld && grant && phoneFrom !== null) {
    const held = await input.service.heldByKey(input.connectionId, phoneFrom);
    const access = [...held].filter(([, methods]) => methods.length > 0).map(([ref, methods]) => ({ ref, methods: [...methods] as PublicMethod[] }));
    if (access.length > 0) {
      const generated = generatePublishableKey('app');
      try {
        const made = await input.service.createKey({
          connectionId: input.connectionId,
          name: `${input.appName} · phone app`,
          access,
          secret: { prefix: generated.prefix, tokenHash: generated.tokenHash, tokenEncrypted: sealPublishableKey(input.crypto, generated.token) },
          appKey: manifest.key,
          origins: [],
          kind: 'app',
          actorId: input.actorId,
          managedBy: manifest.key,
          installId: input.install.id,
          purpose: CUSTOMER_KEY_PURPOSE,
        });
        const peak = manifest.kind === 'app' ? manifest.publicKeys?.[CUSTOMER_KEY_PURPOSE]?.peak : undefined;
        if (peak !== undefined) await publicKeysRepo(input.meta).setPeak(made.key.id, peak);
        await input.onCommitted?.({ kind: 'key', purpose: CUSTOMER_KEY_PURPOSE, keyId: made.key.id, access: access.map((entry) => entry.ref) });
      } catch (error) {
        // The customer key stands; the phone app has no key, and the reply says why.
        if (!(error instanceof KeyCreateRefused)) throw error;
        skipped.push({ ref: 'phone app key', reason: error.issues.map((issue) => issue.message).join('; ') });
      }
    }
  }
  const granted: Record<string, string[]> = {};
  for (const { purpose, gained } of changedKeys) {
    if (gained.length > 0) granted[purpose] = [...new Set([...(granted[purpose] ?? []), ...gained])].sort();
  }
  return {
    endpoints: saved,
    keyId: keys[CUSTOMER_KEY_PURPOSE] ?? null,
    keys,
    skipped,
    ...(Object.keys(granted).length === 0 ? {} : { granted }),
    changedKeys,
  };
}

/** One change to the app's public access, told as it is written. */
export type PublicAccessCommit =
  /** `widened`: the operator allowed it to show the keys that use it more, and this is what they gained. */
  | { kind: 'endpoint'; ref: string; widened?: { columns: string[]; methods: string[]; writes?: string[]; rows: boolean; changes?: WideningChange[]; reasons: string[] } }
  | { kind: 'key'; purpose: string; keyId: string; access: string[] }
  | { kind: 'grant'; keyId: string; purpose: string; gained: string[]; lost: string[] }
  | { kind: 'withdraw'; keyId: string; purpose: string; lost: string[] }
  | { kind: 'revoke'; keyId: string; purpose: string }
  | { kind: 'rebind'; keyId: string; purpose: string; requiresStaff: KeyStaffBinding | null; enabledBy: KeyEnabledBy | null };

/** An entry of an earlier version that is closed, and why. */
export type ClosedEntry = PlannedPublicEndpoint & { why: ClosedWhy };

/** The entries of the install's keys, by ref, with their methods. */
async function heldBy(service: Pick<EndpointService, 'heldByKey'>, connectionId: string, keyIds: readonly string[]): Promise<Map<string, string[]>> {
  const held = new Map<string, string[]>();
  for (const id of keyIds) for (const [ref, methods] of await service.heldByKey(connectionId, id)) held.set(ref, [...new Set([...(held.get(ref) ?? []), ...methods])]);
  return held;
}

/** The entries of a version that could be made and that no key holds yet. */
const waitingOf = (planned: readonly PlannedPublicEndpoint[], held: ReadonlyMap<string, unknown>) =>
  planned.flatMap((entry) => (entry.definition === null || entry.issues.length > 0 || held.has(entry.ref) ? [] : [{ ...entry, definition: entry.definition }]));

/**
 * THE ENTRIES OF AN EARLIER VERSION THAT THIS ONE HAS NO MORE, as the start
 * log and the app's page tell them:
 *
 *  - `open`: a key goes on serving it, as it was, until the yes for the one
 *    that takes its place;
 *  - `closed`: with why (`entry-marks.ts`), as long as that is so.
 */
export async function replacedEntries(input: {
  service: Pick<EndpointService, 'heldByKey'>;
  meta: MetaDb;
  connectionId: string;
  /** What the version declares, with definitions. */
  planned: readonly PlannedPublicEndpoint[];
  /** The live keys of the install it is served through. */
  keyIds: readonly string[];
  /** For the app's own name of a table. */
  names: Readonly<Record<string, string>>;
  view: SnapshotView | null;
  owner: string;
}): Promise<{ open: PlannedPublicEndpoint[]; closed: ClosedEntry[] }> {
  if (input.keyIds.length === 0) return { open: [], closed: [] };
  const held = await heldBy(input.service, input.connectionId, input.keyIds);
  const declared = new Set(input.planned.map((entry) => entry.ref));
  const owners = new Set([input.owner, ...input.planned.map((entry) => entry.owner)]);
  const waiting = new Map(waitingOf(input.planned, held).map((entry) => [wordsOf(entry), entry]));
  const list = listMark(input.planned);
  const tableOf = (source: string): string =>
    input.planned.find((entry) => entry.definition?.source === source)?.table ?? Object.keys(input.names).find((short) => input.view !== null && idOfTable({ names: input.names, view: input.view }, short) === source) ?? source;
  const open: PlannedPublicEndpoint[] = [];
  const closed: ClosedEntry[] = [];
  for (const row of await publicEndpointsRepo(input.meta).listByConnection(input.connectionId)) {
    const parsed = row.managedBy === null || !owners.has(row.managedBy) || declared.has(row.ref) ? null : parseDefinition(row.definition);
    if (parsed === null || !parsed.ok) continue;
    const { definition } = parsed;
    const offers = held.get(row.ref);
    const mark = readMark(row.origin);
    const by = mark === null ? undefined : waiting.get(mark.of);
    const entry: PlannedPublicEndpoint = {
      ref: row.ref,
      owner: row.managedBy!,
      table: tableOf(definition.source),
      methods: definition.methods.filter((method) => offers === undefined || offers.includes(method)),
      select: [...definition.select],
      writable: [...(definition.writable ?? [])],
      claim: definition.identity === undefined ? null : [...definition.identity.match],
      kind: definition.kind === 'availability' ? 'availability' : 'records',
      confirms: definition.confirm !== undefined,
      key: by?.key ?? CUSTOMER_KEY_PURPOSE,
      pending: false,
      issues: [],
      definition,
    };
    if (offers !== undefined) open.push(entry);
    else if (mark !== null && mark.fate !== 'until' && (mark.fate === 'taken-out' ? mark.of === list : by !== undefined)) closed.push({ ...entry, why: mark.fate });
  }
  return { open, closed };
}

/**
 * What becomes of the entries a key holds and this version has no more, while
 * what the version adds waits for a yes. One goes on under its old terms only
 * as long as the very entry that takes its place waits: one that came in the
 * deploy that took it out (`takesPlaceOf`), or the one it was marked with
 * then. Everything else closes, and says why.
 *
 * An entry that keeps its name but is opened through something the version
 * has no more cannot go on either: it is given another name, so that it
 * leaves the key as one that is gone does.
 */
async function settleGone(input: {
  service: EndpointService;
  meta: MetaDb;
  connectionId: string;
  purpose: string;
  planned: readonly PlannedPublicEndpoint[];
  before: readonly PlannedPublicEndpoint[];
  /** What the keys held before this version's names were given, by the names of the version before. */
  heldBefore: ReadonlyMap<string, unknown>;
  keyIds: readonly string[];
}): Promise<{ stay: Map<string, PublicMethod[]>; marks: Map<string, EntryMark> }> {
  const { service, connectionId, planned } = input;
  const declared = new Set(planned.map((entry) => entry.ref));
  const known = new Set(input.before.flatMap((entry) => (entry.definition === null ? [] : [wordsOf({ ...entry, definition: entry.definition })])));
  const setAside = new Map<string, EntryMark>();
  // One entry is set aside at a time: what was read through it leans on it by its new name then, and follows.
  for (let round = 0; ; round += 1) {
    const held = await heldBy(service, connectionId, input.keyIds);
    const rows = (await publicEndpointsRepo(input.meta).listByConnection(connectionId)).flatMap((row) => {
      const parsed = held.has(row.ref) ? parseDefinition(row.definition) : null;
      return parsed?.ok === true ? [{ ...row, definition: parsed.definition }] : [];
    });
    const waiting = waitingOf(planned, held);
    const gone = rows.filter((row) => !declared.has(row.ref));
    const marks = new Map<string, EntryMark>();
    // The one it was marked with still waits: nothing changed for it.
    for (const row of gone) {
      const mark = readMark(row.origin);
      const by = mark?.fate === 'until' ? waiting.find((entry) => wordsOf(entry) === mark.of) : undefined;
      if (by !== undefined) marks.set(row.ref, mark!);
    }
    const taken = new Set([...marks.values()].map((mark) => mark.of));
    let added = waiting.filter((entry) => !known.has(wordsOf(entry)) && !taken.has(wordsOf(entry)));
    // One that waited already and says something else now is that one still, and takes nobody else's place.
    const says = new Set([...planned.flatMap((entry) => (entry.definition === null ? [] : [wordsOf({ ...entry, definition: entry.definition })])), ...rows.map((row) => wordsOf({ owner: row.managedBy ?? '', key: input.purpose, definition: row.definition }))]);
    const waited = waitingOf(input.before, input.heldBefore).filter((entry) => !says.has(wordsOf(entry)));
    const next = takesPlaceOf(waited, added, (was, entry) => was.owner === entry.owner && was.definition.source === entry.definition.source && was.definition.kind === entry.definition.kind && was.methods.some((method) => entry.methods.includes(method)));
    for (const [was, entry] of next) {
      for (const row of gone) {
        const mark = readMark(row.origin);
        if (!marks.has(row.ref) && mark?.fate === 'until' && mark.of === wordsOf(was)) marks.set(row.ref, { fate: 'until', of: wordsOf(entry) });
      }
    }
    const later = new Set(next.values());
    added = added.filter((entry) => !later.has(entry));
    const left = gone.filter((row) => !marks.has(row.ref));
    const beside = (row: (typeof rows)[number], entry: (typeof waiting)[number]) =>
      row.managedBy === entry.owner && row.definition.source === entry.definition.source && row.definition.kind === entry.definition.kind && entry.methods.some((method) => held.get(row.ref)!.includes(method));
    const places = takesPlaceOf(left, added, beside);
    for (const row of left) {
      const by = places.get(row);
      const other = added.find((entry) => beside(row, entry));
      marks.set(row.ref, by !== undefined ? { fate: 'until', of: wordsOf(by) } : other !== undefined ? { fate: 'doubt', of: wordsOf(other) } : { fate: 'taken-out', of: listMark(planned) });
    }
    for (const [ref, mark] of setAside) if (marks.has(ref)) marks.set(ref, mark);
    // What an entry is opened through has to be there: the version's own, or one that goes on.
    for (let again = true; again; ) {
      again = false;
      for (const row of gone) {
        const mark = marks.get(row.ref)!;
        if (mark.fate !== 'until' || leansOn(row.definition).every((ref) => declared.has(ref) || marks.get(ref)?.fate === 'until')) continue;
        marks.set(row.ref, { fate: 'sign-in', of: mark.of });
        again = true;
      }
    }
    const stays = (ref: string) => declared.has(ref) || marks.get(ref)?.fate === 'until';
    const without = round >= 64 ? undefined : rows.find((row) => declared.has(row.ref) && leansOn(row.definition).some((ref) => !stays(ref)));
    const instead = without === undefined ? undefined : planned.find((entry) => entry.ref === without.ref);
    const asideFor = async (): Promise<Map<string, string>> => {
      const now = await publicEndpointsRepo(input.meta).listByConnection(connectionId);
      const free = freeName(without!.ref, new Set([...declared, ...now.map((row) => row.ref.toLowerCase())]));
      return free === undefined || now.find((row) => row.ref === without!.ref)?.id !== without!.id ? new Map() : new Map([[without!.ref, free]]);
    };
    const aside = without === undefined ? new Map<string, string>() : await asideFor();
    if (aside.size === 0) {
      const stay = new Map(gone.flatMap((row): [string, PublicMethod[]][] => (marks.get(row.ref)!.fate === 'until' ? [[row.ref, held.get(row.ref)! as PublicMethod[]]] : [])));
      return { stay, marks };
    }
    await service.moveEndpoints({ connectionId, moves: Object.assign(aside, { again: asideFor }) });
    if (instead !== undefined && instead.definition !== null) setAside.set(aside.get(without!.ref)!, { fate: 'sign-in', of: wordsOf({ ...instead, definition: instead.definition }) });
  }
}

/**
 * What an update takes back from the app's public access: run on EVERY
 * update of an app with keys of its own on the connection, before anything
 * that may fail and whatever the operator said about what the version adds —
 * with the guests' key revoked, with no public access left in the version,
 * with an entry the version cannot make.
 *
 *  - each live key keeps only what the version still declares for its
 *    purpose, by a write that can only remove (a key with nothing declared
 *    is left holding nothing: the guests' key stays, to be given access
 *    again by a later version the operator allows);
 *  - a second key whose purpose the version no longer declares — neither a
 *    staff screen's nor a shared link's — is revoked;
 *  - a staff screen's key is bound to the role and switch the version
 *    names. A key the version turns into a shared link's keeps its staff
 *    binding here: dropping it lets the link open without a sign-in, which
 *    only the operator's explicit say may do.
 */
export async function takeBackPublicAccess(input: {
  service: EndpointService;
  meta: MetaDb;
  manifest: Manifest;
  connectionId: string;
  names: Readonly<Record<string, string>>;
  /** For a staff key's switch, by its table's id; null leaves the bindings as they are. */
  view: SnapshotView | null;
  onCommitted: (change: PublicAccessCommit) => Promise<void>;
  /** For an app: the add-ons that are here for it NOW. An entry of one that is not stays on no key. */
  addOns?: readonly AddOnEntries[] | undefined;
  /**
   * What this version adds is not allowed yet and waits for a yes: an entry
   * another takes the place of goes on until then ({@link settleGone}). With
   * the version that was here before, to know what this one adds; null for
   * one nobody knows, and then nothing is taken for new.
   */
  untilAllowed?: { before: Manifest | null } | undefined;
}): Promise<void> {
  const { manifest, connectionId } = input;
  const keysRepo = publicKeysRepo(input.meta);
  const at = Date.now();
  const here = new Set((await keysRepo.listLiveDerived(connectionId, at)).map((k) => k.id));
  const live = (await keysRepo.listManagedBy(manifest.key)).filter(
    (k) => k.revokedAt === null && (k.expiresAt === null || k.expiresAt > at) && here.has(k.id),
  );
  if (live.length === 0) return;
  // The install on this database: a staff key names its own roles, never another install's.
  const install = await installsOf(input.meta).findInScope(manifest.key, connectionId);
  // The refs come from the manifest and the table names alone: no entry's own check can stop this.
  // A read of an add-on's table its add-on no longer lets be read so (or that is not here) is on no key either.
  const planned = plannedPublicEndpointsFor(manifest, input.names, null, {}, input.addOns ?? []).filter((entry) => !entry.pending && !(entry.addOn !== undefined && entry.issues.length > 0));
  const staffed = (purpose: string) => manifest.kind === 'app' && manifest.publicKeys?.[purpose]?.requiresStaff !== undefined;
  const defined = input.view === null ? [] : plannedPublicEndpointsFor(manifest, input.names, input.view, {}, input.addOns ?? []).filter((entry) => !entry.pending);
  const heldBefore = input.untilAllowed === undefined ? new Map<string, string[]>() : await heldBy(input.service, connectionId, live.map((key) => key.id));
  // Called as this version calls them, so that one it only numbers anew, or asks a stronger sign-in for, is not taken for one that is gone.
  await input.service.moveEndpoints({ connectionId, moves: await input.service.movesFor({ connectionId, planned: defined }) });
  const stay = new Map<string, Map<string, PublicMethod[]>>();
  const marks = new Map<string, EntryMark>();
  if (input.untilAllowed !== undefined) {
    const was = input.untilAllowed.before;
    const before = was === null || input.view === null ? defined : plannedPublicEndpointsFor(was, input.names, input.view, {}, input.addOns ?? []);
    for (const purpose of new Set(live.map((key) => key.purpose))) {
      const of = (entry: PlannedPublicEndpoint) => entry.key === purpose;
      const done = await settleGone({ service: input.service, meta: input.meta, connectionId, purpose, heldBefore, planned: defined.filter(of), before: before.filter(of), keyIds: live.filter((key) => key.purpose === purpose).map((key) => key.id) });
      stay.set(purpose, done.stay);
      for (const [ref, mark] of done.marks) marks.set(ref, mark.fate === 'taken-out' ? { ...mark, of: listMark(defined) } : mark);
    }
  }
  for (const key of live) {
    const purpose = key.purpose;
    // The phone app's key goes with the phone side. Ended, not revoked: a later version that has the side again gets one.
    if (isPhoneAppKey(managedKeyKind(key.kind)) && !hasPhoneSide(manifest)) {
      await keysRepo.expire(key.id);
      await publicApiStateRepo(input.meta).bump();
      await input.onCommitted({ kind: 'revoke', keyId: key.id, purpose });
      continue;
    }
    // An add-on has no `customer` key: a key of its own is its link's, or it goes.
    if ((purpose !== CUSTOMER_KEY_PURPOSE || manifest.kind !== 'app') && !staffed(purpose) && !opensByToken(manifest, purpose)) {
      await keysRepo.revoke(key.id);
      // As the API keys page revokes: the revision moves, so an edit racing this one is re-checked.
      await publicApiStateRepo(input.meta).bump();
      await input.onCommitted({ kind: 'revoke', keyId: key.id, purpose });
      continue;
    }
    // The peak this version says for the key (or Adminium's own, when it says none).
    const peak = (manifest.kind === 'app' ? manifest.publicKeys?.[purpose]?.peak : undefined) ?? null;
    if ((key.peakReads ?? null) !== (peak?.reads ?? null) || (key.peakWrites ?? null) !== (peak?.writes ?? null)) await keysRepo.setPeak(key.id, peak);
    const declared = new Map(planned.filter((entry) => entry.key === purpose).map((entry) => [entry.ref, entry.methods] as const));
    for (const [ref, methods] of stay.get(purpose) ?? []) declared.set(ref, methods);
    const { lost } = await input.service.narrowManagedAccess({ connectionId, keyId: key.id, declared });
    if (lost.length > 0) await input.onCommitted({ kind: 'withdraw', keyId: key.id, purpose, lost });
    if (input.view === null) continue;
    const binding = staffBindingOf(manifest, purpose, { names: input.names, view: input.view }, install?.row.instanceSlug ?? '');
    if (binding === null) continue;
    if (JSON.stringify(keyStaffBinding(key)) !== JSON.stringify(binding.requiresStaff) || JSON.stringify(keyEnabledBy(key)) !== JSON.stringify(binding.enabledBy)) {
      await keysRepo.setBinding(key.id, binding);
      await input.onCommitted({ kind: 'rebind', keyId: key.id, purpose, ...binding });
    }
  }
  const stored = publicEndpointsRepo(input.meta);
  const declaredNow = new Set(defined.map((entry) => entry.ref));
  for (const row of input.untilAllowed === undefined ? [] : await stored.listByConnection(connectionId)) {
    const mark = marks.get(row.ref);
    if (mark !== undefined) await stored.update(row.id, { origin: printMark(mark) });
    // The version has it again: whatever became of it before is over.
    else if (declaredNow.has(row.ref) && readMark(row.origin) !== null) await stored.update(row.id, { origin: 'custom' });
  }
}

/**
 * The app's live keys this version turns from a staff screen's into a shared
 * link's: served to a signed-in staff member until now, their token would
 * open what they read with no sign-in at all. The update check lists them as
 * a change to allow, and the update makes it only when explicitly allowed.
 */
export async function keysOpenedWithoutStaff(meta: MetaDb, manifest: Manifest, connectionId: string): Promise<{ keyId: string; purpose: string }[]> {
  if (manifest.kind !== 'app') return [];
  const keysRepo = publicKeysRepo(meta);
  const at = Date.now();
  const here = new Set((await keysRepo.listLiveDerived(connectionId, at)).map((k) => k.id));
  return (await keysRepo.listManagedBy(manifest.key))
    .filter((k) => k.revokedAt === null && (k.expiresAt === null || k.expiresAt > at) && here.has(k.id))
    .filter((k) => opensByToken(manifest, k.purpose) && (keyStaffBinding(k) !== null || keyEnabledBy(k) !== null))
    .map((k) => ({ keyId: k.id, purpose: k.purpose }));
}

/** A refusal as the install says it: the sentences, never the codes. */
function refusedInPlainWords(issues: readonly { message: string }[]): Error {
  return new Error(`The public access this app asks for cannot be made: ${issues.map((issue) => issue.message).join('; ')}`);
}

/** A key the manifest declares with no staff binding: it opens one row by a shared link, and reads. */
export function opensByToken(manifest: Manifest, purpose: string): boolean {
  const declared = (manifest.publicKeys as Record<string, { requiresStaff?: unknown } | undefined> | undefined)?.[purpose];
  if (declared === undefined || declared.requiresStaff !== undefined) return false;
  return (manifest.publicAccess ?? []).some((entry) => (entry.key ?? CUSTOMER_KEY_PURPOSE) === purpose && entry.claim !== undefined && 'by' in entry.claim);
}

/**
 * What a second key (a kiosk's) is bound to, as the manifest declares it: the
 * app's own role a signed-in staff member must hold, and the settings column
 * that switches it. Null for the public side's key, or a purpose the
 * manifest does not declare.
 */
export function staffBindingOf(
  manifest: Manifest,
  purpose: string,
  input: { names: Readonly<Record<string, string>>; view: SnapshotView },
  /** The install's slug: its key needs its own role, not another install's. */
  installSlug = '',
): { requiresStaff: KeyStaffBinding; enabledBy: KeyEnabledBy | null } | null {
  if (purpose === CUSTOMER_KEY_PURPOSE || manifest.kind !== 'app') return null;
  const declared = manifest.publicKeys?.[purpose];
  if (declared?.requiresStaff === undefined) return null;
  return {
    requiresStaff: { appKey: manifest.key, roleSlug: roleSlugFor(manifest.key, declared.requiresStaff.role, installSlug) },
    enabledBy: declared.enabledBy === undefined ? null : { table: idOfTable(input, declared.enabledBy.table), column: declared.enabledBy.column },
  };
}

/** A manifest table's id in the snapshot, by its real name. */
function idOfTable(input: { names: Readonly<Record<string, string>>; view: SnapshotView }, short: string): string {
  const real = input.names[short] ?? short;
  return tableIdIn(input.view.model, real);
}
