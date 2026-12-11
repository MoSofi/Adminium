// SPDX-License-Identifier: MIT
/**
 * Visit counting's shapes and its store (`./visits.tsx` draws them): what the
 * app's public client reads and answers, and one store per client that the
 * banner and its links share. No React, no DOM.
 */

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

/** What the banner asks of the app's public client (`@adminiumjs/public-client` 0.3.98 or later). */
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
