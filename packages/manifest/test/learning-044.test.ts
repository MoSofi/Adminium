// SPDX-License-Identifier: MIT
/**
 * The 0.4.4 words, as the manifest reads them, each written well and each
 * written wrongly: a formula comparing two columns of its row (`formula.same`)
 * and the `eq` that read a column's name as text; whether a staff member has a
 * second factor (`column.secondFactor`); and a buyer's withdrawal from a
 * purchase, made online (`payments.withdraw`).
 */
import { describe, expect, it } from 'vitest';

import { evaluateFormula, installFloorWords, validateManifest, WORD_FLOORS } from '../src/index.js';
import { holds } from '../src/formula.js';

type Doc = Record<string, unknown>;
const id = { ref: 'id', type: 'int', role: 'pk' };

function app(tables: Doc[], more: Doc = {}): Doc {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'shop',
    name: 'Shop',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'd', fallback: 'd' },
    categories: ['crm'],
    compatibility: { minAdminiumVersion: '0.4.4' },
    requiredSchema: { prefixed: true, tables },
    pages: [{ ref: 'overview', template: 'page-dashboard', title: { key: 't', fallback: 'Overview' }, nav: { group: 'shop', icon: 'home', order: 1 } }],
    frontends: [{ side: 'staff', kind: 'spa' }],
    ...more,
  };
}
const said = (doc: Doc): string[] => {
  const result = validateManifest(doc);
  return result.ok ? [] : result.issues.map((issue) => `${issue.path}: ${issue.message}`);
};
const words = (doc: Doc) => installFloorWords(doc as never).map((found) => `${found.word} ${found.path}`);

// ── formula.same ────────────────────────────────────────────────────────────

const sales = (formula: unknown): Doc[] => [
  { ref: 'people', columns: [id] },
  {
    ref: 'sales',
    columns: [
      id,
      { ref: 'buyer_id', type: 'fk', references: 'people', nullable: true },
      { ref: 'referrer_id', type: 'fk', references: 'people', nullable: true },
      { ref: 'count', type: 'int', nullable: true },
      { ref: 'target', type: 'int', nullable: true },
      { ref: 'note', type: 'text', maxLength: 40, nullable: true },
      { ref: 'state', type: 'enum', enum: ['open', 'target'], default: 'open' },
      { ref: 'f', type: 'int', default: 0, rules: { formula } },
    ],
  },
];
const at = 'requiredSchema.tables.1.columns.7.rules.formula';

describe('a formula comparing two columns of its row', () => {
  it('compares two links, or two numbers, from 0.4.4', () => {
    const doc = app(sales({ if: [{ same: ['buyer_id', 'referrer_id'] }, 1, 0] }));
    expect(said(doc)).toEqual([]);
    expect(WORD_FLOORS['formula.same']).toBe('0.4.4');
    expect(words(doc)).toContain(`formula.same ${at}`);
    expect(said(app(sales({ if: [{ and: [{ same: ['count', 'target'] }, { isNull: 'note' }] }, 1, 0] })))).toEqual([]);
  });

  it('refuses one column twice, and one the row does not have', () => {
    expect(said(app(sales({ if: [{ same: ['count', 'count'] }, 1, 0] })))).toContainEqual(`${at}: "same" compares two different columns`);
    expect(said(app(sales({ if: [{ same: ['count', 'gone'] }, 1, 0] })))).toContainEqual(`${at}: the table has no column "gone"`);
  });

  it('is never the same with an empty side, and compares numbers by value and text as it is', () => {
    const same = { same: ['a', 'b'] as [string, string] };
    expect(holds(same, { a: 5, b: '5.00' }, 2)).toBe(true);
    expect(holds(same, { a: 'x', b: 'x' }, 2)).toBe(true);
    expect(holds(same, { a: 'x', b: 'y' }, 2)).toBe(false);
    expect(holds(same, { a: null, b: null }, 2)).toBe(false);
    expect(holds(same, { a: 5, b: '' }, 2)).toBe(false);
    expect(evaluateFormula({ if: [same, 1, 0] }, { a: 7, b: 7 }, 0)).toBe('1');
  });

  it("refuses an eq whose value names a column the compared column can never hold", () => {
    const refused = (name: string, value: string) => `${at}: "${value}" is a column of the row, and "${name}" never holds the text "${value}": compare two columns with "same": ["${name}", "${value}"]`;
    expect(said(app(sales({ if: [{ eq: ['count', 'target'] }, 1, 0] })))).toContainEqual(refused('count', 'target'));
    expect(said(app(sales({ if: [{ neq: ['buyer_id', 'referrer_id'] }, 1, 0] })))).toContainEqual(refused('buyer_id', 'referrer_id'));
    // A choice the column offers is a value, whatever else is named so; a text column may hold any text.
    expect(said(app(sales({ if: [{ eq: ['state', 'target'] }, 1, 0] })))).toEqual([]);
    expect(said(app(sales({ if: [{ eq: ['note', 'target'] }, 1, 0] })))).toEqual([]);
    expect(said(app(sales({ if: [{ eq: ['state', 'note'] }, 1, 0] })))).toContainEqual(refused('state', 'note'));
  });
});

