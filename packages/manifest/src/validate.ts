// SPDX-License-Identifier: MIT
/**
 * Manifest validation entry point. Layers the envelope schema with the v1
 * publisher policy: the installer rejects any `publisher.id` other than
 * `adminium` unless the `third-party-publishers` feature flag is on (off
 * in v1). Pure — safe in the browser storefront.
 */

import {
  FIRST_PARTY_PUBLISHER_ID,
  LOCAL_KEY_PREFIX,
  LOCAL_PUBLISHER_ID,
  RESERVED_KEYS,
  addOnIssues,
  cappedFormulaWarnings,
  manifestSchema,
  type Manifest,
  PHONE_KIND,
  PHONE_SIDE,
  PUBLIC_PICTURE_MAX_BYTES,
} from './schema.js';
import { heldColumns, namedByHolds, plainTextLengthWarnings, type ChildEntry, type PublicAccess } from './public-access.js';
import { ledgerIndexIssues } from './ledger-indexes.js';
import { limitsNotKept } from './kept-limits.js';
import { emptyMailWarnings } from './outbox-readers.js';
import { recordByWarnings, refundedTwiceWarnings } from './saved-parts.js';
import { statusLinkWarnings } from './status-pages.js';
import { tableShapeIssues } from './table-shapes.js';
import { NAMES_SHOWN_FLOOR, namesOnlyShown } from './words.js';

export interface ManifestIssue {
  /** Dotted path to the offending field, e.g. `publisher.id`. */
  path: string;
  message: string;
  /** Issue code for the add-on rules; absent for schema issues. */
  code?: string;
}

export interface ValidateManifestOptions {
  /**
   * Allow a non-`adminium` publisher. Wired to the `third-party-publishers`
   * feature flag; OFF in v1, so third-party manifests are rejected.
   *
   * For an add-on the gate matters MORE, not less: an add-on's server half runs
   * in the host process with no sandbox, so an unsandboxed in-process add-on
   * from an unknown publisher would be remote code execution with a marketplace
   * in front of it.
   */
  allowThirdPartyPublishers?: boolean;
  /**
   * Allow the publisher `local`: an app made on this install and installed
   * from a file. Narrower than the option above on purpose — it lets exactly
   * one id through. An add-on may always carry it, with a `local-` key and no
   * server part; the doors keep it to uploads.
   */
  allowLocalPublisher?: boolean;
  /** Installed app keys, so an add-on's `attaches` can be checked. */
  knownAppKeys?: readonly string[];
  /** The host app's table refs, so an add-on's `scopes` can be bounded. */
  hostTables?: readonly string[];
  /**
   * Read a template package (an add-on with a `template` block): only where a
   * template is reviewed, packed or remixed. Every other caller leaves it off,
   * so wherever an add-on is installed, restored, seeded or copied, a template
   * is refused: it is remixed into an app of its own, never installed. With it
   * on, anything but a template package is refused.
   */
  template?: boolean;
  /**
   * The document is coming IN: installed, updated, checked, copied, saved or
   * reviewed, not one an install already keeps. A limit on values that is not
   * kept (`kept-limits.ts`) is then refused; everywhere else it is a warning,
   * so what is installed goes on running.
   */
  incoming?: boolean;
}

/** A template package's key: `template-<slug>`, whoever publishes it. */
export const TEMPLATE_KEY_PREFIX = 'template-';
/** The category a template package is filed under, alone. */
export const TEMPLATE_CATEGORY = 'template';
/** What a template package's own manifest may hold: who it is, and the block. Its app is in the package's `app/`. */
const TEMPLATE_PACKAGE_FIELDS: ReadonlySet<string> = new Set(['kind', 'manifestVersion', 'key', 'name', 'version', 'publisher', 'license', 'description', 'categories', 'compatibility', 'addOn']);

/**
 * A warning is advice, never a refusal: a manifest with warnings validates.
 * Kept apart from `issues` on purpose — every app repo compares its vendored
 * validator's issues with Adminium's, and a warning reported as an issue
 * would fail them all on their next push.
 */
export type ValidateManifestResult =
  | { ok: true; manifest: Manifest; warnings: ManifestIssue[] }
  | { ok: false; issues: ManifestIssue[]; warnings: ManifestIssue[] };

/** Rules that fill a column, so an insert may leave it out. */
const FILLING_RULES = ['copy', 'sequence', 'code', 'rollup', 'stamp', 'formula', 'format', 'default', 'lookup', 'band', 'linkBy', 'perNight'] as const;

/** A setting key that reads like bank details (an IBAN, an account or routing number). */
const BANK_SETTING = /(^|_)(bank|iban|swift|routing)(_|$)|account_?(number|no|name)|sort_?code/i;

/** What a guest types or chooses in a form. */
const FORM_TYPES: ReadonlySet<string> = new Set(['text', 'enum']);

