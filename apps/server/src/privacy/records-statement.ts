// SPDX-License-Identifier: MIT
/**
 * WHAT THIS APP RECORDS, worked out when it is asked for: an install's
 * privacy notice for its own staff.
 *
 * Nothing here is written down ahead of time. Each answer reads, at that
 * moment:
 *  - the app's record classes, with the period in force (the owner's change,
 *    else the app's own), what happens at its end, and whether the law keeps
 *    them;
 *  - each of the app's tables, and which roles read it now: the live grants
 *    of every role, a named table reached only by a role naming it, a row or
 *    column limit said as such, and whether each open is written to the
 *    read log;
 *  - the server's own stores, kept for what the sweep really keeps them
 *    (`effectiveDays`, floors included), notices "until read, then for N
 *    days", and who reads each;
 *  - the sentences that are always true: the top administrator can open
 *    everything, direct database access is outside any log, a hold keeps
 *    records past their period, what colleagues still see of someone away,
 *    and the account number managers see on their reports' rows.
 *
 * It reads the meta store and the app's manifest only, never a row of the
 * app's database: no count, no date, no name of anyone, and nothing that says
 * whether anyone is on hold. The words are the manifest's where it has them
 * (class, table and column labels, role names) and the engine's own otherwise,
 * in the reader's language. A table's or column's label is the one every other
 * screen shows that reader (the owner's rename, else the app's), in their
 * language wherever the manifest or the owner gave one, and US English only
 * when nobody did: never an English label beside one the reader's language has.
 */
import type { RecordClass } from '@adminium/manifest';
import { LOCALES } from '@adminium/i18n';
import { createServerI18n } from '@adminium/i18n/server';
import { appTablesRepo, recordPeriodsRepo, rolesRepo, settingsRepo, type InstalledManifest, type MetaDb, type Role } from '@adminium/meta';

import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import { NotFoundError } from '../errors.js';
import { labelEdits, type LabelEdits, labelFor, labelIn, ownLanguageLabel, packageScope, roleNamesFor } from '../i18n/label-for.js';
import { grantKeyOf } from '../installs/resolve.js';
import { loadOverrideMap, recipientLocale } from '../i18n/server-i18n.js';
import { PERMISSIONS } from '../rbac/permissions.js';
import { readLimitOf } from '../rbac/read-limits.js';
import { SUPER_ADMIN_SLUG, permissionSetAllows, resolveForRoles, type PermissionSet } from '../rbac/resolver.js';
import { rowReachesOf } from '../rbac/row-limits.js';
import { effectiveDays } from '../retention/floors.js';
import { periodInForce } from '../retention/period.js';

/** How long the activity log keeps a screens-only person's sign-ins. */
export const SIGN_IN_KEEP_DAYS = 30;

export type PeriodUnit = 'hours' | 'days' | 'months' | 'years';
export interface Period {
  n: number;
  unit: PeriodUnit;
}

/** How far one role's read of a table reaches. */
export type ReaderRows = 'all' | 'own' | 'team' | 'some';

export interface StatementReader {
  role: string;
  name: string;
  rows: ReaderRows;
  columns: 'all' | 'some';
}

export interface StatementClass {
  key: string;
  label: string;
  what: string | null;
  tables: string[];
  keep: Period;
  /** The owner changed the app's period. */
  changed: boolean;
  then: RecordClass['then'];
  law: string | null;
  words: { keep: string; then: string; law: string | null };
}

export interface StatementTable {
  ref: string;
  label: string;
  /** The record class that keeps it, or null: kept until someone deletes it. */
  class: string | null;
  named: boolean;
  logged: boolean;
  private: boolean;
  readers: StatementReader[];
  words: { readers: string; keep: string; notes: string[] };
}

export type ServerStoreKey = 'activity-log' | 'read-log' | 'sign-ins' | 'notifications' | 'sessions' | 'exports';

export interface StatementServerStore {
  key: ServerStoreKey;
  keep: Period;
  /** Unread notices stay until they are read; `keep` runs from then. */
  untilRead: boolean;
  /** The sweep keeps it at least a year, whatever the setting says. */
  floor: boolean;
  readers: { role: string; name: string }[];
  /** Also the person it is about (their own notices, sessions and sign-ins), or whoever made the file. */
  alsoYou: boolean;
  words: { what: string; keep: string; readers: string };
}

export type AlwaysKey = 'top-administrator' | 'outside-the-log' | 'holds' | 'away-colleagues' | 'away-planned' | 'away-managers' | 'account-number' | 'exports-name-no-row';

