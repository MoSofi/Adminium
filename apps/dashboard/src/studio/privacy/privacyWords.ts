// SPDX-License-Identifier: MIT
/**
 * Words and checks the privacy page's tabs share: the https check on the
 * notice's address, what an erasure's "What goes" and "What stays" say, and
 * the refusal when the server's address keys cannot be read.
 */
import { ApiError } from '../../app/api.js';
import { getI18nInstance, t } from '../../i18n/t.js';
import { isHttpsAddress, type DeskItem, type DeskLeft, type FoundSource, type GoesItem, type LeftColumn, type StaysItem } from './privacyApi.js';

/** The https check the notice's address field shows as it is typed: blank is not refused here (Save stays off instead). */
export function noticeUrlError(value: string): string | null {
  if (value.trim() === '' || isHttpsAddress(value)) return null;
  return t('studio:privacy.notice.httpsOnly', 'Use an address that starts with https, such as https://www.example.com/privacy.');
}

/** 403 `STAFF_ADDRESS`: a staff account's address, refused to whoever does not manage privacy for the whole workspace. */
export function staffAddressWords(): string {
  return t('studio:privacy.person.staffAddress', 'This address belongs to a member of staff here. Only someone who manages privacy for the whole server can look it up or erase it.');
}

/** Whether a refusal is the staff-address one. */
export function isStaffAddress(failure: unknown): boolean {
  return typeof failure === 'object' && failure !== null && (failure as { code?: unknown }).code === 'STAFF_ADDRESS';
}

/** 503 `ADDRESS_KEYS_LOCKED`: the server cannot read its address keys, so it neither searches nor erases. */
export function lockedWords(): string {
  return t('studio:privacy.person.locked', 'This server can’t read its address keys (its secret was changed), so nobody can be found or erased. Ask whoever runs this server.');
}

/**
 * The person's erased address, as typed to confirm: the same address in any
 * case, with spaces around it or not (the server compares the same way).
 */
export function confirmMatches(typed: string, address: string): boolean {
  const want = address.trim().toLowerCase();
  return want !== '' && typed.trim().toLowerCase() === want;
}

/**
 * The number typed again to confirm an erasure by phone: the same digits as
 * the number they were looked up by, spaces, dashes and brackets aside. The
 * server compares the two as numbers and refuses a mismatch on its own.
 */
export function phoneConfirmMatches(typed: string, phone: string): boolean {
  const digits = (value: string): string => value.trim().replace(/[\s().-]/gu, '');
  const want = digits(phone);
  return /\d{3}/u.test(want) && digits(typed) === want;
}

/** A name typed again: any case, spaces around it or not, as the server compares it. */
export function nameMatches(typed: string, name: string): boolean {
  const plain = (value: string): string => value.normalize('NFC').trim().replace(/\s+/gu, ' ').toLocaleLowerCase();
  return plain(name) !== '' && plain(typed) === plain(name);
}

/** 409 `people-changed`: somebody ticked is known by other rows, or another name, since the list was made. */
export function peopleChanged(failure: unknown): boolean {
  return failure instanceof ApiError && failure.status === 409 && (failure.details as { reason?: unknown } | undefined)?.reason === 'people-changed';
}
export const peopleChangedWords = (): string => t('studio:privacy.people.changed', 'What is known of these people has changed. Search again.');

/** What somebody with no name on file is called, in a list or a dialog. */
export const noName = (): string => t('studio:privacy.people.unnamed', 'No name');

/** What the apps are called, by key; a key none is known for is said as it is. */
export type AppNames = Readonly<Record<string, string>>;

/** The list somebody is on, and its app: two people of one name are told apart by it. */
export const listOf = (person: { label: string; app: string }, names: AppNames = {}): string => t('studio:privacy.person.inApp', '{label} — {app}', { label: person.label, app: names[person.app] ?? person.app });

/** Several things as the reader's language lists them. */
export const listed = (items: readonly string[]): string => new Intl.ListFormat(getI18nInstance()?.language ?? 'en-US', { style: 'long', type: 'unit' }).format(items);

