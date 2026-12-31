// SPDX-License-Identifier: MIT
/**
 * Installing and updating an app, without a request.
 *
 * Everything here used to be closures inside the `/api/v1/apps` route plugin,
 * reachable only through a `FastifyRequest`. Nothing but an HTTP call could
 * install an app. The logic is the same text, moved: the request is replaced
 * by the two things the helpers took from it —
 *
 *   - an ACTOR: who is doing this, whether they are Super Admin, and what
 *     they may allow (public access is only a key manager's to give);
 *   - a HOST: the log, the realtime publish and the surface-settings cache of
 *     the server the install runs in.
 *
 * The routes build both from the request and stay the only place that knows
 * about schemas, guards and audit config. A second caller — a project folder
 * that carries an app — builds its own actor and host and calls the same code.
 */

import { createHash } from 'node:crypto';

import type { PublicApiMissing } from '../public-api/serving.js';
import { storedPageKey as pageKey, storedPhoneKey as phoneKey, storedVisitorKey as visitorKey } from '../public-api/keys.js';
import {
  compareSemver,
  isAddOnManifest,
  hasPhoneSide,
  isManifestOnly,
  PHONE_KIND,
  LOCAL_PUBLISHER_ID,
  planInstall,
  namedAddOns,
  validateManifest,
  validateStoredManifest,
  withoutDefaultSchema,
  type InstallPlan,
  type AddOnManifest,
  type Manifest,
  installsLikeAnApp,
  ledgerIndexes,
  totalLinksWithoutIndex,
  prefixFor,
  realTableName,
  satisfiesSemverRange,
  splitTableName,
  uniqueWithOf,
  type InstallTablePlan,
  type PlanProblem,
  type ShareChoice,
  shapeTables,
  tableShapeOf,
  type TableChoice,
} from '@adminium/manifest';
import { checkManifestPages, sha256Hex, type DatabaseModel } from '@adminium/engine';
import {
  addOnSettingsRepo,
  appSavesRepo,
  appTablesRepo,
  appUpdatesRepo,
  overridesRepo,
  CUSTOMER_KEY_PURPOSE,
  auditRepo,
  connectionsRepo,
  connectionTenantConfig,
  documentProfilesRepo,
  publicApiStateRepo,
  publicEndpointsRepo,
  publicKeysRepo,
  manifestsRepo,
  pagesRepo,
  permissionsRepo,
  readAppModules,
  realTableOf,
  rolesRepo,
  settingsRepo,
  userPrefsRepo,
  type InstalledManifest,
  type MetaDb,
} from '@adminium/meta';
import type { z } from 'zod';

import { lenientMinimum, type CatalogClient } from '../add-ons/catalog.js';
import { addOnManifestFromStore, mapsUnanswered, peopleNotReached, switchOnRefusal, type AddOnInstallerDeps } from '../add-ons/install.js';
import { addOnsHereFor, asInstalledHere, modulesFor, unknownPicks } from './app-modules.js';
import { forgetClosedDoors } from '../rbac/app-parts.js';
import { builtOnTables, shapeProblems, shapeRecordsFor, shapesForPlan } from './app-shapes.js';
import {
  addOnTablesByName,
  appHost,
  attachedRangeRefusal,
  decideAddOnSteps,
  namesAddOns,
  pruneNamedAddOns,
  resolveAppAddOns,
  runAddOnSteps,
  splitAddOnSteps,
  stepsAlreadyTaken,
  tablesComingFromAddOns,
  type AddOnChoice,
  type AddOnStep,
  type AddOnsDone,
  type AppAddOnRow,
} from './add-ons.js';
import {
  meetsMinimum,
  type AppCatalogClient,
} from './catalog.js';
import { createAppFiles, type AppFiles } from './app-files.js';
import type { InstallActor, InstallCore, InstallHost } from '../add-ons/install-core.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import { addedDerivedColumns, fillDerivedColumns, type DerivedFillResult } from './derived-fill.js';
import { retryLockRace } from '../crud/db-errors.js';
import { addedCarries, carryPeople } from './people-carry.js';
import { addedRetirements, retireColumns } from './retired-columns.js';
import { importLegalTexts, importingInstall, type LegalImportDeps } from '../legal/import.js';
import type { ConsentService } from '../consent/index.js';
import { writeManifestSeeds } from './manifest-seeds.js';
import { ownsBlocks } from './owns-blocks.js';
import { createRemovals } from './removal.js';
import { forkOf, heldPublisherOf, type ForkBuilds } from './forks.js';
import { surfacesOfInstalled, type InstalledApps } from './installed.js';
import {
  materialiseManifestPages,
  planPageSlugs,
  type MaterialiseResult,
  type PageChoice,
  type PageClash,
} from './manifest-pages.js';
import { envelopePlanProblems } from './manifest-envelopes.js';
import { leftEmpty, totalsOnEmpty } from './never-empty.js';
import { addedDefault, missingColumnsEdit, offered, type OfferedColumn } from './missing-columns.js';
import type { AppSchemaTarget } from './schema-target.js';
import { AddOnInstallError, keptByDatabase, type ExistingTable } from '../add-ons/install-ddl.js';
import type { EditBody } from '../schema-ddl/programmatic.js';
import type { AppStore } from './store.js';
import { NO_PACKAGE_REVIEWS, type PackageReviews } from '../add-ons/package-review.js';
import { AddOnStoreError } from '../add-ons/store.js';
import { refusalReason } from '../add-ons/upload-refusal.js';
import { SURFACE_SIDES, type SurfaceSide } from '../cli/surfaces-root.js';
import { AppError, ConflictError, ForbiddenError, NotFoundError, ValidationFailedError } from '../errors.js';
import { PERMISSIONS, type ShippingAction } from '../rbac/permissions.js';
import {
  type SampleDataDeps,
} from './sample-data.js';
import { ownWrite, type OwnWriter } from './sample-ledger.js';
import { createWorkedOutLater } from './worked-out-later.js';
import { tableOfReal } from '../installs/table-id.js';
import { removeManifestRules, rulesKeptBack, writeManifestRules, type RulesResult } from './manifest-rules.js';
import { pagePlanProblems } from './manifest-page-config.js';
import {
  addOnGrantsOf,
  leaveReportGrantsOf,
  legalGrantsOf,
  peopleGrantsOf,
  privacyGrantsOf,
  refundGrantsOf,
  shippingGrantsOf,
  deskGrantsOf,
  grantsAdded,
  addOnPageGrantIssues,
  plannedAfterInstallOfRoles,
  roleIssues,
  roleSlugFor,
  roleSlugProblems,
  writeManifestRoles,
  type RolesResult,
} from './manifest-roles.js';
import {
  grantEachEntry,
  installPublicAccess,
  keysOpenedWithoutStaff,
  linkKeyOf,
  planPublicEndpoints,
  plannedPublicEndpointsFor,
  confirmsTicks,
  keepsMoney,
  publicAccessWarnings,
  publicWideningsOf,
  signsInByLink,
  closesWithoutYes,
  nameBefore,
  replacedEntries,
  takeBackPublicAccess,
  type PublicAccessCommit,
  type ClosedWhy,
  type PlannedPublicEndpoint,
} from './manifest-public.js';
import { personalStatusPages, statusWidenings } from '../status/personal.js';
import { refusePublicWider, type PublicWidening } from '../add-ons/public-wider.js';
import { refuseTablesClosed, tablesClosedBy, type TableClosed } from '../add-ons/tables-closed.js';
import { installOutbox, libraryFiles, mailCarries, plannedAfterInstallOfSenders, templateProblems, type OutboxResult } from './manifest-outbox.js';
import { installAutomations, plannedAfterInstallOfRules, sampleTablesOf } from './manifest-automations.js';
import { recordAfterInstall, type AfterInstallItem } from './after-install.js';
import { requiredAppsHere, requiredTablesGone } from './required-apps.js';
import { recordByAddedOf } from '../payments/record-right.js';
import { deliveryItems, installSavedParts, plannedAfterInstallOfParts, savedPartsRefusal } from './saved-parts.js';
import { INSTANCE_EVENTS, applyInstance, carriesInstance, instanceFileProblems, instanceRefusal, instanceValuesNow, reviewInstance, undoInstance, type InstanceResult } from './manifest-instance.js';
import { announceRulesChanged } from '../documents/trigger-sync.js';
import { addOnsNamedBy, liveAddOnsFor } from './live-add-ons.js';
import { addOnGrantsWider, roleTablesAsked, roleTablesChecked, settleRoleTables, widerWords, type AddOnGrantWider, type RoleTableCheck, type RoleTableResult } from './manifest-role-tables.js';
import { installAppDocuments } from '../documents/app-documents.js';
import type { AppProfilesResult } from '../documents/app-profiles.js';
import type { AddOnRuntimeState } from '../add-ons/runtime.js';
import type { MailDoorReachFacts } from '../email/door-reach.js';
import { EndpointInUse, type EndpointService } from '../public-api/endpoint-service.js';
import { parseDefinition, printDefinition, type PublicMethod } from '../public-api/endpoint.js';
import type { SnapshotView } from '../crud/identifiers.js';
import { refusePlannedOnly, refuseUnbuiltManifest } from '../crud/unbuilt-rules.js';
import { refuseMissingPointPlaces } from '../points/places.js';
import { packageReader } from '../translations/packages.js';
import { tableIdIn, tableIdOrNull } from '../installs/table-id.js';
import type { DsnCrypto } from '@adminium/meta';
import type { FileStore } from '../files/store.js';
import { APP_VERSION } from '../version.js';
import type { DeskAction } from '../rbac/permissions.js';
import { SERVER_SCOPE } from '@adminium/meta';
import { addressOf, grantKeyOf, installOnConnection, resolveInstall, slugForInstall, MAX_INSTALLS_PER_KEY, type InstallAddress } from '../installs/resolve.js';
import {
  installAppBody,
  installedAppReply,
  updateAppBody,
  updateAppReply,
  type AppInstallPlanDto,
} from '../routes/apps/schema.js';

/** What each desk right lets a role do, as an update that adds one says it. */
const DESK_RIGHT_SAID: Record<DeskAction, string> = {
  assign: 'hand tickets to other people at the desk',
  merge: 'merge tickets and undo a merge',
  release: 'let held mail through to the desk',
  macros: "edit the desk's macros",
  reports: "read the desk's reports",
  settings: "change the desk's settings",
  intake: 'open requests at the desk from another service, with a key',
};

/** A manifest row's `source` for an app a project folder carries; every package is `file`. */
export const FOLDER_SOURCE = 'folder';

/** The manifest a bundle must carry at its root, after `package/` is stripped. */
export const MANIFEST_FILE = 'manifest.json';

export interface AppRoutesDeps {
  meta: MetaDb;
  store: AppStore;
  /** The operator's check of uploaded packages (`add-ons/package-review.ts`); absent, nothing is held. */
  packageReviews?: PackageReviews | undefined;
  /**
   * Where each app's files are read from: the store, or the project folder
   * for an app the project carries. Absent, every app is the store's.
   */
  files?: AppFiles | undefined;
  /** The live installed set; refreshed after every install and uninstall. */
  installed: InstalledApps;
  /** The owners' own customer builds (`apps/forks.ts`): an uninstall removes the install's. */
  forkBuilds?: ForkBuilds | undefined;
  /** Told when an install answers whether maps are shown, so the answer counts at once. */
  mapsAnswered?: (() => void) | undefined;
  /** Encrypt/decrypt closures over `ADMINIUM_SECRET`; routes never see the key. */
  credentialCrypto: { encrypt(v: string): string; decrypt(v: string): string };
  /**
   * App keys already served from `ADMINIUM_SURFACES_DIR`.
   *
   * A function rather than a list because the composition owns the discovery
   * and this module must not import the CLI to ask. Installing over one of
   * these is refused: those surfaces own registered routes that an installed
   * app's hook deliberately yields to, so the install would appear to succeed
   * and then serve nothing.
   */
  directoryKeys: () => readonly string[];
  /**
   * Where an app's tables are planned and created.
   *
   * Optional so a composition with no connection layer still serves everything
   * else: an app that declares no tables installs there completely, and one
   * that does is refused with a reason rather than half-applied.
   */
  schemaTarget?: AppSchemaTarget | undefined;
  /** Where what goes on after an add-on's update is said (`worked-out-later.ts`). */
  log?: { info(obj: object, msg: string): void; warn(obj: object, msg: string): void } | undefined;
  /** Asks, once an app's tables stand, for an index on each link its totals go over (`retention/total-links.ts`): made afterwards, nobody waits for it. */
  indexTotalLinks?: ((connectionId: string) => Promise<unknown>) | undefined;
  /** Tables an uninstall is about to delete: their shipping labels, and the notes of who else is on a row, let go of them. */
  retireShippingTables?: ((connectionId: string, tableNames: readonly string[]) => Promise<unknown>) | undefined;
  /** Tables about to be dropped, by their stored names: what their rows hold is given back (`ledgers/give-back.ts`). */
  giveBackHeld?: ((connectionId: string, tableRefs: readonly string[]) => Promise<unknown>) | undefined;
  /** Dropped tables, by their stored names: the receipts of their rows are set aside (`ledgers/old-receipts.ts`). */
  setReceiptsAside?: ((connectionId: string, tableRefs: readonly string[]) => Promise<boolean>) | undefined;
  /**
   * The consent log and the do-not-email list, for what an update carries
   * over once (`people-carry.ts`). Absent, an update with a carry says so in
   * the log and carries nothing.
   */
  consent?: ConsentService | undefined;
  /**
   * An app's sample data. Absent in a composition with no connection layer or
   * no Files library; the routes then say the app offers none.
   */
  sampleData?: SampleDataDeps | undefined;
  /**
   * Making an app's public access: the endpoint service the public-admin
   * routes share, the schema views the public API reads, the key sealer and
   * the configured origins. Absent in a composition without the public API.
   */
  publicAccess?:
    | {
        service: EndpointService;
        viewFor: (connectionId: string) => Promise<SnapshotView | null>;
        crypto: DsnCrypto;
        origins: readonly string[];
        /** The facts the mail door's rule reads: the install check says when a tick's confirmation could not open (`NO_EMAIL_CONFIRM`). */
        reach?: MailDoorReachFacts | undefined;
        onChange?: () => void;
        /** A key revoked here stops at once, not when the resolver's cache (≤ 30 s) expires. */
        invalidateKey?: (keyId: string) => void;
      }
    | undefined;
  /** What this server's environment lacks for its own pages to call the public API. Absent: nothing. */
  publicApiMissing?: readonly PublicApiMissing[] | undefined;
  /**
   * The project folder's apps: who says one may have the public access it
   * declares, and the queue its own applies run in. Absent on a server that
   * runs no project.
   */
  folderAccess?:
    | {
        /**
         * `person`: an operator project, which has no config file: someone
         * who may manage API keys allows it on the app's settings page.
         * `config`: `adminium.config.ts` decides (`apps.<key>.publicAccess`).
         * `dev`: `adminium dev` gives it as the folder declares it.
         */
        decides: 'person' | 'config' | 'dev';
        /**
         * Under `config`: whether the config allows this app's public access.
         * Its yes is for the first install; what a later version adds, a person
         * may then allow on the app's page as well.
         */
        allowedByConfig?: ((key: string) => boolean) | undefined;
        /** Run a change to a folder app in turn with the folder's own applies. */
        inTurn<T>(work: () => Promise<T>): Promise<T>;
      }
    | undefined;
  /**
   * The online app catalog (b G8-D3). The SAME client the acquisition jobs
   * use, so the routes' gate and the jobs' cannot disagree about whether the
   * catalog is on. Absent = off: nothing is offered, refreshed or downloaded,
   * and browsing lists the store alone.
   */
  catalog?: AppCatalogClient | undefined;
  /** The Files library: where the files an app's emails carry are kept. Absent, an app whose emails carry files is refused. */
  library?: FileStore | undefined;
  /** Tests only; production compares minimums with the running version. */
  serverVersion?: string | undefined;
  /** The add-ons loaded now: an app's documents are made only while their add-on is. */
  addOnRuntime?: (() => AddOnRuntimeState | null) | undefined;
  /**
   * The add-on installer, for the add-ons an app needs: the add-on store, its
   * schema target and the runtime rebuild — the same ones the add-on routes
   * hold, because installing an add-on with an app IS installing an add-on.
   * Absent, an app that requires an add-on is refused (nothing can install
   * one here) and an app that names none installs exactly as before.
   */
  addOns?:
    | {
        installer: AddOnInstallerDeps;
        catalog?: CatalogClient | undefined;
        /** Where the bundled add-on tarballs are; defaults to the boot seed's own rule. */
        bundledDir?: string | undefined;
        /**
         * Settles once the boot has put the add-ons this server carries in its
         * store. What an app names is read only after it: a check made while
         * the seed is still copying them would show a bundled add-on as
         * missing, and the install it precedes would then be refused for a
         * change no one made. Absent, nothing is waited for.
         */
        seeded?: Promise<unknown> | undefined;
      }
    | undefined;
}

/**
 * The schema edit that adapts the tables an install reuses: each `add-column`
 * as the installer's own column shape (nullable), each widening, identity and
 * enum-value change as one `alterColumns` entry per column.
 *
 * An added column keeps what the manifest says of it that a table made fresh
 * would have: its one-of-a-kind rule (`unique`, a constraint under the
 * installer's own name) and its fixed default. Left out, an updated install
 * took the same hours onto two invoice lines, and a new switch read empty
 * where a new install reads it off.
 */
export function editBodyFor(
  tables: readonly InstallTablePlan[],
  manifest: Manifest,
  model: DatabaseModel,
  idOf: (model: DatabaseModel, name: string) => string,
  /** The plan's real names (`customers` → `pos_customers`), for a link's target. */
  names: Readonly<Record<string, string>> = {},
): EditBody {
  const addColumns: NonNullable<EditBody['addColumns']> = [];
  const alterColumns: NonNullable<EditBody['alterColumns']> = [];
  const addUniques: NonNullable<EditBody['addUniques']> = [];
  const addIndexes: NonNullable<EditBody['addIndexes']> = [];
  const addForeignKeys: NonNullable<EditBody['addForeignKeys']> = [];
  const dropUniques: NonNullable<EditBody['dropUniques']> = [];
  for (const table of tables) {
    const spec = manifest.requiredSchema?.tables.find((t) => t.ref === table.ref);
    const id = idOf(model, table.table);
    const perColumn = new Map<string, NonNullable<EditBody['alterColumns']>[number]>();
    for (const edit of table.edits) {
      if (edit.kind === 'add-column') {
        const column = spec?.columns.find((c) => c.ref === edit.column);
        // Unique alone, or with its parent row (a number counted per parent), as a table made with it is.
        const partners = column === undefined ? null : uniqueWithOf(column);
        const unique = partners === null ? {} : partners.length === 0 ? { unique: true } : { unique: true, uniqueWith: partners };
        if (column?.type === 'fk' && column.references !== undefined) {
          const link = linkColumnFor(column.references, model, idOf, names);
          // A link no foreign key keeps is a plain column shaped like the key; Adminium links it (`relation.add`).
          if (link !== null) addColumns.push({ table: id, column: { name: edit.column, ...link.column } as never, ...(keptByDatabase(column) ? { foreignKey: link.foreignKey } : {}), ...unique });
          continue;
        }
        const shape = column === undefined ? null : offered(column);
        if (shape !== null) {
          // A unique column starts every row empty: one default for them all would clash.
          const fill = column === undefined || partners !== null ? null : addedDefault(column);
          addColumns.push({ table: id, column: { name: edit.column, ...shape, default: fill } as never, ...unique });
        }
        continue;
      }
      // A column that is there, declared a link: the foreign key a table made with it carries, to the target's own key.
      if (edit.kind === 'add-link') {
        const link = linkColumnFor(edit.to, model, idOf, names);
        if (link !== null) addForeignKeys.push({ table: id, column: edit.column, toTable: link.foreignKey.toTable, toColumns: link.foreignKey.toColumns });
        continue;
      }
      // A plain index: one a limit or a total counts by, or a set the table declares or a ledger reads by.
      if (edit.kind === 'add-index') {
        addIndexes.push({ table: id, columns: [...(edit.with ?? []), edit.column], name: edit.name });
        continue;
      }
      // A set the installed version declared and this one does not: by the name the database keeps it under.
      if (edit.kind === 'drop-unique') {
        const columns = [...edit.with, edit.column];
        const name = liveUniqueName(model, id, columns);
        if (name !== null) dropUniques.push({ table: id, columns, name });
        continue;
      }
      // A set the app declares, by its own name: never merged with a rule on its last column alone.
      if (edit.kind === 'add-unique' && edit.name !== undefined) {
        addUniques.push({ table: id, columns: [...(edit.with ?? []), edit.column], name: edit.name });
        continue;
      }
      const entry = perColumn.get(edit.column) ?? { table: id, column: edit.column };
      if (edit.kind === 'add-unique') {
        entry.unique = true;
        if (edit.with !== undefined && edit.with.length > 0) entry.uniqueWith = [...edit.with];
      } else if (edit.kind === 'widen') {
        const width = /^varchar\((\d+)\)$/.exec(edit.to);
        entry.widen =
          width === null
            ? { logicalType: edit.to as never }
            : { logicalType: 'varchar', maxLength: Number(width[1]) };
      } else if (edit.kind === 'set-identity') {
        entry.identity = true;
      } else if (edit.kind === 'drop-not-null') {
        entry.nullable = true;
      } else {
        entry.enumValues = [...edit.values];
      }
      perColumn.set(edit.column, entry);
    }
    alterColumns.push(...perColumn.values());
  }
  return {
    addColumns,
    alterColumns,
    ...(addUniques.length === 0 ? {} : { addUniques }),
    ...(addIndexes.length === 0 ? {} : { addIndexes }),
    ...(addForeignKeys.length === 0 ? {} : { addForeignKeys }),
    ...(dropUniques.length === 0 ? {} : { dropUniques }),
  };
}

/**
 * The name a table keeps a set of columns unique under: its unique
 * constraint's, else a unique index's (never the key's). Null when the
 * table keeps no such rule — nothing is then dropped.
 */
function liveUniqueName(model: DatabaseModel, tableId: string, columns: readonly string[]): string | null {
  const table = model.tables.find((t) => t.id === tableId);
  if (table === undefined) return null;
  const wanted = [...columns].sort().join('\u0000');
  const same = (set: readonly string[]) => [...set].sort().join('\u0000') === wanted;
  const constraint = table.uniques.find((unique) => unique.name !== null && same(unique.columns));
  if (constraint?.name != null) return constraint.name;
  return table.indexes.find((index) => index.unique && !index.primary && !index.partial && index.expression === null && same(index.columns))?.name ?? null;
}

/**
 * An edit that changes a column the reused table already has — made before
 * the app's new tables link to it (`applyTables`). Anything else (a column
 * added, a unique set, an index) comes after, as it may name an added column.
 */
function changesExistingColumn(kind: InstallTablePlan['edits'][number]['kind']): boolean {
  return kind === 'widen' || kind === 'set-identity' || kind === 'enum-values' || kind === 'drop-not-null';
}

/**
 * A link column an update adds, and the foreign key beside it: the target is
 * the app's own table under its real name (made a moment earlier, when the
 * update adds it too) or one the host already had, and the column is shaped
 * like that table's key — the planner then gives it the key's native type.
 */
function linkColumnFor(
  references: string,
  model: DatabaseModel,
  idOf: (model: DatabaseModel, name: string) => string,
  names: Readonly<Record<string, string>>,
): { column: Omit<OfferedColumn, 'name'>; foreignKey: { toTable: string; toColumns: string[]; onDelete: null } } | null {
  const toId = idOf(model, names[references] ?? references);
  const target = model.tables.find((t) => t.id === toId);
  const key = target?.primaryKey ?? [];
  if (target === undefined || key.length !== 1) return null;
  const keyColumn = target.columns.find((c) => c.name === key[0]);
  const logicalType = keyColumn?.logicalType === 'bigint' || keyColumn?.logicalType === 'uuid' ? keyColumn.logicalType : 'integer';
  return {
    column: { logicalType, nullable: true, default: null, maxLength: null, numericPrecision: null, numericScale: null, comment: null },
    foreignKey: { toTable: toId, toColumns: [key[0]!], onDelete: null },
  };
}

/** The operator's answers on the check step (`installAnswers` in the schema). */
export interface InstallAnswers {
  choices?: Readonly<Record<string, TableChoice>> | undefined;
  altPrefix?: string | undefined;
  /** Per shape (`menu@1`): use another installed app's tables of it, or keep separate ones. */
  shares?: Readonly<Record<string, ShareChoice>> | undefined;
  /** Per page of the app whose address a page here has (by the app page's slug): replace, rename it, or skip the app's. */
  pages?: Readonly<Record<string, PageChoice>> | undefined;
  /**
   * `use`: every table of the app that is here already is used as it is:
   * a copied database, or the one a saved dashboard came from. Never
   * a rename; a table that cannot be used without a change stops the install.
   */
  existing?: 'use' | undefined;
  /** Planned a second time after some of the add-on steps: what stays behind was asked before the first of them. */
  stepsTaken?: true | undefined;
}

/**
 * WHAT THE REVIEW SHOWS OF A SELF-MADE FILE beside its tables: where
 * and when it was made, what the owner fills in once it is installed (a
 * rule's outside address arrives empty and switched off, a schedule goes to
 * nobody yet, a payment service has no keys), and the parts only such a file
 * carries. Absent for a file that has none of them.
 */
function reviewOf(manifest: Manifest, sampleTables: ReadonlySet<string> | undefined): Pick<AppInstallPlanDto, 'madeAt' | 'afterInstall' | 'savedParts'> {
  const provenance = (manifest as { provenance?: { label?: string; savedAt: string; adminiumVersion: string } }).provenance;
  const afterInstall = [...plannedAfterInstallOfRules(manifest, sampleTables), ...plannedAfterInstallOfParts(manifest), ...plannedAfterInstallOfSenders(manifest), ...plannedAfterInstallOfRoles(manifest)];
  const parts = manifest.kind === 'app' ? manifest : null;
  const savedParts =
    parts === null || (parts.reports === undefined && parts.invoiceLayouts === undefined && parts.scheduledReports === undefined && parts.payments === undefined)
      ? undefined
      : {
          reports: parts.reports?.length ?? 0,
          invoiceLayouts: parts.invoiceLayouts?.length ?? 0,
          scheduledReports: parts.scheduledReports?.length ?? 0,
          payments: parts.payments !== undefined,
        };
  return {
    ...(provenance === undefined ? {} : { madeAt: { label: provenance.label ?? null, savedAt: provenance.savedAt, adminiumVersion: provenance.adminiumVersion } }),
    ...(afterInstall.length === 0 ? {} : { afterInstall }),
    ...(savedParts === undefined ? {} : { savedParts }),
  };
}

/** What "use the existing tables" would have to change on each one, said for a person. */
function editWords(edit: InstallTablePlan['edits'][number]): string {
  switch (edit.kind) {
    case 'add-column':
      return `add the column "${edit.column}"`;
    case 'widen':
      return `widen "${edit.column}" from ${edit.from} to ${edit.to}`;
    case 'set-identity':
      return `number "${edit.column}" itself`;
    case 'drop-not-null':
      return `let "${edit.column}" be empty`;
    case 'enum-values':
      return `add ${edit.values.map((value) => `"${value}"`).join(', ')} to the values of "${edit.column}"`;
    case 'add-unique':
      return `make "${edit.column}" unique`;
    case 'add-index':
      return `index "${edit.column}"`;
    case 'drop-unique':
      return `let "${edit.column}" hold the same value twice for one ${edit.with.map((ref) => `"${ref}"`).join(', ')}`;
    case 'add-link':
      return `link "${edit.column}" to "${edit.to}"`;
    default:
      return 'change it';
  }
}

/**
 * USE THE EXISTING TABLES CHANGES NONE OF THEM: a table that is here and
 * would be renamed out of the way, left undecided (no reuse offered), or used
 * only with a change to it stops the install, by name. The tables are the
 * owner's data, and a file installed onto them adds nothing to them.
 */
export function existingTableProblems(plan: InstallPlan, asked: InstallAnswers['choices']): PlanProblem[] {
  const out: PlanProblem[] = [];
  for (const table of plan.tables ?? []) {
    if (table.class !== 'taken' && !(table.class === 'own-leftover' && table.adopted === true)) continue;
    if (asked?.[table.ref]?.action === 'rename-existing' || table.action === 'rename-existing') {
      out.push({ code: 'EXISTING_TABLE_UNUSABLE', table: table.ref, message: `"${table.table}" is here already: using the existing tables never renames one out of the way.` });
    } else if (table.action !== 'reuse' && table.action !== 'share') {
      out.push({ code: 'EXISTING_TABLE_UNUSABLE', table: table.ref, message: `"${table.table}" is here already and cannot be used as it is${table.reuseRefusal === undefined ? '' : `: ${table.reuseRefusal}`}.` });
    } else if (table.edits.length > 0 || table.blocked.length > 0) {
      const changes = [...table.edits.map(editWords), ...table.blocked.map((blocked) => `add the column "${blocked.column}"`)];
      out.push({ code: 'EXISTING_TABLE_UNUSABLE', table: table.ref, message: `"${table.table}" is here already, and using it would ${changes.join(', ')}. Using the existing tables changes none of them.` });
    }
  }
  return out;
}

/** An update's answers: the check's table choices, shape answers and page answers, as the body carries them. */
function updateAnswers(body: { choices?: Record<string, TableChoice> | undefined; shares?: Record<string, ShareChoice> | undefined; pages?: Record<string, PageChoice> | undefined; existing?: 'use' | undefined } | null | undefined): InstallAnswers {
  return {
    ...(body?.existing === undefined ? {} : { existing: body.existing }),
    ...(body?.choices === undefined ? {} : { choices: body.choices }),
    ...(body?.shares === undefined ? {} : { shares: body.shares }),
    ...(body?.pages === undefined ? {} : { pages: body.pages }),
  };
}

/** A real table as its record keeps it: the name, and the schema apart (null for none). */
function recordedName(real: string): { tableName: string; schemaName: string | null } {
  const { schema, name } = splitTableName(real);
  return { tableName: name, schemaName: schema };
}

/**
 * The tables a plan must read: the manifest's own, and every table its foreign
 * keys point at. Nothing else in the database can change what the plan says.
 */
export function tablesNamedBy(manifest: Manifest): Set<string> {
  const names = new Set<string>();
  for (const table of manifest.requiredSchema?.tables ?? []) {
    names.add(table.ref);
    // A self-made app's table under its own name, in its own schema.
    names.add(realTableName(table, null));
    for (const column of table.columns) if (column.references !== undefined) names.add(column.references);
  }
  return names;
}

/**
 * A plan's identity: what it would create and reuse, what stands in its way,
 * and the live tables it read. Two plans hash alike only when installing now
 * would do exactly what the reviewed one said.
 */
export function planChecksum(plan: InstallPlan, existing: readonly ExistingTable[]): string {
  const tables = [...existing]
    .sort((a, b) => (a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0))
    .map((table) => ({
      t: table.ref,
      c: table.columns.map((c) => [c.ref, c.dbType ?? null, c.nullable ?? null, c.hasDefault ?? null, c.isPrimaryKey ?? null]),
    }));
  return sha256Hex(
    JSON.stringify({
      key: plan.addOnKey,
      version: plan.version,
      create: plan.create.map((t) => [t.ref, t.table ?? t.ref]),
      reuse: plan.reuse.map((t) => [t.ref, t.table ?? t.ref, t.missingColumns]),
      planned: (plan.tables ?? []).map((t) => [t.ref, t.table, t.action, t.renameExistingTo ?? null, t.edits]),
      problems: plan.problems.map((p) => [p.code, p.table, p.column ?? null]),
      tables,
    }),
  );
}

/**
 * The checksum of a plan that names add-ons: the database's part and the
 * add-ons' part side by side, so a refusal can say which of the two moved.
 * The add-ons' part is base64url, to keep the whole within the 128
 * characters a checksum may be.
 */
export function withAddOnsChecksum(databasePart: string, addOns: unknown): string {
  return `${databasePart}.${createHash('sha256').update(JSON.stringify(addOns)).digest('base64url')}`;
}

/**
 * Which part of a reviewed plan moved: only the add-ons' (the database reads
 * as it did), or the database's. A checksum without an add-ons part, or one
 * made by another version, reads as the database's.
 */
export function checksumChange(expected: string, actual: string): 'database' | 'add-ons' {
  const [expectedDatabase, expectedAddOns] = expected.split('.');
  const [actualDatabase, actualAddOns] = actual.split('.');
  return expectedAddOns !== undefined && actualAddOns !== undefined && expectedDatabase === actualDatabase ? 'add-ons' : 'database';
}

/** A table record's shape fields: the part it is built on and the columns the shape owns, or none. */
function shapeRecordOf(
  records: ReadonlyMap<string, { builtOn: string; shapeColumns: string[] }>,
  ref: string,
): { builtOn: string; shapeColumns: string[] } | Record<string, never> {
  return records.get(ref) ?? {};
}

/** A stored status, narrowed; anything unrecognised reads as `error`. */
/** The part of its app a table belongs to, or null. */
function tableModuleOf(manifest: Manifest, ref: string): string | null {
  const table = (manifest.requiredSchema?.tables ?? []).find((candidate) => candidate.ref === ref);
  return table !== undefined && 'module' in table && typeof table.module === 'string' ? table.module : null;
}

/** The install or update reply's account of the deployment-wide part, when it was applied. */
function instanceReply(done: InstanceResult | undefined): { instance?: { written: string[]; restored: string[]; left: { item: string; reason: string }[] } } {
  return done === undefined ? {} : { instance: { written: done.written, restored: done.restored, left: done.left } };
}

/**
 * The install or update reply's notice of the app's documents that wait: a
 * kind the attached add-on does not draw yet, left off until that add-on is
 * updated. Nothing when none waits.
 */
