// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Sign in with Microsoft or Google: register your own app (once), paste its
 * ids, sign in, connected. Also "Sign in again" for a mailbox whose sign-in
 * ended.
 *
 * The client secret lives in this component's state until it is saved, and
 * nowhere else: once saved, the server never sends it back, so the step shows
 * "Saved" and "Replace". The provider's page opens in a new tab (the desktop
 * app opens the system browser); this dialog asks the server how the sign-in
 * ended until it has.
 */
import { CircleCheck, Copy, ExternalLink, LoaderCircle, LogIn, ShieldCheck } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, Button, FormField, Input, Modal, ModalBody, ModalFooter, ModalHeader, RadioCard, RadioGroup } from '@adminium/ui';

import { ApiError } from '../../app/api.js';
import { t } from '../../i18n/t.js';
import {
  mailboxDay,
  mailboxSignInStatus,
  saveMailboxApp,
  startMailboxSignIn,
  type CallbackProblem,
  type Mailbox,
  type MailboxesList,
  type MailboxProvider,
  type SignInOutcome,
} from './mailboxesApi.js';
import { when } from './mailboxWords.js';

type Step = 'register' | 'ids' | 'sign-in' | 'waiting' | 'done';

/** How often the dialog asks how the sign-in ended. */
const ASK_EVERY_MS = 2000;

const ENTRA = 'https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade';
const GOOGLE_CLOUD = 'https://console.cloud.google.com/projectcreate';

function providerName(provider: MailboxProvider): string {
  return provider === 'microsoft' ? t('studio:mailboxes.signIn.microsoft', 'Microsoft') : t('studio:mailboxes.signIn.google', 'Google');
}

export function callbackProblemWords(problem: CallbackProblem): string {
  switch (problem) {
    case 'not-set':
      return t('studio:mailboxes.signIn.callbackNotSet', 'This server has no public address yet, so the provider cannot send you back. Set it in Settings → General, then come back.');
    case 'not-https':
      return t('studio:mailboxes.signIn.callbackNotHttps', 'This server’s address is plain http. Microsoft and Google send you back only to https, or to this computer (localhost).');
    case 'raw-ip':
      return t('studio:mailboxes.signIn.callbackRawIp', 'This server’s address is a raw IP address. Microsoft and Google send you back only to a name, like mail.example.com, or to this computer (localhost).');
    case 'local-name':
      return t('studio:mailboxes.signIn.callbackLocalName', 'This server’s address is a name only your network knows. Google sends you back only to a public name, or to this computer (localhost).');
  }
}

export function outcomeWords(outcome: SignInOutcome, signedInAs: string | null, address: string): string {
  const who = signedInAs ?? '';
  switch (outcome) {
    case 'connected':
    case 'signed-in-again':
      return t('studio:mailboxes.signIn.connectedAs', 'Connected. Signed in as {who}.', { who });
    case 'other-account':
      return t('studio:mailboxes.signIn.otherAccount', 'You signed in as {who}, not {address}. Sign in as {address}, or connect {who} as its own mailbox.', { who, address });
    case 'another-account':
      return t('studio:mailboxes.signIn.anotherAccount', 'You signed in as {who}, another account than this mailbox’s. To read that account, connect it as a new mailbox.', { who });
    case 'no-access':
      return t('studio:mailboxes.signIn.noAccess', '{who} cannot open {address}. In Exchange, give {who} Full Access to it, then sign in again.', { who, address });
    case 'missing-permission':
      return t('studio:mailboxes.signIn.missingPermission', 'The permission to read mail was not given. Sign in again and leave every box ticked.');
    case 'declined':
      return t('studio:mailboxes.signIn.declined', 'The sign-in was cancelled. Nothing was connected.');
    case 'app-refused':
      return t('studio:mailboxes.signIn.appRefused', 'The provider refused your app. Check the client ID and secret, and that the redirect address is registered exactly as shown.');
    case 'already-connected':
      return t('studio:mailboxes.signIn.alreadyConnected', '{address} was connected meanwhile.', { address });
    case 'expired':
      return t('studio:mailboxes.signIn.expired', 'The sign-in took longer than 10 minutes. Start it again.');
    case 'failed':
      return t('studio:mailboxes.signIn.failed', 'The sign-in could not be finished. Try again.');
  }
}

