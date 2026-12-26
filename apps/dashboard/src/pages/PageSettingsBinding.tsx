// SPDX-License-Identifier: MIT
/**
 * `page-settings` binding. Two pages share the template:
 *
 *  - BOUND TO A TABLE (an app's settings table, a table somebody made a
 *    settings page of): the table as one record — its row's form, with Save,
 *    and no list. That is `PageCrudBinding` in its one-record layout, so the
 *    form is the same one a records page edits the row with: its sections,
 *    its controls, its files and pictures, its saves of changed fields only.
 *  - WITH NO TABLE (comp: Notification Settings): the PageSettings template
 *    projected onto the LIVE `/me/notification-prefs` matrix with per-cell
 *    autosave:
 *
 *   toggle → optimistic cache flip + dirty dot + "Saving…"
 *          → PUT one event row
 *          → server truth back into the cache + "Saved"
 *          → (failure) rollback the flip + explain in the indicator.
 *
 * Channel availability is SERVER truth passed through verbatim: email
 * arrives `available: false` with the no-SMTP reason and renders as a
 * togglable-but-explained column — the intent is stored either way.
 */
import { Suspense, lazy, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PageSettings, settingsCellId, type SettingsSaveState } from '@adminium/widgets';
import { Spinner } from '@adminium/ui';

import {
  notificationPrefsQuery,
  notificationsApi,
  type NotificationChannelsDto,
  type NotificationPrefsDto,
} from '../api/notifications.js';
import { useCommonWords } from '../i18n/commonWords.js';
import { t } from '../i18n/t.js';
import type { PageTemplateProps } from './template-types.js';

/** Known event keys → human labels (new producers add a line + i18n key). */
// Under `notifications.event`, a deferred group of `common` this screen waits for (as does the quiet-hours card, which reads them too).
const EVENT_LABELS: Record<string, { key: string; en: string }> = {
  'report.ready': { key: 'notifications.event.reportReady', en: 'Scheduled report ready' },
  'report.failed': { key: 'notifications.event.reportFailed', en: 'Scheduled report failed' },
  'desktop.backup.completed': {
    key: 'notifications.event.backupCompleted',
    en: 'Backup completed',
  },
  'automation.notice': { key: 'notifications.event.ruleNotice', en: 'A notice from a rule' },
  mention: { key: 'notifications.event.mention', en: 'Somebody mentioned me' },
  'chat.budget': { key: 'notifications.event.chatBudget', en: 'A chat’s automatic answers stopped for the day' },
  'pin.tablet': { key: 'notifications.event.pinTablet', en: 'Many wrong PINs were typed on a shared tablet' },
  'pin.new-code': { key: 'notifications.event.pinNewCode', en: 'Somebody made you a new start code for a shared tablet' },
  'chat.waiting': { key: 'notifications.event.chatWaiting', en: 'A website chat is waiting for a person' },
  'chat.paused': { key: 'notifications.event.chatPaused', en: 'New website chats were paused' },
  'forms.answer': { key: 'notifications.event.formsAnswer', en: 'A form has a new answer' },
  'forms.limit': { key: 'notifications.event.formsLimit', en: 'A form hit its limit' },
  'translations.filled': { key: 'notifications.event.translationsFilled', en: 'A fill with AI ended' },
  'mail.mailbox': { key: 'notifications.event.mailMailbox', en: 'A mailbox stopped receiving mail' },
  'mail.sending': { key: 'notifications.event.mailSending', en: 'Mail stopped going out through a sign-in' },
  'desk.reply-undelivered': { key: 'notifications.event.deskReplyUndelivered', en: 'A reply did not reach the customer' },
  'desk.mail-held': { key: 'notifications.event.deskMailHeld', en: 'A mail is held at the desk' },
  'desk.assigned': { key: 'notifications.event.deskAssigned', en: 'A ticket is assigned to you' },
  'desk.at-risk': { key: 'notifications.event.deskAtRisk', en: 'A ticket’s target is at risk' },
  'desk.week': { key: 'notifications.event.deskWeek', en: 'Your team’s week at the desk' },
};

