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
 * when the membership ends, and that signing in keeps it (or, ended at its
 * payment service already, that nothing does). A membership whose
 * member row holds the address, or that they pay for, is theirs too (a parent
 * paying for a child, the child the customer). One that somebody else pays for
 * is not its member's to cancel: two of one plan are told apart by the member's
 * first name, never listed on the page. Anything else (no such person, a
 * name that does not agree, two memberships the form does not tell apart) is
 * not guessed at: the address is told someone will look at it, and the
 * payment managers are told the name and address to look up.
 *
 * A membership cancelled here is marked so (`cancelled_by` = `form`, with
 * the moment it arrived): staff see it, and three days before it ends the
 * member is mailed at the address on file that signing in keeps it
 * (`requests.ts`). An extraordinary cancel waits in the owner's list as a
 * request, the ordinary end set meanwhile.
 *
 * Every address gets at most three receipts a day, counted by its keyed hash
 * whether it is anybody's or not; one of the install's own addresses none.
 */
import { createHash, randomBytes } from 'node:crypto';

import { addInterval } from '@adminium/add-on-contracts';
import type { MembershipEntry } from '@adminium/manifest';
import { connectionTenantConfig, membershipsRepo, publicChallengesRepo, type DsnCrypto, type Membership, type MembershipCancelRequest, type MembershipCancelledBy, type MembershipSettings, type MetaDb } from '@adminium/meta';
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
import { again } from '../privacy/again.js';
import { canTakeBack, cancelAtEnd, cancelStands, CANCELLABLE_STATUSES, finishCancel, markCancelled, type ActionDeps } from './actions.js';
import { mirrorMember, type MirrorDeps } from './mirror.js';
import { tellRequest } from './request-rows.js';
import { readPlan } from './link.js';
import { membersInDatabase } from './privacy.js';
import { dayText, momentText } from './moments.js';
import type { MembershipPlan } from './plans.js';
import { markNoticeTold, noticeSum } from './give-back.js';
import { cancelEnds } from './notice-end.js';
import { entryOf } from './settle.js';
import { cappedByNotice, endingOf, noticeEndOf } from './states.js';
import { moneyText } from './uk.js';
import { payerOf } from './who.js';
import { endOfDay } from './terms.js';

export const CANCEL_FORM_JOB_KIND = 'public.membership-cancel-form';
/** The challenge purpose a receipt is counted under: never a link, never a code. */
export const CANCEL_FORM_PURPOSE = 'membership-cancel';
/** Receipts an address gets a day. */
export const CANCEL_FORM_RECEIPTS_DAY = 3;

/** The statuses a cancel still changes: a live membership not already ending. */
const CANCELLABLE = CANCELLABLE_STATUSES;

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
    /** The member's first name, sealed, where the person pays for several of one plan. */
    member: z.string().min(1).max(4096).nullable().default(null),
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
  member?: string | null;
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
  const member = input.member == null || input.member.trim() === '' ? null : crypto.encrypt(input.member.trim());
  return { ...input, name: crypto.encrypt(input.name.trim()), address: crypto.encrypt(input.address.trim()), reason, member };
}

export { endOfDay };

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
  return membership.paidThrough ?? membership.trialEndsAt ?? membership.startsAt;
}

/** A serious-reason cancel kept for the owner's decision (`requests.ts`). `reason` and `address` come sealed. */
export async function recordSeriousRequest(
  deps: MirrorDeps,
  entry: Pick<MembershipEntry, 'members' | 'requests'>,
  membership: Membership,
  input: { source: MembershipCancelledBy; reason: string; address: string | null; locale: string; receivedAt: number; wishedOn: number | null; fallbackAt: number | null },
  at: number,
): Promise<MembershipCancelRequest> {
  const request = await membershipsRepo(deps.meta).addCancelRequest({ membershipId: membership.id, connectionId: membership.connectionId, appKey: membership.appKey, membersTable: membership.membersTable, ...input }, at);
  // The app hears that one opened, and nothing of it; the hourly run tells what could not be told now.
  await tellRequest(deps, entry, membership, request).catch(() => false);
  return request;
}

/** What a membership ending by a notice gives back on its day, by its own currency; null for any other. */
export async function noticeBack(meta: MetaDb, membershipId: string, zone: string): Promise<{ amount: string; currency: string } | null> {
  const repo = membershipsRepo(meta);
  const membership = await repo.get(membershipId);
  const end = membership === null ? null : noticeEndOf(membership);
  if (membership === null || end === null) return null;
  const amount = await noticeSum(meta, await repo.periodsOf(membership.id), end, zone);
  return amount === null ? null : { amount, currency: membership.currency };
}

