// SPDX-License-Identifier: MIT
/**
 * A day of a locked record, sent with a time and a zone behind it: it is that
 * day, so it is no change, and the row must not move by it. MySQL read such a
 * text in its session's zone and stored the day before or after; SQLite kept
 * the whole text, which equals no day.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { LEGS, installInvoicing, type InvoicingHarness } from './invoicing-install.helpers.js';
import { dataRoutesOver } from './invoicing-routes.helpers.js';
import { statesManifest } from './invoicing-states.helpers.js';
import { seedSettings, setConnectionCurrency, settledWriter } from './invoicing-writes.helpers.js';

const manifest = (): ReturnType<typeof statesManifest> => {
  const made = structuredClone(statesManifest()) as unknown as { requiredSchema: { tables: { ref: string; columns: unknown[] }[] } };
  made.requiredSchema.tables.find((one) => one.ref === 'invoices')!.columns.push({ ref: 'service_on', type: 'date', nullable: true });
  return made as never;
};

describe.each(LEGS)('a day of a locked record — %s', (dialect, available) => {
  let h: InvoicingHarness;
  let routes: Awaited<ReturnType<typeof dataRoutesOver>>;
  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, manifest());
    routes = await dataRoutesOver(h, dialect);
  }, 180_000);
  afterAll(async () => {
    if (!available) return;
    await routes.close();
    await h.close();
  });

  it.runIf(available)('stays the day it is, however it is sent, and another day is refused', async () => {
    await seedSettings(h);
    await setConnectionCurrency(h, 'EUR');
    const w = await settledWriter(h);
    const client = await w.create('clients', { email: 'ann@example.test', name: 'Ann' });
    const invoice = await w.create('invoices', { client_id: client['id'], service_on: '2026-09-25T23:30:00-05:00' });
    await w.create('invoice_lines', { invoice_id: invoice['id'], qty: '1', rate: '100' });
    await w.update('invoices', invoice['id'], { status: 'sent' });
    const id = String(invoice['id']);
    const cast = dialect === 'postgres' ? 'service_on::text' : dialect === 'mysql' ? 'CAST(service_on AS CHAR)' : 'service_on';
    const stored = async () => (await h.rows(`SELECT ${cast} AS d FROM ${h.real('invoices')} WHERE id = ${id}`))[0]!['d'];
    expect(await stored()).toBe('2026-09-25');
    for (const sent of ['2026-09-25', ' 2026-09-25', '2026-09-25 12:00:00', '2026-09-25T00:00:00.000Z', '2026-09-25T23:30:00-05:00', '2026-09-25T00:30:00+05:00']) {
      const res = await routes.patch('invoices', id, { values: { service_on: sent } });
      expect(res.statusCode, `${sent} ${res.body}`).toBe(200);
      expect(await stored(), sent).toBe('2026-09-25');
    }
    for (const sent of ['2026-09-26', '2026-09-24T23:30:00-05:00']) {
      const res = await routes.patch('invoices', id, { values: { service_on: sent } });
      expect(res.json(), sent).toMatchObject({ error: { code: 'RECORD_LOCKED' } });
    }
    expect(await stored()).toBe('2026-09-25');
  });

  it.runIf(available)('keeps a number sent for a text as its digits', async () => {
    const w = await settledWriter(h);
    const client = await w.create('clients', { email: 'seven@example.test', name: 7 });
    const id = String(client['id']);
    const name = async () => (await h.rows(`SELECT name FROM ${h.real('clients')} WHERE id = ${id}`))[0]!['name'];
    expect(await name()).toBe('7');
    expect((await routes.patch('clients', id, { values: { name: 1200.5 } })).statusCode).toBe(200);
    expect(await name()).toBe('1200.5');
  });
});
