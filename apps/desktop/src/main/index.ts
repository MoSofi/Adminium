// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The main-process entry.
 *
 * This module is the ONLY place the boot sequence's ORDER is written down, and
 * it owns nothing else: `config.ts` owns `config.json`, `server-manager.ts` owns
 * the utilityProcess and its restart policy, `window.ts` owns the window and its
 * navigation lockdown. What lives here is
 * the choreography between them, plus the two app-lifecycle rules that have
 * nowhere else to go — the single-instance lock and the macOS activate /
 * window-all-closed conventions.
 *
 * WHY IT IS INJECTABLE. A real Electron app cannot be launched headlessly, so an
 * entry that reached for `app` and `BrowserWindow` at module scope would be
 * literally untestable — every boot-order bug would have to be found by hand, in
 * a packaged build, by a person. So `createDesktopApp` takes ports
 * ({@link DesktopBootDeps}) and all Electron wiring is confined to
 * {@link electronBootDeps}, which runs only when this module is genuinely the
 * Electron main entry (see {@link isElectronMain} at the bottom). The unit suite
 * drives the sequence with fakes; the Playwright `_electron` suite covers
 * the real shell.
 */

import { constants, existsSync } from 'node:fs';
import { access, mkdir, readFile, readdir, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
// The whole module, not its `hostname`: a named import takes that name in the bundle, and an address template that
// reads `${hostname}` elsewhere in this file is then renamed under the offline gate's eyes.
import os from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  net,
  powerMonitor,
  powerSaveBlocker,
  safeStorage,
  session,
  shell,
} from 'electron';
import { z } from 'zod';

import type {
  DesktopBundledTextKind,
  DesktopConfigPatch,
  DesktopDiagnostics,
  DesktopPlatform,
  DesktopUpdateEvent,
  SetDataDirOptions,
  SetDataDirResult,
  DesktopStopWords,
  DesktopExportResult,
} from '../preload/api.js';
import { backupManifestSchema } from './backup-archive.js';
import {
  createBackupCoordinator,
  IDLE_THRESHOLD_SECONDS,
  type BackupCoordinator,
  type BackupServerControl,
  type BackupTransport,
} from './backup.js';
import { createCapabilityHost, type CapabilityGrantReader } from './capabilities/host.js';
import { createEscposPrinterProvider } from './capabilities/printer-escpos.js';
import {
  configPathFor,
  createDefaultConfig,
  defaultDataDirFor,
  detectCloudSyncFolder,
  loadConfig,
  redactConfig,
  resolveSecret,
  saveConfig,
  type ConfigLogger,
  type DesktopConfig,
  type SecretStorage,
  type UpdateMode,
} from './config.js';
import {
  lanShareUrls,
  probeBindable,
  suggestNextPort,
  WILDCARD_HOST,
  type ProbeResult,
} from './lan.js';
import { buildAppMenu, deployLinkShown, menuTranslator, type MenuHandlers, type MenuTranslate } from './menu.js';
import { createAboutDialogs, type AboutDialogs } from './about.js';
import { EPHEMERAL_PORT, generateBootToken, LOOPBACK_HOST } from '../server/env.js';
import { LAN_PORT_IN_USE, registerIpcHandlers, type DesktopRuntimeSnapshot, type ProjectExporting, type ProjectSharing, type PushedMenuLabels } from './ipc.js';
import { fetchGit, findGit, gitDownloadFor, removeUnfinishedGit, runProgram } from './git.js';
import { createDesktopLogging } from './logging.js';
import { createFolderFacts, createInstallPackages, createMakeProject, createUpdateProject, runToEnd, type MakeProjectDeps } from './make-project.js';
import { createDescribeExport, createImportExport } from './open-export.js';
import { carriedNpmDir, provideDesktopPrograms } from './programs.js';
import { firstFreePort, projectPortRange, seamGit, seamProject, sessionCookieNames, stopBusyWords } from './project.js';
import { realFolderDeps, rememberProject, type FolderDeps } from './projects.js';
import { exportFileName, writeProjectZip } from './export.js';
import { projectDataPaths } from './folder-open.js';
import { checkGuest } from './guest.js';
import { shareAddresses, sharePortFor } from './share.js';
import { createModelsStore, modelsFileFor, type ModelsStore } from './models.js';
import { createVersionsOffer, type VersionsOffer, type VersionsOfferDeps } from './versions-offer.js';
import { createStartService, displayPathOf, nameFromFolder, type StartChoice, type StartDeps, type StartService } from './start.js';
import {
  createTemplateLinks,
  createTemplateLinkTransport,
  isAdminiumLinkArgument,
  parseTemplateLink,
  templateLinkFromArgv,
  type TemplateLink,
  type TemplateLinkAsk,
  type TemplateLinks,
  type TemplateLinkTransport,
} from './template-link.js';
import {
  createServerManager,
  type CreateServerManagerOptions,
  type ServerExit,
  type ServerBusy,
  type ServerManager,
  type ServerReadyInfo,
  type ServerState,
} from './server-manager.js';
import {
  canSelfUpdate,
  createUpdateManager as buildUpdateManager,
  RELEASES_URL,
  resolveUpdateMode,
  type UpdateManager,
  type UpdaterPort,
} from './updates.js';
import {
  createNativeDialogs,
  createWindowManager,
  type CrashAction,
  type CrashScreenInfo,
  type DesktopWindows,
  projectPartition,
  type MicrophoneReader,
} from './window.js';

// ─── Pure policy ─────────────────────────────────────────────────────────────

/**
 * Files a launch argument may name. `.zip` is the backup archive; the SQLite
 * extensions are the ones "Open an existing SQLite file" dialog accepts, so a
 * double-click behaves like that dialog.
 */
export const LAUNCH_FILE_EXTENSIONS: readonly string[] = ['.zip', '.sqlite', '.db', '.sqlite3'];

/**
 * The first launch argument naming a file we know how to open, or `null`.
 *
 * Pure, because argv is the one part of with real edge cases and no way to
 * reproduce them by hand: Electron hands the second instance a full argv whose
 * head is the executable path and whose middle may carry Chromium switches
 * (`--allow-file-access-from-files`, `--original-process-start-time=…`). Options
 * are skipped rather than inspected, and the executable itself can never match,
 * because no extension listed above is one an executable carries. An
 * `adminium:` link is skipped too: a page chooses it, and one ending `.zip`
 * must never reach the restore flow.
 */
export function extractFileArgument(argv: readonly string[]): string | null {
  for (const arg of argv) {
    if (arg.startsWith('-')) continue;
    // A link is never a file, whatever it ends with: `template-link.ts` alone reads it.
    if (isAdminiumLinkArgument(arg)) continue;
    const lower = arg.toLowerCase();
    if (LAUNCH_FILE_EXTENSIONS.some((extension) => lower.endsWith(extension))) return arg;
  }
  return null;
}

export interface AppUrlOptions {
  host: string;
  port: number;
  /** No `config.json` ⇒ wizard rather than the app. */
  firstRun: boolean;
  /**
   * Present only while `config.singleUser` is on — with it off the
   * desktop-session route is not registered at all, and the SPA must land on the
   * standard login instead of waving a token nobody will accept.
   */
  bootToken?: string | undefined;
  /**
   * Where in the SPA to land. Defaults to `/`.
   *
   * Exists for exactly one caller — LAN toggle ({@link LAN_SHARE_PATH}) — and
   * the constraint on it is that a MAIN-PROCESS CONSTANT is the only legal
   * argument. This string becomes the window's URL, and the window's URL is what
   * navigation lockdown exists to control; a path that could be sourced from the
   * renderer would let the untrusted side choose where the trusted side
   * navigates. Nothing here validates it, because nothing here should have to.
   */
  path?: string | undefined;
}

/**
 * The URL the window loads once the server is ready.
 *
 * ALWAYS loopback, even when the server bound `0.0.0.0` because LAN share is
 * on. The window is a local client: navigation is locked to the loopback
 * origin, has the boot-token exchange reject non-loopback peers unconditionally
 * — so a window that addressed itself over the LAN interface would be refused
 * by our own auth route, and would drop a session cookie on an origin every
 * other device on the network can reach.
 */
/** Said when a setting of the classic server is asked for while a project is open. */
export const CLASSIC_ONLY_SETTING = 'This setting belongs to the app’s own server, not to a project. Close the project to change it.';

/**
 * Where the window goes for a project.
 *
 * While it is built: the Designer, with the one-use token after `#` (never part
 * of a request a log could hold). It signs the project's own owner in, once,
 * while that owner has no password: the same door `adminium design` opens in a
 * browser. With `ownerOnThisComputer` that owner is signed in there once they
 * have a password too. Shared: the dashboard's front door, with this start's
 * token the first time the app's window opens it.
 */
export function projectUrl(opts: { port: number; mode: 'design' | 'serve'; token: string | null; land?: 'dashboard' | undefined; /** A page of the project's own to arrive at instead (a path): where the person was before the server was stopped for them. */ to?: string | undefined }): string {
  const origin = `http://127.0.0.1:${String(opts.port)}`;
  // Shared: this boot's token, once, signs the project's owner in on this computer (the dashboard takes it from the
  // address and spends it before anything else is asked). Without one: the front door, and the sign-in page.
  if (opts.mode === 'serve') return opts.token === null ? `${origin}/` : `${origin}/?bootToken=${opts.token}`;
  // The token is taken on whatever page it arrives at: "Open dashboard" on Start lands on the dashboard's front door.
  const page = opts.to ?? (opts.land === 'dashboard' ? '/' : '/design');
  return opts.token === null ? `${origin}${page}` : `${origin}${page}#designToken=${opts.token}`;
}

export function appUrl(opts: AppUrlOptions): string {
  const hostname = opts.host === '0.0.0.0' || opts.host === '::' ? '127.0.0.1' : opts.host;
  const origin = `http://${hostname}:${String(opts.port)}`;
  // First run has no super-admin yet, so there is no session for a token to buy.
  if (opts.firstRun) return `${origin}/desktop/setup`;
  const path = opts.path ?? '/';
  if (opts.bootToken === undefined) return `${origin}${path}`;
  const url = new URL(path, origin);
  url.searchParams.set('bootToken', opts.bootToken);
  return url.toString();
}

/**
 * The two preconditions for putting a token in the window URL, in one place:
 * auto-login is enabled, and a token exists.
 *
 * Both are genuine `undefined` answers rather than an empty string, so this
 * spreads into {@link AppUrlOptions} instead of returning one — `bootToken: ''`
 * would be a token the server would compare and reject, and `appUrl` branches on
 * the KEY's absence.
 *
 * The second condition is not defensive padding: `ServerManager.bootToken` is
 * `null` until the first fork, and every caller here runs after `ready`. If it
 * is ever null at a call site, the honest URL is the one with no token — the SPA
 * then lands on the standard login rather than exchanging a `"null"` string.
 */
function bootTokenParam(singleUser: boolean, token: string | null): { bootToken?: string } {
  return singleUser && token !== null ? { bootToken: token } : {};
}

/**
 * Where toggle sends the window after the rebind — the panel the user was
 * looking at when they flipped it (`app/router.tsx`'s `/settings/desktop`).
 *
 * A LAN toggle always reloads the window, because it always changes the port and
 * therefore the origin ("Fixed port ⇒ stable URLs";: loopback shares are
 * ephemeral). Landing on `/` would be the mechanically correct thing and the
 * wrong one: the URLs the user just turned on are ON this page, and the toggle's
 * entire purpose is to reveal them.
 */
export const LAN_SHARE_PATH = '/settings/desktop';

/**
 * Where native "About Adminium" menu item sends the window. The same `/about`
 * route the Settings → About panel uses — "the native menu item opens the same
 * panel" — so there is one About surface, not two.
 *
 * A MAIN-PROCESS CONSTANT for the reason {@link AppUrlOptions.path} demands one:
 * this string becomes the window's URL, navigation lockdown exists to control
 * that. Sourcing it from the renderer would let the untrusted side pick where the
 * trusted side navigates. The navigation is a full load (no boot token — the
 * session cookie is already set), which is why it works from any app state and
 * cannot silently break the way a "menu → push → SPA subscriber" chain can if the
 * subscriber is ever unmounted.
 */
export const ABOUT_PATH = '/about';

// ─── LAN share ───────────────────────────────────────────────────────────────

/** A bind for the server child: its `ADMINIUM_HOST` + `ADMINIUM_PORT`. */
export interface ServerBinding {
  host: string;
  port: number;
}

/**
 * The bind `config.lanShare` implies.
 *
 * The `false` arm is not "leave it alone" — it is the explicit loopback +
 * ephemeral pair, i.e. exactly what boot step 5 forks with when the toggle is
 * off. That matters for `restart()`: the manager REMEMBERS the last host and
 * port it was given, so a disable that only passed `{ host: '127.0.0.1' }` would
 * keep the fixed 4600 and leave a loopback server squatting on the LAN port —
 * visibly "off" and still holding the socket that the next enable has to probe.
 */
export function lanBindingFor(config: DesktopConfig): ServerBinding {
  return config.lanShare.enabled
    ? { host: WILDCARD_HOST, port: config.lanShare.port }
    : { host: LOOPBACK_HOST, port: EPHEMERAL_PORT };
}

/**
 * The bind a config change implies, or `null` when it implies none.
 *
 * `null` for every patch that does not touch `lanShare` — which is most of them
 * (login toggle, update mode, backup schedule all write this same file) and none
 * of which has any business restarting the server. A port edit while sharing is
 * OFF is also `null`: nothing is bound to the old port, so there is nothing to
 * rebind, and the new number simply takes effect the next time the toggle goes
 * on.
 */
export function lanBindingChange(
  previous: DesktopConfig,
  next: DesktopConfig,
): ServerBinding | null {
  const was = previous.lanShare;
  const now = next.lanShare;
  if (was.enabled === now.enabled && was.port === now.port) return null;
  if (!was.enabled && !now.enabled) return null;
  return lanBindingFor(next);
}

// ─── Ports ───────────────────────────────────────────────────────────────────

/**
 * Electron's `app`, narrowed to what need. A port rather than the real object
 * because `app` is a sprawling EventEmitter bound to a live Chromium: faking this
 * shape is a page of code; faking `app` is not possible.
 */
export interface DesktopAppHost {
  /** `process.argv` of THIS launch. */
  readonly argv: readonly string[];
  /** `darwin` | `win32` | `linux` — drives the window-all-closed convention. */
  readonly platform: NodeJS.Platform;
  requestSingleInstanceLock(): boolean;
  onSecondInstance(handler: (argv: readonly string[]) => void): void;
  /**
   * macOS's `open-url`: an `adminium://` link the system hands a running (or
   * launching) app. Registered before `whenReady`, because a link that starts
   * the app arrives before it is ready. Absent where the platform has none.
   */
  onOpenUrl?(handler: (url: string) => void): void;
  onActivate(handler: () => void): void;
  onWindowAllClosed(handler: () => void): void;
  /**
   * Electron's `before-quit`. The ONLY moment at which the app is closing and
   * the child is still alive, which makes it the only place graceful shutdown
   * can happen — see {@link DesktopApp.start}'s quit hook.
   */
  onBeforeQuit(handler: (event: QuitEvent) => void): void;
  whenReady(): Promise<void>;
  quit(): void;
  /**
   * Queue a restart of this app, then end it — "relaunch", and the only way
   * data-directory change can take effect.
   *
   * On the host rather than a free function because it is app lifecycle, and
   * because the boot sequence is now its second caller: the `relaunch()` port
   * was the first, and two Electron `app.relaunch()` call sites would be two
   * chances to forget the `quit()` that actually ends the process.
   */
  relaunch(): void;
}

/** Electron's `Event`, narrowed to the one member the quit hook needs. */
export interface QuitEvent {
  preventDefault(): void;
}

/** The config and the secret, as the boot sequence needs them. Backed by config.ts. */
export interface DesktopConfigPort {
  /** Step 2. `firstRun` ⇔ `config.json` was absent; the config is then a default. */
  load(): Promise<{ config: DesktopConfig; firstRun: boolean }>;
  /**
   * Step 3. Returns the plaintext secret plus the storage mode the About screen
   * warns on, persisting the config when resolution changed it (a freshly
   * generated secret, or a plaintext→safeStorage upgrade).
   */
  resolveSecret(config: DesktopConfig): Promise<{ secret: string; secretStorage: SecretStorage }>;
  /**
   * Can the app actually use `dir` as its data directory? Creates it (and its
   * parents) when absent.
   *
   * A port, not an inline `mkdir`, for the reason everything else here is one:
   * this module holds the boot ORDER and touches no I/O, so a `node:fs` import
   * would make the sequence untestable in exactly the place a data-directory
   * change most needs a test.
   *
   * It must be answered BEFORE the write. A `dataDir` that cannot be created is
   * a config.json that boots into a crash screen on the very next launch — and
   * since the next launch is the whole point of a data-dir change, that failure
   * would arrive with no UI left to report it.
   */
  ensureDataDir(dir: string): Promise<{ ok: true } | { ok: false; reason: string }>;
  /**
   * Persist a config the bridge's `setConfig` has just patched (atomic write). Not
   * part of the boot sequence — the boot's own writes are decided inside {@link
   * DesktopConfigPort.load} / {@link DesktopConfigPort.resolveSecret} — but the
   * same file, so the same port owns it.
   */
  save(config: DesktopConfig): Promise<void>;
}

