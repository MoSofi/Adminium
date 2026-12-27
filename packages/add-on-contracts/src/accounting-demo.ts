// SPDX-License-Identifier: MIT
/**
 * The built-in demo books: an `accounting-provider@1` that talks to companies
 * held in this process. The desk's own tests, the conformance suite and an
 * app's sample figures run on it, with no outside account and no key.
 *
 * It behaves as the real services do where that changes the core's work: a
 * repeat key is forgotten after six minutes, a closed month refuses, a company
 * may allow a number twice, and a create may be saved though its answer never
 * comes. Nothing here is secret or kept: a restart empties it.
 */
import {
  ACCOUNTING_MARKED_MAX,
  accountingError,
  type AccountingAccount,
  type AccountingAnswer,
  type AccountingCall,
  type AccountingCompany,
  type AccountingDocument,
  type AccountingError,
  type AccountingProvider,
  type AccountingTaxCode,
  type AccountingTraits,
  type HeldDocument,
} from './accounting-provider.js';

/** The key the demo provider is known by. Never an add-on's. */
export const DEMO_ACCOUNTING_KEY = 'demo';
/** An account's subject when it is the demo's: never one a real sign-in gives. */
export const DEMO_ACCOUNTING_SUBJECT_PREFIX = 'demo-books:';
/** How long a repeat key is remembered. After it, the same key is a new question. */
export const DEMO_REPEAT_KEY_MS = 6 * 60_000;
export const DEMO_ACCOUNTING_COMPANY = 'demo-company';
export const DEMO_ACCOUNTING_TRAITS: AccountingTraits = { numberMax: 40, batch: 50, readsClosed: true, settleMs: 0, zeroTakings: true, findsMarked: true };

const ACCOUNTS: readonly AccountingAccount[] = [
  { id: 'acc-sales', code: '200', name: 'Sales', use: 'sales', active: true },
  { id: 'acc-tips', code: '835', name: 'Tips to pay out', use: 'debt', active: true },
  { id: 'acc-cards', code: '836', name: 'Gift cards sold', use: 'debt', active: true },
  { id: 'acc-cash', code: '091', name: 'Cash', use: 'money', active: true },
  { id: 'acc-card', code: '092', name: 'Card payments', use: 'money', active: true },
  { id: 'acc-online', code: '093', name: 'Online payments', use: 'money', active: true },
];
const TAX_CODES: readonly AccountingTaxCode[] = [
  { id: 'tax-20', name: 'Standard rate', rateBp: 2000, active: true },
  { id: 'tax-19', name: 'Standard rate, 19%', rateBp: 1900, active: true },
  { id: 'tax-7', name: 'Reduced rate, 7%', rateBp: 700, active: true },
  { id: 'tax-5', name: 'Reduced rate', rateBp: 500, active: true },
  { id: 'tax-0', name: 'No tax', rateBp: 0, active: true },
];

/** What the next call of a kind does instead of answering well. */
export type DemoBehaviour =
  /** Refuses, and nothing was saved. */
  | { how: 'refuse'; error: AccountingError }
  /** The line goes dead: the caller hears `UNAVAILABLE`. `saved`: the work was done all the same. */
  | { how: 'lost'; saved: boolean }
  /** No answer ever comes. `saved` as above. */
  | { how: 'silent'; saved: boolean }
  /** The service takes its time: it does the work, and answers, once `until` ends. */
  | { how: 'late'; until: Promise<void> }
  /** One create that makes two documents. */
  | { how: 'twice' }
  /** The books work the tax out themselves and come to another figure. */
  | { how: 'retax'; tax: number };

interface DemoCompany {
  entry: AccountingCompany;
  accounts: AccountingAccount[];
  taxCodes: AccountingTaxCode[];
  closedUntil: string | null;
  /** The company allows each number once. */
  numbersOnce: boolean;
  documents: HeldDocument[];
  /** When a document was made or last changed. */
  changed: Map<string, number>;
  keys: Map<string, { body: string; answer: HeldDocument | AccountingError; at: number }>;
}

export interface DemoAccountingBackend {
  /** A provider for one sign-in of the demo. */
  providerFor(subject: string): AccountingProvider;
  /** Makes a company, and lets a sign-in reach it. */
  addCompany(subject: string, entry: AccountingCompany): void;
  /** Takes a company away from a sign-in. */
  removeReach(subject: string, company: string): void;
  close(company: string, until: string | null): void;
  allowNumbersTwice(company: string): void;
  /** Everything in a company's books, void ones too. */
  documents(company?: string): HeldDocument[];
  /** A person typing a document in by hand. */
  type(company: string, document: Omit<HeldDocument, 'id' | 'version' | 'mark' | 'state'>): HeldDocument;
  edit(company: string, id: string, change: Partial<Pick<HeldDocument, 'day' | 'total' | 'tax' | 'number' | 'party'>>): void;
  voidDocument(company: string, id: string): void;
  remove(company: string, id: string): void;
  /** The next call of this kind does this. Several are used up oldest first. */
  next(call: AccountingCall, behaviour: DemoBehaviour): void;
  callCount(call: AccountingCall): number;
  /** Removes everything: a test's fresh start. */
  reset(): void;
}

