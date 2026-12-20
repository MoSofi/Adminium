// SPDX-License-Identifier: MIT
/**
 * Manifest builders for an app's withdrawal function and the legal parts of
 * its e-mails, as plain data an Adminium app manifest takes (engine 0.3.83 and
 * later: `everySurface` is that release's word). Each returns a fresh object,
 * so an app may spread it and add to it.
 *
 *   - `withdrawalsTable()`: the `withdrawals` table, one row per declaration,
 *     kept as typed and kept for the contract's time (`keep: contract`);
 *   - `withdrawEntry()`: the public POST behind "Cancel a contract": anyone,
 *     signed in or not, on every customer surface, behind the human check, no
 *     lookup of the order, with caps per address, per visitor and per hour;
 *   - `withdrawalPeopleCopies()`: the table's name and address as a person's
 *     copies, so a privacy request finds, downloads and erases them (erase
 *     keeps the row the law keeps, and says so);
 *   - `receiptProducer()`, `receiptTemplate()`: the receipt, sent at once to
 *     the address typed, carrying no link (it goes even where a surface is
 *     closed, as a mail whose link cannot open is never sent), capped per
 *     install per day (engine 0.3.86 and later, or `dailyCap: null`);
 *   - `legalEmailParts()`: what a contract's confirmation carries below it;
 *   - `euSettingsColumns()`, `legalTextColumns()`: the settings' columns.
 *
 * Product research, not legal advice.
 */
import { euOnFormula, EU_COLUMNS, type EuColumns } from './eu.js';
import { LEGAL_EMAIL_WORDS, type LegalEmailWords } from './email-words.js';
import { NO_WITHDRAWAL, type NoWithdrawalReason } from './lines.js';
import { LOCALES, type Locale } from './locales.js';
import { LANGUAGE_NAMES, labels, type Labels } from './manifest-words.js';
import { WITHDRAW_FIELDS, WITHDRAW_SCOPES } from './withdraw-form.js';

export { labels, LANGUAGE_NAMES, type LabelKey, type Labels } from './manifest-words.js';

/** A column as an app manifest declares it. */
export interface Column {
  ref: string;
  type: 'int' | 'text' | 'bool' | 'enum' | 'timestamptz' | 'fk';
  role?: 'pk';
  semantic?: 'name' | 'email';
  nullable?: true;
  enum?: string[];
  references?: string;
  default?: string | number | boolean;
  maxLength?: number;
  unique?: true;
  rules?: Record<string, unknown>;
  label?: Labels;
}

/** A table as an app manifest declares it. */
export interface Table {
  ref: string;
  label: Labels;
  labelPlural: Labels;
  keyField: string;
  keep: { law: 'contract' };
  columns: Column[];
}

/** The table's name. */
export const WITHDRAWALS = 'withdrawals';

/** What staff may change on a declaration: the order it is about, the check that takes it off the list, a note. */
export const WITHDRAWAL_STAFF_WRITABLE = ['order_id', 'checked', 'staff_note'] as const;

/** The prefix of a declaration's reference (`WD-1001`). */
export const WITHDRAWAL_PREFIX = 'WD-';

const opt = { nullable: true } as const;
const onChecked = { column: 'checked', values: [true] };

export interface WithdrawalsTableOptions {
  /** The table's name, for an app that keeps a `withdrawals` table of its own (a purchase's, with its refund). Default `withdrawals`. */
  ref?: string;
  /** The table a declaration is linked to by staff, or null for an app whose staff link nothing. Default `orders`. */
  orders?: string | null;
  /** Words in place of the defaults, for an app whose contracts are not orders (a booking or a purchase). */
  labels?: Partial<Record<'orderRef' | 'all' | 'some' | 'which' | 'order', Labels>>;
}

