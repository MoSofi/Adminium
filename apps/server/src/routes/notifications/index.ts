// SPDX-License-Identifier: MIT
/**
 * Notification-centre routes (M7 reports/notifications track), mounted
 * under `/api/v1`. Everything here is per-user `/me` surface — RBAC needs
 * no new keys, the session IS the scope:
 *
 * - `GET  /me/notifications`           — keyset list (newest first) + the
 *   badge's `unreadCount`; `?unread=true` narrows to the Unread tab.
 * - `POST /me/notifications/:id/read`  — owner-scoped read stamp (foreign ids
 *   are a silent no-op, never a 404 oracle).
 * - `POST /me/notifications/read-all`  — the bell's mark-all.
 * - `GET/PUT /me/notification-prefs` — the event × channel matrix. Email is
 * STORED but reported `available: false` with the no-SMTP reason; push
 * likewise until a transport exists (explain, never hide).
 *
 * Read transitions publish `notification.read` on `notifications:<userId>`
 * so a second tab's badge follows without polling.
 */
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import {
  defaultChannelsFor,
  notificationPrefsRepo,
  notificationsRepo,
  type MetaDb,
  type Notification,
  type NotificationChannels,
  notificationSchedulesRepo,
} from '@adminium/meta';

import { noticePlaces, type RecordPlace } from '../../apps/record-address.js';
import { isEmailConfigured } from '../../email/send.js';
import { UnauthorizedError, ValidationFailedError } from '../../errors.js';
import {
  NOTIFICATION_READ_EVENT,
  businessZone,
  notificationsChannel,
  type NotificationPublisher,
} from '../../notifications/notify.js';
import { usableZone } from '../../notifications/quiet.js';
import {
  notificationIdParams,
  notificationPrefsPutBody,
  notificationPrefsReply,
  notificationSchedulePutBody,
  notificationScheduleReply,
  notificationReadReply,
  notificationsListQuery,
  notificationsListReply,
  notificationsReadAllReply,
  notificationCursorRe,
  type ChannelAvailabilityView,
  type NotificationPrefView,
  type NotificationView,
} from './schema.js';
import { tagRoutes } from '../../security/route-audience.js';

/**
 * Event keys with a live in-app producer TODAY — the prefs matrix lists these
 * even before the user stores a deviation. Stored rows for other keys are
 * merged in (they never vanish), so the catalog can grow producer-by-producer.
 */
export const NOTIFICATION_EVENT_KEYS: readonly string[] = [
  'report.ready',
  'report.failed',
  'desktop.backup.completed',
  // `email.campaign` is the opt-out for campaign mail (its `email` channel is
  // the whole point; the in-app half is inert), `email.campaign.sent` the
  // creator's notice when a run finishes.
  'email.campaign',
  'email.campaign.sent',
  // A website chat's automatic answers ran out of tokens early in the day (`chat/budget-alert.ts`).
  'chat.budget',
  // A shared tablet got many wrong PINs, and a person got a new start code for it (`pin/tell.ts`).
  'pin.tablet',
  'pin.new-code',
  // A website chat waits for a person (`chat/waiting.ts`; the bell alone until a person switches e-mail on),
  // and new chats were paused by the breaker (`chat/notices.ts`).
  'chat.waiting',
  'chat.paused',
  // A form's new answer, and a form that hit its limit (`forms/mail.ts`).
  'forms.answer',
  'forms.limit',
  // A fill of a language with AI that ended or stopped by itself, to the person who started it (`translations/fill/service.ts`).
  'translations.filled',
  // A mailbox that keeps failing, or that stopped until a person decides (`email/mailbox/alerts.ts`).
  'mail.mailbox',
  // Mail from this server that stopped going out through a Microsoft or Google sign-in (`email/mailbox/send-grant.ts`).
  'mail.sending',
  // A desk's reply that did not reach its customer, to the ticket's assignee (`desk/mail/delivery.ts`).
  'desk.reply-undelivered',
  // A desk's mail held for a person, to its assignee and whoever may release it (`desk/held.ts`).
  'desk.mail-held',
  // A ticket assigned to a person, a target at risk, and the team's week (`desk/notices.ts`; the week is its e-mail alone).
  'desk.assigned',
  'desk.at-risk',
  'desk.week',
];

