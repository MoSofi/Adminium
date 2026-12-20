// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE OPERATOR'S OWN ADD-ONS (`ADMINIUM_OPERATOR_ADD_ONS`): a folder the host mounts beside the
 * image's bundled set, whose add-ons every server it runs has installed, at the folder's newest
 * version (this is how adminium.app puts its Studio add-on on every install it hosts).
 *
 * At every boot, after the bundled seed:
 *   1. the folder's `<key>-<version>.tgz` (each beside its `.integrity`) are seeded into the store
 *      exactly as the bundled set is (`seedBundledPackages`): verified on the way in, and recorded
 *      as vouched for, because the operator vouches for them as the build vouches for its own;
 *   2. each key is installed at its newest version there, kept once per server and mounted on the
 *      dashboard when it has pages, by nobody (`installedBy` null, audited as the system);
 *   3. a key installed at an older version is updated to it. A key installed at a newer version
 *      than the folder carries is left alone: never a downgrade.
 * Each step is per add-on and never stops the boot: what fails is logged, by name, and the rest go on.
 *
 * WHAT AN ADMIN CAN'T DO TO ONE: uninstall it (`ADD_ON_FROM_HOST`, and the Add-ons page says
 * "Provided by your host" in place of the button). They may still switch its page off. Which add-ons
 * are the operator's is read from the folder's filenames every time it is asked, as the bundled set's
 * "Comes with Adminium" is: nothing in the meta store says so, so removing a key from the folder
 * gives its add-on back to the admins at the next look.
 *
 * WHAT IT NEVER DOES: hide the image's own bundled set (`ADMINIUM_BUNDLED_ADD_ONS` is seeded from
 * its own folder either way), or install an add-on that keeps tables of its own (there is no
 * database to choose at boot: such a package is seeded, logged, and left for an admin to install).
 * One with no tables that still installs on a database (it declares `roles`, say, as the Studio
 * add-on does) is installed on the server's one database; with none, or more than one to choose
 * from, it is seeded and logged the same way, and the next boot tries again.
 * Unset, nothing here runs.
 */
import { readdir } from 'node:fs/promises';
import { resolve } from 'node:path';

import { compareSemver, installsLikeAnApp } from '@adminium/manifest';
import { manifestsRepo, type MetaDb } from '@adminium/meta';

import { AppError } from '../errors.js';
import { bundledAddOnVersions } from './bundled.js';
import { recordDeciderTrust } from './decider-trust.js';
import { addOnManifestFromStore, installAddOn, updateAddOn, type Actor, type AddOnInstallerDeps } from './install.js';
import { seedBundledPackages, type AddOnStore } from './store.js';

/** Who installs and updates them: no person, the host. */
export const OPERATOR_ADD_ONS_ACTOR: Actor = { id: null, label: 'Your host (ADMINIUM_OPERATOR_ADD_ONS)', kind: 'system' };

/** The folder, resolved; null when the host names none. */
export function operatorAddOnsDir(value: string | undefined): string | null {
  const dir = value?.trim();
  return dir === undefined || dir === '' ? null : resolve(dir);
}

/** The keys the operator provides: the folder's filenames, read now. Empty when it names none or can't be read. */
export async function operatorAddOnKeys(dir: string | null): Promise<Set<string>> {
  if (dir === null) return new Set();
  return new Set((await bundledAddOnVersions(dir)).keys());
}

export type OperatorAddOnOutcome =
  | { key: string; version: string; done: 'installed' | 'updated' | 'kept'; from?: string }
  /** Installed at a newer version than the folder's: left as it is. */
  | { key: string; version: string; done: 'newer-kept'; installed: string }
  /** `needs-database`: it keeps no tables, but installs on a database, and there is none to pick or more than one. */
  | { key: string; version: string; done: 'skipped'; reason: 'needs-tables' | 'needs-database' | 'not-in-store' }
  | { key: string; version: string; done: 'failed'; error: string };

export interface KeepOperatorAddOnsDeps {
  meta: MetaDb;
  store: AddOnStore;
  credentialCrypto: { encrypt(v: string): string; decrypt(v: string): string };
  dir: string;
  log: (level: 'info' | 'warn' | 'error', message: string, data?: Record<string, unknown>) => void;
  /**
   * What installs an add-on on a database (the app install core and the add-on schema target), for
   * one that keeps no tables but installs the way an app does. Bound late: it is awaited only for
   * such an add-on. Absent, such an add-on fails, by name.
   */
  onADatabase?: (() => Promise<Pick<AddOnInstallerDeps, 'core' | 'schemaTarget'>>) | undefined;
}

/** Why an install on a database could not pick one: there is none, or more than one. */
const NO_DATABASE_TO_PICK = new Set(['ADD_ON_NO_CONNECTION', 'ADD_ON_SCHEMA_CONNECTION']);

