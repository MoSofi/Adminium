// SPDX-License-Identifier: AGPL-3.0-only
/**
 * sweepRunsRepo — adminium_sweep_runs (0152): one row per nightly retention
 * sweep, with what each record class did.
 */
import { z } from 'zod';

import type { MetaDb } from '../connect.js';
import { newId } from '../ids.js';
import { packJson, readJson } from './util.js';

export const SWEEP_STATES = ['ran', 'did-not-run', 'partial'] as const;
export type SweepState = (typeof SWEEP_STATES)[number];

const sweepClassSchema = z.object({ action: z.string(), count: z.number().int(), failed: z.boolean() }).strict();
const sweepClassesSchema = z.record(z.string(), sweepClassSchema);
export type SweepClasses = z.infer<typeof sweepClassesSchema>;

export interface SweepRun {
  id: string;
  startedAt: number;
  finishedAt: number | null;
  state: SweepState;
  reason: string | null;
  classes: SweepClasses;
}

export function sweepRunsRepo(meta: MetaDb) {
  const { db } = meta;
  return {
    async record(input: { startedAt: number; finishedAt: number; state: SweepState; reason?: string | null; classes?: SweepClasses }): Promise<SweepRun> {
      const row: SweepRun = {
        id: newId('swrn'),
        startedAt: input.startedAt,
        finishedAt: input.finishedAt,
        state: input.state,
        reason: input.reason ?? null,
        classes: sweepClassesSchema.parse(input.classes ?? {}),
      };
      await db.insertInto('adminium_sweep_runs').values({ ...row, classes: packJson(row.classes) }).execute();
      return row;
    },

    /** The newest run, or null before the first. */
    async latest(): Promise<SweepRun | null> {
      const row = await db.selectFrom('adminium_sweep_runs').selectAll().orderBy('startedAt', 'desc').orderBy('id', 'desc').limit(1).executeTakeFirst();
      if (row === undefined) return null;
      return {
        id: row.id,
        startedAt: Number(row.startedAt),
        finishedAt: row.finishedAt === null ? null : Number(row.finishedAt),
        state: row.state as SweepState,
        reason: row.reason,
        classes: sweepClassesSchema.parse(readJson(row.classes)),
      };
    },
  };
}

export type SweepRunsRepo = ReturnType<typeof sweepRunsRepo>;
