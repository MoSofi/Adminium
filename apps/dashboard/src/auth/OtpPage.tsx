// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `/otp` — the 2FA step-up (TwoFactorForm → POST /api/v1/auth/2fa/verify).
 * The challenge token comes from the login 202 via sessionStorage; arriving
 * without one bounces back to `/login`.
 */
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { TwoFactorForm } from '@adminium/ui';

import { ApiError } from '../app/api.js';
import { t } from '../i18n/t.js';
import { useBranding } from '../shell/BrandMark.js';
import { addressSurface } from './addressSurface.js';
import { AuthScreenLayout } from './AuthScreenLayout.js';
import { clearChallenge, readChallenge, verify2fa } from './authFlows.js';
import { dashboardReturn, nextTarget } from './nextTarget.js';
import { screensOnlyLanding } from './screensLanding.js';
import { StaffHandover } from './StaffHandover.js';

export function OtpPage() {
  const router = useRouter();
  const [challenge] = useState(readChallenge);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const { surface } = useBranding();
  const [opening, setOpening] = useState<{ userName: string; appName: string | null } | null>(null);
  const queries = useQueryClient();

  useEffect(() => {
    if (challenge === null) void router.navigate({ to: '/login' });
  }, [challenge, router]);

  if (challenge === null) return null;
  if (opening !== null) {
    return (
      <AuthScreenLayout documentTitle={t('auth.otp.title', 'Two-factor authentication')}>
        <StaffHandover appName={opening.appName} userName={opening.userName} />
      </AuthScreenLayout>
    );
  }

  return (
    <AuthScreenLayout documentTitle={t('auth.otp.title', 'Two-factor authentication')}>
      <TwoFactorForm
        labels={{
          title: t('auth.otp.title', 'Two-factor authentication'),
          subtitle: t('auth.otp.subtitle', 'Enter the 6-digit code from your authenticator app.'),
          code: t('auth.otp.code', 'One-time code'),
          recoveryCode: t('auth.otp.recoveryCode', 'Recovery code'),
          recoveryPlaceholder: 'xxxxx-xxxxx',
          submit: t('auth.otp.submit', 'Verify'),
          useRecoveryCode: t('auth.otp.useRecovery', 'Lost your device? Use a recovery code'),
          useAuthenticator: t('auth.otp.useAuthenticator', 'Use your authenticator app instead'),
        }}
        loading={loading}
        error={error}
        onSubmit={(values) => {
          setLoading(true);
          setError(null);
          verify2fa(challenge.challengeToken, values.code)
            .then(async (user) => {
              clearChallenge();
              // Whether this is an app's staff address, as its branding says (LoginPage.finish).
              const here = await addressSurface(queries, surface);
              router.options.context.queryClient.clear();
              // The surface gate's target needs a DOCUMENT navigation — same
              // rule as LoginPage.finish, same path-only guard.
              const target = nextTarget(challenge.next, here !== undefined) ?? nextTarget(challenge.returnTo, here !== undefined);
              if (target !== null) {
                setOpening({ userName: user.name, appName: here?.appName ?? null });
                window.location.assign(target);
                return;
              }
              // Someone who opens only an app's screens goes straight there (LoginPage.finish).
              const screens = await screensOnlyLanding(queries);
              if (screens !== null) {
                setOpening({ userName: user.name, appName: here?.appName ?? null });
                window.location.assign(screens);
                return;
              }
              // Runtime string target — go through history, not typed links.
              router.history.push(challenge.returnTo ?? dashboardReturn(challenge.next, here !== undefined) ?? '/');
            })
            .catch((cause: unknown) => {
              setLoading(false);
              if (cause instanceof ApiError && cause.status === 401) {
                setError(
                  surface === undefined
                    ? t('auth.otp.invalid', 'That code didn’t work. Try again.')
                    : t('auth.staff.codeInvalid', 'That code didn’t work. Try the newest one in your app.'),
                );
              } else {
                setError(t('auth.otp.failed', 'Verification failed. Check your connection and try again.'));
              }
            });
        }}
      />
    </AuthScreenLayout>
  );
}
