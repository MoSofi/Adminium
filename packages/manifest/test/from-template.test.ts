// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A row made from a template (`fromTemplate`): a list created with its
 * template link filled gets that template's tasks as its own. A word of the
 * plan 81 floor, an app's alone, checked against the tables it names.
 */
import { describe, expect, it } from 'vitest';

import { FROM_TEMPLATE_MAX, LEAVE_MIN, WORD_FLOORS, fromTemplateIssues, installFloorWords, validateManifest } from '../src/index.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
type Doc = Record<string, unknown>;

const RULE = { column: 'template_id', tasks: 'template_tasks', children: 'tasks', copy: ['title', 'offset'] };

function manifest(rule: Doc | null = RULE, options: { floor?: string; tables?: (tables: Doc[]) => Doc[] } = {}): Doc {
  const tables: Doc[] = [
    { ref: 'templates', columns: [id, { ref: 'name', type: 'text', maxLength: 80 }] },
    { ref: 'template_tasks', columns: [id, { ref: 'template_id', type: 'fk', references: 'templates' }, { ref: 'title', type: 'text', maxLength: 80 }, { ref: 'offset', type: 'int', default: 0 }] },
    { ref: 'lists', columns: [id, { ref: 'template_id', type: 'fk', references: 'templates', nullable: true }], ...(rule === null ? {} : { fromTemplate: rule }) },
    { ref: 'tasks', columns: [id, { ref: 'list_id', type: 'fk', references: 'lists' }, { ref: 'title', type: 'text', maxLength: 80 }, { ref: 'offset', type: 'int', default: 0 }] },
  ];
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'lists',
    name: 'Lists',
    version: '1.0.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'AGPL-3.0-only',
    description: { key: 'd', fallback: 'Checklists.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: options.floor ?? LEAVE_MIN },
    requiredSchema: { prefixed: true, tables: options.tables?.(tables) ?? tables },
    pages: [{ ref: 'lists-tasks', template: 'page-crud', title: { key: 'p', fallback: 'Tasks' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'tasks' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
  };
}

const issues = (doc: unknown) => {
  const result = validateManifest(doc);
  return result.ok ? [] : result.issues.map((issue) => `${issue.path}: ${issue.message}`);
};
const at = (path: string) => `requiredSchema.tables.2.fromTemplate${path}`;

describe('a row made from a template', () => {
  it('is a word of the plan 81 floor, named where the table says it', () => {
    expect(WORD_FLOORS['table.fromTemplate']).toBe(LEAVE_MIN);
    expect(installFloorWords(manifest())).toContainEqual({ word: 'table.fromTemplate', path: 'requiredSchema.tables.2.fromTemplate' });
    expect(installFloorWords(manifest(null)).map((one) => one.word)).not.toContain('table.fromTemplate');
    expect(FROM_TEMPLATE_MAX).toBe(100);
  });

  it('takes a link to a template, its tasks\' table and the new row\'s, and what each task copies', () => {
    expect(issues(manifest())).toEqual([]);
  });

  it('is refused under the plan 81 floor', () => {
    expect(issues(manifest(RULE, { floor: '0.3.70' })).join('\n')).toContain('table.fromTemplate');
  });

  it('refuses a column that is no link, and tables that are not the app\'s', () => {
    expect(issues(manifest({ ...RULE, column: 'name' }))).toEqual([expect.stringContaining(`${at('.column')}: "name" is not a link of "lists"`)]);
    expect(issues(manifest({ ...RULE, tasks: 'steps' }))).toEqual([expect.stringContaining(`${at('.tasks')}: "steps" is not a table of this app`)]);
    expect(issues(manifest({ ...RULE, children: 'lists' })).join('\n')).toContain('three tables');
  });

  it('refuses a table with no link, or two, to the other', () => {
    const twice = (tables: Doc[]) => tables.map((table) => (table['ref'] === 'tasks' ? { ...table, columns: [...(table['columns'] as Doc[]), { ref: 'other_list_id', type: 'fk', references: 'lists', nullable: true }] } : table));
    expect(issues(manifest(RULE, { tables: twice })).join('\n')).toContain('"tasks" has 2 links to "lists"');
    const none = (tables: Doc[]) => tables.map((table) => (table['ref'] === 'template_tasks' ? { ...table, columns: (table['columns'] as Doc[]).filter((column) => column['ref'] !== 'template_id') } : table));
    expect(issues(manifest(RULE, { tables: none })).join('\n')).toContain('"template_tasks" has 0 links to "templates"');
  });

  it('refuses a copy of a column one side lacks, a key, a link, or one copied twice', () => {
    expect(issues(manifest({ ...RULE, copy: ['title', 'name'] })).join('\n')).toContain('"name" is not a column of "template_tasks"');
    expect(issues(manifest({ ...RULE, copy: ['id'] })).join('\n')).toContain('a key or a link');
    expect(issues(manifest({ ...RULE, copy: ['template_id'] })).join('\n')).toContain('a key or a link');
    expect(issues(manifest({ ...RULE, copy: ['title', 'title'] })).join('\n')).toContain('copied twice');
  });

  it('is an app\'s word: refused on an add-on\'s table', () => {
    const tables = (manifest()['requiredSchema'] as { tables: Parameters<typeof fromTemplateIssues>[2] }).tables;
    expect(fromTemplateIssues(tables[2]!, RULE, tables, 'add-on', (...rest) => ['requiredSchema', 'tables', 2, ...rest])).toEqual([{ path: ['requiredSchema', 'tables', 2, 'fromTemplate'], message: '"fromTemplate" is not read on an add-on\'s table' }]);
    expect(fromTemplateIssues(tables[2]!, RULE, tables, 'app', (...rest) => ['requiredSchema', 'tables', 2, ...rest])).toEqual([]);
  });

  it('takes no word it does not know', () => {
    expect(issues(manifest({ ...RULE, max: 5 })).length).toBeGreaterThan(0);
  });
});
