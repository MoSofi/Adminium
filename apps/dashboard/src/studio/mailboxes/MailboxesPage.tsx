// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Settings → Mailboxes (`/settings/mailboxes`, and one mailbox at
 * `/settings/mailboxes/$id`): how customer mail reaches Adminium.
 *
 * A mailbox is read from the moment it is connected: what is already in it
 * stays there, and nothing in it is ever changed. An app the owner picks reads
 * its mail; until one does, the mail waits in the mailbox. Replies sent
 * straight from the mailbox, outside Adminium, are never seen here.
 *
 * Under `settings.manage`, the right the mail server's own settings are under:
 * a mailbox's password is a server-wide secret. Anyone else reads who may.
 */
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { Activity, AppWindow, ArrowDownToLine, ArrowRight, Lock, LogIn, MailPlus, MailWarning, Send, Server, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { Alert, Button, Card, IconTile, StatusPill } from '@adminium/ui';

import { bootstrapQuery, holdsSystemAction } from '../../app/bootstrap.js';
import { t } from '../../i18n/t.js';
import { PageActions } from '../../shell/PageActionsProvider.js';
import { PageSurface } from '../../shell/PageSurface.js';
import { changeDialog, readerName, SignInReturn, testLine, useMailboxActions, type MailboxesPageProps } from './mailboxActions.js';
import { MailboxDetail } from './MailboxDetail.js';
import { RESEND_PAGE_ID, ResendCard } from './ResendCard.js';
import { ResendPanel } from './ResendPanel.js';
import { mailboxesQuery, type Mailbox, type MailboxesList } from './mailboxesApi.js';
import { failureTitle, healthWords, wayName, wayReason, wayWho, when } from './mailboxWords.js';

function InOutNote({ onOpenEmailSettings }: { onOpenEmailSettings: () => void }): ReactNode {
  return (
    <Card className="flex flex-wrap items-center gap-3 py-3">
      <ArrowDownToLine aria-hidden className="size-4 text-fg-muted" />
      <p className="min-w-0 flex-1 basis-60 text-body-sm text-fg-muted">
        <b className="text-fg">{t('studio:mailboxes.inOut.in', 'Mailboxes bring mail in.')}</b> {t('studio:mailboxes.inOut.out', 'Sending mail out is a separate setting.')}
      </p>
      <Button variant="ghost" size="sm" onClick={onOpenEmailSettings} data-part="email-settings">
        {t('studio:mailboxes.inOut.link', 'Email settings')}
        <ArrowRight aria-hidden className="size-4 rtl:-scale-x-100" />
      </Button>
    </Card>
  );
}

function MailboxCard({ mailbox, list, onOpen, actions }: { mailbox: Mailbox; list: MailboxesList; onOpen: () => void; actions: ReturnType<typeof useMailboxActions> }): ReactNode {
  const health = healthWords(mailbox.health);
  const facts: { key: string; label: string; value: string; mono?: boolean }[] = [
    { key: 'last', label: t('studio:mailboxes.fact.last', 'Last message'), value: mailbox.lastMessageAt === null ? t('studio:mailboxes.fact.none', 'None yet') : when(mailbox.lastMessageAt), mono: mailbox.lastMessageAt !== null },
    { key: 'reader', label: t('studio:mailboxes.fact.reader', 'Read by'), value: readerName(list, mailbox.reader) },
    mailbox.error === null
      ? { key: 'since', label: t('studio:mailboxes.fact.since', 'Mail read since'), value: when(mailbox.baselineAt), mono: true }
      : { key: 'error', label: t('studio:mailboxes.fact.error', 'Last error'), value: failureTitle(mailbox.error.code) },
  ];
  const test = testLine(mailbox);
  return (
    <Card data-part="mailbox-card" data-mailbox={mailbox.address} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-3">
        <IconTile tone="accent" size="md" icon={<Server />} />
        <div className="min-w-0 flex-1 basis-52">
          <h3 className="break-all font-mono text-[14px] font-semibold text-fg [unicode-bidi:isolate]">{mailbox.address}</h3>
          <p className="mt-0.5 text-caption text-fg-muted">
            {mailbox.way === 'imap'
              ? t('studio:mailboxes.way.imapLong', 'Mailbox login (IMAP)')
              : t('studio:mailboxes.way.signedInAs', '{way} · signed in as {who}', { way: wayName(mailbox.way), who: mailbox.username })}
          </p>
        </div>
        <StatusPill status={mailbox.health} tone={health.tone}>
          {health.label}
        </StatusPill>
      </div>
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-x-5 gap-y-3">
        {facts.map((fact) => (
          <div key={fact.key} className="min-w-0">
            <dt className="text-[10.5px] font-bold uppercase tracking-[.05em] text-fg-muted">{fact.label}</dt>
            <dd className={`mt-1 text-body-sm text-fg ${fact.mono === true ? 'font-mono font-semibold' : ''}`}>{fact.value}</dd>
          </div>
        ))}
      </dl>
      {test === null ? null : (
        <p data-part="test-line" className="text-caption text-fg-muted">
          {test}
        </p>
      )}
      <div className="flex flex-wrap gap-2 border-t border-border pt-3">
        {mailbox.error?.code === 'signed-out' ? (
          <Button size="sm" className="max-sm:min-h-11" onClick={() => actions.setDialog(changeDialog(mailbox))} data-part="sign-in-again">
            <LogIn aria-hidden className="size-4" />
            {t('studio:mailboxes.action.signInAgain', 'Sign in again')}
          </Button>
        ) : null}
        {mailbox.reader === null ? (
          <Button size="sm" className="max-sm:min-h-11" onClick={() => actions.setDialog({ kind: 'reader', mailbox })}>
            <AppWindow aria-hidden className="size-4" />
            {t('studio:mailboxes.action.chooseApp', 'Choose an app')}
          </Button>
        ) : null}
        <Button
          size="sm"
          variant="secondary"
          className="max-sm:min-h-11"
          disabled={!list.sending}
          title={list.sending ? undefined : t('studio:mailboxes.test.needsSending', 'Set up sending in Email settings first.')}
          aria-label={t('studio:mailboxes.action.testFor', 'Send a test to {address}', { address: mailbox.address })}
          onClick={() => void actions.test(mailbox)}
        >
          <Send aria-hidden className="size-4" />
          {t('studio:mailboxes.action.test', 'Send a test')}
        </Button>
        <Button size="sm" variant="secondary" className="max-sm:min-h-11" aria-label={t('studio:mailboxes.action.detailsFor', 'Details of {address}', { address: mailbox.address })} onClick={onOpen}>
          <Activity aria-hidden className="size-4" />
          {t('studio:mailboxes.action.details', 'Details')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="ms-auto text-danger max-sm:min-h-11"
          aria-label={t('studio:mailboxes.action.removeFor', 'Remove {address}', { address: mailbox.address })}
          onClick={() => actions.setDialog({ kind: 'remove', mailbox })}
        >
          <Trash2 aria-hidden className="size-4" />
          {t('studio:mailboxes.action.remove', 'Remove')}
        </Button>
      </div>
    </Card>
  );
}

/** The mailboxes that need someone, at the top of the list. */
function Stopped({ mailboxes, onOpen }: { mailboxes: readonly Mailbox[]; onOpen: (id: string) => void }): ReactNode {
  const stopped = mailboxes.filter((one) => one.health === 'failing' || one.health === 'needs-person');
  return stopped.map((mailbox) => (
    <Alert
      key={mailbox.id}
      tone={mailbox.health === 'failing' ? 'danger' : 'warn'}
      icon={<MailWarning />}
      data-part="mailbox-stopped"
      title={t('studio:mailboxes.stopped.title', '{address} stopped receiving mail', { address: mailbox.address })}
      body={
        mailbox.paused === null && mailbox.error?.code === 'signed-out'
          ? t('studio:mailboxes.stopped.signedOut', 'The sign-in of {account}, which Adminium reads it with, has ended. Nothing is lost: mail waits in the mailbox. Sign in again as {account}.', { account: mailbox.username })
          : mailbox.paused === null
          ? t('studio:mailboxes.stopped.failing', 'Adminium cannot read it: {why}. Nothing is lost: mail waits in the mailbox until it can be read again.', {
              why: mailbox.error === null ? '' : failureTitle(mailbox.error.code),
            })
          : mailbox.paused.reason === 'gap'
            ? t('studio:mailboxes.stopped.gap', 'Nothing read it for more than a week, and mail is waiting. Bring it in, or start from now.')
            : t('studio:mailboxes.stopped.numbering', 'Its mail server renumbered every message, so reading stopped rather than take old mail for new. Choose where reading goes on.')
      }
      action={
        <Button size="sm" variant="secondary" onClick={() => onOpen(mailbox.id)}>
          {t('studio:mailboxes.stopped.open', 'Open the mailbox')}
        </Button>
      }
    />
  ));
}

function NoPermission(): ReactNode {
  return (
    <PageSurface width="page" className="flex flex-col gap-4">
      <PageActions title={t('studio:mailboxes.title', 'Mailboxes')} />
      <Card data-part="mailboxes-no-permission" className="flex flex-col items-start gap-3">
        <IconTile tone="neutral" size="md" icon={<Lock />} />
        <h2 className="text-section text-fg">{t('studio:mailboxes.noPermission.title', 'Only people who manage this server’s settings can manage mailboxes')}</h2>
        <p className="text-body-sm text-fg-muted">
          {t('studio:mailboxes.noPermission.body', 'A mailbox’s password is a secret of the whole server, so connecting, changing or removing one takes that right. Ask whoever runs this server. Your work in your apps is not affected.')}
        </p>
      </Card>
    </PageSurface>
  );
}

export type { MailboxesPageProps };

export function MailboxesPage(props: MailboxesPageProps): ReactNode {
  const { data: bootstrap } = useSuspenseQuery(bootstrapQuery());
  if (!holdsSystemAction(bootstrap, 'settings.manage')) return <NoPermission />;
  if (props.mailboxId === RESEND_PAGE_ID) return <ResendPanel onBack={() => props.onOpenMailbox(null)} />;
  return props.mailboxId === undefined ? <MailboxList {...props} /> : <MailboxDetail {...props} mailboxId={props.mailboxId} />;
}

function MailboxList({ onOpenMailbox, onOpenEmailSettings }: MailboxesPageProps): ReactNode {
  const query = useQuery(mailboxesQuery());
  const actions = useMailboxActions(() => undefined, () => onOpenMailbox(RESEND_PAGE_ID));
  const title = t('studio:mailboxes.title', 'Mailboxes');
  const subtitle = t('studio:mailboxes.subtitle', 'How mail reaches Adminium. Apps you allow read from here.');
  const list = query.data;
  if (list === undefined) {
    return (
      <PageSurface width="page" className="flex flex-col gap-4">
        <PageActions title={title} subtitle={subtitle} />
        {query.isError ? <Alert tone="danger" title={t('studio:mailboxes.loadFailed', 'The mailboxes could not be read. Reload the page.')} /> : null}
      </PageSurface>
    );
  }
  const canConnect = list.ways.some((one) => one.available);
  const off = list.ways.find((one) => one.way === 'imap' && !one.available);

  return (
    <PageSurface width="page" className="flex flex-col gap-4">
      <PageActions title={title} subtitle={subtitle}>
        {canConnect && list.mailboxes.length > 0 ? (
          <Button size="sm" onClick={() => actions.setDialog({ kind: 'connect' })} data-part="connect-mailbox">
            <MailPlus aria-hidden className="size-4" />
            {t('studio:mailboxes.connect', 'Connect a mailbox')}
          </Button>
        ) : null}
      </PageActions>

      {off?.reason == null ? null : <Alert tone="info" data-part="mailboxes-off" title={t('studio:mailboxes.off', 'Mailboxes are off on this server.')} body={wayReason(off.reason)} />}
      {actions.notice === null ? null : <Alert tone={actions.notice.tone} role={actions.notice.tone === 'danger' ? 'alert' : 'status'} title={actions.notice.text} />}
      <SignInReturn />
      <Stopped mailboxes={list.mailboxes} onOpen={onOpenMailbox} />

      {list.mailboxes.length === 0 ? (
        <Card data-part="mailboxes-empty" className="flex flex-col gap-4 p-6">
          <IconTile tone="accent" size="lg" icon={<MailPlus />} />
          <div>
            <h2 className="text-[19px] font-extrabold tracking-[-.02em] text-fg">{t('studio:mailboxes.empty.title', 'Connect a mailbox')}</h2>
            <p className="mt-1.5 max-w-[620px] text-body-sm text-fg-muted">
              {t(
                'studio:mailboxes.empty.body',
                'A mailbox is how customer mail reaches Adminium. Connect one, then choose which app reads it. Adminium only reads: nothing is deleted from the mailbox, and mail waits there while Adminium is off.',
              )}
            </p>
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(210px,1fr))] gap-3">
            {list.ways.map((one) => (
              <button
                key={one.way}
                type="button"
                data-part={`way-${one.way}`}
                disabled={!one.available}
                onClick={() => (one.way === 'resend' ? onOpenMailbox(RESEND_PAGE_ID) : actions.setDialog(one.way === 'microsoft' || one.way === 'google' ? { kind: 'sign-in', provider: one.way, mailbox: null } : { kind: 'connect' }))}
                className="flex min-h-11 flex-col items-start gap-1.5 rounded-lg border border-border bg-surface-2 p-4 text-start transition-colors hover:border-border-strong focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent-soft disabled:cursor-not-allowed disabled:opacity-70 motion-reduce:transition-none"
              >
                <span className="text-body-sm font-extrabold text-fg">{wayName(one.way)}</span>
                <span className="text-caption text-fg-muted">{one.available || one.reason === null ? (one.way === 'imap' ? t('studio:mailboxes.empty.imap', 'Any mailbox with IMAP: an address and its password.') : wayWho(one.way)) : wayReason(one.reason)}</span>
              </button>
            ))}
          </div>
          <p className="text-caption text-fg-muted">{t('studio:mailboxes.fromNow', 'Mail is read from the moment a mailbox is connected. What is already in it stays there.')}</p>
        </Card>
      ) : (
        <>
          <div className="mt-1 flex items-baseline gap-2">
            <h2 className="text-[14px] font-extrabold text-fg">{t('studio:mailboxes.connected', 'Connected')}</h2>
            <span className="font-mono text-caption font-semibold text-fg-muted">{list.mailboxes.length}</span>
          </div>
          {list.mailboxes.map((mailbox) => (
            <MailboxCard key={mailbox.id} mailbox={mailbox} list={list} onOpen={() => onOpenMailbox(mailbox.id)} actions={actions} />
          ))}
        </>
      )}

      <ResendCard onOpen={() => onOpenMailbox(RESEND_PAGE_ID)} />
      <InOutNote onOpenEmailSettings={onOpenEmailSettings} />
      <p className="text-caption text-fg-muted">{t('studio:mailboxes.straight', 'Replies sent straight from a mailbox, outside Adminium, do not appear here or in any app.')}</p>
      {actions.dialogs(list)}
    </PageSurface>
  );
}
