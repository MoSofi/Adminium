// SPDX-License-Identifier: MIT
/**
 * "DELETE MY DETAILS", WHILE A HOLD STANDS IN THE WAY. The delete is refused
 * whole, before anything is changed, as the staff erasure refuses one: when
 * the person is on hold, or a row the delete would empty is a held person's.
 *
 * Whoever asked hears that it cannot be done right now and that their request
 * has reached the team, and never that there is a hold, or why: that may say
 * that a dispute is under way.
 *
 * The request is not lost. It is written on the hold that refused it
 * (`ForgetAsk`), stands under Record keeping beside the holds, and stays when
 * the hold is lifted: from then on it is due. It is done once the person's row
 * holds no address any more, whoever emptied it. Whoever may open Record
 * keeping is told when somebody asks, and again when it falls due.
 */
import { auditEntityKeyOf, heldRowKey, holdsRepo, isRowHeld, type HoldKey, type ForgetAsk, type MetaDb } from '@adminium/meta';

import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { holdersOf } from '../forms/mail.js';
import { translatorFor } from '../i18n/server-i18n.js';
import { notify, type NotificationPublisher } from '../notifications/notify.js';
import { PERMISSIONS } from '../rbac/permissions.js';

/** The notice's kind (what a person's notification settings switch). */
export const FORGET_ASKED_NOTICE_KIND = 'privacy.forgetAsked';
/** Where the requests are listed. */
export const HOLDS_PAGE = '/studio/privacy/records?tab=holds';

/** A row the delete would empty. `row` where it was read: its links are looked at too. */
export interface TouchedRow {
  table: Pick<ResolvedTable, 'id'>;
  key: string;
  row?: Row | undefined;
}

/**
 * The holds in the way of emptying these rows: on the person of a row, or on
 * one of a held person's records. For a row that was `read`, also one that
 * links to a held person: it may be newer than the last look at what a hold keeps.
 */
export async function holdsOver(meta: MetaDb, view: SnapshotView, connectionId: string, touched: () => Promise<readonly TouchedRow[]>): Promise<string[]> {
  const active = (await holdsRepo(meta).active()).filter((hold) => hold.connectionId === connectionId);
  if (active.length === 0) return [];
  const rows = await touched();
  const out: string[] = [];
  for (const hold of active) {
    const person: HoldKey = { connectionId, tableRef: hold.personTable, rowKey: hold.personKey };
    const keys = [person, ...(await holdsRepo(meta).keysOf(hold.id))];
    const held = { users: new Set<string>(), subjects: new Set<string>(), rows: new Set(keys.flatMap((one) => [heldRowKey(one.connectionId, one.tableRef, one.rowKey), heldRowKey(one.connectionId, one.tableRef.slice(one.tableRef.lastIndexOf('.') + 1), one.rowKey)])) };
    const people = view.linkTable(hold.personTable)?.id ?? hold.personTable;
    const links = (one: TouchedRow): boolean =>
      one.row !== undefined &&
      view.model.relations.some((relation) => {
        if (relation.through !== null || relation.from.tableId !== one.table.id || relation.to.tableId !== people || relation.from.columns.length !== 1) return false;
        const value = one.row![relation.from.columns[0]!];
        return value !== null && value !== undefined && auditEntityKeyOf({ table: people, pk: { id: value } }).entityId === hold.personKey;
      });
    if (rows.some((one) => isRowHeld(held, connectionId, one.table.id, one.key) || links(one))) out.push(hold.id);
  }
  return out;
}

const WORDS = {
  waits: {
    titleKey: 'email:forgetAsked.waits.title',
    title: 'Somebody on hold asked to be deleted',
    bodyKey: 'email:forgetAsked.waits.body',
    body: '{app}: nothing was deleted. They were told that their request has reached you, not that there is a hold. Who it is stands under Record keeping, Holds. It is due once the hold is lifted.',
  },
  due: {
    titleKey: 'email:forgetAsked.due.title',
    title: 'A deletion somebody asked for is due',
    bodyKey: 'email:forgetAsked.due.body',
    body: '{app}: the hold on them is lifted. Who it is stands under Record keeping, Holds. Erase them under Privacy.',
  },
} as const;

/** Tells whoever may open Record keeping. Best effort: the request is written down whether or not anybody could be told. */
export async function tellForgetAsked(deps: { meta: MetaDb; hub?: NotificationPublisher | undefined }, what: keyof typeof WORDS, app: string, at: number): Promise<number> {
  let told = 0;
  for (const userId of await holdersOf(deps.meta, PERMISSIONS.privacyRecords).catch(() => [])) {
    try {
      const i18n = await translatorFor(deps.meta, userId);
      const words = WORDS[what];
      await notify(
        deps.meta,
        { userId, kind: FORGET_ASKED_NOTICE_KIND, title: i18n.t(words.titleKey, { defaultValue: words.title, app }), body: i18n.t(words.bodyKey, { defaultValue: words.body, app }), actionUrl: HOLDS_PAGE },
        { at, ...(deps.hub === undefined ? {} : { hub: deps.hub }) },
      );
      told += 1;
    } catch {
      // One person's notice failing never stops the others'.
    }
  }
  return told;
}

/** Writes the request on the holds that refused it, and tells of it the first time. Throws when it cannot be written: then nobody is told that it has arrived. */
export async function askedToForget(deps: { meta: MetaDb; hub?: NotificationPublisher | undefined }, holds: readonly string[], ask: ForgetAsk, app: string): Promise<void> {
  if (await holdsRepo(deps.meta).askForget(holds, ask)) await tellForgetAsked(deps, 'waits', app, ask.at);
}
