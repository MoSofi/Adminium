// SPDX-License-Identifier: AGPL-3.0-only
/**
 * ServerManager — forks, supervises and shuts down the embedded server
 * (topology, boot sequence steps 5/7/9).
 *
 * ─── Nothing here needs Electron ─────────────────────────────────────────────
 *
 * The fork function is a DEPENDENCY ({@link CreateServerManagerOptions.fork}),
 * as are the clock, the timers and the log. The default fork is the real
 * `utilityProcess.fork`; the suites pass a fake child and never load Electron at
 * all. That seam is not decoration: a real Electron app cannot be launched in
 * CI, so anything reachable only from inside `utilityProcess.fork` is code whose
 * first execution happens on a user's machine. The handshake, the restart
 * arithmetic and the env contract are the parts most likely to be wrong, so they
 * are the parts kept on this side of the seam.
 *
 * ─── The restart policy, and where it departs from a naive reading ───────────
 *
 * "exit code 0 (deliberate restart, e.g. LAN toggle) ⇒ silent restart;
 * nonzero ⇒ crash screen … Three crashes within 60 s ⇒ stop
 * auto-restarting and show the log path."
 *
 * Three things that reading leaves open, decided here:
 *
 * 1. **"Exit code 0 ⇒ restart" cannot be unconditional.** `stop()` — the quit
 *    path — exits 0 BY DESIGN. Restarting there would resurrect the server while
 *    the app is closing and hang `app.quit()` behind a child it keeps
 *    re-forking. So exits the manager ASKED for are never restarted; the exit
 *    code only classifies the ones it did not.
 * 2. **The 3-in-60 s cap counts every unexpected exit, not only nonzero ones.**
 *    A child exiting 0 in a tight loop is the same user-visible disaster as one
 *    segfaulting in a tight loop — a desktop app pinned at 100% CPU forking
 *    forever — and this cap is the only thing standing between us and it. Only
 *    nonzero exits are *reported* as crashes; both are counted.
 * 3. **Exits before `ready` are the handshake's business, not the policy's**
 *    (see {@link ServerManagerImpl}'s `#supervise`). A failed start sends
 *    boot to the crash screen; re-forking a server that cannot open its data
 *    directory just delays the same dialog.
 *
 * Backoff is layered on top (the "supervised restart" part): the boot needs a
 * silent restart, not an instant one, and re-forking a server that died on a
 * locked SQLite file succeeds 500 ms later where it fails at 0 ms. A deliberate
 * exit-0 restart keeps a 0 ms delay, so LAN toggle stays snappy.
 */

import { utilityProcess } from 'electron';

import {
  buildProjectServerEnv,
  buildServerEnv,
  LOOPBACK_HOST,
  type BuildServerEnvInput,
  type DesktopLogLevel,
  type DesktopProjectMode,
} from '../server/env.js';
import { parseServerMessage, type ServerBusyMessage, type ServerReadyMessage, type KeptKeyName, type ServerKeepModelMessage } from '../server/protocol.js';
import {
  createDesktopLogging,
  createMemoryLogSink,
  pipeStreamToLog,
  type LogSink,
  type ReadableLike,
} from './logging.js';

// ─── The child, structurally ─────────────────────────────────────────────────

/**
 * The slice of Electron's `UtilityProcess` this module uses.
 *
 * Structural rather than `import type { UtilityProcess } from 'electron'` so a
 * test can hand over a plain object literal without satisfying a 30-member
 * EventEmitter.
 */
export interface ServerChildLike {
  readonly pid?: number | undefined;
  postMessage(message: unknown): void;
  kill(): boolean;
  readonly stdout?: ReadableLike | null | undefined;
  readonly stderr?: ReadableLike | null | undefined;
  on(event: 'message', listener: (message: unknown) => void): unknown;
  on(event: 'exit', listener: (code: number) => void): unknown;
}

export interface ForkOptions {
  /** Absolute path of the built entry — `out/server/index.js`. */
  entry: string;
  env: Record<string, string>;
}

/** Injected. Defaults to {@link utilityProcessFork}. */
export type ForkServer = (opts: ForkOptions) => ServerChildLike;

/**
 * The real fork.
 *
 * `stdio: ['ignore', 'pipe', 'pipe']` is the load-bearing part. The default
 * (`inherit`) sends the child's output to the terminal that launched the app —
 * which, for a packaged desktop app double-clicked in Finder, is nowhere at all.
 * Both streams have to land in `adminium-server.log`, and they can only
 * be piped if they are pipes.
 */
export const utilityProcessFork: ForkServer = ({ entry, env }) =>
  utilityProcess.fork(entry, [], {
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
    serviceName: 'adminium-server',
  }) as unknown as ServerChildLike;

// ─── State ───────────────────────────────────────────────────────────────────

