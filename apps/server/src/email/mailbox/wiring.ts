// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Mailboxes, put together once for `compose.ts`: the store, the poller joined
 * to the mail channel as its `imap`, `graph` and `gmail` sources, the
 * Microsoft and Google sign-in, the alerts and the routes; and the sign-in
 * the server's own mail can go out through (`send-grant.ts`).
 *
 * Building it does nothing outward: with no mailbox saved, the channel's
 * schedule queues nothing and no connection is opened.
 */
import type { MetaDb } from '@adminium/meta';

import type { NotificationPublisher } from '../../notifications/notify.js';
import { isEmailConfigured, type EmailLogger } from '../send.js';
import type { MailInboundChannel } from '../inbound/index.js';
import { createMailboxAlerts } from './alerts.js';
import { fetchApi, MAILBOX_ENDPOINTS, type ApiFetch, type MailboxEndpoints } from './api-http.js';
import { readerFor } from './api-readers.js';
import type { MailboxHostCheck } from './guard.js';
import type { ImapNet } from './imap-client.js';
import { createMailboxPoller, type MailboxPoller } from './poll.js';
import { mailboxCallbackRoutes, mailboxRoutes } from './routes.js';
import { createMailboxService, type MailboxService } from './service.js';
import { createMailSendGrant, type MailSendGrant } from './send-grant.js';
import { createMailboxSignIn, type MailboxSignIn } from './sign-in.js';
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
  /** `system.publicOrigin`, which the sign-in's return address is built from. */
  publicOrigin?: (() => Promise<string | null>) | undefined;
  /** Where Microsoft and Google are, and how they are called: a test's fakes. */
  endpoints?: MailboxEndpoints | undefined;
  fetch?: ApiFetch | undefined;
  now?: (() => number) | undefined;
}

export interface MailboxWiring {
  store: MailboxStore;
  poller: MailboxPoller;
  service: MailboxService;
  signIn: MailboxSignIn;
  /** The sign-in mail goes out through, when `email.smtp` says so. */
  sendGrant: MailSendGrant;
  routes(): ReturnType<typeof mailboxRoutes>;
  /** The provider's return address, which reads no session: registered apart. */
  callbackRoutes(): ReturnType<typeof mailboxCallbackRoutes>;
}

export function createMailboxWiring(deps: MailboxWiringDeps): MailboxWiring {
  const store = createMailboxStore(deps.meta);
  const alert = createMailboxAlerts({ meta: deps.meta, manageGrant: deps.manageGrant, hub: deps.hub, logger: deps.logger, now: deps.now });
  const endpoints = deps.endpoints ?? MAILBOX_ENDPOINTS;
  const fetch = deps.fetch ?? fetchApi;
  let sendGrant: MailSendGrant | null = null;
  const signIn = createMailboxSignIn({
    meta: deps.meta,
    store,
    secret: deps.secret,
    publicOrigin: deps.publicOrigin ?? (async () => null),
    endpoints,
    fetch,
    now: deps.now,
    onSendGrant: (grant, by) => sendGrant!.save(grant, by),
  });
  sendGrant = createMailSendGrant({ meta: deps.meta, secret: deps.secret, endpoints, fetch, app: signIn.app, manageGrant: deps.manageGrant, hub: deps.hub, logger: deps.logger, now: deps.now });
  const grant = sendGrant;
  const api = { context: signIn.contextFor, reader: (kind: 'microsoft' | 'google') => readerFor(kind, fetch, endpoints), sweep: signIn.sweep };
  const poller = createMailboxPoller({
    meta: deps.meta,
    store,
    secret: deps.secret,
    allowed: () => deps.policy().allowed,
    alert,
    hostCheck: deps.hostCheck,
    net: deps.net,
    now: deps.now,
    // Microsoft and Google are on the internet: with network features off they are not read.
    ...(deps.networkFeatures ? { api } : {}),
  });
  deps.channel.addSource(poller.source());
  for (const source of poller.apiSources()) deps.channel.addSource(source);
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
    ...(deps.networkFeatures ? { api } : {}),
    now: deps.now,
  });
  return {
    store,
    poller,
    service,
    signIn,
    sendGrant: grant,
    routes: () => mailboxRoutes({ service, signIn, sendGrant: grant, networkFeatures: deps.networkFeatures, manageGrant: deps.manageGrant }),
    callbackRoutes: () => mailboxCallbackRoutes({ signIn }),
  };
}