/**
 * Email delivery EXISTS now; what may be missing is a configured relay, so
 * this reason describes an unconfigured install rather than a build that
 * cannot send at all. Push is still the "later release" case.
 */
export const EMAIL_CHANNEL_UNAVAILABLE_REASON =
  'No SMTP server is configured for this server — your email preferences are saved and take effect as soon as an administrator sets one up in Settings → Email.';
export const PUSH_CHANNEL_UNAVAILABLE_REASON =
  'Push delivery arrives in a later release — your push preferences are saved until then.';

export interface NotificationsRoutesDeps {
  meta: MetaDb;
  /** `app.realtime` in compose; optional so tests can pass a recorder/omit. */
  hub?: NotificationPublisher | undefined;
}

function requireUserId(request: FastifyRequest): string {
  const user = (request as unknown as { user?: { id?: string } }).user;
  const id = user?.id ?? null;
  if (id === null) throw new UnauthorizedError();
  return id;
}

function toView(row: Notification, place: RecordPlace | null = null): NotificationView {
  return {
    id: row.id,
    kind: row.kind,
    actorLabel: row.actorLabel,
    title: row.title,
    body: row.body,
    entity: row.entity,
    // The app's own screen for the record, for a reader whose roles open it; else the link as written.
    actionUrl: place === null ? row.actionUrl : place.url,
    ...(place === null ? {} : { opens: { appKey: place.appKey, path: place.path } }),
    readAt: row.readAt,
    createdAt: row.createdAt,
  };
}

/**
 * Availability is READ, not assumed: the email row flips the moment an admin
 * saves an SMTP config, so the matrix stops claiming a channel is dead on an
 * install that can in fact deliver. `notify.ts` gates on the same call, so the
 * badge and the actual send can never disagree.
 */
async function channelViews(meta: MetaDb): Promise<ChannelAvailabilityView[]> {
  const emailAvailable = await isEmailConfigured(meta, null);
  return [
    { id: 'inApp', available: true },
    emailAvailable
      ? { id: 'email', available: true }
      : { id: 'email', available: false, reason: EMAIL_CHANNEL_UNAVAILABLE_REASON },
    { id: 'push', available: false, reason: PUSH_CHANNEL_UNAVAILABLE_REASON },
  ];
}

