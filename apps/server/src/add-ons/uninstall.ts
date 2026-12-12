// SPDX-License-Identifier: AGPL-3.0-only
/**
 * REMOVING AN ADD-ON THAT KEEPS TABLES OF ITS OWN.
 *
 * It was installed the way an app is, so it is removed the way one is: its
 * pages nobody edited go (an edited one stays, as the owner's own page), its
 * roles go with their members' hold on them, the rules it wrote are taken
 * back while they are still as it wrote them, its emails and its document
 * layouts go. Its tables are KEPT, with every row, unless a Super Admin asks
 * for them to be dropped and types its key — and then only the ones it made.
 * A kept table's record is let go, so installing it again finds the same
 * tables, the same rows, the same ids.
 *
 * Everything that could refuse is asked BEFORE anything is removed. Then the
 * row leaves `installed` first, so nothing reads the add-on as live while its
 * parts go; a stop leaves it `updating`, and the same call finishes: every
 * step is safe to run twice.
 */
import { addOnSettingsRef, PERMISSIONS } from '../rbac/permissions.js';
import { installsLikeAnApp, isAddOnManifest, validateManifest, type AddOnManifest } from '@adminium/manifest';
import { shippingBookingsRepo, appTablesRepo, auditRepo, manifestsRepo, permissionsRepo, realTableOf, type InstalledManifest } from '@adminium/meta';
import { grantKeyOf, resolveInstall, type InstallSelector } from '../installs/resolve.js';

import { AppError, ConflictError, ForbiddenError, NotFoundError, ValidationFailedError } from '../errors.js';
import { deciderGate } from './decide.js';
import { addOnInUse } from './in-use.js';
import { DASHBOARD_HOST, type Actor, type AddOnInstallerDeps } from './install.js';
import { forgetLandingV1 } from '../landing/move-pages.js';

export interface UninstallAddOnInput {
  key: string;
  /** The install to remove, when the key has several (one per database). */
  installId?: string | undefined;
  /** Or the database whose install is meant. */
  connectionId?: string | undefined;
  /** Also delete the tables it made, with their rows. Super Admin only, and only with `confirmKey`. */
  dropTables?: boolean | undefined;
  /** The add-on's key, typed: what makes a drop deliberate. */
  confirmKey?: string | undefined;
  actor: Actor;
  /** Runs once its parts are gone and before its row goes: what else the server keeps for it (document profiles, settings). */
  beforeRowGoes?: (() => Promise<void>) | undefined;
}

export interface UninstallAddOnResult {
  key: string;
  version: string;
  /** False for an add-on that keeps no tables of its own: only its row and its package went, as always. */
  likeApp: boolean;
  removed: { pages: number; roles: number; rules: number; emails: number; endpoints: number; keys: number };
  /** The public entries taken off the key of each app it was attached to. */
  withdrawn?: { app: string; ref: string }[] | undefined;
  kept: { pages: string[]; tables: string[] };
  dropped: string[];
  packageRemoved: boolean;
}

/** The stored manifest, when it still reads as an add-on's. */
function manifestOf(installed: InstalledManifest): AddOnManifest | null {
  const read = validateManifest(installed.document);
  return read.ok && isAddOnManifest(read.manifest) ? read.manifest : null;
}

/** Refuses a removal while a rule of the owner's, or a feature of an app, still hands rows to the add-on. */
async function refuseWhileInUse(deps: AddOnInstallerDeps, key: string, install: { id: string; scopeKey: string }): Promise<void> {
  // A purchase with no known result: its key is the only way to find out what happened to it.
  const unresolved = await shippingBookingsRepo(deps.meta).unresolved(install.id, 20);
  if (unresolved.length > 0) {
    throw new AppError(409, 'ADD_ON_IN_USE', `"${key}" can’t be removed while a label it was asked to buy has no known result. Settle those first.`, {
      addOn: key,
      postings: [],
      features: [],
      bookings: unresolved.map((booking) => booking.reference),
    });
  }
  const inUse = await addOnInUse(deps.meta, key, install);
  if (inUse.postings.length + inUse.features.length === 0) return;
  throw new AppError(
    409,
    'ADD_ON_IN_USE',
    `"${key}" can’t be removed while something still hands rows to it. Take those rules away, or switch those features off, first.`,
    {
      addOn: key,
      postings: inUse.postings.map((posting) => ({ table: posting.table.slice(posting.table.lastIndexOf('.') + 1), posting: posting.posting })),
      features: inUse.features.map((feature) => ({ app: feature.app, name: feature.appName, feature: feature.feature })),
    },
  );
}

