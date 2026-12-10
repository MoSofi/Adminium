// SPDX-License-Identifier: MIT
/**
 * VISIT COUNTING on an app's customer side (from Adminium 0.3.97): the visit
 * banner and the "Visit counting" link, drawn as the server's own pages draw
 * them, in the app's tokens so they follow its skin.
 *
 *     <VisitBanner client={client} />          // once, in the app's layout
 *     <VisitCountingLink client={client} />    // in the footer, beside the legal links
 *
 * `client` is the app's `@adminiumjs/public-client` client (or null, in a demo
 * build: nothing is drawn). The banner reads what this browser said and is
 * asked here (`client.visitChoice`), and draws only when there is something
 * to draw:
 *
 *  - a group asks this visitor first and was not answered: the band at the
 *    foot of the window (Accept all, Reject all and Choose, the same size and
 *    look; nothing ticked);
 *  - a measure beyond page views is on here, or this browser holds an answer:
 *    "Visit counting", which opens the panel ("Don't measure my visits",
 *    "Delete my history", each choice). The link is drawn by
 *    `VisitCountingLink` where the app mounts one, else by the banner under
 *    the page, so an answer can always be taken back;
 *  - a measure only tells the visitor: "We measure visits · How · Say no".
 *
 * Every word is the server's, in the language given (by default the page's
 * `<html lang>`); nothing at all while the server holds its words back for a
 * legal read, off a customer surface, on a server before 0.3.97, or when the
 * read fails. The parts that draw are their own chunk (`./visits-drawn.js`),
 * loaded only then, with their look. A yes given here is what the client's
 * `pageSeen` reads next, and what links a signed-in customer's looks to their
 * account.
 */
import { lazy, Suspense, useEffect, useSyncExternalStore, type ReactNode } from 'react';

/** The groups a visitor is asked about. */
export type VisitGroup = 'measure' | 'remember' | 'link';

export type VisitAnswers = Partial<Record<VisitGroup, 'yes' | 'no'>>;

/** The banner's words, as the server sends them. */
export interface VisitWords {
  title: string;
  text: string;
  acceptAll: string;
  rejectAll: string;
  choose: string;
  save: string;
  groups: Record<VisitGroup, { name: string; text: string; doing: string }>;
  footerLink: string;
  optOut: string;
  deleteHistory: string;
  lead: string;
  withYes: string;
  sheetTitle: string;
  sheetText: string;
  sheetFoot: string;
  close: string;
  panelText: string;
  yes: string;
  yesSince: string;
  no: string;
  panelHelp: string;
  change: string;
  noticeLine: string;
  how: string;
  sayNo: string;
  saved: string;
  optedOut: string;
  deleted: string;
  failed: string;
  privacyNotice: string;
}

/** What this browser said and is asked here: the public client's `visitChoice` read. */
export interface VisitChoiceHere {
  state: 'ok';
  ask: VisitGroup[];
  groups: VisitGroup[];
  said: VisitAnswers;
  optOut: boolean;
  footer: boolean;
  notice: boolean;
  held: boolean;
  since: Partial<Record<VisitGroup, number>>;
  words?: VisitWords;
  privacyNotice?: string | null;
}

export type VisitChoiceRead = VisitChoiceHere | { state: 'not-counted'; reason: string } | { state: 'failed' };

/** What the banner asks of the app's public client (`@adminiumjs/public-client` 0.3.97 or later). */
export interface VisitChoiceClient {
  visitChoice(options?: { language?: string }): Promise<VisitChoiceRead>;
  answerVisitChoice(groups: VisitAnswers): Promise<VisitChoiceRead>;
  dontMeasureMyVisits(optOut?: boolean): Promise<VisitChoiceRead>;
  deleteMyHistory(): Promise<boolean>;
}

/** A read with words and something to draw. */
export type VisitDrawn = VisitChoiceHere & { words: VisitWords };

/** Whether a read has anything to draw. */
export function drawsVisits(choice: VisitChoiceHere | null): choice is VisitDrawn {
  return choice?.words !== undefined && (choice.ask.length > 0 || choice.footer || choice.held || choice.notice);
}

/**
 * One client's visit choice, shared by its banner and its links: the read,
 * whether an answer is on its way, and how many links the app mounted.
 */
export class VisitStore {
  choice: VisitChoiceHere | null = null;
  busy = false;
  links = 0;
  private version = 0;
  private asked: string | null = null;
  private readonly listeners = new Set<() => void>();

  constructor(private readonly client: VisitChoiceClient) {}

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  snapshot = (): number => this.version;

  private changed(): void {
    this.version += 1;
    for (const listener of this.listeners) listener();
  }