/**
 * The live state bridge reads and writes (`main/ipc.ts`'s ports).
 *
 * Handed to {@link DesktopBootDeps.registerBridge} rather than assembled inside
 * `electronBootDeps` because all three answers change as the boot progresses,
 * and only the boot sequence knows when: `runtime` is `null` until step 2 and
 * gains its port at step 7, and `config` is not read until step 2 either.
 */
export interface DesktopBridgeContext {
  /** `null` until has run — `getRuntimeInfo` then answers UNAVAILABLE. */
  runtime: () => DesktopRuntimeSnapshot | null;
  /** The live `config.json`. Throws before step 2. */
  readConfig: () => DesktopConfig;
  /** Merge a patch into the live config and persist it. */
  writeConfig: (patch: DesktopConfigPatch) => Promise<void>;
  /** The data-directory change — gate, write, relaunch. */
  setDataDir: (opts: SetDataDirOptions) => Promise<SetDataDirResult>;
  /**
   * The renderer's localized menu labels. Stores them and rebuilds the native
   * menu (see {@link DesktopBootDeps.installMenu}). Registered with the bridge
   * like the other ports here, so `main/ipc.ts`'s `setMenuLabels` handler
   * routes a push straight to it.
   */
  setMenuLabels: (labels: PushedMenuLabels) => void;
  /** The first screens' service while Start is what the window holds; `null` otherwise. */
  start?: (() => StartService | null) | undefined;
  /** The project the window holds (`info` is `null` in the classic server), and the way out of it. */
  project?:
    | {
        info: () => { root: string; displayPath: string; name: string; mode: 'design' | 'serve' } | null;
        close: () => Promise<boolean>;
        setStopWords?: ((words: DesktopStopWords) => void) | undefined;
        sharing?: (() => ProjectSharing | null) | undefined;
        exporting?: (() => ProjectExporting | null) | undefined;
        /** The offer to keep versions, of the project that is open. */
        versions?: (() => VersionsOffer | null) | undefined;
      }
    | undefined;
}

/** What the boot sequence knows about itself; `getRuntimeInfo` reads it. */
export interface DesktopRuntimeState {
  readonly dataDir: string;
  readonly firstRun: boolean;
  /** `plain` makes the About screen show its warning banner. */
  readonly secretStorage: SecretStorage;
  /** Resolved by the handshake; `-1` until then. */
  readonly serverPort: number;
}

export interface DesktopBootDeps {
  host: DesktopAppHost;
  /** */
  config: DesktopConfigPort;
  /** */
  windows: DesktopWindows;
  /**
   * A factory rather than an instance, because the boot sequence only learns
   * the dataDir and the secret at steps 2–3.
   */
  createServerManager: (opts: CreateServerManagerOptions) => ServerManager;
  /** 32 random bytes, hex, per boot. Never persisted, never logged. */
  createBootToken: () => string;
  /**
   * The collision pre-flight: can the child bind `host:port` right now?
   *
   * A port because it opens a real socket, which a unit suite cannot do
   * deterministically — a free port on the test runner is not a fact, it is a
   * race. `main/lan.ts`'s `probeBindable` is the production implementation and
   * explains why this runs BEFORE the restart rather than being discovered by
   * it.
   */
  probeLanPort: (host: string, port: number) => Promise<ProbeResult>;
  /** `<userData>/logs`; the manager rotates `adminium-server.log` in it. */
  logsDir: string;
  /** Absolute path to the forked bundle — `out/server/index.js`. */
  serverEntry: string;
  /**
   * The dashboard build, for `ADMINIUM_STATIC_ROOT`.
   *
   * The window navigates to `http://127.0.0.1:<port>/` and the embedded server
   * is what answers — so a server that was never told where the SPA is serves a
   * 404 and the app is a blank window over a healthy backend. Optional only
   * because the dev loop has no copied build and the server's own candidate
   * list finds `apps/dashboard/dist` instead; a packaged app has no such
   * fallback (copies the build to `out/dashboard`, and `@adminium/dashboard` is
   * a devDependency electron-builder prunes), which is exactly why omitting it
   * here was invisible in dev and fatal in production.
   */
  staticRoot?: string | undefined;
  /**
   * The wizard's demo card: the path to `resources/demo/demo-seed.mjs`, which the
   * server imports to seed the demo database.
   *
   * Optional for the same reason `staticRoot` is — the suites do not pass it —
   * but the shipped app always does ({@link bundledDemoSeedScript}). Omitted ⇒
   * the server registers no demo route and the wizard's fourth card is dead.
   */
  demoSeedScript?: string | undefined;
  /**
   * `resources/add-ons-bundle`, the pre-verified bundled add-on set the
   * embedded server seeds copy-if-absent at boot. Optional for the reason
   * `demoSeedScript` is — the suites do not pass it — but the shipped app
   * always does ({@link bundledAddOnsBundleDir}). Passing a path that does not
   * exist is fine (dev runs, where the fetch never ran): `buildServerEnv` emits
   * the variable only when the directory is really there.
   */
  bundledAddOnsDir?: string | undefined;
  /**
   * `resources/templates-bundle`, the launch site templates, listed and
   * remixed while the templates list can't be read. Optional as
   * {@link bundledAddOnsDir} is, and emitted to the server only when the
   * directory exists ({@link bundledTemplatesBundleDir}).
   */
  bundledTemplatesDir?: string | undefined;
  /**
   * Wire `ipcMain` handlers — called ONCE, before the first window.
   *
   * A port rather than a call to `registerIpcHandlers` inside `start()`, for the
   * reason every other Electron touch here is one: the handler set needs
   * `ipcMain`, native dialogs, the CapabilityHost and the updater, none of which
   * a unit test can supply. What the sequence owns — and what a test must be
   * able to assert — is the ORDER: this must run before `windows.showBoot()`,
   * because the preload reads `platform`/`versions` with a `sendSync` at load
   * time and THROWS if nothing answers, which fails the whole preload and leaves
   * `window.adminiumDesktop` undefined for the life of the window.
   */
  registerBridge: (context: DesktopBridgeContext) => void;
  /** Help → "Show logs" and the crash page's `logs` button: reveal
   * `<userData>/logs`. */
  showLogs: () => Promise<void>;
  /**
   * A FACTORY, for the same reason `createServerManager` is one: the coordinator
   * needs the `dataDir` (step 2) and the ServerManager (step 5), neither of
   * which exists when the deps are built.
   *
   * `electronBootDeps` supplies the parts that need Electron — the native
   * dialogs, `powerMonitor`, and the transport that reaches the server carrying
   * the WINDOW'S session cookie (see `backup.ts`'s header). The boot sequence
   * supplies the parts only it knows.
   */
  createBackup: (wiring: BackupWiring) => BackupCoordinator;
  /**
   * The native menu, (re)installed. A port because `Menu.setApplicationMenu`
   * needs a ready app and real Electron, and because the File items it wires
   * ("Back up now…" / "Restore from backup…") only have handlers once the
   * coordinator above exists — which is why this is CALLED from the boot
   * sequence rather than at module scope in `menu.ts`.
   *
   * Takes BOTH the handlers and the {@link MenuTranslate} because "menu
   * rebuilds on locale change" makes install a repeated act: the boot sequence
   * calls this once at step 5 with the en-US default, then again every time the
   * renderer pushes a new locale ({@link DesktopBridgeContext.setMenuLabels}),
   * carrying the same handlers and a fresh `t`.
   */
  installMenu: (opts: { handlers: MenuHandlers; t: MenuTranslate }) => void;
  /**
   * The native About box and the menu's update check, answered in a dialog
   * (`about.ts`). Optional so the boot suite can leave it out: About is then
   * disabled where it has no page to open, and a menu check runs silently.
   */
  aboutDialogs?: AboutDialogs | undefined;
  /**
   * File → "Restore from backup…" — `openFile({ kind: 'backup' })`.
   *
   * Separate from the coordinator because the coordinator takes a PATH: the
   * other two entry points (the launch argument, and Settings → Desktop →
   * Backups) already have one, and a `restoreFrom()` that opened its own dialog
   * could not serve them.
   */
  pickBackupFile: () => Promise<string | null>;
  /**
   * Build the updater for this launch, or `null` when there must not be one. A
   * port — like `createServerManager` / `createBackup` — because the mode lives
   * in `config.json` (known at step 2) and the updater needs electron-updater
   * plus the ipc event sink, neither of which a unit suite can supply.
   *
   * `null` is the CORRECTNESS contract for `disabled`: the port resolves the
   * `ADMINIUM_DISABLE_UPDATES=1` override (a `process.env` fact this
   * Electron-free sequence must not read) and, on that path, never even loads
   * electron-updater — so an air-gapped install makes zero non-loopback requests.
   * The boot owns only WHEN this is called (step 5, after the config load that
   * carries the mode) and WHAT it wires to (the Help menu's "Check for updates…",
   * and — through the port's own closure — the ipc `updates` getter).
   *
   * A throw is taken as `null`: the launch goes on with no updater.
   */
  createUpdateManager: (input: { mode: UpdateMode }) => UpdateManager | null;
  /**
   * Does the env kill-switch (`ADMINIUM_DISABLE_UPDATES=1`) force updates off for
   * this launch? A `process.env` fact this Electron-free sequence must not read
   * itself — the same reason `createUpdateManager` resolves the override behind
   * its own port — so it is injected as a boot constant and carried into the
   * runtime snapshot (`DesktopRuntimeSnapshot.updatesDisabledByEnv`) so About
   * panel reports the mode the updater actually runs in, not the raw config.
   */
  updatesDisabledByEnv: boolean;

  // ── a project folder (plan 66) ──
  /**
   * The project folder to open instead of the classic server, or
   * `undefined`.
   *
   * WHOEVER SETS THIS HAS ALREADY ASKED. Opening a folder builds and runs the
   * code in it (`adminium.config.ts`, hooks, actions, its apps): the trust
   * question, the folder's state and the install of its packages are main's to
   * settle BEFORE this is set (spec 08). The boot sequence below forks; it does
   * not ask. Until the app's own first screens exist the only thing that sets
   * it is the test seam in the production wiring, which a packaged app ignores.
   */
  openProject?: { readonly root: string } | undefined;
  /**
   * The first screens (Start, New app). Present: a launch with nothing to open
   * shows Start and waits for the person's choice; "Use my own database" then
   * goes on into the classic server exactly as a launch without this does.
   * Absent (every boot test that predates the screens): the classic server
   * at once. A file handed to the app at launch belongs to the classic
   * server and skips Start.
   */
  startScreen?:
    | {
        readonly folder: FolderDeps;
        readonly chooseDirectory: StartDeps['chooseDirectory'];
        readonly makeProject?: StartDeps['makeProject'];
        readonly installPackages?: StartDeps['installPackages'];
        readonly folderFacts?: StartDeps['folderFacts'];
        readonly updateProject?: StartDeps['updateProject'];
        readonly chooseFile?: StartDeps['chooseFile'];
        /** File → "Open a project…": the picker for an "Export everything" file, and the engine's reading and import of one. */
        readonly chooseExportFile?: StartDeps['chooseExportFile'];
        readonly describeExport?: StartDeps['describeExport'];
        readonly importExport?: StartDeps['importExport'];
        readonly checkGuest?: StartDeps['checkGuest'];
        /** Whether the classic server was ever set up in this data folder. */
        readonly classicUsed: (config: DesktopConfig) => boolean;
      }
    | undefined;
  /** A free port for a project's server, asked for before every fork (from 4700, as `adminium design` does). */
  pickProjectPort?: ((mode: 'design' | 'serve') => Promise<number>) | undefined;
  /** The app's own bundled apps, as an absolute path. */
  bundledAppsDir?: string | undefined;
  /**
   * Makes this launch's stand-ins and says where the app's own programs are
   * (`ADMINIUM_DESKTOP_PROGRAMS`, JSON). Called once per project boot.
   */
  projectPrograms?: (() => string | Promise<string>) | undefined;
  /**
   * The model keys the app keeps (`models.ts`), for a project that is being
   * built. Left out: a project's server is told none, and the Designer's model
   * screen has nowhere to save one.
   */
  models?: ModelsStore | undefined;
  /**
   * git on this computer, for the offer to keep versions: whether the last
   * `projectPrograms()` found one, the file there is to fetch, and the fetch.
   * Left out: nothing is offered (a build that cannot look).
   */
  projectGit?:
    | {
        readonly found: () => boolean;
        readonly bytes: number | null;
        readonly platform: string;
        readonly fetch: VersionsOfferDeps['fetch'];
        readonly installAppleTools?: (() => Promise<void>) | undefined;
        readonly log?: ((line: string) => void) | undefined;
      }
    | undefined;
  /**
   * The environment a project's server starts from, before main's own block
   * is laid over it (and the stripped names are taken out). A terminal's
   * server has the person's environment: their PATH is where `git` is found
   * (versions), their proxy settings are how a package is fetched. The classic
   * server's child inherits nothing, and still does.
   */
  projectEnv?: NodeJS.ProcessEnv | undefined;
  /**
   * Asked before the app ends a project's server that is in the middle of
   * something. Resolves `true` to go on, `false` to leave it running. Left
   * out: nobody to ask, and the app goes on.
   */
  confirmStopBusy?: ((busy: ServerBusy, why: 'quit' | 'close' | 'share', words: DesktopStopWords | null) => Promise<boolean>) | undefined;
  /**
   * "Open in Adminium Designer" (`template-link.ts`): the server's two answers
   * over the window's session, the native question, and a log line. Left out:
   * `adminium://` links are dropped.
   */
  templateLinks?: { transport: TemplateLinkTransport; ask: TemplateLinkAsk; log?: ((line: string) => void) | undefined } | undefined;
  /**
   * What "Export this project…" needs of the machine: the system's save
   * dialog, the file manager, and what this build is (for the export's stamp).
   * Left out: a project cannot be exported from this build.
   */
  exporting?:
    | {
        readonly saveAs: (opts: { title: string; defaultName: string }) => Promise<string | null>;
        readonly showInFolder: (path: string) => Promise<void>;
        readonly stamp: () => { system: string; chip: string; engine: string };
      }
    | undefined;
  /**
   * What sharing a project on the network needs of the machine: its name, a
   * port's being free, and keeping it awake while others use it. Left out: a
   * project cannot be shared from this build.
   */
  sharing?:
    | {
        readonly hostname: () => string;
        readonly isFree: (port: number) => Promise<boolean>;
        /** Ask the system not to sleep while shared (`true`), or let it again. */
        readonly keepAwake?: ((on: boolean) => void) | undefined;
      }
    | undefined;
}

/** What {@link DesktopBootDeps.createBackup} needs from the boot sequence. */
export interface BackupWiring {
  /** The live `config.json` — `autoBackup`, and the redacted copy for the zip. */
  readConfig: () => DesktopConfig;
  /** `dataDir`: where a restore unpacks and moves the old data aside. */
  dataDir: string;
  /** Stop/start/`metaVersion` — restore drives the child through these. */
  server: BackupServerControl;
  /**
   * `http://127.0.0.1:<port>`, or `null` before the handshake.
   *
   * A getter, not a string: the child listens on `:0` and comes back on a
   * DIFFERENT port after every restart, so a captured origin would be stale the
   * first time the LAN toggle flipped — and a backup posting to a dead port is a
   * failure the user sees as "backup broken".
   */
  serverOrigin: () => string | null;
}

export interface DesktopApp {
  start(): Promise<void>;
  /** Filled in as the sequence progresses; `null` until step 2 has run. */
  readonly runtime: DesktopRuntimeState | null;
}

// ─── The boot sequence ───────────────────────────────────────────────────────

/**
 * Wire steps 1–9. The step numbers in the comments are the doc's, and keeping
 * them in the source is deliberate: the ORDER *is* the specification here, and
 * reordering it fails silently. Splash after the handshake is a blank window
 * for up to 30 s; the lock after `whenReady` is two servers writing one data
 * directory.
 *
 * Note what is NOT here: the restart policy. It belongs to the ServerManager,
 * which is the only thing that knows how many children have died and when. The
 * shell renders the outcome and holds no opinion about it.
 */
