// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Typed `ipcMain` handlers — the main-process half of the preload bridge.
 *
 * The contract is `AdminiumDesktopApi`, one channel per method
 * (`src/preload/channels.ts`), and every inbound payload is EXTERNAL INPUT: it
 * arrives from a renderer over structured-clone as `unknown` and is parsed with
 * zod, never cast. That is not ceremony. `contextIsolation` + `sandbox` exist
 * because the renderer is the one process an attacker reaches first, and these
 * handlers are the only doors out of it that run with main-process authority —
 * native dialogs, `config.json` writes, `quitAndInstall`.
 *
 * ─── Two rules, and they are why this file is worth reviewing ────────────────
 *
 * 1. **A handler never throws; it returns.** Electron flattens an exception
 *    inside `ipcMain.handle` into a rejection reading
 *    `"Error invoking remote method '<channel>': <original>"`, dropping `name`,
 *    `code`, and every custom property. The typed rejections
 *    (`CAPABILITY_NOT_GRANTED`, which the SPA branches on) would not survive
 *    that, and an invalid payload would surface as a ZodError's prose. So every
 *    outcome — success, rejection, crash — leaves here as an {@link IpcResult}
 *    envelope, and `src/preload/index.ts` turns it back into a typed rejection.
 * 2. **This file holds no business logic.** (the shell contains none)
 * ("Everything else the SPA needs comes from the server REST API"). Every
 * handler is: parse → call an injected port → wrap. A handler that grew a
 * decision would be invisible to self-host, where the same SPA runs against
 * the same server with no bridge at all.
 *
 * ─── Ports, not implementations ──────────────────────────────────────────────
 *
 * The collaborators are injected as narrow interfaces because they belong to
 * other sections and other tracks: the native dialogs to the BackupCoordinator
 * and the window manager (lists "BackupCoordinator (dialogs + shell reveal)";
 * they own the parent window, the per-kind file filters and the localization of
 * the filter labels), the updater to, the CapabilityHost to, the LAN URLs to.
 * Routing is this file's whole job.
 *
 * WIRING REQUIREMENT: `registerIpcHandlers()` must run BEFORE the first
 * BrowserWindow is created. The preload reads `platform`/`versions` with a
 * single `sendSync` at load time (`IPC_CHANNELS.bootstrap`) — the one call here
 * with no async escape hatch. See `readBootstrap` in `src/preload/index.ts`.
 */

import { isAbsolute } from 'node:path';

import { z } from 'zod';

import type {
  CapabilityDescriptor as BridgeCapabilityDescriptor,
  DesktopBundledTextKind,
  DesktopConfigPatch,
  DesktopDiagnostics,
  DesktopDialogLabelKey,
  DesktopMenuLabels,
  DesktopProjectInfo,
  DesktopRuntimeInfo,
  DesktopUpdateCheckResult,
  DesktopUpdateEvent,
  SetDataDirOptions,
  SetDataDirResult,
  DesktopStopWords,
  DesktopShareInfo,
  DesktopShareResult,
  DesktopExportKind,
  DesktopExportResult,
} from '../preload/api.js';
import {
  INVOKE_CHANNELS,
  IPC_CHANNELS,
  ipcFail,
  ipcOk,
  type BridgeBootstrap,
  type IpcErrorPayload,
  type IpcResult,
} from '../preload/channels.js';
import {
  CAPABILITY_NOT_GRANTED,
  CAPABILITY_STUB,
  type CapabilityHost,
} from './capabilities/host.js';
import type { StartService } from './start.js';
import type { VersionsOffer } from './versions-offer.js';
import {
  autoBackupSchema,
  lanShareSchema,
  updatesSchema,
  type DesktopConfig,
  type SecretStorage,
} from './config.js';
import type { UpdateManager } from './updates.js';

// ─── Payload schemas ─────────────────────────────────────────────────────────

/**
 * The channels that take no argument. `z.undefined()` rather than `z.unknown()`
 * on purpose: a renderer that sends something to `relaunch()` is not a renderer
 * behaving normally, and a boundary should say so rather than shrug.
 */
const noPayloadSchema = z.undefined();

const openFileSchema = z.strictObject({
  kind: z.enum(['sqlite', 'schema', 'backup', 'any']),
});

/**
 * A FILENAME, not a path (`defaultName`). Separators are rejected because
 * this string becomes the save dialog's pre-filled `defaultPath`: a renderer
 * that could put `./` in it would be choosing the directory the dialog opens
 * in. The user still has to confirm, so this is less a hole than a door that
 * should not be there at all.
 */
const saveFileSchema = z.strictObject({
  kind: z.enum(['backup', 'export']),
  defaultName: z
    .string()
    .min(1)
    .max(255)
    .refine((name) => !/[/\\]/.test(name) && name !== '.' && name !== '..', {
      message: 'must be a bare filename, not a path',
    }),
});

/**
 * `showItemInFolder(path)`.
 *
 * Absolute-only, and NOT confined to `dataDir`: the About panel reveals the
 * data directory, reveals a backup archive, and Help → "Show logs" reveals
 * `<userData>/logs` — three legitimate targets in three different trees. A
 * confinement would buy little (the operation opens a file-manager window; it
 * reads nothing and returns nothing to the renderer) and would cost a bridge
 * that quietly fails for two of its three callers.
 */
const revealPathSchema = z.string().min(1).refine(isAbsolute, {
  message: 'must be an absolute path',
});

const chooseDirectorySchema = z.strictObject({
  title: z.string().min(1).max(200),
  defaultPath: z.string().refine(isAbsolute, { message: 'must be an absolute path' }).optional(),
});

/**
 * `setConfig`: `Partial<Pick<DesktopConfig, "singleUser" | "lanShare" |
 * "updates" | "telemetryOptIn" | "autoBackup">>`, reusing schemas so the
 * bounds (a valid port, `keep` within 1–365) are stated once.
 *
 * `strictObject` is the load-bearing word. The keys NOT here are `dataDir`,
 * `secretEncrypted`, `secretPlain`, `version` and `window` — the master secret,
 * the storage location, and the migration version. Under a loose object a
 * renderer could send `{ dataDir: "…" }` and have it either merged or silently
 * dropped, and both outcomes are worse than a rejection.
 */
