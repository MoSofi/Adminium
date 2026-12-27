// SPDX-License-Identifier: MIT
/**
 * The books, put together: the sender, the one kind it knows, what people are
 * told, and the desk. `compose.ts` gives it the server's own parts and
 * registers its two jobs, its two timers and its routes.
 */
import { randomBytes } from 'node:crypto';

import { DEMO_ACCOUNTING_SUBJECT_PREFIX } from '@adminium/add-on-contracts';
import { auditRepo, booksRepo, installTarget, outsideSendsRepo, settingsRepo, type ConnectedAccount, type EnqueueJobInput, type MetaDb, type OutsideChannel } from '@adminium/meta';

import type { AddOnRuntimeState } from '../add-ons/runtime.js';
import type { ConnectedAccounts } from '../connected-accounts/service.js';
import type { NotificationPublisher } from '../notifications/notify.js';
import { createOutsideSends } from '../outside-sends/service.js';
import type { PayableSources } from '../payments/payables.js';
import { SIGNED_IN, createBooksDesk, whoOf } from './desk.js';
import { translatorFor } from '../i18n/server-i18n.js';
import { addOnOf, createBooksFiles, isFileLine } from './file.js';
import { booksWords } from './words.js';
import { BOOKS_CHANNEL, createBooksKind, type BooksWishes } from './kind.js';
import { sampleRowsAmong } from './moved.js';
import { tellBooks, tellBooksAsk, tellBooksPerson } from './notices.js';
import { demoBooksFor, serviceOf, serviceOfAccount } from './provider.js';
import { NO_BOOKS_SOURCES, type BooksQuestion, type BooksSources } from './sources.js';
import type { WhoReads } from './who-reads.js';

export interface BooksWiring {
  meta: MetaDb;
  accounts: ConnectedAccounts;
  runtime: () => AddOnRuntimeState | null;
  /** What the apps have for the books. Left out: nothing. */
  sources?: BooksSources | undefined;
  /** The apps' own tables, to tell a sample row from a real one. */
  tables: Pick<PayableSources, 'table'>;
  nodeEnv: string | undefined;
  enqueue: (input: EnqueueJobInput) => Promise<unknown>;
  publicOrigin: () => Promise<string | null>;
  /** Set where this server's folder is an export of another one's (`project/exported.ts`): the two are not one server. */
  exportedCopy?: string | null | undefined;
  hub?: NotificationPublisher | undefined;
  /** Whether the person who asks may read some cells of an app's rows. Left out: nobody may. */
  whoReads?: WhoReads | undefined;
  now?: (() => number) | undefined;
  log?: (message: string, fields: Record<string, unknown>) => void;
}

/** What the owner set, as the sender reads it. */
export function booksWishesOf(meta: MetaDb): BooksWishes {
  const store = booksRepo(meta);
  return {
    matches: async (id) => new Map((await store.matches(id)).map((one) => [one.line, { account: one.account, taxCode: one.taxCode, setAt: one.setAt }])),
    rules: async (id) => new Map((await store.rules(id)).map((one) => [one.rule, { gear: one.gear, sinceDay: one.sinceDay, setAt: one.setAt }])),
    answers: async (id) => new Map((await store.answers(id)).flatMap((one) => (one.answer === null ? [] : [[one.question, { answer: one.answer, about: one.about, setAt: one.setAt ?? 0 }] as const]))),
  };
}