export function createDesktopApp(deps: DesktopBootDeps): DesktopApp {
  const { host, windows } = deps;
  let runtime: DesktopRuntimeState | null = null;
  /** The live `config.json` — `null` until step 2, then always current. */
  let config: DesktopConfig | null = null;
  /**
   * `null` until step 5. The crash-action handler and the quit hook are both
   * installed BEFORE that (they have to be — a boot can fail at step 2, and the
   * crash page it opens has a Quit button), so both read this rather than close
   * over a manager that does not exist yet.
   */
  let manager: ServerManager | null = null;
  /**
   * `null` until step 5, for the same reason `manager` is: the backup coordinator
   * needs the dataDir and the ServerManager. The file-argument router below is
   * installed at step 1 and reads this rather than closing over it — a
   * double-click that lands before the boot finishes must not be handed to
   * `undefined`.
   */
  let backup: BackupCoordinator | null = null;
  /** The croner handle. Stopped on quit so it cannot fire into a closing app.
   * */
  let stopAutoBackup: (() => void) | null = null;
  /** The first screens' service, made when Start is shown; kept after the choice for {@link StartService.trustNow}. */
  let startService: StartService | null = null;
  /** Start is what the window holds: only then are its bridge calls answered. */
  let startOpen = false;
  /** Set by `start()`; `null` before it and in a boot that cannot return to Start. */
  let closeProject: (() => Promise<boolean>) | null = null;
  /** An export picked with File → "Open a project…", for Start to open as it is shown (`StartService.state`). */
  let pendingExport: string | null = null;
  /** The quit and close questions in the page's language: the last ones a project's page handed over. */
  let stopWords: DesktopStopWords | null = null;
  /** The offer to keep versions, of the project that is open. */
  let versionsOffer: VersionsOffer | null = null;
  /** Build and Share, of the project that is open. */
  let projectSharing: ProjectSharing | null = null;
  /** "Export this project…", of the project that is open. */
  let projectExporting: ProjectExporting | null = null;
  /**
   * The updater, `null` until step 5 and `null` forever in `disabled` mode.
   * Held here — rather than a step-5 const — for the quit hook below, which
   * `dispose()`s it so its 30 s / 24 h schedules cannot fire into a closing app
   * (the same reason `stopAutoBackup` lives at this scope).
   */
  let updateManager: UpdateManager | null = null;
  /**
   * Where the NEXT `ready` should land the window, consumed once.
   *
   * A one-shot rather than a parameter because the `subscribe` listener that
   * navigates is a single handler for every restart in the app's life — a crash
   * recovery, the 3-in-60 s policy's re-fork, toggle all arrive at it as the
   * same `ready`. Only the toggle knows the user was mid-flow on a particular
   * page, so only the toggle leaves a note; everything else finds `null` and
   * gets `/`, which is the right answer for a restart nobody asked for.
   */
  let pendingAppPath: string | null = null;

  /**
   * The menu state, held across rebuilds. `menuLabels` is the last locale the
   * renderer pushed (`null` ⇒ the en-US boot menu); `menuHandlers` is the
   * command set assembled at step 5. "The menu rebuilds on locale change" makes
   * install a repeated act — a push after step 5 rebuilds with the new labels
   * and the SAME handlers — so both go through {@link rebuildMenu}, the one
   * place that turns the pair into an installed native menu. A push that arrives
   * before step 5 (it cannot: the renderer that sends it only loads at step 8)
   * would still be safe — the empty `menuHandlers` gives a titles-only menu that
   * step 5 immediately supersedes.
   */
  let menuLabels: PushedMenuLabels | null = null;

  /**
   * "Open in Adminium Designer" (`template-link.ts`): one link at a time, asked
   * about in the page's last words, made in the project open in the Designer.
   * `null` when the shell gave no transport: links are then dropped.
   */
  const linkDeps = deps.templateLinks;
  const templateLinks: TemplateLinks | null =
    linkDeps === undefined
      ? null
      : createTemplateLinks({
          target: () => {
            const open = manager;
            if (open === null || open.project === null || open.project.mode !== 'design' || open.state.status !== 'ready') return null;
            const port = open.state.port;
            return { origin: `http://127.0.0.1:${String(port)}`, root: open.project.root, port };
          },
          lookup: (target, link) => linkDeps.transport.lookup(target, link),
          remix: (target, link) => linkDeps.transport.remix(target, link),
          open: (target, sessionId) =>
            windows.loadApp(projectUrl({ port: target.port, mode: 'design', token: null, to: `/design/${encodeURIComponent(sessionId)}` }), { preview: true }),
          ask: (options) => linkDeps.ask(options),
          words: () => menuTranslator(menuLabels),
          log: (line) => linkDeps.log?.(line),
        });
  /** A link from argv or `open-url`, already read by its parser: a refused one is only logged. */
  const takeLink = (link: TemplateLink | 'refused' | null): void => {
    if (link === null) return;
    if (link === 'refused') {
      linkDeps?.log?.('[template-link] refused a link that is not adminium://template/<key>@<version> alone after --');
      return;
    }
    templateLinks?.receive(link);
  };
  let menuHandlers: MenuHandlers = {};
  const rebuildMenu = (): void => {
    deps.installMenu({ handlers: menuHandlers, t: menuTranslator(menuLabels) });
  };
  /**
   * "Check for Updates…" from the menu: answered in a dialog — up to date, an
   * update to download, or could not check. Without the dialogs port, the bare
   * check (an `available` still reaches the page's toaster).
   */
  /**
   * `deps.createUpdateManager`, where a throw means no updater for this launch
   * (`null`, as `disabled` is) rather than a boot that stops. Building the updater
   * can throw (electron-updater refuses a version that is not semver), and every
   * caller sits in a promise nobody awaits: the throw left the window on Start,
   * with no crash screen and nothing said. The Electron port logs the reason.
   */
  const makeUpdateManager = (mode: UpdateMode): UpdateManager | null => {
    try {
      return deps.createUpdateManager({ mode });
    } catch {
      return null;
    }
  };
  const checkFromMenu = (manager: UpdateManager): void => {
    if (deps.aboutDialogs === undefined) {
      void manager.checkForUpdates();
      return;
    }
    void deps.aboutDialogs.checkForUpdates({ t: menuTranslator(menuLabels), manager });
  };
  /** `base` plus About and Check for Updates, each only when there is one: an absent handler is a disabled item. */
  const withOpenExport = (): Pick<MenuHandlers, 'openProject'> => {
    const item = openExportItem();
    return item === undefined ? {} : { openProject: item };
  };
  const withHandlers = (base: MenuHandlers, about: (() => void) | undefined, check: (() => void) | undefined): MenuHandlers => ({
    ...base,
    ...(about === undefined ? {} : { about }),
    ...(check === undefined ? {} : { checkForUpdates: check }),
  });
  /**
   * File → "Open a project…": the system's picker for an "Export everything" file, then Start, which opens it as a
   * NEW project. From an open project, the project is closed first (with the same question a busy one asks); the
   * export never goes into it. `undefined` (a disabled item) in a build without the picker.
   */
  const openExportItem = (): (() => void) | undefined => {
    const pick = deps.startScreen?.chooseExportFile;
    if (pick === undefined || windows.showStart === undefined) return undefined;
    return () => {
      void (async () => {
        const file = await pick({ title: menuTranslator(menuLabels)('file.openProject').replace(/…$/, '') });
        if (file === null) return;
        pendingExport = file;
        if (startOpen) {
          // Start is shown: shown again, it reads the file as it loads.
          await windows.showStart?.();
          return;
        }
        const closed = closeProject === null ? false : await closeProject().catch(() => false);
        if (!closed) pendingExport = null;
      })();
    };
  };
  /** The native About box, with its "Check for Updates…" button when `check` is given. `undefined` (a disabled item) without the port. */
  const aboutBox = (check: (() => void) | undefined): (() => void) | undefined => {
    const dialogs = deps.aboutDialogs;
    if (dialogs === undefined) return undefined;
    return () => void dialogs.about({ t: menuTranslator(menuLabels), check });
  };

  /**
   * What to do with a file the OS handed us.
   *
   * A `.zip` is a backup and belongs to restore, which runs ENTIRELY in this
   * process — validate, confirm, stop, unpack, start — and needs no SPA at all.
   * That matters: `window.ts`'s `pendingFileArgument` note says delivering a
   * launch file to the renderer needs a new bridge method, and for a backup it
   * turns out nothing does. Everything else (`.sqlite`, `.db`, `.sqlite3`) is
   * "Open an existing SQLite file", which IS the wizard's, and is still held for
   * to collect.
   */
  const routeFileArgument = (file: string): void => {
    if (!file.toLowerCase().endsWith('.zip')) {
      windows.handleFileArgument(file);
      return;
    }
    const coordinator = backup;
    if (coordinator === null) {
      // Pre-step-5: nothing can restore yet. Hold it the same way a `.sqlite`
      // is held rather than dropping it silently — the boot below drains
      // `pendingFileArgument()` once the coordinator exists.
      windows.handleFileArgument(file);
      return;
    }
    void coordinator.restoreFrom(file);
  };

  /**
   * The toggle, end to end: "flipping the toggle updates `config.lanShare` …
   * and gracefully restarts the utilityProcess with `ADMINIUM_HOST=0.0.0.0`,
   * `ADMINIUM_PORT=4600`".
   *
   * ─── The order is the whole design, and each step earns its place ───────────
   *
   * 1. **Probe before writing.** wants "an inline error with a 'Try 4601'
   * suggestion", and only a failure that changes NOTHING can be rendered inline:
   * the moment this function writes or restarts, the window navigates to a new
   * origin (step 4) and the renderer awaiting this call is gone, so an error
   * thrown after that point has nobody left to show it to. Probing first keeps
   * the overwhelmingly common failure — a port something else already holds —
   * inside one IPC round-trip with no side effects at all. See `lan.ts`'s
   * `probeBindable` for why this is a pre-flight and not a lock.
   * 2. **Write, then restart.** The reverse order would leave a server bound to
   *    the LAN with a `config.json` that says it is not — and `config.json` is
   * what the NEXT boot reads, so a crash in the window between the two would
   *    resolve to "silently sharing on the next launch".
   * 3. **Revert on failure, both halves.** A restart that fails leaves the app
   *    with no server AND a config that will fail the same way at every future
   *    launch: a brick, made by a settings toggle. So the file goes back and the
   *    child is brought up on loopback, which is the bind that was working sixty
   *    milliseconds ago.
   * 4. The window's re-navigation is `subscribe`'s, not this function's — a
   *    restart produces a `ready` and that listener already exists to handle
   *    every one of them. All this does is leave {@link pendingAppPath} so the
   *    reload lands back on the panel.
   */
  const applyLanShare = async (
    previous: DesktopConfig,
    next: DesktopConfig,
    binding: ServerBinding,
  ): Promise<void> => {
    const target = manager;
    if (target === null) {
      // No child yet — a toggle during boot steps 1–4. There is nothing to
      // rebind because there is nothing bound; step 5 forks against this file.
      await deps.config.save(next);
      config = next;
      return;
    }

    // Step 1. Only when going ON: releasing a port cannot collide with anything.
    if (next.lanShare.enabled) {
      const probe = await deps.probeLanPort(binding.host, binding.port);
      if (!probe.ok) throw lanBindError(binding.port, probe);
    }

    // Step 2.
    await deps.config.save(next);
    config = next;
    pendingAppPath = LAN_SHARE_PATH;

    try {
      await target.restart(binding);
      // `subscribe` navigates on the resulting `ready`.
    } catch (error) {
      // Step 3. Put the file back FIRST: if the rebind below also fails, the
      // crash screen's Restart button re-forks from `config`, and it must find
      // the bind that worked rather than the one that just did not.
      pendingAppPath = null;
      await deps.config.save(previous);
      config = previous;
      try {
        await target.restart(lanBindingFor(previous));
      } catch (revertError) {
        // Both binds are gone. Nothing is listening and the window is pointed at
        // a dead port, so this is the one path here that owes the user a screen
        // — `restart()` rejects rather than emitting an exit, so `onExit` will
        // never fire and without this the app is a blank window forever.
        await windows.showCrash(crashFromStartError(revertError));
      }
      throw error;
    }
  };

  return {
    get runtime() {
      return runtime;
    },

    async start(): Promise<void> {
      // Step 1. Before anything touches the data dir: a second copy of this app
      // opens the same SQLite files with a second set of writers, which is the
      // corruption cloud-sync warning exists to prevent — self-inflicted.
      if (!host.requestSingleInstanceLock()) {
        host.quit();
        return;
      }
      host.onSecondInstance((argv) => {
        windows.focus();
        // A link first, by its own parser, and only on the two systems that hand it over in argv.
        if (host.platform !== 'darwin') {
          const link = templateLinkFromArgv(argv);
          if (link !== null) {
            takeLink(link);
            return;
          }
        }
        const file = extractFileArgument(argv);
        if (file !== null) routeFileArgument(file);
      });
      // macOS: before `whenReady`, so the link that launched the app is not missed. It waits for `ready()`.
      host.onOpenUrl?.((url) => {
        takeLink(parseTemplateLink(url) ?? 'refused');
      });
      // Windows and Linux: the link that launched the app, which also waits.
      if (host.platform !== 'darwin') takeLink(templateLinkFromArgv(host.argv));

      // Single window; closing the last one quits everywhere but macOS,
      // where `activate` re-creates it.
      host.onWindowAllClosed(() => {
        if (host.platform !== 'darwin') host.quit();
      });
      host.onActivate(() => {
        if (!windows.exists()) void windows.reopen();
      });

      await host.whenReady();

      // The bridge, BEFORE anything can create a window — which is why it is
      // here and not next to the ServerManager it has nothing to do with. The
      // preload runs `sendSync(bootstrap)` at load time and throws when nothing
      // answers, so a window created before this line has no bridge AT ALL:
      // `window.adminiumDesktop` is undefined, every affordance is dead,
      // "Require login on this device" is unreachable. That includes the crash
      // screen below — a boot that fails at step 2 still opens a window.
      deps.registerBridge({
        runtime: () =>
          runtime === null
            ? null
            : {
                dataDir: runtime.dataDir,
                secretStorage: runtime.secretStorage,
                serverPort: runtime.serverPort,
                // A boot constant (the env var does not change mid-session), so
                // it is safe to read straight off the injected dep here — and it
                // makes `getRuntimeInfo` truthful the moment a runtime exists
                // (step 2), not only once the updater is built (step 5).
                updatesDisabledByEnv: deps.updatesDisabledByEnv,
              },
        readConfig: () => {
          if (config === null) {
            throw new Error('the desktop config has not been loaded yet.');
          }
          return config;
        },
        writeConfig: async (patch) => {
          if (config === null) {
            throw new Error('the desktop config has not been loaded yet.');
          }
          const previous = config;
          const next = applyConfigPatch(previous, patch);
          // With a project open, the network switch would restart the PROJECT's
          // server on the classic server's port. Sharing a project is its own state.
          if (manager?.project != null && patch.lanShare !== undefined) {
            throw new Error(CLASSIC_ONLY_SETTING);
          }
          const binding = lanBindingChange(previous, next);
          if (binding === null) {
            await deps.config.save(next);
            config = next;
            return;
          }
          await applyLanShare(previous, next, binding);
        },
        /**
         * The wizard's "Change…", end to end: gate, write, relaunch.
         *
         * WHY THIS RELAUNCHES THE APP rather than restarting the child. The
         * server was forked against `ADMINIUM_DATA_DIR` at step 5 and derives
         * `ADMINIUM_META_DSN` from it; the BackupCoordinator captured the same
         * value at step 5 for the same reason. Both are snapshots of a decision
         * this boot already made, and there is no in-place way to un-make it —
         * which is precisely why says to choose NOW, and calls a later change "a
         * guarded operation (quit-and-move instructions)".
         *
         * The wizard survives it because the wizard was never the thing that
         * knew: `/desktop/setup` is gated server-side on "desktop runtime + zero
         * users", so the relaunched app lands back in the wizard — at step 1,
         * now showing the directory the user picked.
         */
        setDataDir: async (input): Promise<SetDataDirResult> => {
          if (manager?.project != null) {
            throw new Error(CLASSIC_ONLY_SETTING);
          }
          if (config === null) {
            throw new Error('the desktop config has not been loaded yet.');
          }
          const dir = resolve(input.dir);
          // Nothing to do, and therefore nothing to relaunch for. This is the
          // wizard's ordinary Continue with the default directory untouched:
          // treating it as a change would restart the app on every first run.
          if (dir === config.dataDir) return { status: 'applied', dataDir: dir };

          // The blocking warning, enforced HERE rather than in the renderer.
          // The renderer cannot see `detectCloudSyncFolder`, so this is the
          // only place the check can be a gate instead of a suggestion.
          const warning = detectCloudSyncFolder(dir);
          if (warning !== null && input.acknowledgeCloudSync !== true) {
            return { status: 'cloud-sync-blocked', warning };
          }

          const probe = await deps.config.ensureDataDir(dir);
          if (!probe.ok) return { status: 'unusable', reason: probe.reason };

          // Write first, relaunch second — the whole point is that the NEXT boot
          // reads this. A relaunch before the write would silently discard it.
          const next: DesktopConfig = { ...config, dataDir: dir };
          await deps.config.save(next);
          config = next;
          host.relaunch();
          return { status: 'applied', dataDir: dir };
        },
        // A locale push from the SPA. Store it and rebuild the native menu with
        // the same handlers — this is "the menu rebuilds on locale change", and
        // it is wired to the `setMenuLabels` channel through `ipc.ts`.
        setMenuLabels: (labels) => {
          menuLabels = labels;
          rebuildMenu();
        },
        start: () => (startOpen ? startService : null),
        project: {
          info: () => {
            const open = manager?.project ?? null;
            if (open === null) return null;
            const known = config?.projects.find((entry) => entry.path === open.root);
            const folder = deps.startScreen?.folder;
            const displayPath = folder === undefined ? open.root : displayPathOf(open.root, folder.home, folder.platform);
            return { root: open.root, displayPath, name: known?.name ?? nameFromFolder(open.root), mode: open.mode };
          },
          close: () => (closeProject === null ? Promise.resolve(false) : closeProject()),
          setStopWords: (words) => {
            stopWords = words;
          },
          versions: () => (manager?.project == null ? null : versionsOffer),
          sharing: () => (manager?.project == null ? null : projectSharing),
          exporting: () => (manager?.project == null ? null : projectExporting),
        },
      });

      // The three buttons, graceful shutdown. BOTH before the config steps
      // below, because those can fail — and the crash screen they open is a
      // real window with a real Quit button on it. Installed after the bridge
      // only because nothing can press a button before a window exists.
      //
      // The handlers read `manager` rather than closing over one: it does not
      // exist until step 5 (the shell only learns the dataDir and the secret at
      // steps 2–3), which is exactly why passing `onCrashAction` to
      // `createWindowManager` cannot work and left all three buttons inert.
      // Speaking to the assistant: the one web permission with an exception, decided by the server's own
      // switch. The origin is read from the live runtime at each ask (the port moves on a restart).
      windows.setMicrophoneReader(
        electronMicrophoneReader(() => (runtime === null || runtime.serverPort < 0 ? null : `http://127.0.0.1:${String(runtime.serverPort)}`)),
      );
      windows.setCrashActionHandler((action: CrashAction) => {
        if (action === 'quit') {
          host.quit();
          return;
        }
        if (action === 'logs') {
          void deps.showLogs();
          return;
        }
        // A config-error crash has no server to restart and renders no Restart
        // button (`canRestart: false`), so this is unreachable rather than
        // silent — but a dead branch on this screen is not worth the risk.
        const target = manager;
        if (target === null) return;
        void (async () => {
          await windows.showBoot();
          // Clearing the port is what lets the re-navigation happen: the
          // `subscribe` listener below suppresses a `ready` on the port it is
          // already on, and a restart that lands on the SAME port would
          // otherwise leave the window on the splash forever.
          if (runtime !== null) runtime = { ...runtime, serverPort: -1 };
          try {
            await target.restart();
            // `subscribe` navigates on the resulting `ready`.
          } catch (error) {
            await windows.showCrash(crashFromStartError(error));
          }
        })();
      });

      // The graceful shutdown, and the only hook from which it can happen.
      // Without it the child is always killed abruptly: Fastify's `onClose`
      // hooks never run, so pools are not disposed and the
      // `wal_checkpoint(TRUNCATE)` that makes the `.sqlite` files
      // self-contained at rest never happens — every quit leaves WAL sidecars
      // next to every database, which is precisely what the manager's
      // shutdown-then-kill ordering was written to prevent.
      //
      // `stop()` also flips the manager's intent, so the child's exit is
      // classified EXPECTED. That matters as much as the checkpoint: without
      // it, an exit during teardown is "unexpected", the restart policy
      // re-forks a server while the app is closing, and the `onExit` listener
      // below builds a BrowserWindow on the way out.
      let stopping = false;
      let asking = false;
      host.onBeforeQuit((event) => {
        // The second pass — our own `host.quit()` re-emits `before-quit`.
        // Letting it through is what actually ends the app.
        if (stopping) return;
        const target = manager;
        const finish = (): void => {
          // The schedule, before anything else: a 03:00 tick that landed during
          // teardown would post a backup to a server we are in the middle of
          // stopping, and the manager would classify the resulting failure as a
          // crash on the way out.
          stopAutoBackup?.();
          stopAutoBackup = null;
          // Cancel the updater's launch/periodic schedules and detach its
          // autoUpdater listeners on the same beat, so a check cannot fire into a
          // closing app. `null` in `disabled` mode and before step 5 — both
          // no-ops.
          updateManager?.dispose();
          updateManager = null;
        };
        // No child yet (a quit during boot steps 1–4): nothing to shut down, and
        // cancelling the quit to await nothing would hang the app instead.
        if (target === null) {
          finish();
          return;
        }
        event.preventDefault();
        // A project's server may be in the middle of a turn: the person is asked
        // BEFORE anything is torn down, so that "keep working" leaves the app
        // whole (its updater and its window as they were).
        if (target.project !== null) {
          if (asking) return;
          asking = true;
          void (async () => {
            const busy = await target.busy().catch(() => null);
            const goOn = busy === null || deps.confirmStopBusy === undefined || (await deps.confirmStopBusy(busy, 'quit', stopWords).catch(() => true));
            asking = false;
            if (!goOn) return;
            stopping = true;
            finish();
            await target.stop().catch(() => undefined);
            // The folder's code as the app leaves it is what was agreed to: its own changes are not asked about.
            if (target.project !== null) await startService?.trustNow(target.project.root).catch(() => undefined);
            host.quit();
          })();
          return;
        }
        finish();
        stopping = true;
        void target.stop().finally(() => {
          host.quit();
        });
      });

      // Steps 2 and 3, guarded. Everything config.ts raises here is a condition
      // the USER can act on and the crash page exists to name: a config.json
      // from a newer build (downgrade), a damaged or hand-edited one, or a
      // safeStorage-encrypted secret with no keyring to decrypt it (the Linux
      // autostart race). Unguarded, all three escape `start()` into a floating
      // rejection — and because `showBoot` is step 6, NO window was ever
      // created, so `window-all-closed` can never fire either: the process sits
      // in the dock forever showing nothing, with no dialog and no log line.
      // `canRestart: false` because none of them is fixed by forking the server
      // again; the messages config.ts raises already say what to do instead.
      /*
       * A project folder instead of the classic server (plan 66, spec 05).
       *
       * What is NOT here is the point. No secret is resolved (the project's is
       * its `.env`'s; resolving the classic one may write to the key store). No
       * backup coordinator is built, so the menu's two backup entries are
       * disabled and no schedule runs: they act on the classic data folder, and
       * a restore would unpack over it while stopping this project's server
       * mid-turn. The network switch and the data-folder setting are refused in
       * the bridge above for the same reason.
       */
      const bootProject = async (loadedConfig: DesktopConfig, project: { readonly root: string; readonly land?: 'dashboard' | undefined }): Promise<void> => {
        // Where Start asked to land, for the first page only: a restart after a crash comes back to the Designer.
        let land = project.land;
        /** The page to come back to after the server was stopped for the person (an export), once. */
        let returnTo: string | undefined;
        /** The window was taken off the project's page (an export) and must be pointed at it again, same port or not. */
        let showAgain = false;
        /** How the project was being served when the window was last pointed at it. */
        let shownMode: 'design' | 'serve' = 'design';
        /** Set when a shared project could not have the port it had before. */
        let shareChangedFrom: number | null = null;
        const pickPort = deps.pickProjectPort;
        if (pickPort === undefined) {
          await windows.showCrash({ reason: 'This build cannot open a project folder.', canRestart: false });
          return;
        }
        runtime = { dataDir: project.root, firstRun: false, secretStorage: 'plain', serverPort: -1 };
        // Its own cookie jar: the classic server's session and a project's never meet.
        windows.useProjectSession?.(project.root);
        // Where the app's own Node and npm are, and the git it found: looked for now, before the fork.
        const programs = deps.projectPrograms === undefined ? undefined : await deps.projectPrograms();
        const projectManager = deps.createServerManager({
          entry: deps.serverEntry,
          createBootToken: deps.createBootToken,
          logsDir: deps.logsDir,
          ...(deps.staticRoot === undefined ? {} : { staticRoot: deps.staticRoot }),
          ...(deps.bundledAddOnsDir === undefined ? {} : { bundledAddOnsDir: deps.bundledAddOnsDir }),
          ...(deps.bundledTemplatesDir === undefined ? {} : { bundledTemplatesDir: deps.bundledTemplatesDir }),
          ...(deps.projectEnv === undefined ? {} : { inheritEnv: deps.projectEnv }),
          project: {
            root: project.root,
            mode: 'design',
            // Being built: a free port each time. Shared: the port this project keeps, while it can be had.
            pickPort: async (mode) => {
              if (mode !== 'serve' || deps.sharing === undefined) return pickPort(mode);
              const kept = (config ?? loadedConfig).projects.find((entry) => entry.path === project.root)?.sharePort ?? null;
              const picked = await sharePortFor(kept, deps.sharing.isFree, () => pickPort(mode));
              shareChangedFrom = picked.changedFrom;
              return picked.port;
            },
            ...(deps.bundledAppsDir === undefined ? {} : { bundledAppsDir: deps.bundledAppsDir }),
            ...(programs === undefined ? {} : { programs }),
          },
        });
        manager = projectManager;
        // The keys go to the server once it is up, over the message channel, and what its model screen saves comes
        // back the same way: kept here, then told again so every reader has the same set.
        const models = deps.models;
        if (models !== undefined) {
          projectManager.setModels(models.read());
          projectManager.onKeepModel((values) => {
            try {
              projectManager.setModels(models.keep(values));
            } catch (error) {
              console.error(`[models] a saved model could not be kept: ${error instanceof Error ? error.message : String(error)}`);
            }
          });
        }
        const git = deps.projectGit;
        versionsOffer =
          git === undefined || deps.projectPrograms === undefined
            ? null
            : createVersionsOffer({
                found: git.found(),
                bytes: git.bytes,
                platform: git.platform,
                declined: () => (config ?? loadedConfig).versionsDeclined,
                setDeclined: async (declined) => {
                  const current = config ?? loadedConfig;
                  if (current.versionsDeclined === declined) return;
                  const next: DesktopConfig = { ...current, versionsDeclined: declined };
                  await deps.config.save(next);
                  config = next;
                },
                fetch: git.fetch,
                // The stand-ins are made again and git looked for again; the server that is running is told, and
                // so is every later start of it.
                refresh: async () => {
                  const value = await deps.projectPrograms?.();
                  if (value !== undefined && manager === projectManager) projectManager.setPrograms(value);
                  return git.found();
                },
                ...(git.installAppleTools === undefined ? {} : { installAppleTools: git.installAppleTools }),
                ...(git.log === undefined ? {} : { log: git.log }),
              });
        // One made on Start ("Update Adminium") gives way to this boot's.
        updateManager?.dispose();
        updateManager = makeUpdateManager(loadedConfig.updates.mode);
        // A project's page is the project's own, with no `/about` of Adminium's to open: About is the native box.
        const projectCheck =
          updateManager === null
            ? undefined
            : (): void => {
                if (updateManager !== null) checkFromMenu(updateManager);
              };
        menuHandlers = withHandlers({ showLogs: () => void deps.showLogs(), ...withOpenExport() }, aboutBox(projectCheck), projectCheck);
        rebuildMenu();

        const show = (ready: { host: string; port: number }): Promise<void> => {
          const mode = projectManager.project?.mode ?? 'design';
          shownMode = mode;
          showAgain = false;
          // Shared: the Designer is off, and what the window holds is the app's own page with the addresses.
          if (mode === 'serve' && windows.showShared !== undefined) return windows.showShared();
          const url = projectUrl({ port: ready.port, mode, token: projectManager.bootToken, land, ...(returnTo === undefined ? {} : { to: returnTo }) });
          land = undefined;
          returnTo = undefined;
          return windows.loadApp(url, { preview: mode === 'design' });
        };
        const sharing = deps.sharing;
        const remember = async (state: 'building' | 'shared', sharePort?: number): Promise<void> => {
          const current = config ?? loadedConfig;
          const known = current.projects.find((entry) => entry.path === project.root);
          // Listed if it was not (a project opened by a road that does not list it): its port has to be kept somewhere.
          const next: DesktopConfig = rememberProject(current, { path: project.root, name: known?.name ?? nameFromFolder(project.root), state, ...(sharePort === undefined ? {} : { sharePort }) });
          await deps.config.save(next);
          config = next;
        };
        // One switch of the project's server at a time: sharing, going back to building and an export each stop it and
        // start it again, and two of them at once would start two servers for one folder.
        let switching = false;
        /** The boot token the Shared page's "Open the dashboard" has already handed to the window. */
        let dashboardToken: string | null = null;
        projectSharing =
          sharing === undefined
            ? null
            : {
                async share() {
                  if (projectManager.project?.mode === 'serve') return { status: 'shared' };
                  if (switching) return { status: 'failed', detail: 'The project is already being switched.' };
                  // Other devices sign in with a real account: with no owner password there is none to sign in with.
                  // A folder that could not be read is not shared on the guess that it has one.
                  const readFacts = deps.startScreen?.folderFacts;
                  if (readFacts !== undefined) {
                    const facts = await readFacts(project.root).catch(() => null);
                    if (facts === null) return { status: 'failed', detail: 'Adminium could not read this project to check how its owner signs in.' };
                    if (facts.ownerHasPassword === false) return { status: 'needs-password' };
                  }
                  const busy = await projectManager.busy().catch(() => null);
                  if (busy !== null && deps.confirmStopBusy !== undefined && !(await deps.confirmStopBusy(busy, 'share', stopWords).catch(() => true))) return { status: 'kept-working' };
                  if (switching) return { status: 'failed', detail: 'The project is already being switched.' };
                  switching = true;
                  try {
                    const ready = await projectManager.restart({ mode: 'serve', host: '0.0.0.0' });
                    await remember('shared', ready.port);
                    sharing.keepAwake?.(true);
                    return { status: 'shared' };
                  } catch (error) {
                    // Not left half-way: back to building, on this computer only. If that cannot start either, the
                    // window says so instead of staying on a page whose server is gone.
                    await projectManager.restart({ mode: 'design', host: LOOPBACK_HOST }).catch((again: unknown) => windows.showCrash(crashFromStartError(again)));
                    return { status: 'failed', detail: error instanceof Error ? error.message : String(error) };
                  } finally {
                    switching = false;
                  }
                },
                async build() {
                  if (projectManager.project?.mode !== 'serve') return true;
                  if (switching) return false;
                  switching = true;
                  sharing.keepAwake?.(false);
                  shareChangedFrom = null;
                  try {
                    await projectManager.restart({ mode: 'design', host: LOOPBACK_HOST });
                  } catch (error) {
                    // The shared server is stopped and the building one did not start: the Shared page would show
                    // addresses nothing answers at.
                    await windows.showCrash(crashFromStartError(error));
                    throw error;
                  } finally {
                    switching = false;
                  }
                  await remember('building');
                  return true;
                },
                info() {
                  const state = projectManager.state;
                  if (projectManager.project?.mode !== 'serve' || state.status !== 'ready') return null;
                  const current = config ?? loadedConfig;
                  return {
                    name: current.projects.find((entry) => entry.path === project.root)?.name ?? nameFromFolder(project.root),
                    port: state.port,
                    addresses: shareAddresses(state.port, sharing.hostname()),
                    changedFrom: shareChangedFrom,
                    language: current.language,
                    theme: current.theme,
                  };
                },
                async showShared() {
                  if (projectManager.project?.mode === 'serve') await windows.showShared?.();
                },
                async openDashboard() {
                  const state = projectManager.state;
                  if (projectManager.project?.mode !== 'serve' || state.status !== 'ready') return;
                  // On this computer the owner is not asked for the password other devices sign in with. The token is
                  // good once per start of the server: after that the window's own session is what opens the dashboard.
                  const token = projectManager.bootToken;
                  const first = token !== null && token !== dashboardToken;
                  if (first) dashboardToken = token;
                  await windows.loadApp(projectUrl({ port: state.port, mode: 'serve', token: first ? token : null }), { preview: false, again: projectUrl({ port: state.port, mode: 'serve', token: null }) });
                },
              };
        // Opened to be built, whatever it was when the app last let go of it (a quit while shared).
        if ((config ?? loadedConfig).projects.some((entry) => entry.path === project.root && entry.state === 'shared')) await remember('building').catch(() => undefined);
        const exporter = deps.exporting;
        let lastExport: { result: DesktopExportResult; path: string | null } | null = null;
        let exportingNow = false;
        projectExporting =
          exporter === undefined
            ? null
            : {
                async run({ kind, title, from }) {
                  if (exportingNow || switching) return { status: 'busy' };
                  // Never under a turn, a save or a restore: the files would be caught half-written.
                  if ((await projectManager.busy().catch(() => null)) !== null) return { status: 'busy' };
                  const to = await exporter.saveAs({ title, defaultName: exportFileName(project.root) });
                  if (to === null) return { status: 'cancelled' };
                  if (exportingNow || switching) return { status: 'busy' };
                  exportingNow = true;
                  switching = true;
                  const mode = projectManager.project?.mode ?? 'design';
                  let result: DesktopExportResult;
                  try {
                    // Stopped while the file is made: a database is copied whole, never beside a write in flight.
                    await windows.showBoot();
                    await projectManager.stop();
                    try {
                      const made = await writeProjectZip({ root: project.root, kind, to, data: projectDataPaths(project.root), stamp: { ...exporter.stamp(), exportedAt: new Date().toISOString() } });
                      result = { status: 'saved', file: basename(to), megabytes: Math.max(0.1, Math.ceil(made.bytes / 100_000) / 10) };
                    } catch (error) {
                      result = { status: 'failed', detail: error instanceof Error ? error.message : String(error) };
                    }
                    lastExport = { result, path: result.status === 'saved' ? to : null };
                    // And on again, as it was served before; the page that comes back reads the outcome.
                    showAgain = true;
                    if (mode === 'design') returnTo = from;
                    await projectManager.restart({ mode, host: mode === 'serve' ? '0.0.0.0' : LOOPBACK_HOST });
                  } catch (error) {
                    result = { status: 'failed', detail: error instanceof Error ? error.message : String(error) };
                    lastExport = { result, path: null };
                    await windows.showCrash(crashFromStartError(error));
                  } finally {
                    exportingNow = false;
                    switching = false;
                  }
                  return result;
                },
                takeResult() {
                  const told = lastExport?.result ?? null;
                  if (lastExport !== null) lastExport = { result: { status: 'cancelled' }, path: lastExport.path };
                  return told === null || told.status === 'cancelled' ? null : told;
                },
                async show() {
                  if (lastExport?.path != null) await exporter.showInFolder(lastExport.path);
                },
              };
        let listening = false;
        /** The project's server heard from here on. Once, whether its first start worked or not. */
        const listen = (): void => {
          if (listening) return;
          listening = true;
          // Never restarted behind the person's back: the crash page's button is the way on.
          projectManager.onExit((exit: ServerExit) => {
            void windows.showCrash({
              reason: exit.code === null ? 'This project stopped unexpectedly.' : `This project stopped unexpectedly (exit code ${String(exit.code)}).`,
              logPath: exit.logPath,
              canRestart: true,
            });
          });
          projectManager.subscribe((state: ServerState) => {
            if (state.status !== 'ready') return;
            // The same server as the window already shows: same port, and served the same way. A switch between Build
            // and Share may land on the port it had, and is still another page.
            if (runtime !== null && state.port === runtime.serverPort && (projectManager.project?.mode ?? 'design') === shownMode && !showAgain) return;
            runtime = runtime === null ? runtime : { ...runtime, serverPort: state.port };
            void show(state);
          });
        };
        const started = projectManager.start();
        await windows.showBoot();
        let ready: ServerReadyInfo;
        try {
          ready = await started;
        } catch (error) {
          // Heard all the same: "Try again" on the crash page starts it, and the window follows it once it is up.
          listen();
          await windows.showCrash(crashFromStartError(error));
          return;
        }
        runtime = { ...runtime, serverPort: ready.port };
        await show(ready);
        listen();
        templateLinks?.ready();
      };

      /*
       * What is opened, and its boot. Entered at launch, and AGAIN each time a
       * project is closed (`again`): Start comes back, and the person's next
       * choice is booted exactly as the first was. Everything above this line
       * is done once per launch; everything in here is per thing opened.
       */
      const chooseAndBoot = async (again: boolean): Promise<void> => {
        let firstRun: boolean;
        let secret: string;
        try {
          // Step 2 — a missing config.json means first-run mode.
          // Back from a closed project: the config is the one in hand (it was saved as it changed).
          const loaded = again && config !== null ? { config, firstRun: false } : await deps.config.load();
          config = loaded.config;
          firstRun = loaded.firstRun;
          // Step 3 — safeStorage, or the flagged plaintext fallback.
          if (!again && deps.openProject !== undefined) {
            await bootProject(loaded.config, deps.openProject);
            return;
          }
          const screen = deps.startScreen;
          if (screen !== undefined && windows.showStart !== undefined && (again || windows.pendingFileArgument() === null)) {
            const classicUsed = screen.classicUsed(loaded.config);
            const choice = await new Promise<StartChoice>((choose) => {
              startService = createStartService({
                readConfig: () => config ?? loaded.config,
                saveConfig: async (next) => {
                  await deps.config.save(next);
                  config = next;
                },
                folder: screen.folder,
                classicUsed: () => classicUsed,
                chooseDirectory: screen.chooseDirectory,
                ...(screen.makeProject === undefined ? {} : { makeProject: screen.makeProject }),
                ...(screen.installPackages === undefined ? {} : { installPackages: screen.installPackages }),
                ...(screen.folderFacts === undefined ? {} : { folderFacts: screen.folderFacts }),
                ...(screen.updateProject === undefined ? {} : { updateProject: screen.updateProject }),
                ...(screen.chooseFile === undefined ? {} : { chooseFile: screen.chooseFile }),
                ...(screen.chooseExportFile === undefined ? {} : { chooseExportFile: screen.chooseExportFile }),
                ...(screen.describeExport === undefined ? {} : { describeExport: screen.describeExport }),
                ...(screen.importExport === undefined ? {} : { importExport: screen.importExport }),
                takePendingExport: () => {
                  const file = pendingExport;
                  pendingExport = null;
                  return file;
                },
                ...(screen.checkGuest === undefined ? {} : { checkGuest: screen.checkGuest }),
                ...(windows.openGuest === undefined ? {} : { openGuest: (guest) => windows.openGuest?.(guest) ?? Promise.resolve() }),
                ...(windows.clearGuest === undefined ? {} : { clearGuest: (origin) => windows.clearGuest?.(origin) ?? Promise.resolve() }),
                // "Update Adminium", asked from a folder a newer one wrote: the app's own updater, made now if no
                // boot has made one yet (Start has no server, and so had none). Answered the way the menu's "Check
                // for Updates…" is, in a dialog every time: up to date, could not check, or one to download and
                // restart into. A bare check here answered nothing: Start has no toaster to show an `available` in.
                updateApp: () => {
                  updateManager ??= makeUpdateManager((config ?? loaded.config).updates.mode);
                  if (updateManager === null) return false;
                  checkFromMenu(updateManager);
                  return true;
                },
                onChoice: choose,
              });
              startOpen = true;
              // Ours from the first window on: without this, Start sits under Electron's default menu until a
              // project's step 5. The File commands have no handlers here, so they are shown and cannot be chosen.
              // About and Check for Updates work: the updater is made on the first check, as "Update Adminium" does.
              const startCheck =
                (config ?? loaded.config).updates.mode === 'disabled' || deps.updatesDisabledByEnv
                  ? undefined
                  : (): void => {
                      updateManager ??= makeUpdateManager((config ?? loaded.config).updates.mode);
                      if (updateManager !== null) checkFromMenu(updateManager);
                    };
              menuHandlers = withHandlers({ showLogs: () => void deps.showLogs(), ...withOpenExport() }, aboutBox(startCheck), startCheck);
              rebuildMenu();
              void windows.showStart?.();
              // Start has no project to remix into: a waiting link is answered with how to open one.
              templateLinks?.ready();
            });
            startOpen = false;
            if (choice.kind === 'project') {
              await bootProject(config ?? loaded.config, { root: choice.root, land: choice.land });
              return;
            }
            // "Use my own database". Writing the recent list made `config.json`, so its absence no longer says
            // whether the classic server was ever set up: the data folder does.
            firstRun = !classicUsed;
          }
          const resolved = await deps.config.resolveSecret(loaded.config);
          secret = resolved.secret;
          runtime = {
            dataDir: loaded.config.dataDir,
            firstRun,
            secretStorage: resolved.secretStorage,
            serverPort: -1,
          };
        } catch (error) {
          await windows.showCrash({
            reason: error instanceof Error ? error.message : String(error),
            canRestart: false,
          });
          return;
        }
        const loadedConfig = config;

        // Step 5. Step 4's token is minted by the manager, once per FORK — see
        // `CreateServerManagerOptions.createBootToken`. The shell must therefore
        // read `manager.bootToken` at each navigation instead of closing over a
        // value: a `const` here would be a token every restart invalidates, and
        // (worse, before the manager owned the mint) one that every restart
        // re-armed for a second passwordless session.
        manager = deps.createServerManager({
          entry: deps.serverEntry,
          dataDir: loadedConfig.dataDir,
          secret,
          createBootToken: deps.createBootToken,
          logsDir: deps.logsDir,
          telemetryOptIn: loadedConfig.telemetryOptIn,
          // The mirror. The child writes this into `adminium_settings` at boot
          // and the auto-login route reads it back; without it the route refuses
          // the very token this boot puts in the window URL at step 8.
          singleUser: loadedConfig.singleUser,
          // Where the SPA is. See DesktopBootDeps.staticRoot.
          ...(deps.staticRoot === undefined ? {} : { staticRoot: deps.staticRoot }),
          // Where the demo seed script is. See DesktopBootDeps.demoSeedScript.
          ...(deps.demoSeedScript === undefined ? {} : { demoSeedScript: deps.demoSeedScript }),
          // Where the bundled add-on set is. See
          // DesktopBootDeps.bundledAddOnsDir.
          ...(deps.bundledAddOnsDir === undefined
            ? {}
            : { bundledAddOnsDir: deps.bundledAddOnsDir }),
          // Where the launch site templates are. See DesktopBootDeps.bundledTemplatesDir.
          ...(deps.bundledTemplatesDir === undefined ? {} : { bundledTemplatesDir: deps.bundledTemplatesDir }),
          // Loopback unless the user opted into LAN share. Omitting both is not
          // laziness — the manager defaults to 127.0.0.1 + port 0, so the shell
          // cannot bind every interface by forgetting something.
          ...(loadedConfig.lanShare.enabled
            ? { host: '0.0.0.0', port: loadedConfig.lanShare.port }
            : {}),
        });
        const startedManager = manager;

        // The coordinator, menu — both here, because both need the manager
        // that only just came into existence.
        //
        // THIS IS THE WIRING. `createBackupCoordinator` and `buildAppMenu` were
        // each called by NOTHING before this line, which meant backup/restore and
        // the entire native menu bar were absent from every launch while both
        // modules compiled, unit-tested green, and looked finished. That is the
        // failure this codebase has now shipped five times (`registerIpcHandlers`
        // never called; `staticRoot` never passed). The grep that proves it is
        // fixed is a grep for THIS call site, not a passing test.
        backup = deps.createBackup({
          // `config`, NOT `loadedConfig`. The two differ the moment the settings
          // panel writes: `writeConfig` reassigns the outer `config`, and
          // `loadedConfig` is the step-2 snapshot the rest of this function uses
          // for values the SERVER FORK froze anyway (dataDir, singleUser). The backup
          // scheduler is the opposite case — it re-reads on every tick precisely
          // so "Automatic backups: off" takes effect at 03:00 tonight rather than
          // next launch. Handing it the snapshot would make that toggle, and
          // `keep`, silently inert.
          readConfig: () => config ?? loadedConfig,
          // dataDir is genuinely immutable for this boot: the server was forked
          // against it at step 5, makes changing it a quit-and-move operation.
          // The snapshot is the honest source here.
          dataDir: loadedConfig.dataDir,
          server: {
            stop: () => startedManager.stop(),
            start: async () => {
              const ready = await startedManager.start();
              return { metaVersion: ready.metaVersion };
            },
            // The handshake is the only source (`protocol.ts`); `null` before it,
            // which `validateArchive` turns into a refusal rather than a skipped
            // check.
            metaVersion: () =>
              startedManager.state.status === 'ready' ? startedManager.state.metaVersion : null,
          },
          serverOrigin: () =>
            startedManager.state.status === 'ready'
              ? `http://127.0.0.1:${String(startedManager.state.port)}`
              : null,
        });
        const coordinator = backup;

        // The updater. Created HERE, after the config load that carries
        // `updates.mode`, and BEFORE the menu that wires its "Check for updates…"
        // item. THIS IS THE WIRING: `deps.createUpdateManager` is the same class of
        // call as `createBackup` above, and the port feeds two consumers from one
        // manager — the ipc `updates` getter (so checkForUpdates / downloadUpdate /
        // quitAndInstall reach it from the SPA) and the Help menu below. `null` in
        // `disabled` mode (or under `ADMINIUM_DISABLE_UPDATES=1`, which the port
        // resolves): the correctness rule — nothing is constructed, so an
        // air-gapped install makes zero non-loopback requests. `notify` mode
        // schedules its own launch + daily checks; nothing here drives them.
        // One made on Start ("Update Adminium") gives way to this boot's.
        updateManager?.dispose();
        updateManager = makeUpdateManager(loadedConfig.updates.mode);

        // Assemble the menu's command handlers ONCE, here at step 5 — File's
        // backup/restore (coordinator), Help's Show Logs, and (when the updater
        // exists) Help's Check for updates. `rebuildMenu` turns them plus the
        // current labels into the installed menu; a later locale push
        // (`setMenuLabels`) rebuilds with these SAME handlers and the new `t`.
        //
        // THIS IS THE WIRING: `deps.installMenu` is reached only through
        // `rebuildMenu`, and `rebuildMenu` was called by nothing before this line —
        // so the whole native menu bar, and its locale rebuild, would otherwise be
        // absent from every launch while `menu.ts` compiled and unit-tested green.
        menuHandlers = {
          backupNow: () => void coordinator.backupNow(),
          restore: () => {
            void (async () => {
              // The open dialog is, and the coordinator does not own one — it
              // takes a path (launch-argument path hands it one directly).
              const file = await deps.pickBackupFile();
              if (file !== null) await coordinator.restoreFrom(file);
            })();
          },
          showLogs: () => void deps.showLogs(),
          // "About Adminium" opens the SAME `/about` panel the Settings surface
          // uses. A window navigation, not an IPC push to the SPA: the route exists
          // and the server serves it, so this cannot regress into a dead item the
          // way a push whose renderer subscriber went unmounted would (the exact
          // "green but broken" shape the crash-page note warns about). Guarded on
          // `ready` because before the handshake there is no origin to navigate to
          // — the item is reachable only after the app is up anyway.
          about: () => {
            const state = startedManager.state;
            if (state.status !== 'ready') return;
            void windows.loadApp(
              appUrl({ host: state.host, port: state.port, firstRun: false, path: ABOUT_PATH }),
            );
          },
          // Help → "Check for updates…". In `manual` mode this is the
          // ONLY check path; in `notify` it supplements the scheduled ones. `null`
          // (disabled) leaves the item disabled via `menu.ts`'s unwired-handler
          // rule. An `available` result surfaces through the ONE notification
          // pipeline (`onUpdateEvent`); every result, `none`/`error` included, is
          // also answered in a native dialog (`about.ts`), since the person asked.
          ...(updateManager === null
            ? {}
            : {
                checkForUpdates: (): void => {
                  if (updateManager !== null) checkFromMenu(updateManager);
                },
              }),
        };
        rebuildMenu();

        // The daily 03:00 auto-backup. Started here rather than lazily on the
        // first tick because a schedule nobody constructs is a schedule that never
        // fires — the same bug as the two above, one layer down.
        stopAutoBackup = coordinator.startAutoBackup();

        // Steps 5 and 6, in the doc's order and for the doc's reason: the fork is
        // started but NOT awaited, so the splash paints while the server migrates.
        // Awaiting the handshake first leaves an empty window on screen for as
        // long as the boot takes — which, on a first run with migrations to apply,
        // is the longest it will ever be.
        const started = manager.start();
        await windows.showBoot();

        // Step 7 — the handshake (or its 30 s timeout) resolves the real port. The
        // child listens on :0, so its `ready` message is the only place that
        // number exists.
        let ready: ServerReadyInfo;
        try {
          ready = await started;
        } catch (error) {
          await windows.showCrash(crashFromStartError(error));
          return;
        }
        runtime = { ...runtime, serverPort: ready.port };

        // Step 8. The token rides in the URL only while `singleUser` is on — with
        // it off the desktop-session route is not registered and the SPA must fall
        // through to the standard login.
        //
        // Read from the manager, never cached: it minted this token for the child
        // that just reported `ready`, and the next restart mints another.
        await windows.loadApp(
          appUrl({
            host: ready.host,
            port: ready.port,
            firstRun,
            ...bootTokenParam(loadedConfig.singleUser, manager.bootToken),
          }),
        );
        templateLinks?.ready();

        // Step 9. The POLICY is the manager's — it is the only thing that knows
        // how many children have died and when — so the shell only renders what it
        // reports. `onExit` fires for UNEXPECTED post-`ready` exits only, which is
        // why the try/catch above cannot double-report the same failure.
        manager.onExit((exit: ServerExit) => {
          if (exit.willRestart) {
            // "Silent restart" means no crash dialog — not a live window pointed
            // at a port nobody is listening on any more.
            void windows.showBoot();
            return;
          }
          void windows.showCrash({
            reason:
              exit.code === null
                ? `The Adminium server stopped unexpectedly (signal ${exit.signal ?? 'unknown'}).`
                : `The Adminium server stopped unexpectedly (exit code ${String(exit.code)}).`,
            logPath: exit.logPath,
            // Once the 3-in-60 s cap trips, restarting is the user's move, not
            // ours.
            canRestart: !exit.giveUp,
          });
        });

        // A restart re-forks the child, which listens on :0 again and therefore
        // comes back on a DIFFERENT port — so the window has to be sent to the new
        // origin or it stays pointed at a dead one. `subscribe` replays the
        // current state immediately; the port guard makes that replay a no-op.
        // (The boot token survives: it is ours, not the child's, so the SPA's
        // exchange still works against the new process.)
        manager.subscribe((state: ServerState) => {
          if (state.status !== 'ready') return;
          // The toggle leaves a path here; every other restart finds none and
          // lands on `/`. Consumed as soon as a `ready` arrives — INCLUDING the
          // one the port guard below discards, which is the case that matters: a
          // rebind that happened to land on the same port navigates nowhere, and a
          // note left behind by it would hijack the next crash recovery's URL.
          const path = pendingAppPath;
          pendingAppPath = null;
          if (runtime !== null && state.port === runtime.serverPort) return;
          runtime = runtime === null ? runtime : { ...runtime, serverPort: state.port };
          void windows.loadApp(
            appUrl({
              host: state.host,
              port: state.port,
              firstRun,
              // The RESTARTED child's token, not the one this app launched with.
              // `manager` re-mints per fork, so the URL below carries a token the
              // process now listening has actually heard of — and the previous
              // one is dead rather than re-armed for a second free session.
              ...bootTokenParam(loadedConfig.singleUser, manager?.bootToken ?? null),
              ...(path === null ? {} : { path }),
            }),
          );
        });

        // A file handed to us on the command line is a restore/open request, and
        // it can only be acted on once the SPA is up to render the flow.
        if (again) return;
        const launchFile = extractFileArgument(host.argv);
        if (launchFile !== null) routeFileArgument(launchFile);
      };

      /*
       * "Close project": the folder's server is stopped as a quit stops it (the
       * same question first when it is in the middle of something), what was
       * agreed to is taken again, the window goes back to the app's own cookie
       * jar, and Start is shown.
       */
      closeProject = async (): Promise<boolean> => {
        const target = manager;
        if (target === null || target.project === null) return false;
        const root = target.project.root;
        const busy = await target.busy().catch(() => null);
        if (busy !== null && deps.confirmStopBusy !== undefined && !(await deps.confirmStopBusy(busy, 'close', stopWords).catch(() => true))) return false;
        await target.stop().catch(() => undefined);
        await startService?.trustNow(root).catch(() => undefined);
        versionsOffer?.dispose();
        versionsOffer = null;
        if (target.project.mode === 'serve') {
          deps.sharing?.keepAwake?.(false);
          // Closed: it is shared with nobody now, and the list on Start says so.
          if (config !== null) {
            const next: DesktopConfig = { ...config, projects: config.projects.map((entry) => (entry.path === root ? { ...entry, state: 'building' as const } : entry)) };
            await deps.config.save(next).catch(() => undefined);
            config = next;
          }
        }
        projectSharing = null;
        projectExporting = null;
        updateManager?.dispose();
        updateManager = null;
        manager = null;
        runtime = null;
        windows.useProjectSession?.(null);
        void chooseAndBoot(true);
        return true;
      };

      await chooseAndBoot(false);
    },
  };
}