/**
 * What a removal would take, keep and may drop — and what stands in its way.
 * Reads only.
 */
export async function addOnUninstallPlan(deps: AddOnInstallerDeps, key: string, selector: InstallSelector = {}) {
  const installed = await resolveInstall(manifestsRepo(deps.meta, deps.credentialCrypto), key, selector, { kind: 'add-on' });
  if (installed === null || installed.row.kind !== 'add-on') throw new NotFoundError(`"${key}" is not installed.`);
  const manifest = manifestOf(installed);
  const core = deps.core?.() ?? null;
  const inUse = await addOnInUse(deps.meta, key, installed.row);
  const likeApp = manifest !== null && installsLikeAnApp(manifest) && core !== null;
  const list = likeApp ? await core.removals.listOf(installed) : null;
  const listed = list as null | { pages?: { removed: { slug: string }[]; kept: { slug: string }[] }; roles?: { role: { slug: string }; members: unknown[] }[]; tables: readonly { droppable: boolean; record: { tableName: string; schemaName: string | null } }[] };
  return {
    key,
    version: installed.row.version,
    likeApp,
    pages: { removed: (listed?.pages?.removed ?? []).map((page) => page.slug), kept: (listed?.pages?.kept ?? []).map((page) => page.slug) },
    roles: (listed?.roles ?? []).map((entry) => ({ slug: entry.role.slug, members: entry.members.length })),
    tables: (listed?.tables ?? []).map((entry) => ({ table: realTableOf(entry.record), droppable: entry.droppable })),
    inUse: {
      postings: inUse.postings.map((posting) => ({ table: posting.table.slice(posting.table.lastIndexOf('.') + 1), posting: posting.posting })),
      features: inUse.features.map((feature) => ({ app: feature.app, name: feature.appName, feature: feature.feature })),
    },
  };
}

