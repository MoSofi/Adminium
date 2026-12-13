// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Settings → Mailboxes → Resend (`/settings/mailboxes/resend`): mail a Resend
 * account receives, read into Adminium.
 *
 * In order: paste a Resend API key; give the address Resend receives at; have
 * the usual support address forward to it (Gmail's confirmation code shows up
 * here, because the new address has no inbox anyone can open); choose the app
 * that reads it. Each step waits for the one before.
 *
 * The address and the mail belong to the owner's own Resend account: Resend
 * receives and keeps it (for 30 days), and Adminium reads it through Resend's
 * API. On a server Resend can reach, Resend says the moment mail arrives; on
 * any other, Adminium asks once a minute.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, AtSign, Check, Copy, KeyRound, MailWarning, Trash2 } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { Alert, Button, Card, ChoiceChips, FormField, Input, Modal, ModalBody, ModalFooter, ModalHeader, Select, StatusPill } from '@adminium/ui';

import { t } from '../../i18n/t.js';
import { PageActions } from '../../shell/PageActionsProvider.js';
import { PageSurface } from '../../shell/PageSurface.js';
import { readerName } from './mailboxActions.js';
import { MAILBOXES_QUERY_KEY } from './mailboxesApi.js';
import { wayReason, when } from './mailboxWords.js';
import {
  connectResend,
  registerResendWebhook,
  removeResend,
  replaceResendKey,
  RESEND_QUERY_KEY,
  resendQuery,
  setResendAddress,
  setResendReader,
  type ResendAccount,
  type ResendErrorCode,
  type ResendHealth,
  type ResendState,
  type ResendWebhookState,
} from './resendApi.js';

type HealthTone = 'pos' | 'info' | 'warn' | 'danger' | 'neutral';

export function resendHealthWords(health: ResendHealth): { label: string; tone: HealthTone } {
  switch (health) {
    case 'healthy':
      return { label: t('studio:mailboxes.health.healthy', 'Healthy'), tone: 'pos' };
    case 'catching-up':
      return { label: t('studio:mailboxes.health.catchingUp', 'Catching up'), tone: 'info' };
    case 'held-back':
      return { label: t('studio:mailboxes.health.heldBack', 'Waiting for the app'), tone: 'info' };
    case 'waiting-for-app':
      return { label: t('studio:mailboxes.health.noApp', 'No app reads it'), tone: 'warn' };
    case 'window-closing':
      return { label: t('studio:mailboxes.resend.health.window', 'Mail waiting too long'), tone: 'warn' };
    case 'failing':
      return { label: t('studio:mailboxes.health.failing', 'Not receiving mail'), tone: 'danger' };
    case 'off':
      return { label: t('studio:mailboxes.health.off', 'Off on this server'), tone: 'neutral' };
  }
}

/** Why Resend refused, or why reading stopped, in one sentence. */
export function resendFailure(code: ResendErrorCode): string {
  switch (code) {
    case 'auth':
      return t('studio:mailboxes.resend.fail.auth', 'Resend does not accept this key. Check it in Resend under API Keys, or create a new one.');
    case 'sending-only':
      return t('studio:mailboxes.resend.fail.sendingOnly', 'This key may only send mail. Create one with full access, so Adminium can read what Resend receives.');
    case 'rate-limited':
      return t('studio:mailboxes.resend.fail.rateLimited', 'Resend asked Adminium to slow down. It tries again in a minute.');
    case 'quota':
      return t('studio:mailboxes.resend.fail.quota', 'Your Resend account reached its quota. Mail waits at Resend until the quota allows it again.');
    case 'above-quota':
      return t('studio:mailboxes.resend.fail.aboveQuota', 'Resend received a mail over your quota and keeps no content for it.');
    case 'window':
      return t('studio:mailboxes.resend.fail.window', 'Resend no longer keeps mail that old.');
    case 'not-found':
      return t('studio:mailboxes.resend.fail.notFound', 'Resend could not find a mail it listed. Adminium tries it again in a minute.');
    case 'too-large':
      return t('studio:mailboxes.resend.fail.tooLarge', 'A mail was too large to bring in whole.');
    case 'unavailable':
      return t('studio:mailboxes.resend.fail.unavailable', 'Resend is not answering right now. Adminium tries again in a minute.');
    case 'network':
      return t('studio:mailboxes.resend.fail.network', 'This server could not reach Resend.');
    case 'answer':
      return t('studio:mailboxes.resend.fail.answer', 'Resend answered in a way Adminium does not understand.');
    case 'too-many':
      return t('studio:mailboxes.resend.fail.tooMany', 'More mail arrived at once than Adminium can list in order. It keeps trying, a part at a time.');
  }
}