/**
 * Merge `setConfig` patch into the live `config.json` body.
 *
 * Key by key rather than `{ ...config, ...patch }`, for two reasons that are the
 * same reason:
 *
 *  - `exactOptionalPropertyTypes`. A patch is `{ singleUser?: boolean | undefined }`,
 *    so `{ ...config, ...patch }` splices an EXPLICIT `undefined` over a
 *    required field whenever a key is present-but-undefined — the settings panel
 *    sending `{ singleUser: undefined }` would write `singleUser: undefined` to
 *    disk, which `saveConfig`'s schema then rejects (or, without it, would boot
 *    into a config with no answer for whether a password is required).
 *  - It is an ALLOW-LIST, like `redactConfig`. `dataDir`, `secretEncrypted`,
 *    `secretPlain`, `version` and `window` cannot be reached from here even if a
 *    future patch type grew one by accident — the same defence-in-depth
 *    `main/ipc.ts`'s `strictObject` provides one layer up, stated where the
 *    write actually happens.
 *
 * Pure and exported so the five keys are assertable without a boot.
 */
export function applyConfigPatch(config: DesktopConfig, patch: DesktopConfigPatch): DesktopConfig {
  const next: DesktopConfig = { ...config };
  if (patch.language !== undefined) next.language = patch.language;
  if (patch.theme !== undefined) next.theme = patch.theme;
  if (patch.singleUser !== undefined) next.singleUser = patch.singleUser;
  if (patch.lanShare !== undefined) next.lanShare = { ...patch.lanShare };
  if (patch.updates !== undefined) next.updates = { ...patch.updates };
  if (patch.telemetryOptIn !== undefined) next.telemetryOptIn = patch.telemetryOptIn;
  if (patch.autoBackup !== undefined) next.autoBackup = { ...patch.autoBackup };
  return next;
}