export interface RecordsStatement {
  app: string;
  installId: string;
  connectionId: string;
  name: string;
  /** The language the words are in, as a BCP 47 tag. */
  locale: string;
  at: number;
  classes: StatementClass[];
  tables: StatementTable[];
  server: StatementServerStore[];
  always: { key: AlwaysKey; text: string }[];
}

interface ManifestColumn {
  ref: string;
  label?: unknown;
}
interface ManifestTable {
  ref: string;
  label?: unknown;
  labelPlural?: unknown;
  leave?: unknown;
  columns?: readonly ManifestColumn[];
}
interface ManifestShape {
  name?: unknown;
  requiredSchema?: { tables?: readonly ManifestTable[] };
  recordClasses?: readonly RecordClass[];
  roles?: readonly { followsFrom?: unknown }[];
}

/** Every word the statement says, by its key: literal, so each one is checked against the 8 bundles. */
const WORDS = {
  'period.hours': 'dataio:recordsStatement.period.hours',
  'period.days': 'dataio:recordsStatement.period.days',
  'period.months': 'dataio:recordsStatement.period.months',
  'period.years': 'dataio:recordsStatement.period.years',
  'keep.from': 'dataio:recordsStatement.keep.from',
  'keep.while': 'dataio:recordsStatement.keep.while',
  'keep.untilDeleted': 'dataio:recordsStatement.keep.untilDeleted',
  'keep.untilRead': 'dataio:recordsStatement.keep.untilRead',
  'keep.session': 'dataio:recordsStatement.keep.session',
  'keep.floor': 'dataio:recordsStatement.keep.floor',
  'then.delete': 'dataio:recordsStatement.then.delete',
  'then.empty': 'dataio:recordsStatement.then.empty',
  'then.bundle': 'dataio:recordsStatement.then.bundle',
  'law.tax': 'dataio:recordsStatement.law.tax',
  'law.health': 'dataio:recordsStatement.law.health',
  'law.contract': 'dataio:recordsStatement.law.contract',
  'law.safety': 'dataio:recordsStatement.law.safety',
  'law.working-time': 'dataio:recordsStatement.law.workingTime',
  'readers.qualified': 'dataio:recordsStatement.readers.qualified',
  'readers.none': 'dataio:recordsStatement.readers.none',
  'readers.private': 'dataio:recordsStatement.readers.private',
  'readers.you': 'dataio:recordsStatement.readers.you',
  'readers.maker': 'dataio:recordsStatement.readers.maker',
  'limits.own': 'dataio:recordsStatement.limits.own',
  'limits.team': 'dataio:recordsStatement.limits.team',
  'limits.some': 'dataio:recordsStatement.limits.some',
  'limits.columns': 'dataio:recordsStatement.limits.columns',
  'table.named': 'dataio:recordsStatement.table.named',
  'table.logged': 'dataio:recordsStatement.table.logged',
  'server.activity-log': 'dataio:recordsStatement.server.activity-log',
  'server.read-log': 'dataio:recordsStatement.server.read-log',
  'server.sign-ins': 'dataio:recordsStatement.server.sign-ins',
  'server.notifications': 'dataio:recordsStatement.server.notifications',
  'server.sessions': 'dataio:recordsStatement.server.sessions',
  'server.exports': 'dataio:recordsStatement.server.exports',
  'always.top-administrator': 'dataio:recordsStatement.always.top-administrator',
  'always.outside-the-log': 'dataio:recordsStatement.always.outside-the-log',
  'always.holds': 'dataio:recordsStatement.always.holds',
  'always.away-colleagues': 'dataio:recordsStatement.always.away-colleagues',
  'always.away-planned': 'dataio:recordsStatement.always.away-planned',
  'always.away-managers': 'dataio:recordsStatement.always.away-managers',
  'always.account-number': 'dataio:recordsStatement.always.account-number',
  'always.exports-name-no-row': 'dataio:recordsStatement.always.exports-name-no-row',
} as const;
export type StatementWord = keyof typeof WORDS;

/** The keys of {@link WORDS}: what the tests check in each language. */
export const STATEMENT_WORDS = Object.keys(WORDS) as readonly StatementWord[];

/** The words a manifest gives in several languages, or one string, in the reader's language: the edit people made first. */
function wordsOf(value: unknown, locale: string, edits: LabelEdits): string | undefined {
  if (typeof value === 'string') return labelFor(edits, value, value);
  if (value !== null && typeof value === 'object') return labelIn(edits, value as Record<string, string>, locale);
  return undefined;
}

