// SPDX-License-Identifier: MIT
/**
 * `/login` — SignInForm wired to POST /api/v1/auth/login (route map): 200 →
 * into the app (honoring `?returnTo`), 202 → stash the challenge token and
 * hand off to `/otp` (TwoFactorForm), 401/429 → inline error banner.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearch } from '@tanstack/react-router';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Button, SignInForm } from '@adminium/ui';

import { ApiError } from '../app/api.js';
import { systemInfoQuery } from '../app/capabilities.js';
import { t } from '../i18n/t.js';
import { useBranding } from '../shell/BrandMark.js';
import { addressSurface } from './addressSurface.js';
import { AuthScreenLayout } from './AuthScreenLayout.js';
import { useSignInOptions } from './signInOptions.js';
import { login, storeChallenge } from './authApi.js';
import { dashboardReturn, nextTarget } from './nextTarget.js';
import { screensOnlyLanding } from './screensLanding.js';
import { StaffHandover } from './StaffHandover.js';

const DemoAccounts = lazy(async () => ({ default: (await import('../demo/DemoAccounts.js')).DemoAccounts }));

/** The longest a sign-in waits for the browser to have let go of what it kept (ms). */
const EMPTIED_WAIT = 3_000;

/**
 * What this browser kept for use without a signal goes here: every sign-out
 * ends on this page, an app's own too, and so does a sign-in that ran out.
 * Whether anything was kept is not asked. Saves that wait stay, for whoever
 * made them.
 */
const emptied = (): Promise<unknown> =>
  Promise.race([
    import('@adminium/app-kit/offline').then((phone) => phone.emptyPhone()).catch(() => undefined),
    new Promise((resolve) => setTimeout(resolve, EMPTIED_WAIT)),
  ]);

/**
 * The same as the page opens, unless somebody is signed in: a bookmark of it
 * opened beside a page in use takes nothing from them. The server is asked,
 * and takes the name back with its no; without an answer the name stands.
 */
async function emptiedUnlessSignedIn(): Promise<void> {
  try {
    const { signedInHere } = await import('@adminium/app-kit/offline');
    if (signedInHere() !== null) {
      await fetch('/api/v1/bootstrap', { credentials: 'same-origin', cache: 'no-store' }).catch(() => undefined);
      if (signedInHere() !== null) return;
    }
  } catch {
    // Not loaded: a sign-in tries again.
    return;
  }
  await emptied();
}

