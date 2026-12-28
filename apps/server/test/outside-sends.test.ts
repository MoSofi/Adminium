// SPDX-License-Identifier: MIT
/**
 * WHAT IS SENT TO THE BOOKS ARRIVES ONCE, on every engine, against the demo
 * company. The line is cut before every single database step in turn, two
 * servers work at the same moment, and the service answers late, twice, never
 * or wrongly. After each of it the books hold what they should, and nobody is
 * left without a word about what went wrong.
 */
import { DEMO_ACCOUNTING_SUBJECT_PREFIX, accountingError, createDemoAccountingBackend, type AccountingTraits, type DemoBehaviour } from '@adminium/add-on-contracts';
import { outsideSendsRepo, type BooksGear, type EnqueueJobInput, type MetaDb, type OutsideChannel, type OutsideSend } from '@adminium/meta';
import type { KyselyPlugin } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createBooksKind, type BooksMatch } from '../src/books/kind.js';
import { placeOf, type BooksProviderDeps } from '../src/books/provider.js';
import type { AppDocument, AppDocumentAnswer, BooksQuestion, BooksSources } from '../src/books/sources.js';
import { runAs, type Visitor } from '../src/demo/context.js';
import { channelMarkOf, createOutsideSends, digestOf, type News, type OutsideSendsDeps } from '../src/outside-sends/service.js';
import { META_ENGINES } from './meta-dialects.js';

const SECOND = 1_000;
const MIN = 60 * SECOND;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const SUBJECT = `${DEMO_ACCOUNTING_SUBJECT_PREFIX}owner`;
const HERE = { instanceId: 'install-1', origin: 'https://shop.example' };

const party = (name: string) => ({ name, email: null, taxNumber: null, address: [], country: null });
/** An invoice of the app: 100.00 and 20 % tax unless said. */
function invoice(number: string, change: Partial<AppDocument> = {}): AppDocument {
  const net = change.net ?? 10_000;
  const tax = change.tax ?? net / 5;
  return {
    number,
    day: '2026-03-14',
    due: null,
    currency: 'GBP',
    decimals: 2,
    party: party('Anna Berg'),
    lines: [{ line: 'sales.2000', text: 'Work', net, tax }],
    money: [],
    net,
    tax,
    total: net + tax,
    parts: [{ connectionId: 'con_1', tableName: 'invoices', rowKey: number, aspect: 'sale', figures: { sales: [net, tax] } }],
    ...change,
  };
}

/** A day of a till: each ticket one line and one part. */
function day(number: string, tickets: Record<string, number>): AppDocument {
  const of = Object.entries(tickets);
  const net = of.reduce((sum, [, one]) => sum + one, 0);
  return invoice(number, {
    party: null,
    net,
    lines: of.map(([ticket, one]) => ({ line: 'sales.2000', text: ticket, net: one, tax: one / 5 })),
    money: [{ line: 'cash', amount: net * 1.2 }],
    parts: of.map(([ticket, one]) => ({ connectionId: 'con_1', tableName: 'tickets', rowKey: ticket, aspect: 'sale', figures: { sales: [one, one / 5] } })),
  });
}
const withoutRows = (document: AppDocument, rows: ReadonlySet<string>): AppDocument =>
  day(document.number, Object.fromEntries(document.lines.filter((one) => !rows.has(one.text)).map((one) => [one.text, one.net])));

let serial = 0;

/** One owner, their books, their app, and as many servers as a test starts. */
function world(meta: MetaDb, traits: Partial<AccountingTraits> = {}) {
  const company = `company-${String(++serial)}`;
  let clock = Date.parse('2026-04-01T08:00:00Z');
  const demo = createDemoAccountingBackend({ now: () => clock, traits });
  demo.addCompany(SUBJECT, { id: company, name: 'Demo', country: 'GB', currency: 'GBP' });
  const app = new Map<string, AppDocument | Extract<AppDocumentAnswer, { ok: false }>>();
  const gears = new Map<string, BooksGear>([['invoice', 'self'], ['takings', 'self'], ['payment', 'self'], ['opening', 'self'], ['credit', 'self']]);
  const matches = new Map<string, BooksMatch>([
    ['sales.2000', { account: 'acc-sales', taxCode: 'tax-20' }],
    ['card', { account: 'acc-card', taxCode: null }],
    ['cash', { account: 'acc-cash', taxCode: null }],
  ]);
  const account = { id: 'acc_1', subject: SUBJECT, state: 'connected', manifestId: 'mft_1' };
  const questions: BooksQuestion[] = [];
  const answers = new Map<string, { answer: string; about: string | null }>();
  const asked: string[] = [];
  const state = { switchedOff: false, sinceDay: '2000-01-01', here: HERE as { instanceId: string; origin: string | null }, tellFails: false, logFails: false, hangs: null as 'collect' | 'document' | 'questions' | null };
  const told: News[] = [];
  const lookedBack: { since: number; found: string | null }[] = [];
  const queued: EnqueueJobInput[] = [];
  const logged: unknown[] = [];

  const sources: BooksSources = {
    rules: async () => [],
    questions: async () => {
      // Only the last question before a create.
      if (state.hangs === 'questions' && demo.callCount('find') > 0) await new Promise(() => undefined);
      return questions;
    },
    lines: async () => [],
    ruleOf: (ref) => ref.kind,
    async *collect(_channel, rules, fresh) {
      if (state.hangs === 'collect') await new Promise(() => undefined);
      for (const kind of rules) for (const source of await fresh(kind, [...app.keys()].filter((key) => key.startsWith(`${kind}/`) && !key.includes('~')).map((key) => key.slice(kind.length + 1)))) yield { kind, source };
    },
    async document(_channel, what) {
      if (state.hangs === 'document') await new Promise(() => undefined);
      const found = app.get(`${what.kind}/${what.source}`);
      if (found === undefined) return { ok: false, why: 'gone' };
      if ('ok' in found) return found;
      // Rows that another send holds are not this one's any more.
      const elsewhere = new Set<string>();
      for (const part of found.parts) for (const one of await repo.booked(_channel.id, part.connectionId, part.tableName, [part.rowKey])) if (one.sendId !== what.id) elsewhere.add(one.rowKey);
      if (found.lines.length > 1 && elsewhere.size > 0) return { ok: true, document: withoutRows(found, elsewhere) };
      return { ok: true, document: what.asDay === null ? found : { ...found, day: what.asDay } };
    },
    apart: async (_channel, send, row) => (send.kind === 'takings' ? { kind: 'takings', source: `${send.source}~${row.rowKey}` } : null),
  };
  const accounts = {
    repo: { find: async (id: string) => (id === account.id ? account : null) },
    switchedOff: async () => state.switchedOff,
    installOf: async () => null,
    tokens: {},
  } as unknown as BooksProviderDeps['accounts'];

  const server = (over: { meta?: MetaDb; times?: OutsideSendsDeps['times']; now?: () => number; clock?: () => Promise<number | null>; slowRules?: () => void } = {}) =>
    createOutsideSends({
      meta: over.meta ?? meta,
      kinds: [
        createBooksKind({
          // No line of these is by file.
          files: { of: async () => null, write: async () => null },
          accounts,
          runtime: () => null,
          demo,
          now: over.now ?? (() => clock),
          sources,
          wishes: {
            matches: async () => matches,
            rules: async () => {
              over.slowRules?.();
              return new Map([...gears].map(([rule, gear]) => [rule, { gear, sinceDay: state.sinceDay }]));
            },
            answers: async () => answers,
          },
          lookedBack: async (_channel, what) => {
            if (state.logFails) throw new Error('nothing can be written down');
            lookedBack.push(what);
          },
          asks: async (_channel, open) => void asked.push(...open.map((one) => one.question)),
          tell: async (_channel, news) => {
            if (state.tellFails) throw new Error('nobody there');
            told.push(news);
          },
        }),
      ],
      enqueue: async (input) => void queued.push(input),
      here: async () => state.here,
      now: over.now ?? (() => clock),
      ...(over.clock === undefined ? {} : { clock: over.clock }),
      times: { lookMs: 200, putMs: 200, gapLookMs: 200, appMs: 5_000, ...over.times },
      log: (message, fields) => void logged.push([message, fields]),
    });
  const repo = outsideSendsRepo(meta);
  const open = (startDay = '2026-01-01'): Promise<OutsideChannel> =>
    repo.openChannel({ kind: 'books', remoteKey: placeOf('demo', company), remoteName: 'Demo', manifestId: null, accountId: account.id, mark: channelMarkOf(HERE.instanceId, 'books', placeOf('demo', company)), ...HERE, startDay, createdBy: null }, clock);
  return {
    company,
    demo,
    app,
    gears,
    matches,
    questions,
    answers,
    asked,
    account,
    state,
    told,
    lookedBack,
    queued,
    logged,
    repo,
    server,
    open,
    pass: (ms: number) => void (clock += ms),
    now: () => clock,
    books: () => demo.documents(company),
    next: (behaviour: DemoBehaviour) => demo.next('put', behaviour),
    toldWhat: () => told.map((news) => (news.what === 'hold' ? `hold:${news.hold}` : news.what)),
  };
}

const POWER_CUT = 'the power is gone';
/** A server whose power goes before its `at`th database step: nothing it tries after that happens. */
function dying(meta: MetaDb, at: number): { meta: MetaDb; steps: () => number } {
  let steps = 0;
  const plugin: KyselyPlugin = {
    transformQuery({ node }) {
      steps += 1;
      if (steps >= at) throw new Error(POWER_CUT);
      return node;
    },
    transformResult: async ({ result }) => result,
  };
  return { meta: { ...meta, db: meta.db.withPlugin(plugin) }, steps: () => steps };
}

/** The raw copy of a server's lines and sends, as an old backup or a cloned disk has them. */
async function copyInto(to: MetaDb, from: MetaDb, channelId: string): Promise<void> {
  const channel = await from.db.selectFrom('adminium_outside_channels').selectAll().where('id', '=', channelId).executeTakeFirstOrThrow();
  await to.db.insertInto('adminium_outside_channels').values({ ...channel, lease: null, leaseUntil: null }).execute();
  for (const send of await from.db.selectFrom('adminium_outside_sends').selectAll().where('channelId', '=', channelId).execute()) await to.db.insertInto('adminium_outside_sends').values(send).execute();
  for (const part of await from.db.selectFrom('adminium_outside_parts').selectAll().where('channelId', '=', channelId).execute()) {
    const figures = part.figures as unknown;
    await to.db.insertInto('adminium_outside_parts').values({ ...part, figures: (figures === null || typeof figures === 'string' ? figures : JSON.stringify(figures)) as never }).execute();
  }
}