export function notificationsRoutes(deps: NotificationsRoutesDeps): FastifyPluginAsyncZod {
  const { meta } = deps;
  const notifications = notificationsRepo(meta);
  const prefs = notificationPrefsRepo(meta);

  function publishRead(userId: string, unreadCount: number): void {
    deps.hub?.publish(notificationsChannel(userId), NOTIFICATION_READ_EVENT, { unreadCount });
  }

  async function prefsView(userId: string): Promise<{
    channels: ChannelAvailabilityView[];
    events: NotificationPrefView[];
  }> {
    const stored = await prefs.listForUser(userId);
    const byKey = new Map(stored.map((row) => [row.eventKey, row.channels] as const));
    const keys = [
      ...NOTIFICATION_EVENT_KEYS,
      ...stored.map((row) => row.eventKey).filter((key) => !NOTIFICATION_EVENT_KEYS.includes(key)),
    ];
    return {
      channels: await channelViews(meta),
      events: keys.map((key) => {
        const channels: NotificationChannels = byKey.get(key) ?? defaultChannelsFor(key);
        return { key, channels, custom: byKey.has(key) };
      }),
    };
  }

  return async (app) => {
    // For the instance's own people, not the public: kept while the public pages are hidden (`security/route-audience.ts`).
    tagRoutes(app, 'staff');
    app.get(
      '/me/notifications',
      { schema: { querystring: notificationsListQuery, response: { 200: notificationsListReply } } },
      async (request) => {
        const userId = requireUserId(request);
        const { unread, limit, before } = request.query;
        let cursor;
        if (before !== undefined) {
          const match = notificationCursorRe.exec(before);
          // Regex-validated by the schema; the split cannot fail here.
          cursor = { createdAt: Number(match?.[1] ?? 0), id: match?.[2] ?? '' };
        }
        const rows = await notifications.listForUser(userId, {
          unreadOnly: unread === 'true',
          // Fetch one extra row to answer "is there a next page" honestly.
          limit: limit + 1,
          before: cursor,
        });
        const page = rows.slice(0, limit);
        const last = page[page.length - 1];
        return {
          data: {
            // Asked for this reader, now: a role given or taken since the notice was written counts.
            items: await noticePlaces(meta, userId, page.map((row) => row.entity))
              .catch(() => page.map(() => null))
              .then((places) => page.map((row, index) => toView(row, places[index] ?? null))),
            unreadCount: await notifications.unreadCount(userId),
            nextCursor:
              rows.length > limit && last !== undefined ? `${last.createdAt}:${last.id}` : null,
          },
        };
      },
    );

    app.post(
      '/me/notifications/:id/read',
      { schema: { params: notificationIdParams, response: { 200: notificationReadReply } } },
      async (request) => {
        const userId = requireUserId(request);
        const updated = await notifications.markRead(request.params.id, userId);
        const unreadCount = await notifications.unreadCount(userId);
        if (updated) publishRead(userId, unreadCount);
        return { data: { updated, unreadCount } };
      },
    );

    app.post(
      '/me/notifications/read-all',
      { schema: { response: { 200: notificationsReadAllReply } } },
      async (request) => {
        const userId = requireUserId(request);
        const updated = await notifications.markAllRead(userId);
        if (updated > 0) publishRead(userId, 0);
        return { data: { updated, unreadCount: 0 } };
      },
    );

    app.get(
      '/me/notification-prefs',
      { schema: { response: { 200: notificationPrefsReply } } },
      async (request) => {
        const userId = requireUserId(request);
        return { data: await prefsView(userId) };
      },
    );

    app.put(
      '/me/notification-prefs',
      { schema: { body: notificationPrefsPutBody, response: { 200: notificationPrefsReply } } },
      async (request) => {
        const userId = requireUserId(request);
        // Intent is stored VERBATIM, email/push included — availability is a
        // transport fact reported alongside, never a write filter.
        for (const event of request.body.events) {
          await prefs.upsert(userId, event.key, event.channels);
        }
        return { data: await prefsView(userId) };
      },
    );

    /*
     * WHEN A PERSON IS TOLD: their own time zone, the hours of each weekday
     * they are not to be disturbed in, and when their summaries are sent;
     * and two switches kept beside them, quiet hours on or off (the hours
     * kept) and summaries on or "not me" (the day and time kept). Theirs
     * alone to read and to set; nothing here is on until they set it.
     */
    const scheduleView = async (userId: string) => {
      const held = await notificationSchedulesRepo(meta).find(userId);
      return {
        timezone: held?.timezone ?? null,
        quiet: held?.quiet ?? null,
        digestDay: held?.digestDay ?? null,
        digestTime: held?.digestTime ?? null,
        quietOn: held?.quietOff !== true,
        summariesOn: held?.summariesOff !== true,
        fallbackTimezone: await businessZone(meta),
      };
    };

    app.get(
      '/me/notification-schedule',
      { schema: { response: { 200: notificationScheduleReply } } },
      async (request) => ({ data: await scheduleView(requireUserId(request)) }),
    );

    app.put(
      '/me/notification-schedule',
      { schema: { body: notificationSchedulePutBody, response: { 200: notificationScheduleReply } } },
      async (request) => {
        const userId = requireUserId(request);
        const { timezone, quiet, digestDay, digestTime, quietOn, summariesOn } = request.body;
        if (timezone !== null && usableZone(timezone) === null) {
          throw new ValidationFailedError(`"${timezone}" is not a time zone this server knows.`, { fields: { timezone: { code: 'invalid' } } });
        }
        const schedules = notificationSchedulesRepo(meta);
        // A switch the write leaves out stays as it was.
        const held = quietOn === undefined || summariesOn === undefined ? await schedules.find(userId) : null;
        await schedules.set(userId, {
          timezone,
          quiet,
          digestDay,
          digestTime,
          quietOff: quietOn === undefined ? held?.quietOff === true : !quietOn,
          summariesOff: summariesOn === undefined ? held?.summariesOff === true : !summariesOn,
        });
        return { data: await scheduleView(userId) };
      },
    );
  };
}
