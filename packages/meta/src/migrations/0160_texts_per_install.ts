// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0160 — customers' texts belong to an install, not to an app key.
 *
 * The same app may be installed once per database, and on a server that runs
 * one app for several businesses (a shop per database) each install is its
 * own business. A text, its conversation and its delivery named their app by
 * the bare key (`shop`), and a role's `texts:shop:read` read every install's
 * conversations. From this wave they name it by the install's grant key: the
 * bare key for the install that owns the bare addresses, `<key>~<slug>` for a
 * later one (`shop~b`), as shipping's grants already do. The bare install's
 * rows keep their key, so on a server with one install of each app nothing
 * changes. A later install's rows move to its own key:
 *
 *  - its roles' `texts-read|reply/<key>` grants (an `app` row), by the role's
 *    install (`manifest_id`);
 *  - the deliveries an app's outbox sent, by the database its report goes
 *    back to (`report_target.connectionId`);
 *  - the conversations about a record, by the record's database; a
 *    conversation with no record, by the deliveries its messages carry when
 *    they all name one later install;
 *  - the "replies read" switch set for the key: each later install starts
 *    with it, as it applied to every install until now.
 *
 * Anything that cannot be told apart stays with the bare install, whose
 * owner read it before this wave as well.
 *
 * ─── THE COLUMNS GROW ─────────────────────────────────────────────────────
 * A grant key is a key (`str(80)`), `~` and a slug (`str(32)`): up to 113
 * characters, where the three columns that hold it were 64 wide (a bare key
 * over 64 never fitted either). They become {@link TEXT_APP_MAX}, on
 * PostgreSQL and MySQL; SQLite's are already `text` and enforce no length.
 * `test/migrations.texts-per-install.test.ts` writes the full width on every
 * engine.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';

/** The widest app a text names: an 80-character key, `~` and a 32-character slug, with room to spare. */
export const TEXT_APP_MAX = 120;

/** Widens a text's app column; MySQL has no `ALTER COLUMN … TYPE`, so it restates the column (`notNull` where it was). */
async function widen(db: Kysely<unknown>, c: ColumnHelpers, table: string, column: string, notNull: boolean): Promise<void> {
  if (c.dialect === 'sqlite') return;
  const alter = db.schema.alterTable(metaTable(table));
  if (c.dialect === 'mysql') {
    await alter.modifyColumn(column, c.str(TEXT_APP_MAX), (col) => (notNull ? col.notNull() : col)).execute();
    return;
  }
  await alter.alterColumn(column, (col) => col.setDataType(c.str(TEXT_APP_MAX))).execute();
}

type Db = Kysely<Record<string, Record<string, unknown>>>;

interface Install {
  id: string;
  manifestKey: string;
  instanceSlug: string;
  connectionId: string | null;
}

const TEXT_GRANT = /^texts-(read|reply)\/([^/]+)$/;

const grantKeyOf = (install: Install): string => (install.instanceSlug === '' ? install.manifestKey : `${install.manifestKey}~${install.instanceSlug}`);

