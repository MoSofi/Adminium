// SPDX-License-Identifier: MIT
/**
 * The books' desk (`books/desk.ts`): what goes to the business's bookkeeping
 * service, and every word a person has to say before and after.
 *
 *   books.read     everything that is shown. An invoice's entry holds its
 *                  customer's name and amounts, whatever tables the role reads.
 *   books.manage   matching, switching, sending, leaving out, going on
 *
 * Without `books.read` these routes are not there (404). A person acts here,
 * never an API key, and every act is in the audit log with their name. The
 * account itself is connected at `/add-ons/:key/connect/…`.
 *
 * No answer holds a sign-in, a mark of ours, or a word of the service's own
 * about a failure.
 */
import { ACCOUNTING_FILE_CUSTOMER_FIELDS } from '@adminium/add-on-contracts';
import { currencyScale } from '@adminium/manifest';
import { BOOKS_GEARS, OUTSIDE_PERSON_HOLDS, OUTSIDE_SEND_STATES, type BooksFile, type OutsideHold, type OutsideSend } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { audited } from '../../audit/coverage.js';
import { BOOKS_LISTS, BooksRefused, comparedOf, type BooksCompared, type BooksPerson, type EntryMore, type EntrySides } from '../../books/desk.js';
import { BOOKS_WHYS, BOOKS_WORD, type ProvedRow, type SeenRow } from '../../books/sources.js';
import { plus, tidy, type Figures } from '../../books/takings/figures.js';
import type { BooksWords } from '../../books/words.js';
import type { Books } from '../../books/wiring.js';
import { ConflictError, ForbiddenError, NotFoundError, UnauthorizedError, ValidationFailedError } from '../../errors.js';
import { PERMISSIONS } from '../../rbac/permissions.js';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const word = z.string().regex(BOOKS_WORD);
const outsideId = z.string().min(1).max(191);
const customerField = z.enum(ACCOUNTING_FILE_CUSTOMER_FIELDS);
const reason = z.string().trim().min(1).max(500);
const byId = z.object({ id: z.string().min(1).max(36) });
const ok = z.object({ ok: z.literal(true) });
const words = z.object({ key: z.string(), app: z.string().nullable() });
const about = z.object({ number: z.string(), day: z.string(), currency: z.string(), total: z.number(), tax: z.number().nullable() });

const stateReply = z.object({
  /** This server's public address and its machine's name: they tell it from a copy of itself. */
  server: z.object({ address: z.string().nullable(), name: z.string() }),
  accounts: z.array(z.object({ id: z.string(), key: z.string(), name: z.string(), address: z.string().nullable(), signedIn: z.boolean() })),
  /** The installed add-ons that can reach a bookkeeping service. */
  addOns: z.array(z.string()),
  /** Whether the reader may decide here, and not only look. */
  mayDecide: z.boolean(),
  /** Add-ons that write a file for an adviser, and whose books their settings name. */
  files: z.array(z.object({ key: z.string(), name: z.string(), company: z.object({ id: z.string(), name: z.string() }).nullable(), problems: z.array(z.object({ setting: z.string(), code: z.string() })), /** What of a customer its format needs. */ customer: z.array(customerField) })),
  company: z
    .object({
      id: z.string(),
      name: z.string(),
      open: z.boolean(),
      accountId: z.string().nullable(),
      /** The add-on that sends to it, or writes its files. */
      addOn: z.string().nullable(),
      byFile: z.boolean(),
      /** What of a customer the owner agreed to put into its files. */
      customer: z.array(customerField),
      startDay: z.string(),
      hold: z.string().nullable(),
      holdSince: z.number().nullable(),
      /** The number of the document in the books that is the reason. */
      holdAbout: z.string().nullable(),
      holdWaits: z.boolean(),
      /** Why nothing goes, and the way out, in the reader's language. */
      holdSay: z.string().nullable(),
      trouble: z.string().nullable(),
      troubleSince: z.number().nullable(),
      last: z.object({ kind: z.string(), number: z.string(), day: z.string(), sentAt: z.number().nullable() }).nullable(),
      lookedAt: z.number().nullable(),
      /** The last comparison of a whole month that is over, as it was then: `at` says when. Null: none since something was changed here. */
      compared: z
        .object({ from: z.string(), to: z.string(), at: z.number(), equal: z.boolean(), say: z.string(), counts: z.object({ differ: z.number(), waiting: z.number(), apart: z.number(), tried: z.number(), open: z.number(), unentered: z.number(), seen: z.number(), undated: z.number() }) })
        .nullable(),
      /** Gift cards sold on an add-on's own page that nobody sends, this month and the month before: a line for each app and month, with its sentence. Empty: there are none. */
      cardsNotSent: z.array(z.object({ place: z.string(), app: z.string(), from: z.string(), to: z.string(), count: z.number(), sums: z.array(z.object({ currency: z.string(), decimals: z.number(), total: z.number() })), say: z.string() })),
      /** So many of `needs-you` are looked at again right now: what they waited for was seen to. */
      lookingAgain: z.number(),
      /** Whether somebody has said that the adviser looked at the accounts as they are now, who and when. Null: no file is made here that asks for it. */
      agreed: z.object({ holds: z.boolean(), by: z.string().nullable(), at: z.number().nullable() }).nullable(),
      counts: z.object({ waiting: z.number(), 'needs-you': z.number(), 'on-its-way': z.number(), sent: z.number(), changed: z.number(), 'left-out': z.number() }),
      rules: z.array(z.object({ rule: z.string(), words, gear: z.enum(BOOKS_GEARS), sinceDay: z.string().nullable(), waits: z.array(z.string()), /** The questions it needs an answer to, also while it is off. */ open: z.array(z.string()) })),
      questions: z.array(
        z.object({ question: z.string(), words, options: z.array(z.string()), about: z.string().nullable(), answer: z.string().nullable(), needed: z.string().nullable(), saidBy: z.string().nullable(), saidAt: z.number().nullable() }),
      ),
    })
    .nullable(),
});

