// SPDX-License-Identifier: AGPL-3.0-only
/**
 * One mailbox (`/settings/mailboxes/$id`): how it is reached, what its last
 * day brought in, what became of each message, and, when reading stopped,
 * the choice of where it goes on.
 *
 * "What happened" names a moment, a state and a reason: never a subject or a
 * sender. The mail belongs to the app that reads it, not to this page.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AppWindow, ArrowLeft, ChartColumn, LogIn, MailWarning, Pencil, Send, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Alert, Button, Card, CardBody, CardHeader, StatusPill } from '@adminium/ui';

import { ApiError } from '../../app/api.js';
import { t } from '../../i18n/t.js';
import { PageActions } from '../../shell/PageActionsProvider.js';
import { PageSurface } from '../../shell/PageSurface.js';
import { bringInMailbox, mailboxDayQuery, mailboxesQuery, startMailboxFromNow, type Mailbox, type MailboxEvent, type MailboxHour } from './mailboxesApi.js';
import { changeDialog, readerName, senderCheckLine, SignInReturn, testLine, useMailboxActions, type MailboxesPageProps } from './mailboxActions.js';
import { failureAdvice, failureTitle, healthWords, hourOf, wayName, when } from './mailboxWords.js';

/** The most a "bring it in" reads in one go: more waits for the next read. */
const BRING_IN_MAX = 500;

function eventWords(event: MailboxEvent): { label: string; tone: 'pos' | 'info' | 'warn' | 'danger' | 'neutral' } {
  switch (event.state) {
    case 'done':
      return { label: t('studio:mailboxes.event.done', 'Read by the app'), tone: 'pos' };
    case 'waiting':
      return { label: t('studio:mailboxes.event.waiting', 'Waiting for the app'), tone: 'info' };
    case 'ignored':
      return { label: t('studio:mailboxes.event.ignored', 'Skipped by the app'), tone: 'neutral' };
    case 'failed':
      return { label: t('studio:mailboxes.event.failed', 'The app could not read it'), tone: 'danger' };
    case 'erased':
      return { label: t('studio:mailboxes.event.erased', 'Erased'), tone: 'neutral' };
  }
}

