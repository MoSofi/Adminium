// SPDX-License-Identifier: MIT
/**
 * WHO READS WHAT HAPPENED TO A ROW (`table.history: "named"`).
 *
 * Whoever reads a row may also ask when it was changed, how and by whom. On
 * most tables that is right. On a rota it is not: a colleague sees that
 * somebody works on Friday, and not that the shift was moved yesterday. A
 * table with this word tells its rows' history only to a role that names it,
 * `table:@<ref>:history` beside `table:@<ref>:read`. For a role limited to
 * some rows (`limits.<ref>.rows.read`), the history it reads is those rows'.
 *
 * It holds the record's own history, the history of its removed rows, the
 * activity log, and everything that names who last changed a field. Without
 * the word nothing changes: who reads the row reads its history.
 *
 * On a table of an add-on, an app's role asks for it by `actions:
 * ["read", "history"]`, and `appGrants.actions` says whether it may have it.
 *
 * Pure: no I/O.
 */
import type { ReferenceIssue } from './refs.js';
import { grantsOf, type RoleShape } from './roles.js';

export interface HistoryTableShape {
  ref: string;
  history?: 'named' | undefined;
  appGrants?: { actions: readonly string[] } | undefined;
}

const GRANT = /^table:@([A-Za-z0-9_]+):history$/;

/** Everything wrong with who may read the history of the manifest's own tables. */
export function rowHistoryIssues(tables: readonly HistoryTableShape[], roles: readonly RoleShape[]): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  const said = new Set(tables.filter((table) => table.history === 'named').map((table) => table.ref));
  const known = new Set(tables.map((table) => table.ref));
  tables.forEach((table, t) => {
    // A right nobody asks for would be given for nothing, and look like a wall that is not there.
    if (table.appGrants?.actions.includes('history') === true && table.history !== 'named') {
      out.push({ path: ['requiredSchema', 'tables', t, 'appGrants', 'actions'], message: `whoever reads "${table.ref}" reads its history: give the table "history": "named" to say who may, or take "history" out` });
    }
  });
  roles.forEach((role, r) => {
    const grants = grantsOf(role, roles);
    (role.permissions ?? []).forEach((grant, g) => {
      const ref = GRANT.exec(grant)?.[1];
      if (ref === undefined || !known.has(ref)) return;
      const path = ['roles', r, 'permissions', g];
      if (!said.has(ref)) out.push({ path, message: `whoever reads "${ref}" reads its history: give the table "history": "named" to say who may, or take this grant out` });
      else if (!grants.has(`table:@${ref}:read`)) out.push({ path, message: `"${grant}" shows what happened to the rows the role reads: give it "table:@${ref}:read" too` });
    });
  });
  return out;
}
