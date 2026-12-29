// SPDX-License-Identifier: MIT
/**
 * A limit on the values of a new row, on a column whose value Adminium works
 * out itself: refused in a manifest that comes in, and only a warning in one
 * an install already keeps, so what is installed goes on running.
 */
import { readdirSync, readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { validateManifest } from '../src/index.js';

type Doc = Record<string, unknown>;
const id = { ref: 'id', type: 'int', role: 'pk' };

function manifest(limit: Doc | null, entry: Doc | null = null): Doc {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'till',
    name: 'Till',
    version: '1.0.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'd', fallback: 'A till.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: '0.3.35' },
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'sales', columns: [id, { ref: 'state', type: 'text', maxLength: 20, default: 'open' }, { ref: 'taken', type: 'decimal', scale: 2, nullable: true, rules: { rollup: { from: 'payments', via: 'sale_id', sum: 'amount' } } }] },
        {
          ref: 'payments',
          columns: [
            id,
            { ref: 'sale_id', type: 'fk', references: 'sales' },
            { ref: 'amount', type: 'decimal', scale: 2, default: 0 },
            { ref: 'method', type: 'enum', enum: ['online', 'cash'], default: 'online' },
            { ref: 'sale_state', type: 'text', maxLength: 20, nullable: true, rules: { copy: { via: 'sale_id', from: 'state' } } },
          ],
        },
      ],
    },
    pages: [{ ref: 'till-sales', template: 'page-crud', title: { key: 't', fallback: 'Sales' }, nav: { group: 'library', icon: 'list', order: 1 }, bindings: { rows: 'sales' } }],
    roles: limit === null ? [] : [{ key: 'desk', name: 'Desk', permissions: ['table:@payments:read', 'table:@payments:create'], limits: { payments: limit } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }, ...(entry === null ? [] : [{ side: 'customer', kind: 'spa', entry: 'index.html' }])],
    ...(entry === null ? {} : { publicAccess: [{ table: 'sales', methods: ['GET'], select: ['id'] }, { table: 'payments', methods: ['POST'], humanCheck: true, select: ['id'], ...entry }] }),
  };
}
const incoming = (doc: Doc) => {
  const result = validateManifest(doc, { incoming: true });
  return result.ok ? [] : result.issues.map((issue) => `${issue.path}: ${issue.message}`);
};
const kept = (doc: Doc) => {
  const result = validateManifest(doc);
  expect(result.ok, JSON.stringify(result.ok ? [] : result.issues)).toBe(true);
  return result.warnings.filter((warning) => warning.message.includes('is worked out by Adminium')).map((warning) => warning.path);
};

describe('a limit on the values of a new row', () => {
  it('on a column somebody fills is taken', () => {
    const doc = manifest({ creatable: ['sale_id', 'amount', 'method', 'sale_state'], creatableValues: { method: ['cash'] } });
    expect(incoming(doc)).toEqual([]);
    expect(kept(doc)).toEqual([]);
  });

  it('on a copied column is refused as it comes in, and a warning once it is installed', () => {
    const doc = manifest({ creatable: ['sale_id', 'amount', 'sale_state'], creatableValues: { sale_state: ['open'] } });
    const said = incoming(doc);
    expect(said).toHaveLength(1);
    expect(said[0]).toMatch(/^roles\.0\.limits\.payments\.creatableValues\.sale_state: the value of "payments\.sale_state" is worked out by Adminium \(copy\)/);
    expect(kept(doc)).toEqual(['roles.0.limits.payments.creatableValues.sale_state']);
  });

  it("a visitor's entry on a column somebody fills is taken", () => {
    expect(incoming(manifest(null, { writable: ['method'], writableValues: { method: ['cash'] } }))).toEqual([]);
  });

  it('no released manifest here has one', () => {
    const dir = new URL('./fixtures/released/', import.meta.url);
    const files = readdirSync(dir).filter((file) => file.endsWith('.manifest.json'));
    expect(files.length).toBeGreaterThan(10);
    for (const file of files) {
      const result = validateManifest(JSON.parse(readFileSync(new URL(file, dir), 'utf8')), { incoming: true });
      expect(result.ok ? [] : result.issues, file).toEqual([]);
    }
  });
});
