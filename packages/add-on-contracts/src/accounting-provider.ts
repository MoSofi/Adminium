// SPDX-License-Identifier: MIT
/**
 * `accounting-provider@1` — one bookkeeping service, as the engine sends to it.
 *
 * ─── WHAT A PROVIDER IS HANDED ──────────────────────────────────────────────
 * A factory is called per operation with an HTTP client that adds the sign-in
 * itself and refuses once the operation is over. A provider never holds a
 * token, a refresh token or the client secret. The core keeps the clock, the
 * records and the rules; a provider only talks.
 *
 * ─── MONEY MUST NOT BE POSTED TWICE ─────────────────────────────────────────
 *  - {@link AccountingProvider.find} is exact and whole: every document under
 *    a number, the void ones and the doubles too, and never a search index
 *    that lags behind.
 *  - {@link AccountingProvider.put} only ever CREATES. A service whose create
 *    call changes a document that has the same number must be asked in its
 *    other way.
 *  - `mark` is stored on the document and given back by every read. It is how
 *    the core knows its own document from one a person typed.
 *  - {@link AccountingProvider.marked} is asked after the server stood still:
 *    has anything been made in its name that it knows nothing of? Then an old
 *    copy of it is at work, or it is the old copy.
 *  - Of the error words only `UNAVAILABLE` may mean "perhaps it was saved".
 *    Every other one promises that nothing was.
 *
 * ─── THE WAY BACK FROM THE SIGN-IN ──────────────────────────────────────────
 * After its sign-in the person is led to the add-on's first page. Where the
 * service refused the client ID or the secret, to `<first page>/guide`: the
 * page shows its setup guide there, or itself where it has none.
 *
 * ─── ANSWERS ARE DATA ───────────────────────────────────────────────────────
 * Every answer is parsed with the strict schema below before anyone believes
 * it. A refusal is an {@link AccountingError}, never a throw, and carries no
 * words of the service: those can hold a customer's name. A throw and an
 * answer outside the schema both read as `UNAVAILABLE`.
 */
import { z } from 'zod';

export const ACCOUNTING_PROVIDER_CONTRACT = 'accounting-provider';
export const ACCOUNTING_PROVIDER_VERSION = 1;
/** The name a provider's server module exports its factory under. */
export const ACCOUNTING_PROVIDER_FACTORY = 'createAccountingProvider';

export const ACCOUNTING_ERROR_CODES = [
  /** The sign-in was refused. The core's client has already refreshed once. */
  'UNAUTHORIZED',
  'PERMISSION_MISSING',
  /** A setting of the company there has to be changed before anything can go. The add-on's own pages say which. */
  'SETTING_NEEDED',
  /** This sign-in cannot reach the company it was asked for. */
  'COMPANY_MISSING',
  'RATE_LIMITED',
  /** No answer, or none that can be believed. The one word after which a document may exist. */
  'UNAVAILABLE',
  /** The day is in a month the books have closed. */
  'CLOSED',
  /** An account, tax code, customer or currency the company does not have (`part`, `ref`). */
  'NOT_MATCHED',
  /** The company allows a number once, and it is used. */
  'NUMBER_TAKEN',
  /** What this document belongs to (`on`) is not there, or takes nothing more. */
  'TARGET_MISSING',
  /** The subscription the company has there allows no more of these for now: a person takes a larger one, or waits. */
  'PLAN_LIMIT',
  'REFUSED',
] as const;
export type AccountingErrorCode = (typeof ACCOUNTING_ERROR_CODES)[number];

export const ACCOUNTING_ERROR_PARTS = ['account', 'tax', 'party', 'currency'] as const;
export type AccountingErrorPart = (typeof ACCOUNTING_ERROR_PARTS)[number];

export interface AccountingError {
  accountingError: AccountingErrorCode;
  /** How long the service asked to be left alone. */
  retryAfterMs?: number;
  /** With `NOT_MATCHED`: what is missing. */
  part?: AccountingErrorPart;
  /** With `NOT_MATCHED`: the account or tax code that was sent and is not known. Never anything else. */
  ref?: string;
}

const remoteId = z.string().min(1).max(191);

