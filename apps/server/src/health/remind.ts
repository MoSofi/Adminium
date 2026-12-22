// SPDX-License-Identifier: MIT
/**
 * "IS THIS STILL RIGHT?", asked once by e-mail, thirty days before health
 * answers go because nobody said so for the months they are kept.
 *
 * TO WHOM. To whoever can say it: the person; a child's guardians, each whose
 * link is active now; and both while both must agree. The address is the one
 * they sign in to the app with, read now.
 *
 * WHAT IT SAYS. That something they told the business is deleted on a day, and
 * where to look at it. Not what it is about, nor who: a mail is read over
 * shoulders, on locked phones and by whoever runs the mail server. So it is
 * sent with three values (the business's name, the day, the page) and nothing
 * of the answers, the form or the person. The address and the words are sealed
 * in the queue; what staff see of it is a template key that names no health.
 *
 * WHERE IT LEADS. The app's own page, where they sign in: the link opens
 * nothing by itself. With no address of the app's to lead to, or no mail set
 * up, nobody is asked, and each pass tries again until the answers go.
 *
 * ONCE. The row says that they were asked before a mail is queued, so two
 * passes at once ask once; it is taken back when no mail could be queued at
 * all. Confirmed or given again, they are asked again a year on.
 */
import { isLocaleId } from '@adminium/i18n';
import type { MetaDb } from '@adminium/meta';
import type { Dialect } from '@adminium/engine';
import { sql, type Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { enqueueEmail, STILL_RIGHT_TEMPLATE_KEY, type EmailLogger } from '../email/send.js';
import { recipientLocale } from '../i18n/server-i18n.js';
import { dayText } from '../memberships/moments.js';
import { guestBaseOn } from '../public-api/guest-base.js';
import { guardiansOf } from '../public-api/guardians.js';
import { askedStillRight, bandOf, markAsked, type HealthClock } from './store.js';
import { ownAge, type HealthSetup } from './word.js';

export interface RemindDeps {
  meta: MetaDb;
  /** How the business signs its mail, and where a reply goes (`outbox/sender.ts` `appContact`). */
  contact?: ((connectionId: string, appKey: string) => Promise<{ name: string | null; replyTo: string | null }>) | undefined;
  log?: EmailLogger | undefined;
}

export interface RemindAt {
  db: Kysely<SourceDatabase>;
  dialect: Dialect;
  view: SnapshotView;
  setup: HealthSetup;
  clock: HealthClock;
}

/** The people whose word keeps a person's answers, by their rows. */
async function whoDecides(at: RemindAt, person: Row): Promise<{ to: 'self' | 'guardians' | 'both'; rows: Row[] }> {
  const { setup, db } = at;
  const key = setup.people.primaryKey[0]!;
  const band = bandOf(setup, person, await ownAge(db, setup), at.clock);
  // Somebody whose age is not kept can still look, withdraw and say when they were born.
  if (band === 'self' || band === 'unknown') return { to: 'self', rows: [person] };
  const keys = setup.reach.guardians === null ? [] : await guardiansOf({ db: db as never, view: at.view, dialect: at.dialect }, setup.reach.guardians, person[key]);
  const guardians = keys.length === 0 ? [] : ((await db.selectFrom(setup.people.id as never).selectAll().where(sql.ref(key), 'in', keys as never).execute()) as Row[]);
  return band === 'guardian' ? { to: 'guardians', rows: guardians } : { to: 'both', rows: [person, ...guardians] };
}

/** The language the answers were given in, where this server writes mail in it; else its own. */
async function languageOf(meta: MetaDb, row: Row): Promise<string> {
  const locale = String(row['language'] ?? '').replace('-', '_');
  return isLocaleId(locale) ? locale : await recipientLocale(meta, null).catch(() => 'en_US');
}

/** Asks about one row of answers when it is time. Who was asked, or null: nobody. */
export async function remindOf(deps: RemindDeps, at: RemindAt, row: Row): Promise<'self' | 'guardians' | 'both' | null> {
  const { setup, db, clock } = at;
  const { email } = setup.reach;
  const end = email === null ? null : await askedStillRight(db, setup, row, clock);
  if (email === null || end === null) return null;
  const base = await guestBaseOn({ meta: deps.meta }, setup.app, setup.connectionId);
  if (base === null) return null;
  const person = (await db.selectFrom(setup.people.id as never).selectAll().where(sql.ref(setup.people.primaryKey[0]!), '=', row['person_key'] as never).executeTakeFirst()) as Row | undefined;
  if (person === undefined) return null;
  const { to, rows } = await whoDecides(at, person);
  const addresses = [...new Map(rows.map((one) => one[email]).filter((one): one is string => typeof one === 'string' && one.includes('@')).map((one) => [one.trim().toLowerCase(), one.trim()])).values()];
  if (addresses.length === 0) return null;
  const locale = await languageOf(deps.meta, row);
  const contact = await deps.contact?.(setup.connectionId, setup.app).catch(() => null);
  const vars = { appName: contact?.name ?? setup.name, until: dayText(end, locale, clock.timezone), page: `${base.replace(/\/+$/, '')}${setup.word.page ?? '/'}` };
  const key = row[setup.answers.primaryKey[0]!];
  if (!(await markAsked(db, at.dialect, setup, key, clock.now))) return null;
  let queued = 0;
  for (const address of addresses) {
    // As the sender of that database's workspace; whose record it is about is written nowhere on it.
    const job = await enqueueEmail({ meta: deps.meta, logger: deps.log }, { to: address, templateKey: STILL_RIGHT_TEMPLATE_KEY, locale, vars, about: { connectionId: setup.connectionId }, ...(contact?.replyTo == null ? {} : { replyTo: contact.replyTo }) }).catch(() => null);
    if (job !== null) queued += 1;
  }
  if (queued > 0) return to;
  await markAsked(db, at.dialect, setup, key, null);
  return null;
}
