// SPDX-License-Identifier: MIT
/**
 * AN APP'S MEMBERSHIPS, INSTALLED.
 *
 * Each entry of the app's `memberships` word becomes a settings row in meta,
 * keyed by the app and its member table, holding the word with its tables
 * made real. It arrives switched off with no failed-renewal rule: a person who
 * manages payments chooses the rule and switches it on, and nothing an app
 * ships may fill either. The door on the member and period tables is the
 * install's rule (`table.membership`, `manifest-rules.ts`).
 *
 * As the app's payables do (`apps/saved-parts.ts`): an entry this version
 * cannot set up — a table the app did not make, or a period payable that was
 * refused — goes off where it was on, for someone who manages payments to
 * look at; an update that changes how the memberships are mapped, more than
 * what the app is told of them, switches them off too. A member table the new version no longer names is let go,
 * unless memberships live there: then it stays, switched off.
 *
 * Memberships themselves are never deleted: an uninstall is refused while
 * one lives ({@link liveMembershipsRefusal}), and the ended ones keep their
 * rows.
 *
 * Meta store only.
 */
import { createHash } from 'node:crypto';

import type { Manifest, MembershipEntry } from '@adminium/manifest';
import { appTablesRepo, membershipsRepo, type MetaDb, type MembershipWay } from '@adminium/meta';

import { canonicalJson } from '../apps/sample-ledger.js';
import { ConflictError } from '../errors.js';
import { tellPaymentManagers } from '../payments/notices.js';

/** The ways a new member table offers until a person says otherwise: a payment service only. */
export const MEMBERSHIP_WAYS_AT_INSTALL: readonly MembershipWay[] = ['provider'];

export interface InstallMembershipsInput {
  meta: MetaDb;
  manifest: Manifest;
  connectionId: string;
  /** One of the app's tables → its id here, or null. */
  realId: (ref: string) => string | null;
  /** What the install wrote of the app's payables (`payable:<ref>`) and skipped, with why. */
  payables: { written: readonly string[]; skipped: readonly { entry: string; reason: string }[] };
  at?: number | undefined;
}

export interface MembershipsInstallResult {
  /** `memberships:<ref>` of each member table set up. */
  written: string[];
  /** Member tables let go. */
  removed: string[];
  skipped: { entry: string; reason: string }[];
}

const hashOf = (value: unknown): string => createHash('sha256').update(canonicalJson(value)).digest('hex');
/**
 * What of an entry switches the memberships off when an update changes it: all but what the app is only told, for its
 * mails and pages (the days a membership ends, pauses and changes price, and the serious-reason requests).
 */
const whatIsSold = (entry: unknown): unknown => {
  const { requests: _requests, member = {}, ...rest } = (entry ?? {}) as Partial<MembershipEntry>;
  const { endsAt: _endsAt, pausesAt: _pausesAt, priceMovesAt: _priceMovesAt, ...own } = member as Partial<MembershipEntry['member']>;
  return { ...rest, member: own };
};

