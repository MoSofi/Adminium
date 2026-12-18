// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Legal texts page's API client: the matrix of every scope this person
 * may write, one scope's texts (the server's set or one install's), its
 * drafts, "use this server's text", publishing, its versions, an install's
 * business identity, and what each install still needs. Mirrors
 * `apps/server/src/routes/legal/index.ts` (copied-mirror convention: change
 * both together).
 *
 * An install is named by its address (`shop`, `shop~b`) in the path and by
 * its install id in the install header, so two copies of one app are never
 * mistaken for each other.
 */
import { queryOptions } from '@tanstack/react-query';

import { api, installOptions } from '../../app/api.js';

/** The four texts, in the order every screen lists them. */
export const LEGAL_KINDS = ['legal_notice', 'privacy', 'terms', 'withdrawal_info', 'accessibility'] as const;
export type LegalKind = (typeof LEGAL_KINDS)[number];
/** The kinds the server keeps a text of, and an install may take from it. */
export const SERVER_LEGAL_KINDS = ['legal_notice', 'privacy'] as const satisfies readonly LegalKind[];
export const isServerKind = (kind: LegalKind): boolean => (SERVER_LEGAL_KINDS as readonly LegalKind[]).includes(kind);
export const isLegalKind = (value: unknown): value is LegalKind => typeof value === 'string' && (LEGAL_KINDS as readonly string[]).includes(value);

/** The server's own scope's name in the page's address (`?scope=server`). */
export const SERVER_SCOPE = 'server';

// --- the matrix -------------------------------------------------------------------

export interface MatrixServerKind {
  kind: LegalKind;
  state: 'own' | 'empty';
  changed: boolean;
  /** The addresses of the installs that show this text. */
  followedBy: string[];
}

export interface MatrixInstallKind {
  kind: LegalKind;
  /** "Own, version N" / "Server's, version N" (N the install's number) / empty. */
  state: 'own' | 'server' | 'empty';
  followsServer: boolean;
  changed: boolean;
  needed: boolean;
}

export interface MatrixInstall {
  /** The install's id: its scope. */
  scope: string;
  key: string;
  address: string;
  name: string;
  connectionId: string | null;
  /** Whether the running version of the app reads these texts. */
  reads: boolean;
  number: number | null;
  publishedAt: number | null;
  kinds: MatrixInstallKind[];
  identityNamed: boolean;
}

export interface LegalMatrix {
  /** The server's set; absent for someone who may not write it. */
  server?: { number: number | null; publishedAt: number | null; kinds: MatrixServerKind[] } | undefined;
  installs: MatrixInstall[];
}

export const LEGAL_QUERY_KEY = ['legal'] as const;
export const LEGAL_MATRIX_QUERY_KEY = ['legal', 'matrix'] as const;

export function legalMatrixQuery() {
  return queryOptions({
    queryKey: LEGAL_MATRIX_QUERY_KEY,
    queryFn: async () => (await api.get<{ data: LegalMatrix }>('/api/v1/legal')).data,
  });
}

// --- what each install still needs -------------------------------------------------

export interface LegalNeeds {
  scope: string;
  key: string;
  address: string;
  name: string;
  number: number | null;
  /** Whether the app sells to consumers in the EU, as its settings say; null: not known (the EU texts count as needed). */
  eu: boolean | null;
  /** The needed kinds with no text. */
  missing: LegalKind[];
  /** Nothing names the business the customers deal with. */
  identityMissing: boolean;
  /** Copying the texts an earlier version of the app kept failed last time (it is tried again on the next update). An older server says nothing. */
  importFailed?: boolean | undefined;
}

export const LEGAL_NEEDS_QUERY_KEY = ['legal', 'needs'] as const;

export function legalNeedsQuery() {
  return queryOptions({
    queryKey: LEGAL_NEEDS_QUERY_KEY,
    queryFn: async () => (await api.get<{ data: { installs: LegalNeeds[] } }>('/api/v1/legal/needs')).data.installs,
  });
}

// --- one scope's texts -------------------------------------------------------------

export interface KindState {
  kind: LegalKind;
  /** What the newest version shows; null when it has none. */
  published: string | null;
  /** Whose that text is. */
  source: 'own' | 'server' | null;
  fromServerNumber: number | null;
  /** The language the shown text was published in; null when none was picked. */
  publishedLanguage: string | null;
  /** The language the draft is written in (with no draft, the shown text's); null: none picked, the server's own stands in. */
  language: string | null;
  /** The text being written; null when there is no draft (the shown text is the draft). */
  draft: string | null;
  changed: boolean;
  followsServer: boolean;
  /** For a kind the install may take from the server: the server's newest text of it, and that version's number. */
  server: { number: number; body: string } | null;
}

export interface ScopeState {
  scope: string;
  number: number | null;
  publishedAt: number | null;
  /** The number "Publish as version N" names. */
  next: number;
  kinds: KindState[];
}

export interface LegalIdentity {
  name?: string | undefined;
  address?: string | undefined;
  email?: string | undefined;
  phone?: string | undefined;
  representative?: string | undefined;
  vatId?: string | undefined;
  register?: string | undefined;
  profession?: { title?: string | undefined; chamber?: string | undefined; state?: string | undefined; rulesUrl?: string | undefined } | undefined;
}

