// SPDX-License-Identifier: MIT
/**
 * A link whose named row must hold the same AMOUNT as the row written
 * (`linkable.same` over two number columns): Postgres and MySQL answer a
 * decimal as text at the column's own places, so the amount sent and the
 * amount kept are compared as numbers, every digit of them. A member number
 * kept as text is compared as text: "007" is not "7".
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.3.28' }));

const id = { ref: 'id', type: 'int', role: 'pk' };
const en = (text: string) => ({ 'en-US': text });

function fees(): Record<string, unknown> {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'fees',
    name: 'Fees',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'MIT',
    description: { key: 'mft.fees.desc', fallback: 'Fees.' },
    categories: ['crm'],
    compatibility: { minAdminiumVersion: '0.3.28', engines: ['postgres', 'mysql', 'sqlite'] },
    navGroups: [{ key: 'fees', label: en('Fees'), order: 1 }],
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'rates', columns: [id, { ref: 'amount', type: 'decimal' }, { ref: 'short', type: 'decimal', scale: 2, nullable: true }] },
        { ref: 'cards', columns: [id, { ref: 'number', type: 'text', maxLength: 20 }] },
        {
          ref: 'signups',
          columns: [
            id,
            { ref: 'amount', type: 'decimal', nullable: true },
            { ref: 'card_number', type: 'text', maxLength: 20, nullable: true },
            { ref: 'agreed_id', type: 'fk', references: 'rates', nullable: true },
            { ref: 'rate_id', type: 'fk', references: 'rates', nullable: true, rules: { linkable: { same: [{ column: 'amount', as: 'amount' }] } } },
            { ref: 'card_id', type: 'fk', references: 'cards', nullable: true, rules: { linkable: { same: [{ column: 'number', as: 'card_number' }] } } },
            { ref: 'other_id', type: 'fk', references: 'rates', nullable: true, rules: { linkable: { same: [{ column: 'short', as: 'agreed_id.amount' }] } } },
            { ref: 'note', type: 'text', maxLength: 40, nullable: true },
          ],
        },
      ],
    },
    roles: [],
    pages: [{ ref: 'fees-signups', template: 'page-crud', title: { key: 't.signups', fallback: 'Signups' }, nav: { group: 'fees', icon: 'list', order: 1 }, bindings: { rows: 'signups' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  };
}

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`a link that names a row of the same amount, on ${dialect}`, () => {
    let s: WholeServer;
    let next = 100;
    const make = async (values: Record<string, unknown>): Promise<string> => said(await s.make('owner', 'signups', { id: (next += 1), ...values }));
    const refused = '422 VALIDATION_FAILED';

    beforeAll(async () => {
      s = await wholeServer(dialect, fees(), {});
      await s.rows(`INSERT INTO fees_rates (id, amount, short) VALUES (1, 120, 120), (2, 120.5, 99.9), (3, 0, 0), (4, 123456789012345.6789, NULL)`);
      await s.rows(`INSERT INTO fees_cards (id, number) VALUES (1, '007'), (2, '7')`);
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('takes the right amount in every spelling, and refuses another', async () => {
      for (const amount of [120, '120', '120.0', '120.00', '120.0000']) expect(await make({ amount, rate_id: 1 }), String(amount)).toBe('ok');
      expect(await make({ amount: '-0.00', rate_id: 3 })).toBe('ok');
      for (const amount of [12, '120.0001', '-120', '1200']) expect(await make({ amount, rate_id: 1 }), String(amount)).toBe(refused);
      expect(await make({ rate_id: 1 })).toBe(refused);
    });

    it('takes the right amount read one link further, at another number of places', async () => {
      expect(await make({ agreed_id: 1, other_id: 1 })).toBe('ok');
      expect(await make({ agreed_id: 1, other_id: 2 })).toBe(refused);
    });

    it('judges a change of the amount by its value: the same one written otherwise moves nothing', async () => {
      expect(said(await s.make('owner', 'signups', { id: 1, amount: '120.00', rate_id: 1 }))).toBe('ok');
      // The rate has changed since: the row keeps its link while it keeps its amount.
      await s.rows('UPDATE fees_rates SET amount = 130 WHERE id = 1');
      expect(said(await s.change('owner', 'signups', 1, { amount: '120.0', note: 'kept' }))).toBe('ok');
      expect(said(await s.change('owner', 'signups', 1, { amount: '125.00' }))).toBe(refused);
      expect(said(await s.change('owner', 'signups', 1, { amount: '130.00' }))).toBe('ok');
      await s.rows('UPDATE fees_rates SET amount = 120 WHERE id = 1');
    });

    it.skipIf(dialect === 'sqlite')('compares an amount as the row will hold it: rounded to its places', async () => {
      await s.rows(`INSERT INTO fees_rates (id, amount, short) VALUES (5, 33.3333, NULL), (6, 1, NULL)`);
      for (const amount of ['33.333333', 33.333333, '33.33325', '3333.33333e-2']) expect(await make({ amount, rate_id: 5 }), String(amount)).toBe('ok');
      for (const amount of ['33.33335', '33.33324']) expect(await make({ amount, rate_id: 5 }), amount).toBe(refused);
      expect(await make({ amount: '0.99995', rate_id: 6 })).toBe('ok');
      expect(await make({ amount: '0.00004', rate_id: 3 })).toBe('ok');
    });

    it('is not held up by a value of many thousand characters, in the amount or in the link', async () => {
      const long = '1'.repeat(100_000);
      for (const value of [`${long}x`, `1.${'0'.repeat(100_000)}1`, `${'0'.repeat(100_000)}x`, long]) {
        for (const values of [{ amount: value, rate_id: 1 }, { amount: 120, rate_id: value }, { agreed_id: value, other_id: 1 }]) {
          const from = performance.now();
          const answer = await make(values);
          expect(performance.now() - from, `${value.slice(0, 5)} ${Object.keys(values).join()}`).toBeLessThan(1_500);
          if (value !== long && !value.startsWith('1.')) expect(answer).not.toBe('ok');
        }
      }
    });

    it.skipIf(dialect === 'sqlite')('keeps every digit of a large amount', async () => {
      expect(await make({ amount: '123456789012345.6789', rate_id: 4 })).toBe('ok');
      expect(await make({ amount: '123456789012345.6788', rate_id: 4 })).toBe(refused);
    });

    it('compares a number kept as text as text', async () => {
      expect(await make({ card_number: '007', card_id: 1 })).toBe('ok');
      expect(await make({ card_number: '7', card_id: 1 })).toBe(refused);
      expect(await make({ card_number: '7.0', card_id: 2 })).toBe(refused);
    });
  });
}