export function eventLabel(eventKey: string): string {
  const known = EVENT_LABELS[eventKey];
  if (known !== undefined) return t(known.key, known.en);
  // Unknown producer: humanize `custom.thing-happened` → "Custom thing happened".
  const text = eventKey.replaceAll(/[.-]/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const CHANNEL_LABELS: Record<string, { key: string; en: string }> = {
  inApp: { key: 'notifications.channel.inApp', en: 'In-app' },
  email: { key: 'notifications.channel.email', en: 'Email' },
  push: { key: 'notifications.channel.push', en: 'Push' },
};

// Loaded only for a page bound to a table: the notification settings never pull the records page in.
const PageCrudBinding = lazy(async () => ({ default: (await import('./PageCrudBinding.js')).PageCrudBinding }));

export function PageSettingsBinding(props: PageTemplateProps) {
  if (props.adapters.crud !== null) {
    return (
      <Suspense fallback={<Spinner label={t('page.settingsLoading', 'Loading the settings')} />}>
        <PageCrudBinding {...props} oneRecord />
      </Suspense>
    );
  }
  return <NotificationSettingsBinding page={props.page} />;
}

function NotificationSettingsBinding({ page }: Pick<PageTemplateProps, 'page'>) {
  useCommonWords();
  const queryClient = useQueryClient();
  const prefs = useQuery(notificationPrefsQuery());
  const [pendingCells, setPendingCells] = useState<ReadonlySet<string>>(new Set());
  const [saveState, setSaveState] = useState<SettingsSaveState>({ state: 'idle' });

  const save = useMutation({
    mutationFn: (input: { key: string; channels: NotificationChannelsDto }) =>
      notificationsApi.putPrefs([input]),
  });

  const data = prefs.data;

  function onToggle(eventKey: string, channelId: string, next: boolean): void {
    if (data === undefined) return;
    const event = data.events.find((candidate) => candidate.key === eventKey);
    if (event === undefined) return;
    const nextChannels = { ...event.channels, [channelId]: next };
    const cell = settingsCellId(eventKey, channelId);
    const previous = data;

    // Optimistic flip — the template is fully controlled, so this IS the UI.
    queryClient.setQueryData<NotificationPrefsDto>(notificationPrefsQuery().queryKey, {
      ...previous,
      events: previous.events.map((candidate) =>
        candidate.key === eventKey
          ? { ...candidate, channels: nextChannels, custom: true }
          : candidate,
      ),
    });
    setPendingCells((cells) => new Set(cells).add(cell));
    setSaveState({ state: 'saving' });

    save.mutate(
      { key: eventKey, channels: nextChannels },
      {
        onSuccess: (reply) => {
          queryClient.setQueryData(notificationPrefsQuery().queryKey, reply);
          setSaveState({ state: 'saved' });
        },
        onError: (error) => {
          // Rollback: the controlled matrix visibly snaps the cell back.
          queryClient.setQueryData(notificationPrefsQuery().queryKey, previous);
          setSaveState({
            state: 'error',
            message:
              error instanceof Error
                ? error.message
                : t('settings.notifications.saveFailed', 'Could not save this change.'),
          });
        },
        onSettled: () => {
          setPendingCells((cells) => {
            const nextCells = new Set(cells);
            nextCells.delete(cell);
            return nextCells;
          });
        },
      },
    );
  }

  return (
    <PageSettings
      config={page.config}
      channels={(data?.channels ?? []).map((channel) => ({
        id: channel.id,
        label: t(
          CHANNEL_LABELS[channel.id]?.key ?? `notifications.channel.${channel.id}`,
          CHANNEL_LABELS[channel.id]?.en ?? channel.id,
        ),
        available: channel.available,
        // The server's reason passes through VERBATIM — it is the product
        // truth ("no SMTP in this build"), not client copy to soften.
        reason: channel.reason,
      }))}
      events={(data?.events ?? []).map((event) => ({
        key: event.key,
        label: eventLabel(event.key),
        channels: { ...event.channels },
      }))}
      status={prefs.isPending ? 'loading' : prefs.isError ? 'error' : 'ready'}
      errorMessage={prefs.error instanceof Error ? prefs.error.message : undefined}
      onRetry={() => void prefs.refetch()}
      saveState={saveState}
      pendingCells={pendingCells}
      onToggle={onToggle}
      labels={{
        title: t(page.title.key, page.title.fallback),
        subtitle: t(
          'settings.notifications.subtitle',
          "Choose what you're notified about and how",
        ),
        matrixLabel: t('settings.notifications.matrixLabel', 'Notify me about'),
        rowHeader: t('settings.notifications.rowHeader', 'Event'),
        saving: t('settings.notifications.saving', 'Saving…'),
        saved: t('settings.notifications.saved', 'Saved'),
        unavailableTag: t('settings.notifications.unavailable', 'Not available yet'),
        loading: t('settings.notifications.loading', 'Loading preferences'),
        errorTitle: t('settings.notifications.errorTitle', 'These settings failed to load'),
        retry: t('common.retry', 'Retry'),
        emptyTitle: t('settings.notifications.emptyTitle', 'Nothing to configure yet'),
        emptyBody: t(
          'settings.notifications.emptyBody',
          'Notification events appear here as producers ship.',
        ),
      }}
    />
  );
}
