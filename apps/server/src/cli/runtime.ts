// SPDX-License-Identifier: MIT
/**
 * The CLI's composition root.
 *
 * THE GOVERNING RULE (M10 risk register): "CLI subcommands share the same server
 * services as the Studio routes; **one code path, two front doors**." This module
 * is where that is made true — it builds the exact service graph
 * `scripts/demo-v01.mjs` and the route wiring build (`ConnectionManager`,
 * `runIntrospection`, `runGeneration`, the run/apply/prompt services), and the
 * subcommands consume nothing else. A command that reached past this into its own
 * query or its own HTTP call would be the drift the risk register warns about.
 *
 * Everything is injectable ({@link CliDeps}) so the subcommand tests drive the
 * dispatcher against fakes: no meta store, no source database, no listening
 * socket.
 */

import type { SafeFetchOptions } from '../net/safe-fetch.js';
import { spawnSync } from 'node:child_process';
import { resolve, win32 } from 'node:path';

import { adapterRegistry } from '@adminium/engine/adapter';
import type { AllowedVocabularies } from '@adminium/llm';

import type { AdminiumServer } from '../app.js';
import { composeServer } from '../compose.js';
import { childEnvironment } from '../config/child-env.js';
import { enforceProfile, envSchema, formatEnvErrorTable, problemIssues, profileIssues, secretFileIssues, testOnlyIssues, type Env } from '../config/env.js';
import { readSecretFiles, withHeldSecrets } from '../config/operator-secrets.js';
import { ConnectionManager } from '../connections/manager.js';
import { dsnCryptoFromSecret } from '../connections/crypto.js';
import { registerAdapters } from '../connections/register-adapters.js';
import type { SqliteSourcePolicy } from '../connections/sqlite-guard.js';
import { importZip as defaultImportZip, type ImportZip } from '../export/import-service.js';
import { exportZip as defaultExportZip, type ExportZip } from '../export/zip-service.js';
import { runGeneration } from '../generate/run.js';
import { watchCrashes } from '../error-reports/install.js';
import { watchHeap } from '../heap-watch.js';
import { createApplyService, type ApplyService } from '../llm/apply-service.js';
import { createPromptService, type PromptService } from '../llm/prompt-service.js';
import { createRunService, type RunService } from '../llm/run-service.js';
import { createConnectionStatsCollector } from '../llm/stats-collector.js';
import type { CollectRunStats } from '../llm/prompt-service.js';
import type { OnMetaRelocated } from '../meta/relocate.js';
import { placeStarterStore } from '../meta/starter.js';
import { MetaUrlError, openControlPool, openMetaStore, sqlitePathFromUrl, type MetaStoreHandle, type ResolvedMetaUrl } from '../meta/store.js';
import { guardTypedMetaDsn } from '../meta/typed-dsn.js';
import { mayOpenBrowser } from '../project/programs.js';
import type { ProjectServerOptions } from '../project/service.js';
import type { OpenLookPage } from '../project/skins/review-pages.js';
import { cliTemplateCatalog, cliTemplateSeams, type FetchTemplates, type RemixTemplate } from './commands/template/seams.js';
import { setupTokenRequired } from '../setup/token.js';
import { loadAllowedVocabularies } from './allowlist.js';
import { createDemo, type Demo } from '../demo/index.js';
import { withHandOver } from '../operator/hand-over.js';
import { trialPolicy } from '../trial/policy.js';
import { CliError } from './exit.js';
import { defaultDataDir } from './data-dir.js';
import { readKeptSecret } from './kept-secret.js';
import { resolveStaticRoot } from './static-root.js';
import { discoverSurfaces, resolveSurfacesDir } from './surfaces-root.js';
import type { ResolveCatalogTemplate } from '../templates/remix.js';

// ─── Env ─────────────────────────────────────────────────────────────────────

/**
 * Flag overrides applied ON TOP of the process environment. Env
 * the configuration substrate; the CLI's contract is that an explicit flag beats
 * an inherited variable, so they are merged BEFORE the Zod schema runs and the
 * result is validated exactly once, by exactly the existing schema.
 */
export interface EnvOverrides {
  port?: number | undefined;
  host?: string | undefined;
  dataDir?: string | undefined;
  metaUrl?: string | undefined;
  logLevel?: string | undefined;
  /** Directory to serve the dashboard build from — `start --static-root`. */
  staticRoot?: string | undefined;
  /** CSV of origins allowed to hand this instance a DSN — `init --bridge`. */
  bridgeOrigins?: string | undefined;
}