const setConfigSchema = z.strictObject({
  // What the app's own screens open in: picked in the dashboard, read by Start.
  language: z.string().min(2).max(35).regex(/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/).nullable().optional(),
  theme: z.enum(['system', 'light', 'dark']).optional(),
  singleUser: z.boolean().optional(),
  lanShare: lanShareSchema.optional(),
  updates: updatesSchema.optional(),
  telemetryOptIn: z.boolean().optional(),
  autoBackup: autoBackupSchema.optional(),
});

/**
 * `setDataDir`. The one key `setConfigSchema` above exists to refuse,
 * on its own channel with its own gate (see {@link RegisterIpcHandlersOptions.setDataDir}).
 *
 * Absolute-only for `revealPathSchema`'s reason and one more: this path is
 * resolved against the main process's cwd otherwise, which in a packaged app is
 * `/` on macOS and the install directory on Windows — so a relative path would
 * not be wrong so much as meaningless.
 */
const setDataDirSchema = z.strictObject({
  dir: z
    .string()
    .min(1)
    .max(4096)
    .refine(isAbsolute, { message: 'must be an absolute path' }),
  acknowledgeCloudSync: z.boolean().optional(),
});

/**
 * `setMenuLabels`: the native menu's localized strings, pushed by the
 * renderer (see `main/menu.ts`'s header for why the shell cannot resolve them
 * itself).
 *
 * A `strictObject` requiring the 14 menu keys (the dialog keys below are
 * optional, see there), because {@link DesktopMenuLabels} is a
 * full `Record` and the dashboard's resolver is typed to send every one — a
 * partial arrival is a bug in the sender, not a supported shape, and this is the
 * untrusted boundary. The keys are stated once here and pinned to the contract
 * by {@link _MenuLabelsMatchSchema}; drift becomes a desktop typecheck failure
 * rather than a menu the main process quietly leaves in English. The `.max` is
 * generous — a menu label is a few words in any locale — and exists only to
 * bound what a compromised renderer can push into a native widget.
 */
const menuLabelSchema = z.string().min(1).max(200);
const menuLabelsSchema = z.strictObject({
  file: menuLabelSchema,
  'file.newDatabase': menuLabelSchema,
  'file.openSqlite': menuLabelSchema,
  // Optional: a page from an Adminium older than the item sends none; the shell's en-US fills it.
  'file.openProject': menuLabelSchema.optional(),
  'file.backupNow': menuLabelSchema,
  'file.restore': menuLabelSchema,
  edit: menuLabelSchema,
  view: menuLabelSchema,
  window: menuLabelSchema,
  help: menuLabelSchema,
  'help.docs': menuLabelSchema,
  // Optional: a page from an Adminium older than the item sends none; the shell's en-US fills it.
  'help.putOnline': menuLabelSchema.optional(),
  'help.shortcuts': menuLabelSchema,
  'help.logs': menuLabelSchema,
  'help.checkForUpdates': menuLabelSchema,
  'help.about': menuLabelSchema,
  // The About box and the menu's update check. Optional: a project's page may
  // come from an older Adminium that never sends them, and refusing its whole
  // push would leave the menu in English. The shell's en-US fills the gaps.
  'dialog.ok': menuLabelSchema.optional(),
  'dialog.version': menuLabelSchema.optional(),
  'update.none.title': menuLabelSchema.optional(),
  'update.none.detail': menuLabelSchema.optional(),
  'update.available.title': menuLabelSchema.optional(),
  'update.available.detail': menuLabelSchema.optional(),
  'update.download': menuLabelSchema.optional(),
  'update.openPage': menuLabelSchema.optional(),
  'update.later': menuLabelSchema.optional(),
  'update.ready.title': menuLabelSchema.optional(),
  'update.ready.detail': menuLabelSchema.optional(),
  'update.restart': menuLabelSchema.optional(),
  'update.error.title': menuLabelSchema.optional(),
  'update.error.detail': menuLabelSchema.optional(),
  'update.downloadFailed.title': menuLabelSchema.optional(),
  // The question an `adminium://` template link asks. `{template}` / `{author}` are the shell's to fill.
  'remix.title': menuLabelSchema.optional(),
  'remix.detail': menuLabelSchema.optional(),
  'remix.yes': menuLabelSchema.optional(),
  'remix.no': menuLabelSchema.optional(),
  'remix.failed': menuLabelSchema.optional(),
  'remix.openProject': menuLabelSchema.optional(),
});

const stopWordSchema = z.string().min(1).max(300);
/** `project.setStopWords`: the eleven sentences of the quit and close questions. */
const stopWordsSchema = z.strictObject({
  turn: stopWordSchema,
  start: stopWordSchema,
  save: stopWordSchema,
  restore: stopWordSchema,
  style: stopWordSchema,
  other: stopWordSchema,
  quitDetail: stopWordSchema,
  closeDetail: stopWordSchema,
  quitAnyway: stopWordSchema,
  closeAnyway: stopWordSchema,
  keepWorking: stopWordSchema,
  shareDetail: stopWordSchema,
  shareAnyway: stopWordSchema,
});

/**
 * `readBundledText(kind)`. A closed enum, not a path: the renderer names
 * WHICH document (the AGPL licence or the third-party notices), never a file —
 * the two paths live on the trusted side (see
 * {@link RegisterIpcHandlersOptions.readBundledText}), so the untrusted side
 * cannot turn this into an arbitrary-file read.
 */
const bundledTextSchema = z.enum(['license', 'third-party-notices']);

// The first screens. A path is a string here and judged by `main/start.ts`, which is where the rules are.
const dialogTitleSchema = z.string().min(1).max(200);
const projectNameSchema = z.string().max(200);
const absolutePathSchema = z.string().min(1).max(4096).refine(isAbsolute, { message: 'must be an absolute path' });
const startNewFolderSchema = z.strictObject({ parent: absolutePathSchema, name: projectNameSchema });
const startChooseParentSchema = z.strictObject({ from: absolutePathSchema, title: dialogTitleSchema });
const startCreateProjectSchema = z.strictObject({ parent: absolutePathSchema, name: projectNameSchema, acceptWarning: z.boolean().optional() });
const startChooseFolderSchema = z.strictObject({ title: dialogTitleSchema });
const startOpenProjectSchema = z.strictObject({
  path: absolutePathSchema,
  agreed: z.boolean().optional(),
  land: z.enum(['designer', 'dashboard']).optional(),
  seen: z.array(z.enum(['manager', 'engine', 'found', 'accounts'])).max(8).optional(),
});
const startResolveKeySchema = z.strictObject({ path: absolutePathSchema, answer: z.enum(['env', 'fresh', 'new']), title: dialogTitleSchema.optional() });
const startGetPackagesSchema = z.strictObject({ path: absolutePathSchema, land: z.enum(['designer', 'dashboard']).optional() });
const startLocateProjectSchema = z.strictObject({ path: absolutePathSchema, title: dialogTitleSchema });
// A password typed on Start for the export's Super Admin: bounded as the engine bounds one, and never logged.
const startImportExportSchema = z.strictObject({
  path: absolutePathSchema,
  parent: absolutePathSchema,
  name: projectNameSchema,
  owner: z.string().min(3).max(320),
  password: z.string().min(1).max(1024),
  acceptWarning: z.boolean().optional(),
});

