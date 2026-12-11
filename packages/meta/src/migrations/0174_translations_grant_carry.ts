// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0174 — editing the words becomes a grant of its own.
 *
 * Until now a role that could change the settings could change the words;
 * from this wave that takes `system:translations:manage`. So that nobody loses
 * what they could do, every role that holds `settings.manage` when this runs is
 * given `translations.manage` once — except Super Admin, which needs no grant,
 * and an app's own roles, which never held either.
 *
 * Once only: a role made later, or one whose words grant is taken away later,
 * is left as it is. The built-in roles are given it by their seed, which also
 * covers a fresh install, where this wave runs before any role exists.
 */
import type { Kysely } from 'kysely';

import { newId } from '../ids.js';
import { metaTable } from '../prefix.js';

type GrantDb = Kysely<{
  [key: string]: {
    id: string;
    slug: string;
    appKey: string | null;
    roleId: string;
    resourceKind: string;
    resourceRef: string;
    actions: unknown;
  };
}>;

/** `{ "allowed": true }`, stored as text (SQLite, MySQL) or as JSON (Postgres). */
function allowed(actions: unknown): boolean {
  let value = actions;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value) as unknown;
    } catch {
      return false;
    }
  }
  return typeof value === 'object' && value !== null && (value as { allowed?: unknown }).allowed === true;
}

// No column-helpers parameter: this wave moves data, not shape.
export async function up(db: Kysely<unknown>): Promise<void> {
  const grants = db as unknown as GrantDb;
  const holders = await grants
    .selectFrom(metaTable('role_permissions'))
    .select(['roleId', 'actions'])
    .where('resourceKind', '=', 'system')
    .where('resourceRef', '=', 'settings.manage')
    .execute();
  for (const holder of holders) {
    if (!allowed(holder.actions)) continue;
    const role = await grants
      .selectFrom(metaTable('roles'))
      .select(['slug', 'appKey'])
      .where('id', '=', holder.roleId)
      .executeTakeFirst();
    if (role === undefined || role.appKey !== null || role.slug === 'super-admin') continue;
    const existing = await grants
      .selectFrom(metaTable('role_permissions'))
      .select('id')
      .where('roleId', '=', holder.roleId)
      .where('resourceKind', '=', 'system')
      .where('resourceRef', '=', 'translations.manage')
      .executeTakeFirst();
    if (existing !== undefined) continue;
    await grants
      .insertInto(metaTable('role_permissions'))
      .values({
        id: newId('perm'),
        roleId: holder.roleId,
        resourceKind: 'system',
        resourceRef: 'translations.manage',
        actions: JSON.stringify({ allowed: true }),
      } as never)
      .execute();
  }
}
