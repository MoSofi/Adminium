// SPDX-License-Identifier: MIT
/**
 * What the installed apps have for the books: the default {@link BooksSources}.
 * Days of a till or a shop, and of an add-on that sells gift cards (`days.ts`), and invoices one by one (`invoices.ts`),
 * by what each app's manifest says (`places.ts`).
 */
import { currencyScale } from '@adminium/manifest';
import { booksRepo, outsideSendsRepo, type OutsideChannel, type OutsideSend } from '@adminium/meta';

import { isFileLine } from '../file.js';
import type { BooksAnswers, BooksLine, BooksOpening, BooksQuestion, BooksSources, CardsNotSent, NamedCustomer } from '../sources.js';
import { createDays, dayIsOver, type DaysDeps } from './days.js';
import { createInvoices, invoiceSourceOf, OLD_INVOICE } from './invoices.js';
import { leftOpen } from './figures.js';
import { createPlaces, hasDays, type AppPlace, type PlacesDeps } from './places.js';
import { createDaysProof, type CardsApp } from './proof.js';
import { createRows, createTables, dayAt, minorOf, shiftDay, startOf, type Clock } from './read.js';
import { daySourceOf, depositTaxStart, enteredBefore, enteredQuestion, FAR_DAYS, isAsked, isTrial, LISTED, OPENING, openingName, sampleCards, turned, wayOfCard } from './standing.js';

/** The questions are asked before every single create: what they are about is read from an app once in a while. */
const RATES_KEPT_MS = 60_000;
/** The app and its database an entry is from. */
const placeIn = (send: Pick<OutsideSend, 'source'>): string => send.source.split('~')[0]!;
/** A second rate within so many days is one more question. */
const RATE_DAYS = 7;

