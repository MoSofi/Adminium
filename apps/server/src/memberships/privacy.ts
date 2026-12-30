// SPDX-License-Identifier: MIT
/**
 * A MEMBER WHO ASKS TO BE FORGOTTEN, OR FOR THEIR DATA (D37, Q21, SP27).
 *
 * Erase goes ahead while a membership runs: the running contract keeps what
 * it needs. A live membership is cancelled at its period's end (the member is
 * told by the app's own mail, as any cancel), keeps its member row and its
 * service refs until then, and is marked forgotten; its address is never
 * written anywhere new. Once it ends, the daily sweep empties the member
 * row's address and the service refs. A membership already ended is emptied
 * at once. Periods and payments stay: they are payment records.
 *
 * A sign-up still open is closed at the service. One that cannot be (a
 * wallet's page) ends here, and its ref alone is kept until a week after the
 * page has lapsed: approved after all, the subscription is stopped and paid
 * back by it (`settle.ts`, `stray.ts`), not charged with nobody to know.
 *
 * The export lists a person's memberships and periods without the service's
 * refs (`sub_`, `cus_`, `I-…`), any page address, or a look's text, which can
 * echo a service's message and the address in it.
 *
 * The erasure and the export reach this by the person's address; a member
 * table's rows whose address column holds it are theirs.
 *
 * ── A CHILD'S, PAID FOR BY A GUARDIAN ──────────────────────────────────────
 * The row holds the guardian's address: it is theirs, as above. The guardian
 * erased, the child's own row is left for the child's own erasure. The child
 * erased (found by their own row), the membership is cancelled at the end of
 * what was paid, since there is nobody left for it to be for; the guardian's
 * address, the service refs and every payment stay: those are the guardian's.
 * The child's download says what they hold, never what it costs or who pays.
 *
 * ── A PERSON WHO DELETES THEIR OWN DETAILS ─────────────────────────────────
 * The public delete signs them out for good, so nothing they pay for may go on
 * charging behind it: it is refused while one does (`stillPaying`), and they
 * cancel first. The erasure above, done by staff, cancels for them.
 */
import { isProviderError } from '@adminium/add-on-contracts';
import type { MembershipEntry } from '@adminium/manifest';
import { membershipsRepo, type Membership, type MembershipSettings } from '@adminium/meta';
import { sql } from 'kysely';

import type { ConnectionManager } from '../connections/manager.js';
import { cancelAtEnd, cancelStands, cancelTakesAt, CANCELLABLE_STATUSES, finishCancel, markCancelled, type ActionDeps } from './actions.js';
import { readPlan } from './link.js';
import { mirrorForget, mirrorMember } from './mirror.js';
import { entryOf, settleMembership } from './settle.js';
import { termStart } from './terms.js';
import { installOnConnection, installsOf } from '../installs/resolve.js';
import type { AppScope } from '../privacy/scope.js';
import { payerOf } from './who.js';

export interface MembershipPrivacyDeps extends ActionDeps {
  manager: Pick<ConnectionManager, 'data'>;
  /** The keys of a member table's rows whose address is this one (lower case); read from the database when not given. */
  membersOf?: (connectionId: string, table: string, emailColumn: string, address: string) => Promise<string[]>;
}

/** The member rows holding an address (lower case), read from the app's database. */
export async function membersInDatabase(deps: Pick<MembershipPrivacyDeps, 'sources' | 'manager'>, connectionId: string, table: string, emailColumn: string, address: string): Promise<string[]> {
  const found = await deps.sources.table(connectionId, table);
  if (found === null || found.table.primaryKey.length !== 1) return [];
  const { db } = await deps.manager.data(connectionId);
  const rows = (await db
    .selectFrom(found.table.id as never)
    .select(sql.ref(found.table.primaryKey[0]!).as('k'))
    .where(sql`lower(${sql.ref(emailColumn)})`, '=', address)
    .limit(200)
    .execute()) as { k: unknown }[];
  return rows.map((row) => String(row.k));
}

/** How long after its end a forgotten membership's row is still looked at: the daily sweep may miss a few days. */
const SWEEP_WINDOW_MS = 7 * 86_400_000;
/** How long after its page has lapsed the ref of a sign-up nobody finished is kept: the news of one paid late comes in days at most. */
const LATE_PAGE_MS = 7 * 86_400_000;

