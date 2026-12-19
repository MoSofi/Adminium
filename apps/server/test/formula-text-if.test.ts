// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A NAME AS THE PERSON CHOSE IT, on SQLite, Postgres and MySQL: a person's
 * name is shown in full where they chose so, else as its initials (a text
 * formula that chooses between texts), and the certificate a check page
 * reads copies it. The person changes their mind, or their name, and the
 * copy follows; the full name is never on the certificate unless chosen.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { installInvoicing, invoicingManifest, LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.20' }));

const id = { ref: 'id', type: 'int', role: 'pk' };

function manifest(): Record<string, unknown> {
  const doc = invoicingManifest([
    {
      ref: 'customers',
      columns: [
        id,
        { ref: 'name', type: 'text', maxLength: 120, nullable: true },
        { ref: 'email', type: 'text', maxLength: 254, nullable: true },
        { ref: 'full_name_shown', type: 'bool', default: false },
        { ref: 'shown_name', type: 'text', maxLength: 120, nullable: true, rules: { formula: { if: [{ eq: ['full_name_shown', true] }, 'name', { initials: 'name' }] } } },
      ],
    },
    {
      ref: 'certificates',
      columns: [id, { ref: 'customer_id', type: 'fk', references: 'customers' }, { ref: 'code', type: 'text', maxLength: 20 }, { ref: 'student_name', type: 'text', maxLength: 120, nullable: true, rules: { copy: { via: 'customer_id', from: 'shown_name', mode: 'always', follow: true } } }],
    },
  ]);
  doc['compatibility'] = { minAdminiumVersion: '0.4.0-rc.20' };
  doc['pages'] = [{ ref: 'studio-people', template: 'page-crud', title: { key: 't', fallback: 'People' }, nav: { group: 'library', icon: 'list', order: 1 }, bindings: { rows: 'customers' } }];
  return doc;
}

describe.each(LEGS)('a name as the person chose it — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let w: Awaited<ReturnType<typeof writerFor>>;
  const certificate = async () => (await h.rows(`select student_name from ${h.real('certificates')} where id = 1`))[0]!['student_name'];
  const person = async () => (await h.rows(`select shown_name from ${h.real('customers')} where id = 1`))[0]!['shown_name'];

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, manifest());
    w = await writerFor(h);
    await w.create('customers', { id: 1, name: 'Ana Maria Sousa', email: 'ana@example.com' });
    await w.create('certificates', { id: 1, customer_id: 1, code: 'C-1' });
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await h.close();
  });

  it.skipIf(!available)('shows initials until the person chooses their full name, on the person and on the certificate', async () => {
    expect(await person()).toBe('A. M. S.');
    expect(await certificate()).toBe('A. M. S.');
  });

  it.skipIf(!available)('follows the person’s choice and their name, both ways', async () => {
    await w.update('customers', 1, { full_name_shown: true });
    expect(await person()).toBe('Ana Maria Sousa');
    expect(await certificate()).toBe('Ana Maria Sousa');
    await w.update('customers', 1, { name: 'Ana Sousa' });
    expect(await certificate()).toBe('Ana Sousa');
    await w.update('customers', 1, { full_name_shown: false });
    expect(await certificate()).toBe('A. S.');
  });
});