const entryOut = z.object({
  id: z.string(),
  kind: z.string(),
  number: z.string(),
  day: z.string(),
  asDay: z.string().nullable(),
  currency: z.string(),
  /** Whole minor units. */
  total: z.number(),
  tax: z.number().nullable(),
  state: z.enum(OUTSIDE_SEND_STATES),
  code: z.string().nullable(),
  part: z.string().nullable(),
  ref: z.string().nullable(),
  /** There is a document in the books for it. */
  there: z.boolean(),
  /** A create was asked for, and nobody knows yet whether it arrived. */
  unknown: z.boolean(),
  how: z.enum(['put', 'found', 'hand', 'file']).nullable(),
  sentAt: z.number().nullable(),
  drift: z.string().nullable(),
  reason: z.string().nullable(),
  updatedAt: z.number(),
  /** Why it is not in the books, and what comes next, in the reader's language. Null: it is there. */
  say: z.string().nullable(),
  /** The app it comes from. */
  app: z.string().nullable(),
  /** How many of the digits of its amounts are behind the point. */
  decimals: z.number(),
  /** Whose invoice it is about. Null as well for a reader who may not read that customer's row. */
  customer: z.string().nullable(),
  /** What has to be in the books first: the invoice of a payment. */
  waitsFor: z.object({ id: z.string(), kind: z.string(), number: z.string() }).nullable(),
  /** When it is tried, or looked for, again, about. */
  nextAt: z.number().nullable(),
  lookedAt: z.number().nullable(),
  /** When the books are asked again whether it is still as it was sent, about. */
  nextLookAt: z.number().nullable(),
  /** Its page in the bookkeeping service, where the service has one. */
  link: z.string().nullable(),
  /** Which change made there it is: whoever has seen it names this. */
  driftAs: z.string().nullable(),
  /** The last change made there that somebody has seen, and left so. */
  driftSeen: z.object({ what: z.string(), by: z.string().nullable(), at: z.number() }).nullable(),
});
const outOf = (send: OutsideSend, words: BooksWords, more?: EntryMore, customer: string | null = null): z.infer<typeof entryOut> => ({
  id: send.id,
  kind: send.kind,
  number: send.number,
  day: send.day,
  asDay: send.asDay,
  currency: send.currency,
  total: send.total,
  tax: send.tax,
  state: send.state,
  code: send.code,
  part: send.part,
  ref: send.ref,
  there: send.remoteId !== null,
  unknown: send.putAt !== null,
  how: send.how,
  sentAt: send.sentAt,
  drift: send.drift,
  reason: send.reason,
  updatedAt: send.updatedAt,
  say: words.entry(send, more?.was),
  app: more?.app ?? null,
  decimals: currencyScale(send.currency),
  customer,
  waitsFor: more?.waitsFor ?? null,
  nextAt: more?.nextAt ?? null,
  lookedAt: send.lookedAt,
  nextLookAt: more?.nextLookAt ?? null,
  link: send.remoteUrl,
  driftAs: send.driftAs,
  driftSeen: send.driftSeenAt === null ? null : { what: send.driftSeen?.split(':')[0] ?? 'changed', by: send.driftSeenBy, at: send.driftSeenAt },
});
/** Both sides of a day or a document: what was sold, and where the money went, each line with its name in the reader's language. */
const sideLines = {
  lines: z.array(z.object({ line: z.string(), name: z.string(), account: z.string().nullable(), taxCode: z.string().nullable(), net: z.number(), tax: z.number() })),
  money: z.array(z.object({ line: z.string(), name: z.string(), account: z.string().nullable(), amount: z.number() })),
};
const named = (sides: Pick<EntrySides, 'lines' | 'money'>, words: BooksWords) => ({ lines: sides.lines.map((one) => ({ ...one, name: words.line(one.line) })), money: sides.money.map((one) => ({ ...one, name: words.line(one.line) })) });

