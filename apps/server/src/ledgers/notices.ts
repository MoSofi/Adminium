// SPDX-License-Identifier: MIT
/**
 * Who hears that rows kept without an add-on's answer are left to them: the
 * Super Admins, who keep the add-ons. Best effort, as every notice is.
 */
import { accountManagers, type AccountNoticeDeps } from '../connected-accounts/notices.js';
import { translatorFor } from '../i18n/server-i18n.js';
import { notify } from '../notifications/notify.js';

export const ROWS_LEFT_NOTICE = 'ledgers.rows-left';

export async function tellRowsLeft(deps: AccountNoticeDeps, input: { name: string; rows: number }): Promise<void> {
  const { name } = input;
  for (const userId of await accountManagers(deps.meta, null)) {
    try {
      const i18n = await translatorFor(deps.meta, userId);
      await notify(
        deps.meta,
        {
          userId,
          kind: ROWS_LEFT_NOTICE,
          title: i18n.t('addOns:rowsLeft.title', { defaultValue: '{name} left something undone', name }),
          body: i18n.t('addOns:rowsLeft.body', { defaultValue: 'Rows saved without its answer still wait for it, and Adminium no longer asks by itself: {rows}. Open Add-ons to see them and to ask again.', rows: String(input.rows) }),
          actionUrl: '/studio/add-ons',
        },
        { at: (deps.now ?? Date.now)(), ...(deps.hub === undefined ? {} : { hub: deps.hub }) },
      );
    } catch {
      // One person's notice failing never stops the others'.
    }
  }
}
