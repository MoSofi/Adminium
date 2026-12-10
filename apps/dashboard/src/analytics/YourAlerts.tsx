// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "Your alerts": the alerts a person saved with Alert me, in their own name, opened over the Analytics place from its
 * header (and from the notice a paused alert sends). Each row says the figure, its rule (above / below / changes by
 * a share, and how often it is checked), how it tells them, and when it last did; Delete removes it. Only the
 * person's own alerts are listed: rules made in Automations are not here.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button, FormDialog, FormDialogBody, FormDialogHeader, Spinner } from '@adminium/ui';

import { getI18nInstance, t } from '../i18n/t.js';
import { ALERTS_QUERY_KEY, alertsQuery, deleteFigureAlert, type FigureAlert } from './api.js';

/** The rule in words: "Below 5 · checked every 15 minutes". */
export function alertRuleText(alert: FigureAlert, lang: string): string {
  const line = new Intl.NumberFormat(lang).format(alert.line);
  const side =
    alert.crosses === 'change'
      ? t('analytics.alerts.change', 'Changes by {line} %', { line })
      : alert.crosses === 'above'
        ? t('analytics.alerts.above', 'Above {line}', { line })
        : t('analytics.alerts.below', 'Below {line}', { line });
  const often =
    alert.everyMinutes >= 1440
      ? t('analytics.alerts.everyDay', 'checked every day at 09:00')
      : alert.everyMinutes >= 60
        ? t('analytics.alerts.everyHour', 'checked every hour')
        : t('analytics.alerts.every15', 'checked every 15 minutes');
  return `${side} · ${often}`;
}

/** How it tells the person. */
export function alertByText(alert: FigureAlert): string {
  if (alert.by.notice && alert.by.email) return t('analytics.alerts.byBoth', 'Notice in Adminium and email');
  if (alert.by.email) return t('analytics.alerts.byEmail', 'Email');
  return t('analytics.alerts.byNotice', 'Notice in Adminium');
}

function pausedText(paused: string): string {
  if (paused === 'lost-read') return t('analytics.alerts.pausedLostRead', 'Paused: you can no longer read this figure');
  if (paused === 'failures') return t('analytics.alerts.pausedFailures', 'Paused: it could not be read 3 times in a row');
  return t('analytics.alerts.paused', 'Paused');
}

export interface YourAlertsProps {
  onClose: () => void;
}

export default function YourAlerts({ onClose }: YourAlertsProps): ReactNode {
  const queryClient = useQueryClient();
  const alerts = useQuery(alertsQuery());
  const remove = useMutation({
    mutationFn: (id: string) => deleteFigureAlert(id),
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: ALERTS_QUERY_KEY });
    },
  });
  const lang = getI18nInstance()?.language ?? 'en-US';
  const when = new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short' });
  const list = alerts.data ?? [];
  return (
    <FormDialog open width={560} onOpenChange={(open) => (open ? undefined : onClose())}>
      <FormDialogHeader
        icon={<Bell />}
        title={t('analytics.alerts.title', 'Your alerts')}
        subtitle={t('analytics.alerts.subtitle', 'Saved in your name. Each reads its figure with your access.')}
        closeLabel={t('common.close', 'Close')}
      />
      <FormDialogBody className="flex flex-col gap-1 leading-[normal]" data-testid="your-alerts">
        {alerts.isPending ? (
          <div className="flex justify-center p-6">
            <Spinner size="md" />
          </div>
        ) : alerts.isError ? (
          <p role="alert" className="py-3 text-[13px] font-semibold text-danger">
            {t('analytics.alerts.loadFailed', 'Your alerts could not be loaded. Try again.')}
          </p>
        ) : list.length === 0 ? (
          <p className="py-3 text-[13px] text-fg-muted">{t('analytics.alerts.none', 'No alerts yet. To set one, choose Alert me in a figure’s ⋯ menu.')}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {list.map((alert) => (
              <li key={alert.id} className="flex items-start gap-3 py-2.5" data-alert={alert.id}>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <b className="truncate text-[13.5px] text-fg">{alert.title}</b>
                  <span className="text-[12.5px] text-fg">{alertRuleText(alert, lang)}</span>
                  <small className="text-[12px] text-fg-muted">
                    {alertByText(alert)} ·{' '}
                    {alert.lastFiredAt === null
                      ? t('analytics.alerts.never', 'Not told you yet')
                      : t('analytics.alerts.lastFired', 'Last told you {when}', { when: when.format(alert.lastFiredAt) })}
                  </small>
                  {alert.paused !== null || !alert.enabled ? (
                    <small className="text-[12px] font-semibold text-warn" data-part="alert-paused">
                      {pausedText(alert.paused ?? '')}
                    </small>
                  ) : null}
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  className="gap-1.5"
                  disabled={remove.isPending}
                  aria-label={t('analytics.alerts.deleteLabel', 'Delete the alert “{figure}”', { figure: alert.title })}
                  onClick={() => remove.mutate(alert.id)}
                >
                  <Trash2 aria-hidden="true" className="size-3.5" />
                  {t('analytics.alerts.delete', 'Delete')}
                </Button>
              </li>
            ))}
          </ul>
        )}
        {remove.isError ? (
          <p role="alert" className="text-[12.5px] font-semibold text-danger">
            {t('analytics.alerts.deleteFailed', 'The alert could not be deleted. Try again.')}
          </p>
        ) : null}
      </FormDialogBody>
    </FormDialog>
  );
}
