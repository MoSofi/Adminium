// SPDX-License-Identifier: MIT
/**
 * "END EVERY MEMBERSHIP AT THE END OF ITS PERIOD": before the app is
 * removed, memberships are switched off or the provider add-on goes, every
 * live membership of a member table is cancelled at its period's end, each
 * member told by the app's own mail (the status the mirror writes). Nobody
 * loses a paid day. It runs as a job, a page at a time, because each provider
 * member is a call to the service; one the service could not take is tried
 * again on the job's next attempt.
 *
 * Whoever a run begins on is on its list before anybody is cancelled, so one
 * that stops halfway leaves nobody behind: the next run finishes those, and an
 * undo finds every one.
 *
 * ONE RUN AT A TIME for a member table, in every process: a run holds a lease,
 * which is free again some minutes after its server stopped. Another one waits
 * for its next try.
 *
 * It can be taken back until the day the admin chose, at least three days
 * ahead: each membership it cancelled, whose paid time has not run out, is
 * undone. An undo is written down as it is asked, and a run that is still
 * ending memberships stops after the one it is at; the undo then takes back the
 * whole list. Whoever cancelled by themselves in those days, or was erased,
 * stays cancelled, and the payment managers are told how many were left to end,
 * and why.
 *
 * A job has so many tries, over about an hour. After the last one nobody is at
 * work any more: the managers are told how many memberships are left, and staff
 * may ask for the same again, which goes on with the same list.
 */
import { createHash } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';

import { membershipsRepo, paymentSettingsRepo, type Membership, type MemberTableName } from '@adminium/meta';
import { z } from 'zod';

import type { JobRegistry } from '../jobs/registry.js';
import { noticeDay, tellPaymentManagers, type NoticeWords } from '../payments/notices.js';
import { again } from '../privacy/again.js';
import { canTakeBack, cancelAtEnd, CANCELLABLE_STATUSES, cancelStands, finishCancel, undoCancel, type ActionDeps } from './actions.js';
import { mirrorMember } from './mirror.js';
import { entryOf } from './settle.js';

export const MEMBERSHIPS_END_EVERY_JOB = 'memberships.end-every';
const PAGE = 200;

/** What an undo left to end, and why: cancelled by themselves (or erased), ended at once at their service, or out of paid days. */
const leftSchema = z.object({ own: z.number().int(), atOnce: z.number().int(), over: z.number().int() }).strict();

const keptSchema = z
  .object({
    at: z.number().int(),
    by: z.string().max(64).nullable(),
    ended: z.array(z.string().max(64)).max(100_000),
    /** Taken back, all of it that can be. */
    undone: z.boolean(),
    undoUntil: z.number().int().nullable().default(null),
    /** When it was last asked to be taken back. */
    undoneAt: z.number().int().nullable().default(null),
    atOnce: z.array(z.string().max(64)).max(100_000).default([]),
    /** Every membership was seen to; false while a run is at it, or tries again. */
    done: z.boolean().default(true),
    /** How many of the list an undo has running again. */
    back: z.number().int().default(0),
    left: leftSchema.nullable().default(null),
    /** How many the last whole run could not see to; null where none got to the end since. */
    missed: z.number().int().nullable().default(null),
  })
  .strict();
export type EndEveryKept = z.infer<typeof keptSchema>;

/** The least time ending every membership can still be taken back: the members are told, and may answer. */
export const END_EVERY_UNDO_MS = 3 * 86_400_000;
const keptName = (name: MemberTableName) => `membership-end-every:${name.connectionId}:${name.appKey}:${name.membersTable}`;

// ─── What was asked last ────────────────────────────────────────────────────

const askedSchema = z.object({ undo: z.boolean(), at: z.number().int(), undoUntil: z.number().int().nullable() }).strict();
const askedName = (name: MemberTableName) => `membership-end-every-asked:${name.connectionId}:${name.appKey}:${name.membersTable}`;

