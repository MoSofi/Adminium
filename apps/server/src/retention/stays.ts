// SPDX-License-Identifier: MIT
/**
 * WHAT COULD NOT GO, SAID. A row past its time that another record can't do
 * without stays where it is (`let-go.ts`): the app promised it would be gone,
 * and only a person can say what becomes of the record that needs it. So how
 * many stay, and because of which records, is on Record keeping beside the
 * class, and whoever may change the period is told once: again only when none
 * stayed for a while, or the class or its period was changed. Never whose rows.
 */
import type { RecordClass } from '@adminium/manifest';
import { settingsRepo, type MetaDb, type RecordClassStays } from '@adminium/meta';

import { holdersOf } from '../forms/mail.js';
import { translatorFor } from '../i18n/server-i18n.js';
import { notify, type NotifyOptions } from '../notifications/notify.js';
import { PERMISSIONS } from '../rbac/permissions.js';
import { RECORDS_PAGE } from './counted-first.js';

export const STAYS_NOTICE = 'privacy.records-stay';
const SETTING = 'retention.recordClassStays';

export interface StayingRows {
  /** `<connection>/<app>/<class>`. */
  name: string;
  print: string;
  entry: RecordClass;
  rows: number;
  /** The tables of the records that need them. */
  by: readonly string[];
  /** A table's name in a language, as the app says it. */
  tableName: (tableId: string, language: string) => string;
}

/** What the last pass left behind of each class; a class that left nothing is not in it. */
export async function stayingRows(meta: MetaDb): Promise<Readonly<Record<string, RecordClassStays>>> {
  return settingsRepo(meta).get(SETTING);
}

/** Keeps what a pass left behind, and tells it the first time. */
export async function sayStays(deps: { meta: MetaDb; hub?: NotifyOptions['hub']; log?: { warn: (object: unknown, message: string) => void } | undefined }, one: StayingRows, at: number): Promise<void> {
  const settings = settingsRepo(deps.meta);
  const all = await settings.get(SETTING);
  const said = all[one.name];
  if (one.rows === 0) {
    if (said === undefined) return;
    const { [one.name]: _gone, ...rest } = all;
    await settings.set(SETTING, rest, { updatedBy: null, at });
    return;
  }
  const again = said !== undefined && said.print === one.print;
  if (again && said.rows === one.rows && said.by.join('\n') === one.by.join('\n')) return;
  await settings.set(SETTING, { ...all, [one.name]: { print: one.print, since: again ? said.since : at, rows: one.rows, by: [...one.by] } }, { updatedBy: null, at });
  if (!again) await tell(deps, one, at);
}

/** Tells whoever may change the period. A notice that cannot be written changes nothing about the pass. */
async function tell(deps: { meta: MetaDb; hub?: NotifyOptions['hub']; log?: { warn: (object: unknown, message: string) => void } | undefined }, one: StayingRows, at: number): Promise<void> {
  try {
    for (const userId of await holdersOf(deps.meta, PERMISSIONS.privacyManage)) {
      const i18n = await translatorFor(deps.meta, userId);
      const label = one.entry.label as Readonly<Record<string, string>>;
      const values = {
        name: label[i18n.language] ?? label['en-US'] ?? one.entry.key,
        count: one.rows,
        named: one.by.length > 0 ? 'yes' : 'no',
        tables: new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(one.by.map((table) => one.tableName(table, i18n.language))),
      };
      const title = i18n.t('email:recordClass.staysTitle', { defaultValue: '{name}: {count, plural, one {# row} other {# rows}} could not be deleted', ...values });
      const body = i18n.t('email:recordClass.staysBody', {
        defaultValue:
          '{count, plural, one {# row is} other {# rows are}} past the time you keep them, but other records still need them{named, select, yes { ({tables})} other {}}. They stay until those records are gone. Everything else that was due was deleted. The number is under Record keeping.',
        ...values,
      });
      await notify(deps.meta, { userId, kind: STAYS_NOTICE, title, body, actionUrl: RECORDS_PAGE }, { at, ...(deps.hub === undefined ? {} : { hub: deps.hub }) });
    }
  } catch (error) {
    deps.log?.warn({ err: error, class: one.name }, 'retention sweep: nobody could be told which rows had to stay');
  }
}