/** What one source says of a label: in the reader's own language, and at all (its US English when it has no other). */
interface Said {
  theirs: string | undefined;
  any: string | undefined;
}

/** The first source's words in the reader's language, else the first source's words at all. */
function firstSaid(sources: readonly Said[]): string | undefined {
  return sources.find((one) => one.theirs !== undefined)?.theirs ?? sources.find((one) => one.any !== undefined)?.any;
}

/**
 * A manifest's label as a source. One plain string is the app's only language,
 * taken as its English; a map is in the reader's language when it carries
 * their tag or another region of their language.
 */
function manifestSaid(value: unknown, locale: string, english: boolean, edits: LabelEdits): Said {
  // An edit people made here is in the reader's language: it is what they read.
  if (typeof value === 'string') {
    const edited = labelFor(edits, value, undefined);
    return { theirs: edited ?? (english ? value : undefined), any: edited ?? value };
  }
  if (value === null || typeof value !== 'object') return { theirs: undefined, any: undefined };
  const labels = value as Record<string, string>;
  return { theirs: ownLanguageLabel(edits, labels, locale), any: labelIn(edits, labels, locale) };
}

/**
 * The store's label as a source: as the reader's screens show it, and as an
 * English reader's do. The store falls back to US English where a label has
 * no word in the reader's language, so the two being the same says it has none.
 */
function storeSaid(theirs: string | undefined, inEnglish: string | undefined, english: boolean): Said {
  return { theirs: english || theirs !== inEnglish ? theirs : undefined, any: theirs };
}

/** The locale the words are in: one Adminium speaks, asked for or the reader's own. */
export async function statementLocale(meta: MetaDb, userId: string, asked: string | undefined): Promise<string> {
  if (asked !== undefined) {
    const wanted = asked.replace(/-/g, '_').toLowerCase();
    const known = LOCALES.find((one) => one.id.toLowerCase() === wanted) ?? LOCALES.find((one) => one.id.split('_')[0] === wanted.split('_')[0]);
    if (known !== undefined) return known.id;
  }
  return recipientLocale(meta, userId);
}

/** Which rows a role's read reaches, said plainly: every row, the person's own, their team's, or some. */
function rowsOf(set: PermissionSet, connectionId: string, tableId: string): ReaderRows {
  const reaches = rowReachesOf(set, connectionId, tableId, 'read');
  if (reaches === null) return 'all';
  const plain = reaches.every((reach) => reach.unowned === undefined && reach.while === undefined && reach.by === undefined && reach.via === undefined);
  if (!plain) return 'some';
  if (reaches.some((reach) => reach.reach === 'all')) return 'all';
  return reaches.some((reach) => reach.reach === 'team') ? 'team' : 'own';
}

export interface StatementDeps {
  meta: MetaDb;
  now: () => number;
}