type AppTable = NonNullable<Extract<Manifest, { kind: 'app' }>['requiredSchema']>['tables'][number];

/** NOT NULL once installed, with nothing to fill it: every insert must give it a value. */
function requiredAtInstall(column: AppTable['columns'][number]): boolean {
  if (column.nullable === true || column.default !== undefined || column.role !== undefined) return false;
  return !FILLING_RULES.some((rule) => column.rules?.[rule] !== undefined);
}

/**
 * A guest's create that leaves out a column the table cannot store empty.
 *
 * The database refuses it, and what the database says is never named to a
 * stranger: the guest is told "That write was refused." and nothing else,
 * whichever column it was. The warning per column above did not say which
 * create it was about, so a builder whose form left one out guessed at every
 * column. Found building a shop from a website template.
 *
 * A column the entry lets the guest write is named when the entry asks for
 * it (`requires`); one it neither writes nor fills itself refuses every
 * create through the entry. Of the columns a guest writes, only what they
 * type or choose in a form is said (text, a choice): a row they point at or
 * a day they book is judged by its own rules, which name it.
 */
function createEntryWarnings(entries: readonly PublicAccess[], tables: readonly AppTable[]): ManifestIssue[] {
  const out: ManifestIssue[] = [];
  const check = (
    table: string,
    entry: { writable?: readonly string[] | undefined; defaults?: Readonly<Record<string, unknown>> | undefined; requires?: readonly string[] | undefined },
    filled: readonly (string | undefined)[],
    path: string,
  ) => {
    const own = tables.find((candidate) => candidate.ref === table);
    if (own === undefined) return;
    const writable = new Set(entry.writable ?? []);
    const asked = new Set(entry.requires ?? []);
    const given = new Set([...Object.keys(entry.defaults ?? {}), ...filled.filter((ref): ref is string => ref !== undefined)]);
    for (const column of own.columns) {
      if (!requiredAtInstall(column) || given.has(column.ref) || asked.has(column.ref)) continue;
      if (!writable.has(column.ref)) {
        out.push({
          path,
          message: `"${table}.${column.ref}" cannot be empty, and this create neither writes it nor fills it, so every guest's create through it is refused ("That write was refused.", naming no column): make it writable, give it a default here or on the column, or make it nullable`,
        });
      } else if (FORM_TYPES.has(column.type)) {
        const full = asked.size >= 8;
        out.push({
          path,
          message: `"${table}.${column.ref}" cannot be empty, and this create does not ask for it, so a guest who leaves it out is refused without being told which column: ${full ? 'requires lists eight already, so give the column a default or make it nullable' : 'list it in requires, and the guest is told it is missing'}`,
        });
      }
    }
  };
  const walk = (children: Readonly<Record<string, Omit<ChildEntry, 'children'> & { children?: ChildEntry['children'] }>> | undefined, base: string) => {
    for (const [name, child] of Object.entries(children ?? {})) {
      check(name, child, [child.via, child.position], `${base}.children.${name}`);
      walk(child.children, `${base}.children.${name}`);
    }
  };
  entries.forEach((entry, e) => {
    if (!entry.methods.includes('POST')) return;
    const base = `publicAccess.${String(e)}`;
    const claim = entry.claim !== undefined && 'by' in entry.claim ? entry.claim.column : undefined;
    check(entry.table, entry, [entry.claimedBy?.column, entry.identity?.link, entry.shareLink, entry.newLink?.column, entry.clientKey, entry.heldBy?.address, claim], base);
    walk(entry.children, base);
  });
  return out;
}

/**
 * Advice about an app that validates: a column with no default that is not
 * nullable is NOT NULL once installed, so every insert must give it a value —
 * a draft saved half-filled is refused. Every app round has hit this once.
 */