/** What a declared cancel came to: cancelled at `endsAt`, ending already, or not done. `final`: it cannot be taken back any more. */
export type DeclaredOutcome = { outcome: 'cancelled' | 'ending'; endsAt: number | null; final: boolean } | { outcome: 'look'; endsAt: null };

/**
 * One membership cancelled as declared, by the cancel page or a letter staff
 * recorded: at its earliest end (`earliest`, as of the moment it arrived),
 * or at the first period's end on or after the day asked; marked with how
 * and when it arrived. `noticeEnd`: the day the plan's notice, or the day asked
 * for, ends it before that (`notice-end.ts`). One ending already is left as it
 * is, but for what its cancel had left to do, and for how this one arrived.
 */
export async function cancelDeclared(
  actions: ActionDeps,
  entry: MembershipEntry,
  membership: Membership,
  input: { plan: MembershipPlan | null; earliest: number | null; wished: number | null; noticeEnd?: number | null; by: MembershipCancelledBy; receivedAt: number },
): Promise<DeclaredOutcome> {
  const repo = membershipsRepo(actions.meta);
  const now = actions.now?.() ?? Date.now();
  if (membership.cancelAtPeriodEnd || membership.status === 'cancelling' || membership.endsOn !== null) {
    // Ending because staff ended every membership: this is the member's own word, and stands when that is taken back.
    await markCancelled(actions, membership.id, input.by, input.receivedAt);
    // The first time may have stopped halfway: what is left of it is done now.
    if (cancelStands(membership)) await finishCancel(actions, entry, membership);
    else await again(() => mirrorMember(actions, entry, membership));
    return { outcome: 'ending', endsAt: endingOf(membership), final: !canTakeBack(membership) };
  }
  if (!CANCELLABLE.includes(membership.status)) return { outcome: 'look', endsAt: null };
  const { plan, earliest, wished } = input;
  const noticeEnd = input.noticeEnd ?? null;
  const later = wished === null || earliest === null || membership.way === 'trial' ? null : laterEnd(earliest, wished, plan, addInterval);
  const mark = { cancelledBy: input.by, cancelReceivedAt: input.receivedAt };
  if (later !== null && earliest !== null && later > earliest && membership.way === 'link') {
    // A pay link renews until the period that reaches the day asked is paid, then ends there (`daily.ts`).
    const moved = await repo.move(membership.id, membership.version, { endsOn: later, noticeEnd, ...mark }, now);
    if (moved === null) return { outcome: 'look', endsAt: null };
    if (noticeEnd !== null) await markNoticeTold(actions.meta, membership.id, noticeEnd, now);
    await again(() => mirrorMember(actions, entry, moved));
    return { outcome: 'cancelled', endsAt: endingOf(moved), final: false };
  }
  const takesAt = later !== null && earliest !== null && later > earliest ? later : earliest;
  const answer = await cancelAtEnd(actions, entry, membership, takesAt, noticeEnd);
  if (!answer.ok) return { outcome: 'look', endsAt: null };
  const after = (await repo.get(membership.id)) ?? membership;
  // The later end the service was told, kept to show the member and to say in the receipt; and how the cancel came.
  const moved = await repo.move(after.id, after.version, { ...(takesAt !== null && takesAt !== earliest ? { endsOn: takesAt } : {}), ...mark }, now);
  if (moved !== null) await again(() => mirrorMember(actions, entry, moved));
  return { outcome: 'cancelled', endsAt: cappedByNotice(moved ?? after, endOf(after, takesAt)), final: !canTakeBack(moved ?? after) };
}

/**
 * The memberships a cancel by this address may be about: the person's own
 * (as customer) when the name agrees, and those whose member row holds the
 * address (one a parent pays for); live, of the member table. Two of one
 * plan are told apart by the member's first name (their customer's name).
 */
