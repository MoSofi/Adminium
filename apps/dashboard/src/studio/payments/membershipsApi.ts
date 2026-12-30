// SPDX-License-Identifier: MIT
/**
 * Admin → Payments → Memberships: the member tables, their switches and
 * counts, the bulk actions (`routes/payments/memberships.ts`). Typed by hand
 * after the route's zod shapes until the generated client carries them.
 */
import { api } from '../../app/api.js';
import type { CancelRequestView, MembershipStatus, MembershipWay, MemberView } from '../../payments-panel/memberPanelApi.js';

export type FailedRule = 'lock' | 'grace' | 'provider';

/** `settingsView`: one member table's switches. */
export interface MembershipSettingsView {
  id: string;
  version: number;
  connectionId: string;
  appKey: string;
  membersTable: string;
  enabled: boolean;
  upgradesAtOnce: boolean;
  trialsOn: boolean;
  trialsNeedCard: boolean;
  trialCredits: boolean;
  /** None until the admin chooses: there is no preset. */
  failedRule: FailedRule | null;
  graceDays: number | null;
  linkGraceDays: number | null;
  renewDaysBefore: number | null;
  ways: MembershipWay[];
  /** The UK subscription rules set by hand, or null: as the shop's country says. */
  ukRules: 'on' | 'off' | null;
  /** Whether a dearer price waits for the member's yes, set by hand; null: as the shop's country says (Germany). Absent from older servers. */
  priceConsent?: 'on' | 'off' | null;
  /** Whether the US second price notice goes out, set by hand; null: as the shop's country says (the United States). Absent from older servers. */
  usNotices?: 'on' | 'off' | null;
}

export interface MembershipCounts {
  current: number;
  trial: number;
  pastDue: number;
  ending: number;
  lapsed: number;
  paused: number;
  pausing: number;
  signupsOpen: number;
  needsLook: number;
  ended: number;
  /** Cancellations for a serious reason waiting for an owner. Absent from older servers. */
  requests?: number;
}

/** Ending every membership at its period's end: when it was asked, how many it ended, whether it was taken back, and until when it may be. */
export interface EndEveryState {
  at: string;
  count: number;
  undone: boolean;
  /** Memberships it ended at once at their service (a paused one paid by card, one paid through PayPal): no undo brings them back. */
  atOnce: number;
  /** The last moment Undo is taken; null for one asked before there was such a day. */
  undoUntil: string | null;
  /** Asked, and not finished. This and what follows are absent from older servers. */
  running?: boolean;
  /** Being taken back now. */
  undoing?: boolean;
  /** When it was asked to be taken back. */
  undoneAt?: string | null;
  /** Taken back: how many renew as before, */
  back?: number;
  /** and how many were left to end: cancelled by the member, ended at the payment service, or out of paid days. */
  left?: { own: number; atOnce: number; over: number } | null;
  /** Its tries are used up, and nobody is at work: how many are left to end, or to take back (`undo`). "Try again" goes on with them. */
  stopped?: { undo: boolean; left: number; at: string } | null;
}

/** Trials without a card ended early that can still be taken back: the day they end, and how many. */
export interface TrialsEarlyState {
  endsAt: string;
  count: number;
}

/** What a service's default card page lets a member do beyond the engine's own. */
export type PortalWarning = 'cancel' | 'plan_changes' | 'login_page';

/** One service's card page warnings in one mode, as the service last said them. */
export interface PortalWarnings {
  provider: string;
  mode: 'test' | 'live';
  warnings: PortalWarning[];
}

export interface MemberTable {
  settings: MembershipSettingsView;
  counts: MembershipCounts;
  endEvery: EndEveryState | null;
  trialsEarly: TrialsEarlyState | null;
  /** Active plans whose minimum term binds members longer than 24 months. */
  longTerms?: { key: string; name: string; months: number }[];
  /** Whether the app gives credits in a free trial: the switch is offered only then. */
  trialCredits: boolean;
  /** The card page warnings of the services its members pay at; empty where none warns, or members pay at none. */
  portalWarnings: PortalWarnings[];
}

export interface MemberTablesView {
  canManage: boolean;
  tables: MemberTable[];
}

/** What a save may change: every switch but the table it is for. */
export type MembershipSettingsChange = Partial<{
  enabled: boolean;
  upgradesAtOnce: boolean;
  trialsOn: boolean;
  trialsNeedCard: boolean;
  trialCredits: boolean;
  failedRule: FailedRule;
  graceDays: number | null;
  linkGraceDays: number | null;
  renewDaysBefore: number | null;
  ways: MembershipWay[];
  ukRules: 'on' | 'off' | null;
  priceConsent: 'on' | 'off' | null;
  usNotices: 'on' | 'off' | null;
}>;