export interface ServerReadyInfo {
  host: string;
  /** The RESOLVED port — with `ADMINIUM_PORT=0` this message is where it exists. */
  port: number;
  /** `http://127.0.0.1:<port>`. */
  url: string;
  migrationsApplied: number;
  /**
   * The newest meta migration this app's server build ships.
   *
   * The handshake is the ONLY way this reaches the main process — see
   * `server/protocol.ts`'s `migrations.version`. A restore refuses a backup
   * newer than this, and it must do so before it touches any data.
   */
  metaVersion: string;
  pid: number | undefined;
}

export type ServerState =
  | { readonly status: 'idle' }
  | { readonly status: 'starting'; readonly attempt: number }
  | ({ readonly status: 'ready' } & ServerReadyInfo)
  | {
      readonly status: 'restarting';
      readonly attempt: number;
      readonly delayMs: number;
      readonly reason: string;
    }
  | { readonly status: 'stopped' }
  /** The give-up state crash page renders. */
  | {
      readonly status: 'failed';
      readonly reason: string;
      readonly exitCode: number | null;
      /** "Show logs" target. */
      readonly logPath: string;
      /** The excerpt asks the crash screen to show. */
      readonly excerpt: readonly string[];
    };

export type ServerStateListener = (state: ServerState) => void;

/**
 * What `main/index.ts` renders a crash screen from.
 *
 * Emitted ONLY for exits that were neither asked for nor pre-`ready`: a quit, a
 * deliberate `restart()`, and a boot that never handshook are all already
 * handled by whoever called `stop`/`restart`/`start`, and re-reporting them here
 * would flash a crash screen over a perfectly normal shutdown.
 */
export interface ServerExit {
  code: number | null;
  /**
   * Always `null` today: Electron's `UtilityProcess` `exit` event reports a code
   * and no signal. Present because a killed child is a real case the crash copy
   * distinguishes, and because the field is cheaper to carry than to add later.
   */
  signal: string | null;
  /** False ⇒ the shell should show the crash screen. */
  willRestart: boolean;
  /** True ⇒ the 3-in-60 s cap tripped; "Restart server" is the user's move now. */
  giveUp: boolean;
  logPath: string;
}

export type ServerExitListener = (exit: ServerExit) => void;

// ─── Restart policy (pure) ───────────────────────────────────────────────────

export interface RestartPolicy {
  /** "Three crashes within 60 s ⇒ stop auto-restarting". */
  maxRestarts: number;
  windowMs: number;
  baseDelayMs: number;
  maxDelayMs: number;
}

export const DEFAULT_RESTART_POLICY: RestartPolicy = {
  maxRestarts: 3,
  windowMs: 60_000,
  baseDelayMs: 500,
  maxDelayMs: 5_000,
};

/** "Timeout 30 s ⇒ crash screen with log excerpt." */
export const DEFAULT_READY_TIMEOUT_MS = 30_000;
/** How long a `shutdown` message gets before `kill()`. */
export const DEFAULT_SHUTDOWN_TIMEOUT_MS = 5_000;

/**
 * A project's first start builds its apps' screens and migrates its own
 * database before it listens; thirty seconds is the classic server's
 * number, for a store that is already there.
 */
export const PROJECT_READY_TIMEOUT_MS = 120_000;
/** How long a project's server gets to end a turn or an install it is in the middle of. */
export const PROJECT_BUSY_SHUTDOWN_TIMEOUT_MS = 20_000;
/** How long main waits for the answer to `busy?` before it takes silence for "nothing". */
export const BUSY_ANSWER_TIMEOUT_MS = 2_000;

/** What a project's server is in the middle of, in the Designer's own word. */
export type ServerBusy = NonNullable<ServerBusyMessage['busy']>;

/**
 * A manager that serves a project folder instead of the classic server
 * (plan 66, spec 05). The folder is one the person already said yes to, and
 * that is ready to start: this object forks, it does not ask.
 */
export interface ProjectServerOptions {
  /** The project's folder, by its real path. */
  root: string;
  mode: DesktopProjectMode;
  /**
   * A free port, asked for before EVERY fork: design mode must know its port
   * before it listens (its two host names are built from it), and a port
   * reused across a restart that something else took meanwhile is a start
   * that fails for no reason the person could see.
   */
  pickPort: (mode: DesktopProjectMode) => Promise<number>;
  /** The app's own bundled apps, as an absolute path. */
  bundledAppsDir?: string | undefined;
  /** Where the app's own programs are (`ADMINIUM_DESKTOP_PROGRAMS`), made at this launch. */
  programs?: string | undefined;
}
/** The keys the app keeps and how it holds them at rest, as a project's server is told them. */
export interface KeptModels {
  values: Partial<Record<KeptKeyName, string>>;
  keeping: 'key-store' | 'plain';
}

/** Lines of log attached to a failure. Enough for a stack, short enough to read. */
export const CRASH_EXCERPT_LINES = 20;

export type RestartDecision =
  | { readonly action: 'none' }
  | { readonly action: 'restart'; readonly delayMs: number; readonly attempt: number }
  | { readonly action: 'give-up'; readonly reason: string };