export function manifestWarnings(manifest: Manifest): ManifestIssue[] {
  if (manifest.kind !== 'app') return sharedRowWarnings(manifest.requiredSchema?.tables ?? []);
  const out: ManifestIssue[] = [];
  const declared = new Set((manifest.requiredSchema?.tables ?? []).map((table) => table.ref));
  (manifest.requiredSchema?.tables ?? []).forEach((table, t) => {
    table.columns.forEach((column, c) => {
      // A link to a table the database must already have (a shop's own `customers`): the install refuses any other database.
      if (column.type === 'fk' && column.references?.startsWith('adminium_') === true && !declared.has(column.references)) {
        out.push({
          path: `requiredSchema.tables.${String(t)}.columns.${String(c)}.references`,
          message: `"${table.ref}.${column.ref}" links to "${column.references}", one of Adminium's own tables: the install refuses it on every database`,
        });
      } else if (column.type === 'fk' && column.references !== undefined && !declared.has(column.references)) {
        out.push({
          path: `requiredSchema.tables.${String(t)}.columns.${String(c)}.references`,
          message: `"${table.ref}.${column.ref}" links to "${column.references}", which this app does not create, so it installs only on a database that already has a table called "${column.references}"`,
        });
      }
      if (!requiredAtInstall(column)) return;
      out.push({
        path: `requiredSchema.tables.${String(t)}.columns.${String(c)}`,
        message: `"${table.ref}.${column.ref}" has no default and is not nullable, so it will be required at install: every new row must give it a value`,
      });
    });
    // MySQL compares text ignoring case and accents; Postgres and SQLite do not.
    (table.unique ?? []).forEach((set, k) => {
      for (const ref of set) {
        const column = table.columns.find((c) => c.ref === ref);
        if (column?.type !== 'text' || column.rules?.normalize !== undefined || column.rules?.code !== undefined) continue;
        out.push({
          path: `requiredSchema.tables.${String(t)}.unique.${String(k)}`,
          message: `MySQL compares "${table.ref}.${ref}" ignoring case and accents, Postgres and SQLite do not: give it normalize "email" or "trim"`,
        });
      }
    });
  });
  // A guest's create that leaves out a column the table cannot store empty: refused, naming no column.
  out.push(...createEntryWarnings(manifest.publicAccess ?? [], manifest.requiredSchema?.tables ?? []));
  // A count of strangers' creates where every caller is signed in: it is never reached.
  (manifest.publicAccess ?? []).forEach((entry, e) => {
    const { perValue, perKeyHour, perIpHour } = entry.anonymous ?? {};
    const counts = perValue !== undefined || perKeyHour !== undefined || perIpHour !== undefined;
    if (!counts || entry.claimedBy === undefined || entry.claimedBy.optional === true) return;
    out.push({
      path: `publicAccess.${String(e)}.anonymous`,
      message: `anonymous counts only what nobody signed in for, and every create on "${entry.table}" here is signed in, so it counts nothing: limit what one person makes with perPerson`,
    });
  });
  // A table one person makes so many rows of, which somebody not signed in makes as many of as they like: signing out goes round the number.
  (manifest.publicAccess ?? []).forEach((entry, e) => {
    const signedIn = entry.claimedBy === undefined ? entry.level !== undefined || entry.visibleWith !== undefined || entry.holds !== undefined || entry.claim !== undefined : entry.claimedBy.optional !== true;
    if (signedIn || !entry.methods.includes('POST')) return;
    const { perValue, perKeyHour, perIpHour } = entry.anonymous ?? {};
    if (perValue !== undefined || perKeyHour !== undefined || perIpHour !== undefined) return;
    const made = [entry.table, ...Object.keys(entry.children ?? {})];
    const limited = made.find((table) => (manifest.publicAccess ?? []).some((other) => other.table === table && other.perPerson !== undefined && (other.key ?? 'customer') === (entry.key ?? 'customer')));
    if (limited === undefined) return;
    out.push({
      path: `publicAccess.${String(e)}`,
      message: `perPerson limits what a signed-in person makes of "${limited}", and this entry makes its rows for somebody who is not signed in, with no limit: say one with anonymous (perIpHour), or ask for a sign-in`,
    });
  });
  // A plain-text column longer than its plain text takes: the end of what a guest types is refused.
  out.push(...plainTextLengthWarnings(manifest.publicAccess ?? [], manifest.requiredSchema?.tables ?? []));
  // What a caller names: a row only holders see that nobody asks about, or one no entry shows them.
  const naming = namesOnlyShown(manifest) ? unreadReferenceWarnings : gatedReferenceWarnings;
  out.push(...naming(manifest.publicAccess ?? [], manifest.requiredSchema?.tables ?? []));
  // A mail by the clock that lists its reader's own rows, sent also when there are none.
  for (const warning of emptyMailWarnings(manifest.outbox, manifest.emailTemplates ?? [])) out.push({ path: warning.path.map(String).join('.'), message: warning.message });
  // A payment anybody who may change the record could record.
  for (const warning of recordByWarnings(manifest)) out.push({ path: warning.path.map(String).join('.'), message: warning.message });
  // Refunds an app keeps as rows, and is told of once more in the payment's own column.
  for (const warning of refundedTwiceWarnings(manifest)) out.push({ path: warning.path.map(String).join('.'), message: warning.message });
  // A message that may go without its status link, in words that need it.
  for (const warning of statusLinkWarnings(manifest)) out.push({ path: warning.path.map(String).join('.'), message: warning.message });
  // A picture visitors see, in a column that takes files larger than one served to them.
  out.push(...pictureSizeWarnings(manifest.publicAccess ?? [], manifest.requiredSchema?.tables ?? []));
  // A capped balance worked out from a formula whose columns stay open while the capped rows exist.
  for (const warning of cappedFormulaWarnings(manifest.requiredSchema?.tables ?? [])) out.push({ path: warning.path.map(String).join('.'), message: warning.message });
  /*
   * Every manifest setting that is not secret is published to the app's
   * customer side. Bank details belong in the app's settings table, read
   * only by a signed-in guest; one declared here must at least be secret.
   */
  (manifest.settings ?? []).forEach((setting, s) => {
    if (setting.secret === true || !BANK_SETTING.test(setting.key)) return;
    out.push({
      path: `settings.${String(s)}`,
      message: `"${setting.key}" reads like bank details, and a setting that is not secret is published to the customer side: keep them in the settings table, or mark it secret`,
    });
  });
  return out;
}

