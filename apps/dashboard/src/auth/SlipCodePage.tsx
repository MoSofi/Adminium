// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `/login/code`: the code on a printed slip, for somebody with no mailbox to
 * follow a link from. It leads into the same redeem flow as `/reset/<code>`.
 *
 * Nothing here asks the server whether a code is real, because a page that
 * answered would be a way to test codes. A code that is wrong, used or expired
 * is found out when the password is saved, under that route's limit, and comes
 * back here with one answer for all three.
 */
import { useRouter, useSearch } from '@tanstack/react-router';
import { KeyRound } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Alert, Button, FormField, IconTile, InputGroup } from '@adminium/ui';

import { useCommonWords } from '../i18n/commonWords.js';
import { t } from '../i18n/t.js';
import { AuthScreenLayout } from './AuthScreenLayout.js';

/** As typed off the paper: the server reads I, L and O for itself. */
const tidied = (typed: string): string => typed.trim().replace(/[\s-]/g, '').toUpperCase();

export function SlipCodePage() {
  // These words load with the screen, not with the first paint (the `slipCode` group of `common`).
  useCommonWords();
  const router = useRouter();
  const { failed } = useSearch({ from: '/login/code' });
  const [code, setCode] = useState('');
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const token = tidied(code);
    if (token === '') {
      setFieldError(t('slipCode.invalid', 'Enter the code from your slip.'));
      return;
    }
    setFieldError(undefined);
    void router.navigate({ to: '/reset/$token', params: { token } });
  };

  return (
    <AuthScreenLayout documentTitle={t('slipCode.title', 'Enter your code')}>
      <form noValidate className="flex w-full flex-col" onSubmit={submit} data-testid="slip-code">
        <Button variant="link" onClick={() => void router.navigate({ to: '/login' })} className="mb-5 self-start text-body-sm font-bold text-fg-muted hover:text-accent">
          {t('slipCode.back', 'Back to sign in')}
        </Button>
        <IconTile tone="accent" size="lg" icon={<KeyRound />} />
        <h1 className="mt-4 text-[23px] font-extrabold tracking-[-0.02em] text-fg">{t('slipCode.title', 'Enter your code')}</h1>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-fg-muted">{t('slipCode.subtitle', 'It’s on the slip your workplace gave you.')}</p>
        {failed === '1' ? (
          <Alert role="alert" tone="danger" className="mt-4" title={t('slipCode.failedTitle', 'That code doesn’t work')} body={t('slipCode.failedBody', 'Check it against your slip. If it still doesn’t work, ask your workplace for a new one.')} data-testid="slip-code-failed" />
        ) : null}
        <div className="mt-6 flex flex-col gap-4">
          <FormField label={t('slipCode.label', 'Code')} error={fieldError}>
            <InputGroup type="text" name="code" autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false} iconLeading={<KeyRound />} value={code} onChange={(event) => setCode(event.target.value)} />
          </FormField>
          <Button type="submit" className="w-full">
            {t('slipCode.submit', 'Continue')}
          </Button>
        </div>
      </form>
    </AuthScreenLayout>
  );
}