const capabilityInvokeSchema = z.strictObject({
  capabilityId: z.string().min(1).max(120),
  method: z.string().min(1).max(120),
  /**
   * The payload is `unknown` by contract — the provider owns its shape, and a
   * schema here would be a second copy of it that drifts. Structured-clone has
   * already bounded what can physically arrive.
   *
   * `.optional()` because in zod v4 a bare `z.unknown()` accepts any VALUE but
   * still requires the KEY, which would make this handler depend on whether
   * `{ payload: undefined }` keeps its key across Electron's structured clone.
   * It does — but has methods that take no payload at all (`listDevices`), so
   * "absent" is a legitimate call and not a serialization detail to bet on.
   */
  payload: z.unknown().optional(),
});

// ─── Contract assertions ─────────────────────────────────────────────────────
//
// `src/preload/api.d.ts` cannot import from this package's main process (it is
// compiled into @adminium/dashboard's tsc program, which has no zod, no
// `node:fs` and no Electron — see that file's header), so the shapes it
// restates are pinned to their real definitions HERE, where both exist. Each
// alias below fails the desktop typecheck if the two diverge, which is the only
// thing standing between "the settings panel writes a key" and "the main
// process ignores it".

/**
 * Bidirectional assignability. Deliberately not a `readonly`-sensitive `Equal`:
 * `api.d.ts` marks read-only snapshots `readonly` as API hygiene, which is not
 * drift.
 */
type Mutual<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Assert<T extends true> = T;

/**
 * Every property required and never `undefined` — the shape questions with the
 * optionality question removed.
 *
 * `Required<T>` is NOT this, and the difference is the whole reason this alias
 * exists: `exactOptionalPropertyTypes` makes `{ k?: V }` and `{ k?: V | undefined }`
 * two different types, so `-?` strips the optional flag but keeps an EXPLICIT
 * `| undefined` — the very widening `api.d.ts` applies on purpose (see its
 * header). Excluding `undefined` as well normalises both sides, so the assertions
 * below compare keys and value types, which is what drift is, and leave
 * optionality to {@link _PatchMatchesSchema}, which pins it against the schema
 * that actually validates.
 */
type Settled<T> = { [K in keyof T]-?: Exclude<T[K], undefined> };

/** The seven settable keys. */
type PatchKey = 'language' | 'theme' | 'singleUser' | 'lanShare' | 'updates' | 'telemetryOptIn' | 'autoBackup';

/**
 * The patch offers exactly seven keys, each carrying exactly the value type
 * `config.json` stores under it.
 */
export type _PatchKeysMatchContract = Assert<Mutual<keyof DesktopConfigPatch, PatchKey>>;
export type _PatchValuesMatchConfig = Assert<
  Mutual<Settled<DesktopConfigPatch>, Settled<Pick<DesktopConfig, PatchKey>>>
>;

/**
 * The contract and the schema accept the same thing.
 *
 * This is the one assertion nothing else can catch. `writeConfig(patch)` already
 * proves the schema's output is a valid `DesktopConfigPatch`; the REVERSE is
 * unguarded, and it is the direction that breaks silently — a key added to
 * `api.d.ts` and forgotten here would typecheck in the dashboard, ship, and then
 * be rejected at runtime by `strictObject` on a boundary the SPA cannot see.
 */
export type _PatchMatchesSchema = Assert<Mutual<DesktopConfigPatch, z.infer<typeof setConfigSchema>>>;

/** The frozen descriptor: `api.d.ts`'s restatement ≡ the host's definition. */
export type _CapabilityDescriptorMatches = Assert<
  Mutual<BridgeCapabilityDescriptor, ReturnType<CapabilityHost['list']>[number]>
>;

/** The result ≡. {@link Settled} for the reason given there. */
export type _UpdateCheckMatches = Assert<
  Mutual<
    Settled<DesktopUpdateCheckResult>,
    Settled<Awaited<ReturnType<UpdateManager['checkForUpdates']>>>
  >
>;

/** The storage modes ≡. */
export type _SecretStorageMatches = Assert<Mutual<DesktopRuntimeInfo['secretStorage'], SecretStorage>>;

/**
 * The `setMenuLabels` schema accepts exactly `DesktopMenuLabels`.
 *
 * The one direction nothing else catches: a menu label key added to `api.d.ts`
 * (and to `menu.ts`, which aliases the same union) but forgotten in
 * {@link menuLabelsSchema} would typecheck in the dashboard, ship, and then be
 * rejected at runtime by `strictObject` — the whole localized push refused on a
 * boundary the SPA cannot see, leaving the native menu in English forever.
 */
export type _MenuLabelsMatchSchema = Assert<
  Mutual<DesktopMenuLabels, { [K in keyof PushedMenuLabels]-?: NonNullable<PushedMenuLabels[K]> }>
>;

/** What a push may carry: every menu key, and the dialog keys an older page leaves out. */
export type PushedMenuLabels = z.infer<typeof menuLabelsSchema>;

/**
 * Menu items added after pages already pushed labels: a page from an older
 * Adminium sends none of them, so they are optional like the dialog keys, and
 * the shell's en-US fills them.
 */
export type LateMenuLabelKey = 'help.putOnline' | 'file.openProject';

/** The dialog keys and the late menu keys are exactly the optional ones. */
export type _DialogKeysAreOptional = Assert<
  Mutual<DesktopDialogLabelKey | LateMenuLabelKey, { [K in keyof PushedMenuLabels]-?: undefined extends PushedMenuLabels[K] ? K : never }[keyof PushedMenuLabels]>
