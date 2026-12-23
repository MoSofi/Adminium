// SPDX-License-Identifier: MIT
/**
 * SOMEBODY WHO PAYS AFTER THEY WERE PUT OUT. Where an app says who may join
 * (`memberships.startRequires`, `admitted.ts`), every door that agrees to pay
 * asks it. A payment service's own page does not: opened while the person was
 * let in, it takes their money after the team has refused them. A membership
 * that begins on a later day, or after a trial with a card, is charged by the
 * service on that day whatever the app says by then.
 *
 * So it is asked once more where the money is met: when a sign-up is bound to
 * its subscription, each hour of the day before a first charge, and when a
 * first payment comes in. Answered no, the membership opens nothing: it is
 * cancelled at the service and ended here, all it took goes back by itself
 * (`give-back.ts`, whenever a bank debit arrives), and the payment managers are
 * told. Where the service refuses the refund, it stands as owed.
 *
 * Only a first payment is asked about. Once a period is paid the membership
 * runs, and what a person put out may open is the app's own `holds`. Money
 * taken by hand at the desk is the staff's word, and is not asked about.
 */
import type { MembershipEntry } from '@adminium/manifest';
import { membershipsRepo, type Membership } from '@adminium/meta';

import type { NotificationPublisher } from '../notifications/notify.js';
import { tellPaymentManagers } from '../payments/notices.js';
import { admitted, type AdmittedDeps } from './admitted.js';
import { mirrorMember, mirrorPeriodState, type MirrorDeps } from './mirror.js';
import { DAY_MS } from './states.js';
import { memberOf } from './who.js';

export type TurnedAwayDeps = MirrorDeps & {
  now?: (() => number) | undefined;
  /** An app's name as staff know it. */
  appName?: ((connectionId: string, appKey: string) => Promise<string>) | undefined;
  hub?: NotificationPublisher | undefined;
};

/** When the service takes the first payment; null when nothing says it waits. */
const firstCharge = (membership: Pick<Membership, 'status' | 'startsAt' | 'trialEndsAt'>): number | null => (membership.status === 'scheduled' ? membership.startsAt : membership.status === 'trialing' ? membership.trialEndsAt : null);

/**
 * Whether a membership never paid for is to be turned away now. `asked`: its
 * sign-up is being bound, so it is asked however far its first charge is. One
 * already ending is charged nothing more.
 */
export async function turnsAway(deps: AdmittedDeps, entry: Pick<MembershipEntry, 'startRequires'>, membership: Membership, at: number, asked = false): Promise<boolean> {
  if (entry.startRequires === undefined || membership.status === 'ended' || membership.cancelAtPeriodEnd) return false;
  const waits = firstCharge(membership);
  if (!asked && waits !== null && at < waits - DAY_MS) return false;
  // Once paid it runs. A charge given back since was still paid.
  if ((await membershipsRepo(deps.meta).periodsOf(membership.id)).some((period) => period.kind !== 'trial' && (period.state === 'paid' || period.state === 'refunded' || period.state === 'disputed'))) return false;
  return !(await admitted(deps, entry, { connectionId: membership.connectionId, appKey: membership.appKey, customerKey: memberOf(membership) }));
}

/** Ends it here, with nothing left to pay. What it took is given back as its charges come on record. */
export async function endTurnedAway(deps: TurnedAwayDeps, entry: MembershipEntry, membership: Membership, at: number): Promise<Membership> {
  const repo = membershipsRepo(deps.meta);
  let current: Membership | null = membership;
  for (let tries = 0; tries < 5 && current !== null && current.status !== 'ended'; tries += 1) {
    const moved = await repo.move(current.id, current.version, { status: 'ended', withdrawal: 'refused', paidThrough: null, renewsOn: null, cancelAtPeriodEnd: false, pauseFrom: null, pauseUntil: null, priceMoveFrom: null, endsOn: null, noticeEnd: null }, at);
    if (moved === null) {
      current = await repo.get(membership.id);
      continue;
    }
    if (moved.way === 'link') {
      for (const period of await repo.periodsOf(moved.id)) {
        if (period.state === 'due' && (await repo.movePeriod(period.id, ['due'], { state: 'void' }, at)) && period.periodKey !== null) await mirrorPeriodState(deps, entry, moved.connectionId, period.periodKey, 'void');
      }
    }
    await mirrorMember(deps, entry, moved);
    return moved;
  }
  if (current === null || current.status !== 'ended') throw new Error('The membership moved while it was being turned away.');
  return current;
}

/** Tells the payment managers, once a membership. `charged`: money was taken, or is on its way. */
export async function tellTurnedAway(deps: TurnedAwayDeps, membership: Pick<Membership, 'id' | 'connectionId' | 'appKey' | 'mode'>, charged: boolean): Promise<void> {
  const app = deps.appName === undefined ? membership.appKey : await deps.appName(membership.connectionId, membership.appKey).catch(() => membership.appKey);
  await tellPaymentManagers(
    { meta: deps.meta, ...(deps.now === undefined ? {} : { now: deps.now }), ...(deps.hub === undefined ? {} : { hub: deps.hub }) },
    {
      kind: 'payments.needs-look',
      about: `memberships-turned-away:${membership.id}`,
      words: () => ({
        title: { key: 'memberships.turnedAwayTitle', fallback: 'A membership was turned away' },
        // A test membership took no money, so none goes back.
        body: membership.mode !== 'live'
          ? { key: 'memberships.turnedAwayTest', fallback: 'A test membership of {app} was stopped, because its member is no longer let in. No money was paid.' }
          : charged
          ? { key: 'memberships.turnedAway', fallback: 'Somebody {app} no longer lets in paid for a membership. It was not opened, and what they paid goes back by itself.' }
          : { key: 'memberships.turnedAwayBefore', fallback: 'A membership of {app} was stopped before its first payment, because its member is no longer let in. Nothing was charged.' },
        values: { app },
      }),
    },
  ).catch(() => 0);
}
