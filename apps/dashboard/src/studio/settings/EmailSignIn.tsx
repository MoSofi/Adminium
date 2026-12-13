// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Email (SMTP) → "Sign in with Microsoft / Google": this server's own mail
 * (password resets, receipts, every app's mail) going out through a sign-in
 * instead of a password. Its own sign-in, which asks only to send, through the
 * app saved under Settings → Mailboxes (`apps/server/src/email/mailbox/send-grant.ts`).
 *
 * The provider's page opens in a new tab; this one asks how it ended until it
 * has, then reloads the card. The tab the provider sends back to lands on
 * Email settings and says so ({@link EmailSignInReturn}).
 */
import { LoaderCircle, LogIn, ShieldCheck, TriangleAlert } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Alert, Button } from '@adminium/ui';

import { ApiError } from '../../app/api.js';
import { t } from '../../i18n/t.js';
import { when } from '../mailboxes/mailboxWords.js';
import { MicrosoftSmtpNotice } from './MicrosoftSmtpNotice.js';
import { emailSignInStatus, startEmailSignIn, type EmailSignInView } from './workspaceApi.js';

type Provider = 'microsoft' | 'google';

const ASK_EVERY_MS = 2000;

const providerName = (provider: Provider): string => (provider === 'microsoft' ? 'Microsoft' : 'Google');

/** Why a sign-in to send did not take, in words. */
function outcomeWords(outcome: string): string {
  switch (outcome) {
    case 'missing-permission':
      return t('studio:settingsHub.email.signIn.missingPermission', 'The permission to send mail was not given. Sign in again and leave every box ticked.');
    case 'declined':
      return t('studio:settingsHub.email.signIn.declined', 'The sign-in was cancelled. Mail goes out as before.');
    case 'app-refused':
      return t('studio:settingsHub.email.signIn.appRefused', 'The provider refused your app. Check its client ID and secret under Mailboxes.');
    case 'expired':
      return t('studio:settingsHub.email.signIn.expired', 'The sign-in took longer than 10 minutes. Start it again.');
    default:
      return t('studio:settingsHub.email.signIn.failed', 'The sign-in could not be finished. Try again.');
  }
}

/** Why a sign-in could not start, in words. */
function startWords(error: unknown, provider: Provider): string {
  const reason = error instanceof ApiError ? (error.details as { reason?: string } | undefined)?.reason : undefined;
  if (reason === 'no-app') return t('studio:settingsHub.email.signIn.noApp', 'Register your {name} app under Mailboxes first. Sending uses the same one.', { name: providerName(provider) });
  if (reason === 'no-callback') return t('studio:settingsHub.email.signIn.noCallback', 'This server’s public address cannot take {name}’s answer. Mailboxes shows what it needs.', { name: providerName(provider) });
  if (reason === 'network-off') return t('studio:settingsHub.email.signIn.networkOff', 'Network features are off on this server, so it cannot reach {name}.', { name: providerName(provider) });
  return t('studio:settingsHub.email.signIn.startFailed', 'The sign-in could not be started. Try again.');
}

export interface EmailSignInProps {
  signIn: EmailSignInView | null;
  /** The providers whose app is saved under Mailboxes. */
  apps: readonly Provider[];
  /** The account to suggest at the provider: the username saved. */
  hint: string | null;
  /** The saved mail server signs in to Microsoft 365 with a password: the warning, with its way out. */
  microsoft365?: boolean | undefined;
  disabled?: boolean | undefined;
  /** A sign-in ended well: the card reads Email settings again. */
  onSignedIn(): void;
  onOpenMailboxes(): void;
}

