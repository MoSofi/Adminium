// SPDX-License-Identifier: MIT
/**
 * The language of a server's first run, on every screen before its account
 * exists: it starts as the browser's and changes the words at once. The one
 * picked becomes the workspace's language with the account
 * (`POST /setup/super-admin` `locale`), so the dashboard opens in it and the
 * email templates start in it.
 *
 * Its own small select and not `LocaleControl`: that one belongs to a form,
 * with a sentence under it, and lists the languages an admin has added, of
 * which a server without an account has none.
 */
import { BUILTIN_LOCALE_IDS, localeEntry, type BuiltinLocaleId, type LocaleId } from '@adminium/i18n';
import { Select, useTheme, useThemePrefs } from '@adminium/ui';
import type { ReactNode } from 'react';

import { t } from '../i18n/t.js';

function isBuiltin(locale: string): locale is BuiltinLocaleId {
  return (BUILTIN_LOCALE_IDS as readonly string[]).includes(locale);
}

/** The language on screen, as the setup call takes it. */
export function useSetupLocale(): BuiltinLocaleId {
  const { locale } = useTheme();
  return isBuiltin(locale) ? locale : 'en_US';
}

export function SetupLanguage(): ReactNode {
  const value = useSetupLocale();
  const { setPref } = useThemePrefs();
  return (
    <div className="w-40" data-part="setup-language">
      <Select aria-label={t('onboarding:language', 'Language')} value={value} onChange={(event) => setPref('locale', event.target.value as LocaleId)}>
        {BUILTIN_LOCALE_IDS.map((id) => (
          <option key={id} value={id} lang={id.replace('_', '-')}>
            {localeEntry(id).native}
          </option>
        ))}
      </Select>
    </div>
  );
}