/** The refusal's code when it is one of those (a 422 carries it in its details), else null. */
function noDatabaseToPick(error: unknown): string | null {
  if (!(error instanceof AppError)) return null;
  const detail = (error.details as { code?: unknown } | null | undefined)?.code;
  const code = typeof detail === 'string' ? detail : error.code;
  return NO_DATABASE_TO_PICK.has(code) ? code : null;
}

/**
 * Seeds the folder, then installs or updates each of its add-ons to its newest version there.
 * Answers what was done with each, by key. Never throws for one add-on; a folder that can't be
 * read is said once and does nothing.
 */
export async function keepOperatorAddOns(deps: KeepOperatorAddOnsDeps): Promise<{ seeded: string[]; failed: string[]; addOns: OperatorAddOnOutcome[] }> {
  const { meta, store, dir, log } = deps;
  try {
    await readdir(dir);
  } catch (error) {
    log('error', 'ADMINIUM_OPERATOR_ADD_ONS names a folder this server cannot read: none of its add-ons is installed or kept up to date', { dir, error: String(error) });
    return { seeded: [], failed: [], addOns: [] };
  }
  const seed = await seedBundledPackages(store, dir, (message, data) => log('error', message, { ...data, dir }), 'operator add-on', (pkg) => recordDeciderTrust(meta, pkg));
  if (seed.seeded.length > 0) log('info', 'seeded the operator’s add-ons', { seeded: seed.seeded });

  const manifests = manifestsRepo(meta, deps.credentialCrypto);
  const addOns: OperatorAddOnOutcome[] = [];
  for (const [key, versions] of await bundledAddOnVersions(dir)) {
    // The newest the folder carries and the store holds: one whose bytes failed to seed is not offered.
    const held = new Set(await store.versions(key).catch(() => [] as string[]));
    const version = versions.filter((one) => held.has(one)).sort(compareSemver).at(-1);
    if (version === undefined) {
      const newest = [...versions].sort(compareSemver).at(-1) ?? '';
      addOns.push({ key, version: newest, done: 'skipped', reason: 'not-in-store' });
      log('error', 'an operator add-on is not in the store (its seed failed): it is not installed or updated', { key, version: newest });
      continue;
    }
    try {
      const { manifest } = await addOnManifestFromStore({ store, meta, credentialCrypto: deps.credentialCrypto }, key, version);
      if ((manifest.requiredSchema?.tables ?? []).length > 0) {
        addOns.push({ key, version, done: 'skipped', reason: 'needs-tables' });
        log('warn', 'an operator add-on keeps tables of its own: it is seeded, not installed (an admin installs it on a database)', { key, version });
        continue;
      }
      // No tables, but it installs as an app does (its roles, say): on a database, by the app install core.
      const installer = { meta, store, credentialCrypto: deps.credentialCrypto, ...(installsLikeAnApp(manifest) && deps.onADatabase !== undefined ? await deps.onADatabase() : {}) };
      const copies = (await manifests.listByKey(key)).filter((one) => one.row.kind === 'add-on');
      if (copies.length === 0) {
        try {
          await installAddOn(installer, { key, version, attachTo: [], actor: OPERATOR_ADD_ONS_ACTOR, via: 'operator-add-ons' });
        } catch (error) {
          const code = noDatabaseToPick(error);
          if (code === null) throw error;
          addOns.push({ key, version, done: 'skipped', reason: 'needs-database' });
          log('warn', 'an operator add-on installs on a database, and this server has none or more than one to pick from: it is seeded, not installed (the next boot tries again, or an admin installs it)', { key, version, code });
          continue;
        }
        addOns.push({ key, version, done: 'installed' });
        log('info', 'installed an operator add-on', { key, version });
        continue;
      }
      for (const copy of copies) {
        const at = copy.row.version;
        const order = compareSemver(at, version);
        if (order === 0) {
          addOns.push({ key, version, done: 'kept' });
        } else if (order > 0) {
          addOns.push({ key, version, done: 'newer-kept', installed: at });
          log('warn', 'an operator add-on is installed at a newer version than its folder carries: it is kept, never downgraded', { key, installed: at, folder: version });
        } else {
          await updateAddOn(installer, { key, to: version, installId: copy.row.id, actor: OPERATOR_ADD_ONS_ACTOR, via: 'operator-add-ons', schema: 'refuse' });
          addOns.push({ key, version, done: 'updated', from: at });
          log('info', 'updated an operator add-on', { key, from: at, to: version });
        }
      }
    } catch (error) {
      addOns.push({ key, version, done: 'failed', error: error instanceof Error ? error.message : String(error) });
      log('error', 'an operator add-on could not be installed or updated', { key, version, error: error instanceof Error ? error.message : String(error) });
    }
  }
  return { seeded: seed.seeded, failed: seed.failed, addOns };
}