/**
 * Advice about a create or a change that lets its writer point at rows only holders see, in an app written for an
 * older Adminium. A create seen with a parent, one held by the row it names, and one that goes the way of an order
 * check that the person may see each row they name; any other create or change is told how to have it checked.
 */
export function gatedReferenceWarnings(publicAccess: readonly PublicAccess[], tables: readonly NamingTable[]): ManifestIssue[] {
  const out: ManifestIssue[] = [];
  publicAccess.forEach((entry, e) => {
    // A row seen with a parent is checked as it is made, and a change never moves what it names.
    if (entry.visibleWith !== undefined) return;
    const makes = entry.methods.includes('POST') && !checksWhatItNames(entry);
    const changes = entry.methods.includes('PATCH') || entry.methods.includes('PUT');
    if (!makes && !changes) return;
    const judged = entry.holds === undefined ? [] : heldColumns(entry.holds);
    const named = entry.holds === undefined ? [] : namedByHolds(entry.holds);
    for (const column of namingColumns(entry, tables)) {
      const made = makes && !named.includes(column.ref);
      const changed = changes && !(judged.includes(column.ref) && entry.holds?.changes === true);
      const readers = readersOf(publicAccess, entry, column.references);
      // Rows anyone may list tell nobody anything.
      if ((!made && !changed) || !readers.some((one) => one.holds !== undefined) || readers.some(readByAll)) continue;
      out.push({
        path: `publicAccess.${String(e)}.writable`,
        message:
          `"${entry.table}.${column.ref}" names a row of "${column.references}", which is open only to people who hold something. ` +
          `From minAdminiumVersion ${NAMES_SHOWN_FLOOR} on, every row an entry's caller names is checked` +
          (made ? '; before that, give the entry "clientKey", which has every row its create names checked, or hold it through that row (holds.via)' : ''),
      });
    }
  });
  return out;
}

/**
 * Advice about a create or a change whose every row named is refused: an app written for an Adminium that holds what
 * its callers name to what they may see, with no list of those rows on the entry's key, or one of their own row only.
 */
export function unreadReferenceWarnings(publicAccess: readonly PublicAccess[], tables: readonly NamingTable[]): ManifestIssue[] {
  const out: ManifestIssue[] = [];
  publicAccess.forEach((entry, e) => {
    const makes = entry.methods.includes('POST');
    const changes = entry.methods.includes('PATCH') || entry.methods.includes('PUT');
    if (entry.visibleWith !== undefined || (!makes && !changes)) return;
    const judged = entry.holds === undefined ? [] : heldColumns(entry.holds);
    const named = entry.holds === undefined ? [] : namedByHolds(entry.holds);
    for (const column of namingColumns(entry, tables)) {
      const readers = readersOf(publicAccess, entry, column.references);
      // The table people sign in by, read through their own row alone: they can name nobody else.
      const themselves = readers.length > 0 && readers.every((one) => one.claim !== undefined);
      // The gate says it itself of a new row, and a row held through its own columns never changes them.
      const asked = (makes && !named.includes(column.ref)) || (changes && !(judged.includes(column.ref) && entry.holds?.changes === true));
      if (!asked || (readers.length > 0 && !themselves)) continue;
      out.push({
        path: `publicAccess.${String(e)}.writable`,
        message:
          `"${entry.table}.${column.ref}" names a row of "${column.references}", and ` +
          (themselves
            ? `the only entry of the same key that reads that table shows each person their own row: a caller names only rows they may see, so naming anybody else is refused. Name a table they read others in, or add an entry that shows the rows they may name`
            : `no entry of the same key reads that table: a caller names only rows they may see, so every value here is refused. Add an entry that reads it, or take the column out of writable`),
      });
    }
  });
  return out;
}

interface NamingTable {
  ref: string;
  columns: readonly { ref: string; type?: string | undefined; references?: string | undefined }[];
}

/** The columns an entry's caller writes that name another row. */
const namingColumns = (entry: PublicAccess, tables: readonly NamingTable[]): { ref: string; references: string }[] =>
  (tables.find((table) => table.ref === entry.table)?.columns ?? []).flatMap((column) =>
    column.references === undefined || entry.writable?.includes(column.ref) !== true ? [] : [{ ref: column.ref, references: column.references }],
  );

