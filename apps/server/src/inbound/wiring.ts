// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The inbound core, put together once for `compose.ts`, with no channel of its
 * own. Each channel adds itself before the routes are registered.
 *
 * Building it does nothing outward: no timer starts, and the sweep queues no
 * job while no channel has a source and nothing is stored.
 *
 * A SCHEDULE PER CHANNEL. The sweep runs every ten minutes, which is enough
 * for a text provider's catch-up and for an event whose job was never queued.
 * A channel that must ask its source more often (a mailbox, once a minute)
 * names its own cron (`catchUpCron`) and gets a schedule of its own, which
 * queues that channel's catch-up only while it has a source. The sweep then
 * leaves that channel's catch-up alone.
 */
import { jobsRepo, type EnqueueJobInput, type MetaDb } from '@adminium/meta';
import type { FastifyPluginAsync } from 'fastify';

import type { JobRegistry } from '../jobs/registry.js';
import { createInboundCore, INBOUND_CATCH_UP_JOB, INBOUND_SWEEP_JOB, registerInboundJobs, type InboundCore } from './core.js';
import { inboundRoutes } from './door.js';
import type { InboundFiles } from './files.js';
import type { InboundChannel } from './types.js';

export const INBOUND_SWEEP_SCHEDULE = 'inbound-sweep';
/** Often enough for an event whose job could not be queued. Each channel limits how often it asks its provider. */
export const INBOUND_SWEEP_CRON = '*/10 * * * *';
/** The schedule, and the dedupe key of the job, of one channel's own catch-up. */
export function inboundCatchUpSchedule(channel: string): string {
  return `inbound-catch-up-${channel}`;
}

type Enqueue = (input: EnqueueJobInput) => Promise<{ id: string }>;

export interface InboundWiringDeps {
  meta: MetaDb;
  /** `ADMINIUM_SECRET`. */
  secret: string;
  /** Where a large body is kept (`files.ts`). Left out, every body stays in its row. */
  files?: InboundFiles | undefined;
  now?: (() => number) | undefined;
}

export interface InboundWiring {
  core: InboundCore;
  /** Adds a channel. Call before {@link InboundWiring.doorRoutes}, which gives each channel its route. */
  addChannel(channel: InboundChannel): void;
  doorRoutes(): FastifyPluginAsync;
  registerJobs(registry: JobRegistry): void;
  /** Queues the sweep when there is something for it to do. */
  enqueueSweep(enqueue?: Enqueue): Promise<{ id: string } | null>;
  /** Queues one channel's own catch-up while it has a source. Null when it has none, or no schedule of its own. */
  enqueueCatchUp(channel: string, enqueue?: Enqueue): Promise<{ id: string } | null>;
  /** The sweep's schedule and each channel's own. Call once every channel is added. */
  registerSchedules(register: (name: string, cron: string, run: () => Promise<{ id: string } | null>) => void, enqueue: Enqueue): void;
}

export function createInboundWiring(deps: InboundWiringDeps): InboundWiring {
  const { meta, secret } = deps;
  const now = deps.now ?? Date.now;
  const channels: InboundChannel[] = [];
  const core = createInboundCore({ meta, secret, channels, files: deps.files, now });

  async function sweepWanted(): Promise<boolean> {
    for (const channel of channels) {
      try {
        if (channel.hasSource === undefined || (await channel.hasSource())) return true;
      } catch {
        // It cannot say, so it is not told there is nothing to do.
        return true;
      }
    }
    return (await meta.db.selectFrom('adminium_inbound_events').select('id').limit(1).executeTakeFirst()) !== undefined;
  }

  async function hasSource(channel: InboundChannel): Promise<boolean> {
    try {
      return channel.hasSource === undefined || (await channel.hasSource());
    } catch {
      return true;
    }
  }

  const queue = (input: EnqueueJobInput, enqueue: Enqueue | undefined): Promise<{ id: string }> => (enqueue === undefined ? jobsRepo(meta).enqueue(input, now()) : enqueue(input));

  const wiring: InboundWiring = {
    core,

    addChannel(channel) {
      if (channels.some((one) => one.channel === channel.channel)) throw new Error(`The inbound channel ${channel.channel} is already added.`);
      channels.push(channel);
    },

    doorRoutes: () => inboundRoutes({ core, channels, secret, now }),

    registerJobs: (registry) => registerInboundJobs(registry, core),

    async enqueueSweep(enqueue) {
      if (!(await sweepWanted())) return null;
      return queue({ kind: INBOUND_SWEEP_JOB, payload: {}, dedupeKey: INBOUND_SWEEP_SCHEDULE, maxAttempts: 1 }, enqueue);
    },

    async enqueueCatchUp(name, enqueue) {
      const channel = channels.find((one) => one.channel === name);
      if (channel?.catchUp === undefined || channel.catchUpCron === undefined || !(await hasSource(channel))) return null;
      return queue({ kind: INBOUND_CATCH_UP_JOB, payload: { channel: name }, dedupeKey: inboundCatchUpSchedule(name), maxAttempts: 1 }, enqueue);
    },

    registerSchedules(register, enqueue) {
      register(INBOUND_SWEEP_SCHEDULE, INBOUND_SWEEP_CRON, () => wiring.enqueueSweep(enqueue));
      for (const channel of channels) {
        if (channel.catchUp === undefined || channel.catchUpCron === undefined) continue;
        register(inboundCatchUpSchedule(channel.channel), channel.catchUpCron, () => wiring.enqueueCatchUp(channel.channel, enqueue));
      }
    },
  };
  return wiring;
}