  /** Reads the choice in a language, once per language. */
  load(language: string): void {
    if (this.asked === language) return;
    this.asked = language;
    void this.client
      .visitChoice({ language })
      .catch((): VisitChoiceRead => ({ state: 'failed' }))
      .then((read) => {
        if (this.asked !== language) return;
        this.choice = read.state === 'ok' ? read : null;
        this.changed();
      });
  }

  /** A link mounted (+1) or gone (-1): the banner draws its own while there is none. */
  link(by: 1 | -1): void {
    this.links += by;
    this.changed();
  }

  private async send(ask: () => Promise<VisitChoiceRead>): Promise<boolean> {
    if (this.busy) return false;
    this.busy = true;
    this.changed();
    try {
      const reply = await ask();
      if (reply.state !== 'ok') return false;
      // The read's words stay: an answer comes back without them.
      this.choice = { ...reply, words: reply.words ?? this.choice?.words, privacyNotice: reply.privacyNotice ?? this.choice?.privacyNotice ?? null } as VisitChoiceHere;
      return true;
    } catch {
      return false;
    } finally {
      this.busy = false;
      this.changed();
    }
  }

  answer(groups: VisitAnswers): Promise<boolean> {
    return this.send(() => this.client.answerVisitChoice(groups));
  }

  optOut(on: boolean): Promise<boolean> {
    return this.send(() => this.client.dontMeasureMyVisits(on));
  }

  async forget(): Promise<boolean> {
    if (this.busy) return false;
    this.busy = true;
    this.changed();
    try {
      return await this.client.deleteMyHistory();
    } catch {
      return false;
    } finally {
      this.busy = false;
      this.changed();
    }
  }
}

const stores = new WeakMap<VisitChoiceClient, VisitStore>();

/** The one store of a client. */
export function visitStoreOf(client: VisitChoiceClient): VisitStore {
  let store = stores.get(client);
  if (store === undefined) {
    store = new VisitStore(client);
    stores.set(client, store);
  }
  return store;
}

const Drawn = lazy(() => import('./visits-drawn.js'));

/** The page's language, from `<html lang>`, else the browser's. */
function pageLanguage(): string {
  const lang = typeof document === 'undefined' ? '' : document.documentElement.lang;
  return lang !== '' ? lang : typeof navigator === 'undefined' ? 'en-US' : navigator.language;
}

function useVisits(client: VisitChoiceClient | null | undefined, language: string | undefined): { store: VisitStore | null; language: string } {
  const store = client === null || client === undefined ? null : visitStoreOf(client);
  const said = language ?? pageLanguage();
  useSyncExternalStore(store?.subscribe ?? noSubscribe, store?.snapshot ?? zero, zero);
  useEffect(() => {
    store?.load(said);
  }, [store, said]);
  return { store, language: said };
}

const noSubscribe = (): (() => void) => () => undefined;
const zero = (): number => 0;

export interface VisitBannerProps {
  /** The app's public client; null (a demo build) draws nothing. */
  client: VisitChoiceClient | null | undefined;
  /** The page's language: the words come in it. By default `<html lang>`. */
  language?: string;
  /** The privacy notice's address, where the server sends none. */
  privacyNotice?: string;
}

/** The visit banner: mount it once, in the app's layout, outside every skin slot. */
export function VisitBanner({ client, language, privacyNotice }: VisitBannerProps): ReactNode {
  const { store, language: lang } = useVisits(client, language);
  if (store === null || !drawsVisits(store.choice)) return null;
  return (
    <Suspense fallback={null}>
      <Drawn store={store} choice={store.choice} part="banner" language={lang} privacyNotice={privacyNotice ?? null} />
    </Suspense>
  );
}

export interface VisitCountingLinkProps extends VisitBannerProps {
  /** The app's own class for its footer links. */
  className?: string;
}

/**
 * "Visit counting", for the app's footer: shown wherever a measure beyond page
 * views is on here or this browser holds an answer; it opens the panel.
 */
export function VisitCountingLink({ client, language, privacyNotice, className }: VisitCountingLinkProps): ReactNode {
  const { store, language: lang } = useVisits(client, language);
  useEffect(() => {
    if (store === null) return undefined;
    store.link(1);
    return () => store.link(-1);
  }, [store]);
  if (store === null || !drawsVisits(store.choice)) return null;
  return (
    <Suspense fallback={null}>
      <Drawn store={store} choice={store.choice} part="link" language={lang} privacyNotice={privacyNotice ?? null} {...(className === undefined ? {} : { className })} />
    </Suspense>
  );
}