const row = z.object({ connectionId: z.string().min(1).max(36), tableName: z.string().min(1).max(191), rowKey: z.string().min(1).max(191) });
const document = z.object({
  number: z.string(),
  day: z.string(),
  due: z.string().nullable(),
  currency: z.string(),
  decimals: z.number(),
  party: z.string().nullable(),
  lines: z.array(z.object({ text: z.string(), account: z.string(), taxCode: z.string().nullable(), net: z.number(), tax: z.number() })),
  money: z.array(z.object({ account: z.string(), amount: z.number() })),
  net: z.number(),
  tax: z.number(),
  total: z.number(),
});
const changedSides = z.object({ net: z.number(), tax: z.number(), total: z.number(), ...sideLines });
const entryReply = z.object({
  entry: entryOut,
  approvedBy: z.string().nullable(),
  settledBy: z.string().nullable(),
  rows: z.array(row.extend({ aspect: z.string(), /** Its order or invoice by number, never a person's name. */ label: z.string().nullable(), /** What it gave: sales by line, and money by `m.` and its way. */ figures: z.record(z.string(), z.union([z.number(), z.array(z.number())])) })),
  /** Whatever state it is in. `of`: as it would go now, or as it was written down. An account is null where nothing is matched, or was not yet when it went. */
  sides: z.object({ of: z.enum(['now', 'written']), decimals: z.number(), ...sideLines }).nullable(),
  /** Where it is what changed of a day that was left out: that day's entry, its figures as they were, and as they are with this. It goes only with a yes. Null: it is no such entry. */
  changed: z.object({ entry: z.object({ id: z.string(), number: z.string(), reason: z.string().nullable() }), before: changedSides, after: changedSides }).nullable(),
  /** Orders of this day of which not all money was ever entered: how much of each is in no entry. Whatever state it is in, as things are now. */
  unentered: z.array(row.extend({ label: z.string(), currency: z.string(), decimals: z.number(), total: z.number() })),
  /** Orders with a refund here that handed out another sum than it says came back of each part, and which was booked all the same. `total`: how much more, or less. As things are now. */
  refundsOff: z.array(row.extend({ label: z.string(), currency: z.string(), decimals: z.number(), total: z.number(), /** In words: which order, how much, and how it was booked. */ say: z.string() })),
  /** What happened, the oldest first. */
  events: z.array(z.object({ what: z.enum(['written-down', 'approved', 'asked', 'sent', 'looked-at', 'changed', 'seen', 'left-out']), at: z.number(), by: z.string().nullable() })),
  /** What would go right now. Null: nothing can be decided about it any more. */
  now: z
    .discriminatedUnion('ok', [
      z.object({ ok: z.literal(true), seen: z.string(), about, document: document.nullable(), never: z.string().nullable(), lookOnly: z.boolean() }),
      z.object({ ok: z.literal(false), why: z.enum(['stuck', 'gone', 'off', 'later']), seen: z.string().nullable(), about: about.nullable(), code: z.string().nullable(), part: z.string().nullable(), ref: z.string().nullable(), rows: z.array(row.extend({ label: z.string() })), /** The same in words: what is wrong, with which order, and what to do. */ say: z.string().nullable() }),
    ])
    .nullable(),
  /** It names nobody any more, and may go to the collective contact right now. Left out otherwise. */
  collective: z.literal(true).optional(),
});

const listQuery = z.object({
  list: z.enum(BOOKS_LISTS),
  /** The last entry of the page before: `<day>_<id>`. */
  after: z.string().regex(/^\d{4}-\d{2}-\d{2}_[A-Za-z0-9_-]{1,36}$/).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});


const fileOut = z.object({ id: z.string(), name: z.string(), from: z.string(), to: z.string(), kinds: z.array(z.string()), part: z.number(), lines: z.number(), madeAt: z.number(), handedAt: z.number().nullable(), /** How many entries stand in it. */ entries: z.number(), /** What they come to: money given back and credits count against it. */ sums: z.array(z.object({ currency: z.string(), decimals: z.number(), total: z.number() })), /** What its add-on says of the file as a whole, in words of its own. */ notes: z.array(z.object({ code: z.string(), ref: z.string().nullable() })) });
const fileOutOf = (file: BooksFile & { entries: number; sums: { currency: string; total: number }[] }): z.infer<typeof fileOut> => ({ id: file.id, name: file.name, from: file.fromDay, to: file.toDay, kinds: file.kinds.split(','), part: file.part, lines: file.lineCount, madeAt: file.madeAt, handedAt: file.handedAt, entries: file.entries, sums: file.sums.map((one) => ({ ...one, decimals: currencyScale(one.currency) })), notes: [...file.notes] });