/** The connection a delivery's report goes back to, from its stored JSON (text on every engine). */
function reportConnection(value: unknown): string | null {
  let parsed: unknown = value;
  if (typeof value === 'string') {
    try {
      parsed = JSON.parse(value);
    } catch {
      return null;
    }
  }
  const connectionId = (parsed as { connectionId?: unknown } | null)?.connectionId;
  return typeof connectionId === 'string' && connectionId !== '' ? connectionId : null;
}

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  await widen(db, c, 'text_threads', 'app_key', true);
  await widen(db, c, 'text_reply_switches', 'app_key', true);
  await widen(db, c, 'text_deliveries', 'about_app', false);

  const any = db as unknown as Db;
  const installs = (await any
    .selectFrom(metaTable('manifests'))
    .select(['id', 'manifestKey', 'instanceSlug', 'connectionId'])
    .where('kind', '=', 'app')
    .execute()) as unknown as Install[];
  const later = installs.filter((one) => one.instanceSlug !== '');
  if (later.length === 0) return;
  const byId = new Map(installs.map((one) => [one.id, one]));
  /** A later install of `key` on `connectionId` (one install of a key per database), or undefined. */
  const laterOn = (key: string, connectionId: string | null): Install | undefined =>
    connectionId === null ? undefined : later.find((one) => one.manifestKey === key && one.connectionId === connectionId);

  // ── the roles' grants ─────────────────────────────────────────────────────
  const permissions = metaTable('role_permissions');
  const roles = (await any.selectFrom(metaTable('roles')).select(['id', 'manifestId']).where('manifestId', 'is not', null).execute()) as { id: string; manifestId: string }[];
  for (const role of roles) {
    const install = byId.get(role.manifestId);
    if (install === undefined || install.instanceSlug === '') continue;
    const rows = (await any.selectFrom(permissions).select(['id', 'resourceRef']).where('roleId', '=', role.id).where('resourceKind', '=', 'app').execute()) as { id: string; resourceRef: string }[];
    for (const row of rows) {
      const match = TEXT_GRANT.exec(row.resourceRef);
      if (match === null || match[2] !== install.manifestKey) continue;
      const ref = `texts-${match[1]!}/${grantKeyOf(install)}`;
      const taken = await any.selectFrom(permissions).select('id').where('roleId', '=', role.id).where('resourceKind', '=', 'app').where('resourceRef', '=', ref).executeTakeFirst();
      if (taken === undefined) await any.updateTable(permissions).set({ resourceRef: ref }).where('id', '=', row.id).execute();
      else await any.deleteFrom(permissions).where('id', '=', row.id).execute();
    }
  }

  const keys = [...new Set(later.map((one) => one.manifestKey))];

  // ── the deliveries an app's outbox sent ──────────────────────────────────
  const deliveries = metaTable('text_deliveries');
  const sent = (await any.selectFrom(deliveries).select(['id', 'aboutApp', 'reportTarget']).where('aboutApp', 'in', keys).execute()) as { id: string; aboutApp: string; reportTarget: unknown }[];
  /** Each delivery's app after this wave, for the conversations below. */
  const deliveryApp = new Map<string, string>();
  for (const row of sent) {
    const install = laterOn(row.aboutApp, reportConnection(row.reportTarget));
    if (install === undefined) {
      deliveryApp.set(row.id, row.aboutApp);
      continue;
    }
    const app = grantKeyOf(install);
    deliveryApp.set(row.id, app);
    await any.updateTable(deliveries).set({ aboutApp: app }).where('id', '=', row.id).execute();
  }

  // ── the conversations ────────────────────────────────────────────────────
  const threads = metaTable('text_threads');
  const messages = metaTable('text_thread_messages');
  const open = (await any.selectFrom(threads).select(['id', 'appKey', 'recordConnection']).where('appKey', 'in', keys).execute()) as { id: string; appKey: string; recordConnection: string | null }[];
  for (const thread of open) {
    let install = laterOn(thread.appKey, thread.recordConnection);
    if (install === undefined && thread.recordConnection === null) {
      const carried = (await any.selectFrom(messages).select('deliveryId').where('threadId', '=', thread.id).where('deliveryId', 'is not', null).execute()) as { deliveryId: string }[];
      const apps = new Set(carried.flatMap((one) => {
        const app = deliveryApp.get(one.deliveryId);
        return app === undefined ? [] : [app];
      }));
      const only = apps.size === 1 ? [...apps][0]! : null;
      install = only === null ? undefined : later.find((one) => grantKeyOf(one) === only);
    }
    if (install !== undefined) await any.updateTable(threads).set({ appKey: grantKeyOf(install) }).where('id', '=', thread.id).execute();
  }

  // ── the "replies read" switches ──────────────────────────────────────────
  const switches = metaTable('text_reply_switches');
  const set = (await any.selectFrom(switches).selectAll().where('appKey', 'in', keys).execute()) as Record<string, unknown>[];
  for (const row of set) {
    for (const install of later.filter((one) => one.manifestKey === row['appKey'])) {
      const app = grantKeyOf(install);
      if ((await any.selectFrom(switches).select('appKey').where('appKey', '=', app).executeTakeFirst()) !== undefined) continue;
      await any.insertInto(switches).values({ ...row, appKey: app }).execute();
    }
  }
}
