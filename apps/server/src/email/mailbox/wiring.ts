// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Mailboxes, put together once for `compose.ts`: the store, the poller joined
 * to the mail channel as its `imap` source, the alerts and the routes.
 *
 * Building it does nothing outward: with no mailbox saved, the channel's
 * schedule queues nothing and no connection is opened.
 */
import type { MetaDb } from '@adminium/meta';

import type { NotificationPublisher } from '../../notifications/notify.js';
import { isEmailConfigured, type EmailLogger } from '../send.js';
import type { MailInboundChannel } from '../inbound/index.js';
import { createMailboxAlerts } from './alerts.js';
import type { MailboxHostCheck } from './guard.js';
import type { ImapNet } from './imap-client.js';
import { createMailboxPoller, type MailboxPoller } from './poll.js';
import { mailboxRoutes } from './routes.js';
import { createMailboxService, type MailboxService } from './service.js';
import { createMailboxStore, type MailboxStore } from './store.js';
import type { MailboxTestDeps } from './test-mail.js';

export interface MailboxWiringDeps {
  meta: MetaDb;
  secret: string;
  channel: Pick<MailInboundChannel, 'addSource'>;
  /** The trial profile's answer for `mailboxes`. */
  policy(): { allowed: boolean; reason: 'trial-mode' | 'hosted-mode' | null };
  networkFeatures: boolean;
  /** `PERMISSIONS.settingsManage`. */
  manageGrant: string;
  /** The apps that read mail. None until an app says it does. */
  readers?: (() => Promise<readonly { key: string; name: string }[]>) | undefined;
  hub?: NotificationPublisher | undefined;
  logger?: EmailLogger | undefined;
  hostCheck?: MailboxHostCheck | undefined;
  net?: ImapNet | undefined;
  transport?: MailboxTestDeps['transport'];
  now?: (() => number) | undefined;
}

export interface MailboxWiring {
  store: MailboxStore;
  poller: MailboxPoller;
  service: MailboxService;
  routes(): ReturnType<typeof mailboxRoutes>;
}

export function createMailboxWiring(deps: MailboxWiringDeps): MailboxWiring {
  const store = createMailboxStore(deps.meta);
  const alert = createMailboxAlerts({ meta: deps.meta, manageGrant: deps.manageGrant, hub: deps.hub, logger: deps.logger, now: deps.now });
  const poller = createMailboxPoller({ meta: deps.meta, store, secret: deps.secret, allowed: () => deps.policy().allowed, alert, hostCheck: deps.hostCheck, net: deps.net, now: deps.now });
  deps.channel.addSource(poller.source());
  const service = createMailboxService({
    meta: deps.meta,
    store,
    secret: deps.secret,
    policy: deps.policy,
    networkFeatures: deps.networkFeatures,
    readers: deps.readers ?? (async () => []),
    sending: () => isEmailConfigured(deps.meta, deps.secret),
    hostCheck: deps.hostCheck,
    net: deps.net,
    transport: deps.transport,
    now: deps.now,
  });
  return { store, poller, service, routes: () => mailboxRoutes({ service, manageGrant: deps.manageGrant }) };
}
