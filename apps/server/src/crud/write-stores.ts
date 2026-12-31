// SPDX-License-Identifier: MIT
/**
 * What the write service reads from the meta store, for a service built over
 * one: the counters a running number claims from, the connection's time zone
 * a rule reads its clock in, the settings a rule reads — the connection's
 * currency and an add-on's settings — the roles of whoever writes, for a
 * move only some roles may make, and who may be listed against what (the
 * listing rule, `row-writes.ts`).
 */
import { installOnConnection, installsOf } from '../installs/resolve.js';
import { heldRoles } from '../rbac/held-roles.js';
import type { Manifest } from '@adminium/manifest';
import { addOnSettingsRepo, apiKeysRepo, connectionTenantConfig, documentSequencesRepo, filesRepo, rolesRepo, usersRepo, type MetaDb } from '@adminium/meta';

import { SUPER_ADMIN_SLUG } from '../rbac/resolver.js';
import type { WriteServiceOptions } from './write-service.js';
import { moverMayChange, personReads } from './mover.js';
import { installedCustomerKey } from '../public-api/customer-key.js';
import { createFileColumnJudge } from '../files/column-judge.js';
import { assertListedCanOpen } from './row-writes.js';
import { sampleWritesOf } from '../apps/sample-ledger.js';
import { peopleTablesOf } from '../people/tables-of.js';
import { paymentRowsOf } from './payment-rows.js';
import { heldOpen } from '../documents/held-open.js';
import { paymentInFlight } from '../payments/in-flight.js';
import { refundNoteOf } from '../payments/refund-notes.js';
import { assertPublishable } from '../reviews/publish.js';

/**
 * One of an add-on's settings (or an app's own, under the app's key): the
 * value the install saved, else the default the manifest declares — a fresh
 * install already has its prefixes, its ladder, its default terms and its
 * working week before anyone opens the settings page. A secret is never read
 * by a rule.
 */
export async function addOnSetting(meta: MetaDb, addOnKey: string, setting: string, connectionId: string): Promise<unknown> {
  // The add-on (or app) as this database has it: one business's prefixes and terms are not another's.
  const install = await installOnConnection(installsOf(meta), addOnKey, connectionId);
  if (install === null || (install.row.kind !== 'add-on' && install.row.kind !== 'app') || install.row.status !== 'installed') return undefined;
  const saved = (await addOnSettingsRepo(meta).valuesForInstall(install.row.id))[setting];
  if (saved !== undefined && saved !== null) return saved;
  return defaultIn(install.document, setting);
}

/** The default an installed add-on or app declares for one of its settings, as one database has it, whatever is saved; undefined for none or a secret. */
export async function declaredDefault(meta: MetaDb, key: string, setting: string, connectionId: string): Promise<unknown> {
  const install = await installOnConnection(installsOf(meta), key, connectionId);
  if (install === null || (install.row.kind !== 'add-on' && install.row.kind !== 'app') || install.row.status !== 'installed') return undefined;
  return defaultIn(install.document, setting);
}

function defaultIn(document: unknown, setting: string): unknown {
  const declared = ((document as Manifest | null)?.settings ?? []).find((candidate) => candidate.key === setting);
  if (declared === undefined || declared.secret === true) return undefined;
  return 'default' in declared ? declared.default : undefined;
}