/** Writes down what staff ask, as they ask it: a run at work reads it before each membership. An older ask changes nothing. */
export async function askEndEvery(deps: Pick<ActionDeps, 'meta'>, name: MemberTableName, ask: { undo: boolean; at: number; undoUntil?: number | null }): Promise<void> {
  const docs = paymentSettingsRepo(deps.meta);
  const last = await docs.get(askedName(name), askedSchema);
  if (last === null || last.at < ask.at) await docs.set(askedName(name), askedSchema, { undo: ask.undo, at: ask.at, undoUntil: ask.undoUntil ?? null }, ask.at);
}

// ─── Given up ───────────────────────────────────────────────────────────────

/** The ask nobody works at any more, its tries used up, and how many memberships are left of it. A new ask has another moment. */
const stoppedSchema = z.object({ asked: z.number().int(), at: z.number().int(), n: z.number().int() }).strict();
const stoppedName = (name: MemberTableName) => `membership-end-every-stopped:${name.connectionId}:${name.appKey}:${name.membersTable}`;

// ─── One run at a time ──────────────────────────────────────────────────────

const runName = (name: MemberTableName) => `membership-end-every-run:${name.connectionId}:${name.appKey}:${name.membersTable}`;
/** How long a run is held for without a word of it: longer than one membership takes. */
export const END_EVERY_LEASE_MS = 5 * 60_000;
/** An undo waits this long for the run it stops to let go; after that its job tries again. */
const WAIT_MS = 20_000;
const LOOK_MS = 250;

/** Another run of the same table is at work: the job tries again. */
export class EndEveryBusy extends Error {
  override name = 'EndEveryBusy';
}

/** Runs as the only one of a member table. `hold`: still the only one, asked before each membership. */
async function alone<T>(deps: ActionDeps, name: MemberTableName, waits: boolean, run: (hold: () => Promise<void>) => Promise<T>): Promise<T> {
  const docs = paymentSettingsRepo(deps.meta);
  const now = () => (deps.now ?? Date.now)();
  let until = 0;
  const take = async (): Promise<boolean> => {
    const at = now();
    until = at + END_EVERY_LEASE_MS;
    return docs.takeLease(runName(name), at, until);
  };
  for (let waited = 0; !(await take()); waited += LOOK_MS) {
    if (!waits || waited >= WAIT_MS) throw new EndEveryBusy('The memberships of this app are still being ended or taken back.');
    await sleep(LOOK_MS);
  }
  const hold = async (): Promise<void> => {
    const at = now();
    if (until - at > END_EVERY_LEASE_MS / 2) return;
    const next = Math.max(at + END_EVERY_LEASE_MS, until + 1);
    if (!(await docs.renewLease(runName(name), until, next))) throw new EndEveryBusy('Another run took over.');
    until = next;
  };
  try {
    return await run(hold);
  } finally {
    await docs.endLease(runName(name), until).catch(() => undefined);
  }
}

const payloadSchema = z
  .object({ connectionId: z.string().min(1).max(64), appKey: z.string().min(1).max(128), membersTable: z.string().min(1).max(128), undo: z.boolean(), by: z.string().max(64).nullable(), undoUntil: z.number().int().nullable().default(null), at: z.number().int().nullable().default(null) })
  .strict();

/** The member table in a job's key, hashed: the column takes 120 characters, and an app's name and its table's are longer by themselves. */
const tableInKey = (name: MemberTableName): string => createHash('sha256').update(JSON.stringify([name.connectionId, name.appKey, name.membersTable])).digest('hex').slice(0, 40);

/** The job for one ask, with the moment it was asked: a try again after a later ask the other way does nothing. */
export function endEveryJob(name: MemberTableName, undo: boolean, by: string | null, at: number, undoUntil: number | null = null): { kind: string; payload: Record<string, unknown>; dedupeKey: string; maxAttempts: number } {
  return { kind: MEMBERSHIPS_END_EVERY_JOB, payload: { connectionId: name.connectionId, appKey: name.appKey, membersTable: name.membersTable, undo, by, undoUntil, at }, dedupeKey: `memberships-end-every:${tableInKey(name)}:${undo ? 'undo' : 'end'}:${String(at)}`, maxAttempts: 8 };
}