/**
 * Merge overrides into `env` and validate through the existing
 * {@link envSchema}. A missing/short `ADMINIUM_SECRET` is called out on its own
 * because it gates the AES-256-GCM helper that every stored DSN and provider key
 * depends on — booting without it would mean a store that cannot be read back.
 * `sources` names where a project took a variable from (`.env` or a config
 * field), so a failing one points at the file to fix.
 */
export function loadCliEnv(
  env: Record<string, string | undefined>,
  overrides: EnvOverrides = {},
  sources: Readonly<Record<string, string>> = {},
): Env {
  // A secret given as a file (`<NAME>_FILE`) is read as if it had been set in `<NAME>`.
  const files = readSecretFiles(withHeldSecrets(env));
  let merged: Record<string, string | undefined> = {
    // A second boot in this process reads `process.env` with the secrets the first one took out of it.
    ...files.env,
    ...(overrides.port === undefined ? {} : { PORT: String(overrides.port) }),
    ...(overrides.host === undefined ? {} : { HOST: overrides.host }),
    ...(overrides.dataDir === undefined ? {} : { ADMINIUM_DATA_DIR: overrides.dataDir }),
    ...(overrides.metaUrl === undefined ? {} : { ADMINIUM_META_URL: overrides.metaUrl }),
    ...(overrides.logLevel === undefined ? {} : { ADMINIUM_LOG_LEVEL: overrides.logLevel }),
    ...(overrides.staticRoot === undefined ? {} : { ADMINIUM_STATIC_ROOT: overrides.staticRoot }),
    ...(overrides.bridgeOrigins === undefined
      ? {}
      : { ADMINIUM_BRIDGE_ORIGINS: overrides.bridgeOrigins }),
  };

  // Nobody named a data directory, so choose one that suits WHERE this was run
  // rather than dropping `./data` into whatever the shell's working directory
  // happened to be (`data-dir.ts` has the reasoning). Applied here and not as a
  // schema default because only the CLI knows it is the front door a person
  // typed at: `loadEnv()` in a container, in the Electron shell or in an
  // embedding host keeps the plain `./data` — and all three pass the variable
  // explicitly anyway. Empty counts as unset, exactly as `emptyToUndefined`
  // treats it one line below.
  if (merged.ADMINIUM_DATA_DIR === undefined || merged.ADMINIUM_DATA_DIR === '') {
    merged.ADMINIUM_DATA_DIR = defaultDataDir();
  }

  // No secret given: the one `adminium try` kept beside this data, if any
  // (`kept-secret.ts`). The environment's own always wins.
  if ((merged.ADMINIUM_SECRET ?? '').trim() === '') {
    const kept = readKeptSecret(merged.ADMINIUM_DATA_DIR);
    if (kept !== null) merged.ADMINIUM_SECRET = kept;
  }

  // A trial handed over while it ran: its address and end date, kept in the data directory (`operator/hand-over.ts`).
  merged = withHandOver(merged);

  const result = envSchema.safeParse(merged);
  const issues = [...secretFileIssues(files.problems, result.success ? [] : result.error.issues), ...problemIssues(profileIssues(merged)), ...testOnlyIssues(merged)];
  if (result.success && issues.length === 0) return enforceProfile(result.data);

  const secretIssue = issues.some((issue) => issue.path[0] === 'ADMINIUM_SECRET');
  // A flag replaced the value, so the project is not where it came from.
  const origins = [...new Set(issues.map((issue) => String(issue.path[0])))]
    .filter((name) => sources[name] !== undefined && merged[name] === env[name])
    .map((name) => `${name} came from ${sources[name] ?? ''}.`);
  const table = [formatEnvErrorTable(issues), ...(origins.length > 0 ? ['', ...origins] : [])].join('\n');
  throw new CliError(
    secretIssue
      ? 'ADMINIUM_SECRET is required — it derives the key that encrypts every stored DSN and API key.'
      : 'Invalid environment configuration.',
    {
      hint: secretIssue
        ? 'Generate one and re-run, e.g.\n  export ADMINIUM_SECRET=$(openssl rand -hex 32)\n\n' + table
        : table,
    },
  );
}

// ─── Runtime ─────────────────────────────────────────────────────────────────

export interface CliRuntime {
  env: Env;
  metaStore: MetaStoreHandle;
  manager: ConnectionManager;
  runService: RunService;
  applyService: ApplyService;
  /** Present only when the widgets allow-lists could be loaded (LLM commands). */
  promptService: PromptService | null;
  /** The `@adminium/widgets` allow-lists backing {@link promptService}. */
  allowed: AllowedVocabularies | null;
  /** Why {@link promptService} is null, for the command's error message. */
  promptServiceError: Error | null;
  /** Aggregates over the connection's data role — what `--sampling` needs. */
  collectStats: CollectRunStats;
  /** A public demo's visitors (`ADMINIUM_DEMO_MODE`); absent on any other server. */
  demo?: Demo | undefined;
  close(): Promise<void>;
}

