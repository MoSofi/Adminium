// SPDX-License-Identifier: AGPL-3.0-only
/**
 * LLM-assist routes — the HTTP surface over the T07 run service, the T08
 * `llm-run` job, and the T10b apply executor.
 *
 * The full table, all guarded by `system:llm:run` (Admin + Super-Admin;
 * Editor/Viewer → 403, acceptance #13):
 *
 * GET /llm/config provider config (key WRITE-ONLY) PUT /llm/config store
 *   provider/model/baseUrl/maxOutputTokens + AES-256-GCM-encrypt the api key
 *   (acceptance #10) POST /llm/config/test provider `test()` ping (never the key)
 *   GET /llm/models active-provider model list (+ static fallback) POST /llm/runs
 *   create a run → run + prompt artifact POST /llm/runs/:id/execute direct path:
 *   enqueue the `llm-run` job (202) POST /llm/runs/:id/response BYO paste: chunk
 *   text → validation result GET /llm/runs history (per connection) GET
 *   /llm/runs/:id run detail (incl. validation errors + review) GET
 *   /llm/runs/:id/prompt re-download the prompt file(s) GET /llm/runs/:id/diff
 *   SuggestionDiff[] against the heuristic baseline POST /llm/runs/:id/apply apply
 *   the accepted suggestion ids
 *
 * The api key never appears in any reply or log: `PUT` encrypts before storage,
 * `GET` returns `apiKeySet` + last-4 only, and every provider error is scrubbed
 * of the key by `ProviderError` before it reaches a response.
 *
 * Injected deps (this tree must not import `@adminium/widgets`, so the allowed
 * vocabularies + key crypto arrive from the app-wiring layer): see
 * {@link LlmRoutesDeps}.
 */

import { closedToOthers } from '../../connections/closed-to-others.js';
import { rowTestOf } from '../../crud/row-limit-context.js';
import { reachOfRequest } from '../../crud/row-reach-request.js';
import { parseDatabaseModel, type DatabaseModel } from '@adminium/engine';
import {
  ProviderError,
  type AllowedVocabularies,
  type LlmKeyCrypto,
  type LocaleCode,
  type ProviderClient,
  type ProviderId,
  type RequestedSection,
  type Sampling,
} from '@adminium/llm';
import { settingsRepo, snapshotsRepo, type LlmRun, type MetaDb } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { spend } from '../../assistant/allowance.js';
import { cleanNotes } from '../../config/your-database.js';
import { testAssistantModel } from '../../assistant/model-test.js';
import { auditExempt } from '../../audit/coverage.js';
import { AppError, ConflictError, ForbiddenError, NotFoundError, ValidationFailedError } from '../../errors.js';
import type { AiConnections, ConnectionId } from '../../llm/connections.js';
import { LLM_RUN_KIND } from '../../jobs/llm-run.js';
import type { ApplyService, ApplyUndo } from '../../llm/apply-service.js';
import { undoYoursAssist } from '../../llm/yours-assist.js';
import { RunNotApplicableError, SnapshotNotFoundError } from '../../llm/apply-service.js';
import { LlmApplyUndoStore } from '../../llm/apply-undo-store.js';
import {
  createPromptService,
  ProviderNotSelectedError,
  SnapshotRequiredError,
  type CollectRunStats,
} from '../../llm/prompt-service.js';
import { CHUNK_SEPARATOR } from '../../llm/run-service.js';
import {
  ByoTelemetryError,
  InvalidRunTransitionError,
  RunImmutableError,
  RunNotFoundError,
  type RunService,
} from '../../llm/run-service.js';
import {
  ProviderNotConfiguredError,
  readLlmConfig,
  resolveProviderClient,
  writeLlmConfig,
  type CreateClient,
} from './config-service.js';
import {
  createRunBody,
  createRunReply,
  jobAcceptedReply,
  llmConfigPutBody,
  llmConfigReply,
  llmAssistantTestReply,
  llmConfigTestReply,
  llmModelsReply,
  runApplyBody,
  runApplyReply,
  runDiffReply,
  runIdParams,
  runPromptReply,
  runResponseBody,
  runResponseReply,
  runUndoParams,
  runUndoReply,
  runsListQuery,
  runsListReply,
  yoursAssistReply,
  llmRunDetailDto,
  type LlmRunDetailDto,
  type LlmRunDto,
  llmRunErrorSchema,
  type LlmRunErrorDto,
  type LlmValidationErrorDto,
  llmConnectionParams,
  llmConnectionsReply,
  type LlmConfigReply,
} from './schema.js';
import { ORDINARY_POLICY, type TrialPolicy } from '../../trial/policy.js';