/**
 * "Cancel a contract" (§ 356a BGB): what the customer typed, as typed, and
 * when Adminium received it. Nothing is looked up: every declaration gets the
 * same answer and the same receipt, and staff link it to an order and mark it
 * checked. The order row is never written from here. Its first reference is
 * `WD-1001`, numbered without gaps.
 */
export function withdrawalsTable(options: WithdrawalsTableOptions = {}): Table {
  const orders = options.orders === undefined ? 'orders' : options.orders;
  const word = (key: 'orderRef' | 'all' | 'some' | 'which' | 'order'): Labels => options.labels?.[key] ?? labels(key);
  const { name, order_ref, which, email } = WITHDRAW_FIELDS;
  const columns: Column[] = [
    { ref: 'id', type: 'int', role: 'pk' },
    { ref: 'number_seq', type: 'int', ...opt, label: labels('numberSeq'), rules: { sequence: { gapless: true, start: 1001 } } },
    { ref: 'number', type: 'text', maxLength: 16, ...opt, unique: true, label: labels('reference'), rules: { format: { from: 'number_seq', prefix: WITHDRAWAL_PREFIX } } },
    // What was typed, kept as typed.
    { ref: 'name', type: 'text', maxLength: name.max, semantic: 'name', label: labels('name') },
    // Few digits: what is typed is quoted in a receipt to any address, so it never carries a phone number.
    { ref: 'order_ref', type: 'text', maxLength: order_ref.max, label: word('orderRef'), rules: { personal: false, plainText: { digits: order_ref.digits, max: order_ref.max } } },
    {
      ref: 'scope',
      type: 'enum',
      enum: [...WITHDRAW_SCOPES],
      default: 'all',
      label: labels('scope'),
      rules: { enumLabels: { labels: { all: word('all'), some: word('some') } } },
    },
    { ref: 'which', type: 'text', maxLength: which.max, ...opt, label: word('which'), rules: { personal: false, plainText: { digits: which.digits, max: which.max } } },
    { ref: 'email', type: 'text', maxLength: email.max, semantic: 'email', label: labels('email'), rules: { normalize: 'email', validation: { format: 'email' } } },
    {
      ref: 'language',
      type: 'text',
      maxLength: 16,
      ...opt,
      label: labels('language'),
      rules: { options: { values: LOCALES.map((value) => ({ value, label: LANGUAGE_NAMES[value] })) } },
    },
    // The customer surface it came from.
    { ref: 'surface', type: 'text', maxLength: 40, ...opt, label: labels('surface'), rules: { personal: false } },
    { ref: 'client_key', type: 'text', maxLength: 64, ...opt, unique: true, label: labels('retryKey') },
    // Stamped by Adminium, never the browser's clock.
    { ref: 'received_at', type: 'timestamptz', ...opt, label: labels('receivedAt'), rules: { stamp: { set: 'now', on: 'create' } } },
    // The staff's side: the order it is about, and the check that takes it off the list.
    ...(orders === null ? [] : [{ ref: 'order_id', type: 'fk', references: orders, ...opt, label: word('order') } satisfies Column]),
    { ref: 'checked', type: 'bool', default: false, label: labels('checked') },
    { ref: 'checked_at', type: 'timestamptz', ...opt, label: labels('checkedAt'), rules: { stamp: { set: 'now', on: onChecked } } },
    { ref: 'checked_by', type: 'text', maxLength: 80, ...opt, label: labels('checkedBy'), rules: { stamp: { set: 'user-name', on: onChecked } } },
    { ref: 'staff_note', type: 'text', maxLength: 500, ...opt, label: labels('staffNote') },
  ];
  return { ref: options.ref ?? WITHDRAWALS, keep: { law: 'contract' }, label: labels('cancellation'), labelPlural: labels('cancellations'), keyField: 'number', columns };
}

