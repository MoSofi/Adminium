// SPDX-License-Identifier: MIT
/**
 * COUNTED FIRST, DELETED LATER: the care a class with `keep.while` is swept
 * with. Its rows go for good and leave no copy, and who has nothing left is
 * worked out from other tables, which may not be whole yet: a business that has
 * just moved in and brings its memberships on Thursday, a file read in wrong,
 * a script that ended everybody's.
 *
 * So a night only COUNTS, deletes nothing, and says from which day it will
 * ({@link WAIT_DAYS} on), in these cases:
 *
 *  - `new`: the first night of this install, or since the class or its period
 *    was changed. Not each update: a business that updates every week would
 *    never see a row go.
 *  - `import`: a file was read into one of the tables it is worked out from,
 *    and more rows would go than were said before it.
 *  - `many`: more than was said, by over a tenth of the class's rows and more
 *    than {@link FEW}, over any seven days, so that a mistake does not go in
 *    small portions either.
 *
 * The days are there for a person to act: it is on Record keeping with the
 * count, one line in the audit log, and a notice to whoever may change the
 * period. Doing nothing lets it go on, or the promise would wait for a click
 * nobody makes. The count is remembered as a setting of this server.
 */
import { createHash } from 'node:crypto';

import type { RecordClass } from '@adminium/manifest';
import { auditRepo, importsRepo, settingsRepo, type MetaDb, type RecordClassStart } from '@adminium/meta';

import { holdersOf } from '../forms/mail.js';
import { translatorFor } from '../i18n/server-i18n.js';
import { notify, type NotifyOptions } from '../notifications/notify.js';
import { PERMISSIONS } from '../rbac/permissions.js';

export const WAIT_DAYS = 7;
/** So few rows in a week are no surprise, whatever the share. */
export const FEW = 5;
export const COUNTED_NOTICE = 'privacy.records-counted';
export const RECORDS_PAGE = '/studio/privacy/records';
const SETTING = 'retention.recordClassStarts';
const DAY_MS = 86_400_000;

type Period = { n: number; unit: 'days' | 'months' | 'years' };
const dayOn = (at: number, days = 0): string => new Date(at + days * DAY_MS).toISOString().slice(0, 10);

/** What a go-ahead was given for: this install, this class as it is written, this period. */
export function printOf(installId: string, entry: RecordClass, period: Period): string {
  return createHash('sha256')
    .update(JSON.stringify([installId, entry.tables, entry.person ?? null, entry.keep.from, entry.keep.while ?? null, entry.then, entry.empties ?? null, period.n, period.unit]))
    .digest('base64url');
}

/** What Record keeping shows of a class that only counts for now; null once it may delete. */
export async function waitingUntil(meta: MetaDb, name: string, print: string, at: number): Promise<{ from: string; rows: number; why: RecordClassStart['why'] } | null> {
  const kept = (await settingsRepo(meta).get(SETTING))[name];
  return kept === undefined || kept.print !== print || dayOn(at) >= kept.from ? null : { from: kept.from, rows: kept.rows, why: kept.why };
}

export interface CountedClass {
  /** `<connection>/<app>/<class>`. */
  name: string;
  print: string;
  connectionId: string;
  app: string;
  entry: RecordClass;
  /** The database's tables it is worked out from, its own among them. */
  tables: readonly string[];
  /** The rows that would go now, and all the class has. */
  due: number;
  total: number;
}

/** Whether the rows counted now may go tonight. Where not, it has been said from when. */
export async function mayGoTonight(deps: { meta: MetaDb; hub?: NotifyOptions['hub']; log?: { warn: (object: unknown, message: string) => void } | undefined }, one: CountedClass, at: number): Promise<boolean> {
  const settings = settingsRepo(deps.meta);
  const all = await settings.get(SETTING);
  const kept = all[one.name]?.print === one.print ? all[one.name]! : null;
  const save = (next: RecordClassStart) => settings.set(SETTING, { ...all, [one.name]: next }, { updatedBy: null, at });
  // What went beyond what was said, in the seven days that count now.
  const week = kept !== null && at - kept.week.from < 7 * DAY_MS ? kept.week : { from: at, taken: 0 };
  const more = one.due - (kept?.rows ?? 0);
  let why: RecordClassStart['why'] | null = null;
  if (kept === null) why = 'new';
  else if (more > 0 && (await importsRepo(deps.meta).touchedSince(one.connectionId, one.tables, kept.since))) why = 'import';
  else if (more > 0 && more + week.taken > Math.max(FEW, Math.floor((one.total + week.taken) / 10))) why = 'many';

  if (why !== null) {
    const from = dayOn(at, WAIT_DAYS);
    await save({ print: one.print, since: at, from, rows: one.due, why, week });
    await auditRepo(deps.meta).append(
      { actorKind: 'system', actorId: null, actorLabel: 'system', category: 'data', action: 'privacy.records.counted', connectionId: one.connectionId, entity: null, changes: { after: { app: one.app, class: one.entry.key, then: one.entry.then, rows: one.due, from, why } } },
      at,
    );
    if (one.due > 0) await tell(deps, one, from, at);
    return false;
  }
  if (dayOn(at) < kept!.from) return false;
  // Written before a row goes: stopped in between, the next night allows less, not more.
  if (one.due > 0 || kept!.rows > 0) await save({ ...kept!, rows: 0, week: { from: week.from, taken: week.taken + Math.max(0, more) } });
  return true;
}

/** Tells whoever may change the period. A notice that cannot be written keeps nothing from waiting. */
async function tell(deps: { meta: MetaDb; hub?: NotifyOptions['hub']; log?: { warn: (object: unknown, message: string) => void } | undefined }, one: CountedClass, from: string, at: number): Promise<void> {
  try {
    for (const userId of await holdersOf(deps.meta, PERMISSIONS.privacyManage)) {
      const i18n = await translatorFor(deps.meta, userId);
      const label = one.entry.label as Readonly<Record<string, string>>;
      const values = {
        name: label[i18n.language] ?? label['en-US'] ?? one.entry.key,
        count: one.due,
        day: new Intl.DateTimeFormat(i18n.language, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${from}T00:00:00Z`)),
      };
      const title = i18n.t('email:recordClass.countedTitle', { defaultValue: '{name}: rows will be deleted from {day}', ...values });
      const body = i18n.t('email:recordClass.countedBody', {
        defaultValue: '{count, plural, one {# row is} other {# rows are}} about people who have nothing left, as far as your data says. From {day} they are deleted for good, with no copy. If that is wrong, bring in what is missing or keep them longer under Record keeping before then.',
        ...values,
      });
      await notify(deps.meta, { userId, kind: COUNTED_NOTICE, title, body, actionUrl: RECORDS_PAGE }, { at, ...(deps.hub === undefined ? {} : { hub: deps.hub }) });
    }
  } catch (error) {
    deps.log?.warn({ err: error, class: one.name }, 'retention sweep: nobody could be told what a record class will delete');
  }
}