// ── column.secondFactor ─────────────────────────────────────────────────────

const staff = (column: Doc, user: Doc = { ref: 'user_id', type: 'text', maxLength: 36, nullable: true, rules: { staff: true } }): Doc[] => [
  { ref: 'staff', columns: [id, { ref: 'name', type: 'text', maxLength: 80 }, user, { ref: 'has_second_factor', type: 'bool', default: false, ...column }] },
];
const factorAt = 'requiredSchema.tables.0.columns.3.rules.secondFactor';

describe('whether a staff member has a second factor', () => {
  it('is a yes or no with a default, of the person a staff column names, from 0.4.4', () => {
    const doc = app(staff({ rules: { secondFactor: { user: 'user_id' } } }));
    expect(said(doc)).toEqual([]);
    expect(WORD_FLOORS['column.secondFactor']).toBe('0.4.4');
    expect(words(doc)).toContain(`column.secondFactor ${factorAt}`);
  });

  it('refuses another kind of column, a column without a default, no staff column, and a column decided twice', () => {
    expect(said(app(staff({ type: 'text', maxLength: 5, default: 'no', rules: { secondFactor: { user: 'user_id' } } })))).toContainEqual(`${factorAt}: whether a person has a second factor is kept in a bool column with a default`);
    expect(said(app(staff({ default: undefined, rules: { secondFactor: { user: 'user_id' } } })))).toContainEqual(`${factorAt}: whether a person has a second factor is kept in a bool column with a default`);
    expect(said(app(staff({ rules: { secondFactor: { user: 'name' } } })))).toContainEqual(`${factorAt}.user: "staff.name" holds no staff member (rules.staff)`);
    expect(said(app(staff({ rules: { secondFactor: { user: 'gone' } } })))).toContainEqual(`${factorAt}.user: "staff" has no column "gone"`);
    expect(said(app(staff({ type: 'int', default: 0, rules: { secondFactor: { user: 'user_id' }, formula: 1 } })))).toEqual(
      expect.arrayContaining([`${factorAt}: a second factor is Adminium's to say, not also decided by formula`]),
    );
  });
});

// ── payments.withdraw ───────────────────────────────────────────────────────

function shop(withdraw: Doc, change: (tables: Doc[]) => void = () => undefined, payments: Doc = { kind: 'table', table: 'purchase_payments', link: 'purchase_id', amount: 'amount', paidAt: 'paid_at', method: { column: 'method', values: { '*': 'online' } }, reference: 'payment_ref' }, status: Doc | null = { column: 'status', paid: 'paid', from: ['open'] }): Doc {
  const tables: Doc[] = [
    {
      ref: 'purchases',
      columns: [
        id,
        { ref: 'total', type: 'decimal', scale: 2, default: 0 },
        { ref: 'balance', type: 'decimal', scale: 2, default: 0 },
        { ref: 'status', type: 'enum', enum: ['open', 'paid', 'withdrawn'], default: 'open' },
        { ref: 'other_state', type: 'enum', enum: ['a', 'b'], default: 'a' },
        { ref: 'paid_at', type: 'timestamptz', nullable: true },
        { ref: 'start_now_at', type: 'timestamptz', nullable: true },
        { ref: 'refund', type: 'decimal', scale: 2, default: 0 },
        { ref: 'kept', type: 'decimal', scale: 2, default: 0 },
        { ref: 'note', type: 'text', maxLength: 40, nullable: true },
      ],
    },
    { ref: 'purchase_payments', columns: [id, { ref: 'purchase_id', type: 'fk', references: 'purchases' }, { ref: 'amount', type: 'decimal', scale: 2 }, { ref: 'method', type: 'text', maxLength: 20 }, { ref: 'paid_at', type: 'timestamptz', nullable: true }, { ref: 'payment_ref', type: 'text', maxLength: 64, nullable: true, unique: true }] },
    { ref: 'withdrawals', columns: [id, { ref: 'purchase_id', type: 'fk', references: 'purchases' }, { ref: 'other_id', type: 'fk', references: 'purchase_payments', nullable: true }, { ref: 'refund', type: 'decimal', scale: 2, nullable: true }] },
  ];
  change(tables);
  return app(tables, {
    payments: {
      payables: [
        {
          table: 'purchases',
          amount: { column: 'total' },
          currency: { fixed: 'EUR' },
          due: { column: 'balance' },
          payments,
          ...(status === null ? {} : { status }),
          withdraw,
        },
      ],
    },
  });
}
const right: Doc = { table: 'withdrawals', link: 'purchase_id', within: { days: 14, from: 'paid_at' }, refund: 'refund', kept: 'kept', noRight: { column: 'start_now_at', filled: true }, state: { column: 'status', to: 'withdrawn' } };
const wAt = 'payments.payables.0.withdraw';