interface WalkItem {
  key: string;
  text: string;
  value?: string | undefined;
  chips?: readonly string[] | undefined;
  link?: { href: string; label: string } | undefined;
}

function CopyValue({ value }: { value: string }): ReactNode {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-1.5 flex items-center gap-2">
      <code dir="ltr" className="min-w-0 flex-1 break-all rounded bg-surface-2 px-2 py-1 font-mono text-caption text-fg">
        {value}
      </code>
      <Button
        size="sm"
        variant="secondary"
        aria-label={t('studio:mailboxes.signIn.copyAria', 'Copy {value}', { value })}
        onClick={() => {
          void navigator.clipboard?.writeText(value).then(() => setCopied(true));
        }}
      >
        <Copy aria-hidden className="size-3.5" />
        {copied ? t('studio:mailboxes.signIn.copied', 'Copied') : t('studio:mailboxes.signIn.copy', 'Copy')}
      </Button>
    </div>
  );
}

function walkOf(provider: MailboxProvider, callback: string): WalkItem[] {
  if (provider === 'microsoft') {
    return [
      { key: 'm1', text: t('studio:mailboxes.walk.ms1', 'In the Microsoft Entra admin center, open App registrations and choose New registration.'), link: { href: ENTRA, label: t('studio:mailboxes.walk.msOpen', 'Open the Entra admin center') } },
      { key: 'm2', text: t('studio:mailboxes.walk.ms2', 'Name it something you’ll recognise. People see this name when they sign in.') },
      {
        key: 'm3',
        text: t('studio:mailboxes.walk.ms3', 'Supported account types: for Microsoft 365, choose “Accounts in this organizational directory only”. For an Outlook.com mailbox, choose “Personal Microsoft accounts only”.'),
      },
      { key: 'm4', text: t('studio:mailboxes.walk.ms4', 'Redirect URI: choose “Web” and paste this address exactly.'), value: callback },
      {
        key: 'm5',
        text: t('studio:mailboxes.walk.ms5', 'Under API permissions, add these Microsoft Graph delegated permissions. Mail.Read.Shared is needed only to read a shared mailbox.'),
        chips: ['Mail.Read', 'Mail.Read.Shared', 'offline_access', 'User.Read'],
      },
      { key: 'm6', text: t('studio:mailboxes.walk.ms6', 'Under Certificates & secrets, create a client secret and copy its Value. Microsoft shows it only once. Note when it ends: you paste a new one here before then.') },
    ];
  }
  return [
    { key: 'g1', text: t('studio:mailboxes.walk.g1', 'In Google Cloud console, create a project for this.'), link: { href: GOOGLE_CLOUD, label: t('studio:mailboxes.walk.gOpen', 'Open Google Cloud console') } },
    { key: 'g2', text: t('studio:mailboxes.walk.g2', 'Under APIs & Services, enable the Gmail API.') },
    {
      key: 'g3',
      text: t(
        'studio:mailboxes.walk.g3',
        'Open Google Auth platform and set up the consent screen. For Audience, choose Internal for your Google Workspace organisation: no Google review is needed. External works for any Google account, but while the app is in Testing, Google ends each sign-in after 7 days.',
      ),
    },
    { key: 'g4', text: t('studio:mailboxes.walk.g4', 'Under Data access, add this scope:'), chips: ['https://www.googleapis.com/auth/gmail.readonly'] },
    { key: 'g5', text: t('studio:mailboxes.walk.g5', 'Under Clients, create an OAuth client of type “Web application” and add this redirect URI:'), value: callback },
    { key: 'g6', text: t('studio:mailboxes.walk.g6', 'Copy the Client ID and Client secret for the next step.') },
  ];
}