export const accountingErrorSchema = z
  .object({
    accountingError: z.enum(ACCOUNTING_ERROR_CODES),
    retryAfterMs: z.number().int().min(0).max(86_400_000).optional(),
    part: z.enum(ACCOUNTING_ERROR_PARTS).optional(),
    ref: remoteId.optional(),
  })
  .strict();

export function accountingError(code: AccountingErrorCode, more: Omit<AccountingError, 'accountingError'> = {}): AccountingError {
  return { accountingError: code, ...more };
}

export function isAccountingError(value: unknown): value is AccountingError {
  return typeof value === 'object' && value !== null && 'accountingError' in value;
}

export type AccountingAnswer<T> = T | AccountingError;

/** A calendar day in the books. Never a moment: books have no clock. */
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const currency = z.string().regex(/^[A-Z]{3}$/);
/** Whole minor units (cents), so nothing is ever rounded on the way. */
const amount = z.number().int().min(Number.MIN_SAFE_INTEGER).max(Number.MAX_SAFE_INTEGER);
/** One line of text, without control characters. */
const line = (max: number) =>
  z
    .string()
    .min(1)
    .max(max)
    // eslint-disable-next-line no-control-regex -- control characters are exactly what this refuses.
    .regex(/^[^\u0000-\u001f\u007f]+$/);

/** The longest number any document carries; {@link AccountingTraits.numberMax} may be shorter. */
export const ACCOUNTING_NUMBER_MAX = 64;
const documentNumber = line(ACCOUNTING_NUMBER_MAX);
/** The core's own mark: letters and digits, short enough for any reference field. */
export const accountingMarkSchema = z.string().regex(/^[A-Z0-9]{8,32}$/);
/** How the marks of one line to one company all begin. */
export const accountingMarkStartSchema = z.string().regex(/^[A-Z0-9]{4,32}$/);
/** The most documents {@link AccountingProvider.marked} names. As many as this means: there may be more. */
export const ACCOUNTING_MARKED_MAX = 500;

export const accountingTraitsSchema = z
  .object({
    /** The longest number a document may carry here. */
    numberMax: z.number().int().min(8).max(ACCOUNTING_NUMBER_MAX),
    /** How many numbers or ids one read takes. */
    batch: z.number().int().min(1).max(100),
    /** Whether the service can say up to when its books are closed. */
    readsClosed: z.boolean(),
    /** How long a create may still land after its answer was lost. The core waits at least this long before it looks. */
    settleMs: z.number().int().min(0).max(3_600_000),
    /** Whether a day may be written on which money moved and nothing was sold: its sales come to zero. */
    zeroTakings: z.boolean(),
    /** Whether the service can list what was made or changed since a moment, with its marks, for every kind of document. */
    findsMarked: z.boolean(),
  })
  .strict();
export type AccountingTraits = z.infer<typeof accountingTraitsSchema>;

export const accountingCompanySchema = z
  .object({ id: remoteId, name: z.string().min(1).max(256), country: z.string().regex(/^[A-Z]{2}$/).nullable(), currency: currency.nullable() })
  .strict();
export type AccountingCompany = z.infer<typeof accountingCompanySchema>;
export const companiesAnswerSchema = z.object({ companies: z.array(accountingCompanySchema).max(200) }).strict();
export type CompaniesAnswer = z.infer<typeof companiesAnswerSchema>;

/** What an account is for, as far as the matching page needs to know. */
export const ACCOUNT_USES = ['sales', 'income', 'money', 'debt', 'cost', 'other'] as const;
export type AccountUse = (typeof ACCOUNT_USES)[number];

export const accountingAccountSchema = z
  .object({ id: remoteId, code: z.string().min(1).max(64).nullable(), name: z.string().min(1).max(256), use: z.enum(ACCOUNT_USES), active: z.boolean() })
  .strict();
export type AccountingAccount = z.infer<typeof accountingAccountSchema>;
export const accountsAnswerSchema = z.object({ accounts: z.array(accountingAccountSchema).max(5_000) }).strict();
export type AccountsAnswer = z.infer<typeof accountsAnswerSchema>;

