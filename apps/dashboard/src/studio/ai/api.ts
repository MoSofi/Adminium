// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Studio AI (LLM-assist) API client — one typed wrapper over the `/api/v1/llm/*`
 * routes that every Batch-4 AI surface (Settings → AI, the connect-wizard
 * enrichment step, the review-diff screen) imports, so no screen re-derives
 * request/response shapes.
 *
 * The types mirror the server Zod schemas in
 * `apps/server/src/routes/llm/schema.ts` — the copied-mirror convention (as in
 * `studio/api.ts`): change both together. The dashboard cannot import
 * `@adminium/llm` (`dependency-cruiser`), so the LLM contract shapes are
 * duplicated structurally here.
 *
 * The API key is WRITE-ONLY: `putConfig` sends it, but no reply ever carries it —
 * `getConfig` returns `apiKeySet` + `apiKeyLast4` only.
 */

import { api } from '../../app/api.js';

// ─── Shared vocabularies ─────────────────────────────────────────────────────

export type LlmProvider = 'anthropic' | 'openai' | 'openai-compatible' | 'ollama' | 'adminium-managed';

export type LlmLocale = 'en_US' | 'de_DE' | 'ar_EG' | 'zh_CN' | 'zh_TW' | 'cs_CZ' | 'da_DK' | 'fr_FR';

export type LlmSection =
  | 'labels'
  | 'groups'
  | 'enums'
  | 'relations'
  | 'keys'
  | 'templates'
  | 'widgets'
  | 'pii'
  | 'icons'
  | 'microcopy';

export type LlmSampling = { maxValuesPerColumn: number } | null;

export type LlmRunMode = 'provider' | 'byo';

export type LlmRunStatus =
  | 'draft'
  | 'running'
  | 'awaiting_response'
  | 'validated'
  | 'applied'
  | 'partially_applied'
  | 'failed'
  | 'discarded';

export type LlmValidationStatus = 'pending' | 'valid' | 'partial' | 'invalid';

// ─── Config ──────────────────────────────────────────────────────────────────

/** `GET /config` — provider config with the key redacted to presence + last-4. */
export interface LlmConfig {
  provider: LlmProvider | null;
  model: string | null;
  baseUrl: string | null;
  maxOutputTokens: number | null;
  apiKeySet: boolean;
  /** The last 4 chars of the stored key, or `null` when unset (never the key). */
  apiKeyLast4: string | null;
  /** What the page assistant is called wherever it introduces itself. */
  assistantName: string;
  /** Whether its tools may read masked rows from a connection at all. */
  assistantRowData: boolean;
  /**
   * What the operator has set (trial mode): a typed address, and the providers
   * reached at one. Locked, the form shows them read-only. Absent from an older server.
   */
  locks?: { baseUrl: { allowed: boolean; reason: string | null }; customProviders: { allowed: boolean; reason: string | null } };
  /**
   * What the server's environment names (`ADMINIUM_AI_*`): `selected` is `<provider>/<model>`, and
   * `inUse` is true when nothing is saved here and that model is the one in use. Absent from an older server.
   */
  environment?: { selected: string | null; inUse: boolean };
}

/**
 * `PUT /config` body. `apiKey` is write-only: omit it to keep the existing key,
 * pass an empty string to clear it, pass a value to replace it.
 */
export interface LlmConfigInput {
  provider: LlmProvider | null;
  model?: string | null;
  baseUrl?: string | null;
  apiKey?: string;
  maxOutputTokens?: number | null;
  /**
   * The two assistant fields are OMITTED MEANS KEEP. That is what lets the
   * provider form — which is also the connect wizard's inline panel — go on
   * sending the body it sends today without renaming the assistant or
   * switching its row-data policy back to the default every time somebody
   * saves a model.
   */
  assistantName?: string;
  assistantRowData?: boolean;
}

/** `POST /config/test` — provider `test()` ping outcome (never the key). */
export interface LlmConfigTestResult {
  ok: boolean;
  model: string | null;
  latencyMs: number | null;
  error: { code: string; message: string } | null;
}

/** `POST /config/assistant-test` — whether the saved model can run the assistant. */
export interface LlmAssistantTestResult {
  ok: boolean;
  model: string | null;
  /** Provider calls the test made. */
  rounds: number;
  latencyMs: number;
  /** Why it did not pass, as a kind this page words. */
  failure: 'format' | 'no-tool' | 'wrong-value' | 'provider' | null;
  /** The provider's own sentence when the provider is what failed. */
  message: string | null;
  /** The provider failure's own code, when it gave one. */
  code?: string | null;
}

/** The four switches on what the assistant may do beyond reading. */
export interface AssistantAbilities {
  create: boolean;
  change: boolean;
  send: boolean;
  delete: boolean;
}

