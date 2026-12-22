// SPDX-License-Identifier: MIT
/**
 * The two fixed jobs and timers of what is sent outside. A channel goes in the
 * payload and the dedupe key; the queue never retries one, because the send
 * itself knows when its next try is due and the next tick finds it.
 */
import { z } from 'zod';

import type { JobRegistry } from '../jobs/registry.js';
import { OUTSIDE_SENDS_CHANNEL_JOB, OUTSIDE_SENDS_LOOK_JOB, type OutsideSends } from './service.js';

export const OUTSIDE_SENDS_TICK_NAME = 'outside-sends.tick';
export const OUTSIDE_SENDS_TICK_CRON = '*/10 * * * *';
export const OUTSIDE_SENDS_LOOK_NAME = 'outside-sends.look-tick';
export const OUTSIDE_SENDS_LOOK_CRON = '23 * * * *';

const payload = z.object({ channelId: z.string().min(1).max(36), next: z.boolean() }).strict();

export function registerOutsideSendsJobs(registry: JobRegistry, sends: OutsideSends): void {
  registry.registerJobHandler(OUTSIDE_SENDS_CHANNEL_JOB, payload, (job, ctx) => sends.runChannel(job.channelId, { signal: ctx.signal, next: job.next }), { internal: true });
  registry.registerJobHandler(OUTSIDE_SENDS_LOOK_JOB, payload, (job, ctx) => sends.runLook(job.channelId, { signal: ctx.signal, next: job.next }), { internal: true });
}