function consentOf(provider: MailboxProvider, shared: boolean): [string, string][] {
  if (provider === 'google') return [['gmail.readonly', t('studio:mailboxes.consent.gmail', 'View your email messages and settings')]];
  return [
    shared ? ['Mail.Read.Shared', t('studio:mailboxes.consent.readShared', 'Read mail you can open, including shared mailboxes')] : ['Mail.Read', t('studio:mailboxes.consent.read', 'Read your mail')],
    ['offline_access', t('studio:mailboxes.consent.offline', 'Keep the access you gave it')],
    ['User.Read', t('studio:mailboxes.consent.user', 'Sign you in and read your profile')],
  ];
}

export function SignInMailbox({
  provider,
  list,
  mailbox,
  onClose,
  onConnected,
  onUseLogin,
}: {
  provider: MailboxProvider;
  list: Pick<MailboxesList, 'apps' | 'callback'>;
  /** A mailbox signed in again, or null to connect a new one. */
  mailbox: Mailbox | null;
  onClose: () => void;
  /** Connected. `fresh`: a new mailbox, whose app is chosen next. */
  onConnected: (mailbox: Mailbox, fresh: boolean) => void;
  /** Google: a personal account connects with Mailbox login instead. */
  onUseLogin?: (() => void) | undefined;
}): ReactNode {
  const app = list.apps.find((one) => one.provider === provider) ?? null;
  const problem = list.callback.problems[provider];
  const callback = list.callback.uri ?? '';
  const [step, setStep] = useState<Step>(app?.saved === true ? 'sign-in' : 'register');
  const [audience, setAudience] = useState<'work' | 'personal'>(app?.audience === 'personal' ? 'personal' : 'work');
  const [clientId, setClientId] = useState(app?.clientId ?? '');
  const [tenant, setTenant] = useState(app?.tenant ?? '');
  const [secret, setSecret] = useState('');
  const [replacing, setReplacing] = useState(app?.secretSaved !== true);
  const [address, setAddress] = useState(mailbox?.address ?? '');
  const [shared, setShared] = useState(mailbox?.shared ?? false);
  const [errors, setErrors] = useState<{ clientId?: string | undefined; tenant?: string | undefined; secret?: string | undefined; address?: string | undefined }>({});
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<string | null>(null);
  const [started, setStarted] = useState<{ id: string; authorizeUrl: string } | null>(null);
  const [ended, setEnded] = useState<{ mailbox: Mailbox; signedInAs: string | null; signInEndsAt: number | null } | null>(null);
  const savedSecret = useRef(app?.secretSaved === true);
  const name = providerName(provider);

  // While the provider's page is open: ask how it ended, until it has.
  useEffect(() => {
    if (step !== 'waiting' || started === null) return;
    let stopped = false;
    const timer = window.setInterval(() => {
      void (async () => {
        try {
          const status = await mailboxSignInStatus(started.id);
          if (stopped || status.state !== 'ended') return;
          stopped = true;
          window.clearInterval(timer);
          if ((status.outcome === 'connected' || status.outcome === 'signed-in-again') && status.mailboxId !== null) {
            const day = await mailboxDay(status.mailboxId);
            setEnded({ mailbox: day.mailbox, signedInAs: status.signedInAs, signInEndsAt: status.signInEndsAt });
            setStep('done');
            return;
          }
          setTrouble(outcomeWords(status.outcome ?? 'failed', status.signedInAs, mailbox?.address ?? address.trim().toLowerCase()));
          setStep('sign-in');
        } catch {
          // The next ask tries again.
        }
      })();
    }, ASK_EVERY_MS);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [step, started, mailbox, address]);

  const saveApp = async (): Promise<void> => {
    const found: typeof errors = {};
    if (clientId.trim() === '') found.clientId = t('studio:mailboxes.ids.clientIdError', 'Paste the client ID.');
    if (provider === 'microsoft' && audience === 'work' && tenant.trim() === '') found.tenant = t('studio:mailboxes.ids.tenantError', 'Paste the directory (tenant) ID.');
    if (replacing && secret.trim() === '') found.secret = t('studio:mailboxes.ids.secretError', 'Paste the client secret.');
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    setTrouble(null);
    try {
      await saveMailboxApp(provider, {
        clientId: clientId.trim(),
        ...(replacing ? { clientSecret: secret.trim() } : {}),
        ...(provider === 'microsoft' ? { audience, tenant: audience === 'work' ? tenant.trim() : null } : {}),
      });
      setSecret('');
      setReplacing(false);
      savedSecret.current = true;
      setStep('sign-in');
    } catch (error) {
      const field = error instanceof ApiError ? (error.details as { field?: string } | undefined)?.field : undefined;
      if (field === 'clientId') setErrors({ clientId: error instanceof ApiError ? error.message : undefined });
      else if (field === 'tenant') setErrors({ tenant: error instanceof ApiError ? error.message : undefined });
      else setTrouble(t('studio:mailboxes.saveFailed', 'This could not be saved. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  const signIn = async (): Promise<void> => {
    if (mailbox === null && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address.trim())) {
      setErrors({ address: t('studio:mailboxes.form.addressError', 'Enter one e-mail address, like help@example.com.') });
      return;
    }
    setErrors({});
    setBusy(true);
    setTrouble(null);
    try {
      const next = await startMailboxSignIn(mailbox === null ? { provider, address: address.trim(), ...(provider === 'microsoft' && shared ? { shared: true } : {}) } : { provider, mailboxId: mailbox.id });
      setStarted(next);
      window.open(next.authorizeUrl, '_blank', 'noopener,noreferrer');
      setStep('waiting');
    } catch (error) {
      setTrouble(
        error instanceof ApiError && error.status === 409 && (error.details as { reason?: string } | undefined)?.reason === undefined
          ? t('studio:mailboxes.form.taken', 'That address is already connected.')
          : t('studio:mailboxes.signIn.startFailed', 'The sign-in could not be started. Try again.'),
      );
    } finally {
      setBusy(false);
    }
  };

  const close = (): void => {
    setSecret('');
    if (step === 'done' && ended !== null) onConnected(ended.mailbox, mailbox === null);
    onClose();
  };

  const title =
    mailbox !== null
      ? t('studio:mailboxes.signIn.againTitle', 'Sign in again to {address}', { address: mailbox.address })
      : provider === 'microsoft'
        ? t('studio:mailboxes.signIn.msTitle', 'Sign in with Microsoft')
        : t('studio:mailboxes.signIn.googleTitle', 'Sign in with Google');
  const stepNumber = { register: 1, ids: 2, 'sign-in': 3, waiting: 3, done: 4 }[step];

  return (
    <Modal open onOpenChange={(open) => (open ? undefined : close())} size="lg">
      <ModalHeader
        icon={<LogIn />}
        title={title}
        subtitle={mailbox === null ? t('studio:mailboxes.signIn.stepOf', 'Step {n} of 4', { n: stepNumber }) : t('studio:mailboxes.form.subtitle', 'Adminium only reads. Nothing in the mailbox is changed.')}
        closeLabel={t('studio:mailboxes.close', 'Close')}
      />
      <ModalBody className="flex flex-col gap-4">
        {problem !== null && step !== 'done' ? <Alert tone="danger" role="alert" data-part="callback-problem" title={t('studio:mailboxes.signIn.cannotTitle', 'Signing in can’t work on this address yet')} body={callbackProblemWords(problem)} /> : null}

        {step === 'register' ? (
          <div data-part="walk-register" className="flex flex-col gap-3">
            <p className="text-body-sm text-fg-muted">
              {provider === 'microsoft'
                ? t('studio:mailboxes.walk.msIntro', 'Mail is read through an app you register in your own Microsoft tenant. You do this once; every Microsoft mailbox can use it.')
                : t('studio:mailboxes.walk.gIntro', 'Mail is read through a project you create in your own Google Cloud account. You do this once; every mailbox in your organisation can use it.')}
            </p>
            <ol className="flex flex-col gap-3">
              {walkOf(provider, callback).map((item, index) => (
                <li key={item.key} className="flex gap-3">
                  <span aria-hidden className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-surface-2 font-mono text-caption font-semibold text-fg">
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1 text-body-sm text-fg">
                    <div>{item.text}</div>
                    {item.value !== undefined && item.value !== '' ? <CopyValue value={item.value} /> : null}
                    {item.chips === undefined ? null : (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {item.chips.map((chip) => (
                          <code key={chip} dir="ltr" className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-caption text-fg">
                            {chip}
                          </code>
                        ))}
                      </div>
                    )}
                    {item.link === undefined ? null : (
                      <a href={item.link.href} target="_blank" rel="noopener noreferrer" className="mt-1.5 inline-flex items-center gap-1 text-body-sm font-semibold text-accent hover:underline">
                        {item.link.label}
                        <ExternalLink aria-hidden className="size-3.5" />
                      </a>
                    )}
                  </div>
                </li>
              ))}
            </ol>
            <p className="flex items-start gap-2 text-caption text-fg-muted">
              <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0" />
              <span>
                {provider === 'microsoft'
                  ? t('studio:mailboxes.walk.msOwn', 'This app lives in your Microsoft tenant. Adminium the company hosts nothing for it and never sees your mail.')
                  : t('studio:mailboxes.walk.gOwn', 'This project lives in your Google Cloud account. Adminium the company hosts nothing for it and never sees your mail.')}
              </span>
            </p>
            {provider === 'google' && onUseLogin !== undefined ? (
              <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3">
                <div className="min-w-0">
                  <h3 className="text-body-sm font-bold text-fg">{t('studio:mailboxes.walk.personalTitle', 'A personal Gmail account?')}</h3>
                  <p className="text-caption text-fg-muted">{t('studio:mailboxes.walk.personalBody', 'You don’t need any of this. Turn on 2-Step Verification, create an app password, and connect with Mailbox login.')}</p>
                </div>
                <Button variant="secondary" size="sm" onClick={onUseLogin}>
                  {t('studio:mailboxes.walk.useLogin', 'Use Mailbox login instead')}
                </Button>
              </section>
            ) : null}
          </div>
        ) : null}

        {step === 'ids' ? (
          <div data-part="walk-ids" className="flex flex-col gap-3">
            <p className="text-body-sm text-fg-muted">
              {provider === 'microsoft' ? t('studio:mailboxes.ids.msIntro', 'Paste what you copied from your app registration.') : t('studio:mailboxes.ids.gIntro', 'Paste what you copied from your OAuth client.')}
            </p>
            {provider === 'microsoft' ? (
              <RadioGroup value={audience} onValueChange={(value) => setAudience(value === 'personal' ? 'personal' : 'work')} aria-label={t('studio:mailboxes.ids.audience', 'Which accounts sign in')} className="flex flex-col gap-2">
                <RadioCard value="work" title={t('studio:mailboxes.ids.work', 'Work or school (Microsoft 365)')} description={t('studio:mailboxes.ids.workBody', 'Signs in through your organisation’s directory.')} />
                <RadioCard value="personal" title={t('studio:mailboxes.ids.personal', 'Personal (Outlook.com, Hotmail)')} description={t('studio:mailboxes.ids.personalBody', 'Signs in with a personal Microsoft account. No directory to paste.')} />
              </RadioGroup>
            ) : null}
            <FormField label={provider === 'microsoft' ? t('studio:mailboxes.ids.msClient', 'Application (client) ID') : t('studio:mailboxes.ids.gClient', 'Client ID')} helper={provider === 'microsoft' ? t('studio:mailboxes.ids.msClientHint', 'On the app’s Overview page.') : t('studio:mailboxes.ids.gClientHint', 'Under Clients, on the client you created.')} error={errors.clientId}>
              <Input autoComplete="off" spellCheck={false} dir="ltr" className="font-mono" value={clientId} onChange={(event) => setClientId(event.target.value)} />
            </FormField>
            {provider === 'microsoft' && audience === 'work' ? (
              <FormField label={t('studio:mailboxes.ids.tenant', 'Directory (tenant) ID')} helper={t('studio:mailboxes.ids.tenantHint', 'Also on the app’s Overview page.')} error={errors.tenant}>
                <Input autoComplete="off" spellCheck={false} dir="ltr" className="font-mono" value={tenant} onChange={(event) => setTenant(event.target.value)} />
              </FormField>
            ) : null}
            {replacing ? (
              <FormField
                label={provider === 'microsoft' ? t('studio:mailboxes.ids.msSecret', 'Client secret Value') : t('studio:mailboxes.ids.gSecret', 'Client secret')}
                helper={provider === 'microsoft' ? t('studio:mailboxes.ids.msSecretHint', 'The Value, not the Secret ID.') : t('studio:mailboxes.ids.gSecretHint', 'Shown when you created the client.')}
                error={errors.secret}
              >
                <Input type="password" autoComplete="off" spellCheck={false} dir="ltr" className="font-mono" value={secret} onChange={(event) => setSecret(event.target.value)} />
              </FormField>
            ) : (
              <div data-part="secret-saved" className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2">
                <span className="flex items-center gap-2 text-body-sm text-fg">
                  <CircleCheck aria-hidden className="size-4 text-pos" />
                  {t('studio:mailboxes.ids.secretSaved', 'Client secret saved. It is never shown again.')}
                </span>
                <Button size="sm" variant="secondary" onClick={() => setReplacing(true)}>
                  {t('studio:mailboxes.ids.replace', 'Replace')}
                </Button>
              </div>
            )}
            <p className="text-caption text-fg-muted">{t('studio:mailboxes.ids.sealed', 'Saved encrypted on this server. The secret is never shown again.')}</p>
          </div>
        ) : null}

        {step === 'sign-in' || step === 'waiting' ? (
          <div data-part="walk-sign-in" className="flex flex-col gap-3">
            <p className="text-body-sm text-fg-muted">
              {t('studio:mailboxes.signIn.intro', 'A {provider} page opens in a new tab. Sign in as someone who can open the mailbox. Adminium keeps the access until you remove the mailbox or the sign-in ends.', { provider: name })}
            </p>
            {mailbox === null ? (
              <fieldset disabled={step === 'waiting'} className="contents">
                <FormField label={t('studio:mailboxes.form.address', 'Email address')} error={errors.address}>
                  <Input type="email" autoComplete="off" spellCheck={false} dir="ltr" className="font-mono" value={address} onChange={(event) => setAddress(event.target.value)} />
                </FormField>
                {provider === 'microsoft' && audience === 'work' ? (
                  <RadioGroup value={shared ? 'shared' : 'own'} onValueChange={(value) => setShared(value === 'shared')} aria-label={t('studio:mailboxes.signIn.which', 'Which mailbox should Adminium read?')} className="flex flex-col gap-2">
                    <RadioCard value="own" title={t('studio:mailboxes.signIn.own', 'This address’s own mailbox')} description={t('studio:mailboxes.signIn.ownBody', 'Sign in as this address.')} />
                    <RadioCard
                      value="shared"
                      title={t('studio:mailboxes.signIn.shared', 'A shared mailbox')}
                      description={t('studio:mailboxes.signIn.sharedBody', 'Sign in as yourself; you need Full Access to it in Exchange. Adminium reads it with your sign-in, so it stops if you leave or lose access.')}
                    />
                  </RadioGroup>
                ) : null}
              </fieldset>
            ) : (
              <p className="text-body-sm text-fg">{t('studio:mailboxes.signIn.againBody', 'Sign in as {who}, the account this mailbox was connected with. Another account is another mailbox.', { who: mailbox.username })}</p>
            )}
            <section>
              <h3 className="text-body-sm font-bold text-fg">{t('studio:mailboxes.consent.head', '{provider} will ask you to let your app:', { provider: name })}</h3>
              <ul className="mt-1.5 flex flex-col gap-1">
                {consentOf(provider, shared).map(([scope, words]) => (
                  <li key={scope} className="flex items-center gap-2 text-body-sm text-fg">
                    <CircleCheck aria-hidden className="size-4 shrink-0 text-pos" />
                    <span className="min-w-0 flex-1">{words}</span>
                    <code dir="ltr" className="font-mono text-caption text-fg-muted">
                      {scope}
                    </code>
                  </li>
                ))}
              </ul>
            </section>
            <p className="text-caption text-fg-muted">{t('studio:mailboxes.consent.readOnly', 'Read only. Adminium can’t send, move or delete anything with this access.')}</p>
            {step === 'waiting' && started !== null ? (
              <div data-part="waiting" role="status" className="flex flex-wrap items-center gap-2 rounded-lg bg-surface-2 px-3 py-2 text-body-sm text-fg">
                <LoaderCircle aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
                <span className="min-w-0 flex-1">{t('studio:mailboxes.signIn.waiting', 'Waiting for you to sign in. Finish in the tab that opened; this updates by itself.')}</span>
                <a href={started.authorizeUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-accent hover:underline">
                  {t('studio:mailboxes.signIn.openAgain', 'Open the sign-in page')}
                </a>
              </div>
            ) : null}
            {app?.saved === true && mailbox === null && step === 'sign-in' ? (
              <Button variant="link" className="self-start" onClick={() => setStep('ids')}>
                {t('studio:mailboxes.signIn.changeApp', 'Change your app’s details')}
              </Button>
            ) : null}
          </div>
        ) : null}

        {trouble === null ? null : <Alert tone="danger" role="alert" data-part="sign-in-trouble" title={trouble} />}

        {step === 'done' && ended !== null ? (
          <>
            <Alert
              tone="pos"
              role="status"
              data-part="signed-in"
              title={outcomeWords('connected', ended.signedInAs, ended.mailbox.address)}
              body={
                mailbox === null
                  ? t('studio:mailboxes.test.fromNow', 'Mail from now on is read. What is already in the mailbox stays there, and nothing in it was changed. Next, choose which app reads it.')
                  : t('studio:mailboxes.signIn.againDone', 'Reading goes on from where it stopped. Mail that waited comes in, oldest first.')
              }
            />
            {ended.signInEndsAt === null ? null : (
              <Alert
                tone="warn"
                data-part="sign-in-ends"
                title={t('studio:mailboxes.signIn.endsTitle', 'Google ends this sign-in on {at}', { at: when(ended.signInEndsAt) })}
                body={t('studio:mailboxes.signIn.endsBody', 'Your app is in Testing, so Google ends each sign-in after 7 days. Publish it, or set its audience to Internal, then sign in again.')}
              />
            )}
          </>
        ) : null}
      </ModalBody>
      <ModalFooter>
        {step === 'register' ? (
          <>
            <Button variant="secondary" onClick={close}>
              {t('studio:mailboxes.cancel', 'Cancel')}
            </Button>
            <Button onClick={() => setStep('ids')} disabled={problem !== null}>
              {t('studio:mailboxes.signIn.registered', 'I’ve registered it')}
            </Button>
          </>
        ) : step === 'ids' ? (
          <>
            <Button variant="secondary" onClick={() => setStep('register')}>
              {t('studio:mailboxes.signIn.back', 'Back')}
            </Button>
            <Button onClick={() => void saveApp()} disabled={busy} data-part="save-app">
              {t('studio:mailboxes.ids.save', 'Save and continue')}
            </Button>
          </>
        ) : step === 'done' ? (
          <Button onClick={close}>{mailbox === null ? t('studio:mailboxes.test.chooseApp', 'Choose which app reads it') : t('studio:mailboxes.done', 'Done')}</Button>
        ) : (
          <>
            <Button variant="secondary" onClick={close}>
              {t('studio:mailboxes.cancel', 'Cancel')}
            </Button>
            <Button onClick={() => void signIn()} disabled={busy || step === 'waiting' || problem !== null} data-part="sign-in">
              <LogIn aria-hidden className="size-4" />
              {step === 'waiting' ? t('studio:mailboxes.signIn.waitingButton', 'Waiting…') : provider === 'microsoft' ? t('studio:mailboxes.signIn.msButton', 'Sign in with Microsoft') : t('studio:mailboxes.signIn.googleButton', 'Sign in with Google')}
            </Button>
          </>
        )}
      </ModalFooter>
    </Modal>
  );
}
