// SPDX-License-Identifier: MIT
/**
 * A public demo's accounts on the sign-in page: one press signs in as that
 * person. Fetched on a demo only (`/system/info` `demo`), so no other server's
 * sign-in loads it. The passwords are shown on purpose: they are everybody's,
 * and open nothing but the visitor's own copy.
 */
import { Button } from '@adminium/ui';

import type { DemoAccount } from '../app/capabilities.js';
import { useCommonWords } from '../i18n/commonWords.js';
import { t } from '../i18n/t.js';

export function DemoAccounts({ accounts, disabled, onPick }: { accounts: readonly DemoAccount[]; disabled: boolean; onPick: (account: DemoAccount) => void }) {
  useCommonWords();
  return (
    <section aria-labelledby="demo-accounts" className="mt-6 border-t border-border pt-5">
      <h2 id="demo-accounts" className="text-body font-bold">
        {t('demo.accounts.title', 'This is a demo')}
      </h2>
      <p className="mt-1 text-body-sm text-fg-muted">
        {t('demo.accounts.lead', 'Pick an account to look around. You get your own copy: change what you like, nobody else sees it, and it is deleted within a day.')}
      </p>
      <ul className="mt-3 flex flex-col gap-2">
        {accounts.map((account) => (
          <li key={account.email}>
            <Button variant="secondary" className="h-auto w-full justify-between gap-3 py-2.5 text-start" disabled={disabled} onClick={() => onPick(account)}>
              <span className="font-bold">{t('demo.accounts.signInAs', 'Sign in as {label}', { label: account.label })}</span>
              <span className="min-w-0 truncate text-body-sm font-normal text-fg-muted">{account.email}</span>
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
