// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The state machine and the access rule, by the table: each provider status
 * read by date, who is current under each rule and margin, and the rule
 * stored when a membership turns past due and cleared when it leaves.
 */
import type { SubscriptionState } from '@adminium/add-on-contracts';
import type { Membership } from '@adminium/meta';
import { describe, expect, it } from 'vitest';

import { DAY_MS, isCurrent, moveFor, readProviderState, ruleOnPastDue } from '../src/memberships/states.js';

const NOW = Date.UTC(2026, 11, 14, 12);
const AHEAD = NOW + 10 * DAY_MS;
const PAST = NOW - 10 * DAY_MS;
type Read = Parameters<typeof readProviderState>[0];
const state = (over: Partial<Read> = {}): Read => ({ status: 'active', currentPeriodEnd: AHEAD, firstChargeAt: null, cancelAtPeriodEnd: false, cancelAt: null, pausedBy: null, ...over }) as Pick<SubscriptionState, keyof Read>;
const member = (over: Partial<Membership> = {}) => ({ status: 'active' as const, paidThrough: AHEAD, renewsOn: AHEAD, cancelAtPeriodEnd: false, trialEndsAt: null, rule: null, graceEndsAt: null, needsLook: false, needsLookReason: null, way: 'provider' as const, ...over });
const settings = { failedRule: 'grace' as const, graceDays: 5, linkGraceDays: 2 };

describe('a provider status, read by date', () => {
  it('maps each status, renewing only what will renew', () => {
    expect(readProviderState(state({ status: 'pending' }), null, NOW)).toEqual({ status: 'pending', renewsOn: null, cancelAtPeriodEnd: false, trialEndsAt: null });
    expect(readProviderState(state(), AHEAD, NOW)).toEqual({ status: 'active', renewsOn: AHEAD, cancelAtPeriodEnd: false, trialEndsAt: null });
    expect(readProviderState(state({ status: 'delayed', firstChargeAt: AHEAD }), null, NOW)).toMatchObject({ status: 'trialing', trialEndsAt: AHEAD });
    expect(readProviderState(state({ status: 'past_due' }), PAST, NOW).status).toBe('past_due');
    expect(readProviderState(state({ status: 'lapsed' }), PAST, NOW)).toMatchObject({ status: 'lapsed', renewsOn: null });
  });

  it('reads a cancel at the end, or on a set date, as cancelling', () => {
    expect(readProviderState(state({ cancelAtPeriodEnd: true }), AHEAD, NOW)).toEqual({ status: 'cancelling', renewsOn: null, cancelAtPeriodEnd: true, trialEndsAt: null });
    expect(readProviderState(state({ cancelAt: AHEAD }), AHEAD, NOW)).toMatchObject({ status: 'cancelling', cancelAtPeriodEnd: true });
    expect(readProviderState(state({ status: 'delayed', firstChargeAt: AHEAD, cancelAtPeriodEnd: true }), null, NOW).status).toBe('cancelling');
  });

  it('keeps paid time on an ended subscription, unless staff ended it now', () => {
    expect(readProviderState(state({ status: 'ended' }), AHEAD, NOW).status).toBe('cancelling');
    expect(readProviderState(state({ status: 'ended' }), AHEAD, NOW, { staffEndedNow: true }).status).toBe('ended');
    expect(readProviderState(state({ status: 'ended' }), PAST, NOW).status).toBe('ended');
    expect(readProviderState(state({ status: 'ended' }), null, NOW).status).toBe('ended');
  });

  it("tells the provider's own pause from one staff asked for", () => {
    expect(readProviderState(state({ status: 'paused', pausedBy: 'request' }), AHEAD, NOW)).toMatchObject({ status: 'paused', renewsOn: null });
    expect(readProviderState(state({ status: 'paused', pausedBy: 'rule' }), null, NOW).status).toBe('lapsed');
  });
});

