// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Client for `/api/v1/i18n`.
 *
 * SYNC NOTE: these types mirror `apps/server/src/routes/i18n/schema.ts`
 * (type-only copy — the dashboard may not import server runtime code, per the
 * matrix). Change both together.
 */
import type { Namespace } from '@adminium/i18n';

import { api } from '../app/api.js';

// Boot-path calls and their types live in ./i18nBoot.ts so the entry chunk
// does not pay for the editor (see that module's header).
export {
  EAGER_NAMESPACES,
  fetchBundle,
  fetchManifest,
  fetchOverrides,
} from './i18nBoot.js';
export type { I18nBundle, I18nManifest, LocaleManifestEntry } from './i18nBoot.js';
import type { LocaleManifestEntry } from './i18nBoot.js';

export interface KeyRow {
  namespace: Namespace;
  key: string;
  source: string;
  builtin: string | null;
  override: string | null;
  stale: boolean;
  a11yCritical: boolean;
  updatedAt: number | null;
}

export interface KeysPage {
  items: KeyRow[];
  total: number;
  groups: { group: string; count: number }[];
  version: number;
}

export type KeyStateFilter = 'all' | 'overridden' | 'untranslated' | 'stale';

export interface KeysQuery {
  locale: string;
  namespace?: Namespace | undefined;
  group?: string | undefined;
  q?: string | undefined;
  state?: KeyStateFilter | undefined;
  offset?: number | undefined;
  limit?: number | undefined;
}

export async function fetchKeys(query: KeysQuery): Promise<KeysPage> {
  const params = new URLSearchParams({ locale: query.locale });
  if (query.namespace !== undefined) params.set('namespace', query.namespace);
  if (query.group !== undefined) params.set('group', query.group);
  if (query.q !== undefined && query.q !== '') params.set('q', query.q);
  if (query.state !== undefined) params.set('state', query.state);
  if (query.offset !== undefined) params.set('offset', String(query.offset));
  if (query.limit !== undefined) params.set('limit', String(query.limit));
  return api.get<KeysPage>(`/api/v1/i18n/keys?${params.toString()}`);
}

export interface WriteKeyResult {
  ok: true;
  version: number;
  row: KeyRow | null;
}

export async function putKey(input: {
  locale: string;
  namespace: Namespace;
  key: string;
  value: string;
}): Promise<WriteKeyResult> {
  return api.put<WriteKeyResult>('/api/v1/i18n/keys', input);
}

/** Reset to the built-in — a hard delete, NOT a write of `''`. */
export async function resetKey(input: {
  locale: string;
  namespace: Namespace;
  key: string;
}): Promise<WriteKeyResult> {
  const params = new URLSearchParams(input);
  return api.delete<WriteKeyResult>(`/api/v1/i18n/keys?${params.toString()}`);
}

export interface BulkResult {
  ok: true;
  version: number;
  written: number;
  rejected: { namespace: string; key: string; reason: string }[];
}

export async function putKeysBulk(
  items: { locale: string; namespace: Namespace; key: string; value: string }[],
): Promise<BulkResult> {
  return api.post<BulkResult>('/api/v1/i18n/keys/bulk', { items });
}

export interface LocaleMutationResult {
  ok: true;
  version: number;
  locale: LocaleManifestEntry | null;
}

export async function createLocale(input: {
  locale: string;
  english: string;
  native: string;
  dir: 'ltr' | 'rtl';
  fontHint: 'latin' | 'arabic' | 'cjk';
  intlTag: string;
  enabled?: boolean;
  sortOrder?: number;
  copyFrom?: string;
}): Promise<LocaleMutationResult> {
  return api.post<LocaleMutationResult>('/api/v1/i18n/locales', input);
}