/** What ending every membership did so far; null when it never ran. */
export async function endEveryState(deps: Pick<ActionDeps, 'meta'>, name: MemberTableName): Promise<EndEveryKept | null> {
  return paymentSettingsRepo(deps.meta).get(keptName(name), keptSchema);
}

/** As staff see it. `running`: not finished, and at work; `undoing`: being taken back; `stopped`: neither, its tries are used up. */
export type EndEveryNow = EndEveryKept & { running: boolean; undoing: boolean; stopped: { undo: boolean; n: number; at: number } | null };

/** The same as staff see it: with what was asked and no run has begun on yet. */
export async function endEveryNow(deps: Pick<ActionDeps, 'meta'>, name: MemberTableName): Promise<EndEveryNow | null> {
  const now = await atWork(deps, name);
  if (now === null || !now.running) return now === null ? null : { ...now, stopped: null };
  const docs = paymentSettingsRepo(deps.meta);
  const stopped = await docs.get(stoppedName(name), stoppedSchema);
  if (stopped === null || (await docs.get(askedName(name), askedSchema))?.at !== stopped.asked) return { ...now, stopped: null };
  return { ...now, running: false, undoing: false, stopped: { undo: now.undoing, n: stopped.n, at: stopped.at } };
}

async function atWork(deps: Pick<ActionDeps, 'meta'>, name: MemberTableName): Promise<(EndEveryKept & { running: boolean; undoing: boolean }) | null> {
  const kept = await endEveryState(deps, name);
  const asked = await paymentSettingsRepo(deps.meta).get(askedName(name), askedSchema);
  if (asked !== null && !asked.undo && (kept === null || (kept.undoneAt !== null && kept.undoneAt >= kept.at && asked.at > kept.undoneAt))) {
    return { at: asked.at, by: null, ended: [], undone: false, undoUntil: asked.undoUntil, undoneAt: null, atOnce: [], done: false, back: 0, left: null, missed: null, running: true, undoing: false };
  }
  if (kept === null) return null;
  const undoing = !kept.undone && ((asked?.undo === true && asked.at >= kept.at) || (kept.undoneAt !== null && kept.undoneAt >= kept.at));
  return { ...kept, running: undoing || !kept.done, undoing };
}

/** Cancelled by the member, on the cancel page, by a letter or signed in, or erased: nobody else takes that back. */
const theirOwn = (one: Membership): boolean => one.cancelledBy !== null || one.forgottenAt !== null;

/**
 * One run of an ask. `askedAt` is when staff asked: a run of an end asked
 * before the last undo, or of an undo asked before the last end, is a try
 * again that came too late, and touches nobody. Throws `EndEveryBusy` while
 * another run is at work.
 */
export async function runEndEvery(deps: ActionDeps, name: MemberTableName, undo: boolean, by: string | null, undoUntil: number | null = null, askedAt: number | null = null): Promise<{ done: number; away: number }> {
  const settings = await membershipsRepo(deps.meta).settingsFor(name);
  const entry = await entryOf(settings);
  if (settings === null || entry === null) return { done: 0, away: 0 };
  const asked = askedAt ?? (deps.now ?? Date.now)();
  await askEndEvery(deps, name, { undo, at: asked, undoUntil });
  return alone(deps, name, undo, (hold) => (undo ? takeBack(deps, name, entry, { by, asked, hold }) : endAll(deps, name, entry, { by, asked, undoUntil, hold })));
}

type Entry = NonNullable<Awaited<ReturnType<typeof entryOf>>>;
interface Run {
  by: string | null;
  asked: number;
  hold: () => Promise<void>;
}

/** Sees to each membership by itself: one that fails keeps no other waiting, and the job tries again. */
function eachOf() {
  const failed: unknown[] = [];
  return {
    failed,
    async each(run: () => Promise<void>): Promise<void> {
      try {
        await run();
      } catch (error) {
        failed.push(error);
      }
    },
  };
}

/** A service that could not be reached, or a row that could not be saved: the job tries again, and finds the rest done. */
function orAgain(failed: readonly unknown[], away: number): void {
  if (failed.length > 0) throw failed[0];
  if (away > 0) throw new Error(`${String(away)} memberships could not be reached at their service`);
}