/** The entries of the same key whose rows a caller may name: a staff member's own screen is never one. */
const readersOf = (publicAccess: readonly PublicAccess[], entry: PublicAccess, table: string): PublicAccess[] =>
  publicAccess.filter((one) => one.table === table && one.methods.includes('GET') && one.ofStaff === undefined && (one.key ?? '') === (entry.key ?? ''));

/** Whether a create goes the way of an order, whose every reference is checked against what the person may see. */
const checksWhatItNames = (entry: PublicAccess): boolean =>
  Object.keys(entry.children ?? {}).length > 0 ||
  entry.dryRun === true ||
  entry.expect !== undefined ||
  entry.clientKey !== undefined ||
  entry.identity !== undefined ||
  entry.shareLink !== undefined ||
  (entry.agrees?.length ?? 0) > 0 ||
  entry.pay === true;

/** Whether an entry lists all its rows to whoever asks. */
const readByAll = (entry: PublicAccess): boolean =>
  entry.holds === undefined &&
  entry.claim === undefined &&
  entry.claimedBy === undefined &&
  entry.heldBy === undefined &&
  entry.visibleWith === undefined &&
  entry.unlockBy === undefined &&
  entry.family === undefined &&
  entry.ofStaff === undefined &&
  // Some of its rows stay hidden: a row it leaves out is one a try by number would find.
  (entry.filters?.length ?? 0) === 0;

/** A size in MiB as people read it: `5 MiB`, `7.5 MiB`. */
const mebibytes = (bytes: number): string => `${String(Math.round((bytes / (1024 * 1024)) * 10) / 10)} MiB`;

/**
 * Advice about an add-on's rows that are somebody's, on a table apps' roles
 * read, with no column for the app a row is of. A role that also reads the
 * rows nobody has yet then reads the other apps' too.
 */
export function sharedRowWarnings(tables: readonly { ref: string; belongs?: unknown; appGrants?: { actions: readonly string[]; appColumn?: string | undefined } | undefined }[]): ManifestIssue[] {
  return tables.flatMap((table, t) =>
    table.belongs === undefined || table.appGrants === undefined || !table.appGrants.actions.includes('read') || table.appGrants.appColumn !== undefined
      ? []
      : [
          {
            path: `requiredSchema.tables.${String(t)}.appGrants`,
            message:
              `"${table.ref}" says whose its rows are and names no "appColumn": when two apps use this add-on, a role that also reads the rows nobody has yet ("unowned") reads the other app's too, ` +
              'so name the column that holds the app a row is of, or say in your guide that the rows are shared',
          },
        ],
  );
}

/**
 * Advice about a picture every visitor sees (an entry's `pictures`) whose
 * column takes files larger than a picture served to them: staff would save
 * a picture visitors never see. The server refuses such a file as it is
 * uploaded or chosen for the column, so this is advice, not a refusal — the
 * column's own number just says more than it gives.
 */
export function pictureSizeWarnings(
  publicAccess: readonly PublicAccess[],
  tables: readonly { ref: string; columns: readonly { ref: string; rules?: { file?: { maxBytes: number } | undefined } | undefined }[] }[],
): ManifestIssue[] {
  const out: ManifestIssue[] = [];
  publicAccess.forEach((entry, e) => {
    for (const ref of entry.pictures ?? []) {
      const maxBytes = tables.find((t) => t.ref === entry.table)?.columns.find((c) => c.ref === ref)?.rules?.file?.maxBytes;
      if (maxBytes === undefined || maxBytes <= PUBLIC_PICTURE_MAX_BYTES) continue;
      out.push({
        path: `publicAccess.${String(e)}.pictures`,
        message:
          `"${entry.table}.${ref}" is a picture visitors see, and a picture they see is ${mebibytes(PUBLIC_PICTURE_MAX_BYTES)} at most, ` +
          `but its file rule says ${mebibytes(maxBytes)}: staff are refused a larger picture all the same, so lower its rules.file.maxBytes to ${String(PUBLIC_PICTURE_MAX_BYTES)}`,
      });
    }
  });
  return out;
}

/**
 * The two refusals of a public entry added after documents were already stored: an entry that sends values and leaves a
 * browser nothing to set, and one that lets a browser write a row's key. Each is said at the entry's `writable`.
 */
const LATE_ENTRY_REFUSALS = ['so list the columns a browser may set in writable', 'cannot be written publicly: the database gives a row its key'] as const;

/**
 * Read a document this installation already holds.
 *
 * A check added in a later release must not take a stored app away from what reads it (its forms, the record of a
 * consent box, an add-on's settling). The two refusals above name entries no endpoint was ever made for: making one
 * failed for the same reason. So a stored document they alone refuse is read with those entries left out, which is
 * what it has always meant. Anything else it fails on is returned as it is, and the app's next apply or update is
 * still held to every rule ({@link validateManifest}).
 */