export interface RestartDecisionInput {
  /** True when `stop()`/`restart()` asked for this exit. */
  expected: boolean;
  exitCode: number | null;
  /** Timestamps of unexpected exits inside the window, INCLUDING this one. */
  exitsInWindow: readonly number[];
  policy: RestartPolicy;
}

/**
 * The whole of, as arithmetic. Extracted from the manager because a restart
 * loop is easy to write, hard to observe, and catastrophic when wrong — this
 * way the cap is a table of inputs and outputs rather than a claim.
 */
export function decideRestart(input: RestartDecisionInput): RestartDecision {
  if (input.expected) return { action: 'none' };

  const count = input.exitsInWindow.length;
  // A policy of no restarts at all (a project's): one stop is the end, in words that do not count to zero.
  if (input.policy.maxRestarts === 0) {
    return { action: 'give-up', reason: `This project's server stopped${input.exitCode === null ? '' : ` (exit code ${String(input.exitCode)})`}.` };
  }
  if (count >= input.policy.maxRestarts) {
    const seconds = Math.round(input.policy.windowMs / 1000);
    return {
      action: 'give-up',
      reason:
        `The server stopped ${String(count)} times in ${String(seconds)} seconds. ` +
        'Adminium has stopped restarting it automatically.',
    };
  }

  // Exit 0 unexpectedly = the server restarted itself on purpose (names the
  // LAN toggle). Nothing is wrong, so nothing is throttled.
  if (input.exitCode === 0) return { action: 'restart', delayMs: 0, attempt: count };

  const delayMs = Math.min(
    input.policy.baseDelayMs * 2 ** Math.max(0, count - 1),
    input.policy.maxDelayMs,
  );
  return { action: 'restart', delayMs, attempt: count };
}

// ─── Errors ──────────────────────────────────────────────────────────────────

/** A boot that never reached `ready`. Carries what the crash page needs. */
export class ServerStartError extends Error {
  override readonly name = 'ServerStartError';
  constructor(
    message: string,
    readonly detail: {
      readonly logPath: string;
      readonly excerpt: readonly string[];
      readonly exitCode: number | null;
    },
  ) {
    super(message);
  }
}

// ─── Options ─────────────────────────────────────────────────────────────────