interface Held {
  membership: Membership;
  settings: MembershipSettings;
  entry: MembershipEntry;
}

/**
 * Beside the address: rows of the person's own, whose memberships they pay for
 * are theirs whatever address the member row holds; and rows of somebody
 * else's that only name the address for letters, whose memberships are not
 * (`privacy/whose.ts`).
 */
export interface MembersOf {
  rows: readonly PersonRow[];
  except: readonly PersonRow[];
  /** An erasure gone on with: no membership made after it. */
  until?: number | undefined;
}

/** Every membership whose member row holds this address, on every member table of the apps in scope (null: all), and those of the rows named. */
async function heldBy(deps: MembershipPrivacyDeps, address: string, apps: AppScope = null, who: MembersOf = { rows: [], except: [] }): Promise<Held[]> {
  const repo = membershipsRepo(deps.meta);
  const wanted = address.trim().toLowerCase();
  if (wanted === '' && who.rows.length === 0) return [];
  const out: Held[] = [];
  for (const connectionId of await repo.connectionsWithSettings()) {
    for (const settings of await repo.settingsOfConnection(connectionId)) {
      if (apps !== null) {
        const install = await installOnConnection(installsOf(deps.meta), settings.appKey, connectionId);
        if (install === null || !apps.has(install.row.id)) continue;
      }
      const entry = await entryOf(settings);
      if (entry === null) continue;
      const keys = wanted === '' ? [] : await (deps.membersOf ?? ((...args) => membersInDatabase(deps, ...args)))(connectionId, settings.membersTable, entry.member.email, wanted);
      const here = [...who.rows, ...who.except].some((row) => row.connectionId === connectionId) ? await customersOf(deps, connectionId, entry) : null;
      const keysIn = (rows: readonly PersonRow[]): string[] => (here === null ? [] : rows.filter((row) => row.connectionId === connectionId && row.table === here).map((row) => row.key));
      const others = new Set(keysIn(who.except));
      const found = new Map<string, Membership>();
      for (const key of keys) for (const membership of await repo.forMember(settings, key)) if (!others.has(membership.customerKey)) found.set(membership.id, membership);
      for (const key of keysIn(who.rows)) for (const membership of await repo.forCustomer(settings, key)) if (membership.payerKey === null) found.set(membership.id, membership);
      for (const membership of found.values()) if (membership.createdAt <= (who.until ?? Number.MAX_SAFE_INTEGER)) out.push({ membership, settings, entry });
    }
  }
  return out;
}

/** One of the person's own rows, by its table's id. */
export interface PersonRow {
  connectionId: string;
  table: string;
  key: string;
}

/** The memberships whose member is one of these rows and somebody else pays for. */
async function heldForOthers(deps: MembershipPrivacyDeps, rows: readonly PersonRow[], apps: AppScope = null): Promise<Held[]> {
  const repo = membershipsRepo(deps.meta);
  const out: Held[] = [];
  for (const connectionId of new Set(rows.map((row) => row.connectionId))) {
    for (const settings of await repo.settingsOfConnection(connectionId)) {
      if (apps !== null) {
        const install = await installOnConnection(installsOf(deps.meta), settings.appKey, connectionId);
        if (install === null || !apps.has(install.row.id)) continue;
      }
      const entry = await entryOf(settings);
      if (entry === null || entry.member.payer === undefined) continue;
      const people = await customersOf(deps, connectionId, entry);
      if (people === null) continue;
      for (const row of rows) {
        if (row.connectionId !== connectionId || row.table !== people) continue;
        for (const membership of await repo.forCustomer(settings, row.key)) if (membership.payerKey !== null) out.push({ membership, settings, entry });
      }
    }
  }
  return out;
}

/** The table the member rows link their person to. */
export async function customersOf(deps: Pick<MembershipPrivacyDeps, 'sources'>, connectionId: string, entry: MembershipEntry): Promise<string | null> {
  const found = await deps.sources.table(connectionId, entry.members);
  const link = found?.target.view?.model.relations.find((one) => one.through === null && one.from.tableId === found.table.id && one.from.columns.length === 1 && one.from.columns[0] === entry.member.customer);
  return link?.to.tableId ?? null;
}