export const MEMBERSHIPS_QUERY_KEY = ['payments', 'memberships'] as const;

export function membershipsQuery() {
  return {
    queryKey: MEMBERSHIPS_QUERY_KEY,
    queryFn: async (): Promise<MemberTablesView> => (await api.get<{ data: MemberTablesView }>('/api/v1/payments/memberships')).data,
    staleTime: 15_000,
  };
}

export async function saveMembershipSettings(input: { id: string; version: number; change: MembershipSettingsChange }): Promise<MembershipSettingsView> {
  return (await api.patch<{ data: MembershipSettingsView }>('/api/v1/payments/memberships/settings', input)).data;
}

export interface MembersFilter {
  status?: MembershipStatus;
  needsLook?: boolean;
}

export function membersQuery(settingsId: string, filter: MembersFilter) {
  const query = new URLSearchParams({ settingsId });
  if (filter.status !== undefined) query.set('status', filter.status);
  if (filter.needsLook === true) query.set('needsLook', '1');
  return {
    queryKey: [...MEMBERSHIPS_QUERY_KEY, 'members', settingsId, filter.status ?? null, filter.needsLook === true] as const,
    queryFn: async (): Promise<{ memberships: MemberView[]; more: boolean }> =>
      (await api.get<{ data: { memberships: MemberView[]; more: boolean } }>(`/api/v1/payments/memberships/members?${query.toString()}`)).data,
  };
}

/** Ends every membership of a table at its period's end, with Undo open until `undoUntil` (at least three days ahead); it runs as a job. */
export async function endEvery(settingsId: string, undoUntil: string): Promise<void> {
  await api.post('/api/v1/payments/memberships/end-every', { settingsId, undoUntil });
}

/** Takes ending every membership back, while its day to do so has not passed. */
export async function undoEndEvery(settingsId: string): Promise<void> {
  await api.post('/api/v1/payments/memberships/end-every', { settingsId, undo: true });
}

/** Asks once more for what stopped after its last try: the end, or the undo, goes on with the same list. */
export async function tryEndEveryAgain(settingsId: string): Promise<void> {
  await api.post('/api/v1/payments/memberships/end-every', { settingsId, again: true });
}

/** Somebody has seen to a second subscription's money: the mark goes, and Adminium asks for no refund of it any more. */
export async function markMembershipChecked(id: string): Promise<void> {
  await api.post('/api/v1/payments/memberships/checked', { id });
}

/** Every no-card trial running past `endsAt` ends on it; answers how many moved. */
export async function endTrialsEarly(settingsId: string, endsAt: string): Promise<number> {
  return (await api.post<{ data: { moved: number } }>('/api/v1/payments/memberships/trials-early', { settingsId, endsAt })).data.moved;
}

export async function undoTrialsEarly(settingsId: string): Promise<number> {
  return (await api.post<{ data: { moved: number } }>('/api/v1/payments/memberships/trials-early', { settingsId, undo: true })).data.moved;
}

/** One table's cancellations for a serious reason: the open ones, or those decided. `mayDecide`: this person is an owner. */
export function requestsQuery(settingsId: string, decided: boolean) {
  const query = new URLSearchParams({ settingsId });
  if (decided) query.set('decided', '1');
  return {
    queryKey: [...MEMBERSHIPS_QUERY_KEY, 'requests', settingsId, decided] as const,
    queryFn: async (): Promise<{ requests: CancelRequestView[]; mayDecide: boolean }> => (await api.get<{ data: { requests: CancelRequestView[]; mayDecide: boolean } }>(`/api/v1/payments/memberships/requests?${query.toString()}`)).data,
  };
}

export type RequestDecision = { id: string; decision: 'accept'; end: 'now' | 'asked'; refund: string | null } | { id: string; decision: 'refuse'; note: string };

/** What a decision did: the refund given and its `amount` (`owed`: the payment service did not make it, and why; `disputed`: the sum waits for the bank). */
export interface DecisionAnswer {
  request: CancelRequestView;
  refunded: boolean | null;
  amount?: string;
  owed?: { amount: string; reason: string | null };
  disputed?: string;
  withdrew?: boolean;
}

/** An owner's decision on one request; the member is mailed it. */
export async function decideRequest(input: RequestDecision): Promise<DecisionAnswer> {
  return (await api.post<{ data: DecisionAnswer }>('/api/v1/payments/memberships/request', input)).data;
}