export function createAppSources(deps: PlacesDeps & Partial<Pick<DaysDeps, 'now'>>): BooksSources {
  const { meta } = deps;
  const now = deps.now ?? Date.now;
  const places = createPlaces(deps);
  const days = createDays({ meta, now });
  const invoices = createInvoices({ meta, now });
  const daysProof = createDaysProof({ meta, now, days });
  const store = booksRepo(meta);
  const repo = outsideSendsRepo(meta);
  const inUse = new Map<string, { at: number; since: string; rates: readonly number[] }>();

  async function open(place: string): Promise<AppPlace | null> {
    const found = (await places.names()).find((one) => one.place === place);
    return found === undefined ? null : places.open(found);
  }

  /** The tax rates of an app's orders of the last days, and of every day still to be put together (`from`), where the rate is the whole of what a line says. */
  async function ratesOf(one: Awaited<ReturnType<typeof places.names>>[number], from: string | null): Promise<readonly number[] | null> {
    const known = inUse.get(one.place);
    try {
      const place = await places.open(one);
      const clock = { timezone: place?.timezone ?? 'UTC', ends: 0 };
      const today = dayAt(now(), clock);
      const lately = shiftDay(today, 1 - RATE_DAYS);
      const since = [from ?? lately, lately].sort()[0]!;
      if (known !== undefined && known.since <= since && now() - known.at < RATES_KEPT_MS) return known.rates;
      const rates = new Set<number>();
      for (const entry of place?.takings ?? []) {
        // One with a place has a rate for each: that is no second rate in an order.
        for (const { rate, place: where } of (await createRows(meta, place!, entry, clock).inUse(since < shiftDay(today, -FAR_DAYS) ? shiftDay(today, -FAR_DAYS) : since)).split) if (where === null && rate !== null) rates.add(Math.round(rate / 10));
      }
      const sorted = [...rates].sort((a, b) => a - b).slice(0, 20);
      inUse.set(one.place, { at: now(), since, rates: sorted });
      return sorted;
    } catch {
      // An app that cannot be read stops itself, never the others: what was asked last stands.
      return known?.rates ?? null;
    }
  }

  /** Whether an order of this kind says its tax rate itself: each its own, or more than one, each with its own sums. */
  const saysItsRates = ({ parts, ownRate }: { parts: readonly { as: string }[]; ownRate?: true | undefined }): boolean => ownRate === true || new Set(parts.map((part) => part.as)).size < parts.length;

  type Named = Awaited<ReturnType<typeof places.names>>[number];
  const sellsCards = (one: Named): boolean => one.said.books?.cards?.way != null;
  const withDays = async () => (await places.names()).filter((one) => (one.said.books?.takings.length ?? 0) > 0 || sellsCards(one));
  /** One whose invoices the books can take, and have a switch for: it says who an invoice is for. */
  const sellsByInvoice = (one: Pick<Named, 'shapes' | 'said'>): boolean => one.shapes.size > 0 && one.said.parties.length > 0;
  const withInvoices = async () => (await places.names()).filter(sellsByInvoice);

  async function each<T>(run: (place: AppPlace) => Promise<readonly T[]>): Promise<T[]> {
    const out: T[] = [];
    for (const one of await places.names()) {
      const place = await places.open(one);
      if (place !== null) out.push(...(await run(place)));
    }
    return out;
  }

  return {
    async rules() {
      const [invoiced, daily] = [await withInvoices(), await withDays()];
      if (invoiced.length + daily.length === 0) return [];
      return [
        ...(invoiced.length === 0 ? [] : [{ rule: 'invoices', words: { key: 'invoices', app: invoiced.length === 1 ? invoiced[0]!.appName : null } }]),
        ...daily.map((one) => ({ rule: `days:${one.place}`, words: { key: 'days', app: one.appName } })),
        { rule: 'corrections', words: { key: 'corrections', app: null } },
      ];
    },

    async questions(channel: OutsideChannel): Promise<BooksQuestion[]> {
      const out: BooksQuestion[] = [];
      const daily = await withDays();
      const said = new Map(daily.length === 0 ? [] : (await store.answers(channel.id)).map((one) => [one.question, one]));
      const rules = daily.length === 0 ? [] : await store.rules(channel.id);
      for (const one of daily) {
        // Gift cards alone have no rate, and no order that could have two.
        if (one.said.books!.takings.length === 0) continue;
        // An app whose orders say each of their rates is not asked whether they have only one.
        if (!one.said.books!.takings.every(saysItsRates)) {
          const rule = rules.find((some) => some.rule === `days:${one.place}`);
          const from = rule === undefined ? null : rule.doneTo === null ? (rule.sinceDay > channel.startDay ? rule.sinceDay : channel.startDay) : shiftDay(rule.doneTo, 1);
          const question = `one-rate:${one.place}`;
          const before = said.get(question)?.about ?? '';
          const rates = (await ratesOf(one, from)) ?? [];
          const known = new Set(before.split('+'));
          const about = rates.length < 2 || rates.every((rate) => known.has(String(rate))) ? before : rates.join('+');
          out.push({ question, options: ['yes', 'no'], about, start: null, needed: { answer: 'yes', rules: [`days:${one.place}`] }, words: { key: 'one-rate', app: one.appName } });
        }
        if (one.said.books!.takings.some((entry) => entry.unentered === 'ask')) out.push({ question: enteredQuestion(one.place), options: ['yes', 'no'], about: null, start: null, needed: { answer: null, rules: [`days:${one.place}`] }, words: { key: 'unentered', app: one.appName } });
      }
      if (daily.length > 0) {
        const currency = await places.currencyOf(daily[0]!.connectionId);
        out.push({ question: 'day-ends', options: ['0', '1', '2', '3', '4', '5', '6'], about: null, start: '0', words: { key: 'day-ends', app: null } });
        if (daily.some((one) => one.said.books!.takings.length > 0)) out.push({ question: 'deposit-tax', options: ['yes', 'no'], about: null, start: depositTaxStart(currency), words: { key: 'deposit-tax', app: null } });
        if (daily.some((one) => sellsCards(one) || one.said.books!.takings.some((entry) => entry.parts.some((part) => part.as === 'cards')))) out.push({ question: 'cards-tax', options: ['used', 'sold'], about: null, start: 'used', words: { key: 'cards-tax', app: null } });
      }
      if ((await withInvoices()).length > 0) out.push({ question: 'old-invoices', ...(isFileLine(channel) ? { options: ['mine'], start: 'mine' } : { options: ['look', 'mine'], start: 'look' }), about: null, redo: OLD_INVOICE, words: { key: 'old-invoices', app: null } });
      return out;
    },

    async lines(channel): Promise<BooksLine[]> {
      const answers = await answersOf(channel);
      const all = await each(async (place) => [...(hasDays(place) ? await days.lines(channel, place, answers) : []), ...(await invoices.lines(place))]);
      return [...new Map(all.map((one) => [one.line, one])).values()].sort((a, b) => (a.line < b.line ? -1 : 1));
    },

    ruleOf(ref) {
      if (ref.kind === 'takings' || ref.kind === OPENING) return `days:${ref.source.split('~')[0]!}`;
      if (ref.kind === LISTED && ref.source.split('~')[1] === 'days') return `days:${ref.source.split('~')[0]!}`;
      return invoiceSourceOf(ref)?.of === 'void' ? 'corrections' : 'invoices';
    },

    async *collect(channel, rules, fresh, answers) {
      let failed: unknown = null;
      for (const one of await places.names()) {
        const wanted = rules.has(`days:${one.place}`);
        if (!wanted && !rules.has('invoices')) continue;
        try {
          const place = await places.open(one);
          if (place === null) continue;
          if (rules.has('invoices')) yield* invoices.collect(channel, place, fresh, rules.has('corrections'));
          if (wanted) yield* days.collect(channel, place, answers, fresh);
        } catch (error) {
          // One app that cannot be read keeps nothing of the others back.
          failed = error;
        }
      }
      if (failed !== null) throw failed instanceof Error ? failed : new Error('an app could not be read');
    },

    async document(channel, what, answers) {
      const place = await open(what.source.split('~')[0]!);
      if (place === null) return { ok: false, why: 'later' };
      if (what.kind === OPENING) return days.opening(channel, place, what.source.split('~')[2] ?? '', answers);
      if (what.kind === LISTED) return what.source.split('~')[1] === 'days' ? days.listed(channel, place, what.source, answers) : invoices.listed(channel, place, what.source);
      if (what.kind === 'takings') {
        const day = daySourceOf(what.source);
        return day === null ? { ok: false, why: 'gone' } : days.document(channel, place, { ...day, asDay: what.asDay, id: what.id }, answers);
      }
      const source = invoiceSourceOf(what);
      return source === null ? { ok: false, why: 'gone' } : invoices.document(channel, place, { ...source, asDay: what.asDay, id: what.id }, answers);
    },

    async apart(_channel, send, row) {
      const place = send.kind === 'takings' ? await open(send.source.split('~')[0]!) : null;
      return place === null ? null : days.apart(place, send, row);
    },

    async proof(channel, span, only) {
      const [answers, on] = [await answersOf(channel), await rulesOn(channel)];
      const rules = new Map((await store.rules(channel.id)).map((one) => [one.rule, one]));
      const apps = (await places.names()).map(({ place, appKey, appName, connectionId }): CardsApp => ({ place, appKey, appName, connectionId, since: on.has(`days:${place}`) ? rules.get(`days:${place}`)!.sinceDay : null, doneTo: rules.get(`days:${place}`)?.doneTo ?? null }));
      return each(async (place) => [
        ...(hasDays(place) && on.has(`days:${place.place}`) ? [await daysProof.proof(channel, place, span, answers, apps, open, only)] : []),
        ...(place.invoices !== null && on.has('invoices') ? [await invoices.proof(channel, place, span, answers, only)] : []),
      ]);
    },

    async undated(channel) {
      const [answers, on] = [await answersOf(channel), await rulesOn(channel)];
      return each(async (place) => [
        ...(hasDays(place) && on.has(`days:${place.place}`) ? [await daysProof.undated(channel, place, answers)] : []),
        ...(place.invoices !== null && on.has('invoices') ? [await invoices.undated(channel, place)] : []),
      ]);
    },

    async apps(sends) {
      const known = new Map((await places.names()).map((one) => [one.place, one.appName]));
      return new Map(sends.flatMap((send) => (known.has(placeIn(send)) ? [[send.id, known.get(placeIn(send))!] as const] : [])));
    },

    asks: isAsked,

    async before(channel, send) {
      const place = isAsked(send) ? await open(placeIn(send)) : null;
      return place === null ? null : days.before(channel, place, send);
    },

    async sides(channel, send) {
      const place = await open(placeIn(send));
      if (place === null) return null;
      if (send.kind === 'takings' || send.kind === OPENING) return days.sidesOf(place, send.currency, await repo.partsOf(send.id));
      const source = invoiceSourceOf(send);
      return source === null ? null : invoices.sides(channel, place, send, source, await answersOf(channel));
    },

    async labels(send, parts) {
      const place = await open(placeIn(send));
      if (place === null) return new Map();
      return send.kind === 'takings' || send.kind === OPENING ? days.labels(place, parts) : invoices.labels(place, parts);
    },

    async customers(sends) {
      const out = new Map<string, NamedCustomer>();
      const billed = sends.filter((send) => send.kind !== 'takings' && send.kind !== OPENING);
      for (const at of new Set(billed.map(placeIn))) {
        const place = await open(at);
        if (place !== null) for (const [id, one] of await invoices.customers(place, billed.filter((send) => placeIn(send) === at))) out.set(id, one);
      }
      return out;
    },

    async openings(channel, start) {
      const answers = await answersOf(channel);
      return each(async (place): Promise<readonly BooksOpening[]> => (hasDays(place) ? days.openings(channel, place, answers, start) : []));
    },

    async restart(channel, rule) {
      const [of, place] = rule.split(':');
      if (of !== 'days' && of !== 'invoices') return true;
      const done = await repo.forgetUnsent(channel.id, of === 'days' ? { kinds: ['takings', OPENING], prefix: `${place!}~` } : { kinds: ['invoice', 'payment', 'refund', 'credit'], prefix: '' });
      // What stood there from before the start is written down anew too.
      if (done) for (const one of of === 'days' ? [`${place!}~days~`] : (await places.names()).map((some) => `${some.place}~invoices~`)) await repo.forgetUnsent(channel.id, { kinds: [LISTED], prefix: one });
      if (done && of === 'days') await store.forgetNotes(channel.id, place!);
      // Nothing went, so nothing keeps what was answered before.
      if (done && of === 'days' && (await store.answers(channel.id)).some((one) => one.question === enteredBefore(place!))) await store.markAsked(channel.id, enteredBefore(place!), null, now());
      if (done) await store.doneTo(channel.id, rule, null);
      return done;
    },

    async refuses(channel, question) {
      // A card that went as money owed cannot become a taxed sale by a word: what is owed of it would never come out.
      return question === 'cards-tax' && ((await repo.hasLine(channel.id, '', 'cards')) || (await repo.hasLine(channel.id, '', 'm.cards'))) ? 'cards-went' : null;
    },

    async answering(channel, question, before) {
      const place = (await places.names()).find((one) => enteredQuestion(one.place) === question);
      if (place === undefined) return;
      const currency = await places.currencyOf(place.connectionId);
      // Until something is written down, the new answer is the only one.
      if (currency === null || (await repo.bySource(channel.id, OPENING, openingName(place.place, currency))) === null) return;
      const ends = Number((await answersOf(channel)).get('day-ends') ?? 0);
      const today = dayAt(now(), { timezone: await places.timezoneOf(place.connectionId), ends });
      const known = (await store.answers(channel.id)).find((one) => one.question === enteredBefore(place.place));
      await store.markAsked(channel.id, enteredBefore(place.place), turned(known?.toldAbout, before, today), now());
    },

    async unentered(channel, send) {
      const day = send.kind === 'takings' ? daySourceOf(send.source) : null;
      const place = day === null || day.alone !== null || day.nth !== 1 ? null : await open(day.place);
      if (place === null) return [];
      const found = await days.notPaid(channel, place, { from: day!.day, to: day!.day }, await answersOf(channel));
      return found.filter(({ one }) => one.currency === day!.currency).map(({ entry, one, figures }) => ({ connectionId: place.connectionId, tableName: entry.orders.id, rowKey: one.key, label: one.family!.order.label, currency: one.currency, total: -leftOpen(figures) }));
    },

    async refundsOff(channel, send) {
      const place = send.kind === 'takings' ? await open(send.source.split('~')[0]!) : null;
      if (place === null) return [];
      return (await days.refundsNoted(channel, place, send, await answersOf(channel))).map(({ off, ...one }) => ({ ...one, total: off.off, why: off.why }));
    },

    async cardsNotSent(channel) {
      const on = await rulesOn(channel);
      if (on.size === 0) return [];
      const ends = Number((await answersOf(channel)).get('day-ends') ?? 0);
      const out: CardsNotSent[] = [];
      for (const one of await places.names()) {
        if (one.said.books?.cards == null || on.has(`days:${one.place}`)) continue;
        try {
          const place = await places.open(one);
          if (place?.cards == null || place.currency === null) continue;
          const { cards } = place;
          const clock = { timezone: place.timezone, ends };
          const to = dayAt(now(), clock);
          // The month before too: it is closed in the days after it.
          const first = `${to.slice(0, 8)}01`;
          const last = shiftDay(first, -1);
          const months = [{ from: `${last.slice(0, 8)}01`, to: last }, { from: first, to }].flatMap((month) => (month.to < channel.startDay ? [] : [{ ...month, from: month.from < channel.startDay ? channel.startDay : month.from }]));
          const tables = createTables(meta, place, clock);
          for (const span of months) {
            const rows = (await tables.within(cards.ledger, cards.at, span, [cards.amount, cards.card, cards.source, cards.way?.column])).filter((row) => {
              const way = wayOfCard(place, row);
              // Put right, or ended: no card was sold.
              return way === 'unknown' || (typeof way === 'object' && way.is === 'money');
            });
            const tried = await sampleCards(place, tables, rows);
            let [count, total] = [0, 0];
            for (const row of rows) {
              const amount = minorOf(row[cards.amount], currencyScale(place.currency));
              if (amount <= 0 || tried.has(String(row[cards.card])) || (await tables.isSample(cards.ledger, row))) continue;
              count += 1;
              total += amount;
            }
            if (count > 0) out.push({ place: place.place, app: place.appName, ...span, count, sums: [{ currency: place.currency, total }] });
          }
        } catch {
          // One that cannot be read now keeps the page from nobody. The collector tells of it where it lasts.
        }
      }
      return out;
    },

    async unsettled(channel, day) {
      const rules = await store.rules(channel.id);
      const on = new Map(rules.filter((one) => one.gear !== 'off').map((one) => [one.rule, one]));
      const ends = Number((await answersOf(channel)).get('day-ends') ?? 0);
      const late = new Set<string>();
      for (const one of await places.names()) {
        const mine = on.get(`days:${one.place}`);
        const invoiced = on.has('invoices') && sellsByInvoice(one);
        if (mine === undefined && !invoiced) continue;
        const place = await places.open(one);
        // One that cannot be read now has said nothing of its last day.
        if (place === null) {
          late.add(one.appName);
          continue;
        }
        const clock = { timezone: place.timezone, ends };
        if (mine !== undefined && [mine.sinceDay, channel.startDay].every((since) => since <= day) && (!dayIsOver(day, { clock }, now()) || mine.doneTo === null || mine.doneTo < day)) late.add(one.appName);
        if (invoiced && (channel.tickedAt === null || channel.tickedAt < startOf(shiftDay(day, 1), { timezone: place.timezone, ends: 0 }) || channel.trouble === 'app')) late.add(one.appName);
      }
      return [...late];
    },

    async dayOver(channel, day) {
      const on = new Set((await store.rules(channel.id)).filter((one) => one.gear !== 'off').map((one) => one.rule));
      const ends = Number((await answersOf(channel)).get('day-ends') ?? 0);
      const over = (clock: Clock): boolean => startOf(shiftDay(day, 1), clock) <= now();
      let asked = false;
      for (const one of await places.names()) {
        const days = on.has(`days:${one.place}`);
        if (!days && !(on.has('invoices') && sellsByInvoice(one))) continue;
        const place = await places.open(one);
        // One that cannot be read now has no say in it.
        if (place === null) continue;
        asked = true;
        if (!over({ timezone: place.timezone, ends: days ? ends : 0 })) return false;
      }
      return asked || over({ timezone: 'UTC', ends: 0 });
    },

    async realSale(_channel, send) {
      const source = send.kind === 'takings' && isTrial(send) ? daySourceOf(send.source) : null;
      return source?.alone == null ? null : { place: source.place, entry: source.alone.entry, rowKey: source.alone.key };
    },

    async changedHere(channel, send) {
      const place = await open(send.source.split('~')[0]!);
      if (place === null) return false;
      if (send.kind === 'takings') return days.changed(channel, place, send, await answersOf(channel));
      const source = invoiceSourceOf(send);
      return source !== null && invoices.changed(channel, place, send, source);
    },
  };

  /** The switches that are on. */
  async function rulesOn(channel: OutsideChannel): Promise<ReadonlySet<string>> {
    return new Set((await store.rules(channel.id)).filter((one) => one.gear !== 'off').map((one) => one.rule));
  }

  /** The answers that shape figures count as they stand: none of them is about something that changes. */
  async function answersOf(channel: OutsideChannel): Promise<BooksAnswers> {
    return new Map((await store.answers(channel.id)).flatMap((one) => (one.answer === null ? [] : [[one.question, one.answer]])));
  }
}
