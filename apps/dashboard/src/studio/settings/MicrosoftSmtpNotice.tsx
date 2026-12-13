// SPDX-License-Identifier: AGPL-3.0-only
import type { ReactNode } from 'react';
import { Alert } from '@adminium/ui';

import { t } from '../../i18n/t.js';
import { DocsLink } from '../../kb/DocsLink.js';
import { docsUrl } from '../../kb/docsLinks.js';

/**
 * The early warning for a saved mail server that signs in to Microsoft 365 with
 * a password (`microsoftSmtp.ts`). `signIn` is the way out it points to: the
 * "Sign in with Microsoft" button of `EmailSignIn`.
 */
export function MicrosoftSmtpNotice({ signIn }: { signIn?: ReactNode } = {}) {
  return (
    <Alert
      className="mb-4"
      tone="warn"
      title={t('studio:settingsHub.email.microsoft.title', 'Microsoft 365 is changing password sign-in for mail')}
      body={
        <>
          <p>
            {t(
              'studio:settingsHub.email.microsoft.body',
              'This server signs in to Microsoft 365 with a password to send mail. Microsoft plans to turn this off by default at the end of December 2026, and has not named the exact day. If it goes off, Adminium stops sending mail, including password resets and receipts.',
            )}
          </p>
          {signIn === undefined ? null : (
            <p className="mt-2 font-semibold">
              {t('studio:settingsHub.email.microsoft.signIn', 'Sign in with Microsoft to keep sending: mail then goes out without a password, so the change does not reach it.')}
            </p>
          )}
          <p className="mt-2">
            {t(
              'studio:settingsHub.email.microsoft.options',
              'What you can do today: your Microsoft 365 admin can keep SMTP AUTH on for this mailbox for now, or you can switch to another mail relay in the fields below. Microsoft says it will announce a final removal date in the second half of 2027.',
            )}
          </p>
        </>
      }
      action={
        <div className="flex flex-wrap items-center gap-3">
          {signIn}
          <DocsLink href={docsUrl('guides/email#sending-through-microsoft-365')}>
            {t('studio:settingsHub.email.microsoft.guide', 'How to prepare')}
          </DocsLink>
        </div>
      }
    />
  );
}