export const accountingTaxCodeSchema = z
  .object({
    id: remoteId,
    name: z.string().min(1).max(256),
    /** Hundredths of a percent: 19 % is 1900. Null: the service does not say, or it is made of several. */
    rateBp: z.number().int().min(0).max(100_000).nullable(),
    active: z.boolean(),
  })
  .strict();
export type AccountingTaxCode = z.infer<typeof accountingTaxCodeSchema>;
export const taxCodesAnswerSchema = z.object({ taxCodes: z.array(accountingTaxCodeSchema).max(1_000) }).strict();
export type TaxCodesAnswer = z.infer<typeof taxCodesAnswerSchema>;

/** `known: false`: the service cannot tell. `day: null` with `known: true`: nothing is closed. */
export const closedUntilAnswerSchema = z.object({ known: z.boolean(), day: day.nullable() }).strict();
export type ClosedUntilAnswer = z.infer<typeof closedUntilAnswerSchema>;

export const ACCOUNTING_DOCUMENT_KINDS = ['invoice', 'takings', 'credit', 'payment', 'refund'] as const;
export type AccountingDocumentKind = (typeof ACCOUNTING_DOCUMENT_KINDS)[number];

export const accountingPartySchema = z
  .object({
    name: line(256),
    email: z.string().min(3).max(320).nullable(),
    taxNumber: line(64).nullable(),
    address: z.array(line(256)).max(6),
    country: z.string().regex(/^[A-Z]{2}$/).nullable(),
  })
  .strict();
export type AccountingParty = z.infer<typeof accountingPartySchema>;

/** The line as the core calls it (`shop:sales.1900`, `reverse-charge`, `cash`): the same word for the same thing, whatever its text says. */
const nameOfLine = z.string().min(1).max(191).optional();
export const accountingLineSchema = z.object({ line: nameOfLine, text: line(500), account: remoteId, taxCode: remoteId.nullable(), net: amount, tax: amount }).strict();
export type AccountingLine = z.infer<typeof accountingLineSchema>;
export const accountingMoneySchema = z.object({ line: nameOfLine, account: remoteId, amount }).strict();
export type AccountingMoney = z.infer<typeof accountingMoneySchema>;

export const accountingDocumentSchema = z
  .object({
    kind: z.enum(ACCOUNTING_DOCUMENT_KINDS),
    number: documentNumber,
    day,
    due: day.nullable(),
    currency,
    /** How many decimals the currency has, so a minor unit can be written as the service wants it. */
    decimals: z.number().int().min(0).max(4),
    /**
     * Who the document is made out to. An invoice and a credit note always say
     * it. Null: a day's takings, which name nobody; or a payment or a refund
     * whose customer was removed since. So a null never says that something is a
     * day's takings: `kind` does. The customer of a payment or a refund is the
     * one of the document it belongs to (`on`), and it is never booked to daily
     * sales for want of a name.
     */
    party: accountingPartySchema.nullable(),
    /**
     * The books' own id of what this belongs to. Of a credit and of a payment:
     * the invoice. Of a refund: the payment that is given back where that one
     * was sent, else the invoice; or a credit note. The id does not say which,
     * so a provider that needs to know looks it up.
     */
    on: remoteId.nullable(),
    lines: z.array(accountingLineSchema).max(500),
    /**
     * How it was paid, account by account. A day has both sides: `lines` is
     * what was sold, `money` where it went, and they come to the same total.
     * A deposit for later is money on one account and minus the same on
     * another, with no line at all; or, where its tax is due when it is paid,
     * money and a line with that tax, turned round on the day of the sale.
     */
    money: z.array(accountingMoneySchema).max(50),
    net: amount,
    tax: amount,
    total: amount,
  })
  .strict();
export type AccountingDocument = z.infer<typeof accountingDocumentSchema>;

