// SPDX-License-Identifier: MIT
/**
 * THE PUBLIC CANCEL FORM: a member cancels with a name and an address alone,
 * signed in or not, as consumer law asks of anything signed up for online.
 *
 * ── WHAT THE PAGE ASKS (§ 312k(2) BGB) ─────────────────────────────────────
 * The type of cancellation (ordinary, or extraordinary with its reason), the
 * name and the address, the plan where a person holds two, and the end: the
 * earliest possible unless a later day is named (Abs. 5). The receipt quotes
 * all of it back with the moment it arrived (Abs. 4).
 *
 * An extraordinary cancellation (a serious reason) is never decided here:
 * the membership is cancelled at its earliest end all the same, as the
 * member's fallback; the owner is told the reason to decide on, and the
 * other payment managers only that one waits. A later day asked for ends the membership at the first period's end
 * on or after it: at the service, by the end the service
 * is told; a pay-link membership renews until then (`ends_on`).
 *
 * ── THE SAME ANSWER FOR ANY ADDRESS ────────────────────────────────────────
 * The request answers 202 before anything depends on the address, as a
 * sign-in link's does (`public-api/sign-in-link.ts`); the rest runs in a job.
 * Nothing a caller can reach says whether a membership exists.
 *
 * ── WHAT THE JOB DOES ──────────────────────────────────────────────────────
 * The address is looked up as a sign-in would (the person the app's key
 * signs in, by the address's keyed hash). One live membership of that
 * person on the member table — or the one of the plan the form named — whose
 * person's name agrees with the name typed is cancelled at its period's end
 * (or its minimum term's), exactly as the member's own cancel does, and the
 * address is told at once: when the cancellation reached the business, and
 * when the membership ends, and that signing in keeps it. Anything else (no
 * such person, a name that does not agree, two memberships and no plan) is
 * not guessed at: the address is told someone will look at it, and the
 * payment managers are told the name and address to look up.
 *
 * Every address gets at most three receipts a day, counted by its keyed hash
 * whether it is anybody's or not; one of the install's own addresses none.
 */
import { createHash, randomBytes } from 'node:crypto';

import { addInterval } from '@adminium/add-on-contracts';
import { connectionTenantConfig, membershipsRepo, publicChallengesRepo, type DsnCrypto, type Membership, type MetaDb } from '@adminium/meta';
import { z } from 'zod';

import type { ConnectionManager } from '../connections/manager.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { cancelReceivedLines, translatorForLocale } from '../email/builtins.js';
import { MEMBERSHIP_CANCEL_RECEIVED_TEMPLATE_KEY, enqueueEmail } from '../email/send.js';
import type { JobRegistry } from '../jobs/registry.js';
import type { NotificationPublisher } from '../notifications/notify.js';
import { appContact } from '../outbox/sender.js';
import { tellPaymentManagers } from '../payments/notices.js';
import { rowKeyOf } from '../payments/payables.js';
import { DAY_MS, hashAddress } from '../public-api/claim-code.js';
import type { PublicViews } from '../public-api/runtime.js';
import { declaredNameColumn, greetingColumn, linkSubject, personByAddress, scopeOfKey, type LinkIdentity } from '../public-api/sign-in-link.js';
import { cancelAtEnd, cancelTakesAt, type ActionDeps } from './actions.js';
import { mirrorMember } from './mirror.js';
import { readPlan } from './link.js';
import { dayText, momentText } from './moments.js';
import type { MembershipPlan } from './plans.js';
import { entryOf } from './settle.js';

export const CANCEL_FORM_JOB_KIND = 'public.membership-cancel-form';
/** The challenge purpose a receipt is counted under: never a link, never a code. */
export const CANCEL_FORM_PURPOSE = 'membership-cancel';
/** Receipts an address gets a day. */
export const CANCEL_FORM_RECEIPTS_DAY = 3;

/** The statuses a cancel still changes: a live membership not already ending. */
const CANCELLABLE: readonly Membership['status'][] = ['trialing', 'active', 'past_due', 'paused'];