export function validateStoredManifest(input: unknown, opts: ValidateManifestOptions = {}): ValidateManifestResult {
  const first = validateManifest(input, opts);
  if (first.ok) return first;
  const entries = (input as { publicAccess?: unknown } | null)?.publicAccess;
  if (!Array.isArray(entries)) return first;
  const left = new Set<number>();
  for (const issue of first.issues) {
    const at = /^publicAccess\.(\d+)\.writable$/.exec(issue.path);
    if (at === null || !LATE_ENTRY_REFUSALS.some((part) => issue.message.includes(part))) return first;
    left.add(Number(at[1]));
  }
  const second = validateManifest({ ...(input as Record<string, unknown>), publicAccess: entries.filter((_, index) => !left.has(index)) }, opts);
  return second.ok ? second : first;
}

/**
 * Validate an untrusted manifest document. Returns the typed manifest on
 * success, or every issue found (schema + policy) on failure — never throws.
 */
export function validateManifest(
  input: unknown,
  opts: ValidateManifestOptions = {},
): ValidateManifestResult {
  const parsed = manifestSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map((issue) => {
        // A check with a code of its own (a ledger's scope) hands it through the issue's params.
        const code = issue.code === 'custom' ? (issue as { params?: { code?: unknown } }).params?.code : undefined;
        return { path: issue.path.map(String).join('.'), message: issue.message, ...(typeof code === 'string' ? { code } : {}) };
      }),
      warnings: [],
    };
  }

  const manifest = parsed.data;
  const issues: ManifestIssue[] = [];

  const publisher = manifest.publisher.id;
  /*
   * THE PUBLISHER `local` ON AN ADD-ON: one made here and uploaded as a file.
   * Its key starts `local-`, so it can never take a catalogue add-on's key,
   * and it carries no server part: nothing of it runs inside Adminium. Which
   * door it came by (an upload, never a catalogue) is the door's to check.
   */
  const localKey = manifest.key.startsWith(LOCAL_KEY_PREFIX);
  const template = templateIssues(manifest, input, opts.template === true);
  issues.push(...template.issues);
  if (localKey && publisher !== LOCAL_PUBLISHER_ID) {
    issues.push({
      path: 'key',
      message: `a key that starts "${LOCAL_KEY_PREFIX}" belongs to a package made on this install: its publisher must be "${LOCAL_PUBLISHER_ID}"`,
    });
  }
  if (publisher === LOCAL_PUBLISHER_ID && manifest.kind === 'add-on') {
    // Before the third-party option, which would otherwise let it through. A template's key is `template-` whoever made it: it is never installed, so it never takes a catalogue add-on's key.
    if (!localKey && !template.is) {
      issues.push({
        path: 'key',
        message: `an add-on with the publisher "${LOCAL_PUBLISHER_ID}" needs a key that starts "${LOCAL_KEY_PREFIX}"`,
      });
    }
    const block = manifest.addOn as { provides?: readonly unknown[]; events?: readonly { server?: unknown }[] };
    if ((block.provides ?? []).length > 0 || (block.events ?? []).some((event) => event.server !== undefined)) {
      issues.push({
        path: 'addOn',
        message: `an add-on with the publisher "${LOCAL_PUBLISHER_ID}" runs nothing inside Adminium: it may not provide a contract or an event's server half`,
      });
    }
  } else if (publisher === LOCAL_PUBLISHER_ID && !(opts.allowThirdPartyPublishers ?? false)) {
    if (!(opts.allowLocalPublisher ?? false)) {
      issues.push({
        path: 'publisher.id',
        message: `"${LOCAL_PUBLISHER_ID}" is a self-made app: it installs from a file you upload, not from a catalogue`,
      });
    }
  } else if (!(opts.allowThirdPartyPublishers ?? false) && publisher !== FIRST_PARTY_PUBLISHER_ID) {
    issues.push({
      path: 'publisher.id',
      message: `third-party publishers are not accepted in v1 (expected "${FIRST_PARTY_PUBLISHER_ID}")`,
    });
  }

  // A skin package is data its app draws: no tables, settings, pages, widgets or capabilities of its own.
  if (manifest.kind === 'add-on' && (manifest.addOn as { skin?: unknown }).skin !== undefined) {
    const m = manifest as unknown as Record<string, unknown>;
    for (const block of ['requiredSchema', 'settings', 'pages', 'widgets', 'capabilities']) {
      if (m[block] !== undefined) issues.push({ path: block, message: `a skin package carries no ${block}` });
    }
  }

  // Apps and add-ons share one key namespace, and these keys shadow a
  // storefront route or a data file.
  if ((RESERVED_KEYS as readonly string[]).includes(manifest.key)) {
    issues.push({
      path: 'key',
      message: `"${manifest.key}" is reserved and cannot be used as an app or add-on key`,
    });
  }

  issues.push(
    ...addOnIssues(manifest, {
      ...(opts.knownAppKeys !== undefined ? { knownAppKeys: opts.knownAppKeys } : {}),
      ...(opts.hostTables !== undefined ? { hostTables: opts.hostTables } : {}),
    }),
  );

  issues.push(...sampleDataIssues(manifest));
  // The receipt key Adminium makes must be one every database can index.
  issues.push(...ledgerIndexIssues(manifest));
  // A table shared under a shape Adminium writes down is what that shape says.
  if (manifest.kind === 'app') issues.push(...tableShapeIssues(manifest));

  const warnings = manifestWarnings(manifest);
  // A limit on a new row's values in a column whose value Adminium works out: it reads as kept, and is not.
  const unkept = limitsNotKept(manifest as Parameters<typeof limitsNotKept>[0]).map((issue) => ({ path: issue.path.map(String).join('.'), message: issue.message }));
  (opts.incoming === true ? issues : warnings).push(...unkept);
  if (issues.length > 0) return { ok: false, issues, warnings };
  return { ok: true, manifest, warnings };
}

