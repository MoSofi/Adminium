// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHO SEES A STAFF SCREEN'S SIDEBAR ROW (`surface.json` nav `requires`).
 *
 * An app's staff side may say a screen is only for those who hold one of the
 * app's own rights: its Skin screen writes the settings row, so it names
 * `table:@settings:update`, and a desk role that may only read the settings
 * is offered no row for it (Adminium's sidebar, the palette, the app's
 * external entry). The app's own screen still says so to anyone who opens it
 * by its address: this only keeps the row from those it is not for.
 *
 * What a row may name, as a manifest role grants it:
 *   `table:@<ref>:<action>`  read | create | update | delete, on one of the
 *                            app's own tables, read on THIS install's
 *                            database (`table:<connection>:<table id>:<action>`).
 *   `app:@:staff`            the app's staff screens (what every row needs).
 * A row naming anything else, or a table the install does not have, is
 * offered to nobody: a row is hidden rather than shown to the wrong people.
 * A server older than this field ignores it and offers the row to everybody
 * who may open the staff screens, as before.
 */
import { appTablesRepo, realTableOf, snapshotsRepo, type MetaDb } from '@adminium/meta';

import { NAV_REQUIRES_RE } from '../../cli/surfaces-root.js';
import { tableIdModelOf, tableIdOrNull } from '../../installs/table-id.js';

export { NAV_REQUIRES_RE };

/** The install a row is offered on: its address, its app and its database. */
export interface NavInstall {
  address: string;
  appKey: string;
  connectionId: string | null;
}

/**
 * The concrete right a row's `requires` names on one install, or null when it
 * names nothing this install can grant (the row is then offered to nobody).
 */
export async function navPermissionOf(meta: MetaDb, requires: string, install: NavInstall): Promise<string | null> {
  const match = NAV_REQUIRES_RE.exec(requires);
  if (match === null) return null;
  if (requires === 'app:@:staff') return `app:${install.address}:staff`;
  const [, ref, action] = match;
  if (ref === undefined || action === undefined || install.connectionId === null) return null;
  const record = (await appTablesRepo(meta).forConnection(install.connectionId)).find(
    (one) => one.appKey === install.appKey && one.ref === ref && one.role === 'app' && one.state !== 'dropped',
  );
  if (record === undefined) return null;
  const snapshot = await snapshotsRepo(meta).latest(install.connectionId);
  const model = tableIdModelOf(snapshot?.schema as Parameters<typeof tableIdModelOf>[0]);
  const id = tableIdOrNull(model, realTableOf(record));
  return id === null ? null : `table:${install.connectionId}:${id}:${action}`;
}

/**
 * The rows of each install's staff side that this reader is not offered:
 * `address → ids`. Only rows that name a `requires` are looked at; the reader
 * holds a right when `can` says so.
 */
export async function hiddenNavRows(
  meta: MetaDb,
  rows: readonly { install: NavInstall; items: readonly { id: string; requires?: string | undefined }[] }[],
  can: (permission: string) => Promise<boolean>,
): Promise<Map<string, Set<string>>> {
  const hidden = new Map<string, Set<string>>();
  for (const { install, items } of rows) {
    for (const item of items) {
      if (item.requires === undefined) continue;
      const permission = await navPermissionOf(meta, item.requires, install);
      if (permission !== null && (await can(permission))) continue;
      const set = hidden.get(install.address) ?? new Set<string>();
      set.add(item.id);
      hidden.set(install.address, set);
    }
  }
  return hidden;
}