export const cancelFormJobSchema = z
  .object({
    keyId: z.string().min(1).max(64),
    members: z.string().min(1).max(63),
    /** The name and the address, sealed: never plain in the queue. */
    name: z.string().min(1).max(4096),
    address: z.string().min(1).max(4096),
    plan: z.string().min(1).max(200).nullable(),
    locale: z.string().min(2).max(16),
    receivedAt: z.number().int(),
    /** The type of cancellation; a form queued before there was a choice was an ordinary one. */
    kind: z.enum(['ordinary', 'extraordinary']).default('ordinary'),
    /** The serious reason, sealed: never plain in the queue. */
    reason: z.string().min(1).max(4096).nullable().default(null),
    /** The day the member asked it to end (`YYYY-MM-DD`), or null for the earliest possible. */
    endsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null),
  })
  .strict();
export type CancelFormJob = z.infer<typeof cancelFormJobSchema>;
/** What the form's route hands the job, before the name, address and reason are sealed. */
export interface CancelFormInput {
  keyId: string;
  members: string;
  name: string;
  address: string;
  plan: string | null;
  locale: string;
  receivedAt: number;
  kind: 'ordinary' | 'extraordinary';
  reason: string | null;
  endsOn: string | null;
}

export interface CancelFormDeps {
  meta: MetaDb;
  manager: ConnectionManager;
  views: PublicViews;
  crypto: DsnCrypto;
  addressSecret: Buffer;
  /** The member's own cancel, as the routes do it. */
  actions: ActionDeps;
  /** An address the install reads mail at: never sent a receipt. */
  ownAddress?: ((address: string) => Promise<boolean>) | undefined;
  hub?: NotificationPublisher | undefined;
  /** An app's name as staff know it. */
  appName?: ((connectionId: string, appKey: string) => Promise<string>) | undefined;
  logger?: { warn(obj: Record<string, unknown>, msg?: string): void; info(obj: Record<string, unknown>, msg?: string): void } | undefined;
  now?: () => number;
}

export type CancelFormOutcome = 'cancelled' | 'ending' | 'look' | 'held' | 'none';

/** What the form's request queues: the name, address and reason sealed. */
export function cancelFormPayload(crypto: DsnCrypto, input: CancelFormInput): CancelFormJob {
  const reason = input.kind === 'extraordinary' && input.reason !== null && input.reason.trim() !== '' ? crypto.encrypt(input.reason.trim()) : null;
  return { ...input, name: crypto.encrypt(input.name.trim()), address: crypto.encrypt(input.address.trim()), reason };
}

/** The last moment of a day on the app's clock: the end a member asks for when they name a day. */
export function endOfDay(day: string, zone: string): number | null {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const utc = Date.UTC(y, m - 1, d + 1);
  if (Number.isNaN(utc)) return null;
  // The zone's offset at that moment, read back from its own clock: midnight there, less a millisecond.
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(utc));
    const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? '0');
    const seen = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
    return utc - (seen - utc) - 1;
  } catch {
    return utc - 1;
  }
}

/**
 * The end of a cancel asked for a later day: the first period's end on or
 * after it, counted from the earliest end in whole periods of the plan; never
 * before the earliest end. Null when the plan does not read.
 */
export function laterEnd(earliest: number, wished: number, plan: Pick<MembershipPlan, 'interval' | 'intervalCount'> | null, add: typeof addInterval): number | null {
  if (wished <= earliest) return earliest;
  if (plan === null) return null;
  let end = earliest;
  // A plan of whole days or more: a thousand periods reach past any day a person names.
  for (let step = 0; end < wished && step < 1000; step += 1) end = add(end, plan.interval, plan.intervalCount);
  return end >= wished ? end : null;
}

/** A name's words, as two spellings of one name compare: lower case, without accents, letters and digits only. */
function wordsOf(name: string): string[] {
  return name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word !== '');
}

/**
 * Whether a name typed is the person's: every word of the shorter of the two
 * is a word of the other ("Ada Lovelace" for "Ada King Lovelace", "ada
 * lovelace" for "Ada Lovelace"). A first name alone agrees with a full one.
 */
