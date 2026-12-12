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

// --- Export for Adminium -------------------------------------------------------

export type ExportFlagKind = 'business' | 'legal' | 'person' | 'email' | 'url' | 'price' | 'phone';
export type ExportOrigin = 'person' | 'ai' | 'import' | 'accepted';

export interface ExportFlag {
  kind: ExportFlagKind;
  /** The fragment: `text.slice(start, end)`. */
  start: number;
  end: number;
  text: string;
  /** The name it matched, when the server knows it. */
  source: string | null;
}

export interface ExportCandidate {
  part: string;
  key: string;
  english: string;
  text: string;
  origin: ExportOrigin;
  approved: boolean;
  by: { id: string; name: string | null } | null;
  at: number;
  flags: ExportFlag[];
  ticked: boolean;
  why: 'flagged' | 'imported' | 'ai-draft' | null;
}

export interface ExportPreview {
  preview: true;
  package: { kind: 'core' | 'app' | 'addon'; key: string; name: string; version: string };
  language: { tag: string; locale: string; name: string; dir: 'ltr' | 'rtl' };
  fileName: string;
  counts: { differ: number; ticked: number; flagged: number; imported: number; aiDrafts: number };
  items: ExportCandidate[];
  never: {
    locked: number;
    renames: number;
    templates: number;
    ownInstall: { words: number; installs: { install: string; name: string | null; words: number }[] };
    instance: number;
    sites: number;
  };
}

/** `adminium-words/1`: what the saved file holds. */
export interface AdminiumWordsFile {
  format: 'adminium-words/1';
  package: { kind: 'core' | 'app' | 'addon'; key: string; version: string };
  language: string;
  fluent: boolean;
  entries: { part: string; key: string; text: string; origin: ExportOrigin; english: string }[];
}

export interface ExportResult {
  preview: false;
  fileName: string;
  words: number;
  file: AdminiumWordsFile;
}

export async function previewExportForAdminium(scope: string, locale: string): Promise<ExportPreview> {
  return api.post<ExportPreview>('/api/v1/i18n/export-for-adminium?preview=1', { scope, locale });
}