/** Every `/api/v1/llm/*` route requires this grant — Admin + Super-Admin only.
 * */
export const LLM_RUN_PERMISSION = 'system:llm:run';

/**
 * The stats collector contract now lives with the prompt service — the CLI
 * injects the same shape. Re-exported here so existing importers of
 * `routes/llm/index.js` keep resolving.
 */
export type { CollectRunStats, CollectRunStatsInput } from '../../llm/prompt-service.js';

export interface LlmRoutesDeps {
  meta: MetaDb;
  /** Trial mode and the hosted profile (`trial/policy.ts`): what of Settings → AI the operator locks. Default: nothing. */
  policy?: Pick<TrialPolicy, 'allows'> | undefined;
  /** T07 — run lifecycle (create/receive/status machine). */
  runService: RunService;
  /** T10b — transactional apply executor + diff/plan builder. */
  applyService: ApplyService;
  /** AES-256-GCM closures for the `llm.apiKey` setting at rest. */
  keyCrypto: LlmKeyCrypto;
  /**
   * `LLM_ALLOWED_TEMPLATES` / `LLM_ALLOWED_WIDGETS` from `@adminium/widgets` —
   * INJECTED, since the server tree must not import the widgets package.
   */
  allowed: AllowedVocabularies;
  /** Bundled lucide manifest for the icon-fallback warning (optional). */
  allowedIcons?: ReadonlySet<string> | readonly string[];
  /** Stats collector (default: none — sample-free, statistics omitted). */
  collectStats?: CollectRunStats;
  /** Test seam — construct a provider client (default: the real client). */
  createClient?: CreateClient;
  /** `ADMINIUM_NETWORK_POLICY=strict`: the saved model's address reaches nothing on this server's own network. */
  strictNetwork?: boolean | undefined;
  /** The instance's model connections: the saved one and the environment's. Absent in a harness. */
  connections?: AiConnections | undefined;
  /** In-process apply-undo token store (default: a fresh instance per plugin). */
  undoStore?: LlmApplyUndoStore;
}

/** Extract the acting session-user id (API-key principals stamp NULL, like siblings). */
function actorIdOf(request: FastifyRequest): string | null {
  return request.apiKeyPrincipal === null
    ? ((request as unknown as { user?: { id?: string } }).user?.id ?? null)
    : null;
}

/** Map an `LlmRun` row to the summary DTO (omits the heavy prompt/response blobs). */
function toRunDto(run: LlmRun): LlmRunDto {
  return {
    id: run.id,
    connectionId: run.connectionId,
    snapshotId: run.snapshotId,
    mode: run.mode,
    provider: run.provider,
    model: run.model,
    promptVersion: run.promptVersion,
    status: run.status,
    validationStatus: run.validationStatus,
    sections: run.sections,
    locales: run.locales,
    sampling: run.sampling,
    chunksTotal: run.chunksTotal,
    chunksReceived: run.chunksReceived,
    tokensIn: run.tokensIn,
    tokensOut: run.tokensOut,
    durationMs: run.durationMs,
    appliedBy: run.appliedBy,
    appliedAt: run.appliedAt,
    createdBy: run.createdBy,
    createdAt: run.createdAt,
  };
}

/**
 * Read a run's `validation_errors` column back into DTO shape.
 *
 * The column is `unknown` JSON written by whatever version of the server
 * persisted the run, and it holds two DIFFERENT shapes (`llmRunErrorSchema`).
 * A cast here used to assert one of them, which meant every provider-failed run
 * answered 500 at serialization time and the real cause — "anthropic: HTTP 400
 * — `temperature` is deprecated for this model" — never reached the browser.
 *
 * So this parses instead of asserting, and an entry matching NEITHER shape is
 * dropped rather than allowed to fail the response: the detail route is the
 * only way to find out why a run failed, and it has to survive a row it does
 * not recognise. In practice nothing should be dropped — both writers are
 * covered — which is why there is no partial-read signal for the UI.
 */