/** The word as it is kept: every table it names made real. */
function storedEntry(entry: MembershipEntry, realId: (ref: string) => string | null): { entry: MembershipEntry } | { reason: string } {
  const real = (ref: string): string | null => realId(ref);
  const members = real(entry.members);
  const plans = real(entry.plans.table);
  const periods = real(entry.periods.table);
  const pauses = entry.pauses === undefined ? null : real(entry.pauses.table);
  const requests = entry.requests === undefined ? null : real(entry.requests.table);
  const asks = entry.startRequires === undefined ? null : real(entry.startRequires.table);
  for (const [ref, id] of [
    [entry.members, members],
    [entry.plans.table, plans],
    [entry.periods.table, periods],
    ...(entry.pauses === undefined ? [] : ([[entry.pauses.table, pauses]] as const)),
    ...(entry.requests === undefined ? [] : ([[entry.requests.table, requests]] as const)),
    ...(entry.startRequires === undefined ? [] : ([[entry.startRequires.table, asks]] as const)),
  ] as const) {
    if (id === null) return { reason: `"${ref}" is not a table the install made` };
  }
  let currency = entry.plans.currency;
  if ('setting' in currency) {
    const settings = real(currency.setting.table);
    if (settings === null) return { reason: `"${currency.setting.table}" is not a table the install made` };
    currency = { setting: { table: settings, column: currency.setting.column } };
  }
  return {
    entry: {
      ...structuredClone(entry),
      members: members!,
      plans: { ...structuredClone(entry.plans), table: plans!, currency },
      periods: { ...structuredClone(entry.periods), table: periods! },
      ...(entry.pauses === undefined ? {} : { pauses: { ...structuredClone(entry.pauses), table: pauses! } }),
      ...(entry.requests === undefined ? {} : { requests: { ...structuredClone(entry.requests), table: requests! } }),
      ...(entry.startRequires === undefined ? {} : { startRequires: { ...structuredClone(entry.startRequires), table: asks! } }),
    },
  };
}

/** Makes (install) or brings up to date (update) the app's member tables. Idempotent. */
export async function installMemberships(input: InstallMembershipsInput): Promise<MembershipsInstallResult> {
  const result: MembershipsInstallResult = { written: [], removed: [], skipped: [] };
  const { meta, manifest, connectionId } = input;
  const repo = membershipsRepo(meta);
  const entries = manifest.kind === 'app' ? (manifest.memberships ?? []) : [];
  const owned = await repo.settingsOfApp(connectionId, manifest.key);
  if (entries.length === 0 && owned.length === 0) return result;
  const made = new Map((await appTablesRepo(meta).forInstall(connectionId, manifest.key)).map((record) => [record.ref, record]));
  const keep = new Set<string>();
  let switchedOff = false;
  const off = async (membersTable: string | null): Promise<void> => {
    const earlier = membersTable === null ? undefined : owned.find((one) => one.membersTable === membersTable);
    if (earlier === undefined) return;
    keep.add(earlier.id);
    if (!earlier.enabled) return;
    if ((await repo.changeSettings(earlier.id, earlier.version, { enabled: false }, null, input.at)) !== null) switchedOff = true;
  };

  for (const entry of entries) {
    const name = `memberships:${entry.members}`;
    const membersTable = input.realId(entry.members);
    // Every table is the app's own: one shared with another app, or taken over, is not the app's to sell memberships in.
    const notOwn = [entry.members, entry.plans.table, entry.periods.table, ...(entry.pauses === undefined ? [] : [entry.pauses.table]), ...(entry.requests === undefined ? [] : [entry.requests.table])]
      .map((ref) => {
        const record = made.get(ref);
        if (record === undefined) return `"${ref}" is not a table this app made`;
        return record.state === 'created' ? null : `"${ref}" is ${record.state === 'shared' ? 'shared with another app' : 'not one the app made'}: no memberships are sold from it`;
      })
      .find((reason) => reason !== null);
    if (notOwn !== undefined) {
      result.skipped.push({ entry: name, reason: notOwn });
      await off(membersTable);
      continue;
    }
    // A period is paid through the app's payable on its periods table: without it, no membership can be paid.
    const payable = `payable:${entry.periods.table}`;
    if (!input.payables.written.includes(payable)) {
      const why = input.payables.skipped.find((one) => one.entry === payable)?.reason ?? 'it was not set up';
      result.skipped.push({ entry: name, reason: `its periods cannot be paid: the payable "${entry.periods.table}" was refused (${why})` });
      await off(membersTable);
      continue;
    }
    // …and a pause with a fee through the app's payable on the pauses.
    if (entry.pauses?.fee !== undefined && !input.payables.written.includes(`payable:${entry.pauses.table}`)) {
      const why = input.payables.skipped.find((one) => one.entry === `payable:${entry.pauses!.table}`)?.reason ?? 'it was not set up';
      result.skipped.push({ entry: name, reason: `the fee of a pause cannot be paid: the payable "${entry.pauses.table}" was refused (${why})` });
      await off(membersTable);
      continue;
    }
    const stored = storedEntry(entry, input.realId);
    if ('reason' in stored) {
      result.skipped.push({ entry: name, reason: stored.reason });
      await off(membersTable);
      continue;
    }
    const table = { connectionId, appKey: manifest.key, membersTable: stored.entry.members };
    const earlier = owned.find((one) => one.membersTable === table.membersTable);
    const settings = await repo.installSettings(table, stored.entry, MEMBERSHIP_WAYS_AT_INSTALL, input.at);
    keep.add(settings.id);
    // An update that maps the memberships another way: off, for someone who manages payments to look at.
    if (earlier !== undefined && earlier.enabled && hashOf(whatIsSold(earlier.mapping)) !== hashOf(whatIsSold(stored.entry))) {
      if ((await repo.changeSettings(settings.id, settings.version, { enabled: false }, null, input.at)) !== null) switchedOff = true;
    }
    result.written.push(name);
  }

  // A member table this version no longer names: let go, unless memberships live in it.
  for (const settings of owned) {
    if (keep.has(settings.id)) continue;
    const live = await repo.countLive({ connectionId, appKey: manifest.key, membersTable: settings.membersTable });
    if (live > 0) {
      result.skipped.push({ entry: `memberships:${settings.membersTable}`, reason: `${String(live)} memberships live in it: it stays, switched off, until they end` });
      await off(settings.membersTable);
      continue;
    }
    await repo.dropSettings(settings);
    result.removed.push(`memberships:${settings.membersTable}`);
  }

  if (switchedOff) {
    const app = manifest.name;
    await tellPaymentManagers(
      { meta, ...(input.at === undefined ? {} : { now: () => input.at! }) },
      {
        kind: 'payments.needs-look',
        about: `app-memberships-changed:${connectionId}:${manifest.key}:${manifest.version}`,
        actionUrl: '/studio/payments',
        words: () => ({
          title: { key: 'appMembershipsChanged.title', fallback: 'Memberships of {app} were switched off' },
          body: { key: 'appMembershipsChanged.body', fallback: 'Its update changed how its memberships are kept. Look at them in Payments and switch them on again.' },
          values: { app },
        }),
      },
    ).catch(() => 0);
  }
  return result;
}

