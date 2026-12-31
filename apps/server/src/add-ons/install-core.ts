// SPDX-License-Identifier: MIT
/**
 * WHAT THE ADD-ON INSTALLER ASKS OF WHOEVER CAN INSTALL "LIKE AN APP".
 *
 * An add-on that keeps tables of its own is installed the way an app is:
 * planned against a connection, its tables recorded and made, its pages,
 * roles and rules written, and all of it listed and removed again. The app
 * install service already does each of those. This file is the seam between
 * the two: types only, so the add-on installer never imports from `apps/`
 * (the arrow goes apps -> add-ons, and a cycle is refused by `check-deps`).
 * The app install service is the one answer; it is bound late, where the
 * server is put together.
 */
import type { AddOnManifest, InstallPlan, Manifest } from '@adminium/manifest';
import type { InstalledManifest } from '@adminium/meta';

import type { ExistingTable } from './install-ddl.js';
import type { PublicWidening } from './public-wider.js';
import type { RoleTableResult } from '@adminium/manifest';

/** Who an install or update is done by. */
export interface InstallActor {
  /** The user's id, or null when no user stands behind it. */
  id: string | null;
  /** How the audit log names them. */
  label: string;
  /** `system` when no person stands behind it (an app applied from the project folder). A user when absent. */
  kind?: 'user' | 'system' | undefined;
  /** Whether they may open the row-ceiling door a schema edit can need. */
  superAdmin: () => Promise<boolean>;
  /** Whether they hold a permission; a server with no permission layer answers yes. */
  can: (permission: string) => Promise<boolean>;
}

/** What the helpers take from the server they run in. */
export interface InstallHost {
  log: { info(obj: object, msg: string): void; warn(obj: object, msg: string): void };
  /** Tell open dashboards; absent where there is no realtime hub. */
  publish?: ((channel: 'config-changed', event: string, payload: Record<string, unknown>) => void) | undefined;
  /** Placement and status are what the surface gate reads; absent where nothing caches them. */
  invalidateSurfaceSettings?: (() => void) | undefined;
}

/** A checked set of tables, as `checkedPlan` answers it. The schema target is not part of the port. */
export interface CheckedTables {
  plan: InstallPlan;
  existing: readonly ExistingTable[];
  shapeRecords: ReadonlyMap<string, { builtOn: string; shapeColumns: string[] }>;
}

/** What a check answers that the installer reads; the rest of the reply is the route's to shape. */
export interface CoreCheck {
  checksum: string;
  installable: boolean;
  problems: readonly unknown[];
  create: readonly unknown[];
  reuse: readonly unknown[];
}

/** Whether an uninstall also deletes the tables it may, and who asks. */
export interface CoreDropOptions {
  dropTables: boolean;
  superAdmin: boolean;
  /** Whether the person may change the server's settings: what a deployment-wide part wrote is put back only by them. */
  settingsManage?: boolean | undefined;
}

/** What an uninstall would remove and keep. Opaque here: made by `listOf`, handed back to `checkDrop` and `remove`. */
export interface CoreUninstallList {
  key: string;
  connectionId: string | null;
  tables: readonly { droppable: boolean; record: { tableName: string; schemaName: string | null } }[];
}

/** What settling an app after one of its add-ons moved did to the app's public key. */
export interface HostSettled {
  /** What the app's roles hold of the add-on's tables after it: each entry, with what was left out and why; null when nothing was settled. */
  roleTables: RoleTableResult[] | null;
  publicAccess: { granted: string[]; withdrawn: string[]; skipped: { ref: string; reason: string }[] };
}