export interface OpenRuntimeOptions {
  /** Loopback DSNs are legitimate for a local self-host install (demo-v01 does this). */
  blockLoopback?: boolean;
}

/**
 * What a SQLite source is checked against on this server: the data dir and
 * the meta store's own file (never a source), and `ADMINIUM_SQLITE_DIRS`.
 */
export function sqliteSourcePolicyFor(
  env: Pick<Env, 'ADMINIUM_DATA_DIR' | 'ADMINIUM_SQLITE_DIRS'>,
  metaStore: Pick<MetaStoreHandle, 'engine' | 'url'>,
): SqliteSourcePolicy {
  return {
    own: {
      dataDir: env.ADMINIUM_DATA_DIR,
      metaFile: metaStore.engine === 'sqlite' ? sqlitePathFromUrl(metaStore.url) : null,
    },
    dirs: env.ADMINIUM_SQLITE_DIRS,
  };
}

/**
 * The typed meta DSN's guard (`meta/typed-dsn.ts`) on the address the server
 * boots on: the source parameter allow-list, and a host that must resolve and
 * never to cloud metadata. Loopback stays allowed, as for every meta store. A
 * SQLite file named by the environment may lie outside the data dir: that is
 * the way an operator keeps one elsewhere.
 */
function strictBootMetaGuard(dataDir: string): (resolved: ResolvedMetaUrl) => Promise<void> {
  return async (resolved) => {
    if (resolved.engine === 'sqlite') return;
    try {
      await guardTypedMetaDsn(resolved.url, { dataDir });
    } catch (error) {
      const variable = resolved.source === 'env' ? 'ADMINIUM_META_URL' : 'The meta store address in adminium.json (in ADMINIUM_DATA_DIR)';
      throw new MetaUrlError(`${variable} is refused: ${error instanceof Error ? error.message : String(error)}`);
    }
  };
}

/**
 * Open the meta store and compose the services. Does NOT bootstrap — `migrate`
 * owns that explicitly, and `start`/`init` call `firstRun` deliberately.
 *
 * The widgets allow-lists are loaded UNCONDITIONALLY (they used to be gated on a
 * `withLlm` flag only the two LLM subcommands passed). `startServer` needs them
 * to register the `/llm` resource, so gating them on the subcommand meant
 * `adminium start` — the actual product — could never serve AI assist, failing
 * M10's "LLM assist available (creds or BYO)" exit criterion. The load is one
 * `existsSync` plus one dynamic import, and a failure is recorded rather than
 * thrown: the LLM subcommands surface it, `start` degrades to no `/llm` routes.
 */
