// SPDX-License-Identifier: MIT
/**
 * Waves 0293 to 0297 on a store that is in use: a document and a refund from
 * before them are what they were, an ordinary document and a refund of which
 * nothing more is known — on every available dialect.
 */
import { describe, expect, it } from 'vitest';

import { ALL_MIGRATIONS, applyMigrations, documentsRepo, originalDuesRepo, refundsRepo } from '../src/index.js';
import { TEST_DIALECTS } from './helpers/db.js';

const WAVES = ['0293_document_originals', '0294_original_dues', '0295_refund_sent', '0296_document_xml', '0297_original_numbers'];
const ADDED = ['xmlFileId', 'originalKey', 'originalFormat', 'originalProfile', 'originalRow', 'clearedAt', 'sentAt', 'sentAs', 'unsent', 'failedAs'];
const T0 = 1_750_000_000_000;

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`0293 to 0297 on a store in use [${dialect.name}]`, () => {
    it('keep a document and a refund of before as they were', async () => {
      const [now, before] = [await dialect.make(), await dialect.make()];
      try {
        await applyMigrations(now.meta.db, { dialect: now.meta.dialect });
        const entity = { connectionId: 'conn_a', table: 'public.invoices', pk: { id: 1 }, label: '1' };
        const document = await documentsRepo(now.meta).create({ profileId: null, addOnKey: 'invoices', kind: 'invoice', connectionId: 'conn_a', entity, subject: { number: 'N-1' }, locale: 'en-US', format: 'pdf' }, T0);
        const { refund } = await refundsRepo(now.meta).create({ attemptId: null, paymentId: null, provider: 'demo', mode: 'live', paymentRef: 'pi_1', amount: '10.00', currency: 'EUR', reason: 'other', note: null, idempotencyKey: 'key-1', source: 'staff', requestedBy: null } as never, T0);

        await applyMigrations(before.meta.db, { dialect: before.meta.dialect, migrations: ALL_MIGRATIONS.filter((one) => one.name < WAVES[0]!) });
        // The same two rows, as the version before wrote them: without the columns it did not know.
        for (const [table, id] of [['adminium_documents', document.id], ['adminium_refunds', refund.id]] as const) {
          const row = (await now.meta.db.selectFrom(table).selectAll().where('id', '=', id).executeTakeFirstOrThrow()) as Record<string, unknown>;
          const old = Object.entries(row).filter(([column]) => !ADDED.includes(column));
          expect(old.length).toBeLessThan(Object.keys(row).length);
          await before.meta.db.insertInto(table).values(Object.fromEntries(old.map(([column, value]) => [column, value !== null && typeof value === 'object' ? JSON.stringify(value) : value])) as never).execute();
        }

        expect((await applyMigrations(before.meta.db, { dialect: before.meta.dialect })).applied).toEqual(WAVES);
        expect(await documentsRepo(before.meta).findById(document.id)).toEqual(await documentsRepo(now.meta).findById(document.id));
        expect(await documentsRepo(before.meta).findById(document.id)).toMatchObject({ original: null });
        expect(await documentsRepo(before.meta).anyOriginal()).toBe(false);
        expect(await originalDuesRepo(before.meta).ofRow('conn_a', entity)).toEqual([]);
        expect(await refundsRepo(before.meta).byId(refund.id)).toEqual({ ...refund, sentAt: null, sentAs: null, unsent: false, failedAs: null });
      } finally {
        await now.destroy();
        await before.destroy();
      }
    }, 120_000);
  });
}
