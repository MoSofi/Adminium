// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What the list of mailboxes and one mailbox's page share: the app that reads
 * a mailbox, by name; the last test's sentence; and the dialogs both open
 * (connect, change, choose the app, remove) with "Send a test".
 */
import { useQueryClient } from '@tanstack/react-query';
import { AppWindow, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Alert, Button, Modal, ModalBody, ModalFooter, ModalHeader, RadioCard, RadioGroup } from '@adminium/ui';

import { ApiError } from '../../app/api.js';
import { t } from '../../i18n/t.js';
import { ConnectMailbox } from './ConnectMailbox.js';
import { SignInMailbox } from './SignInMailbox.js';
import { MAILBOXES_QUERY_KEY, removeMailbox, setMailboxReader, testMailbox, type Mailbox, type MailboxesList, type MailboxProvider, type MailboxReader } from './mailboxesApi.js';
import { when } from './mailboxWords.js';

export interface MailboxesPageProps {
  /** One mailbox's page, or the list. */
  mailboxId?: string | undefined;
  onOpenMailbox: (id: string | null) => void;
  /** The mail server's own settings (sending), on the settings hub. */
  onOpenEmailSettings: () => void;
}

/** The app that reads it, by name, or what happens without one. */
export function readerName(list: Pick<MailboxesList, 'readers'>, reader: string | null): string {
  if (reader === null) return t('studio:mailboxes.reader.none', 'No app yet');
  return list.readers.find((one) => one.key === reader)?.name ?? reader;
}

/** Whose checks its mail's senders are judged by, in one line for the mailbox's facts. */
export function senderCheckLine(mailbox: Pick<Mailbox, 'way' | 'senderCheck'>): string {
  const check = mailbox.senderCheck;
  if (mailbox.way === 'microsoft') return t('studio:mailboxes.senderCheck.microsoft', 'Done by Microsoft 365, for mail from outside your organisation');
  if (mailbox.way === 'google') return t('studio:mailboxes.senderCheck.google', 'Done by Gmail');
  if (check?.state === 'found' && check.server !== null) return t('studio:mailboxes.senderCheck.found', 'Done by {server}', { server: check.server });
  if (check?.state === 'none') return t('studio:mailboxes.senderCheck.none', 'This mail server adds none, so senders are not confirmed.');
  if (check?.state === 'no-dmarc') return t('studio:mailboxes.senderCheck.noDmarc', 'This mail server gives no DMARC verdict, so senders are not confirmed.');
  if (check === null || check === undefined) return t('studio:mailboxes.senderCheck.unknown', 'Not known yet. Send a test to find out.');
  return t('studio:mailboxes.senderCheck.unclear', 'The last test was unclear, so senders are not confirmed.');
}

/** What the last "Send a test" found, in one sentence. */
export function testLine(mailbox: Mailbox, locale?: string): string | null {
  const test = mailbox.test;
  if (test === null) return null;
  switch (test.state) {
    case 'waiting':
      return t('studio:mailboxes.test.waiting', 'Test sent {at}. Waiting for it to arrive, for up to 15 minutes.', { at: when(test.sentAt, locale) });
    case 'passed':
      return t('studio:mailboxes.test.passed', 'Both test mails arrived. Replies can go to a plus-address of this mailbox.');
    case 'plus-failed':
      return t('studio:mailboxes.test.plusFailed', 'The test mail arrived, but the one sent to a plus-address did not. Replies go to the plain address.');
    case 'not-arrived':
      return t('studio:mailboxes.test.notArrived', 'No test mail arrived within 15 minutes. Check that mail sent to this address reaches the mailbox.');
  }
}