export async function openRuntime(env: Env, opts: OpenRuntimeOptions = {}): Promise<CliRuntime> {
  const policy = trialPolicy(env);
  // A demo's routing is under the store itself, so it is made first; its copies are opened once the server is composed.
  const demo = policy.profile === 'demo' ? await createDemo(env, openControlPool) : undefined;
  const metaStore = await openMetaStore({
    ...(demo === undefined ? {} : { demo }),
    metaUrl: env.ADMINIUM_META_URL,
    dataDir: env.ADMINIUM_DATA_DIR,
    secret: env.ADMINIUM_SECRET,
    poolSize: env.ADMINIUM_META_POOL_MAX,
    placeStarter: placeStarterStore,
    // Every install refuses a meta store on a cloud metadata address (`guardBootMetaUrl`), and its driver dials the
    // addresses that check passed. Trial mode and the hosted profile, where the meta store is fixed by the operator,
    // hold it to the typed meta DSN's whole guard.
    ...(policy.allows('metaStoreRoutes').allowed ? {} : { guard: strictBootMetaGuard(env.ADMINIUM_DATA_DIR) }),
  });

  await registerAdapters(adapterRegistry);

  const manager = new ConnectionManager({
    meta: metaStore.meta,
    crypto: dsnCryptoFromSecret(env.ADMINIUM_SECRET),
    // The embedded fallback has no DSN to collide with.
    metaDsn: metaStore.source === 'embedded' ? null : metaStore.url,
    ...(opts.blockLoopback === undefined ? {} : { blockLoopback: opts.blockLoopback }),
    databaseHosts: env.ADMINIUM_DATABASE_HOSTS,
    networkPolicy: env.ADMINIUM_NETWORK_POLICY,
    sqliteSources: sqliteSourcePolicyFor(env, metaStore),
    sourcePoolMax: env.ADMINIUM_SOURCE_POOL_MAX,
    // Trial mode and the hosted profile: no SQLite source, only listed hosts, the operator's one login on its hosts.
    policy: trialPolicy(env),
    operatorSourceUrl: env.ADMINIUM_SOURCE_URL,
    // The user's own host, only while their database is set: then held to public addresses, never the fleet's.
    userHost: env.ADMINIUM_YOUR_DATABASE === undefined ? null : (env.ADMINIUM_DATABASE_USER_HOST ?? null),
    denyAddresses: env.ADMINIUM_DATABASE_DENY_ADDRESSES,
    operatorProject: env.ADMINIUM_OPERATOR_PROJECT,
    ...(demo === undefined ? {} : { demo: demo.routing }),
  });

  // The placement pre-flight, and it has to be HERE — before `start`/`init` call
  // `firstRun` — because its whole job is refusing a foreign `adminium_*`
  // namespace while the database is still untouched. See the method for why the
  // migration ledger is what tells our tables from somebody else's.
  await manager.assertMetaPrefixAvailable();

  const runService = createRunService({ meta: metaStore.meta });

  // The real collector, not the `NO_STATS` default: `generate-prompt
  // --sampling` promises "sampled example values in the prompt" in its own
  // `--help`, and the prompt service silently omits every aggregate when nobody
  // injects one. Both front doors now inject the same collector (see
  // `startServer` below, which passes it to `composeServer`).
  const collectStats = createConnectionStatsCollector({ manager });

  // Loaded BEFORE the apply service, which needs `allowed.widgetContracts` to
  // bind each widget to a query shape it can read. Still best-effort by design:
  // a missing widget vocabulary costs the AI surface, never the boot (see the
  // module header on degradation), and the planner falls back to inferring the
  // shape from bound columns when the contracts are absent.
  let promptService: PromptService | null = null;
  let allowed: AllowedVocabularies | null = null;
  let promptServiceError: Error | null = null;
  try {
    allowed = await loadAllowedVocabularies();
    promptService = createPromptService({ meta: metaStore.meta, runService, allowed, collectStats });
  } catch (error) {
    promptServiceError = error instanceof Error ? error : new Error(String(error));
  }

  const applyService = createApplyService({
    meta: metaStore.meta,
    runService,
    ...(allowed?.widgetContracts === undefined
      ? {}
      : { widgetContracts: allowed.widgetContracts }),
    // The real runGeneration-backed hook (both front doors share this service
    // graph): pages pick up the freshly applied overrides, and the apply's
    // `origin: 'llm'` seed rows are expanded into envelopes
    // (generate/materialize-llm.ts). Failures propagate to the caller AFTER the
    // apply is durable — applyRun fires the hook post-commit by design.
    regenerate: async ({ connectionId, appliedBy }) => {
      await runGeneration({ manager, meta: metaStore.meta, connectionId, createdBy: appliedBy });
    },
  });

  return {
    env,
    metaStore,
    manager,
    runService,
    applyService,
    promptService,
    allowed,
    promptServiceError,
    collectStats,
    ...(demo === undefined ? {} : { demo }),
    async close() {
      await manager.disposeAll().catch(() => undefined);
      await metaStore.close();
      await demo?.copies.close();
    },
  };
}

// ─── Server boot ─────────────────────────────────────────────────────────────

export interface StartedServer {
  /** The URL to open — what `start` and the wizard print. */
  url: string;
  /**
   * The local bridge's one-time pairing code, or null when the bridge is off.
   * Surfaced here because the CLI is the ONLY thing that may render it: it is
   * the consent token for a cross-origin hand-off, and the person who needs it
   * is the one looking at this terminal.
   */
  bridgePairingCode: string | null;
  app: AdminiumServer;
  close(): Promise<void>;
}

export interface StartServerOptions {
  /**
   * Whether this server asks for the setup token (`setupTokenRequired`,
   * `setup/token.ts`). Unset: asked as `adminium start` asks, which only the
   * desktop app does not; a boot that asks less says so.
   */
  setupTokenRequired?: boolean | undefined;
  /**
   * Fired after a meta relocation commits, so the host can rebuild against the
   * new store (`cli/relocation-host.ts`). Omitted ⇒ the relocation route is not
   * registered at all: a topology with no way to restart itself must not offer
   * a button that half-moves an instance and then keeps serving the old store.
   */
  onMetaRelocated?: OnMetaRelocated | undefined;
  /** The project folder this server runs, when there is one. */
  project?: ProjectServerOptions | undefined;
  /** Adminium Designer, when this server runs it (`adminium design`). */
  designer?: { mode: 'local'; token: string | null; port: number; /** Started by a host on the person's own computer (`ComposeServerOptions.designer`). */ thisComputer?: boolean; /** Names of the project's `.env` and config a host did not obey: said on the Designer's Home. */ ignoredEnv?: readonly string[] | undefined } | undefined;
  /** A project the desktop app shares on the network (`ComposeServerOptions.shared`). */
  shared?: { port: number; ownerToken?: string } | undefined;
  /** Tests only, and only in-process: how Figma's API is reached (`ComposeServerOptions.figmaSeams`). No flag or variable sets it. */
  figmaSeams?: Pick<SafeFetchOptions, 'resolve' | 'connect'> | undefined;
  /** Tests only, and only in-process: how the picture sources are reached (`ComposeServerOptions.pictureSeams`). No flag or variable sets it. */
  pictureSeams?: Pick<SafeFetchOptions, 'resolve' | 'connect'> | undefined;
}

