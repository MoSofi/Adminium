// SPDX-License-Identifier: MIT
/**
 * WHO MAY RECORD A PAYMENT BY HAND (`payments.payables[].recordBy`).
 *
 * An app may keep it to some of its roles, or to whoever holds the refund
 * right. It is asked wherever a person could: the Payment panel, a period
 * paid at the desk, and every write of a payments row, in the dashboard, with
 * an API key, from a file and through the public API. An app that says
 * nothing leaves it to whoever may change the record or write the table.
 *
 * Adminium's own write of a payment (an online one, a recorded one whose
 * person was asked already) is never asked here.
 */
import { apiKeysRepo, manifestsRepo, payableProfilesRepo, rolesRepo, type MetaDb, type PayableProfile, type PayableRef, type RecordBy } from '@adminium/meta';
import type { Manifest } from '@adminium/manifest';

import { roleSlugFor } from '../apps/manifest-roles.js';
import { installOnConnection } from '../installs/resolve.js';
import { heldRoles } from '../rbac/held-roles.js';
import { SUPER_ADMIN_SLUG } from '../rbac/resolver.js';

/** A payment kept for some of the staff. `can`: what the caller's request may do; null for a write with no request. */
export interface PaymentRecorder {
  kind: 'user' | 'api-key' | 'public';
  id: string | null;
  can: ((permission: string) => Promise<boolean>) | null;
}

const NO_SECRETS = {
  encrypt: (): string => {
    throw new Error('asking who records a payment never stores a credential');
  },
  decrypt: (): string => {
    throw new Error('asking who records a payment never reads a credential');
  },
};

/** What a payable's profile says of who records its payments; undefined where it says nothing. */
export const recordByOf = (profile: Pick<PayableProfile, 'mapping' | 'shape'> | null): RecordBy | undefined => profile?.mapping?.recordBy ?? profile?.shape?.recordBy;

/** Whom a change of `recordBy` lets record payments who could not before: everybody who may change the record, whoever may refund, or these roles (by their keys). */
export type RecordByWider = { by: 'anyone' } | { by: 'refund' } | { by: 'roles'; roles: string[] };

/** Null: nobody new. Who holds the refund right, and which of them a role names too, isn't asked: another kind of answer counts as wider. */
export function recordByWider(before: RecordBy | undefined, after: RecordBy | undefined): RecordByWider | null {
  if (before === undefined) return null;
  if (after === undefined) return { by: 'anyone' };
  if ('right' in after) return 'right' in before ? null : { by: 'refund' };
  const roles = 'right' in before ? after.roles : after.roles.filter((role) => !before.roles.includes(role));
  return roles.length === 0 ? null : { by: 'roles', roles };
}

/** Whom a new version lets record payments by hand who could not before (`payments.payables[].recordBy`), table by table; the roles by their names. */
export function recordByAddedOf(running: Manifest | null, next: Manifest): { table: string; by: 'anyone' | 'refund' | 'roles'; roleNames: string[] }[] {
  if (running?.kind !== 'app' || next.kind !== 'app') return [];
  const had = new Map((running.payments?.payables ?? []).map((one) => [one.table, one]));
  return (next.payments?.payables ?? []).flatMap((one) => {
    const wider = recordByWider(had.get(one.table)?.recordBy, one.recordBy);
    if (wider === null) return [];
    const names = wider.by === 'roles' ? wider.roles.map((key) => next.roles?.find((role) => role.key === key)?.name ?? key) : [];
    return [{ table: one.table, by: wider.by, roleNames: names }];
  });
}

/** Whether this caller may record a payment on the records of this payable. */
export async function mayRecordPayment(meta: MetaDb, profile: Pick<PayableProfile, 'mapping' | 'shape' | 'ownerApp' | 'connectionId'> | null, who: PaymentRecorder): Promise<boolean> {
  const by = recordByOf(profile);
  if (profile === null || by === undefined) return true;
  if (who.kind === 'public' || who.id === null) return false;
  if ('right' in by) {
    // The refund right is never an API key's (`mayRefundPayment`).
    if (who.kind === 'api-key' || who.can === null) return false;
    return (await who.can('system:payments:refund')) || (profile.ownerApp !== null && (await who.can(`payments:${profile.ownerApp}:refund`)));
  }
  let held: { slug: string; appKey: string | null }[];
  if (who.kind === 'user') held = await heldRoles(meta, who.id);
  else {
    const key = await apiKeysRepo(meta).findById(who.id);
    const role = key === null ? null : await rolesRepo(meta).findById(key.roleId);
    held = role === null ? [] : [role];
  }
  if (held.some((role) => role.slug === SUPER_ADMIN_SLUG)) return true;
  const app = profile.ownerApp;
  if (app === null || held.length === 0) return false;
  const install = await installOnConnection(manifestsRepo(meta, NO_SECRETS), app, profile.connectionId);
  const named = new Set(by.roles.map((role) => roleSlugFor(app, role, install?.row.instanceSlug)));
  return held.some((role) => role.appKey === app && named.has(role.slug));
}

/** The same question for one record: a payable of an app's table. An invoice made on the Invoices page is nobody's app. */
export async function mayRecordOn(meta: MetaDb, payable: Pick<PayableRef, 'connectionId' | 'tableName'>, who: PaymentRecorder): Promise<boolean> {
  if (payable.connectionId === null || payable.tableName === null) return true;
  return mayRecordPayment(meta, await payableProfilesRepo(meta).byTable(payable.connectionId, payable.tableName), who);
}
