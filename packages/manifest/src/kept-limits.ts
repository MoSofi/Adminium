// SPDX-License-Identifier: MIT
/**
 * LIMITS ON VALUES THAT ARE NOT KEPT. A role's `creatableValues` and a public
 * entry's `writableValues` say what a new row may be given in a column. They
 * are judged on what is sent, and a column left out as if its default had been
 * sent. A column whose value Adminium works out (a copy, a stamp, a total, a
 * setting's value) takes that value whoever writes, after the limit was asked:
 * the limit would read as kept and is not. So a manifest does not write one.
 */
import type { ReferenceIssue } from './refs.js';

/** The column rules that give a new row a value of Adminium's own. */
const WORKED_OUT = ['copy', 'default', 'sequence', 'format', 'code', 'formula', 'perNight', 'lookup', 'linkBy', 'band', 'rollup', 'stamp', 'customerKey'] as const;

type Values = Readonly<Record<string, unknown>> | undefined;
interface Entry {
  table: string;
  methods?: readonly string[] | undefined;
  writableValues?: Values;
  defaults?: Values;
  requires?: readonly string[] | undefined;
  children?: Readonly<Record<string, unknown>> | undefined;
}
interface Limits {
  requiredSchema?: { tables: readonly { ref: string; columns: readonly { ref: string; rules?: unknown }[] }[] } | undefined;
  roles?: readonly { limits?: Readonly<Record<string, { creatableValues?: Values }>> | undefined }[] | undefined;
  publicAccess?: readonly Entry[] | undefined;
}

/** Every limit on the values of a new row that names a column Adminium works the value of out itself. */
export function limitsNotKept(m: Limits): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  const ruleOf = (table: string, column: string): string | undefined => {
    const tables = m.requiredSchema?.tables ?? [];
    const rules = (tables.find((one) => one.ref === table)?.columns.find((one) => one.ref === column)?.rules ?? {}) as Record<string, unknown>;
    // A total's balance is kept in a column of its own, named by the total.
    const balance = tables.some((one) => one.ref === table && one.columns.some((other) => (other.rules as { rollup?: { balance?: { column?: unknown } } } | undefined)?.rollup?.balance?.column === column));
    return WORKED_OUT.find((rule) => rules[rule] !== undefined) ?? (balance ? 'rollup' : undefined);
  };
  const judge = (table: string, values: Values, path: (string | number)[], given: ReadonlySet<string>): void => {
    for (const column of Object.keys(values ?? {})) {
      const rule = given.has(column) ? undefined : ruleOf(table, column);
      if (rule === undefined) continue;
      out.push({
        path: [...path, column],
        message: `the value of "${table}.${column}" is worked out by Adminium (${rule}), so a limit on the values a new row may be given there is not kept: take "${column}" out of the limit, or the rule off the column`,
      });
    }
  };
  (m.roles ?? []).forEach((role, r) => {
    for (const [table, limit] of Object.entries(role.limits ?? {})) judge(table, limit.creatableValues, ['roles', r, 'limits', table, 'creatableValues'], new Set());
  });
  // A column the entry fills itself, or asks every new row for, is never left to the rule.
  const entryOf = (table: string, entry: Omit<Entry, 'table'>, path: (string | number)[]): void => {
    judge(table, entry.writableValues, [...path, 'writableValues'], new Set([...Object.keys(entry.defaults ?? {}), ...(entry.requires ?? [])]));
    for (const [child, below] of Object.entries(entry.children ?? {})) entryOf(child, below as Omit<Entry, 'table'>, [...path, 'children', child]);
  };
  (m.publicAccess ?? []).forEach((entry, e) => {
    if ((entry.methods ?? []).includes('POST')) entryOf(entry.table, entry, ['publicAccess', e]);
  });
  return out;
}