/** The statement for one install, in `locale` (an Adminium locale id). */
export async function recordsStatement(deps: StatementDeps, install: InstalledManifest, locale: string): Promise<RecordsStatement> {
  const { meta } = deps;
  const at = deps.now();
  const connectionId = install.row.connectionId;
  if (connectionId === null) throw new NotFoundError('This app keeps no records on a database.');
  const appKey = install.row.manifestKey;
  const document = install.document as ManifestShape;
  const edits = await labelEdits(meta, packageScope('app', appKey), grantKeyOf(install.row), locale);
  const tag = locale.replace(/_/g, '-');
  const { t } = await createServerI18n({ locale, overrides: await loadOverrideMap(meta, locale) });
  const say = (key: StatementWord, vars: Record<string, unknown> = {}): string => t(WORDS[key], vars);
  const list = (items: readonly string[]): string => new Intl.ListFormat(tag, { type: 'conjunction' }).format(items);
  const period = (keep: Period): string => say(`period.${keep.unit}` as const, { count: keep.n });

  // Every role, with what it holds now. The Super Admin is the fixed sentence, not a reader.
  const roles: { role: Role; set: PermissionSet; name: string }[] = [];
  const everyRole = await rolesRepo(meta).list();
  const roleNames = await roleNamesFor(meta, everyRole, locale);
  for (const role of everyRole) {
    if (role.slug === SUPER_ADMIN_SLUG) continue;
    roles.push({ role, set: await resolveForRoles(meta, [role]), name: roleNames.get(role.id) ?? role.name });
  }
  const holding = (...permissions: string[]) => roles.filter((one) => permissions.some((permission) => permissionSetAllows(one.set, permission))).map((one) => ({ role: one.role.slug, name: one.name }));

  // The labels as the reader's screens show them, and as an English reader's do: the same word in both is one with none in theirs.
  const english = tag.split('-')[0]!.toLowerCase() === 'en';
  let view: SnapshotView | null = null;
  let inEnglish: SnapshotView | null = null;
  try {
    view = await loadSnapshotView(meta, connectionId, { locale });
    inEnglish = english ? view : await loadSnapshotView(meta, connectionId);
  } catch (error) {
    if (!(error instanceof NotFoundError)) throw error;
  }
  const real = await appTablesRepo(meta).realNames(connectionId, appKey);
  const manifestTables = new Map((document.requiredSchema?.tables ?? []).map((table) => [table.ref, table]));
  const linked = (from: SnapshotView | null, id: string | null): ResolvedTable | null => (from === null || id === null ? null : from.linkTable(id));
  const resolved = (ref: string): ResolvedTable | null => linked(view, real[ref] ?? null);
  const tableLabel = (ref: string): string => {
    const declared = manifestTables.get(ref);
    const theirs = resolved(ref)?.table;
    const theirsInEnglish = linked(inEnglish, real[ref] ?? null)?.table;
    return (
      firstSaid([
        storeSaid(theirs?.labelPlural, theirsInEnglish?.labelPlural, english),
        storeSaid(theirs?.label, theirsInEnglish?.label, english),
        manifestSaid(declared?.labelPlural, locale, english, edits),
        manifestSaid(declared?.label, locale, english, edits),
      ]) ?? ref
    );
  };
  /** One column's label: of the manifest's table `ref`, on the database table `id`. */
  const columnLabel = (ref: string, id: string | null, column: string): string => {
    const declared = manifestTables.get(ref)?.columns?.find((one) => one.ref === column);
    const theirs = linked(view, id)?.table.columns.find((one) => one.name === column)?.label;
    const theirsInEnglish = linked(inEnglish, id)?.table.columns.find((one) => one.name === column)?.label;
    return firstSaid([storeSaid(theirs, theirsInEnglish, english), manifestSaid(declared?.label, locale, english, edits)]) ?? column;
  };
  /** The label of the column a class's period runs from: the last step of `from`, on the table it leads to. */
  const fromColumnLabel = (startRef: string, from: readonly string[]): string => {
    let ref = startRef;
    let id = real[startRef] ?? null;
    for (const step of from.slice(0, -1)) {
      const relation = id === null || view === null ? undefined : view.model.relations.find((one) => one.from.tableId === id && one.from.columns.length === 1 && one.from.columns[0] === step);
      const column = manifestTables.get(ref)?.columns?.find((one) => one.ref === step) as { references?: string } | undefined;
      ref = column?.references ?? ref;
      id = relation?.to.tableId ?? null;
    }
    return columnLabel(ref, id, from[from.length - 1] ?? '');
  };

  // ── the classes, with the period in force ───────────────────────────
  const periods = recordPeriodsRepo(meta);
  const classOf = new Map<string, string>();
  const classes: StatementClass[] = [];
  for (const entry of document.recordClasses ?? []) {
    const changed = await periods.find({ connectionId, appKey, classKey: entry.key });
    const keep: Period = periodInForce(entry, changed);
    for (const ref of entry.tables) if (!classOf.has(ref)) classOf.set(ref, entry.key);
    const first = entry.tables[0] ?? '';
    const column = fromColumnLabel(first, entry.keep.from);
    const empties = (entry.empties ?? []).map((ref) => columnLabel(first, real[first] ?? null, ref));
    classes.push({
      key: entry.key,
      label: labelIn(edits, entry.label, locale) ?? entry.key,
      what: entry.what === undefined ? null : (labelIn(edits, entry.what, locale) ?? null),
      tables: [...entry.tables],
      keep,
      changed: changed !== null,
      then: entry.then,
      law: entry.law ?? null,
      words: {
        keep: entry.keep.while === undefined ? say('keep.from', { period: period(keep), column }) : say('keep.while', { period: period(keep), column, tables: list([...new Set(entry.keep.while.map((one) => tableLabel(one.table)))]) }),
        then: entry.then === 'empty' ? say('then.empty', { columns: list(empties) }) : say(`then.${entry.then}` as const),
        law: entry.law === undefined ? null : say(`law.${entry.law}` as const),
      },
    });
  }

  // ── each table, and who reads it now ────────────────────────────────
  const tables: StatementTable[] = [];
  for (const declared of document.requiredSchema?.tables ?? []) {
    const table = resolved(declared.ref);
    const effective = table?.table;
    const named = effective?.access === 'named';
    const logged = effective?.readLog !== undefined;
    const isPrivate = effective?.private === true;
    const readers: StatementReader[] = [];
    if (table !== null && !isPrivate) {
      const permission = `table:${connectionId}:${table.id}:read`;
      for (const one of roles) {
        if (!permissionSetAllows(one.set, permission)) continue;
        readers.push({ role: one.role.slug, name: one.name, rows: rowsOf(one.set, connectionId, table.id), columns: readLimitOf(one.set, connectionId, table.id) === null ? 'all' : 'some' });
      }
    }
    const readerWords = readers.map((reader) => {
      const limits = [...(reader.rows === 'all' ? [] : [say(`limits.${reader.rows}` as const)]), ...(reader.columns === 'some' ? [say('limits.columns')] : [])];
      return limits.length === 0 ? reader.name : say('readers.qualified', { role: reader.name, limits: list(limits) });
    });
    const key = classOf.get(declared.ref) ?? null;
    const kept = key === null ? null : classes.find((one) => one.key === key);
    tables.push({
      ref: declared.ref,
      label: tableLabel(declared.ref),
      class: key,
      named,
      logged,
      private: isPrivate,
      readers,
      words: {
        readers: isPrivate ? say('readers.private') : readerWords.length === 0 ? say('readers.none') : list(readerWords),
        keep: kept === undefined || kept === null ? say('keep.untilDeleted') : kept.words.keep,
        notes: [...(named ? [say('table.named')] : []), ...(logged ? [say('table.logged')] : [])],
      },
    });
  }

  // ── the server's own stores, as the sweep keeps them ────────────────
  const settings = settingsRepo(meta);
  const days = await effectiveDays(meta, at);
  const readersWords = (readers: readonly { name: string }[], alsoYou: 'you' | 'maker' | null): string => {
    const names = [...(alsoYou === 'you' ? [say('readers.you')] : alsoYou === 'maker' ? [say('readers.maker')] : []), ...readers.map((one) => one.name)];
    return names.length === 0 ? say('readers.none') : list(names);
  };
  const store = (key: ServerStoreKey, keep: Period, readers: { role: string; name: string }[], alsoYou: 'you' | 'maker' | null, opts: { untilRead?: boolean; floor?: boolean } = {}): StatementServerStore => {
    const kept = opts.untilRead === true ? say('keep.untilRead', { period: period(keep) }) : key === 'sessions' ? say('keep.session', { period: period(keep) }) : opts.floor === true ? say('keep.floor', { period: period(keep) }) : period(keep);
    return {
      key,
      keep,
      untilRead: opts.untilRead === true,
      floor: opts.floor === true,
      readers,
      alsoYou: alsoYou !== null,
      words: { what: say(`server.${key}` as const), keep: kept, readers: readersWords(readers, alsoYou) },
    };
  };
  const auditReaders = holding(PERMISSIONS.auditRead);
  const server: StatementServerStore[] = [
    store('activity-log', { n: days.auditLogDays, unit: 'days' }, auditReaders, null, { floor: days.floor }),
    store('read-log', { n: days.readLogDays, unit: 'days' }, holding(PERMISSIONS.privacyRecords, PERMISSIONS.privacyManage), null, { floor: true }),
    store('sign-ins', { n: SIGN_IN_KEEP_DAYS, unit: 'days' }, auditReaders, 'you'),
    store('notifications', { n: await settings.get('retention.notificationsDays'), unit: 'days' }, [], 'you', { untilRead: true }),
    store('sessions', { n: await settings.get('auth.sessionTtlHours'), unit: 'hours' }, [], 'you'),
    store('exports', { n: await settings.get('retention.exportsDays'), unit: 'days' }, holding(PERMISSIONS.exportsManage), 'maker'),
  ];

  // ── what is always true, and what the app's own rules still show ────
  const leave = (document.requiredSchema?.tables ?? []).some((table) => table.leave !== undefined);
  const follows = (document.roles ?? []).some((role) => role.followsFrom !== undefined);
  const always: AlwaysKey[] = [
    'top-administrator',
    'outside-the-log',
    'holds',
    ...(leave ? (['away-colleagues', 'away-planned', 'away-managers'] as const) : []),
    ...(follows ? (['account-number'] as const) : []),
    'exports-name-no-row',
  ];

  return {
    app: appKey,
    installId: install.row.id,
    connectionId,
    name: wordsOf(document.name, locale, edits) ?? appKey,
    locale: tag,
    at,
    classes,
    tables,
    server,
    always: always.map((key) => ({ key, text: say(`always.${key}` as const) })),
  };
}