function documentsWaiting(documents: AppProfilesResult | undefined): { documents?: { waiting: { kind: string; table: string; addOn: string; addOnName: string; name: string; reason: string }[] } } {
  if (documents === undefined || documents.waiting.length === 0) return {};
  return { documents: { waiting: documents.waiting.map(({ kind, table, addOn, addOnName, name, reason }) => ({ kind, table, addOn, addOnName: addOnName ?? addOn, name, reason })) } };
}

/** The table refs an installed manifest document declares. */
export function tableRefsOf(document: unknown): string[] {
  const tables = (document as { requiredSchema?: { tables?: { ref?: unknown }[] } } | null)?.requiredSchema?.tables ?? [];
  return tables.map((table) => table.ref).filter((ref): ref is string => typeof ref === 'string');
}

export function statusOf(value: string): 'installing' | 'installed' | 'disabled' | 'error' {
  return value === 'installing' || value === 'installed' || value === 'disabled' ? value : 'error';
}

/**
 * Why this release cannot update an install of `from` in place, or null when
 * it can. A release whose tables changed shape declares the versions it still
 * updates (`compatibility.updatesFrom`); an older install is told to
 * uninstall first rather than being walked into an update that cannot fit.
 */
export function updateRefusal(manifest: Manifest, from: string): ValidationFailedError | null {
  const range = manifest.compatibility.updatesFrom;
  if (range === undefined || satisfiesSemverRange(from, range)) return null;
  return new ValidationFailedError(
    `${manifest.name} ${from} used a different layout, so ${manifest.version} cannot update it in place. ` +
      `Uninstall it first, then install ${manifest.version}.`,
    { reason: 'UPDATE_NOT_SUPPORTED', from, to: manifest.version, updatesFrom: range },
  );
}

export type { InstallActor, InstallHost } from '../add-ons/install-core.js';

export type InstallInput = z.infer<typeof installAppBody> & {
  /** `folder` for an app the project folder carries: no package stands behind its row. A package when absent. */
  source?: typeof FOLDER_SOURCE | undefined;
  /**
   * What an install with nobody to ask may do. Absent, it is a person's
   * install and everything their check step showed is done.
   */
  unattended?: Unattended | undefined;
  /**
   * A legacy instance's slug (an address made before installs were per
   * database): the install takes that address and the instance becomes its
   * own. Set by `adoptInstance` only.
   */
  adoptInstance?: string | undefined;
};

/** What turning a legacy instance into an install of its own did. */
export interface AdoptedInstance {
  app: InstalledAppReply;
  /** The settings of the first copy this one now has as its own. */
  settingsCopied: string[];
  /** The secret settings it does not carry over: given again on the new copy. */
  secretsLeft: string[];
  /** The roles that open the first copy's staff screens, which now open this one's too. */
  rolesGranted: { id: string; name: string }[];
}

/** The limits of an install or an apply that no person reviewed. */
export interface Unattended {
  /** Install or update the add-ons the app requires. False: they must be here already. */
  installAddOns: boolean;
  /** Add columns to, or otherwise adapt, a table the app did not make itself. */
  adaptForeignTables: boolean;
}

export interface ApplyInPlaceInput {
  key: string;
  /** The install to change, when the key has several. */
  installId?: string | undefined;
  /** The version the folder's manifest declares; only for the wording of a refusal. */
  version: string;
  /** Give the app the public access its manifest declares. */
  publicAccess: boolean;
  /** Why not, for the reply and the log, when it is withheld. */
  publicAccessRefusal?: string | undefined;
  /**
   * The folder is being worked on (`adminium dev`, the Designer): a change to
   * what an entry shows or how it is reached takes effect. A server that only
   * runs the folder (`adminium start`) keeps what was allowed, as an update does.
   */
  editing?: boolean | undefined;
  unattended: Unattended;
}

export interface ApplyInPlaceReply {
  key: string;
  from: string;
  to: string;
  /** The manifest that was applied, and the one it replaced as the row recorded it. */
  manifest: Manifest;
  previous: Manifest | null;
  rowId: string;
  connectionId: string | null;
  schema?: { created: string[]; reused: string[] } | undefined;
  /** Columns the manifest lets be empty that their table, which exists, keeps NOT NULL: nothing here relaxes them. */
  stillRequired?: { table: string; column: string }[] | undefined;
  names: Record<string, string>;
  pages?: MaterialiseResult | undefined;
  publicAccess?: { endpoints: string[]; keyId: string | null; skipped: { ref: string; reason: string }[] } | undefined;
  addOns?: AddOnsDone | undefined;
}
export type InstalledAppReply = z.infer<typeof installedAppReply>;
type ReplacedEntry = NonNullable<AppInstallPlanDto['publicAccess']>['endpoints'][number];
/** A folder app's public access as its settings page shows it: what it asks for, what is open, what waits for a person's yes. */
export interface FolderAccess {
  key: string;
  /** A live key of the app's own serves it now. */
  open: boolean;
  /** How many things a yes would add now: 0 when all it asks for is open. */
  waiting: number;
  /** As an update's check lists it: each entry `held` (open now) or not. */
  access: NonNullable<AppInstallPlanDto['publicAccess']>;
  /** Entries open now that the manifest would show or take more through. */
  wider: PublicWidening[];
  /**
   * Entries of an earlier version that this one has no more: `open` ones go on as they were until the yes for the one
   * that takes their place; `closed` ones are closed, each with why (`public-api/entry-marks.ts`).
   */
  replaced: { open: ReplacedEntry[]; closed: (ReplacedEntry & { why: ClosedWhy })[] };
  /** Names the list: sent back with the yes, which is refused when the app changed in between. */
  checksum: string;
  /**
   * Stands for exactly what waits here, in a form a person copies from the start log into `adminium.config.ts`
   * (`apps.<key>.publicAccessCode`). Another list has another code, and so has the same list on another server.
   */
  code: string;
}

export interface UpdateInput {
  key: string;
  body: z.infer<typeof updateAppBody>;
  /** The install to update, when the key has several (the request's selector). */
  installId?: string | undefined;
  connectionId?: string | undefined;
}
export type UpdateAppReply = z.infer<typeof updateAppReply>;

export type AppInstallService = ReturnType<typeof createAppInstallService>;

/** Letters and digits nobody mistakes for one another. */
const CODE_LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';

/** `k7mw-3hd9-qx2p`: twelve characters that stand for `list`. */
function listCode(list: readonly unknown[]): string {
  let left = BigInt(`0x${createHash('sha256').update(JSON.stringify(list)).digest('hex')}`);
  const base = BigInt(CODE_LETTERS.length);
  const out: string[] = [];
  for (let at = 0; at < 12; at += 1) {
    out.push(CODE_LETTERS[Number(left % base)]!);
    left /= base;
  }
  return [out.slice(0, 4), out.slice(4, 8), out.slice(8)].map((part) => part.join('')).join('-');
}

