// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WATCHING MEMBERSHIPS for what a person must hear about, and checking that
 * the app's member rows still say what the engine knows. Told to every
 * payment manager once (`payments/notices.ts`), live memberships only, and
 * in counts and app names only: never a member's name or address.
 *
 * A period's charge is a payment attempt, so the payments watch already
 * tells one paid and not recorded after 30 minutes, and the payments
 * integrity check finds a recorded period's payment row gone.
 *
 * ─── THE WATCH (every five minutes; each told once a day) ──────────────────
 *
 *   - memberships of an app that need a look, and those on a price set at
 *     the service rather than here;
 *   - memberships of an app past due;
 *   - kept events about memberships that could not be settled;
 *   - a subscription whose membership ended here still sending events (the
 *     service may still be charging for it);
 *   - a service whose webhook was silent for a day while renewals were due
 *     (a renewal settled moves on, so one still in that window is unheard).
 *
 * ─── THE INTEGRITY CHECK (daily) ───────────────────────────────────────────
 *
 * Every live membership's member row, mirrored again: only the door writes
 * those columns, so one that differs was changed behind Adminium's back (a
 * database restored to an older point, a hand-made SQL change). It is put
 * right and the count told by app.
 */
import { membershipsRepo, paymentSettingsRepo, type MetaDb } from '@adminium/meta';

import type { NotificationPublisher } from '../notifications/notify.js';
import { providerName, tellPaymentManagers, type NoticeWords } from '../payments/notices.js';
import { SILENT_AFTER_MS } from '../payments/watch.js';
import { webhookDocName, webhookHealthSchema } from '../payments/webhook.js';
import { mirrorMember, type MirrorDeps } from './mirror.js';
import { entryOf } from './settle.js';

export const MEMBERSHIPS_WATCH_NAME = 'memberships-watch';
export const MEMBERSHIPS_INTEGRITY_NAME = 'memberships-integrity';
/** Daily, at a quiet minute after the payments check. */
export const MEMBERSHIPS_INTEGRITY_CRON = '37 4 * * *';
/** At most this many memberships are checked a run. */
export const INTEGRITY_CAP = 5_000;

const DAY_MS = 86_400_000;

export interface MembershipWatchDeps {
  meta: MetaDb;
  hub?: NotificationPublisher;
  now?: () => number;
  /** An app's name, as staff know it; its key when none is found. */
  appName?: (connectionId: string, appKey: string) => Promise<string>;
}

export interface MembershipWatchResult {
  looks: number;
  prices: number;
  pastDue: number;
  stuck: number;
  ended: number;
  silent: number;
}

const look = (body: NoticeWords['body'], values: Record<string, string>): (() => NoticeWords) => () => ({ title: { key: 'memberships.title', fallback: 'Memberships need a look' }, body, values });