async function endAll(deps: ActionDeps, name: MemberTableName, entry: Entry, run: Run & { undoUntil: number | null }): Promise<{ done: number; away: number }> {
  const at = (deps.now ?? Date.now)();
  const { by, asked, undoUntil, hold } = run;
  const repo = membershipsRepo(deps.meta);
  const docs = paymentSettingsRepo(deps.meta);
  /** Taken back since this was asked. */
  const stopped = async (): Promise<boolean> => {
    const last = await docs.get(askedName(name), askedSchema);
    return last !== null && last.undo && last.at >= asked;
  };
  const found = await endEveryState(deps, name);
  if ((found !== null && found.undoneAt !== null && asked < found.undoneAt) || (await stopped())) return { done: 0, away: 0 };
  // Asked anew after an undo: a list of its own. Whom that undo could not reach yet is still ended by the first, and stays on it.
  const anew = found === null || found.undone || (found.undoneAt !== null && found.undoneAt >= found.at);
  const ended = new Set<string>();
  if (found !== null && !found.undone) {
    for (const id of found.ended) {
      const one = anew ? await repo.get(id) : null;
      if (!anew || (one !== null && cancelStands(one) && !theirOwn(one))) ended.add(id);
    }
  }
  // A paused membership paid by card, and any paid through a wallet, ends at once at its service (`cancelAtEnd`): no undo brings it back, so it is kept apart.
  const atOnce = new Set(found?.atOnce.filter((id) => ended.has(id)) ?? []);
  const from = anew ? { at: asked, undoUntil } : { at: found.at, undoUntil: found.undoUntil ?? undoUntil };
  const save = async (missed: number | null = null): Promise<void> => {
    await hold();
    await docs.set(keptName(name), keptSchema, { ...from, by, ended: [...ended], undone: false, undoneAt: found?.undoneAt ?? null, atOnce: [...atOnce], done: missed === 0, back: 0, left: null, missed }, at);
  };
  let done = 0;
  let away = 0;
  const { failed, each } = eachOf();
  /** Ended at its service already, its paid days still running: nothing takes that back. */
  const apart = async (id: string): Promise<void> => {
    const after = await repo.get(id);
    if (after !== null && !canTakeBack(after)) atOnce.add(id);
  };
  // Begun by a run that stopped halfway: what its cancels left is finished first.
  for (const id of [...ended]) {
    await hold();
    if (await stopped()) return { done, away };
    await each(async () => {
      await finishCancel(deps, entry, { id });
      const one = await repo.get(id);
      if (one !== null && !CANCELLABLE_STATUSES.includes(one.status)) await apart(id);
    });
  }
  const open = (one: Membership | null): one is Membership => one !== null && CANCELLABLE_STATUSES.includes(one.status) && !one.cancelAtPeriodEnd;
  let before: string | null = null;
  for (;;) {
    const page = await repo.ofTable(name, { statuses: CANCELLABLE_STATUSES, before, limit: PAGE });
    if (page.length === 0) break;
    before = page[page.length - 1]!.id;
    const here = page.filter(open);
    // On the list before the first of them is cancelled: a server stopped in between leaves nobody that the next run or an undo cannot find.
    const listed = new Set(here.filter((one) => !ended.has(one.id)).map((one) => one.id));
    for (const { id } of here) ended.add(id);
    if (listed.size > 0) await save();
    for (const { id } of here) {
      await hold();
      if (await stopped()) {
        // The list as it is: an undo leaves alone whoever on it runs on.
        await save();
        return { done, away };
      }
      await each(async () => {
        // Read afresh: a page takes minutes, and its member may have cancelled meanwhile.
        const one = await repo.get(id);
        const answer = open(one) ? await cancelAtEnd(deps, entry, one, null) : null;
        if (answer?.ok === true) {
          await apart(id);
          done += 1;
          return;
        }
        if (answer?.code === 'SERVICE_AWAY') away += 1;
        // Not cancelled by this: an undo leaves it alone.
        if (listed.has(id)) ended.delete(id);
      });
    }
    await save();
    if (page.length < PAGE) break;
  }
  await save(failed.length + away);
  orAgain(failed, away);
  if (ended.size > 0) await tell(deps, name, `ended:${String(from.at)}`, (locale, app) => ({
    title: TITLE_ENDED,
    body: from.undoUntil === null ? { key: 'memberships.everyEnded', fallback: '{app}: every membership ends at the end of its paid period. Memberships: {n}.' } : { key: 'memberships.everyEndedUntil', fallback: '{app}: every membership ends at the end of its paid period. Memberships: {n}. It can be taken back until {date}.' },
    values: { app, n: String(ended.size), ...(from.undoUntil === null ? {} : { date: noticeDay(from.undoUntil, locale) }) },
  }));
  return { done, away };
}