export async function exportForAdminium(input: { scope: string; locale: string; keys: { part: string; key: string }[]; fluent: boolean }): Promise<ExportResult> {
  return api.post<ExportResult>('/api/v1/i18n/export-for-adminium', input);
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

// --- Fill with AI: `/i18n/fill`, `/i18n/runs`, `/i18n/ai` ---------------------
// SYNC NOTE: mirrors the fill schemas in `apps/server/src/routes/i18n/schema.ts`.

export interface FillTerms {
  /** Kept as they are, untranslated. */
  keep: string[];
  /** Always translated one way. */
  map: { from: string; to: string }[];
}

export interface FillBody {
  scope: string;
  install?: string;
  /** A tag or the store's form. */
  locale: string;
  /** The parts to fill; every part when left out. */
  parts?: string[];
  terms?: FillTerms;
  /** Needs "Run AI assist", as do `model` and a cap past the person's limit. */
  connectionId?: string;
  model?: string;
  capTokens?: number;
}

/** A listed model's price: "about $0.62 · Claude Fable 5.2 list price on <date>". */
export interface AboutPrice {
  usd: number;
  model: string;
  name: string;
  inPerMillion: number;
  outPerMillion: number;
  /** `YYYY-MM-DD`. */
  listPriceOn: string;
}

export type NoAiConnection = 'no-provider' | 'network-disabled';

export interface FillEstimate {
  scope: string;
  install: string;
  locale: string;
  tag: string;
  language: string;
  connection: { id: string; provider: string; model: string | null; operator: boolean } | null;
  /** Why no AI can be called here, or null. */
  noConnection: string | null;
  mayChoose: boolean;
  /** The per-run limit of a person who may not choose; null for one who may. */
  limit: number | null;
  /** The untranslated words per part, before the parts are picked. */
  parts: { part: string; words: number }[];
  leftAlone: { locked: number; drafts: number; people: number; shipped: number };
  terms: FillTerms;
  words: number;
  batches: number;
  tokensIn: number;
  tokensOut: number;
  /** The room the model is given to think, at most, across the batches. */
  thinking: number;
  /** Only for a listed model. */
  price: AboutPrice | null;
  /** `overspend`: the largest batch's reservation, by which a run may pass its cap. */
  cap: { tokens: number; suggested: number; overspend: number; overLimit: boolean };
  checks: {
    room: { ok: boolean; usedBytes: number; budgetBytes: number; expectedBytes: number };
    allowance: { ok: boolean; operator: boolean; left: number | null };
    drafts: { shown: boolean };
  };
}

export type FillRunStatus = 'queued' | 'running' | 'paused' | 'done' | 'cancelled' | 'failed' | 'undone';

export interface FillNeed {
  part: string;
  key: string;
  english: string;
  /** The AI's text, not written. */
  text: string;
  problems: string[];
  suggestion: { text: string; problems: string[]; at: number } | null;
  /** Somebody wrote the word since. */
  resolved: boolean;
}

export interface FillRun {
  id: string;
  scope: string;
  install: string;
  locale: string;
  tag: string;
  status: FillRunStatus;
  /** Why a paused run stopped by itself; null when a person paused it. */
  stopped: 'cap' | 'allowance' | 'room' | null;
  connectionId: string | null;
  model: string | null;
  capTokens: number;
  reservedTokens: number;
  spentIn: number;
  spentOut: number;
  price: AboutPrice | null;
  parts: string[];
  terms: FillTerms;
  total: number;
  written: number;
  left: number;
  skipped: number;
  batches: number;
  /** Its drafts nobody approved yet. */
  drafts: number;
  needYou: FillNeed[];
  failed: { part: string; key: string; why: string }[];
  waitUntil: number | null;
  error: string | null;
  undone: { at: number; removed: number; approvedKept: number; personKept: number } | null;
  startedBy: { id: string; name: string | null } | null;
  createdAt: number;
  updatedAt: number;
  finishedAt: number | null;
}

export interface FillSuggestion {
  part: string;
  key: string;
  english: string;
  text: string;
  problems: string[];
}

export interface AiTranslationState {
  connection: { id: string; provider: string; model: string | null } | null;
  noConnection: string | null;
  /** Holds "Fill translations with AI". */
  mayFill: boolean;
  /** Holds "Run AI assist" too: may choose the connection, the model and the cap. */
  mayChoose: boolean;
  limit: number | null;
  languages: { locale: string; tag: string; showDrafts: boolean; hiddenDrafts: number }[];
}

export interface AiRunLimits {
  /** What a role with no limit of its own may spend in one run. */
  default: number;
  roles: { id: string; name: string; slug: string; tokens: number | null; fills: boolean; chooses: boolean }[];
}

const runPath = (id: string): string => `/api/v1/i18n/runs/${encodeURIComponent(id)}`;

export async function estimateFill(body: FillBody): Promise<FillEstimate> {
  return api.post<FillEstimate>('/api/v1/i18n/fill/estimate', body);
}

export async function startFill(body: FillBody): Promise<FillRun> {
  return api.post<FillRun>('/api/v1/i18n/fill', body);
}

/** A language's runs of a package, the newest first. */
export async function fetchRuns(query: { scope: string; install: string; locale: string }): Promise<{ items: FillRun[] }> {
  return api.get<{ items: FillRun[] }>(`/api/v1/i18n/runs?${new URLSearchParams(query).toString()}`);
}

export async function fetchRun(id: string): Promise<FillRun> {
  return api.get<FillRun>(runPath(id));
}

/** After the batch in hand. */
export async function pauseRun(id: string): Promise<FillRun> {
  return api.post<FillRun>(`${runPath(id)}/pause`);
}

export async function resumeRun(id: string, capTokens?: number): Promise<FillRun> {
  return api.post<FillRun>(`${runPath(id)}/resume`, capTokens === undefined ? {} : { capTokens });
}

/** Stops for good; its drafts stay. */
export async function cancelRun(id: string): Promise<FillRun> {
  return api.post<FillRun>(`${runPath(id)}/cancel`);
}

/** Stops it first, then takes its drafts away, but not approved ones nor a person's. */
export async function undoRun(id: string): Promise<FillRun & { stoppedFirst: boolean }> {
  return api.post<FillRun & { stoppedFirst: boolean }>(`${runPath(id)}/undo`);
}

/** "Suggest again": writes nothing. */
export async function suggestAgain(id: string, input: { part: string; key: string; rejected?: string; reason?: string }): Promise<FillSuggestion> {
  return api.post<FillSuggestion>(`${runPath(id)}/suggest`, input);
}

/** "Try these again": every failed word, or the named ones. */
export async function retryRun(id: string, keys?: { part: string; key: string }[]): Promise<FillRun> {
  return api.post<FillRun>(`${runPath(id)}/retry`, keys === undefined ? {} : { keys });
}

export async function fetchAiTranslationState(): Promise<AiTranslationState> {
  return api.get<AiTranslationState>('/api/v1/i18n/ai');
}

/** "Show AI drafts to customers" for one language. */
export async function putAiDrafts(input: { locale: string; show: boolean }): Promise<{ ok: true; locale: string; show: boolean; hiddenDrafts: number; version: number }> {
  return api.put<{ ok: true; locale: string; show: boolean; hiddenDrafts: number; version: number }>('/api/v1/i18n/ai/drafts', input);
}

export async function fetchAiRunLimits(): Promise<AiRunLimits> {
  return api.get<AiRunLimits>('/api/v1/i18n/ai/limits');
}

/** `null` clears the role's own limit. */
export async function putAiRunLimit(roleId: string, tokens: number | null): Promise<AiRunLimits> {
  return api.put<AiRunLimits>(`/api/v1/i18n/ai/limits/${encodeURIComponent(roleId)}`, { tokens });
}

/** The AI connections a fill may choose from (`GET /llm/connections`, "Run AI assist" only). */
export interface AiConnectionChoice {
  id: string;
  provider: string;
  source: 'database' | 'environment';
  model: string | null;
}

export async function fetchAiConnections(): Promise<{ connections: AiConnectionChoice[] }> {
  return api.get<{ connections: AiConnectionChoice[] }>('/api/v1/llm/connections');
}

export async function fetchAiModels(connectionId: string): Promise<{ models: { id: string; label: string }[] }> {
  return api.get<{ models: { id: string; label: string }[] }>(`/api/v1/llm/connections/${encodeURIComponent(connectionId)}/models`);
}