export function namesAgree(typed: string, onRow: string): boolean {
  const a = wordsOf(typed);
  const b = wordsOf(onRow);
  if (a.length === 0 || b.length === 0) return false;
  const [shorter, longer] = a.length <= b.length ? [a, b] : [b, a];
  const pool = new Set(longer);
  return shorter.every((word) => pool.has(word));
}

export { dayText, momentText } from './moments.js';

/** The identity the app's key proves a mailbox through (a link or a code), or null for none. */
function mailboxIdentity(scope: NonNullable<Awaited<ReturnType<typeof scopeOfKey>>>['scope']): LinkIdentity | null {
  const claim = scope.claim;
  if (claim === null || claim === undefined || claim.email === undefined) return null;
  const resource = scope.byRef.get(claim.ref);
  const column = resource?.claim?.column;
  if (resource === undefined || column === undefined) return null;
  return { ref: claim.ref, resource, email: claim.email, column };
}

/** When a cancelled membership ends: its minimum term's end where a service cancels it then, else what was paid (or the trial). */
function endOf(membership: Membership, takesAt: number | null): number | null {
  if (membership.way === 'provider' && takesAt !== null && (membership.paidThrough === null || takesAt > membership.paidThrough)) return takesAt;
  return membership.paidThrough ?? membership.trialEndsAt;
}

/**
 * One form's work, after its request answered. Returns what came of it
 * (for the tests; the caller learns nothing).
 */