async function takeBack(deps: ActionDeps, name: MemberTableName, entry: Entry, run: Run): Promise<{ done: number; away: number }> {
  const at = (deps.now ?? Date.now)();
  const { by, asked, hold } = run;
  const repo = membershipsRepo(deps.meta);
  const docs = paymentSettingsRepo(deps.meta);
  const found = await endEveryState(deps, name);
  if (found !== null && asked < found.at) return { done: 0, away: 0 };
  // Done before. One an older version called done while some were still to come is asked with the same moment.
  if (found?.undone === true && (found.left !== null || asked !== found.undoneAt)) return { done: 0, away: 0 };
  // Asked before a run began: nobody was ended, and that run will find it was taken back.
  const kept: EndEveryKept = found ?? { at: asked, by, ended: [], undone: false, undoUntil: null, undoneAt: null, atOnce: [], done: true, back: 0, left: null, missed: null };
  const save = async (more: Partial<EndEveryKept>): Promise<void> => {
    await hold();
    await docs.set(keptName(name), keptSchema, { ...kept, undone: false, undoneAt: asked, missed: null, ...more }, at);
  };
  await save({});
  const left = { own: 0, atOnce: 0, over: 0 };
  let done = 0;
  let back = 0;
  let away = 0;
  const { failed, each } = eachOf();
  /** One of the list; false where somebody else changed it at that moment. */
  const one = async (id: string): Promise<boolean> => {
    const now = await repo.get(id);
    if (now === null) return true;
    const stands = now.status === 'ended' || cancelStands(now) || now.endsOn !== null;
    if (stands && theirOwn(now)) left.own += 1;
    else if (now.status === 'ended' || (now.paidThrough !== null && now.paidThrough <= at)) left[kept.atOnce.includes(id) ? 'atOnce' : 'over'] += 1;
    // Taken back already: a run that stopped halfway may have left the app's own row behind.
    else if (!cancelStands(now)) {
      await again(() => mirrorMember(deps, entry, now));
      back += 1;
    } else {
      const answer = await undoCancel(deps, entry, now);
      if (answer.ok) [done, back] = [done + 1, back + 1];
      else if (answer.code === 'SERVICE_AWAY') away += 1;
      else if (answer.code === 'NOT_SUPPORTED') left.atOnce += 1;
      else return (await repo.get(id))?.version === now.version ? ((left.over += 1), true) : false;
    }
    return true;
  };
  for (const id of kept.ended) {
    await hold();
    await each(async () => {
      for (let tries = 0; tries < 4; tries += 1) if (await one(id)) return;
      throw new Error('A membership changed each time it was taken back.');
    });
  }
  const all = failed.length === 0 && away === 0;
  await save({ undone: all, back, left: all ? left : null, missed: failed.length + away, ...(all ? { done: true } : {}) });
  orAgain(failed, away);
  if (kept.ended.length > 0) await tell(deps, name, `undone:${String(asked)}`, (_locale, app) => ({
    title: TITLE_UNDONE,
    body:
      left.own + left.atOnce + left.over === 0
        ? { key: 'memberships.everyUndone', fallback: '{app}: ending every membership was taken back. Memberships that renew as before: {n}.' }
        : { key: 'memberships.everyUndoneExcept', fallback: '{app}: ending every membership was taken back. Memberships that renew as before: {n}. Left to end: cancelled by the member: {own}; ended at the payment service: {atOnce}; paid days run out: {over}.' },
    values: { app, n: String(back), own: String(left.own), atOnce: String(left.atOnce), over: String(left.over) },
  }));
  return { done, away };
}

