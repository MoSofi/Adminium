// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Resend account, put together once for `compose.ts`: the store, the
 * source joined to the mail channel as its `resend` source (read on the
 * channel's minute, and at once when a genuine webhook says mail arrived), the
 * alerts, the service and the routes.
 *
 * Building it does nothing outward: with no account saved, the source is not
 * connected, the channel's schedule queues nothing for it, and the door
 * answers 404.
 */
import type { MetaDb } from '@adminium/meta';

import type { NotificationPublisher } from '../../notifications/notify.js';
import type { MailInboundChannel } from '../inbound/index.js';
import type { EmailLogger } from '../send.js';
import { createResendAlerts } from './alerts.js';
import type { ResendApiDeps } from './api.js';
import { resendRoutes } from './routes.js';
import { createResendService, type ResendService } from './service.js';
import { createResendSource, type ResendSource } from './source.js';
import { createResendStore, type ResendStore } from './store.js';

export interface ResendWiringDeps {
  meta: MetaDb;
  secret: string;
  channel: Pick<MailInboundChannel, 'addSource' | 'reach'>;
  /** The trial profile's answer for `mailboxes`. */
  policy(): { allowed: boolean; reason: 'trial-mode' | 'hosted-mode' | null };
  networkFeatures: boolean;
  /** `PERMISSIONS.settingsManage`. */
  manageGrant: string;
  /** Queues the mail channel's read at once. */
  wake?: (() => Promise<unknown>) | undefined;
  readers?: (() => Promise<readonly { key: string; name: string }[]>) | undefined;
  hub?: NotificationPublisher | undefined;
  logger?: EmailLogger | undefined;
  /** For tests: how Resend is called. */
  api?: Omit<ResendApiDeps, 'key'> | undefined;
  now?: (() => number) | undefined;
}

export interface ResendWiring {
  store: ResendStore;
  source: ResendSource;
  service: ResendService;
  routes(): ReturnType<typeof resendRoutes>;
}

export function createResendWiring(deps: ResendWiringDeps): ResendWiring {
  const store = createResendStore(deps.meta);
  const allowed = (): boolean => deps.networkFeatures && deps.policy().allowed;
  const alert = createResendAlerts({ meta: deps.meta, manageGrant: deps.manageGrant, hub: deps.hub, logger: deps.logger, now: deps.now });
  const source = createResendSource({ meta: deps.meta, store, secret: deps.secret, allowed, alert, wake: deps.wake, api: deps.api, now: deps.now });
  deps.channel.addSource(source.source());
  const service = createResendService({
    meta: deps.meta,
    store,
    secret: deps.secret,
    allowed,
    reach: () => deps.channel.reach(),
    readers: deps.readers ?? (async () => []),
    api: (key) => source.api(key),
    now: deps.now,
  });
  const way = () => {
    const policy = deps.policy();
    if (!policy.allowed) return { available: false, reason: policy.reason ?? ('trial-mode' as const) };
    if (!deps.networkFeatures) return { available: false, reason: 'network-off' as const };
    return { available: true, reason: null };
  };
  return { store, source, service, routes: () => resendRoutes({ service, manageGrant: deps.manageGrant, way }) };
}