/** A document as the books hold it. */
export const heldDocumentSchema = z
  .object({
    id: remoteId,
    kind: z.enum(ACCOUNTING_DOCUMENT_KINDS),
    number: documentNumber,
    day,
    currency,
    /**
     * Of a day's takings: what its sales side comes to, whatever the service
     * shows. One that writes both sides into one document sees zero there.
     */
    total: amount,
    /** Null: the service does not say (a payment has none). */
    tax: amount.nullable(),
    state: z.enum(['live', 'void']),
    /** The mark it was made with. Null: it carries none, so a person or another tool made it. */
    mark: z.string().min(1).max(64).nullable(),
    /** The customer's name there. Compared in memory by the core, and never stored. */
    party: z.string().min(1).max(512).nullable(),
    /** The service's own version of it, which the core only compares. */
    version: z.string().min(1).max(191).nullable(),
  })
  .strict();
export type HeldDocument = z.infer<typeof heldDocumentSchema>;

export const findAnswerSchema = z.object({ found: z.array(heldDocumentSchema).max(500) }).strict();
export type FindAnswer = z.infer<typeof findAnswerSchema>;
export const putAnswerSchema = z.object({ saved: heldDocumentSchema }).strict();
export type PutAnswer = z.infer<typeof putAnswerSchema>;
export const readAnswerSchema = z.object({ documents: z.array(heldDocumentSchema).max(100) }).strict();
export type ReadAnswer = z.infer<typeof readAnswerSchema>;
export const markedAnswerSchema = z.object({ documents: z.array(heldDocumentSchema).max(ACCOUNTING_MARKED_MAX) }).strict();
export type MarkedAnswer = z.infer<typeof markedAnswerSchema>;

export interface FindInput {
  company: string;
  kind: AccountingDocumentKind;
  /** At most {@link AccountingTraits.batch}. */
  numbers: readonly string[];
  /**
   * True only where a create of this one number was asked for and its answer
   * never came: the sender still waits for it, or the look before this one
   * found a document with this one's mark that the sender knew nothing of.
   * The provider may then finish what belongs to that create (set a credit
   * note against its invoice), and makes no second document; it may be asked
   * so more than once. Left out in every other look, which writes nothing at all.
   */
  afterPut?: boolean;
}

export interface PutInput {
  company: string;
  /** Kept on the document and given back by every read. The same for the same sale, for ever. */
  mark: string;
  /**
   * The service's own protection against a quick second try: the same for the
   * same content while no answer came. After a refusal, and once a person has
   * put something right, it is another one. At most 80 characters.
   */
  repeatKey: string;
  document: AccountingDocument;
}

export interface ReadInput {
  company: string;
  /** At most {@link AccountingTraits.batch}. */
  documents: readonly { kind: AccountingDocumentKind; id: string }[];
}

/** A page of the service: https, with no sign-in in it. */
export const accountingLinkSchema = z
  .string()
  .max(500)
  .refine((text) => {
    const url = URL.canParse(text) ? new URL(text) : null;
    return url !== null && url.protocol === 'https:' && url.username === '' && url.password === '';
  });

export interface LinkInput {
  company: string;
  kind: AccountingDocumentKind;
  id: string;
}

export interface MarkedInput {
  company: string;
  /** What the marks begin with. */
  mark: string;
  /** A moment, in UTC (`2026-03-14T08:00:00.000Z`). */
  since: string;
}

/** One bookkeeping service, for one account and one operation. */
export interface AccountingProvider {
  readonly key: string;
  readonly traits: AccountingTraits;
  /** The companies this sign-in can reach. */
  companies(): Promise<AccountingAnswer<CompaniesAnswer>>;
  accounts(input: { company: string }): Promise<AccountingAnswer<AccountsAnswer>>;
  taxCodes(input: { company: string }): Promise<AccountingAnswer<TaxCodesAnswer>>;
  closedUntil(input: { company: string }): Promise<AccountingAnswer<ClosedUntilAnswer>>;
  /** Every document of a kind under these numbers, the void ones and the doubles too. A read that could not finish is an error. Reads only, unless {@link FindInput.afterPut}. */
  find(input: FindInput): Promise<AccountingAnswer<FindAnswer>>;
  /** Creates one document. Never changes one. */
  put(input: PutInput): Promise<AccountingAnswer<PutAnswer>>;
  /** The documents that are still there; a missing one is left out of the answer. */
  read(input: ReadInput): Promise<AccountingAnswer<ReadAnswer>>;
  /**
   * Every document of every kind whose mark begins so and that was made since
   * then, void ones too where the service still lists them. A service that cannot search by mark lists what
   * was made or changed since, and the provider picks out the marks; ones that
   * are older and were only changed since may be among them. A list that could
   * not be read to its end is an error, never a short answer. Asked only where
   * {@link AccountingTraits.findsMarked}.
   */
  marked(input: MarkedInput): Promise<AccountingAnswer<MarkedAnswer>>;
  /**
   * The page of this document in the service, for a person to open: made from
   * its id, with no call. Null, or no such word at all: there is none.
   */
  link?(input: LinkInput): string | null;
}