function PickReader({ mailbox, readers, onClose, onSaved }: { mailbox: Mailbox; readers: readonly MailboxReader[]; onClose: () => void; onSaved: (mailbox: Mailbox) => void }): ReactNode {
  const [choice, setChoice] = useState<string>(mailbox.reader ?? '');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const save = async (): Promise<void> => {
    setSaving(true);
    setFailed(false);
    try {
      onSaved(await setMailboxReader(mailbox.id, mailbox.revision, choice === '' ? null : choice));
      onClose();
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal open onOpenChange={(open) => (open ? undefined : onClose())} size="md">
      <ModalHeader icon={<AppWindow />} title={t('studio:mailboxes.reader.title', 'Which app reads it')} closeLabel={t('studio:mailboxes.close', 'Close')} />
      <ModalBody className="flex flex-col gap-3">
        <p className="text-body-sm text-fg-muted">{t('studio:mailboxes.reader.body', 'Mail to {address} goes to the app you pick. Other apps cannot read it.', { address: mailbox.address })}</p>
        <RadioGroup value={choice} onValueChange={setChoice} aria-label={t('studio:mailboxes.reader.title', 'Which app reads it')} className="flex flex-col gap-2">
          {readers.map((one) => (
            <RadioCard key={one.key} value={one.key} title={one.name} />
          ))}
          <RadioCard value="" title={t('studio:mailboxes.reader.noneTitle', 'No app for now')} description={t('studio:mailboxes.reader.noneBody', 'Keep it connected. Mail waits in the mailbox until an app reads it.')} />
        </RadioGroup>
        {readers.length === 0 ? <p className="text-caption text-fg-muted">{t('studio:mailboxes.reader.noApps', 'No installed app reads mail yet. When one does, it is listed here.')}</p> : null}
        {failed ? <Alert tone="danger" role="alert" title={t('studio:mailboxes.saveFailed', 'This could not be saved. Try again.')} /> : null}
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>
          {t('studio:mailboxes.cancel', 'Cancel')}
        </Button>
        <Button onClick={() => void save()} disabled={saving}>
          {t('studio:mailboxes.reader.save', 'Save')}
        </Button>
      </ModalFooter>
    </Modal>
  );
}

function RemoveMailbox({ mailbox, reader, onClose, onRemoved }: { mailbox: Mailbox; reader: string; onClose: () => void; onRemoved: () => void }): ReactNode {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const remove = async (): Promise<void> => {
    setBusy(true);
    setFailed(false);
    try {
      await removeMailbox(mailbox.id);
      onRemoved();
      onClose();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onOpenChange={(open) => (open ? undefined : onClose())} size="md" role="alertdialog">
      <ModalHeader icon={<Trash2 />} tone="danger" title={t('studio:mailboxes.remove.title', 'Remove {address}?', { address: mailbox.address })} closeLabel={t('studio:mailboxes.close', 'Close')} />
      <ModalBody className="flex flex-col gap-4">
        <section>
          <h3 className="text-body-sm font-bold text-fg">{t('studio:mailboxes.remove.stops', 'What stops')}</h3>
          <ul className="mt-1 list-disc ps-5 text-body-sm text-fg-muted">
            <li>{t('studio:mailboxes.remove.stops1', 'Adminium stops reading {address}, and forgets its password.', { address: mailbox.address })}</li>
            <li>{t('studio:mailboxes.remove.stops2', 'No new mail from it reaches {app}.', { app: reader })}</li>
          </ul>
        </section>
        <section>
          <h3 className="text-body-sm font-bold text-fg">{t('studio:mailboxes.remove.stays', 'What stays')}</h3>
          <ul className="mt-1 list-disc ps-5 text-body-sm text-fg-muted">
            <li>{t('studio:mailboxes.remove.stays1', 'Every message stays in the mailbox. Nothing in it is changed.')}</li>
            <li>{t('studio:mailboxes.remove.stays2', 'Mail an app already read stays in that app.')}</li>
          </ul>
        </section>
        {failed ? <Alert tone="danger" role="alert" title={t('studio:mailboxes.remove.failed', 'It could not be removed. Try again.')} /> : null}
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>
          {t('studio:mailboxes.cancel', 'Cancel')}
        </Button>
        <Button variant="destructive" onClick={() => void remove()} disabled={busy} data-part="remove-confirm">
          {t('studio:mailboxes.remove.confirm', 'Remove mailbox')}
        </Button>
      </ModalFooter>
    </Modal>
  );
}

/** The dialogs a page opens: shared by the list and one mailbox's page. */
export type MailboxDialog =
  | { kind: 'connect' }
  | { kind: 'change'; mailbox: Mailbox }
  | { kind: 'reader'; mailbox: Mailbox }
  | { kind: 'remove'; mailbox: Mailbox }
  /** Sign in with Microsoft or Google: a new mailbox, or one signed in again. */
  | { kind: 'sign-in'; provider: MailboxProvider; mailbox: Mailbox | null }
  | null;

/** How a mailbox is changed: over IMAP its connection, with Microsoft or Google a sign-in again. */
export function changeDialog(mailbox: Mailbox): Exclude<MailboxDialog, null> {
  return mailbox.way === 'microsoft' || mailbox.way === 'google' ? { kind: 'sign-in', provider: mailbox.way, mailbox } : { kind: 'change', mailbox };
}

export function useMailboxActions(onRemoved: () => void, onOpenResend?: () => void) {
  const queryClient = useQueryClient();
  const [dialog, setDialog] = useState<MailboxDialog>(null);
  const [notice, setNotice] = useState<{ tone: 'pos' | 'danger'; text: string } | null>(null);
  const refresh = async (): Promise<void> => {
    await queryClient.invalidateQueries({ queryKey: MAILBOXES_QUERY_KEY });
  };
  const test = async (mailbox: Mailbox): Promise<void> => {
    setNotice(null);
    try {
      await testMailbox(mailbox.id);
      setNotice({ tone: 'pos', text: t('studio:mailboxes.test.sent', 'Two test mails are on their way to {address}. This page shows when they arrive.', { address: mailbox.address }) });
    } catch (error) {
      const reason = error instanceof ApiError ? (error.details as { reason?: string } | undefined)?.reason : undefined;
      setNotice({
        tone: 'danger',
        text:
          reason === 'sending-off'
            ? t('studio:mailboxes.test.sendingOff', 'This server sends no mail yet. Set up sending in Email settings first.')
            : t('studio:mailboxes.test.sendFailed', 'This server’s mail settings could not send the test. Check them in Email settings.'),
      });
    }
    await refresh();
  };
  const dialogs = (list: MailboxesList): ReactNode =>
    dialog === null ? null : dialog.kind === 'connect' || dialog.kind === 'change' ? (
      <ConnectMailbox
        ways={list.ways}
        editing={dialog.kind === 'change' ? dialog.mailbox : null}
        onOpenResend={onOpenResend}
        onClose={() => {
          setDialog((was) => (was === dialog ? null : was));
          void refresh();
        }}
        onConnected={(mailbox, fresh) => {
          void refresh();
          if (fresh) setDialog({ kind: 'reader', mailbox });
        }}
        onSignIn={(provider) => setDialog({ kind: 'sign-in', provider, mailbox: null })}
      />
    ) : dialog.kind === 'sign-in' ? (
      <SignInMailbox
        provider={dialog.provider}
        list={list}
        mailbox={dialog.mailbox}
        onClose={() => {
          setDialog((was) => (was === dialog ? null : was));
          void refresh();
        }}
        onConnected={(mailbox, fresh) => {
          void refresh();
          if (fresh) setDialog({ kind: 'reader', mailbox });
        }}
        onUseLogin={() => setDialog({ kind: 'connect' })}
      />
    ) : dialog.kind === 'reader' ? (
      <PickReader mailbox={dialog.mailbox} readers={list.readers} onClose={() => setDialog(null)} onSaved={() => void refresh()} />
    ) : (
      <RemoveMailbox
        mailbox={dialog.mailbox}
        reader={readerName(list, dialog.mailbox.reader)}
        onClose={() => setDialog(null)}
        onRemoved={() => {
          void refresh();
          onRemoved();
        }}
      />
    );
  return { dialog, setDialog, notice, test, refresh, dialogs };
}

/**
 * The tab a provider sent back after a sign-in. The dialog that started it
 * has the answer already; this tab only says so.
 */
export function SignInReturn(): ReactNode {
  const [outcome] = useState(() => new URLSearchParams(window.location.search).get('signIn'));
  if (outcome === null) return null;
  const good = outcome === 'connected' || outcome === 'signed-in-again';
  return (
    <Alert
      tone={good ? 'pos' : 'warn'}
      role="status"
      data-part="sign-in-return"
      title={good ? t('studio:mailboxes.signIn.returnGood', 'Signed in. You can close this tab.') : t('studio:mailboxes.signIn.returnOther', 'The sign-in did not connect a mailbox. You can close this tab.')}
      body={t('studio:mailboxes.signIn.returnBody', 'The window you started from shows what happened.')}
    />
  );
}