export async function patchLocale(
  locale: string,
  input: Partial<{
    enabled: boolean;
    sortOrder: number;
    english: string;
    native: string;
    dir: 'ltr' | 'rtl';
    fontHint: 'latin' | 'arabic' | 'cjk';
    intlTag: string;
  }>,
): Promise<LocaleMutationResult> {
  return api.patch<LocaleMutationResult>(`/api/v1/i18n/locales/${encodeURIComponent(locale)}`, input);
}

export interface DeleteLocaleResult {
  ok: true;
  version: number;
  reassignedUsers: number;
  deletedOverrides: number;
  deletedEmailTemplates: number;
  workspaceDefaultReset: boolean;
}

export async function deleteLocale(
  locale: string,
  reassignTo: string = 'inherit',
): Promise<DeleteLocaleResult> {
  return api.delete<DeleteLocaleResult>(
    `/api/v1/i18n/locales/${encodeURIComponent(locale)}?reassignTo=${encodeURIComponent(reassignTo)}`,
  );
}

export interface FormatFailure {
  key: string;
  lng: string;
  message: string;
  at: number;
  count: number;
}

export async function fetchFormatErrors(): Promise<{ items: FormatFailure[] }> {
  return api.get<{ items: FormatFailure[] }>('/api/v1/i18n/format-errors');
}

/** A locked word in one language: `GET /i18n/locked`. */
export interface LockedWord {
  key: string;
  part: string;
  english: string;
  /** Locked outright: the language ships the word. */
  shipped: boolean;
  /** The word in this language: as it ships where it is locked, else what a person wrote here (null: nobody yet). */
  value: string | null;
  /** The word in one language that ships it, checked: a second model beside the English. */
  checked: { tag: string; name: string; value: string } | null;
}

export interface LockedWords {
  language: { tag: string; name: string };
  /** What a person types before a word is written; null where every word is locked outright. */
  sentence: string | null;
  words: LockedWord[];
}

/** The legal kit's words are kept under this scope, once for every app. */
export const KIT_LEGAL_SCOPE = 'kit:legal';

export async function fetchLockedWords(scope: string, locale: string): Promise<LockedWords> {
  return api.get<LockedWords>(`/api/v1/i18n/locked?scope=${encodeURIComponent(scope)}&locale=${encodeURIComponent(locale)}`);
}

export async function putLockedWord(input: { scope: string; locale: string; key: string; value: string; sentence: string }): Promise<{ ok: true; version: number }> {
  return api.put<{ ok: true; version: number }>('/api/v1/i18n/locked', input);
}

// --- every package's words: `/i18n/packages` ---------------------------------

/** One of the server's languages, as the package routes name it. */
export interface PackageLanguage {
  tag: string;
  /** The store's id: `pl_PL`. */
  locale: string;
  /** Its own name: `Polski`. */
  name: string;
  dir: 'ltr' | 'rtl';
  /** Its plural categories, from `Intl.PluralRules`. */
  plurals: string[];
}

export type PackageKind = 'core' | 'kit' | 'app' | 'addon' | 'skin' | 'site';
export type PackageStatus = 'ok' | 'no-folder' | 'broken-folder' | 'site' | 'uninstalled';

export interface PackageSummary {
  /** Null for a site: its words live in the site. */
  scope: string | null;
  kind: PackageKind;
  key: string;
  name: string;
  version: string | null;
  publisher: string | null;
  status: PackageStatus;
  /** Why a folder does not read. */
  problem: string | null;
  /** English word count; null when not readable. */
  words: number | null;
  installs: { install: string; name: string | null; connectionId: string | null }[];
  /** Tags, English first. */
  shippedLanguages: string[];
  /** An uninstalled package's words are kept until then (ms). */
  keptUntil: number | null;
  /** A skin: the app key it skins. */
  skinOf: string | null;
  site: { languages: string[]; pages: number } | null;
}

export interface LanguageCounts {
  tag: string;
  total: number;
  /** Shipped or edited, AI drafts included. */
  written: number;
  untranslated: number;
  englishChanged: number;
  /** Unapproved AI drafts. */
  aiDraft: number;
  locked: number;
  percent: number;
  aiPercent: number;
}

