// SPDX-License-Identifier: MIT
/**
 * When the UK subscription rules reach a membership, and the app's own mails
 * the engine's UK notices stand in for (`uk.ts`). Apart from the notices so
 * the outbox can ask it without reaching the mail code.
 */
import { membershipsRepo, type Membership, type MembershipSettings, type MembershipStatus, type MemberTableName, type MetaDb } from '@adminium/meta';

import { addInterval } from '@adminium/add-on-contracts';

import { businessCountry } from '../privacy/business.js';
import type { MembershipPlan } from './plans.js';
import { termStart } from './terms.js';

/** The first moment the UK rules reach: a membership made before it never does (s.275(3)). */
export const UK_RULES_FROM = Date.UTC(2027, 0, 1);

/** Whether the UK rules apply to this member table: its own setting, else the business's country. */
export async function ukRulesOn(meta: MetaDb, settings: Pick<MembershipSettings, 'ukRules'> | null): Promise<boolean> {
  if (settings?.ukRules === 'on') return true;
  if (settings?.ukRules === 'off') return false;
  return (await businessCountry(meta).catch(() => null)) === 'GB';
}

/** Whether a membership is one the UK rules reach: made on or after 1 January 2027 (a rehearsal's too, so it can be walked). */
export function ukCovers(membership: Pick<Membership, 'createdAt'>): boolean {
  return membership.createdAt >= UK_RULES_FROM;
}

/** Steps the renewal walks take at most: a daily plan over five years. */
export const WALK_CAP = 2000;

/** Where the contract's six-month marks are counted from: a trial's first charge, else the day it starts. */
export function contractBase(membership: Pick<Membership, 'createdAt' | 'trialEndsAt'> & Partial<Pick<Membership, 'startsAt'>>): number {
  return membership.trialEndsAt !== null && membership.trialEndsAt > membership.createdAt ? membership.trialEndsAt : termStart(membership);
}

/**
 * Whether the renewal at `renewal` is one the rules give a reminder before
 * (s.258(2)): every one of a plan longer than six months; for a shorter plan
 * the renewal that ends each six-month period of the contract, the first one
 * on or after each mark. Null when the walk does not reach it (a renewal off
 * the plan's own days).
 */
export function remindsBefore(base: number, renewal: number, plan: Pick<MembershipPlan, 'interval' | 'intervalCount'>, add: typeof addInterval = addInterval): boolean {
  if (renewal <= base) return false;
  const sixMonths = add(base, 'month', 6);
  if (add(base, plan.interval, plan.intervalCount) > sixMonths) return true;
  // The renewal before this one, on the plan's own days from the base.
  let previous = base;
  for (let step = 0, next = add(base, plan.interval, plan.intervalCount); next < renewal && step < WALK_CAP; step += 1) {
    previous = next;
    next = add(next, plan.interval, plan.intervalCount);
  }
  // A six-month mark in (previous, renewal]: this renewal is the one that ends that period.
  for (let k = 1; k < WALK_CAP; k += 1) {
    const mark = add(base, 'month', 6 * k);
    if (mark > renewal) return false;
    if (mark > previous) return true;
  }
  return false;
}

/**
 * Whether an app's own mail about a member row is held, because the engine
 * sends the UK notice it stands for (one mail, not two): its renewal
 * reminder before a renewal the engine reminds of; its mail on a move to cancelling; and on a move to ended after
 * a cancel or a withdrawal (`before` is the status it left; a lapse or a
 * trial's end sends no notice, so the app's mail goes).
 */
export async function ukHoldsAppMail(
  meta: MetaDb,
  name: MemberTableName,
  memberKey: string,
  about: 'renewal' | 'ending' | 'ended',
  before: MembershipStatus | null = null,
  period: Pick<MembershipPlan, 'interval' | 'intervalCount'> | null = null,
): Promise<boolean> {
  const repo = membershipsRepo(meta);
  const membership = (await repo.forMember(name, memberKey).catch(() => []))[0];
  if (membership === undefined || !ukCovers(membership)) return false;
  if (about === 'renewal') {
    // Only a renewal the engine reminds of: the others keep the app's own reminder.
    const renewal = membership.renewsOn ?? membership.paidThrough;
    if (renewal === null || period === null || !remindsBefore(contractBase(membership), renewal, period)) return false;
  }
  if (about === 'ended') {
    // From running or cancelling: a cancel's end, a cancel now or a withdrawal, each told by the engine; a cancelled trial too.
    const cancelled = before === 'cancelling' || before === 'active' || before === 'paused' || before === 'scheduled' || (before === 'trialing' && membership.cancelAtPeriodEnd);
    if (!cancelled) return false;
  }
  return ukRulesOn(meta, await repo.settingsFor(membership).catch(() => null));
}

