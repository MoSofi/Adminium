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
 */
import { jobsRepo, type MetaDb } from '@adminium/meta';
import { z } from 'zod';

import { openAddress, sealText } from '../consent/keys.js';
import type { DeskPersonRow } from '../desk/person.js';
import { again } from './again.js';
import type { PhoneTarget } from './erase-rows.js';
import type { AppScope } from './scope.js';
import type { RowTarget } from './reading.js';
import { sameRow, type Person } from './whose.js';

export const PRIVACY_ERASE_AGAIN_JOB = 'privacy.erase.again';
/** How long after the first run the second one starts. */
export const PRIVACY_ERASE_AGAIN_MS = 15 * 60 * 1000;

const rowSchema = z.object({ connectionId: z.string(), table: z.string(), key: z.string() }).strict();
const planSchema = z
  .object({
    /** The address it was asked for by, where that is not their own (letters, a guardian's). */
    asked: z.string(),
    /** Their name, as the page showed it: typed again to go on. */
    name: z.string().nullable(),
    /** A child picked by their row: the links to them end too. */
    child: rowSchema.nullable(),
    address: z.string(),
    /** Their own rows. */
    rows: z.array(rowSchema),
    /** Rows the address stands on for letters only: somebody else's. */
    except: z.array(rowSchema),
    phone: z.object({ e164: z.string(), country: z.string().nullable() }).strict().nullable(),
    /** When the first run started: what was written about them since is looked at again. */
    started: z.number(),
    /** Every row found, with the name and the address on it (a desk reads them) and the columns emptied. */
    found: z.array(rowSchema.extend({ columns: z.array(z.string()), before: z.record(z.string(), z.string()) }).strict()),
    /** The files that go with them: no row names one once it is emptied. */
    files: z.array(z.string()),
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

export interface OpenPlan {
  id: string;
  apps: AppScope;
  by: string;
  plan: ErasePlan;
}

/** A row as the plan keeps it: the two words a later step reads, and nothing else of it. */
export const planned = (row: DeskPersonRow, columns: readonly string[]): PlannedRow => ({
  connectionId: row.connectionId,
  table: row.table,
  key: row.key,
  columns: [...columns],
  before: Object.fromEntries(['name', 'email'].flatMap((column) => (typeof row.before[column] === 'string' ? [[column, row.before[column]]] : []))),
});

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
async function openPlans(meta: MetaDb, secret: string): Promise<OpenPlan[]> {
  const out: OpenPlan[] = [];
  for (const job of await jobsRepo(meta).keptOfKind(PRIVACY_ERASE_AGAIN_JOB)) {
    const payload = planPayloadSchema.safeParse(job.payload);
    if (!payload.success || payload.data.done) continue;
    try {
      out.push(openPlan(secret, job.id, payload.data));
    } catch {
      continue;
    }
  }
  return out;
}

/** Whether somebody who reaches `scope` may go on with an erasure of these apps. */
const reaches = (scope: AppScope, apps: AppScope): boolean => scope === null || (apps !== null && [...apps].every((app) => scope.has(app)));

export interface PlanAsked {
  /** An address: theirs, or the one they were asked for by. */
  address?: string | undefined;
  rows?: readonly RowTarget[] | undefined;
  phone?: PhoneTarget | undefined;
}

/** The erasure cut short that was about this person, within the asker's reach; null when there is none. */
export async function openPlanFor(deps: { meta: MetaDb; secret: string }, asked: PlanAsked, scope: AppScope): Promise<OpenPlan | null> {
  const address = asked.address ?? '';
  const isAbout = ({ plan }: OpenPlan): boolean =>
    (address !== '' && (plan.address === address || plan.asked === address)) ||
    (asked.rows ?? []).some((row) => plan.rows.some((one) => sameRow(one, row))) ||
    (asked.phone !== undefined && plan.phone?.e164 === asked.phone.e164);
  return (await openPlans(deps.meta, deps.secret)).find((one) => reaches(scope, one.apps) && isAbout(one)) ?? null;
}

/** The person of a plan, with what is known of them now. */
export function personOfPlan(plan: ErasePlan, now?: Person): Person {
  const rows = [...plan.rows, ...(now?.rows ?? []).filter((row) => !plan.rows.some((one) => sameRow(one, row)))];
  const except = [...plan.except, ...(now?.except ?? []).filter((row) => !plan.except.some((one) => sameRow(one, row)))].filter((row) => !rows.some((one) => sameRow(one, row)));
  return { address: plan.address, rows, except };
}