/**
 * A template package's own rules, and the refusal of one where it is not read as a template: whether the manifest is
 * one (by its block, its category or its key), and every issue.
 */
function templateIssues(manifest: Manifest, input: unknown, reading: boolean): { is: boolean; issues: ManifestIssue[] } {
  const issues: ManifestIssue[] = [];
  const addOn = manifest.kind === 'add-on' ? manifest : null;
  const block = addOn !== null && addOn.addOn.template !== undefined;
  const filed = addOn !== null && (addOn.categories as readonly string[]).includes(TEMPLATE_CATEGORY);
  const keyed = manifest.key.startsWith(TEMPLATE_KEY_PREFIX);
  const is = block || filed || (addOn !== null && keyed);
  if (!reading) {
    if (is) issues.push({ code: 'TEMPLATE_NOT_INSTALLED', path: 'addOn.template', message: 'is a template: it is remixed into an app of its own, never installed as an add-on' });
    return { is, issues };
  }
  if (!block) {
    issues.push({ code: 'NOT_A_TEMPLATE', path: addOn === null ? 'kind' : 'addOn.template', message: 'is not a template package: a template is an add-on-shaped package with a template block' });
    return { is, issues };
  }
  if (addOn.categories.length !== 1 || !filed) issues.push({ code: 'TEMPLATE_CATEGORY', path: 'categories', message: `a template is filed under "${TEMPLATE_CATEGORY}" alone` });
  if (!keyed) issues.push({ code: 'TEMPLATE_KEY', path: 'key', message: `a template's key starts "${TEMPLATE_KEY_PREFIX}"` });
  // The document as written: a default the schema fills in is no part the author wrote.
  for (const field of Object.keys(input as Record<string, unknown>)) {
    if (!TEMPLATE_PACKAGE_FIELDS.has(field)) issues.push({ code: 'TEMPLATE_PART', path: field, message: `a template package carries no ${field}: its app's parts are in its app/ folder` });
  }
  return { is, issues };
}

/**
 * An app that declares no screen of its own: every `frontends` entry is
 * `kind: "none"`. Its tables and pages are the whole app, and a package of it
 * carries no built side.
 */
export function isManifestOnly(manifest: Manifest): boolean {
  // A phone side is built on the builder's machine and is no part of a package.
  return manifest.kind === 'app' && manifest.frontends.every((frontend) => frontend.kind === 'none' || frontend.kind === PHONE_KIND);
}

/** Whether the app has a phone side (`frontends` names `mobile`). */
export function hasPhoneSide(manifest: Manifest): boolean {
  return manifest.kind === 'app' && manifest.frontends.some((frontend) => frontend.side === PHONE_SIDE);
}