/** An order by its number, never by a person's name. The figures are sales by line, and money by `m.` and its way. */
const figuresOut = z.record(z.string(), z.union([z.number(), z.array(z.number())]));
const provedRow = z.object({
  connectionId: z.string(),
  tableName: z.string(),
  rowKey: z.string(),
  label: z.string(),
  currency: z.string(),
  figures: figuresOut,
  why: z.enum(BOOKS_WHYS),
  entry: z.string().nullable(),
  day: z.string().nullable(),
  /** What it says: whoever has seen to it names this. */
  seen: z.string(),
  /** Why, in words. */
  say: z.string(),
});
/** Who has seen to it, or has called it a real sale. `id`: to take that back. */
const seenOut = provedRow.extend({ id: z.string(), by: z.string(), at: z.number(), note: z.string().nullable() });
/** So many rows of a list are in one answer; its count and its sums are always of all of them. */
const PROOF_PAGE = 100;
const page = z.coerce.number().int().min(1).max(100_000).default(1);
const wholeOut = z.object({ count: z.number(), sums: z.array(z.object({ currency: z.string(), figures: figuresOut })) });
const PROOF_LISTS = ['differ', 'waiting', 'apart', 'tried', 'open', 'unentered', 'seen', 'real'] as const;
const proofOut = z.object({
  place: z.string(),
  app: z.string(),
  of: z.enum(['days', 'invoices']),
  currency: z.string().nullable(),
  orders: z.number(),
  equal: z.boolean(),
  ...{ differ: z.array(provedRow), waiting: z.array(provedRow), apart: z.array(provedRow), tried: z.array(provedRow), open: z.array(provedRow), /** Sold, and not all of its money was ever entered: the figures are what is in no entry. */ unentered: z.array(provedRow), seen: z.array(seenOut), real: z.array(seenOut) },
  /** Each list as a whole, whatever page of it is here. */
  whole: z.object({ differ: wholeOut, waiting: wholeOut, apart: wholeOut, tried: wholeOut, open: wholeOut, unentered: wholeOut, seen: wholeOut, real: wholeOut }),
  /** What is left on gift cards, against what the books owe on them, on the evening of `day`. Null: they are not this app's. */
  cards: z
    .object({
      day: z.string(),
      decimals: z.number(),
      start: z.number(),
      startWritten: z.number().nullable(),
      brought: z.number(),
      left: z.number(),
      byHand: z.number(),
      notSent: z.number(),
      differs: z.number(),
      apps: z.array(z.object({ app: z.string(), /** Its days go to the books. */ on: z.boolean(), /** What it did to the cards since the first day, and what of that is in the books. */ cards: z.number(), booked: z.number(), waiting: z.number(), leftOut: z.number(), byHand: z.number(), /** What lines of its own days name already: it is said there, and not here once more. */ listed: z.number(), notSent: z.number(), differs: z.number() })),
      say: z.string(),
    })
    .nullable(),
  /** The apps whose days were not looked through yet: until then `cards` is null, and the gift cards are not compared. Empty: nothing waits. */
  cardsWait: z.array(z.string()),
});
const undatedOut = z.object({ place: z.string(), app: z.string(), of: z.enum(['days', 'invoices']), rows: z.array(provedRow), seen: z.array(seenOut), real: z.array(seenOut), whole: z.object({ rows: wholeOut, seen: wholeOut, real: wholeOut }), /** There are more than these: they are the newest. */ more: z.boolean() });

const wholeOf = (rows: readonly ProvedRow[]): z.infer<typeof wholeOut> => {
  const sums = new Map<string, Figures>();
  // One name may stand for a sum in one row, and for net and tax in the next: beside a pair, a sum is a net without tax.
  const pairs = new Set(rows.flatMap((one) => Object.entries(one.figures).flatMap(([name, figure]) => (typeof figure === 'number' ? [] : [name]))));
  const alike = (figures: ProvedRow['figures']): Figures => Object.fromEntries(Object.entries(figures).map(([name, figure]) => [name, typeof figure === 'number' && pairs.has(name) ? [figure, 0] : figure])) as Figures;
  for (const one of rows) sums.set(one.currency, plus(sums.get(one.currency) ?? {}, alike(one.figures)));
  return { count: rows.length, sums: [...sums].sort(([a], [b]) => (a < b ? -1 : 1)).map(([currency, figures]) => ({ currency, figures: tidy(figures) })) };
};
/** One page, by day and number: the same order each time it is asked for. */
function pageOf<T extends ProvedRow>(rows: readonly T[], at: number, words: BooksWords) {
  const name = (one: T): string => [one.day ?? '~', one.label, one.rowKey, one.why, one.seen].join('\n');
  const sorted = rows.map((one) => ({ one, name: name(one) })).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return sorted.slice((at - 1) * PROOF_PAGE, at * PROOF_PAGE).map(({ one: { byHand: _byHand, sums, ...one } }) => ({ ...one, say: words.whyOf({ ...one, sums }) }));
}
const seenPage = (rows: readonly SeenRow[], at: number, words: BooksWords) => pageOf(rows, at, words) as z.infer<typeof seenOut>[];
const comparison = ({ same, counts, more, cardsWait }: Pick<BooksCompared, 'same' | 'counts' | 'more' | 'cardsWait'>, words: BooksWords): string => words.proof({ equal: same, seen: counts.seen, undated: counts.undated, more, cardsWait });

