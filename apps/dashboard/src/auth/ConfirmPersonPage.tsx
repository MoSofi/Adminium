// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `/account/confirm-person/$token`: an account that already exists is asked
 * whether a staff record at their workplace is theirs.
 *
 * With the other token screens and outside the dashboard's shell, because the
 * person answering may be somebody who only ever opens their app's screens.
 *
 * NOTHING HAPPENS ON OPENING THE PAGE: a mail scanner or a preview may load the
 * link. And it says nothing of WHOSE record it is, to anybody. The token proves
 * nothing until the signed-in holder of the right account presses the button,
 * so this page names no person, row or app, and an expired, used, replaced or
 * somebody else's link all read the same.
 */
import { useMutation, useQuery } from '@tanstack/react-query';
import { useParams, useRouter } from '@tanstack/react-router';
import { Alert, Button } from '@adminium/ui';

import { ApiError, api } from '../app/api.js';
import type { SessionUser } from '../app/bootstrap.js';
import { useCommonWords } from '../i18n/commonWords.js';
import { t } from '../i18n/t.js';
import { AuthScreenLayout } from './AuthScreenLayout.js';
import { logout } from './authApi.js';

/** Who is signed in here, if anybody. A 401 is an answer, not a failure. */
async function signedIn(): Promise<SessionUser | null> {
  try {
    return (await api.get<{ data: { user: SessionUser } }>('/api/v1/auth/session')).data.user;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

export function ConfirmPersonPage() {
  // These words load with the screen, not with the first paint (the `confirmPerson` group of `common`).
  useCommonWords();
  const router = useRouter();
  const { token } = useParams({ from: '/account/confirm-person/$token' });
  const session = useQuery({ queryKey: ['auth', 'session', 'confirm-person'], queryFn: signedIn, retry: false, staleTime: 0 });
  const confirm = useMutation({
    mutationFn: () => api.post<{ row: string }>('/api/v1/me/person-link/confirm', { token }),
    onError: (error) => {
      // Signed out meanwhile: back to asking them to sign in.
      if (error instanceof ApiError && error.status === 401) void session.refetch();
    },
  });

  const here = `/account/confirm-person/${encodeURIComponent(token)}`;
  const toSignIn = (): void => void router.navigate({ to: '/login', search: { returnTo: here } });
  const useAnother = useMutation({
    mutationFn: () => logout().catch(() => undefined),
    onSettled: () => {
      router.options.context.queryClient.clear();
      toSignIn();
    },
  });

  const status = confirm.error instanceof ApiError ? confirm.error.status : null;
  const dead = status === 410;
  const user = session.data ?? null;

  return (
    <AuthScreenLayout documentTitle={t('confirmPerson.title', 'Is this your staff record?')}>
      <div data-testid="confirm-person">
        <h1 className="text-[23px] font-extrabold tracking-[-0.02em] text-fg">
          {confirm.isSuccess ? t('confirmPerson.doneTitle', 'You are linked') : t('confirmPerson.title', 'Is this your staff record?')}
        </h1>
        {confirm.isSuccess ? (
          <>
            <Alert role="status" tone="pos" className="mt-4" title={t('confirmPerson.doneBody', 'Your staff record now belongs to this account.')} />
            <Button type="button" className="mt-5 w-full" onClick={() => void router.navigate({ to: '/' })} data-testid="confirm-person-continue">
              {t('confirmPerson.continue', 'Continue')}
            </Button>
          </>
        ) : dead ? (
          <>
            <Alert role="alert" tone="danger" className="mt-4" title={t('confirmPerson.deadTitle', 'This link doesn’t work')} body={t('confirmPerson.deadBody', 'It may have expired, already been used, been replaced by a newer one, or be meant for a different account. Ask your workplace for a new one, or sign in with a different account.')} data-testid="confirm-person-dead" />
            <Button type="button" variant="secondary" className="mt-5 w-full" loading={useAnother.isPending} onClick={() => useAnother.mutate()} data-testid="confirm-person-other">
              {t('confirmPerson.otherAccount', 'Use a different account')}
            </Button>
          </>
        ) : session.isPending ? (
          <p role="status" className="mt-2 text-[13.5px] leading-relaxed text-fg-muted">{t('confirmPerson.checking', 'Checking who is signed in…')}</p>
        ) : session.isError ? (
          <>
            <Alert role="alert" tone="danger" className="mt-4" title={t('confirmPerson.failed', 'That did not work. Try again.')} />
            <Button type="button" variant="secondary" className="mt-5 w-full" onClick={() => void session.refetch()}>
              {t('confirmPerson.retry', 'Try again')}
            </Button>
          </>
        ) : user === null ? (
          <>
            <p className="mt-2 text-[13.5px] leading-relaxed text-fg-muted">{t('confirmPerson.signedOutBody', 'Sign in with your own account to answer. Nothing changes until you do.')}</p>
            <Button type="button" className="mt-5 w-full" onClick={toSignIn} data-testid="confirm-person-sign-in">
              {t('confirmPerson.signIn', 'Sign in')}
            </Button>
          </>
        ) : (
          <>
            <p className="mt-2 text-[13.5px] leading-relaxed text-fg-muted">{t('confirmPerson.signedInBody', 'You are signed in as {name}. Saying yes links a staff record at your workplace to this account. Only do it if your workplace asked you to.', { name: user.name })}</p>
            {confirm.isError && !dead && status !== 401 ? <Alert role="alert" tone="danger" className="mt-4" title={t('confirmPerson.failed', 'That did not work. Try again.')} /> : null}
            <Button type="button" className="mt-5 w-full" loading={confirm.isPending} disabled={confirm.isPending} onClick={() => confirm.mutate()} data-testid="confirm-person-yes">
              {t('confirmPerson.confirm', 'Yes, this is me')}
            </Button>
            <Button type="button" variant="ghost" className="mt-2 w-full" loading={useAnother.isPending} onClick={() => useAnother.mutate()} data-testid="confirm-person-other">
              {t('confirmPerson.otherAccount', 'Use a different account')}
            </Button>
          </>
        )}
      </div>
    </AuthScreenLayout>
  );
}