export type PackageGroupKind = 'core' | 'app' | 'addon' | 'skin' | 'site';

export interface PackagesMatrix {
  languages: PackageLanguage[];
  /** Always five, in this order: core, app, addon, skin, site. */
  groups: { kind: PackageGroupKind; packages: (PackageSummary & { languages: LanguageCounts[] })[] }[];
}

export interface PackagePage {
  package: PackageSummary;
  version: number;
  parts: { part: string; words: number }[];
  languages: (LanguageCounts & { locale: string; name: string; dir: 'ltr' | 'rtl'; room: { used: number; budget: number } })[];
  /** Every install (`''`) first. */
  installs: { install: string; name: string | null; connectionId: string | null; edits: number }[];
  englishChanged: { words: number; edits: number };
  /** Apps only. */
  templates: { emails: number; texts: number; edited: number } | null;
}

export type WordState = 'unused' | 'locked' | 'changed' | 'ai' | 'untranslated' | 'edited' | 'shipped';
export type WordFilter = 'all' | 'untranslated' | 'changed' | 'ai' | 'locked' | 'unused' | 'edited' | 'shipped';

export interface PersonRef {
  id: string;
  name: string;
}

export interface WordEdit {
  value: string;
  origin: string;
  /** `''` for every install, else the install's grant key. */
  install: string;
  /** The asked install's own row, not the every-install one. */
  own: boolean;
  by: PersonRef | null;
  at: number;
  runId: string | null;
  approvedBy: PersonRef | null;
  approvedAt: number | null;
  sourceText: string | null;
}

export interface PackageWord {
  part: string;
  key: string;
  english: string;
  /** A manifest label: its English is its key. */
  keyedByEnglish: boolean;
  /** What ships in this language. */
  shipped: string | null;
  edit: WordEdit | null;
  /** The first of: unused, locked, changed, ai, untranslated, edited, shipped. */
  state: WordState;
  states: WordState[];
  /** The language's categories when the word is a plural. */
  plural: string[] | null;
  accessibleName: boolean;
  lock: { kind: 'fixed' | 'package' | 'legal'; shipped: boolean } | null;
  unusedSince: number | null;
  deleteAt: number | null;
}

export interface PackageWords {
  scope: string;
  install: string;
  /** `pl_PL`. */
  locale: string;
  /** `pl-PL`. */
  tag: string;
  dir: 'ltr' | 'rtl';
  version: number;
  plural: 'pipe' | 'icu' | 'plain';
  parts: string[];
  /** After part and search, before the state filter; zeros kept. */
  counts: Record<WordFilter, number>;
  total: number;
  capped: boolean;
  items: PackageWord[];
  /** Unapproved drafts here, newest run first. */
  runs: { runId: string; drafts: number; startedAt: number | null }[];
}

export interface PackageWordsQuery {
  locale: string;
  install?: string | undefined;
  part?: string | undefined;
  q?: string | undefined;
  state?: WordFilter | undefined;
  offset?: number | undefined;
  limit?: number | undefined;
}

const packagePath = (scope: string): string => `/api/v1/i18n/packages/${encodeURIComponent(scope)}`;

export async function fetchPackages(): Promise<PackagesMatrix> {
  return api.get<PackagesMatrix>('/api/v1/i18n/packages');
}

export async function fetchPackage(scope: string): Promise<PackagePage> {
  return api.get<PackagePage>(packagePath(scope));
}

export async function fetchPackageWords(scope: string, query: PackageWordsQuery): Promise<PackageWords> {
  const params = new URLSearchParams({ locale: query.locale });
  if (query.install !== undefined) params.set('install', query.install);
  if (query.part !== undefined && query.part !== '') params.set('part', query.part);
  if (query.q !== undefined && query.q !== '') params.set('q', query.q);
  if (query.state !== undefined) params.set('state', query.state);
  if (query.offset !== undefined) params.set('offset', String(query.offset));
  if (query.limit !== undefined) params.set('limit', String(query.limit));
  return api.get<PackageWords>(`${packagePath(scope)}/words?${params.toString()}`);
}