/** Live memberships of one member table, as the erase preview says they stay. */
export interface LiveMembers {
  connectionId: string;
  table: string;
  count: number;
  app?: string | undefined;
  label?: string | undefined;
  /** The table their person's own row is in, where a membership only links to it: that row is not kept. */
  person?: string | undefined;
  /** Somebody else pays: the address on the membership is theirs. */
  paidByOther?: true | undefined;
}

/** What the erase preview says stays: live memberships, per member table. */
export async function liveMembershipsOf(deps: MembershipPrivacyDeps, address: string, apps: AppScope = null, rows: readonly PersonRow[] = [], who?: MembersOf): Promise<LiveMembers[]> {
  const counts = new Map<string, LiveMembers>();
  const theirs = (await heldBy(deps, address, apps, who)).map((held) => ({ ...held, other: false }));
  const others = (await heldForOthers(deps, rows, apps)).map((held) => ({ ...held, other: true }));
  for (const { membership, settings, entry, other } of [...theirs, ...others]) {
    if (membership.status === 'ended') continue;
    const key = `${membership.connectionId}\u0000${membership.membersTable}\u0000${String(other)}`;
    let one = counts.get(key);
    if (one === undefined) {
      const members = (await deps.sources.table(membership.connectionId, membership.membersTable))?.table;
      const person = await customersOf(deps, membership.connectionId, entry);
      one = {
        connectionId: membership.connectionId,
        table: membership.membersTable,
        count: 0,
        app: settings.appKey,
        ...(members === undefined ? {} : { label: members.table.label ?? members.name }),
        ...(person === null || person === members?.id ? {} : { person }),
        ...(other ? { paidByOther: true as const } : {}),
      };
    }
    one.count += 1;
    counts.set(key, one);
  }
  return [...counts.values()];
}

/** The member rows the erasure keeps whole until their membership ends: each live membership's row. */
export async function liveMemberRowsOf(deps: MembershipPrivacyDeps, address: string, apps: AppScope = null, who?: MembersOf): Promise<{ connectionId: string; table: string; key: string }[]> {
  return (await heldBy(deps, address, apps, who)).filter(({ membership }) => membership.status !== 'ended' && membership.memberKey !== null).map(({ membership }) => ({ connectionId: membership.connectionId, table: membership.membersTable, key: membership.memberKey! }));
}

/**
 * The memberships whose member is one of these rows and somebody else pays
 * for: each ends with what was paid, and stays the payer's record. `away`: the
 * payment service could not be told of so many, which run on. One cancelled
 * already is finished (`finishCancel`): the try before this one may have
 * stopped halfway.
 */
export async function endPaidByOthers(deps: MembershipPrivacyDeps, rows: readonly PersonRow[], apps: AppScope = null): Promise<{ ending: number; away: number }> {
  let ending = 0;
  let away = 0;
  for (const { membership, entry } of await heldForOthers(deps, rows, apps)) {
    if (membership.status === 'ended') {
      await finishCancel(deps, entry, membership);
      continue;
    }
    if (cancelStands(membership)) await finishCancel(deps, entry, membership);
    else if (!(await cancelAtEnd(deps, entry, membership, null)).ok) away += 1;
    // Nobody takes this end back: the member is erased.
    await markCancelled(deps, membership.id, 'member', (deps.now ?? Date.now)());
    ending += 1;
  }
  return { ending, away };
}

/**
 * Why a person may not delete their own details yet: `running` (a membership
 * they pay for goes on, their own or one for somebody else), `ends-later` (it
 * is cancelled for a later day, `until`, and is paid until then) or `starting`
 * (a sign-up they left open at the payment service may still be paid).
 */
export interface StillPaying {
  reason: 'running' | 'ends-later' | 'starting';
  until: number | null;
}

