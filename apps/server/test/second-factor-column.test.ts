// SPDX-License-Identifier: MIT
/**
 * WHETHER A STAFF MEMBER HAS A SECOND FACTOR (`column.secondFactor`), on
 * every engine. A school's staff rows say yes or no for the person each one
 * names, kept by Adminium: when the row is made or names another person, and
 * on every row naming them when they set one up or take it off. Nobody writes
 * it: a value that would change it is refused; the one it holds, sent back by
 * a form, is dropped as any column Adminium decides is.
 */
import { usersRepo, writeBool } from '@adminium/meta';
import { validateManifest } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { tableRulesFor } from '../src/crud/column-rules.js';
import { syncSecondFactor } from '../src/crud/second-factor.js';
import { installInvoicing, LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.4' }));

const id = { ref: 'id', type: 'int', role: 'pk' };

function school(rule: Record<string, unknown> = { secondFactor: { user: 'user_id' } }): Record<string, unknown> {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'school',
    name: 'School',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'd', fallback: 'A school' },
    categories: ['crm'],
    compatibility: { minAdminiumVersion: '0.4.4' },
    requiredSchema: {
      prefixed: true,
      tables: [
        {
          ref: 'staff',
          columns: [
            id,
            { ref: 'name', type: 'text', maxLength: 80 },
            { ref: 'user_id', type: 'text', maxLength: 36, nullable: true, rules: { staff: true } },
            { ref: 'has_second_factor', type: 'bool', default: false, rules: rule },
          ],
        },
      ],
    },
    pages: [{ ref: 'staff', template: 'page-crud', title: { key: 't', fallback: 'Staff' }, nav: { group: 'school', icon: 'list', order: 1 }, bindings: { rows: 'staff' } }],
    frontends: [{ side: 'staff', kind: 'spa' }],
  };
}

it('refuses the rule on a column that is no bool with a default, or naming no staff column', () => {
  const said = (doc: Record<string, unknown>) => {
    const checked = validateManifest(doc);
    return checked.ok ? [] : checked.issues.map((issue) => issue.message);
  };
  expect(said(school())).toEqual([]);
  expect(said(school({ secondFactor: { user: 'name' } }))).toContainEqual('"staff.name" holds no staff member (rules.staff)');
  expect(said(school({ secondFactor: { user: 'gone' } }))).toContainEqual('"staff" has no column "gone"');
  const plain = school();
  const column = ((plain['requiredSchema'] as { tables: { columns: Record<string, unknown>[] }[] }).tables[0]!.columns[3]!);
  delete column['default'];
  expect(said(plain)).toContainEqual('whether a person has a second factor is kept in a bool column with a default');
});

describe.each(LEGS)('whether a staff member has a second factor — %s', (dialect, available) => {
  let h: InvoicingHarness;
  let w: Awaited<ReturnType<typeof writerFor>>;
  let ana: string;
  let bo: string;
  const factor = async (row: unknown) => {
    const [found] = await h.rows(`SELECT has_second_factor AS f FROM ${h.real('staff')} WHERE id = ${String(row)}`);
    const value = found!['f'];
    return value === true || value === 1 || value === '1';
  };
  /** A person sets one up or takes it off, as the sign-in routes do, and the staff rows are told. */
  const turn = async (userId: string, on: boolean) => {
    await h.meta.db.updateTable('adminium_users').set({ totpEnabled: writeBool(h.meta, on) }).where('id', '=', userId).execute();
    const { db, dialect: engine } = await h.manager.data(h.connectionId);
    return syncSecondFactor(
      {
        connections: async () => [h.connectionId],
        tables: async () => {
          const table = w.targetOf('staff');
          return [{ id: table.table.id, secondFactors: tableRulesFor(table)?.secondFactors ?? [] }];
        },
        db: async () => ({ db: db as never, dialect: engine }),
      },
      userId,
      on,
    );
  };

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, school());
    w = await writerFor(h, 'UTC');
    ana = (await usersRepo(h.meta).create({ email: 'ana@school.dev', name: 'Ana' })).id;
    bo = (await usersRepo(h.meta).create({ email: 'bo@school.dev', name: 'Bo' })).id;
  }, 180_000);
  afterAll(async () => {
    if (available) await h.close();
  });

  it.runIf(available)("says no for a person with none, yes once they set one up, and no again once they take it off — nobody writing it", async () => {
    const row = await w.create('staff', { name: 'Ana', user_id: ana });
    expect(await factor(row['id'])).toBe(false);
    expect(await turn(ana, true)).toBe(1);
    expect(await factor(row['id'])).toBe(true);
    await turn(ana, false);
    expect(await factor(row['id'])).toBe(false);
  });

  it.runIf(available)('says no for a row that names nobody, and works it out again when the row names another person', async () => {
    await turn(bo, true);
    const nobody = await w.create('staff', { name: 'Temp' });
    expect(await factor(nobody['id'])).toBe(false);
    await w.update('staff', nobody['id'], { user_id: bo });
    expect(await factor(nobody['id'])).toBe(true);
    // A new row for a person who has one says so from the start.
    const made = await w.create('staff', { name: 'Bo', user_id: bo });
    expect(await factor(made['id'])).toBe(true);
    await w.update('staff', nobody['id'], { user_id: null });
    expect(await factor(nobody['id'])).toBe(false);
  });

  it.runIf(available)('refuses a writer who would change it, and drops the value it already holds', async () => {
    const row = await w.create('staff', { name: 'Cy', user_id: ana });
    await expect(w.update('staff', row['id'], { has_second_factor: true })).rejects.toMatchObject({ statusCode: 422, code: 'ADMINIUM_DECIDES' });
    await expect(w.create('staff', { name: 'Di', user_id: ana, has_second_factor: true })).rejects.toMatchObject({ code: 'ADMINIUM_DECIDES' });
    // A form sending the row back as it reads changes nothing and is let through.
    await w.update('staff', row['id'], { name: 'Cy Lee', has_second_factor: false });
    expect(await factor(row['id'])).toBe(false);
  });
});