>;

// ─── Ports ───────────────────────────────────────────────────────────────────

/** The `senderFrame` of an inbound message, narrowed to the field a policy needs. */
export interface IpcSenderFrameLike {
  readonly url: string;
}

export interface IpcInvokeEventLike {
  readonly senderFrame: IpcSenderFrameLike | null;
}

export interface IpcSyncEventLike extends IpcInvokeEventLike {
  returnValue: unknown;
}

/** Electron's `ipcMain`, narrowed to what this file uses. */
export interface IpcMainLike {
  handle(
    channel: string,
    listener: (event: IpcInvokeEventLike, ...args: unknown[]) => Promise<IpcResult<unknown>>,
  ): void;
  on(channel: string, listener: (event: IpcSyncEventLike, ...args: unknown[]) => void): unknown;
  removeHandler(channel: string): void;
  removeAllListeners(channel: string): unknown;
}

/**
 * The runtime facts, as `getRuntimeInfo` needs them.
 *
 * Structurally a subset of `main/index.ts`'s `DesktopRuntimeState`, restated
 * rather than imported: `index.ts` is what wires this module, so importing its
 * types back would be the one circular edge `.dependency-cruiser.cjs`'s
 * `no-circular` rule forbids everywhere. `null` is the honest pre-boot answer —
 * the SPA cannot ask before, but a crash page exists precisely when the server
 * does not.
 */
export interface DesktopRuntimeSnapshot {
  readonly dataDir: string;
  readonly secretStorage: SecretStorage;
  readonly serverPort: number;
  /**
   * Has the env kill-switch (`ADMINIUM_DISABLE_UPDATES=1`) forced updates off
   * for THIS launch? A boot-time fact, resolved by `main/index.ts` from
   * `process.env` — which this Electron-free module must not read — and carried
   * here so `getRuntimeInfo` reports the mode the updater ACTUALLY runs in.
   *
   * Without it the panel reads `config.updates.mode` alone, so a fleet admin who
   * air-gaps the install with the env var — while `config.json` keeps the default
   * `notify` — is shown "Notify me about new versions" and an enabled "Check for
   * updates" button, while `createUpdateManager` has already resolved `disabled`
   * and built no updater at all. The panel would misrepresent the very air-gap
   * posture that admin set, and the button would fail closed to UNAVAILABLE,
   * contradicting its own header.
   */
  readonly updatesDisabledByEnv: boolean;
}

/**
 * The native dialogs the backup channels need.
 *
 * Injected, not implemented here: they belong to the BackupCoordinator
 * ("dialogs + shell reveal") and the window manager, which own the parent
 * window, the per-kind file filters, and the localization of the filter
 * labels. This module knows only that a dialog returns an absolute path, or
 * `null` when the user cancels.
 */
export interface DesktopDialogs {
  openFile(opts: { kind: 'sqlite' | 'schema' | 'backup' | 'any' }): Promise<string | null>;
  saveFile(opts: { kind: 'backup' | 'export'; defaultName: string }): Promise<string | null>;
  chooseDirectory(opts: { title: string; defaultPath?: string | undefined }): Promise<string | null>;
  showItemInFolder(path: string): Promise<void>;
}

/**
 * Whether a frame may use the bridge, given its URL (`null` when the frame is
 * already gone). See {@link loopbackSenderPolicy} for the default.
 */
export type SenderPolicy = (senderUrl: string | null) => boolean;

export interface RegisterIpcHandlersOptions {
  /** Electron's `ipcMain` in production; a fake in tests. */
  ipc: IpcMainLike;
  /** `platform` + `versions`, answered synchronously at preload time. */
  bootstrap: BridgeBootstrap;
  /** Push to the window's `webContents` — `onUpdateEvent`. */
  broadcast: (channel: string, payload: unknown) => void;
  runtime: () => DesktopRuntimeSnapshot | null;
  /** The live `config.json`. */
  readConfig: () => DesktopConfig;
  /** Merge + persist a patch. The atomic write is `saveConfig`. */
  writeConfig: (patch: DesktopConfigPatch) => Promise<void>;
  /**
   * The data-directory change, gate included.
   *
   * A port rather than logic here, because every part of the act belongs to
   * `main/index.ts`: `detectCloudSyncFolder` is the gate, `config.save`
   * is the write, and `app.relaunch()` is what makes the new directory the one
   * the server is forked against. This module's job is the same as for every
   * other channel — parse the payload, hand it over, wrap the answer.
   */
  setDataDir: (opts: SetDataDirOptions) => Promise<SetDataDirResult>;
  dialogs: DesktopDialogs;
  /**
   * A GETTER for the live updater, `null` when `updates.mode: "disabled"` or
   * `ADMINIUM_DISABLE_UPDATES=1`. Nullable rather than a no-op manager because
   * requires the updater to never be INITIALIZED in that mode — "not
   * initialized-then-not-asked" — and a port that was never constructed is the
   * only shape that cannot get that wrong. The three update channels then answer
   * `UNAVAILABLE`.
   *
   * A GETTER, not a value, because of the boot ORDER: `registerIpcHandlers` runs
   * before `config.json` is loaded (`main/index.ts` registers the bridge before
   * the first window, which a config error at step 2 would open), so the mode —
   * and therefore whether an updater exists at all — is not known yet. The boot
   * creates the manager at step 5 and this getter reads it thereafter; it is read
   * per call, never cached, so a `disabled` boot returns `null` forever and a
   * `notify`/`manual` boot returns the one manager the moment it exists.
   */
  updates: () => UpdateManager | null;
  capabilities: CapabilityHost;
  /**
   * Apply the renderer's localized menu labels — rebuild the native menu.
   *
   * A port because the menu is `main/index.ts`'s to (re)install: it owns the
   * `MenuHandlers` (backup, Help's logs) and the platform/dev flags, and it
   * holds the labels between pushes so a later `MenuHandlers` change rebuilds
   * with the locale already chosen. This file's job is unchanged — parse the
   * push, hand it over, wrap the answer.
   */
  setMenuLabels: (labels: PushedMenuLabels) => void;
  /**
   * The diagnostic blob's "dataDir size". A port because only the main
   * process can walk the data directory — the renderer has no filesystem
   * access, and the server owns the data but not its on-disk footprint. `main/
   * index.ts` supplies the walk; this file parses, calls, and wraps.
   */
  getDiagnostics: () => Promise<DesktopDiagnostics>;
  /**
   * The in-app licence viewers. A port because the two files live inside the
   * packaged app and only the main process can locate them (`process.
   * resourcesPath`). `null` is the honest answer for a dev run where the
   * generated notices do not exist yet — the viewer says so.
   */
  readBundledText: (kind: DesktopBundledTextKind) => Promise<string | null>;
  /** The reachable `http://<LAN-IPv4>:<port>` list. Defaults to none. */
  lanShareUrls?: (() => readonly string[]) | undefined;
  /** Help → "Show logs": reveal `<userData>/logs`. */
  showLogs: () => Promise<void>;
  /** Relaunch the app (e.g. after a data-dir change). */
  relaunch: () => void;
  /**
   * The first screens' service (`main/start.ts`), or `null` while there is none
   * (a build or a moment in which Start is not offered). Read at each call.
   */
  start?: (() => StartService | null) | undefined;
  /** The project the window holds: what it is (`null` in the classic server) and the way out of it. */
  project?:
    | {
        info: () => (DesktopProjectInfo & { root: string }) | null;
        close: () => Promise<boolean>;
        /** "Export this project…" (`null`: a build that cannot). */
        exporting?: (() => ProjectExporting | null) | undefined;
        /** Build and Share, of the project that is open (`null`: a build that cannot share). */
        sharing?: (() => ProjectSharing | null) | undefined;
        /** The quit and close questions' words, in the page's language. */
        setStopWords?: ((words: DesktopStopWords) => void) | undefined;
        /** The versions offer of the project that is open, or `null`: no project, or a build that cannot look for git. */
        versions?: (() => VersionsOffer | null) | undefined;
      }
    | undefined;
  /** An override. Defaults to {@link loopbackSenderPolicy}, or to {@link pinnedSenderPolicy} with `pinSender`. */
  senderPolicy?: SenderPolicy | undefined;
  /** The packaged app: only the origin of the server main started may call. Off in the dev loop. */
  pinSender?: boolean | undefined;
  /** The main log. Handler failures are recorded, never swallowed. */
  log?: ((line: string) => void) | undefined;
}