function DayChart({ hours }: { hours: readonly MailboxHour[] }): ReactNode {
  const most = Math.max(1, ...hours.map((hour) => hour.received));
  const total = hours.reduce((sum, hour) => sum + hour.received, 0);
  return (
    <figure className="flex flex-col gap-2">
      <div aria-hidden className="flex h-24 items-end gap-[3px]" dir="ltr">
        {hours.map((hour) => (
          <span
            key={hour.at}
            title={`${hourOf(hour.at)} · ${hour.received}`}
            className={`h-[var(--adm-bar)] flex-1 rounded-t-[3px] ${hour.failed > 0 ? 'bg-danger' : 'bg-accent'} ${hour.received === 0 ? 'min-h-px opacity-25' : ''}`}
            style={{ '--adm-bar': `${hour.received === 0 ? 0 : Math.max(6, (hour.received / most) * 100)}%` }}
          />
        ))}
      </div>
      {hours.length === 0 ? null : (
        <div aria-hidden className="flex justify-between font-mono text-[10.5px] text-fg-muted" dir="ltr">
          <span>{hourOf(hours[0]!.at)}</span>
          <span>{hourOf(hours[hours.length - 1]!.at)}</span>
        </div>
      )}
      <figcaption className="text-caption text-fg-muted">{t('studio:mailboxes.day.caption', '{count} messages arrived in the last 24 hours.', { count: total })}</figcaption>
      <dl data-part="mailbox-day-totals" className="flex flex-wrap gap-x-5 gap-y-1 text-caption">
        {(['done', 'waiting', 'ignored', 'failed'] as const).map((state) => (
          <div key={state} className="flex items-baseline gap-1.5">
            <dt className="text-fg-muted">{eventWords({ at: 0, state, reason: null, tooLarge: false }).label}</dt>
            <dd className="font-mono font-semibold text-fg">{hours.reduce((sum, hour) => sum + hour[state], 0)}</dd>
          </div>
        ))}
      </dl>
      <table className="sr-only">
        <caption>{t('studio:mailboxes.day.table', 'Messages per hour')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('studio:mailboxes.day.hour', 'Hour')}</th>
            <th scope="col">{t('studio:mailboxes.day.received', 'Arrived')}</th>
            <th scope="col">{t('studio:mailboxes.day.failed', 'Could not be read')}</th>
          </tr>
        </thead>
        <tbody>
          {hours
            .filter((hour) => hour.received > 0)
            .map((hour) => (
              <tr key={hour.at}>
                <td>{hourOf(hour.at)}</td>
                <td>{hour.received}</td>
                <td>{hour.failed}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </figure>
  );
}

/** Reading stopped and a person decides where it goes on. */
function Paused({ mailbox, onDone }: { mailbox: Mailbox; onDone: () => void }): ReactNode {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const paused = mailbox.paused!;
  const run = async (step: typeof startMailboxFromNow): Promise<void> => {
    setBusy(true);
    setProblem(null);
    try {
      const result = await step(mailbox.id, mailbox.revision);
      if (!result.connected && result.failure !== null) setProblem(failureTitle(result.failure.code));
      onDone();
    } catch (error) {
      const reason = error instanceof ApiError ? (error.details as { reason?: string } | undefined)?.reason : undefined;
      setProblem(
        reason === 'too-many'
          ? t('studio:mailboxes.paused.tooMany', 'More than {max} messages wait, too many to bring in. Start from now instead.', { max: BRING_IN_MAX })
          : t('studio:mailboxes.saveFailed', 'This could not be saved. Try again.'),
      );
      onDone();
    } finally {
      setBusy(false);
    }
  };
  const canBringIn = paused.count === null || paused.count <= BRING_IN_MAX;
  return (
    <Card data-part="mailbox-paused" className="flex flex-col gap-3 border-warn/40">
      <h2 className="flex items-center gap-2 text-section text-fg">
        <MailWarning aria-hidden className="size-5 text-warn" />
        {paused.reason === 'gap' ? t('studio:mailboxes.paused.gapTitle', 'Reading stopped after a long break') : t('studio:mailboxes.paused.numberingTitle', 'The mail server renumbered this mailbox')}
      </h2>
      <p className="text-body-sm text-fg-muted">
        {paused.reason === 'gap'
          ? t('studio:mailboxes.paused.gapBody', 'Nothing read this mailbox from {at} for more than a week. Mail that arrived meanwhile is still in it.', { at: when(paused.at) })
          : t('studio:mailboxes.paused.numberingBody', 'Every message now looks new to Adminium. Reading stopped rather than take old mail for new, so nothing was read twice.')}
        {paused.count === null ? null : ' '}
        {paused.count === null ? null : t('studio:mailboxes.paused.count', '{count} messages are in the inbox.', { count: paused.count })}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col items-start gap-2 rounded-md border border-border p-3">
          <h3 className="text-body-sm font-bold text-fg">{t('studio:mailboxes.paused.fromNowTitle', 'Start from now')}</h3>
          <p className="text-caption text-fg-muted">{t('studio:mailboxes.paused.fromNowBody', 'Read only mail that arrives from now on. What is in the inbox stays there, unread by any app.')}</p>
          <Button size="sm" className="max-sm:min-h-11" disabled={busy} onClick={() => void run(startMailboxFromNow)} data-part="start-from-now">
            {t('studio:mailboxes.paused.fromNow', 'Start from now')}
          </Button>
        </div>
        <div className="flex flex-col items-start gap-2 rounded-md border border-border p-3">
          <h3 className="text-body-sm font-bold text-fg">{t('studio:mailboxes.paused.bringInTitle', 'Bring it in')}</h3>
          <p className="text-caption text-fg-muted">
            {paused.reason === 'gap'
              ? t('studio:mailboxes.paused.bringInGap', 'Read the mail that arrived during the break, up to {max} messages, then go on as before.', { max: BRING_IN_MAX })
              : t('studio:mailboxes.paused.bringInNumbering', 'Read every message in the inbox again, up to {max}. An app may see mail it already read.', { max: BRING_IN_MAX })}
          </p>
          <Button size="sm" variant="secondary" className="max-sm:min-h-11" disabled={busy || !canBringIn} onClick={() => void run(bringInMailbox)} data-part="bring-in">
            {t('studio:mailboxes.paused.bringIn', 'Bring it in')}
          </Button>
          {canBringIn ? null : <p className="text-caption text-fg-muted">{t('studio:mailboxes.paused.tooMany', 'More than {max} messages wait, too many to bring in. Start from now instead.', { max: BRING_IN_MAX })}</p>}
        </div>
      </div>
      {problem === null ? null : <Alert tone="danger" role="alert" title={problem} />}
    </Card>
  );
}

export function MailboxDetail({ mailboxId, onOpenMailbox }: MailboxesPageProps & { mailboxId: string }): ReactNode {
  const queryClient = useQueryClient();
  const list = useQuery(mailboxesQuery());
  const day = useQuery(mailboxDayQuery(mailboxId));
  const actions = useMailboxActions(() => onOpenMailbox(null));
  const back = (
    <Button variant="ghost" size="sm" onClick={() => onOpenMailbox(null)}>
      <ArrowLeft aria-hidden className="size-4 rtl:-scale-x-100" />
      {t('studio:mailboxes.back', 'All mailboxes')}
    </Button>
  );
  const title = t('studio:mailboxes.title', 'Mailboxes');

  if (day.data === undefined || list.data === undefined) {
    const gone = day.error instanceof ApiError && day.error.status === 404;
    return (
      <PageSurface width="page" className="flex flex-col gap-4">
        <PageActions title={title} />
        <div>{back}</div>
        {gone ? (
          <Alert tone="info" title={t('studio:mailboxes.gone', 'This mailbox is no longer connected.')} />
        ) : day.isError || list.isError ? (
          <Alert tone="danger" title={t('studio:mailboxes.loadFailed', 'The mailboxes could not be read. Reload the page.')} />
        ) : null}
      </PageSurface>
    );
  }

  const { mailbox, hours, recent } = day.data;
  const health = healthWords(mailbox.health);
  const refresh = (): void => {
    void queryClient.invalidateQueries({ queryKey: mailboxDayQuery(mailboxId).queryKey });
    void actions.refresh();
  };
  const test = testLine(mailbox);
  const signsIn = mailbox.way === 'microsoft' || mailbox.way === 'google';
  const facts: { key: string; label: string; value: string; mono?: boolean }[] = [
    ...(signsIn
      ? [
          { key: 'way', label: t('studio:mailboxes.fact.way', 'Connected with'), value: wayName(mailbox.way) },
          { key: 'user', label: t('studio:mailboxes.fact.signedInAs', 'Signed in as'), value: mailbox.username, mono: true },
          ...(mailbox.shared ? [{ key: 'shared', label: t('studio:mailboxes.fact.shared', 'Mailbox'), value: t('studio:mailboxes.fact.sharedValue', 'Shared, read with this sign-in') }] : []),
          ...(mailbox.signInEndsAt === null ? [] : [{ key: 'ends', label: t('studio:mailboxes.fact.signInEnds', 'Sign-in ends'), value: when(mailbox.signInEndsAt), mono: true }]),
        ]
      : [
          { key: 'server', label: t('studio:mailboxes.fact.server', 'Incoming server'), value: `${mailbox.host}:${mailbox.port}`, mono: true },
          { key: 'user', label: t('studio:mailboxes.fact.username', 'Sign-in name'), value: mailbox.username, mono: true },
          { key: 'password', label: t('studio:mailboxes.fact.password', 'Password'), value: t('studio:mailboxes.fact.passwordSaved', 'Saved, never shown') },
        ]),
    { key: 'reader', label: t('studio:mailboxes.fact.reader', 'Read by'), value: readerName(list.data, mailbox.reader) },
    { key: 'since', label: t('studio:mailboxes.fact.since', 'Mail read since'), value: when(mailbox.baselineAt), mono: true },
    { key: 'checked', label: t('studio:mailboxes.fact.checked', 'Last checked'), value: mailbox.checkedAt === null ? t('studio:mailboxes.fact.never', 'Not yet') : when(mailbox.checkedAt), mono: mailbox.checkedAt !== null },
    { key: 'sender-check', label: t('studio:mailboxes.senderCheck.label', 'Sender checks'), value: senderCheckLine(mailbox) },
  ];

  return (
    <PageSurface width="page" className="flex flex-col gap-4">
      <PageActions title={title} />
      <div>{back}</div>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="min-w-0 break-all font-mono text-[18px] font-semibold text-fg [unicode-bidi:isolate]">{mailbox.address}</h2>
        <StatusPill status={mailbox.health} tone={health.tone}>
          {health.label}
        </StatusPill>
      </div>

      <SignInReturn />
      {actions.notice === null ? null : <Alert tone={actions.notice.tone} role={actions.notice.tone === 'danger' ? 'alert' : 'status'} title={actions.notice.text} />}
      {mailbox.paused === null ? null : <Paused mailbox={mailbox} onDone={refresh} />}
      {mailbox.paused === null && mailbox.error !== null ? (
        <Alert
          tone={mailbox.health === 'failing' ? 'danger' : 'warn'}
          data-part="mailbox-error"
          title={failureTitle(mailbox.error.code)}
          body={
            <>
              {mailbox.failingSince === null ? null : t('studio:mailboxes.failingSince', 'Since {at}. Mail waits in the mailbox until it can be read again.', { at: when(mailbox.failingSince) })}
              {signsIn ? <span className="mt-1 block">{failureAdvice({ code: mailbox.error.code === 'numbering-changed' ? 'provider-error' : mailbox.error.code }, 'own').join(' ')}</span> : null}
              {mailbox.error.detail === null ? null : (
                <pre dir="ltr" className="mt-2 whitespace-pre-wrap break-all rounded bg-surface p-2 font-mono text-caption text-fg">
                  {mailbox.error.detail}
                </pre>
              )}
              {signsIn && (mailbox.error.code === 'signed-out' || mailbox.error.code === 'no-access') ? (
                <Button size="sm" className="mt-2" onClick={() => actions.setDialog(changeDialog(mailbox))} data-part="sign-in-again">
                  <LogIn aria-hidden className="size-4" />
                  {t('studio:mailboxes.signIn.againButton', 'Sign in again as {who}', { who: mailbox.username })}
                </Button>
              ) : null}
            </>
          }
        />
      ) : null}
      {mailbox.heldBack === 'no-reader' ? (
        <Alert tone="warn" title={t('studio:mailboxes.noReader', 'No app reads this mailbox. Its mail stays in the mailbox until you choose one.')} />
      ) : mailbox.heldBack === 'backpressure' ? (
        <Alert tone="info" title={t('studio:mailboxes.backpressure', 'The app has a lot of mail to read. More is brought in as it catches up.')} />
      ) : null}

      <Card>
        <CardHeader className="items-center">
          <h2 className="text-section text-fg">{t('studio:mailboxes.connection', 'Connection')}</h2>
        </CardHeader>
        <CardBody className="flex flex-col gap-4">
          <dl className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-x-5 gap-y-3">
            {facts.map((fact) => (
              <div key={fact.key} className="min-w-0">
                <dt className="text-[10.5px] font-bold uppercase tracking-[.05em] text-fg-muted">{fact.label}</dt>
                <dd className={`mt-1 break-all text-body-sm text-fg ${fact.mono === true ? 'font-mono font-semibold' : ''}`} dir={fact.mono === true ? 'ltr' : undefined}>
                  {fact.value}
                </dd>
              </div>
            ))}
          </dl>
          {test === null ? null : (
            <p data-part="test-line" className="text-caption text-fg-muted">
              {test}
            </p>
          )}
          <div className="flex flex-wrap gap-2 border-t border-border pt-3">
            <Button size="sm" variant="secondary" className="max-sm:min-h-11" onClick={() => actions.setDialog(changeDialog(mailbox))} data-part="change-connection">
              {signsIn ? <LogIn aria-hidden className="size-4" /> : <Pencil aria-hidden className="size-4" />}
              {signsIn ? t('studio:mailboxes.action.signInAgain', 'Sign in again') : t('studio:mailboxes.action.change', 'Change connection')}
            </Button>
            <Button size="sm" variant="secondary" className="max-sm:min-h-11" onClick={() => actions.setDialog({ kind: 'reader', mailbox })}>
              <AppWindow aria-hidden className="size-4" />
              {t('studio:mailboxes.action.reader', 'Change app')}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              className="max-sm:min-h-11"
              disabled={!list.data.sending}
              title={list.data.sending ? undefined : t('studio:mailboxes.test.needsSending', 'Set up sending in Email settings first.')}
              onClick={() => void actions.test(mailbox).then(refresh)}
            >
              <Send aria-hidden className="size-4" />
              {t('studio:mailboxes.action.test', 'Send a test')}
            </Button>
            <Button size="sm" variant="ghost" className="ms-auto text-danger max-sm:min-h-11" onClick={() => actions.setDialog({ kind: 'remove', mailbox })}>
              <Trash2 aria-hidden className="size-4" />
              {t('studio:mailboxes.action.remove', 'Remove')}
            </Button>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader className="items-center">
          <ChartColumn aria-hidden className="size-4 text-fg-muted" />
          <h2 className="text-section text-fg">{t('studio:mailboxes.day.title', 'The last 24 hours')}</h2>
        </CardHeader>
        <CardBody>
          <DayChart hours={hours} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader className="flex-col gap-1">
          <h2 className="text-section text-fg">{t('studio:mailboxes.recent.title', 'What happened')}</h2>
          <p className="text-caption text-fg-muted">{t('studio:mailboxes.recent.subtitle', 'The latest messages and what became of them. The mail itself is in the app that reads it.')}</p>
        </CardHeader>
        <CardBody>
          {recent.length === 0 ? (
            <p className="text-body-sm text-fg-muted">{t('studio:mailboxes.recent.none', 'No mail has arrived since it was connected.')}</p>
          ) : (
            <ul data-part="mailbox-recent" className="divide-y divide-border">
              {recent.map((event, index) => {
                const words = eventWords(event);
                return (
                  <li key={`${event.at}-${index}`} className="flex flex-wrap items-center gap-3 py-2">
                    <span className="w-40 shrink-0 font-mono text-caption text-fg-muted">{when(event.at)}</span>
                    <StatusPill status={event.state} tone={words.tone}>
                      {words.label}
                    </StatusPill>
                    {event.tooLarge ? <span className="text-caption text-fg-muted">{t('studio:mailboxes.recent.tooLarge', 'Over 25 MB: only that it arrived is kept')}</span> : null}
                    {event.reason === null ? null : (
                      <code dir="ltr" className="font-mono text-caption text-fg-muted">
                        {event.reason}
                      </code>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </CardBody>
      </Card>

      <p className="text-caption text-fg-muted">{t('studio:mailboxes.straight', 'Replies sent straight from a mailbox, outside Adminium, do not appear here or in any app.')}</p>
      {actions.dialogs(list.data)}
    </PageSurface>
  );
}