/** Boot + listen. Injected ({@link CliDeps.startServer}) so tests never bind a port. */
export type StartServer = (
  runtime: CliRuntime,
  opts?: StartServerOptions,
) => Promise<StartedServer>;

/** Loopback and 0.0.0.0 are not clickable — print something a browser can open. */
export function displayUrl(host: string, port: number): string {
  const hostname = host === '0.0.0.0' || host === '::' ? 'localhost' : host;
  return `http://${hostname}:${String(port)}`;
}

/**
 * The real boot: the shared composition root (`../compose.ts`) plus `listen`.
 *
 * It used to be `buildServer` alone, which is only the Fastify SKELETON — six of
 * the seventeen `/api/v1` namespaces the dashboard calls. `adminium start`,
 * `adminium try`'s final boot and the Docker CMD therefore all served an API
 * whose connect wizard 404'd; the full wiring existed only inside
 * `scripts/demo-v01.mjs`. `composeServer` is that wiring, moved somewhere the
 * shipped artifact actually reaches ("All four deployment modes run the
 * identical `@adminium/server` process; only the wrapper differs").
 */
export const startServer: StartServer = async (runtime, opts = {}) => {
  const { env } = runtime;
  // The override the resolver's docblock has always named. Passing it is what
  // makes it real: without this, a stale gitignored `apps/server/dashboard/`
  // (bundle-dashboard.mjs output) shadowed a fresh `apps/dashboard/dist` in a
  // dev checkout with no way to point past it.
  const staticRoot = resolveStaticRoot({ override: env.ADMINIUM_STATIC_ROOT });
  // Hosted app surfaces: an operator-pointed directory, discovered once at
  // boot. Absent ⇒ empty list ⇒ nothing about this boot changes.
  const surfaces = discoverSurfaces(resolveSurfacesDir());
  const { app, bridgePairingCode } = await composeServer({
    // A server started for people asks adminium.dev for its lists at start, where a list is on (0.3.16).
    catalogBootRefresh: true,
    env,
    // Fails closed: a boot that forgets to say is asked as `start` is.
    setupTokenRequired: opts.setupTokenRequired ?? setupTokenRequired({ runtime: env.ADMINIUM_RUNTIME, host: env.HOST, mode: 'server' }),
    metaStore: runtime.metaStore,
    manager: runtime.manager,
    runService: runtime.runService,
    applyService: runtime.applyService,
    allowed: runtime.allowed,
    collectStats: runtime.collectStats,
    ...(runtime.demo === undefined ? {} : { demo: runtime.demo }),
    ...(staticRoot === undefined ? {} : { staticRoot }),
    ...(surfaces.length === 0 ? {} : { surfaces }),
    ...(opts.onMetaRelocated === undefined ? {} : { onMetaRelocated: opts.onMetaRelocated }),
    ...(opts.project === undefined ? {} : { project: opts.project }),
    ...(opts.designer === undefined ? {} : { designer: opts.designer }),
    ...(opts.shared === undefined ? {} : { shared: opts.shared }),
    ...(opts.figmaSeams === undefined ? {} : { figmaSeams: opts.figmaSeams }),
    ...(opts.pictureSeams === undefined ? {} : { pictureSeams: opts.pictureSeams }),
  });
  // Falling through on a missed override is the resolver's contract (the
  // implicit candidates degrade the same way), but a path the operator WROTE
  // deserves a line when it is not the one being served — that silence is the
  // stale-bundle problem the variable exists to end.
  if (env.ADMINIUM_STATIC_ROOT !== undefined && staticRoot !== resolve(env.ADMINIUM_STATIC_ROOT)) {
    app.log.warn(
      { override: env.ADMINIUM_STATIC_ROOT, serving: staticRoot ?? null },
      'ADMINIUM_STATIC_ROOT has no index.html — it was ignored',
    );
  }
  await listenOrClose(app, env);
  installSignalShutdown(app);
  // A heap near Node's limit is said in the log before it runs out (`heap-watch.ts`).
  watchHeap(app.log);
  // A crash's report is written as the process ends, where error reports are on (`error-reports/install.ts`).
  watchCrashes(app.errorReports ?? null);
  return {
    url: displayUrl(env.HOST, env.PORT),
    bridgePairingCode,
    app,
    async close() {
      await app.close();
    },
  };
};