for (const dialect of META_ENGINES) {
  describe.skipIf(!dialect.available)(`what is sent to the books [${dialect.name}]`, () => {
    let made: Awaited<ReturnType<typeof dialect.make>>;
    let other: Awaited<ReturnType<typeof dialect.make>>;
    beforeAll(async () => {
      made = await dialect.make();
      other = await dialect.make();
    });
    afterAll(async () => {
      await made.destroy();
      await other.destroy();
    });
    const start = async (startDay?: string, traits?: Partial<AccountingTraits>) => {
      const w = world(made.meta, traits);
      const channel = await w.open(startDay);
      const sends = w.server();
      const run = () => sends.runChannel(channel.id);
      const of = async (source: string, kind = 'invoice'): Promise<OutsideSend> => (await w.repo.bySource(channel.id, kind, source))!;
      const line = async () => (await w.repo.channel(channel.id))!;
      return { ...w, channel, sends, run, of, line };
    };

    it('sends an invoice once, and again never', async () => {
      const w = await start();
      w.app.set('invoice/1', invoice('INV-1'));
      await w.run();
      expect(w.books()).toMatchObject([{ number: 'INV-1', total: 12_000, tax: 2_000, state: 'live', party: 'Anna Berg' }]);
      expect(await w.of('1')).toMatchObject({ state: 'sent', how: 'put', remoteId: w.books()[0]!.id });
      expect((await w.line()).sentAt).toBe(w.now());
      const calls = w.demo.callCount('companies');
      for (let i = 0; i < 3; i++) {
        w.pass(10 * MIN);
        await w.run();
      }
      expect(w.books()).toHaveLength(1);
      // Nothing to send: the books are not even asked who they are.
      expect(w.demo.callCount('companies')).toBe(calls);
      expect(w.told).toEqual([]);
    });

    // ─── The power goes ────────────────────────────────────────────────────

    const plays: [string, DemoBehaviour | null][] = [
      ['the books answer', null],
      ['the books save it and the answer is lost', { how: 'lost', saved: true }],
      ['the books do not save it and the answer is lost', { how: 'lost', saved: false }],
    ];
    it.each(plays)('a power cut before every single step: %s', async (_name, behaviour) => {
      let cuts = 0;
      for (let at = 1; ; at++) {
        const w = await start();
        w.app.set('invoice/1', invoice('INV-1'));
        if (behaviour !== null) w.next(behaviour);
        const power = dying(made.meta, at);
        await w.server({ meta: power.meta }).runChannel(w.channel.id).catch(() => undefined);
        const cut = power.steps() >= at;
        // Another server, for as long as it takes. What the first one asked for may be there or not.
        for (let i = 0; i < 6; i++) {
          w.pass(17 * MIN);
          await w.run();
        }
        const where = `cut before step ${String(at)}`;
        expect(w.books().map((one) => one.number), where).toEqual(['INV-1']);
        expect(await w.of('1'), where).toMatchObject({ state: 'sent', remoteId: w.books()[0]!.id });
        if (!cut) break;
        cuts += 1;
      }
      // Fewer would mean the cut no longer reaches the create.
      expect(cuts).toBeGreaterThan(15);
    }, 240_000);

    // ─── Two servers ───────────────────────────────────────────────────────

    it('two servers at the same moment send it once', async () => {
      const w = await start();
      for (let i = 1; i <= 6; i++) w.app.set(`invoice/${String(i)}`, invoice(`INV-${String(i)}`));
      const servers = [w.server(), w.server(), w.server()];
      for (let i = 0; i < 3; i++) await Promise.all(servers.map((one) => one.runChannel(w.channel.id)));
      expect(w.books().map((one) => one.number).sort()).toEqual(['INV-1', 'INV-2', 'INV-3', 'INV-4', 'INV-5', 'INV-6']);
    });

    it('a server that stood still, and woke up after another took over, asks for nothing', async () => {
      const w = await start();
      w.app.set('invoice/1', invoice('INV-1'));
      // Its clock jumps a minute between writing "I am asking" and asking.
      let writing = false;
      let slept = false;
      const plugin: KyselyPlugin = {
        transformQuery: ({ node }) => {
          if (node.kind === 'UpdateQueryNode' && JSON.stringify(node).includes('"putting"') && !JSON.stringify(node).includes('"looking","putting"')) writing = true;
          return node;
        },
        transformResult: async ({ result }) => {
          if (writing && !slept) {
            slept = true;
            w.pass(MIN);
          }
          return result;
        },
      };
      await w.server({ meta: { ...made.meta, db: made.meta.db.withPlugin(plugin) } }).runChannel(w.channel.id);
      expect(slept).toBe(true);
      expect(w.demo.callCount('put')).toBe(0);
      expect(await w.of('1')).toMatchObject({ state: 'approved', putAt: null });
      await w.run();
      expect(w.books()).toHaveLength(1);
    });

    it('a server thought dead changes nothing when its answer comes at last', async () => {
      const w = await start();
      w.app.set('invoice/1', invoice('INV-1'));
      let land = (): void => undefined;
      w.next({ how: 'late', until: new Promise<void>((resolve) => (land = resolve)) });
      const slow = w.server({ times: { putMs: 60_000 } }).runChannel(w.channel.id);
      await expect.poll(async () => (await w.of('1'))?.state).toBe('putting');
      // Its lease and its claim run out, another server takes the send up and finds nothing yet.
      w.pass(6 * MIN);
      await w.run();
      expect(await w.of('1')).toMatchObject({ state: 'unsure' });
      expect(w.demo.callCount('put')).toBe(1);
      land();
      await slow;
      expect((await w.of('1')).state).toBe('unsure');
      w.pass(17 * MIN);
      await w.run();
      expect(w.books()).toHaveLength(1);
      expect(await w.of('1')).toMatchObject({ state: 'sent', how: 'found' });
    });

    // ─── The service misbehaves ────────────────────────────────────────────

    it('an answer that never comes is looked for, not asked for again', async () => {
      const w = await start();
      // Only the look after a create without an answer lets the add-on finish what belongs to it.
      const looks: (boolean | undefined)[] = [];
      const inner = w.demo.providerFor;
      w.demo.providerFor = (subject) => {
        const books = inner(subject);
        return { ...books, find: (input) => (looks.push(input.afterPut), books.find(input)) };
      };
      w.app.set('invoice/1', invoice('INV-1'));
      w.next({ how: 'silent', saved: true });
      await w.run();
      expect(await w.of('1')).toMatchObject({ state: 'unsure', code: 'no-answer' });
      // Too early to look: the create may still be on its way.
      w.pass(5 * MIN);
      await w.run();
      expect(await w.of('1')).toMatchObject({ state: 'unsure' });
      w.pass(10 * MIN);
      await w.run();
      expect(await w.of('1')).toMatchObject({ state: 'sent', how: 'found' });
      expect(w.demo.callCount('put')).toBe(1);
      expect(w.books()).toHaveLength(1);
      expect(looks).toEqual([undefined, true]);
    });

    describe('a create that landed though its answer never came is always looked at as one', () => {
      /** Its first create lands as the second one is asked for. `looks`: what each look was told. */
      const slow = async () => {
        const w = await start();
        const looks: (boolean | undefined)[] = [];
        const on = { put: null as (() => void) | null, after: null as (() => void) | null };
        const inner = w.demo.providerFor;
        w.demo.providerFor = (subject) => {
          const books = inner(subject);
          return {
            ...books,
            find: async (input) => {
              looks.push(input.afterPut);
              if (input.afterPut === true) on.after?.();
              return books.find(input);
            },
            put: async (input) => {
              on.put?.();
              return books.put(input);
            },
          };
        };
        let land = (): void => undefined;
        w.next({ how: 'late', until: new Promise<void>((resolve) => (land = resolve)) });
        w.app.set('invoice/1', invoice('INV-1'));
        await w.run();
        expect(await w.of('1')).toMatchObject({ state: 'unsure' });
        w.pass(17 * MIN);
        const press = async () => {
          const send = await w.of('1');
          if (['needs-you', 'closed-month', 'prepared'].includes(send.state)) expect(await w.sends.approve(send.id, (await w.sends.preview(send.id))!.seen!, 'usr')).toBe('done');
        };
        const landed = () => expect.poll(() => w.books().length).toBe(1);
        return { ...w, looks, on, land: () => land(), press, landed };
      };

      it.each(['NUMBER_TAKEN', 'RATE_LIMITED', 'CLOSED', 'REFUSED', 'NOT_MATCHED', 'TARGET_MISSING', 'PLAN_LIMIT', 'UNAUTHORIZED', 'PERMISSION_MISSING', 'SETTING_NEEDED'] as const)('after a second create that is refused with %s', async (code) => {
        const w = await slow();
        w.next({ how: 'refuse', error: accountingError(code) });
        w.on.put = w.land;
        await w.run();
        await w.landed();
        expect(await w.of('1')).toMatchObject({ putAt: null, remoteId: null });
        await w.press();
        await w.repo.endPassingHold(w.channel.id, w.now());
        w.pass(HOUR);
        await w.run();
        expect(await w.of('1')).toMatchObject({ state: 'sent', how: 'found' });
        expect(w.looks).toEqual([undefined, true, undefined, true]);
        expect([w.books().length, w.demo.callCount('put')]).toEqual([1, 2]);
      });

      it('after its month was found closed, and a person said yes again', async () => {
        const w = await slow();
        w.demo.close(w.company, '2026-03-31');
        await w.run();
        expect(await w.of('1')).toMatchObject({ state: 'closed-month', keyTurn: 0, putAt: null });
        w.demo.close(w.company, null);
        w.land();
        await w.landed();
        await w.press();
        expect((await w.of('1')).puts).toBe(0);
        await w.run();
        expect(await w.of('1')).toMatchObject({ state: 'sent', how: 'found' });
        expect(w.looks.at(-1)).toBe(true);
      });

      it('on an old copy of the server, which knows nothing of it', async () => {
        const w = await slow();
        w.land();
        await w.landed();
        await made.meta.db.updateTable('adminium_outside_sends').set({ state: 'approved', putAt: null, puts: 0, tries: 0, code: null, nextAt: w.now() }).where('id', '=', (await w.of('1')).id).execute();
        await w.run();
        expect(await w.of('1')).toMatchObject({ state: 'sent', how: 'found' });
        expect(w.looks).toEqual([undefined, undefined, true]);
        expect(w.demo.callCount('put')).toBe(1);
      });

      it('once more where that look itself gets no answer', async () => {
        const w = await slow();
        w.next({ how: 'refuse', error: accountingError('NUMBER_TAKEN') });
        w.on.put = w.land;
        await w.run();
        await w.landed();
        w.on.after = () => {
          throw new Error('no answer');
        };
        w.pass(HOUR);
        await w.run();
        expect(await w.of('1')).toMatchObject({ state: 'approved', remoteId: null });
        w.on.after = null;
        w.pass(7 * HOUR);
        await w.run();
        expect(await w.of('1')).toMatchObject({ state: 'sent', how: 'found' });
        expect(w.looks.at(-1)).toBe(true);
        expect(w.books()).toHaveLength(1);
      });

      it('and no other is: not one a person typed, nor one that was voided', async () => {
        const w = await start();
        const looks: (boolean | undefined)[] = [];
        const inner = w.demo.providerFor;
        w.demo.providerFor = (subject) => {
          const books = inner(subject);
          return { ...books, find: (input) => (looks.push(input.afterPut), books.find(input)) };
        };
        w.demo.type(w.company, { kind: 'invoice', number: 'INV-1', day: '2026-03-14', currency: 'GBP', total: 12_000, tax: 2_000, party: 'Anna Berg' });
        w.app.set('invoice/1', invoice('INV-1'));
        await w.run();
        expect(await w.of('1')).toMatchObject({ state: 'sent', how: 'found' });
        w.app.set('invoice/2', invoice('INV-2'));
        w.pass(MIN);
        await w.run();
        const second = await w.of('2');
        w.demo.voidDocument(w.company, second.remoteId!);
        await made.meta.db.updateTable('adminium_outside_sends').set({ state: 'approved', remoteId: null, how: null, puts: 0, nextAt: w.now() }).where('id', '=', second.id).execute();
        await w.run();
        expect(await w.of('2')).toMatchObject({ state: 'needs-you', code: 'void' });
        expect(looks.every((one) => one !== true)).toBe(true);
      });

      it('with two servers at once, and answers that are lost, late or a refusal in any order', async () => {
        let seed = 7;
        const random = () => ((seed = (seed * 1_103_515_245 + 12_345) & 0x7fffffff) / 0x7fffffff);
        for (let round = 0; round < 60; round += 1) {
          const w = await start();
          const looks: (boolean | undefined)[] = [];
          const inner = w.demo.providerFor;
          w.demo.providerFor = (subject) => {
            const books = inner(subject);
            return { ...books, find: (input) => (looks.push(input.afterPut), books.find(input)) };
          };
          w.app.set('invoice/1', invoice('INV-1'));
          const answers: string[] = [];
          for (let i = 0; i < 3; i += 1) {
            const which = random();
            const how = which < 0.35 ? 'lost' : which < 0.6 ? 'silent' : which < 0.75 ? 'RATE_LIMITED' : which < 0.85 ? 'NUMBER_TAKEN' : null;
            if (how === null) continue;
            answers.push(how);
            w.next(how === 'lost' || how === 'silent' ? { how, saved: random() < 0.5 } : { how: 'refuse', error: accountingError(how) });
          }
          const servers = [w.server(), w.server()];
          for (let i = 0; i < 8; i += 1) {
            if (random() < 0.3) w.demo.next('find', { how: 'lost', saved: false });
            w.pass(Math.floor(random() * 20) * MIN);
            await Promise.all(servers.map((one) => one.runChannel(w.channel.id)));
          }
          const send = await w.of('1');
          const about = JSON.stringify({ round, answers, looks, state: send.state, code: send.code, how: send.how });
          expect(w.books().length, about).toBeLessThanOrEqual(1);
          if (send.state === 'sent') expect(w.books(), about).toHaveLength(1);
          if (send.how === 'found') expect(looks.at(-1), about).toBe(true);
        }
      }, 240_000);
    });

    it('a create that lands while nobody listens any more is found, though its key is long forgotten', async () => {
      const w = await start();
      w.demo.allowNumbersTwice(w.company);
      w.app.set('invoice/1', invoice('INV-1'));
      let land = (): void => undefined;
      w.next({ how: 'late', until: new Promise<void>((resolve) => (land = resolve)) });
      await w.run();
      expect(await w.of('1')).toMatchObject({ state: 'unsure' });
      land();
      await new Promise((resolve) => setTimeout(resolve, 5));
      w.pass(15 * MIN);
      await w.run();
      expect(w.books()).toHaveLength(1);
      expect(await w.of('1')).toMatchObject({ state: 'sent', how: 'found' });
    });

    it('a server that dies while it asks leaves the time the service needs, not only ours', async () => {
      const w = await start(undefined, { settleMs: HOUR });
      w.demo.allowNumbersTwice(w.company);
      w.app.set('invoice/1', invoice('INV-1'));
      let land = (): void => undefined;
      w.next({ how: 'late', until: new Promise<void>((resolve) => (land = resolve)) });
      const dead = w.server({ times: { putMs: 60_000 } }).runChannel(w.channel.id);
      await expect.poll(async () => (await w.of('1'))?.state).toBe('putting');
      for (let i = 0; i < 5; i++) {
        w.pass(11 * MIN);
        await w.run();
      }
      expect(w.demo.callCount('put')).toBe(1);
      land();
      await dead;
      w.pass(17 * MIN);
      await w.run();
      expect(w.books()).toHaveLength(1);
      expect(await w.of('1')).toMatchObject({ state: 'sent', how: 'found' });
    });

    it('a server whose clock is far from the others does nothing, and says so', async () => {
      const w = await start();
      w.app.set('invoice/1', invoice('INV-1'));
      let ahead = 10 * MIN;
      const other = w.server({ now: () => w.now() + ahead, clock: async () => w.now() });
      await other.runChannel(w.channel.id);
      expect(w.demo.callCount('companies')).toBe(0);
      expect((await w.line()).trouble).toBe('clock');
      w.pass(7 * HOUR);
      await other.runChannel(w.channel.id);
      expect(w.told).toEqual([expect.objectContaining({ what: 'slow', code: 'clock' })]);
      ahead = MIN;
      await other.runChannel(w.channel.id);
      expect(w.books()).toHaveLength(1);
      expect((await w.line()).trouble).toBeNull();
    });

    it('a line goes to one service: another one with the same company id is not it', async () => {
      const w = await start();
      w.app.set('invoice/1', invoice('INV-1'));
      await made.meta.db.updateTable('adminium_outside_channels').set({ remoteKey: placeOf('other', w.company) }).where('id', '=', w.channel.id).execute();
      await w.run();
      expect(w.books()).toEqual([]);
      expect((await w.line()).hold).toBe('company');
    });

    it('three creates that nobody answered wait for a person, who may ask for another look', async () => {
      const w = await start();
      w.app.set('invoice/1', invoice('INV-1'));
      for (let i = 0; i < 3; i++) {
        w.next({ how: 'lost', saved: false });
        await w.run();
        w.pass(7 * HOUR);
      }
      expect(w.toldWhat()).toEqual(['slow']);
      await w.run();
      expect(await w.of('1')).toMatchObject({ state: 'needs-you', code: 'no-answer', puts: 3 });
      expect(w.toldWhat()).toContain('needs-you');
      expect(w.demo.callCount('put')).toBe(3);
      const send = await w.of('1');
      // Unknown is not "no": it can neither be approved nor left out.
      expect(await w.sends.approve(send.id, (await w.sends.preview(send.id))!.seen!, 'usr', null)).toBe('moved-on');
      expect(await w.repo.leaveOut(send.id, 'x', 'usr', w.now())).toBe(false);
      expect(await w.repo.lookAgain(send.id, 'usr', w.now())).toBe(true);
      await w.run();
      expect(w.books()).toHaveLength(1);
      expect((await w.of('1')).state).toBe('sent');
    });

    it('one create that made two documents is told the next night', async () => {
      const w = await start();
      w.app.set('invoice/1', invoice('INV-1'));
      w.next({ how: 'twice' });
      await w.run();
      expect((await w.of('1')).state).toBe('sent');
      w.pass(2 * HOUR);
      await w.sends.runLook(w.channel.id);
      expect(await w.of('1')).toMatchObject({ state: 'sent', drift: 'twice' });
      expect(w.toldWhat()).toEqual(['changed']);
      // By id it cannot be seen any more, and is not forgotten for that. Nor told again.
      w.pass(DAY);
      await w.sends.runLook(w.channel.id);
      expect(await w.of('1')).toMatchObject({ drift: 'twice' });
      expect(w.told).toHaveLength(1);
    });

    it('a tax figure the books changed stops the whole line, and nothing is sent twice for it', async () => {
      const w = await start();
      w.app.set('invoice/1', invoice('INV-1'));
      w.app.set('invoice/2', invoice('INV-2', { day: '2026-03-15' }));
      w.next({ how: 'retax', tax: 2_001 });
      await w.run();
      expect(await w.of('1')).toMatchObject({ state: 'needs-you', code: 'differs', part: 'total', remoteId: w.books()[0]!.id });
      expect(await w.line()).toMatchObject({ hold: 'stopped' });
      expect(w.books()).toHaveLength(1);
      expect(w.toldWhat()).toEqual(['hold:stopped', 'needs-you']);
      w.pass(10 * MIN);
      await w.run();
      expect(w.books()).toHaveLength(1);
      const send = await w.of('1');
      expect(await w.sends.approve(send.id, send.bodyHash, 'usr')).toBe('moved-on');
      expect(await w.repo.sameAsThere(send.id, 'usr', w.now())).toBe(true);
      expect(await w.repo.release(w.channel.id, 'stopped', HERE, w.now())).toBe(true);
      await w.run();
      expect(w.books().map((one) => one.number)).toEqual(['INV-1', 'INV-2']);
    });

    it('the same, though the answer was lost: found with another tax, the line stops', async () => {
      const w = await start();
      w.app.set('invoice/1', invoice('INV-1'));
      w.next({ how: 'silent', saved: true });
      await w.run();
      w.demo.edit(w.company, w.books()[0]!.id, { tax: 2_001 });
      w.pass(17 * MIN);
      await w.run();
      expect(await w.of('1')).toMatchObject({ state: 'needs-you', code: 'differs', part: 'tax' });
      expect((await w.line()).hold).toBe('stopped');
    });

    it('busy: not a call before the time it named, and one word after six hours', async () => {
      const w = await start();
      w.app.set('invoice/1', invoice('INV-1'));
      w.next({ how: 'refuse', error: accountingError('RATE_LIMITED', { retryAfterMs: 8 * HOUR }) });
      await w.run();
      const calls = w.demo.callCount('companies');
      expect(await w.of('1')).toMatchObject({ state: 'approved', putAt: null, tries: 0 });
      w.pass(5 * HOUR);
      await w.run();
      expect(w.told).toEqual([]);
      w.pass(2 * HOUR);
      await w.run();
      w.pass(10 * MIN);
      await w.run();
      expect(w.toldWhat()).toEqual(['slow']);
      expect(w.demo.callCount('companies')).toBe(calls);
      w.pass(HOUR);
      await w.run();
      expect(w.books()).toHaveLength(1);
      expect((await w.line()).trouble).toBeNull();
    });

    it('one the service never answers for does not keep the others back', async () => {
      const w = await start();
      w.app.set('invoice/1', invoice('INV-1'));
      w.app.set('invoice/2', invoice('INV-2', { day: '2026-03-15' }));
      w.demo.next('find', { how: 'lost', saved: false });
      await w.run();
      expect(w.books().map((one) => one.number)).toEqual(['INV-2']);
      expect(await w.of('1')).toMatchObject({ state: 'approved', tries: 1, code: 'down' });
      w.pass(17 * MIN);
      await w.run();
      expect(w.books()).toHaveLength(2);
    });

    it.each([
      ['UNAUTHORIZED', 'sign-in'],
      ['PERMISSION_MISSING', 'permission'],
      ['COMPANY_MISSING', 'company'],
      ['SETTING_NEEDED', 'setting'],
    ] as const)('%s on a create holds the line as "%s", told once, and goes on once it is right', async (code, hold) => {
      const w = await start();
      w.app.set('invoice/1', invoice('INV-1'));
      for (let i = 0; i < 3; i++) {
        w.next({ how: 'refuse', error: accountingError(code) });
        await w.run();
        expect((await w.line()).hold).toBe(hold);
        w.pass(10 * MIN);
      }
      expect(w.toldWhat()).toEqual([`hold:${hold}`]);
      await w.run();
      expect((await w.line()).hold).toBeNull();
      expect(w.books()).toHaveLength(1);
    });

    it.each([
      [accountingError('NOT_MATCHED', { part: 'account', ref: 'acc-sales' }), { code: 'not-matched', part: 'account', ref: 'acc-sales' }],
      [accountingError('TARGET_MISSING'), { code: 'target-missing' }],
      [accountingError('PLAN_LIMIT'), { code: 'plan-limit' }],
      [accountingError('REFUSED'), { code: 'refused' }],
    ])('refused for good (%j): a person is asked, told once, and may try again', async (error, stuck) => {
      const w = await start();
      w.app.set('invoice/1', invoice('INV-1'));
      w.next({ how: 'refuse', error });
      await w.run();
      w.pass(2 * HOUR);
      await w.run();
      expect(await w.of('1')).toMatchObject({ state: 'needs-you', putAt: null, ...stuck });
      expect(w.toldWhat()).toEqual(['needs-you']);
      const send = await w.of('1');
      expect(await w.sends.approve(send.id, (await w.sends.preview(send.id))!.seen!, 'usr')).toBe('done');
      expect(w.queued.at(-1)).toMatchObject({ kind: 'outside-sends.channel', payload: { channelId: w.channel.id, next: false } });
      await w.run();
      expect(w.books()).toHaveLength(1);
    });

    it('after a refusal that a person puts right it is another request, and in no other case', async () => {
      const w = await start();
      w.app.set('invoice/1', invoice('INV-1'));
      const turn = async () => (await w.of('1')).keyTurn;
      // No answer: the same request, however often.
      w.next({ how: 'lost', saved: false });
      await w.run();
      w.pass(7 * HOUR);
      w.next({ how: 'refuse', error: accountingError('RATE_LIMITED') });
      await w.run();
      w.pass(HOUR);
      expect(await turn()).toBe(0);
      // The books say no, and remember it under the key for six minutes.
      w.matches.set('sales.2000', { account: 'acc-gone', taxCode: 'tax-20' });
      await w.run();
      expect(await w.of('1')).toMatchObject({ state: 'needs-you', code: 'not-matched', keyTurn: 1 });
      // Pressed again without putting it right: refused once more, and counted once more.
      const press = async () => {
        const send = await w.of('1');
        expect(await w.sends.approve(send.id, (await w.sends.preview(send.id))!.seen!, 'usr')).toBe('done');
        await w.run();
      };
      await press();
      expect(await turn()).toBe(2);
      w.matches.set('sales.2000', { account: 'acc-sales', taxCode: 'tax-20' });
      await press();
      expect(await w.of('1')).toMatchObject({ state: 'sent', keyTurn: 2 });
      expect(w.books()).toHaveLength(1);
    });

    it('a closed month that is opened again takes the same entry within the minute', async () => {
      const w = await start(undefined, { readsClosed: false });
      w.demo.close(w.company, '2026-03-31');
      w.app.set('invoice/1', invoice('INV-1'));
      await w.run();
      expect(await w.of('1')).toMatchObject({ state: 'closed-month', keyTurn: 1 });
      w.demo.close(w.company, null);
      const send = await w.of('1');
      expect(await w.sends.approve(send.id, (await w.sends.preview(send.id))!.seen!, 'usr')).toBe('done');
      await w.run();
      expect(await w.of('1')).toMatchObject({ state: 'sent', keyTurn: 1 });
      expect(w.books()).toHaveLength(1);
    });

    it('a number that is refused as used though no look shows it ends with a person', async () => {
      const w = await start();
      w.app.set('invoice/1', invoice('INV-1'));
      for (let i = 0; i < 3; i++) {
        w.next({ how: 'refuse', error: accountingError('NUMBER_TAKEN') });
        await w.run();
        w.pass(2 * MIN);
      }
      expect(await w.of('1')).toMatchObject({ state: 'needs-you', code: 'number-used' });
      expect(w.demo.callCount('put')).toBe(3);
    });

    // ─── What is in the books already ──────────────────────────────────────

    it('a document a person typed is taken as ours only if everything is the same', async () => {
      const w = await start();
      const typed = { kind: 'invoice' as const, day: '2026-03-14', currency: 'GBP', total: 12_000, tax: 2_000, party: ' anna  BERG' };
      w.demo.type(w.company, { ...typed, number: 'INV-1' });
      w.demo.type(w.company, { ...typed, number: 'INV-2', party: 'Somebody Else' });
      const third = w.demo.type(w.company, { ...typed, number: 'INV-3', total: 11_000 });
      for (const n of ['1', '2', '3']) w.app.set(`invoice/${n}`, invoice(`INV-${n}`));
      await w.run();
      expect(w.books()).toHaveLength(3);
      expect(await w.of('1')).toMatchObject({ state: 'sent', how: 'found' });
      expect(await w.of('2')).toMatchObject({ state: 'needs-you', code: 'number-used' });
      expect(await w.of('3')).toMatchObject({ state: 'needs-you', code: 'number-used', ref: third.id, remoteId: null });
      expect(await w.repo.sameAsThere((await w.of('3')).id, 'usr', w.now())).toBe(true);
      expect(await w.of('3')).toMatchObject({ state: 'sent', how: 'hand', remoteId: third.id });
      // A yes to figures that differ is not told as a change the next night.
      w.pass(2 * HOUR);
      await w.sends.runLook(w.channel.id);
      expect((await w.of('3')).drift).toBeNull();
    });

    it('two apps with the same invoice number: the second waits for a person, and is not lost', async () => {
      const w = await start();
      w.app.set('invoice/shop-1', invoice('INV-1'));
      w.app.set('invoice/till-1', invoice('INV-1', { parts: [{ connectionId: 'con_2', tableName: 'invoices', rowKey: '1' }] }));
      await w.run();
      expect(w.books()).toHaveLength(1);
      expect([(await w.of('shop-1')).state, (await w.of('till-1')).state].sort()).toEqual(['needs-you', 'sent']);
    });

    it('one of ours that was voided there before we noted it is not made again', async () => {
      const w = await start();
      w.app.set('invoice/1', invoice('INV-1'));
      w.next({ how: 'silent', saved: true });
      await w.run();
      w.demo.voidDocument(w.company, w.books()[0]!.id);
      w.pass(17 * MIN);
      await w.run();
      expect(await w.of('1')).toMatchObject({ state: 'needs-you', code: 'void' });
      expect(w.books()).toHaveLength(1);
    });

    // ─── The backup, the copy, the other company ───────────────────────────

    it('a backup put back finds what it had sent, by the same mark, and makes nothing new', async () => {
      const w = await start();
      for (const n of ['1', '2']) w.app.set(`invoice/${n}`, invoice(`INV-${n}`));
      w.app.set('takings/2026-03-14', { ...invoice('D-2026-03-14'), party: null, money: [{ line: 'card', amount: 12_000 }], parts: [{ connectionId: 'con_1', tableName: 'tickets', rowKey: '1' }] });
      await w.run();
      expect(w.books()).toHaveLength(3);
      // The database is that of a day before the line was even opened.
      await made.meta.db.deleteFrom('adminium_outside_channels').where('id', '=', w.channel.id).execute();
      const again = await w.open();
      expect(again.id).not.toBe(w.channel.id);
      await w.sends.runChannel(again.id);
      expect(w.books()).toHaveLength(3);
      expect(await w.repo.counts(again.id)).toEqual({ sent: 3 });
      expect(await w.repo.bySource(again.id, 'takings', '2026-03-14')).toMatchObject({ how: 'found' });
    });

    it.each([
      ['another install', { instanceId: 'install-2', origin: HERE.origin }],
      ['another address', { instanceId: HERE.instanceId, origin: 'https://test.example' }],
      ['no address', { instanceId: HERE.instanceId, origin: null }],
    ])('a copy with %s sends nothing and asks nothing, until a person says so', async (_name, here) => {
      const w = await start();
      w.app.set('invoice/1', invoice('INV-1'));
      w.state.here = here;
      await w.run();
      await w.sends.runLook(w.channel.id);
      expect(w.demo.callCount('companies')).toBe(0);
      expect((await w.line()).hold).toBe('copied');
      expect(w.toldWhat()).toEqual(['hold:copied']);
      await w.repo.release(w.channel.id, 'copied', here, w.now());
      await w.run();
      expect(w.books()).toHaveLength(1);
    });

    // ─── The server that was off ───────────────────────────────────────────

    /** A shop's Friday: one sent, one whose answer was lost, and the last tick. */
    const friday = async (traits?: Partial<AccountingTraits>) => {
      const w = await start(undefined, traits);
      w.app.set('invoice/1', invoice('INV-1'));
      await w.run();
      w.next({ how: 'lost', saved: true });
      w.app.set('invoice/2', invoice('INV-2'));
      await w.run();
      expect(await w.of('2')).toMatchObject({ state: 'unsure' });
      expect(w.books()).toHaveLength(2);
      return { ...w, marked: () => w.demo.callCount('marked') };
    };
    /** The same server as it is now, on another disk. */
    const copied = async (w: Awaited<ReturnType<typeof friday>>) => {
      await copyInto(other.meta, made.meta, w.channel.id);
      const repo = outsideSendsRepo(other.meta);
      const sends = w.server({ meta: other.meta });
      return { repo, run: () => sends.runChannel(w.channel.id), look: () => sends.runLook(w.channel.id), line: async () => (await repo.channel(w.channel.id))! };
    };

    it('after a weekend off it looks what was made meanwhile, and goes on by itself', async () => {
      const w = await friday();
      const last = (await w.line()).tickedAt!;
      // Somebody types one in on Sunday, and changes one of ours.
      w.pass(63 * HOUR);
      w.demo.type(w.company, { kind: 'invoice', number: 'BY-HAND', day: '2026-04-02', currency: 'GBP', total: 100, tax: 0, party: null });
      w.app.set('invoice/3', invoice('INV-3'));
      await w.run();
      expect(w.books().map((one) => one.number)).toEqual(['INV-1', 'INV-2', 'BY-HAND', 'INV-3']);
      expect(await w.of('2')).toMatchObject({ state: 'sent', how: 'found' });
      expect(w.lookedBack).toEqual([{ since: last - HOUR, found: null }]);
      expect(w.told).toEqual([]);
      expect(await w.line()).toMatchObject({ hold: null, awaySince: null, tickedAt: w.now() });
      // Asked once, not at every run, and not for a night.
      w.pass(23 * HOUR);
      await w.run();
      expect(w.marked()).toBe(1);
    });

    it.each([['beside the real one', true], ['instead of the real one', false]])('an old copy started %s stops, and names what it does not know', async (_name, beside) => {
      const w = await friday();
      const copy = await copied(w);
      // The real one goes on for two days.
      for (let i = 0; i < 4; i++) {
        w.pass(12 * HOUR);
        if (i === 2) w.app.set('invoice/3', invoice('INV-3'));
        await w.run();
      }
      expect(w.books()).toHaveLength(3);
      w.app.set('invoice/4', invoice('INV-4'));
      await copy.look();
      expect(w.demo.callCount('read')).toBe(0);
      await copy.run();
      expect(await copy.line()).toMatchObject({ hold: 'away', holdAbout: 'INV-3' });
      expect(w.told.filter((one) => one.what === 'hold')).toEqual([expect.objectContaining({ hold: 'away', about: 'INV-3' })]);
      expect(w.lookedBack).toMatchObject([{ found: 'INV-3' }]);
      w.pass(10 * MIN);
      await copy.run();
      expect(w.books()).toHaveLength(3);
      expect(w.marked()).toBe(1);
      if (beside) {
        await w.run();
        expect(w.books().map((one) => one.number)).toEqual(['INV-1', 'INV-2', 'INV-3', 'INV-4']);
        expect(await w.line()).toMatchObject({ hold: null });
      }
      // A person says that this one goes on: what the other sent is found, not sent again.
      expect(await copy.repo.release(w.channel.id, 'away', HERE, w.now())).toBe(true);
      expect(await copy.line()).toMatchObject({ hold: null, holdAbout: null });
      await copy.run();
      expect(w.books().map((one) => one.number)).toEqual(['INV-1', 'INV-2', 'INV-3', 'INV-4']);
      expect(await copy.repo.bySource(w.channel.id, 'invoice', '3')).toMatchObject({ state: 'sent', how: 'found' });
    });

    it('a copy that knows the sale, but not that it went, stops as well', async () => {
      const w = await friday();
      w.gears.set('invoice', 'first');
      w.app.set('invoice/3', invoice('INV-3'));
      await w.run();
      const copy = await copied(w);
      const send = await w.of('3');
      expect(await w.sends.approve(send.id, (await w.sends.preview(send.id))!.seen!, 'usr')).toBe('done');
      await w.run();
      w.demo.voidDocument(w.company, w.books().find((one) => one.number === 'INV-3')!.id);
      w.pass(2 * DAY);
      await copy.run();
      expect(await copy.line()).toMatchObject({ hold: 'away', holdAbout: 'INV-3' });
    });

    it('a service that is silent after a weekend is asked again, and a person after a day', async () => {
      const w = await friday();
      w.app.set('invoice/3', invoice('INV-3'));
      w.pass(3 * DAY);
      const from = w.now();
      let silent = true;
      const over = async (hours: number) => {
        for (let i = 0; i < hours * 6; i++) {
          // First the whole service, then only the list.
          const line = await w.line();
          if (silent && line.hold === null && line.notBefore <= w.now()) w.demo.next(i % 2 === 0 ? 'companies' : 'marked', { how: 'refuse', error: accountingError(i % 3 === 0 ? 'RATE_LIMITED' : 'UNAVAILABLE') });
          await w.run();
          w.pass(10 * MIN);
        }
      };
      await over(8);
      expect(await w.line()).toMatchObject({ hold: null, awaySince: from });
      // The one of Friday has no answer yet, and the service none at all.
      expect(w.toldWhat().sort()).toEqual(['no-answer', 'slow']);
      expect(w.marked()).toBeGreaterThan(10);
      await over(17);
      expect(await w.line()).toMatchObject({ hold: 'away', holdAbout: null });
      expect(w.toldWhat().sort()).toEqual(['hold:away', 'no-answer', 'slow']);
      expect(w.books()).toHaveLength(2);
      expect(w.lookedBack).toEqual([]);
      // It answers again: too late, a person was asked.
      silent = false;
      await over(1);
      expect(w.books()).toHaveLength(2);
      await w.repo.release(w.channel.id, 'away', HERE, w.now());
      await w.run();
      expect(w.books()).toHaveLength(3);
    });

    it('one that answers within the day goes on by itself, also over a restart', async () => {
      const w = await friday();
      w.app.set('invoice/3', invoice('INV-3'));
      w.pass(3 * DAY);
      w.demo.next('marked', { how: 'silent', saved: false });
      await w.run();
      expect((await w.line()).awaySince).toBe(w.now());
      w.pass(20 * HOUR);
      await w.server().runChannel(w.channel.id);
      expect(w.books()).toHaveLength(3);
      expect(w.toldWhat()).toEqual(['no-answer']);
      expect(await w.line()).toMatchObject({ hold: null, awaySince: null, trouble: null });
    });

    it('a service that cannot be searched has a person asked after a day', async () => {
      const w = await friday({ findsMarked: false });
      w.app.set('invoice/3', invoice('INV-3'));
      w.pass(2 * DAY);
      await w.run();
      expect(await w.line()).toMatchObject({ hold: null, trouble: 'gap' });
      for (let hour = 0; hour < 25; hour++) {
        w.pass(HOUR);
        await w.run();
        if (hour === 6) expect(w.told).toContainEqual(expect.objectContaining({ what: 'slow', code: 'gap' }));
      }
      expect(await w.line()).toMatchObject({ hold: 'away', holdAbout: null });
      expect(w.marked()).toBe(0);
      expect(w.books()).toHaveLength(2);
    });

    it('how long it was tried is counted for each visitor of a public demo by itself', async () => {
      const [ada, ben] = ['ada', 'ben'].map((id) => ({ id, database: `demo_${id}` })) as [Visitor, Visitor];
      const w = await friday({ findsMarked: false });
      w.pass(2 * DAY);
      for (let hour = 0; hour < 24; hour++) {
        await runAs(ada, () => w.run());
        w.pass(HOUR);
      }
      await runAs(ben, () => w.run());
      expect(await w.line()).toMatchObject({ hold: null });
      await runAs(ada, () => w.run());
      expect(await w.line()).toMatchObject({ hold: 'away' });
    });

    it('who has to sign in again after a weekend is told that, and it goes on after it', async () => {
      const w = await friday();
      w.app.set('invoice/3', invoice('INV-3'));
      w.account.state = 'reconnect';
      for (let i = 0; i < 4; i++) {
        w.pass(30 * HOUR);
        await w.run();
      }
      expect(await w.line()).toMatchObject({ hold: 'sign-in', awaySince: null });
      expect(w.toldWhat()).toEqual(['hold:sign-in', 'no-answer']);
      w.account.state = 'connected';
      await w.run();
      expect(w.books()).toHaveLength(3);
      expect((await w.line()).hold).toBeNull();
    });

    it('one that was off again after its first try is not asked for having tried twice', async () => {
      const w = await friday();
      w.app.set('invoice/3', invoice('INV-3'));
      for (let i = 0; i < 2; i++) {
        w.pass(2 * DAY);
        w.demo.next('marked', { how: 'refuse', error: accountingError('UNAVAILABLE') });
        await w.run();
        expect((await w.line()).hold).toBeNull();
      }
      w.pass(10 * MIN);
      await w.run();
      expect(w.books()).toHaveLength(3);
    });

    it('the end of a pause, or of a closed line, does not say that this is the real server', async () => {
      const w = await friday();
      const copy = await copied(w);
      w.pass(2 * DAY);
      w.app.set('invoice/3', invoice('INV-3'));
      await w.run();
      w.app.set('invoice/4', invoice('INV-4'));
      // Somebody pauses the copy while it looks: what it found is found again after it.
      await copy.repo.hold(w.channel.id, 'paused', w.now());
      expect(await copy.repo.release(w.channel.id, 'paused', HERE, w.now())).toBe(true);
      await copy.repo.closeChannel(w.channel.id, w.now());
      const was = await copy.line();
      await copy.repo.openChannel({ kind: was.kind, remoteKey: was.remoteKey, remoteName: was.remoteName, manifestId: null, accountId: was.accountId, mark: was.mark, ...HERE, startDay: was.startDay, createdBy: null }, w.now());
      await copy.run();
      expect(await copy.line()).toMatchObject({ hold: 'away', holdAbout: 'INV-3' });
      expect(w.books()).toHaveLength(3);
      // And a pause that ends on a server with another address leaves that question open.
      await w.repo.hold(w.channel.id, 'paused', w.now());
      w.state.here = { instanceId: HERE.instanceId, origin: 'https://test.example' };
      await w.repo.release(w.channel.id, 'paused', w.state.here, w.now());
      await w.run();
      expect(await w.line()).toMatchObject({ hold: 'copied' });
      expect(w.books()).toHaveLength(3);
    });

    it('an honest server that was paused for days looks once, and goes on', async () => {
      const w = await friday();
      await w.repo.hold(w.channel.id, 'paused', w.now());
      w.app.set('invoice/3', invoice('INV-3'));
      w.pass(5 * DAY);
      await w.run();
      await w.repo.release(w.channel.id, 'paused', HERE, w.now());
      await w.run();
      expect(w.books()).toHaveLength(3);
      expect(w.marked()).toBe(1);
      expect((await w.line()).hold).toBeNull();
    });

    it('a server that ran on through its pause has nothing to look for', async () => {
      const w = await friday({ findsMarked: false });
      await w.repo.hold(w.channel.id, 'paused', w.now());
      w.app.set('invoice/3', invoice('INV-3'));
      for (let hour = 0; hour < 72; hour += 6) {
        w.pass(6 * HOUR);
        await w.run();
      }
      expect(w.books()).toHaveLength(2);
      await w.repo.release(w.channel.id, 'paused', HERE, w.now());
      await w.run();
      expect(w.books()).toHaveLength(3);
      expect(await w.line()).toMatchObject({ hold: null, trouble: null });
    });

    it('a clock that is behind the last tick is no proof that it was just now', async () => {
      const w = await friday();
      const copy = await copied(w);
      w.pass(2 * DAY);
      w.app.set('invoice/3', invoice('INV-3'));
      await w.run();
      w.app.set('invoice/4', invoice('INV-4'));
      w.pass(-32 * DAY);
      await copy.run();
      expect(await copy.line()).toMatchObject({ hold: 'away', holdAbout: 'INV-3' });
      expect(w.books()).toHaveLength(3);
    });

    it('a hold whose cause is gone does not stay while the place cannot say', async () => {
      const w = await friday({ findsMarked: false });
      w.state.switchedOff = true;
      w.pass(2 * DAY);
      await w.run();
      expect((await w.line()).hold).toBe('switched-off');
      w.state.switchedOff = false;
      await w.run();
      expect(await w.line()).toMatchObject({ hold: null, trouble: 'gap' });
    });

    it('does not go on before it is written down that it looked', async () => {
      const w = await friday();
      w.app.set('invoice/3', invoice('INV-3'));
      w.pass(3 * DAY);
      w.state.logFails = true;
      await w.run().catch(() => undefined);
      expect(w.books()).toHaveLength(2);
      w.state.logFails = false;
      await w.run();
      expect(w.books()).toHaveLength(3);
    });

    it('a power cut before every single step of an old copy sends nothing', async () => {
      const w = await friday();
      const copy = await copied(w);
      w.pass(12 * HOUR);
      w.app.set('invoice/3', invoice('INV-3'));
      await w.run();
      w.pass(2 * DAY);
      w.app.set('invoice/4', invoice('INV-4'));
      const all = w.books().length;
      for (let at = 1; ; at++) {
        const power = dying(other.meta, at);
        await w.server({ meta: power.meta }).runChannel(w.channel.id).catch(() => undefined);
        expect(w.books(), `cut before step ${String(at)}`).toHaveLength(all);
        if (power.steps() < at) break;
        w.pass(10 * MIN);
      }
      await copy.run();
      expect(await copy.line()).toMatchObject({ hold: 'away', holdAbout: 'INV-3' });
      expect(w.books()).toHaveLength(all);
    });

    it('another company is never taken instead', async () => {
      const w = await start();
      w.app.set('invoice/1', invoice('INV-1'));
      w.demo.removeReach(SUBJECT, w.company);
      await w.run();
      expect((await w.line()).hold).toBe('company');
      expect(w.demo.callCount('put')).toBe(0);
      expect(w.demo.documents()).toEqual([]);
      // What waits is written down all the same.
      expect(await w.of('1')).toMatchObject({ state: 'approved' });
    });

    it('signed out, switched off, closed: nothing goes', async () => {
      const w = await start();
      w.app.set('invoice/1', invoice('INV-1'));
      w.account.state = 'reconnect';
      await w.run();
      expect((await w.line()).hold).toBe('sign-in');
      w.account.state = 'connected';
      w.state.switchedOff = true;
      await w.run();
      expect((await w.line()).hold).toBe('switched-off');
      w.state.switchedOff = false;
      await w.repo.closeChannel(w.channel.id, w.now());
      await w.run();
      await w.sends.tick();
      expect(w.queued.filter((job) => (job.payload as { channelId: string }).channelId === w.channel.id)).toEqual([]);
      expect(w.demo.callCount('companies')).toBe(0);
      await w.open();
      await w.run();
      expect(w.books()).toHaveLength(1);
    });

    // ─── The owner's switches ──────────────────────────────────────────────

    it('nothing is written down for a switch that is off', async () => {
      const w = await start();
      w.gears.set('invoice', 'off');
      w.app.set('invoice/1', invoice('INV-1'));
      await w.run();
      expect(await w.repo.bySource(w.channel.id, 'invoice', '1')).toBeNull();
    });

    it('in first gear each waits for its yes, and the yes is for what was seen', async () => {
      const w = await start();
      w.gears.set('invoice', 'first');
      w.app.set('invoice/1', invoice('INV-1'));
      await w.run();
      const send = await w.of('1');
      expect(send.state).toBe('prepared');
      const { seen } = (await w.sends.preview(send.id))!;
      // Someone changes the invoice between the look and the press.
      w.app.set('invoice/1', invoice('INV-1', { net: 15_000 }));
      expect(await w.sends.approve(send.id, seen!, 'usr')).toBe('changed');
      const again = (await w.sends.preview(send.id))!.seen!;
      expect(await w.sends.approve(send.id, again, 'usr')).toBe('done');
      // And once more between the press and the create: back for another yes.
      w.app.set('invoice/1', invoice('INV-1', { net: 20_000 }));
      await w.run();
      expect(w.books()).toEqual([]);
      expect(await w.of('1')).toMatchObject({ state: 'needs-you', code: 'changed-since' });
      // Who said yes thinks it went: they hear that it did not.
      expect(w.toldWhat()).toEqual(['needs-you']);
      expect(await w.sends.approve(send.id, (await w.sends.preview(send.id))!.seen!, 'usr')).toBe('done');
      await w.run();
      expect(w.books()).toMatchObject([{ total: 24_000 }]);
    });

    it('a yes is not lost because a switch could not be read', async () => {
      const w = await start();
      w.gears.set('invoice', 'first');
      w.app.set('invoice/1', invoice('INV-1'));
      await w.run();
      const { id } = await w.of('1');
      await w.sends.approve(id, (await w.sends.preview(id))!.seen!, 'usr');
      // Only the last question fails, the one right before the create.
      let looked = false;
      const find = w.demo.callCount('find');
      await w
        .server({
          slowRules: () => {
            if (w.demo.callCount('find') === find) return;
            looked = true;
            throw new Error('the database is away');
          },
        })
        .runChannel(w.channel.id);
      expect(looked).toBe(true);
      expect(w.books()).toEqual([]);
      expect(await w.of('1')).toMatchObject({ state: 'approved', approvedBy: 'usr', code: 'app' });
      w.pass(17 * MIN);
      await w.run();
      expect(w.books()).toHaveLength(1);
    });

    it('a switch turned off after the yes stops it, and turned back on it needs a new one', async () => {
      const w = await start();
      w.gears.set('invoice', 'first');
      w.app.set('invoice/1', invoice('INV-1'));
      await w.run();
      const { id } = await w.of('1');
      await w.sends.approve(id, (await w.sends.preview(id))!.seen!, 'usr');
      w.gears.set('invoice', 'off');
      await w.run();
      expect(w.demo.callCount('put')).toBe(0);
      expect((await w.of('1')).state).toBe('prepared');
      expect(await w.sends.approve(id, 'x', 'usr')).toBe('off');
      w.gears.set('invoice', 'first');
      w.pass(2 * HOUR);
      await w.run();
      expect(w.books()).toEqual([]);
    });

    it('from "by itself" back to "first": what went by itself so far waits', async () => {
      const w = await start();
      w.app.set('invoice/1', invoice('INV-1'));
      w.demo.next('find', { how: 'lost', saved: false });
      await w.run();
      w.gears.set('invoice', 'first');
      w.pass(17 * MIN);
      await w.run();
      expect(w.books()).toEqual([]);
      expect((await w.of('1')).state).toBe('prepared');
    });

    it('a changed row that goes by itself goes as it is now', async () => {
      const w = await start();
      w.app.set('invoice/1', invoice('INV-1'));
      w.demo.next('find', { how: 'lost', saved: false });
      await w.run();
      w.app.set('invoice/1', invoice('INV-1', { net: 15_000 }));
      w.pass(17 * MIN);
      await w.run();
      expect(w.books()).toMatchObject([{ total: 18_000 }]);
      expect(await w.repo.partsOf((await w.of('1')).id)).toMatchObject([{ figures: { sales: [15_000, 3_000] } }]);
    });

    it('nothing before the start day, not even by a chosen day', async () => {
      const w = await start('2026-03-10');
      w.app.set('invoice/old', invoice('INV-0', { day: '2026-03-09' }));
      await w.run();
      expect(await w.repo.bySource(w.channel.id, 'invoice', 'old')).toBeNull();
      w.gears.set('invoice', 'first');
      w.app.set('invoice/1', invoice('INV-1'));
      await w.run();
      const { id } = await w.of('1');
      expect(await w.sends.approve(id, (await w.sends.preview(id, '2026-03-01'))!.seen!, 'usr', '2026-03-01')).toBe('before-start');
    });

    // ─── The app's side ────────────────────────────────────────────────────

    it('a closed month waits, and goes on the day a person chose', async () => {
      const w = await start();
      w.demo.close(w.company, '2026-03-31');
      w.app.set('invoice/1', invoice('INV-1'));
      await w.run();
      const send = await w.of('1');
      expect(send).toMatchObject({ state: 'closed-month' });
      expect(w.demo.callCount('put')).toBe(0);
      expect(w.toldWhat()).toEqual(['needs-you']);
      expect(await w.sends.approve(send.id, (await w.sends.preview(send.id, '2026-04-01'))!.seen!, 'usr', '2026-04-01')).toBe('done');
      await w.run();
      expect(w.books()).toMatchObject([{ day: '2026-04-01', number: 'INV-1' }]);
    });

    it('a line without a match stops only its own, and goes by itself once it is matched', async () => {
      const w = await start();
      w.app.set('invoice/1', invoice('INV-1', { lines: [{ line: 'sales.500', text: 'Books', net: 10_000, tax: 2_000 }] }));
      w.app.set('invoice/2', invoice('INV-2'));
      await w.run();
      expect(await w.of('1')).toMatchObject({ state: 'needs-you', code: 'no-match', part: 'account', ref: 'sales.500' });
      expect(w.books().map((one) => one.number)).toEqual(['INV-2']);
      w.matches.set('sales.500', { account: 'acc-sales', taxCode: 'tax-5' });
      w.pass(2 * HOUR);
      await w.run();
      expect(w.books()).toHaveLength(2);
      expect(w.toldWhat()).toEqual(['needs-you']);
    });

    it('figures that do not add up never leave, and neither does a day a check stopped', async () => {
      const w = await start();
      w.app.set('invoice/1', invoice('INV-1', { total: 11_999 }));
      w.app.set('invoice/2', { ok: false, why: 'failed', check: 'nothing-left-out', document: invoice('INV-2') });
      w.app.set('invoice/3', invoice(''));
      w.app.set('invoice/4', invoice('N'.repeat(65)));
      w.app.set('invoice/5', invoice('N'.repeat(50)));
      await w.run();
      expect(w.books()).toEqual([]);
      expect(await w.of('1')).toMatchObject({ code: 'does-not-add-up', part: 'figures', ref: 'total-does-not-add-up' });
      expect(await w.of('2')).toMatchObject({ code: 'does-not-add-up', part: 'check', ref: 'nothing-left-out' });
      expect(await w.of('3')).toMatchObject({ code: 'no-number' });
      expect(await w.of('4')).toMatchObject({ code: 'too-long' });
      // Longer than this service takes: known only where it is asked, and nothing was made.
      expect(await w.of('5')).toMatchObject({ state: 'needs-you', code: 'too-long', putAt: null });
    });

    it('a sale is in one document: the day that holds an invoiced one waits', async () => {
      const w = await start();
      w.app.set('invoice/1', invoice('INV-1'));
      w.app.set('takings/d', { ...invoice('D-1'), party: null, money: [{ line: 'cash', amount: 12_000 }], parts: [{ connectionId: 'con_1', tableName: 'invoices', rowKey: 'INV-1', aspect: 'sale' }] });
      await w.run();
      expect(w.books()).toHaveLength(1);
      expect(await w.of('d', 'takings')).toMatchObject({ state: 'needs-you', code: 'row-taken' });
    });

    it('a payment waits for its invoice and hangs on it', async () => {
      const w = await start();
      w.gears.set('invoice', 'first');
      w.app.set('invoice/1', invoice('INV-1'));
      w.app.set('payment/1', { ...invoice('PAY-1'), day: '2026-03-10', lines: [], net: 12_000, tax: 0, money: [{ line: 'card', amount: 12_000 }], needs: { kind: 'invoice', source: '1' }, parts: [] });
      await w.run();
      expect(w.books()).toEqual([]);
      const { id } = await w.of('1');
      await w.sends.approve(id, (await w.sends.preview(id))!.seen!, 'usr');
      await w.run();
      expect(w.books().map((one) => one.kind)).toEqual(['invoice', 'payment']);
      // One whose invoice is not there says so.
      w.app.set('payment/2', { ...invoice('PAY-2'), lines: [], net: 1, tax: 0, total: 1, money: [{ line: 'card', amount: 1 }], needs: { kind: 'invoice', source: 'none' }, parts: [] });
      await w.run();
      expect(await w.of('2', 'payment')).toMatchObject({ state: 'needs-you', code: 'base-missing' });
    });

    it('a row that went before it was sent leaves its send out; one that is unsure is looked for first', async () => {
      const w = await start();
      w.app.set('invoice/1', invoice('INV-1'));
      w.demo.next('find', { how: 'lost', saved: false });
      await w.run();
      w.app.delete('invoice/1');
      w.pass(17 * MIN);
      await w.run();
      expect(await w.of('1')).toMatchObject({ state: 'left-out', code: 'gone' });
      w.app.set('invoice/2', invoice('INV-2'));
      w.next({ how: 'silent', saved: true });
      await w.run();
      w.app.delete('invoice/2');
      w.pass(17 * MIN);
      await w.run();
      expect(await w.of('2')).toMatchObject({ state: 'sent', how: 'found' });
    });

    it('a yes for a row that is gone does not end without a word', async () => {
      const w = await start();
      w.gears.set('invoice', 'first');
      w.app.set('invoice/1', invoice('INV-1'));
      await w.run();
      const send = await w.of('1');
      expect(await w.sends.approve(send.id, (await w.sends.preview(send.id))!.seen!, 'usr')).toBe('done');
      w.app.delete('invoice/1');
      await w.run();
      expect(await w.of('1')).toMatchObject({ state: 'needs-you', code: 'changed-since' });
      expect(w.toldWhat()).toEqual(['needs-you']);
      expect(w.books()).toEqual([]);
    });

    it.each(['collect', 'document'] as const)('an app that hangs in its %s keeps back no other send, and is trouble', async (where) => {
      const w = await start();
      w.app.set('invoice/1', invoice('INV-1'));
      w.demo.next('find', { how: 'lost', saved: false });
      await w.run();
      w.app.set('invoice/2', invoice('INV-2'));
      w.pass(17 * MIN);
      w.state.hangs = where;
      await w.server({ times: { appMs: 150 } }).runChannel(w.channel.id);
      expect(w.books().map((one) => one.number)).toEqual(where === 'collect' ? ['INV-1'] : []);
      expect((await w.line()).trouble).toBe('app');
      w.state.hangs = null;
      for (let i = 0; i < 3; i++) {
        w.pass(3 * HOUR);
        await w.run();
      }
      expect(w.books()).toHaveLength(2);
    });

    it('a switch that cannot be read right before a create is trouble, and not a run without an end', async () => {
      const w = await start();
      w.app.set('invoice/1', invoice('INV-1'));
      w.state.hangs = 'questions';
      await w.server({ times: { appMs: 100 } }).runChannel(w.channel.id);
      expect(w.books()).toEqual([]);
      expect(await w.line()).toMatchObject({ trouble: 'app' });
      w.state.hangs = null;
      w.pass(17 * MIN);
      await w.run();
      expect(w.books()).toHaveLength(1);
    });

    it('a busy answer to the nightly look is not a silent day for what waits', async () => {
      const w = await start();
      w.app.set('invoice/1', invoice('INV-1'));
      await w.run();
      w.pass(2 * HOUR);
      w.demo.next('find', { how: 'refuse', error: accountingError('RATE_LIMITED', { retryAfterMs: 20 * HOUR }) });
      await w.sends.runLook(w.channel.id);
      expect((await w.line()).notBefore).toBe(w.now() + 20 * HOUR);
      w.app.set('invoice/2', invoice('INV-2'));
      for (let hour = 0; hour < 7; hour++) {
        await w.run();
        w.pass(HOUR);
      }
      await w.run();
      expect(await w.line()).toMatchObject({ trouble: 'busy' });
      expect(w.told).toEqual([expect.objectContaining({ what: 'slow', code: 'busy' })]);
    });

    it('waits the whole time a service asks for, also where another server is ahead', async () => {
      const w = await start(undefined, { settleMs: 20 * MIN });
      w.app.set('invoice/1', invoice('INV-1'));
      w.next({ how: 'lost', saved: false });
      await w.run();
      const ahead = w.server({ now: () => w.now() + 4 * MIN });
      w.pass(19 * MIN);
      await ahead.runChannel(w.channel.id);
      expect(w.demo.callCount('put')).toBe(1);
      w.pass(7 * MIN);
      await ahead.runChannel(w.channel.id);
      expect(w.books()).toHaveLength(1);
    });

    it('what was open at the start is written down and never goes', async () => {
      const w = await start();
      w.app.set('opening/GBP', { ...invoice('OPEN'), never: 'opening' });
      await w.run();
      expect(await w.of('GBP', 'opening')).toMatchObject({ state: 'left-out', code: 'opening', total: 12_000 });
      expect(w.books()).toEqual([]);
    });

    // ─── From before the start ─────────────────────────────────────────────

    it('an invoice from before the start is only looked for, and its payment hangs on it', async () => {
      const w = await start('2026-03-10');
      w.demo.type(w.company, { kind: 'invoice', number: 'OLD-1', day: '2026-02-01', currency: 'GBP', total: 12_000, tax: 2_000, party: 'Anna Berg' });
      const old = (number: string) => invoice(number, { day: '2026-02-01', lookOnly: true, lines: [{ line: 'never.matched', text: 'Work', net: 10_000, tax: 2_000 }] });
      const paid = (number: string, source: string): AppDocument => ({ ...invoice(number), lines: [], net: 12_000, tax: 0, money: [{ line: 'card', amount: 12_000 }], needs: { kind: 'invoice', source }, parts: [] });
      w.app.set('invoice/1', old('OLD-1'));
      w.app.set('invoice/2', old('OLD-2'));
      w.app.set('payment/1', paid('PAY-1', '1'));
      w.app.set('payment/2', paid('PAY-2', '2'));
      await w.run();
      expect(await w.of('1')).toMatchObject({ state: 'sent', how: 'found' });
      // Not there, and never made: a person is asked.
      expect(await w.of('2')).toMatchObject({ state: 'needs-you', code: 'not-there', puts: 0 });
      expect(w.books().map((one) => one.number).sort()).toEqual(['OLD-1', 'PAY-1']);
      expect(w.toldWhat()).toEqual(['needs-you']);
      // Looked for again on a yes, and still never made.
      const { id } = await w.of('2');
      expect(await w.sends.approve(id, (await w.sends.preview(id))!.seen!, 'usr')).toBe('done');
      await w.run();
      expect(w.books()).toHaveLength(2);
      // Left out, its payment goes with it and nobody is asked about it.
      expect(await w.sends.leaveOut(id, 'Booked by hand', 'usr')).toBe(true);
      await w.run();
      expect(await w.of('2', 'payment')).toMatchObject({ state: 'left-out', code: 'before-start' });
      w.app.set('payment/3', paid('PAY-3', '2'));
      w.told.length = 0;
      await w.run();
      expect(await w.of('3', 'payment')).toMatchObject({ state: 'left-out', code: 'before-start' });
      expect(w.told).toEqual([]);
      // Put back, both wait again; by now the invoice is there.
      w.demo.type(w.company, { kind: 'invoice', number: 'OLD-2', day: '2026-02-01', currency: 'GBP', total: 12_000, tax: 2_000, party: 'Anna Berg' });
      expect(await w.repo.putBack(id, 'usr', w.now())).toBe(true);
      w.pass(2 * HOUR);
      await w.run();
      expect(w.books().map((one) => one.number).sort()).toEqual(['OLD-1', 'OLD-2', 'PAY-1', 'PAY-2', 'PAY-3']);
    });

    it('invoices the owner books alone are written down, and collected anew under another answer', async () => {
      const w = await start('2026-03-10');
      w.app.set('invoice/1', invoice('OLD-1', { day: '2026-02-01', never: 'before-start' }));
      w.app.set('payment/1', { ...invoice('PAY-1'), lines: [], net: 12_000, tax: 0, money: [{ line: 'card', amount: 12_000 }], needs: { kind: 'invoice', source: '1' }, parts: [] });
      await w.run();
      expect([(await w.of('1')).state, (await w.of('1', 'payment')).state]).toEqual(['left-out', 'left-out']);
      expect(w.told).toEqual([]);
      expect(await w.repo.putBack((await w.of('1')).id, 'usr', w.now())).toBe(false);
      expect(await w.repo.forgetWritten(w.channel.id, 'before-start')).toBe(2);
      w.demo.type(w.company, { kind: 'invoice', number: 'OLD-1', day: '2026-02-01', currency: 'GBP', total: 12_000, tax: 2_000, party: 'Anna Berg' });
      w.app.set('invoice/1', invoice('OLD-1', { day: '2026-02-01', lookOnly: true }));
      await w.run();
      expect(w.books().map((one) => one.number)).toEqual(['OLD-1', 'PAY-1']);
    });

    // ─── A day without one of its rows ─────────────────────────────────────

    it('a day goes without a row that a person took out, and the row can go alone later', async () => {
      const w = await start();
      const whole = day('D-14', { a: 1_000, b: 2_000, c: 3_000 });
      w.app.set('takings/14', { ok: false, why: 'failed', check: 'order-adds-up', rows: [{ connectionId: 'con_1', tableName: 'tickets', rowKey: 'b', label: 'No. 7' }], document: whole });
      w.app.set('takings/14~b', { ...day('D-14-b', { b: 2_000 }) });
      w.gears.set('takings', 'first');
      await w.run();
      const send = await w.of('14', 'takings');
      expect(send).toMatchObject({ state: 'needs-you', ref: 'order-adds-up' });
      expect((await w.sends.preview(send.id))!.drafted).toMatchObject({ rows: [{ rowKey: 'b', label: 'No. 7' }] });
      const row = (rowKey: string) => ({ connectionId: 'con_1', tableName: 'tickets', rowKey });
      expect(await w.sends.without(send.id, [row('z')], 'x', 'usr')).toBe('cannot');
      expect(await w.sends.without(send.id, [], 'x', 'usr')).toBe('cannot');
      w.app.set('takings/14', whole);
      expect(await w.sends.without(send.id, [row('b')], 'Rung up wrong', 'usr')).toBe('done');
      expect(await w.of('14~b', 'takings')).toMatchObject({ state: 'left-out', code: 'apart', reason: 'Rung up wrong', settledBy: 'usr', total: 2_400 });
      expect((await w.repo.partsOf(send.id)).map((part) => part.rowKey).sort()).toEqual(['a', 'c']);
      // The rest still waits for its yes: taking one out is not it.
      await w.run();
      expect(w.books()).toEqual([]);
      expect(await w.sends.approve(send.id, (await w.sends.preview(send.id))!.seen!, 'usr')).toBe('done');
      await w.run();
      expect(w.books()).toMatchObject([{ number: 'D-14', total: 4_800 }]);
      expect(await w.sends.without(send.id, [row('a')], 'x', 'usr')).toBe('moved-on');
      const alone = await w.of('14~b', 'takings');
      expect(await w.repo.putBack(alone.id, 'usr', w.now())).toBe(true);
      expect(await w.sends.approve(alone.id, (await w.sends.preview(alone.id))!.seen!, 'usr')).toBe('done');
      await w.run();
      expect(w.books().map((one) => [one.number, one.total]).sort()).toEqual([['D-14', 4_800], ['D-14-b', 2_400]]);
    });

    // ─── What only the owner knows ─────────────────────────────────────────

    it('a switch that needs an answer sends nothing without it, nor after what was asked has changed', async () => {
      const w = await start();
      const ask = (about: string): BooksQuestion => ({ question: 'one-rate:pos', options: ['yes', 'no'], about, start: null, needed: { answer: 'yes', rules: ['takings'] }, words: { key: 'oneRate', app: 'Till' } });
      w.questions.push(ask('1900'));
      w.app.set('takings/14', day('D-14', { a: 1_000 }));
      await w.run();
      expect(await w.repo.bySource(w.channel.id, 'takings', '14')).toBeNull();
      expect(w.asked).toEqual(['one-rate:pos']);
      w.answers.set('one-rate:pos', { answer: 'no', about: '1900' });
      await w.run();
      expect(w.books()).toEqual([]);
      w.answers.set('one-rate:pos', { answer: 'yes', about: '1900' });
      await w.run();
      expect(w.books()).toHaveLength(1);
      // A second rate at the till: what waits stays, by hand too.
      w.gears.set('takings', 'first');
      w.app.set('takings/15', day('D-15', { b: 1_000 }));
      await w.run();
      const { id } = await w.of('15', 'takings');
      expect(await w.sends.approve(id, (await w.sends.preview(id))!.seen!, 'usr')).toBe('done');
      w.questions[0] = ask('700,1900');
      await w.run();
      expect(w.books()).toHaveLength(1);
      expect(await w.sends.approve(id, 'x', 'usr')).toBe('off');
    });

    it('a switch has a first day of its own', async () => {
      const w = await start();
      w.state.sinceDay = '2026-03-14';
      w.app.set('invoice/1', invoice('INV-1', { day: '2026-03-13' }));
      w.app.set('invoice/2', invoice('INV-2'));
      await w.run();
      expect(w.books().map((one) => one.number)).toEqual(['INV-2']);
      expect(await w.repo.bySource(w.channel.id, 'invoice', '1')).toBeNull();
    });

    it('an app that cannot be read is told after six hours, and skips nothing', async () => {
      const w = await start();
      w.app.set('invoice/1', { ok: false, why: 'later' });
      for (let i = 0; i < 40; i++) {
        await w.run();
        w.pass(10 * MIN);
      }
      expect(w.told).toEqual([expect.objectContaining({ what: 'slow', code: 'app' })]);
      w.app.set('invoice/1', invoice('INV-1'));
      await w.run();
      expect(w.books()).toHaveLength(1);
      expect((await w.line()).trouble).toBeNull();
    });

    it('one with figures no store can take waits for a person, and keeps nothing back', async () => {
      const w = await start();
      w.app.set('invoice/1', invoice('INV-1', { currency: 'EURO' }));
      w.app.set('invoice/2', invoice('INV-2', { day: '2026-03-14T09:00' }));
      w.app.set('invoice/3', invoice('INV-3', { total: 1.5 }));
      w.app.set('invoice/4', invoice('INV-4', { net: Number.NaN, tax: 1 }));
      w.app.set('invoice/5', invoice('INV-5'));
      await w.run();
      for (const n of ['1', '2', '3', '4']) expect(await w.of(n), n).toMatchObject({ state: 'needs-you', code: 'does-not-add-up' });
      expect(w.books().map((one) => one.number)).toEqual(['INV-5']);
    });

    it('collecting that never ends does not keep back what can go, and is told', async () => {
      const w = await start();
      w.app.set('invoice/1', invoice('INV-1'));
      w.next({ how: 'lost', saved: false });
      await w.run();
      expect(await w.of('1')).toMatchObject({ state: 'unsure' });
      // From here on every source is one that is never written down, and each takes ten seconds.
      for (let i = 0; i < 20; i++) w.app.set(`invoice/old-${String(i)}`, invoice(`OLD-${String(i)}`, { day: '2025-01-01' }));
      for (let i = 0; i < 40; i++) {
        await w.server({ slowRules: () => w.pass(5 * SECOND) }).runChannel(w.channel.id);
        w.pass(10 * MIN);
      }
      expect(w.books()).toHaveLength(1);
      expect(w.told).toEqual([expect.objectContaining({ what: 'slow', code: 'app' })]);
    });

    // ─── Looking back, telling, handing on ─────────────────────────────────

    it('the nightly look says what was changed, voided or deleted there', async () => {
      const w = await start();
      for (const n of ['1', '2', '3', '4']) w.app.set(`invoice/${n}`, invoice(`INV-${n}`));
      await w.run();
      const idOf = async (n: string) => (await w.of(n)).remoteId!;
      w.pass(2 * HOUR);
      await w.sends.runLook(w.channel.id);
      expect(w.told).toEqual([]);
      const puts = w.demo.callCount('put');
      w.demo.edit(w.company, await idOf('1'), { total: 1 });
      w.demo.voidDocument(w.company, await idOf('2'));
      w.demo.remove(w.company, await idOf('3'));
      w.pass(DAY);
      await w.run();
      await w.sends.runLook(w.channel.id);
      expect(await Promise.all(['1', '2', '3', '4'].map(async (n) => (await w.of(n)).drift))).toEqual(['changed', 'void', 'gone', null]);
      expect(w.told).toHaveLength(1);
      expect(w.told[0]).toMatchObject({ what: 'changed' });
      // It only looks.
      expect(w.demo.callCount('put')).toBe(puts);
      expect((await w.line()).lookedAt).toBe(w.now());
      await w.sends.lookTick();
      expect(w.queued.filter((job) => job.kind === 'outside-sends.look' && (job.payload as { channelId: string }).channelId === w.channel.id)).toEqual([]);
    });

    it('a nightly look that fails for days is told once, whatever the sender does meanwhile', async () => {
      const w = await start();
      w.app.set('invoice/1', invoice('INV-1'));
      await w.run();
      w.pass(2 * HOUR);
      await w.sends.runLook(w.channel.id);
      for (let i = 0; i < 5; i++) {
        w.pass(21 * HOUR);
        await w.run();
        w.demo.next('read', { how: 'refuse', error: accountingError(i % 2 === 0 ? 'PERMISSION_MISSING' : 'REFUSED') });
        await w.sends.runLook(w.channel.id);
        await w.run();
        expect((await w.line()).hold).toBeNull();
      }
      expect(w.told).toEqual([expect.objectContaining({ what: 'slow', code: 'look' })]);
      await w.sends.runLook(w.channel.id);
      expect((await w.line()).lookToldAt).toBeNull();
    });

    it('what could not be told is told later', async () => {
      const w = await start();
      w.app.set('invoice/1', invoice('INV-1'));
      w.next({ how: 'refuse', error: accountingError('REFUSED') });
      w.state.tellFails = true;
      await w.run();
      expect((await w.of('1')).toldAt).toBeNull();
      w.state.tellFails = false;
      w.pass(10 * MIN);
      await w.run();
      expect(w.toldWhat()).toEqual(['needs-you']);
      expect(JSON.stringify(w.logged)).not.toContain('nobody there');
    });

    it('a job that has worked long enough hands on under its other name', async () => {
      const w = await start();
      for (let i = 1; i <= 3; i++) w.app.set(`invoice/${String(i)}`, invoice(`INV-${String(i)}`));
      let at = w.now();
      // Every look at the clock takes a second.
      const hasty = w.server({ now: () => (at += SECOND), times: { budgetMs: 30 * SECOND, frozenMs: MIN } });
      await hasty.runChannel(w.channel.id);
      const mine = w.queued.filter((job) => (job.payload as { channelId: string }).channelId === w.channel.id);
      expect(mine).toMatchObject([{ kind: 'outside-sends.channel', payload: { next: true }, dedupeKey: `outside-sends.channel:${w.channel.id}:next`, maxAttempts: 1 }]);
      await w.sends.tick();
      expect(w.queued.at(-1)!.dedupeKey).not.toContain(':next');
    });

    it.each([
      ['a list that is as long as it can be is none', 500, 'away'],
      ['a shorter one with nothing of ours is an answer', 499, null],
    ] as const)('%s', async (_name, length, hold) => {
      const w = await start();
      const held = { id: 'x', number: '1', day: '2026-03-14', currency: 'EUR', total: 1, tax: 0, state: 'live', mark: null, who: null, version: null } as const;
      const no = async () => ({ ok: false, how: 'unknown' }) as const;
      const channel = await w.repo.openChannel({ kind: 'long', remoteKey: `long/${w.company}-${String(length)}`, remoteName: 'Long', manifestId: null, accountId: null, mark: 'LONG', ...HERE, startDay: '2026-01-01', createdBy: null }, w.now());
      const sends = createOutsideSends({
        meta: made.meta,
        kinds: [
          {
            kind: 'long',
            open: async () => ({ ok: true, link: { batch: 1, settleMs: 0, closedUntil: no, look: no, read: no, put: no, made: async () => ({ ok: true, found: Array.from({ length }, () => held) }) } }),
            collect: () => [],
            draft: async () => ({ ok: false, why: 'gone' }),
            mayPut: async () => false,
            tell: async () => undefined,
          },
        ],
        enqueue: async () => undefined,
        here: async () => HERE,
        now: w.now,
      });
      await sends.runChannel(channel.id);
      for (let hour = 0; hour < 26; hour++) {
        w.pass(hour === 0 ? 2 * DAY : HOUR);
        await sends.runChannel(channel.id);
      }
      expect((await w.repo.channel(channel.id))!.hold).toBe(hold);
    });

    it('a place with nothing to call collects and tells, and sends nothing', async () => {
      const w = await start();
      const news: News[] = [];
      const repo = outsideSendsRepo(made.meta);
      const channel = await repo.openChannel({ kind: 'file', remoteKey: `29098/${w.company}`, remoteName: 'Adviser', manifestId: null, accountId: null, mark: 'FILE', ...HERE, startDay: '2026-01-01', createdBy: null }, w.now());
      const about = { number: 'INV-1', day: '2026-03-14', currency: 'EUR', total: 1, tax: 0 };
      const files = createOutsideSends({
        meta: made.meta,
        kinds: [
          {
            kind: 'file',
            open: async () => ({ ok: true, link: null }),
            collect: () => [{ kind: 'invoice', source: '1' }, { kind: 'invoice', source: '2' }],
            draft: async (_channel, what) =>
              what.source === '1' ? { ok: true, about, parts: [], body: {}, who: null, byItself: true } : { ok: false, why: 'stuck', code: 'no-match', about, parts: [] },
            mayPut: async () => true,
            tell: async (_channel, one) => void news.push(one),
          },
        ],
        enqueue: async () => undefined,
        here: async () => HERE,
        now: w.now,
      });
      await files.runChannel(channel.id);
      await files.runLook(channel.id);
      expect(await repo.counts(channel.id)).toEqual({ approved: 1, 'needs-you': 1 });
      expect(news).toMatchObject([{ what: 'needs-you' }]);
      // Nobody but a person can be asked what another copy wrote: a night and a day off are nothing, a weekend is.
      w.pass(35 * HOUR);
      await files.runChannel(channel.id);
      expect((await repo.channel(channel.id))!.hold).toBeNull();
      w.pass(37 * HOUR);
      await files.runChannel(channel.id);
      expect((await repo.channel(channel.id))!).toMatchObject({ hold: 'away', holdAbout: null });
    });
  });
}

