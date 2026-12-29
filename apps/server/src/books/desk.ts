// SPDX-License-Identifier: MIT
/**
 * What a person can see of the books and do about them. Everything that
 * decides whether money is written into somebody's books is checked here, on
 * the server: a page only shows it.
 *
 *  - ONE COMPANY. A line is opened for one company, whose name the person has
 *    typed, and never moves to another. Another company needs the first one
 *    closed. One that is opened again waits for a person's word.
 *  - A SWITCH stays off until a person turns it on, and cannot be turned on
 *    while something only the owner knows is still open.
 *  - A YES names what was seen. If the rows changed since, there is no yes.
 *  - A COPY of the server asks the service for nothing, not even for a list:
 *    using its sign-in would end the real one's.
 */
import { createHash } from 'node:crypto';
import { hostname } from 'node:os';

import { ACCOUNTING_PROVIDER_CONTRACT, ACCOUNTING_PROVIDER_VERSION, isAccountingError, type AccountingAccount, type AccountingAnswer, type AccountingCompany, type AccountingDocument, type AccountingProvider, type AccountingTaxCode } from '@adminium/add-on-contracts';
import { INSTALL_ACCOUNT_TABLE, OUTSIDE_PERSON_HOLDS, booksRepo, usersRepo, type BooksFile, type BooksGear, type ConnectedAccount, type MetaDb, type OutsideChannel, type OutsideHold, type OutsideSend, type OutsideSendState } from '@adminium/meta';

import { providersFor } from '../add-ons/runtime.js';
import { OUTSIDE_TIMES, channelMarkOf, type Drafted, type NamedRow, type OutsideSends, type SendRow } from '../outside-sends/service.js';
import { CUSTOMER_FIELDS, addOnOf, fieldsText, fileServiceOf, isFileLine, type BooksFiles, type FileWriterHere } from './file.js';
import { BOOKS_CHANNEL, isAnswered, refusalOf, standingOf, type BooksWishes } from './kind.js';
import { booksProviderFor, companyOf, isDemoBooks, placeOf, serviceOfAccount, type BooksProviderDeps } from './provider.js';
import { NOBODY_NAMED, collectiveQuestion, rowRef, type AppSides, type BooksLine, type BooksOpening, type BooksProof, type BooksSources, type BooksUndated, type NamedCustomer, type ProvedRow } from './sources.js';
import { canBeSeenTo, lineOf } from './takings/seen.js';
import { LESS, NOTHING_OPEN } from './takings/standing.js';

/** Why a person's wish was not done. Fixed words, for the page to say in its own. */
export class BooksRefused extends Error {
  override readonly name = 'BooksRefused';
  /** `now`: true of this moment, and another may bring another answer. */
  constructor(
    readonly reason: string,
    readonly how: 'wrong' | 'now' | 'missing' = 'wrong',
    readonly detail: Record<string, unknown> = {},
  ) {
    super(`The books cannot do this: ${reason}.`);
  }
}

export interface BooksDeskDeps extends BooksProviderDeps {
  meta: MetaDb;
  sends: OutsideSends;
  sources: BooksSources;
  wishes: BooksWishes;
  /** Add-ons that write a file instead of being called. */
  files: BooksFiles;
  here: () => Promise<{ instanceId: string; origin: string | null }>;
}

/** Who does something, for the record of it. */
export interface BooksPerson {
  id: string;
  name: string;
}

/** The longest time one look compares: a quarter. */
const PROOF_DAYS = 92;
/** So many entries are looked at again right after somebody has seen to a line of them. */
const LOOKED_AT_ONCE = 20;

export const BOOKS_LISTS = ['waiting', 'needs-you', 'on-its-way', 'sent', 'changed', 'left-out'] as const;
export type BooksList = (typeof BOOKS_LISTS)[number];
const LIST_STATES: Record<BooksList, readonly OutsideSendState[]> = {
  waiting: ['prepared'],
  'needs-you': ['needs-you', 'closed-month'],
  'on-its-way': ['approved', 'looking', 'putting', 'unsure'],
  sent: ['sent'],
  changed: ['sent'],
  'left-out': ['left-out'],
};

/** Kept beside the owner's answers: who said that the adviser looked at the accounts. `about` is the digest of what they said it of. */
const AGREED = '@agreed';
const LINES_KEPT_MS = 60_000;
const digestOfSetting = (value: unknown): string => createHash('sha256').update(JSON.stringify(value ?? null)).digest('hex');

/** Kept beside the owner's answers: whose sign-in people know of. No source can ask it. */
export const SIGNED_IN = '@signed-in';
export const whoOf = (account: Pick<ConnectedAccount, 'subject'>): string => createHash('sha256').update(account.subject).digest('hex').slice(0, 32);

const DAY_MS = 86_400_000;
/** The sender comes by this often. */
const RUN_EVERY_MS = 600_000;
/** Written down, and nothing anybody left out. */
const NOT_LISTED = [NOTHING_OPEN];

/** What is said of an entry beside what is written down of it. */
export interface EntryMore {
  /** The app it comes from. */
  app: string | null;
  /** What has to be in the books first. */
  waitsFor: { id: string; kind: string; number: string } | null;
  /** When it is tried or looked for again, about. */
  nextAt: number | null;
  /** When the books are asked again whether it is still as it was sent. */
  nextLookAt: number | null;
  customer: NamedCustomer | null;
  /** What changed of a day that was left out, while it waits for a yes: what the day came to before this. */
  was: { total: number; tax: number } | null;
}

/** Both sides of an entry by the owner's matching. `now`: as it would go. `written`: as it was written down, or went. */
export interface EntrySides {
  of: 'now' | 'written';
  decimals: number;
  lines: { line: string; account: string | null; taxCode: string | null; net: number; tax: number }[];
  money: { line: string; account: string | null; amount: number }[];
}

/** What changed of a day that was left out: its figures before this, and with it. */
export interface EntryChange {
  /** The day's entry that was left out, and why. */
  entry: Pick<OutsideSend, 'id' | 'number' | 'reason'>;
  before: ChangedSides;
  after: ChangedSides;
}
export interface ChangedSides extends Pick<EntrySides, 'lines' | 'money'> {
  net: number;
  tax: number;
  total: number;
}
/** Both together, line by line. */
function together(a: Pick<AppSides, 'lines' | 'money'>, b: Pick<AppSides, 'lines' | 'money'>): Pick<AppSides, 'lines' | 'money'> {
  const lines = new Map<string, { net: number; tax: number }>();
  for (const { line, net, tax } of [...a.lines, ...b.lines]) lines.set(line, { net: (lines.get(line)?.net ?? 0) + net, tax: (lines.get(line)?.tax ?? 0) + tax });
  const money = new Map<string, number>();
  for (const { line, amount } of [...a.money, ...b.money]) money.set(line, (money.get(line) ?? 0) + amount);
  const byLine = ([x]: [string, unknown], [y]: [string, unknown]): number => (x < y ? -1 : 1);
  return {
    lines: [...lines].filter(([, one]) => one.net !== 0 || one.tax !== 0).sort(byLine).map(([line, one]) => ({ line, ...one })),
    money: [...money].filter(([, amount]) => amount !== 0).sort(byLine).map(([line, amount]) => ({ line, amount })),
  };
}
function summed(sides: Pick<AppSides, 'lines' | 'money'>, of: Parameters<typeof withAccounts>[1]): ChangedSides {
  const [net, tax] = [sides.lines.reduce((sum, one) => sum + one.net, 0), sides.lines.reduce((sum, one) => sum + one.tax, 0)];
  return { net, tax, total: net + tax, ...withAccounts(sides, of) };
}