export interface IdentityView {
  /** What the customers read now; null when nothing names the business. */
  identity: LegalIdentity | null;
  /** `studio`: written here; `app`: read from the app's own settings; null: none. */
  source: 'studio' | 'app' | null;
  /** What was written here (null: nothing). */
  written: LegalIdentity | null;
}

export interface InstallState extends ScopeState {
  key: string;
  address: string;
  name: string;
  reads: boolean;
  identity: IdentityView;
  needs: LegalNeeds | null;
  /** How copying the app's earlier texts went; null when the app names none or it was never tried. An older server says nothing. */
  import?: LegalImport | null | undefined;
}

export interface LegalImport {
  state: 'done' | 'failed';
  /** `published`: versions made; `drafts`: the install had versions of its own, so they became drafts; `nothing`: there was no text. */
  outcome: 'published' | 'drafts' | 'nothing' | null;
  versions: number;
  error: string | null;
  triedAt: number;
}

/** Where one scope's routes live: the server's, or one install's by its address and id. */
export type ScopeRef = { kind: 'server' } | { kind: 'install'; address: string; installId: string };

const base = (ref: ScopeRef): string => (ref.kind === 'server' ? '/api/v1/legal/server' : `/api/v1/legal/apps/${encodeURIComponent(ref.address)}`);
const opts = (ref: ScopeRef) => (ref.kind === 'server' ? undefined : installOptions(ref.installId));

export const scopeQueryKey = (ref: ScopeRef) => ['legal', 'scope', ref.kind === 'server' ? SERVER_SCOPE : ref.installId] as const;

export function scopeQuery(ref: ScopeRef) {
  return queryOptions({
    queryKey: scopeQueryKey(ref),
    queryFn: async (): Promise<ScopeState | InstallState> => (await api.get<{ data: ScopeState | InstallState }>(base(ref), opts(ref))).data,
  });
}

/** Save a kind's draft: its text and the language it is written in (null: none, the server's own stands in). */
export async function saveDraft(
  ref: ScopeRef,
  kind: LegalKind,
  body: string,
  language: string | null,
): Promise<{ kind: LegalKind; body: string | null; followsServer: boolean; language: string | null; updatedAt: number }> {
  return (await api.put<{ data: { kind: LegalKind; body: string | null; followsServer: boolean; language: string | null; updatedAt: number } }>(`${base(ref)}/drafts/${kind}`, { body, language }, opts(ref))).data;
}

export async function setFollows(ref: Extract<ScopeRef, { kind: 'install' }>, kind: LegalKind, follows: boolean): Promise<{ kind: LegalKind; follows: boolean; number: number | null }> {
  return (await api.put<{ data: { kind: LegalKind; follows: boolean; number: number | null } }>(`${base(ref)}/follow/${kind}`, { follows }, opts(ref))).data;
}

export async function publish(ref: ScopeRef, expect: number): Promise<{ number: number; copies?: { scope: string; number: number }[] | undefined }> {
  return (await api.post<{ data: { number: number; copies?: { scope: string; number: number }[] } }>(`${base(ref)}/publish`, { expect }, opts(ref))).data;
}

// --- versions ----------------------------------------------------------------------

export type VersionCause = 'publish' | 'server' | 'follow' | 'import';

export interface VersionSummary {
  number: number;
  cause: VersionCause;
  publishedAt: number;
  publishedByName: string | null;
  kinds: { kind: LegalKind; fromServerNumber: number | null }[];
}

export interface VersionWhole {
  number: number;
  cause: VersionCause;
  publishedAt: number;
  publishedByName: string | null;
  texts: { kind: LegalKind; body: string; fromServerNumber: number | null; language: string | null }[];
}

export function versionsQuery(ref: ScopeRef) {
  return queryOptions({
    queryKey: [...scopeQueryKey(ref), 'versions'] as const,
    queryFn: async () => (await api.get<{ data: { versions: VersionSummary[] } }>(`${base(ref)}/versions`, opts(ref))).data.versions,
  });
}

export function versionQuery(ref: ScopeRef, number: number) {
  return queryOptions({
    queryKey: [...scopeQueryKey(ref), 'versions', number] as const,
    queryFn: async () => (await api.get<{ data: VersionWhole }>(`${base(ref)}/versions/${String(number)}`, opts(ref))).data,
    // A published version never changes.
    staleTime: Number.POSITIVE_INFINITY,
  });
}

// --- the business identity ---------------------------------------------------------

export interface IdentityInput {
  name: string;
  address?: string;
  email?: string;
  phone?: string;
  representative?: string;
  vatId?: string;
  register?: string;
  profession?: { title?: string; chamber?: string; state?: string; rulesUrl?: string };
}

export async function putIdentity(ref: Extract<ScopeRef, { kind: 'install' }>, body: IdentityInput): Promise<IdentityView> {
  return (await api.put<{ data: IdentityView }>(`${base(ref)}/identity`, body, opts(ref))).data;
}