/**
 * Ctrl-C must run `app.close()`, which is what fires the `onClose` hooks that
 * stop the job worker and the cron scheduler (`jobs/register.ts`).
 *
 * WHY THIS EXISTS. `start()` in `../start.ts` has always installed these — but
 * nothing in the CLI calls it (`cli/run.ts` imports `./commands/start.js`, a
 * different module), so every server the CLI boots — `adminium`, `adminium
 * start`, the wizard's final boot — ran with NO signal handler at all. The
 * hooks never fired. If anything then closed the meta store while the process
 * was still alive, `JobWorker.poll` kept ticking against a destroyed Kysely
 * driver and logged a full stack trace once a second, forever. In practice that
 * buries every other line in the terminal within seconds: the observed symptom
 * was a scrollback containing nothing but "job poll failed — driver has already
 * been destroyed", with the actual error the user was looking for scrolled far
 * out of reach.
 *
 * `once` per signal, and a module-level guard, so a process that boots twice
 * (tests, the desktop wrapper) cannot stack listeners and trip Node's
 * MaxListenersExceededWarning.
 */
let signalShutdownInstalled = false;

/**
 * The app the signal handlers close — a MUTABLE holder, not the closed-over
 * `app` argument, because a meta relocation replaces the server mid-process
 * (`cli/relocation-host.ts`). With the argument captured, the handler installed
 * on the first boot kept closing the FIRST app forever: after a relocation,
 * Ctrl-C shut down an already-dead Fastify and exited 0 without ever running
 * the live server's `onClose` hooks, so the job worker and cron scheduler were
 * never stopped. The `once`-per-signal guard below is still right; what has to
 * move is which app it points at.
 */
let shutdownTarget: AdminiumServer | null = null;

/** Re-point the signal handlers after the server has been rebuilt. */
export function setShutdownTarget(app: AdminiumServer): void {
  shutdownTarget = app;
}

/** The subset of a Fastify instance {@link listenOrClose} touches. */
interface Listenable {
  listen(opts: { port: number; host: string }): Promise<unknown>;
  close(): Promise<unknown>;
  /** The operator endpoint's own listener, started once the server listens (`operator/endpoint.ts`). */
  operatorEndpoint?: { host: string; port: number; listen(): Promise<void> } | null;
}

/**
 * Listen — and close the app if the bind fails.
 *
 * THE BUG THIS EXISTS FOR. By the time `listen` is called, `composeServer`'s
 * `onReady` hook has already started the job worker and the cron scheduler
 * (`jobs/register.ts`). If the bind then throws, nothing ever closes them:
 * `installSignalShutdown` is one line further down and never runs, so not even
 * Ctrl-C fires the `onClose` hooks — and the caller's own cleanup makes it
 * worse, because `commands/init.ts` answers a failed start with `if (!started)
 * await runtime.close()`, which destroys the Kysely instance those two timers
 * are still polling.
 *
 * The result is the symptom the note on `installSignalShutdown` describes, from
 * a path that note did not cover: `job poll failed — driver has already been
 * destroyed`, with a full stack, once a second, forever, in a process that
 * never exits. Observed on a fresh `npx` install whose port was already taken.
 */
export async function listenOrClose(app: Listenable, env: Pick<Env, 'PORT' | 'HOST'>): Promise<void> {
  try {
    await app.listen({ port: env.PORT, host: env.HOST });
  } catch (cause) {
    // Best-effort: a close that itself fails must not replace the reason the
    // caller actually needs to see.
    await app.close().catch(() => undefined);
    throw listenError(cause, env);
  }
  // The operator endpoint listens beside it, on the operator's network, or the server does not run at all.
  const operator = app.operatorEndpoint ?? null;
  if (operator === null) return;
  try {
    await operator.listen();
  } catch (cause) {
    await app.close().catch(() => undefined);
    throw listenError(cause, { PORT: operator.port, HOST: operator.host }, 'ADMINIUM_OPERATOR_LISTEN');
  }
}