export interface InstallCore<List extends CoreUninstallList = CoreUninstallList> {
  /**
   * Settle one app after an add-on it names moved: what the add-on no longer
   * gives leaves the app's keys; what it adds goes on only with `publicAccess`
   * and a caller who may manage API keys. `addOn` says what the moving add-on
   * is to be read as while its own row is not `installed`: the manifest it is
   * moving to, or null when it is going.
   */
  settleHost(input: {
    addOnKey: string;
    appKey: string;
    connectionId: string;
    publicAccess: boolean;
    actor: InstallActor;
    host?: InstallHost | undefined;
    addOn?: { manifest: AddOnManifest; names: Readonly<Record<string, string>> } | null | undefined;
  }): Promise<HostSettled>;
  /**
   * After an add-on was connected to an app: a part of the app that was left
   * out of its install because its tables are built on this add-on is put in
   * (the app is applied again from its own package, at its own version).
   * Answers the parts put in; none when nothing waited, the app is being
   * installed or updated right now, or its package is no longer held.
   */
  /** Its waiting parts put in: on the add-on's database when named, else on every copy of the app. */
  putInParts(input: { appKey: string; actor: InstallActor; host?: InstallHost | undefined; connectionId?: string | null | undefined }): Promise<string[]>;
  /** After an add-on's update: its link key narrowed (or gone), and the endpoints its version dropped removed. */
  settleAddOnPublic(input: { manifest: Manifest; connectionId: string; names: Readonly<Record<string, string>>; actor: InstallActor }): Promise<{ removed: string[]; kept: string[] }>;
  /** What an add-on would open publicly, for the check; undefined when it asks for nothing. */
  addOnPublicAccessOf(input: { manifest: Manifest; connectionId: string; names: Readonly<Record<string, string>>; apps: readonly string[]; actor: InstallActor }): Promise<
    | { endpoints: unknown[]; byApp: Record<string, { adds: string[]; held: string[] }>; linkKey?: string; canGrant: boolean }
    | undefined
  >;
  /** `updating`: the install an update moves, which is no other copy of the key. */
  planFor(manifest: Manifest, connectionId: string, updating?: string): Promise<{ plan: InstallPlan; dto: CoreCheck; existing: ExistingTable[] }>;
  checkedPlan(key: string, manifest: Manifest, connectionId: string, verb: 'installed' | 'updated', expectedChecksum?: string, updating?: string): Promise<CheckedTables>;
  /**
   * What an update leaves empty on the rows already there: the columns this
   * version works out that the one before did not. `due` writes them down
   * before the version moves; `fill` works them out afterwards, a page of rows
   * at a time, and answers once done or after a few seconds, whichever comes
   * first (the rest goes on by itself). `fill` never throws. An install over
   * tables an earlier one left has no `before` (null), and names the columns
   * it `added` to them, as `table.column`.
   */
  workedOut: {
    due(input: { installId: string; key: string; before: unknown; after: Manifest; added?: readonly string[] | undefined }): Promise<void>;
    fill(installId: string): Promise<void>;
    /** Every installed add-on's, once at the server's start: what an earlier update left. */
    atStart(): Promise<void>;
    /** The server is closing: no further page is begun. */
    stop(): void;
  };
  /** Records the planned tables before any is made; answers the record id of each table still to make, by ref. */
  recordTables(input: { key: string; manifest: Manifest; rowId: string; connectionId: string; checked: CheckedTables; prefix: string | null }): Promise<ReadonlyMap<string, string>>;
  applyTables(
    checked: CheckedTables,
    manifest: Manifest,
    connectionId: string,
    opts: { superAdmin: boolean; createdBy: string | null },
    hooks?: { afterRenames?: () => Promise<void>; onCreated?: (ref: string) => Promise<void> },
  ): Promise<{ created: string[]; reused: string[] }>;
  createTables(
    key: string,
    manifest: Manifest,
    connectionId: string,
    verb: 'installed' | 'updated',
    opts: { superAdmin: boolean; createdBy: string | null },
    expectedChecksum?: string,
  ): Promise<{ created: string[]; reused: string[]; names: Record<string, string> }>;
  /** Rules, pages, roles, emails and public entries of a manifest; what each wrote is the reply's to shape. */
  writePages(
    actor: InstallActor,
    host: InstallHost,
    manifest: Manifest,
    rowId: string,
    connectionId: string | null,
    userId: string | null,
    strict?: boolean,
    names?: Readonly<Record<string, string>>,
    publicAccess?: boolean,
    grant?: true | { refusal: string },
    ownFolder?: boolean,
    refuse?: boolean,
    pageChoices?: undefined,
    /** The endpoints the operator allowed this update to widen for the keys already using them. */
    wider?: ReadonlyMap<string, readonly string[]>,
  ): Promise<Readonly<Record<string, unknown>> | undefined>;
  /** What an update would widen for the keys already using its endpoints: asked before anything moves. */
  publicWiderOf(input: { manifest: Manifest; connectionId: string; names: Readonly<Record<string, string>> }): Promise<PublicWidening[]>;
  publicAccessOf(manifest: Manifest, connectionId: string, names: Readonly<Record<string, string>>, actor: InstallActor, installed?: boolean): Promise<unknown>;
  /**
   * The rows a manifest's tables start with, and its one settings row: written
   * once, into tables that are empty, after its rules. `readFile` reads a
   * file of the package the rows may be kept in.
   */
  writeSeeds(input: { actor: InstallActor; manifest: Manifest; connectionId: string; names: Readonly<Record<string, string>>; readFile: (path: string) => Promise<Buffer>; only?: ReadonlySet<string> | undefined }): Promise<{
    written: Record<string, number>;
    kept: string[];
    settings: 'made' | 'kept' | null;
  }>;
  /**
   * The owner's document profiles, made or brought up to date with the
   * add-ons loaded as they are NOW. An add-on's install calls it once its own
   * code is loaded: what it prints for its own rows can be made only then.
   */
  makeDocuments(manifest: Manifest, connectionId: string, userId: string | null): Promise<unknown>;
  /**
   * The rules of an add-on that does not install like an app: the key
   * Adminium makes for each of its tables (an `id` or a `uuid`), filled on
   * every create that sends none, and nothing else. Asked at its install and
   * at every update, so one installed before such keys were filled gets them
   * on its next update. Answers how many were written.
   */
  writeRules(manifest: Manifest, connectionId: string, createdBy: string | null): Promise<number>;
  /** Its uninstall: the rules it wrote that are still as it wrote them are taken back. Answers how many. */
  removeRules(key: string, connectionId: string): Promise<number>;
  removals: {
    listOf(row: InstalledManifest): Promise<List>;
    checkDrop(list: List, opts: CoreDropOptions): Promise<void>;
    remove(list: List, opts: CoreDropOptions & { createdBy: string | null }): Promise<{ rulesRemoved: number; emailsRemoved: number; dropped: string[] }>;
  };
}
