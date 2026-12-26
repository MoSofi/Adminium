// SPDX-License-Identifier: MIT
/**
 * A file names invoices by keys spelled otherwise than the database gives them
 * back: a GUID in capitals, as spreadsheets write it, or a number too large
 * for the driver, which hands it back rounded. Two or more invoices are
 * settled in one statement, and each total keeps the places of its own
 * invoice's currency, never the connection's because the invoice was not found
 * under the key as sent.
 */
import { overridesRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { runIntrospection } from '../src/connections/introspect.js';
import { ENGINES, world, type Dialect, type World } from './row-limit-world.js';

interface Keys {
  type: Partial<Record<Dialect, string>>;
  euro: string;
  dinar: string;
  sent: (key: string) => string;
}

const GUIDS = { euro: 'a0b1c2d3-e4f5-4a6b-8c7d-0123456789ab', dinar: 'b0b1c2d3-e4f5-4a6b-8c7d-0123456789ab' };
const KEYS: [string, Keys][] = [
  ['GUIDs as they are stored', { type: { postgres: 'uuid', mysql: 'CHAR(36)', sqlite: 'TEXT' }, ...GUIDS, sent: (key) => key }],
  // SQLite tells the two spellings apart and refuses such a line by its foreign key.
  ['GUIDs in capitals', { type: { postgres: 'uuid', mysql: 'CHAR(36)' }, ...GUIDS, sent: (key) => key.toUpperCase() }],
  ['numbers beyond 2^53', { type: { postgres: 'BIGINT', mysql: 'BIGINT' }, euro: '1152921504606846977', dinar: '1152921504606849001', sent: (key) => key }],
  // The driver hands both back as one number.
  ['two numbers the driver rounds to one', { type: { postgres: 'BIGINT', mysql: 'BIGINT' }, euro: '1152921504606846977', dinar: '1152921504606846978', sent: (key) => key }],
];

describe.each(ENGINES)('totals by the key as it is stored [%s]', (dialect, available) => {
  describe.each(KEYS)('%s', (_name, keys) => {
    const type = keys.type[dialect];
    describe.skipIf(!available || type === undefined)('a file of payments', () => {
      let w: World;
      beforeAll(async () => {
        w = await world(dialect);
        const id = dialect === 'postgres' ? 'SERIAL PRIMARY KEY' : dialect === 'mysql' ? 'INT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY';
        await w.run(`CREATE TABLE invoices (id ${type!} PRIMARY KEY, currency VARCHAR(3), paid DECIMAL(14,3))`);
        await w.run(`CREATE TABLE payments (id ${id}, invoice_id ${type!} NOT NULL, amount DECIMAL(14,3) NOT NULL, FOREIGN KEY (invoice_id) REFERENCES invoices(id))`);
        await w.run('CREATE INDEX payments_invoice ON payments (invoice_id)');
        await runIntrospection({ manager: w.manager, meta: w.meta, connectionId: w.connectionId });
        // The connection's own currency keeps no places at all.
        await w.meta.db.updateTable('adminium_connections').set({ currency: 'JPY' }).where('id', '=', w.connectionId).execute();
        const table = async (name: string) => (await w.model()).tables.find((one) => one.name === name)!.id;
        const rule = async (op: string, value: Record<string, unknown>) => overridesRepo(w.meta).create({ connectionId: w.connectionId, op, tableName: await table('invoices'), columnName: 'paid', value, origin: 'user' } as never);
        await rule('column.rollup', { from: await table('payments'), via: 'invoice_id', sum: 'amount' });
        await rule('column.scale', { scale: 'currency' });
      }, 180_000);
      afterAll(async () => w?.close());

      it('leaves each total in the places of its invoice’s own currency', async () => {
        const quoted = (key: string) => (type === 'BIGINT' ? key : `'${key}'`);
        await w.run(`INSERT INTO invoices (id, currency) VALUES (${quoted(keys.euro)}, 'EUR'), (${quoted(keys.dinar)}, 'KWD')`);
        const payments = (await w.model()).tables.find((table) => table.name === 'payments')!.id;
        const headers = { cookie: w.owner.cookie };
        const file = `invoice_id,amount\n${keys.sent(keys.euro)},12.34\n${keys.sent(keys.dinar)},1.234\n`;
        const up = await w.app.inject({ method: 'POST', url: '/api/v1/imports/upload?filename=payments.csv', headers: { ...headers, 'content-type': 'text/csv' }, payload: file });
        const mapping = { columns: ['invoice_id', 'amount'].map((name) => ({ from: name, to: name })) };
        const made = await w.app.inject({ method: 'POST', url: '/api/v1/imports', headers, payload: { fileId: up.json().data.fileId, connectionId: w.connectionId, table: payments, mapping, options: { skipInvalid: true } } });
        expect(made.statusCode, made.body).toBe(201);
        await w.app.inject({ method: 'POST', url: `/api/v1/imports/${made.json().data.import.id}/run`, headers, payload: {} });
        await w.jobs();
        expect(Number((await w.rows('SELECT COUNT(*) AS n FROM payments'))[0]!['n'])).toBe(2);
        const left = (await w.rows('SELECT currency, paid FROM invoices ORDER BY currency')).map((row) => [row['currency'], Number(row['paid'])]);
        expect(left).toEqual([['EUR', 12.34], ['KWD', 1.234]]);
      }, 120_000);
    });
  });
});