export interface IpcHandlers {
  /** `onUpdateEvent`. The updater calls this; nothing else does. */
  emitUpdateEvent(event: DesktopUpdateEvent): void;
  dispose(): void;
}

// ─── Sender policy ───────────────────────────────────────────────────────────

const LOOPBACK_HOSTNAMES = new Set(['localhost', '::1', '[::1]']);

/** 127.0.0.0/8,::1, localhost — the same peers boot-token route accepts. */
export function isLoopbackHostname(hostname: string): boolean {
  if (LOOPBACK_HOSTNAMES.has(hostname)) return true;
  return /^127(?:\.\d{1,3}){3}$/.test(hostname);
}

/**
 * The default answer to Electron's "validate the sender of every IPC message".
 *
 * Allows exactly the two kinds of frame this shell ever loads:
 *
 * - `file:` — the bundled splash and crash pages (steps 6 and 9). The crash page
 *  must reach `showLogs()` at the precise moment there is no server and
 *  therefore no loopback origin to compare against.
 * - any loopback `http:`/`https:` origin — the server on its random `:0` port,
 *  and the dashboard's Vite dev server in the dev loop. Pinning to
 *  `127.0.0.1:<serverPort>` would be tighter by nothing: the navigation
 *  lockdown already decides what may LOAD, this only decides what a loaded
 *  frame may CALL, and pinning would break the dev loop and would race every
 *  restart-on-a-new-port.
 *
 * What it rejects is what matters: any remote origin. Defence in depth — the
 * primary control is the navigation lockdown in `window.ts`; this is the second
 * one, for the frame that gets past it.
 */
export const loopbackSenderPolicy: SenderPolicy = (senderUrl) => {
  if (senderUrl === null) return false;
  if (senderUrl.startsWith('file://')) return true;
  try {
    const url = new URL(senderUrl);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
    return isLoopbackHostname(url.hostname);
  } catch {
    return false;
  }
};

/**
 * The packaged app's answer: the bundled pages, and the ONE origin this app's
 * own server answers on (`http://127.0.0.1:<the port main started>`), read
 * when the call arrives so a restart on a new port is followed at once.
 *
 * Why pinned after all (plan 66, critique B2). The app now also shows pages
 * that are not its own on this machine's loopback: the Designer's preview on
 * `localhost:<port>` (pages a model wrote), and another Adminium a person
 * connects to, which may itself be on `localhost` or behind a tunnel that ends
 * there. "Any loopback host" would hand those the bridge the moment one of
 * them became a top-level document. The dev loop keeps
 * {@link loopbackSenderPolicy}: its dashboard is Vite's, on a port of its own.
 */
export function pinnedSenderPolicy(serverPort: () => number | null): SenderPolicy {
  return (senderUrl) => {
    if (senderUrl === null) return false;
    if (senderUrl.startsWith('file://')) return true;
    const port = serverPort();
    if (port === null) return false;
    try {
      const url = new URL(senderUrl);
      return url.protocol === 'http:' && url.origin === `http://127.0.0.1:${String(port)}`;
    } catch {
      return false;
    }
  };
}

/**
 * `senderFrame` is a getter over a live frame: it is `null` once the frame is
 * gone, and reading it can throw outright if the frame was destroyed mid-call.
 * Both mean "no trustworthy sender", not "crash inside the handler".
 */
function senderUrlOf(event: IpcInvokeEventLike): string | null {
  try {
    return event.senderFrame?.url ?? null;
  } catch {
    return null;
  }
}

/**
 * Who may use the first screens' channels: the app's OWN pages, which are the
 * only `file:` documents a window of this app ever holds. A project's dashboard
 * (loopback, and trusted for the rest of the bridge) is refused: its preview and
 * its pages are drawn from a folder's code, and "open that other folder" or
 * "make a project there" must not be something that code can ask for.
 */
export const ownPagePolicy: SenderPolicy = (senderUrl) => senderUrl !== null && senderUrl.startsWith('file://');

// ─── Error mapping ───────────────────────────────────────────────────────────

