// SPDX-License-Identifier: MIT
/**
 * Words and checks the privacy page's tabs share: the https check on the
 * notice's address, what an erasure's "What goes" and "What stays" say, and
 * the refusal when the server's address keys cannot be read.
 */
import { getI18nInstance, t } from '../../i18n/t.js';
import { isHttpsAddress, type GoesItem, type StaysItem } from './privacyApi.js';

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

/** What somebody is called in a list or a dialog: their name, else the record they are. */
export const nameOf = (person: { name: string | null; key: string }): string => person.name ?? t('studio:privacy.children.noName', 'No name (record {key})', { key: person.key });

/** The list somebody is on, and its app: two people of one name are told apart by it. */
export const listOf = (person: { label: string; app: string }): string => t('studio:privacy.person.inApp', '{label} — {app}', { label: person.label, app: person.app });

/** Who else the address stands for, and that nothing of theirs is touched. */
export const othersWords = (others: readonly { name: string | null; key: string; label: string; app: string }[]): string =>
  t('studio:privacy.sharing.others', 'Also gets letters at this address, and stays as it is: {people}.', {
    people: new Intl.ListFormat(getI18nInstance()?.language ?? 'en-US', { style: 'long', type: 'unit' }).format(others.map((one) => `${nameOf(one)} (${listOf(one)})`)),
  });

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
    case 'text-records':
      return t('studio:privacy.erase.goes.textRecords', '{count, plural, one {# text message record} other {# text message records}}', { count });
    case 'received-mail':
      return t('studio:privacy.erase.goes.receivedMail', '{count, plural, one {# e-mail they sent in} other {# e-mails they sent in}}', { count });
    case 'found-people':
      return t('studio:privacy.erase.goes.foundPeople', '{count, plural, one {# record} other {# records}} of where they were found in {label}, with the mails that told them', { count, label });
  }
}

/** Several lists with a balance left are one sentence, not one each (null: at most one of them, worded as itself). */
export function heldStayWords(stays: readonly StaysItem[]): { line: string; kept: string } | null {
  const held = stays.filter((item) => item.kind === 'held-values');
  if (held.length < 2) return null;
  const list = new Intl.ListFormat(getI18nInstance()?.language ?? 'en-US', { style: 'long', type: 'unit' }).format(held.map((item) => t('studio:privacy.erase.stays.heldIn', '{count} in {label}', { count: item.count ?? 0, label: item.label ?? item.table ?? '' })));
  return {
    line: t('studio:privacy.erase.stays.heldMany', 'Packs, cards or credits still with a balance, so the holder can use them: {list}.', { list }),
    kept: t('studio:privacy.erase.stays.heldManyKept', 'Their name and address go once each is used up or expires.'),
  };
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
    case 'held-values':
      return {
        line: t('studio:privacy.erase.stays.heldValues', '{count, plural, one {# pack, gift card or credit} other {# packs, gift cards or credits}} in {label} still with a balance, so the holder can use it.', { count, label }),
        kept: t('studio:privacy.erase.stays.heldValuesKept', 'Their name and address go once it is used up or expires.'),
      };
    case 'memberships':
      return {
        line: t('studio:privacy.erase.stays.memberships', '{count, plural, one {# live membership} other {# live memberships}} in {label}, with the member’s row, so it runs to the end of the period paid for. It is cancelled there, and the member is told.', { count, label }),
        kept: t('studio:privacy.erase.stays.membershipsKept', 'Their name and address go once the membership has ended.'),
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
              : t('studio:privacy.erase.stays.lawTax', '{count, plural, one {# row} other {# rows}} in {label}, because tax law needs them.', { count, label });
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
  }
}