/** What a source is called: an app table's own label (and its app), else Adminium's store by its kind. */
export function sourceLabel(source: Pick<FoundSource, 'kind' | 'label' | 'app' | 'held'>, names: AppNames = {}): string {
  if (source.label !== null) {
    const label = source.held === 'row' ? t('studio:privacy.person.heldOf', '{label} (what they hold)', { label: source.label }) : source.held === 'trail' ? t('studio:privacy.person.trailOf', '{label} (what happened to what they hold)', { label: source.label }) : source.kind === 'copy' ? t('studio:privacy.person.copyOf', '{label} (copies of them)', { label: source.label }) : source.label;
    return source.app === null || source.app === '' ? label : t('studio:privacy.person.inApp', '{label} — {app}', { label, app: names[source.app] ?? source.app });
  }
  switch (source.kind) {
    case 'consent':
      return t('studio:privacy.person.kind.consent', 'Consent history');
    case 'consent-confirmations':
      return t('studio:privacy.person.kind.consentConfirmations', 'Sign-ups confirmed by e-mail, or waiting for it');
    case 'stop-list':
      return t('studio:privacy.person.kind.stopList', 'Do-not-email list');
    case 'campaign-mail':
      return t('studio:privacy.person.kind.campaignMail', 'Campaign e-mails');
    case 'campaign-failures':
      return t('studio:privacy.person.kind.campaignFailures', 'Campaign sends that failed');
    case 'documents':
      return t('studio:privacy.person.kind.documents', 'Documents');
    case 'invoices':
      return t('studio:privacy.person.kind.invoices', 'Invoices');
    case 'payments':
      return t('studio:privacy.person.kind.payments', 'Payments');
    case 'payment-events':
      return t('studio:privacy.person.kind.paymentEvents', 'Messages from the payment services');
    case 'automation-runs':
      return t('studio:privacy.person.kind.automationRuns', 'Rule runs');
    case 'notifications':
      return t('studio:privacy.person.kind.notifications', 'Notifications to staff');
    case 'files':
      return t('studio:privacy.person.kind.files', 'Files on their rows');
    case 'shipping-labels':
      return t('studio:privacy.person.kind.shippingLabels', 'Parcels and labels');
    case 'form-answers':
      return t('studio:privacy.person.kind.answers', 'Form answers');
    case 'form-invitations':
      return t('studio:privacy.person.kind.invitations', 'Survey invitations');
    case 'form-files':
      return t('studio:privacy.person.kind.answerFiles', 'Files sent with form answers');
    case 'page-visits':
      return t('studio:privacy.sources.visits', 'Pages they saw');
    case 'reviews':
      return t('studio:privacy.person.kind.reviews', 'Reviews');
    case 'surface-invites':
      return t('studio:privacy.person.kind.surfaceInvites', 'Invitations to customer surfaces');
    // A chat's tables always come with their own label: their words here are a floor, never met.
    case 'people':
    case 'copy':
    case 'outbox':
    case 'chat-conversations':
    case 'chat-messages':
    case 'chat-choices':
    case 'found-people':
    case 'found-people-mail':
    case 'found-people-fields':
      return t('studio:privacy.person.kind.appRows', 'Rows in an app');
    default:
      // A newer server's kind, on a page loaded before the update.
      source.kind satisfies never;
      return t('studio:privacy.person.kind.other', 'Other entries');
  }
}

/** What goes that this page has no words for (a newer server's, on a page loaded before the update): counted, never a crash. */
const otherWords = (count: number): string => t('studio:privacy.erase.goes.other', '{count, plural, one {# other entry} other {# other entries}}', { count });

/** How many open requests are named; the count says the rest. */
const OPEN_NAMED = 10;

/** What a support desk leaves for a person to see to before somebody is erased. */
export function deskLeftWords(desk: DeskLeft | null | undefined): string[] {
  if (desk === null || desk === undefined) return [];
  const { openTickets, notesToCheck, mailboxCopies } = desk;
  const codes = `${openTickets.slice(0, OPEN_NAMED).join(', ')}${openTickets.length > OPEN_NAMED ? ', …' : ''}`;
  return [
    ...(openTickets.length === 0 ? [] : [t('studio:privacy.erase.desk.open', '{count, plural, one {# request of theirs is} other {# requests of theirs are}} still open: {codes}. Afterwards there is no address left to answer to.', { count: openTickets.length, codes })]),
    ...mailboxCopies.map(({ mailbox, count }) => t('studio:privacy.erase.desk.mailbox', '{count, plural, one {# e-mail of theirs stays} other {# e-mails of theirs stay}} in the mailbox {mailbox}. Adminium deletes nothing there: do it yourself.', { count, mailbox })),
    ...(notesToCheck === 0 ? [] : [t('studio:privacy.erase.desk.notes', '{count, plural, one {# internal note on their requests} other {# internal notes on their requests}} may name them. Read through and take out what is theirs.', { count: notesToCheck })]),
  ];
}