const wasOf = (sides: Pick<AppSides, 'lines'> | undefined): EntryMore['was'] => (sides === undefined ? null : sides.lines.reduce((sum, one) => ({ total: sum.total + one.net + one.tax, tax: sum.tax + one.tax }), { total: 0, tax: 0 }));

function withAccounts(sides: Pick<AppSides, 'lines' | 'money'>, of: (line: string) => { account: string; taxCode: string | null } | undefined): Pick<EntrySides, 'lines' | 'money'> {
  return {
    lines: sides.lines.map(({ line, net, tax }) => ({ line, account: of(line)?.account ?? null, taxCode: of(line)?.taxCode ?? null, net, tax })),
    money: sides.money.map(({ line, amount }) => ({ line, account: of(line)?.account ?? null, amount })),
  };
}

/** A comparison in counts: what the start page says of it without comparing again. */
export interface BooksCompared {
  from: string;
  to: string;
  /** When it was compared. What was sold or sent since is not in it. */
  at: number;
  equal: boolean;
  /** Every app's days are, whatever has no day. */
  same: boolean;
  counts: Record<'differ' | 'waiting' | 'apart' | 'tried' | 'open' | 'unentered' | 'seen' | 'undated', number>;
  /** There is more without a day than was counted. */
  more: boolean;
  /** The apps whose days were not looked through yet, so that the gift cards are not compared. */
  cardsWait?: readonly string[];
}
export function comparedOf(found: { apps: readonly BooksProof[]; undated: readonly BooksUndated[] }): Pick<BooksCompared, 'equal' | 'same' | 'counts' | 'more' | 'cardsWait'> {
  const sum = (of: (one: BooksProof) => readonly unknown[]): number => found.apps.reduce((all, one) => all + of(one).length, 0);
  const undated = found.undated.reduce((all, one) => all + one.rows.length, 0);
  const more = found.undated.some((one) => one.more);
  const same = found.apps.every((one) => one.equal);
  return {
    equal: same && undated === 0 && !more,
    same,
    counts: { differ: sum((one) => one.differ), waiting: sum((one) => one.waiting), apart: sum((one) => one.apart), tried: sum((one) => one.tried), open: sum((one) => one.open), unentered: sum((one) => one.unentered), seen: sum((one) => one.seen) + found.undated.reduce((all, one) => all + one.seen.length, 0), undated },
    more,
    cardsWait: [...new Set(found.apps.flatMap((one) => one.cardsWait ?? []))].sort(),
  };
}
function keptOf(channel: OutsideChannel): BooksCompared | null {
  if (channel.compared?.startsWith('{') !== true) return null;
  const kept = JSON.parse(channel.compared) as BooksCompared;
  // One kept before there was this list counted none.
  return { ...kept, counts: { ...kept.counts, unentered: kept.counts.unentered ?? 0 } };
}
/** A month from its first day to its last. */
const isWholeMonth = ({ from, to }: { from: string; to: string }): boolean => from.endsWith('-01') && to === isoDay(Date.UTC(Number(from.slice(0, 4)), Number(from.slice(5, 7)), 0));

export interface EntryEvent {
  what: 'written-down' | 'approved' | 'asked' | 'sent' | 'looked-at' | 'changed' | 'seen' | 'left-out';
  at: number;
  /** Null: by itself, or that is not known. */
  by: string | null;
}
/** How far ahead of UTC a day begins at the earliest. */
const FIRST_ZONE_MS = 14 * 3_600_000;
const isoDay = (at: number): string => new Date(at).toISOString().slice(0, 10);
/** A day that is on the calendar. */
export const isDay = (day: string): boolean => /^20\d{2}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(`${day}T00:00:00Z`)) && isoDay(Date.parse(`${day}T00:00:00Z`)) === day;