/**
 * The port collision, as the code + message bridge carries.
 *
 * The suggested port is IN THE MESSAGE rather than in a structured field because
 * the wire has no room for one: `main/ipc.ts` maps a throw onto `{ code,
 * message }` and nothing else survives the crossing (see `api.d.ts`'s
 * `DesktopBridgeErrorLike` on why even `code` is duplicated into the prefix). So
 * the settings form parses the number back out — one regex, pinned by a test on
 * both sides — which is a smaller price than a second error channel.
 *
 * `refused` is deliberately NOT `LAN_PORT_IN_USE`. An EACCES on a privileged
 * port, or a bind the OS rejects for its own reasons, is not a collision, and
 * "Try 4601" is advice that cannot work for it: 4601 is privileged too if 4600
 * was. It falls through as `INTERNAL` carrying the OS's own message, which at
 * least names the real problem.
 */
function lanBindError(port: number, probe: Extract<ProbeResult, { ok: false }>): Error {
  if (probe.reason !== 'in-use') {
    return new Error(
      `The Adminium server could not bind port ${String(port)}: ${probe.message}`,
    );
  }
  const suggestion = suggestNextPort(port);
  return new Error(
    `${LAN_PORT_IN_USE}: Port ${String(port)} is already in use by another program.` +
      (suggestion === null ? '' : ` Try ${String(suggestion)}.`),
  );
}

