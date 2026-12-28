// SPDX-License-Identifier: MIT
/**
 * WHAT AN ERASURE STILL HAS TO DO, WRITTEN DOWN BEFORE ITS FIRST CHANGE.
 *
 * An erasure empties the very rows that say who somebody is: the address they
 * sign in with, their name, their number. One that is cut short after that
 * could not find the rest of them again. So the list is kept from the start:
 * who they are, the rows found, the addresses and the names on them. It is
 * the payload of the job that runs the erasure again (`erase-again.ts`),
 * sealed, and emptied as soon as nothing is left to do.
 *
 *  - Asked for once more, by any address, row or number the first one was
 *    about, an erasure goes on with that list (`openPlanFor`).
 *  - Nobody asks: the job does, a quarter of an hour later.
 *  - A plan that is `done` waits only for the silent second run of a support
 *    desk, and is nobody's unfinished erasure.
 *  - One whose job gave up because the server of then could not read its own
 *    list is taken up again when a server that can starts (`takeUpPlans`).
 */
import { jobsRepo, type MetaDb } from '@adminium/meta';
import { z } from 'zod';

import { openAddress, sealText } from '../consent/keys.js';
import { rowKeyOf } from '../payments/payables.js';
import { textSubject } from '../sms/consent/service.js';
import { again } from './again.js';
import type { KeptItem } from './types.js';
import type { AppScope } from './scope.js';
import { sameRow, type RowTarget } from './reading.js';
import type { Person } from './whose.js';

export const PRIVACY_ERASE_AGAIN_JOB = 'privacy.erase.again';
/** How long after the first run the second one starts. */
export const PRIVACY_ERASE_AGAIN_MS = 15 * 60 * 1000;

const rowSchema = z.object({ connectionId: z.string(), table: z.string(), key: z.string(), as: z.string().optional() }).strict();
/** What stays, as the plan keeps it. Every word of a {@link KeptItem} is named here, or this does not compile: the plan is read strictly, so a word it does not know would stop the erasure. */
const keptShape = {
  kind: z.string(),
  reason: z.string(),
  count: z.number().nullable(),
  keptDays: z.number().nullable(),
  forever: z.boolean(),
  table: z.string().optional(),
  app: z.string().optional(),
  label: z.string().optional(),
  source: z.string().optional(),
  holds: z.enum(['address', 'payer']).optional(),
} satisfies Record<keyof KeptItem, z.ZodType>;
const planSchema = z
  .object({
    /** The address (or the number, `tel:+43…`) they were asked for by. */
    asked: z.string(),
    /** Their name, as the page showed it. */
    name: z.string().nullable(),
    /** One picked by their row: the links of those who follow them end too. */
    child: rowSchema.nullable(),
    /** Who they are (`whose.ts`). */
    address: z.string(),
    known: z.string(),
    phone: z.object({ e164: z.string(), country: z.string().nullable() }).strict().nullable(),
    rows: z.array(rowSchema),
    except: z.array(rowSchema),
    /** When the first run started: what was written about them since is looked at again. */
    started: z.number(),
    /** What came after this is somebody new's. */
    until: z.number(),
    /** Whoever else was at the address or the number, and what else stood on it: there all along, so nobody who came since. */
    beside: z.array(rowSchema),
    /** Every row found in the apps' tables: the source it was found as, what each column of theirs is to them, and the names, addresses and numbers on it. */
    found: z.array(
      rowSchema
        .extend({ kind: z.enum(['people', 'copy', 'outbox']), source: z.string(), app: z.string(), ref: z.string(), /** It goes whole: deleted, not emptied. */ whole: z.literal(true).optional(), columns: z.record(z.string(), z.enum(['email', 'name', 'other', 'json'])), before: z.record(z.string(), z.string()) })
        .strict(),
    ),
    /** What they hold on the add-ons' tables, and the address, number and name each row had for them. */
    held: z.array(rowSchema.extend({ holds: z.string(), number: z.string(), name: z.string() }).strict()),
    /** The rows found in the stores of the add-ons: answers, chats, found people. */
    stores: z.array(rowSchema),
    /** Rows that stay and are about them (an order the law keeps): their labels and links go. */
    linked: z.array(rowSchema),
    /** The files that go with them: no row names one once it is emptied. */
    files: z.array(z.string()),
    /** What stays, and why: read before anything was emptied. */
    kept: z.array(z.object(keptShape).strict()),
  })
  .strict();
export type ErasePlan = z.infer<typeof planSchema>;
export type PlannedRow = ErasePlan['found'][number];

export const planPayloadSchema = z
  .object({
    /** {@link ErasePlan}, sealed under the install's secret. */
    plan: z.string().min(1),
    /** The installs it was narrowed to; null for the whole workspace. */
    apps: z.array(z.string().min(1)).nullable(),
    /** The member of staff who asked; empty when the person did, through a mail. */
    by: z.string(),
    done: z.boolean(),
  })
  .strict();

/** `stuck` (`openPlanFor`): its job has given up, so it goes on only when somebody asks. */
export interface OpenPlan {
  id: string;
  apps: AppScope;
  by: string;
  plan: ErasePlan;
}

