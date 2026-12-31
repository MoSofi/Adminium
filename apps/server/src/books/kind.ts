// SPDX-License-Identifier: MIT
/**
 * Books, as the sender of outside things knows them: turns an app's document
 * into the books' own by the owner's matching, asks the owner's switches, and
 * speaks to the one company this line was pinned to.
 */
import {
  ACCOUNTING_DOCUMENT_KINDS,
  documentProblems,
  isAccountingError,
  type AccountingAnswer,
  type AccountingDocument,
  type AccountingDocumentKind,
  type AccountingError,
  type AccountingProvider,
  type AccountingTraits,
  type HeldDocument,
} from '@adminium/add-on-contracts';
import type { BooksGear, OutsideChannel, OutsidePart, OutsideSeenTo } from '@adminium/meta';

import { OUTSIDE_TIMES, type Drafted, type HeldOutside, type News, type Opened, type Refused, type SendKind, type SendLink, type SendRow } from '../outside-sends/service.js';
import { isFileLine, type BooksFiles } from './file.js';
import { booksProviderFor, companyOf, serviceOf, type BooksProviderDeps } from './provider.js';
import { COLLECTIVE, type AppSides, type BooksAnswers, type BooksCheck, type BooksQuestion, type BooksSources } from './sources.js';

export const BOOKS_CHANNEL = 'books';

/** Where a line goes. */
export interface BooksMatch {
  account: string;
  taxCode: string | null;
  /** When it was said. */
  setAt?: number;
}

export interface BooksSwitch {
  gear: BooksGear;
  /** Nothing of this switch before it. */
  sinceDay: string;
  setAt?: number;
}

/** What the owner has said about a channel. */
export interface BooksWishes {
  matches(channelId: string): Promise<ReadonlyMap<string, BooksMatch>>;
  /** Switches nobody has touched are not in it: they are off. */
  rules(channelId: string): Promise<ReadonlyMap<string, BooksSwitch>>;
  answers(channelId: string): Promise<ReadonlyMap<string, { answer: string; about: string | null; setAt?: number }>>;
}

/** The switches and answers as they count right now. */
export interface BooksStanding {
  /** Off where an answer it needs is missing, whatever its gear was set to. */
  rules: ReadonlyMap<string, BooksSwitch>;
  answers: BooksAnswers;
  /** What a switch that was turned on waits for. */
  asks: readonly BooksQuestion[];
}

/** Whether the switches that wait for this question may go on. */
export const isAnswered = ({ needed }: Pick<BooksQuestion, 'needed'>, answer: string | null | undefined): boolean => needed === undefined || (needed.answer === null ? answer != null : answer === needed.answer);

export async function standingOf(deps: { sources: Pick<BooksSources, 'questions'>; wishes: Pick<BooksWishes, 'rules' | 'answers'> }, channel: OutsideChannel): Promise<BooksStanding> {
  const [set, given, questions] = await Promise.all([deps.wishes.rules(channel.id), deps.wishes.answers(channel.id), deps.sources.questions(channel)]);
  const rules = new Map(set);
  const answers = new Map<string, string>();
  const asks: BooksQuestion[] = [];
  for (const one of questions) {
    const said = given.get(one.question);
    // An answer to what was asked then is none to what is asked now.
    const answer = said !== undefined && said.about === one.about && one.options.includes(said.answer) ? said.answer : one.start;
    if (answer !== null) answers.set(one.question, answer);
    if (one.needed === undefined || isAnswered(one, answer)) continue;
    const waits = one.needed.rules.filter((rule) => (set.get(rule)?.gear ?? 'off') !== 'off');
    for (const rule of waits) rules.set(rule, { ...set.get(rule)!, gear: 'off' });
    if (waits.length > 0) asks.push(one);
  }
  return { rules, answers, asks };
}

export interface BooksKindDeps extends BooksProviderDeps {
  sources: BooksSources;
  wishes: BooksWishes;
  /** Add-ons that write a file instead of being called. */
  files: Pick<BooksFiles, 'of' | 'write'>;
  /** The rows among these that are only a try: sample data, and what a rehearsal made. */
  onlyTried?: (parts: readonly OutsidePart[]) => Promise<readonly SendRow[]>;
  tell: (channel: OutsideChannel, news: News) => Promise<void>;
  /** Tells the owner that a switch they turned on waits for an answer. Once for each thing asked. */
  asks?: (channel: OutsideChannel, questions: readonly BooksQuestion[]) => Promise<void>;
  /** The line stood still, and the books were asked what was made meanwhile. */
  lookedBack?: NonNullable<SendKind['lookedBack']>;
  /** At the start of each run: whether another person signs in now, and that people know it. */
  who?: (channel: OutsideChannel) => Promise<void>;
}

