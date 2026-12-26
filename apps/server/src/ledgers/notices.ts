// SPDX-License-Identifier: MIT
/**
 * Who hears that rows kept without an add-on's answer are left to them, or
 * wait for a rule that cannot be asked: the Super Admins, who keep the
 * add-ons. Best effort, as every notice is.
 */
import { accountManagers, type AccountNoticeDeps } from '../connected-accounts/notices.js';
import { translatorFor } from '../i18n/server-i18n.js';
import { notify } from '../notifications/notify.js';

export const ROWS_LEFT_NOTICE = 'ledgers.rows-left';
export const RULE_STOPS_NOTICE = 'ledgers.rule-stops';

type Translator = Awaited<ReturnType<typeof translatorFor>>;

async function tellKeepers(deps: AccountNoticeDeps, kind: string, says: (i18n: Translator) => { title: string; body: string }): Promise<void> {
  for (const userId of await accountManagers(deps.meta, null)) {
    try {
      const i18n = await translatorFor(deps.meta, userId);
      await notify(
        deps.meta,
        {
          userId,
          kind,
          ...says(i18n),
          actionUrl: '/studio/add-ons',
        },
        { at: (deps.now ?? Date.now)(), ...(deps.hub === undefined ? {} : { hub: deps.hub }) },
      );
    } catch {
      // One person's notice failing never stops the others'.
    }
  }
}

export const tellRowsLeft = (deps: AccountNoticeDeps, { name, rows }: { name: string; rows: number }): Promise<void> =>
  tellKeepers(deps, ROWS_LEFT_NOTICE, (i18n) => ({
    title: i18n.t('addOns:rowsLeft.title', { defaultValue: '{name} left something undone', name }),
    body: i18n.t('addOns:rowsLeft.body', { defaultValue: 'Rows saved without its answer still wait for it, and Adminium no longer asks by itself: {rows}. Open Add-ons to see them, and to have them worked out or close them.', rows: String(rows) }),
  }));

/** Why a rule cannot be asked, and what to do about it. */
export const tellRuleStops = (deps: AccountNoticeDeps, { name, table, reason, rows }: { name: string; table: string; reason: string; rows: number }): Promise<void> =>
  tellKeepers(deps, RULE_STOPS_NOTICE, (i18n) => {
    const about = { name, table, rows: String(rows) };
    const body = (): string => {
      switch (reason) {
        case 'switched-off-for-app':
          return i18n.t('addOns:ruleStops.switchedOff', { defaultValue: 'It is switched off for the app that keeps {table}. Rows saved there wait: {rows}. Switch it on for that app and they are worked out, or close them in Add-ons.', ...about });
        case 'not-connected':
          return i18n.t('addOns:ruleStops.notConnected', { defaultValue: 'It is not connected any more to the app that keeps {table}. Rows saved there wait: {rows}. Connect it again and they are worked out, or close them in Add-ons.', ...about });
        case 'rule-off':
          return i18n.t('addOns:ruleStops.ruleOff', { defaultValue: 'Its rule on {table} is switched off. Rows saved there before wait: {rows}. Switch the rule on and they are worked out, or close them in Add-ons.', ...about });
        default:
          return i18n.t('addOns:ruleStops.invalid', { defaultValue: 'Its rule on {table} names something the add-on does not have. Rows saved there wait: {rows}. Update the app or the add-on, or change the rule, and they are worked out. You can also close them in Add-ons.', ...about });
      }
    };
    return { title: i18n.t('addOns:ruleStops.title', { defaultValue: '{name} cannot be asked about {table}', ...about }), body: body() };
  });