/** The uninstall's half: the app's member tables let go. Its memberships keep their rows. */
export async function removeMemberships(meta: MetaDb, connectionId: string | null, appKey: string): Promise<string[]> {
  if (connectionId === null) return [];
  const repo = membershipsRepo(meta);
  const removed: string[] = [];
  for (const settings of await repo.settingsOfApp(connectionId, appKey)) {
    await repo.dropSettings(settings);
    removed.push(`memberships:${settings.membersTable}`);
  }
  return removed;
}

/** An uninstall refused while any of the app's memberships lives (asked before anything is removed). */
export async function liveMembershipsRefusal(meta: MetaDb, connectionId: string | null, appKey: string): Promise<ConflictError | null> {
  if (connectionId === null) return null;
  const live = await membershipsRepo(meta).countLive({ connectionId, appKey });
  if (live === 0) return null;
  return new ConflictError(`${String(live)} memberships of this app are live. End them first: an app is not removed from under its members.`, 'MEMBERSHIPS_LIVE', { live });
}

/** A payment add-on's removal refused while memberships are paid through it: their subscriptions would run on unseen. */
export async function liveProviderRefusal(meta: MetaDb, addOnKey: string): Promise<ConflictError | null> {
  const live = await membershipsRepo(meta).countLiveByProvider(addOnKey);
  if (live === 0) return null;
  return new ConflictError(`${String(live)} memberships are paid through this service. End every membership at the end of its period first, in Payments › Memberships.`, 'MEMBERSHIPS_LIVE', { live });
}