/** What a refusal of the books means to the sender. Only `UNAVAILABLE` leaves open whether something was made. */
export function refusalOf(error: AccountingError): Refused {
  switch (error.accountingError) {
    case 'UNAUTHORIZED':
      return { ok: false, how: 'hold', hold: 'sign-in' };
    case 'PERMISSION_MISSING':
      return { ok: false, how: 'hold', hold: 'permission' };
    case 'SETTING_NEEDED':
      return { ok: false, how: 'hold', hold: 'setting' };
    case 'COMPANY_MISSING':
      return { ok: false, how: 'hold', hold: 'company' };
    case 'RATE_LIMITED':
      return { ok: false, how: 'busy', retryAfterMs: error.retryAfterMs ?? null };
    case 'UNAVAILABLE':
      return { ok: false, how: 'unknown' };
    case 'CLOSED':
      return { ok: false, how: 'closed' };
    case 'NUMBER_TAKEN':
      return { ok: false, how: 'number-taken' };
    case 'NOT_MATCHED':
      return { ok: false, how: 'stuck', code: 'not-matched', part: error.part ?? null, ref: error.ref ?? null };
    case 'TARGET_MISSING':
      return { ok: false, how: 'stuck', code: 'target-missing' };
    case 'PLAN_LIMIT':
      return { ok: false, how: 'stuck', code: 'plan-limit' };
    case 'REFUSED':
      return { ok: false, how: 'stuck', code: 'refused' };
  }
}

/** A document as the sender knows it, with its page there where the provider has a word for that. */
const heldBy =
  (books: Pick<AccountingProvider, 'link'>, company: string) =>
  ({ id, kind, number, day, currency, total, tax, state, mark, party, version }: HeldDocument): HeldOutside => ({ id, number, day, currency, total, tax, state, mark, who: party, version, link: books.link?.({ company, kind, id }) ?? null });

type Body = Omit<AccountingDocument, 'on'>;