/** Build and Share of the project a window holds, as main does them (`main/index.ts`). */
/** "Export this project…", of the project a window holds. */
export interface ProjectExporting {
  run(input: { kind: DesktopExportKind; title: string; from?: string | undefined }): Promise<DesktopExportResult>;
  /** The last outcome, handed over once. */
  takeResult(): DesktopExportResult | null;
  show(): Promise<void>;
}

export interface ProjectSharing {
  share(): Promise<DesktopShareResult>;
  build(): Promise<boolean>;
  /** `null` while the project is being built. */
  info(): DesktopShareInfo | null;
  showShared(): Promise<void>;
  openDashboard(): Promise<void>;
}

/** `disabled` mode, as seen from the bridge: the port does not exist. */
class UnavailableError extends Error {}

/**
 * The port collision, as a code the settings form can branch on.
 *
 * Spelled as a MESSAGE PREFIX rather than a custom error class, because that is
 * the only shape that survives: {@link toErrorPayload} is what maps a throw onto
 * closed union, and it recognises prefixes — the same convention providers use
 * (`printer-escpos.ts` rejects with `` `${CAPABILITY_STUB}: …` ``). A class would
 * work here and nowhere else, since the thrower is
 * `RegisterIpcHandlersOptions.writeConfig` — an injected port that belongs to
 * `main/index.ts` and cannot import this module without the circular edge
 * `.dependency-cruiser.cjs` forbids.
 */
export const LAN_PORT_IN_USE = 'LAN_PORT_IN_USE';

function requireUpdates(updates: UpdateManager | null): UpdateManager {
  if (updates === null) {
    throw new UnavailableError('Updates are disabled in this installation.');
  }
  return updates;
}

function formatIssues(error: z.ZodError): string {
  return error.issues
    .map((issue) => {
      const path = issue.path.length > 0 ? issue.path.map(String).join('.') : '(root)';
      return `${path}: ${issue.message}`;
    })
    .join('; ');
}

/**
 * Map a thrown error onto closed code union.
 *
 * The providers reject with `` `${CAPABILITY_NOT_GRANTED}: …` `` — a code
 * inside a message, which is how that section specifies it and how
 * `printer-escpos.ts` implements it. `LAN_PORT_IN_USE` joins them on the
 * same convention. Recognising the prefix is what keeps it a CODE across the
 * bridge instead of decaying into prose; the prefix is then stripped, because
 * the preload puts it back (`DesktopBridgeError`) and a doubled
 * `CAPABILITY_STUB: CAPABILITY_STUB: …` is nobody's idea of a typed error.
 *
 * Everything else is `INTERNAL`, with its message carried and its stack dropped:
 * a stack in the renderer is an information leak, and the log has the real one.
 */
export function toErrorPayload(error: unknown): IpcErrorPayload {
  if (error instanceof UnavailableError) return { code: 'UNAVAILABLE', message: error.message };
  const message = error instanceof Error ? error.message : String(error);
  for (const code of [CAPABILITY_NOT_GRANTED, CAPABILITY_STUB, LAN_PORT_IN_USE] as const) {
    const prefix = `${code}: `;
    if (message.startsWith(prefix)) return { code, message: message.slice(prefix.length) };
  }
  return { code: 'INTERNAL', message };
}

// ─── Registration ────────────────────────────────────────────────────────────

/**
 * Wire every channel. `ipcMain.handle` throws on a duplicate channel, so a
 * second call needs {@link IpcHandlers.dispose} between.
 */