describe('who is current', () => {
  it('holds a paid member to the end of what they paid for, plus the renewal in flight', () => {
    expect(isCurrent(member({ paidThrough: PAST }), NOW)).toBe(false);
    expect(isCurrent(member({ paidThrough: NOW - 2 * DAY_MS }), NOW)).toBe(true);
    expect(isCurrent(member({ paidThrough: NOW - 4 * DAY_MS }), NOW)).toBe(false);
    expect(isCurrent(member({ paidThrough: NOW - 4 * DAY_MS }), NOW, { bankDebitProcessing: true })).toBe(true);
    // Nobody charges a pay link: no margin.
    expect(isCurrent(member({ way: 'link', paidThrough: NOW - 1 }), NOW)).toBe(false);
    expect(isCurrent(member({ paidThrough: null }), NOW)).toBe(false);
  });

  it('holds a trial to its end, a pause and a cancel to the paid time', () => {
    expect(isCurrent(member({ status: 'trialing', paidThrough: null, trialEndsAt: AHEAD }), NOW)).toBe(true);
    expect(isCurrent(member({ status: 'trialing', paidThrough: null, trialEndsAt: PAST }), NOW)).toBe(false);
    for (const status of ['paused', 'cancelling'] as const) {
      expect(isCurrent(member({ status }), NOW), status).toBe(true);
      expect(isCurrent(member({ status, paidThrough: NOW - 1 }), NOW), status).toBe(false);
    }
  });

  it('holds a past-due member by the rule stored on it', () => {
    expect(isCurrent(member({ status: 'past_due', rule: 'lock' }), NOW)).toBe(false);
    expect(isCurrent(member({ status: 'past_due', rule: 'grace', graceEndsAt: NOW + 1 }), NOW)).toBe(true);
    expect(isCurrent(member({ status: 'past_due', rule: 'grace', graceEndsAt: NOW }), NOW)).toBe(false);
    expect(isCurrent(member({ status: 'past_due', rule: 'provider', graceEndsAt: AHEAD }), NOW)).toBe(true);
    expect(isCurrent(member({ status: 'past_due', rule: null }), NOW)).toBe(false);
  });

  it('holds nothing while a person must look at its binding, a discount or a reshaped subscription', () => {
    for (const reason of ['binding', 'discounted', 'foreign']) expect(isCurrent(member({ needsLook: true, needsLookReason: reason }), NOW), reason).toBe(false);
    // Another price or amount is flagged, and the member keeps what they paid for.
    for (const reason of ['price', 'amount', 'noMoney']) expect(isCurrent(member({ needsLook: true, needsLookReason: reason }), NOW), reason).toBe(true);
  });

  it('never holds a pending, lapsed or ended one', () => {
    for (const status of ['pending', 'lapsed', 'ended'] as const) expect(isCurrent(member({ status }), NOW), status).toBe(false);
  });
});

describe('the rule in force', () => {
  it('is stored as it stands when the failure comes', () => {
    expect(ruleOnPastDue(settings, { way: 'provider', paidThrough: PAST }, NOW)).toEqual({ rule: 'grace', graceEndsAt: NOW + 5 * DAY_MS });
    expect(ruleOnPastDue({ ...settings, failedRule: 'lock' }, { way: 'provider', paidThrough: PAST }, NOW)).toEqual({ rule: 'lock', graceEndsAt: null });
    expect(ruleOnPastDue({ ...settings, failedRule: null }, { way: 'provider', paidThrough: PAST }, NOW)).toEqual({ rule: 'lock', graceEndsAt: null });
  });

  it('caps "until the provider gives up" at 30 days, and gives a pay link its own grace', () => {
    expect(ruleOnPastDue({ ...settings, failedRule: 'provider' }, { way: 'provider', paidThrough: PAST }, NOW)).toEqual({ rule: 'provider', graceEndsAt: NOW + 30 * DAY_MS });
    expect(ruleOnPastDue({ ...settings, failedRule: 'provider' }, { way: 'link', paidThrough: PAST }, NOW)).toEqual({ rule: 'provider', graceEndsAt: NOW + 2 * DAY_MS });
  });

  it('locks a member who never paid, whatever the rule', () => {
    expect(ruleOnPastDue({ ...settings, failedRule: 'provider' }, { way: 'provider', paidThrough: null }, NOW)).toEqual({ rule: 'lock', graceEndsAt: null });
  });

  it('is written on entering past due, kept while there, and cleared on leaving', () => {
    const entering = moveFor(member({ paidThrough: PAST }), readProviderState(state({ status: 'past_due' }), PAST, NOW), PAST, settings, NOW);
    expect(entering).toMatchObject({ status: 'past_due', rule: 'grace', graceEndsAt: NOW + 5 * DAY_MS });
    // A rule changed since reaches only the next failure.
    const held = member({ status: 'past_due', paidThrough: PAST, rule: 'grace', graceEndsAt: NOW + 5 * DAY_MS });
    expect(moveFor(held, readProviderState(state({ status: 'past_due' }), PAST, NOW), PAST, { ...settings, failedRule: 'lock' }, NOW + DAY_MS)).toEqual({});
    expect(moveFor(held, readProviderState(state(), AHEAD, NOW), AHEAD, settings, NOW)).toEqual({ status: 'active', paidThrough: AHEAD, rule: null, graceEndsAt: null });
  });

  it('moves only what changed', () => {
    expect(moveFor(member(), readProviderState(state(), AHEAD, NOW), AHEAD, settings, NOW)).toEqual({});
    expect(moveFor(member(), readProviderState(state({ cancelAtPeriodEnd: true }), AHEAD, NOW), AHEAD, settings, NOW)).toEqual({ status: 'cancelling', renewsOn: null, cancelAtPeriodEnd: true });
  });
});
