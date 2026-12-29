// SPDX-License-Identifier: MIT
/**
 * WHOM AN ISSUED ROW IS FOR.
 *
 * The document of an issued row may be made once, as its original (a table
 * built on a shape with `books`), and is then handed out for good: to the
 * person the row was issued to and to nobody else, on their page, by their
 * link and by email. A row may name several people and hold several
 * addresses (who pays, who gets the gift, a colleague), so the app says which
 * of them it is, and nothing is worked out from the rest:
 *
 * ```json
 * "documents": [{ "kind": "invoice", "issuedTo": { "column": "client_id" }, … }]
 * "documents": [{ "kind": "invoice", "issuedTo": { "via": "order_id", "column": "email" }, … }]
 * ```
 *
 * The column holds the person (a foreign key to one of the app's `people`) or
 * their address, on the row or on the one a foreign key of it points at.
 *
 * An app has said it already where every public entry that hands out the
 * table's documents is `claimedBy` one and the same column.
 */
import { z } from 'zod';

import { refSchema, type ReferenceIssue, type TableIndex } from './refs.js';

export const issuedToSchema = z.object({ via: refSchema.optional(), column: refSchema }).strict();
export type IssuedTo = z.infer<typeof issuedToSchema>;

/** What is read of an app to know it. */
export interface IssuedToView {
  documents?: readonly { table: string; issuedTo?: IssuedTo | undefined; statement?: unknown }[] | undefined;
  publicAccess?: readonly { table: string; documents?: readonly unknown[] | undefined; claimedBy?: { column: string } | undefined }[] | undefined;
}

/** The column that says whom an issued row of a table is for, or null: the app names none. */
export function issuedToOf(app: IssuedToView, table: string): IssuedTo | null {
  const said = (app.documents ?? []).find((one) => one.table === table && one.issuedTo !== undefined)?.issuedTo;
  if (said !== undefined) return said;
  const [column, ...others] = new Set((app.publicAccess ?? []).filter((entry) => entry.table === table && entry.documents !== undefined).map((entry) => entry.claimedBy?.column ?? null));
  return column === undefined || column === null || others.length > 0 ? null : { column };
}

/** Everything wrong with the columns an app's documents name. `people`: the tables whose rows are people. */
export function issuedToIssues(documents: readonly { table: string; issuedTo?: IssuedTo | undefined }[], ctx: { index: TableIndex; people: ReadonlySet<string> }): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  const first = new Map<string, IssuedTo>();
  documents.forEach(({ table, issuedTo }, d) => {
    if (issuedTo === undefined || ctx.index.table(table) === undefined) return;
    const at = (...rest: string[]) => ['documents', d, 'issuedTo', ...rest];
    const { via, column } = issuedTo;
    const other = first.get(table) ?? issuedTo;
    first.set(table, other);
    if (other.via !== via || other.column !== column) out.push({ path: at(), message: `another document of "${table}" names somebody else: a row is issued to one person` });
    let on = table;
    if (via !== undefined) {
      const link = ctx.index.column(table, via);
      if (link?.type !== 'fk' || link.references === undefined || ctx.index.table(link.references) === undefined) {
        out.push({ path: at('via'), message: `"${via}" is not a foreign key of "${table}" to a table of this app` });
        return;
      }
      on = link.references;
    }
    const named = ctx.index.column(on, column) as { type?: string; references?: string; semantic?: string } | undefined;
    if (named === undefined) out.push({ path: at('column'), message: `"${on}" has no column "${column}"` });
    else if (!(named.type === 'fk' && named.references !== undefined && ctx.people.has(named.references)) && !(named.type === 'text' && named.semantic === 'email')) {
      out.push({ path: at('column'), message: `"${on}.${column}" says of nobody who they are: name a foreign key to one of the app's people, or a text column with "semantic": "email"` });
    }
  });
  return out;
}
