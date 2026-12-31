// SPDX-License-Identifier: MIT
/**
 * What the books say in plain words: why something was refused, why an entry
 * waits, and what a person can do about it. The words are in every language
 * under `addOns:books`; the codes beside them are for programs.
 *
 * An order is named by its number, never by a person's name.
 */
import type { I18nInstance } from '@adminium/i18n/server';
import type { OutsideSend } from '@adminium/meta';

import { currencyScale } from '@adminium/manifest';

import type { BooksCardsProof, BooksWhy, CardsNotSent, ProvedRow, RefundNote } from './sources.js';
import { isAsked } from './takings/standing.js';

type Group = 'refused' | 'stuck' | 'check' | 'why' | 'leftOut' | 'line' | 'customer' | 'proof' | 'refund';
type Detail = Readonly<Record<string, unknown>>;

const camel = (code: string): string => code.replace(/-([a-z0-9])/g, (_, next: string) => next.toUpperCase());

/** Codes that say the same thing to a person. */
const REFUSED: Record<string, string> = {
  'no-company': 'gone',
  'no-entry': 'gone',
  'no-file': 'gone',
  'no-line': 'gone',
  'no-question': 'gone',
  'no-rule': 'gone',
  unavailable: 'down',
  'no-such-answer': 'changed',
  'moved-on': 'changed',
  off: 'changed',
  'too-late': 'wentAlready',
};
/** Why nothing goes at all: the words of its notice, which name the way out. */
const HOLDS: Record<string, string> = { 'sign-in': 'holdSignIn', setup: 'holdSetup', permission: 'holdPermission', company: 'holdCompany', setting: 'holdSetting', 'switched-off': 'holdSwitchedOff', copied: 'holdCopied' };
const STUCK: Record<string, string> = { 'no-match': 'noMatch', 'base-left-out': 'baseMissing' };
const LEFT_OUT: Record<string, string> = { 'old-invoice': 'beforeStart' };

export const BOOKS_LINE_WORDS = ['sales', 'delivery', 'packs', 'memberships', 'cards', 'cards-other', 'open', 'tips', 'rounding', 'over', 'cash', 'card', 'transfer', 'online', 'exempt', 'reverse-charge'] as const;

/** At most this many orders are named in one sentence. */
const NAMED_MAX = 5;