/** `GET` / `PUT /assistant/settings` — what the assistant may do and use, and today's use. */
export interface AssistantSettings {
  /** Tokens a person may use in a UTC day; 0 means no limit. */
  dailyTokens: number;
  abilities: AssistantAbilities;
  /** The most rows one confirmation may write, and the most that may be set to. */
  maxRows: number;
  maxRowsCeiling: number;
  /** Whether the assistant's button is put on an app's own staff address. */
  staffAddresses: boolean;
  /** Voice: speaking to the assistant, the minutes a person may in a day (0 = no limit), reading aloud, and who writes a recording down here. */
  voice: { input: boolean; dailyMinutes: number; output: boolean; writtenBy: 'provider' | 'browser' };
  /** Pictures made with AI in the Designer: a person's day, everybody's, a chat turn's. 0 turns each off. */
  pictures: { perDay: number; perDayAll: number; perTurn: number };
  today: {
    day: string;
    /** The instant the day's use starts again (epoch ms). */
    resetsAt: number;
    people: { userId: string; name: string; tokens: number; turns: number }[];
  };
  /** The roles that may use the assistant. */
  roles: { id: string; name: string }[];
}

export interface LlmModelInfo {
  id: string;
  label: string;
  /** True for a model its provider runs somewhere else: what it reads leaves this machine. */
  remote?: boolean;
}

/** `GET /models` — the active provider's models + whether they are live or static. */
export interface LlmModelsResult {
  models: LlmModelInfo[];
  source: 'live' | 'static';
}

// ─── Runs ────────────────────────────────────────────────────────────────────

/** Run summary DTO (omits the heavy prompt/response blobs). */
export interface LlmRunDto {
  id: string;
  connectionId: string;
  snapshotId: string;
  mode: LlmRunMode;
  /** NULL for BYO runs (telemetry-free guarantee). */
  provider: string | null;
  model: string | null;
  promptVersion: string;
  status: LlmRunStatus;
  validationStatus: LlmValidationStatus;
  sections: string[] | null;
  locales: string[] | null;
  sampling: LlmSampling;
  chunksTotal: number;
  chunksReceived: number;
  tokensIn: number | null;
  tokensOut: number | null;
  durationMs: number | null;
  appliedBy: string | null;
  appliedAt: number | null;
  createdBy: string | null;
  createdAt: number;
}

/** One validation failure — `message` renders verbatim in the paste UI. */
export interface LlmValidationError {
  code: string;
  severity: 'fatal' | 'item' | 'warning';
  /** JSON path into the response; `''` = the whole document. */
  path: string;
  message: string;
  hint?: string;
  suggestionId?: string;
}

/**
 * A provider transport/config failure recorded on a failed run — no `severity`,
 * no `path`, because nothing was validated: nothing came back. This is what a
 * failed DIRECT run stores (bad key, timeout, rate limit, rejected parameter),
 * so it is the shape the failure message on screen usually comes from.
 */
export interface LlmProviderRunError {
  kind: 'provider';
  provider: string;
  /** `auth` / `timeout` / `rate_limit` / `http` / `config` / … */
  code: string;
  message: string;
}

/** One entry of a run's `validationErrors`, which holds either shape. */
export type LlmRunError = LlmProviderRunError | LlmValidationError;

export function isProviderRunError(error: LlmRunError): error is LlmProviderRunError {
  return 'kind' in error && error.kind === 'provider';
}

/** Accepted/rejected suggestion-id lists persisted on a reviewed run. */
export interface LlmRunReview {
  accepted: string[];
  rejected: string[];
}

/** Run detail DTO — the summary plus the validation errors + review lists. */
export interface LlmRunDetail extends LlmRunDto {
  validationErrors: LlmRunError[] | null;
  review: LlmRunReview | null;
}

/** One re-downloadable prompt chunk (the flattened BYO document). */
export interface LlmPromptChunk {
  index: number;
  total: number;
  byo: string;
}

/** `POST /runs` body. */
export interface CreateRunInput {
  connectionId: string;
  /** `provider` = direct API path, `byo` = copy-paste round-trip. */
  path: LlmRunMode;
  /** Empty/absent ⇒ all ten sections. */
  sections?: LlmSection[];
  /** Requested locales; `en_US` is enforced server-side. Default `['en_US']`. */
  locales?: LlmLocale[];
  sampling?: LlmSampling;
}

/** `POST /runs` reply — the created run plus its prompt artifact. */
export interface CreateRunResult {
  run: LlmRunDto;
  prompt: {
    promptVersion: string;
    tokenEstimate: number;
    chunks: LlmPromptChunk[];
  };
}

/** `POST /runs/:id/response` body — a pasted BYO chunk. */
export interface RunResponseInput {
  /** 1-based chunk index (unchunked runs omit it). */
  chunkIndex?: number;
  text: string;
}

/** `POST /runs/:id/response` reply — the run plus the full validation result. */
export interface RunResponseResult {
  run: LlmRunDetail;
  validation: {
    /** True iff no fatal error stopped the pipeline (a cleaned response exists). */
    ok: boolean;
    errors: LlmValidationError[];
    warnings: LlmValidationError[];
  };
}