/** What a support desk loses of them: the server names each by a key, never by words. */
function deskWords(key: string | undefined, count: number): string {
  const item = key as DeskItem | undefined;
  switch (item) {
    case 'addresses':
      return t('studio:privacy.erase.goes.desk.addresses', '{count, plural, one {# e-mail address} other {# e-mail addresses}} the help desk keeps', { count });
    case 'files':
      return t('studio:privacy.erase.goes.desk.files', '{count, plural, one {# file} other {# files}} they sent with their requests', { count });
    case 'subjects':
      return t('studio:privacy.erase.goes.desk.subjects', '{count, plural, one {# request’s subject and text} other {# requests’ subjects and texts}}', { count });
    case 'customerMessages':
      return t('studio:privacy.erase.goes.desk.customerMessages', '{count, plural, one {# message} other {# messages}} they wrote in their requests', { count });
    case 'chatLines':
      return t('studio:privacy.erase.goes.desk.chatLines', '{count, plural, one {# chat line of theirs in a request} other {# chat lines of theirs in requests}}', { count });
    case 'cc':
      return t('studio:privacy.erase.goes.desk.cc', 'their address in copy on {count, plural, one {# request} other {# requests}}', { count });
    case 'held':
      return t('studio:privacy.erase.goes.desk.held', '{count, plural, one {# e-mail from them that the help desk held back} other {# e-mails from them that the help desk held back}}', { count });
    case 'ratingComments':
      return t('studio:privacy.erase.goes.desk.ratingComments', '{count, plural, one {# comment they left with a rating} other {# comments they left with a rating}}', { count });
    case 'noteFiles':
      return t('studio:privacy.erase.goes.desk.noteFiles', '{count, plural, one {# file of theirs on an internal note} other {# files of theirs on internal notes}}', { count });
    case undefined:
    default:
      item satisfies undefined;
      return otherWords(count);
  }
}

/** One "What goes" item, its count first so the number can be set in mono. */
export function goesWords(item: GoesItem): string {
  const label = item.label ?? item.table ?? '';
  const count = item.count;
  switch (item.kind) {
    case 'people':
      return t('studio:privacy.erase.goes.people', '{count, plural, one {# row} other {# rows}} in {label}', { count, label });
    case 'copy':
      if (item.held === true) return t('studio:privacy.erase.goes.held', '{count, plural, one {# thing they hold} other {# things they hold}} in {label}', { count, label });
      return t('studio:privacy.erase.goes.copy', '{count, plural, one {# copy} other {# copies}} in {label}', { count, label });
    case 'outbox':
      return t('studio:privacy.erase.goes.outbox', '{count, plural, one {# e-mail} other {# e-mails}} in {label}', { count, label });
    case 'consent':
      return t('studio:privacy.erase.goes.consent', '{count, plural, one {# consent entry} other {# consent entries}}', { count });
    case 'consent-confirmations':
      return t('studio:privacy.erase.goes.consentConfirmations', '{count, plural, one {# sign-up confirmed by e-mail, or waiting for it} other {# sign-ups confirmed by e-mail, or waiting for it}}', { count });
    case 'campaign-mail':
      return t('studio:privacy.erase.goes.campaignMail', '{count, plural, one {# campaign e-mail} other {# campaign e-mails}}', { count });
    case 'files':
      return t('studio:privacy.erase.goes.files', '{count, plural, one {# file} other {# files}}', { count });
    case 'shipping-labels':
      return t('studio:privacy.erase.goes.shippingLabels', '{count, plural, one {# shipping label file} other {# shipping label files}}', { count });
    case 'form-answers':
      return t('studio:privacy.erase.goes.answers', '{count, plural, one {# form answer} other {# form answers}} in {label}', { count, label });
    case 'form-files':
      return t('studio:privacy.erase.goes.answerFiles', '{count, plural, one {# file} other {# files}} sent with form answers in {label}', { count, label });
    case 'chat-conversations':
      return t('studio:privacy.erase.goes.chats', '{count, plural, one {# chat conversation} other {# chat conversations}} in {label}, with their messages', { count, label });
    case 'form-invitations':
      return t('studio:privacy.erase.goes.invitations', '{count, plural, one {# survey invitation} other {# survey invitations}} in {label}, kept without their address', { count, label });
    case 'page-visits':
      return t('studio:privacy.sources.visitsGoes', '{count, plural, one {# page visit} other {# page visits}}', { count });
    case 'reviews':
      return t('studio:privacy.erase.goes.reviews', '{count, plural, one {# review} other {# reviews}} in {label}, kept without their name', { count, label });
    case 'special':
      return t('studio:privacy.erase.goes.special', '{count, plural, one {# record kept apart, with its file} other {# records kept apart, with their files}}: health answers, proofs', { count });
    case 'surface-invites':
      return t('studio:privacy.erase.goes.surfaceInvites', '{count, plural, one {# invitation to a customer surface} other {# invitations to customer surfaces}}', { count });
    case 'status-links':
      return t('studio:privacy.erase.goes.statusLinks', '{count, plural, one {# private link to a status page} other {# private links to status pages}}', { count });
    case 'pin-codes':
      return t('studio:privacy.erase.goes.pinCodes', '{count, plural, one {# PIN for a shared tablet} other {# PINs for shared tablets}}', { count });
    case 'text-records':
      return t('studio:privacy.erase.goes.textRecords', '{count, plural, one {# text message record} other {# text message records}}', { count });
    case 'received-mail':
      return t('studio:privacy.erase.goes.receivedMail', '{count, plural, one {# e-mail they sent in} other {# e-mails they sent in}}', { count });
    case 'found-people':
      return t('studio:privacy.erase.goes.foundPeople', '{count, plural, one {# record} other {# records}} of where they were found in {label}, with the mails that told them', { count, label });
    case 'desk':
      return deskWords(item.label, count);
    default:
      item.kind satisfies never;
      return otherWords(count);
  }
}