export function createDemoAccountingBackend(options: { now?: () => number; traits?: Partial<AccountingTraits> } = {}): DemoAccountingBackend {
  const now = options.now ?? Date.now;
  const traits: AccountingTraits = { ...DEMO_ACCOUNTING_TRAITS, ...options.traits };
  const companies = new Map<string, DemoCompany>();
  const reach = new Map<string, Set<string>>();
  const staged: { call: AccountingCall; behaviour: DemoBehaviour }[] = [];
  const calls = new Map<AccountingCall, number>();
  let counter = 0;
  const next = (prefix: string) => `${prefix}-${String(++counter)}`;

  function company(entry: AccountingCompany): DemoCompany {
    let found = companies.get(entry.id);
    if (found === undefined) {
      found = { entry, accounts: ACCOUNTS.map((one) => ({ ...one })), taxCodes: TAX_CODES.map((one) => ({ ...one })), closedUntil: null, numbersOnce: true, documents: [], changed: new Map(), keys: new Map() };
      companies.set(entry.id, found);
    }
    return found;
  }

  function reachOf(subject: string): Set<string> {
    let found = reach.get(subject);
    if (found === undefined) {
      company({ id: DEMO_ACCOUNTING_COMPANY, name: 'Demo company', country: 'GB', currency: 'GBP' });
      found = new Set([DEMO_ACCOUNTING_COMPANY]);
      reach.set(subject, found);
    }
    return found;
  }

  const heldBy = (id: string): DemoCompany => {
    const found = companies.get(id);
    if (found === undefined) throw new Error(`The demo has no company "${id}".`);
    return found;
  };
  /** A document a person is about to change. */
  const documentOf = (id: string, document: string): HeldDocument => {
    const books = heldBy(id);
    const found = books.documents.find((one) => one.id === document);
    if (found === undefined) throw new Error(`The demo has no document "${document}".`);
    books.changed.set(document, now());
    return found;
  };

  /** Plays the staged behaviour around the work, if one is due. */
  async function played<T extends object>(call: AccountingCall, work: (staged: DemoBehaviour | null) => AccountingAnswer<T>): Promise<AccountingAnswer<T>> {
    calls.set(call, (calls.get(call) ?? 0) + 1);
    const at = staged.findIndex((one) => one.call === call);
    const behaviour = at === -1 ? null : staged.splice(at, 1)[0]!.behaviour;
    switch (behaviour?.how) {
      case 'refuse':
        return behaviour.error;
      case 'lost':
        if (behaviour.saved) work(null);
        return accountingError('UNAVAILABLE');
      case 'silent':
        if (behaviour.saved) work(null);
        return new Promise(() => undefined);
      case 'late':
        await behaviour.until;
        return work(null);
      default:
        return work(behaviour);
    }
  }

  function create(books: DemoCompany, mark: string | null, document: Pick<HeldDocument, 'kind' | 'number' | 'day' | 'currency' | 'total' | 'tax' | 'party'>): HeldDocument {
    const { kind, number, day, currency, total, tax, party } = document;
    const made: HeldDocument = { id: next('doc'), kind, number, day, currency, total, tax, party, state: 'live', mark, version: next('v') };
    books.documents.push(made);
    books.changed.set(made.id, now());
    return made;
  }

  function refusalOf(books: DemoCompany, document: AccountingDocument): AccountingError | null {
    if (books.closedUntil !== null && document.day <= books.closedUntil) return accountingError('CLOSED');
    if (books.entry.currency !== null && document.currency !== books.entry.currency) return accountingError('NOT_MATCHED', { part: 'currency' });
    const usable = (list: readonly { id: string; active: boolean }[], id: string) => list.some((one) => one.id === id && one.active);
    for (const id of [...document.lines.map((one) => one.account), ...document.money.map((one) => one.account)]) {
      if (!usable(books.accounts, id)) return accountingError('NOT_MATCHED', { part: 'account', ref: id });
    }
    for (const { taxCode } of document.lines) {
      if (taxCode !== null && !usable(books.taxCodes, taxCode)) return accountingError('NOT_MATCHED', { part: 'tax', ref: taxCode });
    }
    if (document.on !== null && !books.documents.some((one) => one.id === document.on && one.state === 'live')) return accountingError('TARGET_MISSING');
    if (books.numbersOnce && books.documents.some((one) => one.kind === document.kind && one.number === document.number)) return accountingError('NUMBER_TAKEN');
    return null;
  }

  function providerFor(subject: string): AccountingProvider {
    const mine = reachOf(subject);
    const inside = <T extends object>(id: string, work: (books: DemoCompany) => AccountingAnswer<T>): AccountingAnswer<T> => (mine.has(id) ? work(heldBy(id)) : accountingError('COMPANY_MISSING'));
    return {
      key: DEMO_ACCOUNTING_KEY,
      traits,
      companies: () => played('companies', () => ({ companies: [...mine].map((id) => ({ ...heldBy(id).entry })) })),
      accounts: (input) => played('accounts', () => inside(input.company, (books) => ({ accounts: books.accounts.map((one) => ({ ...one })) }))),
      taxCodes: (input) => played('taxCodes', () => inside(input.company, (books) => ({ taxCodes: books.taxCodes.map((one) => ({ ...one })) }))),
      closedUntil: (input) => played('closedUntil', () => inside(input.company, (books) => (traits.readsClosed ? { known: true, day: books.closedUntil } : { known: false, day: null }))),
      find: (input) =>
        played('find', () => inside(input.company, (books) => ({ found: books.documents.filter((one) => one.kind === input.kind && input.numbers.includes(one.number)).map((one) => ({ ...one })) }))),
      put: (input) =>
        played('put', (behaviour) =>
          inside(input.company, (books) => {
            const body = JSON.stringify([input.mark, input.document]);
            const known = books.keys.get(input.repeatKey);
            if (known !== undefined && now() - known.at < DEMO_REPEAT_KEY_MS) {
              if (known.body !== body) return accountingError('REFUSED');
              return 'accountingError' in known.answer ? { ...known.answer } : { saved: { ...known.answer } };
            }
            const refused = refusalOf(books, input.document);
            if (refused !== null) {
              // A refusal is remembered as well: the same key gets it again, whatever was put right meanwhile.
              books.keys.set(input.repeatKey, { body, answer: refused, at: now() });
              return refused;
            }
            const { document } = input;
            const tax = behaviour?.how === 'retax' ? behaviour.tax : document.tax;
            const as = { ...document, tax, total: document.net + tax, party: document.party?.name ?? null };
            const saved = create(books, input.mark, as);
            if (behaviour?.how === 'twice') create(books, input.mark, as);
            books.keys.set(input.repeatKey, { body, answer: { ...saved }, at: now() });
            return { saved: { ...saved } };
          }),
        ),
      read: (input) =>
        played('read', () =>
          inside(input.company, (books) => ({ documents: books.documents.filter((one) => input.documents.some((asked) => asked.id === one.id && asked.kind === one.kind)).map((one) => ({ ...one })) })),
        ),
      marked: (input) =>
        played('marked', () =>
          inside(input.company, (books) => ({
            documents: books.documents
              .filter((one) => one.mark?.startsWith(input.mark) === true && books.changed.get(one.id)! >= Date.parse(input.since))
              .slice(0, ACCOUNTING_MARKED_MAX)
              .map((one) => ({ ...one })),
          })),
        ),
      link: ({ company: id, kind, id: document }) => `https://demo-books.example/${encodeURIComponent(id)}/${kind}/${encodeURIComponent(document)}`,
    };
  }

  return {
    providerFor,
    addCompany(subject, entry) {
      const mine = reachOf(subject);
      company(entry);
      mine.add(entry.id);
    },
    removeReach: (subject, id) => void reachOf(subject).delete(id),
    close(id, until) {
      heldBy(id).closedUntil = until;
    },
    allowNumbersTwice(id) {
      heldBy(id).numbersOnce = false;
    },
    documents: (id = DEMO_ACCOUNTING_COMPANY) => (companies.get(id)?.documents ?? []).map((one) => ({ ...one })),
    type: (id, document) => ({ ...create(heldBy(id), null, document) }),
    edit: (id, document, change) => void Object.assign(documentOf(id, document), change, { version: next('v') }),
    voidDocument: (id, document) => void Object.assign(documentOf(id, document), { state: 'void', version: next('v') }),
    remove(id, document) {
      const books = heldBy(id);
      books.documents = books.documents.filter((one) => one.id !== document);
    },
    next: (call, behaviour) => void staged.push({ call, behaviour }),
    callCount: (call) => calls.get(call) ?? 0,
    reset() {
      companies.clear();
      reach.clear();
      staged.length = 0;
      calls.clear();
    },
  };
}