/** The caps on "Cancel a contract". Defaults: 2 a day per address, 3 an hour per visitor, 30 an hour per install. */
export interface WithdrawCaps {
  /** Declarations a day per e-mail address typed. */
  perAddressDay?: number;
  /** Declarations an hour from one visitor. */
  perIpHour?: number;
  /** Declarations an hour through the install's customer key: what bounds the receipts sent a day (24 times it). */
  perKeyHour?: number;
  /** The declarations' table, when it is not `withdrawals` (`withdrawalsTable({ ref })`). */
  table?: string;
}

export const WITHDRAW_CAPS: Required<Omit<WithdrawCaps, 'table'>> = { perAddressDay: 2, perIpHour: 3, perKeyHour: 30 };

/**
 * The public entry behind "Cancel a contract": anyone, signed in or not,
 * open on every customer surface (a closed one and a members-only one too:
 * § 356a asks for no sign-in). Behind the human check; nothing is read back
 * but the reference and the time, so the answer is the same whether an order
 * of that number exists or not.
 */
export function withdrawEntry(caps: WithdrawCaps = {}): Record<string, unknown> {
  const { perAddressDay, perIpHour, perKeyHour } = { ...WITHDRAW_CAPS, ...caps };
  return {
    table: caps.table ?? WITHDRAWALS,
    methods: ['POST'],
    humanCheck: true,
    everySurface: true,
    select: ['id', 'number', 'scope', 'received_at'],
    writable: ['name', 'order_ref', 'scope', 'which', 'email', 'language', 'client_key'],
    requires: ['name', 'order_ref', 'scope', 'email'],
    anonymous: { perValue: { columns: ['email'], n: perAddressDay }, perIpHour, perKeyHour, plainText: ['name'] },
    clientKey: 'client_key',
  };
}

/**
 * The declaration's name and address as copies of a person, to spread into
 * the app's `people[0].copies`. Found by the address they hold (no link: a
 * declaration names nobody's account), downloaded with the person's data, and
 * on erase kept with the row, which the law keeps for the contract's time.
 */
export function withdrawalPeopleCopies(table: string = WITHDRAWALS): Record<string, unknown>[] {
  return [
    { table, column: 'name', holds: 'name' },
    { table, column: 'email', holds: 'email' },
  ];
}

/** The outbox kind of the receipt, and the outbox's link column to the declaration. */
export const RECEIPT_KIND = 'withdrawal-receipt';
export const RECEIPT_LINK = 'withdrawal_id';

/** The outbox table's column that links a message to its declaration. */
export function receiptLinkColumn(table: string = WITHDRAWALS): Column {
  return { ref: RECEIPT_LINK, type: 'fk', references: table, ...opt, label: labels('cancellation') };
}

/** Receipts a day an install sends at most by default; past it a receipt waits, held, until staff release it. */
export const RECEIPT_DAILY_CAP = 50;

/** The first Adminium that reads a producer's `dailyCap`: an app using the cap sets `minAdminiumVersion` to it or later. */
export const RECEIPT_CAP_FLOOR = '0.3.86';

export interface ReceiptProducerOptions {
  /** The outbox kind. Default `withdrawal-receipt`. */
  kind?: string;
  /**
   * Receipts a day per install, 1 to 10000 (default {@link RECEIPT_DAILY_CAP}); `null` leaves the
   * cap out, for an app whose `minAdminiumVersion` is older than {@link RECEIPT_CAP_FLOOR}.
   */
  dailyCap?: number | null;
  /** The declarations' table, when it is not `withdrawals` (`withdrawalsTable({ ref })`). */
  table?: string;
}

/**
 * The producer that queues the receipt: at once, on every declaration, to the
 * address typed, in the language the form was in. The same mail whether an
 * order of that number exists or not. The outbox's `links` names it as
 * `withdrawal: "withdrawal_id"`.
 *
 * At most {@link RECEIPT_DAILY_CAP} a day per install: one past it is stored,
 * held, and waits for staff to release it (the outbox's status column offers
 * `held`; the customer is answered the same). The cap is read by Adminium
 * {@link RECEIPT_CAP_FLOOR} and later; `dailyCap: null` leaves it out.
 * A plain string is the kind, as before.
 */