/** Several lists with a balance left are one sentence, not one each (null: at most one of them, worded as itself). */
export function heldStayWords(stays: readonly StaysItem[]): { line: string; kept: string } | null {
  const held = stays.filter((item) => item.kind === 'held-values');
  if (held.length < 2) return null;
  const list = listed(held.map((item) => t('studio:privacy.erase.stays.heldIn', '{count} in {label}', { count: item.count ?? 0, label: item.label ?? item.table ?? '' })));
  return {
    line: t('studio:privacy.erase.stays.heldMany', 'Packs, cards or credits still with a balance, so the holder can use them: {list}.', { list }),
    kept: t('studio:privacy.erase.stays.heldManyKept', 'Their name and address go once each is used up or expires.'),
  };
}

/** What stands under the address their letters go to, as one sentence (null: nothing). */
export function elsewhereWords(stays: readonly StaysItem[], kind: 'other-address' | 'other-number', names: AppNames = {}): string | null {
  const items = stays.filter((item) => item.kind === kind);
  if (items.length === 0) return null;
  // A table by its name and app alone: what it is to the person is just what nobody knows here.
  const list = listed(items.map((item) => t('studio:privacy.erase.stays.heldIn', '{count} in {label}', { count: item.count ?? 0, label: sourceLabel({ kind: item.label === undefined ? (item.source ?? 'people') : 'people', label: item.label ?? null, app: item.app ?? null }, names) })));
  if (kind === 'other-number') return t('studio:privacy.erase.stays.otherNumber', 'With a number of theirs and no address: {list}. It may be somebody else, so it isn’t taken. Search for that number too.', { list });
  return t('studio:privacy.erase.stays.otherAddress', 'Under the address their letters go to: {list}. They never signed in with it, so it isn’t taken. Search for that address too.', { list });
}

/** A column that can't be emptied, by the names people know: "Members: Joined on". */
export function leftColumnWords(one: LeftColumn): string {
  return t('studio:privacy.erase.leftColumn', '{table}: {column}', { table: one.label ?? one.table, column: one.columnLabel ?? one.column });
}