/** `sampleData.people` and `.teams`: an app's, each key once, each role one of the app's own, each team of the people listed. */
function samplePeopleIssues(manifest: Manifest): ManifestIssue[] {
  const out: ManifestIssue[] = [];
  // Sample memberships are recorded from the sample's member rows: an app's, with a member table to read them from.
  if ((manifest.sampleData as { memberships?: true } | undefined)?.memberships === true && (manifest.kind !== 'app' || (manifest.memberships ?? []).length === 0)) {
    out.push({ path: 'sampleData.memberships', message: 'sample memberships are recorded from an app\'s member rows: the app maps them in "memberships"' });
  }
  const sample = manifest.sampleData as { people?: { key: string; role?: string | undefined }[] | undefined; teams?: { name: string; lead?: string | undefined; members: string[] }[] | undefined } | undefined;
  const people = sample?.people;
  const teams = sample?.teams;
  if (people === undefined && teams === undefined) return out;
  if (manifest.kind !== 'app') {
    out.push({ path: `sampleData.${people === undefined ? 'teams' : 'people'}`, message: 'sample people are an app\'s: an add-on brings rows, never staff' });
    return out;
  }
  const roles = new Set((manifest.roles ?? []).map((role) => role.key));
  const keys = new Set<string>();
  (people ?? []).forEach((person, i) => {
    if (keys.has(person.key)) out.push({ path: `sampleData.people.${String(i)}.key`, message: `"${person.key}" is listed twice` });
    keys.add(person.key);
    if (person.role !== undefined && !roles.has(person.role)) {
      out.push({ path: `sampleData.people.${String(i)}.role`, message: `"${person.role}" is not one of this app's roles` });
    }
  });
  const names = new Set<string>();
  (teams ?? []).forEach((team, i) => {
    if (names.has(team.name)) out.push({ path: `sampleData.teams.${String(i)}.name`, message: `"${team.name}" is listed twice` });
    names.add(team.name);
    const seen = new Set<string>();
    team.members.forEach((member, m) => {
      if (!keys.has(member)) out.push({ path: `sampleData.teams.${String(i)}.members.${String(m)}`, message: `"${member}" is not one of sampleData.people` });
      else if (seen.has(member) || member === team.lead) out.push({ path: `sampleData.teams.${String(i)}.members.${String(m)}`, message: `"${member}" is in "${team.name}" twice` });
      seen.add(member);
    });
    if (team.lead !== undefined && !keys.has(team.lead)) out.push({ path: `sampleData.teams.${String(i)}.lead`, message: `"${team.lead}" is not one of sampleData.people` });
  });
  return out;
}

/** `sampleData.skipWhenShared` names the app's own tables, its `table` is one it shares, and no table left in links to a skipped one. */
function sampleDataIssues(manifest: Manifest): ManifestIssue[] {
  const out: ManifestIssue[] = [];
  if (manifest.kind === 'app') {
    // Rows for an add-on: one the app names, in a file of its own.
    const named = new Set([...(manifest.addOns?.requires ?? []), ...(manifest.addOns?.suggests ?? [])].map((need) => need.key));
    for (const [key, section] of Object.entries(manifest.sampleData?.addOns ?? {})) {
      if (!named.has(key)) {
        out.push({ path: `sampleData.addOns.${key}`, message: `"${key}" is not an add-on this app names: add it to addOns.requires or addOns.suggests` });
      }
      if (section.file === manifest.sampleData?.file) {
        out.push({ path: `sampleData.addOns.${key}.file`, message: `rows for "${key}" are a file of their own, not the app's own sample file` });
      }
    }
  }
  out.push(...samplePeopleIssues(manifest));
  const rule = manifest.kind === 'app' ? manifest.sampleData?.skipWhenShared : undefined;
  if (rule === undefined) return out;
  const tables = new Map((manifest.requiredSchema?.tables ?? []).map((table) => [table.ref, table]));
  const shared = tables.get(rule.table);
  if (shared === undefined) {
    out.push({ path: 'sampleData.skipWhenShared.table', message: `"${rule.table}" is not one of this app's tables` });
  } else if (shared.shape === undefined) {
    out.push({
      path: 'sampleData.skipWhenShared.table',
      message: `"${rule.table}" is built on no shape, so no other app can share it`,
    });
  }
  const seen = new Set<string>();
  rule.skip.forEach((ref, i) => {
    if (!tables.has(ref)) out.push({ path: `sampleData.skipWhenShared.skip.${String(i)}`, message: `"${ref}" is not one of this app's tables` });
    else if (seen.has(ref)) out.push({ path: `sampleData.skipWhenShared.skip.${String(i)}`, message: `"${ref}" is listed twice` });
    seen.add(ref);
  });
  /*
   * Closed under links: a table left in whose rows point at a skipped table
   * would point its sample rows at rows never added, so every add would fail.
   */
  for (const table of tables.values()) {
    if (seen.has(table.ref)) continue;
    for (const column of table.columns) {
      if (column.type !== 'fk' || column.references === undefined || !seen.has(column.references)) continue;
      out.push({
        path: 'sampleData.skipWhenShared.skip',
        message: `"${table.ref}" links to "${column.references}" (${column.ref}), which is skipped: skip "${table.ref}" too, or its sample rows point at rows never added`,
      });
    }
  }
  return out;
}

/** Throwing variant for trusted callers (build tooling); use the safe form at runtime. */
export function parseManifest(input: unknown, opts: ValidateManifestOptions = {}): Manifest {
  const result = validateManifest(input, opts);
  if (!result.ok) {
    const summary = result.issues.map((i) => `${i.path}: ${i.message}`).join('; ');
    throw new Error(`invalid manifest: ${summary}`);
  }
  return result.manifest;
}