function toRunErrorDtos(stored: unknown): LlmRunErrorDto[] | null {
  if (!Array.isArray(stored)) return null;
  const errors = stored.flatMap((entry) => {
    const parsed = llmRunErrorSchema.safeParse(entry);
    return parsed.success ? [parsed.data] : [];
  });
  return errors.length > 0 ? errors : null;
}

/** The detail DTO — the summary plus the validation errors + review lists. */
function toRunDetailDto(run: LlmRun): LlmRunDetailDto {
  return {
    ...toRunDto(run),
    validationErrors: toRunErrorDtos(run.validationErrors),
    review: run.review,
  };
}

/** Split a persisted `prompt_text` blob into its per-chunk BYO documents. */
function splitPromptChunks(promptText: string): { index: number; total: number; byo: string }[] {
  const parts = promptText.split(CHUNK_SEPARATOR);
  return parts.map((byo, index) => ({ index: index + 1, total: parts.length, byo }));
}

export function llmRoutes(deps: LlmRoutesDeps): FastifyPluginAsyncZod {
  const { meta, runService, applyService, keyCrypto, allowed } = deps;
  const snapshots = snapshotsRepo(meta);
  const settings = settingsRepo(meta);
  const undoStore = deps.undoStore ?? new LlmApplyUndoStore();
  const promptService = createPromptService({
    meta,
    runService,
    allowed,
    ...(deps.collectStats === undefined ? {} : { collectStats: deps.collectStats }),
    ...(deps.connections === undefined
      ? {}
      : {
          defaultModel: async () => {
            const chosen = await connections?.default();
            return chosen == null ? null : { provider: chosen.connection.provider, model: chosen.model };
          },
        }),
  });
  const connections = deps.connections;
  const policy = deps.policy ?? ORDINARY_POLICY;

  /** The safe view of the saved setting, with what the environment adds beside it. */
  async function configView(): Promise<LlmConfigReply> {
    const saved = await readLlmConfig(settings, keyCrypto, policy);
    if (connections === undefined) return saved;
    const environment = (await connections.list()).filter((connection) => connection.source === 'environment');
    const chosen = await connections.default();
    return {
      ...saved,
      environment: {
        connections: environment,
        selected: connections.selected(),
        shadowed: connections.shadowed(),
        inUse: saved.provider === null && chosen !== null,
      },
    };
  }

  const allowedTemplates = allowed.templates;
  const allowedWidgets = allowed.widgets;
  // The icon manifest travels WITH the other vocabularies (`AllowedVocabularies`)
  // because it reaches the server the same way — as data, since neither
  // `@adminium/widgets` nor `@adminium/ui` may be imported here. The
  // explicit dep stays as the test seam it always was, and now wins over it.
  const allowedIcons = deps.allowedIcons ?? allowed.icons;

  /**
   * The client Settings → AI tests and lists models with: the saved provider, or, with none saved,
   * the connection the rest of the server is already using (one from the environment). Before
   * 2026-12-06 only the saved one counted, so a server configured by its environment alone (the
   * Docker and hosted shape) answered "No LLM provider is configured" to Test while Milo worked.
   */
  async function clientForSettings(): Promise<{ client: ProviderClient; provider: ProviderId; model: string }> {
    try {
      return await resolveProviderClient(settings, keyCrypto, deps.createClient, policy, deps.strictNetwork === true);
    } catch (error) {
      if (!(error instanceof ProviderNotConfiguredError) || connections === undefined) throw error;
      const chosen = await connections.default();
      if (chosen === null) throw error;
      return connections.client(chosen.connection.id, chosen.model);
    }
  }

  async function loadModelForRun(run: LlmRun): Promise<DatabaseModel> {
    const snapshot = await snapshots.findById(run.snapshotId);
    if (snapshot === null) {
      throw new NotFoundError('The run’s schema snapshot no longer exists.', {
        snapshotId: run.snapshotId,
      });
    }
    return parseDatabaseModel(snapshot.schema);
  }

  /**
   * The tables of a connection whose rows this caller reads only in part
   * (`crud/row-limit.ts`): none, for nearly everyone. No statistics are
   * collected of them for a run this caller starts.
   */
  async function tablesReadInPart(request: FastifyRequest, connectionId: string): Promise<ReadonlySet<string>> {
    const out = new Set<string>();
    const reach = await reachOfRequest(meta, request, connectionId);
    if (reach === null) return out;
    // Somebody something could limit, and no schema to say on which tables: no figures of any.
    if (reach === 'unreadable') return new Set((((await snapshots.latest(connectionId))?.schema as DatabaseModel | undefined)?.tables ?? []).map((table) => table.id));
    for (const table of reach.view.model.tables) if (rowTestOf(reach.rows, table.id, 'read') !== null) out.add(table.id);
    return out;
  }

  /**
   * A run by its id, for whoever started it — and for anybody else only when
   * no table of its connection limits which rows they read: a run's prompt
   * holds the figures of every table its maker read whole. (A private table
   * limits everybody and is in nobody's figures, so it does not count.)
   */
  async function runOf(request: FastifyRequest): Promise<LlmRun> {
    const id = (request.params as { id: string }).id;
    const run = await runService.getRun(id);
    const gone = (): never => {
      throw new NotFoundError('LLM run not found.', { runId: id });
    };
    if (run === null) return gone();
    if (run.createdBy !== null && run.createdBy === actorIdOf(request)) return run;
    const reach = await reachOfRequest(meta, request, run.connectionId);
    if (reach === null) return run;
    if (reach === 'unreadable' || reach.view.model.tables.some((table) => !closedToOthers(table) && rowTestOf(reach.rows, table.id, 'read') !== null)) return gone();
    return run;
  }

  return async (app) => {
    const guard = app.rbac.require(LLM_RUN_PERMISSION);

    // ── Config ────────────────────────────────────────────────────────────────

    app.get(
      '/llm/config',
      { preHandler: guard, schema: { response: { 200: llmConfigReply } } },
      async () => configView(),
    );

    app.get(
      '/llm/connections',
      { preHandler: guard, schema: { response: { 200: llmConnectionsReply } } },
      async () => ({
        connections: (await connections?.list()) ?? [],
        selected: connections?.selected() ?? null,
        shadowed: connections?.shadowed() ?? [],
      }),
    );

    app.get(
      '/llm/connections/:id/models',
      { preHandler: guard, schema: { params: llmConnectionParams, response: { 200: llmModelsReply } } },
      async (request) => {
        if (connections === undefined || (await connections.find(request.params.id)) === null) {
          throw new NotFoundError('There is no such model connection.', { id: request.params.id });
        }
        try {
          return await connections.models(request.params.id as ConnectionId);
        } catch (error) {
          // A connection that cannot be reached lists nothing; the page says so beside it.
          if (error instanceof ProviderError || error instanceof ValidationFailedError || error instanceof ProviderNotConfiguredError) {
            return { models: [], source: 'static' as const };
          }
          throw error;
        }
      },
    );

    app.put(
      '/llm/config',
      { preHandler: guard, schema: { body: llmConfigPutBody, response: { 200: llmConfigReply } } },
      async (request) => {
        const before = await readLlmConfig(settings, keyCrypto, policy);
        const at = app.rbac.now();
        await writeLlmConfig(settings, keyCrypto, request.body, {
          updatedBy: actorIdOf(request),
          at,
          policy,
        });
        const after = await configView();
        // A key of the person's own was saved: the operator hears the provider's name, never the key.
        const keyTyped = typeof request.body.apiKey === 'string' && request.body.apiKey !== '';
        if (keyTyped && after.provider !== null && after.apiKeySet && app.hasDecorator('operatorEvents')) app.operatorEvents?.ownAiKeyAdded(after.provider);
        await app.rbac.audit(request, {
          category: 'llm',
          action: 'llm.config.update',
          changes: {
            before: {
              provider: before.provider,
              model: before.model,
              baseUrl: before.baseUrl,
              maxOutputTokens: before.maxOutputTokens,
              apiKeySet: before.apiKeySet,
            },
            after: {
              provider: after.provider,
              model: after.model,
              baseUrl: after.baseUrl,
              maxOutputTokens: after.maxOutputTokens,
              apiKeySet: after.apiKeySet,
            },
          },
        });
        return after;
      },
    );

    app.post(
      '/llm/config/test',
      { preHandler: guard, schema: { response: { 200: llmConfigTestReply } } },
      async () => {
        try {
          const resolved = await clientForSettings();
          const ping = await resolved.client.test();
          return { ok: true as const, model: ping.model, latencyMs: ping.latencyMs, error: null };
        } catch (error) {
          if (error instanceof ProviderNotConfiguredError) {
            throw new ConflictError(error.message, 'CONFLICT');
          }
          // Client construction OR the ping failed. `ProviderError` is
          // key-scrubbed; surface it as ok:false rather than a 500.
          if (error instanceof ProviderError) {
            return { ok: false, model: null, latencyMs: null, error: { code: error.code, message: error.message } };
          }
          throw error;
        }
      },
    );

    app.post(
      '/llm/config/assistant-test',
      {
        preHandler: guard,
        config: { audit: auditExempt('a test of the saved model: it reads nothing of the server and writes nothing') },
        schema: { response: { 200: llmAssistantTestReply } },
      },
      async (request) => {
        // The SAVED provider, model, address and key, exactly as a real turn resolves them:
        // nothing of the request chooses where the key is sent.
        let resolved: Awaited<ReturnType<typeof clientForSettings>>;
        try {
          resolved = await clientForSettings();
        } catch (error) {
          if (error instanceof ProviderNotConfiguredError) throw new ConflictError(error.message, 'CONFLICT');
          if (error instanceof ProviderError) {
            return { ok: false, model: null, rounds: 0, latencyMs: 0, failure: 'provider' as const, message: error.message, code: error.code };
          }
          throw error;
        }
        const { tokens, ...result } = await testAssistantModel({
          client: resolved.client,
          provider: resolved.provider,
          model: resolved.model,
          name: await settings.get('assistant.name'),
        });
        // A press of the button is the pressing person's use of the day, like any question.
        const userId = (request as unknown as { user?: { id?: string } }).user?.id ?? null;
        await spend(meta, userId, { tokens }, app.rbac.now());
        return { ...result, model: resolved.model };
      },
    );

    app.get(
      '/llm/models',
      { preHandler: guard, schema: { response: { 200: llmModelsReply } } },
      async () => {
        try {
          const resolved = await clientForSettings();
          const models = await resolved.client.listModels();
          return { models, source: 'live' as const };
        } catch (error) {
          if (error instanceof ProviderNotConfiguredError) {
            throw new ConflictError(error.message, 'CONFLICT');
          }
          // Client construction / listing failed (the client also falls back to a
          // static list internally); yield an empty static reply, never a 500.
          return { models: [], source: 'static' as const };
        }
      },
    );

    // ── Runs ──────────────────────────────────────────────────────────────────

    app.post(
      '/llm/runs',
      { preHandler: guard, schema: { body: createRunBody, response: { 201: createRunReply } } },
      async (request, reply) => {
        const body = request.body;
        // The owner's notes, cleaned again whoever sent them: they reach a model, and the run row keeps the prompt.
        const notes = body.notes === undefined ? null : cleanNotes(body.notes);

        // The orchestration lives in the prompt service so `adminium
        // generate-prompt` runs the identical path (CLI parity).
        let created;
        try {
          created = await promptService.createRunForConnection({
            connectionId: body.connectionId,
            path: body.path,
            ...(body.locales === undefined ? {} : { locales: body.locales as LocaleCode[] }),
            ...(body.sections === undefined ? {} : { sections: body.sections as RequestedSection[] }),
            sampling: (body.sampling ?? null) as Sampling,
            createdBy: actorIdOf(request),
            withoutStatsOf: await tablesReadInPart(request, body.connectionId),
            ...(notes === null ? {} : { notes }),
          });
        } catch (error) {
          if (error instanceof SnapshotRequiredError) {
            throw new ConflictError(error.message, 'CONFLICT', { connectionId: body.connectionId });
          }
          if (error instanceof ProviderNotSelectedError) {
            throw new ConflictError(error.message, 'CONFLICT');
          }
          if (error instanceof ByoTelemetryError) throw new ValidationFailedError(error.message);
          throw error;
        }

        // After the run + prompt artifact exist, so a refused create (no
        // snapshot, no provider selected, BYO telemetry) is never logged as
        // one. This is the row that dates the EGRESS: `/execute` audits the
        // provider call, but the workspace schema left the building here — the
        // prompt was built from the snapshot and handed to the caller. The
        // prompt text is not in the row; its size and shape are.
        await app.rbac.audit(request, {
          category: 'llm',
          action: 'llm.run.create',
          connectionId: created.run.connectionId,
          changes: {
            after: {
              runId: created.run.id,
              snapshotId: created.run.snapshotId,
              mode: created.run.mode,
              provider: created.run.provider,
              model: created.run.model,
              promptVersion: created.run.promptVersion,
              sections: created.run.sections,
              locales: created.run.locales,
              sampling: created.run.sampling,
              chunks: created.artifact.chunks.length,
              tokenEstimate: created.artifact.tokenEstimate,
              // How much the owner wrote, never what: the prompt row holds the text.
              notesChars: notes === null ? 0 : [...notes].length,
            },
          },
        });

        return reply.status(201).send({
          run: toRunDto(created.run),
          prompt: {
            promptVersion: created.run.promptVersion,
            tokenEstimate: created.artifact.tokenEstimate,
            chunks: created.artifact.chunks.map((chunk) => ({
              index: chunk.index,
              total: chunk.total,
              byo: chunk.byo,
            })),
          },
        });
      },
    );

    app.post(
      '/llm/runs/:id/execute',
      { preHandler: guard, schema: { params: runIdParams, response: { 202: jobAcceptedReply } } },
      async (request, reply) => {
        const run = await runOf(request);
        if (run.mode !== 'provider') {
          throw new ConflictError('BYO runs are completed by pasting a response, not executed.', 'CONFLICT');
        }
        if (run.status !== 'draft') {
          throw new ConflictError(`Run is ${run.status}; only a draft run can be executed.`, 'CONFLICT');
        }
        if (!app.hasDecorator('jobs') || !app.jobs.registry.has(LLM_RUN_KIND)) {
          throw new ConflictError('The direct-API runner is not available on this instance.', 'CONFLICT');
        }
        const userId = actorIdOf(request);
        const job = await app.jobs.enqueue({
          kind: LLM_RUN_KIND,
          payload: { runId: run.id, ...(userId !== null ? { userId } : {}) },
          dedupeKey: `llm-run:${run.id}`,
        });
        await app.rbac.audit(request, {
          category: 'llm',
          action: 'llm.run.execute',
          connectionId: run.connectionId,
          changes: { after: { runId: run.id, jobId: job.id } },
        });
        return reply.status(202).send({ jobId: job.id });
      },
    );

    app.post(
      '/llm/runs/:id/response',
      { preHandler: guard, schema: { params: runIdParams, body: runResponseBody, response: { 200: runResponseReply } } },
      async (request) => {
        const run = await runOf(request);
        const model = await loadModelForRun(run);
        // NO stats collection here (zero-network guarantee): pasting a BYO
        // response must be fully in-process against the stored snapshot —
        // `collectStats` opens the SOURCE database (up to 200 table scans) and
        // would 500 the paste when it is unreachable. Stats enrich the PROMPT
        // at run creation (prompt-service.ts); validation without them
        // matches the direct path exactly (jobs/llm-run.ts passes none).

        try {
          const result = await runService.receiveResponse(run.id, {
            text: request.body.text,
            ...(request.body.chunkIndex !== undefined ? { chunkIndex: request.body.chunkIndex } : {}),
            snapshot: model,
            allowedTemplates,
            allowedWidgets,
            ...(allowedIcons === undefined ? {} : { allowedIcons }),
          });
          // Inside the `try`, after `receiveResponse` returned: an immutable or
          // out-of-order run throws below and must not read as a paste that
          // landed. `llm.run.apply` is audited and acts on exactly this text,
          // so without this row the applied content has no recorded origin.
          // The text itself stays out — it is up to a whole schema proposal —
          // and the counters are what say how much of it arrived.
          await app.rbac.audit(request, {
            category: 'llm',
            action: 'llm.run.response',
            connectionId: result.run.connectionId,
            changes: {
              after: {
                runId: result.run.id,
                mode: result.run.mode,
                chunkIndex: request.body.chunkIndex ?? null,
                chunksReceived: result.run.chunksReceived,
                chunksTotal: result.run.chunksTotal,
                status: result.run.status,
                validationStatus: result.run.validationStatus,
                errors: result.validation.errors.length,
                warnings: result.validation.warnings.length,
                bytes: request.body.text.length,
              },
            },
          });
          return {
            run: toRunDetailDto(result.run),
            validation: {
              ok: result.validation.response !== undefined,
              errors: result.validation.errors as LlmValidationErrorDto[],
              warnings: result.validation.warnings as LlmValidationErrorDto[],
            },
          };
        } catch (error) {
          if (error instanceof RunImmutableError || error instanceof InvalidRunTransitionError) {
            throw new ConflictError(error.message, 'CONFLICT');
          }
          throw error;
        }
      },
    );

    app.get(
      '/llm/runs',
      { preHandler: guard, schema: { querystring: runsListQuery, response: { 200: runsListReply } } },
      async (request) => {
        const runs = await runService.listRuns(request.query.connectionId);
        return { runs: runs.map(toRunDto) };
      },
    );

    app.get(
      '/llm/runs/:id',
      { preHandler: guard, schema: { params: runIdParams, response: { 200: llmRunDetailDto } } },
      async (request) => {
        const run = await runOf(request);
        return toRunDetailDto(run);
      },
    );

    app.get(
      '/llm/runs/:id/prompt',
      { preHandler: guard, schema: { params: runIdParams, response: { 200: runPromptReply } } },
      async (request) => {
        const run = await runOf(request);
        if (run.promptText === null || run.promptText.length === 0) {
          throw new NotFoundError('This run has no stored prompt.', { runId: run.id });
        }
        return { promptVersion: run.promptVersion, chunks: splitPromptChunks(run.promptText) };
      },
    );

    app.get(
      '/llm/runs/:id/diff',
      { preHandler: guard, schema: { params: runIdParams, response: { 200: runDiffReply } } },
      async (request) => {
        const run = await runOf(request);
        if (run.responseJson === null || run.responseJson === undefined) {
          throw new ConflictError('The run has no validated response to diff yet.', 'CONFLICT');
        }
        try {
          const { diff } = await applyService.buildPlanForRun(run, []);
          return { diff };
        } catch (error) {
          if (error instanceof SnapshotNotFoundError) {
            throw new NotFoundError('The run’s schema snapshot no longer exists.', { snapshotId: run.snapshotId });
          }
          throw error;
        }
      },
    );

    app.post(
      '/llm/runs/:id/apply',
      { preHandler: guard, schema: { params: runIdParams, body: runApplyBody, response: { 200: runApplyReply } } },
      async (request) => {
        // Another person's run is applied, like it is read, only by somebody no table of its connection limits.
        await runOf(request);
        try {
          const actor = actorIdOf(request);
          const result = await applyService.applyRun(request.params.id, request.body.accepted, {
            appliedBy: actor,
          });
          // Park the before-image so the success toast's Undo action can revert this
          // exact apply within the toast window. Only issue a token when the
          // apply actually wrote something revertible.
          const revertible =
            result.undo.insertedOverrideIds.length > 0 ||
            result.undo.updatedOverrides.length > 0 ||
            result.undo.insertedPageIds.length > 0 ||
            result.undo.updatedPages.length > 0;
          const undoToken = revertible
            ? undoStore.issue({
                userId: actor,
                runId: result.run.id,
                connectionId: result.run.connectionId,
                undo: result.undo,
              }).token
            : null;
          await app.rbac.audit(request, {
            category: 'llm',
            action: 'llm.run.apply',
            connectionId: result.run.connectionId,
            changes: {
              after: {
                runId: result.run.id,
                partial: result.partial,
                accepted: result.review.accepted.length,
                rejected: result.review.rejected.length,
                overrides: result.counts.overrides,
                pages: result.counts.pages,
              },
            },
          });
          return {
            run: toRunDto(result.run),
            partial: result.partial,
            counts: result.counts,
            review: result.review,
            undoToken,
          };
        } catch (error) {
          if (error instanceof RunNotFoundError) {
            throw new NotFoundError('LLM run not found.', { runId: request.params.id });
          }
          if (error instanceof RunNotApplicableError) {
            throw new ConflictError(error.message, 'CONFLICT');
          }
          if (error instanceof SnapshotNotFoundError) {
            throw new NotFoundError('The run’s schema snapshot no longer exists.');
          }
          throw error;
        }
      },
    );

    app.post(
      '/llm/runs/:id/undo/:token',
      { preHandler: guard, schema: { params: runUndoParams, response: { 200: runUndoReply } } },
      async (request) => {
        // Read, not spent: only an undo that will go ahead uses the token up (`take`, below).
        const { token } = request.params;
        const consumed = undoStore.peek(token);
        if (consumed.status === 'unknown') {
          throw new NotFoundError('Unknown or already-used undo token.', { runId: request.params.id });
        }
        if (consumed.status === 'expired') {
          throw new AppError(410, 'UNDO_EXPIRED', 'The undo window has closed.');
        }
        const entry = consumed.entry;
        if (entry.runId !== request.params.id) {
          throw new NotFoundError('Unknown or already-used undo token.', { runId: request.params.id });
        }
        // Only the user who applied the run may undo it (mirrors the CRUD undo).
        if (entry.userId !== null && entry.userId !== actorIdOf(request)) {
          throw new ForbiddenError('Only the user who applied this run can undo it.', 'FORBIDDEN', {});
        }
        if (!undoStore.take(token, entry)) {
          throw new NotFoundError('Unknown or already-used undo token.', { runId: request.params.id });
        }
        await applyService.undoApply(entry.undo);
        await app.rbac.audit(request, {
          category: 'llm',
          action: 'llm.run.undo',
          connectionId: entry.connectionId,
          changes: {
            after: {
              runId: entry.runId,
              overrides: entry.undo.insertedOverrideIds.length + entry.undo.updatedOverrides.length,
              pages: entry.undo.insertedPageIds.length,
            },
          },
        });
        return {
          overrides: entry.undo.insertedOverrideIds.length + entry.undo.updatedOverrides.length,
          pages: entry.undo.insertedPageIds.length,
        };
      },
    );

    // ── The schema assistant's one run on the user's own database (`llm/yours-assist.ts`) ──

    app.get(
      '/llm/yours-assist',
      { preHandler: guard, schema: { response: { 200: yoursAssistReply } } },
      async () => {
        const held = await settingsRepo(meta).get('llm.yoursAssist');
        if (held === null) return { assist: null };
        const { undo, ...rest } = held;
        return { assist: { ...rest, until: held.state === 'waiting' ? (held.until ?? null) : null, undoable: held.state === 'applied' && undo !== null } };
      },
    );

    app.post(
      '/llm/yours-assist/undo',
      { preHandler: guard, schema: { response: { 200: runUndoReply } } },
      async (request) => {
        const held = await settingsRepo(meta).get('llm.yoursAssist');
        const undo = held?.undo as ApplyUndo | null | undefined;
        if (held === null || held.state !== 'applied' || undo === null || undo === undefined) {
          throw new ConflictError('There is no applied run on your database to undo.', 'CONFLICT');
        }
        const undone = await undoYoursAssist(meta, applyService);
        if (undone === null) throw new ConflictError('There is no applied run on your database to undo.', 'CONFLICT');
        const counts = {
          overrides: undo.insertedOverrideIds.length + undo.updatedOverrides.length,
          pages: undo.insertedPageIds.length,
        };
        await app.rbac.audit(request, {
          category: 'llm',
          action: 'llm.run.undo',
          connectionId: held.connectionId,
          changes: { after: { runId: held.runId, ...counts, yoursAssist: true } },
        });
        return counts;
      },
    );
  };
}