/** One "What stays" item, and how long it stays (null: as long as its app keeps it). */
export function staysWords(item: StaysItem): { line: string; kept: string | null } {
  const count = item.count ?? 0;
  const label = item.label ?? item.table ?? '';
  const kept = item.forever
    ? t('studio:privacy.erase.stays.forGood', 'Kept for good.')
    : item.keptDays === null
      ? null
      : t('studio:privacy.erase.stays.days', '{count, plural, one {Kept for # day.} other {Kept for # days.}}', { count: item.keptDays });
  switch (item.kind) {
    case 'other-address':
    case 'other-number':
      return { line: elsewhereWords([item], item.kind) ?? '', kept: null };
    case 'held-values':
      return {
        line: t('studio:privacy.erase.stays.heldValues', '{count, plural, one {# pack, gift card or credit} other {# packs, gift cards or credits}} in {label} still with a balance, so the holder can use it.', { count, label }),
        kept: t('studio:privacy.erase.stays.heldValuesKept', 'Their name and address go once it is used up or expires.'),
      };
    case 'memberships':
      return {
        line:
          item.holds !== undefined
            ? t('studio:privacy.erase.stays.membershipsLinked', '{count, plural, one {# live membership} other {# live memberships}} in {label}, to the end of the period paid for. It is cancelled there, and a message goes to the address on it.', { count, label })
            : t('studio:privacy.erase.stays.memberships', '{count, plural, one {# live membership} other {# live memberships}} in {label}, with the member’s row, so it runs to the end of the period paid for. It is cancelled there, and the member is told.', { count, label }),
        kept:
          item.holds === 'payer'
            ? t('studio:privacy.erase.stays.membershipsPayer', 'Their own record is emptied now. The address on the membership belongs to whoever pays for it, and stays.')
            : item.holds === 'address'
              ? t('studio:privacy.erase.stays.membershipsAddress', 'Their own record is emptied now. Only the address on the membership stays, until it has ended.')
              : t('studio:privacy.erase.stays.membershipsKept', 'The address on it goes once the membership has ended.'),
      };
    case 'do-not-email':
      return { line: t('studio:privacy.erase.stays.doNotEmail', 'Their address stays on the do-not-email list as a code, so they’re never e-mailed again.'), kept: null };
    case 'app-rows': {
      const line =
        item.reason === 'health'
          ? t('studio:privacy.erase.stays.lawHealth', '{count, plural, one {# row} other {# rows}} in {label}, because health law needs them.', { count, label })
          : item.reason === 'contract'
            ? t('studio:privacy.erase.stays.lawContract', '{count, plural, one {# row} other {# rows}} in {label}, because a contract needs them.', { count, label })
            : item.reason === 'safety'
              ? t('studio:privacy.erase.stays.lawSafety', '{count, plural, one {# row} other {# rows}} in {label}, because safety law needs them.', { count, label })
              : item.reason === 'working-time'
                ? t('studio:privacy.erase.stays.lawWorkingTime', '{count, plural, one {# row} other {# rows}} in {label}, because working-time law needs them.', { count, label })
                : item.reason === 'tax'
                  ? t('studio:privacy.erase.stays.lawTax', '{count, plural, one {# row} other {# rows}} in {label}, because tax law needs them.', { count, label })
                  : t('studio:privacy.erase.stays.lawOther', '{count, plural, one {# row} other {# rows}} in {label}, because the law needs them.', { count, label });
      return { line, kept };
    }
    case 'documents':
      return { line: t('studio:privacy.erase.stays.documents', '{count, plural, one {# document, as it was sent.} other {# documents, as they were sent.}}', { count }), kept };
    case 'invoices':
      return { line: t('studio:privacy.erase.stays.invoices', '{count, plural, one {# invoice, because tax law needs it.} other {# invoices, because tax law needs them.}}', { count }), kept };
    case 'payments':
      return { line: t('studio:privacy.erase.stays.payments', '{count, plural, one {# payment record.} other {# payment records.}}', { count }), kept };
    case 'shipping-bookings':
      return { line: t('studio:privacy.erase.stays.shippingBookings', '{count, plural, one {# parcel booking with its tracking number. The carrier and the shipping service keep their own copy.} other {# parcel bookings with their tracking numbers. The carriers and the shipping service keep their own copies.}}', { count }), kept };
    case 'payment-events':
      return { line: t('studio:privacy.erase.stays.paymentEvents', '{count, plural, one {# message from a payment service.} other {# messages from the payment services.}}', { count }), kept };
    case 'automation-runs':
      return { line: t('studio:privacy.erase.stays.automationRuns', '{count, plural, one {# rule run in the rules’ history.} other {# rule runs in the rules’ history.}}', { count }), kept };
    case 'notifications':
      // The sweep counts from when a notification was read, and never takes an unread one.
      return {
        line: t('studio:privacy.erase.stays.notifications', '{count, plural, one {# notification to staff.} other {# notifications to staff.}}', { count }),
        kept: item.keptDays === null ? kept : t('studio:privacy.erase.stays.daysOnceRead', '{count, plural, one {Kept until read, then for # day.} other {Kept until read, then for # days.}}', { count: item.keptDays }),
      };
    case 'campaign-failures':
      return { line: t('studio:privacy.erase.stays.campaignFailures', '{count, plural, one {# failed campaign send, kept with the campaign’s send log.} other {# failed campaign sends, kept with the campaign’s send log.}}', { count }), kept };
    case 'exports':
      return { line: t('studio:privacy.erase.stays.exports', 'Data exports staff made of a table may hold them, until each one expires.'), kept };
    default:
      item.kind satisfies never;
      return { line: t('studio:privacy.erase.stays.other', '{count, plural, =0 {Other entries.} one {# other entry.} other {# other entries.}}', { count }), kept };
  }
}
