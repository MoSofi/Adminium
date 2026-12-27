// SPDX-License-Identifier: MIT
/**
 * What the books tell the people who look after them: everyone who may match
 * and send (`books.manage`), each in their own language. A notice names the
 * company and how many, or the number of one document, never a customer, an
 * amount or a word of the service.
 *
 * Unlike most notices these must arrive: one that reached nobody throws, and
 * the sender tells it again at its next run. Where everyone has switched this
 * kind of notice off, it is written into their list all the same.
 */
import type { MetaDb, OutsideChannel, OutsideHold } from '@adminium/meta';

import { holdersOf } from '../forms/mail.js';
import { translatorFor } from '../i18n/server-i18n.js';
import { notify, type NotificationPublisher } from '../notifications/notify.js';
import type { News } from '../outside-sends/service.js';
import { PERMISSIONS } from '../rbac/permissions.js';

export const BOOKS_NOTICE_KINDS = ['books.hold', 'books.slow', 'books.needs-you', 'books.no-answer', 'books.changed', 'books.asks', 'books.person'] as const;
export type BooksNoticeKind = (typeof BOOKS_NOTICE_KINDS)[number];

export interface BooksNoticeDeps {
  meta: MetaDb;
  hub?: NotificationPublisher | undefined;
  now?: () => number;
}

interface Word {
  key: string;
  fallback: string;
}
interface Notice {
  kind: BooksNoticeKind;
  title: Word;
  body: Word;
  values: Record<string, string | number>;
}

const HOLDS: Record<OutsideHold, Word> = {
  'sign-in': { key: 'holdSignIn', fallback: 'Someone has to sign in to the bookkeeping service again. What waits is kept and goes by itself after that.' },
  setup: { key: 'holdSetup', fallback: 'The bookkeeping service refused this server’s app. Check the client ID and secret in the setup guide.' },
  permission: { key: 'holdPermission', fallback: 'The sign-in no longer has the rights it needs in your books. Give them back there, or sign in with another account.' },
  company: { key: 'holdCompany', fallback: 'The account that is signed in cannot reach this company. Sign in with one that can. Nothing is sent to another company.' },
  setting: { key: 'holdSetting', fallback: 'A setting in your bookkeeping service has to be changed first. The accounting pages say which. What waits goes by itself after that.' },
  'switched-off': { key: 'holdSwitchedOff', fallback: 'The bookkeeping add-on is switched off. What waits is kept until it is on again.' },
  copied: { key: 'holdCopied', fallback: 'This looks like a copy of the server that was connected. Only one of the two may send. Open the books and say which.' },
  restored: { key: 'holdRestored', fallback: 'A backup was put back. Look through what waits before anything is sent again.' },
  away: { key: 'holdAway', fallback: 'This server stood still for more than a day, and nobody could find out what was sent to your books meanwhile. Look there, and then say whether this server may go on.' },
  stopped: { key: 'holdStopped', fallback: 'The books hold other figures than the ones that were sent. Everything waits until you have looked at it.' },
  paused: { key: 'holdPaused', fallback: 'Sending was paused by hand. It goes on when someone turns it on again.' },
};

