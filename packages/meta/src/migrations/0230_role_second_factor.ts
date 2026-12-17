// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0230 — a role that needs a second factor (plan 92 LA23).
 *
 * `adminium_roles.second_factor`: an app's role whose manifest says
 * `secondFactor: true`. A person holding it who has not set up a second
 * factor is granted nothing by it until they have (`rbac/resolver.ts`), as a
 * role of a switched-off app grants nothing. False on every role there is.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const roles = metaTable('roles');
  if (!(await columnExists(db, c.dialect, roles, 'second_factor'))) {
    await db.schema.alterTable(roles).addColumn('second_factor', c.bool, (col) => col.notNull().defaultTo(c.boolDefault(false))).execute();
  }
}