/** A bind failure an operator can act on, rather than a raw errno stack. */
function listenError(cause: unknown, env: Pick<Env, 'PORT' | 'HOST'>, variable?: 'ADMINIUM_OPERATOR_LISTEN'): unknown {
  const code = typeof cause === 'object' && cause !== null ? (cause as { code?: unknown }).code : undefined;
  // The operator's listener: its address is the operator's to fix, never a `--port`.
  if (variable !== undefined && typeof code === 'string') {
    return new CliError(`The operator listener cannot open ${env.HOST}:${String(env.PORT)} (${code}).`, {
      hint: `${variable} must name an address of this machine on the operator network, and a port nothing else holds.`,
    });
  }
  if (code === 'EADDRINUSE') {
    return new CliError(`Port ${String(env.PORT)} is already in use.`, {
      hint:
        `Something is already listening on ${env.HOST}:${String(env.PORT)} — another Adminium, most likely.\n` +
        '  Stop it, or start this one somewhere else:  --port <n>  (or PORT=<n>)',
    });
  }
  if (code === 'EACCES') {
    return new CliError(`Port ${String(env.PORT)} needs elevated privileges.`, {
      hint: 'Ports below 1024 are privileged. Pick one above it: --port 4600',
    });
  }
  return cause;
}

/**
 * Test seam: the install is once-per-process by design (the guard below), which
 * a suite exercising it more than once has no other way past.
 */
export function resetSignalShutdownForTests(): void {
  signalShutdownInstalled = false;
  shutdownTarget = null;
}

/** How long a graceful close gets before the process leaves anyway. */
export const SHUTDOWN_DEADLINE_MS = 5_000;

export function installSignalShutdown(
  app: AdminiumServer,
  proc: Pick<NodeJS.Process, 'once' | 'exit'> = process,
): void {
  setShutdownTarget(app);
  if (signalShutdownInstalled) return;
  signalShutdownInstalled = true;

  let closing = false;
  const shutdown = (signal: NodeJS.Signals): void => {
    // A second Ctrl-C while the first close is still draining should still be
    // an escape hatch, not a no-op — the user is asking to stop NOW.
    if (closing) {
      proc.exit(130);
      return;
    }
    closing = true;
    const live = shutdownTarget ?? app;
    // `info`, so the wizard's quiet `warn` default stays quiet on Ctrl-C.
    live.log.info({ signal }, 'shutting down');

    /**
     * A close that does not finish must not hold the terminal hostage.
     *
     * `forceCloseConnections` (app.ts) removes the reason this ever triggered —
     * an open dashboard WebSocket, which is never "idle" and which Fastify's
     * default policy waits on forever. This is the guarantee behind that fix:
     * whatever a future hook decides to await, Ctrl-C ends the process. Unref'd
     * so it never keeps the loop alive on its own.
     */
    const deadline = setTimeout(() => {
      live.log.warn({ signal, ms: SHUTDOWN_DEADLINE_MS }, 'shutdown did not finish — exiting anyway');
      proc.exit(0);
    }, SHUTDOWN_DEADLINE_MS);
    deadline.unref?.();

    live.close().then(
      () => {
        clearTimeout(deadline);
        proc.exit(0);
      },
      (error: unknown) => {
        clearTimeout(deadline);
        live.log.error({ err: error }, 'error during shutdown');
        proc.exit(1);
      },
    );
  };
  proc.once('SIGTERM', () => shutdown('SIGTERM'));
  proc.once('SIGINT', () => shutdown('SIGINT'));
}

// ─── Injected dependency bag ─────────────────────────────────────────────────

/**
 * Run a program to completion: an install or `git init` for `adminium new`.
 * `inherit` shows its output in the terminal; otherwise stdout is returned.
 */
export type RunProcess = (
  command: string,
  args: readonly string[],
  opts: { cwd: string; inherit?: boolean; env?: Readonly<Record<string, string>> },
) => { status: number | null; stdout: string };

/**
 * Whether Windows needs its shell to start `command`. A bare name does: npm,
 * pnpm and yarn are `.cmd` shims there, which only a shell runs. A whole path
 * does not, and must not have one: the shell is handed the words joined by
 * spaces, so a path with a space in it (`C:\Users\Ada Lovelace\…`, where the
 * desktop app and its npm live) is cut at the space and nothing starts.
 */
export function needsShell(command: string, platform: NodeJS.Platform = process.platform): boolean {
  return platform === 'win32' && !win32.isAbsolute(command);
}

export const runProcess: RunProcess = (command, args, opts) => {
  const result = spawnSync(command, [...args], {
    cwd: opts.cwd,
    stdio: opts.inherit === true ? 'inherit' : ['ignore', 'pipe', 'pipe'],
    encoding: 'utf8',
    // Named, never this process's whole environment: an install and git need where programs and settings are.
    env: childEnvironment('packages', opts.env),
    // Where a shell is used the arguments are fixed words, never user input.
    shell: needsShell(command),
  });
  return {
    status: result.error === undefined ? result.status : null,
    stdout: typeof result.stdout === 'string' ? result.stdout : '',
  };
};

