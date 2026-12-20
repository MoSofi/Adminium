// SPDX-License-Identifier: MIT
/**
 * A FORMULA COMPARES TWO COLUMNS OF ITS ROW (`same`), on every engine: two
 * numbers by value, two links naming one row, and nothing when either is
 * empty. A referral is the person's own when the referrer and the buyer are
 * the same person; a count equals its target when both hold the same number.
 * Before it, `eq` read the second column's name as text and was always false,
 * and said nothing: that is refused at install now.
 */
import { validateManifest } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { installInvoicing, LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.4' }));

const id = { ref: 'id', type: 'int', role: 'pk' };

function shop(formula: Record<string, unknown> = { if: [{ same: ['referrer_id', 'buyer_id'] }, 1, 0] }): Record<string, unknown> {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'shop',
    name: 'Shop',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'd', fallback: 'Referrals' },
    categories: ['crm'],
    compatibility: { minAdminiumVersion: '0.4.4' },
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'people', columns: [id, { ref: 'name', type: 'text', maxLength: 80 }] },
        {
          ref: 'sales',
          columns: [
            id,
            { ref: 'buyer_id', type: 'fk', references: 'people', nullable: true },
            { ref: 'referrer_id', type: 'fk', references: 'people', nullable: true },
            { ref: 'count', type: 'decimal', scale: 2, nullable: true },
            { ref: 'target', type: 'int', nullable: true },
            { ref: 'own', type: 'int', default: 0, rules: { formula } },
            { ref: 'met', type: 'int', default: 0, rules: { formula: { if: [{ same: ['count', 'target'] }, 1, 0] } } },
          ],
        },
      ],
    },
    pages: [{ ref: 'overview', template: 'page-dashboard', title: { key: 't', fallback: 'Overview' }, nav: { group: 'shop', icon: 'home', order: 1 } }],
    frontends: [{ side: 'staff', kind: 'spa' }],
  };
}

it("refuses an eq whose value names a column its column can never hold, and asks for same", () => {
  const checked = validateManifest(shop({ if: [{ eq: ['target', 'count'] }, 1, 0] }));
  expect(checked.ok ? [] : checked.issues.map((issue) => issue.message)).toContainEqual('"count" is a column of the row, and "target" never holds the text "count": compare two columns with "same": ["target", "count"]');
});

describe.each(LEGS)('a formula compares two columns of its row — %s', (dialect, available) => {
  let h: InvoicingHarness;
  let w: Awaited<ReturnType<typeof writerFor>>;
  const read = async (sale: unknown) => {
    const [row] = await h.rows(`SELECT own, met FROM ${h.real('sales')} WHERE id = ${String(sale)}`);
    return [Number(row!['own']), Number(row!['met'])];
  };
  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, shop());
    w = await writerFor(h, 'UTC');
  }, 180_000);
  afterAll(async () => {
    if (available) await h.close();
  });

  it.runIf(available)('says a referral is the buyer’s own when both links name one person, and a count met when both numbers are one', async () => {
    const ana = await w.create('people', { name: 'Ana' });
    const bo = await w.create('people', { name: 'Bo' });
    const own = await w.create('sales', { buyer_id: ana['id'], referrer_id: ana['id'], count: '5.00', target: 5 });
    expect(await read(own['id'])).toEqual([1, 1]);
    const theirs = await w.create('sales', { buyer_id: ana['id'], referrer_id: bo['id'], count: '4.50', target: 5 });
    expect(await read(theirs['id'])).toEqual([0, 0]);
    // Moved by an edit: the referrer changed to the buyer, the count to its target.
    await w.update('sales', theirs['id'], { referrer_id: ana['id'], count: '5' });
    expect(await read(theirs['id'])).toEqual([1, 1]);
  });

  it.runIf(available)('is never the same while either side is empty', async () => {
    const ana = await w.create('people', { name: 'Ana' });
    const none = await w.create('sales', { buyer_id: ana['id'], count: null, target: null });
    expect(await read(none['id'])).toEqual([0, 0]);
  });
});