export function createAppInstallService(deps: AppRoutesDeps) {
  const manifests = manifestsRepo(deps.meta, deps.credentialCrypto);
  const serverVersion = deps.serverVersion ?? APP_VERSION;
  const files = deps.files ?? createAppFiles({ store: deps.store });
  /** What a folder app's manifest no longer declares: cleaned, or asked about. */
  const removals = createRemovals({
    meta: deps.meta,
    credentialCrypto: deps.credentialCrypto,
    schemaTarget: deps.schemaTarget,
    retireShippingTables: deps.retireShippingTables,
    setReceiptsAside: deps.setReceiptsAside,
    giveBackHeld: deps.giveBackHeld,
    invalidateKey: (keyId) => deps.publicAccess?.invalidateKey?.(keyId),
    names: () => installedAppNames(),
    dropEndpointGrants: async (connectionId, endpointIds) => deps.publicAccess?.service.dropEndpointGrants({ connectionId, endpointIds }),
  });

  /** The sides a staged tree actually carries, in serve order. */
  function sidesOf(files: Record<string, string>): SurfaceSide[] {
    return SURFACE_SIDES.filter((side) => `${side}/index.html` in files);
  }

  /**
   * An app that is its tables and pages and nothing else: made on this
   * install, declaring no screen of its own. The one package with no side
   * that is not a broken one.
   */
  function servesNothingByDesign(manifest: Manifest | null): boolean {
    return manifest !== null && manifest.publisher.id === LOCAL_PUBLISHER_ID && isManifestOnly(manifest);
  }

  /** The publisher a stored manifest document names, for the installed list. */
  function publisherOf(document: unknown): { id: string; name: string } | null {
    const publisher = (document as { publisher?: { id?: unknown; name?: unknown } } | null)?.publisher;
    return typeof publisher?.id === 'string' && typeof publisher.name === 'string' ? { id: publisher.id, name: publisher.name } : null;
  }

  /** {@link servesNothingByDesign}, asked of a stored document rather than a parsed manifest. */
  function manifestOnlyDocument(document: unknown): boolean {
    const frontends = (document as { frontends?: unknown } | null)?.frontends;
    return (
      publisherIdOf(document) === LOCAL_PUBLISHER_ID &&
      Array.isArray(frontends) &&
      frontends.length > 0 &&
      // (A phone side is no part of a package either.)
      frontends.every((frontend) => ['none', PHONE_KIND].includes(String((frontend as { kind?: unknown } | null)?.kind)))
    );
  }

  /** The publisher id a stored manifest document names, or null. */
  function publisherIdOf(document: unknown): string | null {
    const id = (document as { publisher?: { id?: unknown } } | null)?.publisher?.id;
    return typeof id === 'string' ? id : null;
  }

  /**
   * A package may not take over an installed app from another publisher: a
   * self-made "pos" would otherwise install as the update of the real one,
   * and the reverse.
   */
  function publisherChangeRefusal(manifest: Manifest, installedPublisher: string | null): ValidationFailedError | null {
    // An installed row whose publisher cannot be read is nobody's to take over with a self-made app.
    if (installedPublisher === null && manifest.publisher.id !== LOCAL_PUBLISHER_ID) return null;
    if (installedPublisher === manifest.publisher.id) return null;
    return new ValidationFailedError(
      `"${manifest.key}" is installed from the publisher "${installedPublisher ?? 'unknown'}", and this package says ` +
        `"${manifest.publisher.id}". Uninstall it first, or give this app another key.`,
      { reason: 'PUBLISHER_CHANGED', installed: installedPublisher, offered: manifest.publisher.id },
    );
  }

  /**
   * A DASHBOARD'S FILE IS NOT INSTALLED BACK ONTO ITSELF: saved from this
   * database on this server, its tables and pages are the dashboard's own, and
   * a second copy over them would run every rule twice. Another database —
   * a copy of this one, say — takes it.
   */
  async function savedFromHere(manifest: Manifest, connectionId: string): Promise<PlanProblem[]> {
    const lineage = manifest.publisher.id === LOCAL_PUBLISHER_ID ? lineageOf(manifest) : null;
    if (lineage === null) return [];
    const saves = await appSavesRepo(deps.meta).list({ connectionId });
    if (!saves.some((save) => save.lineage === lineage)) return [];
    return [
      {
        code: 'SAVED_FROM_HERE',
        table: manifest.key,
        message: `"${manifest.name}" was saved from this database. Its tables and pages are here already as the dashboard it came from: install it on another database.`,
      },
    ];
  }

  /** The lineage a self-made app's file was saved under (`provenance.lineage`); null for any other. */
  function lineageOf(document: unknown): string | null {
    const lineage = (document as { provenance?: { lineage?: unknown } } | null)?.provenance?.lineage;
    return typeof lineage === 'string' ? lineage : null;
  }

  /**
   * A FILE OF ANOTHER LINEAGE IS ANOTHER APP under the same key: two
   * dashboards saved with one key, or a file made elsewhere. Refused per
   * server, whichever database it is for: the key names the app across the
   * server, so this one is saved with another key.
   *
   * A copy installed from a file that said no lineage (an app packed before
   * packages said where they were made) is not another app: the first file
   * that says one gives it its lineage.
   */
  function lineageRefusal(manifest: Manifest, installed: readonly { document: unknown; connectionName: string }[]): ValidationFailedError | null {
    if (manifest.publisher.id !== LOCAL_PUBLISHER_ID) return null;
    const mine = lineageOf(manifest);
    const other = installed.find((copy) => {
      const theirs = lineageOf(copy.document);
      return theirs !== mine && !(theirs === null && mine !== null);
    });
    if (other === undefined) return null;
    return new ValidationFailedError(
      `This server already has a different ${manifest.key}, on ${other.connectionName}. Save this one with another key.`,
      { reason: 'LINEAGE_DIFFERS', key: manifest.key, connectionName: other.connectionName },
    );
  }

  /**
   * AN OLDER VERSION IS NEVER INSTALLED OVER A NEWER ONE: an upload, install
   * or update of one is refused, saying which database has which version
   * (one version runs on a server, so each copy is the same one but mid-update).
   */
  function olderVersionRefusal(manifest: Manifest, installed: readonly { version: string; connectionName: string }[]): ValidationFailedError | null {
    const newer = installed.filter((copy) => compareSemver(copy.version, manifest.version) > 0);
    if (newer.length === 0) return null;
    const said = newer.map((copy) => `${copy.connectionName} already has ${copy.version}`).join(', ');
    return new ValidationFailedError(`"${manifest.name}" ${manifest.version} is older than what is installed: ${said}.`, {
      reason: 'VERSION_OLDER',
      offered: manifest.version,
      installed: newer.map((copy) => ({ connectionName: copy.connectionName, version: copy.version })),
    });
  }

  /** Each install of a key with its database's name, for the refusals above and the upload's reply. */
  async function copiesOf(key: string): Promise<{ installId: string; connectionId: string | null; connectionName: string; slug: string; version: string; status: string; document: unknown }[]> {
    const rows = (await manifests.listByKey(key)).filter((m) => m.row.kind === 'app');
    const connections = connectionsRepo(deps.meta, deps.credentialCrypto);
    const out = [];
    for (const row of rows) {
      const connectionId = row.row.scopeKey === SERVER_SCOPE ? null : row.row.scopeKey;
      const connectionName = connectionId === null ? 'this server' : ((await connections.findById(connectionId))?.name ?? connectionId);
      out.push({ installId: row.row.id, connectionId, connectionName, slug: row.row.instanceSlug, version: row.row.version, status: row.row.status, document: row.document });
    }
    return out;
  }

  /**
   * The manifest of a staged package, verified and checked, or a refusal.
   *
   * Shared by plan and install so the two cannot disagree about what is in the
   * package — a preview computed from one reading and an install performed from
   * another is the shape of bug where the dialog shows one thing and the
   * database gets another.
   *
   * The tree is re-verified against its unpack-time pin BEFORE anything here
   * parses a byte of it: the data volume is shared, writable state, so neither
   * call re-trusts bare disk bytes.
   */
  async function verifiedManifest(key: string, version: string): Promise<Manifest> {
    try {
      await files.verify(key, version);
    } catch (error) {
      const reason = error instanceof AddOnStoreError ? error.reason : 'UNKNOWN';
      throw new ValidationFailedError(
        `The staged bundle for "${key}@${version}" no longer matches what was unpacked.`,
        { reason },
      );
    }

    let bytes: Buffer;
    try {
      bytes = await files.readFile(key, version, MANIFEST_FILE);
    } catch {
      throw new ValidationFailedError(
        `"${key}@${version}" carries no readable \`${MANIFEST_FILE}\` at its root.`,
        { reason: 'MANIFEST_MISSING' },
      );
    }

    const manifest = appManifestFrom(bytes, `"${key}@${version}"`);
    if (manifest.key !== key) {
      // The key is a path segment AND a URL segment; a manifest naming a
      // different one would serve at a URL its own code does not expect,
      // because the build baked `/apps/<key>/<side>/` into every asset URL.
      // An upload can no longer stage one — it takes its key FROM the manifest
      // — but the bundled seed still reads its key off a filename.
      throw new ValidationFailedError(
        `The bundle was staged as "${key}" but its manifest declares "${manifest.key}".`,
        { reason: 'KEY_MISMATCH' },
      );
    }
    await refuseMissingPointPlaces(`"${key}@${version}"`, manifest.points, packageReader((k, v, path) => files.readFile(k, v, path), key, version));
    return manifest;
  }

  /**
   * An app manifest out of raw bytes, or a refusal.
   *
   * One reading for both places a manifest is read — the upload, which takes
   * the package's identity from it, and plan/install, which re-read it from
   * the verified tree — so the two cannot disagree about what counts as one.
   *
   * @param subject How the refusal names the package: `"clinic@1.0.0"` once it
   *   is staged, or `null` for a bundle still being uploaded, which has no name
   *   until this function has read one.
   */
  function appManifestFrom(bytes: Buffer, subject: string | null): Manifest {
    let document: unknown;
    try {
      document = JSON.parse(bytes.toString('utf8'));
    } catch {
      throw new ValidationFailedError(
        `${subject ?? 'This bundle'} carries no readable \`${MANIFEST_FILE}\` at its root.`,
        { reason: 'MANIFEST_MISSING' },
      );
    }

    // An app made on this install reads like any other here; where it could
    // pass for one from a catalogue it is refused at that door instead.
    const validated = validateManifest(document, { allowLocalPublisher: true, incoming: true });
    if (!validated.ok) {
      /*
       * A NEWER APP, NOT A BROKEN ONE. Every block of the
       * manifest is `.strict()`, so a release that uses a field this server
       * does not know yet fails the parse — and the operator was told the
       * manifest "is not valid", when the truth is that Adminium needs an
       * upgrade. The minimum is read leniently, before the refusal is worded.
       * A manifest that parses is never refused here: the floor on the upload
       * path still runs where it always has.
       */
      const minimum = lenientMinimum(document);
      if (minimum !== null && !meetsMinimum(minimum, serverVersion)) {
        const key = typeof (document as { key?: unknown }).key === 'string' ? (document as { key: string }).key : null;
        throw new ValidationFailedError(
          `${key === null ? 'This app' : `"${key}"`} needs Adminium ${minimum} or later; this server is ` +
            `${serverVersion}. Upgrade Adminium before installing it.`,
          { reason: 'REQUIRES_NEWER_ADMINIUM', minAdminiumVersion: minimum, serverVersion },
        );
      }
      throw new ValidationFailedError(
        `The manifest in ${subject ?? 'this bundle'} is not valid.`,
        { issues: validated.issues },
      );
    }
    if (isAddOnManifest(validated.manifest)) {
      throw new ValidationFailedError(
        `"${validated.manifest.key}" is an add-on, not an app. Install it from Admin → Add-ons.`,
        { reason: 'WRONG_KIND' },
      );
    }
    // A word this server reads and does not run yet: refused whole, never installed in part.
    refuseUnbuiltManifest(document, `"${validated.manifest.key}"`, serverVersion);
    // `schema: "public"` names the default schema: read as naming none, so it never makes a second identity of a table.
    return withoutDefaultSchema(validated.manifest);
  }

  /**
   * What installing this manifest would do to one connection.
   *
   * Returns the plan BESIDE its DTO rather than only the DTO: `apply` takes the
   * plan, and rebuilding one from the wire shape would be a second place for
   * the two to disagree about what is being created.
   */
  type InstalledApp = Awaited<ReturnType<typeof manifests.list>>[number];

  /**
   * The add-ons an app names, resolved against this server — or every one of
   * them unavailable, on a composition with no add-on installer.
   */
  async function addOnRowsFor(manifest: Manifest, connectionId: string | null, withPlans: boolean): Promise<AppAddOnRow[]> {
    if (!namesAddOns(manifest)) return [];
    if (deps.addOns !== undefined) {
      await deps.addOns.seeded;
      return resolveAppAddOns(
        { ...deps.addOns, serverVersion },
        { manifest, connectionId, withPlans },
      );
    }
    const needs = manifest.kind === 'app' ? manifest.addOns : undefined;
    return [...(needs?.requires ?? []), ...(needs?.suggests ?? [])].map((entry) => ({
      key: entry.key,
      name: entry.key,
      need: (needs?.requires ?? []).some((n) => n.key === entry.key) ? ('requires' as const) : ('suggests' as const),
      range: entry.range,
      reason: entry.reason,
      checked: false,
      features: [],
      state: 'unavailable' as const,
      source: null,
      installedVersion: null,
      offeredVersion: null,
      satisfiesRange: false,
      staged: false,
      enabled: false,
      action: null,
      usedBy: [],
      plan: null,
      problems: [{ code: 'ADD_ON_UNAVAILABLE', message: 'This server cannot install add-ons.' }],
    }));
  }

  /** What an install would do to its add-ons, as part of the plan's checksum. */
  function addOnIdentity(rows: readonly AppAddOnRow[]): unknown {
    return rows.map((row) => [
      row.key,
      row.state,
      row.action,
      row.installedVersion,
      row.offeredVersion,
      row.plan === null || row.plan === undefined ? null : [row.plan.create.map((t) => t.ref), row.plan.reuse.map((t) => t.ref)],
      row.problems.map((p) => p.code),
    ]);
  }

  /** The add-on installer's deps, once. */
  function addOnDeps() {
    // The installer it is handed, able to install an add-on "like an app" through this service.
    return deps.addOns === undefined ? undefined : { ...deps.addOns, installer: { ...deps.addOns.installer, core: () => core }, serverVersion };
  }

  /**
   * An install's tables that still carry the plain names they were made or
   * found with, now that the app is prefixed — every one of them, and what
   * each would be called. Null when there is nothing to rename.
   *
   * Only the app's own `created` and `adopted` tables: a `shared` table is
   * another app's, and a released or dropped one is not this install's.
   */
  async function oldNamesOf(
    installed: InstalledApp,
  ): Promise<{ prefix: string; connectionId: string; tables: { ref: string; from: string; to: string }[] } | null> {
    const document = installed.document as Manifest | null;
    const connectionId = installed.row.connectionId;
    if (document?.requiredSchema?.prefixed !== true || connectionId === null) return null;
    const prefix = prefixFor(installed.row.manifestKey);
    const records = await appTablesRepo(deps.meta).forInstall(connectionId, installed.row.manifestKey);
    const tables = records
      .filter((r) => r.role === 'app' && (r.state === 'created' || r.state === 'adopted'))
      .filter((r) => r.tableName !== `${prefix}${r.ref}`)
      .map((r) => ({ ref: r.ref, from: r.tableName, to: `${prefix}${r.ref}` }))
      .sort((a, b) => (a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0));
    return tables.length === 0 ? null : { prefix, connectionId, tables };
  }

  /** The schema edit that moves every one of them, against the live model. */
  function renameEdit(tables: readonly { from: string; to: string }[]): (model: DatabaseModel) => EditBody {
    return (model) => ({
      renames: {
        tables: tables.map((t) => ({
          from:
            model.tables.find((m) => m.name === t.from && (m.schema === model.defaultSchema || m.schema === null))?.id ??
            model.tables.find((m) => m.name === t.from)?.id ??
            t.from,
          to: t.to,
        })),
        columns: [],
      },
    });
  }

  async function planFor(
    manifest: Manifest,
    connectionId: string,
    answers: InstallAnswers = {},
    /**
     * The add-ons named by the app, resolved. Their planned tables count as
     * there (a foreign key into one resolves), and what the install would do
     * to them is part of the plan's identity. Absent for an app naming none,
     * whose checksum is exactly what it always was.
     */
    addOnRows?: readonly AppAddOnRow[],
    /** The install an update moves: it is no other copy of the key. */
    updating?: string,
  ): Promise<{
    plan: InstallPlan;
    dto: AppInstallPlanDto;
    existing: ExistingTable[];
    /** Per table built on a shape: the part and the columns the shape owns, for its record. */
    shapeRecords: Map<string, { builtOn: string; shapeColumns: string[] }>;
  }> {
    /*
     * WHAT THIS APP ALREADY HAS HERE, AND WHAT OTHERS DO. The table record is
     * read, never written: this also serves `/apps/plan`, which writes
     * nothing. An install made before the record existed has no rows in it;
     * its tables — found under their plain names — count as its own for the
     * plan, and are recorded when the install runs.
     */
    const recorded = await appTablesRepo(deps.meta).forConnection(connectionId);
    const own = recorded.filter((r) => r.appKey === manifest.key);
    const others = recorded.filter((r) => r.appKey !== manifest.key);
    // An add-on that installs like an app is planned as one: under its own prefix, against its own records.
    const likeApp = manifest.kind === 'app' || installsLikeAnApp(manifest);
    const prefix = likeApp && manifest.requiredSchema?.prefixed === true ? prefixFor(manifest.key) : null;
    const records: Record<string, { table: string; owned: boolean; state: string }> = {};
    // A table an uninstalled install was about to create is no claim: one of that name here now is somebody else's.
    for (const r of own) if (!(r.state === 'pending' && r.manifestId === null)) records[r.ref] = { table: realTableOf(r), owned: r.owned, state: r.state };
    /*
     * Installed here already: an update, or an install from before table
     * records. Not the row of an install still running — it is written
     * before the add-ons it requires go in, and the plan is read again after
     * them: counted as installed, that plan would take a shop's own tables of
     * the plain names over, dropping the prefix it was checked with. What a
     * running install has made is in its records.
     */
    const hereRows = likeApp
      ? (await manifests.list(manifest.kind)).filter((m) => m.row.manifestKey === manifest.key && m.row.connectionId === connectionId && m.row.status !== 'installing')
      : [];
    const installedHere = hereRows.length > 0;
    /*
     * The version installed here, on an update (the install it moves, when
     * named): a set of columns it kept unique together that this version no
     * longer declares comes off the app's own table.
     */
    const installedDocument = ((updating === undefined ? hereRows[0] : hereRows.find((m) => m.row.id === updating))?.document ?? null) as Manifest | null;
    /*
     * A FRESH INSTALL OF A PREFIXED VERSION STARTS ON ITS OWN TABLES. The
     * tables an unprefixed version left behind when it was uninstalled (kept,
     * under their plain names) were made for another schema: taking them over
     * would map the new version onto columns it never declared. They stay the
     * operator's, untouched, and the new version creates its prefixed tables.
     * An update of an installed app keeps its tables whatever their names.
     */
    if (prefix !== null && !installedHere) {
      for (const r of own) if (r.tableName === r.ref) delete records[r.ref];
    }
    // The apps this one requires, on this database, and their tables it uses (`required-apps.ts`).
    const required = await requiredAppsHere(manifests, manifest, connectionId, recorded);

    const names = tablesNamedBy(manifest);
    for (const table of manifest.requiredSchema?.tables ?? []) {
      if (prefix !== null) names.add(`${prefix}${table.ref}`);
      if (answers.altPrefix !== undefined) names.add(`${answers.altPrefix}${table.ref}`);
    }
    for (const r of own) names.add(realTableOf(r));
    for (const name of required.names) names.add(name);
    /*
     * ANOTHER APP'S TABLES OF A SHAPE THIS APP DECLARES are read too, whatever
     * their names: the planner can offer them only when it sees them (their
     * columns, for what sharing would add; their key, for a link into one).
     */
    const declaredShapes = shapeTables(manifest);
    for (const r of others) if (r.role === 'app' && r.shape !== null && declaredShapes.has(r.shape)) names.add(realTableOf(r));
    for (const choice of Object.values(answers.choices ?? {})) {
      if (choice.action === 'rename-existing') names.add(choice.to);
    }
    const live = await deps.schemaTarget?.read(connectionId, names);
    const found = live?.tables ?? [];
    // The tables a required add-on is about to create, where none of that name is there yet.
    const coming = tablesComingFromAddOns(addOnRows ?? []).filter((table) => !found.some((t) => t.ref === table.ref));
    const tables = [...found, ...coming];
    const dialect = live?.dialect;
    /*
     * AN ADD-ON'S TABLES ARE HELD, like another app's: one that is here (or
     * that a required add-on is about to make) is never offered to be renamed
     * out of the way, and a table of the same name is a collision the
     * operator resolves with a different prefix. Only the add-ons on this
     * database count (and the tables really here): a same-named table of an
     * add-on on another database is no business of this plan.
     */
    const addOnTables = await addOnTablesByName({ meta: deps.meta, credentialCrypto: deps.credentialCrypto }, connectionId);
    const addOnHolders = [
      ...found.flatMap((table) => {
        const holder = addOnTables.get(table.ref);
        return holder === undefined || holder === manifest.key ? [] : [{ appKey: holder, table: table.ref, shape: null, state: 'created' }];
      }),
      ...coming.map((table) => ({
        appKey: addOnRows?.find((row) => row.plan?.create.some((t) => t.ref === table.ref))?.key ?? 'an add-on',
        table: table.ref,
        shape: null,
        state: 'created',
      })),
    ];

    /*
     * Only an APP. An app installed before table records were kept has none,
     * and its tables are found under their plain names. An add-on never is:
     * its row is written before its first table is made, so "installed here
     * with no record" is every add-on at the first step of its install —
     * and a table found under one of its short names then is the OWNER's
     * (`items` beside the add-on's `stock_kit_items`), never to be taken or
     * altered. An add-on from before records is found by looking, on purpose
     * (`adoptAddOnTables`), and recorded before any plan is made.
     */
    if (own.length === 0 && manifest.kind === 'app') {
      if (installedHere) {
        for (const table of manifest.requiredSchema?.tables ?? []) {
          const real = realTableName(table, null);
          if (tables.some((t) => t.ref === real)) {
            records[table.ref] = { table: real, owned: false, state: 'adopted' };
          }
        }
      }
    }
    /*
     * A TABLE OF AN APP THIS ONE REQUIRES is that app's, used as it is: planned
     * as shared with it whatever this app recorded before, so it is never made,
     * renamed or taken for this app's own, and is recorded as shared.
     */
    Object.assign(records, required.records);

    const elsewhere = likeApp ? await otherVersionElsewhere(manifest.key, manifest.name, manifest.version, connectionId, manifest.kind, updating) : null;

    // The other apps' names, for a refusal or an offer that names one.
    const appNames = others.some((r) => r.shape !== null) ? await installedAppNames() : new Map<string, string>();
    const planWith = (choices: InstallAnswers['choices']): InstallPlan =>
      likeApp && dialect !== undefined && dialect !== 'generic'
        ? planInstall(
            manifest,
            { tables, dialect, indexNames: live?.indexNames },
            {
              prefix,
              records,
              others: [
                // Another app's sample ledger keeps no shape: never a table to share, still a name held.
                ...others.map((r) => ({
                  appKey: r.appKey,
                  table: realTableOf(r),
                  shape: r.role === 'app' ? r.shape : null,
                  state: r.state,
                  ref: r.ref,
                  createdAt: r.createdAt,
                  ...(appNames.has(r.appKey) ? { appName: appNames.get(r.appKey)! } : {}),
                })),
                ...addOnHolders,
              ],
              choices,
              altPrefix: answers.altPrefix,
              shares: answers.shares,
              dialect,
              metaSchema: live?.metaSchema,
              installed: installedDocument,
            },
          )
        : planInstall(manifest, {
            tables,
            ...(dialect === undefined || dialect === 'generic' ? {} : { dialect }),
          });
    /*
     * USE THE EXISTING TABLES: every table of the app that is here and
     * not yet answered is used as it is — asked of the planner once, then
     * planned with those answers. An answer given for a table still stands, but
     * never a rename of the one that is there.
     */
    const useExisting = answers.existing === 'use';
    let choices = answers.choices;
    if (useExisting) {
      const first = planWith(choices);
      const taken = (first.tables ?? []).filter((table) => table.class === 'taken' && table.action === 'undecided' && table.offers.includes('reuse'));
      choices = { ...Object.fromEntries(taken.map((table) => [table.ref, { action: 'reuse' as const }])), ...choices };
    }
    const pure = planWith(choices);
    // The refusals the pure planner cannot see: a page slug another app
    // already holds on this connection, and a page's form or layout that
    // names what the app never declared.
    const shapes =
      builtOnTables(manifest).length === 0
        ? null
        : await shapesForPlan(deps.addOns?.installer, manifest, addOnRows ?? (await addOnRowsFor(manifest, connectionId, false)));
    const shapeIssues = shapes === null ? [] : shapeProblems(manifest, shapes);
    const slugs = await slugProblems(manifest, connectionId, answers.pages);
    const pageProblems = [
      ...(elsewhere === null ? [] : [elsewhere.problem]),
      ...slugs.problems,
      ...pageConfigProblems(manifest),
      ...templateProblems(manifest).map((message) => ({ code: 'EMAIL_TEMPLATE_INVALID' as const, table: manifest.key, message })),
      ...(await mailFileProblems(manifest)).map((message) => ({ code: 'EMAIL_TEMPLATE_INVALID' as const, table: manifest.key, message })),
      // The deployment-wide part's logo and favicon, as its package holds them.
      ...(carriesInstance(manifest) ? await instanceFileProblems(manifest, async (path) => (await files.readVerifiedFile(manifest.key, manifest.version, path)).bytes, deps.library) : []).map((message) => ({ code: 'INSTANCE_INVALID' as const, table: manifest.key, message })),
      ...roleIssues(manifest).map((issue) => ({ code: issue.code, table: issue.role, message: issue.message })),
      ...(await roleSlugProblems(deps.meta, manifest)).map((issue) => ({ code: issue.code, table: issue.role, message: issue.message })),
      // A role's grant of an add-on's page or panel, against that add-on's manifest where one is at hand.
      ...addOnPageGrantIssues(manifest, await addOnManifestsForCheck(manifest, addOnRows, connectionId)).map((issue) => ({ code: issue.code, table: issue.role, message: issue.message })),
      // People this app hands to an add-on that does not say which of its rows then hold them: an erasure would pass those by.
      // One this install may bring, update or connect says so on its own row, where it is ticked or left out (`apps/add-ons.ts`).
      ...(answers.stepsTaken === true ? [] : await peopleLeftWith(manifest, addOnRows, connectionId)),
      // The tables built on an add-on's shape, against the shape the install will run on.
      ...shapeIssues.map((issue) => ({ code: issue.code as PlanProblem['code'], table: issue.table, message: issue.message })),
      ...(await repeatedUniques(pure, connectionId, manifest, dialect)),
      ...(await orphanedLinks(pure, connectionId, manifest, found)),
      ...(installedDocument === null ? [] : await emptyTotals(pure, connectionId, manifest, installedDocument, found, new Set(own.flatMap((r) => (r.state === 'created' ? [r.ref] : []))))),
      ...(await endpointRefProblems(manifest, connectionId, pure)),
      // An app this one requires that is not here as it needs it, or a table of it that is gone.
      ...required.problems,
      ...requiredTablesGone(manifest, required, found),
      // With "use the existing tables": each that cannot be used as it is.
      ...(useExisting ? existingTableProblems(pure, answers.choices) : []),
      // A dashboard's own file, back onto the database it was saved from.
      ...(await savedFromHere(manifest, connectionId)),
    ];
    const plan: InstallPlan =
      pageProblems.length === 0
        ? pure
        : { ...pure, problems: [...pure.problems, ...pageProblems], installable: false };
    // A rule that would show a secret of a table the app reuses is skipped at install: said now.
    const ruleWarnings = await rulesKeptBack(
      deps.meta,
      manifest,
      connectionId,
      plan.reuse.map((table) => ({ ref: table.ref, tableName: plan.names?.[table.ref] ?? table.ref })),
    );
    // A table the app kept private and this version does not: its rows, read until now by their own people alone,
    // open to every role that holds the table. The one way that mark comes off, so it is said before it happens.
    const privateNow = (await overridesRepo(deps.meta).listForConnection(connectionId, { status: 'active' })).filter((row) => row.op === 'table.private').map((row) => row.tableName);
    // The tables this app already has here: only for those is a mark "new" or "gone" (a table the install makes has no past).
    const held = await appTablesRepo(deps.meta).realNames(connectionId, manifest.key);
    // The app's table by its own id: a table of the same name in another schema is somebody else's, and its mark says nothing here.
    const read = privateNow.length === 0 ? null : await loadSnapshotView(deps.meta, connectionId).then((view) => view.model, () => null);
    const idOf = (real: string): string | null => (read === null ? null : tableIdOrNull(read, real));
    for (const table of manifest.requiredSchema?.tables ?? []) {
      const real = held[table.ref];
      if (real === undefined) continue;
      const own = idOf(real);
      const was = privateNow.some((name) => name === real || (own !== null && name === own));
      const is = (table as { private?: true }).private === true;
      if (was && !is) {
        ruleWarnings.push({ table: table.ref, column: '', message: `This version no longer keeps "${table.ref}" private. Its rows, read until now only by the people each belongs to, will be read by every role that is given the table.` });
      }
      // …and the other way: whatever reads the table for somebody else stops the moment it is private.
      if (!was && is) {
        ruleWarnings.push({ table: table.ref, column: '', message: `This version makes "${table.ref}" private: its rows will be read only by the people each belongs to. Rules, public entries, scheduled reports, exports and documents that read it stop working, and no role reaches every row of it.` });
      }
    }
    const nameOf = (key: string) => appNames.get(key) ?? key;
    const roleTables = await roleTablesForCheck(manifest, addOnRows, connectionId);
    // For an app already installed on this database: which of these grants its roles there were not given (`added`), which an update asks about.
    const runningApp = manifest.kind === 'app' ? (await manifests.list('app')).find((m) => m.row.manifestKey === manifest.key && m.row.connectionId === connectionId) : undefined;
    const added = grantsAdded((runningApp?.document as Manifest | null | undefined) ?? null, manifest);
    const recordByAdded = recordByAddedOf((runningApp?.document as Manifest | null | undefined) ?? null, manifest);
    const isAdded = (role: string, addOn?: string) =>
      addOn === undefined ? added.privacyGrants.some((grant) => grant.role === role) : added.addOnGrants.some((grant) => grant.role === role && grant.addOn === addOn);
    const refundAdded = (role: string) => added.refundGrants.some((grant) => grant.role === role);
    const peopleAdded = (role: string) => added.peopleGrants.some((grant) => grant.role === role);
    const leaveReportAdded = (role: string) => added.leaveReportGrants.some((grant) => grant.role === role);
    const legalAdded = (role: string) => added.legalGrants.some((grant) => grant.role === role);
    const shippingAdded = (role: string, action: string) => added.shippingGrants.some((grant) => grant.role === role && grant.action === action);
    const deskAdded = (role: string, action: string) => added.deskGrants.some((grant) => grant.role === role && grant.action === action);
    return {
      plan,
      shapeRecords: shapes === null ? new Map() : shapeRecordsFor(manifest, shapes),
      existing: found,
      dto: {
        checksum:
          addOnRows === undefined || addOnRows.length === 0
            ? planChecksum(plan, tables)
            : withAddOnsChecksum(planChecksum(plan, tables), addOnIdentity(addOnRows)),
        ...(plan.tables === undefined
          ? {}
          : {
              // Each table's declared columns ride along, so the check step's
              // count and its column list come from the same place.
              tables: plan.tables.map((table) => ({
                ...table,
                ...(table.sharedWith === undefined ? {} : { sharedWithName: nameOf(table.sharedWith) }),
                columns: (manifest.requiredSchema?.tables.find((t) => t.ref === table.ref)?.columns ?? []).map(
                  (column) => ({ ref: column.ref, type: column.type }),
                ),
              })),
            }),
        ...(plan.names === undefined ? {} : { names: plan.names }),
        // The tables its sample files fill, read from its package: a mail to a column of one counts as going where the file chose.
        ...reviewOf(manifest, await sampleTablesOf(manifest, async (path) => (await files.readVerifiedFile(manifest.key, manifest.version, path)).bytes)),
        ...(carriesInstance(manifest) ? { instance: await reviewInstance(deps.meta, manifest) } : {}),
        ...(plan.shareOffers === undefined
          ? {}
          : {
              shareOffers: plan.shareOffers.map((offer) => ({
                ...offer,
                withName: nameOf(offer.with),
                candidates: offer.candidates.map((key) => ({ key, name: nameOf(key) })),
              })),
            }),
        key: plan.addOnKey,
        version: plan.version,
        installable: plan.installable,
        touchesData: plan.touchesData,
        create: plan.create.map((table) => ({
          ref: table.ref,
          columns: table.columns.map((column) => ({ ref: column.ref, type: column.type })),
        })),
        reuse: plan.reuse.map((table) => ({
          ref: table.ref,
          missingColumns: table.missingColumns,
        })),
        references: plan.references,
        problems: plan.problems.map((problem) => ({
          code: problem.code,
          message: problem.message,
          table: problem.table,
          ...(problem.column === undefined ? {} : { column: problem.column }),
          ...(problem.connectionId === undefined ? {} : { connectionId: problem.connectionId }),
          ...(problem.addOn === undefined ? {} : { addOn: problem.addOn }),
        })),
        requiresSchemaChange:
          plan.create.length > 0 || plan.reuse.some((t) => t.missingColumns.length > 0),
        missingColumnsEdit: missingColumnsEdit(plan, manifest),
        ...(ruleWarnings.length === 0 ? {} : { ruleWarnings }),
        ...(slugs.clashes.length === 0 ? {} : { pageClashes: slugs.clashes }),
        sampleData: manifest.kind === 'app' && manifest.sampleData !== undefined,
        // Whether this install asks if maps are shown: the app shows maps, and nobody has answered for this install yet.
        ...((await mapsUnanswered(deps.meta, manifest)) ? { maps: true } : {}),
        ...(addOnGrantsOf(manifest).length === 0 ? {} : { addOnGrants: addOnGrantsOf(manifest).map((grant) => (isAdded(grant.role, grant.addOn) ? { ...grant, added: true as const } : grant)) }),
        // The roles that would find, download and erase anybody the workspace keeps: said before anyone agrees.
        ...(privacyGrantsOf(manifest).length === 0 ? {} : { privacyGrants: privacyGrantsOf(manifest).map((grant) => (isAdded(grant.role) ? { ...grant, added: true as const } : grant)) }),
        // The roles that would refund the app's own online payments: each ticked, for the installer to untick.
        ...(refundGrantsOf(manifest).length === 0 ? {} : { refundGrants: refundGrantsOf(manifest).map((grant) => (refundAdded(grant.role) ? { ...grant, added: true as const } : grant)) }),
        // The roles that would invite and stop the app's staff: said before anyone agrees.
        ...(peopleGrantsOf(manifest).length === 0 ? {} : { peopleGrants: peopleGrantsOf(manifest).map((grant) => (peopleAdded(grant.role) ? { ...grant, added: true as const } : grant)) }),
        // The status pages that show personal data to whoever holds a link: said before anyone agrees.
        ...(personalStatusPages(manifest).length === 0 ? {} : { personalStatusPages: personalStatusPages(manifest) }),
        // The roles that would make the accountant's leave report: said before anyone agrees.
        ...(leaveReportGrantsOf(manifest).length === 0 ? {} : { leaveReportGrants: leaveReportGrantsOf(manifest).map((grant) => (leaveReportAdded(grant.role) ? { ...grant, added: true as const } : grant)) }),
        // The roles that would write and publish the install's legal texts: said before anyone agrees.
        ...(legalGrantsOf(manifest).length === 0 ? {} : { legalGrants: legalGrantsOf(manifest).map((grant) => (legalAdded(grant.role) ? { ...grant, added: true as const } : grant)) }),
        ...(shippingGrantsOf(manifest).length === 0 ? {} : { shippingGrants: shippingGrantsOf(manifest).map((grant) => (shippingAdded(grant.role, grant.action) ? { ...grant, added: true as const } : grant)) }),
        // The roles that would do more at the desk than answer: said before anyone agrees.
        ...(deskGrantsOf(manifest).length === 0 ? {} : { deskGrants: deskGrantsOf(manifest).map((grant) => (deskAdded(grant.role, grant.action) ? { ...grant, added: true as const } : grant)) }),
        // Whom an update lets record payments by hand who could not before: said, not asked, for the online payments go on.
        ...(recordByAdded.length === 0 ? {} : { recordByAdded }),
        // What each role would hold of the tables of the add-ons the app names, once each is there for it: with the columns, cut to the add-on's words.
        ...(roleTables.length === 0 ? {} : { roleTables }),
        pageWarnings:
          manifest.kind === 'app'
            ? checkManifestPages(manifest).map((issue) => ({
                page: issue.page,
                code: issue.code,
                message: issue.message,
                ...(issue.table === undefined ? {} : { table: issue.table }),
              }))
            : [],
      },
    };
  }

  /** Every installed app's name, by key. */
  /** The files an app's emails carry that its package lacks, or that no mail carries: said by the check, before anything is made. */
  async function mailFileProblems(manifest: Manifest): Promise<string[]> {
    if (!ownsBlocks(manifest)) return [];
    const out: string[] = [];
    for (const template of manifest.emailTemplates ?? []) {
      for (const { file } of template.attachments ?? []) {
        const where = `The email "${template.key}" carries "${file}"`;
        if (deps.library === undefined) {
          out.push(`${where}, and this server has no Files library to keep it in.`);
          continue;
        }
        const bytes = await files.readVerifiedFile(manifest.key, manifest.version, file).then((read) => read.bytes, () => null);
        if (bytes === null) out.push(`${where}, which its package does not hold.`);
        else if (!mailCarries(bytes, file)) out.push(`${where}, which is not a kind of file an email carries.`);
      }
    }
    return out;
  }

  async function installedAppNames(): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    for (const m of await manifests.list('app')) {
      const name = (m.document as { name?: unknown } | null)?.name;
      out.set(m.row.manifestKey, typeof name === 'string' ? name : m.row.manifestKey);
    }
    return out;
  }

  /**
   * A PUBLIC ENDPOINT UNDER A NAME AN ENDPOINT HERE ALREADY HAS that is not
   * this app's: the server's own, one an operator made, another app's. An
   * endpoint's name comes from its table's real name, or from the `path` a
   * self-made file gives it, so an app can ask for any name. Writing it would
   * replace that endpoint in place, serving the app's table under the other's
   * live keys. Never done: refused on the check, by name, before anything
   * moves, for an install and an update alike.
   */
  async function endpointRefProblems(manifest: Manifest, connectionId: string, plan: InstallPlan): Promise<PlanProblem[]> {
    if (manifest.kind !== 'app' || (manifest.publicAccess ?? []).length === 0) return [];
    const shared = new Set((plan.tables ?? []).filter((t) => t.action === 'share').map((t) => t.ref));
    // By name whatever its case: an address is one endpoint however it is written (and MySQL's unique key says so).
    const stored = new Map((await publicEndpointsRepo(deps.meta).listByConnection(connectionId)).map((e) => [e.ref.toLowerCase(), e.managedBy]));
    const out: PlanProblem[] = [];
    for (const endpoint of planPublicEndpoints(manifest, plan.names ?? {}, null, { tablesMadeLater: true })) {
      const holder = stored.get(endpoint.ref.toLowerCase());
      if (holder === undefined || holder === manifest.key) continue;
      const whose = holder === null ? 'an endpoint of this server' : `"${holder}"'s`;
      out.push({
        code: 'SHARE_REF_TAKEN',
        table: endpoint.table,
        message: shared.has(endpoint.table)
          ? `The public access "${endpoint.ref}" this app asks for on the shared table "${plan.names?.[endpoint.table] ?? endpoint.table}" is already ${whose}. Keep a separate menu, or remove that endpoint first.`
          : `The public access "${endpoint.ref}" this app asks for has the name of an endpoint here that is ${whose}. It is never written over: rename or remove that endpoint first, or install the app on another database.`,
      });
    }
    return out;
  }

  /**
   * ONE VERSION PER APP ON A SERVER. The same app may be installed once per
   * database, but one bundle per key is served, so every install runs one
   * version. Another install on a version other than this one is said on the
   * plan: the way there is an update of every copy, not a second install.
   */
  async function otherVersionElsewhere(
    key: string,
    name: string,
    version: string,
    connectionId: string | null,
    kind: 'app' | 'add-on' = 'app',
    updating?: string,
  ): Promise<{ problem: PlanProblem; connectionId: string; connectionName: string } | null> {
    // An update moves one copy at a time, each with its own review: the others follow it, and run the version before meanwhile.
    if (updating !== undefined) return null;
    const other = (await manifests.listByKey(key)).find((m) => m.row.kind === kind && m.row.scopeKey !== connectionId && m.row.version !== version);
    if (other === undefined) return null;
    const there = other.row.scopeKey;
    const connectionName = (await connectionsRepo(deps.meta, deps.credentialCrypto).findById(there))?.name ?? there;
    return {
      connectionId: there,
      connectionName,
      problem: {
        code: 'ONE_VERSION_PER_APP',
        table: key,
        connectionId: there,
        message:
          `"${name}" runs version ${other.row.version} on "${connectionName}". Every copy of an ${kind === 'app' ? 'app' : 'add-on'} on a server runs one version: ` +
          `update every copy to ${version}, or install ${other.row.version} here.`,
      },
    };
  }

  /**
   * A later install's address: `/apps/<key>/<slug>/…` and `/a/<key>~<slug>/`,
   * an instance of the key bound to the install's database, owned by the
   * install (read-only in the instances editor; it goes with the install).
   */
  async function claimInstanceAddress(key: string, slug: string, connectionId: string, userId: string | null): Promise<void> {
    const settings = settingsRepo(deps.meta);
    const apps = await settings.get('surfaces.apps');
    const entry = apps[key] ?? {};
    const instances = (entry.instances ?? []).filter((instance) => instance.slug !== slug);
    await settings.set('surfaces.apps', { ...apps, [key]: { ...entry, instances: [...instances, { slug, connectionId }] } }, { updatedBy: userId });
  }

  /**
   * A page this app would create whose slug ANOTHER app holds on the same
   * connection. An operator's own page with the slug is not a refusal — the
   * app's page is simply not built, and the install reports it — but taking an
   * app's page from under it would break that app, so it stops the install.
   */
  /**
   * Where the staff screens open, as the manifest asks (`frontends[].placement`)
   * — at install only, and only while the operator has chosen nothing: their
   * choice outlives a reinstall, and the global default (inside the dashboard)
   * stays for every app that asks nothing, so no existing app moves.
   */
  async function placeFromManifest(manifest: Manifest, userId: string | null): Promise<void> {
    if (manifest.kind !== 'app') return;
    const asked = manifest.frontends.find((frontend) => frontend.side === 'staff')?.placement;
    if (asked === undefined) return;
    const settings = settingsRepo(deps.meta);
    const apps = await settings.get('surfaces.apps');
    if (apps[manifest.key]?.staff !== undefined) return;
    await settings.set('surfaces.apps', { ...apps, [manifest.key]: { ...(apps[manifest.key] ?? {}), staff: asked } }, { updatedBy: userId });
  }

  /**
   * The add-ons an app's plan would install, update or connect, as their
   * entries would be read once it has: the version it would move to (a staged
   * package) or the one installed, with its tables under the names it has or
   * would get. One that cannot be read adds nothing to the check; the apply
   * reads it again.
   */
  async function broughtAddOns(rows: readonly AppAddOnRow[], connectionId: string): Promise<{ key: string; manifest: Manifest; names: Record<string, string> }[]> {
    const out: { key: string; manifest: Manifest; names: Record<string, string> }[] = [];
    for (const row of rows) {
      if (row.action === null) continue;
      let addOn: Manifest | null = null;
      try {
        if (row.action === 'attach') {
          const read = validateManifest((await installOnConnection(manifests, row.key, connectionId))?.document);
          addOn = read.ok ? read.manifest : null;
        } else if (deps.addOns !== undefined && row.offeredVersion !== null) {
          addOn = (await addOnManifestFromStore({ ...deps.addOns.installer, unbuiltWords: {} }, row.key, row.offeredVersion)).manifest;
        }
      } catch {
        addOn = null;
      }
      if (addOn === null || addOn.kind !== 'add-on' || (addOn.publicAccess ?? []).length === 0) continue;
      const prefix = addOn.requiredSchema?.prefixed === true ? prefixFor(addOn.key) : '';
      out.push({
        key: row.key,
        manifest: addOn,
        names: { ...Object.fromEntries((addOn.requiredSchema?.tables ?? []).map((table) => [table.ref, `${prefix}${table.ref}`])), ...(await appTablesRepo(deps.meta).realNames(connectionId, row.key)) },
      });
    }
    return out;
  }

  /**
   * The add-ons an app's role grants are judged by on a check: the version
   * the install or update would bring (a staged package), else the one
   * installed here. One with neither, or that cannot be read, is left out:
   * the check shows its grants as the app asks them.
   */
  async function addOnManifestsForCheck(manifest: Manifest, rows: readonly AppAddOnRow[] | undefined, connectionId: string | null): Promise<Map<string, AddOnManifest>> {
    const out = new Map<string, AddOnManifest>();
    for (const key of addOnsNamedBy(manifest)) {
      const row = rows?.find((one) => one.key === key);
      let addOn: Manifest | null = null;
      try {
        if (row !== undefined && (row.action === 'install' || row.action === 'update') && row.staged && row.offeredVersion !== null && deps.addOns !== undefined) {
          addOn = (await addOnManifestFromStore({ ...deps.addOns.installer, unbuiltWords: {} }, key, row.offeredVersion)).manifest;
        } else {
          const found = connectionId === null ? null : await installOnConnection(manifests, key, connectionId);
          const read = found === null || found.row.kind !== 'add-on' ? null : validateManifest(found.document);
          addOn = read?.ok === true ? read.manifest : null;
        }
      } catch {
        addOn = null;
      }
      if (addOn !== null && isAddOnManifest(addOn)) out.set(key, addOn);
    }
    return out;
  }

  /** The refusals for the add-ons that stay as they are beside this version, and do not say which of their rows hold the people it hands them. */
  async function peopleLeftWith(manifest: Manifest, rows: readonly AppAddOnRow[] | undefined, connectionId: string | null): Promise<PlanProblem[]> {
    const unreached = [...(await addOnManifestsForCheck(manifest, rows, connectionId))].flatMap(([key, addOn]) => peopleNotReached(manifest, [addOn]).map((one) => ({ key, ...one })));
    if (unreached.length === 0) return [];
    // Asked with no rows, nothing is ticked beside it: whatever is connected stays.
    const known = rows ?? (await addOnRowsFor(manifest, connectionId, false));
    const stays = (key: string): boolean => {
      const row = known.find((one) => one.key === key);
      return row === undefined || (row.enabled && (rows === undefined || row.action === null));
    };
    return unreached.filter((one) => stays(one.key)).map(({ addOn, message }) => ({ code: 'PEOPLE_NOT_REACHED' as const, table: manifest.key, message, addOn }));
  }

  /**
   * What each role of the app will hold of the add-ons' tables, as the check
   * shows it: cut to each add-on's own words, with the columns of each
   * action; and, for an app already installed, what it holds more than the
   * running version (`wider`), which an update gives only when allowed.
   */
  async function roleTablesForCheck(manifest: Manifest, rows: readonly AppAddOnRow[] | undefined, connectionId: string | null): Promise<(RoleTableCheck & { app?: string; appName?: string })[]> {
    const addOns = await addOnManifestsForCheck(manifest, rows, connectionId);
    const here = connectionId === null ? null : await manifests.findInScope(manifest.key, connectionId);
    /*
     * An add-on this install or update brings a newer version of may give
     * OTHER apps' roles more of its tables (its `appGrants` widened): listed
     * with the app named, and given only when allowed, as the app's own.
     */
    const others: AddOnGrantWider[] = [];
    for (const row of rows ?? []) {
      const next = addOns.get(row.key);
      if (row.action !== 'update' || next === undefined) continue;
      const found = connectionId === null ? null : await installOnConnection(manifests, row.key, connectionId);
      const running = found?.document as Manifest | null | undefined;
      if (found === null || running === null || running === undefined || !isAddOnManifest(running)) continue;
      const apps: Manifest[] = [];
      for (const attachment of found.attachments) {
        // The other installs the add-on is mounted on; never this app's own.
        if (attachment.hostInstall === '' || (attachment.attachedTo === manifest.key && (here === null || attachment.hostInstall === here.row.id))) continue;
        const app = await manifests.findById(attachment.hostInstall);
        if (app !== null && app.row.kind === 'app' && app.document !== null) apps.push(app.document as Manifest);
      }
      others.push(...addOnGrantsWider(apps, row.key, running, next));
    }
    if (roleTablesAsked(manifest).length === 0) return others;
    const installed = here ?? undefined;
    if (installed === undefined || installed.row.kind !== 'app') return [...roleTablesChecked(manifest, addOns), ...others];
    // The running version's hold is judged by the add-ons as they run now: a newer one this update brings may give more.
    const running = new Map<string, AddOnManifest>();
    for (const key of addOnsNamedBy(manifest)) {
      const document = (connectionId === null ? null : await installOnConnection(manifests, key, connectionId))?.document as Manifest | null | undefined;
      if (document !== null && document !== undefined && isAddOnManifest(document)) running.set(key, document);
    }
    return [...roleTablesChecked(manifest, addOns, installed.document as Manifest | null, running), ...others];
  }

  /**
   * The tables that the add-ons an install or update of `manifest` moves to a
   * newer version would keep from roles that reach them today
   * (`add-ons/tables-closed.ts`): shown on the check, and gone on with only
   * when the owner has seen it.
   */
  async function tablesClosedOf(manifest: Manifest, rows: readonly AppAddOnRow[], connectionId: string | null): Promise<TableClosed[]> {
    const updating = rows.filter((row) => row.action === 'update');
    if (updating.length === 0 || connectionId === null) return [];
    const next = await addOnManifestsForCheck(manifest, updating, connectionId);
    const out: TableClosed[] = [];
    for (const row of updating) {
      const after = next.get(row.key);
      const running = await installOnConnection(manifests, row.key, connectionId);
      if (after === undefined || running === null) continue;
      out.push(...(await tablesClosedBy(deps.meta, { before: running.document as Manifest | null, after, connectionId: running.row.connectionId ?? connectionId })));
    }
    return out;
  }

  /**
   * This install's own consent to public access, given when it was made: a
   * live key of its own on its own database. Any of its keys counts — the
   * guest key, or a shared link's own key: an app whose only public door is a
   * link (a quote opened by its code) has no guest key at all, and its
   * access follows the version as a guest key's does. Another copy's key
   * allows nothing here.
   */
  async function holdsPublicAccess(key: string, installId: string, connectionId: string | null): Promise<boolean> {
    if (connectionId === null) return false;
    const at = Date.now();
    const here = new Set((await publicKeysRepo(deps.meta).listLiveDerived(connectionId, at)).map((one) => one.id));
    return (await publicKeysRepo(deps.meta).listManagedBy(key)).some(
      (one) => here.has(one.id) && one.revokedAt === null && (one.expiresAt === null || one.expiresAt > at) && (one.installId === null || one.installId === installId),
    );
  }

  /** What the app's guests could do, for the check step: its endpoints, what would stop them, who may allow them. */
  /**
   * WHAT AN UPDATE WOULD WIDEN FOR THE KEYS ALREADY USING ITS ENDPOINTS: each
   * endpoint stored here as the app's (or an add-on's) whose new definition
   * shows such a key more columns, takes another method, or lets more rows
   * through. Asked on the update's check and saved only when the operator
   * allows it (`publicWider: true`); never an update's side effect, and never
   * left as it was without a word.
   *
   * For an app: its own entries and those of the add-ons here for it, as the
   * versions it brings (`bringing`) define them, and each add-on it updates
   * with all of its own entries. For an add-on: its own entries.
   */
  async function publicWiderOf(input: {
    manifest: Manifest;
    connectionId: string;
    names: Readonly<Record<string, string>>;
    bringing?: readonly AppAddOnRow[] | undefined;
  }): Promise<PublicWidening[]> {
    const { manifest, connectionId, names } = input;
    // What a status page would newly show of people to whoever holds a link, against the version that runs here.
    const status = async (next: Manifest): Promise<PublicWidening[]> => {
      // Against each copy that runs here: which one is updated is not said, and an ask too many beats one left out.
      const running = (await manifests.listByKey(next.key)).filter((one) => one.row.connectionId === connectionId);
      return statusWidenings(running.map((one) => one.document), next);
    };
    const pages = await status(manifest);
    const access = deps.publicAccess;
    if (access === undefined) return pages;
    const view = await access.viewFor(connectionId);
    if (view === null) return pages;
    if (manifest.kind !== 'app') {
      return (manifest.publicAccess ?? []).length === 0 ? pages : [...pages, ...(await publicWideningsOf(access.service, deps.meta, connectionId, planPublicEndpoints(manifest, names, view, { tablesMadeLater: true })))];
    }
    const bringing = input.bringing ?? [];
    const brought = await broughtAddOns(bringing, connectionId);
    const here = await liveAddOnsFor(deps.meta, manifest, connectionId);
    const planned =
      (manifest.publicAccess ?? []).length === 0
        ? []
        : plannedPublicEndpointsFor(manifest, names, view, { tablesMadeLater: true }, [...here.filter((addOn) => !brought.some((other) => other.key === addOn.key)), ...brought]);
    // An add-on this update moves saves every entry of its own, its link key's too.
    const updated = brought.filter((addOn) => bringing.some((row) => row.key === addOn.key && row.action === 'update'));
    const theirs = updated.flatMap((addOn) => planPublicEndpoints(addOn.manifest, addOn.names, view, { tablesMadeLater: true }));
    for (const addOn of updated) pages.push(...(await status(addOn.manifest)));
    return [...pages, ...(await publicWideningsOf(access.service, deps.meta, connectionId, [...planned, ...theirs]))];
  }

  /**
   * What visitors do now and cannot any more once an app is updated to this
   * version without the yes for its public access ({@link closesWithoutYes}).
   * Nothing for an app whose keys are gone, and for one from the project
   * folder: what they use goes on there until the yes.
   */
  async function publicClosingOf(input: {
    manifest: Manifest;
    connectionId: string;
    names: Readonly<Record<string, string>>;
    bringing?: readonly AppAddOnRow[] | undefined;
  }): Promise<PlannedPublicEndpoint[]> {
    const { manifest, connectionId, names } = input;
    const access = deps.publicAccess;
    if (access === undefined || manifest.kind !== 'app' || (manifest.publicAccess ?? []).length === 0) return [];
    const install = await manifests.findInScope(manifest.key, connectionId);
    if (install === null || install.row.source === FOLDER_SOURCE) return [];
    const here = new Set((await publicKeysRepo(deps.meta).listLiveDerived(connectionId, Date.now())).map((key) => key.id));
    const keys = (await publicKeysRepo(deps.meta).listManagedBy(manifest.key)).filter((key) => (key.installId === null || key.installId === install.row.id) && visitorKey(key.kind) && here.has(key.id));
    if (keys.length === 0) return [];
    const brought = await broughtAddOns(input.bringing ?? [], connectionId);
    const live = await liveAddOnsFor(deps.meta, manifest, connectionId);
    // Every column the version declares is there once it has run.
    const columnsMadeLater = new Map((manifest.requiredSchema?.tables ?? []).map((table) => [table.ref, new Set(table.columns.map((column) => column.ref))]));
    const planned = plannedPublicEndpointsFor(manifest, names, await access.viewFor(connectionId), { tablesMadeLater: true, columnsMadeLater }, [...live.filter((addOn) => !brought.some((other) => other.key === addOn.key)), ...brought]);
    return closesWithoutYes({ service: access.service, meta: deps.meta, connectionId, planned, keys });
  }

  async function publicAccessOf(
    manifest: Manifest,
    connectionId: string,
    names: Readonly<Record<string, string>>,
    actor: InstallActor,
    /** The app is installed on this connection: the check is an update's. */
    installed = false,
    /** The columns the install adds to a table it uses as it is, by short name: there once it runs. */
    columnsMadeLater: ReadonlyMap<string, ReadonlySet<string>> = new Map(),
    /**
     * The add-ons this install or update may itself bring (install, update or
     * connect), as the plan lists them. Their entries go on the app's key
     * under the same say, so the check shows them — before anything is
     * allowed, not after.
     */
    bringing: readonly AppAddOnRow[] = [],
  ) {
    if (manifest.kind !== 'app' || (manifest.publicAccess ?? []).length === 0) return undefined;
    const view = deps.publicAccess === undefined ? null : await deps.publicAccess.viewFor(connectionId);
    // With the entries of each add-on that is here for it: what its key may hold is theirs too, each said with its owner.
    const here = await liveAddOnsFor(deps.meta, manifest, connectionId);
    const brought = await broughtAddOns(bringing, connectionId);
    const planned = plannedPublicEndpointsFor(manifest, names, view, { tablesMadeLater: true, columnsMadeLater }, [...here.filter((addOn) => !brought.some((other) => other.key === addOn.key)), ...brought]);
    /*
     * An app already here (the check an update is shown): what its keys hold
     * already, what the update would give them, and what it would not make
     * again because the operator took that key back.
     */
    const onUpdate = new Map<string, 'held' | 'granted' | 'kept' | 'withheld'>();
    // A staff screen's key this version would open to anyone holding its link: a change to allow, like a new entry.
    const opensWithoutStaff = installed ? [...new Set((await keysOpenedWithoutStaff(deps.meta, manifest, connectionId)).map((k) => k.purpose))].sort() : undefined;
    /*
     * The phone app's key, for an app with a phone side that is already here:
     * `held` (it has one), `made` (the update would make one: a new key, for
     * a program, with what guests may already reach), `withheld` (the
     * operator took it back, so none is made). A change to allow, like a new entry.
     */
    let phoneKeyOnUpdate: 'held' | 'made' | 'withheld' | undefined;
    if (installed && deps.publicAccess !== undefined) {
      const at = Date.now();
      const here = new Set((await publicKeysRepo(deps.meta).listLiveDerived(connectionId, at)).map((k) => k.id));
      // This install's keys (and the app's keys made for no install): a key another copy's operator took back withholds nothing here.
      const install = await manifests.findInScope(manifest.key, connectionId);
      const own = install === null ? [] : (await publicKeysRepo(deps.meta).listManagedBy(manifest.key)).filter((k) => k.installId === null || k.installId === install.row.id);
      if (hasPhoneSide(manifest) && planned.length > 0) {
        const phones = own.filter((k) => phoneKey(k.kind));
        // One is made from the customer key: with that key taken back by the operator, none is.
        const customers = own.filter((k) => k.purpose === CUSTOMER_KEY_PURPOSE && pageKey(k.kind));
        const customerWithheld = customers.length > 0 && !customers.some((k) => here.has(k.id));
        phoneKeyOnUpdate = phones.some((k) => here.has(k.id)) ? 'held' : phones.some((k) => k.revokedAt !== null) || customerWithheld ? 'withheld' : 'made';
      }
      const stored = new Set((await publicEndpointsRepo(deps.meta).listByConnection(connectionId)).map((e) => e.ref));
      // Each entry is the one it was, whatever that is called until the update gives it its new name.
      const moves = await deps.publicAccess.service.movesFor({ connectionId, planned });
      for (const entry of planned) {
        const was = nameBefore(moves, entry.ref);
        // Every key of the purpose that stands for a visitor: the customer's, and a phone app's beside it.
        const live = own.filter((k) => k.purpose === entry.key && visitorKey(k.kind) && here.has(k.id));
        if (live.length === 0) {
          onUpdate.set(entry.ref, own.some((k) => k.purpose === entry.key) ? 'withheld' : 'granted');
          continue;
        }
        let holds = true;
        for (const k of live) {
          const held = await deps.publicAccess.service.heldByKey(connectionId, k.id);
          if (was === undefined || !entry.methods.every((m) => (held.get(was) ?? []).includes(m))) holds = false;
        }
        if (holds) {
          onUpdate.set(entry.ref, 'held');
          continue;
        }
        // A change to an entry its key holds that the key may not take: the entry stays as it is.
        const refused =
          was === entry.ref &&
          stored.has(entry.ref) &&
          entry.definition !== null &&
          (await deps.publicAccess.service.checkEndpoint({ connectionId, ref: entry.ref, definition: entry.definition })).issues.length > 0;
        onUpdate.set(entry.ref, refused ? 'kept' : 'granted');
      }
    }
    return {
      endpoints: planned.map(({ definition: _definition, ...entry }) => {
        const state = onUpdate.get(entry.ref);
        return state === undefined ? entry : { ...entry, onUpdate: state };
      }),
      ...(opensWithoutStaff === undefined ? {} : { opensWithoutStaff }),
      ...(phoneKeyOnUpdate === undefined ? {} : { phoneKey: phoneKeyOnUpdate }),
      warnings: await publicAccessWarnings(
        deps.meta,
        connectionId,
        deps.publicAccess?.origins ?? [],
        (manifest.publicAccess ?? []).some((entry) => entry.confirm !== undefined) || manifest.outbox !== undefined,
        { appKey: manifest.key, byLink: signsInByLink(manifest) },
        keepsMoney(manifest),
        // An app whose only entries open tables to forms serves nothing through the public API.
        planned.length > 0,
        confirmsTicks(manifest),
        deps.publicAccess?.reach,
      ),
      canGrant: await actor.can(PERMISSIONS.apiKeysManage),
    };
  }

  /**
   * A unique rule the plan would give a column that has rows already, which
   * two of them break: refused on the check, by name, before anything moves —
   * never a half-done update the database stops midway.
   */
  async function repeatedUniques(plan: InstallPlan, connectionId: string, manifest?: Manifest, dialect?: string): Promise<PlanProblem[]> {
    const target = deps.schemaTarget;
    if (target?.repeats === undefined) return [];
    const out: PlanProblem[] = [];
    for (const table of plan.tables ?? []) {
      const added = new Set(table.edits.flatMap((other) => (other.kind === 'add-column' ? [other.column] : [])));
      const declared = (manifest?.requiredSchema?.tables ?? []).find((candidate) => candidate.ref === table.ref)?.columns ?? [];
      // A column the update adds with a default holds that one value in every row (MySQL gives a `now` time column none).
      const filled = (column: string) => {
        const value = declared.find((candidate) => candidate.ref === column)?.default;
        return value !== undefined && !(value === 'now' && dialect === 'mysql');
      };
      for (const edit of table.edits) {
        if (edit.kind !== 'add-unique') continue;
        const columns = [...(edit.with ?? []), edit.column];
        // A column the same update adds empty stays empty in every row: nothing there can repeat.
        if (columns.some((column) => added.has(column) && !filled(column))) continue;
        // One it adds filled is the same in every row: the rows repeat where the rest of the set does.
        if (!(await target.repeats(connectionId, table.table, columns.filter((column) => !added.has(column))))) continue;
        out.push({
          code: 'UNIQUE_DUPLICATES',
          table: table.ref,
          column: edit.column,
          message:
            edit.name !== undefined
              ? `"${table.table}" may hold the same ${columns.join(', ')} only once, and rows already there do. Make them differ, then check again.`
              : `"${table.table}.${edit.column}" may hold no value twice${edit.with === undefined ? '' : ` for the same ${edit.with.join(', ')}`}, ` +
                'and rows already there do. Make them differ, then check again.',
        });
      }
    }
    return out;
  }

  /**
   * A link the plan would give a column that has rows already, one of which
   * points at a row that is not there: refused on the check, by name, before
   * anything moves — never an update the database stops midway.
   */
  async function orphanedLinks(plan: InstallPlan, connectionId: string, manifest: Manifest | undefined, existing: readonly ExistingTable[]): Promise<PlanProblem[]> {
    const target = deps.schemaTarget;
    if (target?.orphans === undefined) return [];
    const out: PlanProblem[] = [];
    for (const table of plan.tables ?? []) {
      for (const edit of table.edits) {
        if (edit.kind !== 'add-link') continue;
        const to = (plan.tables ?? []).find((candidate) => candidate.ref === edit.to);
        const real = to?.table ?? edit.to;
        // A table this same update makes (new, or made afresh once the one there is moved aside) has no rows yet: any value points at nothing.
        const fresh = to?.action === 'create' || to?.action === 'rename-existing';
        // The key the foreign key will name: the live table's own (a host table's need not be `id`), as `linkColumnFor` reads it.
        const liveKey = existing.find((candidate) => candidate.ref === real)?.columns.filter((column) => column.isPrimaryKey === true) ?? [];
        const key = liveKey.length === 1 ? liveKey[0]!.ref : ((manifest?.requiredSchema?.tables ?? []).find((candidate) => candidate.ref === edit.to)?.columns.find((column) => column.role === 'pk')?.ref ?? 'id');
        const broken = fresh && target.count !== undefined ? (await target.count(connectionId, table.table, { kind: 'not-null', column: edit.column })) > 0 : await target.orphans(connectionId, table.table, edit.column, real, key);
        if (!broken) continue;
        out.push({
          code: 'LINK_ORPHANS',
          table: table.ref,
          column: edit.column,
          message: `"${table.table}.${edit.column}" is to link to "${to?.table ?? edit.to}", and rows already there name one that does not exist. Point them at a row that does, or empty them, then check again.`,
        });
      }
    }
    return out;
  }

  /** A total an update brings that some row already there would drop out of: refused on the check, before anything moves. */
  async function emptyTotals(plan: InstallPlan, connectionId: string, manifest: Manifest, before: Manifest, existing: readonly ExistingTable[], made: ReadonlySet<string>): Promise<PlanProblem[]> {
    return totalsOnEmpty(
      plan,
      made,
      manifest,
      before,
      (table, column) => {
        const found = existing.find((candidate) => candidate.ref === table)?.columns.find((candidate) => candidate.ref === column);
        return found === undefined ? null : { mayBeEmpty: found.nullable !== false, hasDefault: found.hasDefault !== false };
      },
      async (table, column) => (await deps.schemaTarget?.count?.(connectionId, table, { kind: 'null', column })) ?? 0,
    );
  }

  /** A page's hand-written form or Overview layout, checked against the manifest itself. */
  function pageConfigProblems(manifest: Manifest): PlanProblem[] {
    return pagePlanProblems(manifest).map((problem) => ({ code: 'PAGE_FORM_INVALID' as const, table: problem.page, message: problem.message }));
  }

  /**
   * The app's page addresses other pages hold on this database: another app's
   * page is refused; the operator's own, a generated one or an orphan is a
   * choice (`clashes`), refused until it is answered. And what a page saved
   * from a dashboard, or its views, carries that cannot be read here.
   */
  async function slugProblems(manifest: Manifest, connectionId: string, choices?: Readonly<Record<string, PageChoice>>): Promise<{ problems: PlanProblem[]; clashes: PageClash[] }> {
    if (!ownsBlocks(manifest)) return { problems: [], clashes: [] };
    // The install on this database: its own pages are not a clash.
    const current = (await manifests.findInScope(manifest.key, connectionId)) ?? undefined;
    const { clashes, problems } = await planPageSlugs(deps.meta, manifest, connectionId, current?.row.id ?? '', choices);
    const saved = envelopePlanProblems(manifest).map((problem) => ({ code: 'PAGE_ENVELOPE_INVALID' as const, table: problem.page, message: problem.message }));
    return { problems: [...problems, ...saved], clashes };
  }

  /**
   * An add-on switched on while the app was being updated, and too old for
   * the people the new version hands it: off again. The check before the
   * update saw it off, and the switch still read the old version.
   */
  async function offUnreached(actor: InstallActor, app: string, hostInstall: string): Promise<void> {
    const host = await manifests.findById(hostInstall);
    for (const one of await manifests.attachedToHost(app, hostInstall)) {
      if (one.row.kind !== 'add-on' || !one.attachments.some((link) => link.attachedTo === app && link.hostInstall === hostInstall && link.disabledAt === null)) continue;
      const refused = switchOnRefusal(one, host);
      if (refused === null) continue;
      await manifests.setAttachmentEnabled(one.row.id, { key: app, hostInstall }, false);
      await auditRepo(deps.meta).append({
        actorKind: actor.kind ?? 'user',
        actorId: actor.id,
        actorLabel: actor.label,
        category: 'add-on',
        action: 'add-on.disabled',
        changes: { after: { key: one.row.manifestKey, attachedTo: app, reason: refused.message } },
      });
    }
  }

  /** The entries an app's key was not given, each with why: audited, as what it was given is. */
  async function auditLeftOut(actor: InstallActor, app: string, connectionId: string, userId: string | null, skipped: readonly { ref: string; reason: string }[], addOn?: string) {
    if (skipped.length === 0) return;
    await auditRepo(deps.meta).append({
      actorKind: actor.kind ?? 'user',
      actorId: userId,
      actorLabel: actor.label,
      category: 'system',
      action: 'public-key.left-out',
      changes: { after: { connectionId, app, ...(addOn === undefined ? {} : { addOn }), skipped: skipped.map(({ ref, reason }) => ({ ref, reason })) } },
    });
  }

  /**
   * The audit row, and the resolver forgetting the key, for each change to an
   * app's public access the moment it is written — so a step after it that
   * fails (and an update swallows) cannot leave a grant nobody was told of.
   */
  function publicAccessRecorder(actor: InstallActor, app: string, connectionId: string, userId: string | null) {
    const by = { actorKind: actor.kind ?? ('user' as const), actorId: userId, actorLabel: actor.label, category: 'system' as const };
    const audit = async (action: string, changes: Record<string, unknown>) => {
      await auditRepo(deps.meta).append({ ...by, action, changes });
    };
    return async (change: PublicAccessCommit): Promise<void> => {
      if (change.kind === 'endpoint') {
        await audit('public-endpoint.save', { after: { connectionId, ref: change.ref, app } });
        // Allowed by the operator on the update's check: what the keys using it now see and do more, said on its own.
        if (change.widened !== undefined) await audit('public-endpoint.widen', { after: { connectionId, ref: change.ref, app, ...change.widened } });
        return;
      }
      deps.publicAccess?.invalidateKey?.(change.keyId);
      const key = { keyId: change.keyId, connectionId, app, purpose: change.purpose };
      switch (change.kind) {
        case 'key':
          await audit('public-key.create', { after: { ...key, access: change.access } });
          return;
        case 'grant':
        case 'withdraw':
          if (change.kind === 'grant' && change.gained.length > 0) await audit('public-key.grant', { after: { ...key, granted: change.gained } });
          if (change.lost.length > 0) await audit('public-key.withdraw', { after: { ...key, withdrawn: change.lost } });
          return;
        case 'revoke':
          await audit('public-key.revoke', { before: key });
          return;
        case 'rebind':
          await audit('public-key.rebind', { after: { ...key, requiresStaff: change.requiresStaff, enabledBy: change.enabledBy } });
          return;
      }
    };
  }

  /**
   * THE APP'S ENDPOINTS AND ITS BROWSER KEYS, made or settled for one install
   * as its manifest declares them. An install and an update reach it through
   * {@link writePages}, after the tables exist; a person allowing a folder
   * app's access on its settings page reaches it alone
   * ({@link allowFolderAccess}), with nothing else of the app touched.
   */
  async function settlePublicAccess(input: {
    actor: InstallActor;
    manifest: Manifest;
    install: InstallAddress;
    connectionId: string | null;
    userId: string | null;
    names?: Readonly<Record<string, string>> | undefined;
    /** A key the operator took back is made again: an install, or a person's new yes. An update never does. */
    afresh: boolean;
    /** `true` when what the manifest adds was allowed, else why it is left out. */
    grant: true | { refusal: string };
    /** The operator's own folder: an entry its key holds may show more (see `writePages`). */
    ownFolder: boolean;
    wider?: ReadonlyMap<string, readonly string[]> | undefined;
  }): Promise<Omit<Awaited<ReturnType<typeof installPublicAccess>>, 'changedKeys'> | undefined> {
    const { actor, manifest, install, connectionId, userId, names, grant, ownFolder, wider } = input;
    let made: Omit<Awaited<ReturnType<typeof installPublicAccess>>, 'changedKeys'> | undefined;
    if (connectionId === null || deps.publicAccess === undefined) return undefined;
    const view = await deps.publicAccess.viewFor(connectionId);
    if (view !== null && (manifest.publicAccess ?? []).length > 0) {
      // Each of the app's keys is made once: the public side's, and a kiosk's.
      const at = Date.now();
      const own = await publicKeysRepo(deps.meta).listManagedBy(manifest.key, install.id);
      const fresh = own.filter((k) => k.revokedAt === null && (k.expiresAt === null || k.expiresAt > at));
      const live = fresh.filter((k) => pageKey(k.kind));
      // The phone app's key: a key of its own kind beside the customer key, settled with it.
      const phoneKeys = own.filter((k) => phoneKey(k.kind));
      // An add-on has no `customer` key of its own: its one key is its link's.
      const declaredPurposes = [...(manifest.kind === 'app' ? [CUSTOMER_KEY_PURPOSE] : []), ...Object.keys(manifest.publicKeys ?? {})];
      const livePurposes = new Set(declaredPurposes.filter((purpose) => live.some((k) => k.purpose === purpose)));
      // An install starts afresh; an update never makes again a key the operator took back.
      const withheld = new Set(input.afresh ? [] : declaredPurposes.filter((purpose) => !livePurposes.has(purpose) && own.some((k) => k.purpose === purpose)));
      const tableNames = names ?? (await appTablesRepo(deps.meta).realNames(connectionId, manifest.key));
      // The live keys on this connection of each purpose this version still declares: given what it adds, once allowed.
      const here = new Set((await publicKeysRepo(deps.meta).listLiveDerived(connectionId, at)).map((k) => k.id));
      const liveKeys = new Map<string, string[]>();
      for (const purpose of livePurposes) liveKeys.set(purpose, live.filter((k) => k.purpose === purpose && here.has(k.id)).map((k) => k.id));
      const phoneLive = phoneKeys.filter((k) => fresh.includes(k) && here.has(k.id)).map((k) => k.id);
      if (phoneLive.length > 0) liveKeys.set(CUSTOMER_KEY_PURPOSE, [...(liveKeys.get(CUSTOMER_KEY_PURPOSE) ?? []), ...phoneLive]);
      const phone = {
        live: phoneLive.length > 0,
        // An install starts afresh; an update never makes again a key the operator took back
        // (revoked). One a version ended when it dropped the phone side is not that.
        withheld: !input.afresh && phoneLive.length === 0 && phoneKeys.some((k) => k.revokedAt !== null),
        customerKeyId: live.find((k) => k.purpose === CUSTOMER_KEY_PURPOSE && here.has(k.id))?.id ?? null,
      };
      const record = publicAccessRecorder(actor, manifest.key, connectionId, userId);
      try {
        const { changedKeys, ...reply } = await installPublicAccess({
          service: deps.publicAccess.service,
          meta: deps.meta,
          crypto: deps.publicAccess.crypto,
          manifest,
          install,
          connectionId,
          names: tableNames,
          view,
          appName: manifest.name,
          actorId: userId,
          livePurposes,
          withheld,
          liveKeys,
          phone,
          grant: grant === true,
          ...(grant === true ? {} : { refusal: grant.refusal }),
          ...(ownFolder && grant === true ? { ownFolder: true } : {}),
          ...(wider === undefined || wider.size === 0 ? {} : { wider }),
          onCommitted: record,
          // The add-ons that are here for the app: their entries go on its key under the same say.
          ...(manifest.kind === 'app' ? { addOns: await liveAddOnsFor(deps.meta, manifest, connectionId) } : {}),
        });
        made = reply;
        await auditLeftOut(actor, manifest.key, connectionId, userId, reply.skipped);
        /*
         * A staff screen's key the version turns into a shared link's: its
         * token would open what it reads with no sign-in. Unbound only on
         * the operator's explicit say (the check lists it), and only once
         * it holds exactly what the version declares; otherwise it stays
         * bound, which fails closed.
         */
        if (grant === true) {
          for (const { keyId, purpose } of await keysOpenedWithoutStaff(deps.meta, manifest, connectionId)) {
            if (!changedKeys.some((c) => c.keyId === keyId && c.settled)) continue;
            await publicKeysRepo(deps.meta).setBinding(keyId, { requiresStaff: null, enabledBy: null });
            await record({ kind: 'rebind', keyId, purpose, requiresStaff: null, enabledBy: null });
          }
        }
      } finally {
        deps.publicAccess.onChange?.();
      }
    }
    return made;
  }

  /**
   * Write the manifest's pages, then tell open dashboards the nav moved.
   *
   * AFTER the row is recorded, because every page is tied to it — and a
   * failure here is logged and reported rather than thrown: the app IS
   * installed by then, and unwinding a working install because one of its
   * pages could not be written would be the worse outcome.
   */
  async function writePages(
    actor: InstallActor,
    host: InstallHost,
    manifest: Manifest,
    manifestRowId: string,
    connectionId: string | null,
    userId: string | null,
    /**
     * An INSTALL passes true: its row is still `installing` and not served, so
     * a page that cannot be written stops the install at the `pages` stage
     *, resumable, instead of being logged and forgotten. An
     * update keeps the old rule until its own rework: the app is live, and
     * unwinding a working version over one page would be worse.
     */
    strict = false,
    names?: Readonly<Record<string, string>>,
    /** Make (install) or refresh (update) the app's public endpoints and key. */
    publicAccess = false,
    /**
     * An update's say on what its version adds to the app's public access:
     * `true` when the operator allowed it (the app's live keys gain it, a new
     * key is made), else the reason it is left out.
     */
    grant: true | { refusal: string } = true,
    /**
     * The manifest is the operator's own, edited in their project folder under
     * `adminium dev` or the Designer: an entry that now shows more, or is
     * reached another way, takes effect. An update of a published app never
     * passes this: there a widening is not the operator's to allow.
     */
    ownFolder = false,
    /**
     * A part that cannot be written stops the caller instead of being logged:
     * an install (`strict`), and an update, whose unfinished work is then
     * finished by running it again. `strict` alone says an install's other
     * ways (a key the operator took back is made again).
     */
    refuse = strict,
    /** The check's answers for the app's page addresses that pages here already have. */
    pageChoices?: Readonly<Record<string, PageChoice>>,
    /** The endpoints the operator allowed this update to widen for the keys already using them (`publicWider`). */
    wider?: ReadonlyMap<string, readonly string[]>,
    /** The roles the installer unticked on the check: not given the app's refund right (`payments:@:refund`). */
    refundsUnticked?: readonly string[],
    /** An install's answer on the app's label rights (`writeManifestRoles`); undefined when nothing asked. */
    shippingUnticked?: readonly { role: string; action: ShippingAction }[],
    /** A first install that got no answer on those rights: it gives none of them. An update never sets this. */
    shippingUnanswered = false,
  ): Promise<
    | {
        pages: MaterialiseResult;
        rules: RulesResult | undefined;
        roles: RolesResult | undefined;
        publicAccess: Omit<Awaited<ReturnType<typeof installPublicAccess>>, 'changedKeys'> | undefined;
        outbox: OutboxResult | undefined;
        /** The app's documents as the install or update left them; absent when none were made here. */
        documents?: AppProfilesResult | undefined;
      }
    | undefined
  > {
    try {
      // Everything below belongs to this install: its roles, outbox, rules and keys are never another install's of the key.
      const installRow = await manifests.findById(manifestRowId);
      const install = installRow === null ? { id: manifestRowId, key: manifest.key, slug: '' } : addressOf(installRow);
      // The rules first: a page generated now reads them (a list of allowed
      // values becomes a dropdown).
      const rules =
        connectionId === null
          ? undefined
          : await writeManifestRules({ meta: deps.meta, manifest, connectionId, createdBy: userId, refuse });
      if (rules !== undefined && rules.skipped.length > 0) {
        host.log.info({ skipped: rules.skipped, app: manifest.key }, 'app rules skipped');
      }
      const result = await materialiseManifestPages({
        meta: deps.meta,
        manifest,
        manifestRowId,
        connectionId,
        createdBy: userId,
        ...(names === undefined ? {} : { names }),
        ...(pageChoices === undefined ? {} : { choices: pageChoices }),
        strict: refuse,
      });
      // A page given the form Adminium makes, rather than the one it declared,
      // is said in the reply and in the log: never a field silently gone.
      if (result.warnings.length > 0) {
        host.log.warn({ warnings: result.warnings, app: manifest.key }, 'app pages written with warnings');
      }
      if (
        host.publish !== undefined &&
        result.created.length + result.recomposed.length > 0
      ) {
        host.publish('config-changed', 'config-changed', {
          ...(connectionId === null ? {} : { connectionId }),
          configVersion: await pagesRepo(deps.meta).configVersion(),
        });
      }
      // The roles last: their grants point at the tables and at these pages.
      const rolesBefore = manifest.kind === 'add-on' ? (await rolesRepo(deps.meta).listForInstall(install.id)).length : -1;
      const roles =
        connectionId === null
          ? undefined
          : await writeManifestRoles({
              meta: deps.meta,
              manifest,
              install,
              connectionId,
              names: names ?? (await appTablesRepo(deps.meta).realNames(connectionId, manifest.key)),
              ...(refundsUnticked === undefined ? {} : { refundsUnticked }),
              ...(shippingUnticked === undefined ? {} : { shippingUnticked }),
              ...(shippingUnanswered ? { shippingUnanswered } : {}),
            });
      // What the app's roles hold of the tables of the add-ons that are here for it: written with the roles, taken back for any that is not.
      const roleTables = connectionId === null || manifest.kind !== 'app' ? [] : await settleRoleTables({ meta: deps.meta, app: manifest, connectionId, live: await liveAddOnsFor(deps.meta, manifest, connectionId) });
      /*
       * WHOEVER INSTALLS AN ADD-ON HOLDS ITS FIRST ROLE. An add-on's pages and
       * tables are seen only by its own roles, so without this the person who
       * just installed it would see nothing of it (and nobody would be there
       * for the notices it sends). Once: on the install that made the roles,
       * never on an update, a reinstall over roles that were kept, or with
       * nobody behind the install.
       */
      if (rolesBefore === 0 && (roles?.created.length ?? 0) > 0 && userId !== null && ownsBlocks(manifest)) {
        const first = manifest.roles?.[0];
        const role = first === undefined ? null : await rolesRepo(deps.meta).findBySlug(roleSlugFor(manifest.key, first.key, install.slug));
        if (role !== null) {
          await rolesRepo(deps.meta).assignToUser(userId, role.id, userId);
          await auditRepo(deps.meta).append({
            actorKind: actor.kind ?? 'user',
            actorId: actor.id,
            actorLabel: actor.label,
            category: 'rbac',
            action: 'user.role.assign',
            changes: { after: { userId, roleId: role.id, roleSlug: role.slug, because: `installed "${manifest.key}"` } },
          });
        }
      }
      // The emails it sends: the outbox over its tables, and its templates.
      const outbox =
        connectionId === null || manifestRowId === null
          ? undefined
          : await (async () => {
              const realNames = names ?? (await appTablesRepo(deps.meta).realNames(connectionId, manifest.key));
              const model = await deps.publicAccess?.viewFor(connectionId);
              const realId = (ref: string) => {
                const real = realNames[ref] ?? ref;
                return (model === null || model === undefined ? null : tableIdOrNull(model.model, real)) ?? real;
              };
              // With the live model, a table the outbox names that is not there is refused by name.
              const exists =
                model === null || model === undefined ? undefined : (id: string) => model.model.tables.some((table) => table.id === id);
              // The files its mails carry: from the app's own files, kept in the Files library.
              const packageFiles = deps.library === undefined ? undefined : libraryFiles(deps.meta, deps.library, async (path) => (await files.readVerifiedFile(manifest.key, manifest.version, path)).bytes, userId);
              return installOutbox({ meta: deps.meta, manifest, install, connectionId, realId, exists, packageFiles });
            })();
      /*
       * The documents its rows print: a profile per shape profile of each
       * table built on an add-on's shape, and per entry of its own
       * `documents`, owned by the app. An update changes them in place; one
       * that cannot be made (its add-on is not here) is said, never half-made.
       */
      let documents: AppProfilesResult | undefined;
      if (connectionId !== null && ownsBlocks(manifest)) {
        documents = await installAppDocuments({
          meta: deps.meta,
          manifest,
          connectionId,
          view: (await deps.publicAccess?.viewFor(connectionId)) ?? null,
          names: names ?? (await appTablesRepo(deps.meta).realNames(connectionId, manifest.key)),
          runtime: deps.addOnRuntime ?? (() => null),
          createdBy: userId,
        });
        if (documents.skipped.length > 0) {
          host.log.info({ skipped: documents.skipped, app: manifest.key }, 'app document profiles skipped');
        }
        if (documents.waiting.length > 0) {
          host.log.info({ waiting: documents.waiting, app: manifest.key }, 'app documents wait for an add-on update');
        }
      }
      // What the owner fills in after the install: gathered from each part below, handed over once at the end.
      const afterInstall: AfterInstallItem[] = [];
      /*
       * The rules it ships: bound to the real tables and roles made above, checked whole, and stored as
       * the manifest's own. After the tables, the roles, the emails and the documents; before the guests.
       */
      if (connectionId !== null && ownsBlocks(manifest)) {
        const view = (await deps.publicAccess?.viewFor(connectionId)) ?? null;
        if (view !== null) {
          const realNames = names ?? (await appTablesRepo(deps.meta).realNames(connectionId, manifest.key));
          const shippedRules = await installAutomations({
            meta: deps.meta,
            manifest,
            install,
            connectionId,
            view,
            realId: (ref) => tableIdOrNull(view.model, realNames[ref] ?? ref) ?? ref,
            sampleTables: await sampleTablesOf(manifest, async (path) => (await files.readVerifiedFile(manifest.key, manifest.version, path)).bytes),
          });
          if (shippedRules !== undefined) {
            if (shippedRules.kept.length > 0) host.log.info({ kept: shippedRules.kept, app: manifest.key }, 'shipped rules the owner changed were left as they are');
            afterInstall.push(...shippedRules.afterInstall);
            await announceRulesChanged(deps.meta);
          }
        }
      }
      /*
       * What only a file made on an Adminium carries: its report documents, invoice layouts, scheduled
       * reports and payments, after its pages (a schedule reports on one). Then where its documents
       * are mailed, which the owner chooses.
       */
      if (connectionId !== null && manifestRowId !== null && manifest.kind === 'app') {
        const view = (await deps.publicAccess?.viewFor(connectionId)) ?? null;
        const realNames = names ?? (await appTablesRepo(deps.meta).realNames(connectionId, manifest.key));
        const realId = (ref: string) => (view === null ? null : tableIdOrNull(view.model, realNames[ref] ?? ref));
        const connection = await deps.meta.db.selectFrom('adminium_connections').select('timezone').where('id', '=', connectionId).executeTakeFirst();
        const saved = await installSavedParts({
          meta: deps.meta,
          manifest,
          manifestId: manifestRowId,
          connectionId,
          realId,
          timezone: connection?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
          createdBy: userId,
          // An app's payables are checked against the tables as Adminium now reads them.
          model: view?.model ?? null,
          // The pictures a report or layout body keeps as files of the package.
          readPackageFile: async (path: string) => (await files.readVerifiedFile(manifest.key, manifest.version, path)).bytes,
        });
        if (saved !== undefined) {
          if (saved.kept.length > 0 || saved.skipped.length > 0) host.log.info({ kept: saved.kept, skipped: saved.skipped, app: manifest.key }, 'saved parts left as they are');
          afterInstall.push(...saved.afterInstall);
          for (const wider of saved.recordBy) {
            await auditRepo(deps.meta).append({
              actorKind: actor.kind ?? 'user',
              actorId: userId,
              actorLabel: actor.label,
              category: 'payments',
              action: 'payments.payable.record-by-widened',
              changes: { after: { connectionId, app: manifest.key, version: manifest.version, ...wider } },
            });
          }
        }
        afterInstall.push(...deliveryItems(manifest, await documentProfilesRepo(deps.meta).listOwnedBy(connectionId, manifest.key), realId));
      }
      // A mail's sender and a role's console permission: never installed from a file saved from a database, chosen by the owner.
      afterInstall.push(...plannedAfterInstallOfSenders(manifest), ...plannedAfterInstallOfRoles(manifest));
      if (connectionId !== null && manifestRowId !== null) await recordAfterInstall(deps.meta, { manifestId: manifestRowId, appKey: manifest.key }, afterInstall);
      // Guests last: the endpoints read tables that must exist, and the key is made from them.
      const made = publicAccess ? await settlePublicAccess({ actor, manifest, install, connectionId, userId, names, afresh: strict, grant, ownFolder, wider }) : undefined;
      return { pages: result, rules, roles: roles === undefined || roleTables.length === 0 ? roles : { ...roles, tables: roleTables }, publicAccess: made, outbox, documents };
    } catch (error) {
      if (refuse) throw error;
      host.log.warn({ err: error, manifestRowId }, 'app installed, but its pages were not written');
      return undefined;
    }
  }

  /**
   * Records the tables a checked plan makes and takes, BEFORE any is made: a
   * table to create as `pending` (it becomes `created` the moment it exists),
   * one it takes as `adopted`, one it uses with another app as `shared`.
   * Answers the record id of each table still to be made, by its ref.
   */
  async function recordTables(input: {
    key: string;
    manifest: Manifest;
    rowId: string;
    connectionId: string;
    checked: { plan: InstallPlan; shapeRecords: ReadonlyMap<string, { builtOn: string; shapeColumns: string[] }> };
    prefix: string | null;
  }): Promise<Map<string, string>> {
    const { key, manifest, rowId, connectionId, checked, prefix } = input;
    const records = appTablesRepo(deps.meta);
    const pending = new Map<string, string>();
    for (const table of checked.plan.create) {
      // Owned: the live read a moment ago did not find it.
      const record = await records.record({
        appKey: key,
        manifestId: rowId,
        connectionId,
        ref: table.ref,
        ...recordedName(table.table ?? table.ref),
        owned: true,
        state: 'pending',
        prefix,
        // The shape it is declared with, so another app can find it to share; none clears an old one.
        shape: tableShapeOf(manifest, table.ref),
        module: tableModuleOf(manifest, table.ref),
        ...shapeRecordOf(checked.shapeRecords, table.ref),
      });
      pending.set(table.ref, record.id);
    }
    for (const table of checked.plan.reuse) {
      const shared = checked.plan.tables?.find((t) => t.ref === table.ref)?.action === 'share';
      await records.record({
        appKey: key,
        manifestId: rowId,
        connectionId,
        ref: table.ref,
        ...recordedName(table.table ?? table.ref),
        owned: false,
        state: shared ? 'shared' : 'adopted',
        prefix,
        shape: tableShapeOf(manifest, table.ref),
        module: tableModuleOf(manifest, table.ref),
        ...shapeRecordOf(checked.shapeRecords, table.ref),
      });
    }
    return pending;
  }

  /**
   * Create the tables a manifest needs on one connection, or refuse.
   *
   * Shared by install and update so the two cannot disagree about what an app
   * may do to a database. The plan is RECOMPUTED here rather than taken from a
   * request: a client-supplied plan is a client-supplied list of tables to
   * create, and the preview route exists to be read, not to be replayed.
   *
   * @param verb How a refusal describes the attempt: `installed` or `updated`.
   */
  async function createTables(
    key: string,
    manifest: Manifest,
    connectionId: string,
    verb: 'installed' | 'updated',
    opts: { superAdmin: boolean; createdBy: string | null },
    expectedChecksum?: string,
    answers: InstallAnswers = {},
    addOnRows?: readonly AppAddOnRow[],
  ): Promise<{ created: string[]; reused: string[]; names: Record<string, string>; stillRequired: { table: string; column: string }[] }> {
    const checked = await checkedPlan(key, manifest, connectionId, verb, expectedChecksum, answers, addOnRows);
    const applied = await applyTables(checked, manifest, connectionId, opts);
    // Record what an update found and made, the same way an install does.
    const records = appTablesRepo(deps.meta);
    const row = (await manifests.findInScope(key, connectionId)) ?? undefined;
    for (const table of checked.plan.tables ?? []) {
      await records.record({
        appKey: key,
        manifestId: row?.row.id ?? null,
        connectionId,
        ref: table.ref,
        ...recordedName(table.table),
        owned: table.action === 'create' || table.action === 'rename-existing',
        // A table this app shares stays shared on an update: never taken for one it adopted.
        state: table.action === 'share' || table.class === 'shared' ? 'shared' : table.action === 'reuse' ? 'adopted' : 'created',
        // The shape it is declared with, so another app can find it to share; none clears one a version dropped.
        shape: tableShapeOf(manifest, table.ref),
        module: tableModuleOf(manifest, table.ref),
        ...shapeRecordOf(checked.shapeRecords, table.ref),
      });
    }
    const stillRequired = (checked.plan.tables ?? []).flatMap((table) => (table.stillRequired ?? []).map((column) => ({ table: table.ref, column })));
    return { ...applied, names: checked.plan.names ?? {}, stillRequired };
  }

  /**
   * Make the tables a checked plan describes, in the only order that works:
   *
   *   1. rename a stranger's table out of the way (the schema editor's own
   *      rename, so its pages and rules follow it);
   *   2. change the columns the tables the app reuses already have — a key
   *      made to number itself, a column widened, enum values added —
   *      through the schema editor's narrow doors;
   *   3. create the app's tables under their REAL names, foreign keys pointing
   *      at real names too;
   *   4. the rest of the check step's edits to the tables the app reuses: the
   *      columns it adds (a link among them may point at a table step 3
   *      made), and the unique sets and indexes, which may name one of them.
   *
   * Step 2 comes BEFORE the new tables: MySQL refuses to change a column a
   * foreign key points at ("Cannot change column 'id': used in a foreign key
   * constraint"), so a reused key made to number itself after a new table
   * linked to it stopped every such install halfway. Only a change to a
   * column already there goes early: a set over a column the same update
   * adds, made before that column, is refused and stops the update.
   *
   * `onCreated` is told each table's SHORT name as it is created.
   * `afterRenames` runs between steps 1 and 2: a record naming the app's own
   * table must be written AFTER the rename, whose repair rewrites every record
   * naming the old name — the app's own pending record included, which would
   * then name the stranger's table it had just moved aside.
   */
  async function applyTables(
    checked: { plan: InstallPlan; existing: ExistingTable[]; target: AppSchemaTarget },
    manifest: Manifest,
    connectionId: string,
    opts: { superAdmin: boolean; createdBy: string | null },
    hooks: { afterRenames?: () => Promise<void>; onCreated?: (ref: string) => Promise<void> } = {},
  ): Promise<{ created: string[]; reused: string[] }> {
    const { plan, target } = checked;
    const tables = plan.tables ?? [];
    const idOf = (model: DatabaseModel, name: string): string => tableIdIn(model, name);

    const renames = tables.filter((t) => t.action === 'rename-existing' && t.renameExistingTo !== undefined);
    if (renames.length > 0) {
      await target.edit(
        connectionId,
        (model) => ({
          renames: {
            tables: renames.map((t) => ({ from: idOf(model, t.table), to: t.renameExistingTo! })),
            columns: [],
          },
        }),
        opts,
      );
    }
    await hooks.afterRenames?.();

    // Real names for the DDL: the plan's tables, and every internal FK.
    const names = plan.names ?? {};
    const refOf = new Map(Object.entries(names).map(([ref, real]) => [real, ref]));
    // What a ledger needs of its tables — the receipt key, the indexes its rows are read by — is made as a declared set is.
    // So is an index on each link a total goes over, on the tables made here; one that is there already gets it afterwards (`indexTotalLinks`).
    const derived = [...ledgerIndexes(manifest), ...totalLinksWithoutIndex(manifest).map((link) => ({ table: link.table, columns: [link.column], unique: false }))];
    const setsOf = (ref: string, unique: boolean) => derived.filter((index) => index.table === ref && index.unique === unique).map((index) => index.columns);
    const realTables = (manifest.requiredSchema?.tables ?? []).map((table) => ({
      ...table,
      ...(setsOf(table.ref, true).length === 0 ? {} : { unique: [...(table.unique ?? []), ...setsOf(table.ref, true)] }),
      ...(setsOf(table.ref, false).length === 0 ? {} : { indexes: [...(table.indexes ?? []), ...setsOf(table.ref, false)] }),
      ref: names[table.ref] ?? realTableName(table, null),
      columns: table.columns.map((column) =>
        column.type === 'fk' && column.references !== undefined && names[column.references] !== undefined
          ? { ...column, references: names[column.references]! }
          : column,
      ),
    }));
    const realPlan: InstallPlan = {
      ...plan,
      create: plan.create.map((t) => ({ ...t, ref: t.table ?? t.ref })),
      reuse: plan.reuse.map((t) => ({ ...t, ref: t.table ?? t.ref })),
    };
    const realManifest = {
      ...manifest,
      requiredSchema: { ...(manifest.requiredSchema ?? { tables: [] }), tables: realTables },
    } as Manifest;
    const reused = tables.filter((t) => t.action === 'reuse' || t.action === 'share');
    const editsWhere = (keep: (kind: InstallTablePlan['edits'][number]['kind']) => boolean): InstallTablePlan[] =>
      reused
        .map((t) => ({ ...t, edits: t.edits.filter((edit) => keep(edit.kind)) }))
        .filter((t) => t.edits.length > 0);

    /*
     * The live read the plan was made from still holds a table moved aside
     * under its OLD name — the name the app's own new table now takes. Left
     * so, a new table's link to the app's table would point at the moved
     * table's key column (a column the app's table does not have).
     */
    const movedTo = new Map(renames.map((t) => [t.table, t.renameExistingTo!]));
    let existing = checked.existing.map((table) => {
      const to = movedTo.get(table.ref);
      return to === undefined ? table : { ...table, ref: to };
    });
    const altered = editsWhere(changesExistingColumn);
    if (altered.length > 0) {
      await target.edit(connectionId, (model) => editBodyFor(altered, manifest, model, idOf, plan.names ?? {}), opts);
      // A new table's link takes the key's type as the database has it NOW.
      const fresh = await target.read(connectionId, new Set(altered.map((t) => t.table)));
      existing = existing.map((table) => fresh.tables.find((t) => t.ref === table.ref) ?? table);
    }

    const applied = await target.apply(realPlan, realManifest, connectionId, existing, async (real) => {
      await hooks.onCreated?.(refOf.get(real) ?? real);
    });

    const extended = editsWhere((kind) => !changesExistingColumn(kind));
    if (extended.length > 0) {
      await target.edit(connectionId, (model) => editBodyFor(extended, manifest, model, idOf, plan.names ?? {}), opts);
    }
    if (reused.length > 0) await deps.indexTotalLinks?.(connectionId);
    return applied;
  }

  /**
   * The plan for one connection, re-made from the live database, or the
   * refusal that stops the install BEFORE anything is written.
   */
  async function checkedPlan(
    key: string,
    manifest: Manifest,
    connectionId: string,
    verb: 'installed' | 'updated',
    expectedChecksum?: string,
    answers: InstallAnswers = {},
    addOnRows?: readonly AppAddOnRow[],
    /** The install an update moves: it is no other copy of the key. */
    updating?: string,
  ): Promise<{
    plan: InstallPlan;
    existing: ExistingTable[];
    target: AppSchemaTarget;
    shapeRecords: Map<string, { builtOn: string; shapeColumns: string[] }>;
  }> {
    if (deps.schemaTarget === undefined) {
      throw new ValidationFailedError(
        `"${key}" needs tables, and this server has no connection layer to create them in.`,
        { reason: 'DDL_UNAVAILABLE' },
      );
    }

    // An update's plan is the install it moves: on this database, the one of this key.
    const moving = updating ?? (verb === 'updated' ? (await manifests.findInScope(key, connectionId))?.row.id : undefined);
    const { plan, dto, existing, shapeRecords } = await planFor(manifest, connectionId, answers, addOnRows, moving);
    /*
     * THE PLAN THE OPERATOR SAW, OR NONE. Re-planned from the live database a
     * moment ago; a table created, dropped or altered since the check step
     * would otherwise be installed against without anyone having seen it.
     */
    if (expectedChecksum !== undefined && expectedChecksum !== dto.checksum) {
      const changed = checksumChange(expectedChecksum, dto.checksum);
      throw new ConflictError(
        changed === 'add-ons'
          ? `The add-ons "${key}" uses changed on this server since this install was checked (one was added, updated or finished arriving); the database did not. Review the new check before installing.`
          : 'The database changed since this install was checked. Review the new check before installing.',
        'SCHEMA_DRIFT',
        { expected: expectedChecksum, actual: dto.checksum, changed },
      );
    }
    /*
     * Missing columns keep their own refusal, with the edit that adds them —
     * the update screen offers to run it (48 G8-D6). Every other problem is a
     * plain refusal naming itself.
     */
    /*
     * A TABLE THAT IS NOT WHAT ITS SHAPE SAYS is its own refusal, naming the
     * column: the app and the add-on disagree, and no choice on this screen
     * reconciles them.
     */
    const shapeRefusals = dto.problems.filter((problem) => problem.code === 'SHAPE_MISMATCH' || problem.code === 'SHAPE_UNKNOWN');
    if (shapeRefusals.length > 0) {
      throw new AppError(409, 'SHAPE_MISMATCH', `"${key}" cannot be ${verb}: ${shapeRefusals[0]!.message}`, {
        problems: shapeRefusals,
      });
    }
    /*
     * A TABLE ANOTHER APP SHARES under a shape this version stops declaring:
     * the other app goes on writing it as that shape, so the update is refused,
     * naming it — uninstalling that app first is the operator's call.
     */
    const inUse = dto.problems.filter((problem) => problem.code === 'SHAPE_IN_USE');
    if (inUse.length > 0) {
      throw new AppError(409, 'SHAPE_IN_USE', `"${key}" cannot be ${verb}: ${inUse[0]!.message}`, { problems: inUse });
    }
    const onlyMissing = plan.problems.every((problem) => problem.code === 'COLUMNS_REQUIRED');
    /*
     * A context plan turns every column it CAN add into an edit, so a
     * `COLUMNS_REQUIRED` left in it is one no safe edit adds (a foreign key, a
     * key): refused here, by name, like any other problem — not later by the
     * DDL step's bare "this plan was refused".
     */
    if (!plan.installable && (!onlyMissing || plan.tables !== undefined)) {
      throw new ValidationFailedError(`"${key}" cannot be ${verb} on this database.`, {
        reason: 'PLAN_REFUSED',
        problems: dto.problems,
      });
    }
    /*
     * A table that EXISTS but is missing columns the app needs is refused
     * rather than altered, the same rule set for add-ons: creating a table
     * an app asked for is one conversation, and altering one the operator
     * already owns is a different one that is theirs to have.
     *
     * It holds for an update too (48 G8-D6), even where the table is one the
     * app's own earlier version created: telling those apart needs provenance
     * nothing records yet.
     *
     * The refusal is no longer the end of it: it carries the columns
     * as an `addColumns` edit (`edit`), which the update screen offers to run
     * through the schema doors — the operator's conversation, HELD with them
     * rather than skipped. The installer itself still alters nothing.
     */
    // A context plan adds missing columns itself, as edits; only the older
    // plan (no context) still refuses them here.
    const short = plan.tables === undefined ? plan.reuse.filter((table) => table.missingColumns.length > 0) : [];
    if (short.length > 0) {
      throw new ValidationFailedError(
        `"${key}" needs columns that are missing from tables this database already has.`,
        {
          reason: 'COLUMNS_REQUIRED',
          tables: short.map((table) => ({
            ref: table.ref,
            missingColumns: table.missingColumns,
          })),
          edit: missingColumnsEdit(plan, manifest),
        },
      );
    }

    return { plan, existing, target: deps.schemaTarget, shapeRecords };
  }

  async function auditAppEvent(
    action: string,
    after: Record<string, unknown>,
    userId: string | null,
    userLabel: string,
    kind: 'user' | 'system' = 'user',
  ): Promise<void> {
    await auditRepo(deps.meta).append({
      actorKind: kind,
      actorId: userId,
      actorLabel: userLabel,
      category: 'app',
      action,
      changes: { after },
    });
  }

  /**
   * With nobody to ask, an add-on is never installed or updated for an app:
   * what it requires must be here already. Connecting one that is installed
   * moves nothing and is allowed.
   */
  function refuseAddOnMoves(manifest: Manifest, steps: readonly AddOnStep[]): void {
    const moving = steps.filter((step) => step.action !== 'attach');
    if (moving.length === 0) return;
    throw new AppError(
      422,
      'ADD_ON_REQUIRED',
      `${manifest.name} needs ${moving.map((step) => `${step.name} ${step.version}`).join(' and ')}, which ${moving.length === 1 ? 'is' : 'are'} not installed here. ` +
        'A server installs no add-on for an app in its project folder: install it in Admin → Add-ons first.',
      { addOns: moving.map((step) => ({ key: step.key, action: step.action, version: step.version })) },
    );
  }

  /**
   * With nobody to ask, a table the app did not make itself is used as it is
   * or not at all: a column added to somebody else's table is a change to
   * their table, and that is a person's to allow. The app's own tables grow
   * with it.
   */
  function refuseForeignEdits(key: string, plan: InstallPlan): void {
    const foreign = (plan.tables ?? []).filter(
      (table) => table.edits.length > 0 && !(table.class === 'own-leftover' && table.adopted !== true),
    );
    if (foreign.length === 0) return;
    throw new ValidationFailedError(
      `"${key}" needs changes to ${foreign.map((table) => `"${table.table}"`).join(', ')}, which it did not make: ` +
        `${foreign.flatMap((table) => table.edits.map((edit) => `${table.table}.${edit.column} (${edit.kind})`)).join(', ')}. ` +
        'A server changes no table of somebody else’s for an app in its project folder: run `adminium dev` against this database, or make the change in Admin.',
      { reason: 'FOREIGN_TABLE_EDIT', tables: foreign.map((table) => ({ ref: table.ref, table: table.table, edits: table.edits })) },
    );
  }

  /**
   * APPLY AN APP FROM THE PROJECT FOLDER OVER ITSELF.
   *
   * Not an update: the version may be the same one (a person is editing the
   * manifest, not releasing it), and there is no staged package to take it
   * from. Not a reinstall: the row stays, so the app keeps serving, keeps its
   * connection, its keys and what an operator edited. The steps are the
   * update's own, in the update's order, with the same helpers: add-ons it
   * names, new tables and the columns its own tables gained, public access
   * it no longer declares taken back, the row's document moved, then pages,
   * rules, roles, emails and documents rewritten.
   *
   * Stopped anywhere, what ran stays and the app goes on serving what it
   * served: applying the folder again finishes it.
   */
  async function applyInPlace(actor: InstallActor, host: InstallHost, input: ApplyInPlaceInput): Promise<ApplyInPlaceReply> {
    const { key } = input;
    const userId = actor.id;
    const userLabel = actor.label;
    // The install named (one database's copy), else the key's only one: a folder app is once per server.
    const installed = (await resolveInstall(manifests, key, { installId: input.installId }, { kind: 'app' })) ?? undefined;
    if (installed === undefined) throw new NotFoundError(`"${key}" is not installed.`);
    const from = installed.row.version;

    let stage: 'check' | 'add-ons' | 'tables' | 'add-on-updates' | 'public-access' | 'retired-columns' | 'derived-columns' | 'people-carry' | 'finish' | 'pages' = 'check';
    let derived: Awaited<ReturnType<typeof fillAddedDerived>> = undefined;
    const stopped = (error: unknown): AppError => {
      const message = error instanceof Error ? error.message : String(error);
      const details = error instanceof AppError ? (error.details as Record<string, unknown> | undefined) : undefined;
      return new AppError(409, 'APP_APPLY_INCOMPLETE', message, { ...(details ?? {}), stage, cause: message });
    };

    let manifest: Manifest;
    let surfaces: ReturnType<typeof surfacesOfInstalled>;
    let addOnRows: AppAddOnRow[];
    let addOnSteps: AddOnStep[];
    const connectionId = installed.row.connectionId;
    try {
      manifest = await verifiedManifest(key, input.version);
      refusePlannedOnly(manifest, `"${key}"`);
      const changed = publisherChangeRefusal(manifest, publisherIdOf(installed.document));
      if (changed !== null) throw changed;
      surfaces = surfacesOfInstalled(files, { key, version: manifest.version });
      if (surfaces.length === 0 && !servesNothingByDesign(manifest)) {
        throw new ValidationFailedError(`"${key}" declares screens of its own and none is built.`, { reason: 'NO_SURFACE' });
      }
      // An add-on mounted on this app must still work with the version the folder says.
      const outOfRange = await attachedRangeRefusal({ meta: deps.meta, credentialCrypto: deps.credentialCrypto }, key, manifest.version);
      if (outOfRange !== null) throw outOfRange;
      addOnRows = await addOnRowsFor(manifest, connectionId, true);
      // Nobody ticks a box here: an add-on out of range is updated with the app where that is allowed at all.
      const choices: AddOnChoice[] = addOnRows
        .filter((row) => row.need === 'requires' && row.action !== null)
        .map((row) => ({ key: row.key, version: (row.action === 'attach' ? row.installedVersion : row.offeredVersion) ?? '', update: true }));
      addOnSteps = decideAddOnSteps(manifest.name, addOnRows, input.unattended.installAddOns ? choices : []);
      if (!input.unattended.installAddOns) refuseAddOnMoves(manifest, addOnSteps);
      // Nobody is here to be told of a table an add-on's new version takes from roles in use: that add-on is updated on the Add-ons page first.
      const moving = new Set(addOnSteps.filter((step) => step.action === 'update').map((step) => step.key));
      refuseTablesClosed(`"${key}"`, await tablesClosedOf(manifest, addOnRows.filter((row) => moving.has(row.key)), connectionId), undefined);
      manifest = asInstalledHere(manifest, addOnsHereFor(addOnRows, addOnSteps.map((step) => step.key)), await tablesMadeFor(key, connectionId));
      if ((manifest.requiredSchema?.tables ?? []).length > 0 && connectionId === null) {
        throw new ValidationFailedError(`"${key}" needs tables, and it was installed without a database.`, { reason: 'NO_CONNECTION' });
      }
    } catch (error) {
      throw stopped(error);
    }
    const to = manifest.version;
    const wanted = manifest.requiredSchema?.tables ?? [];

    const addOnInstaller = addOnDeps();
    let addOnsDone: AddOnsDone | undefined = namesAddOns(manifest) ? { installed: [], updated: [], attached: [] } : undefined;
    const runSteps = async (steps: readonly AddOnStep[]): Promise<void> => {
      if (steps.length === 0 || addOnInstaller === undefined) return;
      const done = await runAddOnSteps(addOnInstaller, {
        steps,
        host: appHost(manifest, connectionId),
        connectionId,
        actor: { id: userId, label: userLabel, kind: actor.kind, superAdmin: actor.superAdmin, can: actor.can },
        manifestRowId: installed.row.id,
        publicAccess: input.publicAccess === true && (await actor.can(PERMISSIONS.apiKeysManage)),
        // The developer applying their own folder: what an add-on it updates gives roles is theirs to see in the folder, as the app's own roles are.
        roleTables: true,
        // …and so is what it widens publicly, as the app's own endpoints change with the folder.
        publicWider: true,
      });
      addOnsDone = {
        installed: [...(addOnsDone?.installed ?? []), ...done.installed],
        updated: [...(addOnsDone?.updated ?? []), ...done.updated],
        attached: [...(addOnsDone?.attached ?? []), ...done.attached],
      };
    };

    let names: Record<string, string> | undefined;
    let applied: { created: string[]; reused: string[] } | undefined;
    let stillRequired: { table: string; column: string }[] = [];
    try {
      // The plan first, with nothing written: a refusal leaves the app exactly as it was.
      if (wanted.length > 0 && connectionId !== null && (addOnSteps.length > 0 || !input.unattended.adaptForeignTables)) {
        const checked = await checkedPlan(key, manifest, connectionId, 'updated', undefined, {}, addOnRows);
        if (!input.unattended.adaptForeignTables) refuseForeignEdits(key, checked.plan);
      }
      stage = 'add-ons';
      await runSteps(splitAddOnSteps(addOnSteps).early);
      stage = 'tables';
      if (wanted.length > 0 && connectionId !== null) {
        const made = await createTables(
          key,
          manifest,
          connectionId,
          'updated',
          { superAdmin: await actor.superAdmin(), createdBy: userId },
          undefined,
          addOnSteps.length > 0 ? { stepsTaken: true } : {},
          // Planned against the add-ons' tables as they now are.
          addOnSteps.length > 0 ? undefined : addOnRows,
        );
        applied = { created: made.created, reused: made.reused };
        stillRequired = made.stillRequired;
        names = made.names;
      }
      stage = 'add-on-updates';
      await runSteps(splitAddOnSteps(addOnSteps).late);
      // What the manifest no longer declares comes out of the app's keys, whatever is allowed below.
      stage = 'public-access';
      if (connectionId !== null && deps.publicAccess !== undefined && manifest.kind === 'app') {
        const access = deps.publicAccess;
        try {
          await takeBackPublicAccess({
            service: access.service,
            meta: deps.meta,
            manifest,
            connectionId,
            names: names ?? (await appTablesRepo(deps.meta).realNames(connectionId, key)),
            view: await access.viewFor(connectionId),
            onCommitted: publicAccessRecorder(actor, key, connectionId, userId),
            // An add-on this version still names, and that is here for it, keeps its entries on the key.
            addOns: await liveAddOnsFor(deps.meta, manifest, connectionId),
            // What it adds waits for a yes: what that takes the place of goes on until then.
            ...(input.publicAccess ? {} : { untilAllowed: { before: (installed.document as Manifest | null) ?? null } }),
          });
        } finally {
          access.onChange?.();
        }
      }
      // A column this manifest no longer declares: made optional, and turned into links, once.
      stage = 'retired-columns';
      if (connectionId !== null) await retireAdded(manifest, installed.document, connectionId, names, host, actor);
      // What this manifest works out that the one before did not, filled for the rows already there.
      stage = 'derived-columns';
      if (connectionId !== null) derived = await fillAddedDerived(manifest, installed.document, connectionId, userId, names, host);
      // What this version carries over once from what the app kept before the consent log: an old unsubscribe mark, an old tick.
      stage = 'people-carry';
      if (connectionId !== null) await carryAdded(manifest, installed.document, connectionId, names, host);
      // An earlier version's legal texts, copied once (never stops the apply).
      await importLegalAdded(manifest, installed.row, names, host);
      stage = 'finish';
      await manifests.setVersion(installed.row.id, { version: to, document: manifest });
      await offUnreached(actor, key, installed.row.id);
      // Over the switches as they stand now, not as they stood when this began: one flipped meanwhile is kept.
      await manifests.setModules(installed.row.id, modulesFor(manifest, await manifests.modulesOfRow(installed.row.id), undefined, names ?? (connectionId === null ? {} : await appTablesRepo(deps.meta).realNames(connectionId, key))));
      forgetClosedDoors(deps.meta);
    } catch (error) {
      const failure = stopped(error);
      await auditAppEvent('app.apply-failed', { key, from, to, stage, message: failure.message }, userId, userLabel, actor.kind);
      throw failure;
    }
    await deps.installed.refresh();

    /*
     * Pages, rules, roles, emails, documents and public access, as an update
     * writes them: new ones added, untouched ones rebuilt, an edited page
     * left alone, a key the operator took back never made again. Unlike an
     * update, a failure here is said: the person is watching the folder, and
     * a page that silently did not change is the thing they would not find.
     */
    stage = 'pages';
    // This install's own consent: a live key of its own on its own database.
    const keepsPublicAccess = await holdsPublicAccess(key, installed.row.id, connectionId);
    const caught: { error?: unknown } = {};
    const watching: InstallHost = {
      ...host,
      log: {
        info: (obj, msg) => host.log.info(obj, msg),
        warn: (obj, msg) => {
          if ('err' in obj) caught.error = (obj as { err: unknown }).err;
          host.log.warn(obj, msg);
        },
      },
    };
    const written = await writePages(
      actor,
      watching,
      manifest,
      installed.row.id,
      connectionId,
      userId,
      false,
      names,
      keepsPublicAccess || input.publicAccess,
      input.publicAccess ? true : { refusal: input.publicAccessRefusal ?? 'not allowed for this app' },
      input.editing === true,
    );
    if (written === undefined) {
      const failure = stopped(caught.error ?? new Error('its pages could not be written'));
      await auditAppEvent('app.apply-failed', { key, from, to, stage, message: failure.message }, userId, userLabel, actor.kind);
      throw failure;
    }
    host.invalidateSurfaceSettings?.();

    await auditAppEvent(
      'app.applied',
      {
        key,
        from,
        to,
        source: FOLDER_SOURCE,
        sides: surfaces.map((s) => s.side),
        ...(connectionId === null ? {} : { connectionId }),
        ...(applied === undefined ? {} : { created: applied.created, reused: applied.reused }),
        ...(derived === undefined ? {} : { derived: derived.fill }),
      },
      userId,
      userLabel,
      actor.kind,
    );
    return {
      key,
      from,
      to,
      manifest,
      previous: (installed.document as Manifest | null) ?? null,
      rowId: installed.row.id,
      connectionId,
      ...(applied === undefined ? {} : { schema: applied }),
      ...(stillRequired.length === 0 ? {} : { stillRequired }),
      names: names ?? (connectionId === null ? {} : await appTablesRepo(deps.meta).realNames(connectionId, key)),
      pages: written.pages,
      ...(written.publicAccess === undefined
        ? {}
        : {
            publicAccess: {
              endpoints: written.publicAccess.endpoints,
              keyId: written.publicAccess.keyId,
              skipped: written.publicAccess.skipped,
            },
          }),
      ...(addOnsDone === undefined ? {} : { addOns: addOnsDone }),
    };
  }

  /**
   * Answer the question a folder app's removal left: drop what its manifest
   * no longer declares, or keep it. Audited either way, with what went.
   */
  async function answerRemoval(actor: InstallActor, host: InstallHost, input: { key: string; accept: boolean }) {
    // A folder app is installed once per server: its one install, and a refusal naming them should there be several.
    const installed = await resolveInstall(manifests, input.key, {}, { kind: 'app' });
    if (installed === null) throw new NotFoundError(`"${input.key}" is not installed.`);
    const asked = await removals.pending(input.key);
    const result = await removals.answer({
      key: input.key,
      connectionId: installed.row.connectionId,
      accept: input.accept,
      actor,
      manifest: (installed.document as Manifest | null) ?? null,
    });
    await auditAppEvent(
      input.accept ? 'app.removal-accepted' : 'app.removal-declined',
      { key: input.key, changes: asked?.changes ?? [], dropped: result.dropped, kept: result.kept },
      actor.id,
      actor.label,
      actor.kind,
    );
    // The schema moved: open dashboards and the app's own screens read it again.
    host.invalidateSurfaceSettings?.();
    host.publish?.('config-changed', 'config-changed', {
      ...(installed.row.connectionId === null ? {} : { connectionId: installed.row.connectionId }),
      configVersion: await pagesRepo(deps.meta).configVersion(),
    });
    return result;
  }

  /**
   * A FOLDER APP'S PUBLIC ACCESS, ALLOWED BY A PERSON. On a server whose
   * project has no config file to say it (an operator project: a trial, or
   * the hosted installation it became) the folder's apps are installed and
   * applied with no public access, because nobody was there to be asked.
   * These three are how a person is asked afterwards, on the app's settings
   * page.
   *
   * The yes is an act, not a switch that is remembered. It makes the app's
   * key and endpoints for the manifest as it is installed at that moment, as
   * a package's install does when its box is ticked, and that key is the
   * consent every later apply reads (`holdsPublicAccess`). So a later
   * manifest that asks for more is applied without the more, which waits
   * here for another yes; one that asks for less loses it at once. Nothing a
   * model writes gives the yes: it is a signed-in person's request, by
   * someone who may manage API keys, for the list they were shown
   * (`checksum`).
   */
  async function folderInstall(key: string): Promise<InstalledManifest> {
    // A folder app is installed once per server.
    const installed = await resolveInstall(manifests, key, {}, { kind: 'app' });
    if (installed === null || installed.row.status !== 'installed') throw new NotFoundError(`"${key}" is not installed.`);
    if (installed.row.source !== FOLDER_SOURCE) {
      throw new ValidationFailedError(`"${key}" was installed from a package: its public access is allowed when it is installed or updated.`, { reason: 'NOT_A_FOLDER_APP' });
    }
    return installed;
  }

  /** What the app asks for, what of it is open now, and what waits for a yes. Null for an app that asks the public API for nothing. */
  async function folderAccessOf(actor: InstallActor, key: string): Promise<FolderAccess | null> {
    const installed = await folderInstall(key);
    const manifest = installed.document as Manifest | null;
    const connectionId = installed.row.connectionId;
    if (manifest === null || manifest.kind !== 'app' || connectionId === null) return null;
    const names = await appTablesRepo(deps.meta).realNames(connectionId, key);
    const access = await publicAccessOf(manifest, connectionId, names, actor, true);
    if (access === undefined || access.endpoints.length === 0) return null;
    const wider = await publicWiderOf({ manifest, connectionId, names });
    const own = deps.publicAccess === undefined ? [] : await ownLiveKeys(key, installed.row.id, connectionId);
    const stateOf = (entry: object): string | undefined => ('onUpdate' in entry && typeof entry.onUpdate === 'string' ? entry.onUpdate : undefined);
    // A person's yes makes again a key that was taken back, the phone app's too: here it is not withheld, it waits.
    const phoneKey = access.phoneKey === 'withheld' ? ('made' as const) : access.phoneKey;
    const waiting =
      access.endpoints.filter((entry) => !entry.pending && stateOf(entry) !== 'held').length +
      wider.length +
      (access.opensWithoutStaff ?? []).length +
      (phoneKey === 'made' ? 1 : 0);
    // What the yes is for: every entry as the server would make it, not as it is listed. A change to any of it is another list.
    const view = deps.publicAccess === undefined ? null : await deps.publicAccess.viewFor(connectionId);
    const planned = plannedPublicEndpointsFor(manifest, names, view, { tablesMadeLater: true }, await liveAddOnsFor(deps.meta, manifest, connectionId));
    const replaced = deps.publicAccess === undefined ? { open: [], closed: [] } : await replacedEntries({ service: deps.publicAccess.service, meta: deps.meta, connectionId, planned, keyIds: own.map((one) => one.id), names, view, owner: key });
    const listed = <T extends PlannedPublicEndpoint>(entries: readonly T[]) => entries.map(({ definition: _definition, ...entry }) => entry);
    const checksum = createHash('sha256')
      .update(
        JSON.stringify({
          version: installed.row.version,
          endpoints: planned.map((entry) => [entry.ref, entry.owner, entry.key, entry.methods, entry.definition === null ? null : printDefinition(entry.definition)]),
          states: access.endpoints.map((entry) => [entry.ref, stateOf(entry) ?? null]),
          wider,
          opensWithoutStaff: access.opensWithoutStaff ?? [],
          phoneKey: phoneKey ?? null,
        }),
      )
      .digest('base64url');
    /*
     * What waits, whole: each entry not open yet or opening more, as it would be made. With this install's own id, which
     * nobody who writes an app's manifest knows, so no two lists can be made to share a code; and with the keys that were
     * taken back, so that a code used before does not give again what a person took back since.
     */
    const waits = new Set([...access.endpoints.filter((entry) => !entry.pending && stateOf(entry) !== 'held').map((entry) => entry.ref), ...wider.map((entry) => entry.ref)]);
    const takenBack = (await publicKeysRepo(deps.meta).listManagedBy(key)).filter((one) => one.revokedAt !== null).map((one) => one.id);
    const code = listCode([
      installed.row.id,
      key,
      planned.filter((entry) => waits.has(entry.ref)).map((entry) => [entry.ref, entry.owner, entry.key, entry.methods, entry.definition === null ? null : printDefinition(entry.definition)]),
      wider,
      access.opensWithoutStaff ?? [],
      phoneKey === 'made',
      takenBack.sort(),
    ]);
    return {
      key,
      open: await holdsPublicAccess(key, installed.row.id, connectionId),
      waiting,
      access: { ...access, ...(phoneKey === undefined ? {} : { phoneKey }) },
      wider,
      replaced: { open: listed(replaced.open), closed: listed(replaced.closed) },
      checksum,
      code,
    };
  }

  /** The app's own keys that answer now, for one install. */
  async function ownLiveKeys(key: string, installId: string, connectionId: string) {
    const keys = publicKeysRepo(deps.meta);
    const at = Date.now();
    const here = new Set((await keys.listLiveDerived(connectionId, at)).map((one) => one.id));
    return (await keys.listManagedBy(key)).filter(
      (one) => here.has(one.id) && one.revokedAt === null && (one.expiresAt === null || one.expiresAt > at) && (one.installId === null || one.installId === installId),
    );
  }

  const mayAllowAccess = async (actor: InstallActor): Promise<void> => {
    if (!(await actor.can(PERMISSIONS.apiKeysManage))) throw new ForbiddenError('Only someone who may manage API keys can allow or take back an app’s public access.');
  };

  async function allowFolderAccess(actor: InstallActor, host: InstallHost, input: { key: string; checksum: string }): Promise<FolderAccess & { skipped: { ref: string; reason: string }[] }> {
    const { key } = input;
    await mayAllowAccess(actor);
    const shown = await folderAccessOf(actor, key);
    if (shown === null) throw new ValidationFailedError(`"${key}" asks for no public access.`, { reason: 'NO_PUBLIC_ACCESS' });
    // The yes is for a list: the app as it stands now must be the one that was listed.
    if (shown.checksum !== input.checksum) {
      throw new ConflictError('The app changed since this was shown. Look at what it asks for now, then allow it.', 'CONFLICT', { reason: 'ACCESS_CHANGED' });
    }
    const installed = await folderInstall(key);
    const manifest = installed.document as Manifest;
    const connectionId = installed.row.connectionId;
    let made: Awaited<ReturnType<typeof settlePublicAccess>>;
    try {
      made = await settlePublicAccess({
        actor,
        manifest,
        install: addressOf(installed),
        connectionId,
        userId: actor.id,
        // A key taken back is made again: this is a person saying yes anew.
        afresh: true,
        grant: true,
        // The list they allowed is the folder's own, entry by entry: one its key holds changes to it, and is said in the audit log.
        ownFolder: true,
        wider: new Map(shown.wider.map((entry) => [entry.ref, entry.reasons])),
      });
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new ValidationFailedError(error instanceof Error ? error.message : String(error), { reason: 'PUBLIC_ACCESS_REFUSED' });
    }
    // Nothing to make it with (no schema read of its database yet, a composition without the public API): said, never a yes that opened nothing.
    if (made === undefined) {
      throw new ValidationFailedError(`The public access of "${key}" could not be made now: this server has not read the app's database yet. Try again in a moment.`, { reason: 'PUBLIC_ACCESS_UNAVAILABLE' });
    }
    const skipped = made.skipped;
    await auditAppEvent(
      'app.public-access-allowed',
      { key, version: installed.row.version, ...(connectionId === null ? {} : { connectionId }), endpoints: made.endpoints, ...(skipped.length === 0 ? {} : { skipped }) },
      actor.id,
      actor.label,
      actor.kind,
    );
    host.invalidateSurfaceSettings?.();
    const now = await folderAccessOf(actor, key);
    return { ...(now ?? shown), skipped };
  }

  /** Take it back: the app's own keys stop at once, and its endpoints go where no key of the owner's still serves one. */
  async function takeBackFolderAccess(actor: InstallActor, host: InstallHost, input: { key: string }): Promise<FolderAccess | null> {
    const { key } = input;
    await mayAllowAccess(actor);
    const installed = await folderInstall(key);
    const connectionId = installed.row.connectionId;
    const access = deps.publicAccess;
    if (connectionId === null || access === undefined) return folderAccessOf(actor, key);
    const record = publicAccessRecorder(actor, key, connectionId, actor.id);
    const keys = publicKeysRepo(deps.meta);
    const own = await ownLiveKeys(key, installed.row.id, connectionId);
    const removed: string[] = [];
    const kept: string[] = [];
    try {
      for (const one of own) {
        await keys.revoke(one.id);
        // As the API keys page revokes: every process forgets the key at once.
        await publicApiStateRepo(deps.meta).bump();
        await record({ kind: 'revoke', keyId: one.id, purpose: one.purpose });
      }
      for (const endpoint of await publicEndpointsRepo(deps.meta).listByConnection(connectionId)) {
        if (endpoint.managedBy !== key) continue;
        try {
          await access.service.removeEndpoint({ connectionId, ref: endpoint.ref });
          removed.push(endpoint.ref);
        } catch (error) {
          // A key the owner made by hand still serves it: theirs to take off, under API keys.
          if (!(error instanceof EndpointInUse)) throw error;
          kept.push(endpoint.ref);
        }
      }
    } finally {
      access.onChange?.();
    }
    await auditAppEvent(
      'app.public-access-taken-back',
      { key, version: installed.row.version, connectionId, keys: own.map((one) => one.id), endpoints: removed, ...(kept.length === 0 ? {} : { kept }) },
      actor.id,
      actor.label,
      actor.kind,
    );
    host.invalidateSurfaceSettings?.();
    return folderAccessOf(actor, key);
  }

  /**
   * A LEGACY INSTANCE MADE AN INSTALL OF ITS OWN. Before
   * installs were per database, an app served a second database through an
   * instance of its first install: one row, one set of settings, roles and
   * rules for both. Kept as it is, it still resolves to the first install. As
   * one reviewed step it becomes an install on its database: the app's tables
   * there are used as they are (nothing is made or changed), the instance's
   * address is the install's own, the first copy's settings are copied (not
   * its secrets), and every role that opens the first copy's staff screens
   * opens this one's.
   */
  async function adoptInstance(actor: InstallActor, host: InstallHost, input: { key: string; slug: string; planChecksum?: string | undefined }): Promise<AdoptedInstance> {
    const { key, slug } = input;
    const legacy = await legacyInstanceOf(key, slug);
    const first = legacy.first;
    const result = await install(actor, host, {
      key,
      version: first.row.version,
      connectionId: legacy.connectionId,
      existing: 'use',
      adoptInstance: slug,
      ...(input.planChecksum === undefined ? {} : { planChecksum: input.planChecksum }),
    } as InstallInput);
    const adopted = await manifests.findBySlug(key, slug);
    if (adopted === null) throw new NotFoundError(`"${key}" was not installed on the instance "${slug}".`);

    // Its settings, as the first copy has them: the declared ones that are not secret.
    const declared = ((first.document as Manifest | null)?.settings ?? []).map((setting) => ({ key: setting.key, secret: setting.secret === true }));
    const secretsLeft = declared.filter((setting) => setting.secret).map((setting) => setting.key);
    const values = await addOnSettingsRepo(deps.meta).valuesForInstall(first.row.id);
    const copied = Object.fromEntries(Object.entries(values).filter(([name]) => declared.some((setting) => setting.key === name && !setting.secret)));
    if (Object.keys(copied).length > 0) {
      await addOnSettingsRepo(deps.meta).patch({ manifestId: adopted.row.id, addOnKey: key }, copied, declared, { updatedBy: actor.id });
    }

    // Whoever opens the first copy's staff screens opens this one's.
    const permissions = permissionsRepo(deps.meta);
    const roles = rolesRepo(deps.meta);
    const granted: { id: string; name: string }[] = [];
    for (const role of await roles.list()) {
      const held = (await permissions.listForRole(role.id)).find((one) => one.resourceKind === 'app' && one.resourceRef === key && (one.actions as { staff?: boolean }).staff === true);
      if (held === undefined) continue;
      await permissions.grant(role.id, 'app', grantKeyOf(adopted.row), { staff: true });
      granted.push({ id: role.id, name: role.name });
    }
    await auditAppEvent(
      'app.instance-adopted',
      { key, slug, installId: adopted.row.id, connectionId: legacy.connectionId, settings: Object.keys(copied), roles: granted.map((role) => role.id) },
      actor.id,
      actor.label,
      actor.kind,
    );
    return { app: result, settingsCopied: Object.keys(copied).sort(), secretsLeft: secretsLeft.sort(), rolesGranted: granted };
  }

  /** A legacy instance of an app and the first copy it belongs to; refused when it is an install's own already. */
  async function legacyInstanceOf(key: string, slug: string): Promise<{ connectionId: string; first: InstalledManifest }> {
    const apps = await settingsRepo(deps.meta).get('surfaces.apps');
    const instance = (apps[key]?.instances ?? []).find((one) => one.slug === slug);
    if (instance === undefined) throw new NotFoundError(`"${key}" has no instance "${slug}".`);
    if ((await manifests.findBySlug(key, slug)) !== null) {
      throw new ConflictError(`The instance "${slug}" of "${key}" is an install of its own already.`, 'CONFLICT', { reason: 'INSTANCE_IS_AN_INSTALL' });
    }
    const first = await manifests.findBySlug(key, '');
    if (first === null || first.row.kind !== 'app') {
      throw new ConflictError(`"${key}" has no first copy for the instance "${slug}" to come from.`, 'CONFLICT', { reason: 'NO_FIRST_INSTALL' });
    }
    return { connectionId: instance.connectionId, first };
  }

  async function install(actor: InstallActor, host: InstallHost, input: InstallInput): Promise<InstalledAppReply> {
    const { key, version, connectionId, planChecksum: reviewed, choices, altPrefix, shares, pages: pageChoices, existing } = input;
    const answers: InstallAnswers = {
      ...(existing === undefined ? {} : { existing }),
      ...(choices === undefined ? {} : { choices }),
      ...(altPrefix === undefined ? {} : { altPrefix }),
      ...(shares === undefined ? {} : { shares }),
      ...(pageChoices === undefined ? {} : { pages: pageChoices }),
    };
    const userId = actor.id;
    const userLabel = actor.label;
    const source = input.source ?? 'file';
    // Uploaded bytes the server's operator has not passed are not installed (a project folder's app is the owner's own).
    if (source !== FOLDER_SOURCE) await (deps.packageReviews ?? NO_PACKAGE_REVIEWS).refuseHeld('app', key, version);

    if (deps.directoryKeys().includes(key)) {
      throw new ConflictError(
        `"${key}" is already served from ADMINIUM_SURFACES_DIR. Remove it from that ` +
          'directory and restart before installing an app under the same key.',
        'CONFLICT',
      );
    }

    let manifest: Manifest;
    try {
      manifest = await verifiedManifest(key, version);
    } catch (error) {
      /*
       * EVERY refusal is audited, not only the pin mismatch.
       *
       * "What arrived on this deployment and did anything refuse it" is the
       * question this category exists to answer, and a forged manifest or a
       * package claiming someone else's key is at least as worth a line as
       * a tree that drifted.
       */
      const reason = refusalReason(error);
      await auditAppEvent('app.verify-refused', { key, version, reason }, userId, userLabel, actor.kind);
      throw error;
    }
    // A word a plan reads and this install cannot write yet: refused before anything is made.
    refusePlannedOnly(manifest, `"${key}"`);

    const surfaces = surfacesOfInstalled(files, { key, version });
    if (surfaces.length === 0 && !servesNothingByDesign(manifest)) {
      throw new ValidationFailedError(
        `"${key}@${version}" carries no surface to serve.`,
        { reason: 'NO_SURFACE' },
      );
    }

    /*
     * THE ORDER, AND WHY IT IS RESUMABLE.
     *
     * Everything that can refuse runs first and writes nothing: the plan,
     * re-made from the live database, with every problem named. Then the
     * row is written as `installing` — never served in that state — and the
     * tables are recorded `pending` before any is created (after a
     * stranger's table is renamed out of the way, whose repair would
     * otherwise carry the app's own record with it). Each table flips to
     * `created` as it is made, the pages follow, and the row flips to
     * `installed` last.
     *
     * MySQL's DDL is not transactional, so nothing here is rolled back.
     * The record is the recovery instead: a failure answers 409
     * APP_INSTALL_INCOMPLETE naming the stage and the tables that exist,
     * and POSTing the same install again picks up from there — every create
     * is IF NOT EXISTS, and a table this install created is still recorded
     * as its own when the re-plan finds it already there.
     */
    // The public access an app asks for is made unless the reviewer
    // declined it — and only by someone who may hand out API keys.
    const grantsPublicAccess =
      manifest.kind === 'app' && (manifest.publicAccess ?? []).length > 0 && input.publicAccess !== false;
    if (grantsPublicAccess && !(await actor.can(PERMISSIONS.apiKeysManage))) {
      throw new ForbiddenError(
        `"${key}" asks for public access, which only someone who may manage API keys can allow. ` +
          'Install it without public access, or ask someone who can.',
      );
    }
    // What only a file made on an Adminium carries is made only by someone who could make it by hand.
    const partsRefused = await savedPartsRefusal(manifest, actor.can);
    if (partsRefused !== null) throw partsRefused;
    // The server's own look and words, ticked: only by someone who may change its settings.
    const instanceRefused = await instanceRefusal(manifest, input.instance, actor.can);
    if (instanceRefused !== null) throw instanceRefused;

    const wanted = manifest.requiredSchema?.tables ?? [];
    if (wanted.length > 0 && connectionId === undefined) {
      throw new ValidationFailedError(
        `"${key}" needs ${String(wanted.length)} table(s), so it must be installed against ` +
          'a connection. Choose the database it should read.',
        { reason: 'NO_CONNECTION', tables: wanted.map((table) => table.ref) },
      );
    }

    /*
     * ONE INSTALL PER DATABASE. The same key may be installed on another
     * database: a second install, with its own row, roles, settings and
     * address. On this one an install over the key replaces its row.
     */
    const installsOfKey = (await manifests.listByKey(key)).filter((m) => m.row.kind === 'app');
    const priorRow = connectionId === undefined ? null : await manifests.findInScope(key, connectionId);
    const prior = priorRow !== null && priorRow.row.kind === 'app' ? priorRow : undefined;
    const others = installsOfKey.filter((m) => m.row.id !== prior?.row.id);
    /*
     * AN INSTALL OVER AN INSTALLED KEY IS HELD TO THE PUBLISHER the key came
     * from — on this database or another. A self-made package staged beside
     * the real app (uploaded before the real one was installed) would
     * otherwise take its place here, where the upload's check never ran.
     */
    /*
     * AN OWN COPY RUNS ONCE PER SERVER: a detached app, or one whose
     * customer screens are the owner's build, is the only install of its key
     * (one bundle per key is served). Installing over that same install is
     * held to its publisher below; a copy on another database is refused.
     */
    const forkedElsewhere = others.find((other) => forkOf(other) !== null);
    if (forkedElsewhere !== undefined) {
      const where = (await connectionsRepo(deps.meta, deps.credentialCrypto).findById(forkedElsewhere.row.scopeKey))?.name ?? forkedElsewhere.row.scopeKey;
      await auditAppEvent('app.verify-refused', { key, version, reason: 'FORKED' }, userId, userLabel, actor.kind);
      throw new ConflictError(
        `"${manifest.name}" on ${where} is your own copy, which runs on one database only. Uninstall it there first to install the app again.`,
        'CONFLICT',
        { reason: 'FORKED', connectionId: forkedElsewhere.row.scopeKey },
      );
    }
    for (const held of [...(prior === undefined ? [] : [prior]), ...others]) {
      // A detached copy is held to `local`: the owner's own files go over it, the publisher's never again.
      const changed = publisherChangeRefusal(manifest, heldPublisherOf(held));
      if (changed !== null) {
        await auditAppEvent('app.verify-refused', { key, version, reason: 'PUBLISHER_CHANGED' }, userId, userLabel, actor.kind);
        throw changed;
      }
    }
    // Nor to another dashboard's app saved under the same key, nor to an older version than a copy runs.
    {
      const copies = await copiesOf(key);
      const refused = lineageRefusal(manifest, copies) ?? olderVersionRefusal(manifest, copies);
      if (refused !== null) {
        await auditAppEvent('app.verify-refused', { key, version, reason: refusalReason(refused) }, userId, userLabel, actor.kind);
        throw refused;
      }
    }
    /*
     * ONE VERSION PER APP ON A SERVER: one bundle per key is served, so every
     * install runs the same version. A different version than the others run
     * is an update of every copy, never a second install beside them.
     */
    const otherVersion = others.find((m) => m.row.version !== version);
    if (otherVersion !== undefined) {
      const where = (await connectionsRepo(deps.meta, deps.credentialCrypto).findById(otherVersion.row.scopeKey))?.name ?? otherVersion.row.scopeKey;
      throw new ConflictError(
        `"${manifest.name}" runs version ${otherVersion.row.version} on ${where}. Every copy of an app runs one version: update every copy to ${version}, or install ${otherVersion.row.version} here.`,
        'CONFLICT',
        { reason: 'ONE_VERSION_PER_APP', installed: otherVersion.row.version, connectionId: otherVersion.row.scopeKey },
      );
    }
    if (prior === undefined && others.length >= MAX_INSTALLS_PER_KEY) {
      throw new ValidationFailedError(`"${manifest.name}" is installed on ${others.length} databases, the most one app may be.`);
    }
    // The same install, stopped part way: same version, same database.
    const resuming =
      prior !== undefined &&
      prior.row.status === 'installing' &&
      prior.row.version === version &&
      prior.row.connectionId === (connectionId ?? null);


    /*
     * A ROW REPLACED IS AN UPDATE BY ANOTHER DOOR: the add-ons mounted on
     * this app stay mounted (their links are keyed by the app's key), so
     * the new version is held to their binding ranges exactly as an update
     * is — never left running outside one.
     */
    if (prior !== undefined) {
      const outOfRange = await attachedRangeRefusal({ meta: deps.meta, credentialCrypto: deps.credentialCrypto }, key, version);
      if (outOfRange !== null) throw outOfRange;
    }

    /*
     * THE ADD-ONS IT NEEDS, DECIDED BEFORE ANYTHING IS WRITTEN: a required
     * one that cannot be had, one out of range nobody ticked to update,
     * one whose bytes are not here yet, one whose own plan is refused —
     * each stops the install here, with nothing written.
     */
    const addOnRows = await addOnRowsFor(manifest, connectionId ?? null, true);
    const addOnSteps: AddOnStep[] = decideAddOnSteps(manifest.name, addOnRows, (input.addOns ?? []) as AddOnChoice[]);
    if (input.unattended?.installAddOns === false) refuseAddOnMoves(manifest, addOnSteps);
    /*
     * An add-on this install updates may give OTHER apps' roles more of its
     * tables (its `appGrants` widened): the operator's call, refused before
     * anything is written unless allowed.
     */
    const updatingAddOns = new Set(addOnSteps.filter((step) => step.action === 'update').map((step) => step.key));
    const othersWider = updatingAddOns.size === 0 ? [] : (await roleTablesForCheck(manifest, addOnRows, connectionId ?? null)).filter((entry) => entry.app !== undefined && entry.wider !== undefined && updatingAddOns.has(entry.addOn));
    if (othersWider.length > 0 && input.roleTables !== true) {
      throw new ValidationFailedError(
        `Installing "${key}" updates an add-on that lets other apps' roles do more with its tables: ${othersWider.map((entry) => widerWords({ ...entry, wider: entry.wider! })).join('; ')}. ` +
          'Check the install and allow it ("roleTables": true), or leave the add-on at its running version.',
        { reason: 'ROLE_TABLES_WIDER', roleTables: othersWider.map((entry) => ({ app: entry.app, appName: entry.appName, role: entry.role, roleName: entry.roleName, addOn: entry.addOn, table: entry.table, wider: entry.wider! })) },
      );
    }
    /*
     * …and may widen what its endpoints show the keys already using them
     * (another app's guests): asked as an update of it would ask.
     */
    if (updatingAddOns.size > 0 && connectionId !== undefined) {
      const publicWider = await publicWiderOf({ manifest, connectionId, names: {}, bringing: addOnRows.filter((row) => updatingAddOns.has(row.key)) });
      refusePublicWider(`Installing "${key}"`, publicWider, input.publicWider, await actor.can(PERMISSIONS.apiKeysManage));
    }
    const tablesClosed = await tablesClosedOf(manifest, addOnRows.filter((row) => updatingAddOns.has(row.key)), connectionId ?? null);
    refuseTablesClosed(`Installing "${key}"`, tablesClosed, input.tablesClosed);
    const strangers = unknownPicks(manifest, input.modules);
    if (strangers.length > 0) {
      throw new ValidationFailedError(`"${key}" has no part to switch called ${strangers.map((id) => `"${id}"`).join(', ')}.`, { reason: 'NO_SUCH_PART', modules: strangers });
    }
    // A part built on an add-on that will not be there is left out: from here on the manifest is the app as it stands here.
    manifest = asInstalledHere(manifest, addOnsHereFor(addOnRows, addOnSteps.map((step) => step.key)), await tablesMadeFor(key, connectionId));
    // The switches an install over this key replaces, kept: the row is made anew below.
    const switchesBefore = prior === undefined ? null : readAppModules(prior.row.modules);

    // A resume re-plans against tables it made itself, so the reviewed
    // checksum no longer describes the database — by design.
    let checked =
      wanted.length > 0 && connectionId !== undefined
        ? await checkedPlan(key, manifest, connectionId, 'installed', resuming ? undefined : reviewed, answers, addOnRows)
        : undefined;
    if (checked !== undefined && input.unattended?.adaptForeignTables === false) refuseForeignEdits(key, checked.plan);

    // Re-installing the same key on this database takes its row again: one
    // install per database, and its id is what everything it owns is keyed by.
    let rowId: string;
    if (resuming) {
      rowId = prior.row.id;
    } else {
      /*
       * The bare addresses go to the first install of a key and stay with it.
       * Freed by that install's uninstall, they are taken again only when an
       * install asks for them: a link to the old copy never opens another.
       */
      if (input.bareAddress === true && others.some((m) => m.row.instanceSlug === '')) {
        throw new ConflictError(`Another copy of "${manifest.name}" has its plain addresses. Install this one under its own.`, 'CONFLICT', { reason: 'BARE_ADDRESS_TAKEN' });
      }
      const slug =
        input.adoptInstance !== undefined
          ? input.adoptInstance
          : others.length === 0 || input.bareAddress === true
          ? ''
          : slugForInstall(
              (await connectionsRepo(deps.meta, deps.credentialCrypto).findById(connectionId ?? ''))?.name ?? 'db',
              new Set(others.map((m) => m.row.instanceSlug)),
            );
      if (prior !== undefined) {
        // Over the install on this database: the same row, so what it owns (keyed by its id) stays its own.
        await manifests.reinstall(prior.row.id, {
          version,
          source,
          document: manifest,
          status: 'installing',
          modules: modulesFor(manifest, switchesBefore, input.modules),
          installedBy: userId,
          ...(connectionId === undefined ? {} : { connectionId }),
        });
        rowId = prior.row.id;
      } else {
        const row = await manifests.install({
          manifestKey: key,
          version,
          kind: 'app',
          source,
          document: manifest,
          // An app's install is for the database it reads (it always names one: an app has tables).
          scopeKey: connectionId ?? SERVER_SCOPE,
          instanceSlug: slug,
          // Remembered, not just used: this is also the connection the staff
          // surface reads at runtime.
          ...(connectionId === undefined ? {} : { connectionId }),
          installedBy: userId,
          status: 'installing',
          modules: modulesFor(manifest, switchesBefore, input.modules),
        });
        rowId = row.row.id;
        // A later install's screens open on its own address: its slug, an instance bound to its database.
        // Only a side that says it serves every install (`frontends[].instances`) is mounted again: an older build
        // knows one database, and its screens open for the first install only.
        // A legacy instance being made an install keeps its address whatever the build says: it was served there already.
        if (slug !== '' && connectionId !== undefined && manifest.kind === 'app' && (input.adoptInstance !== undefined || manifest.frontends.some((frontend) => (frontend as { instances?: boolean }).instances === true))) {
          await claimInstanceAddress(key, slug, connectionId, userId);
        }
        // The key's first install takes up the add-on links made while it was not installed.
        if (slug === '') await manifests.claimAttachments(key, rowId);
      }
    }
    if (resuming) await manifests.setModules(rowId, modulesFor(manifest, switchesBefore, input.modules));
    // Stops serving a replaced version at once; the new row is not served
    // until it is `installed`.
    await deps.installed.refresh();

    const tableRecords = appTablesRepo(deps.meta);
    let stage: 'add-ons' | 'tables' | 'pages' | 'seeds' | 'instance' | 'finish' = 'add-ons';
    let applied: { created: string[]; reused: string[] } | undefined;
    let writtenPages: Awaited<ReturnType<typeof writePages>>;
    let seeded: { written: Record<string, number>; kept: string[] } | undefined;
    let addOnsDone: AddOnsDone | undefined;
    let instanceDone: InstanceResult | undefined;
    try {
      /*
       * THE ADD-ONS FIRST, into the app's own database, so its tables can
       * be built on them. Kept if anything after fails: they are shared.
       */
      const addOnInstaller = addOnDeps();
      if (addOnSteps.length > 0 && addOnInstaller !== undefined) {
        await runAddOnSteps(addOnInstaller, {
          steps: addOnSteps,
          host: appHost(manifest, connectionId ?? null),
          connectionId: connectionId ?? null,
          actor: { id: userId, label: userLabel, kind: actor.kind, superAdmin: actor.superAdmin, can: actor.can },
          manifestRowId: rowId,
          publicAccess: grantsPublicAccess,
          maps: input.maps,
          roleTables: input.roleTables === true,
          publicWider: input.publicWider === true,
          tablesClosed,
        });
        // Their tables exist now: the app's plan is read again from the
        // database, so a foreign key into one is made with its real type.
        if (checked !== undefined && connectionId !== undefined && tablesComingFromAddOns(addOnRows).length > 0) {
          checked = await checkedPlan(key, manifest, connectionId, 'installed', undefined, { ...answers, stepsTaken: true });
        }
      }
      // The done line: every step this install took, this attempt or an earlier one.
      if (addOnInstaller !== undefined && namesAddOns(manifest)) {
        addOnsDone = await stepsAlreadyTaken(addOnInstaller, key, rowId);
      }
      stage = 'tables';
      const tablesPlan = checked;
      if (tablesPlan !== undefined && connectionId !== undefined) {
        await tableRecords.attach(connectionId, key, rowId);
        const pending = new Map<string, string>();
        const prefix = manifest.requiredSchema?.prefixed === true ? (answers.altPrefix ?? prefixFor(key)) : null;
        applied = await applyTables(
          tablesPlan,
          manifest,
          connectionId,
          { superAdmin: await actor.superAdmin(), createdBy: userId },
          {
            afterRenames: async () => {
              for (const [ref, id] of await recordTables({ key, manifest, rowId, connectionId, checked: tablesPlan, prefix })) pending.set(ref, id);
            },
            onCreated: async (ref) => {
              const id = pending.get(ref);
              if (id !== undefined) await tableRecords.setState(id, 'created');
            },
          },
        );
      }
      // The list of its sample rows, kept with its tables when it was removed, is taken back with them: the
      // sample is then still the sample — it can be removed, and is not offered a second time over itself.
      if (connectionId !== undefined) {
        const keptList = (await tableRecords.forInstall(connectionId, key)).find((record) => record.role === 'sample-ledger' && record.state === 'released');
        if (keptList !== undefined && tablesPlan !== undefined && tablesPlan.plan.reuse.length === 0) {
          // An install that starts on tables of its own reads none of the rows listed: that list is no longer its.
          await tableRecords.setState(keptList.id, 'dropped');
        } else if (keptList !== undefined && ((await deps.schemaTarget?.read(connectionId, new Set([keptList.tableName])))?.tables ?? []).some((table) => table.ref === keptList.tableName)) {
          await tableRecords.record({ appKey: key, manifestId: rowId, connectionId, ref: keptList.ref, tableName: keptList.tableName, owned: keptList.owned, state: 'created', role: 'sample-ledger', prefix: keptList.prefix });
        }
      }
      stage = 'pages';
      // Its parts once more, now that its tables have their real names: a public entry of a part is known by the ref it is served under.
      await manifests.setModules(rowId, modulesFor(manifest, switchesBefore, input.modules, tablesPlan?.plan.names ?? {}));
      writtenPages = await writePages(
        actor,
        host,
        manifest,
        rowId,
        connectionId ?? null,
        userId,
        true,
        tablesPlan?.plan.names,
        grantsPublicAccess,
        true,
        false,
        true,
        answers.pages,
        undefined,
        input.refundsUnticked,
        // A list is the card's answer, none unticked included. Absent, nobody was asked, so none is given.
        input.shippingUnticked,
        input.shippingUnticked === undefined,
      );
      /*
       * The rows its tables start with (`seeds`): after the rules, so each
       * row gets its table's own defaults, copies, numbers and codes; into
       * empty tables only, so "Install it again" after a stop adds none
       * twice, and a table kept from an earlier install stays the owner's.
       */
      stage = 'seeds';
      if (manifest.kind === 'app' && (manifest.seeds ?? []).length > 0 && connectionId !== undefined) {
        const rows = await writeSeeds({
          actor: { id: userId, label: userLabel, kind: actor.kind, superAdmin: actor.superAdmin, can: actor.can },
          manifest,
          connectionId,
          names: tablesPlan?.plan.names ?? {},
          readFile: async (path) => (await deps.store.readVerifiedFile(key, version, path)).bytes,
        });
        seeded = { written: rows.written, kept: rows.kept };
      }
      // Legal texts an earlier copy of the app kept in these tables (an install onto tables kept from before), copied once.
      if (manifest.kind === 'app' && manifest.legal?.import !== undefined) {
        const made = await manifests.findById(rowId);
        if (made !== null) await importLegalAdded(manifest, made.row, tablesPlan?.plan.names, host);
      }
      // The server's own look and words, when ticked: one transaction, its undo kept with the install.
      stage = 'instance';
      if (input.instance === true) instanceDone = await applyInstanceFor(manifest, rowId, input, userId, host);
      stage = 'finish';
      await placeFromManifest(manifest, userId);
      // Maps, asked once for the whole install by the first app that shows them: shown unless the installer said no.
      if (await mapsUnanswered(deps.meta, manifest)) {
        await settingsRepo(deps.meta).set('maps.enabled', input.maps ?? true, { updatedBy: userId });
        deps.mapsAnswered?.();
      }
      await manifests.setStatus(rowId, 'installed');
      // The add-ons' earlier versions, kept while the install could still stop.
      const installer = addOnDeps();
      if (installer !== undefined && namesAddOns(manifest)) await pruneNamedAddOns(installer.installer, manifest);
      await deps.installed.refresh();
      // Its placement and its status are what the surface gate reads.
      host.invalidateSurfaceSettings?.();
    } catch (error) {
      const records =
        connectionId === undefined ? [] : await tableRecords.forInstall(connectionId, key);
      const created = records.filter((r) => r.state === 'created').map((r) => r.ref);
      const pendingRefs = records.filter((r) => r.state === 'pending').map((r) => r.ref);
      const table = error instanceof AddOnInstallError && stage !== 'add-ons' ? (error.table ?? null) : null;
      // What the add-on steps did before the stop: kept, and not redone by "Try again".
      const addOnInstaller = addOnDeps();
      const keptAddOns = addOnInstaller === undefined ? undefined : await stepsAlreadyTaken(addOnInstaller, key, rowId);
      // Every table exists, so what failed inside the table step was the
      // re-read of the schema that follows the creates.
      const where = stage === 'tables' && pendingRefs.length === 0 && table === null ? 'introspect' : stage;
      const message = error instanceof Error ? error.message : String(error);
      const addOnsKept =
        keptAddOns === undefined || keptAddOns.installed.length + keptAddOns.updated.length + keptAddOns.attached.length === 0
          ? {}
          : { addOns: keptAddOns };
      await auditAppEvent(
        'app.install-failed',
        { key, version, stage: where, table, created, pending: pendingRefs, message, ...addOnsKept },
        userId,
        userLabel,
        actor.kind,
      );
      throw new ConflictError(
        `Installing "${key}" stopped at the ${where} step: ${message} ` +
          'Nothing was removed. Install it again to finish from where it stopped.',
        'APP_INSTALL_INCOMPLETE',
        { stage: where, table, created, pending: pendingRefs, cause: message, ...addOnsKept },
      );
    }

    const installed = (await manifests.findById(rowId))!;
    await auditAppEvent(
      'app.installed',
      {
        key,
        version,
        source,
        sides: surfaces.map((s) => s.side),
        ...(connectionId === undefined ? {} : { connectionId }),
        ...(applied === undefined ? {} : { created: applied.created, reused: applied.reused }),
        ...(resuming ? { resumed: true } : {}),
      },
      userId,
      userLabel,
      actor.kind,
    );

    return {
      key,
      version,
      ...(applied === undefined ? {} : { schema: applied }),
      source: installed.row.source,
      installedAt: installed.row.installedAt,
      connectionId: installed.row.connectionId,
      sides: surfaces.map((surface) => ({
        side: surface.side,
        prefix: surface.prefix,
        navAvailable: surface.manifest !== null,
      })),
      // Freshly installed and serving nothing is odd but not impossible (a
      // package with no `index.html` under either side). Say so here too,
      // rather than letting the receipt read better than the install went.
      // An app that declares no screen of its own is whole with none.
      missing: surfaces.length === 0 && !servesNothingByDesign(manifest),
      ...(writtenPages === undefined ? {} : { pages: writtenPages.pages }),
      ...(writtenPages?.rules === undefined ? {} : { rules: writtenPages.rules }),
      ...(writtenPages?.roles === undefined ? {} : { roles: writtenPages.roles }),
      ...((writtenPages?.roles?.shippingWithheld?.length ?? 0) === 0 ? {} : { shippingWithheld: writtenPages!.roles!.shippingWithheld }),
      ...(writtenPages?.publicAccess === undefined ? {} : { publicAccess: writtenPages.publicAccess }),
      ...(writtenPages?.outbox === undefined ? {} : { outbox: writtenPages.outbox }),
      ...documentsWaiting(writtenPages?.documents),
      ...(seeded === undefined ? {} : { seeds: seeded }),
      ...(addOnsDone === undefined ? {} : { addOns: addOnsDone }),
      ...instanceReply(instanceDone),
    };
  }

  /** Applies a file's deployment-wide part to this server, and tells open screens. */
  async function applyInstanceFor(
    manifest: Manifest,
    manifestId: string,
    answers: { instanceHosts?: Readonly<Record<string, readonly string[]>> | undefined },
    userId: string | null,
    host: InstallHost,
  ): Promise<InstanceResult | undefined> {
    const done = await applyInstance({
      meta: deps.meta,
      manifest,
      manifestId,
      answers: { instance: true, instanceHosts: answers.instanceHosts },
      readFile: async (path) => (await files.readVerifiedFile(manifest.key, manifest.version, path)).bytes,
      library: deps.library,
      userId,
    });
    if (done?.branding === true) host.publish?.('config-changed', INSTANCE_EVENTS.branding, {});
    if (done?.words === true) host.publish?.('config-changed', INSTANCE_EVENTS.i18n, {});
    if (done !== undefined && done.left.length > 0) host.log.info({ app: manifest.key, left: done.left }, 'parts of the server-wide part were left out');
    return done;
  }

  /**
   * WHAT AN UPDATE WOULD REFUSE, BEFORE IT MOVES ANYTHING: the update's own
   * checks, run as the update runs them, stopping where it would start to
   * write. Several copies moved in one go ("Install the rest") are each asked
   * first, so a refusal of one never leaves another already moved.
   *
   * `afterResume` asks about the update that follows a stopped one: a copy
   * whose update moved its version and stopped is finished first, and then
   * moved again when a newer version waits. That next update is asked here
   * as it will run once the first is finished, before either moves. What the
   * finishing writes never changes its answer on rights: someone without the
   * right to manage API keys, or to change the server's settings, finishes it
   * only when it changes nothing its live keys serve and writes nothing over
   * the server (the finish's own check), so what the next update's check of
   * those reads is the same before the finish as after it.
   */
  async function checkUpdate(actor: InstallActor, host: InstallHost, input: UpdateInput, options: { afterResume?: boolean } = {}): Promise<void> {
    await update(actor, host, input, true, options.afterResume === true);
  }

  /** A version that no longer carries the server-wide part puts back what the running one wrote: asked of whoever updates, and of whoever finishes one. */
  async function refuseInstanceRestore(manifest: Manifest, installed: InstalledManifest, to: string, actor: InstallActor): Promise<void> {
    const dropsInstance = !carriesInstance(manifest) && (await instanceValuesNow(deps.meta, installed.row.id)).some((value) => !value.changed);
    if (dropsInstance && !(await actor.can(PERMISSIONS.settingsManage))) {
      throw new ForbiddenError(
        `${to} of "${installed.row.manifestKey}" no longer changes the look and languages of the whole server, so updating puts back what it changed. That needs the permission to change the server’s settings: ask someone who has it to update it.`,
        'FORBIDDEN',
        { reason: 'INSTANCE_RESTORE_NEEDS_SETTINGS' },
      );
    }
  }

  async function update(actor: InstallActor, host: InstallHost, input: UpdateInput): Promise<UpdateAppReply>;
  async function update(actor: InstallActor, host: InstallHost, input: UpdateInput, checkOnly: true, afterResume: boolean): Promise<null>;
  async function update(actor: InstallActor, host: InstallHost, input: UpdateInput, checkOnly = false, afterResume = false): Promise<UpdateAppReply | null> {
    const { key } = input;
    const userId = actor.id;
    const userLabel = actor.label;

    // One install at a time: each copy of an app is updated (and reviewed) on its own, all to one version.
    const installed = (await resolveInstall(manifests, key, { installId: input.installId, connectionId: input.installId === undefined ? input.connectionId : undefined }, { kind: 'app' })) ?? undefined;
    if (installed === undefined) throw new NotFoundError(`"${key}" is not installed.`);

    /*
     * AN UPDATE THAT MOVED ITS VERSION AND STOPPED is finished by the same
     * update run again: its pages, rules, roles, mails, documents, keys and
     * starting rows are written for the version it recorded. A record whose
     * version never moved is from an update that stopped before it recorded
     * anything: that one simply runs again.
     */
    const updates = appUpdatesRepo(deps.meta);
    const unfinished = await updates.find(installed.row.id);
    // Asked about the update after the finish: checked from the version it recorded, as the next update runs.
    const resuming = unfinished !== null && unfinished.toVersion === installed.row.version && installed.document !== null && !(checkOnly && afterResume);
    if (unfinished !== null && resuming) {
      /*
       * Whoever finishes it is held to the same as whoever started it: what
       * its live keys serve changes only by someone who may manage API keys,
       * and the server-wide part is put back, or written, only by someone who
       * may change the server's settings.
       */
      const resumed = installed.document as Manifest;
      // The say on widening is only someone's who may manage API keys: refused first, whatever else would refuse.
      refusePublicWider(`"${key}" ${installed.row.version}`, [], input.body?.publicWider, await actor.can(PERMISSIONS.apiKeysManage));
      await refuseServedChanges(resumed, installed, await actor.can(PERMISSIONS.apiKeysManage));
      await refuseInstanceRestore(resumed, installed, installed.row.version, actor);
      const resumedInstance = await instanceRefusal(resumed, input.body?.instance, actor.can);
      if (resumedInstance !== null) throw resumedInstance;
      // …and so is what it would widen for the keys already using its endpoints: asked again, from the version it recorded.
      const resumedWider = installed.row.connectionId === null ? [] : await publicWiderOf({ manifest: resumed, connectionId: installed.row.connectionId, names: await appTablesRepo(deps.meta).realNames(installed.row.connectionId, key) });
      refusePublicWider(`"${key}" ${installed.row.version}`, resumedWider, input.body?.publicWider, await actor.can(PERMISSIONS.apiKeysManage));
      if (checkOnly) return null;
      const loosened = installed.row.connectionId === null ? [] : await loosenResumed(key, resumed, installed.row.connectionId, installed.row.id, input, actor, host);
      const finished = await writeUpdated(actor, host, input, installed, {
        manifest: installed.document as Manifest,
        from: unfinished.fromVersion,
        to: installed.row.version,
        fromTables: unfinished.fromTables,
        wider: new Map(resumedWider.map((entry) => [entry.ref, entry.reasons])),
      });
      return loosened.length === 0 ? finished : { ...finished, loosened };
    }
    if (unfinished !== null && !checkOnly) await updates.finish(installed.row.id);

    const from = installed.row.version;
    const to = (await deps.store.versions(key)).find(
      (candidate) => compareSemver(candidate, from) > 0,
    );
    if (to === undefined) {
      throw new NotFoundError(
        `No newer version of "${key}" than ${from} is staged. Download or upload one first.`,
      );
    }
    // Uploaded bytes the server's operator has not passed: the version that is live stays live.
    await (deps.packageReviews ?? NO_PACKAGE_REVIEWS).refuseHeld('app', key, to);

    // Re-hash and re-validate, exactly as install does: an update cannot
    // carry past the checks what an install could not.
    let manifest: Manifest;
    try {
      manifest = await verifiedManifest(key, to);
    } catch (error) {
      await auditAppEvent(
        'app.verify-refused',
        { key, version: to, from, reason: refusalReason(error) },
        userId,
        userLabel,
        actor.kind,
      );
      throw error;
    }

    const refused = updateRefusal(manifest, from);
    if (refused !== null) {
      await auditAppEvent(
        'app.verify-refused',
        { key, version: to, from, reason: 'UPDATE_NOT_SUPPORTED' },
        userId,
        userLabel,
        actor.kind,
      );
      throw refused;
    }
    refusePlannedOnly(manifest, `"${key}"`);

    // A detached copy takes no update from its publisher: it is held to `local`, the owner's own files.
    const changed = publisherChangeRefusal(manifest, heldPublisherOf(installed));
    if (changed !== null) {
      await auditAppEvent('app.verify-refused', { key, version: to, from, reason: 'PUBLISHER_CHANGED' }, userId, userLabel, actor.kind);
      throw changed;
    }
    const otherLineage = lineageRefusal(manifest, await copiesOf(key));
    if (otherLineage !== null) {
      await auditAppEvent('app.verify-refused', { key, version: to, from, reason: 'LINEAGE_DIFFERS' }, userId, userLabel, actor.kind);
      throw otherLineage;
    }

    const surfaces = surfacesOfInstalled(files, { key, version: to });
    if (surfaces.length === 0 && !servesNothingByDesign(manifest)) {
      throw new ValidationFailedError(`"${key}@${to}" carries no surface to serve.`, {
        reason: 'NO_SURFACE',
      });
    }

    // What the new version adds to the app's public access is allowed as
    // at install: only by someone who may hand out API keys.
    const canGrantKeys = await actor.can(PERMISSIONS.apiKeysManage);
    const asksPublicAccess = manifest.kind === 'app' && (manifest.publicAccess ?? []).length > 0;
    if (asksPublicAccess && input.body?.publicAccess === true && !canGrantKeys) {
      throw new ForbiddenError(
        `"${key}" asks for public access, which only someone who may manage API keys can allow. ` +
          'Update it without public access, or ask someone who can.',
      );
    }
    // The say on widening is only someone's who may manage API keys: refused first, whatever else would refuse.
    refusePublicWider(`"${key}" ${to}`, [], input.body?.publicWider, canGrantKeys);
    await refuseServedChanges(manifest, installed, canGrantKeys);
    const partsRefused = await savedPartsRefusal(manifest, actor.can);
    if (partsRefused !== null) throw partsRefused;
    const instanceRefused = await instanceRefusal(manifest, input.body?.instance, actor.can);
    if (instanceRefused !== null) throw instanceRefused;
    /*
     * A VERSION THAT NO LONGER CARRIES THE SERVER-WIDE PART puts back what the
     * running one wrote over the server, as the uninstall would: that is a
     * change of the server's settings, asked of whoever updates.
     */
    await refuseInstanceRestore(manifest, installed, to, actor);

    /*
     * AN ADD-ON MOUNTED ON THIS APP MUST STILL WORK WITH IT. A new version
     * outside an attached add-on's (binding) range is refused, naming the
     * add-on — never a silent detach, which would take a feature away
     * without anyone deciding to.
     */
    const outOfRange = await attachedRangeRefusal({ meta: deps.meta, credentialCrypto: deps.credentialCrypto }, key, to);
    if (outOfRange !== null) throw outOfRange;
    // The add-ons the NEW version names, decided before anything moves.
    const addOnRows = await addOnRowsFor(manifest, installed.row.connectionId, true);
    const addOnSteps = decideAddOnSteps(manifest.name, addOnRows, (input.body?.addOns ?? []) as AddOnChoice[]);
    // A part built on an add-on that is not there for the app is left out of this version too.
    manifest = asInstalledHere(manifest, addOnsHereFor(addOnRows, addOnSteps.map((step) => step.key)), await tablesMadeFor(key, installed.row.connectionId));

    /*
     * WHAT THE NEW VERSION'S ROLES HOLD MORE OF AN ADD-ON'S TABLES is said on
     * the check and given only when the operator allows it (`roleTables:
     * true`): a role that may now read a supplier's address, or change rows
     * it only read, is the owner's call, never an update's side effect.
     * Refused before anything moves.
     */
    const updating = new Set(addOnSteps.filter((step) => step.action === 'update').map((step) => step.key));
    // Another app's role is asked about only for an add-on this update does bring a newer version of.
    const wider = (await roleTablesForCheck(manifest, addOnRows, installed.row.connectionId)).filter((entry) => entry.wider !== undefined && (entry.app === undefined || updating.has(entry.addOn)));
    if (wider.length > 0 && input.body?.roleTables !== true) {
      const said = wider.map((entry) => widerWords({ ...entry, wider: entry.wider! }));
      throw new ValidationFailedError(
        `"${key}" ${to} lets its roles do more with an add-on's tables than ${from} did: ${said.join('; ')}. ` +
          'Check the update and allow it ("roleTables": true), or keep the running version.',
        { reason: 'ROLE_TABLES_WIDER', roleTables: wider.map((entry) => ({ ...(entry.app === undefined ? {} : { app: entry.app, appName: entry.appName }), role: entry.role, roleName: entry.roleName, addOn: entry.addOn, table: entry.table, wider: entry.wider! })) },
      );
    }

    /*
     * WHAT THE NEW VERSION'S ROLES ARE GIVEN THAT THE RUNNING ONE'S WERE NOT:
     * finding and erasing anybody the workspace keeps (`privacy:@:people`),
     * or an add-on's settings that every app it serves shares. Each is given
     * once, so an update would hand it over unasked: said on the check and
     * given only when the operator allows it (`roleGrants: true`). Refused
     * before anything moves.
     */
    const newGrants = grantsAdded(installed.document as Manifest | null, manifest);
    if ((newGrants.privacyGrants.length > 0 || newGrants.addOnGrants.length > 0 || newGrants.refundGrants.length > 0 || newGrants.peopleGrants.length > 0 || newGrants.leaveReportGrants.length > 0 || newGrants.legalGrants.length > 0 || newGrants.shippingGrants.length > 0 || newGrants.deskGrants.length > 0) && input.body?.roleGrants !== true) {
      const said = [
        ...newGrants.privacyGrants.map((grant) => `"${grant.roleName}" may find, download and erase people's data`),
        ...newGrants.refundGrants.map((grant) => `"${grant.roleName}" may refund the app's online payments`),
        ...newGrants.peopleGrants.map((grant) => `"${grant.roleName}" may invite and suspend the app's staff`),
        ...newGrants.leaveReportGrants.map((grant) => `"${grant.roleName}" may make the accountant's leave report`),
        ...newGrants.legalGrants.map((grant) => `"${grant.roleName}" may write and publish the app's legal texts`),
        ...newGrants.shippingGrants.map((grant) => `"${grant.roleName}" may ${grant.action === 'book' ? 'buy shipping labels' : grant.action === 'cancel' ? 'ask for a shipping label to be refunded' : 'declare customs'}`),
        ...newGrants.deskGrants.map((grant) => `"${grant.roleName}" may ${DESK_RIGHT_SAID[grant.action]}`),
        ...newGrants.addOnGrants.map((grant) => `"${grant.roleName}" may change the settings of the add-on "${grant.addOn}"`),
      ];
      throw new ValidationFailedError(
        `"${key}" ${to} gives its roles more than ${from} did: ${said.join('; ')}. ` +
          'Check the update and allow it ("roleGrants": true), or keep the running version.',
        { reason: 'ROLE_GRANTS_ADDED', privacyGrants: newGrants.privacyGrants, addOnGrants: newGrants.addOnGrants, refundGrants: newGrants.refundGrants, peopleGrants: newGrants.peopleGrants, leaveReportGrants: newGrants.leaveReportGrants, legalGrants: newGrants.legalGrants, shippingGrants: newGrants.shippingGrants, deskGrants: newGrants.deskGrants },
      );
    }

    /*
     * WHAT THE NEW VERSION WOULD LET THE KEYS ALREADY USING ITS ENDPOINTS SEE
     * OR DO MORE OF (a column a shop page now reads, say) is said on the check
     * and saved only when the operator allows it (`publicWider: true`), and
     * only by someone who may manage API keys. Refused before anything moves.
     */
    const wideningIn = installed.row.connectionId;
    const publicWider =
      wideningIn === null
        ? []
        : await publicWiderOf({
            manifest,
            connectionId: wideningIn,
            names: await appTablesRepo(deps.meta).realNames(wideningIn, key),
            bringing: addOnRows.filter((row) => addOnSteps.some((step) => step.key === row.key)),
          });
    refusePublicWider(`"${key}" ${to}`, publicWider, input.body?.publicWider, canGrantKeys);
    /*
     * …nor may somebody who cannot give that yes close what visitors use now:
     * no later step gives it back, only the yes at the update after this one.
     */
    if (!canGrantKeys && wideningIn !== null) {
      const closing = await publicClosingOf({
        manifest,
        connectionId: wideningIn,
        names: await appTablesRepo(deps.meta).realNames(wideningIn, key),
        bringing: addOnRows.filter((row) => addOnSteps.some((step) => step.key === row.key)),
      });
      if (closing.length > 0) {
        throw new ForbiddenError(
          `This version of "${key}" replaces what visitors use now (${closing.map((entry) => `"${entry.ref}"`).join(', ')}), ` +
            'which only someone who may manage API keys can allow, and without it that would close. Ask someone who can to update it.',
          'FORBIDDEN',
          { reason: 'PUBLIC_ACCESS_CLOSES' },
        );
      }
    }
    // …and an add-on it updates may take a table from roles that reach it today: gone on with only when that was seen.
    const tablesClosed = await tablesClosedOf(manifest, addOnRows.filter((row) => updating.has(row.key)), installed.row.connectionId);
    refuseTablesClosed(`"${key}" ${to}`, tablesClosed, input.body?.tablesClosed);

    /*
     * Tables against the connection the installed row ALREADY has, never a
     * new one: switching databases is an uninstall and an install, where
     * the operator is asked. New tables are created; a table missing columns
     * refuses the update (COLUMNS_REQUIRED) and leaves the running version
     * untouched.
     */
    const wanted = manifest.requiredSchema?.tables ?? [];
    const connectionId = installed.row.connectionId;
    let names: Record<string, string> | undefined;
    let applied: { created: string[]; reused: string[] } | undefined;
    if (wanted.length > 0) {
      if (connectionId === null) {
        throw new ValidationFailedError(
          `"${key}" ${to} needs ${String(wanted.length)} table(s), and ${from} was installed ` +
            'without a connection. Uninstall it and install it against the database it should read.',
          { reason: 'NO_CONNECTION', tables: wanted.map((table) => table.ref) },
        );
      }
      /*
       * The check the operator saw for this version, when they saw one: its
       * checksum, and what they chose for a new table whose name is taken.
       * A different PREFIX is not an update's to choose — the app's tables
       * stay where they are; that is an uninstall and an install.
       *
       * With add-ons to install first, the checked plan is made BEFORE
       * they move (it refuses with nothing written), and the tables are
       * then planned again against the add-ons' tables as they are.
       */
      if (addOnSteps.length > 0) {
        await checkedPlan(
          key,
          manifest,
          connectionId,
          'updated',
          input.body?.planChecksum,
          updateAnswers(input.body),
          addOnRows,
        );
      }
    }
    // Asked only what it would refuse: nothing has moved, and nothing does.
    if (checkOnly) return null;
    /*
     * THE ORDER, AND WHY IT CAN BE FINISHED.
     *
     * Add-ons installed or connected for it first (its new tables may
     * point at theirs), then its tables, then the add-ons it UPDATES — an
     * update makes no table, so nothing of the app's waits on one — and
     * the app's own row moves last. Stopped anywhere, the running version
     * is still inside the range of every add-on it runs on, the add-ons'
     * earlier versions are still on disk, and updating again finishes:
     * each step already taken is found done.
     */
    const addOnInstaller = addOnDeps();
    let addOnsDone: AddOnsDone | undefined = namesAddOns(manifest) ? { installed: [], updated: [], attached: [] } : undefined;
    const { early: earlySteps, late: lateSteps } = splitAddOnSteps(addOnSteps);
    const runSteps = async (steps: readonly AddOnStep[]): Promise<void> => {
      if (steps.length === 0 || addOnInstaller === undefined) return;
      const done = await runAddOnSteps(addOnInstaller, {
        steps,
        host: appHost(manifest, connectionId),
        connectionId,
        actor: { id: userId, label: userLabel, kind: actor.kind, superAdmin: actor.superAdmin, can: actor.can },
        manifestRowId: installed.row.id,
        publicAccess: input.body?.publicAccess === true && (await actor.can(PERMISSIONS.apiKeysManage)),
        roleTables: input.body?.roleTables === true,
        // Asked on the check above and refused there unless allowed.
        publicWider: input.body?.publicWider === true,
        tablesClosed,
      });
      addOnsDone = {
        installed: [...(addOnsDone?.installed ?? []), ...done.installed],
        updated: [...(addOnsDone?.updated ?? []), ...done.updated],
        attached: [...(addOnsDone?.attached ?? []), ...done.attached],
      };
    };
    let stage: 'add-ons' | 'tables' | 'add-on-updates' | 'public-access' | 'retired-columns' | 'derived-columns' | 'people-carry' | 'finish' = 'add-ons';
    let derived: Awaited<ReturnType<typeof fillAddedDerived>> = undefined;
    try {
      await runSteps(earlySteps);
      stage = 'tables';
      if (wanted.length > 0 && connectionId !== null) {
        const made = await createTables(
          key,
          manifest,
          connectionId,
          'updated',
          { superAdmin: await actor.superAdmin(), createdBy: userId },
          addOnSteps.length > 0 ? undefined : input.body?.planChecksum,
          { ...updateAnswers(input.body), ...(addOnSteps.length > 0 ? { stepsTaken: true as const } : {}) },
          // Planned against the add-ons' tables as they now are.
          addOnSteps.length > 0 ? undefined : addOnRows,
        );
        applied = { created: made.created, reused: made.reused };
        names = made.names;
      }
      stage = 'add-on-updates';
      await runSteps(lateSteps);
      /*
       * What the new version no longer declares comes out of the app's
       * keys now: before the version is recorded, so a failure here is
       * an update to finish, and before anything below that may fail and
       * be swallowed. Whatever the operator says about what it adds, and
       * whether or not the guests' key is still live.
       */
      stage = 'public-access';
      if (connectionId !== null && deps.publicAccess !== undefined && manifest.kind === 'app') {
        const access = deps.publicAccess;
        try {
          await takeBackPublicAccess({
            service: access.service,
            meta: deps.meta,
            manifest,
            connectionId,
            names: names ?? (await appTablesRepo(deps.meta).realNames(connectionId, key)),
            view: await access.viewFor(connectionId),
            onCommitted: publicAccessRecorder(actor, key, connectionId, userId),
            // An add-on this version still names, and that is here for it, keeps its entries on the key.
            addOns: await liveAddOnsFor(deps.meta, manifest, connectionId),
          });
        } finally {
          access.onChange?.();
        }
      }
      // A column this version no longer declares: made optional, and turned into links, once.
      stage = 'retired-columns';
      if (connectionId !== null) await retireAdded(manifest, installed.document, connectionId, names, host, actor);
      // What this version works out that the one before did not, filled for the rows already there.
      stage = 'derived-columns';
      if (connectionId !== null) derived = await fillAddedDerived(manifest, installed.document, connectionId, userId, names, host);
      // What this version carries over once from what the app kept before the consent log: an old unsubscribe mark, an old tick.
      stage = 'people-carry';
      if (connectionId !== null) await carryAdded(manifest, installed.document, connectionId, names, host);
      stage = 'finish';
      // Kept until what the version brings is written: run again, the update finishes from here.
      await updates.begin({ manifestId: installed.row.id, fromVersion: from, toVersion: to, fromTables: tableRefsOf(installed.document) });
      await manifests.setVersion(installed.row.id, { version: to, document: manifest });
      await offUnreached(actor, key, installed.row.id);
      // Over the switches as they stand now, not as they stood when this began: one flipped meanwhile is kept.
      await manifests.setModules(installed.row.id, modulesFor(manifest, await manifests.modulesOfRow(installed.row.id), undefined, names ?? (connectionId === null ? {} : await appTablesRepo(deps.meta).realNames(connectionId, key))));
      forgetClosedDoors(deps.meta);
    } catch (error) {
      // A refusal before anything was written stays the refusal it is.
      if (earlySteps.length === 0 && (stage === 'add-ons' || stage === 'tables') && error instanceof AppError && error.statusCode < 500) {
        throw error;
      }
      const message = error instanceof Error ? error.message : String(error);
      await auditAppEvent(
        'app.update-failed',
        { key, from, to, stage, message, ...(addOnsDone === undefined ? {} : { addOns: addOnsDone }) },
        userId,
        userLabel,
        actor.kind,
      );
      throw new AppError(
        409,
        'APP_UPDATE_INCOMPLETE',
        `Updating "${key}" to ${to} stopped at the ${stage} step: ${message} ` +
          `Nothing was undone and ${from} is still running. Update it again to finish.`,
        { stage, from, to, cause: message, ...(addOnsDone === undefined ? {} : { addOns: addOnsDone }) },
      );
    }
    return writeUpdated(actor, host, input, installed, { manifest, from, to, fromTables: tableRefsOf(installed.document), names, applied, derived, addOnsDone, wider: new Map(publicWider.map((entry) => [entry.ref, entry.reasons])) });
  }

  /**
   * WHAT AN UPDATE WRITES ONCE ITS VERSION HAS MOVED: the pages, rules, roles,
   * mails, documents and keys of the new version, the starting rows of the
   * tables it brings, and the versions it leaves behind. Strict: a part that
   * cannot be written stops the update with the step it stopped at, the
   * unfinished update stays recorded, and the same update run again finishes
   * it from here (`appUpdatesRepo`). Nothing written before is undone.
   */
  async function writeUpdated(
    actor: InstallActor,
    host: InstallHost,
    input: UpdateInput,
    installed: InstalledManifest,
    done: {
      manifest: Manifest;
      from: string;
      to: string;
      /** The table refs the version before had. */
      fromTables: readonly string[];
      names?: Record<string, string> | undefined;
      applied?: { created: string[]; reused: string[] } | undefined;
      derived?: Awaited<ReturnType<typeof fillAddedDerived>> | undefined;
      addOnsDone?: AddOnsDone | undefined;
      /** The endpoints the check listed as widening, allowed by the operator (`publicWider`): only these show more. */
      wider?: ReadonlyMap<string, readonly string[]> | undefined;
    },
  ): Promise<UpdateAppReply> {
    const { key } = input;
    const userId = actor.id;
    const userLabel = actor.label;
    const { manifest, from, to, names, applied, derived, addOnsDone } = done;
    const connectionId = installed.row.connectionId;
    const updates = appUpdatesRepo(deps.meta);
    const surfaces = surfacesOfInstalled(files, { key, version: to });
    const canGrantKeys = await actor.can(PERMISSIONS.apiKeysManage);
    const addOnInstaller = addOnDeps();
    let stage: 'pages' | 'seeds' | 'instance' = 'pages';
    let writtenPages: Awaited<ReturnType<typeof writePages>>;
    let seeded: { written: Record<string, number>; kept: string[] } | undefined;
    let instanceDone: InstanceResult | undefined;
    try {
      await deps.installed.refresh();
      // New pages are added, untouched ones rebuilt for this version, and
      // any page an operator edited is left exactly as it is.
      /*
       * Public access follows the version where the operator allowed it at
       * install (the app still holds the live key it was given then), or
       * where they allow it now. What the version ADDS — an entry the app's
       * key does not hold, a key it never had, a staff screen's key opening
       * without a sign-in — is given only when the operator says so on the
       * check (`publicAccess: true`), and only by someone who may manage API
       * keys. Not saying so gives nothing new. What it no longer declares
       * was taken back above, either way.
       */
      // This install's own consent: a live key of its own on its own database. Another copy's key allows nothing here.
      const keepsPublicAccess = await holdsPublicAccess(key, installed.row.id, connectionId);
      const consent = input.body?.publicAccess;
      const grant =
        consent === true && canGrantKeys
          ? (true as const)
          : !canGrantKeys
            ? { refusal: 'only someone who may manage API keys can allow it' }
            : { refusal: consent === false ? 'not allowed with this update' : 'not asked for with this update: send "publicAccess": true to allow it' };
      writtenPages = await writePages(
        actor,
        host,
        manifest,
        installed.row.id,
        connectionId,
        userId,
        false,
        names,
        keepsPublicAccess || consent === true,
        grant,
        false,
        // Strict: a part of the new version that cannot be written stops the update, to be finished.
        true,
        updateAnswers(input.body).pages,
        // What the operator allowed it to widen for the keys already using its endpoints: the list the check refused without the say.
        done.wider,
      );

      /*
       * Starting rows only for the tables THIS version brings: a table the
       * version before already had is the owner's by now, empty or not. After
       * the rules, as at install. A row that is refused stops the update, as
       * a page does; run again, a table that holds rows already is left alone.
       */
      stage = 'seeds';
      if (manifest.kind === 'app' && (manifest.seeds ?? []).length > 0 && connectionId !== null) {
        const hadBefore = new Set(done.fromTables);
        const brought = new Set((manifest.requiredSchema?.tables ?? []).map((table) => table.ref).filter((ref) => !hadBefore.has(ref)));
        if (brought.size > 0) {
          const rows = await writeSeeds({
            actor: { id: userId, label: userLabel, kind: actor.kind, superAdmin: actor.superAdmin, can: actor.can },
            manifest,
            connectionId,
            names: names ?? (await appTablesRepo(deps.meta).realNames(connectionId, key)),
            readFile: async (path) => (await deps.store.readVerifiedFile(key, to, path)).bytes,
            only: brought,
          });
          seeded = { written: rows.written, kept: rows.kept };
        }
      }
      /*
       * An earlier version's legal texts, copied once (never stops the
       * update). After the starting rows: a table of versions this version
       * brings holds its rows only from here. A resumed update comes this way.
       */
      await importLegalAdded(manifest, installed.row, names, host);
      /*
       * The new version's deployment-wide part, when ticked: written again in
       * one transaction, the first undo kept, and what this version no longer
       * carries put back. Asked again here: a resumed update comes this way.
       */
      stage = 'instance';
      if (input.body?.instance === true) {
        const refused = await instanceRefusal(manifest, true, actor.can);
        if (refused !== null) throw refused;
        instanceDone = await applyInstanceFor(manifest, installed.row.id, input.body, userId, host);
      } else if (!carriesInstance(manifest)) {
        // The new version carries none: what the running one wrote is put back (a value somebody changed since stays theirs).
        const undone = await undoInstance(deps.meta, installed.row.id, userId);
        if (undone.branding) host.publish?.('config-changed', INSTANCE_EVENTS.branding, {});
        if (undone.words) host.publish?.('config-changed', INSTANCE_EVENTS.i18n, {});
        if (undone.restored.length + undone.kept.length > 0) instanceDone = { written: [], restored: undone.restored, left: [], branding: undone.branding, words: undone.words };
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await updates.stopped(installed.row.id, stage);
      await auditAppEvent('app.update-failed', { key, from, to, stage, message }, userId, userLabel, actor.kind);
      throw new AppError(
        409,
        'APP_UPDATE_INCOMPLETE',
        `Updating "${key}" to ${to} stopped at the ${stage} step: ${message} ` +
          `${to} is recorded and what it brings is written up to there. Update it again to finish.`,
        { stage, from, to, cause: message },
      );
    }
    await updates.finish(installed.row.id);

    // D11: older versions go only AFTER the new one is recorded and served,
    // so a failure anywhere above leaves the running version on disk.
    const pruned: string[] = [];
    // A version another install of the key still runs stays: an update of every copy moves them one at a time.
    const stillRun = new Set((await manifests.listByKey(key)).map((one) => one.row.version));
    for (const old of await deps.store.versions(key)) {
      if (compareSemver(old, to) >= 0 || stillRun.has(old)) continue;
      await deps.store.removeVersion(key, old);
      pruned.push(old);
    }
    // And the add-ons' earlier versions, kept until now.
    if (addOnInstaller !== undefined) await pruneNamedAddOns(addOnInstaller.installer, manifest);

    await auditAppEvent(
      'app.updated',
      {
        key,
        from,
        to,
        pruned,
        sides: surfaces.map((s) => s.side),
        ...(connectionId === null ? {} : { connectionId }),
        ...(applied === undefined ? {} : { created: applied.created, reused: applied.reused }),
        ...(derived === undefined ? {} : { derived: derived.fill }),
      },
      userId,
      userLabel,
      actor.kind,
    );

    return {
      app: {
        key,
        version: to,
        ...(applied === undefined ? {} : { schema: applied }),
        source: installed.row.source,
        installedAt: installed.row.installedAt,
        connectionId,
        sides: surfaces.map((surface) => ({
          side: surface.side,
          prefix: surface.prefix,
          navAvailable: surface.manifest !== null,
        })),
        missing: surfaces.length === 0 && !servesNothingByDesign(manifest),
        ...(writtenPages === undefined ? {} : { pages: writtenPages.pages }),
        ...(bothRules(derived?.rules, writtenPages?.rules) === undefined ? {} : { rules: bothRules(derived?.rules, writtenPages?.rules) }),
        ...(writtenPages?.roles === undefined ? {} : { roles: writtenPages.roles }),
        ...(writtenPages?.publicAccess === undefined ? {} : { publicAccess: writtenPages.publicAccess }),
        ...(writtenPages?.outbox === undefined ? {} : { outbox: writtenPages.outbox }),
        ...documentsWaiting(writtenPages?.documents),
        ...(seeded === undefined ? {} : { seeds: seeded }),
        ...(addOnsDone === undefined ? {} : { addOns: addOnsDone }),
        ...instanceReply(instanceDone),
      },
      from,
      to,
      pruned,
    };
  }

  /**
   * What the add-on installer may ask of this service: the port carries no
   * schema target, so the two members that need it take this server's own.
   */
  /**
   * The rows a manifest's tables start with. Read against the database as it
   * is now — its tables just made, its rules just written — and written in the
   * installing person's language.
   */
  async function writeSeeds(input: Parameters<InstallCore['writeSeeds']>[0]): ReturnType<InstallCore['writeSeeds']> {
    const { actor, manifest, connectionId } = input;
    if (deps.schemaTarget?.data === undefined) {
      throw new ValidationFailedError(`"${manifest.key}" starts with rows of its own, which this instance cannot write: no database handle is wired into the install here.`, { reason: 'SEEDS_UNAVAILABLE' });
    }
    const source = await deps.schemaTarget.data(connectionId);
    return writeManifestSeeds({
      meta: deps.meta,
      manifest,
      names: input.names,
      view: await loadSnapshotView(deps.meta, connectionId, { lists: true }),
      source: source as Parameters<typeof writeManifestSeeds>[0]['source'],
      actor: actor.id === null ? null : { id: actor.id, label: actor.label },
      locale: (await userPrefsRepo(deps.meta).resolve(actor.id)).locale,
      readFile: input.readFile,
      ...(input.only === undefined ? {} : { only: input.only }),
    });
  }

  /**
   * THE COLUMNS THIS VERSION WORKS OUT THAT THE ONE BEFORE DID NOT — a copy, a
   * formula, a total, a balance — filled for the rows already there
   * (`derived-fill.ts`), as a stage of an update or an apply, before the new
   * version is recorded: a failure is an update to finish, and finishing it
   * works the same columns out again. The new version's rules are written
   * first (the later write of them finds them there), since the fill reads
   * each rule as the write path does. Nothing to fill: nothing is written here.
   */
  async function fillAddedDerived(
    manifest: Manifest,
    previous: unknown,
    connectionId: string,
    userId: string | null,
    names: Readonly<Record<string, string>> | undefined,
    host: InstallHost,
  ): Promise<{ rules: RulesResult; fill: DerivedFillResult } | undefined> {
    const columns = addedDerivedColumns(previous, manifest);
    if (columns.length === 0) return undefined;
    if (deps.schemaTarget?.data === undefined) {
      host.log.warn({ app: manifest.key, columns }, 'the columns this version works out were not filled for the rows already there: no database handle is wired into the install here');
      return undefined;
    }
    const rules = await writeManifestRules({ meta: deps.meta, manifest, connectionId, createdBy: userId, refuse: false });
    const source = (await deps.schemaTarget.data(connectionId)) as Pick<Parameters<typeof fillDerivedColumns>[0], 'db' | 'dialect'>;
    const view = await loadSnapshotView(deps.meta, connectionId, { lists: true });
    const real = names ?? (await appTablesRepo(deps.meta).realNames(connectionId, manifest.key));
    const currency = async (): Promise<string | null> => (await connectionTenantConfig(deps.meta, connectionId))?.currency ?? null;
    // The sample's rows are filled with the rest, by nobody's hand (a number without gaps, and the text made from it).
    const filling = [...new Set(columns.map((column) => real[column.table] ?? column.table))].flatMap((id) => {
      const found = tableOfReal(view.model, id);
      return found === undefined ? [] : [{ table: view.table(found.id) }];
    });
    // One transaction, filled whole or not at all; given up in a lock race with the live app's writes (a deadlock), run again.
    const fill = await retryLockRace(
      () => ownWrite(deps.meta, { connectionId, view, db: source.db, dialect: source.dialect }, filling, (around) => source.db.transaction().execute((trx) => around(trx, async () => {
        const done = await fillDerivedColumns({ db: trx, dialect: source.dialect, view, columns, realName: (ref) => real[ref] ?? ref, currency });
        // A total goes by one of them, and a row has none: nothing is filled, and the update says which.
        const lost = await leftEmpty(manifest, done.filled, async (ref, column) => {
          const found = tableOfReal(view.model, real[ref] ?? ref);
          if (found === undefined) return 0;
          const row = (await trx.selectFrom(found.id as never).select((eb) => eb.fn.countAll().as('n')).where(column as never, 'is', null as never).executeTakeFirst()) as { n: unknown } | undefined;
          return Number(row?.n ?? 0);
        });
        if (lost !== null) throw new ValidationFailedError(lost, { reason: 'TOTAL_ON_EMPTY' });
        return done;
      }))),
      { onRetry: (attempt, error) => host.log.info({ app: manifest.key, attempt, err: error }, 'the columns this version works out lost a lock race with a write; filling them again') },
    );
    if (fill.skipped.length > 0) host.log.info({ app: manifest.key, skipped: fill.skipped }, 'columns this version works out, left as they were');
    return { rules, fill };
  }

  /**
   * WHAT THIS VERSION CARRIES OVER ONCE that the one before did not
   * (`people-carry.ts`): an old "unsubscribed" column onto the do-not-email
   * list, an old tick into the consent column. A stage of an update or an
   * apply, before the new version is recorded; finishing the update again
   * carries nothing twice.
   */
  async function carryAdded(manifest: Manifest, previous: unknown, connectionId: string, names: Readonly<Record<string, string>> | undefined, host: InstallHost): Promise<void> {
    const steps = addedCarries(previous, manifest);
    if (steps.length === 0) return;
    if (deps.schemaTarget?.data === undefined || deps.consent === undefined) {
      host.log.warn({ app: manifest.key, carries: steps.length }, 'what this version carries over was not carried: no database handle or consent log is wired into the install here');
      return;
    }
    const source = (await deps.schemaTarget.data(connectionId)) as { db: Parameters<typeof carryPeople>[0]['db']; dialect: Parameters<typeof carryPeople>[0]['dialect'] };
    const view = await loadSnapshotView(deps.meta, connectionId, { lists: true });
    const real = names ?? (await appTablesRepo(deps.meta).realNames(connectionId, manifest.key));
    const own: OwnWriter = (about, run) => ownWrite(deps.meta, { connectionId, view, db: source.db, dialect: source.dialect }, about, run);
    const result = await carryPeople({ own, consent: deps.consent, manifest, steps, connectionId, view, db: source.db, dialect: source.dialect, names: real });
    host.log.info({ app: manifest.key, ...result }, 'carried over once: the do-not-email list and the consent columns');
  }

  /**
   * AN EARLIER VERSION'S LEGAL TEXTS, COPIED INTO ADMINIUM ONCE PER INSTALL
   * (`legal/import.ts`): on the install or update whose manifest says where
   * they were kept, until a done marker says it happened. Never stops what
   * it runs in: a failure is logged and kept, and the next update tries again.
   */
  async function importLegalAdded(manifest: Manifest, row: { id: string; manifestKey: string; instanceSlug: string; connectionId: string | null }, names: Readonly<Record<string, string>> | undefined, host: InstallHost): Promise<void> {
    if (manifest.kind !== 'app' || manifest.legal?.import === undefined || row.connectionId === null) return;
    const target = deps.schemaTarget;
    if (target?.data === undefined) {
      host.log.warn({ app: manifest.key }, 'the legal texts an earlier version kept were not copied: no database handle is wired into the install here');
      return;
    }
    try {
      const install = importingInstall(row, manifest, grantKeyOf(row as Parameters<typeof grantKeyOf>[0]));
      const data = target.data;
      await importLegalTexts({ meta: deps.meta, data: async (connectionId) => ((await data(connectionId)) as { db: LegalImportDeps['data'] extends (id: string) => Promise<infer Db> ? Db : never }).db, log: host.log }, install, names);
    } catch (error) {
      host.log.warn({ app: manifest.key, err: error }, 'the legal texts an earlier version kept were not copied: tried again on the next update');
    }
  }

  /**
   * AN UPDATE FINISHED AGAIN, ON A TABLE STILL HOLDING A COLUMN NOT NULL that
   * the recorded version requires only on a condition (`requiredWhen`): an
   * update from before Adminium made such a column optional stopped at its
   * rules, and finishing it goes straight to them. The column is made
   * optional first, as the update's tables step now does (`drop-not-null`),
   * and nothing else is changed: only on a table the app made, as the
   * update's own plan would. What it made optional (`table.column`, by the
   * app's names) is logged and said in the reply (`loosened`). A plan that
   * cannot be made here leaves the finish to say what stops it, as before.
   */
  async function loosenResumed(key: string, manifest: Manifest, connectionId: string, installId: string, input: UpdateInput, actor: InstallActor, host: InstallHost): Promise<string[]> {
    if (manifest.kind !== 'app' || deps.schemaTarget === undefined) return [];
    const conditional = (manifest.requiredSchema?.tables ?? []).some((table) => table.columns.some((column) => column.nullable === true && column.rules?.requiredWhen !== undefined));
    if (!conditional) return [];
    try {
      const checked = await checkedPlan(key, manifest, connectionId, 'updated', undefined, updateAnswers(input.body), undefined, installId);
      const loosened = (checked.plan.tables ?? [])
        .map((table) => ({ ...table, edits: table.edits.filter((edit) => edit.kind === 'drop-not-null') }))
        .filter((table) => table.edits.length > 0);
      if (loosened.length === 0) return [];
      const idOf = (model: DatabaseModel, name: string): string => tableIdIn(model, name);
      await checked.target.edit(connectionId, (model) => editBodyFor(loosened, manifest, model, idOf, checked.plan.names ?? {}), { superAdmin: await actor.superAdmin(), createdBy: actor.id });
      const columns = loosened.flatMap((table) => table.edits.map((edit) => `${table.ref}.${edit.column}`));
      host.log.info({ app: key, columns }, 'an update finished again made the columns it lets be empty optional');
      return columns;
    } catch (error) {
      host.log.warn({ app: key, err: error }, 'the columns an unfinished update lets be empty were left as they were');
      return [];
    }
  }

  /**
   * THE COLUMNS THIS VERSION RETIRES that the one before did not
   * (`retired-columns.ts`): made optional, the linked table's rows written
   * while it is empty, and each row linked by its old value. A stage of an
   * update or an apply, before the derived columns and before the new
   * version is recorded; finishing the update again writes nothing twice.
   */
  async function retireAdded(manifest: Manifest, previous: unknown, connectionId: string, names: Readonly<Record<string, string>> | undefined, host: InstallHost, actor: InstallActor): Promise<void> {
    const steps = addedRetirements(previous, manifest);
    if (steps.length === 0) return;
    const target = deps.schemaTarget;
    if (target?.data === undefined) {
      host.log.warn({ app: manifest.key, retired: steps.length }, 'the columns this version retires were left as they were: no database handle is wired into the install here');
      return;
    }
    // The new version's rules first: the rows written below are checked as a create, by the table's own rules.
    if (steps.some((step) => step.retired.link?.rows !== undefined)) await writeManifestRules({ meta: deps.meta, manifest, connectionId, createdBy: actor.id, refuse: false });
    const source = (await target.data(connectionId)) as { db: Parameters<typeof retireColumns>[0]['db']; dialect: Parameters<typeof retireColumns>[0]['dialect'] };
    const real = names ?? (await appTablesRepo(deps.meta).realNames(connectionId, manifest.key));
    const superAdmin = await actor.superAdmin();
    const locale = (await userPrefsRepo(deps.meta).resolve(actor.id)).locale;
    const retiringView = await loadSnapshotView(deps.meta, connectionId, { lists: true });
    const result = await retireColumns({
      steps,
      view: retiringView,
      own: (about, run) => ownWrite(deps.meta, { connectionId, view: retiringView, db: source.db, dialect: source.dialect }, about, run),
      db: source.db,
      dialect: source.dialect,
      names: real,
      relax: async (table, column) => {
        const edit = (model: DatabaseModel): EditBody => {
          const live = model.tables.find((candidate) => candidate.id === table.id);
          const kept = live?.columns.find((candidate) => candidate.name === column);
          if (live === undefined || kept === undefined || kept.nullable || kept.default !== null || live.primaryKey.includes(column)) return { alterColumns: [] };
          return { alterColumns: [{ table: live.id, column, nullable: true }] };
        };
        const plan = await target.planEdit(connectionId, edit, { superAdmin });
        if (plan.steps.length === 0) return false;
        if (plan.refusals.length > 0) throw new Error(`"${table.name}.${column}" could not be made optional: ${plan.refusals.map((refusal) => refusal.message).join(' ')}`);
        await target.edit(connectionId, edit, { superAdmin, createdBy: actor.id });
        return true;
      },
      writeRows: async (table, rows) => {
        const written = await writeManifestSeeds({
          meta: deps.meta,
          manifest: { ...manifest, seeds: [{ table, rows: rows.map((row) => ({ ...row })) }] } as Manifest,
          names: real,
          view: await loadSnapshotView(deps.meta, connectionId, { lists: true }),
          source: source as Parameters<typeof writeManifestSeeds>[0]['source'],
          actor: actor.id === null ? null : { id: actor.id, label: actor.label },
          locale,
          readFile: () => Promise.reject(new Error('the rows a retired column writes are the manifest\'s own: there is no file to read')),
          only: new Set([table]),
        });
        return written.written[table] ?? 0;
      },
    });
    host.log.info({ app: manifest.key, ...result }, 'retired columns: made optional, rows written and links made once');
  }

  /** The rules an update wrote before its fill, and those its pages' write wrote after: one count for the reply. */
  function bothRules(early: RulesResult | undefined, late: RulesResult | undefined): RulesResult | undefined {
    if (early === undefined) return late;
    if (late === undefined) return early;
    return { written: early.written + late.written, skipped: late.skipped, removed: early.removed + late.removed, lists: [...early.lists, ...late.lists] };
  }

  /** An app installed in this database: its stored manifest, or `unreadable` when the stored document no longer reads. Null when it is not here. */
  async function appHere(appKey: string, connectionId: string): Promise<Manifest | 'unreadable' | null> {
    const row = await manifests.findInScope(appKey, connectionId);
    if (row === null || row.row.kind !== 'app' || row.row.connectionId !== connectionId) return null;
    const read = validateStoredManifest(row.document, { allowLocalPublisher: true });
    return read.ok ? read.manifest : 'unreadable';
  }

  /** The app's live `customer` keys in this database. */
  async function customerKeysOf(appKey: string, connectionId: string) {
    const at = Date.now();
    const here = new Set((await publicKeysRepo(deps.meta).listLiveDerived(connectionId, at)).map((k) => k.id));
    return (await publicKeysRepo(deps.meta).listManagedBy(appKey)).filter(
      // The phone app's key holds what the customer key holds: an add-on's entries go on both.
      (k) => visitorKey(k.kind) && k.revokedAt === null && (k.expiresAt === null || k.expiresAt > at) && here.has(k.id),
    );
  }

  /**
   * AN APP'S KEY, SETTLED AFTER ONE OF ITS ADD-ONS MOVED — attached, switched,
   * installed, updated or removed outside the app's own install.
   *
   * FIRST, what the add-on no longer gives the app leaves the app's keys,
   * whoever asks and whatever they may do: an entry of an add-on that is
   * switched off, detached, gone, or that its new version dropped. This half
   * is never swallowed: when it cannot be done it throws, and the caller's
   * request fails rather than answering as if the door were shut.
   *
   * THEN what the add-on newly gives is put on the app's `customer` key —
   * only when the caller said so (`publicAccess`) and may hand out API keys,
   * only for an endpoint that is stored as this add-on's, and held to the
   * same safe list and link rules as the app's own entries. Otherwise nothing
   * is given, and each entry left out is said with its reason. This half is
   * told, not thrown: the add-on stays attached with no public door.
   */
  /**
   * WHAT A NEW VERSION WOULD CHANGE OF WHAT AN INSTALL'S LIVE KEYS SERVE: the
   * refs of its own endpoints that a live key of THIS install holds, written
   * differently by the version. Strangers reach those through the key the
   * operator allowed, so changing one is allowing public access again: by
   * someone who may manage API keys, as at install. Another copy's keys are
   * not looked at.
   */
  async function servedEndpointChanges(manifest: Manifest, install: InstalledManifest): Promise<string[]> {
    const connectionId = install.row.connectionId;
    if (manifest.kind !== 'app' || (manifest.publicAccess ?? []).length === 0 || connectionId === null || deps.publicAccess === undefined) return [];
    const at = Date.now();
    const here = new Set((await publicKeysRepo(deps.meta).listLiveDerived(connectionId, at)).map((k) => k.id));
    // The keys the update's consent reads as this install's: its own, and one of the app's with no install named on its database (made by hand, or before installs were recorded).
    const live = (await publicKeysRepo(deps.meta).listManagedBy(manifest.key)).filter((k) => (k.installId === null || k.installId === install.row.id) && here.has(k.id));
    if (live.length === 0) return [];
    const view = await deps.publicAccess.viewFor(connectionId);
    if (view === null) return [];
    const held = new Set<string>();
    for (const k of live) for (const ref of (await deps.publicAccess.service.heldByKey(connectionId, k.id)).keys()) held.add(ref);
    const stored = new Map((await publicEndpointsRepo(deps.meta).listByConnection(connectionId)).map((endpoint) => [endpoint.ref, endpoint.definition]));
    const names = await appTablesRepo(deps.meta).realNames(connectionId, manifest.key);
    const out: string[] = [];
    for (const entry of plannedPublicEndpointsFor(manifest, names, view, { tablesMadeLater: true }, [])) {
      if (entry.owner !== manifest.key || entry.definition === null || !held.has(entry.ref)) continue;
      const before = stored.get(entry.ref);
      if (before === undefined) continue;
      const parsed = parseDefinition(before);
      if (!parsed.ok || printDefinition(parsed.definition) !== printDefinition(entry.definition)) out.push(entry.ref);
    }
    return out;
  }

  /** Refuses, before anything moves, an update that changes what an install's live keys serve, by someone who may not manage API keys. */
  async function refuseServedChanges(manifest: Manifest, install: InstalledManifest, canGrantKeys: boolean): Promise<void> {
    if (canGrantKeys) return;
    const changed = await servedEndpointChanges(manifest, install);
    if (changed.length === 0) return;
    throw new ForbiddenError(
      `This version of "${manifest.key}" changes what its public access serves (${changed.map((ref) => `"${ref}"`).join(', ')}), ` +
        'which only someone who may manage API keys can allow. Ask someone who can to update it.',
    );
  }

  /** The refs of the tables this app already has in a database: a part with one of them is never left out again. */
  async function tablesMadeFor(key: string, connectionId: string | null | undefined): Promise<Set<string>> {
    if (connectionId === null || connectionId === undefined) return new Set();
    return new Set((await appTablesRepo(deps.meta).forInstall(connectionId, key)).filter((record) => record.role === 'app' && (record.state === 'created' || record.state === 'adopted' || record.state === 'shared')).map((record) => record.ref));
  }

  /** The apps an install, an update or an apply is running for right now: nothing else re-applies one of them. */
  const moving = new Set<string>();
  async function whileMoving<T>(key: string, run: () => Promise<T>): Promise<T> {
    if (moving.has(key)) return run();
    moving.add(key);
    try {
      return await run();
    } finally {
      moving.delete(key);
    }
  }

  const NO_HOST: InstallHost = { log: { info: () => undefined, warn: () => undefined } };

  async function putInParts(input: Parameters<InstallCore['putInParts']>[0]): Promise<string[]> {
    const { appKey, actor } = input;
    const host = input.host ?? NO_HOST;
    if (moving.has(appKey)) return [];
    // The copy on the add-on's database; with none named, every copy in turn.
    const copies = (await manifests.listByKey(appKey)).filter((m) => m.row.kind === 'app');
    if (input.connectionId === undefined || input.connectionId === null) {
      if (copies.length > 1) return (await Promise.all(copies.map((copy) => putInParts({ ...input, connectionId: copy.row.scopeKey })))).flat();
    }
    const installed = input.connectionId === undefined || input.connectionId === null ? copies[0] : copies.find((m) => m.row.scopeKey === input.connectionId);
    if (installed === undefined || installed.row.status !== 'installed') return [];
    let declared: Manifest;
    let waited: { ref: string }[];
    try {
      declared = await verifiedManifest(appKey, installed.row.version);
      if (declared.kind !== 'app') return [];
      const rows = await addOnRowsFor(declared, installed.row.connectionId, false);
      const now = asInstalledHere(declared, addOnsHereFor(rows, []), await tablesMadeFor(appKey, installed.row.connectionId));
      const made = new Set(((installed.document as Manifest | null)?.requiredSchema?.tables ?? []).map((table) => table.ref));
      waited = (now.requiredSchema?.tables ?? []).filter((table) => !made.has(table.ref));
    } catch (error) {
      // Its package is not held here (an app from a folder that is gone), or its add-ons cannot be read: the part stays out
      // until the app is next updated. Never a reason the add-on's own connecting fails.
      host.log.warn({ err: error, app: appKey }, 'an add-on was connected, and whether a part of its app waited for it could not be told');
      return [];
    }
    if (waited.length === 0) return [];
    const parts = [...new Set(waited.flatMap((table) => ('module' in table && typeof (table as { module?: unknown }).module === 'string' ? [(table as { module: string }).module] : [])))];
    try {
      await whileMoving(appKey, () =>
        applyInPlace(actor, host, {
          key: appKey,
          installId: installed.row.id,
          version: installed.row.version,
          publicAccess: false,
          publicAccessRefusal: 'a part of the app was put in; allow its public access in the app’s settings',
          // Nothing but the app's own tables is touched: an add-on is neither installed nor updated for this.
          unattended: { installAddOns: false, adaptForeignTables: false },
        }),
      );
    } catch (error) {
      host.log.warn({ err: error, app: appKey, parts }, 'an add-on was connected, and the part of its app that waited for it could not be put in');
      await auditAppEvent('app.part-not-put-in', { key: appKey, version: installed.row.version, modules: parts, message: error instanceof Error ? error.message : String(error) }, actor.id, actor.label, actor.kind);
      return [];
    }
    await auditAppEvent('app.part-put-in', { key: appKey, version: installed.row.version, modules: parts, tables: waited.map((table) => table.ref) }, actor.id, actor.label, actor.kind);
    return parts;
  }

  async function settleHost(input: Parameters<InstallCore['settleHost']>[0]): Promise<Awaited<ReturnType<InstallCore['settleHost']>>> {
    const { addOnKey, appKey, connectionId, actor } = input;
    const out = { roleTables: null as RoleTableResult[] | null, publicAccess: { granted: [] as string[], withdrawn: [] as string[], skipped: [] as { ref: string; reason: string }[] } };
    const access = deps.publicAccess;
    const app = await appHere(appKey, connectionId);
    /*
     * WHAT THE APP'S ROLES HOLD OF THE ADD-ON'S TABLES, first and whatever
     * else this server can do: written while the add-on is here for the app,
     * taken back when it is not. The event has happened by now, so a failure
     * here is logged and the role is left narrower than declared — never
     * wider; the next event, and the app's next update, settle it again.
     */
    if (app !== null && app !== 'unreadable') {
      try {
        const live = await liveAddOnsFor(deps.meta, app, connectionId, input.addOn === undefined ? undefined : { key: addOnKey, as: input.addOn });
        out.roleTables = (await settleRoleTables({ meta: deps.meta, app, connectionId, live })).filter((entry) => entry.addOn === addOnKey);
      } catch (error) {
        input.host?.log.warn({ err: error, addOn: addOnKey, app: appKey }, 'an add-on moved, and what the roles of its app hold of its tables was not settled');
      }
    }
    if (access === undefined || app === null) return out;
    const record = publicAccessRecorder(actor, appKey, connectionId, actor.id);
    const taken = async (change: PublicAccessCommit) => {
      if (change.kind === 'withdraw') out.publicAccess.withdrawn.push(...change.lost);
      await record(change);
    };
    try {
      if (app === 'unreadable') {
        // Nothing can say what this app's key should hold: every endpoint that is this add-on's leaves it.
        const theirs = new Set((await publicEndpointsRepo(deps.meta).listByConnection(connectionId)).filter((endpoint) => endpoint.managedBy === addOnKey).map((endpoint) => endpoint.ref));
        for (const key of await customerKeysOf(appKey, connectionId)) {
          const held = await access.service.heldByKey(connectionId, key.id);
          const declared = new Map([...held].filter(([ref]) => !theirs.has(ref)).map(([ref, methods]) => [ref, methods as PublicMethod[]] as const));
          const { lost } = await access.service.narrowManagedAccess({ connectionId, keyId: key.id, declared });
          if (lost.length > 0) await taken({ kind: 'withdraw', keyId: key.id, purpose: key.purpose, lost });
        }
        return out;
      }
      const addOns = await liveAddOnsFor(deps.meta, app, connectionId, input.addOn === undefined ? undefined : { key: addOnKey, as: input.addOn });
      const names = await appTablesRepo(deps.meta).realNames(connectionId, appKey);
      const view = await access.viewFor(connectionId);
      await takeBackPublicAccess({ service: access.service, meta: deps.meta, manifest: app, connectionId, names, view, addOns, onCommitted: taken });

      // The add-on's own entries on the app's key, and the app's reads of the add-on's tables (`publicReads`).
      const asked = plannedPublicEndpointsFor(app, names, view, {}, addOns).filter((entry) => (entry.owner === addOnKey || entry.addOn === addOnKey) && !entry.pending);
      if (asked.length === 0) return out;
      const leave = (reason: string, entries: readonly { ref: string }[] = asked) => {
        for (const entry of entries) if (!out.publicAccess.skipped.some((s) => s.ref === entry.ref)) out.publicAccess.skipped.push({ ref: entry.ref, reason });
      };
      try {
        const live = (await customerKeysOf(appKey, connectionId)).filter((k) => k.purpose === CUSTOMER_KEY_PURPOSE);
        if (live.length === 0) {
          leave('this app has no public key here: allow its public access first');
          return out;
        }
        // Only an endpoint stored as its owner's: never one of that name that is the app's, another add-on's or the owner's.
        let stored = new Map((await publicEndpointsRepo(deps.meta).listByConnection(connectionId)).map((endpoint) => [endpoint.ref, endpoint.managedBy]));
        /*
         * An app's read of this add-on's table: made now that the add-on is here (an app installed before it saved none),
         * as the app's own endpoint, and written again so a moved link or column list is the one served.
         */
        const install = await manifests.findInScope(appKey, connectionId);
        for (const entry of asked) {
          if (entry.addOn !== addOnKey || entry.issues.length > 0 || entry.definition === null || install === null) continue;
          if (stored.has(entry.ref) && stored.get(entry.ref) !== appKey) continue;
          try {
            await access.service.saveEndpoint({ connectionId, ref: entry.ref, definition: entry.definition, origin: 'custom', actorId: actor.id, managedBy: appKey, installId: install.row.id });
          } catch (error) {
            input.host?.log.warn({ err: error, addOn: addOnKey, app: appKey, ref: entry.ref }, 'an app\'s read of an add-on\'s table could not be made');
          }
        }
        stored = new Map((await publicEndpointsRepo(deps.meta).listByConnection(connectionId)).map((endpoint) => [endpoint.ref, endpoint.managedBy]));
        const sound = asked.filter((entry) => entry.issues.length === 0 && entry.definition !== null && stored.get(entry.ref) === entry.owner);
        for (const entry of asked) {
          if (sound.includes(entry)) continue;
          leave(entry.issues.join('; ') || (stored.has(entry.ref) ? `an endpoint "${entry.ref}" is here already and is not this add-on's` : 'its endpoint is not stored here'), [entry]);
        }
        const may = input.publicAccess && (await actor.can(PERMISSIONS.apiKeysManage));
        for (const key of live) {
          const shortOf = async () => {
            const held = await access.service.heldByKey(connectionId, key.id);
            return { held, short: sound.filter((entry) => !entry.methods.every((m) => (held.get(entry.ref) ?? []).includes(m))) };
          };
          const { held, short } = await shortOf();
          if (short.length === 0) continue;
          if (!may) {
            leave(input.publicAccess ? 'only someone who may manage API keys can allow it' : 'not allowed: send "publicAccess": true to allow it', short);
            continue;
          }
          // Everything the key holds now, and this add-on's entries, each on its own: nothing of the app's own is given by
          // the way, and an entry the key cannot take is left out alone, never with the others.
          const giving = new Set(short.map((entry) => entry.ref));
          const result = await grantEachEntry({
            service: access.service,
            connectionId,
            keyId: key.id,
            base: [...held].filter(([ref]) => !giving.has(ref)).map(([ref, methods]) => ({ ref, methods: methods as PublicMethod[] })),
            adding: short.map((entry) => ({ ref: entry.ref, methods: entry.methods, held: (held.get(entry.ref) ?? []) as PublicMethod[] })),
            onWritten: async ({ gained, lost }) => {
              out.publicAccess.granted.push(...gained.filter((ref) => !out.publicAccess.granted.includes(ref)));
              await record({ kind: 'grant', keyId: key.id, purpose: key.purpose, gained, lost });
            },
          });
          for (const { ref, reason } of result.refused) leave(reason, [{ ref }]);
          // Said, never silent: an entry the key still does not hold.
          leave('it could not be put on the key', (await shortOf()).short);
        }
      } catch (error) {
        // The giving half only: told, with nothing of the server's own in the reply.
        input.host?.log.warn({ err: error, addOn: addOnKey, app: appKey }, 'an add-on moved, and its entries were not put on the public key of its app');
        leave('it could not be settled; the server log says why');
      }
    } finally {
      access.onChange?.();
      // Whichever way it ended: each entry this app's key was not given, with why.
      await auditLeftOut(actor, appKey, connectionId, actor.id, out.publicAccess.skipped, addOnKey);
    }
    return out;
  }

  /**
   * An add-on's own public side after its update: its link key keeps only
   * what the version declares (and goes when the version declares none), and
   * an endpoint of its the version dropped is removed once no key holds it.
   */
  async function settleAddOnPublic(input: Parameters<InstallCore['settleAddOnPublic']>[0]): Promise<{ removed: string[]; kept: string[] }> {
    const { manifest, connectionId, names, actor } = input;
    const out = { removed: [] as string[], kept: [] as string[] };
    const access = deps.publicAccess;
    if (access === undefined) return out;
    try {
      await takeBackPublicAccess({
        service: access.service,
        meta: deps.meta,
        manifest,
        connectionId,
        names,
        view: await access.viewFor(connectionId),
        onCommitted: publicAccessRecorder(actor, manifest.key, connectionId, actor.id),
      });
      const declared = new Set(planPublicEndpoints(manifest, names, null).map((entry) => entry.ref));
      for (const endpoint of await publicEndpointsRepo(deps.meta).listByConnection(connectionId)) {
        if (endpoint.managedBy !== manifest.key || declared.has(endpoint.ref)) continue;
        try {
          await access.service.removeEndpoint({ connectionId, ref: endpoint.ref });
          out.removed.push(endpoint.ref);
        } catch (error) {
          // A key the owner made by hand still holds it: theirs to take off first.
          if (!(error instanceof EndpointInUse)) throw error;
          out.kept.push(endpoint.ref);
        }
      }
    } finally {
      access.onChange?.();
    }
    return out;
  }

  /**
   * What an add-on's install, update or attach would open publicly, for the
   * check: its entries, which of them each app that names it would gain on
   * its key and which that key holds already, and its own link key.
   */
  async function addOnPublicAccessOf(input: Parameters<InstallCore['addOnPublicAccessOf']>[0]): Promise<Awaited<ReturnType<InstallCore['addOnPublicAccessOf']>>> {
    const { manifest, connectionId, names, apps, actor } = input;
    if (manifest.kind !== 'add-on' || (manifest.publicAccess ?? []).length === 0) return undefined;
    const view = deps.publicAccess === undefined ? null : await deps.publicAccess.viewFor(connectionId);
    const linkKey = linkKeyOf(manifest);
    const planned = planPublicEndpoints(manifest, names, view, { tablesMadeLater: true });
    const byApp: Record<string, { adds: string[]; held: string[] }> = {};
    const canGrant = await actor.can(PERMISSIONS.apiKeysManage);
    // What an app's key holds is told only to someone who may manage keys.
    for (const appKey of canGrant ? apps : []) {
      const app = await appHere(appKey, connectionId);
      if (app === null || app === 'unreadable' || !namedAddOns(app.kind === 'app' ? app.addOns : undefined).some((need) => need.key === manifest.key)) continue;
      const at = Date.now();
      const here = new Set((await publicKeysRepo(deps.meta).listLiveDerived(connectionId, at)).map((k) => k.id));
      const live = (await publicKeysRepo(deps.meta).listManagedBy(appKey)).filter((k) => visitorKey(k.kind) && k.purpose === CUSTOMER_KEY_PURPOSE && here.has(k.id));
      const held = new Set<string>();
      for (const entry of planned.filter((candidate) => candidate.key !== linkKey)) {
        let all = live.length > 0;
        for (const k of live) {
          const has = (await deps.publicAccess?.service.heldByKey(connectionId, k.id))?.get(entry.ref) ?? [];
          if (!entry.methods.every((m) => has.includes(m))) all = false;
        }
        if (all) held.add(entry.ref);
      }
      const through = planned.filter((entry) => entry.key !== linkKey).map((entry) => entry.ref);
      byApp[appKey] = { adds: through.filter((ref) => !held.has(ref)), held: through.filter((ref) => held.has(ref)) };
    }
    return {
      endpoints: planned.map(({ definition: _definition, ...entry }) => entry),
      byApp,
      ...(linkKey === undefined ? {} : { linkKey }),
      canGrant,
    };
  }

  const core: InstallCore = {
    settleHost,
    putInParts,
    settleAddOnPublic,
    addOnPublicAccessOf,
    planFor: (manifest, connectionId, updating) => planFor(manifest, connectionId, {}, undefined, updating),
    checkedPlan: async (key, manifest, connectionId, verb, expectedChecksum, updating) => {
      const { plan, existing, shapeRecords } = await checkedPlan(key, manifest, connectionId, verb, expectedChecksum, {}, undefined, updating);
      return { plan, existing, shapeRecords };
    },
    workedOut: createWorkedOutLater({ meta: deps.meta, credentialCrypto: deps.credentialCrypto, data: deps.schemaTarget?.data, log: deps.log }),
    recordTables,
    applyTables: (checked, manifest, connectionId, opts, hooks) => {
      // `checkedPlan` answered these tables, so the target is there: it refuses without one.
      if (deps.schemaTarget === undefined) throw new ValidationFailedError('This server has no connection layer to create tables in.', { reason: 'DDL_UNAVAILABLE' });
      return applyTables({ plan: checked.plan, existing: [...checked.existing], target: deps.schemaTarget }, manifest, connectionId, opts, hooks);
    },
    createTables: (key, manifest, connectionId, verb, opts, expectedChecksum) => createTables(key, manifest, connectionId, verb, opts, expectedChecksum),
    writePages,
    publicWiderOf: (input) => publicWiderOf(input),
    publicAccessOf: (manifest, connectionId, names, actor, installed) => publicAccessOf(manifest, connectionId, names, actor, installed),
    writeSeeds,
    makeDocuments: async (manifest, connectionId, userId) =>
      ownsBlocks(manifest)
        ? installAppDocuments({
            meta: deps.meta,
            manifest,
            connectionId,
            view: (await deps.publicAccess?.viewFor(connectionId)) ?? (await loadSnapshotView(deps.meta, connectionId).catch(() => null)),
            names: await appTablesRepo(deps.meta).realNames(connectionId, manifest.key),
            runtime: deps.addOnRuntime ?? (() => null),
            createdBy: userId,
          })
        : undefined,
    writeRules: async (manifest, connectionId, createdBy) => (await writeManifestRules({ meta: deps.meta, manifest, connectionId, createdBy, refuse: false })).written,
    removeRules: async (key, connectionId) =>
      removeManifestRules(
        deps.meta,
        (await appTablesRepo(deps.meta).forInstall(connectionId, key)).filter((record) => record.role === 'app'),
        connectionId,
      ),
    removals: { listOf: removals.listOf, checkDrop: removals.checkDrop, remove: removals.remove },
  };

  return {
    core,
    manifests,
    serverVersion,
    files,
    sidesOf,
    servesNothingByDesign,
    publisherOf,
    manifestOnlyDocument,
    publisherIdOf,
    adoptInstance,
    legacyInstanceOf,
    publisherChangeRefusal,
    lineageRefusal,
    olderVersionRefusal,
    copiesOf,
    verifiedManifest,
    appManifestFrom,
    addOnRowsFor,
    addOnDeps,
    oldNamesOf,
    renameEdit,
    planFor,
    installedAppNames,
    otherVersionElsewhere,
    publicAccessOf,
    publicClosingOf,
    publicWiderOf,
    tablesClosedOf,
    publicAccessRecorder,
    writePages,
    createTables,
    recordTables,
    applyTables,
    checkedPlan,
    auditAppEvent,
    install: (actor: InstallActor, host: InstallHost, input: InstallInput) => whileMoving(input.key, () => install(actor, host, input)),
    update: (actor: InstallActor, host: InstallHost, input: UpdateInput) => whileMoving(input.key, () => update(actor, host, input)),
    checkUpdate,
    applyInPlace: (actor: InstallActor, host: InstallHost, input: ApplyInPlaceInput) => whileMoving(input.key, () => applyInPlace(actor, host, input)),
    putInParts,
    tablesMadeFor,
    removals,
    answerRemoval,
    /** A folder app's public access, asked of a person (see `folderAccessOf`). Each change runs alone for its app. */
    folderAccess: {
      view: folderAccessOf,
      allow: (actor: InstallActor, host: InstallHost, input: { key: string; checksum: string }) => whileMoving(input.key, () => allowFolderAccess(actor, host, input)),
      takeBack: (actor: InstallActor, host: InstallHost, input: { key: string }) => whileMoving(input.key, () => takeBackFolderAccess(actor, host, input)),
    },
    /** The versions of a key that are packages in the store, whatever the folder holds. */
    packagedVersions: (key: string): Promise<string[]> => deps.store.versions(key).catch(() => [] as string[]),
  };
}