/**
 * A pre-`ready` failure. `ServerStartError` already carries the log excerpt and
 * path the crash page wants; anything else that got thrown gets its message
 * shown and nothing invented around it.
 */
function crashFromStartError(error: unknown): CrashScreenInfo {
  const detail =
    typeof error === 'object' && error !== null && 'detail' in error
      ? (error as { detail: { logPath?: string; excerpt?: readonly string[] } }).detail
      : undefined;
  return {
    reason: error instanceof Error ? error.message : String(error),
    ...(detail?.logPath === undefined ? {} : { logPath: detail.logPath }),
    ...(detail?.excerpt === undefined ? {} : { excerpt: detail.excerpt }),
    // A first boot failing is not the 3-in-60 s cap: the cause is often
    // something the user can fix (a locked data dir, a busy port) and retry.
    canRestart: true,
  };
}

// ─── Electron wiring ─────────────────────────────────────────────────────────

/** `out/main/index.js` → `out/server/index.js` — the fork entry. */
function bundledServerEntry(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), '..', 'server', 'index.js');
}

/**
 * `out/main/index.js` → `out/dashboard` — where electron.vite.config.ts's
 * `copyDashboardBuild()` puts the SPA.
 *
 * Passed unconditionally, including in dev where the directory does not exist:
 * `resolveStaticRoot` treats the override as the FIRST candidate and falls
 * through to `apps/dashboard/dist` when it holds no `index.html`, so the dev
 * loop is unaffected and a packaged build — where that fallback is absent,
 * because `@adminium/dashboard` is a devDependency electron-builder prunes —
 * gets the copy. Guarding this with an `existsSync` would buy nothing and would
 * reintroduce the failure: in dev the guard hides the bug, in production the
 * check passes anyway.
 */
function bundledStaticRoot(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), '..', 'dashboard');
}

/**
 * `resources/demo/demo-seed.mjs` — the seed script the server imports to build
 * the demo database.
 *
 * `out/main/` → `././resources/demo/`, which resolves identically in dev (the
 * repo's `apps/desktop/resources/`) and in a packaged build (`files: [out/**,
 * resources/**]` keeps that relative layout inside the app).
 *
 * PACKAGING NOTE for: `resources/demo/**` must be listed in `asarUnpack`. The
 * server reaches this file with a real `import()`, and an asar-packed path is
 * not something the ESM loader can be relied on to open — unpacked, it is an
 * ordinary file on disk and the import is ordinary too.
 */
function bundledDemoSeedScript(): string {
  return resolve(
    dirname(fileURLToPath(import.meta.url)),
    '..',
    '..',
    'resources',
    'demo',
    'demo-seed.mjs',
  );
}

/**
 * `resources/add-ons-bundle/` — the pre-verified bundled add-on set: the
 * first-party tarballs + `.integrity` sidecars the desktop-release workflow
 * fetches against the exact pins in `scripts/release/add-ons-bundle.json`.
 *
 * The same `../../resources` arithmetic {@link bundledDemoSeedScript} uses, for
 * the same both-worlds reason: electron-builder's `files: [out/**, resources/**]` keeps the
 * relative layout inside a packaged app. In dev the directory simply does not
 * exist (the fetch output is .gitignored), and `buildServerEnv` omits
 * `ADMINIUM_BUNDLED_ADD_ONS` for an absent directory, so the server's own
 * CWD-relative default stands and the boot seed no-ops.
 */
function bundledAddOnsBundleDir(): string {
  return resolve(
    dirname(fileURLToPath(import.meta.url)),
    '..',
    '..',
    'resources',
    'add-ons-bundle',
  );
}

/** `out/main/` → `../../resources/templates-bundle`, fetched by desktop-release.yml beside the add-on set. */
function bundledTemplatesBundleDir(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', 'resources', 'templates-bundle');
}

/**
 * `out/main/` → `../../resources/` — the `LICENSE` and `THIRD-PARTY-NOTICES.txt`.
 *
 * The same `../../resources` arithmetic {@link bundledDemoSeedScript} uses, and
 * the same reason it holds in both dev and a packaged build: electron-builder's
 * `files: [out/**, resources/**]` keeps that relative layout inside the app.
 * `scripts/generate-notices.mjs` writes both files here at build; a dev run that
 * never ran it legitimately has neither, and {@link readBundledDocument} returns
 * `null` rather than throwing.
 */
function bundledResourcesDir(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', 'resources');
}

/** A `readBundledText` kind → the file `generate-notices.mjs` stages. */
const BUNDLED_DOCUMENT_FILE: Readonly<Record<DesktopBundledTextKind, string>> = {
  license: 'LICENSE',
  'third-party-notices': 'THIRD-PARTY-NOTICES.txt',
};

/**
 * The in-app licence viewers, over the packaged resources dir. `null` — not a
 * throw — when the file is absent: the notices are a BUILD artifact
 * (`generate-notices.mjs`), so a `pnpm --filter @adminium/desktop dev` run has
 * none, and the viewer shows "not available in this build" rather than an error.
 * `readFile` also fails closed on anything unreadable, which is the same answer.
 */
async function readBundledDocument(kind: DesktopBundledTextKind): Promise<string | null> {
  try {
    return await readFile(join(bundledResourcesDir(), BUNDLED_DOCUMENT_FILE[kind]), 'utf8');
  } catch {
    return null;
  }
}

/**
 * "Copy diagnostic info … dataDir size" — the total bytes under `dir`,
 * walked breadth-first with a bounded, error-tolerant traversal.
 *
 * Off the main thread's critical path (it answers an on-demand button, not a
 * paint), and every failure — an unreadable entry, a vanished file mid-walk, a
 * symlink loop the depth cap severs — is swallowed into "count what we can":
 * a diagnostics figure is a rough total the user pastes into a bug report, and
 * a partial one is worth more than an error where a number should be. Symlinks
 * are NOT followed (`stat` on the entry, not its target's tree) and depth is
 * capped, so the walk terminates on any directory shape.
 */
async function directorySizeBytes(dir: string): Promise<number> {
  const MAX_DEPTH = 32;
  let total = 0;
  const walk = async (current: string, depth: number): Promise<void> => {
    if (depth > MAX_DEPTH) return;
    let entries;
    try {
      entries = await readdir(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = join(current, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        await walk(full, depth + 1);
      } else if (entry.isFile()) {
        try {
          total += (await stat(full)).size;
        } catch {
          /* vanished mid-walk — count what we can */
        }
      }
    }
  };
  await walk(dir, 0);
  return total;
}

/**
 * The backup transport: `POST /api/v1/desktop/backup`, carrying the WINDOW'S
 * session cookie.
 *
 * ─── Why the cookie, spelled out where it happens ────────────────────────────
 *
 * The route is session-guarded, and the main process has no session of its own —
 * but it owns the one the window uses. `session.defaultSession.cookies` is the
 * same jar the SPA's `adminium_session` cookie landed in when boot-token
 * exchange ran, and reading it here is what makes the backup run as THE
 * SIGNED-IN USER: the audit row names a person, `adminium_notifications` has an
 * inbox to land in (`user_id` is NOT NULL), "Require login on this device" keeps
 * meaning something. No session ⇒ `null` ⇒ the coordinator says "sign in first",
 * which is the right answer for an archive containing every row in the install.
 *
 * The cookie is read PER CALL, never cached: sessions expire, the user can sign
 * out, and a captured `Cookie` header would turn a 401 into a mystery.
 */
function electronBackupTransport(serverOrigin: () => string | null): BackupTransport {
  return async (body) => {
    const origin = serverOrigin();
    // Pre-handshake, or mid-restart. Not an error — there is simply no server to
    // ask yet, and the schedule's next tick will find one.
    if (origin === null) return null;

    const cookies = await session.defaultSession.cookies.get({
      url: origin,
      name: SESSION_COOKIE_NAME,
    });
    const cookie = cookies[0];
    if (cookie === undefined) return null;

    const response = await fetch(`${origin}/api/v1/desktop/backup`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: `${cookie.name}=${cookie.value}`,
      },
      body: JSON.stringify(body),
    });

    // 401 ONLY. It means "the cookie we found is stale", which is the same
    // user-visible fact as having no cookie at all: sign in.
    //
    // 403 is NOT that, and collapsing the two would be actively misleading. The
    // route returns 403 for a non-loopback peer AND for a signed-in user
    // without `system:settings:manage` — so an editor clicking "Back up now"
    // would be told to "sign in first" while already signed in, advice that
    // cannot work and that hides the real answer (they need a super admin).
    // It falls through to the error path below, where the server's own message
    // — written for a person — is what they see.
    if (response.status === 401) return null;
    if (!response.ok) {
      const detail = await readErrorMessage(response);
      throw new Error(
        `the Adminium server refused the backup (HTTP ${String(response.status)})${
          detail === null ? '' : `: ${detail}`
        }`,
      );
    }
    // Parsed, not cast. This is a cross-process boundary and `main/ipc.ts`'s
    // rule applies to it: a shape change in the route should surface here,
    // naming the field, rather than as an undefined deref inside the move.
    const parsed = backupReplySchema.safeParse(await response.json());
    if (!parsed.success) {
      throw new Error(
        `the Adminium server sent a backup reply this build does not understand: ${parsed.error.issues
          .map((issue) => `${issue.path.map(String).join('.') || '(root)'}: ${issue.message}`)
          .join('; ')}`,
      );
    }
    return parsed.data.data;
  };
}

/**
 * The error envelope's `message`, or `null`.
 *
 * The envelope is `{ error: { code, message, requestId } }`; showing a user the
 * raw JSON of that would be worse than showing them nothing. Falls back to the
 * body text for a failure that never reached the error handler (a proxy, a
 * socket reset).
 */
async function readErrorMessage(response: Response): Promise<string | null> {
  const body = await response.text().catch(() => '');
  if (body === '') return null;
  try {
    const envelope = JSON.parse(body) as { error?: { message?: unknown } };
    const message = envelope.error?.message;
    if (typeof message === 'string' && message !== '') return message;
  } catch {
    // Not JSON — fall through to the raw text.
  }
  return body.slice(0, 400);
}

/**
 * The reply (`routes/desktop/schema.ts`).
 *
 * The manifest arm REUSES `backup-archive.ts`'s schema rather than restating it:
 * that module already mirrors the server's contract and
 * `backup-format-parity.test.ts` already pins the two together, so borrowing it
 * gets the strictness for free and keeps the number of copies at two. A third
 * — here, unpinned — is exactly how the set would drift.
 */
