// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Prompt/run creation service.
 *
 * THE LIFT: everything here used to live inline inside the `POST
 * /api/v1/llm/runs` handler. The CLI's `adminium generate-prompt` needs the
 * exact same sequence — resolve the connection's latest snapshot, read the
 * configured provider for a direct run, collect stats, `createRun`, and park a
 * BYO run in `awaiting_response`. Rather than let the CLI reimplement it (the
 * M10 risk register's named failure mode: "CLI/Docker parity with Studio wizard
 * drifts"), the orchestration moved here and BOTH front doors call it: the
 * route is now a thin HTTP adapter over `createRunForConnection`.
 *
 * What stays out: HTTP concerns (status codes, DTO mapping, RBAC, audit) belong
 * to the route; process/exit concerns belong to the CLI. This service throws
 * typed errors and returns domain objects — no Fastify, no `process`.
 */

import { parseDatabaseModel, type DatabaseModel, type StatsResult } from '@adminium/engine';
import type {
  AllowedVocabularies,
  LocaleCode,
  ProviderId,
  RequestedSection,
  Sampling,
} from '@adminium/llm';
import { overridesRepo, settingsRepo, snapshotsRepo, type LlmRun, type MetaDb } from '@adminium/meta';

import type { CreateRunResult, RunService } from './run-service.js';

// ─── Errors ──────────────────────────────────────────────────────────────────

/** The connection has never been introspected — nothing to build a prompt from. */
export class SnapshotRequiredError extends Error {
  override readonly name = 'SnapshotRequiredError';
  constructor(readonly connectionId: string) {
    super('Introspect the connection before running AI enrichment.');
  }
}

/** A `provider` (direct) run was requested but Settings → AI has no provider. */
export class ProviderNotSelectedError extends Error {
  override readonly name = 'ProviderNotSelectedError';
  constructor() {
    super('Configure an AI provider before running the direct path.');
  }
}

// ─── Inputs / outputs ────────────────────────────────────────────────────────

export interface CollectRunStatsInput {
  connectionId: string;
  snapshotId: string;
  /** The classified schema IR from the run's snapshot (privacy flags + types). */
  model: DatabaseModel;
  /** Sampling opt-in — sample-free when `null`. */
  sampling: Sampling;
  /**
   * Tables (by id) left out of the statistics: the ones whoever asked reads
   * only some rows of. A count, a range and a sample are of every row.
   */
  without?: ReadonlySet<string> | undefined;
}

/**
 * Collects aggregate statistics for a run's snapshot. Injected so callers stay
 * testable WITHOUT a live source database; the app-wiring layer supplies a
 * `ConnectionManager`-backed implementation.
 */
export type CollectRunStats = (input: CollectRunStatsInput) => Promise<readonly StatsResult[]>;

/** Default: sample-free with no aggregates (statistics omitted from the prompt). */
export const NO_STATS: CollectRunStats = async () => [];

export interface CreateRunForConnectionInput {
  connectionId: string;
  /** `byo` = copy-paste round-trip (the CLI's path); `provider` = direct API. */
  path: 'byo' | 'provider';
  /** Requested output locales; `en_US` is always included by the prompt builder. */
  locales?: readonly LocaleCode[] | undefined;
  /** Requested decision groups; empty/omitted ⇒ all sections. */
  sections?: readonly RequestedSection[] | undefined;
  /** Sampling opt-in; `null` = sample-free (default). */
  sampling?: Sampling | undefined;
  createdBy?: string | null | undefined;
  /** Tables (by id) whose rows the asker reads only in part: no statistics are collected of them. */
  withoutStatsOf?: ReadonlySet<string> | undefined;
  /** The owner's notes about the database, already cleaned (`cleanNotes`). */
  notes?: string | null | undefined;
}

export interface CreateRunForConnectionResult extends CreateRunResult {
  /** The run AFTER the BYO `awaiting_response` transition. */
  run: LlmRun;
  /** The snapshot the prompt was built against. */
  snapshotId: string;
}

export interface PromptServiceDeps {
  meta: MetaDb;
  runService: RunService;
  /**
   * `LLM_ALLOWED_TEMPLATES` / `LLM_ALLOWED_WIDGETS` from `@adminium/widgets` —
   * INJECTED, since the server tree must not import the widgets package.
   */
  allowed: AllowedVocabularies;
  /** Stats collector (default {@link NO_STATS}). */
  collectStats?: CollectRunStats | undefined;
  /**
   * The provider and model a direct run is made for. Default: the saved
   * setting. The server passes the instance's connections, so a model named
   * only in the environment is used when nothing is saved.
   */
  defaultModel?: (() => Promise<{ provider: ProviderId; model: string | null } | null>) | undefined;
}

// ─── Service ─────────────────────────────────────────────────────────────────

export function createPromptService(deps: PromptServiceDeps) {
  const { meta, runService, allowed } = deps;
  const snapshots = snapshotsRepo(meta);
  const settings = settingsRepo(meta);
  const collectStats = deps.collectStats ?? NO_STATS;

  /** The connection's latest snapshot as a parsed IR, or {@link SnapshotRequiredError}. */
  async function loadLatestModel(
    connectionId: string,
  ): Promise<{ snapshotId: string; model: DatabaseModel }> {
    const snapshot = await snapshots.latest(connectionId);
    if (snapshot === null) throw new SnapshotRequiredError(connectionId);
    // The stored snapshot already carries its classified semantics.
    return { snapshotId: snapshot.id, model: parseDatabaseModel(snapshot.schema) };
  }

  /**
   * The model the statistics are taken over, with every column a `code` rule
   * fills flagged secret: a code opens a page to whoever holds it, so under
   * sampling no value of it, nor its lowest or highest, goes into a prompt —
   * whatever its name made the classifier guess.
   */
  async function codesAsSecrets(connectionId: string, model: DatabaseModel): Promise<DatabaseModel> {
    const coded = new Set(
      (await overridesRepo(meta).listForConnection(connectionId, { status: 'active' }))
        .filter((row) => row.op === 'column.code' && row.columnName !== null)
        .map((row) => `${row.tableName}\u0000${String(row.columnName)}`),
    );
    if (coded.size === 0) return model;
    const out = structuredClone(model);
    for (const table of out.tables) {
      for (const column of table.columns) {
        if (!coded.has(`${table.id}\u0000${column.name}`)) continue;
        column.semantics = {
          ...(column.semantics ?? { primary: 'secret', format: null, pair: null, confidence: 1, source: 'override' }),
          flags: { pii: column.semantics?.flags.pii ?? null, secret: true, maskedByDefault: true },
        };
      }
    }
    return out;
  }

  /** The tables marked private on a connection: in nobody's figures, whoever starts the run (a command, a first try of an app). */
  async function privateTablesOf(connectionId: string): Promise<string[]> {
    return (await overridesRepo(meta).listForConnection(connectionId, { status: 'active' })).filter((row) => row.op === 'table.private' || row.op === 'table.readLog').map((row) => row.tableName);
  }

  /** The tables no figures are collected of, when there are any: nearly always none, and then the collector is asked as it always was. */
  async function statsLeftOut(input: CreateRunForConnectionInput): Promise<{ without?: ReadonlySet<string> }> {
    const without = new Set([...(input.withoutStatsOf ?? []), ...(await privateTablesOf(input.connectionId))]);
    return without.size === 0 ? {} : { without };
  }

  return {
    loadLatestModel,

    /**
     * Build the prompt for a connection's latest snapshot and persist the run.
     * BYO runs come back already in `awaiting_response`; direct runs stay `draft`
     * for the caller to execute (route → `llm-run` job).
     */
    async createRunForConnection(
      input: CreateRunForConnectionInput,
    ): Promise<CreateRunForConnectionResult> {
      const { snapshotId, model } = await loadLatestModel(input.connectionId);
      const locales = (input.locales ?? ['en_US']) as LocaleCode[];
      const sections = (input.sections ?? []) as RequestedSection[];
      const sampling: Sampling = input.sampling ?? null;

      // BYO runs record no provider/model — only the direct path reads them.
      let provider: ProviderId | null = null;
      let providerModel: string | null = null;
      if (input.path === 'provider') {
        if (deps.defaultModel !== undefined) {
          const chosen = await deps.defaultModel();
          if (chosen === null) throw new ProviderNotSelectedError();
          provider = chosen.provider;
          providerModel = chosen.model;
        } else {
          provider = await settings.get('llm.provider');
          if (provider === null) throw new ProviderNotSelectedError();
          providerModel = await settings.get('llm.model');
        }
      }

      const stats = await collectStats({ connectionId: input.connectionId, snapshotId, model: await codesAsSecrets(input.connectionId, model), sampling, ...(await statsLeftOut(input)) });

      const created = await runService.createRun({
        connectionId: input.connectionId,
        snapshotId,
        schemaIr: model,
        stats,
        locales,
        sections,
        sampling,
        mode: input.path,
        provider,
        model: providerModel,
        allowed,
        createdBy: input.createdBy ?? null,
        ...(input.notes === undefined || input.notes === null ? {} : { notes: input.notes }),
      });

      const run =
        input.path === 'byo' ? await runService.markAwaitingResponse(created.run.id) : created.run;

      return { ...created, run, snapshotId };
    },
  };
}

export type PromptService = ReturnType<typeof createPromptService>;