export async function runCancelForm(deps: CancelFormDeps, job: CancelFormJob): Promise<CancelFormOutcome> {
  const now = deps.now?.() ?? Date.now();
  const keyed = await scopeOfKey(deps.meta, deps.views, job.keyId, now);
  if (keyed === null || keyed.managedBy === null) return 'none';
  const appKey = keyed.managedBy;
  const address = deps.crypto.decrypt(job.address);
  const typedName = deps.crypto.decrypt(job.name);

  if (deps.ownAddress !== undefined && (await deps.ownAddress(address))) {
    deps.logger?.info({ keyId: keyed.keyId }, 'cancel form not answered: the address is one this install reads mail at');
    return 'none';
  }
  // The cap, before anything about the address is looked up: counted the same for anybody's address and nobody's.
  const destinationHash = hashAddress(deps.addressSecret, address);
  const subject = linkSubject(destinationHash);
  const challenges = publicChallengesRepo(deps.meta);
  if ((await challenges.sentSince(subject, now - DAY_MS, CANCEL_FORM_PURPOSE)) >= CANCEL_FORM_RECEIPTS_DAY) {
    deps.logger?.info({ keyId: keyed.keyId }, 'cancel form held: this address has had as many receipts as it may today');
    return 'held';
  }
  await challenges.create(
    {
      keyId: keyed.keyId,
      ref: 'memberships',
      destinationHash,
      // Never a code anybody holds: the row only counts the receipt, and is spent when made.
      codeHash: createHash('sha256').update(randomBytes(32)).digest('hex'),
      expiresAt: now,
      sessionId: null,
      purpose: CANCEL_FORM_PURPOSE,
      subject,
    },
    now,
  );

  const repo = membershipsRepo(deps.meta);
  const settings = (await repo.settingsOfApp(keyed.connectionId, appKey)).find((one) => one.membersTable === job.members) ?? null;
  const entry = await entryOf(settings);
  const zone = (await connectionTenantConfig(deps.meta, keyed.connectionId))?.timezone ?? keyed.scope.timezone ?? 'UTC';

  // The person, as a sign-in would find them, and whether the name typed is theirs.
  let person: Row | null = null;
  let table: ResolvedTable | null = null;
  const identity = mailboxIdentity(keyed.scope);
  const view = identity === null ? null : await deps.views.viewFor(keyed.connectionId);
  if (identity !== null && view !== null) {
    try {
      table = view.table(identity.resource.table);
    } catch {
      table = null;
    }
    if (table !== null) {
      const { db, dialect } = await deps.manager.data(keyed.connectionId);
      person = await personByAddress({ db, view, table, identity, timezone: keyed.scope.timezone, dialect, address, addressSecret: deps.addressSecret });
    }
  }
  let named = person !== null;
  if (person !== null && identity !== null && table !== null && view !== null) {
    const column = greetingColumn(identity, table, await declaredNameColumn(deps.meta, view, keyed, table));
    const onRow = column === null ? null : person[column];
    // A person table that keeps no name is matched by the proved address alone: the receipt goes to that mailbox.
    named = typeof onRow !== 'string' || onRow.trim() === '' || namesAgree(typedName, onRow);
  }

  let outcome: CancelFormOutcome = 'look';
  let endsAt: number | null = null;
  let planName: string | null = null;
  // The day asked for, as the last moment of that day on the app's clock; a day already past is the earliest (Abs. 5).
  const wished = job.endsOn === null ? null : endOfDay(job.endsOn, zone);
  if (settings !== null && entry !== null && person !== null && table !== null && named) {
    const held = (await repo.forCustomer({ connectionId: keyed.connectionId, appKey, membersTable: settings.membersTable }, rowKeyOf(table, person))).filter(
      (one) => one.mode === 'live' && one.status !== 'ended' && one.status !== 'pending',
    );
    const asked = job.plan === null ? held : held.filter((one) => one.planKey === job.plan);
    if (asked.length === 1) {
      const membership = asked[0]!;
      const plan = await readPlan(deps.actions, entry, membership, membership.planKey);
      planName = plan?.name ?? null;
      if (membership.cancelAtPeriodEnd || membership.status === 'cancelling' || membership.endsOn !== null) {
        outcome = 'ending';
        endsAt = membership.endsOn ?? membership.paidThrough ?? membership.trialEndsAt;
      } else if (CANCELLABLE.includes(membership.status)) {
        const earliest = cancelTakesAt(membership, plan, addInterval);
        const later = wished === null || earliest === null || membership.way === 'trial' ? null : laterEnd(earliest, wished, plan, addInterval);
        if (later !== null && earliest !== null && later > earliest && membership.way === 'link') {
          // A pay link renews until the period that reaches the day asked is paid, then ends there (`daily.ts`).
          const moved = await repo.move(membership.id, membership.version, { endsOn: later }, now);
          if (moved !== null) {
            await mirrorMember(deps.actions, entry, moved);
            outcome = 'cancelled';
            endsAt = later;
          }
        } else {
          const takesAt = later !== null && earliest !== null && later > earliest ? later : earliest;
          const answer = await cancelAtEnd(deps.actions, entry, membership, takesAt);
          if (answer.ok) {
            outcome = 'cancelled';
            const after = (await repo.get(membership.id)) ?? membership;
            if (takesAt !== null && takesAt !== earliest) {
              // The later end the service was told, kept to show the member and to say in the receipt.
              const moved = await repo.move(after.id, after.version, { endsOn: takesAt }, now);
              if (moved !== null) await mirrorMember(deps.actions, entry, moved);
            }
            endsAt = endOf(after, takesAt);
          }
        }
      }
    }
  }
  if (outcome === 'cancelled' || outcome === 'ending') {
    if (endsAt === null) outcome = 'look';
  }
  const reason = job.kind === 'extraordinary' && job.reason !== null ? deps.crypto.decrypt(job.reason) : null;

  // The receipt, at once, in the person's language (US English when theirs is switched off).
  const contact = await appContact(deps.meta, deps.manager, appKey, keyed.connectionId).catch(() => null);
  const appName = contact?.name ?? (deps.appName === undefined ? appKey : await deps.appName(keyed.connectionId, appKey).catch(() => appKey));
  const replyTo = contact?.replyTo ?? undefined;
  const logger = deps.logger === undefined ? {} : { logger: deps.logger as never };
  const send = async (locale: string) => {
    const { t } = await translatorForLocale(deps.meta, locale);
    const lines = cancelReceivedLines(t, {
      endsOn: outcome === 'look' || endsAt === null ? null : dayText(endsAt, locale, zone),
      kind: job.kind,
      reason,
      name: typedName,
      plan: planName ?? job.plan,
      wished: job.endsOn === null || wished === null ? null : dayText(wished, locale, zone),
    });
    return enqueueEmail(
      { meta: deps.meta, ...logger },
      { to: address.trim(), templateKey: MEMBERSHIP_CANCEL_RECEIVED_TEMPLATE_KEY, locale, always: true, ...(replyTo === undefined ? {} : { replyTo }), vars: { appName, receivedAt: momentText(job.receivedAt, locale, zone), ...lines } },
    );
  };
  if ((await send(job.locale)) === null && job.locale !== 'en_US' && (await send('en_US')) === null) {
    deps.logger?.warn({ keyId: keyed.keyId, app: appKey }, 'cancel form receipt not sent: no template could be sent');
  }

  const day = new Date(now).toISOString().slice(0, 10);
  const tell = { meta: deps.meta, now: () => now, ...(deps.hub === undefined ? {} : { hub: deps.hub }) };
  // Not guessed at: the payment managers look it up.
  if (outcome === 'look') {
    await tellPaymentManagers(tell, {
      kind: 'payments.needs-look',
      about: `memberships-cancel-form:${keyed.connectionId}:${appKey}:${destinationHash.slice(0, 16)}:${day}`,
      urgent: true,
      words: () => ({
        title: { key: 'memberships.title', fallback: 'Memberships need a look' },
        body: { key: 'memberships.cancelForm', fallback: 'A cancellation through the cancel form of {app} matched no membership by itself. Look up {name} ({address}), and check with the member at the address on file before acting.' },
        values: { app: appName, name: typedName.slice(0, 120), address: address.trim().slice(0, 254) },
      }),
    }).catch((error: unknown) => deps.logger?.warn({ err: error }, 'cancel form: the payment managers could not be told'));
  } else if (reason !== null) {
    // A serious reason is often a medical one: only the owner reads it; the other payment managers learn one waits.
    const ends = endsAt === null ? '' : dayText(endsAt, 'en_US', zone);
    const about = `${keyed.connectionId}:${appKey}:${destinationHash.slice(0, 16)}:${day}`;
    await tellPaymentManagers(tell, {
      kind: 'payments.needs-look',
      about: `memberships-cancel-serious:${about}`,
      urgent: true,
      audience: 'owners',
      words: () => ({
        title: { key: 'memberships.title', fallback: 'Memberships need a look' },
        body: {
          key: 'memberships.cancelFormSerious',
          fallback: '{name} ({address}) cancelled their membership of {app} for a serious reason: “{reason}”. It ends on {ends} unless you accept the reason and end it sooner. Check with the member at the address on file, then write to them with your decision.',
        },
        values: { app: appName, name: typedName.slice(0, 120), address: address.trim().slice(0, 254), reason: reason.slice(0, 500), ends },
      }),
    }).catch((error: unknown) => deps.logger?.warn({ err: error }, 'cancel form: the owners could not be told'));
    await tellPaymentManagers(tell, {
      kind: 'payments.needs-look',
      about: `memberships-cancel-serious-waiting:${about}`,
      audience: 'others',
      words: () => ({
        title: { key: 'memberships.title', fallback: 'Memberships need a look' },
        body: { key: 'memberships.cancelFormSeriousWaiting', fallback: 'A cancellation of {app} for a serious reason is waiting for the owner’s decision.' },
        values: { app: appName },
      }),
    }).catch((error: unknown) => deps.logger?.warn({ err: error }, 'cancel form: the payment managers could not be told'));
  }
  return outcome;
}

/** Registers the job on the shared queue — internal: only the form's route enqueues it. */
export function registerCancelFormJob(registry: JobRegistry, deps: CancelFormDeps): void {
  if (registry.has(CANCEL_FORM_JOB_KIND)) return;
  registry.registerJobHandler(CANCEL_FORM_JOB_KIND, cancelFormJobSchema, async (payload) => {
    await runCancelForm(deps, payload);
  }, { internal: true });
}