export function registerIpcHandlers(opts: RegisterIpcHandlersOptions): IpcHandlers {
  const { ipc } = opts;
  const senderPolicy =
    opts.senderPolicy ?? (opts.pinSender === true ? pinnedSenderPolicy(() => opts.runtime()?.serverPort ?? null) : loopbackSenderPolicy);
  const lanShareUrls = opts.lanShareUrls ?? ((): readonly string[] => []);
  const log = opts.log ?? ((): void => {});

  const untrusted = ipcFail(
    'UNTRUSTED_SENDER',
    'This frame may not use the Adminium desktop bridge.',
  );

  const trusted = (event: IpcInvokeEventLike, channel: string): boolean => {
    const url = senderUrlOf(event);
    if (senderPolicy(url)) return true;
    log(`ipc: refused ${channel} from untrusted sender ${url ?? '(no frame)'}`);
    return false;
  };

  /**
   * parse → run → wrap, for every channel. The uniformity is the point: there is
   * no handler where a payload reaches a port unparsed, and none where a throw
   * escapes as an Electron rejection, because one place decides both questions.
   */
  function register<S extends z.ZodType, T>(
    channel: string,
    schema: S,
    run: (input: z.output<S>) => Promise<T>,
    allowed: (event: IpcInvokeEventLike, channel: string) => boolean = trusted,
  ): void {
    ipc.handle(channel, async (event, ...args): Promise<IpcResult<T>> => {
      if (!allowed(event, channel)) return untrusted;
      const parsed = schema.safeParse(args[0]);
      if (!parsed.success) {
        const detail = formatIssues(parsed.error);
        log(`ipc: rejected ${channel} payload — ${detail}`);
        return ipcFail('INVALID_PAYLOAD', detail);
      }
      try {
        return ipcOk(await run(parsed.data as z.output<S>));
      } catch (error) {
        const payload = toErrorPayload(error);
        log(`ipc: ${channel} failed — ${payload.code}: ${payload.message}`);
        return { ok: false, error: payload };
      }
    });
  }

  // The two synchronous properties. `sendSync` because `contextBridge` copies
  // values at expose time, so there is no later moment at which an async answer
  // could become a property (see channels.ts's BridgeBootstrap). It answers from
  // memory and touches no I/O — the renderer blocks for a structured-clone.
  ipc.on(IPC_CHANNELS.bootstrap, (event) => {
    event.returnValue = trusted(event, IPC_CHANNELS.bootstrap) ? ipcOk(opts.bootstrap) : untrusted;
  });

  // ─── file dialogs ──────────────────────────────────────────────────────────

  register(IPC_CHANNELS.openFile, openFileSchema, (input) => opts.dialogs.openFile(input));
  register(IPC_CHANNELS.saveFile, saveFileSchema, (input) => opts.dialogs.saveFile(input));
  register(IPC_CHANNELS.showItemInFolder, revealPathSchema, (path) =>
    opts.dialogs.showItemInFolder(path),
  );
  register(IPC_CHANNELS.chooseDirectory, chooseDirectorySchema, (input) =>
    opts.dialogs.chooseDirectory(input),
  );

  // ─── runtime info & config ─────────────────────────────────────────────────

  register(IPC_CHANNELS.getRuntimeInfo, noPayloadSchema, (): Promise<DesktopRuntimeInfo> => {
    const runtime = opts.runtime();
    if (runtime === null) throw new UnavailableError('The desktop runtime is not ready yet.');
    const config = opts.readConfig();
    return Promise.resolve({
      dataDir: runtime.dataDir,
      serverPort: runtime.serverPort,
      singleUser: config.singleUser,
      lanShare: {
        enabled: config.lanShare.enabled,
        port: config.lanShare.port,
        // Nothing is reachable while sharing is off, so there is nothing to
        // list — and enumerating this machine's LAN addresses into a renderer
        // that did not ask to share them is not a neutral act.
        urls: config.lanShare.enabled ? [...lanShareUrls()] : [],
      },
      // The mode the updater ACTUALLY runs in. `config.updates.mode` is the live
      // value the settings panel writes (so notify↔manual stay honest as the user
      // toggles them), but the env kill-switch overrides it to `disabled` without
      // touching the file — `createUpdateManager` resolved the same override and
      // built no updater, so reporting the raw config here would paint "Notify"
      // over an install that makes zero update traffic.
      updates: { mode: runtime.updatesDisabledByEnv ? 'disabled' : config.updates.mode },
      secretStorage: runtime.secretStorage,
    });
  });

  register(IPC_CHANNELS.setConfig, setConfigSchema, async (patch) => {
    await opts.writeConfig(patch);
  });

  register(IPC_CHANNELS.setDataDir, setDataDirSchema, (input): Promise<SetDataDirResult> =>
    opts.setDataDir(input),
  );

  // ─── updates ───────────────────────────────────────────────────────────────

  register(
    IPC_CHANNELS.checkForUpdates,
    noPayloadSchema,
    (): Promise<DesktopUpdateCheckResult> => requireUpdates(opts.updates()).checkForUpdates(),
  );
  register(IPC_CHANNELS.downloadUpdate, noPayloadSchema, () =>
    requireUpdates(opts.updates()).downloadUpdate(),
  );
  register(IPC_CHANNELS.quitAndInstall, noPayloadSchema, () => {
    requireUpdates(opts.updates()).quitAndInstall();
    return Promise.resolve();
  });

  // ─── capabilities ──────────────────────────────────────────────────────────

  register(
    IPC_CHANNELS.capabilitiesList,
    noPayloadSchema,
    (): Promise<BridgeCapabilityDescriptor[]> => Promise.resolve(opts.capabilities.list()),
  );
  register(IPC_CHANNELS.capabilitiesInvoke, capabilityInvokeSchema, (input) =>
    opts.capabilities.invoke(input.capabilityId, input.method, input.payload),
  );

  // ─── native menu ───────────────────────────────────────────────────────────

  register(IPC_CHANNELS.setMenuLabels, menuLabelsSchema, (labels) => {
    opts.setMenuLabels(labels);
    return Promise.resolve();
  });

  // ─── about / diagnostics ───────────────────────────────────────────────────

  register(
    IPC_CHANNELS.getDiagnostics,
    noPayloadSchema,
    (): Promise<DesktopDiagnostics> => opts.getDiagnostics(),
  );
  register(IPC_CHANNELS.readBundledText, bundledTextSchema, (kind): Promise<string | null> =>
    opts.readBundledText(kind),
  );

  // ─── lifecycle ─────────────────────────────────────────────────────────────

  register(IPC_CHANNELS.relaunch, noPayloadSchema, () => {
    opts.relaunch();
    return Promise.resolve();
  });
  register(IPC_CHANNELS.showLogs, noPayloadSchema, () => opts.showLogs());

  // ─── the first screens ─────────────────────────────────────────────────────

  const ownPage = (event: IpcInvokeEventLike, channel: string): boolean => {
    const url = senderUrlOf(event);
    if (ownPagePolicy(url)) return true;
    log(`ipc: refused ${channel} from a page that is not the app's own: ${url ?? '(no frame)'}`);
    return false;
  };
  const start = (): StartService => {
    const service = opts.start?.() ?? null;
    if (service === null) throw new UnavailableError('The first screens are not open.');
    return service;
  };
  register(IPC_CHANNELS.startState, noPayloadSchema, () => Promise.resolve(start().state()), ownPage);
  register(IPC_CHANNELS.startJudgeNewFolder, startNewFolderSchema, (input) => Promise.resolve(start().judgeNewFolder(input)), ownPage);
  register(IPC_CHANNELS.startChooseParent, startChooseParentSchema, (input) => start().chooseParent(input), ownPage);
  register(
    IPC_CHANNELS.startCreateProject,
    startCreateProjectSchema,
    (input) => start().createProject({ parent: input.parent, name: input.name, ...(input.acceptWarning === undefined ? {} : { acceptWarning: input.acceptWarning }) }),
    ownPage,
  );
  register(IPC_CHANNELS.startMakeProgress, noPayloadSchema, () => Promise.resolve(start().makeProgress()), ownPage);
  register(IPC_CHANNELS.startChooseFolder, startChooseFolderSchema, (input) => start().chooseFolder(input), ownPage);
  register(
    IPC_CHANNELS.startOpenProject,
    startOpenProjectSchema,
    (input) =>
      start().openProject({
        path: input.path,
        ...(input.agreed === undefined ? {} : { agreed: input.agreed }),
        ...(input.land === undefined ? {} : { land: input.land }),
        ...(input.seen === undefined ? {} : { seen: input.seen }),
      }),
    ownPage,
  );
  register(IPC_CHANNELS.startGetPackages, startGetPackagesSchema, (input) => start().getPackages({ path: input.path, ...(input.land === undefined ? {} : { land: input.land }) }), ownPage);
  register(IPC_CHANNELS.startResolveKey, startResolveKeySchema, (input) => start().resolveKey({ path: input.path, answer: input.answer, ...(input.title === undefined ? {} : { title: input.title }) }), ownPage);
  register(IPC_CHANNELS.startUpdateProject, z.strictObject({ path: absolutePathSchema }), (input) => start().updateProject(input), ownPage);
  register(IPC_CHANNELS.startUpdateApp, noPayloadSchema, () => Promise.resolve(start().updateApp()), ownPage);
  // An address a person typed: a short string, judged by `main/guest.ts` before anything is asked of it.
  const guestAddressSchema = z.string().min(1).max(300);
  register(IPC_CHANNELS.startConnect, z.strictObject({ address: guestAddressSchema, anyway: z.boolean().optional() }), (input) => start().connect({ address: input.address, ...(input.anyway === undefined ? {} : { anyway: input.anyway }) }), ownPage);
  register(IPC_CHANNELS.startGuests, noPayloadSchema, () => Promise.resolve(start().guests()), ownPage);
  register(IPC_CHANNELS.startForgetGuest, guestAddressSchema, (address) => start().forgetGuest(address), ownPage);
  register(IPC_CHANNELS.startForgetProject, absolutePathSchema, (path) => start().forgetProject(path), ownPage);
  register(IPC_CHANNELS.startLocateProject, startLocateProjectSchema, (input) => start().locateProject(input), ownPage);
  register(IPC_CHANNELS.startChooseExport, startChooseFolderSchema, (input) => start().chooseExport(input), ownPage);
  register(IPC_CHANNELS.startReadExport, z.strictObject({ path: absolutePathSchema }), (input) => start().readExport(input), ownPage);
  register(
    IPC_CHANNELS.startImportExport,
    startImportExportSchema,
    (input) =>
      start().importExport({
        path: input.path,
        parent: input.parent,
        name: input.name,
        owner: input.owner,
        password: input.password,
        ...(input.acceptWarning === undefined ? {} : { acceptWarning: input.acceptWarning }),
      }),
    ownPage,
  );
  // ─── the project this window holds ─────────────────────────────────────────

  // Answered for the project's own page (the ordinary sender rule). None of the three takes a path: a page
  // cannot aim them at a folder other than the one it is served from.
  register(IPC_CHANNELS.projectInfo, noPayloadSchema, () => {
    const info = opts.project?.info() ?? null;
    return Promise.resolve<DesktopProjectInfo | null>(info === null ? null : { name: info.name, displayPath: info.displayPath, mode: info.mode });
  });
  register(IPC_CHANNELS.projectShowInFolder, noPayloadSchema, async () => {
    const info = opts.project?.info() ?? null;
    if (info === null) throw new UnavailableError('This window holds no project.');
    await opts.dialogs.showItemInFolder(info.root);
  });
  register(IPC_CHANNELS.projectClose, noPayloadSchema, () => {
    if (opts.project === undefined || opts.project.info() === null) throw new UnavailableError('This window holds no project.');
    return opts.project.close();
  });

  // Words for a native dialog: bounded like the menu's, and all of them or none.
  register(IPC_CHANNELS.projectStopWords, stopWordsSchema, (words) => {
    opts.project?.setStopWords?.(words);
    return Promise.resolve();
  });

  // Export. The kind is the page's to say; where the file goes is the person's, in the system's own dialog.
  const exporting = (): ProjectExporting => {
    const found = opts.project?.exporting?.() ?? null;
    if (found === null) throw new UnavailableError('This window holds no project.');
    return found;
  };
  register(IPC_CHANNELS.projectExport, z.strictObject({
      kind: z.enum(['everything', 'apps']),
      title: dialogTitleSchema,
      // A page of the project's own server, by its path: never another origin (`//host`, a scheme), never a fragment.
      from: z.string().max(400).regex(/^\/(?!\/)[^\\#\s]*$/).optional(),
    }),
    (input) => exporting().run({ kind: input.kind, title: input.title, ...(input.from === undefined ? {} : { from: input.from }) }),
  );
  register(IPC_CHANNELS.projectExportResult, noPayloadSchema, () => Promise.resolve(opts.project?.exporting?.()?.takeResult() ?? null));
  register(IPC_CHANNELS.projectShowExport, noPayloadSchema, () => exporting().show());

  // Build and Share. For the project's own page (the Designer's control) and for the app's own (the sharing details).
  const sharing = (): ProjectSharing => {
    const found = opts.project?.sharing?.() ?? null;
    if (found === null) throw new UnavailableError('This window holds no project.');
    return found;
  };
  register(IPC_CHANNELS.projectShare, noPayloadSchema, () => sharing().share());
  register(IPC_CHANNELS.projectBuild, noPayloadSchema, () => sharing().build());
  register(IPC_CHANNELS.projectShareInfo, noPayloadSchema, () => Promise.resolve(opts.project?.sharing?.()?.info() ?? null));
  register(IPC_CHANNELS.projectShowShared, noPayloadSchema, () => sharing().showShared());
  register(IPC_CHANNELS.projectOpenDashboard, noPayloadSchema, () => sharing().openDashboard());

  // The versions offer. `download` is the one call in this bridge that reaches out to the internet for a
  // program: it fetches one pinned file from its publisher, and only this project's own page can ask.
  const versions = (): VersionsOffer => {
    const offer = opts.project?.versions?.() ?? null;
    if (offer === null) throw new UnavailableError('This window holds no project.');
    return offer;
  };
  register(IPC_CHANNELS.versionsState, noPayloadSchema, () => Promise.resolve(versions().state()));
  register(IPC_CHANNELS.versionsDownload, noPayloadSchema, () => Promise.resolve(versions().download()));
  register(IPC_CHANNELS.versionsCancel, noPayloadSchema, () => Promise.resolve(versions().cancel()));
  register(IPC_CHANNELS.versionsNotNow, noPayloadSchema, () => versions().notNow());
  register(IPC_CHANNELS.versionsLookAgain, noPayloadSchema, () => versions().lookAgain());
  register(IPC_CHANNELS.versionsAppleTools, noPayloadSchema, () => versions().appleTools());

  register(
    IPC_CHANNELS.startUseClassic,
    noPayloadSchema,
    () => {
      start().useClassic();
      return Promise.resolve();
    },
    ownPage,
  );

  return {
    emitUpdateEvent(event: DesktopUpdateEvent): void {
      opts.broadcast(IPC_CHANNELS.updateEvent, event);
    },
    dispose(): void {
      for (const channel of INVOKE_CHANNELS) ipc.removeHandler(channel);
      ipc.removeAllListeners(IPC_CHANNELS.bootstrap);
    },
  };
}