/** What a factory is handed. */
export interface AccountingProviderInput {
  /** Adds the sign-in, on the hosts the manifest declares, and refuses once the operation is over. */
  http: (input: string | URL, init?: RequestInit) => Promise<Response>;
  /** Who signed in, as the service named them. For some services this is the company itself. */
  subject: string;
  /** Ends when the core stops waiting for this operation. */
  signal: AbortSignal;
}

export type CreateAccountingProvider = (input: AccountingProviderInput) => AccountingProvider;

export const DOCUMENT_PROBLEMS = [
  'shape',
  'lines-do-not-add-up',
  'total-does-not-add-up',
  'money-does-not-add-up',
  'no-lines',
  'no-money',
  'money-not-wanted',
  'no-party',
  'no-target',
  'target-not-wanted',
  'negative',
] as const;
export type DocumentProblem = (typeof DOCUMENT_PROBLEMS)[number];

const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0);

/**
 * What is wrong with a document's own figures. Empty: it may be sent. Asked
 * before every create, whoever built the document, because a day that does not
 * add up would sit in somebody's tax return.
 */
export function documentProblems(document: AccountingDocument): DocumentProblem[] {
  if (!accountingDocumentSchema.safeParse(document).success) return ['shape'];
  const { kind, lines, money, net, tax, total, on, party } = document;
  const found: DocumentProblem[] = [];
  if (net + tax !== total) found.push('total-does-not-add-up');
  const moves = kind === 'payment' || kind === 'refund';
  if (moves) {
    // Money alone: it carries no sale and no tax of its own.
    if (lines.length > 0 || tax !== 0) found.push('lines-do-not-add-up');
    if (on === null) found.push('no-target');
  } else {
    // A day may have moved money and sold nothing.
    if (lines.length === 0 && (kind !== 'takings' || money.length === 0)) found.push('no-lines');
    else if (sum(lines.map((one) => one.net)) !== net || sum(lines.map((one) => one.tax)) !== tax) found.push('lines-do-not-add-up');
    if (on !== null && kind !== 'credit') found.push('target-not-wanted');
  }
  if (moves || kind === 'takings') {
    // Sales and what was given back for others may come to nothing, with no money moved.
    if (money.length === 0 && (moves || total !== 0)) found.push('no-money');
    else if (sum(money.map((one) => one.amount)) !== total) found.push('money-does-not-add-up');
  } else {
    if (money.length > 0) found.push('money-not-wanted');
    if (party === null) found.push('no-party');
  }
  // Only a day may end below nothing: more was given back than taken.
  if (kind !== 'takings' && total < 0) found.push('negative');
  return found;
}

/** The schema of each call's answer, for the core's guard and the conformance kit. */
export const ACCOUNTING_ANSWER_SCHEMAS = {
  companies: companiesAnswerSchema,
  accounts: accountsAnswerSchema,
  taxCodes: taxCodesAnswerSchema,
  closedUntil: closedUntilAnswerSchema,
  find: findAnswerSchema,
  put: putAnswerSchema,
  read: readAnswerSchema,
  marked: markedAnswerSchema,
} as const;
export type AccountingCall = keyof typeof ACCOUNTING_ANSWER_SCHEMAS;

/** The least a service could do: what traits that cannot be read are taken for. */
const LEAST_TRAITS: AccountingTraits = { numberMax: 20, batch: 1, readsClosed: false, settleMs: 3_600_000, zeroTakings: false, findsMarked: false };

