// SPDX-License-Identifier: MIT
/**
 * WHAT A SITE MAY READ: the tables an installed site app opens to its site
 * (its entries under the reserved key `site`, `siteEntriesOf`), each compiled
 * exactly as the public API compiles an endpoint a key is granted: the
 * entry's endpoint definition (`siteEntryDefinition`, the mapping every
 * public endpoint is made by), its scope resource (`definitionToResource`)
 * and the compiled scope (`compileScope`), on the install's own time zone.
 * The site door then reads through that resource with the public list's own
 * reader, so a site shows no column, row or order a key on the same entry
 * would not.
 *
 * WHAT A SITE MAY WRITE: a site's form writes a row through one of the
 * app's own entries under the key `forms`, compiled by the forms door's own
 * `formsResource`, as an answer that becomes a row is. A site form has no
 * forms add-on to hold it to an hour's cap, so such an entry must carry its
 * own limits: `anonymous.perIpHour` and `anonymous.perValue`, every writable
 * text column held to plain text, and no box for texts (a site form draws
 * none). An entry short of that opens no site form ({@link siteFormUnfit}).
 * The texts a site form may take that are not plain text are a way back to
 * the visitor: a reply address, a column that checks for one
 * (`validation.format: "email"`), taken only as one plain address
 * ({@link siteFormAddress}); and a phone number, a column that checks for one
 * (`validation.format: "phone"`), taken only as one number written with the
 * marks numbers are written with ({@link siteFormPhone}). Each is counted per
 * value, as a name is, so one address or number sends so many a day. The
 * plain-text rule (a few digits, no links) holds every other text, so a
 * number can't be slipped into a note. Nothing mails or texts either: a
 * site's rules write only to staff (`templateManifestIssues`), and a site
 * form draws no box for texts.
 *
 * Kept until something installed moves (the installs stamp), as the forms
 * door's scopes are; a read that failed is not kept.
 *
 * The lists compile together or not at all, as a key's scope does. Lists that
 * do not compile are said in the server's log and stay closed; the site's
 * forms compile apart from them and stay open. The checks compile the same
 * lists against the tables the app declares ({@link siteAccessIssues}), so an
 * author is told before anyone installs it.
 */
import { formsEntriesOf, prefixFor, siteKeyReserved, SITE_KEY, validateStoredManifest, type FormsEntry, type Manifest } from '@adminium/manifest';
import { appTablesRepo, manifestsRepo, withPlainReads, type MetaDb } from '@adminium/meta';

import { addOnInstallsStamp } from '../apps/add-on-tables.js';
import { looksLikeAddress } from '../consent/service.js';
import { PLAIN_DOTTED } from '../email/plain-address.js';
import { normaliseAddress } from '../public-api/claim-code.js';
import { siteEntryDefinition, type PublicAccessEntry } from '../apps/manifest-public.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { tableIdModelOf, tableOfReal, type LooseTableIdModel } from '../installs/table-id.js';
import { formsResource } from '../forms/scope.js';
import { definitionToResource } from '../public-api/endpoint.js';
import { compileScope, ScopeCompileError, type CompiledResource, type CompiledScope, type InheritedTenantConfig, type PublicScopeDocument, type ScopeIssue } from '../public-api/scope.js';

/** One table a site reads: by the entry's name (its table's ref), with its real table and what it shows. */
export interface SiteTable {
  entry: string;
  tableId: string;
  resource: CompiledResource;
  /** The values of each enum column of the table, in the order the app declares them (a board's columns). */
  enums: ReadonlyMap<string, readonly string[]>;
}

/** One table a site's form writes: by the forms entry's name (its table's ref). */
export interface SiteFormTable {
  entry: string;
  tableId: string;
  /** What the app's forms entry says, read whole. */
  forms: FormsEntry;
  /** The entry compiled as the forms door compiles it: a create, and nothing else. */
  resource: CompiledResource;
  /** The values a choice may take, by column: the entry's own list, else the column's declared values. */
  choices: ReadonlyMap<string, readonly (string | number | boolean)[]>;
  /** The writable columns that take one e-mail address, and nothing else ({@link siteFormAddress}). */
  emails: ReadonlySet<string>;
  /** The writable columns that take one phone number, and nothing else ({@link siteFormPhone}). */
  phones: ReadonlySet<string>;
}

