// SPDX-License-Identifier: MIT
/**
 * What a column of an add-on's table holds, for handing its rows to the person
 * they are about: whether it holds words at all, and what is never handed out
 * (`held-tables.ts`, `held-trail.ts`).
 */

/** A column as the add-on's manifest declares it: its type, the table it links to, and the rules that say what it holds. */
export interface DeclaredColumn {
  ref: string;
  type: string;
  references?: string | undefined;
  rules?: Readonly<Record<string, unknown>> | undefined;
}

/** Column types that hold no words: an amount, a day, a state, a link. */
const WORDLESS = new Set(['id', 'int', 'bigint', 'decimal', 'money', 'float', 'bool', 'enum', 'date', 'timestamptz', 'time', 'uuid', 'fk']);
/** A column that says which member of staff did something (`issued_by`). */
const DONE_BY = /(^|_)by$/;

export const isWordless = (column: DeclaredColumn): boolean => WORDLESS.has(column.type);

/** Never handed out, whoever holds the row. */
export function keptBack(column: DeclaredColumn): boolean {
  const rules = column.rules ?? {};
  const stamp = (rules['stamp'] as { set?: unknown } | undefined)?.set;
  return rules['code'] !== undefined || rules['customerKey'] !== undefined || (typeof stamp === 'string' && stamp.startsWith('user')) || (!isWordless(column) && DONE_BY.test(column.ref));
}