/** One watch run. Never throws for one thing it could not tell; the next run tries again. */
export async function runMembershipWatch(deps: MembershipWatchDeps): Promise<MembershipWatchResult> {
  const at = (deps.now ?? Date.now)();
  const day = new Date(at).toISOString().slice(0, 10);
  const notices = { meta: deps.meta, now: () => at, ...(deps.hub === undefined ? {} : { hub: deps.hub }) };
  const repo = membershipsRepo(deps.meta);
  const nameOf = async (connectionId: string, appKey: string) => (deps.appName === undefined ? appKey : await deps.appName(connectionId, appKey).catch(() => appKey));
  const result: MembershipWatchResult = { looks: 0, prices: 0, pastDue: 0, stuck: 0, ended: 0, silent: 0 };

  // Those that need a look, and those on a price set at the service.
  for (const group of await repo.countLiveByApp('live', { needsLookReason: null })) {
    const app = await nameOf(group.connectionId, group.appKey);
    result.looks += await tellPaymentManagers(notices, { kind: 'payments.needs-look', about: `memberships-look:${group.connectionId}:${group.appKey}:${day}`, urgent: true, words: look({ key: 'memberships.looks', fallback: 'Memberships of {app} that need a look: {n}.' }, { n: String(group.n), app }) });
  }
  for (const group of await repo.countLiveByApp('live', { needsLookReason: 'price' })) {
    const app = await nameOf(group.connectionId, group.appKey);
    const provider = group.provider === null ? '' : providerName(group.provider);
    result.prices += await tellPaymentManagers(notices, { kind: 'payments.needs-look', about: `memberships-price:${group.connectionId}:${group.appKey}:${day}`, words: look({ key: 'memberships.prices', fallback: 'Memberships of {app} on a price set at {provider}, not one of its plans: {n}.' }, { n: String(group.n), app, provider }) });
  }

  // Past due.
  for (const group of await repo.countLiveByApp('live', { status: 'past_due' })) {
    const app = await nameOf(group.connectionId, group.appKey);
    result.pastDue += await tellPaymentManagers(notices, { kind: 'payments.needs-look', about: `memberships-past-due:${group.connectionId}:${group.appKey}:${day}`, words: look({ key: 'memberships.pastDue', fallback: 'Memberships of {app} past due: {n}.' }, { n: String(group.n), app }) });
  }

  // Events that could not be settled, after every try.
  const stuck = await repo.countStuckEvents();
  if (stuck > 0) {
    result.stuck += await tellPaymentManagers(notices, { kind: 'payments.needs-look', about: `memberships-stuck:${day}`, urgent: true, words: look({ key: 'memberships.stuck', fallback: 'Events about memberships that could not be settled: {n}.' }, { n: String(stuck) }) });
  }

  // A subscription ended here and still talking at the service.
  const ended = new Set((await repo.eventsOfEndedSince(at - DAY_MS)).filter((one) => one.mode === 'live').map((one) => one.provider));
  for (const provider of ended) {
    result.ended += await tellPaymentManagers(notices, { kind: 'payments.needs-look', about: `memberships-ended:${provider}:${day}`, urgent: true, words: look({ key: 'memberships.endedTalking', fallback: 'A membership ended here, and its subscription at {provider} still sends news. Check that {provider} stopped charging it.' }, { provider: providerName(provider) }) });
  }

  // A silent webhook while renewals were due.
  const docs = paymentSettingsRepo(deps.meta);
  for (const { provider, mode } of await repo.servicesInUse()) {
    if (mode !== 'live') continue;
    const hook = await docs.get(webhookDocName(provider, 'live'), webhookHealthSchema);
    const quietSince = hook?.lastAt ?? null;
    if (quietSince !== null && quietSince >= at - SILENT_AFTER_MS) continue;
    if ((await repo.countRenewedBetween(provider, 'live', at - SILENT_AFTER_MS, at - 3_600_000)) === 0) continue;
    result.silent += await tellPaymentManagers(notices, {
      kind: 'payments.webhook',
      about: `memberships-webhook:${provider}:${day}`,
      words: () => ({ title: { key: 'webhook.title', fallback: 'The {provider} webhook is silent' }, body: { key: 'memberships.silent', fallback: 'Memberships renewed at {provider} and no news came. Renewals are found by asking, more slowly.' }, values: { provider: providerName(provider) } }),
    });
  }
  return result;
}

// ─── Integrity ──────────────────────────────────────────────────────────────

export interface MembershipIntegrityResult {
  checked: number;
  put: number;
  skipped: number;
}

/** Every live membership's member row mirrored again; the rows that differed are counted by app and told. */
export async function runMembershipIntegrity(deps: MirrorDeps & Omit<MembershipWatchDeps, 'meta'>): Promise<MembershipIntegrityResult> {
  const at = (deps.now ?? Date.now)();
  const day = new Date(at).toISOString().slice(0, 10);
  const repo = membershipsRepo(deps.meta);
  const result: MembershipIntegrityResult = { checked: 0, put: 0, skipped: 0 };
  const putByApp = new Map<string, { connectionId: string; appKey: string; n: number }>();
  let after: string | null = null;
  while (result.checked + result.skipped < INTEGRITY_CAP) {
    const page = await repo.livePage(after, 200);
    if (page.length === 0) break;
    for (const membership of page) {
      after = membership.id;
      if (membership.memberKey === null) continue;
      try {
        const entry = await entryOf(await repo.settingsFor(membership));
        if (entry === null) {
          result.skipped += 1;
          continue;
        }
        const outcome = await mirrorMember(deps, entry, membership);
        result.checked += 1;
        if (outcome !== 'written') continue;
        result.put += 1;
        const key = `${membership.connectionId}:${membership.appKey}`;
        const known = putByApp.get(key) ?? { connectionId: membership.connectionId, appKey: membership.appKey, n: 0 };
        putByApp.set(key, { ...known, n: known.n + 1 });
      } catch {
        // A table it cannot read or write now: skipped, never forced.
        result.skipped += 1;
      }
    }
  }
  const notices = { meta: deps.meta, now: () => at, ...(deps.hub === undefined ? {} : { hub: deps.hub }) };
  for (const group of putByApp.values()) {
    const app = deps.appName === undefined ? group.appKey : await deps.appName(group.connectionId, group.appKey).catch(() => group.appKey);
    await tellPaymentManagers(notices, { kind: 'payments.needs-look', about: `memberships-integrity:${group.connectionId}:${group.appKey}:${day}`, words: look({ key: 'memberships.putRight', fallback: 'Member rows of {app} that no longer said what their memberships do, now put right: {n}.' }, { n: String(group.n), app }) });
  }
  return result;
}
