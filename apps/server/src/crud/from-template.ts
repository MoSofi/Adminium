// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A ROW MADE FROM A TEMPLATE (`table.fromTemplate`): a row created with its
 * template link filled gets one row of the rule's `children` for each row of
 * `tasks` that template has, in their order, with the `copy` columns' values.
 *
 * This module only says which rows: the write service makes them as the rows
 * below a create of a tree (`createTree`), so each is written as any row of
 * its table is (its copies, formulas, stamps, states and checks), in the same
 * transaction as the row they hang from, every row or none. A single create
 * of such a row becomes that tree, and a tree's own rows are given theirs, so
 * every door that creates the row gives the same rows.
 *
 * A table without the rule is untouched: nothing here is read for it.
 */
import { FROM_TEMPLATE_MAX } from '@adminium/manifest';

import type { EffectiveModel, TableFromTemplateRule } from '../connections/effective-schema.js';
import { ValidationFailedError } from '../errors.js';
import type { ResolvedTable } from './identifiers.js';
import type { Row } from './mask.js';
import type { WriteTarget } from './write-context.js';
import type { TreeNode } from './write-tree.js';

/** The rows a template hands to a new row, as nodes below it in a tree. */
export interface TemplateRows {
  children: ResolvedTable;
  /** The child's link to the new row, and the new row's key that fills it. */
  via: { column: string; parentKey: string };
  rows: Row[];
}

const blank = (value: unknown): boolean => value === null || value === undefined || value === '';

/** The one-column link from one table to another, from the model's relations. */
function linkOf(target: WriteTarget, from: string, to: string): { column: string; key: string } | null {
  const found = target.view.model.relations.filter((relation) => relation.through === null && relation.from.tableId === from && relation.to.tableId === to && relation.from.columns.length === 1 && relation.to.columns.length === 1);
  return found.length === 1 ? { column: found[0]!.from.columns[0]!, key: found[0]!.to.columns[0]! } : null;
}

/** The table's rule, when it has one. */
export const fromTemplateOf = (table: ResolvedTable): TableFromTemplateRule | undefined => (table.table as { fromTemplate?: TableFromTemplateRule } | undefined)?.fromTemplate;

/** What is wrong with a stored rule against the live model, or null: the tables it names, and the one link between each pair. */
export function fromTemplateRuleIssue(value: Record<string, unknown>, table: { id: string; name: string; columns: readonly { name: string }[] }, model: { tables: readonly { id: string }[]; relations: readonly Pick<EffectiveModel['relations'][number], 'through' | 'from' | 'to'>[] }): string | null {
  const { column, tasks, children } = value as { column: string; tasks: string; children: string };
  if (!table.columns.some((one) => one.name === column)) return `"${table.name}" has no column "${column}".`;
  for (const id of [tasks, children]) if (!model.tables.some((one) => one.id === id)) return `"${id}" is not a table here.`;
  const one = (from: string, to: string, by?: string): boolean => model.relations.filter((relation) => relation.through === null && relation.from.tableId === from && relation.to.tableId === to && relation.from.columns.length === 1 && (by === undefined || relation.from.columns[0] === by)).length === 1;
  const template = model.relations.find((relation) => relation.through === null && relation.from.tableId === table.id && relation.from.columns.length === 1 && relation.from.columns[0] === column)?.to.tableId;
  if (template === undefined || !one(table.id, template, column)) return `"${table.name}.${column}" links to no template.`;
  if (!one(tasks, template)) return `"${tasks}" has not exactly one link to the template.`;
  if (!one(children, table.id)) return `"${children}" has not exactly one link to "${table.name}".`;
  return null;
}

/** Whether a row with these values is made from a template. */
export function namesTemplate(table: ResolvedTable, values: Row): boolean {
  const rule = fromTemplateOf(table);
  return rule !== undefined && !blank(values[rule.column]);
}

/**
 * The rows the template named in `values` gives, read on `target.db`; null
 * when the table has no rule or the row names no template.
 */
export async function templateRowsOf(target: WriteTarget, values: Row): Promise<TemplateRows | null> {
  const rule = fromTemplateOf(target.table);
  if (rule === undefined || blank(values[rule.column])) return null;
  const broken = (): never => {
    throw new ValidationFailedError('This table\'s template rule names a link that is not here.', { table: target.table.id, reason: 'from-template' });
  };
  // The template is the row this table's link points at.
  const templateTable = target.view.model.relations.find((relation) => relation.through === null && relation.from.tableId === target.table.id && relation.from.columns.length === 1 && relation.from.columns[0] === rule.column)?.to.tableId ?? broken();
  const taskLink = linkOf(target, rule.tasks, templateTable) ?? broken();
  const childLink = linkOf(target, rule.children, target.table.id) ?? broken();
  let tasks: ResolvedTable;
  let children: ResolvedTable;
  try {
    tasks = target.view.table(rule.tasks);
    children = target.view.table(rule.children);
  } catch {
    return broken();
  }
  const order = tasks.primaryKey[0] ?? taskLink.column;
  const read = (await target.db
    .selectFrom(tasks.id as never)
    .selectAll()
    .where(target.db.dynamic.ref(taskLink.column), '=', values[rule.column] as never)
    .orderBy(order as never)
    .limit(FROM_TEMPLATE_MAX + 1)
    .execute()) as Row[];
  if (read.length > FROM_TEMPLATE_MAX) throw new ValidationFailedError(`A template gives a row ${String(FROM_TEMPLATE_MAX)} rows at most.`, { fields: { [rule.column]: { code: 'too-many' } } });
  const rows = read.map((task) => Object.fromEntries(rule.copy.filter((column) => children.columns.has(column)).map((column) => [column, task[column] instanceof Date ? (task[column] as Date).toISOString() : task[column]])));
  return { children, via: { column: childLink.column, parentKey: childLink.key }, rows };
}

/** The template's rows as nodes below `node`, numbered after the rows it already has of that table. */
export function templateNodes(node: Pick<TreeNode, 'at' | 'children' | 'target'>, made: TemplateRows): TreeNode[] {
  const name = made.children.name;
  const before = node.children.filter((child) => child.name === name).length;
  return made.rows.map((values, index) => ({ name, target: { ...node.target, table: made.children }, values, via: made.via, at: [...node.at, name, before + index], children: [] }));
}

/**
 * A tree with every row's template rows below it: the root's and each row's
 * one level down (a row two levels down has no level below it, so one made
 * from a template there is refused). Answers how many rows it added.
 */
export async function withTemplateRows(root: TreeNode): Promise<{ root: TreeNode; added: number }> {
  let added = 0;
  const expand = async (node: TreeNode, depth: number): Promise<TreeNode> => {
    const children: TreeNode[] = [];
    for (const child of node.children) children.push(await expand(child, depth + 1));
    if (!namesTemplate(node.target.table, node.values)) return children === node.children ? node : { ...node, children };
    if (depth >= 2) throw new ValidationFailedError('A row two levels down is made from no template: make it on its own.', { table: node.target.table.id, reason: 'from-template-depth' });
    const made = await templateRowsOf(node.target, node.values);
    if (made === null) return { ...node, children };
    const extra = templateNodes({ ...node, children }, made);
    added += extra.length;
    return { ...node, children: [...children, ...extra] };
  };
  return { root: await expand(root, 0), added };
}