export interface WordWriteResult {
  ok: true;
  version: number;
  row: PackageWord | null;
}

/** A pipe plural is sent joined, one form per category. Not for the core: its words go through `PUT /i18n/keys`. */
export async function putPackageWord(scope: string, input: { install: string; locale: string; part: string; key: string; value: string }): Promise<WordWriteResult> {
  return api.put<WordWriteResult>(`${packagePath(scope)}/words`, input);
}

/** Back to what ships; on a word no longer used, deletes it now. */
export async function resetPackageWord(scope: string, input: { install: string; locale: string; part: string; key: string }): Promise<WordWriteResult> {
  const params = new URLSearchParams(input);
  return api.delete<WordWriteResult>(`${packagePath(scope)}/words?${params.toString()}`);
}

/** "Still right": the edit stands for the new English. `install` is the edit's own. */
export async function confirmPackageWord(scope: string, input: { install: string; locale: string; part: string; key: string }): Promise<WordWriteResult> {
  return api.post<WordWriteResult>(`${packagePath(scope)}/still-right`, input);
}

export interface CopyToEveryInstallResult {
  ok: true;
  preview: boolean;
  version: number;
  copied: number;
  /** Every-install edits it replaces. */
  replaced: number;
  languages: { locale: string; tag: string; words: number; replaces: number }[];
}

export async function copyToEveryInstall(scope: string, input: { install: string; locale?: string; word?: { part: string; key: string } }, preview: boolean): Promise<CopyToEveryInstallResult> {
  return api.post<CopyToEveryInstallResult>(`${packagePath(scope)}/copy-to-every-install${preview ? '?preview=1' : ''}`, input);
}

/** Exactly one of `keys`, `runId` or `all`. */
export type ApproveWhich = { keys: { part: string; key: string }[] } | { runId: string } | { all: true };

export async function approveDrafts(input: { scope: string; install: string; locale: string } & ApproveWhich): Promise<{ ok: true; version: number; approved: number }> {
  return api.post<{ ok: true; version: number; approved: number }>('/api/v1/i18n/approve', input);
}

// --- export, import, copy from another language -----------------------------

export interface WordsFile {
  formatVersion: 1 | 2;
  scope?: string;
  package?: { kind: string; key: string; version: string };
  locale?: string;
  exportedKeys?: number;
  entries: Record<string, Record<string, string>>;
}

/** One language's words of a package (the core's when no scope), as a file of format 2. */
export async function exportWords(locale: string, scope?: string, install?: string): Promise<WordsFile> {
  const params = new URLSearchParams();
  if (scope !== undefined) params.set('scope', scope);
  if (install !== undefined && install !== '') params.set('install', install);
  const query = params.toString();
  return api.get<WordsFile>(`/api/v1/i18n/export/${encodeURIComponent(locale)}${query === '' ? '' : `?${query}`}`);
}

export interface ImportResult {
  ok: true;
  version: number;
  written: number;
  rejected: { namespace: string; key: string; reason: string }[];
  sensitiveCount: number;
}

/** The core's words from a file. */
export async function importWords(locale: string, file: WordsFile, includeSensitive: boolean): Promise<ImportResult> {
  return api.post<ImportResult>(`/api/v1/i18n/import/${encodeURIComponent(locale)}?includeSensitive=${includeSensitive ? 'true' : 'false'}`, file);
}

export interface CopyWordsResult {
  ok: true;
  version: number;
  written: number;
  skipped: number;
  rejected: { namespace: string; key: string; reason: string }[];
}

/** The core's words another language has that this one does not. */
export async function copyWordsFrom(locale: string, input: { from: string; overwrite: boolean }): Promise<CopyWordsResult> {
  return api.post<CopyWordsResult>(`/api/v1/i18n/copy/${encodeURIComponent(locale)}`, input);
}