function webhookLine(account: ResendAccount, reachable: boolean): string {
  if (account.webhook === 'registered') return t('studio:mailboxes.resend.webhook.on', 'Resend tells Adminium the moment mail arrives. Adminium also checks every minute.');
  if (!reachable) return t('studio:mailboxes.resend.webhook.unreachable', 'Resend cannot reach this server, so Adminium checks for new mail every minute. Nothing is missed.');
  return t('studio:mailboxes.resend.webhook.failed', 'Resend could not be set up to tell Adminium when mail arrives, so Adminium checks every minute. Nothing is missed.');
}

function webhookNotice(state: ResendWebhookState): string | null {
  if (state === 'registered') return null;
  return state === 'not-reachable'
    ? t('studio:mailboxes.resend.webhook.unreachable', 'Resend cannot reach this server, so Adminium checks for new mail every minute. Nothing is missed.')
    : t('studio:mailboxes.resend.webhook.failed', 'Resend could not be set up to tell Adminium when mail arrives, so Adminium checks every minute. Nothing is missed.');
}

function CopyButton({ value, label }: { value: string; label: string }): ReactNode {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      size="sm"
      variant="secondary"
      aria-label={label}
      onClick={() =>
        void navigator.clipboard?.writeText(value).then(
          () => setCopied(true),
          () => undefined,
        )
      }
    >
      {copied ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
      {copied ? t('studio:mailboxes.resend.copied', 'Copied') : t('studio:mailboxes.resend.copy', 'Copy')}
    </Button>
  );
}

function Step({ n, title, done, children }: { n: number; title: string; done: boolean; children: ReactNode }): ReactNode {
  const id = useId();
  return (
    <Card role="region" aria-labelledby={id} data-part={`resend-step-${String(n)}`} className="flex flex-col gap-3">
      <div className="flex items-center gap-2.5">
        <span aria-hidden className={`grid size-6 place-items-center rounded-full font-mono text-[12px] font-bold ${done ? 'bg-pos-soft text-pos' : 'bg-surface-2 text-fg-muted'}`}>
          {done ? <Check className="size-3.5" /> : n}
        </span>
        <h3 id={id} className="text-body font-bold text-fg">
          {title}
        </h3>
      </div>
      {children}
    </Card>
  );
}

const FORWARD_TABS = ['gmail', 'ms', 'other'] as const;
type ForwardTab = (typeof FORWARD_TABS)[number];

function forwardSteps(tab: ForwardTab): string[] {
  switch (tab) {
    case 'gmail':
      return [
        t('studio:mailboxes.resend.fwd.gmail1', 'In Gmail, open Settings › See all settings › Forwarding and POP/IMAP.'),
        t('studio:mailboxes.resend.fwd.gmail2', 'Choose Add a forwarding address and paste the Resend address.'),
        t('studio:mailboxes.resend.fwd.gmail3', 'Gmail sends a confirmation code to that address. It shows up here, below, within a minute.'),
        t('studio:mailboxes.resend.fwd.gmail4', 'Paste the code in Gmail, then choose “Forward a copy of incoming mail” and keep Gmail’s copy in the inbox.'),
      ];
    case 'ms':
      return [
        t('studio:mailboxes.resend.fwd.ms1', 'In Outlook on the web, open Settings › Mail › Forwarding.'),
        t('studio:mailboxes.resend.fwd.ms2', 'Turn on forwarding and paste the Resend address.'),
        t('studio:mailboxes.resend.fwd.ms3', 'Tick “Keep a copy of forwarded messages”, then save.'),
        t('studio:mailboxes.resend.fwd.ms4', 'If forwarding is refused, your Microsoft 365 admin needs to allow forwarding to outside addresses.'),
      ];
    case 'other':
      return [
        t('studio:mailboxes.resend.fwd.other1', 'In your mail host’s settings, add a rule that forwards a copy of each message to the Resend address.'),
        t('studio:mailboxes.resend.fwd.other2', 'Keep a copy in the original mailbox.'),
        t('studio:mailboxes.resend.fwd.other3', 'Send yourself a mail at your usual address, and check that it shows up here as the last message.'),
      ];
  }
}