export interface CliDeps {
  env: Record<string, string | undefined>;
  cwd: string;
  /** Runs installs and git for `adminium new`; the real one when omitted. */
  runProcess?: RunProcess;
  /** Installs an app's phone side (Expo's packages): a test's stand-in for the real install, which needs the network. */
  installPhone?: (root: string, key: string) => Promise<{ ok: true } | { ok: false; words: string }>;
  /** Opens the shared service graph. */
  openRuntime: (env: Env, opts?: OpenRuntimeOptions) => Promise<CliRuntime>;
  /** Boots + listens. */
  startServer: StartServer;
  /** The bundler. */
  exportZip: ExportZip;
  /** The restore path — the same service a Studio upload route would call. */
  importZip: ImportZip;
  /** Launches the setup wizard's browser mode. Resolves false when it could not. */
  openBrowser: OpenBrowser;
  /** HTTP for `pull --from`; the global `fetch` when omitted. */
  fetch?: typeof fetch;
  /** Starts the server `adminium dev` runs; a real `adminium start` process when omitted. */
  spawnDevServer?: SpawnDevServer;
  /** Stops a command that runs until Ctrl-C (`dev`) when it aborts. */
  signal?: AbortSignal;
  /**
   * Opens a released app's customer side wearing one of its built-in looks
   * (`skin new --from <look>`): a test's stand-in for the throwaway server and
   * Chromium.
   */
  openLookPage?: OpenLookPage;
  /** Reads, reviews and cards a template for a remix (`template new --from`); `remixNotHere` when omitted. */
  remixTemplate?: RemixTemplate;
  /** The templates catalog's listing (`template list`); `catalogNotHere` when omitted. */
  fetchTemplates?: FetchTemplates;
  /**
   * Where `new --from <key@version>` reads a template the templates list publishes (`templates/remix.ts`). Absent, only
   * a template file is taken.
   */
  resolveCatalogTemplate?: ResolveCatalogTemplate | undefined;
}

/** Runs `adminium <args>` as a child process with this folder and environment. */
export type SpawnDevServer = (
  args: readonly string[],
  opts: { cwd: string; env: Record<string, string | undefined> },
) => {
  kill(signal: NodeJS.Signals): void;
  onExit(listener: (code: number | null, signal: NodeJS.Signals | null) => void): void;
};

/** Injected so the wizard tests never shell out. */
export type OpenBrowser = (url: string) => Promise<boolean>;

/** Per-platform "open this URL in the default browser" command. */
function browserCommand(platform: NodeJS.Platform): { command: string; args: string[] } {
  if (platform === 'darwin') return { command: 'open', args: [] };
  if (platform === 'win32') {
    // `start` is a cmd builtin, and its first quoted operand is taken as the
    // window TITLE — hence the empty one, or a URL in quotes never opens.
    return { command: 'cmd', args: ['/c', 'start', ''] };
  }
  return { command: 'xdg-open', args: [] };
}

/**
 * Open `url` in the default browser, best-effort.
 *
 * Never throws and never blocks: a headless box, a locked-down desktop or a
 * missing `xdg-open` is an ordinary outcome, not a setup failure — the caller
 * prints the URL either way. The child is detached and `unref`ed so a browser
 * that outlives this process cannot hold the terminal open.
 */
export const openBrowser: OpenBrowser = async (url) => {
  // Only ever called with a URL this process just bound, but the check is cheap
  // and keeps a future caller from turning this into a shell-injection sink.
  if (!/^https?:\/\//.test(url)) return false;
  // Inside the desktop app the window is the browser: nothing is opened beside it.
  if (!mayOpenBrowser()) return false;
  try {
    const { spawn } = await import('node:child_process');
    const { command, args } = browserCommand(process.platform);
    const child = spawn(command, [...args, url], { stdio: 'ignore', detached: true, env: childEnvironment('browser') });
    return await new Promise<boolean>((resolve) => {
      child.on('error', () => {
        resolve(false);
      });
      // No 'spawn' event within a tick of the error window means it launched.
      child.on('spawn', () => {
        child.unref();
        resolve(true);
      });
    });
  } catch {
    return false;
  }
};

export function defaultCliDeps(): CliDeps {
  return {
    env: process.env,
    cwd: process.cwd(),
    runProcess,
    openRuntime,
    startServer,
    exportZip: defaultExportZip,
    importZip: defaultImportZip,
    openBrowser,
    // `template new --from`, `template list` and `new --from`: the remix over the live templates list.
    ...cliTemplateSeams(cliTemplateCatalog(process.env)),
  };
}