export function booksRoutes({ desk, demo, attachDemo, wordsFor, whoReads }: Pick<Books, 'desk' | 'demo' | 'attachDemo' | 'wordsFor' | 'whoReads'>): FastifyPluginAsyncZod {
  /** Entries as they are shown to this reader: a customer's name only where they may read it in the app. */
  async function shown(request: FastifyRequest, some: readonly OutsideSend[], words: BooksWords): Promise<z.infer<typeof entryOut>[]> {
    const more = await desk.more(some);
    const mayRead = whoReads(request);
    const out: z.infer<typeof entryOut>[] = [];
    for (const one of some) {
      const of = more.get(one.id);
      out.push(outOf(one, words, of, of?.customer != null && (await mayRead(of.customer.from)) ? of.customer.name : null));
    }
    return out;
  }
  const wordsOf = (request: FastifyRequest) => wordsFor(request.user?.id ?? null);
  /** A refusal in the person's own words, with its code and what it is about beside them. */
  const asRefusal =
    (request: FastifyRequest) =>
    async (error: unknown): Promise<never> => {
      if (!(error instanceof BooksRefused)) throw error;
      const details = { reason: error.reason, ...error.detail };
      const said = (await wordsOf(request)).refused(error.reason, error.detail);
      if (error.how === 'missing') throw new NotFoundError(said, details);
      if (error.how === 'now') throw new ConflictError(said, 'CONFLICT', details);
      throw new ValidationFailedError(said, details);
    };

  /** A person who may see the books. Nobody else learns that there are any. */
  async function reader(request: FastifyRequest): Promise<void> {
    if (request.apiKeyPrincipal != null) throw new ForbiddenError('The books are for a signed-in person, never for an API key.', 'FORBIDDEN', { reason: 'api-key' });
    if (request.user?.id === undefined) throw new UnauthorizedError();
    if (!(await request.can(PERMISSIONS.booksRead))) throw new NotFoundError();
  }
  async function manager(request: FastifyRequest): Promise<BooksPerson> {
    await reader(request);
    if (!(await request.can(PERMISSIONS.booksManage))) throw new ForbiddenError('Your role may look at the books, and not change what goes there.');
    const { id, name, email } = request.user!;
    return { id, name: name || email };
  }

  return async (app) => {
    const write = { audit: audited('rbac') } as const;
    /** Every change by hand comes by here, once it is done. */
    const record = async (request: FastifyRequest, action: string, after: Record<string, unknown>): Promise<void> => {
      await desk.compareAnew();
      await app.rbac.audit(request, { category: 'add-on', action: `books.${action}`, changes: { after } });
    };
    const entryOf = (send: OutsideSend) => ({ entry: send.id, kind: send.kind, number: send.number });

    app.get('/books', { preHandler: app.requireAuth, schema: { response: { 200: stateReply } } }, async (request) => {
      await reader(request);
      const { company, ...state } = await desk.state();
      const mayDecide = await request.can(PERMISSIONS.booksManage);
      if (company === null) return { ...state, mayDecide, company };
      const words = await wordsOf(request);
      const { compared, hold } = company;
      return {
        ...state,
        mayDecide,
        company: {
          ...company,
          holdSay: hold === null ? null : words.hold(hold, company.name, company.holdAbout),
          compared: compared === null ? null : { from: compared.from, to: compared.to, at: compared.at, equal: compared.equal, counts: compared.counts, say: comparison(compared, words) },
          cardsNotSent: company.cardsNotSent.map((one) => ({ ...one, sums: one.sums.map((sum) => ({ ...sum, decimals: currencyScale(sum.currency) })), say: words.cardsNotSent(one) })),
        },
      };
    });

    // ─── The company ────────────────────────────────────────────────────────

    app.get('/books/accounts/:id/companies', { preHandler: app.requireAuth, schema: { params: byId, response: { 200: z.object({ companies: z.array(z.object({ id: z.string(), name: z.string(), country: z.string().nullable(), currency: z.string().nullable() })) }) } } }, async (request) => {
      await manager(request);
      return { companies: [...(await desk.companies(request.params.id).catch(asRefusal(request)))] };
    });

    app.post(
      '/books/company',
      { preHandler: app.requireAuth, config: write, schema: { body: z.union([z.object({ accountId: byId.shape.id, company: outsideId, name: z.string().min(1).max(256), startDay: day }).strict(), z.object({ addOn: z.string().min(1).max(64), company: outsideId, startDay: day, /** The list the person was shown. */ customer: z.array(customerField).max(5).default([]) }).strict()]), response: { 200: z.object({ id: z.string(), startDay: z.string() }) } } },
      async (request) => {
        const by = await manager(request);
        const channel = await ('addOn' in request.body ? desk.pinFile(request.body, by) : desk.pin(request.body, by)).catch(asRefusal(request));
        await record(request, 'company-opened', { company: channel.remoteName, startDay: channel.startDay });
        return { id: channel.id, startDay: channel.startDay };
      },
    );

    app.post('/books/company/:id/close', { preHandler: app.requireAuth, config: write, schema: { params: byId, body: z.object({ anyway: z.boolean().optional() }).strict().nullish(), response: { 200: ok } } }, async (request) => {
      await manager(request);
      await desk.close(request.params.id, request.body?.anyway === true).catch(asRefusal(request));
      await record(request, 'company-closed', { company: request.params.id });
      return { ok: true as const };
    });

    app.put('/books/company/:id/start-day', { preHandler: app.requireAuth, config: write, schema: { params: byId, body: z.object({ startDay: day }).strict(), response: { 200: ok } } }, async (request) => {
      await manager(request);
      await desk.startOn(request.params.id, request.body.startDay).catch(asRefusal(request));
      await record(request, 'start-day-set', { company: request.params.id, startDay: request.body.startDay });
      return { ok: true as const };
    });

    app.post('/books/company/:id/pause', { preHandler: app.requireAuth, config: write, schema: { params: byId, response: { 200: ok } } }, async (request) => {
      await manager(request);
      await desk.pause(request.params.id).catch(asRefusal(request));
      await record(request, 'paused', { company: request.params.id });
      return { ok: true as const };
    });

    app.post('/books/company/:id/go-on', { preHandler: app.requireAuth, config: write, schema: { params: byId, body: z.object({ hold: z.enum(OUTSIDE_PERSON_HOLDS) }).strict(), response: { 200: ok } } }, async (request) => {
      await manager(request);
      await desk.release(request.params.id, request.body.hold as OutsideHold).catch(asRefusal(request));
      await record(request, 'went-on', { company: request.params.id, hold: request.body.hold });
      return { ok: true as const };
    });

    // ─── What the owner says ────────────────────────────────────────────────

    app.get(
      '/books/company/:id/lists',
      {
        preHandler: app.requireAuth,
        schema: {
          params: byId,
          response: {
            200: z.object({
              accounts: z.array(z.object({ id: z.string(), code: z.string().nullable(), name: z.string(), use: z.string(), active: z.boolean() })),
              taxCodes: z.array(z.object({ id: z.string(), name: z.string(), rateBp: z.number().nullable(), active: z.boolean() })),
            }),
          },
        },
      },
      async (request) => {
        await manager(request);
        const { accounts, taxCodes } = await desk.lists(request.params.id).catch(asRefusal(request));
        return { accounts: [...accounts], taxCodes: [...taxCodes] };
      },
    );

    app.get(
      '/books/company/:id/lines',
      { preHandler: app.requireAuth, schema: { params: byId, response: { 200: z.object({ lines: z.array(z.object({ line: z.string(), group: z.string(), taxed: z.boolean(), rateBp: z.number().nullable(), words, account: z.string().nullable(), taxCode: z.string().nullable() })) }) } } },
      async (request) => {
        await reader(request);
        return { lines: await desk.lines(request.params.id).catch(asRefusal(request)) };
      },
    );

    app.put(
      '/books/company/:id/lines',
      { preHandler: app.requireAuth, config: write, schema: { params: byId, body: z.object({ lines: z.array(z.object({ line: word, account: outsideId.nullable(), taxCode: outsideId.nullable() }).strict()).min(1).max(200) }).strict(), response: { 200: ok } } },
      async (request) => {
        const by = await manager(request);
        await desk.match(request.params.id, request.body.lines, by).catch(asRefusal(request));
        await record(request, 'matched', { company: request.params.id, lines: request.body.lines });
        return { ok: true as const };
      },
    );

    app.put(
      '/books/company/:id/switches/:rule',
      { preHandler: app.requireAuth, config: write, schema: { params: byId.extend({ rule: word }), body: z.object({ gear: z.enum(BOOKS_GEARS), sinceDay: day.optional() }).strict(), response: { 200: ok } } },
      async (request) => {
        const by = await manager(request);
        const { id, rule } = request.params;
        await desk.turn(id, { rule, ...request.body }, by).catch(asRefusal(request));
        await record(request, 'switched', { company: id, rule, ...request.body });
        return { ok: true as const };
      },
    );

    app.put(
      '/books/company/:id/answers/:question',
      { preHandler: app.requireAuth, config: write, schema: { params: byId.extend({ question: word }), body: z.object({ answer: word, about: z.string().max(191).nullable() }).strict(), response: { 200: ok } } },
      async (request) => {
        const by = await manager(request);
        const { id, question } = request.params;
        await desk.answer(id, { question, ...request.body }, by).catch(asRefusal(request));
        await record(request, 'answered', { company: id, question, ...request.body });
        return { ok: true as const };
      },
    );

    app.get(
      '/books/company/:id/opening',
      {
        preHandler: app.requireAuth,
        schema: {
          params: byId,
          querystring: z.object({ /** Were this the first day. */ startDay: day.optional() }),
          response: { 200: z.object({ apps: z.array(z.object({ place: z.string(), app: z.string(), /** The evening before the first day. */ day: z.string(), currency: z.string(), decimals: z.number(), /** How many orders were open. */ orders: z.number(), /** How many gift cards had something left on them, where an add-on sells them itself. */ cards: z.number(), total: z.number(), /** The entry it is written down in. Null: worked out as things are now. */ entry: z.string().nullable(), ...sideLines })) }) },
        },
      },
      async (request) => {
        await reader(request);
        const words = await wordsOf(request);
        const found = await desk.openings(request.params.id, request.query.startDay).catch(asRefusal(request));
        return { apps: found.map(({ place, app: name, day: evening, currency, decimals, orders, cards, total, entry, ...sides }) => ({ place, app: name, day: evening, currency, decimals, orders, cards: cards ?? 0, total, entry, ...named(sides, words) })) };
      },
    );

    // ─── What goes ──────────────────────────────────────────────────────────

    app.get(
      '/books/company/:id/entries',
      { preHandler: app.requireAuth, schema: { params: byId, querystring: listQuery, response: { 200: z.object({ entries: z.array(entryOut), after: z.string().nullable() }) } } },
      async (request) => {
        await reader(request);
        const { list, after, limit } = request.query;
        const found = await desk.list(request.params.id, { list, after: after === undefined ? null : { day: after.slice(0, 10), id: after.slice(11) }, limit }).catch(asRefusal(request));
        const words = await wordsOf(request);
        const last = found.at(-1);
        return { entries: await shown(request, found, words), after: last === undefined || found.length < limit ? null : `${last.day}_${last.id}` };
      },
    );

    app.get(
      '/books/company/:id/proof',
      { preHandler: app.requireAuth, schema: { params: byId, querystring: z.object({ from: day, to: day, page }), response: { 200: z.object({ /** Every app is, and nothing lacks its day. */ equal: z.boolean(), /** The same in words, with how much of it was seen to by hand. */ say: z.string(), apps: z.array(proofOut), /** What has no day is in no month. */ undated: z.object({ count: z.number(), seen: z.number(), more: z.boolean() }) }) } } },
      async (request) => {
        await reader(request);
        const words = await wordsOf(request);
        const { from, to, page: at } = request.query;
        const found = await desk.proof(request.params.id, { from, to }).catch(asRefusal(request));
        const sum = comparedOf(found);
        const apps = found.apps.map((one) => ({
          ...one,
          cardsWait: [...(one.cardsWait ?? [])],
          cards: one.cards === null ? null : { ...one.cards, apps: [...one.cards.apps], decimals: currencyScale(one.currency!), say: words.cards(one.cards, one.currency!, one.app) },
          ...{ differ: pageOf(one.differ, at, words), waiting: pageOf(one.waiting, at, words), apart: pageOf(one.apart, at, words), tried: pageOf(one.tried, at, words), open: pageOf(one.open, at, words), unentered: pageOf(one.unentered, at, words), seen: seenPage(one.seen, at, words), real: seenPage(one.real, at, words) },
          whole: Object.fromEntries(PROOF_LISTS.map((list) => [list, wholeOf(one[list])])) as z.infer<typeof proofOut>['whole'],
        }));
        return { equal: sum.equal, say: comparison(sum, words), apps, undated: { count: sum.counts.undated, seen: found.undated.reduce((all, one) => all + one.seen.length, 0), more: sum.more } };
      },
    );

    app.get(
      '/books/company/:id/undated',
      { preHandler: app.requireAuth, schema: { params: byId, querystring: z.object({ page }), response: { 200: z.object({ apps: z.array(undatedOut) }) } } },
      async (request) => {
        await reader(request);
        const words = await wordsOf(request);
        const at = request.query.page;
        const found = await desk.undated(request.params.id).catch(asRefusal(request));
        return { apps: found.map((one) => ({ ...one, rows: pageOf(one.rows, at, words), seen: seenPage(one.seen, at, words), real: seenPage(one.real, at, words), whole: { rows: wholeOf(one.rows), seen: wholeOf(one.seen), real: wholeOf(one.real) } })) };
      },
    );

    app.post(
      '/books/company/:id/seen',
      {
        preHandler: app.requireAuth,
        config: write,
        schema: {
          params: byId,
          body: z.object({ /** Whose lines they are. Without it: those that have no day. */ span: z.object({ from: day, to: day }).strict().nullable().default(null), rows: z.array(row.extend({ seen: z.string().regex(/^[0-9a-f]{64}$/) }).strict()).min(1).max(200), note: z.string().trim().max(500).nullable().default(null) }).strict(),
          response: { 200: z.object({ ok: z.literal(true), kept: z.number() }) },
        },
      },
      async (request) => {
        const by = await manager(request);
        const { span, rows, note } = request.body;
        const kept = await desk.see(request.params.id, { span, rows, note }, by).catch(asRefusal(request));
        await record(request, 'seen-to', { company: request.params.id, span, note, rows: rows.map(({ connectionId, tableName, rowKey }) => ({ connectionId, tableName, rowKey })), kept: kept.length });
        return { ok: true as const, kept: kept.length };
      },
    );

    app.post(
      '/books/company/:id/not-seen',
      { preHandler: app.requireAuth, config: write, schema: { params: byId, body: z.object({ ids: z.array(z.string().min(1).max(64)).min(1).max(200) }).strict(), response: { 200: z.object({ ok: z.literal(true), back: z.number() }) } } },
      async (request) => {
        await manager(request);
        const back = await desk.notSeen(request.params.id, request.body.ids).catch(asRefusal(request));
        await record(request, 'seen-to-taken-back', { company: request.params.id, rows: back });
        return { ok: true as const, back: back.length };
      },
    );

    // ─── Files, for books that are read in by hand ──────────────────────────

    app.get('/books/company/:id/files', { preHandler: app.requireAuth, schema: { params: byId, response: { 200: z.object({ files: z.array(fileOut) }) } } }, async (request) => {
      await reader(request);
      return { files: (await desk.files(request.params.id).catch(asRefusal(request))).map(fileOutOf) };
    });

    app.post(
      '/books/company/:id/files',
      { preHandler: app.requireAuth, config: write, schema: { params: byId, body: z.object({ month: z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/), anyway: z.boolean().optional() }).strict(), response: { 200: z.object({ files: z.array(z.string()), left: z.number(), /** Rows that have no day, and so are in no month. */ undated: z.number() }) } } },
      async (request) => {
        const by = await manager(request);
        const { month, anyway } = request.body;
        const made = await desk.makeFiles(request.params.id, month, anyway === true, by).catch(asRefusal(request));
        await record(request, 'files-made', { company: request.params.id, month, ...made });
        return made;
      },
    );

    app.get('/books/files/:id', { preHandler: app.requireAuth, schema: { params: byId } }, async (request, reply) => {
      await reader(request);
      const file = await desk.file(request.params.id).catch(asRefusal(request));
      return reply.header('content-type', 'application/octet-stream').header('content-disposition', `attachment; filename="${file.name}"`).header('x-content-type-options', 'nosniff').header('cache-control', 'no-store').send(file.bytes);
    });

    app.post('/books/files/:id/handed', { preHandler: app.requireAuth, config: write, schema: { params: byId, response: { 200: ok } } }, async (request) => {
      const by = await manager(request);
      const file = await desk.handed(request.params.id, by).catch(asRefusal(request));
      await record(request, 'file-handed', { file: file.id, name: file.name });
      return { ok: true as const };
    });

    app.get('/books/entries/:id', { preHandler: app.requireAuth, schema: { params: byId, querystring: z.object({ asDay: day.optional() }), response: { 200: entryReply } } }, async (request) => {
      await reader(request);
      const { send, approvedBy, settledBy, now, rows, sides, changed, unentered, refundsOff, events, collective } = await desk.entry(request.params.id, request.query.asDay).catch(asRefusal(request));
      const words = await wordsOf(request);
      const [one] = await shown(request, [send], words);
      const entry = { entry: one!, approvedBy, settledBy, rows, sides: sides === null ? null : { of: sides.of, decimals: sides.decimals, ...named(sides, words) }, changed: changed === null ? null : { entry: changed.entry, before: { ...changed.before, ...named(changed.before, words) }, after: { ...changed.after, ...named(changed.after, words) } }, unentered: unentered.map((of) => ({ ...of, decimals: currencyScale(of.currency) })), refundsOff: refundsOff.map(({ why, ...of }) => ({ ...of, decimals: currencyScale(of.currency), say: words.refundOff({ why, ...of }) })), events, ...(collective === true ? { collective } : {}) };
      if (now === null) return { ...entry, now };
      if (now.ok) {
        const doc = now.document;
        return { ...entry, now: { ok: true as const, seen: now.seen ?? '', about: now.about, never: now.never, lookOnly: now.lookOnly, document: doc === null ? null : { ...doc, party: doc.party?.name ?? null, lines: [...doc.lines], money: [...doc.money] } } };
      }
      return { ...entry, now: now.why === 'stuck' ? { ...now, rows: [...now.rows], say: words.stuck(now, now.about.number, now.rows) } : { ...now, about: null, code: null, part: null, ref: null, rows: [], say: null } };
    });

    app.post(
      '/books/entries/:id/send',
      { preHandler: app.requireAuth, config: write, schema: { params: byId, body: z.object({ /** What the person was shown. */ seen: z.string().regex(/^[0-9a-f]{64}$/), asDay: day.nullable().optional() }).strict(), response: { 200: ok } } },
      async (request) => {
        const by = await manager(request);
        const send = await desk.send(request.params.id, request.body.seen, by, request.body.asDay).catch(asRefusal(request));
        await record(request, 'approved', { ...entryOf(send), ...(request.body.asDay == null ? {} : { asDay: request.body.asDay }) });
        return { ok: true as const };
      },
    );

    app.post('/books/entries/:id/leave-out', { preHandler: app.requireAuth, config: write, schema: { params: byId, body: z.object({ reason }).strict(), response: { 200: ok } } }, async (request) => {
      const by = await manager(request);
      const send = await desk.leaveOut(request.params.id, request.body.reason, by).catch(asRefusal(request));
      await record(request, 'left-out', { ...entryOf(send), reason: request.body.reason });
      return { ok: true as const };
    });

    app.post(
      '/books/entries/:id/without',
      { preHandler: app.requireAuth, config: write, schema: { params: byId, body: z.object({ rows: z.array(row.strict()).min(1).max(100), reason }).strict(), response: { 200: ok } } },
      async (request) => {
        const by = await manager(request);
        const send = await desk.without(request.params.id, request.body.rows, request.body.reason, by).catch(asRefusal(request));
        await record(request, 'rows-taken-out', { ...entryOf(send), ...request.body });
        return { ok: true as const };
      },
    );

    app.post('/books/entries/:id/seen', { preHandler: app.requireAuth, config: write, schema: { params: byId, body: z.object({ /** The change the person was shown: the entry's `driftAs`. */ seen: z.string().min(1).max(80) }).strict(), response: { 200: ok } } }, async (request) => {
      const by = await manager(request);
      const send = await desk.seenThere(request.params.id, request.body.seen, by).catch(asRefusal(request));
      await record(request, 'change-seen', { ...entryOf(send), change: send.drift });
      return { ok: true as const };
    });

    for (const [path, verb, action] of [
      ['put-back', 'putBack', 'put-back'],
      ['real-sale', 'realSale', 'said-to-be-a-real-sale'],
      ['collective-contact', 'toCollective', 'sent-to-the-collective-contact'],
      ['same', 'same', 'said-to-be-the-same'],
      ['look-again', 'lookAgain', 'looked-for-again'],
    ] as const) {
      app.post(`/books/entries/:id/${path}`, { preHandler: app.requireAuth, config: write, schema: { params: byId, response: { 200: ok } } }, async (request) => {
        const by = await manager(request);
        const send = await desk[verb](request.params.id, by).catch(asRefusal(request));
        await record(request, action, entryOf(send));
        return { ok: true as const };
      });
    }

    /*
     * THE DEMO BOOKS, only on a server that says it is a developer's or a test's.
     * Anywhere else this route does not exist. The same right as a real sign-in.
     */
    if (demo !== null) {
      app.post(
        '/books/demo',
        { preHandler: app.requireAuth, config: write, schema: { hide: true, body: z.object({ install: byId.shape.id, company: outsideId, name: z.string().min(1).max(256) }).strict(), response: { 200: z.object({ accountId: z.string() }) } } },
        async (request) => {
          await manager(request);
          if (!(await request.can(PERMISSIONS.manifestsManage))) throw new ForbiddenError();
          const { install, company, name } = request.body;
          const account = await attachDemo(install, { id: company, name });
          if (account === null) throw new NotFoundError();
          await record(request, 'demo-attached', { install, company });
          return { accountId: account.id };
        },
      );
    }
  };
}
