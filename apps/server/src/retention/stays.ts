// SPDX-License-Identifier: MIT
/**
 * WHAT COULD NOT GO, SAID. A row past its time that another record can't do
 * without stays where it is (`let-go.ts`), and how many do, because of which
 * records, is on Record keeping beside the class. Never whose rows.
 *
 *  - THE OTHER RECORD GOES IN ITS OWN CLASS'S TIME: the row goes after it. That
 *    is only shown; nobody has anything to do.
 *  - THE OTHER RECORD NEVER GOES BY ITSELF: the app promised the row would be
 *    gone, and only a person can say what becomes of the record that needs it.
 *    Whoever may change the period is told once: again only when none stayed
 *    for a while, or the class or its period was changed.
 *
 * Beside them, for a person to look at: files of rows an earlier version
 * deleted without them (`leaving-files.ts`), and what add-ons hold of rows that
 * are gone and may be somebody's who is on hold. They are counted, nothing more.
 */
import { isDeepStrictEqual } from 'node:util';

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
  /** Rows that go once a record of another class has gone in its own time, and the tables of those. */
  waits: number;
  waitsFor: readonly string[];
  /** Files of rows that are not there any more. */
  files: number;
  /** A table's name in a language, as the app says it. */
  tableName: (tableId: string, language: string) => string;
}

/** What the last pass left behind of each class; a class that left nothing is not in it. */
export async function stayingRows(meta: MetaDb): Promise<Readonly<Record<string, RecordClassStays>>> {
  return settingsRepo(meta).get(SETTING);
}

/** Keeps what a pass left behind, and tells the first time that some would stay for ever. */
export async function sayStays(deps: { meta: MetaDb; hub?: NotifyOptions['hub']; log?: { warn: (object: unknown, message: string) => void } | undefined }, one: StayingRows, at: number): Promise<void> {
  const settings = settingsRepo(deps.meta);
  const all = await settings.get(SETTING);
  const said = all[one.name];
  const copies = said?.copies;
  if (one.rows === 0 && one.waits === 0 && one.files === 0 && copies === undefined) {
    if (said === undefined) return;
    const { [one.name]: _gone, ...rest } = all;
    await settings.set(SETTING, rest, { updatedBy: null, at });
    return;
  }
  // Told before of rows that would stay for ever, and some have stayed since.
  const told = one.rows > 0 && said?.print === one.print ? said.since : null;
  const next: RecordClassStays = { print: one.print, since: one.rows > 0 ? (told ?? at) : null, rows: one.rows, by: [...one.by], waits: one.waits, waitsFor: [...one.waitsFor], files: one.files, ...(copies === undefined ? {} : { copies }) };
  if (isDeepStrictEqual(said, next)) return;
  await settings.set(SETTING, { ...all, [one.name]: next }, { updatedBy: null, at });
  if (one.rows > 0 && told === null) await tell(deps, one, at);
}

/**
 * Keeps how many rows at add-ons stay because they may be somebody's who is on
 * hold (`left-behind.ts`). Shown, never told: they go by themselves once the
 * hold is lifted.
 */
export async function sayCopiesStay(meta: MetaDb, one: { name: string; print: string; rows: number; by: readonly string[] }, at: number): Promise<void> {
  const settings = settingsRepo(meta);
  const all = await settings.get(SETTING);
  const said = all[one.name];
  if (one.rows === 0 && said?.copies === undefined) return;
  const { copies: _before, ...kept } = said ?? { print: one.print, since: null, rows: 0, by: [], waits: 0, waitsFor: [], files: 0 };
  const next: RecordClassStays = one.rows === 0 ? kept : { ...kept, copies: { rows: one.rows, by: [...one.by].sort() } };
  if (isDeepStrictEqual(said, next)) return;
  const { [one.name]: _gone, ...rest } = all;
  const nothing = next.rows === 0 && next.waits === 0 && next.files === 0 && next.copies === undefined;
  await settings.set(SETTING, nothing ? rest : { ...rest, [one.name]: next }, { updatedBy: null, at });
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