const backupReplySchema = z.object({
  data: z.object({
    path: z.string().min(1),
    bytes: z.number().int().nonnegative(),
    manifest: backupManifestSchema,
    rotated: z.array(z.string()),
  }),
});

/**
 * Whether people may speak to the assistant on this server: `GET
 * /api/v1/assistant/availability`, carrying the WINDOW'S session cookie like
 * the grant reader below. `false` for everything that is not a clear yes: no
 * server yet, nobody signed in, a person who may not use the assistant, an
 * older server that says nothing of voice, a reply that cannot be read.
 */
function electronMicrophoneReader(serverOrigin: () => string | null): MicrophoneReader {
  return async () => {
    const origin = serverOrigin();
    if (origin === null) return false;
    const cookies = await session.defaultSession.cookies.get({ url: origin, name: SESSION_COOKIE_NAME });
    const cookie = cookies[0];
    if (cookie === undefined) return false;
    // A server that does not answer is a "no" within four seconds: the browser's ask must never hang on it.
    const response = await fetch(`${origin}/api/v1/assistant/availability`, { method: 'GET', headers: { cookie: `${cookie.name}=${cookie.value}` }, signal: AbortSignal.timeout(4_000) });
    if (!response.ok) return false;
    const body = (await response.json().catch(() => null)) as { voice?: { input?: unknown } } | null;
    return microphoneSwitchedOn(body);
  };
}

/** The availability reply, read for one thing: is the microphone's way anything but "none". */
export function microphoneSwitchedOn(body: unknown): boolean {
  const input = (body as { voice?: { input?: unknown } } | null)?.voice?.input;
  return input === 'provider' || input === 'browser';
}

/**
 * The grant reader: `GET /api/v1/desktop/capability-grants`, carrying the
 * WINDOW'S session cookie. `electronBackupTransport`'s sibling, and its reasons
 * are the same one word for word — the route is session-guarded, main has no
 * session of its own but owns the window's cookie jar, and the cookie is read
 * PER CALL because a captured one turns a stale-session 401 into a mystery.
 *
 * The `CapabilityHost` calls this on every invoke to gate against a live grant
 * (`main/capabilities/host.ts`). `null` — no server yet, no cookie, or a 401 — is
 * read by the host as "no grants", so an invoke made before sign-in (or after a
 * revoke that also killed the session) fails closed with CAPABILITY_NOT_GRANTED
 * rather than reaching a provider.
 */
function electronCapabilityGrantReader(
  serverOrigin: () => string | null,
  /** The project that is open, whose cookies are in a jar of their own under a name of their own; `null` for the classic server. */
  project: () => { readonly root: string } | null = () => null,
): CapabilityGrantReader {
  return async () => {
    const origin = serverOrigin();
    if (origin === null) return null;

    const opened = project();
    const jar = opened === null ? session.defaultSession : session.fromPartition(projectPartition(opened.root));
    const names = opened === null ? [SESSION_COOKIE_NAME] : sessionCookieNames(SESSION_COOKIE_NAME, Number(new URL(origin).port));
    const cookies = (await jar.cookies.get({ url: origin })).filter((held) => names.includes(held.name));
    const cookie = cookies[0];
    if (cookie === undefined) return null;

    const response = await fetch(`${origin}/api/v1/desktop/capability-grants`, {
      method: 'GET',
      headers: { cookie: `${cookie.name}=${cookie.value}` },
    });
    // 401 = the cookie is stale: the same user-visible fact as no cookie, and the
    // same answer — nothing is granted to honour until sign-in. Any other non-2xx
    // is a real fault the host logs and surfaces as INTERNAL.
    if (response.status === 401) return null;
    if (!response.ok) {
      const detail = await readErrorMessage(response);
      throw new Error(
        `the Adminium server refused the capability-grant read (HTTP ${String(response.status)})${
          detail === null ? '' : `: ${detail}`
        }`,
      );
    }
    // Parsed, not cast — `main/ipc.ts`'s cross-process rule: a shape change in the
    // route surfaces here naming the field, not as an undefined deref in the gate.
    const parsed = capabilityGrantsReplySchema.safeParse(await response.json());
    if (!parsed.success) {
      throw new Error(
        `the Adminium server sent a capability-grant reply this build does not understand: ${parsed.error.issues
          .map((issue) => `${issue.path.map(String).join('.') || '(root)'}: ${issue.message}`)
          .join('; ')}`,
      );
    }
    return parsed.data.data.grants;
  };
}

/**
 * The grant-list reply (`routes/desktop-capabilities/schema.ts`).
 *
 * A local mirror, like `backupReplySchema` above and for the same reason: a
 * runtime import of the server's schema would pull Fastify into the main process.
 * The shapes are pinned by `host.ts`'s `_CapabilityGrantMatchesServer` assertion,
 * so this stays honest.
 */
const capabilityGrantsReplySchema = z.object({
  data: z.object({
    grants: z.array(
      z.object({
        manifestId: z.string(),
        capabilityId: z.string(),
        grantedAt: z.number(),
      }),
    ),
  }),
});

/**
 * The session cookie's name (`auth/sessions.ts`).
 *
 * Restated rather than imported for the reason `backup-archive.ts`'s schema is:
 * an `import { SESSION_COOKIE } from '@adminium/server'` would load Fastify into
 * the main process to read a string. Exported so
 * `backup-format-parity.test.ts` can pin it against the server's — a typo here
 * is not a crash, it is a backup that silently reports "sign in first" forever.
 */
export const SESSION_COOKIE_NAME = 'adminium_session';

/** The three build targets, `platform` narrows them. */
function desktopPlatform(): DesktopPlatform {
  const platform = process.platform;
  if (platform === 'darwin' || platform === 'win32' || platform === 'linux') return platform;
  // The release builds for exactly three platforms; anything else is not one this app was
  // shipped for, `platform` has no honest value to report.
  throw new Error(`Adminium Desktop does not support the "${platform}" platform.`);
}

/**
 * The config module is a set of pure functions over an explicit path, not a
 * stateful store — so this adapter is where the two `config.json` writes the
 * boot sequence may perform get decided.
 *
 * FIRST RUN PERSISTS. `load()` returns a default without writing; `resolveSecret`
 * writes when it minted one. That ordering matters: the secret must have a home
 * before the server encrypts anything with it (a DSN saved by is unreadable if
 * the next boot generates a different secret), while `firstRun` stays a statement
 * about THIS boot's starting URL rather than a claim that the wizard was
 * finished. The wizard is gated server-side on "zero users", so a user who quits
 * halfway lands back in it next launch even though `config.json` now exists.
 */
function electronConfigPort(userDataDir: string, logger: ConfigLogger): DesktopConfigPort {
  const path = configPathFor(userDataDir);
  return {
    async ensureDataDir(dir) {
      try {
        // `recursive` makes an existing directory a success rather than EEXIST,
        // which is the common case: the user picks a folder that is already
        // there. The write probe is separate because `mkdir` on an existing
        // read-only directory succeeds — the failure this probe must catch is
        // a location the app cannot WRITE, and only writing proves that.
        await mkdir(dir, { recursive: true });
        await access(dir, constants.W_OK);
        return { ok: true };
      } catch (error) {
        return { ok: false, reason: error instanceof Error ? error.message : String(error) };
      }
    },
    async load() {
      const result = await loadConfig(path, { logger });
      if (result.status === 'missing') {
        return { config: createDefaultConfig(defaultDataDirFor(userDataDir)), firstRun: true };
      }
      // A config migrated forward is written back now that we know it loaded
      // cleanly — loadConfig deliberately leaves that to us.
      if (result.migratedFrom !== null) await saveConfig(path, result.config);
      return { config: result.config, firstRun: false };
    },
    async resolveSecret(config) {
      const resolved = resolveSecret(config, safeStorage, { logger });
      if (resolved.changed) await saveConfig(path, resolved.config);
      return { secret: resolved.secret, secretStorage: resolved.storage };
    },
    save: (config) => saveConfig(path, config),
  };
}

/**
 * config.ts's {@link ConfigLogger} over main-process log.
 *
 * Without this the two call sites above default to config.ts's `silentLogger`,
 * and the step-3 plaintext-secret warning — the one that justifies
 * About-screen banner — is discarded. That is a support failure with no
 * symptom: an engineer reading `<userData>/logs` after a "my secret is in
 * cleartext" report finds nothing, and a config.json that silently migrated
 * versions leaves no record it ever did.
 *
 * `write` already stamps each line, and the sink is message-only by design (see
 * config.ts's ConfigLogger) — the level is a prefix rather than a field so no
 * caller can pass a payload with a secret spread into it.
 */
function mainProcessConfigLogger(write: (line: string) => void): ConfigLogger {
  return {
    info: (message) => {
      write(`[config] ${message}`);
    },
    warn: (message) => {
      write(`[config] WARN ${message}`);
    },
  };
}