export function LoginPage() {
  const router = useRouter();
  const { returnTo, next, passwordSet, why } = useSearch({ from: '/login' });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  // On an app's staff address the words are the venue's (`App Address Pages.dc.html`).
  const { surface } = useBranding();
  const [opening, setOpening] = useState<{ userName: string; appName: string | null } | null>(null);
  const queries = useQueryClient();
  // Anybody here who signs in with a name: the first field takes one.
  const { names, codes } = useSignInOptions();
  const demo = useQuery(systemInfoQuery()).data?.demo;

  useEffect(() => void emptiedUnlessSignedIn(), []);

  const finish = async (to: string | undefined, userName: string) => {
    // Once more, and waited for: another tab may have kept a page since, and what is kept from here on is this person's.
    await emptied();
    // Whether this is an app's staff address, as its branding says: waited for, when the sign-in beat it here.
    const here = await addressSurface(queries, surface);
    // A new session means every cached query is another principal's data.
    router.options.context.queryClient.clear();
    /*
     * `next` is the SURFACE gate's target: on a mapped staff domain every
     * non-reserved path is served by the SERVER as the app surface, so
     * re-entering it must be a document navigation — a client-side push would
     * paint this SPA's shell over a URL it does not own. The router's
     * validateSearch already pinned it to a path (never `//host`), and it is
     * followed only into an app's own screens (auth/nextTarget.ts).
     */
    // A `returnTo` that is an app's screens (not one of the dashboard's own) is opened the same way: pushed, the
    // dashboard would draw its own "page missing" over it until a reload.
    const target = nextTarget(next, here !== undefined) ?? nextTarget(to, here !== undefined);
    if (target !== null) {
      setOpening({ userName, appName: here?.appName ?? null });
      window.location.assign(target);
      return;
    }
    // Someone who opens only an app's screens goes straight there: the dashboard would only send them on.
    const screens = await screensOnlyLanding(queries);
    if (screens !== null) {
      setOpening({ userName, appName: here?.appName ?? null });
      window.location.assign(screens);
      return;
    }
    // `returnTo` is a runtime string — go through history, not typed links. A `next` that names one of the
    // dashboard's own screens is where the person was going, followed the same way.
    router.history.push(to ?? dashboardReturn(next, here !== undefined) ?? '/');
  };

  const signIn = (email: string, password: string, remember: boolean) => {
    setLoading(true);
    setError(null);
    login(email, password, remember)
      .then((result) => {
        if (result.kind === 'challenge') {
          storeChallenge(result.challengeToken, returnTo, next);
          // The code step is a chunk of its own (app/router.tsx). It is fetched here, under the
          // form's own spinner, so the step is drawn at once; a fetch that fails is the route's to retry.
          void import('./OtpPage.js')
            .catch(() => undefined)
            .then(() => router.navigate({ to: '/otp' }));
          return;
        }
        return finish(returnTo, result.user.name);
      })
      .catch((cause: unknown) => {
        setLoading(false);
        const staff = surface !== undefined;
        if (cause instanceof ApiError && cause.code.startsWith('DEMO_')) {
          // A public demo with no copy to give says which: full, too many from here, or being updated.
          setError(cause.message);
        } else if (cause instanceof ApiError && cause.status === 401) {
          setError(
            names
              ? t('auth.signIn.invalidIdentifier', 'That sign-in name or email and password don’t match.')
              : staff
                ? t('auth.staff.invalid', 'We couldn’t sign you in. Check your email and password, then try again.')
                : t('auth.signIn.invalid', 'Invalid email or password.'),
          );
        } else if (cause instanceof ApiError && cause.status === 429) {
          // The real window: five tries a minute.
          setError(
            staff
              ? t('auth.staff.rateLimited', 'Too many tries. Try again in a minute.')
              : t('auth.signIn.rateLimited', 'Too many attempts — try again in a minute.'),
          );
        } else {
          setError(
            staff
              ? t('auth.staff.offline', 'Can’t reach {app}. Check the network.', { app: surface.appName })
              : t('auth.signIn.failed', 'Sign-in failed. Check your connection and try again.'),
          );
        }
      });
  };

  if (opening !== null) {
    return (
      <AuthScreenLayout documentTitle={t('auth.signIn.submit', 'Sign in')}>
        <StaffHandover appName={opening.appName} userName={opening.userName} />
      </AuthScreenLayout>
    );
  }

  return (
    // The tab is named after the ACTION, not the heading: "Welcome back" is a
    // greeting, and a tab strip needs to say which screen this is.
    <AuthScreenLayout documentTitle={t('auth.signIn.submit', 'Sign in')}>
      <SignInForm
        labels={{
          // Straight after choosing a password (an invite, or a reset) the
          // person may never have signed in: "Welcome back" greeted a new
          // helper. Say what just happened instead.
          title:
            passwordSet === '1'
              ? t('auth.signIn.passwordSetTitle', 'Password saved')
              : surface === undefined
                ? t('auth.signIn.title', 'Welcome back')
                : t('auth.signIn.submit', 'Sign in'),
          // Signed out by an app's screens for being idle: the line says so, and is read out once.
          ...(why === 'kept' && passwordSet !== '1'
            ? { subtitle: <span role="status">{t('auth.signIn.kept', 'You are signed out, but saves that were never sent are still on this device. Close every other tab of this site to delete them.')}</span> }
            : why === 'idle' && passwordSet !== '1'
            ? { subtitle: <span role="status">{t('auth.signIn.idle', 'You were signed out after a while without use. Nothing was left on screen.')}</span> }
            : passwordSet === '1'
            ? {
                subtitle: names
                  ? t('auth.signIn.passwordSetSubtitleName', 'Sign in with your email or sign-in name and the password you just chose.')
                  : t('auth.signIn.passwordSetSubtitle', 'Sign in with your email and the password you just chose.'),
              }
            : surface === undefined
              ? { subtitle: t('auth.signIn.subtitle', 'Sign in to your Adminium server.') }
              : {}),
          email: names ? t('auth.signIn.identifier', 'Email or sign-in name') : t('auth.signIn.email', 'Email'),
          password: t('auth.signIn.password', 'Password'),
          forgot: t('auth.signIn.forgot', 'Forgot?'),
          remember:
            surface === undefined
              ? t('auth.signIn.remember', 'Keep me signed in')
              : t('auth.staff.remember', 'Keep me signed in on this tablet'),
          submit: t('auth.signIn.submit', 'Sign in'),
          emailInvalid: names ? t('auth.signIn.identifierInvalid', 'Enter your email or sign-in name.') : t('auth.signIn.emailInvalid', 'Enter a valid email address.'),
          passwordRequired: t('auth.signIn.passwordRequired', 'Enter your password.'),
          showPassword: t('auth.signIn.showPassword', 'Show password'),
          hidePassword: t('auth.signIn.hidePassword', 'Hide password'),
        }}
        // Ticked, as both sign-in comps draw it — and the cookie every sign-in
        // got before the box did anything.
        defaultRemember
        identifier={names}
        {...(codes
          ? {
              footer: (
                <Button variant="link" className="text-body-sm font-bold" onClick={() => void router.navigate({ to: '/login/code' })}>
                  {t('auth.signIn.haveCode', 'Have a code?')}
                </Button>
              ),
            }
          : {})}
        loading={loading}
        error={error}
        onForgotPassword={() => void router.navigate({ to: '/forgot' })}
        onSubmit={(values) => signIn(values.email, values.password, values.remember)}
      />
      {demo != null && demo.accounts.length > 0 ? (
        <Suspense fallback={null}>
          <DemoAccounts accounts={demo.accounts} disabled={loading} onPick={(account) => signIn(account.email, account.password, true)} />
        </Suspense>
      ) : null}
    </AuthScreenLayout>
  );
}