describe('the digest a yes is given to', () => {
  const base = { ok: true as const, about: { number: '1', day: '2026-03-14', currency: 'GBP', total: 1, tax: 0 }, parts: [{ connectionId: 'c', tableName: 't', rowKey: '1' }, { connectionId: 'c', tableName: 't', rowKey: '2' }], body: { a: 1, b: { c: 2, d: 3 } }, who: null, byItself: false };
  it('does not depend on the order things were read in, and on everything else', () => {
    expect(digestOf({ ...base, parts: [...base.parts].reverse(), body: { b: { d: 3, c: 2 }, a: 1 } })).toBe(digestOf(base));
    for (const other of [{ body: { a: 1, b: { c: 2, d: 4 } } }, { about: { ...base.about, day: '2026-03-15' } }, { parts: base.parts.slice(1) }, { needs: { kind: 'invoice', source: '1' } }]) expect(digestOf({ ...base, ...other })).not.toBe(digestOf(base));
  });
  it('an install has its own letters for a place, always the same', () => {
    expect(channelMarkOf('i', 'books', 'c')).toMatch(/^[A-Z2-9]{4}$/);
    expect(channelMarkOf('i', 'books', 'c')).toBe(channelMarkOf('i', 'books', 'c'));
    expect(channelMarkOf('j', 'books', 'c')).not.toBe(channelMarkOf('i', 'books', 'c'));
  });
});