export function createBooksDesk(deps: BooksDeskDeps) {
  const { meta, sends, sources, wishes } = deps;
  const { repo } = sends;
  const store = booksRepo(meta);
  const now = deps.now ?? Date.now;

  async function theChannel(id: string): Promise<OutsideChannel> {
    const channel = await repo.channel(id);
    if (channel === null || channel.kind !== BOOKS_CHANNEL) throw new BooksRefused('no-company', 'missing');
    return channel;
  }
  async function openOne(id: string): Promise<OutsideChannel> {
    const channel = await theChannel(id);
    if (channel.state !== 'open') throw new BooksRefused('closed', 'now');
    return channel;
  }
  /** A send, with its open line. */
  async function theSend(id: string): Promise<{ send: OutsideSend; channel: OutsideChannel }> {
    const send = await repo.send(id);
    if (send === null) throw new BooksRefused('no-entry', 'missing');
    return { send, channel: await theChannel(send.channelId) };
  }
  /** Whether an entry waits because nobody is left to name on it: it may go to the collective contact then. */
  const namesNobody = (send: OutsideSend, drafted: Drafted | null | undefined): boolean =>
    ['prepared', 'needs-you', 'closed-month'].includes(send.state) && send.remoteId === null && send.putAt === null && drafted?.ok === false && drafted.why === 'stuck' && drafted.part === 'check' && NOBODY_NAMED.includes(drafted.ref ?? '');

  async function openSend(id: string): Promise<{ send: OutsideSend; channel: OutsideChannel }> {
    const { send } = await theSend(id);
    return { send, channel: await openOne(send.channelId) };
  }

  /** The accounts that reach books: an install's own, of a bookkeeping add-on. */
  async function accountsHere(): Promise<{ account: ConnectedAccount; key: string; name: string }[]> {
    const found: { account: ConnectedAccount; key: string; name: string }[] = [];
    let after: string | null = null;
    for (;;) {
      const page: ConnectedAccount[] = await deps.accounts.repo.page(after, 200);
      for (const account of page) {
        after = account.id;
        if (account.tableName !== INSTALL_ACCOUNT_TABLE) continue;
        if (isDemoBooks(account)) {
          if (deps.demo !== null) found.push({ account, key: 'demo', name: 'Demo' });
          continue;
        }
        const install = await deps.accounts.installOf(account.manifestId).catch(() => null);
        const provides = (install?.manifest.addOn.provides ?? []).some((entry) => entry.contract === ACCOUNTING_PROVIDER_CONTRACT);
        if (install !== null && provides) found.push({ account, key: install.spec.key, name: install.manifest.name });
      }
      if (page.length < 200) return found;
    }
  }

  /** One question to the service, in this person's time. Its refusal becomes one of ours. */
  async function ask<T>(accountId: string | null, call: (books: AccountingProvider) => Promise<AccountingAnswer<T>>): Promise<T> {
    const stop = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const found = await booksProviderFor(deps, accountId, { signal: stop.signal, until: now() + OUTSIDE_TIMES.lookMs });
      if (!found.ok) throw new BooksRefused(found.reason === 'unavailable' ? 'down' : found.reason, 'now');
      const late = new Promise<{ accountingError: 'UNAVAILABLE' }>((resolve) => (timer = setTimeout(() => resolve({ accountingError: 'UNAVAILABLE' }), OUTSIDE_TIMES.lookMs)));
      const answer = await Promise.race([call(found.provider), late]);
      if (!isAccountingError(answer)) return answer as T;
      const refused = refusalOf(answer);
      throw new BooksRefused(refused.how === 'hold' ? refused.hold : refused.how === 'busy' ? 'busy' : 'down', 'now');
    } finally {
      clearTimeout(timer);
      stop.abort();
    }
  }

  /** A server that is a copy of the one that was connected leaves the sign-in alone. */
  async function notACopy(channel: OutsideChannel): Promise<void> {
    const here = await deps.here();
    if (channel.hold === 'copied' || channel.instanceId !== here.instanceId || channel.origin !== here.origin) throw new BooksRefused('copied', 'now');
  }

  /** Who writes the file of this line, and that its settings still name these books. */
  async function writerOf(channel: OutsideChannel): Promise<FileWriterHere> {
    const found = await deps.files.of(channel);
    if (found === null) throw new BooksRefused('down', 'now');
    if (found === 'switched-off') throw new BooksRefused('switched-off', 'now');
    if (found.about.company?.id !== companyOf(channel)) throw new BooksRefused('company', 'now');
    return found;
  }

  async function listsOf(channel: OutsideChannel): Promise<{ accounts: readonly AccountingAccount[]; taxCodes: readonly AccountingTaxCode[] }> {
    await notACopy(channel);
    if (isFileLine(channel)) {
      const { about } = await writerOf(channel);
      return { accounts: about.accounts.filter((one) => one.active), taxCodes: about.taxCodes.filter((one) => one.active) };
    }
    const { accounts } = await ask(channel.accountId, (books) => books.accounts({ company: companyOf(channel) }));
    const { taxCodes } = await ask(channel.accountId, (books) => books.taxCodes({ company: companyOf(channel) }));
    return { accounts: accounts.filter((one) => one.active), taxCodes: taxCodes.filter((one) => one.active) };
  }

  const nameOf = async (id: string | null): Promise<string | null> => (id === null ? null : ((await usersRepo(meta).findById(id).catch(() => null))?.name ?? null));

  /** The open one, or the one that was closed last. */
  async function current(): Promise<OutsideChannel | null> {
    const all = await repo.channelsOf(BOOKS_CHANNEL);
    return all.find((one) => one.state === 'open') ?? all.sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null;
  }

  /** Opens the line to one company, where no other one is open. */
  async function openLine(to: { service: string; company: { id: string; name: string }; manifestId: string | null; accountId: string | null; startDay: string }, by: BooksPerson): Promise<OutsideChannel> {
    const place = placeOf(to.service, to.company.id);
    const others = async () => (await repo.channelsOf(BOOKS_CHANNEL)).filter((one) => one.state === 'open' && one.remoteKey !== place);
    if ((await others()).length > 0) throw new BooksRefused('other-company-open', 'now');
    const here = await deps.here();
    const channel = await repo.openChannel(
      { kind: BOOKS_CHANNEL, remoteKey: place, remoteName: to.company.name, manifestId: to.manifestId, accountId: to.accountId, mark: channelMarkOf(here.instanceId, BOOKS_CHANNEL, place), ...here, startDay: to.startDay, createdBy: by.id },
      now(),
    );
    // Two people at the same moment, for two companies: neither, rather than both.
    if ((await others()).length > 0) {
      await repo.closeChannel(channel.id, now());
      throw new BooksRefused('other-company-open', 'now');
    }
    return channel;
  }

  /**
   * How much of these days is not in the books: what is written down and did
   * not go, and what the rows say beside it. Nought only when nothing is. What
   * goes on a later day is that day's, and what a person has seen to is done.
   */
  async function leftOf(channel: OutsideChannel, span: { from: string; to: string }): Promise<number> {
    const apps = (await sources.proof?.(channel, span)) ?? [];
    const left = new Set(await repo.notThere(channel.id, span.from, span.to));
    for (const app of apps) for (const row of app.seen) if (row.entry !== null) left.delete(row.entry);
    for (const app of apps) for (const row of [...app.differ, ...app.waiting.filter((one) => one.day === null || one.day <= span.to), ...app.apart, ...app.tried]) left.add(row.entry ?? `${app.of} ${row.connectionId} ${row.tableName} ${row.rowKey}`);
    return left.size;
  }
  let known: { of: string; at: number; lines: ReadonlySet<string> } | null = null;
  /** The lines there are now. A large shop's are counted together, so they are kept for a minute, but never over one that was matched after. */
  async function linesThere(channel: OutsideChannel, matchedAt: number): Promise<ReadonlySet<string>> {
    const at = now();
    if (known === null || known.of !== channel.id || at < known.at || at - known.at >= LINES_KEPT_MS || matchedAt >= known.at) known = { of: channel.id, at, lines: new Set((await sources.lines(channel)).map((one) => one.line)) };
    return known.lines;
  }
  /** Whether the adviser looked at the accounts as they are now, by the add-on's own word. Null: its format does not ask for that. */
  async function agreedOn(channel: OutsideChannel) {
    const found = isFileLine(channel) ? await deps.files.of(channel) : null;
    if (found === null || found === 'switched-off') return null;
    const { settings, writer } = found;
    const kept = await store.matches(channel.id);
    const ask = (some: typeof kept) => writer.agreed({ settings, matches: some.map(({ line, account, taxCode }) => ({ line, account, taxCode })) });
    let agreed = ask(kept);
    // An account of a line that is gone is on no page: nobody could look at it, so nothing may wait for that.
    if (agreed?.holds === false) {
      const there = await linesThere(channel, Math.max(0, ...kept.map((one) => one.setAt))).catch(() => null);
      if (there !== null && kept.some((one) => !there.has(one.line))) agreed = ask(kept.filter((one) => there.has(one.line)));
    }
    return agreed === null ? null : { ...agreed, of: digestOfSetting(settings[agreed.setting]) };
  }
  /** What has no day at all is in no month: it is said beside each. */
  const undatedOf = async (channel: OutsideChannel): Promise<readonly BooksUndated[]> => (await sources.undated?.(channel)) ?? [];
  const spanOf = (span: { from: string; to: string }): { from: string; to: string } => {
    if (!isDay(span.from) || !isDay(span.to) || span.to < span.from || Date.parse(span.to) - Date.parse(span.from) > PROOF_DAYS * DAY_MS) throw new BooksRefused('bad-day');
    return span;
  };

  return {
    /** Where everything stands. Nothing is asked outside for it. */
    async state() {
      const here = await deps.here();
      const channel = await current();
      const state = deps.runtime();
      const accounts = (await accountsHere()).map(({ account, key, name }) => ({ id: account.id, key, name, address: account.address, signedIn: account.state === 'connected' && account.hasTokens }));
      const addOns = state === null ? [] : providersFor(state, ACCOUNTING_PROVIDER_CONTRACT, ACCOUNTING_PROVIDER_VERSION).map((entry) => entry.addOnKey);
      // The two that tell a copy from the server that was connected: a raw copy shares all else.
      const server = { address: here.origin, name: hostname() };
      const files = (await deps.files.all()).map(({ addOn, name, about }) => ({ key: addOn, name, company: about.company === null ? null : { id: about.company.id, name: about.company.name }, problems: about.problems, customer: about.customer }));
      if (channel === null) return { server, accounts, addOns, files, company: null };
      const [standing, last, counts, changed, rules, questions, given, cardsNotSent] = await Promise.all([
        standingOf({ sources, wishes }, channel),
        repo.lastSent(channel.id),
        repo.counts(channel.id, NOT_LISTED),
        repo.drifted(channel.id),
        sources.rules(channel),
        sources.questions(channel),
        store.answers(channel.id),
        channel.state === 'open' ? sources.cardsNotSent?.(channel) : undefined,
      ]);
      const set = new Map((await store.rules(channel.id)).map((one) => [one.rule, one]));
      const agreed = await agreedOn(channel);
      const said = agreed?.holds === true ? given.find((one) => one.question === AGREED && one.about === agreed.of) : undefined;
      const of = (states: readonly OutsideSendState[]) => states.reduce((sum, one) => sum + (counts[one] ?? 0), 0);
      return {
        server,
        accounts,
        addOns,
        files,
        company: {
          id: channel.id,
          name: channel.remoteName,
          open: channel.state === 'open',
          accountId: channel.accountId,
          /** The add-on that sends to it, or writes its files. */
          addOn: isFileLine(channel) ? addOnOf(channel) : (accounts.find((one) => one.id === channel.accountId)?.key ?? null),
          /** It gets a file each month, and nothing by itself. */
          byFile: isFileLine(channel),
          /** What of a customer goes into its files, as the owner agreed to it. */
          customer: isFileLine(channel) ? await deps.files.agreedFor(channel.id) : [],
          startDay: channel.startDay,
          hold: channel.hold,
          holdSince: channel.holdSince,
          /** The number of the document in the books that is the reason. */
          holdAbout: channel.holdAbout,
          /** Whether a person has to end it. */
          holdWaits: channel.hold !== null && (OUTSIDE_PERSON_HOLDS as readonly string[]).includes(channel.hold),
          trouble: channel.trouble,
          troubleSince: channel.troubleSince,
          last: last === null ? null : { kind: last.kind, number: last.number, day: last.day, sentAt: last.sentAt },
          lookedAt: channel.lookedAt,
          compared: keptOf(channel),
          /** Gift cards sold on an add-on's own page that nobody sends. */
          cardsNotSent: cardsNotSent ?? [],
          counts: Object.fromEntries(BOOKS_LISTS.map((list) => [list, list === 'changed' ? changed : of(LIST_STATES[list])])) as Record<BooksList, number>,
          /** So many of those that need somebody are looked at again right now, for what they waited for was seen to. */
          lookingAgain: await sends.lookingAgain(channel),
          /** Whether the adviser looked at the accounts as they are now. Null: nobody asks for that here. */
          agreed: agreed === null ? null : { holds: agreed.holds, by: said?.setName ?? null, at: said?.setAt ?? null },
          rules: rules.map(({ rule, words }) => ({ rule, words, gear: set.get(rule)?.gear ?? ('off' as const), sinceDay: set.get(rule)?.sinceDay ?? null, waits: standing.asks.filter((one) => one.needed?.rules.includes(rule) === true).map((one) => one.question), open: questions.filter((one) => one.needed?.rules.includes(rule) === true && !isAnswered(one, standing.answers.get(one.question))).map((one) => one.question) })),
          questions: questions.map((one) => {
            const said = given.find((answer) => answer.question === one.question);
            const holds = said?.answer != null && said.about === one.about;
            return {
              question: one.question,
              words: one.words,
              options: [...one.options],
              about: one.about,
              answer: standing.answers.get(one.question) ?? null,
              needed: one.needed?.answer ?? null,
              saidBy: holds ? said.setName : null,
              saidAt: holds ? said.setAt : null,
            };
          }),
        },
      };
    },

    /** The companies a signed-in account reaches. */
    async companies(accountId: string): Promise<readonly AccountingCompany[]> {
      const channel = await current();
      if (channel !== null && channel.state === 'open' && channel.accountId === accountId) await notACopy(channel);
      if (!(await accountsHere()).some(({ account }) => account.id === accountId)) throw new BooksRefused('no-account', 'missing');
      return (await ask(accountId, (books) => books.companies())).companies;
    },

    /** Opens the line to one company, for good. The name is typed by hand, so the wrong one of two is noticed. */
    async pin(input: { accountId: string; company: string; name: string; startDay: string }, by: BooksPerson): Promise<OutsideChannel> {
      if (!isDay(input.startDay)) throw new BooksRefused('bad-day');
      const found = (await this.companies(input.accountId)).find((one) => one.id === input.company);
      if (found === undefined) throw new BooksRefused('no-company', 'missing');
      if (found.name.trim() !== input.name.trim()) throw new BooksRefused('name-differs');
      const account = await deps.accounts.repo.find(input.accountId);
      const service = account === null ? null : await serviceOfAccount(deps, account);
      if (account === null || service === null) throw new BooksRefused('no-account', 'missing');
      const channel = await openLine({ service, company: found, manifestId: account.manifestId, accountId: account.id, startDay: input.startDay }, by);
      await store.markAsked(channel.id, SIGNED_IN, whoOf(account), now());
      await sends.nudge(channel.id);
      return channel;
    },

    /** Opens the line to books that get a file. Whose they are stands in the add-on's settings, and is typed once more here. */
    async pinFile(input: { addOn: string; company: string; startDay: string; customer: readonly string[] }, by: BooksPerson): Promise<OutsideChannel> {
      if (!isDay(input.startDay)) throw new BooksRefused('bad-day');
      const found = await deps.files.writerFor(input.addOn, input.company.trim());
      if (found === null || found === 'switched-off') throw new BooksRefused(found ?? 'no-account', found === null ? 'missing' : 'now');
      const { company, problems } = found.about;
      if (company === null || problems.length > 0) throw new BooksRefused('setup', 'now', { settings: problems.map((one) => one.setting) });
      if (company.id !== input.company.trim()) throw new BooksRefused('name-differs');
      // Names and addresses leave only where somebody saw the list and said yes to this very one.
      if (fieldsText(found.about.customer) !== fieldsText(input.customer)) throw new BooksRefused('customer-fields', 'now', { customer: found.about.customer });
      const channel = await openLine({ service: fileServiceOf(found.addOn), company, manifestId: found.manifestId, accountId: null, startDay: input.startDay }, by);
      await store.markAsked(channel.id, CUSTOMER_FIELDS, fieldsText(found.about.customer), now());
      await sends.nudge(channel.id);
      return channel;
    },

    /** The files, each with how many entries stand in it and what they come to: money given back and credits count against it. */
    async files(id: string): Promise<(BooksFile & { entries: number; sums: { currency: string; total: number }[] })[]> {
      const channel = await theChannel(id);
      const inside = await repo.inFiles(channel.id);
      return (await store.files(channel.id)).map((file) => {
        const mine = inside.filter((one) => one.file === file.id);
        const sums = new Map<string, number>();
        for (const one of mine) sums.set(one.currency, (sums.get(one.currency) ?? 0) + (one.kind === 'credit' || one.kind === 'refund' ? -one.total : one.total));
        return { ...file, entries: mine.reduce((sum, one) => sum + one.count, 0), sums: [...sums].sort(([a], [b]) => (a < b ? -1 : 1)).map(([currency, total]) => ({ currency, total })) };
      });
    },

    /** What was open on the evening before the first day: written down once, or worked out as things are now. `startDay`: were that the first day. */
    async openings(id: string, startDay?: string): Promise<(Omit<BooksOpening, 'lines' | 'money'> & Pick<EntrySides, 'lines' | 'money'>)[]> {
      const channel = await theChannel(id);
      if (startDay !== undefined && (!isDay(startDay) || startDay > isoDay(now() + DAY_MS))) throw new BooksRefused('bad-day');
      const matched = new Map((await store.matches(channel.id)).map((one) => [one.line, one]));
      return ((await sources.openings?.(channel, startDay)) ?? []).map((one) => ({ ...one, ...withAccounts(one, (line) => matched.get(line)) }));
    },

    /** A file as it was made: the same bytes, however often. */
    async file(fileId: string): Promise<BooksFile & { bytes: Buffer }> {
      const file = await store.file(fileId);
      if (file === null) throw new BooksRefused('no-file', 'missing');
      await theChannel(file.channelId);
      return file;
    },

    /**
     * Makes the files of a month, or makes them again: until somebody says that
     * the adviser has one, it is replaced. After that, what is new or changed
     * goes into the next one. `anyway`: with entries that still need a person.
     */
    async makeFiles(id: string, month: string, anyway: boolean, by: BooksPerson): Promise<{ files: string[]; left: number; undated: number }> {
      const channel = await openOne(id);
      if (!isFileLine(channel)) throw new BooksRefused('not-by-file');
      if (!isDay(`${month}-01`)) throw new BooksRefused('bad-day');
      await notACopy(channel);
      const { about } = await writerOf(channel);
      if (about.problems.length > 0) throw new BooksRefused('setup', 'now', { settings: about.problems.map((one) => one.setting) });
      // Nothing is collected while it stands still, so no month comes to its end by itself.
      if (channel.hold !== null) throw new BooksRefused('held', 'now');
      const [year, of] = month.split('-').map(Number) as [number, number];
      const span = { from: `${month}-01` < channel.startDay ? channel.startDay : `${month}-01`, to: isoDay(Date.UTC(year, of, 0)) };
      if (span.to < channel.startDay) throw new BooksRefused('before-start', 'wrong', { day: channel.startDay });
      // Over first where the day begins first; whether it is over where an app is, that app's own clock says.
      const over = span.to < isoDay(sources.unsettled === undefined ? now() : now() + FIRST_ZONE_MS);
      const late = over ? ((await sources.unsettled?.(channel, span.to)) ?? []) : [];
      if (!over || late.length > 0) throw new BooksRefused('month-not-over', 'now', { month, apps: late });
      const open = await repo.openIn(channel.id, span.from, span.to);
      if (open.count > 0 && !anyway) throw new BooksRefused('open-problems', 'now', { ...open, month });
      const made = await sends.makeFiles(channel.id, span, by.id);
      const left = await leftOf(channel, span);
      const undated = (await undatedOf(channel)).reduce((sum, one) => sum + one.rows.length, 0);
      if (made.ok) return { files: [...made.files], left, undated };
      // Each of them was refused just now: that is what there is to see to, not a file that has them already.
      const after = made.why === 'nothing' ? await repo.openIn(channel.id, span.from, span.to) : open;
      if (after.count > open.count) throw new BooksRefused('open-problems', 'now', { ...after, month });
      throw new BooksRefused({ busy: 'busy', held: 'held', down: 'down', nothing: 'nothing-to-write', broken: 'no-file-made' }[made.why], 'now', { month, files: made.files, left, undated });
    },

    /** The adviser has it: it stays as it is from now on. */
    async handed(fileId: string, by: BooksPerson): Promise<BooksFile> {
      const file = await store.file(fileId);
      if (file === null) throw new BooksRefused('no-file', 'missing');
      await openOne(file.channelId);
      if (!(await store.handFile(fileId, by.id, now()))) throw new BooksRefused('handed-already', 'now');
      return file;
    },

    /**
     * Ends the line. What was sent stays known, and opening it again waits for
     * a person. A closed line looks for nothing, so one with creates that were
     * never answered closes only for someone who was told how many (`anyway`).
     */
    async close(id: string, anyway = false): Promise<void> {
      const channel = await openOne(id);
      // Held before it is counted: the store lets no create begin on a line that is held.
      const held = await repo.hold(channel.id, 'paused', now());
      const unanswered = await repo.unanswered(channel.id);
      if (unanswered > 0 && !anyway) {
        if (held) await repo.release(channel.id, 'paused', await deps.here(), now());
        throw new BooksRefused('no-answer-yet', 'now', { count: unanswered });
      }
      await repo.closeChannel(channel.id, now());
    },

    async startOn(id: string, startDay: string): Promise<void> {
      const channel = await openOne(id);
      if (!isDay(startDay)) throw new BooksRefused('bad-day');
      const done = await repo.restart(channel.id, startDay, now());
      if (done !== 'done') throw new BooksRefused(done, 'now', { day: channel.startDay });
      await store.beginAnew(channel.id);
      await sends.nudge(channel.id);
    },

    async lists(id: string) {
      return listsOf(await openOne(id));
    },

    /** Every line that can occur, and where it goes. */
    async lines(id: string) {
      const channel = await theChannel(id);
      const matches = await wishes.matches(channel.id);
      return (await sources.lines(channel)).map((one) => ({ ...one, account: matches.get(one.line)?.account ?? null, taxCode: matches.get(one.line)?.taxCode ?? null }));
    },

    /** Matches lines to accounts and tax codes the company has now. `account: null` takes a match away. */
    async match(id: string, wanted: readonly { line: string; account: string | null; taxCode: string | null }[], by: BooksPerson): Promise<void> {
      const channel = await openOne(id);
      const known = new Map<string, BooksLine>((await sources.lines(channel)).map((one) => [one.line, one]));
      const { accounts, taxCodes } = wanted.some((one) => one.account !== null) ? await listsOf(channel) : { accounts: [], taxCodes: [] };
      const rates = new Map<string, number | null>();
      for (const one of wanted) {
        const line = known.get(one.line);
        if (line === undefined) throw new BooksRefused('no-line', 'wrong', { line: one.line });
        if (one.account === null) continue;
        // A file's accounts cannot be asked for: one that is typed is as good as one of the start values.
        const typed = isFileLine(channel) && /^[A-Za-z0-9][A-Za-z0-9./-]{0,31}$/.test(one.account);
        if (!typed && !accounts.some((account) => account.id === one.account)) throw new BooksRefused('no-such-account', 'wrong', { line: one.line });
        if (!line.taxed) {
          if (one.taxCode !== null) throw new BooksRefused('no-tax-here', 'wrong', { line: one.line });
          continue;
        }
        const code = taxCodes.find((tax) => tax.id === one.taxCode);
        if (code === undefined) throw new BooksRefused('no-such-tax-code', 'wrong', { line: one.line });
        // A code that says another rate would have the service count another tax than was charged.
        if (line.rateBp !== null && code.rateBp !== null && line.rateBp !== code.rateBp) throw new BooksRefused('other-rate', 'wrong', { line: one.line });
        // A price with the tax inside is split at the rate of its code: without one there is nothing to split it by.
        if (line.rateBp === null && code.rateBp === null) throw new BooksRefused('no-rate', 'wrong', { line: one.line });
        rates.set(one.line, code.rateBp);
      }
      for (const one of wanted) {
        if (one.account === null) await store.dropMatch(channel.id, one.line);
        else await store.setMatch(channel.id, { line: one.line, account: one.account, taxCode: one.taxCode, rateBp: rates.get(one.line) ?? null }, by.id, now());
      }
      await sends.nudge(channel.id);
    },

    /** Settings of the add-on that writes the files were saved: who said just now that the adviser looked at the accounts. */
    async noteAgreed(channel: OutsideChannel, keys: readonly string[], by: BooksPerson): Promise<void> {
      const agreed = await agreedOn(channel);
      if (agreed === null || !keys.includes(agreed.setting)) return;
      const before = (await store.answers(channel.id)).find((one) => one.question === AGREED);
      const answer = agreed.holds ? 'yes' : 'no';
      // Saved again as it was, it is still the word of whoever said it first.
      if (before?.answer !== answer || before.about !== agreed.of) await store.setAnswer(channel.id, { question: AGREED, answer, about: agreed.of }, by, now());
    },

    /** Turns a switch. On only with the answers it needs. */
    async turn(id: string, to: { rule: string; gear: BooksGear; sinceDay?: string | undefined }, by: BooksPerson): Promise<void> {
      const channel = await openOne(id);
      if (!(await sources.rules(channel)).some((one) => one.rule === to.rule)) throw new BooksRefused('no-rule', 'missing');
      const before = (await store.rules(channel.id)).find((one) => one.rule === to.rule);
      const sinceDay = to.sinceDay ?? before?.sinceDay ?? channel.startDay;
      if (!isDay(sinceDay)) throw new BooksRefused('bad-day');
      if (sinceDay < channel.startDay) throw new BooksRefused('before-start', 'wrong', { day: channel.startDay });
      if (to.gear !== 'off') {
        const { answers } = await standingOf({ sources, wishes }, channel);
        const open = (await sources.questions(channel)).filter((one) => one.needed?.rules.includes(to.rule) === true && !isAnswered(one, answers.get(one.question)));
        if (open.length > 0) throw new BooksRefused('needs-answer', 'now', { questions: open.map((one) => one.question) });
      }
      if (before !== undefined && before.sinceDay !== sinceDay && sources.restart !== undefined) {
        // Off meanwhile: a sender that is at work now puts nothing together by the old day.
        await store.setRule(channel.id, { rule: to.rule, gear: 'off', sinceDay }, by.id, now());
        if (!(await sources.restart(channel, to.rule))) {
          await store.setRule(channel.id, before, before.setBy ?? by.id, before.setAt);
          throw new BooksRefused('went-already', 'now', { day: before.sinceDay });
        }
      }
      await store.setRule(channel.id, { rule: to.rule, gear: to.gear, sinceDay }, by.id, now());
      if (to.gear !== 'off') await sends.nudge(channel.id);
    },

    /** Keeps what the owner says, with their name. `about`: what they were shown it was about. */
    async answer(id: string, said: { question: string; answer: string; about: string | null }, by: BooksPerson): Promise<void> {
      const channel = await openOne(id);
      const question = (await sources.questions(channel)).find((one) => one.question === said.question);
      if (question === undefined) throw new BooksRefused('no-question', 'missing');
      if (!question.options.includes(said.answer)) throw new BooksRefused('no-such-answer');
      if (question.about !== said.about) throw new BooksRefused('changed', 'now');
      const before = (await standingOf({ sources, wishes }, channel)).answers.get(question.question);
      const refused = before === said.answer ? null : ((await sources.refuses?.(channel, question.question)) ?? null);
      if (refused !== null) throw new BooksRefused(refused, 'now');
      if (before !== undefined && before !== said.answer) await sources.answering?.(channel, question.question, before);
      await store.setAnswer(channel.id, said, by, now());
      if (before !== said.answer && question.redo !== undefined) await repo.forgetWritten(channel.id, question.redo);
      await sends.nudge(channel.id);
    },

    /** The apps' rows of a time against what is in the books: what differs, what was taken out, and what a sale left open. */
    async proof(id: string, span: { from: string; to: string }): Promise<{ apps: readonly BooksProof[]; undated: readonly BooksUndated[] }> {
      const channel = await theChannel(id);
      const at = now();
      const found = { apps: (await sources.proof?.(channel, spanOf(span))) ?? [], undated: await undatedOf(channel) };
      // A large shop's month takes seconds to compare: the newest one that is over is kept, for the start page.
      if (isWholeMonth(span) && ((await sources.dayOver?.(channel, span.to)) ?? span.to < isoDay(at)) && span.to >= (keptOf(channel)?.to ?? '')) await repo.compared(channel.id, channel.compared, JSON.stringify({ ...span, at, ...comparedOf(found) } satisfies BooksCompared));
      return found;
    },

    /** Something was changed by hand: what was compared before says nothing any more. */
    async compareAnew(): Promise<void> {
      for (const channel of await repo.openChannels()) if (channel.kind === BOOKS_CHANNEL) await repo.compareAnew(channel.id, now());
    },

    /** What has no day, and so is in no month. */
    async undated(id: string): Promise<readonly BooksUndated[]> {
      return undatedOf(await theChannel(id));
    },

    /**
     * A person has seen to these lines of the proof: entered them in the books
     * by hand, or knows that they are right as they are. Each names what was
     * seen; if one of them says something else by now, none is taken.
     * `span`: whose lines they are. Null: those without a day.
     */
    async see(id: string, what: { span: { from: string; to: string } | null; rows: readonly { connectionId: string; tableName: string; rowKey: string; seen: string }[]; note: string | null }, by: BooksPerson): Promise<{ label: string; why: string }[]> {
      const channel = await openOne(id);
      // Read before the figures are: whoever says the same meanwhile makes no second one of it.
      const marks = await store.seen(channel.id);
      const lists: readonly { place: string; rows: readonly ProvedRow[] }[] =
        what.span === null
          ? await undatedOf(channel)
          : ((await sources.proof?.(channel, spanOf(what.span), new Set(what.rows.map((one) => one.rowKey)))) ?? []).map((app) => ({ place: app.place, rows: [...app.differ, ...app.waiting, ...app.apart, ...app.tried, ...app.open] }));
      const at = (one: { connectionId: string; tableName: string; rowKey: string }): string => JSON.stringify([one.connectionId, one.tableName, one.rowKey]);
      const [lines, entries] = [[] as (ReturnType<typeof lineOf> & { nth: number })[], new Set<string>()];
      const standing = marks.length === 0 ? [] : await store.seen(channel.id);
      for (const wish of new Map(what.rows.map((one) => [`${at(one)} ${one.seen}`, one])).values()) {
        const found = lists.flatMap((app) => app.rows.filter((row) => row.seen === wish.seen && at(row) === at(wish)).map((row) => ({ app, row })))[0];
        if (found === undefined) {
          // Somebody else said it a moment ago.
          if (standing.some((mark) => mark.seen === wish.seen && at(mark) === at(wish))) continue;
          throw new BooksRefused('changed', 'now');
        }
        if (!canBeSeenTo(found.row)) throw new BooksRefused('goes-by-itself', 'now');
        const nth = 1 + Math.max(0, ...marks.filter((mark) => at(mark) === at(wish)).map((mark) => mark.nth));
        lines.push({ ...lineOf(found.app, what.span === null ? 'undated' : 'month', found.row), nth });
        if (found.row.entry !== null) entries.add(found.row.entry);
      }
      if (lines.length === 0) return [];
      await store.see(channel.id, lines, { by, note: what.note === null || what.note.trim() === '' ? null : what.note.trim() }, now());
      // What went and was changed since is no longer something to see to, once this was all of it. The nightly look finds the rest.
      const parts = await repo.bookedOf(channel.id, lines.flatMap((one) => one.owner ?? []));
      for (const one of lines) if (one.owner === null) parts.push(...(await repo.booked(channel.id, one.connectionId, one.tableName, [one.rowKey])));
      for (const part of parts) if (part.state === 'sent') entries.add(part.sendId);
      for (const entry of [...entries].slice(0, LOOKED_AT_ONCE)) {
        const send = await repo.send(entry);
        if (send?.state === 'sent' && send.drift === 'app' && (await sources.changedHere?.(channel, send)) === false) await repo.noDrift(entry, 'app');
      }
      return lines.map(({ label, why }) => ({ label, why }));
    },

    /** Takes that back, or that something is a real sale. What has gone to the books meanwhile is put right like any other change. */
    async notSeen(id: string, ids: readonly string[]): Promise<{ rowKey: string; as: 'seen' | 'real' }[]> {
      const channel = await openOne(id);
      const back = await store.takeBack(channel.id, ids);
      if (back.length === 0) throw new BooksRefused('changed', 'now');
      await sends.nudge(channel.id);
      return back.map(({ rowKey, as }) => ({ rowKey, as }));
    },

    async list(id: string, of: { list: BooksList; after: { day: string; id: string } | null; limit: number }): Promise<OutsideSend[]> {
      const channel = await theChannel(id);
      return repo.list(channel.id, { states: LIST_STATES[of.list], ...(of.list === 'left-out' ? { but: NOT_LISTED } : {}), ...(of.list === 'changed' ? { drifted: true } : {}), after: of.after, limit: of.limit });
    },

    /** What is said of these entries of one company beside them, by entry. */
    async more(some: readonly OutsideSend[]): Promise<ReadonlyMap<string, EntryMore>> {
      const [first] = some;
      const channel = first === undefined ? null : await repo.channel(first.channelId);
      if (channel === null) return new Map();
      const gone = (one: OutsideSend): boolean => one.state === 'sent' || one.state === 'left-out';
      const waiting = some.filter((one) => one.needsId !== null && !gone(one));
      const [apps, customers, needed, were] = await Promise.all([
        sources.apps?.(some),
        // An app that cannot be read names nobody, and the list stands all the same.
        sources.customers?.(some).catch(() => undefined),
        repo.byIds([...new Set(waiting.map((one) => one.needsId!))]),
        Promise.all(some.map(async (one) => [one.id, one.state !== 'prepared' || sources.asks?.(one) !== true ? null : await sources.before?.(channel, one).catch(() => null)] as const)).then((all) => new Map(all)),
      ]);
      const bases = new Map(needed.map((one) => [one.id, one]));
      const runs = channel.state === 'open' && !isFileLine(channel);
      const nextRun = Math.max(channel.notBefore, (channel.tickedAt ?? now()) + RUN_EVERY_MS);
      return new Map(
        some.map((one) => {
          const base = gone(one) || one.needsId === null ? undefined : bases.get(one.needsId);
          const lookAt = one.lookedAt === null ? (one.sentAt ?? 0) + OUTSIDE_TIMES.lookAfterMs : one.lookedAt + OUTSIDE_TIMES.lookEveryMs;
          return [
            one.id,
            {
              app: apps?.get(one.id) ?? null,
              waitsFor: base === undefined || base.state === 'sent' ? null : { id: base.id, kind: base.kind, number: base.number },
              nextAt: runs && channel.hold === null && ['approved', 'unsure'].includes(one.state) && (base === undefined || base.state === 'sent') ? Math.max(nextRun, one.nextAt) : null,
              nextLookAt: runs && one.state === 'sent' && one.sentAt !== null && lookAt < one.sentAt + OUTSIDE_TIMES.lookBackMs ? Math.max(lookAt, now()) : null,
              customer: customers?.get(one.id) ?? null,
              was: wasOf(were.get(one.id)?.sides),
            },
          ] as const;
        }),
      );
    },

    /** One entry: what was written down, and what would go right now. */
    async entry(sendId: string, asDay?: string | null) {
      const { send, channel } = await theSend(sendId);
      const parts = await repo.partsOf(send.id);
      const people = { approvedBy: await nameOf(send.approvedBy), settledBy: await nameOf(send.settledBy) };
      const waits = channel.state === 'open' && ['prepared', 'needs-you', 'closed-month', 'left-out'].includes(send.state) && send.remoteId === null && send.putAt === null;
      const seen = waits ? await sends.preview(send.id, asDay) : null;
      const drafted = seen?.drafted ?? null;
      const rightNow =
        drafted === null || seen === null
          ? null
          : drafted.ok
            ? { ok: true as const, seen: seen.seen, about: drafted.about, document: (drafted.body as Omit<AccountingDocument, 'on'> | null) ?? null, never: drafted.never ?? null, lookOnly: drafted.lookOnly === true }
            : drafted.why === 'stuck'
              ? { ok: false as const, why: 'stuck' as const, seen: seen.seen, about: drafted.about, code: drafted.code as string, part: drafted.part ?? null, ref: drafted.ref ?? null, rows: (drafted.rows ?? []) as readonly NamedRow[] }
              : { ok: false as const, why: drafted.why, seen: null };
      const shown = drafted !== null && (drafted.ok ? drafted.never === undefined : drafted.why === 'stuck') ? ((drafted as { shown?: unknown }).shown as AppSides | undefined) : undefined;
      const [written, labels, matches, unentered, refunds, left] = await Promise.all([
        shown === undefined ? sources.sides?.(channel, send).catch(() => null) : null,
        sources.labels?.(send, parts).catch(() => undefined),
        store.matches(channel.id),
        sources.unentered?.(channel, send).catch(() => undefined),
        sources.refundsOff?.(channel, send).catch(() => undefined),
        sources.before?.(channel, send).catch(() => null),
      ]);
      const by = new Map(matches.map((one) => [one.line, one]));
      const both = shown ?? written ?? null;
      /** One that went before the line was matched as it is now went to an account nobody wrote down. */
      const goesTo = (line: string) => {
        const match = by.get(line);
        return match === undefined || (send.sentAt !== null && match.setAt > send.sentAt) ? undefined : match;
      };
      const sides: EntrySides | null = both === null ? null : { of: shown === undefined ? 'written' : 'now', decimals: both.decimals, ...withAccounts(both, goesTo) };
      const changed: EntryChange | null =
        left == null || both === null ? null : { entry: { id: left.entry.id, number: left.entry.number, reason: left.entry.reason }, before: summed(left.sides, goesTo), after: summed(together(left.sides, both), goesTo) };
      const rows = parts.map(({ connectionId, tableName, rowKey, aspect, figures }) => ({
        connectionId,
        tableName,
        rowKey,
        aspect,
        label: labels?.get(rowRef({ tableName, rowKey })) ?? null,
        // Without what is only kept to work with: the rates used, and marks of the start.
        figures: Object.fromEntries(Object.entries(figures ?? {}).filter(([line]) => !line.startsWith('r.') && line !== LESS)),
      }));
      const events: EntryEvent[] = [];
      const add = (what: EntryEvent['what'], at: number | null, who: string | null = null): void => void (at === null ? undefined : events.push({ what, at, by: who }));
      add('written-down', send.createdAt);
      add('approved', send.approvedAt, people.approvedBy);
      add('asked', send.putAt);
      add('sent', send.sentAt, send.how === 'hand' ? people.settledBy : null);
      add('looked-at', send.lookedAt);
      add('changed', send.driftAt);
      add('seen', send.driftSeenAt, send.driftSeenBy);
      if (send.state === 'left-out' && send.settledBy !== null) add('left-out', send.updatedAt, people.settledBy);
      return { send, rows, sides, changed, unentered: unentered ?? [], refundsOff: refunds ?? [], events: events.sort((a, b) => a.at - b.at), ...people, now: rightNow, ...(namesNobody(send, drafted) ? { collective: true as const } : {}) };
    },

    /** Yes, to what was seen. `asDay`: on that day instead, for an entry whose month is closed. Null: on its own again. */
    async send(sendId: string, seen: string, by: BooksPerson, asDay?: string | null): Promise<OutsideSend> {
      const { send, channel } = await openSend(sendId);
      if (asDay != null) {
        if (send.state !== 'closed-month' && send.asDay === null) throw new BooksRefused('not-closed', 'now');
        // The end of today in the place on earth that is furthest on.
        if (!isDay(asDay) || asDay > isoDay(now() + DAY_MS)) throw new BooksRefused('bad-day');
        if (asDay < channel.startDay) throw new BooksRefused('before-start', 'wrong', { day: channel.startDay });
      }
      const done = await sends.approve(sendId, seen, by.id, asDay);
      if (done !== 'done') throw new BooksRefused(done, 'now', { day: channel.startDay });
      return send;
    },

    async leaveOut(sendId: string, reason: string, by: BooksPerson): Promise<OutsideSend> {
      const { send } = await openSend(sendId);
      if (reason.trim() === '') throw new BooksRefused('no-reason');
      if (!(await sends.leaveOut(sendId, reason.trim(), by.id))) throw new BooksRefused('moved-on', 'now');
      return send;
    },

    /** The entry goes on without these rows, which wait on their own. */
    async without(sendId: string, rows: readonly SendRow[], reason: string, by: BooksPerson): Promise<OutsideSend> {
      const { send } = await openSend(sendId);
      if (reason.trim() === '') throw new BooksRefused('no-reason');
      const done = await sends.without(sendId, rows, reason.trim(), by.id);
      if (done !== 'done') throw new BooksRefused(done, 'now');
      return send;
    },

    async putBack(sendId: string, by: BooksPerson): Promise<OutsideSend> {
      const { send, channel } = await openSend(sendId);
      if (!(await repo.putBack(sendId, by.id, now()))) throw new BooksRefused('moved-on', 'now');
      await sends.nudge(channel.id);
      return send;
    },

    /** An order that only a test payment stands for is a real sale all the same: it goes into its day, with its money still to come. */
    async realSale(sendId: string, by: BooksPerson): Promise<OutsideSend> {
      const { send, channel } = await openSend(sendId);
      const order = (await sources.realSale?.(channel, send)) ?? null;
      if (order === null) throw new BooksRefused('no-test-payment', 'now');
      await store.sayReal(channel.id, order, by, now());
      await repo.forgetWritten(channel.id, send.code!, [send.source]);
      await sends.nudge(channel.id);
      return send;
    },

    /** One that names nobody any more goes to the contact that all such share. It goes on by its switch, as any other. */
    async toCollective(sendId: string, by: BooksPerson): Promise<OutsideSend> {
      const { send, channel } = await openSend(sendId);
      if (!namesNobody(send, (await sends.preview(sendId))?.drafted)) throw new BooksRefused('changed', 'now');
      await store.setAnswer(channel.id, { question: collectiveQuestion(send.id), answer: 'yes', about: null }, by, now());
      await sends.nudge(channel.id);
      return send;
    },

    /** The document that is there is this one. */
    async same(sendId: string, by: BooksPerson): Promise<OutsideSend> {
      const { send } = await openSend(sendId);
      if (!(await repo.sameAsThere(sendId, by.id, now()))) throw new BooksRefused('moved-on', 'now');
      return send;
    },

    /**
     * A person has seen what was changed in the service, and leaves it so. It
     * is shown again only once it is changed once more. `seen`: which change.
     */
    async seenThere(sendId: string, seen: string, by: BooksPerson): Promise<OutsideSend> {
      const { send } = await openSend(sendId);
      if (send.drift === 'app') throw new BooksRefused('seen-in-comparison', 'now');
      if (!(await repo.seeDrift(sendId, seen, by.name, now()))) throw new BooksRefused('changed', 'now');
      return send;
    },

    async lookAgain(sendId: string, by: BooksPerson): Promise<OutsideSend> {
      const { send, channel } = await openSend(sendId);
      if (!(await repo.lookAgain(sendId, by.id, now()))) throw new BooksRefused('moved-on', 'now');
      await sends.nudge(channel.id);
      return send;
    },

    async pause(id: string): Promise<void> {
      const channel = await openOne(id);
      if (!(await repo.hold(channel.id, 'paused', now()))) throw new BooksRefused('held', 'now');
    },

    /** Goes on, from this server. The hold is named: another that came meanwhile was not seen. */
    async release(id: string, hold: OutsideHold): Promise<void> {
      const channel = await openOne(id);
      if (!(OUTSIDE_PERSON_HOLDS as readonly string[]).includes(hold)) throw new BooksRefused('ends-by-itself');
      if (!(await repo.release(channel.id, hold, await deps.here(), now()))) throw new BooksRefused('changed', 'now');
      await sends.nudge(channel.id);
    },
  };
}
export type BooksDesk = ReturnType<typeof createBooksDesk>;