/** `GET /runs/:id/prompt` reply. */
export interface RunPromptResult {
  promptVersion: string;
  chunks: LlmPromptChunk[];
}

export type SuggestionStatus =
  | 'agree'
  | 'conflict'
  | 'llm-new'
  | 'heuristic-only'
  | 'rejects-heuristic'
  | 'user-locked';

/** One reviewed suggestion diff row. */
export interface SuggestionDiff {
  id: string;
  category: string;
  table?: string;
  status: SuggestionStatus;
  llmValue: unknown;
  heuristicValue: unknown;
  currentValue?: unknown;
  confidence: number;
  reason?: string;
}

/** `POST /runs/:id/apply` reply. */
export interface RunApplyResult {
  run: LlmRunDto;
  /** True when some actionable suggestion was rejected → `partially_applied`. */
  partial: boolean;
  counts: { overrides: number; pages: number; navGroupUpdates: number };
  review: LlmRunReview;
  /**
   * Single-use undo token backing the success-toast Undo action; `null` when
   * the apply wrote nothing to revert.
   */
  undoToken: string | null;
}

/** `POST /runs/:id/undo/:token` reply — the reverted write counts. */
export interface RunUndoResult {
  overrides: number;
  pages: number;
}

const BASE = '/api/v1/llm';
const enc = encodeURIComponent;

export const aiApi = {
  // ── Config ──────────────────────────────────────────────────────────────────
  /** Provider config; the key is redacted to `apiKeySet` + `apiKeyLast4`. */
  getConfig: () => api.get<LlmConfig>(`${BASE}/config`),

  /** Store provider/model/baseUrl/maxOutputTokens; encrypts the api key at rest. */
  putConfig: (input: LlmConfigInput) => api.put<LlmConfig>(`${BASE}/config`, input),

  /** Ping the active provider (`test()`); never echoes the key. */
  testConfig: () => api.post<LlmConfigTestResult>(`${BASE}/config/test`),

  /** The assistant's allowance and today's use. Needs the settings permission, not the model's. */
  getAssistantSettings: () => api.get<AssistantSettings>('/api/v1/assistant/settings'),
  /** Each field is its own decision: what is left out is left as it is. */
  putAssistantSettings: (body: { dailyTokens?: number; abilities?: Partial<AssistantAbilities>; maxRows?: number; staffAddresses?: boolean; voice?: { input?: boolean; dailyMinutes?: number; output?: boolean }; pictures?: { perDay?: number; perDayAll?: number; perTurn?: number } }) =>
    api.put<AssistantSettings>('/api/v1/assistant/settings', body),

  /** One small turn in the assistant's reply format, with one tool: can the saved model run it? */
  testAssistant: () => api.post<LlmAssistantTestResult>(`${BASE}/config/assistant-test`),

  /** Model list for the active provider (live, with a static fallback). */
  listModels: () => api.get<LlmModelsResult>(`${BASE}/models`),

  // ── Runs ─────────────────────────────────────────────────────────────────────
  /** Build a prompt against the connection's latest snapshot → run + artifact. */
  createRun: (input: CreateRunInput) => api.post<CreateRunResult>(`${BASE}/runs`, input),

  /** Direct path: enqueue the `llm-run` job; progress rides the jobs channel. */
  executeRun: (id: string) => api.post<{ jobId: string }>(`${BASE}/runs/${enc(id)}/execute`),

  /** BYO paste: submit a chunk's response text → validation result. */
  postResponse: (id: string, input: RunResponseInput) =>
    api.post<RunResponseResult>(`${BASE}/runs/${enc(id)}/response`, input),

  /** Run history for a connection (newest first). */
  listRuns: async (connectionId: string) =>
    (await api.get<{ runs: LlmRunDto[] }>(`${BASE}/runs?connectionId=${enc(connectionId)}`)).runs,

  /** Run detail incl. validation errors + review lists. */
  getRun: (id: string) => api.get<LlmRunDetail>(`${BASE}/runs/${enc(id)}`),

  /** Re-download the prompt file(s) for a run. */
  getPrompt: (id: string) => api.get<RunPromptResult>(`${BASE}/runs/${enc(id)}/prompt`),

  /** The reviewed diff against the heuristic baseline. */
  getDiff: async (id: string) =>
    (await api.get<{ diff: SuggestionDiff[] }>(`${BASE}/runs/${enc(id)}/diff`)).diff,

  /** Apply the accepted suggestion ids in one transaction. */
  applyRun: (id: string, accepted: string[]) =>
    api.post<RunApplyResult>(`${BASE}/runs/${enc(id)}/apply`, { accepted }),

  /** Revert exactly one apply within the toast window (single-use token). */
  undoApply: (id: string, token: string) =>
    api.post<RunUndoResult>(`${BASE}/runs/${enc(id)}/undo/${enc(token)}`),
};