export function writeStores(
  meta: MetaDb,
): Pick<WriteServiceOptions, 'sequences' | 'timezoneOf' | 'settings' | 'rolesOf' | 'moverMayChange' | 'personReads' | 'customerKey' | 'files' | 'fileFacts' | 'listings' | 'people' | 'paymentRows' | 'refundNote' | 'samples' | 'paymentInFlight' | 'heldOpen' | 'reviewPublish' | 'secondFactorOf'> {
  return {
    // Whether a staff member has a second factor: yes or no, read from their account (`crud/second-factor.ts`).
    secondFactorOf: async (userId) => (await usersRepo(meta).findById(userId))?.totpEnabled === true,
    // A review published by anyone: refused while its app's site shows no reviews, and for one taken private.
    reviewPublish: (view, db, review) => assertPublishable(meta, view, db, review),
    // A move that waits for no payment on its way is refused while one is, whoever writes (`payments/in-flight.ts`).
    paymentInFlight: async (target, row) => {
      const key = target.table.primaryKey.length === 1 ? row[target.table.primaryKey[0]!] : undefined;
      if (key === undefined || key === null) return false;
      return paymentInFlight(meta, target.connectionId, target.table.id, String(key), Date.now());
    },
    // What a held document waits for may be filled in on its locked row, whoever writes (`documents/held-open.ts`).
    heldOpen: (target, row) => heldOpen(meta, target.connectionId, target.table, row),
    // A payment taken online is written by the payment alone and changed only by a refund, whoever writes (`payment-rows.ts`).
    paymentRows: paymentRowsOf(meta),
    // A move that gives a payment back is written down in its own save, so a server that stops right after it leaves the refund to be found (`payments/refund-notes.ts`).
    refundNote: refundNoteOf(meta),
    // What Adminium itself did to a sample row, or made of one, is no change of the owner's: the sample's list follows.
    samples: sampleWritesOf(meta),
    // The people an app declares: a table's opt-out mark is set by no trigger of its own, whoever writes (`decide.ts`).
    people: { tableOf: (target) => peopleTablesOf(meta).of(target.connectionId, target.view?.model, target.table.id) },
    // A row that lists somebody against rows of other tables lists only somebody who can open them, whoever writes it.
    listings: (target, values, before) => assertListedCanOpen(meta, target.db, target.view.model, target.connectionId, target.table.id, values, before),
    // Which files a file column may be given: found in the meta store; a picture is shown clean only where the bytes can be read (the server's own service).
    files: createFileColumnJudge({ meta }),
    // What a design check hands an add-on of a design's files: each one's type and size as stored, never its bytes. A file in the bin is not there.
    fileFacts: async (ids) => {
      const files = filesRepo(meta);
      const out = new Map<string, { kind: string; size: number }>();
      for (const id of ids) {
        const found = await files.findById(id);
        if (found !== null && found.deletedAt === null) out.set(id, { kind: found.mime, size: found.sizeBytes });
      }
      return out;
    },
    // A customer's key, under the secret the server said as it started: every service built from these stores makes the same one.
    customerKey: installedCustomerKey,
    sequences: documentSequencesRepo(meta),
    timezoneOf: async (connectionId) => (await connectionTenantConfig(meta, connectionId))?.timezone ?? null,
    settings: {
      currency: async (connectionId) => (await connectionTenantConfig(meta, connectionId))?.currency ?? null,
      addOnSetting: (addOnKey, setting, connectionId) => addOnSetting(meta, addOnKey, setting, connectionId),
      defaultSetting: (key, setting, connectionId) => declaredDefault(meta, key, setting, connectionId),
    },
    // A move that hands a value over to other rows is made only by who could change them (`mover.ts`).
    moverMayChange: moverMayChange(meta),
    personReads: personReads(meta),
    rolesOf: async (actor) => {
      const roles = rolesRepo(meta);
      let held: { slug: string }[] = [];
      // A role that is not offered (its part of the app is off), or one waiting on a second factor, keeps no move for its holder.
      if (actor?.kind === 'user' && actor.id !== null) held = await heldRoles(meta, actor.id);
      if (actor?.kind === 'api-key' && actor.id !== null) {
        const key = await apiKeysRepo(meta).findById(actor.id);
        const role = key === null ? null : await roles.findById(key.roleId);
        held = role === null ? [] : [role];
      }
      return held.some((role) => role.slug === SUPER_ADMIN_SLUG) ? 'any' : new Set(held.map((role) => role.slug));
    },
  };
}