const TITLE_ENDED = { key: 'memberships.everyEndedTitle', fallback: 'Every membership ends' };
const TITLE_STOPPED = { key: 'memberships.everyStoppedTitle', fallback: 'Some memberships are left' };
const TITLE_UNDONE = { key: 'memberships.everyUndoneTitle', fallback: 'Memberships renew again' };

/** Tells every payment manager and the Super Admin once, when a run has done what was asked. */
async function tell(deps: ActionDeps, name: MemberTableName, what: string, words: (locale: string, app: string) => NoticeWords): Promise<void> {
  const app = (await deps.appName?.(name.connectionId, name.appKey).catch(() => name.appKey)) ?? name.appKey;
  await tellPaymentManagers({ meta: deps.meta, ...(deps.now === undefined ? {} : { now: deps.now }) }, { kind: 'payments.needs-look', about: `memberships-every:${name.connectionId}:${name.membersTable}:${what}`, words: (locale) => words(locale, app) }).catch(() => 0);
}

/** How many memberships an ask that is not finished still has before it: as the last whole run counted them, or counted here. */
async function leftOf(deps: ActionDeps, name: MemberTableName, now: EndEveryKept & { undoing: boolean }): Promise<number> {
  if (now.missed !== null) return now.missed;
  const repo = membershipsRepo(deps.meta);
  const at = (deps.now ?? Date.now)();
  let n = 0;
  if (now.undoing) {
    for (const id of now.ended) {
      const one = await repo.get(id);
      if (one !== null && one.status !== 'ended' && cancelStands(one) && !theirOwn(one) && canTakeBack(one) && (one.paidThrough === null || one.paidThrough > at)) n += 1;
    }
    return n;
  }
  for (let before: string | null = null; ; ) {
    const page: Membership[] = await repo.ofTable(name, { statuses: CANCELLABLE_STATUSES, before, limit: PAGE });
    n += page.filter((one) => !one.cancelAtPeriodEnd).length;
    if (page.length < PAGE) return n;
    before = page[page.length - 1]!.id;
  }
}

/**
 * The last try of an ask failed: nobody is at work any more. Written down for
 * the card, and the managers are told how many are left. Not where staff asked
 * for something else since: that has tries of its own.
 */
async function gaveUp(deps: ActionDeps, name: MemberTableName, undo: boolean, askedAt: number | null): Promise<void> {
  const docs = paymentSettingsRepo(deps.meta);
  const last = await docs.get(askedName(name), askedSchema);
  if (last === null || last.undo !== undo || (askedAt !== null && last.at !== askedAt)) return;
  const now = await atWork(deps, name);
  if (now === null || !now.running) return;
  const n = await leftOf(deps, name, now);
  const at = (deps.now ?? Date.now)();
  await docs.set(stoppedName(name), stoppedSchema, { asked: last.at, at, n }, at);
  await tell(deps, name, `stopped:${String(last.at)}`, (_locale, app) => ({
    title: TITLE_STOPPED,
    body: undo
      ? { key: 'memberships.everyUndoStopped', fallback: '{app}: taking back the end of every membership has stopped after several tries. Memberships not taken back yet: {n}. "Try again" in Studio, under Payments, goes on with them.' }
      : { key: 'memberships.everyStopped', fallback: '{app}: ending every membership has stopped after several tries. Memberships still to end: {n}. "Try again" in Studio, under Payments, goes on with them.' },
    values: { app, n: String(n) },
  }));
}

export function registerEndEveryJob(registry: JobRegistry, deps: ActionDeps): void {
  registry.registerJobHandler(
    MEMBERSHIPS_END_EVERY_JOB,
    payloadSchema,
    async (payload, ctx) => {
      try {
        return await runEndEvery(deps, payload, payload.undo, payload.by, payload.undoUntil, payload.at);
      } catch (error) {
        if (ctx.attempt >= ctx.maxAttempts) await again(() => gaveUp(deps, payload, payload.undo, payload.at)).catch(() => undefined);
        throw error;
      }
    },
    { internal: true },
  );
}
