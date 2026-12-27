// SPDX-License-Identifier: MIT
/**
 * THE SAMPLE ADDED AGAIN OVER A RECORD THAT WAS KEPT.
 *
 * "Remove sample data" keeps the records somebody changed. An order that was
 * open in the sample and is paid by now is such a record: added again, the
 * sample leaves its own copy of it out (the number is taken) and hangs its
 * rows on the one that is there. A payment goes on an open order only, so the
 * whole add used to stop at it, and nothing could be added any more. A row
 * the kept record does not take is left out, with what hangs on it.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createSampleDataService, findSampleApp } from '../src/apps/sample-data.js';
import { createAppStore } from '../src/apps/store.js';
import type { FileStore } from '../src/files/store.js';
import { installInvoicing, invoicingManifest, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';

const memoryFiles = { write: async () => ({ storageKey: 'x', sizeBytes: 0, sha256: '', destinationId: null, storage: 'memory' }) } as unknown as FileStore;
const id = { ref: 'id', type: 'int', role: 'pk' };

const manifest = (): Record<string, unknown> => ({
  ...invoicingManifest([
    {
      ref: 'orders',
      columns: [id, { ref: 'number', type: 'text', maxLength: 20, unique: true }, { ref: 'status', type: 'enum', enum: ['paying', 'paid', 'shipped'], default: 'paying' }],
      states: {
        column: 'status',
        initial: 'paying',
        moves: { paying: ['paid'], paid: ['shipped'] },
        children: { payments: { via: 'order_id', createIn: ['paying'] } },
      },
    },
    { ref: 'payments', columns: [id, { ref: 'order_id', type: 'fk', references: 'orders' }, { ref: 'method', type: 'text', maxLength: 20 }] },
    { ref: 'receipts', columns: [id, { ref: 'payment_id', type: 'fk', references: 'payments' }, { ref: 'note', type: 'text', maxLength: 40 }] },
  ]),
  pages: [{ ref: 'studio-orders', template: 'page-crud', title: { key: 't', fallback: 'Orders' }, nav: { group: 'library', icon: 'list', order: 1 }, bindings: { rows: 'orders' } }],
  sampleData: { file: 'seeds/studio.json' },
});
const BUNDLE = {
  format: 'adminium.sample/1',
  app: 'studio',
  tables: [
    { ref: 'orders', rows: [{ '@label': 'order:1', number: 'S-1', status: 'paying' }, { '@label': 'order:2', number: 'S-2', status: 'paying' }] },
    { ref: 'payments', rows: [{ '@label': 'pay:1', order_id: { '@ref': 'order:1' }, method: 'card' }, { '@label': 'pay:2', order_id: { '@ref': 'order:2' }, method: 'transfer' }] },
    { ref: 'receipts', rows: [{ payment_id: { '@ref': 'pay:1' }, note: 'One' }, { payment_id: { '@ref': 'pay:2' }, note: 'Two' }] },
  ],
};

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`the sample added again over a record that was kept [${dialect}]`, () => {
    let h: InvoicingHarness;
    beforeAll(async () => {
      h = await installInvoicing(dialect, manifest(), undefined, { 'seeds/studio.json': JSON.stringify(BUNDLE) });
    }, 240_000);
    afterAll(async () => {
      await h?.close();
    });

    it('a row the kept record does not take is left out, with what hangs on it, and the rest goes in', async () => {
      const warned: string[] = [];
      const service = createSampleDataService({ meta: h.meta, manager: h.manager, store: createAppStore({ dataDir: h.dataDir }), files: memoryFiles, warn: (_fields: unknown, message: string) => void warned.push(message) } as never);
      const app = (await findSampleApp(h.meta, 'studio'))!;
      const user = { locale: 'en-US', userId: null, userLabel: 'test' };
      const keep = { keepChanged: true, userId: null, userLabel: 'test' };
      expect((await service.add(app, user)).counts).toEqual({ orders: 2, payments: 2, receipts: 2 });
      await h.rows(`UPDATE ${h.real('orders')} SET status = 'shipped' WHERE number = 'S-1'`);
      expect(await service.remove(app, keep)).toMatchObject({ kept: 1 });

      for (let again = 0; again < 2; again += 1) {
        expect((await service.add(app, user)).counts).toEqual({ orders: 1, payments: 1, receipts: 1 });
        expect(await h.rows(`SELECT number, status FROM ${h.real('orders')} ORDER BY number`)).toEqual([
          { number: 'S-1', status: 'shipped' },
          { number: 'S-2', status: 'paying' },
        ]);
        expect((await h.rows(`SELECT method FROM ${h.real('payments')}`)).map((row) => row['method'])).toEqual(['transfer']);
        expect((await h.rows(`SELECT note FROM ${h.real('receipts')}`)).map((row) => row['note'])).toEqual(['Two']);
        expect(warned).toHaveLength(again + 1);
        // Your order is not the sample's: it stays, and the sample can be added once more.
        expect(await service.remove(app, keep)).toMatchObject({ removed: 3, kept: 0 });
      }
    });
  });
}