/**
 * A provider whose every question and answer is checked. A document that does
 * not add up never leaves; an answer nobody asked for is not believed; and a
 * `ref` that was not in the document is dropped, so no text of the service
 * gets through.
 */
export function guardAccountingProvider(inner: AccountingProvider, log?: (message: string, fields: Record<string, unknown>) => void): AccountingProvider {
  const outside = (call: AccountingCall): AccountingError => {
    log?.('accounting provider answered outside its contract', { key: inner.key, call });
    return accountingError('UNAVAILABLE');
  };
  async function checked<T>(call: AccountingCall, run: () => Promise<unknown>, refs: ReadonlySet<string> = new Set(), fits: (answer: T) => boolean = () => true): Promise<AccountingAnswer<T>> {
    let answer: unknown;
    try {
      answer = await run();
    } catch {
      log?.('accounting provider call threw', { key: inner.key, call });
      return accountingError('UNAVAILABLE');
    }
    if (isAccountingError(answer)) {
      const parsed = accountingErrorSchema.safeParse(answer);
      if (!parsed.success) return outside(call);
      const { accountingError: code, retryAfterMs, part, ref } = parsed.data;
      return {
        accountingError: code,
        ...(retryAfterMs === undefined ? {} : { retryAfterMs }),
        ...(part === undefined ? {} : { part }),
        ...(ref === undefined || !refs.has(ref) ? {} : { ref }),
      };
    }
    const parsed = ACCOUNTING_ANSWER_SCHEMAS[call].safeParse(answer);
    if (!parsed.success || !fits(parsed.data as T)) return outside(call);
    return parsed.data as T;
  }
  const read = accountingTraitsSchema.safeParse(inner.traits);
  const traits = read.success ? read.data : LEAST_TRAITS;
  return {
    key: inner.key,
    traits,
    companies: () => checked('companies', () => inner.companies()),
    accounts: (input) => checked('accounts', () => inner.accounts(input)),
    taxCodes: (input) => checked('taxCodes', () => inner.taxCodes(input)),
    closedUntil: (input) => checked('closedUntil', () => inner.closedUntil(input)),
    async find(input) {
      if (input.numbers.length === 0) return { found: [] };
      if (input.numbers.length > traits.batch) return accountingError('REFUSED');
      const asked = new Set(input.numbers);
      return checked<FindAnswer>('find', () => inner.find(input), undefined, (answer) => answer.found.every((one) => one.kind === input.kind && asked.has(one.number)));
    },
    async put(input) {
      const { document } = input;
      if (document.kind === 'takings' && document.total === 0 && !traits.zeroTakings) return accountingError('REFUSED');
      if (documentProblems(document).length > 0 || document.number.length > traits.numberMax || !accountingMarkSchema.safeParse(input.mark).success) return accountingError('REFUSED');
      const refs = new Set([...document.lines.flatMap((one) => [one.account, ...(one.taxCode === null ? [] : [one.taxCode])]), ...document.money.map((one) => one.account)]);
      return checked<PutAnswer>('put', () => inner.put(input), refs);
    },
    async read(input) {
      if (input.documents.length === 0) return { documents: [] };
      if (input.documents.length > traits.batch) return accountingError('REFUSED');
      const asked = new Set(input.documents.map((one) => `${one.kind}:${one.id}`));
      return checked<ReadAnswer>('read', () => inner.read(input), undefined, (answer) => answer.documents.every((one) => asked.has(`${one.kind}:${one.id}`)));
    },
    async marked(input) {
      if (!traits.findsMarked || !accountingMarkStartSchema.safeParse(input.mark).success) return accountingError('REFUSED');
      return checked<MarkedAnswer>('marked', () => inner.marked(input), undefined, (answer) => answer.documents.every((one) => one.mark?.startsWith(input.mark) === true));
    },
    // Only a way to look: whatever is wrong with it, the document is what counts.
    link(input) {
      try {
        const link = accountingLinkSchema.safeParse(inner.link?.(input) ?? null);
        return link.success ? link.data : null;
      } catch {
        return null;
      }
    },
  };
}
