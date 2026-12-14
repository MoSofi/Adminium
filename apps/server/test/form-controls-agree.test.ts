// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The controls a page's form may name: the manifest check and the install
 * read the same list, so a form the check passes is one the install reads —
 * and a control neither has (`file`) is refused by both, never by the
 * install alone.
 */
import { crudFormConfigSchema, FORM_CONTROLS } from '@adminium/engine/config';
import { PAGE_FORM_CONTROLS, PAGE_FORM_RELATION_CONTROLS, type Manifest } from '@adminium/manifest';
import { describe, expect, it } from 'vitest';

import { formIssues } from '../src/apps/manifest-page-config.js';

type ManifestPage = Parameters<typeof formIssues>[1];

/** Whether a form of one field reads as a form. */
const reads = (field: Record<string, unknown>) => crudFormConfigSchema.safeParse({ v: 2, sections: [{ id: 'main', fields: [field] }] }).success;

describe("a page form's controls", () => {
  it('are the same list in the manifest check as in the form the install reads', () => {
    expect([...PAGE_FORM_CONTROLS].sort()).toEqual([...FORM_CONTROLS].sort());
    for (const control of PAGE_FORM_CONTROLS) expect(reads({ column: 'photo', control }), control).toBe(true);
    for (const control of PAGE_FORM_RELATION_CONTROLS) expect(reads({ relation: 'tags', control }), control).toBe(true);
    expect(reads({ relation: 'tags', control: 'select' })).toBe(false);
  });

  it('refuse "file" at install as the check refuses it', () => {
    expect(reads({ column: 'photo', control: 'file' })).toBe(false);
    const manifest = {
      kind: 'app',
      key: 'crew',
      requiredSchema: { tables: [{ ref: 'sign_offs', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'photo', type: 'text', maxLength: 64, nullable: true }] }] },
    } as unknown as Manifest;
    const page = (control?: string) =>
      ({ ref: 'crew-sign-offs', template: 'page-crud', bindings: { rows: 'sign_offs' }, config: { form: { v: 2, sections: [{ id: 'main', fields: [{ column: 'photo', ...(control === undefined ? {} : { control }) }] }] } } }) as unknown as ManifestPage;
    expect(formIssues(manifest, page())).toEqual([]);
    expect(formIssues(manifest, page('file'))).toHaveLength(1);
  });

  it('keep a picker narrowed by another field of the form, and name a field the table does not have', () => {
    expect(reads({ column: 'line_id', control: 'reference', reference: { scope: { field: 'order_id', column: 'order_id' } } })).toBe(true);
    // Kept as written: the picker reads it after the install.
    const kept = crudFormConfigSchema.parse({ v: 2, sections: [{ id: 'main', fields: [{ column: 'line_id', reference: { scope: { field: 'order_id', column: 'order_id' } } }] }] });
    expect((kept.sections[0]!.fields[0] as { reference?: unknown }).reference).toEqual({ scope: { field: 'order_id', column: 'order_id' } });
    const manifest = {
      kind: 'app',
      key: 'shop',
      requiredSchema: { tables: [{ ref: 'proofs', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'order_id', type: 'int', nullable: true }, { ref: 'line_id', type: 'int', nullable: true }] }] },
    } as unknown as Manifest;
    const page = (field: string) =>
      ({ ref: 'shop-proofs', template: 'page-crud', bindings: { rows: 'proofs' }, config: { form: { v: 2, sections: [{ id: 'main', fields: [{ column: 'line_id', reference: { scope: { field, column: 'order_id' } } }] }] } } }) as unknown as ManifestPage;
    expect(formIssues(manifest, page('order_id'))).toEqual([]);
    expect(formIssues(manifest, page('ghost_id'))).toEqual(['"proofs" has no column "ghost_id" to narrow "line_id" by']);
  });

  it('name a column the picked table does not have, which the picker filters its rows on', () => {
    const manifest = {
      kind: 'app',
      key: 'shop',
      requiredSchema: {
        tables: [
          { ref: 'orders', columns: [{ ref: 'id', type: 'int', role: 'pk' }] },
          { ref: 'lines', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'order_id', type: 'fk', references: 'orders' }] },
          { ref: 'proofs', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'order_id', type: 'fk', references: 'orders' }, { ref: 'line_id', type: 'fk', references: 'lines' }] },
        ],
      },
    } as unknown as Manifest;
    const page = (column: string) =>
      ({ ref: 'shop-proofs', template: 'page-crud', bindings: { rows: 'proofs' }, config: { form: { v: 2, sections: [{ id: 'main', fields: [{ column: 'order_id' }, { column: 'line_id', reference: { scope: { field: 'order_id', column } } }] }] } } }) as unknown as ManifestPage;
    expect(formIssues(manifest, page('order_id'))).toEqual([]);
    expect(formIssues(manifest, page('orderid'))).toEqual(['"lines" has no column "orderid" to narrow "line_id" by']);
  });

  it('shows a field only by another field of its form, and never requires one shown only sometimes', () => {
    const manifest = {
      kind: 'app',
      requiredSchema: { tables: [{ ref: 'orders', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'channel', type: 'text', nullable: true }, { ref: 'told', type: 'bool', nullable: true }] }] },
    } as unknown as Manifest;
    const page = (told: Record<string, unknown>, channel = true) =>
      ({ ref: 'shop-orders', template: 'page-crud', bindings: { rows: 'orders' }, config: { form: { v: 2, sections: [{ id: 'main', fields: [...(channel ? [{ column: 'channel' }] : []), { column: 'told', ...told }] }] } } }) as unknown as ManifestPage;
    const desk = { field: 'channel', in: ['desk'] };
    expect(formIssues(manifest, page({ showWhen: desk, help: { 'en-US': 'Read out', 'de-DE': 'Vorlesen' } }))).toEqual([]);
    expect(formIssues(manifest, page({ showWhen: desk }, false))).toEqual(['"told" is shown by "channel", which is no other field of this form']);
    expect(formIssues(manifest, page({ showWhen: { field: 'told', in: [true] } }))).toEqual(['"told" is shown by "told", which is no other field of this form']);
    expect(formIssues(manifest, page({ showWhen: desk, required: true }))).toEqual(['"told" is shown only sometimes, so it is never required']);
  });
});