export function booksWords(i18n: I18nInstance) {
  const locale = i18n.language;
  // i18n-dynamic-key: every code has its words under `addOns:books.<group>.`; a test holds the list of codes against them.
  const say = (group: Group | 'notice', key: string, values: Detail = {}): string => i18n.t(`addOns:books.${group}.${key}`, { ...values });
  const has = (group: Group, key: string): boolean => i18n.exists(`addOns:books.${group}.${key}`);

  const list = (names: readonly string[]): string => `${new Intl.ListFormat(locale, { type: names.length > NAMED_MAX ? 'unit' : 'conjunction' }).format(names.slice(0, NAMED_MAX))}${names.length > NAMED_MAX ? ' …' : ''}`;
  const strings = (value: unknown): string[] => (Array.isArray(value) ? value.map(String).filter((one) => one !== '') : []);
  const day = (value: unknown): string => (typeof value === 'string' ? new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`)) : '');
  const month = (value: unknown): string => (typeof value === 'string' ? new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${value}-01T00:00:00Z`)) : '');

  /** `biller:sales.1900` as a person says it. A way of paying that only the app knows stays as the app calls it. */
  function line(name: string): string {
    const online = name.startsWith('online:');
    const [key = '', rate] = (online ? 'online' : name.slice(name.indexOf(':') + 1)).split('.');
    const what = (BOOKS_LINE_WORDS as readonly string[]).includes(key) ? say('line', camel(key)) : key;
    if (online) return `${what} (${name.slice('online:'.length)})`;
    return rate === undefined || !/^\d+$/.test(rate) ? what : say('line', 'atRate', { line: what, rate: new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2 }).format(Number(rate) / 10_000) });
  }

  const orders = (rows: readonly { label: string }[] | undefined): string => (rows === undefined || rows.length === 0 ? say('check', 'someOrders') : list([...new Set(rows.map((one) => one.label))]));

  function stuck(what: { code: string | null; part?: string | null; ref?: string | null }, number: string, rows?: readonly { label: string }[]): string {
    const code = what.code ?? '';
    if (code === 'does-not-add-up') {
      const check = camel(what.ref ?? '');
      return what.part === 'check' && has('check', check) ? say('check', check, { orders: orders(rows), number }) : say('stuck', 'sums', { number });
    }
    const key = STUCK[code] ?? camel(code);
    return has('stuck', key) ? say('stuck', key, { number, line: what.ref == null ? '' : line(what.ref) }) : say('stuck', 'refused', { number });
  }

  /** A sum in whole minor units, as this language writes it. */
  function money(minor: number, currency: string): string {
    const decimals = currencyScale(currency);
    return new Intl.NumberFormat(locale, { style: 'currency', currency, minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(minor / 10 ** decimals);
  }

  /** What changed of a day that was left out, with what it came to before and comes to now. The entry itself is only the difference. */
  function changed(send: Partial<Pick<OutsideSend, 'total' | 'tax' | 'currency'>>, was: { total: number; tax: number } | null): string {
    const [total, tax, currency] = [send.total ?? 0, send.tax ?? 0, send.currency];
    if (was === null || currency === undefined) return say('leftOut', 'changed');
    const sums = { before: money(was.total, currency), after: money(was.total + total, currency), taxBefore: money(was.tax, currency), taxAfter: money(was.tax + tax, currency) };
    return say('leftOut', total === 0 && tax === 0 ? 'changedSplit' : 'changedSums', sums);
  }

  return {
    line,
    stuck,
    why: (why: BooksWhy): string => say('why', camel(why)),
    /** Why a line stands there. One that was changed after it went says both sums: after a second change its figure alone, counted from what went, leads wrong. */
    whyOf({ why, currency, sums }: Pick<ProvedRow, 'why' | 'currency' | 'sums'>): string {
      const both = sums === undefined || (why !== 'by-hand' && (why !== 'changed' || sums.went === sums.now)) ? null : { before: money(sums.went, currency), after: money(sums.now, currency) };
      return both === null ? say('why', camel(why)) : say('why', why === 'changed' ? 'changedSums' : 'byHandSums', both);
    },

    /** What the comparison comes to. It never says equal without saying what of it a person has seen to. */
    proof(of: { equal: boolean; seen: number; undated: number; more: boolean; cardsWait?: readonly string[] | undefined }): string {
      const first = !of.equal ? say('proof', 'differs') : of.seen === 0 ? say('proof', 'equal') : say('proof', 'equalSeen', { count: of.seen });
      return [first, ...(of.undated === 0 ? [] : [say('proof', of.more ? 'undatedMore' : 'undated', { count: of.undated })]), ...(of.cardsWait === undefined || of.cardsWait.length === 0 ? [] : [say('proof', 'cardsWait', { apps: list(of.cardsWait) })])].join(' ');
    },

    /** Whether what is left on the gift cards is what the books owe on them. `place`: whose cards they are. */
    cards(of: Pick<BooksCardsProof, 'apps' | 'byHand' | 'differs' | 'notSent'>, currency: string, place: string): string {
      const named = (key: 'differs' | 'notSent'): string => list(of.apps.filter((one) => one[key] !== 0).map((one) => one.app)) || place;
      // Once a person has entered some of it by hand, nobody can tell whose the rest is.
      if (of.differs !== 0) return say('proof', 'cardsDiffer', { sum: money(Math.abs(of.differs), currency), apps: of.byHand === 0 ? named('differs') : place });
      return of.notSent === 0 ? say('proof', 'cardsEqual') : say('proof', 'cardsNotAll', { sum: money(Math.abs(of.notSent), currency), apps: named('notSent') });
    },

    /** Gift cards sold on an add-on's own page that nobody sends. */
    cardsNotSent: (of: Pick<CardsNotSent, 'app' | 'from' | 'count' | 'sums'>): string => say('proof', 'cardsNotSent', { app: of.app, count: of.count, month: month(of.from.slice(0, 7)), sum: list(of.sums.map((one) => money(one.total, one.currency))) }),

    /** Why an entry is not in the books, as it was written down. Null: it is there. `was`: what a day that was left out came to, where this is what changed of it. */
    entry(send: Pick<OutsideSend, 'state' | 'code' | 'part' | 'ref' | 'number' | 'reason'> & Partial<Pick<OutsideSend, 'blamed' | 'kind' | 'source' | 'total' | 'tax' | 'currency'>>, was?: { total: number; tax: number } | null): string | null {
      switch (send.state) {
        case 'sent':
          return null;
        case 'needs-you':
          return stuck(send, send.number, send.blamed?.map((label) => ({ label })));
        case 'closed-month':
          return say('why', 'closedMonth');
        case 'prepared':
          return send.kind !== undefined && send.source !== undefined && isAsked({ kind: send.kind, source: send.source }) ? changed(send, was ?? null) : say('why', 'needsYes');
        case 'left-out': {
          const key = LEFT_OUT[send.code ?? ''] ?? camel(send.code ?? '');
          if (send.reason === null && send.code === 'test-payment') return say('why', 'testPayment');
          return send.reason === null && has('leftOut', key) ? say('leftOut', key) : say('why', 'leftOut');
        }
        default:
          return say('why', 'onItsWay');
      }
    },

    /** A refund that handed out another sum than it says came back, and how it was booked. */
    refundOff: (of: Pick<RefundNote, 'label' | 'currency' | 'total' | 'why'>): string => say('refund', of.why, { order: of.label, sum: money(Math.abs(of.total), of.currency) }),

    /** Why nothing goes at all, and the way out. `about`: the number of the document in the books that is the reason. */
    hold: (hold: string, company: string, about: string | null): string => say('notice', hold === 'away' && about !== null ? 'holdOther' : `hold${camel(`-${hold}`)}`, { company, number: about ?? '' }),

    /** Why something could not be done, and what to do instead. */
    refused(reason: string, detail: Detail = {}): string {
      const [settings, fields, apps, numbers] = [strings(detail['settings']), strings(detail['customer']), strings(detail['apps']), strings(detail['numbers'])];
      if (settings.length > 0) return say('refused', 'settings', { settings: list(settings) });
      if (HOLDS[reason] !== undefined) return say('notice', HOLDS[reason]);
      if (reason === 'customer-fields') return fields.length === 0 ? say('refused', 'customerFieldsNone') : say('refused', 'customerFields', { fields: list(fields.map((one) => say('customer', one))) });
      if (reason === 'row-taken') return say('stuck', 'rowTaken');
      const key = reason === 'month-not-over' && apps.length > 0 ? 'monthNotIn' : (REFUSED[reason] ?? camel(reason));
      return say('refused', has('refused', key) ? key : 'cannot', {
        apps: list(apps),
        numbers: list(numbers),
        count: Number(detail['count'] ?? 0),
        month: month(detail['month']),
        day: day(detail['day']),
        line: typeof detail['line'] === 'string' ? line(detail['line']) : '',
      });
    },
  };
}
export type BooksWords = ReturnType<typeof booksWords>;
