// SPDX-License-Identifier: MIT
/**
 * WHO MAY JOIN (the app's `memberships.startRequires`): a row of the app's
 * own must name the person and meet its conditions — an application let in —
 * before they agree to pay anything. Without it a person waiting for an
 * answer could pay, and the business would have to give the money back.
 *
 * Asked of the member, never of the payer: a guardian joins for a child the
 * app let in. Asked on every action that agrees to pay (join, take a cancel
 * back, resume, another plan, a dearer price) and never on one that ends a
 * membership or pays a period already owed.
 *
 * Read as the holds gate reads one of its row sources, by the same code, on
 * every request: nothing is kept, so a person let in may join at once and one
 * put out may not any more. No row, a table that is gone and a column that is
 * gone all answer no.
 */
import type { MembershipEntry } from '@adminium/manifest';
import { connectionTenantConfig, membershipsRepo, payableProfilesRepo, type Membership, type MetaDb, type PayableRef } from '@adminium/meta';

import type { PayableSources } from '../payments/payables.js';
import { holdingOf } from '../public-api/holds.js';
import { entryOf } from './plans.js';
import { memberOf } from './who.js';

export interface AdmittedDeps {
  meta: MetaDb;
  sources: Pick<PayableSources, 'table'>;
  now?: (() => number) | undefined;
}

/** Whether the app let this person join: true where it asks for nothing. */
export async function admitted(deps: AdmittedDeps, entry: Pick<MembershipEntry, 'startRequires'>, who: { connectionId: string; appKey: string; customerKey: string }): Promise<boolean> {
  const asks = entry.startRequires;
  if (asks === undefined) return true;
  const found = await deps.sources.table(who.connectionId, asks.table);
  if (found === null) return false;
  // A column the app no longer has answers no, like a table that is gone.
  if ([asks.by, ...asks.where.map((condition) => condition.column)].some((column) => !found.table.columns.has(column))) return false;
  const timezone = (await connectionTenantConfig(deps.meta, who.connectionId).catch(() => null))?.timezone ?? 'UTC';
  const answer = await holdingOf(
    { rows: [{ ...asks, table: found.table.id }] },
    { meta: deps.meta, db: found.target.db as never, view: found.target.view, dialect: found.target.dialect, connectionId: who.connectionId, appKey: who.appKey, customerKey: who.customerKey, rehearsing: false, now: (deps.now ?? Date.now)(), timezone },
  );
  return answer.kind === 'full';
}

/** Whether a membership was ever paid for: once it was, a period owed is paid whatever the app says of the person now. */
async function everPaid(meta: MetaDb, membership: Membership): Promise<boolean> {
  return (await membershipsRepo(meta).periodsOf(membership.id)).some((period) => period.state === 'paid');
}

/** Whether a period due may be paid: the member is let in, or the membership was paid for before. */
export async function mayPayPeriod(
  deps: { meta: MetaDb; admitted: (entry: MembershipEntry, who: { connectionId: string; appKey: string; customerKey: string }) => Promise<boolean> },
  entry: MembershipEntry,
  membership: Membership,
): Promise<boolean> {
  if (entry.startRequires === undefined || (await everPaid(deps.meta, membership))) return true;
  return deps.admitted(entry, { connectionId: membership.connectionId, appKey: membership.appKey, customerKey: memberOf(membership) });
}

/**
 * The pay page's own question, each time it opens and each time it starts a
 * checkout: a link made while the person was let in must not take a first
 * payment once they are not. True for anything that is not a membership's
 * period, and where the app asks for nothing. A period no membership is
 * known by names nobody who was let in, so it is not paid.
 */
export async function mayPayRecord(deps: AdmittedDeps, payable: PayableRef): Promise<boolean> {
  if (payable.kind === 'document' || payable.connectionId === null || payable.tableName === null) return true;
  const appKey = (await payableProfilesRepo(deps.meta).byTable(payable.connectionId, payable.tableName))?.ownerApp ?? null;
  if (appKey === null) return true;
  const repo = membershipsRepo(deps.meta);
  for (const settings of await repo.settingsOfApp(payable.connectionId, appKey)) {
    const entry = await entryOf(settings);
    if (entry === null || entry.startRequires === undefined || entry.periods.table !== payable.tableName) continue;
    for (const period of await repo.periodsByKey(payable.rowKey)) {
      const membership = await repo.get(period.membershipId);
      if (membership !== null && membership.connectionId === payable.connectionId && membership.appKey === appKey && membership.membersTable === entry.members) return mayPayPeriod({ meta: deps.meta, admitted: (one, who) => admitted(deps, one, who) }, entry, membership);
    }
    return false;
  }
  return true;
}