describe("a buyer's withdrawal from a purchase", () => {
  it('names the withdrawal table and its link, the days, what is given back and kept, the right given up and the move, from 0.4.4', () => {
    expect(said(shop(right))).toEqual([]);
    expect(WORD_FLOORS['payments.withdraw']).toBe('0.4.4');
    expect(words(shop(right))).toContain(`payments.withdraw ${wAt}`);
    const plain = { ...right };
    delete plain['kept'];
    delete plain['noRight'];
    expect(said(shop(plain))).toEqual([]);
  });

  it('refuses a withdrawal table or link that is not there or names another table', () => {
    expect(said(shop({ ...right, table: 'gone' }))).toContainEqual(`${wAt}.table: "gone" is not a table of this app`);
    expect(said(shop({ ...right, link: 'gone' }))).toContainEqual(`${wAt}.link: "withdrawals" has no column "gone"`);
    expect(said(shop({ ...right, link: 'other_id' }))).toContainEqual(`${wAt}.link: "withdrawals.other_id" names the purchase withdrawn from: a link to "purchases"`);
  });

  it("refuses the purchase's columns that are not there or not of their kind", () => {
    expect(said(shop({ ...right, within: { days: 14, from: 'note' } }))).toContainEqual(`${wAt}.within.from: "purchases.note" is not a moment or a day the days are counted from`);
    expect(said(shop({ ...right, within: { days: 14, from: 'gone' } }))).toContainEqual(`${wAt}.within.from: "purchases" has no column "gone"`);
    expect(said(shop({ ...right, refund: 'note' }))).toContainEqual(`${wAt}.refund: "purchases.note" is not an amount`);
    expect(said(shop({ ...right, kept: 'note' }))).toContainEqual(`${wAt}.kept: "purchases.note" is not an amount`);
    expect(said(shop({ ...right, noRight: { column: 'gone', filled: true } }))).toContainEqual(`${wAt}.noRight.column: "purchases" has no column "gone"`);
  });

  it('moves the purchase within its own paid status, to one of its states, and starts a refund where payments are kept', () => {
    expect(said(shop({ ...right, state: { column: 'status', to: 'gone' } }))).toContainEqual(`${wAt}.state.to: "gone" is not a value of "purchases.status"`);
    expect(said(shop({ ...right, state: { column: 'nope', to: 'withdrawn' } }))).toContainEqual(`${wAt}.state.column: "purchases" has no column "nope"`);
    expect(said(shop({ ...right, state: { column: 'other_state', to: 'b' } }))).toContainEqual(`${wAt}.state.column: a withdrawal moves the purchase within its paid status: name the same column in \`status\``);
    expect(said(shop(right, undefined, undefined, null))).toContainEqual(`${wAt}.state.column: a withdrawal moves the purchase within its paid status: name the same column in \`status\``);
    expect(said(shop(right, undefined, { kind: 'kept' }))).toContainEqual(`${wAt}: a withdrawal starts a refund on the purchase's payment: keep payments in a table of the app's own (\`payments.kind: "table"\`)`);
  });
});