export async function uninstallAddOn(deps: AddOnInstallerDeps, input: UninstallAddOnInput): Promise<UninstallAddOnResult> {
  const { key } = input;
  const manifests = manifestsRepo(deps.meta, deps.credentialCrypto);
  // One install: named, or the key's only one. Another install of the key, on another database, stays as it is.
  const installed = await resolveInstall(manifests, key, { installId: input.installId, connectionId: input.installId === undefined ? input.connectionId : undefined }, { kind: 'add-on' });
  if (installed === null || installed.row.kind !== 'add-on') throw new NotFoundError(`"${key}" is not installed.`);
  const manifest = manifestOf(installed);
  const core = deps.core?.() ?? null;
  const likeApp = manifest !== null && installsLikeAnApp(manifest) && core !== null;
  const dropTables = input.dropTables === true;

  // Asked first, all of it: nothing below is undone.
  await refuseWhileInUse(deps, key, installed.row);
  const superAdmin = (await input.actor.superAdmin?.()) ?? false;
  if (dropTables) {
    if (!likeApp) throw new ValidationFailedError(`"${key}" keeps no tables this server made for it, so there is nothing to drop.`, { reason: 'NOTHING_TO_DROP' });
    if (!superAdmin) throw new ForbiddenError('Deleting an add-on’s tables and data requires Super Admin.', 'FORBIDDEN', { reason: 'DROP_NEEDS_SUPER_ADMIN' });
    if (input.confirmKey !== key) throw new ValidationFailedError(`Type "${key}" to delete its tables and everything in them.`, { reason: 'CONFIRM_KEY_MISMATCH' });
  }
  const list = likeApp ? await core.removals.listOf(installed) : null;
  // A caller with no permission layer holds every permission (`Actor.can`).
  const settingsManage = (await input.actor.can?.(PERMISSIONS.settingsManage)) ?? true;
  if (list !== null) await core!.removals.checkDrop(list, { dropTables, superAdmin, settingsManage });

  const result: UninstallAddOnResult = { key, version: installed.row.version, likeApp, removed: { pages: 0, roles: 0, rules: 0, emails: 0, endpoints: 0, keys: 0 }, kept: { pages: [], tables: [] }, dropped: [], packageRemoved: true };
  const work = async (): Promise<void> => {
    // Each app it was attached to: the add-on's entries leave the app's key before its endpoints go.
    // Asked whatever its stored manifest says, or fails to say: a key is narrowed by what it holds, not by what the add-on declares.
    if (core !== null && installed.row.connectionId !== null) {
      for (const attachment of installed.attachments) {
        if (attachment.attachedTo === DASHBOARD_HOST) continue;
        const settled = await core.settleHost({
          addOnKey: key,
          appKey: attachment.attachedTo,
          connectionId: installed.row.connectionId,
          publicAccess: false,
          actor: { id: input.actor.id, label: input.actor.label, kind: input.actor.kind, superAdmin: () => Promise.resolve(false), can: () => Promise.resolve(false) },
          addOn: null,
        });
        result.withdrawn = [...(result.withdrawn ?? []), ...settled.publicAccess.withdrawn.map((ref) => ({ app: attachment.attachedTo, ref }))];
      }
    }
    if (list !== null) {
      const listed = list as unknown as { pages: { removed: { slug: string }[]; kept: { slug: string }[] }; roles: unknown[]; endpoints: unknown[]; keys: unknown[] };
      const done = await core!.removals.remove(list, { dropTables, superAdmin, settingsManage, createdBy: input.actor.id });
      result.removed = { pages: listed.pages.removed.length, roles: listed.roles.length, rules: done.rulesRemoved, emails: done.emailsRemoved, endpoints: listed.endpoints.length, keys: listed.keys.length };
      result.kept.pages = listed.pages.kept.map((page) => page.slug);
      result.dropped = done.dropped;
      // Each by the one string the drop named it by: `sales.items` dropped is not `items` kept.
      result.kept.tables = list.tables.map((entry) => realTableOf(entry.record)).filter((name) => !done.dropped.includes(name));
    } else if (installed.row.connectionId !== null) {
      // An add-on from before: its tables stay, as always; its records are let go so a reinstall finds them.
      // The rules it wrote (the key Adminium made for each table) go first, while its records still list them.
      if (core !== null) result.removed.rules = await core.removeRules(key, installed.row.connectionId);
      const records = appTablesRepo(deps.meta);
      for (const record of await records.forInstall(installed.row.connectionId, key)) {
        if (record.state !== 'dropped') await records.setState(record.id, 'released');
        result.kept.tables.push(realTableOf(record));
      }
    }
    // A page of its own code has no page row: whoever was granted it by its ref — a role of the owner's too — holds nothing now.
    // Whatever else of it there was to remove: an add-on with pages and nothing more has these grants all the same.
    // Its code pages are named by ref, and its record panels by id (`page:<id>:view`), for every install of the key: their grants go with the last one.
    // Whether or not this version kept its pages behind them: a grant left on an open page would apply to a later version that does.
    const othersRemain = (await manifests.listByKey(key)).some((one) => one.row.id !== installed.row.id);
    if (manifest !== null && !othersRemain) {
      const refs = [...(manifest.addOn.pages ?? []).map((page) => page.ref), ...(manifest.addOn.panels ?? []).map((panel) => panel.id)];
      for (const ref of refs) await permissionsRepo(deps.meta).revokeAllForResource('page', ref);
    }
    await input.beforeRowGoes?.();
    // Every grant naming this install goes with it: its address may be taken by another install later.
    await permissionsRepo(deps.meta).revokeAllForResource('app', addOnSettingsRef(grantKeyOf(installed.row)));
    await manifests.uninstall(installed.row.id);
    // A landing pages install's kept version 1 copies go with it.
    await forgetLandingV1(deps.meta, installed.row.id);
    // After the row: bytes left behind are untidy; an installed add-on whose code is gone would be broken.
    // The key's files go with its LAST install: another database's copy still runs them.
    if ((await manifests.listByKey(key)).length > 0) result.packageRemoved = false;
    else {
      try {
        await deps.store.removeKey(key);
      } catch {
        result.packageRemoved = false;
      }
    }
  };

  // Not live from the first step: nothing reads the add-on as installed while its parts go.
  const before = installed.row.status;
  await manifests.setStatus(installed.row.id, 'updating');
  try {
    const deciding = manifest !== null && (manifest.addOn.provides ?? []).some((provided) => provided.contract === 'posting-rows' || provided.contract === 'price-adjust');
    if (deciding) await deciderGate(key).write(work, { mark: false });
    else await work();
  } catch (error) {
    // The saves in flight did not finish in time: nothing was removed, so the row says what it said.
    if (error instanceof ConflictError && error.code === 'WRITE_CONFLICT') {
      await manifests.setStatus(installed.row.id, before as 'installed');
    }
    throw error;
  }

  await auditRepo(deps.meta).append({
    actorKind: input.actor.kind ?? 'user',
    actorId: input.actor.id,
    actorLabel: input.actor.label,
    category: 'add-on',
    action: 'add-on.uninstalled',
    changes: { after: { key, version: installed.row.version, packageRemoved: result.packageRemoved, tablesKept: result.dropped.length === 0, dropped: result.dropped, removed: result.removed } },
  });
  await deps.rebuildRuntime?.();
  return result;
}