/** What a site form's columns are, as the app declares them: its text columns, and those of them that hold an address or a number. */
export interface SiteFormColumns {
  text: ReadonlySet<string>;
  /** Text columns that check for an e-mail address (`validation.format: "email"`), never a staff column. */
  email: ReadonlySet<string>;
  /** Text columns that check for a phone number (`validation.format: "phone"`), never a staff column. */
  phone: ReadonlySet<string>;
}

interface DeclaredColumn {
  ref: string;
  type: string;
  rules?: { validation?: { format?: string | undefined } | undefined; staff?: boolean | undefined } | undefined;
}

/** A table's text columns, and the address columns among them, from its declared columns. */
export function siteFormColumnsOf(columns: readonly DeclaredColumn[]): SiteFormColumns {
  const text = new Set<string>();
  const email = new Set<string>();
  const phone = new Set<string>();
  for (const column of columns) {
    if (column.type !== 'text') continue;
    text.add(column.ref);
    if (column.rules?.staff === true) continue;
    if (column.rules?.validation?.format === 'email') email.add(column.ref);
    if (column.rules?.validation?.format === 'phone') phone.add(column.ref);
  }
  return { text, email, phone };
}

/** The most digits a phone number has (E.164), and the fewest a site form takes as one. */
const PHONE_DIGITS = { min: 6, max: 15 } as const;
/** A phone number as people write one: an optional `+`, then digits, spaces and `( ) . -`. */
const PHONE_WRITTEN = /^\+?[0-9(][0-9 ().-]*$/;
/** The longest a written phone number is taken. */
export const SITE_FORM_PHONE_MAX = 32;

/**
 * A phone number a visitor typed into a site form, as it is kept (trimmed,
 * its spaces made one), or null when it is not ONE number: 6 to 15 digits,
 * an optional leading `+`, and only the marks numbers are written with. No
 * letters, no second number, no words around it.
 */
export function siteFormPhone(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const number = value.trim().replace(/\s+/g, ' ');
  if (number.length > SITE_FORM_PHONE_MAX || !PHONE_WRITTEN.test(number)) return null;
  const digits = number.replace(/\D/g, '').length;
  return digits >= PHONE_DIGITS.min && digits <= PHONE_DIGITS.max ? number : null;
}

/** The longest address a site form takes (RFC 5321's path). */
export const SITE_FORM_ADDRESS_MAX = 254;

/**
 * An address a visitor typed into a site form, as it is kept (trimmed, in lower case), or null when it is not ONE
 * plain address with a dotted domain: no list (`a@x.com, b@y.com`), no name (`Ana <a@x.com>`), no brackets or quotes.
 * The same judge the consent log and the chat door use.
 */
export function siteFormAddress(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const address = normaliseAddress(value);
  return address.length <= SITE_FORM_ADDRESS_MAX && looksLikeAddress(address) && PLAIN_DOTTED.test(address) ? address : null;
}

/**
 * Why a forms entry opens no site form, or null when it may: a site form
 * must be held by the entry's own limits, as no forms add-on holds it.
 */
export function siteFormUnfit(entry: FormsEntry, columns: SiteFormColumns): string | null {
  if (entry.anonymous.perIpHour === undefined) return 'no anonymous.perIpHour';
  if (entry.anonymous.perValue === undefined) return 'no anonymous.perValue';
  if (entry.textConsent.length > 0) return 'a box for texts, which a site form never draws';
  const plain = new Set(entry.plainText.map((one) => one.column));
  const counted = new Set(entry.anonymous.perValue.columns);
  // An address or a number is counted per value, as a name is: one mailbox or phone, so many a day.
  const uncounted = entry.writable.find((column) => (columns.email.has(column) || columns.phone.has(column)) && !plain.has(column) && !counted.has(column));
  if (uncounted !== undefined) return `the ${columns.phone.has(uncounted) ? 'phone' : 'address'} column "${uncounted}" is not counted per value (anonymous.perValue)`;
  const loose = entry.writable.find((column) => columns.text.has(column) && !columns.email.has(column) && !columns.phone.has(column) && !plain.has(column));
  return loose === undefined ? null : `the text column "${loose}" is not held to plain text`;
}

/** The app's forms entries no site form may write through, by table, each with why ({@link siteFormUnfit}). */
export function siteFormsUnfit(manifest: Manifest): Map<string, string> {
  const out = new Map<string, string>();
  if (!siteKeyReserved(manifest)) return out;
  for (const entry of formsEntriesOf(manifest)) {
    const why = siteFormUnfit(entry, siteFormColumnsOf(manifest.requiredSchema?.tables.find((table) => table.ref === entry.table)?.columns ?? []));
    if (why !== null) out.set(entry.table, why);
  }
  return out;
}

/** One of an app's own settings, as its manifest declares it. */
export type SiteSetting = NonNullable<Manifest['settings']>[number];

/** What one installed site app's site may read. */
export interface SiteScope {
  appKey: string;
  installId: string;
  connectionId: string;
  /** The install's zone: a relative filter (`today`) is worked out on it. */
  timezone: string;
  /** The currency the install's money is in (the connection's), when it has one: a price with none of its own is shown in it. */
  currency: string | null;
  /** The app's own settings a site may show (`settingValuesWithDefaults`): every one it declares but a secret one. */
  settings: readonly SiteSetting[];
  tables: ReadonlyMap<string, SiteTable>;
  /** The tables its forms may write, of the app's forms entries fit for a site. */
  forms: ReadonlyMap<string, SiteFormTable>;
}

export interface SiteScopesDeps {
  meta: MetaDb;
  /** A database's tables as its latest snapshot names them. */
  modelOf: (connectionId: string) => Promise<LooseTableIdModel | null>;
  /** A database's tables as the public API resolves them. */
  viewFor: (connectionId: string) => Promise<SnapshotView | null>;
  /** The zone and currency a connection carries. */
  tenantConfigOf: (connectionId: string) => Promise<InheritedTenantConfig | undefined>;
  /** The stamp that moves whenever something installed moves; the store's own by default. */
  stamp?: () => Promise<string>;
  /** Where a site whose lists do not compile, or can't be read, is said: the server's log. */
  warn?: (fields: Record<string, unknown>, message: string) => void;
}

/** One `site` entry with the table it reads, as {@link compileSiteEntries} takes it. */
export interface SiteEntryTable {
  entry: PublicAccessEntry;
  tableId: string;
  primaryKey: readonly string[];
  /** The table as the database has it; null in a check, which has no database. */
  resolved: ResolvedTable | null;
}

/**
 * A site's lists compiled together, each under its table's ref: the one step
 * the running server and the checks share. Throws {@link ScopeCompileError}
 * when any of them does not compile.
 */
export function compileSiteEntries(manifest: Manifest, opened: readonly SiteEntryTable[], columnsOf: (tableId: string) => ReadonlySet<string> | null, inherited?: InheritedTenantConfig): CompiledScope {
  const resources = opened.map(({ entry, tableId, primaryKey, resolved }) => {
    const ref = refOf(entry.table);
    return definitionToResource(ref, siteEntryDefinition(manifest, entry, ref, tableId, primaryKey), ['GET'], resolved);
  });
  // A connection with no zone reads on UTC, as the pages do, rather than the site going dark.
  const document: PublicScopeDocument = { version: 1, side: 'customer', resources, ...(inherited?.timezone == null ? { timezone: 'UTC' } : {}) };
  return compileScope(document, columnsOf, inherited);
}

/** Why a `site` entry can't be opened, and where in the manifest it says so. */
export interface SiteAccessIssue {
  path: (string | number)[];
  message: string;
}

/** The part of an entry a compile issue is about, by its code. */
function entryPartOf(code: string): string[] {
  if (code.startsWith('SCOPE_DEFAULT_ORDER_')) return ['pagination', 'order'];
  if (code.startsWith('SCOPE_DEFAULT_LIMIT_')) return ['pagination'];
  if (code.startsWith('SCOPE_ORDERABLE_')) return ['orderable'];
  if (code.startsWith('SCOPE_FILTERABLE_')) return ['filterable'];
  if (code.startsWith('SCOPE_SEARCHABLE_')) return ['searchable'];
  if (code.startsWith('SCOPE_EXPOSE_')) return ['select'];
  if (code.startsWith('SCOPE_WHERE_')) return ['filters'];
  return [];
}

/** The place in the list of resources a shape issue is about (`resources.2.limit`). */
const SHAPE_AT = /^resources\.(\d+)(?:\.|$)/;

/**
 * Why an app's site could not show its lists once installed: its `site`
 * entries compiled as the site door compiles them, against the tables the app
 * declares. Empty when they all open. For a manifest that validates: an entry
 * on a table the app does not declare is the validator's to say.
 */
export function siteAccessIssues(manifest: Manifest): SiteAccessIssue[] {
  if (!siteKeyReserved(manifest)) return [];
  const columns = new Map<string, ReadonlySet<string>>();
  const opened: SiteEntryTable[] = [];
  const places: number[] = [];
  const prefix = manifest.requiredSchema?.prefixed === true ? prefixFor(manifest.key) : '';
  (manifest.publicAccess ?? []).forEach((entry, i) => {
    if (entry.key !== SITE_KEY) return;
    const declared = manifest.requiredSchema?.tables.find((table) => table.ref === entry.table);
    if (declared === undefined) return;
    const tableId = `${prefix}${entry.table}`;
    columns.set(tableId, new Set(declared.columns.map((column) => column.ref)));
    opened.push({ entry, tableId, primaryKey: declared.columns.filter((column) => column.role === 'pk').map((column) => column.ref), resolved: null });
    places.push(i);
  });
  if (opened.length === 0) return [];
  let issues: readonly ScopeIssue[];
  try {
    compileSiteEntries(manifest, opened, (tableId) => columns.get(tableId) ?? null);
    return [];
  } catch (error) {
    if (!(error instanceof ScopeCompileError)) throw error;
    issues = error.issues;
  }
  return issues.map((issue) => {
    const shape = SHAPE_AT.exec(issue.column ?? '')?.[1];
    const n = issue.ref === undefined ? (shape === undefined ? -1 : Number(shape)) : opened.findIndex((one) => refOf(one.entry.table) === issue.ref);
    const table = opened[n]?.entry.table;
    const place = places[n];
    const column = issue.column === undefined || shape !== undefined ? '' : `, column "${issue.column}"`;
    const fix = issue.column !== undefined && issue.code.endsWith('_NOT_EXPOSED') ? ` Add "${issue.column}" to the entry's select, or take it out here.` : '';
    return {
      path: ['publicAccess', ...(place === undefined ? [] : [place, ...entryPartOf(issue.code)])],
      message: `the site could show none of its lists: ${table === undefined ? '' : `table "${table}"${column}: `}${issue.message}.${fix}`,
    };
  });
}

const NO_SECRETS = {
  encrypt: (): string => {
    throw new Error('reading a site scope never stores a credential');
  },
  decrypt: (): string => {
    throw new Error('reading a site scope never reads a credential');
  },
};

/** The resource name a site entry compiles under: its table's ref, which is what a site's document names. */
function refOf(table: string): string {
  return table;
}

export function createSiteScopes(deps: SiteScopesDeps) {
  const stamp = deps.stamp ?? (() => addOnInstallsStamp(deps.meta));
  let kept: { stamp: string; scopes: Map<string, Promise<SiteScope | null>> } | null = null;
  /** The scopes whose lists did not compile, and why. */
  const refused = new WeakMap<SiteScope, readonly ScopeIssue[]>();
  /** What was last said of each app, so a visitor's every request does not say it again. */
  const said = new Map<string, string>();

  function say(appKey: string, about: string, fields: Record<string, unknown>, message: string): void {
    if (said.get(appKey) === about) return;
    said.set(appKey, about);
    deps.warn?.({ appKey, ...fields }, message);
  }

  /** What became of one build: said once when its lists or the read failed, and then not kept, so a fix is seen at the next request. */
  function settle(appKey: string, built: Promise<SiteScope | null>, forget: () => void): void {
    built.then(
      (scope) => {
        const issues = scope === null ? undefined : refused.get(scope);
        if (issues === undefined) {
          said.delete(appKey);
          return;
        }
        forget();
        say(appKey, JSON.stringify(issues), { issues }, `the lists of the site "${appKey}" do not compile, so it shows no rows: ${issues.map((issue) => `${issue.ref === undefined ? '' : `${issue.ref}: `}${issue.message}`).join('; ')}`);
      },
      (error: unknown) => {
        forget();
        say(appKey, String(error), { err: error }, `what the site "${appKey}" may show could not be read, so it shows no rows and takes no forms`);
      },
    );
  }

  async function build(appKey: string): Promise<SiteScope | null> {
    const rows = await manifestsRepo(deps.meta, NO_SECRETS).list();
    const row = rows.find((one) => one.row.kind === 'app' && one.row.status === 'installed' && one.row.manifestKey === appKey && one.row.connectionId !== null);
    const connectionId = row?.row.connectionId ?? null;
    if (row === undefined || connectionId === null) return null;
    const read = validateStoredManifest(row.document, { allowLocalPublisher: true });
    if (!read.ok || read.manifest.kind !== 'app') return null;
    const manifest = read.manifest as Manifest;
    const inherited = await deps.tenantConfigOf(connectionId);
    const timezone = inherited?.timezone ?? 'UTC';
    const tables = new Map<string, SiteTable>();
    const forms = new Map<string, SiteFormTable>();
    const settings = (manifest.settings ?? []).filter((setting) => setting.secret !== true);
    const scope: SiteScope = { appKey, installId: row.row.id, connectionId, timezone, currency: inherited?.currency ?? null, settings, tables, forms };
    const entries = siteKeyReserved(manifest) ? (manifest.publicAccess ?? []).filter((entry) => entry.key === SITE_KEY) : [];
    // Only an app that reserves `site` has site forms: under an older floor nothing of its site is read.
    const formsEntries = siteKeyReserved(manifest) ? formsEntriesOf(manifest) : [];
    if (entries.length === 0 && formsEntries.length === 0) return scope;
    const model = await deps.modelOf(connectionId);
    const view = await deps.viewFor(connectionId);
    if (model === null || view === null) return scope;
    const snapshot = tableIdModelOf(model);
    const names = await appTablesRepo(deps.meta).realNames(connectionId, appKey);
    const declaredOf = (ref: string) => manifest.requiredSchema?.tables.find((one) => one.ref === ref)?.columns ?? [];
    for (const entry of formsEntries) {
      const real = names[entry.table];
      const table = real === undefined ? undefined : tableOfReal(snapshot, real);
      if (table === undefined) continue;
      const columns = siteFormColumnsOf(declaredOf(entry.table));
      if (siteFormUnfit(entry, columns) !== null) continue;
      const choices = new Map<string, readonly (string | number | boolean)[]>();
      for (const column of declaredOf(entry.table)) {
        if (!entry.writable.includes(column.ref)) continue;
        const listed = entry.writableValues[column.ref] ?? (column.type === 'enum' && Array.isArray(column.enum) ? column.enum : undefined);
        if (listed !== undefined) choices.set(column.ref, [...listed]);
      }
      // An address or number column held to plain text too would refuse every one: only the plain-text rule is kept for it.
      const plain = new Set(entry.plainText.map((one) => one.column));
      const emails = new Set(entry.writable.filter((column) => columns.email.has(column) && !plain.has(column)));
      const phones = new Set(entry.writable.filter((column) => columns.phone.has(column) && !plain.has(column)));
      forms.set(entry.table, { entry: entry.table, tableId: table.id, forms: entry, resource: formsResource(entry, table.id, `site-forms:${appKey}:${entry.table}`), choices, emails, phones });
    }
    const opened: SiteEntryTable[] = [];
    for (const entry of entries as readonly PublicAccessEntry[]) {
      const real = names[entry.table];
      const table = real === undefined ? undefined : tableOfReal(snapshot, real);
      if (table === undefined) continue;
      try {
        const resolved = view.table(table.id);
        opened.push({ entry, tableId: table.id, primaryKey: resolved.primaryKey, resolved });
      } catch {
        continue;
      }
    }
    if (opened.length === 0) return scope;
    let compiled: CompiledScope;
    try {
      compiled = compileSiteEntries(
        manifest,
        opened,
        (tableId) => {
          try {
            return new Set(view.table(tableId).columns.keys());
          } catch {
            return null;
          }
        },
        inherited,
      );
    } catch (error) {
      if (!(error instanceof ScopeCompileError)) throw error;
      // The lists stay closed, all of them; the forms compile apart and stay open.
      refused.set(scope, error.issues);
      return scope;
    }
    for (const { entry, tableId } of opened) {
      const resource = compiled.byRef.get(refOf(entry.table));
      if (resource === undefined) continue;
      const enums = new Map(declaredOf(entry.table).flatMap((column) => (column.type === 'enum' && Array.isArray(column.enum) ? [[column.ref, [...column.enum]] as const] : [])));
      tables.set(entry.table, { entry: entry.table, tableId, resource, enums });
    }
    return { ...scope, timezone: compiled.timezone };
  }

  return {
    /** What an installed site app's site may read, as it stands now; null for an app not installed here. */
    async scopeFor(appKey: string): Promise<SiteScope | null> {
      const now = await stamp();
      if (kept?.stamp !== now) kept = { stamp: now, scopes: new Map() };
      let scope = kept.scopes.get(appKey);
      if (scope === undefined) {
        scope = withPlainReads(() => build(appKey));
        const holder = kept;
        holder.scopes.set(appKey, scope);
        settle(appKey, scope, () => holder.scopes.delete(appKey));
      }
      return scope;
    },
  };
}

export type SiteScopes = ReturnType<typeof createSiteScopes>;