/** Whether a membership this person pays for would go on asking them for money: null when none does. A test membership and a trial without a card never do. */
export async function stillPaying(deps: MembershipPrivacyDeps, row: PersonRow): Promise<StillPaying | null> {
  const at = (deps.now ?? Date.now)();
  const repo = membershipsRepo(deps.meta);
  const found: StillPaying[] = [];
  for (const settings of await repo.settingsOfConnection(row.connectionId)) {
    const entry = await entryOf(settings);
    if (entry === null || (await customersOf(deps, row.connectionId, entry)) !== row.table) continue;
    const held = new Map([...(await repo.forCustomer(settings, row.key)), ...(await repo.forPayer(settings, row.key))].map((one) => [one.id, one]));
    for (let one of held.values()) {
      if (one.status === 'ended' || one.mode !== 'live' || payerOf(one) !== row.key) continue;
      // A sign-up they came back from: the service says whether it was paid, before this is judged.
      if (one.way === 'provider' && one.signupRef !== null && one.subscriptionRef === null) {
        await settleMembership(deps, one.id).catch(() => null);
        one = (await repo.get(one.id)) ?? one;
        if (one.subscriptionRef === null && one.status !== 'ended' && one.signupExpiresAt !== null && one.signupExpiresAt > at) {
          found.push({ reason: 'starting', until: one.signupExpiresAt });
          continue;
        }
      }
      // A trial without a card ends by itself, and a pay link charges nobody once it is cancelled.
      if (one.way === 'trial') continue;
      if (CANCELLABLE_STATUSES.includes(one.status) && !one.cancelAtPeriodEnd) {
        found.push(one.endsOn === null ? { reason: 'running', until: null } : { reason: 'ends-later', until: one.endsOn });
      } else if (one.way === 'provider' && (one.cancelAtPeriodEnd || one.status === 'cancelling')) {
        // Cancelled at the service for the end of a minimum term: it is charged every period until then.
        const end = cancelTakesAt(one, await readPlan(deps, entry, one, one.planKey));
        if (end !== null && end > at && end > (one.paidThrough ?? 0)) found.push({ reason: 'ends-later', until: end });
      }
    }
  }
  // What they can act on now is said first.
  return found.find((one) => one.reason === 'running') ?? found.find((one) => one.reason === 'starting') ?? found[0] ?? null;
}

/**
 * The erasure's half: live memberships cancelled at their end and marked;
 * ended ones emptied now. It may be run again after it failed anywhere: each
 * part looks at what stands, and does what is left of it.
 */
export async function forgetMemberships(deps: MembershipPrivacyDeps, address: string, apps: AppScope = null, rows: readonly PersonRow[] = [], who?: MembersOf): Promise<{ kept: number; emptied: number }> {
  const at = (deps.now ?? Date.now)();
  const repo = membershipsRepo(deps.meta);
  let kept = 0;
  let emptied = 0;
  kept += (await endPaidByOthers(deps, rows, apps)).ending;
  for (const held of await heldBy(deps, address, apps, who)) {
    let membership = await closeOpenPage(deps, held, at);
    if (membership.status === 'ended') {
      await finishCancel(deps, held.entry, membership);
      if (await emptyEnded(deps, { ...held, membership }, at)) emptied += 1;
      continue;
    }
    if (!cancelStands(membership)) {
      await cancelAtEnd(deps, held.entry, membership, null);
      membership = (await repo.get(membership.id)) ?? membership;
    } else {
      await finishCancel(deps, held.entry, membership);
    }
    for (let tries = 0; tries < 5 && membership.forgottenAt === null; tries++) {
      const marked = await repo.move(membership.id, membership.version, { forgottenAt: at }, at);
      if (marked !== null) break;
      membership = (await repo.get(membership.id)) ?? membership;
    }
    kept += 1;
  }
  return { kept, emptied };
}

/**
 * A sign-up the person left open, closed as they are erased: paid afterwards,
 * it would start charging somebody nobody knows any more. The service ends the
 * page, or says it was paid meanwhile, and the settle reads which. A page it
 * cannot end leaves the membership ended here. With the service away it stays
 * as it is: a page nobody finishes ends by itself.
 */
async function closeOpenPage(deps: MembershipPrivacyDeps, { membership, entry }: Held, at: number): Promise<Membership> {
  if (membership.status === 'ended' || membership.way !== 'provider' || membership.provider === null || membership.signupRef === null || membership.subscriptionRef !== null) return membership;
  const repo = membershipsRepo(deps.meta);
  const lookup = await deps.subscriptionFor(membership.provider, membership.mode);
  if (!lookup.ok) return membership;
  const closed = await lookup.provider.endSignup(membership.signupRef);
  if (isProviderError(closed) && closed.code === 'NOT_SUPPORTED') {
    for (let one: Membership | null = membership, tries = 0; one !== null && one.status !== 'ended' && one.subscriptionRef === null && tries < 5; tries++) {
      const ended = await repo.move(one.id, one.version, { status: 'ended' }, at);
      if (ended !== null && ended.memberKey !== null) await mirrorMember(deps, entry, ended);
      one = await repo.get(one.id);
    }
  } else {
    await settleMembership(deps, membership.id).catch(() => null);
  }
  return (await repo.get(membership.id)) ?? membership;
}