function noticeOf(channel: OutsideChannel, news: News): Notice {
  const company = channel.remoteName;
  switch (news.what) {
    case 'hold':
      if (news.hold === 'away' && news.about !== null) {
        return {
          kind: 'books.hold',
          title: { key: 'holdTitle', fallback: 'Nothing goes to {company} right now' },
          body: { key: 'holdOther', fallback: 'This server stood still, and meanwhile something was sent in its name: {number} is in your books, and this server knows nothing of it. This may be an old copy. Only one of the two may send. Open the books and say which.' },
          values: { company, number: news.about },
        };
      }
      return { kind: 'books.hold', title: { key: 'holdTitle', fallback: 'Nothing goes to {company} right now' }, body: HOLDS[news.hold], values: { company } };
    case 'slow':
      if (news.code === 'look') {
        return {
          kind: 'books.slow',
          title: { key: 'lookTitle', fallback: 'What was sent to {company} has not been checked for days' },
          body: { key: 'lookBody', fallback: 'Every night we look whether what was sent is still the same there. That has failed for three days, so a change, a deletion or a double would not be noticed.' },
          values: { company },
        };
      }
      if (news.code === 'clock') {
        return {
          kind: 'books.slow',
          title: { key: 'clockTitle', fallback: 'Nothing goes to {company}: this server’s clock is wrong' },
          body: { key: 'clockBody', fallback: 'The clocks of this server and of its database differ by more than two minutes. Sending waits until they agree, so that nothing is sent twice.' },
          values: { company },
        };
      }
      if (news.code === 'gap') {
        return {
          kind: 'books.slow',
          title: { key: 'slowTitle', fallback: '{company} has not taken anything for six hours' },
          body: { key: 'slowGapBody', fallback: 'This server stood still for more than a day, and it cannot find out what was sent to your books meanwhile. Nothing is sent until it can. If that does not work for a day, you will be asked.' },
          values: { company },
        };
      }
      return news.code === 'app'
        ? {
            kind: 'books.slow',
            title: { key: 'slowAppTitle', fallback: 'Some records could not be read for the books' },
            body: { key: 'slowAppBody', fallback: 'For six hours, not everything that belongs in {company} could be collected. It is tried again every ten minutes. Check the connection to your database.' },
            values: { company },
          }
        : {
            kind: 'books.slow',
            title: { key: 'slowTitle', fallback: '{company} has not taken anything for six hours' },
            body: { key: 'slowBody', fallback: 'The bookkeeping service is busy or cannot be reached. What waits is kept and goes by itself. Nothing is sent twice.' },
            values: { company },
          };
    case 'needs-you':
      return {
        kind: 'books.needs-you',
        title: { key: 'needsTitle', fallback: '{count, plural, one {One entry for the books needs you} other {# entries for the books need you}}' },
        body: { key: 'needsBody', fallback: 'They have not gone to {company}. Open the books to see why, and what to do.' },
        values: { company, count: news.sends.length },
      };
    case 'no-answer':
      return {
        kind: 'books.no-answer',
        title: { key: 'unsureTitle', fallback: '{count, plural, one {One entry for the books has no answer yet} other {# entries for the books have no answer yet}}' },
        body: { key: 'unsureBody', fallback: 'They have waited for hours. We keep looking in {company} and send nothing twice. You don’t have to do anything yet.' },
        values: { company, count: news.sends.length },
      };
    case 'changed':
      return {
        kind: 'books.changed',
        title: { key: 'changedTitle', fallback: '{count, plural, one {One entry is no longer the same in the books} other {# entries are no longer the same in the books}}' },
        body: { key: 'changedBody', fallback: 'They were changed, voided, deleted or doubled in {company}, or changed here after they were sent. Nothing is changed there by us.' },
        values: { company, count: news.sends.length },
      };
  }
}

/** Tells everyone who may see to it. Throws when it reached nobody: untold is not told. */
async function tell(deps: BooksNoticeDeps, notice: Notice): Promise<void> {
  const people = await holdersOf(deps.meta, PERMISSIONS.booksManage);
  // Somebody has to see it. First as each person set their notices; if that shows it to nobody, to all of them.
  const reached = (await tellEach(deps, notice, people, true)) || (await tellEach(deps, notice, people, false));
  if (!reached) throw new Error('Nobody could be told about the books.');
}

async function tellEach(deps: BooksNoticeDeps, notice: Notice, people: readonly string[], asSet: boolean): Promise<boolean> {
  let told = false;
  for (const userId of people) {
    try {
      const i18n = await translatorFor(deps.meta, userId);
      // i18n-dynamic-key: each notice names its words under `addOns:books.notice.`, with the English beside them.
      const say = (part: Word) => i18n.t(`addOns:books.notice.${part.key}`, { defaultValue: part.fallback, ...notice.values });
      const row = await notify(deps.meta, { userId, kind: notice.kind, title: say(notice.title), body: say(notice.body), actionUrl: '/studio/add-ons' }, { at: (deps.now ?? Date.now)(), ...(asSet ? {} : { respectPrefs: false, email: false }), ...(deps.hub === undefined ? {} : { hub: deps.hub }) });
      if (row !== null) told = true;
    } catch {
      // One person's notice failing never stops the others'.
    }
  }
  return told;
}

export const tellBooks = (deps: BooksNoticeDeps, channel: OutsideChannel, news: News): Promise<void> => tell(deps, noticeOf(channel, news));

/** A switch is on, and what it needs to know is still open. */
export const tellBooksAsk = (deps: BooksNoticeDeps, channel: OutsideChannel): Promise<void> =>
  tell(deps, {
    kind: 'books.asks',
    title: { key: 'asksTitle', fallback: 'The books wait for an answer from you' },
    body: { key: 'asksBody', fallback: 'A switch for {company} is on, but a question about it is open. Nothing of it is sent until it is answered.' },
    values: { company: channel.remoteName },
  });

/** Another person signs in for the books now: that is how a hostile one is noticed. */
export const tellBooksPerson = (deps: BooksNoticeDeps, channel: OutsideChannel, account: string): Promise<void> =>
  tell(deps, {
    kind: 'books.person',
    title: { key: 'personTitle', fallback: 'Another account now signs in for {company}' },
    body: { key: 'personBody', fallback: '{account} was connected in place of the one before. If you don’t know it, disconnect it in Add-ons.' },
    values: { company: channel.remoteName, account },
  });