const payloadOf = (secret: string, one: Omit<OpenPlan, 'id'>, done: boolean): Record<string, unknown> => ({ plan: sealText(secret, JSON.stringify(one.plan)), apps: one.apps === null ? null : [...one.apps], by: one.by, done });

/** Reads a plan out of its job's payload; throws under a secret that did not seal it. */
export function openPlan(secret: string, id: string, payload: z.infer<typeof planPayloadSchema>): OpenPlan {
  return { id, apps: payload.apps === null ? null : new Set(payload.apps), by: payload.by, plan: planSchema.parse(JSON.parse(openAddress(secret, payload.plan))) };
}

export async function writePlan(meta: MetaDb, secret: string, one: Omit<OpenPlan, 'id'>, now: number): Promise<string> {
  const job = await again(() => jobsRepo(meta).enqueue({ kind: PRIVACY_ERASE_AGAIN_JOB, payload: payloadOf(secret, one, false), runAt: now + PRIVACY_ERASE_AGAIN_MS, maxAttempts: 3 }, now));
  return job.id;
}

export async function updatePlan(meta: MetaDb, secret: string, one: OpenPlan, done = false): Promise<void> {
  await again(() => jobsRepo(meta).setPayload(one.id, payloadOf(secret, one, done)));
}

/** Nothing is left of it to do: the job is called off, and keeps nothing. */
export async function dropPlan(meta: MetaDb, id: string, now: number): Promise<void> {
  const jobs = jobsRepo(meta);
  await again(() => jobs.cancel(id, now));
  await again(() => jobs.setPayload(id, {}));
}

/** The erasures cut short, oldest first: whatever became of their job (one refused, or given up, is still not finished). One sealed under another secret cannot be read, and is nobody's here. */
async function openPlans(meta: MetaDb, secret: string): Promise<(OpenPlan & { stuck: boolean })[]> {
  const out: (OpenPlan & { stuck: boolean })[] = [];
  for (const job of await jobsRepo(meta).keptOfKind(PRIVACY_ERASE_AGAIN_JOB)) {
    const payload = planPayloadSchema.safeParse(job.payload);
    if (!payload.success || payload.data.done) continue;
    try {
      out.push({ ...openPlan(secret, job.id, payload.data), stuck: job.status !== 'pending' && job.status !== 'running' });
    } catch {
      continue;
    }
  }
  return out;
}

/**
 * Erasures whose job gave up because their list held a word the server of then
 * did not know: started again, now that it can be read. What gave up for
 * another reason stays as it is. Returns how many.
 */
export async function takeUpPlans(meta: MetaDb, secret: string, now: number): Promise<number> {
  const jobs = jobsRepo(meta);
  let taken = 0;
  for (const job of await jobs.keptOfKind(PRIVACY_ERASE_AGAIN_JOB)) {
    if (job.status !== 'failed' || job.lastError?.includes('unrecognized_keys') !== true) continue;
    const payload = planPayloadSchema.safeParse(job.payload);
    if (!payload.success) continue;
    try {
      openPlan(secret, job.id, payload.data);
    } catch {
      continue;
    }
    if (await jobs.startAgain(job.id, now)) taken += 1;
  }
  return taken;
}

/** Whether somebody who reaches `scope` may go on with an erasure of these apps. */
const reaches = (scope: AppScope, apps: AppScope): boolean => scope === null || (apps !== null && [...apps].every((app) => scope.has(app)));

export interface PlanAsked {
  /** An address (theirs, or the one they were asked for by), or a number as the page asks for one (`tel:+43…`). */
  address?: string | undefined;
  rows?: readonly RowTarget[] | undefined;
}

/** The erasure cut short that was about this person, within the asker's reach; null when there is none. */
export async function openPlanFor(deps: { meta: MetaDb; secret: string }, asked: PlanAsked, scope: AppScope): Promise<(OpenPlan & { stuck: boolean }) | null> {
  const address = asked.address ?? '';
  const isAbout = ({ plan }: OpenPlan): boolean =>
    (address !== '' && [plan.address, plan.known, plan.asked, plan.phone === null ? '' : textSubject(plan.phone.e164)].includes(address)) || (asked.rows ?? []).some((row) => [...plan.rows, ...plan.held].some((one) => sameRow(one, row)));
  return (await openPlans(deps.meta, deps.secret)).find((one) => reaches(scope, one.apps) && isAbout(one)) ?? null;
}

/** The person of a plan. */
export const personOfPlan = (plan: ErasePlan): Person => ({ address: plan.address, rows: plan.rows, except: plan.except, ...(plan.known === '' ? {} : { known: plan.known }), ...(plan.phone === null ? {} : { phone: plan.phone }) });

/** Of rows a store found, those on the plan's list. */
export function onList<Row extends Record<string, unknown>>(list: readonly RowTarget[], connectionId: string, table: { id: string; primaryKey: readonly string[] } | null, rows: readonly Row[]): Row[] {
  if (table === null) return [];
  const keys = new Set(list.filter((one) => one.connectionId === connectionId && one.table === table.id).map((one) => one.key));
  return rows.filter((row) => keys.has(rowKeyOf(table, row)));
}