/** The real ports. Never called under vitest — see the module header. */
export function electronBootDeps(): DesktopBootDeps {
  // The test seam (see `project.ts`): a packaged app never reads it.
  const openedProject = seamProject(process.env, app.isPackaged);
  const userDataDir = app.getPath('userData');
  // `<userData>/logs`, which is exactly what Electron's `logs` path is.
  const logsDir = app.getPath('logs');
  const logging = createDesktopLogging({ logsDir });
  const mainLog = (line: string): void => {
    logging.main.write(line);
  };
  const windows = createWindowManager({ userDataDir });
  const dialogs = createNativeDialogs();
  // The app's own Node (this program, asked to be Node), the npm it carries, and the stand-ins, made now from
  // THIS launch's path; and a git that really works here, or none (versions are then off, and never Apple's
  // stand-in started "to see").
  // The test seam (see `project.ts`): a computer with no git but the app's own, and a stand-in for the download.
  /** The system's own token for "do not sleep", while a project is shared. */
  let awake: number | null = null;
  const gitSeam = seamGit(process.env, app.isPackaged);
  let gitFound = false;
  let gitFetching = false;
  const projectPrograms = async () => {
    // Not while a download is being unpacked: its half-made folder is exactly what this would delete.
    const cleared = gitFetching ? [] : removeUnfinishedGit(userDataDir);
    if (cleared.length > 0) mainLog(`[git] removed a download that was cut short: ${cleared.join(', ')}`);
    const git = await findGit({
      platform: process.platform,
      arch: process.arch,
      env: process.env,
      userDataDir,
      exists: existsSync,
      run: runProgram,
      ...(gitSeam === null ? {} : { onlyOwn: true, download: gitSeam.download }),
    });
    gitFound = git !== null;
    mainLog(git === null ? '[git] none found: versions are off' : `[git] ${git.path} (${git.from})`);
    return JSON.stringify(
      provideDesktopPrograms({
        binary: process.execPath,
        // Packaged: beside the archive, as real files. From the sources: this package's own dependency.
        npmDir: carriedNpmDir(app.isPackaged, process.resourcesPath, dirname(fileURLToPath(import.meta.url))),
        userDataDir,
        git: git?.path ?? null,
        // Made by the release (`scripts/release/starter-lockfile.mjs`); a build without it installs the ordinary way.
        starterDir: resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', 'resources', 'starter'),
        platform: process.platform,
      }),
    );
  };
  /** The engine's own command line, as the app starts it for a project: `new` for a new one, `install` for one that is there. */
  const engineCli: MakeProjectDeps = {
    binary: process.execPath,
    cliEntry: resolve(dirname(createRequire(import.meta.url).resolve('@adminium/server')), 'cli', 'index.js'),
    programs: projectPrograms,
    env: process.env,
    run: runToEnd,
    log: mainLog,
  };
  /** The relaunch — one implementation, two callers (the host port). */
  const relaunchApp = (): void => {
    // `relaunch()` only QUEUES the restart. It is `quit()` that ends this
    // process, and the `before-quit` hook that stops the server gracefully on
    // the way out.
    app.relaunch();
    app.quit();
  };
  const showLogs = async (): Promise<void> => {
    // "Help → 'Show logs' reveals the folder." `openPath` returns a NON-EMPTY
    // string on failure rather than throwing, which is a shape worth logging: a
    // bridge that reports success while nothing opened is worse than one that
    // reports the reason.
    const error = await shell.openPath(logsDir);
    if (error !== '') mainLog(`[main] could not open the logs folder: ${error}`);
  };

  // ── updater plumbing ── electron-updater is a CJS dependency; `require` it
  // lazily so a unit test that imports this module never loads it, and — the
  // correctness rule — so a `disabled` boot never even resolves it
  // (`createUpdateManager`'s `getUpdater` below is the only reader, and
  // `buildUpdateManager` skips it in disabled mode).
  const requireFromMain = createRequire(import.meta.url);
  /**
   * The ONE update-notification sink (`onUpdateEvent`), assigned when
   * `registerBridge` registers the ipc handlers (their typed `emitUpdateEvent`).
   * A no-op until then; `registerBridge` (boot step 2) always runs before the
   * step-5 `createUpdateManager` call whose `emit` closes over this.
   */
  let emitUpdateEvent: (event: DesktopUpdateEvent) => void = () => {};
  /**
   * The live updater, so the ipc `updates` getter can reach it after step 5.
   * `null` before then, and forever in `disabled` mode — which is exactly the
   * `UNAVAILABLE` the getter's consumers expect.
   */
  let updateManager: UpdateManager | null = null;

  /** The Electron updater, made by `createUpdateManager` below (which logs a failure). */
  const buildElectronUpdateManager = (mode: UpdateMode): UpdateManager | null => {
    updateManager = buildUpdateManager({
      // The env kill-switch is a `process.env` fact the Electron-free boot
      // sequence must not read; resolve it HERE. `disabled` ⇒ `buildUpdateManager`
      // returns null WITHOUT calling `getUpdater`, so electron-updater is never
      // even `require`d and never touches the network (correctness rule).
      mode: resolveUpdateMode(mode, process.env),
      getUpdater: (): UpdaterPort => {
        // Reading the `autoUpdater` export CONSTRUCTS the platform updater
        // (warns it checks on construction in some configs), so this runs only
        // for notify/manual, at most once — never in `disabled`, never in the
        // vitest program that imports this module.
        const updaterModule: unknown = requireFromMain('electron-updater');
        return (updaterModule as { autoUpdater: unknown }).autoUpdater as UpdaterPort;
      },
      // The ONE notification pipeline. `emitUpdateEvent` is bound by
      // `registerBridge` (boot step 2), which always runs before this
      // (step 5).
      emit: (event) => emitUpdateEvent(event),
      canSelfUpdate: canSelfUpdate(process.platform, process.env),
      log: mainLog,
      // Chromium's network stack, NOT Node's. electron-updater fetches the
      // channel file and the installer through `electron.net`, which honours
      // the system/PAC proxy, proxy authentication and the OS trust store;
      // Node's global `fetch` (undici) honours none of those. Resolving the
      // release on undici while downloading it on Chromium would mean that on
      // any managed machine — corporate proxy, TLS-intercepting middlebox —
      // every check fails at the resolve step even though the download would
      // have worked. `net.fetch` is `fetch`-shaped, so the port's type is
      // unchanged and the unit suite keeps its plain-`fetch` default.
      fetchImpl: (input, init) =>
        (requireFromMain('electron') as typeof import('electron')).net.fetch(
          input as string,
          init,
        ),
    });
    return updateManager;
  };

  return {
    host: {
      argv: process.argv,
      platform: process.platform,
      requestSingleInstanceLock: () => app.requestSingleInstanceLock(),
      onSecondInstance: (handler) => {
        app.on('second-instance', (_event, argv) => {
          handler(argv);
        });
      },
      onOpenUrl: (handler) => {
        app.on('open-url', (event, url) => {
          event.preventDefault();
          handler(url);
        });
      },
      onActivate: (handler) => {
        app.on('activate', () => {
          handler();
        });
      },
      onWindowAllClosed: (handler) => {
        app.on('window-all-closed', () => {
          handler();
        });
      },
      onBeforeQuit: (handler) => {
        app.on('before-quit', (event) => {
          handler(event);
        });
      },
      whenReady: () => app.whenReady(),
      quit: () => {
        app.quit();
      },
      relaunch: relaunchApp,
    },
    config: electronConfigPort(userDataDir, mainProcessConfigLogger(mainLog)),
    windows,
    logsDir,
    showLogs,
    createServerManager,

    // ── updater ── Delegates to `updates.ts`'s pure factory, adding the three
    // parts only this Electron side can: the env override (`process.env`), the
    // lazily-`require`d electron-updater, and the platform's self-replace
    // capability.
    createUpdateManager: ({ mode }) => {
      try {
        return buildElectronUpdateManager(mode);
      } catch (error) {
        // The boot goes on without an updater (`makeUpdateManager`); this is where the reason is kept.
        mainLog(`[updater] could not be made, so this launch has no updates: ${error instanceof Error ? error.message : String(error)}`);
        throw error;
      }
    },
    // The env kill-switch as a boot constant for the runtime snapshot. Reuses
    // `resolveUpdateMode`'s exact `ADMINIUM_DISABLE_UPDATES=1` rule (a
    // truthy-string check would let `=0` disable updates) so the About panel and
    // the updater agree on what "air-gapped" means.
    updatesDisabledByEnv: resolveUpdateMode('notify', process.env) === 'disabled',

    // ── backup/restore ──
    pickBackupFile: () => dialogs.openFile({ kind: 'backup' }),
    createBackup: (wiring) =>
      createBackupCoordinator({
        readConfig: wiring.readConfig,
        // `redactConfig` and not a local re-implementation: `main/config.ts`
        // builds the redacted body as an explicit ALLOW-LIST precisely so a
        // secret-bearing field added later cannot leak by default, and there
        // must be exactly one function that decides that. The server asserts on
        // receipt regardless (`assertNoSecrets`), which is the belt to this
        // brace.
        redactConfig,
        transport: electronBackupTransport(wiring.serverOrigin),
        dialogs: {
          saveFile: (opts) => dialogs.saveFile(opts),
          showItemInFolder: (path) => dialogs.showItemInFolder(path),
          confirm: async (opts) => {
            const parent =
              BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0] ?? null;
            const options: Electron.MessageBoxOptions = {
              type: 'warning',
              buttons: [opts.confirmLabel, opts.cancelLabel],
              // Cancel is the DEFAULT and the escape route. This dialog replaces
              // every database in the install; the button a stray Return key
              // presses must be the one that does nothing.
              defaultId: 1,
              cancelId: 1,
              title: opts.title,
              message: opts.title,
              detail: opts.message,
            };
            const result =
              parent === null
                ? await dialog.showMessageBox(options)
                : await dialog.showMessageBox(parent, options);
            return result.response === 0;
          },
          notify: async (opts) => {
            const parent =
              BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0] ?? null;
            const options: Electron.MessageBoxOptions = {
              type: opts.kind === 'error' ? 'error' : 'info',
              buttons: ['OK'],
              title: opts.title,
              message: opts.title,
              detail: opts.message,
            };
            if (parent === null) await dialog.showMessageBox(options);
            else await dialog.showMessageBox(parent, options);
          },
        },
        server: wiring.server,
        dataDir: wiring.dataDir,
        // The "first idle moment after 03:00". `powerMonitor` is a main-process
        // API and has no equivalent inside the utilityProcess — which is the
        // reason the schedule lives here at all (see `backup.ts`'s header).
        idle: {
          isIdle: () =>
            Promise.resolve(powerMonitor.getSystemIdleTime() >= IDLE_THRESHOLD_SECONDS),
          wait: (ms) =>
            new Promise((resolve_) => {
              setTimeout(resolve_, ms);
            }),
        },
        log: mainLog,
      }),

    // ── native menu ── `isDev`: Toggle Developer Tools is allowed "in dev
    // builds only". `app.isPackaged` is Electron's own answer and cannot be
    // spoofed by an env var a user copied off a forum, which is what makes it
    // the right gate for a menu item that runs arbitrary script against the
    // loopback origin.
    installMenu: ({ handlers, t }) => {
      buildAppMenu({
        platform: process.platform,
        isDev: !app.isPackaged,
        handlers,
        // The localized labels, resolved by the renderer and pushed over
        // `setMenuLabels`; `menuTranslator(null)` (the boot menu) falls back to
        // en-US. The boot sequence rebuilds through this same port on every
        // locale change.
        t,
        deployLink: deployLinkShown(process.env),
      });
    },
    // "Open in Adminium Designer": the window's session for the project's server, Node's fetch over loopback.
    templateLinks: {
      transport: createTemplateLinkTransport({
        cookie: async (target) => {
          const names = sessionCookieNames(SESSION_COOKIE_NAME, target.port);
          const held = (await session.fromPartition(projectPartition(target.root)).cookies.get({ url: target.origin })).find((cookie) => names.includes(cookie.name));
          return held === undefined ? null : `${held.name}=${held.value}`;
        },
        fetch: (input, init) => fetch(input, init),
      }),
      ask: async (options) => {
        const parent = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0] ?? null;
        const box = { ...options, buttons: [...options.buttons] };
        const result = parent === null ? await dialog.showMessageBox(box) : await dialog.showMessageBox(parent, box);
        return result.response;
      },
      log: mainLog,
    },
    aboutDialogs: createAboutDialogs({
      ask: async (options) => {
        const parent = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0] ?? null;
        const result = parent === null ? await dialog.showMessageBox(options) : await dialog.showMessageBox(parent, options);
        return result.response;
      },
      openExternal: (url) => void shell.openExternal(url),
      releasesUrl: RELEASES_URL,
      versions: {
        app: app.getVersion(),
        electron: process.versions.electron ?? '',
        chrome: process.versions.chrome ?? '',
        node: process.versions.node,
      },
      canSelfUpdate: canSelfUpdate(process.platform, process.env),
      log: mainLog,
    }),
    createBootToken: generateBootToken,
    // The collision pre-flight, on a real socket. Not `probeBindable`
    // directly: the port's signature is `(host, port)` and `probeBindable`'s
    // third parameter is its own test seam, which the boot sequence has no
    // business forwarding.
    probeLanPort: (host, port) => probeBindable(host, port),
    serverEntry: bundledServerEntry(),
    staticRoot: bundledStaticRoot(),
    demoSeedScript: bundledDemoSeedScript(),
    bundledAddOnsDir: bundledAddOnsBundleDir(),
    bundledTemplatesDir: bundledTemplatesBundleDir(),

    // A project folder (plan 66). Until the app's own first screens exist, the
    // only way in is the test seam, which a packaged app does not read.
    openProject: openedProject,
    // The app's own first screens: Start, and from it a new project, a recent one, or the classic server.
    startScreen: {
      folder: realFolderDeps(app.isPackaged ? dirname(process.resourcesPath) : resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')),
      chooseDirectory: (opts) => dialogs.chooseDirectory(opts),
      makeProject: createMakeProject(engineCli),
      installPackages: createInstallPackages(engineCli),
      folderFacts: createFolderFacts(engineCli),
      // Electron's own fetch: the system's proxy and certificates. The one request the app itself makes of a guest.
      checkGuest: (origin) => checkGuest(origin, (url, init) => net.fetch(url, init)),
      updateProject: createUpdateProject(engineCli),
      // A `.env` is a hidden file: the picker is asked to show those.
      chooseFile: async (opts) => {
        const result = await dialog.showOpenDialog({ title: opts.title, ...(opts.defaultPath === undefined ? {} : { defaultPath: opts.defaultPath }), properties: ['openFile', 'showHiddenFiles'] });
        return result.canceled ? null : (result.filePaths[0] ?? null);
      },
      classicUsed: (loaded) => existsSync(join(loaded.dataDir, 'meta.db')),
      chooseExportFile: async (opts) => {
        const options: Electron.OpenDialogOptions = {
          title: opts.title,
          ...(opts.defaultPath === undefined ? {} : { defaultPath: opts.defaultPath }),
          properties: ['openFile'],
          filters: [{ name: 'ZIP', extensions: ['zip'] }],
        };
        const parent = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0] ?? null;
        const result = parent === null ? await dialog.showOpenDialog(options) : await dialog.showOpenDialog(parent, options);
        return result.canceled ? null : (result.filePaths[0] ?? null);
      },
      describeExport: createDescribeExport(engineCli),
      importExport: createImportExport(engineCli),
    },
    projectEnv: process.env,
    exporting: {
      saveAs: async ({ title, defaultName }) => {
        const parent = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0] ?? null;
        const options: Electron.SaveDialogOptions = { title, defaultPath: join(app.getPath('documents'), defaultName), filters: [{ name: 'ZIP', extensions: ['zip'] }] };
        const picked = parent === null ? await dialog.showSaveDialog(options) : await dialog.showSaveDialog(parent, options);
        return picked.canceled || picked.filePath === '' ? null : picked.filePath;
      },
      showInFolder: (path) => {
        shell.showItemInFolder(path);
        return Promise.resolve();
      },
      stamp: () => ({ system: process.platform, chip: process.arch, engine: app.getVersion() }),
    },
    sharing: {
      hostname: () => os.hostname(),
      // Free on every network this computer is on: that is where a shared project listens.
      isFree: async (port) => (await probeBindable('0.0.0.0', port)).ok,
      // The computer may not sleep while others use the project; its display may.
      keepAwake: (on) => {
        if (awake !== null) {
          powerSaveBlocker.stop(awake);
          awake = null;
        }
        if (on) awake = powerSaveBlocker.start('prevent-app-suspension');
      },
    },
    models: createModelsStore({ file: modelsFileFor(userDataDir), keyStore: safeStorage, log: mainLog }),
    projectPrograms,
    projectGit: {
      found: () => gitFound,
      bytes: (gitSeam?.download ?? gitDownloadFor(process.platform, process.arch))?.bytes ?? null,
      platform: process.platform,
      fetch: async ({ signal, onProgress }) => {
        gitFetching = true;
        try {
          return await fetchGit({
            userDataDir,
            platform: process.platform,
            arch: process.arch,
            // Electron's own fetch: the system's proxy and certificates, as the updater uses.
            fetch: (url, init) => net.fetch(url, init),
            signal,
            onProgress,
            ...(gitSeam === null ? {} : { download: gitSeam.download, url: gitSeam.url, allowHost: () => true }),
          });
        } finally {
          gitFetching = false;
        }
      },
      // Apple's own dialog, asked for by the person's click: the one time its stand-in is started on purpose.
      installAppleTools: async () => {
        await runProgram('/usr/bin/xcode-select', ['--install'], { timeoutMs: 10_000, env: {} });
      },
      log: mainLog,
    },
    pickProjectPort: () => {
      const range = projectPortRange(process.env, app.isPackaged);
      return firstFreePort(range.first, range.last);
    },
    // Absolute even though this build bundles no apps: the server's default is
    // `./apps-bundle`, which a project's child would look for inside the opened folder.
    bundledAppsDir: resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', 'resources', 'apps-bundle'),
    confirmStopBusy: async (busy, why, said) => {
      const words = stopBusyWords(busy, why, said ?? undefined);
      const parent = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0] ?? null;
      const options: Electron.MessageBoxOptions = {
        type: 'warning',
        buttons: [words.goOn, words.stay],
        // Staying is the default and the escape route: a stray Return must not end a turn.
        defaultId: 1,
        cancelId: 1,
        title: words.title,
        message: words.title,
        detail: words.detail,
      };
      const result = parent === null ? await dialog.showMessageBox(options) : await dialog.showMessageBox(parent, options);
      return result.response === 0;
    },

    registerBridge: (context) => {
      const handlers = registerIpcHandlers({
        ipc: ipcMain,
        pinSender: app.isPackaged,
        start: context.start,
        project: context.project,
        // The two synchronous properties. `versions.app` is `app.getVersion()`
        // and exists ONLY here: a sandboxed preload's polyfilled `process` knows
        // electron/chrome/node and nothing about the app itself, which is the
        // whole reason the bootstrap channel exists.
        bootstrap: {
          platform: desktopPlatform(),
          versions: {
            app: app.getVersion(),
            electron: process.versions.electron ?? '',
            chrome: process.versions.chrome ?? '',
            node: process.versions.node,
          },
        },
        broadcast: (channel, payload) => {
          windows.broadcast(channel, payload);
        },
        ...context,
        /**
         * The "reachable URLs … for each non-internal interface, via
         * `os.networkInterfaces()`".
         *
         * THIS IS THE WIRING. `main/ipc.ts` has accepted this port since
         * and nothing ever passed it, so its `?? (() => [])` default answered
         * every call: `getRuntimeInfo().lanShare.urls` was `[]` in every build
         * that has ever run, and the panel describes had nothing to list.
         * Another unused export that typechecks — the failure this codebase has
         * now shipped five times.
         *
         * `context.readConfig()` per call, not a captured port: the number the
         * user just typed into the panel is in `config.json`, and `ipc.ts` only
         * reaches this getter once it has already read the config and found
         * sharing ON — so there is no pre-boot call to guard against here.
         */
        lanShareUrls: () => lanShareUrls(context.readConfig().lanShare.port),
        dialogs: createNativeDialogs(),
        /**
         * A GETTER over the outer `updateManager`, which the step-5
         * `createUpdateManager` port assigns AFTER this bridge registers
         * (registerBridge is boot step 2). Until then, and forever in `disabled`
         * mode, it reads `null` — the contract the three update channels answer
         * `UNAVAILABLE` for, which also satisfies correctness rule: an
         * updater that is never constructed cannot make a network request.
         */
        updates: () => updateManager,
        // The capability plumbing. The host gates EVERY invoke on a fresh read
        // of the grant table over loopback — the same session-cookie transport
        // backup uses — and the escpos stub is v1's one provider. The origin is
        // derived from the LIVE runtime snapshot, not captured: the child's port
        // moves on every restart, so a captured string would post to a dead port
        // the first time LAN share flipped.
        capabilities: createCapabilityHost({
          readGrants: electronCapabilityGrantReader(
            () => {
              const rt = context.runtime();
              return rt === null || rt.serverPort < 0 ? null : `http://127.0.0.1:${String(rt.serverPort)}`;
            },
            () => openedProject ?? null,
          ),
          providers: [createEscposPrinterProvider()],
          log: mainLog,
        }),
        // The About panel data.
        //
        // THIS IS THE WIRING: `main/ipc.ts` registered the two channels the moment
        // it was written, but they reject with INTERNAL "no port" until this
        // object supplies one — the About panel's "Copy diagnostic info" and its
        // two licence viewers would be dead the same way `getRuntimeInfo`'s
        // `lanShareUrls` was before it got a getter here.
        //
        // `getDiagnostics` walks the data directory for the ONE diagnostics figure
        // the renderer cannot compute; it reads `dataDir` off the live runtime
        // snapshot (`0` before boot, when there is nothing to size). `readBundledText`
        // serves the packaged `LICENSE` / `THIRD-PARTY-NOTICES.txt` — files only
        // the main process can locate — to in-app viewers.
        getDiagnostics: async (): Promise<DesktopDiagnostics> => {
          const rt = context.runtime();
          return { dataDirBytes: rt === null ? 0 : await directorySizeBytes(rt.dataDir) };
        },
        readBundledText: (kind) => readBundledDocument(kind),
        showLogs,
        relaunch: relaunchApp,
        log: mainLog,
      });
      // The ipc's typed emitter IS the ONE notification pipeline
      // (onUpdateEvent). Bind it now, before the step-5 `createUpdateManager`
      // whose `emit` forwards through it, so an update event reaches the SPA's
      // notification centre unchanged.
      emitUpdateEvent = handlers.emitUpdateEvent;
    },
  };
}

/**
 * True only in a real Electron main process. `process.type` is set by Electron
 * itself (`browser` in main, `renderer` in a window, `utility` in a
 * utilityProcess) and is undefined under plain Node — which makes this a fact
 * about the runtime rather than an env-var convention a test could get wrong.
 * Without the guard, importing this module in a unit test would boot the app.
 */
export function isElectronMain(): boolean {
  return process.versions.electron !== undefined && process.type === 'browser';
}

/** The name the menu, the Dock and the dialogs show. */
export const APP_NAME = 'Adminium';

/**
 * Call the app "Adminium" — without moving where it keeps things.
 *
 * Electron takes its name from `package.json`, whose `name` is
 * `@adminium/desktop`; that is what "Hide …" and "Quit …" in the mac app menu
 * showed. The name also decides the folders: `userData` (config.json with the
 * secret, the data, the window state) and `logs`. Every install so far keeps
 * them under `@adminium/desktop`, so both are read BEFORE the rename and set
 * back to the same place after it. A `productName` in `package.json` would have
 * moved them, and every person would have opened a first-run app.
 *
 * The version is kept the same way. On Linux, an app still named "Electron"
 * reports Electron's own version, and any other name reports only what
 * `setVersion` set, else "0.0". A launch with no `package.json` of its own (the
 * desktop e2e suite) set none, so after the rename electron-updater refused
 * "0.0" and the boot stopped on Start.
 *
 * `setVersion` is the one Electron's own loader calls with `package.json`'s
 * version; its typings leave it out, so it is optional here.
 *
 * Runs before anything reads a path, and before the single-instance lock (which
 * lives in `userData`).
 */
export function nameTheApp(
  target: Pick<Electron.App, 'getPath' | 'setPath' | 'setName' | 'getVersion'> & { setVersion?: (version: string) => void },
): void {
  const userData = target.getPath('userData');
  const logs = target.getPath('logs');
  const version = target.getVersion();
  target.setName(APP_NAME);
  target.setPath('userData', userData);
  target.setPath('logs', logs);
  target.setVersion?.(version);
}

if (isElectronMain()) {
  nameTheApp(app);
  void createDesktopApp(electronBootDeps()).start();
}
