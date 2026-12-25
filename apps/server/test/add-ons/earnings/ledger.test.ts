// SPDX-License-Identifier: MIT
/**
 * EARNINGS, AS IT IS BUILT, ON EVERY ENGINE (plan 92, Q23 A).
 *
 * The add-on installed from the add-ons checkout, with an owner's own
 * payments and dated money events (LA21) posting into its ledger, and its
 * own built file deciding: a payment writes the business's lines and each
 * payee's share, a refund gives back in proportion dated when it happened, a
 * statement files a payee's open lines, a payout is recorded only with tax
 * details and never past what a statement still owes, a correction adds a
 * line. (That no role writes a line by hand is the roles' test, `reach.test.ts`.)
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { loadDecider } from '../../../src/add-ons/decide.js';
import { normalizeWriteValue } from '../../../src/crud/write-values.js';
import { LEGS } from '../../invoicing-install.helpers.js';
import { DESK, builtAddOn, installBuilt, writing, type Writing } from '../harness.js';

const earnings = builtAddOn('earnings');
type Doc = Record<string, unknown>;

const refusal = async (run: Promise<unknown>): Promise<Error & { code?: string }> => {
  try {
    await run;
  } catch (error) {
    return error as Error & { code?: string };
  }
  throw new Error('the save went through');
};

describe.skipIf(earnings === null)('Earnings, as it is built', () => {
  it('names one file that decides, and it is built', () => {
    expect(Object.keys(earnings?.files ?? {})).toEqual(['dist/server.js']);
  });
});

describe.each(LEGS)('Earnings with a shop’s payments posting into it — %s', (dialect, available) => {
  const run = available && earnings !== null;
  let w: Writing;
  let kofi: Doc;
  let ella: Doc;
  let course: Doc;
  let payment: Doc;
  const lines = async (where = '1 = 1') => (await w.rowsOf('lines', where)).sort((a, b) => Number(a['id']) - Number(b['id']));
  const money = (rows: Doc[]) => rows.map((row) => [row['kind'], row['payee_id'] === null ? null : Number(row['payee_id']), Number(row['amount']).toFixed(2)]);

  beforeAll(async () => {
    if (!run) return;
    w = await writing(
      await installBuilt(dialect, earnings, {}, {
        courses: { columns: 'title VARCHAR(80) NOT NULL', postings: [] },
        payments: {
          columns:
            'amount DECIMAL(12,2) NOT NULL, vat DECIMAL(12,2), fee DECIMAL(12,2), currency VARCHAR(3), paid_on DATE, course_id INT, label VARCHAR(160), code VARCHAR(40), FOREIGN KEY (course_id) REFERENCES courses(id)',
          postings: [
            {
              id: 'earn',
              into: { addOn: 'earnings', ledger: 'earnings', action: 'sale' },
              post: { on: { create: true } },
              map: { amount: 'amount', vat: 'vat', fee: 'fee', currency: 'currency', on: 'paid_on', what: 'course_id', label: 'label', code: 'code' },
            },
          ],
        },
        money_events: {
          columns: 'payment_id INT NOT NULL, kind VARCHAR(20) NOT NULL, amount DECIMAL(12,2) NOT NULL, happened_on DATE, FOREIGN KEY (payment_id) REFERENCES payments(id)',
          postings: [{ id: 'earn', into: { addOn: 'earnings', ledger: 'earnings', action: 'event' }, post: { on: { create: true } }, map: { kind: 'kind', amount: 'amount', at: 'happened_on', payment: 'payment_id' } }],
        },
      }),
    );
    const [settings] = await w.rowsOf('settings');
    await w.update('settings', settings!['id'], { hold_days: 30, referral_percent: '20.00' });
    course = (await w.create('courses', { title: 'Pronunciation Lab' })).row;
    kofi = (await w.create('payees', { name: 'Kofi Mensah', kind: 'instructor', tax_country: 'PT', tax_number: 'PT123456789' })).row;
    ella = (await w.create('payees', { name: 'Ella Fischer', kind: 'affiliate', code: 'AF-7K2Q', tax_country: 'DE' })).row;
    await w.create('rules', { payee_id: kofi['id'], kind: 'sale', applies_table: w.storedName('courses'), applies_row: String(course['id']), percent: '50.00', base: 'net-less-fee' });
  }, 240_000);
  afterAll(async () => {
    if (run) await w.h.close();
  });

  it.skipIf(!run)('installs eight tables under its own name, seven lists, and one settings row', async () => {
    const made = await w.h.tableNames();
    for (const ref of ['settings', 'payees', 'rules', 'statements', 'lines', 'payouts', 'corrections', 'postings']) expect(made, ref).toContain(w.real(ref));
    const pages = w.reply['pages'] as { created: string[]; warnings: unknown[] };
    expect(pages.created).toEqual(['earnings-payees', 'earnings-lines', 'earnings-statements', 'earnings-payouts', 'earnings-corrections', 'earnings-rules', 'earnings-settings']);
    expect(pages.warnings).toEqual([]);
    expect(await w.rowsOf('settings')).toHaveLength(1);
  });

  it.skipIf(!run)('writes a payment’s lines: the sale, its VAT and fee, the instructor’s share and the referrer’s', async () => {
    payment = (await w.create('payments', { amount: '72.57', vat: '13.57', fee: '1.50', currency: 'EUR', paid_on: '2026-09-18', course_id: course['id'], label: 'Pronunciation Lab', code: 'AF-7K2Q' })).row;
    const written = await lines();
    expect(money(written)).toEqual([
      ['sale', null, '72.57'],
      ['vat', null, '-13.57'],
      ['fee', null, '-1.50'],
      ['share', Number(kofi['id']), '28.75'],
      ['referral', Number(ella['id']), '11.80'],
    ]);
    expect(written.every((row) => String(row['source_row']) === String(payment['id']) && row['source_table'] === w.storedName('payments'))).toBe(true);
    expect(String(written[3]!['payable_on']).slice(0, 10)).toBe('2026-10-18');
    expect(Number((await w.one('payees', kofi['id']))['owed'])).toBeCloseTo(28.75, 2);
  });

  it.skipIf(!run)('gives back in proportion when part is refunded, dated when the money went back', async () => {
    await w.create('money_events', { payment_id: payment['id'], kind: 'refund', amount: '29.03', happened_on: '2026-10-20' });
    const back = await lines(`source_table = '${w.storedName('money_events')}'`);
    expect(money(back)).toEqual([
      ['refund', null, '-29.03'],
      ['vat', null, '5.43'],
      ['refund', Number(kofi['id']), '-11.50'],
      ['refund', Number(ella['id']), '-4.72'],
    ]);
    expect(back.every((row) => String(row['on']).slice(0, 10) === '2026-10-20')).toBe(true);
    // The lines the payment wrote are as they were.
    expect(money(await lines(`source_table = '${w.storedName('payments')}'`))[3]).toEqual(['share', Number(kofi['id']), '28.75']);
  });

  it.skipIf(!run)('files a payee’s open lines on a numbered statement, which comes to what they add up to', async () => {
    const statement = (await w.create('statements', { payee_id: kofi['id'], period_to: '2026-10-31' })).row;
    const now = await w.one('statements', statement['id']);
    expect(now['number']).toBe('SB-0001');
    expect(Number(now['total']).toFixed(2)).toBe('17.25');
    expect(Number(now['line_count'])).toBe(2);
    expect(Number(now['unpaid']).toFixed(2)).toBe('17.25');
    expect(now['payee_name']).toBe('Kofi Mensah');
    expect((await lines(`statement_id = ${String(statement['id'])}`)).map((row) => row['kind'])).toEqual(['share', 'refund']);
    // Nothing left open: a second statement is refused.
    expect((await refusal(w.create('statements', { payee_id: kofi['id'], period_to: '2026-10-31' }))).message).toMatch(/empty|nothing|refus/i);
  });

  it.skipIf(!run)('records a payout only with tax details, and never past what the statement still owes', async () => {
    const [statement] = await w.rowsOf('statements');
    await refusal(w.create('payouts', { payee_id: ella['id'], amount: '7.08', paid_on: '2026-11-02', currency: 'EUR' }));
    await refusal(w.create('payouts', { payee_id: kofi['id'], statement_id: statement!['id'], amount: '20.00', paid_on: '2026-11-02', currency: 'EUR' }));
    await w.create('payouts', { payee_id: kofi['id'], statement_id: statement!['id'], amount: '17.25', paid_on: '2026-11-02', currency: 'EUR', reference: 'Transfer 0042' });
    const after = await w.one('statements', statement!['id']);
    expect([Number(after['paid']).toFixed(2), Number(after['unpaid']).toFixed(2)]).toEqual(['17.25', '0.00']);
    expect(money(await lines(`kind = 'payout'`))).toEqual([['payout', Number(kofi['id']), '-17.25']]);
    expect(Number((await w.one('payees', kofi['id']))['owed']).toFixed(2)).toBe('0.00');
    await refusal(w.create('payouts', { payee_id: kofi['id'], statement_id: statement!['id'], amount: '1.00', paid_on: '2026-11-03', currency: 'EUR' }));
  });

  it.skipIf(!run)('refuses a payment it gives no answer for, and nothing of it stays', async () => {
    const endless = loadDecider({ key: 'earnings', version: earnings!.version, path: 'dist/server.js', bytes: Buffer.from('module.exports = { rows: function () { for (;;) {} } };') });
    const stood = async () => [(await lines()).length, (await w.rowsOf('postings')).length, (await w.h.rows('select id from payments')).length];
    const before = await stood();
    const at = w.target('payments');
    const values = Object.fromEntries(Object.entries({ amount: '10.00', currency: 'EUR', paid_on: '2026-11-20', course_id: course['id'] }).map(([name, value]) => [name, normalizeWriteValue(at.table.columns.get(name)!, value)]));
    for (const [code, reason] of [[endless, 'planner-failed'], [null, 'add-on-unavailable']] as const) {
      expect(await refusal(w.answering(code).writes.create({ target: at, values, context: DESK, announce: async () => undefined }))).toMatchObject({ code: 'POSTING_REFUSED', details: { reason } });
    }
    expect(await stood()).toEqual(before);
  });

  it.skipIf(!run)('adds a correction as a line of its own', async () => {
    await w.create('corrections', { payee_id: kofi['id'], amount: '2.00', why: 'Missed lesson pay', currency: 'EUR' });
    expect(money(await lines(`kind = 'correction'`))).toEqual([['correction', Number(kofi['id']), '2.00']]);
    expect(Number((await w.one('payees', kofi['id']))['owed']).toFixed(2)).toBe('2.00');
  });
});