export function EmailSignIn({ signIn, apps, hint, microsoft365 = false, disabled = false, onSignedIn, onOpenMailboxes }: EmailSignInProps): ReactNode {
  const [started, setStarted] = useState<{ id: string; provider: Provider } | null>(null);
  const [busy, setBusy] = useState<Provider | null>(null);
  const [trouble, setTrouble] = useState<{ words: string; mailboxes: boolean } | null>(null);
  const [done, setDone] = useState<string | null>(null);

  // While the provider's page is open: ask how it ended, until it has.
  useEffect(() => {
    if (started === null) return;
    let stopped = false;
    const timer = window.setInterval(() => {
      void (async () => {
        try {
          const status = await emailSignInStatus(started.id);
          if (stopped || status.state !== 'ended') return;
          stopped = true;
          window.clearInterval(timer);
          setStarted(null);
          if (status.outcome === 'connected') {
            setDone(status.signedInAs);
            onSignedIn();
          } else setTrouble({ words: outcomeWords(status.outcome ?? 'failed'), mailboxes: status.outcome === 'app-refused' });
        } catch {
          // The next ask tries again.
        }
      })();
    }, ASK_EVERY_MS);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [started, onSignedIn]);

  const start = async (provider: Provider): Promise<void> => {
    setBusy(provider);
    setTrouble(null);
    setDone(null);
    try {
      const account = signIn?.account ?? hint ?? '';
      const next = await startEmailSignIn({ provider, ...(account.includes('@') ? { address: account } : {}) });
      window.open(next.authorizeUrl, '_blank', 'noopener,noreferrer');
      setStarted({ id: next.id, provider });
    } catch (error) {
      const reason = error instanceof ApiError ? (error.details as { reason?: string } | undefined)?.reason : undefined;
      setTrouble({ words: startWords(error, provider), mailboxes: reason === 'no-app' || reason === 'no-callback' });
    } finally {
      setBusy(null);
    }
  };

  const order: Provider[] = ['microsoft', 'google'];
  const button = (provider: Provider, again: boolean) => (
    <Button
      key={provider}
      variant={again || order[0] === provider ? 'primary' : 'secondary'}
      size="sm"
      disabled={disabled || busy !== null || started !== null}
      onClick={() => void start(provider)}
    >
      {busy === provider ? <LoaderCircle aria-hidden className="size-4 animate-spin" /> : <LogIn aria-hidden className="size-4" />}
      {again
        ? t('studio:settingsHub.email.signIn.again', 'Sign in again')
        : t('studio:settingsHub.email.signIn.with', 'Sign in with {name}', { name: providerName(provider) })}
    </Button>
  );

  return (
    <>
      {signIn === null && microsoft365 ? <MicrosoftSmtpNotice signIn={button('microsoft', false)} /> : null}
    <div data-part="email-sign-in" className="mb-4 rounded-md border border-border bg-surface-2 p-3">
      {signIn === null ? (
        <>
          <div className="text-body-sm font-bold text-fg">{t('studio:settingsHub.email.signIn.heading', 'Sign in instead of a password')}</div>
          <p className="mt-0.5 text-caption text-fg-muted">
            {t(
              'studio:settingsHub.email.signIn.body',
              'Microsoft 365 and Gmail can send this server’s mail through a sign-in that may only send. No password is kept, and Microsoft’s switch-off of password sending does not reach it.',
            )}
          </p>
          {apps.length > 0 ? (
            <p className="mt-1 text-caption text-fg-muted">
              {t('studio:settingsHub.email.signIn.appSaved', 'You already registered a {name} app for your mailboxes. Sending can use the same one.', {
                name: apps.map(providerName).join(' / '),
              })}
            </p>
          ) : null}
          <div className="mt-3 flex flex-wrap gap-2">{order.filter((provider) => !(microsoft365 && provider === 'microsoft')).map((provider) => button(provider, false))}</div>
        </>
      ) : (
        <>
          <div className="flex items-start gap-2">
            <ShieldCheck aria-hidden className="mt-px size-4 shrink-0 text-pos" />
            <div className="min-w-0 flex-1">
              <div className="text-body-sm font-bold text-fg">
                {t('studio:settingsHub.email.signIn.sendsAs', 'Mail goes out as {account}, signed in with {name}', { account: signIn.account, name: providerName(signIn.provider) })}
              </div>
              <p className="mt-0.5 text-caption text-fg-muted">
                {t('studio:settingsHub.email.signIn.sendsAsBody', 'The sign-in may only send mail. No password is kept. Saving a password below replaces it.')}
              </p>
              {signIn.signInEndsAt === null ? null : (
                <p className="mt-0.5 text-caption text-fg-muted">
                  {t('studio:settingsHub.email.signIn.ends', '{name} ends this sign-in by itself on {at}. Sign in again before then.', { name: providerName(signIn.provider), at: when(signIn.signInEndsAt) })}
                </p>
              )}
            </div>
          </div>
          {signIn.error === null ? null : (
            <Alert
              className="mt-3"
              tone="warn"
              icon={<TriangleAlert aria-hidden />}
              title={t('studio:settingsHub.email.signIn.stoppedTitle', 'Mail from this server is not going out')}
              body={t('studio:settingsHub.email.signIn.stoppedBody', 'The sign-in of {account} has ended or was refused. Mail that could not go is tried again for a while. Sign in again as {account}.', { account: signIn.account })}
            />
          )}
          <div className="mt-3 flex flex-wrap gap-2">{button(signIn.provider, true)}</div>
        </>
      )}
      {started === null ? null : (
        <p role="status" className="mt-2 flex items-center gap-2 text-caption text-fg-muted">
          <LoaderCircle aria-hidden className="size-3.5 animate-spin" />
          {t('studio:settingsHub.email.signIn.waiting', 'Finish signing in on the {name} page that opened.', { name: providerName(started.provider) })}
        </p>
      )}
      {done === null ? null : (
        <p role="status" className="mt-2 text-caption text-pos">
          {t('studio:settingsHub.email.signIn.done', 'Signed in. Mail now goes out as {who}.', { who: done })}
        </p>
      )}
      {trouble === null ? null : (
        <p role="alert" className="mt-2 text-caption text-danger">
          {trouble.words}{' '}
          {trouble.mailboxes ? (
            <Button variant="link" size="sm" onClick={onOpenMailboxes}>
              {t('studio:settingsHub.email.mailboxesLink', 'Mailboxes')}
            </Button>
          ) : null}
        </p>
      )}
    </div>
    </>
  );
}

/** The tab the provider sends back to: it says how it ended. The tab that started shows the rest. */
export function EmailSignInReturn(): ReactNode {
  const [outcome] = useState(() => new URLSearchParams(window.location.search).get('signIn'));
  if (outcome === null) return null;
  const good = outcome === 'connected';
  return (
    <Alert
      className="mb-4"
      tone={good ? 'pos' : 'warn'}
      role="status"
      data-part="email-sign-in-return"
      title={good ? t('studio:settingsHub.email.signIn.returnGood', 'Signed in. Mail now goes out through it.') : t('studio:settingsHub.email.signIn.returnOther', 'The sign-in did not finish.')}
      body={good ? t('studio:settingsHub.email.signIn.returnBody', 'You can close this tab.') : outcomeWords(outcome)}
    />
  );
}