export interface TimerApi {
  setTimeout(handler: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

const REAL_TIMERS: TimerApi = {
  setTimeout: (handler, ms) => setTimeout(handler, ms),
  clearTimeout: (handle) => {
    clearTimeout(handle as ReturnType<typeof setTimeout>);
  },
};

export interface CreateServerManagerOptions {
  /** Absolute path of `out/server/index.js`. */
  entry: string;
  /** `dataDir`, absolute. */
  /** The classic server's. Not read when {@link project} is given. */
  dataDir?: string | undefined;
  /** The decrypted `ADMINIUM_SECRET`. */
  /** The classic server's. Not read when {@link project} is given. */
  secret?: string | undefined;
  /**
   * Mints boot token. Called ONCE PER FORK, not once per app launch — read
   * {@link ServerManager.bootToken} after `ready` to learn the live child's
   * token, and never cache the value across a restart.
   *
   * ─── WHY A FACTORY AND NOT THE TOKEN ─────────────────────────────────────
   *
   * This used to take a `bootToken: string`, minted once at `main/index.ts`'s
   * step 4 and re-emitted into `#buildEnv()` on every fork. Each fresh child
   * therefore built a fresh `createBootTokenGuard(T)` with `consumed = false`
   * — so the SAME token bought a SECOND passwordless super-admin session after
   * every LAN toggle and every crash auto-restart (up to 3 per 60 s). The rule is
   * "one success per boot token"; what the code delivered was one success per
   * child process, with the token's real lifetime being the whole app run.
   *
   * `routes/auth/desktop-session.ts` documents the invariant this restores:
   * "a restarted server is a new boot with a new token — which is exactly why
   * 'a token from a previous boot' fails: nothing in this process ever heard of
   * it". That was false for every in-run restart. Minting per fork is what
   * makes it true, and it is a factory rather than a `setBootToken()` setter
   * precisely so no restart path can forget to call it — the crash-restart loop
   * never would have.
   */
  createBootToken: () => string;
  /**
   * `singleUser`, mirrored into `adminium_settings` by the child at boot so
   * auto-login route can read it. Required for the reason {@link
   * BuildServerEnvInput.singleUser} gives: forgetting it is a silent 403 on
   * every launch, not a compile error.
   */
  /** The classic server's. Not read when {@link project} is given. */
  singleUser?: boolean | undefined;
  /** Serve this project folder instead of the classic server. */
  project?: ProjectServerOptions | undefined;
  /** Defaults to loopback; only the LAN toggle passes `0.0.0.0`. */
  host?: string | undefined;
  /** Defaults to 0 — the random free port. */
  port?: number | undefined;
  telemetryOptIn?: boolean | undefined;
  logLevel?: DesktopLogLevel | undefined;
  /** The dashboard build inside `resources/`. */
  staticRoot?: string | undefined;
  /** The wizard's demo card: `resources/demo/demo-seed.mjs`. */
  demoSeedScript?: string | undefined;
  /** `resources/add-ons-bundle`, the pre-verified bundled add-on set. */
  bundledAddOnsDir?: string | undefined;
  /** `resources/templates-bundle`, the launch site templates. */
  bundledTemplatesDir?: string | undefined;
  /**
   * `<userData>/logs`. Given it, the manager writes the child's stdout and
   * stderr into a rotating `adminium-server.log`. Omitted (and with no explicit
   * `log`), it keeps the last lines in memory only — enough for the crash screen
   * excerpt, but "Show logs" has nothing to reveal.
   */
  logsDir?: string | undefined;
  /** Overrides {@link CreateServerManagerOptions.logsDir}. Injected by the suites. */
  log?: LogSink | undefined;
  readyTimeoutMs?: number | undefined;
  shutdownTimeoutMs?: number | undefined;
  restartPolicy?: Partial<RestartPolicy> | undefined;
  /** Test seams. */
  fork?: ForkServer | undefined;
  timers?: TimerApi | undefined;
  now?: (() => number) | undefined;
  inheritEnv?: NodeJS.ProcessEnv | undefined;
}

/** The port `main/index.ts` drives (steps 5, 7 and 9). */
export interface ServerManager {
  readonly state: ServerState;
  /**
   * The token handed to the LIVE child, mirrored for the URL, or `null`
   * before the first fork.
   *
   * Re-read after every `ready` — it is minted PER FORK, so a value cached
   * across a restart is one the running server has never heard of. See
   * {@link CreateServerManagerOptions.createBootToken}.
   */
  readonly bootToken: string | null;
  /** Fork, handshake, ready. Resolves with the RESOLVED port. */
  start(): Promise<ServerReadyInfo>;
  /** Graceful: `shutdown` message, then `kill()` if ignored. */
  stop(): Promise<void>;
  /** Deliberate (LAN toggle). Not throttled, not counted. */
  restart(changes?: { host?: string; port?: number; mode?: DesktopProjectMode }): Promise<ServerReadyInfo>;
  /**
   * The app's own programs changed while a project is open (git was fetched):
   * the live child is told, and every later fork starts with the new value.
   * Nothing for the classic server.
   */
  setPrograms(value: string): void;
  /**
   * The keys the app keeps, for a project that is being built: told to the
   * running server, and to every later one as soon as it is up. Never part of
   * a child's environment. A shared project and the classic server are told
   * nothing.
   */
  setModels(models: KeptModels): void;
  /** What a project's model screen saved, to be kept by the app. Returns an unsubscribe. */
  onKeepModel(listener: (values: ServerKeepModelMessage['values']) => void): () => void;
  /** The project this manager serves and how, or `null` for the classic server. */
  readonly project: { readonly root: string; readonly mode: DesktopProjectMode } | null;
  /**
   * What the server is in the middle of, or `null` (also when it does not
   * answer in time, or is not running). Asked before anything that ends it.
   */
  busy(): Promise<ServerBusy | null>;
  /** Unexpected post-`ready` exits only. Returns an unsubscribe. */
  onExit(listener: ServerExitListener): () => void;
  /** Every state transition, called immediately with the current one. */
  subscribe(listener: ServerStateListener): () => void;
}

export function createServerManager(opts: CreateServerManagerOptions): ServerManager {
  return new ServerManagerImpl(opts);
}

// ─── The manager ─────────────────────────────────────────────────────────────

class ServerManagerImpl implements ServerManager {
  readonly #opts: CreateServerManagerOptions;
  readonly #log: LogSink;
  readonly #timers: TimerApi;
  readonly #now: () => number;
  #policy: RestartPolicy;
  readonly #fork: ForkServer;
  readonly #stateListeners = new Set<ServerStateListener>();
  readonly #exitListeners = new Set<ServerExitListener>();

  #models: KeptModels | null = null;
  readonly #keepListeners = new Set<(values: ServerKeepModelMessage['values']) => void>();
  /** The programs value a later `setPrograms` gave, over the one this manager was made with. */
  #programs: string | null = null;
  #state: ServerState = { status: 'idle' };
  #child: ServerChildLike | null = null;
  /** `run` ⇒ applies to an exit; anything else ⇒ we asked for it. */
  #intent: 'run' | 'stopping' | 'restarting' = 'run';
  /**
   * True only between `ready` and the next exit.
   *
   * An exit BEFORE `ready` is the handshake's failure to report, not the restart
   * policy's. Without this flag both fire: the handshake rejects into `failed`
   * and the exit listener simultaneously schedules a restart that overwrites it
   * a few hundred milliseconds later — the crash screen would appear and then
   * vanish, and a server that cannot open its data directory would fork forever.
   */
  #supervise = false;
  /** Timestamps of unexpected exits, for the 3-in-60 s cap. */
  #unexpectedExits: number[] = [];
  #restartTimer: unknown = null;
  /** Resolved by the exit listener so `stop()` can await a graceful close. */
  readonly #exitWaiters = new Set<(code: number) => void>();
  /** The LAN toggle flips these and restarts; nothing in Wave 1 does. */
  #host: string;
  #port: number | undefined;
  /**
   * The token the LIVE child was forked with, or `null` before the first fork.
   *
   * `null` is a real state and not a placeholder: until a child exists there is
   * no boot, token is a per-boot fact. Callers that navigate the window read
   * this AFTER `ready`.
   */
  #bootToken: string | null = null;
  #mode: DesktopProjectMode | null;
  readonly #busyWaiters = new Set<(busy: ServerBusy | null) => void>();

  constructor(opts: CreateServerManagerOptions) {
    this.#opts = opts;
    this.#log =
      opts.log ??
      (opts.logsDir === undefined
        ? createMemoryLogSink()
        : createDesktopLogging({ logsDir: opts.logsDir }).server);
    this.#timers = opts.timers ?? REAL_TIMERS;
    this.#now = opts.now ?? Date.now;
    this.#policy = { ...DEFAULT_RESTART_POLICY, ...opts.restartPolicy };
    this.#fork = opts.fork ?? utilityProcessFork;
    this.#host = opts.host ?? LOOPBACK_HOST;
    this.#port = opts.port;
    this.#mode = opts.project?.mode ?? null;
    // A project is never restarted behind the person's back: its port changes at every fork, and the window is on it.
    if (opts.project !== undefined) this.#policy = { ...this.#policy, maxRestarts: 0 };
  }

  get state(): ServerState {
    return this.#state;
  }

  /**
   * The live child's token, or `null` before the first fork.
   *
   * Re-read it after every `ready`. A caller holding one across a restart is
   * holding a token the running server has never heard of — which is the whole
   * point (see {@link CreateServerManagerOptions.createBootToken}).
   */
  get bootToken(): string | null {
    return this.#bootToken;
  }

  subscribe(listener: ServerStateListener): () => void {
    this.#stateListeners.add(listener);
    listener(this.#state);
    return () => this.#stateListeners.delete(listener);
  }

  onExit(listener: ServerExitListener): () => void {
    this.#exitListeners.add(listener);
    return () => this.#exitListeners.delete(listener);
  }

  /**
   * Fork, handshake, ready. Resolves once the child reports its port; rejects with a
   * {@link ServerStartError} carrying the log excerpt if it never does.
   */
  async start(): Promise<ServerReadyInfo> {
    if (this.#state.status === 'ready') return readyInfo(this.#state);
    this.#intent = 'run';
    this.#setState({ status: 'starting', attempt: 0 });
    return this.#spawnOrFail();
  }

  /**
   * Graceful shutdown: `{ type: "shutdown" }` first — which lets Fastify run its
   * `onClose` hooks (pool disposal, `wal_checkpoint(TRUNCATE)` so the `.sqlite`
   * files are self-contained at rest) — and `kill()` only if the child ignores
   * it. Killing first leaves WAL sidecars next to every database.
   */
  async stop(): Promise<void> {
    this.#cancelRestartTimer();
    const child = this.#child;
    if (child === null) {
      this.#setState({ status: 'stopped' });
      return;
    }
    this.#intent = 'stopping';
    await this.#closeChild(child);
    this.#setState({ status: 'stopped' });
  }

  /**
   * Stop and start again, deliberately (LAN toggle is the caller). Not
   * throttled and not counted against the cap: the user asked for it.
   */
  async restart(changes: { host?: string; port?: number; mode?: DesktopProjectMode } = {}): Promise<ServerReadyInfo> {
    this.#cancelRestartTimer();
    if (changes.host !== undefined) this.#host = changes.host;
    if (changes.port !== undefined) this.#port = changes.port;
    if (changes.mode !== undefined && this.#opts.project !== undefined) this.#mode = changes.mode;

    const child = this.#child;
    if (child !== null) {
      this.#intent = 'restarting';
      await this.#closeChild(child);
    }
    this.#unexpectedExits = [];
    this.#intent = 'run';
    this.#setState({ status: 'starting', attempt: 0 });
    return this.#spawnOrFail();
  }

  // ─── internals ─────────────────────────────────────────────────────────────

  async #spawnOrFail(): Promise<ServerReadyInfo> {
    try {
      return await this.#spawnAndWait();
    } catch (error) {
      this.#failFrom(error);
      throw error;
    }
  }

  #setState(state: ServerState): void {
    this.#state = state;
    for (const listener of this.#stateListeners) listener(state);
  }

  #failFrom(error: unknown): void {
    const detail = error instanceof ServerStartError ? error.detail : null;
    this.#setState({
      status: 'failed',
      reason: error instanceof Error ? error.message : String(error),
      exitCode: detail?.exitCode ?? null,
      logPath: this.#log.path,
      excerpt: detail?.excerpt ?? this.#log.recentLines(CRASH_EXCERPT_LINES),
    });
  }

  /**
   * Called exactly once per `#spawnAndWait`, which is what makes the mint below
   * exactly one token per child. If this ever grows a second call site per
   * spawn, the fork and the window would disagree about the token auto-login
   * would 401 — move the mint into `#spawnAndWait` rather than letting
   * `#buildEnv` become non-idempotent.
   */
  get project(): { readonly root: string; readonly mode: DesktopProjectMode } | null {
    return this.#opts.project === undefined || this.#mode === null ? null : { root: this.#opts.project.root, mode: this.#mode };
  }

  setModels(models: KeptModels): void {
    if (this.#opts.project === undefined) return;
    this.#models = models;
    this.#tellModels();
  }

  onKeepModel(listener: (values: ServerKeepModelMessage['values']) => void): () => void {
    this.#keepListeners.add(listener);
    return () => {
      this.#keepListeners.delete(listener);
    };
  }

  /** To the child that is up and being built, and to no other. */
  #tellModels(): void {
    const child = this.#child;
    if (child === null || this.#models === null || this.#state.status !== 'ready' || this.#mode !== 'design') return;
    try {
      child.postMessage({ type: 'models', values: this.#models.values, keeping: this.#models.keeping });
    } catch {
      // A child on its way out: the next one is told when it is up.
    }
  }

  setPrograms(value: string): void {
    if (this.#opts.project === undefined) return;
    this.#programs = value;
    const child = this.#child;
    if (child === null || this.#state.status !== 'ready') return;
    try {
      child.postMessage({ type: 'programs', value });
    } catch {
      // A child on its way out: the next fork has the value.
    }
  }

  async busy(): Promise<ServerBusy | null> {
    const child = this.#child;
    if (child === null || this.#state.status !== 'ready') return null;
    return new Promise<ServerBusy | null>((resolve) => {
      let settled = false;
      const done = (busy: ServerBusy | null): void => {
        if (settled) return;
        settled = true;
        this.#timers.clearTimeout(timer);
        this.#busyWaiters.delete(done);
        resolve(busy);
      };
      const timer = this.#timers.setTimeout(() => {
        done(null);
      }, BUSY_ANSWER_TIMEOUT_MS);
      this.#busyWaiters.add(done);
      try {
        child.postMessage({ type: 'busy?' });
      } catch {
        done(null);
      }
    });
  }

  /**
   * The classic block is built in the same tick as the fork (nothing awaits
   * between `start()` and the child existing); a project's needs its port
   * first, which is asked of the machine.
   */
  #buildEnv(): Record<string, string> | Promise<Record<string, string>> {
    // Step 4, per FORK. The previous child's token dies with it: nothing in the
    // new process has ever heard of it, which is precisely the property
    // "one success per boot token" needs and the old once-per-launch token did
    // not have.
    this.#bootToken = this.#opts.createBootToken();
    const project = this.#opts.project;
    if (project !== undefined) {
      const mode = this.#mode ?? project.mode;
      const bootToken = this.#bootToken;
      const programs = this.#programs ?? project.programs;
      return project.pickPort(mode).then((port) => {
        this.#port = port;
        return buildProjectServerEnv({
        root: project.root,
        mode,
        port,
        host: this.#host,
        bootToken,
        ...(this.#opts.logLevel === undefined ? {} : { logLevel: this.#opts.logLevel }),
        ...(this.#opts.staticRoot === undefined ? {} : { staticRoot: this.#opts.staticRoot }),
        ...(this.#opts.bundledAddOnsDir === undefined ? {} : { bundledAddOnsDir: this.#opts.bundledAddOnsDir }),
        ...(this.#opts.bundledTemplatesDir === undefined ? {} : { bundledTemplatesDir: this.#opts.bundledTemplatesDir }),
        ...(project.bundledAppsDir === undefined ? {} : { bundledAppsDir: project.bundledAppsDir }),
        ...(programs === undefined ? {} : { programs }),
        ...(this.#opts.inheritEnv === undefined ? {} : { inherit: this.#opts.inheritEnv }),
        });
      });
    }
    if (this.#opts.dataDir === undefined || this.#opts.secret === undefined || this.#opts.singleUser === undefined) {
      throw new Error('the app’s own server needs its data folder, its secret and its sign-in rule');
    }
    const input: BuildServerEnvInput = {
      dataDir: this.#opts.dataDir,
      secret: this.#opts.secret,
      bootToken: this.#bootToken,
      singleUser: this.#opts.singleUser,
      host: this.#host,
      ...(this.#port === undefined ? {} : { port: this.#port }),
      ...(this.#opts.telemetryOptIn === undefined
        ? {}
        : { telemetryOptIn: this.#opts.telemetryOptIn }),
      ...(this.#opts.logLevel === undefined ? {} : { logLevel: this.#opts.logLevel }),
      ...(this.#opts.staticRoot === undefined ? {} : { staticRoot: this.#opts.staticRoot }),
      ...(this.#opts.demoSeedScript === undefined
        ? {}
        : { demoSeedScript: this.#opts.demoSeedScript }),
      ...(this.#opts.bundledAddOnsDir === undefined
        ? {}
        : { bundledAddOnsDir: this.#opts.bundledAddOnsDir }),
      ...(this.#opts.bundledTemplatesDir === undefined ? {} : { bundledTemplatesDir: this.#opts.bundledTemplatesDir }),
      ...(this.#opts.inheritEnv === undefined ? {} : { inherit: this.#opts.inheritEnv }),
    };
    return buildServerEnv(input);
  }

  /** One fork + one handshake. */
  async #spawnAndWait(): Promise<ServerReadyInfo> {
    this.#supervise = false;

    let child: ServerChildLike;
    try {
      const built = this.#buildEnv();
      const env = built instanceof Promise ? await built : built;
      child = this.#fork({ entry: this.#opts.entry, env });
    } catch (error) {
      throw new ServerStartError(
        `Could not start the Adminium server process: ${
          error instanceof Error ? error.message : String(error)
        }`,
        {
          logPath: this.#log.path,
          excerpt: this.#log.recentLines(CRASH_EXCERPT_LINES),
          exitCode: null,
        },
      );
    }

    this.#child = child;

    // Pipe both streams before anything can be written to them — a boot that
    // dies in its first 50 ms is the one whose output matters most.
    if (child.stdout !== null && child.stdout !== undefined) {
      pipeStreamToLog(child.stdout, this.#log, '[server:out]');
    }
    if (child.stderr !== null && child.stderr !== undefined) {
      pipeStreamToLog(child.stderr, this.#log, '[server:err]');
    }

    const ready = this.#awaitReady(child);
    child.on('message', (raw) => {
      const parsed = parseServerMessage(raw);
      if (!parsed.ok) return;
      if (parsed.message.type === 'keep-model') {
        // Only from a project being built: nothing else has a model screen that writes here.
        if (this.#mode === 'design') for (const listener of [...this.#keepListeners]) listener(parsed.message.values);
        return;
      }
      if (parsed.message.type !== 'busy') return;
      for (const waiter of [...this.#busyWaiters]) waiter(parsed.message.busy);
    });
    child.on('exit', (code) => {
      this.#onExit(child, code);
    });

    const message = await ready;
    const info: ServerReadyInfo = {
      host: message.host,
      port: message.port,
      url: `http://${message.host}:${String(message.port)}`,
      migrationsApplied: message.migrations.applied,
      metaVersion: message.migrations.version,
      pid: child.pid,
    };
    this.#supervise = true;
    this.#setState({ status: 'ready', ...info });
    // Up: now, and not a moment sooner, it is given the keys (they are never in what it was started with).
    this.#tellModels();
    this.#log.write(
      `[main] server ready on ${info.url} (pid ${String(info.pid ?? 'unknown')}, ` +
        `${String(info.migrationsApplied)} migration(s) applied)`,
    );
    return info;
  }

  /**
   * The handshake.
   *
   * Three ways to lose: an `error` message (the child said why), an exit before
   * `ready` (it died), or silence for 30 s (it hung). A MALFORMED message is
   * deliberately NOT a fourth — it is logged and ignored, so a child babbling
   * junk lands on the timeout with its babble in the log excerpt rather than
   * failing instantly on a message we may simply not understand yet. That keeps
   * an additive protocol change from bricking a boot, and it costs nothing: the
   * timeout is the backstop either way.
   */
  #awaitReady(child: ServerChildLike): Promise<ServerReadyMessage> {
    return new Promise<ServerReadyMessage>((resolve, reject) => {
      let settled = false;
      const timeoutMs = this.#opts.readyTimeoutMs ?? (this.#opts.project === undefined ? DEFAULT_READY_TIMEOUT_MS : PROJECT_READY_TIMEOUT_MS);

      const finish = (fn: () => void): void => {
        if (settled) return;
        settled = true;
        this.#timers.clearTimeout(timer);
        fn();
      };

      const fail = (reason: string, exitCode: number | null): void => {
        finish(() => {
          reject(
            new ServerStartError(reason, {
              logPath: this.#log.path,
              excerpt: this.#log.recentLines(CRASH_EXCERPT_LINES),
              exitCode,
            }),
          );
        });
      };

      const timer = this.#timers.setTimeout(() => {
        fail(
          `The Adminium server did not start within ${String(
            Math.round(timeoutMs / 1000),
          )} seconds. See the log for details: ${this.#log.path}`,
          null,
        );
      }, timeoutMs);

      child.on('message', (raw) => {
        const parsed = parseServerMessage(raw);
        if (!parsed.ok) {
          this.#log.write(`[main] ignoring unrecognized server message: ${parsed.error}`);
          return;
        }
        if (parsed.message.type === 'error') {
          const { stage, message, detail } = parsed.message;
          if (detail !== undefined) this.#log.write(`[server:err] ${detail}`);
          fail(`The Adminium server failed to start (${stage}): ${message}`, null);
          return;
        }
        // An answer to `busy?` (asked by `busy()`) or a model saved: never a start's outcome.
        if (parsed.message.type === 'busy' || parsed.message.type === 'keep-model') return;
        const ready = parsed.message;
        finish(() => {
          resolve(ready);
        });
      });

      child.on('exit', (code) => {
        fail(
          `The Adminium server exited with code ${String(code)} before it finished starting. ` +
            `See the log for details: ${this.#log.path}`,
          code,
        );
      });
    });
  }

  #onExit(child: ServerChildLike, code: number): void {
    // A stale child's exit (we already replaced it) must not drive state.
    if (this.#child !== child) return;
    this.#child = null;
    for (const waiter of [...this.#busyWaiters]) waiter(null);

    for (const waiter of this.#exitWaiters) waiter(code);
    this.#exitWaiters.clear();

    const expected = this.#intent !== 'run';
    this.#log.write(
      `[main] server process exited with code ${String(code)}${expected ? ' (expected)' : ''}`,
    );
    if (expected) return;

    // Pre-`ready` exits belong to the handshake (see `#supervise`).
    if (!this.#supervise) return;
    this.#supervise = false;

    const now = this.#now();
    this.#unexpectedExits = [
      ...this.#unexpectedExits.filter((at) => now - at < this.#policy.windowMs),
      now,
    ];

    const decision = decideRestart({
      expected: false,
      exitCode: code,
      exitsInWindow: this.#unexpectedExits,
      policy: this.#policy,
    });

    this.#emitExit({
      code,
      signal: null,
      willRestart: decision.action === 'restart',
      giveUp: decision.action === 'give-up',
      logPath: this.#log.path,
    });

    if (decision.action === 'none') return;

    if (decision.action === 'give-up') {
      this.#log.write(`[main] ${decision.reason}`);
      this.#setState({
        status: 'failed',
        reason: decision.reason,
        exitCode: code,
        logPath: this.#log.path,
        excerpt: this.#log.recentLines(CRASH_EXCERPT_LINES),
      });
      return;
    }

    const reason =
      code === 0
        ? 'The server restarted itself.'
        : `The server stopped unexpectedly (exit code ${String(code)}).`;
    this.#setState({
      status: 'restarting',
      attempt: decision.attempt,
      delayMs: decision.delayMs,
      reason,
    });
    this.#log.write(
      `[main] restarting the server in ${String(decision.delayMs)}ms ` +
        `(attempt ${String(decision.attempt)})`,
    );
    this.#restartTimer = this.#timers.setTimeout(() => {
      this.#restartTimer = null;
      void this.#spawnAndWait().catch((error: unknown) => {
        this.#failFrom(error);
      });
    }, decision.delayMs);
  }

  #emitExit(exit: ServerExit): void {
    for (const listener of this.#exitListeners) listener(exit);
  }

  #cancelRestartTimer(): void {
    if (this.#restartTimer !== null) {
      this.#timers.clearTimeout(this.#restartTimer);
      this.#restartTimer = null;
    }
  }

  /** Post `shutdown`, wait, then `kill()`. Resolves once the child is gone. */
  async #closeChild(child: ServerChildLike): Promise<void> {
    // A project's server that is in the middle of a turn gets the time to end it and write that it did.
    const wasBusy = this.#opts.project === undefined ? null : await this.busy();
    if (this.#child !== child) return;
    const timeoutMs = this.#opts.shutdownTimeoutMs ?? (wasBusy === null ? DEFAULT_SHUTDOWN_TIMEOUT_MS : PROJECT_BUSY_SHUTDOWN_TIMEOUT_MS);
    return new Promise<void>((resolve) => {
      let settled = false;
      const done = (): void => {
        if (settled) return;
        settled = true;
        this.#timers.clearTimeout(timer);
        this.#exitWaiters.delete(waiter);
        resolve();
      };
      const waiter = (): void => {
        done();
      };
      this.#exitWaiters.add(waiter);

      const timer = this.#timers.setTimeout(() => {
        this.#log.write(
          `[main] the server ignored the shutdown request for ${String(timeoutMs)}ms; killing it`,
        );
        child.kill();
        done();
      }, timeoutMs);

      try {
        child.postMessage({ type: 'shutdown' });
      } catch {
        // The port is already torn down — the child is on its way out anyway.
        child.kill();
        done();
      }
    });
  }
}

function readyInfo(state: Extract<ServerState, { status: 'ready' }>): ServerReadyInfo {
  return {
    host: state.host,
    port: state.port,
    url: state.url,
    migrationsApplied: state.migrationsApplied,
    metaVersion: state.metaVersion,
    pid: state.pid,
  };
}