/** An ended membership: the member row's address emptied, and the service refs; the ref of a page never paid once nobody can pay it. */
async function emptyEnded(deps: MembershipPrivacyDeps, held: Held, at: number): Promise<boolean> {
  const { membership, entry } = held;
  const repo = membershipsRepo(deps.meta);
  const emptied = await mirrorForget(deps, entry, membership);
  const neverBound = membership.subscriptionRef === null && membership.signupRef !== null;
  const pageMayBePaid = neverBound && at < Math.max(membership.signupExpiresAt ?? 0, membership.endedAt ?? 0) + LATE_PAGE_MS;
  return (await repo.forgetEnded(membership.id, at, pageMayBePaid)) || emptied;
}

/** Once a day: a forgotten membership that has ended loses its address and refs. Answers how many. */
export async function sweepForgottenMemberships(deps: MembershipPrivacyDeps): Promise<number> {
  const at = (deps.now ?? Date.now)();
  const repo = membershipsRepo(deps.meta);
  let emptied = 0;
  for (const connectionId of await repo.connectionsWithSettings()) {
    for (const settings of await repo.settingsOfConnection(connectionId)) {
      const entry = await entryOf(settings);
      if (entry === null) continue;
      let before: string | null = null;
      for (;;) {
        const page = await repo.ofTable(settings, { statuses: ['ended'], before, limit: 200 });
        if (page.length === 0) break;
        before = page[page.length - 1]!.id;
        for (const membership of page) {
          // A forgotten one with refs left, or one that ended this week (its row's address): emptied once, then left alone.
          const refsGone = membership.customerRef === null && membership.subscriptionRef === null && membership.signupRef === null;
          if (membership.forgottenAt === null || (refsGone && (membership.endedAt ?? 0) < at - SWEEP_WINDOW_MS)) continue;
          if (await emptyEnded(deps, { membership, settings, entry }, at)) emptied += 1;
        }
        if (page.length < 200) break;
      }
    }
  }
  return emptied;
}

/** A person's memberships as their export lists them: no service refs, page addresses or look texts (SP27). */
export async function exportMemberships(deps: MembershipPrivacyDeps, address: string, apps: AppScope = null, rows: readonly PersonRow[] = [], who?: MembersOf): Promise<Record<string, unknown>[]> {
  const repo = membershipsRepo(deps.meta);
  const iso = (at: number | null) => (at === null ? null : new Date(at).toISOString());
  const out: Record<string, unknown>[] = [];
  for (const { membership } of await heldBy(deps, address, apps, who)) {
    const periods = await repo.periodsOf(membership.id);
    out.push({
      app: membership.appKey,
      table: membership.membersTable,
      plan: membership.planKey,
      status: membership.status,
      ...(membership.payerKey === null ? {} : { paidForSomebodyElse: true }),
      way: membership.way,
      service: membership.provider,
      price: membership.priceAmount,
      currency: membership.currency,
      quantity: membership.quantity,
      paidThrough: iso(membership.paidThrough),
      trialEndsAt: iso(membership.trialEndsAt),
      legalVersion: membership.legalVersion,
      legalAcceptedAt: iso(membership.legalAcceptedAt),
      joinedAt: iso(membership.createdAt),
      startedAt: iso(termStart(membership)),
      endedAt: iso(membership.endedAt),
      periods: periods.map((period) => ({ kind: period.kind, state: period.state, amount: period.amount, currency: period.currency, startsAt: iso(period.startsAt), endsAt: iso(period.endsAt) })),
    });
  }
  // Held, and paid for by somebody else: what it is, and nothing of the payer's.
  for (const { membership } of await heldForOthers(deps, rows, apps)) {
    out.push({ app: membership.appKey, table: membership.membersTable, plan: membership.planKey, status: membership.status, quantity: membership.quantity, paidThrough: iso(membership.paidThrough), joinedAt: iso(membership.createdAt), startedAt: iso(termStart(membership)), endedAt: iso(membership.endedAt), paidBySomebodyElse: true });
  }
  return out;
}