function KeyStep({ state, onDone }: { state: ResendState; onDone: (notice: string | null) => void }): ReactNode {
  const account = state.account;
  const [editing, setEditing] = useState(account === null);
  const [key, setKey] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async (): Promise<void> => {
    const plain = key.trim();
    if (!/^re_[A-Za-z0-9_-]{8,}$/.test(plain)) {
      setError(t('studio:mailboxes.resend.key.invalid', 'That is not a Resend API key. It starts with re_.'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = account === null ? await connectResend(plain) : await replaceResendKey(account.revision, plain);
      if (!result.connected) {
        setError(resendFailure(result.failure));
        return;
      }
      setKey('');
      setEditing(false);
      onDone(webhookNotice(result.webhook));
    } catch {
      setError(t('studio:mailboxes.saveFailed', 'This could not be saved. Try again.'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Step n={1} title={t('studio:mailboxes.resend.key.title', 'Paste your Resend API key')} done={account !== null && !editing}>
      {account !== null && !editing ? (
        <div className="flex flex-wrap items-center gap-3">
          <KeyRound aria-hidden className="size-4 text-fg-muted" />
          <span className="min-w-0 flex-1 text-body-sm text-fg">
            {t('studio:mailboxes.resend.key.saved', 'Key saved, ending in {hint}. Resend keys are never shown again.', { hint: account.keyHint })}
          </span>
          <Button size="sm" variant="secondary" onClick={() => setEditing(true)} data-part="resend-replace-key">
            {t('studio:mailboxes.resend.key.replace', 'Replace')}
          </Button>
        </div>
      ) : (
        <form
          className="flex flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <FormField
            label={t('studio:mailboxes.resend.key.label', 'API key')}
            error={error ?? undefined}
            helper={t('studio:mailboxes.resend.key.help', 'Create one in Resend under API Keys, with full access so Adminium can read what Resend receives. Stored encrypted on this server.')}
          >
            <Input dir="ltr" type="password" autoComplete="off" spellCheck={false} className="font-mono" placeholder="re_…" value={key} onChange={(event) => setKey(event.target.value)} disabled={!state.available || busy} />
          </FormField>
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={!state.available || busy || key.trim() === ''} data-part="resend-save-key">
              {t('studio:mailboxes.resend.key.save', 'Save key')}
            </Button>
            {account !== null ? (
              <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
                {t('studio:mailboxes.cancel', 'Cancel')}
              </Button>
            ) : null}
          </div>
        </form>
      )}
    </Step>
  );
}

function AddressStep({ account, onSaved }: { account: ResendAccount | null; onSaved: () => void }): ReactNode {
  const [address, setAddress] = useState(account?.address ?? '');
  const [editing, setEditing] = useState(account?.address == null);
  const [error, setError] = useState<string | null>(null);
  const save = async (): Promise<void> => {
    if (account === null) return;
    setError(null);
    try {
      await setResendAddress(account.revision, address.trim());
      setEditing(false);
      onSaved();
    } catch {
      setError(t('studio:mailboxes.resend.address.invalid', 'That is not one plain e-mail address.'));
    }
  };
  return (
    <Step n={2} title={t('studio:mailboxes.resend.address.title', 'Your Resend address')} done={account?.address != null && !editing}>
      {account === null ? (
        <p className="text-body-sm text-fg-muted">{t('studio:mailboxes.resend.address.waits', 'Appears here once the key is saved.')}</p>
      ) : account.address !== null && !editing ? (
        <div className="flex flex-wrap items-center gap-2">
          <code dir="ltr" data-part="resend-address" className="min-w-0 break-all rounded-md bg-surface-2 px-2.5 py-1.5 font-mono text-[13px] font-semibold text-fg">
            {account.address}
          </code>
          <CopyButton value={account.address} label={t('studio:mailboxes.resend.address.copy', 'Copy the Resend address')} />
          <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
            {t('studio:mailboxes.resend.address.change', 'Change')}
          </Button>
        </div>
      ) : (
        <form
          className="flex flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <FormField
            label={t('studio:mailboxes.resend.address.label', 'Address')}
            error={error ?? undefined}
            helper={t('studio:mailboxes.resend.address.help', 'In Resend, open Emails › Receiving and copy the address that ends in .resend.app, or one at a domain you set up for receiving there.')}
          >
            <Input dir="ltr" type="email" autoComplete="off" spellCheck={false} className="font-mono" placeholder="…@….resend.app" value={address} onChange={(event) => setAddress(event.target.value)} />
          </FormField>
          <div>
            <Button type="submit" size="sm" disabled={address.trim() === ''} data-part="resend-save-address">
              {t('studio:mailboxes.resend.address.save', 'Save address')}
            </Button>
          </div>
        </form>
      )}
      <p className="text-caption text-fg-muted">
        {t('studio:mailboxes.resend.address.note', 'Mail sent here comes to Adminium. The address belongs to your Resend account: Resend receives the mail and keeps it for 30 days. There are no DNS records to add.')}
      </p>
    </Step>
  );
}

function ForwardStep({ account }: { account: ResendAccount | null }): ReactNode {
  const [tab, setTab] = useState<ForwardTab>('gmail');
  const tabLabel = (one: ForwardTab): string =>
    one === 'gmail' ? t('studio:mailboxes.resend.fwd.gmail', 'Gmail') : one === 'ms' ? t('studio:mailboxes.resend.fwd.ms', 'Microsoft 365') : t('studio:mailboxes.resend.fwd.other', 'Other');
  const ready = account?.address != null;
  return (
    <Step n={3} title={t('studio:mailboxes.resend.fwd.title', 'Forward your support mail here')} done={ready && account.lastMessageAt !== null}>
      <p className="text-body-sm text-fg-muted">{t('studio:mailboxes.resend.fwd.body', 'Keep your usual address. Have its mail host forward a copy of each message to the Resend address.')}</p>
      <ChoiceChips aria-label={t('studio:mailboxes.resend.fwd.where', 'Where your support mail is')} options={FORWARD_TABS.map((one) => ({ value: one, label: tabLabel(one) }))} value={tab} onValueChange={(value) => (value === null ? undefined : setTab(value as ForwardTab))} />
      <ol className="list-decimal ps-5 text-body-sm leading-relaxed text-fg">
        {forwardSteps(tab).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ol>
      {tab === 'gmail' && account?.gmailCode != null ? (
        <section data-part="resend-gmail-code" className="flex flex-col gap-2 rounded-md bg-surface-2 p-3">
          <div className="flex flex-wrap items-baseline gap-2">
            <h4 className="text-body-sm font-bold text-fg">{t('studio:mailboxes.resend.code.title', 'Gmail’s confirmation code arrived here')}</h4>
            <span className="font-mono text-caption text-fg-muted">{when(account.gmailCode.at)}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <code dir="ltr" className="rounded-md bg-surface px-2.5 py-1.5 font-mono text-[15px] font-bold tracking-wider text-fg">
              {account.gmailCode.code}
            </code>
            <CopyButton value={account.gmailCode.code} label={t('studio:mailboxes.resend.code.copy', 'Copy the confirmation code')} />
          </div>
          <p className="text-caption text-fg-muted">
            {t(
              'studio:mailboxes.resend.code.why',
              'Gmail sends this to the new address to prove you own it. That address belongs to your Resend account and has no inbox, so Adminium shows the code here. It is forgotten once forwarded mail arrives, or after a day.',
            )}
          </p>
        </section>
      ) : null}
      <p className="text-caption text-fg-muted">
        {t(
          'studio:mailboxes.resend.fwd.held',
          'Forwarding can make some real mail fail the sender check, so now and then a genuine mail may land in Held mail. Gmail does not forward what it marks as spam.',
        )}
      </p>
    </Step>
  );
}

function ReaderStep({ state, onSaved }: { state: ResendState; onSaved: () => void }): ReactNode {
  const account = state.account;
  const [choice, setChoice] = useState(account?.reader ?? '');
  const [failed, setFailed] = useState(false);
  const save = async (): Promise<void> => {
    if (account === null) return;
    setFailed(false);
    try {
      await setResendReader(account.revision, choice === '' ? null : choice);
      onSaved();
    } catch {
      setFailed(true);
    }
  };
  return (
    <Step n={4} title={t('studio:mailboxes.resend.reader.title', 'Choose the app that reads it')} done={account?.reader != null}>
      {account === null ? (
        <p className="text-body-sm text-fg-muted">{t('studio:mailboxes.resend.reader.waits', 'Once the key is saved.')}</p>
      ) : state.readers.length === 0 ? (
        <p className="text-body-sm text-fg-muted">{t('studio:mailboxes.reader.noApps', 'No installed app reads mail yet. When one does, it is listed here.')}</p>
      ) : (
        <div className="flex flex-wrap items-end gap-2">
          <FormField label={t('studio:mailboxes.resend.reader.label', 'Read by')}>
            <Select value={choice} onChange={(event) => setChoice(event.target.value)} data-part="resend-reader">
              <option value="">{t('studio:mailboxes.reader.none', 'No app yet')}</option>
              {state.readers.map((one) => (
                <option key={one.key} value={one.key}>
                  {one.name}
                </option>
              ))}
            </Select>
          </FormField>
          <Button size="sm" onClick={() => void save()} disabled={choice === (account.reader ?? '')} data-part="resend-save-reader">
            {t('studio:mailboxes.reader.save', 'Save')}
          </Button>
        </div>
      )}
      <p className="text-caption text-fg-muted">{t('studio:mailboxes.resend.reader.note', 'Until an app reads it, mail waits at Resend. Mail is read from the moment the key is saved: what Resend received before stays there.')}</p>
      {failed ? <Alert tone="danger" role="alert" title={t('studio:mailboxes.saveFailed', 'This could not be saved. Try again.')} /> : null}
    </Step>
  );
}

function Status({ state, onRetry }: { state: ResendState; onRetry: () => void }): ReactNode {
  const account = state.account;
  if (account === null) return null;
  const health = resendHealthWords(account.health);
  return (
    <Card data-part="resend-status" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="min-w-0 flex-1 text-section text-fg">{t('studio:mailboxes.resend.status', 'Receiving')}</h2>
        <StatusPill status={account.health} tone={health.tone}>
          {health.label}
        </StatusPill>
      </div>
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-x-5 gap-y-3">
        <div>
          <dt className="text-[10.5px] font-bold uppercase tracking-[.05em] text-fg-muted">{t('studio:mailboxes.fact.last', 'Last message')}</dt>
          <dd className="mt-1 font-mono text-body-sm font-semibold text-fg">{account.lastMessageAt === null ? t('studio:mailboxes.fact.none', 'None yet') : when(account.lastMessageAt)}</dd>
        </div>
        <div>
          <dt className="text-[10.5px] font-bold uppercase tracking-[.05em] text-fg-muted">{t('studio:mailboxes.fact.reader', 'Read by')}</dt>
          <dd className="mt-1 text-body-sm text-fg">{readerName(state, account.reader)}</dd>
        </div>
        <div>
          <dt className="text-[10.5px] font-bold uppercase tracking-[.05em] text-fg-muted">{t('studio:mailboxes.fact.since', 'Mail read since')}</dt>
          <dd className="mt-1 font-mono text-body-sm font-semibold text-fg">{when(account.baselineAt)}</dd>
        </div>
      </dl>
      <p className="text-caption text-fg-muted">{webhookLine(account, state.reachable)}</p>
      {account.webhook === 'none' && state.reachable ? (
        <div>
          <Button size="sm" variant="secondary" onClick={onRetry} data-part="resend-webhook-retry">
            {t('studio:mailboxes.resend.webhook.retry', 'Set it up again')}
          </Button>
        </div>
      ) : null}
      {account.error !== null && account.failingSince !== null ? <Alert tone="danger" icon={<MailWarning />} title={resendFailure(account.error.code)} body={t('studio:mailboxes.resend.waitsThere', 'Nothing is lost yet: mail waits at Resend for 30 days.')} /> : null}
      {account.keptUntil !== null && account.health === 'window-closing' ? (
        <Alert
          tone="warn"
          icon={<MailWarning />}
          data-part="resend-window"
          title={t('studio:mailboxes.resend.window.title', 'Mail has waited at Resend unread for weeks')}
          body={t('studio:mailboxes.resend.window.body', 'Resend keeps received mail for 30 days. The oldest mail waiting is gone after {at}. Choose an app to read it before then.', { at: when(account.keptUntil) })}
        />
      ) : null}
    </Card>
  );
}

function RemoveResend({ account, onClose, onRemoved }: { account: ResendAccount; onClose: () => void; onRemoved: (webhookDeleted: boolean) => void }): ReactNode {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const remove = async (): Promise<void> => {
    setBusy(true);
    setFailed(false);
    try {
      const { webhookDeleted } = await removeResend();
      onRemoved(webhookDeleted);
      onClose();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onOpenChange={(open) => (open ? undefined : onClose())} size="md" role="alertdialog">
      <ModalHeader icon={<Trash2 />} tone="danger" title={t('studio:mailboxes.resend.remove.title', 'Remove the Resend address?')} closeLabel={t('studio:mailboxes.close', 'Close')} />
      <ModalBody className="flex flex-col gap-4">
        <section>
          <h3 className="text-body-sm font-bold text-fg">{t('studio:mailboxes.remove.stops', 'What stops')}</h3>
          <ul className="mt-1 list-disc ps-5 text-body-sm text-fg-muted">
            <li>{t('studio:mailboxes.resend.remove.stops1', 'Adminium stops reading your Resend account, and forgets its key.')}</li>
            <li>{t('studio:mailboxes.resend.remove.stops2', 'Adminium deletes the webhook it set up in Resend.')}</li>
            {account.address === null ? null : <li>{t('studio:mailboxes.resend.remove.stops3', 'No new mail to {address} reaches any app.', { address: account.address })}</li>}
          </ul>
        </section>
        <section>
          <h3 className="text-body-sm font-bold text-fg">{t('studio:mailboxes.remove.stays', 'What stays')}</h3>
          <ul className="mt-1 list-disc ps-5 text-body-sm text-fg-muted">
            <li>{t('studio:mailboxes.resend.remove.stays1', 'Resend keeps the mail it received, in your Resend account, until it deletes it after 30 days.')}</li>
            <li>{t('studio:mailboxes.resend.remove.stays2', 'The key stays valid in Resend. Revoke it there under API Keys if nothing else uses it.')}</li>
            <li>{t('studio:mailboxes.resend.remove.stays3', 'Forwarding from your usual address goes on until you turn it off there.')}</li>
            <li>{t('studio:mailboxes.remove.stays2', 'Mail an app already read stays in that app.')}</li>
          </ul>
        </section>
        {failed ? <Alert tone="danger" role="alert" title={t('studio:mailboxes.remove.failed', 'It could not be removed. Try again.')} /> : null}
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>
          {t('studio:mailboxes.cancel', 'Cancel')}
        </Button>
        <Button variant="destructive" onClick={() => void remove()} disabled={busy} data-part="resend-remove-confirm">
          {t('studio:mailboxes.resend.remove.confirm', 'Remove')}
        </Button>
      </ModalFooter>
    </Modal>
  );
}

export function ResendPanel({ onBack }: { onBack: () => void }): ReactNode {
  const queryClient = useQueryClient();
  const query = useQuery(resendQuery());
  const [notice, setNotice] = useState<{ tone: 'pos' | 'info' | 'warn' | 'danger'; text: string } | null>(null);
  const [removing, setRemoving] = useState(false);
  const refresh = async (): Promise<void> => {
    await Promise.all([queryClient.invalidateQueries({ queryKey: RESEND_QUERY_KEY }), queryClient.invalidateQueries({ queryKey: MAILBOXES_QUERY_KEY, exact: true })]);
  };
  const title = t('studio:mailboxes.resend.title', 'Resend address');
  const back = (
    <Button variant="ghost" size="sm" onClick={onBack}>
      <ArrowLeft aria-hidden className="size-4 rtl:-scale-x-100" />
      {t('studio:mailboxes.back', 'All mailboxes')}
    </Button>
  );
  const state = query.data;
  if (state === undefined) {
    return (
      <PageSurface width="page" className="flex flex-col gap-4">
        <PageActions title={title}>{back}</PageActions>
        {query.isError ? <Alert tone="danger" title={t('studio:mailboxes.loadFailed', 'The mailboxes could not be read. Reload the page.')} /> : null}
      </PageSurface>
    );
  }
  const account = state.account;
  return (
    <PageSurface width="page" className="flex flex-col gap-4">
      <PageActions title={title} subtitle={t('studio:mailboxes.resend.subtitle', 'A new address you forward mail to. Resend receives it, and Adminium reads it from there.')}>
        {back}
      </PageActions>
      {state.reason === null ? null : <Alert tone="info" data-part="resend-off" icon={<AtSign />} title={t('studio:mailboxes.resend.off', 'Resend is unavailable on this server.')} body={wayReason(state.reason)} />}
      {notice === null ? null : <Alert tone={notice.tone} role={notice.tone === 'danger' ? 'alert' : 'status'} title={notice.text} />}
      <Status
        state={state}
        onRetry={() =>
          void registerResendWebhook().then(
            async (result) => {
              setNotice(result.webhook === 'registered' ? { tone: 'pos', text: t('studio:mailboxes.resend.webhook.on', 'Resend tells Adminium the moment mail arrives. Adminium also checks every minute.') } : { tone: 'info', text: webhookNotice(result.webhook) ?? '' });
              await refresh();
            },
            () => setNotice({ tone: 'danger', text: t('studio:mailboxes.saveFailed', 'This could not be saved. Try again.') }),
          )
        }
      />
      <KeyStep
        key={account?.id ?? 'none'}
        state={state}
        onDone={(text) => {
          setNotice(text === null ? null : { tone: 'info', text });
          void refresh();
        }}
      />
      <AddressStep key={`${account?.id ?? 'none'}-${account?.address ?? ''}`} account={account} onSaved={() => void refresh()} />
      <ForwardStep account={account} />
      <ReaderStep key={`${account?.id ?? 'none'}-${account?.reader ?? ''}`} state={state} onSaved={() => void refresh()} />
      {account === null ? null : (
        <div>
          <Button variant="ghost" size="sm" className="text-danger" onClick={() => setRemoving(true)} data-part="resend-remove">
            <Trash2 aria-hidden className="size-4" />
            {t('studio:mailboxes.resend.remove.action', 'Remove the Resend address')}
          </Button>
        </div>
      )}
      {removing && account !== null ? (
        <RemoveResend
          account={account}
          onClose={() => setRemoving(false)}
          onRemoved={(webhookDeleted) => {
            setNotice(
              webhookDeleted
                ? { tone: 'pos', text: t('studio:mailboxes.resend.removed', 'Removed. Adminium no longer reads your Resend account.') }
                : { tone: 'warn', text: t('studio:mailboxes.resend.removedHook', 'Removed, but Resend could not be asked to delete its webhook. Delete it in Resend under Webhooks.') },
            );
            void refresh();
          }}
        />
      ) : null}
    </PageSurface>
  );
}