export function createBooksKind(deps: BooksKindDeps): SendKind {
  const now = deps.now ?? Date.now;

  /** One call to the provider: built for it, and over with it. */
  async function ask<T, R extends { ok: true }>(
    channel: OutsideChannel,
    signal: AbortSignal,
    ms: number,
    call: (provider: AccountingProvider) => Promise<AccountingAnswer<T>> | Refused,
    read: (answer: T, provider: AccountingProvider) => R,
  ): Promise<R | Refused> {
    const found = await booksProviderFor(deps, channel.accountId, { signal, until: now() + ms });
    // Nothing was asked, so nothing was made: never `unknown`.
    if (!found.ok) return found.reason === 'unavailable' ? { ok: false, how: 'busy', retryAfterMs: null } : { ok: false, how: 'hold', hold: found.reason };
    if (found.key !== serviceOf(channel)) return { ok: false, how: 'hold', hold: 'company' };
    const answer = await call(found.provider);
    if (isAccountingError(answer)) return refusalOf(answer);
    if (typeof answer === 'object' && answer !== null && 'how' in answer) return answer as Refused;
    return read(answer as T, found.provider);
  }

  function linkOf(channel: OutsideChannel, traits: AccountingTraits): SendLink {
    const company = companyOf(channel);
    const looks = OUTSIDE_TIMES.lookMs;
    return {
      batch: traits.batch,
      settleMs: traits.settleMs,
      closedUntil: (signal) => (traits.readsClosed ? ask(channel, signal, looks, (books) => books.closedUntil({ company }), (answer) => ({ ok: true as const, day: answer.day })) : Promise.resolve({ ok: true, day: null })),
      look: (kind, numbers, signal, afterPut = false) => ask(channel, signal, looks, (books) => books.find({ company, kind: kind as AccountingDocumentKind, numbers, ...(afterPut ? { afterPut } : {}) }), (answer, books) => ({ ok: true as const, found: answer.found.map(heldBy(books, company)) })),
      read: (kind, ids, signal) =>
        ask(channel, signal, looks, (books) => books.read({ company, documents: ids.map((id) => ({ kind: kind as AccountingDocumentKind, id })) }), (answer, books) => ({ ok: true as const, found: answer.documents.map(heldBy(books, company)) })),
      ...(traits.findsMarked
        ? {
            made: (mark: string, since: number, signal: AbortSignal) =>
              ask(channel, signal, OUTSIDE_TIMES.gapLookMs, (books) => books.marked({ company, mark, since: new Date(since).toISOString() }), (answer, books) => ({ ok: true as const, found: answer.documents.map(heldBy(books, company)) })),
          }
        : {}),
      put: ({ kind, body, on, mark, repeatKey }, signal) =>
        ask(
          channel,
          signal,
          OUTSIDE_TIMES.putMs,
          (books): Promise<AccountingAnswer<{ saved: HeldDocument }>> | Refused => {
            const document: AccountingDocument = { ...(body as Body), kind: kind as AccountingDocumentKind, on };
            if (document.number.length > books.traits.numberMax) return { ok: false, how: 'stuck', code: 'too-long' };
            if (document.kind === 'takings' && document.total === 0 && !books.traits.zeroTakings) return { ok: false, how: 'stuck', code: 'zero-day' };
            return books.put({ company, mark, repeatKey, document });
          },
          (answer, books) => ({ ok: true as const, saved: heldBy(books, company)(answer.saved) }),
        ),
    };
  }

  return {
    kind: BOOKS_CHANNEL,

    async open(channel): Promise<Opened> {
      if (isFileLine(channel)) {
        const found = await deps.files.of(channel);
        if (found === null) return { ok: false, down: true };
        if (found === 'switched-off') return { ok: false, hold: 'switched-off' };
        // The settings name other books now: what waits here is not theirs.
        return found.about.company?.id === companyOf(channel) ? { ok: true, link: null } : { ok: false, hold: 'company' };
      }
      const stop = new AbortController();
      const timer = setTimeout(() => stop.abort(), OUTSIDE_TIMES.lookMs);
      try {
        const found = await booksProviderFor(deps, channel.accountId, { signal: stop.signal, until: now() + OUTSIDE_TIMES.lookMs });
        if (!found.ok) return found.reason === 'unavailable' ? { ok: false, down: true } : { ok: false, hold: found.reason };
        if (found.key !== serviceOf(channel)) return { ok: false, hold: 'company' };
        const late = new Promise<AccountingError>((resolve) => stop.signal.addEventListener('abort', () => resolve({ accountingError: 'UNAVAILABLE' }), { once: true }));
        const answer = await Promise.race([found.provider.companies(), late]);
        if (isAccountingError(answer)) {
          const refused = refusalOf(answer);
          if (refused.how === 'hold') return { ok: false, hold: refused.hold };
          return refused.how === 'busy' ? { ok: false, busy: true, retryAfterMs: refused.retryAfterMs } : { ok: false, down: true };
        }
        // Pinned: another company is never taken instead, however alone it is there.
        if (!answer.companies.some((company) => company.id === companyOf(channel))) return { ok: false, hold: 'company' };
        return { ok: true, link: linkOf(channel, found.provider.traits) };
      } finally {
        clearTimeout(timer);
        stop.abort();
      }
    },

    async *collect(channel, fresh) {
      await deps.who?.(channel).catch(() => undefined);
      const { rules, answers, asks } = await standingOf(deps, channel);
      // Not told now is told at the next run; what is there is collected all the same.
      if (asks.length > 0) await deps.asks?.(channel, asks).catch(() => undefined);
      const on = new Set([...rules].filter(([, one]) => one.gear !== 'off').map(([rule]) => rule));
      if (on.size === 0) return;
      for await (const ref of deps.sources.collect(channel, on, fresh, answers)) if (on.has(deps.sources.ruleOf(ref))) yield ref;
    },

    async draft(channel, what): Promise<Drafted> {
      const { rules, answers } = await standingOf(deps, channel);
      const rule = rules.get(deps.sources.ruleOf(what));
      if (rule === undefined || rule.gear === 'off') return { ok: false, why: 'off' };
      const answer = await deps.sources.document(channel, { kind: what.kind, source: what.source, asDay: what.asDay, id: what.id }, answers);
      if (!answer.ok && answer.why !== 'failed') {
        // The change of a day that was left out: the day itself was put back and has it, or the rows are as they were.
        return answer.why === 'gone' && deps.sources.asks?.(what) === true ? { ok: false, why: 'gone', elsewhere: true } : answer;
      }
      const { document } = answer;
      const { number, day, due, currency, decimals, party, net, tax, total, parts } = document;
      const about = { number, day, currency, total, tax: what.kind === 'payment' || what.kind === 'refund' ? null : tax };
      const lookOnly = document.lookOnly === true;
      const shown: AppSides = { decimals, lines: document.lines.map(({ line, net: n, tax: t }) => ({ line, net: n, tax: t })), money: document.money.map(({ line, amount }) => ({ line, amount })) };
      if (!lookOnly && document.never === undefined && day < rule.sinceDay) return { ok: false, why: 'off' };
      if (!answer.ok) return { ok: false, why: 'stuck', code: 'does-not-add-up', part: 'check', ref: answer.check, about, parts, shown, ...(answer.rows === undefined ? {} : { rows: answer.rows }) };
      if (document.never !== undefined) return { ok: true, about, parts, body: null, who: null, byItself: false, never: document.never, shown };
      // Whoever reads the app leaves these out. One that slips through stops here, named, and never becomes a sale.
      const tried = (await deps.onlyTried?.(parts)) ?? [];
      if (tried.length > 0) return { ok: false, why: 'stuck', code: 'does-not-add-up', part: 'check', ref: 'sample' satisfies BooksCheck, about, parts, shown, rows: tried.map((row) => ({ ...row, label: row.rowKey })) };
      // Nothing is made there, so nothing has to be matched.
      if (lookOnly) return { ok: true, about, parts, body: null, who: party?.name ?? null, needs: document.needs ?? null, byItself: true, lookOnly, shown };

      const matches = await deps.wishes.matches(channel.id);
      const lines: AccountingDocument['lines'] = [];
      for (const one of document.lines) {
        const match = matches.get(one.line);
        if (match === undefined) return { ok: false, why: 'stuck', code: 'no-match', part: 'account', ref: one.line, about, parts, shown };
        lines.push({ line: one.line, text: one.text, account: match.account, taxCode: match.taxCode, net: one.net, tax: one.tax });
      }
      const money: AccountingDocument['money'] = [];
      for (const one of document.money) {
        const match = matches.get(one.line);
        if (match === undefined) return { ok: false, why: 'stuck', code: 'no-match', part: 'account', ref: one.line, about, parts, shown };
        money.push({ line: one.line, account: match.account, amount: one.amount });
      }
      const body: Body = { kind: what.kind as AccountingDocumentKind, number, day, due, currency, decimals, party, lines, money, net, tax, total };
      const known = (ACCOUNTING_DOCUMENT_KINDS as readonly string[]).includes(what.kind);
      // A number that is empty or too long has its own word, given by the sender.
      const problems = !known ? ['shape'] : number === '' || number.length > 64 ? [] : documentProblems({ ...body, on: document.needs == null ? null : 'base' });
      if (problems.length > 0) return { ok: false, why: 'stuck', code: 'does-not-add-up', part: 'figures', ref: problems[0]!, about, parts, shown };
      return { ok: true, about, parts, body, who: party?.name ?? null, needs: document.needs ?? null, corrects: what.kind === 'credit', byItself: rule.gear === 'self' && deps.sources.asks?.(what) !== true, shown };
    },

    async mayPut(channel, send) {
      const rule = (await standingOf(deps, channel)).rules.get(deps.sources.ruleOf(send));
      if (rule === undefined || send.day < rule.sinceDay) return false;
      return (rule.gear === 'self' && deps.sources.asks?.(send) !== true) || (rule.gear !== 'off' && send.approvedBy !== null);
    },

    file: {
      groups: async (channel) => {
        const found = await deps.files.of(channel);
        return found === null || found === 'switched-off' || found.about.problems.length > 0 ? null : found.about.files;
      },
      write: (channel, wish) => deps.files.write(channel, wish),
    },
    /** A line got its account, a question its answer, or the add-on that writes the file other settings. */
    seenTo: async (channel) => {
      const [matches, rules, answers] = await Promise.all([deps.wishes.matches(channel.id), deps.wishes.rules(channel.id), deps.wishes.answers(channel.id)]);
      const last = (times: Iterable<{ setAt?: number }>): number => Math.max(0, ...[...times].map((one) => one.setAt ?? 0));
      // While its switch is off nothing is put together, so a look then has not seen it.
      const turned = last(rules.values());
      const matched = last(matches.values());
      const seen: OutsideSeenTo[] = [...matches].map(([line, one]) => ({ code: 'no-match', ref: line, since: Math.max(turned, one.setAt ?? 0) }));
      seen.push({ code: 'does-not-add-up', since: Math.max(turned, last([...answers].filter(([question]) => !question.startsWith('@') || question.startsWith(COLLECTIVE)).map(([, one]) => one))) });
      if (!isFileLine(channel)) seen.push({ code: 'not-matched', since: matched });
      else {
        const writer = await deps.files.of(channel);
        seen.push({ code: 'not-in-file', since: Math.max(turned, matched, writer === null || writer === 'switched-off' ? 0 : writer.settingsAt) });
      }
      return seen;
    },
    // What changes of a day afterwards is held against it (`takings/day.ts`).
    leftAsItIs: (send) => send.kind === 'takings',
    apart: async (channel, send, row) => (await deps.sources.apart?.(channel, send, row)) ?? null,
    changedHere: async (channel, send) => (await deps.sources.changedHere?.(channel, send)) ?? false,
    ...(deps.lookedBack === undefined ? {} : { lookedBack: deps.lookedBack }),
    tell: deps.tell,
  };
}