export function receiptProducer(options: string | ReceiptProducerOptions = {}): Record<string, unknown> {
  const { kind = RECEIPT_KIND, dailyCap = RECEIPT_DAILY_CAP, table = WITHDRAWALS } = typeof options === 'string' ? { kind: options } : options;
  return {
    kind,
    link: RECEIPT_LINK,
    onCreate: { table },
    recipient: { column: 'email', name: 'name', language: 'language' },
    ...(dailyCap === null ? {} : { dailyCap }),
  };
}

/** An e-mail block as a template carries it. */
export interface EmailBlock {
  block: string;
  id: string;
  data: Record<string, unknown>;
  /** Sent only while this variable holds a value (`onlyVersioned`). */
  showWhen?: { var: string };
}

/** Shown only while the variable holds something. */
const only = (block: EmailBlock, onlyWith: string): EmailBlock => ({ ...block, data: { ...block.data, onlyWith } });
const text = (id: string, ...paras: string[]): EmailBlock => ({ block: 'email.text', id, data: { paras } });
const heading = (id: string, words: string, level?: 2): EmailBlock => ({ block: 'email.heading', id, data: { text: words, ...(level === undefined ? {} : { level }) } });

/**
 * The business behind the e-mail, as outbox variables (or plain words): its
 * name, address and e-mail. Today each app's settings row holds them; once the
 * engine keeps a business identity per install, these name its variables.
 */
export interface IdentityVars {
  name: string;
  address: string;
  email: string;
}

/** The reference apps' settings row: the app's name, its address column and its e-mail column. */
export const PRACTICE_IDENTITY: IdentityVars = { name: '{{appName}}', address: '{{practice.address|}}', email: '{{practice.email|}}' };

const fill = (words: string, identity: IdentityVars): string => words.split('{business}').join(identity.name);
const traderOf = (identity: IdentityVars): string => [identity.name, identity.address, identity.email].filter((part) => part.trim() !== '').join(', ');

export interface ReceiptTemplateOptions {
  /** The template's key: `<app key>-withdrawal-receipt`. */
  key: string;
  identity?: IdentityVars;
  /** The mail's footer, per language. */
  footer?: Partial<Record<Locale, string>>;
  /** The row naming what was typed as the order number (a booking's, say), per language. */
  orderNumber?: Partial<Record<Locale, string>>;
}

/**
 * The receipt's template in every language: what was sent, as it was typed,
 * and when it was received. It carries no link at all, so a closed surface
 * never stops it.
 */