export function createBooks(wiring: BooksWiring) {
  const { meta, accounts } = wiring;
  const sources = wiring.sources ?? NO_BOOKS_SOURCES;
  const now = wiring.now ?? Date.now;
  const store = booksRepo(meta);
  const wishes = booksWishesOf(meta);
  const demo = demoBooksFor(wiring.nodeEnv);
  const notices = { meta, hub: wiring.hub, now };
  const provider = { accounts, runtime: wiring.runtime, demo, now, ...(wiring.log === undefined ? {} : { log: wiring.log }) };
  const files = createBooksFiles({ meta, runtime: wiring.runtime, practice: demo !== null, ...(wiring.log === undefined ? {} : { log: wiring.log }) });
  const here = async () => ({ instanceId: `${String((await settingsRepo(meta).get('system.instanceId')) ?? '')}${wiring.exportedCopy == null ? '' : `@${wiring.exportedCopy}`}`, origin: await wiring.publicOrigin() });

  /** One notice for what is newly asked, however many questions it is; told first and noted after. */
  async function asks(channelId: string, questions: readonly BooksQuestion[], tell: () => Promise<void>): Promise<void> {
    const known = new Map((await store.answers(channelId)).map((one) => [one.question, one]));
    const fresh = questions.filter(({ question, about }) => known.get(question)?.toldAt == null || known.get(question)?.toldAbout !== about);
    if (fresh.length === 0) return;
    await tell();
    for (const { question, about } of fresh) await store.markAsked(channelId, question, about, now());
  }

  /**
   * Says that another account signs in than the one people know of. Compared
   * at every run, so one that could not be told is told later.
   */
  async function who(channel: OutsideChannel): Promise<void> {
    const account = channel.accountId === null ? null : await accounts.repo.find(channel.accountId);
    if (account === null) return;
    const known = (await store.answers(channel.id)).find((one) => one.question === SIGNED_IN);
    if (known?.toldAbout === whoOf(account)) return;
    if (known !== undefined) await tellBooksPerson(notices, channel, account.address ?? account.subject);
    await store.markAsked(channel.id, SIGNED_IN, whoOf(account), now());
  }

  const kind = createBooksKind({
    ...provider,
    sources,
    wishes,
    files,
    onlyTried: (parts) => sampleRowsAmong(meta, wiring.tables, parts),
    tell: (channel, news) => tellBooks(notices, channel, news),
    who,
    lookedBack: async (channel, { since, found }) => {
      await auditRepo(meta).append(
        { actorKind: 'system', actorLabel: 'Adminium', category: 'add-on', action: found === null ? 'books.looked-back' : 'books.others-found', changes: { after: { company: channel.remoteName, since: new Date(since).toISOString(), ...(found === null ? {} : { number: found }) } } },
        now(),
      );
    },
    asks: (channel, questions) => asks(channel.id, questions, () => tellBooksAsk(notices, channel)),
  });
  const sends = createOutsideSends({ meta, kinds: [kind], enqueue: wiring.enqueue, here, now, ...(wiring.now === undefined ? { clock: () => outsideSendsRepo(meta).clock() } : {}), ...(wiring.log === undefined ? {} : { log: wiring.log }) });
  const desk = createBooksDesk({ ...provider, meta, sends, sources, wishes, files, here });

  return {
    sends,
    desk,
    demo,
    whoReads: wiring.whoReads ?? (() => async () => false),
    /** The words of the books in this person's language. */
    wordsFor: async (userId: string | null) => booksWords(await translatorFor(meta, userId)),

    /**
     * Somebody signed in for the books. The open line of that add-on goes on
     * with this sign-in, to the same company as before: whether the account
     * reaches it is asked before anything is sent.
     */
    async onConnected(account: ConnectedAccount): Promise<void> {
      const service = await serviceOfAccount({ accounts }, account);
      for (const channel of await sends.repo.channelsOf(BOOKS_CHANNEL)) {
        // By the service, not the install: an add-on put in anew goes on with its line.
        if (channel.state !== 'open' || serviceOf(channel) !== service) continue;
        if (!(await sends.repo.signedIn(channel.id, { manifestId: account.manifestId, accountId: account.id }, now()))) continue;
        await who({ ...channel, accountId: account.id }).catch(() => wiring.log?.('books: nobody could be told of another account, again later', { channel: channel.id }));
        await sends.nudge(channel.id);
      }
    },

    /**
     * Somebody saved settings of an add-on. Where it writes the files of an
     * open line, what waited for them is looked at again, and whoever said
     * there that the adviser saw the accounts is kept with the moment.
     */
    async onSettings(saved: { addOn: string; keys: readonly string[]; by: { id: string; name: string } }): Promise<void> {
      for (const channel of await sends.repo.channelsOf(BOOKS_CHANNEL)) {
        if (channel.state !== 'open' || !isFileLine(channel) || addOnOf(channel) !== saved.addOn) continue;
        await desk.noteAgreed(channel, saved.keys, saved.by);
        await sends.nudge(channel.id);
      }
    },

    /** Demo books on an install, where this server offers them: for a walk, a sample or a test. */
    async attachDemo(manifestId: string, company: { id: string; name: string }): Promise<ConnectedAccount | null> {
      if (demo === null) return null;
      const subject = `${DEMO_ACCOUNTING_SUBJECT_PREFIX}${company.id}`;
      demo.addCompany(subject, { ...company, country: null, currency: null });
      const target = installTarget(manifestId);
      const at = now();
      const link = await accounts.repo.mintLink({ ...target, providers: ['demo'], purpose: 'connect', tokenHash: randomBytes(32).toString('hex'), createdBy: null, expiresAt: at + 60_000 }, at);
      return accounts.repo.connect(
        { manifestId, target, subject, address: null, tokens: { accessToken: 'demo', refreshToken: 'demo' }, expiresAt: null, refreshExpiresAt: null, scopes: null, state: 'connected' },
        link.id,
        at,
      );
    },
  };
}
export type Books = ReturnType<typeof createBooks>;