export async function matchedMemberships(
  deps: Pick<CancelFormDeps, 'meta' | 'manager' | 'actions'>,
  input: {
    settings: MembershipSettings;
    entry: MembershipEntry;
    address: string;
    personKey: string | null;
    named: boolean;
    plan: string | null;
    member: string | null;
    /** The name of a membership's customer, or null when it reads none. */
    customerName: (membership: Membership) => Promise<string | null>;
    typedName: string;
  },
): Promise<Membership[]> {
  const repo = membershipsRepo(deps.meta);
  const name = { connectionId: input.settings.connectionId, appKey: input.settings.appKey, membersTable: input.settings.membersTable };
  const live = (one: Membership) => one.mode === 'live' && one.status !== 'ended' && one.status !== 'pending';
  const held = new Map<string, Membership>();
  if (input.personKey !== null && input.named) {
    // Theirs to end: what they pay for, their own or a child's. A child's own address never ends what a guardian pays for.
    for (const one of [...(await repo.forCustomer(name, input.personKey)), ...(await repo.forPayer(name, input.personKey))]) if (live(one) && payerOf(one) === input.personKey) held.set(one.id, one);
  }
  // A member row holding the address: the payer's own address on a child's membership.
  const keys = await membersInDatabase({ sources: deps.actions.sources, manager: deps.manager }, name.connectionId, name.membersTable, input.entry.member.email, input.address.trim().toLowerCase()).catch(() => []);
  for (const key of keys) {
    for (const one of await repo.forMember(name, key)) {
      if (!live(one) || held.has(one.id)) continue;
      // Whoever cancels names themself: the person the address signs in as, or the member's own customer.
      const own = await input.customerName(one);
      if ((input.personKey !== null && input.named) || (own !== null && namesAgree(input.typedName, own))) held.set(one.id, one);
    }
  }
  let asked = [...held.values()];
  if (input.plan !== null) asked = asked.filter((one) => one.planKey === input.plan);
  if (asked.length > 1 && input.member !== null) {
    const picked: Membership[] = [];
    for (const one of asked) {
      const own = await input.customerName(one);
      if (own !== null && namesAgree(input.member, own)) picked.push(one);
    }
    asked = picked;
  }
  return asked;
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
  let nameColumn: string | null = null;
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
      nameColumn = greetingColumn(identity, table, await declaredNameColumn(deps.meta, view, keyed, table));
    }
  }
  let named = person !== null;
  if (person !== null) {
    const onRow = nameColumn === null ? null : person[nameColumn];
    // A person table that keeps no name is matched by the proved address alone: the receipt goes to that mailbox.
    named = typeof onRow !== 'string' || onRow.trim() === '' || namesAgree(typedName, onRow);
  }

  let outcome: CancelFormOutcome = 'look';
  let endsAt: number | null = null;
  let final = false;
  let planName: string | null = null;
  let matched: Membership | null = null;
  let back: { amount: string; currency: string } | null = null;
  // The day asked for, as the last moment of that day on the app's clock; a day already past is the earliest (Abs. 5).
  const wished = job.endsOn === null ? null : endOfDay(job.endsOn, zone);
  if (settings !== null && entry !== null && table !== null && identity !== null) {
    const customers = table;
    const customerTable = identity.resource.table;
    const asked = await matchedMemberships(deps, {
      settings,
      entry,
      address,
      personKey: person === null ? null : rowKeyOf(customers, person),
      named,
      plan: job.plan,
      member: job.member === null ? null : deps.crypto.decrypt(job.member),
      typedName,
      customerName: async (one) => {
        if (nameColumn === null) return null;
        const row = await deps.actions.sources.readRow(one.connectionId, customerTable, one.customerKey).catch(() => null);
        const value = row?.[nameColumn];
        return typeof value === 'string' && value.trim() !== '' ? value : null;
      },
    });
    if (asked.length === 1) {
      const membership = asked[0]!;
      const plan = await readPlan(deps.actions, entry, membership, membership.planKey);
      planName = plan?.name ?? null;
      const ends = cancelEnds(membership, plan, { receivedAt: job.receivedAt, zone, wished });
      const done = await cancelDeclared(deps.actions, entry, membership, { plan, earliest: ends.paid, wished, noticeEnd: ends.noticeEnd, by: 'form', receivedAt: job.receivedAt });
      outcome = done.outcome;
      endsAt = done.endsAt;
      final = done.outcome !== 'look' && done.final;
      if (done.outcome !== 'look') {
        matched = membership;
        back = await noticeBack(deps.meta, membership.id, zone);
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
      final,
      refund: back === null ? null : moneyText(back.amount, back.currency, locale),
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
    // Waiting in the owner's list, the reason and the address sealed as they came.
    if (matched !== null && job.reason !== null) {
      await recordSeriousRequest(deps.actions, entry!, matched, { source: 'form', reason: job.reason, address: job.address, locale: job.locale, receivedAt: job.receivedAt, wishedOn: wished, fallbackAt: endsAt }, now).catch((error: unknown) =>
        deps.logger?.warn({ err: error }, 'cancel form: the serious-reason request could not be kept'),
      );
    }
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
          fallback: '{name} ({address}) cancelled their membership of {app} for a serious reason: “{reason}”. It ends on {ends} unless you accept the reason and end it sooner. Check with the member at the address on file, then decide it under Payments → Memberships: the member is mailed your decision.',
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