export function receiptTemplate(options: ReceiptTemplateOptions): Record<string, unknown> {
  const identity = options.identity ?? PRACTICE_IDENTITY;
  const locales = Object.fromEntries(
    LOCALES.map((locale) => {
      const w: LegalEmailWords = LEGAL_EMAIL_WORDS[locale];
      const blocks: EmailBlock[] = [
        heading('heading', w.receipt.heading),
        text('body', ...w.receipt.paras),
        {
          block: 'email.tax-breakdown',
          id: 'declared',
          data: {
            lines: [
              { label: w.reference, amount: '{{withdrawal.number}}' },
              { label: w.name, amount: '{{recipient.name}}' },
              { label: options.orderNumber?.[locale] ?? w.orderNumber, amount: '{{withdrawal.order_ref}}' },
              { label: w.cancelling, amount: '{{withdrawal.scope.label}}' },
              { label: w.received, amount: '{{withdrawal.received_at}}' },
            ],
          },
        },
        { block: 'email.quote', id: 'which', data: { text: '{{withdrawal.which}}', onlyWith: 'withdrawal.which' } },
        text('after', ...w.receipt.after.map((para) => fill(para, identity))),
        text('why', fill(w.whyWithdrawal, identity)),
      ];
      const footer = options.footer?.[locale];
      return [locale, { subject: w.receipt.subject, preheader: w.receipt.preheader, blocks, ...(footer === undefined ? {} : { footer }) }];
    }),
  );
  const vars = new Set<string>();
  for (const [, name] of JSON.stringify(locales).matchAll(/\{\{([A-Za-z_.]+)[|}]/g)) vars.add(name!);
  return {
    key: options.key,
    name: Object.fromEntries(LOCALES.map((locale) => [locale, LEGAL_EMAIL_WORDS[locale].receipt.name])),
    vars: [...vars].sort(),
    locales,
  };
}

/** Where a confirmation reads the texts the contract was made under, as outbox variables (without braces). */
export interface LegalSource {
  /** The terms: those of the version the order accepted, or the current ones. */
  terms: string;
  /** The withdrawal information, likewise. */
  withdrawalInfo: string;
  /** A variable set while the EU parts show. */
  euOn: string;
  /**
   * A variable set only for an order placed under a version (its number),
   * for `onlyVersioned: true`. `versionSource` names it; the settings have none.
   */
  version?: string;
}

/** The current texts, from the settings row. */
export const SETTINGS_SOURCE: LegalSource = { terms: 'practice.terms', withdrawalInfo: 'practice.withdrawal_info', euOn: 'practice.eu_on' };

/** The texts of the version the order accepted, through its link (`legal_version_id` → `order.legal_version`). */
export function versionSource(link = 'order.legal_version', euOn = 'practice.eu_on'): LegalSource {
  return { terms: `${link}.terms`, withdrawalInfo: `${link}.withdrawal_info`, euOn, version: `${link}.version` };
}

export interface LegalEmailOptions {
  identity?: IdentityVars;
  /**
   * The contract carries no right of withdrawal (a stay on set dates, food for
   * a set time): the mail says so in place of the withdrawal information and
   * the model form.
   */
  noWithdrawal?: NoWithdrawalReason;
  /**
   * `"none"`: the contract is one the right of withdrawal does not cover at
   * all (a medical treatment): the mail carries no withdrawal parts and no
   * exception line, only the terms. The app says what it must in its own
   * words. Wins over `noWithdrawal`.
   */
  withdrawal?: 'none';
  /**
   * No-withdrawal lines said above the withdrawal parts while the EU parts
   * show, for a shop whose orders may hold such a piece (made to the
   * customer's design) beside items that carry the right.
   */
  lines?: NoWithdrawalReason[];
  /**
   * Every block is sent only to an order placed under a version of the texts
   * (`showWhen` on that variable): an order from before the shop kept its
   * texts with Adminium gets none of them, rather than a withdrawal heading
   * over "not written yet". `true` reads the source's own `version`
   * (`versionSource`); a string names the variable (`order.legal.version`).
   */
  onlyVersioned?: true | string;
}

/**
 * The line under a confirmation's heading while the EU parts show: keep this
 * mail, it holds the contract.
 */
export function legalEmailIntro(source: LegalSource, locale: Locale, options: Pick<LegalEmailOptions, 'noWithdrawal' | 'withdrawal' | 'onlyVersioned'> = {}): EmailBlock {
  const w = LEGAL_EMAIL_WORDS[locale];
  const withdrawing = options.noWithdrawal === undefined && options.withdrawal !== 'none';
  return versioned(source, options)(only(text('keep-it', withdrawing ? w.keepIt : w.keepItNoWithdrawal), source.euOn));
}

/** The blocks tied to the order's version, when asked: each sent only while that variable holds one. */
function versioned(source: LegalSource, options: Pick<LegalEmailOptions, 'onlyVersioned'>): (block: EmailBlock) => EmailBlock {
  const asked = options.onlyVersioned;
  if (asked === undefined) return (block) => block;
  const name = asked === true ? source.version : asked;
  if (name === undefined) throw new Error('onlyVersioned: true needs a source that names the version (versionSource)');
  if (!/^[A-Za-z0-9_.-]{1,120}$/.test(name)) throw new Error(`onlyVersioned: "${name}" is no variable name`);
  return (block) => ({ ...block, showWhen: { var: name } });
}

/**
 * What a contract's confirmation carries below it, in one language: the terms
 * (left out while there are none); and while the EU parts show, the lines
 * asked for, then either the no-withdrawal line or the withdrawal information
 * (a placeholder line while it is empty) and the EU's model withdrawal form
 * with the business's name, address and e-mail on its first line.
 */
export function legalEmailParts(source: LegalSource, locale: Locale, options: LegalEmailOptions = {}): EmailBlock[] {
  const tie = versioned(source, options);
  return partsOf(source, locale, options).map(tie);
}

function partsOf(source: LegalSource, locale: Locale, options: LegalEmailOptions): EmailBlock[] {
  const w = LEGAL_EMAIL_WORDS[locale];
  const identity = options.identity ?? PRACTICE_IDENTITY;
  const eu = (block: EmailBlock) => only(block, source.euOn);
  const blocks: EmailBlock[] = (options.lines ?? []).map((reason) => eu(text(`no-withdrawal-${reason}`, NO_WITHDRAWAL[locale][reason])));
  blocks.push(only(heading('terms-title', w.termsTitle, 2), source.terms), only(text('terms', `{{${source.terms}}}`), source.terms));
  if (options.withdrawal === 'none') return blocks;
  if (options.noWithdrawal !== undefined) {
    blocks.push(eu(text('no-withdrawal', NO_WITHDRAWAL[locale][options.noWithdrawal])));
    return blocks;
  }
  const form = w.form;
  blocks.push(
    eu(heading('withdraw-title', w.withdrawTitle, 2)),
    eu(text('withdraw', `{{${source.withdrawalInfo}|${w.notWritten}}}`)),
    eu(heading('form-title', form.title, 2)),
    eu(text('form', form.intro, form.to.replace('{to}', traderOf(identity)), ...form.lines, form.note)),
  );
  return blocks;
}

export interface EuSettingsOptions {
  /**
   * `false`: the owner's switch is no until they say yes (not nullable, default
   * no), so the EU parts stay off for a business that has not answered. Left
   * out: nullable, and an empty switch follows the country, as before.
   */
  default?: false;
}

/**
 * The settings' EU columns: the owner's yes or no, and `eu_on`, worked out
 * by Adminium on every write of the row (1 while the EU parts show, empty
 * while they do not). The app keeps its country column itself, as a nullable
 * two-letter code; `columns.country: null` for an app that keeps none.
 */
export function euSettingsColumns(columns: EuColumns = EU_COLUMNS, options: EuSettingsOptions = {}): Column[] {
  const owner: Column = options.default === false ? { ref: columns.switch, type: 'bool', default: false, label: labels('sellsEu') } : { ref: columns.switch, type: 'bool', ...opt, label: labels('sellsEu') };
  return [
    owner,
    { ref: 'eu_on', type: 'int', ...opt, label: labels('euOn'), rules: { personal: false, formula: euOnFormula(columns) } },
  ];
}

/**
 * The business's four legal texts as settings columns, for an app that keeps
 * them itself until Adminium keeps them per install. Unbounded text, each
 * empty until written: an empty text is a placeholder its owner fills.
 */
export function legalTextColumns(): Column[] {
  return [
    { ref: 'legal_notice', type: 'text', ...opt, label: labels('legalNotice') },
    { ref: 'terms', type: 'text', ...opt, label: labels('terms') },
    { ref: 'privacy', type: 'text', ...opt, label: labels('privacy') },
    { ref: 'withdrawal_info', type: 'text', ...opt, label: labels('withdrawalInfo') },
  ];
}
