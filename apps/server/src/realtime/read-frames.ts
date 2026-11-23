// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The live frames of a table as ONE subscriber reads it. A `widget-data`
 * frame carries the written row (personal and secret columns already taken
 * out for everyone); a subscriber whose role reads that table only in part
 * gets it with the other columns taken out too.
 *
 * And a subscriber whose role reaches only some ROWS of the table gets the
 * frames of those rows and no others (`forRowsReached`).
 *
 * Judged for every frame, as the subscriber's roles are NOW: a limit an
 * operator tightens (or a role taken away) holds from the next frame on, not
 * from the next time the screen subscribes. The frames of one subscription
 * keep their order.
 */
import type { MetaDb } from '@adminium/meta';

import { readableImage, readViewOf } from '../crud/read-view.js';
import type { Row } from '../crud/mask.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import { permissionSetAllows, resolvePermissionSet, type PermissionSet } from '../rbac/resolver.js';
import { rowReachesOf, type RowReach } from '../rbac/row-limits.js';
import { frameReachOf, parseChannel, widgetDataChannel, widgetDataReadPermission, type RealtimeEvent, type RealtimeUser } from './hub.js';

/** A subscriber's frame of a channel as they may read it now; null: not theirs any more (not sent). */
export type FrameFilter = (event: RealtimeEvent) => Promise<RealtimeEvent | null>;

/** A subscriber's frames of a channel, or null to send them as they are (a channel that carries no row). */
export type FrameFor = (user: RealtimeUser, channel: string) => Promise<FrameFilter | null>;

/**
 * A table's channel under the table's full id, however the subscriber spelled
 * the table: by its id, or by its bare name as an app's config gives it. A
 * table the connection does not have, or a channel of another kind, comes
 * back as it was asked.
 */
export function canonicalChannels(meta: MetaDb): (channel: string) => Promise<string> {
  return async (channel) => {
    const parsed = parseChannel(channel);
    if (parsed?.kind !== 'widget-data') return channel;
    try {
      return widgetDataChannel(parsed.connectionId, (await loadSnapshotView(meta, parsed.connectionId)).table(parsed.table).id);
    } catch {
      return channel;
    }
  };
}

/** How long a connection's view is kept for the frames that follow one another: a burst of writes, to many subscribers, reads the schema once. */
const VIEW_KEPT_MS = 5_000;

export function readLimitedFrames(meta: MetaDb): FrameFor {
  /*
   * Every frame that carries a row is read as its reader reads the table,
   * which needs the connection's view. Loading it reads and parses the whole
   * schema, so it is kept a few seconds and shared by the frames and the
   * subscribers of a burst. A rule changed meanwhile (a column hidden) is
   * heard by the frames after that.
   */
  const views = new Map<string, { at: number; view: ReturnType<typeof loadSnapshotView> }>();
  const viewOf = (connectionId: string): ReturnType<typeof loadSnapshotView> => {
    const kept = views.get(connectionId);
    if (kept !== undefined && Date.now() - kept.at < VIEW_KEPT_MS) return kept.view;
    const view = loadSnapshotView(meta, connectionId);
    views.set(connectionId, { at: Date.now(), view });
    // A load that failed is not kept: the next frame asks again.
    view.catch(() => {
      if (views.get(connectionId)?.view === view) views.delete(connectionId);
    });
    return view;
  };
  return async (user, channel) => {
    const parsed = parseChannel(channel);
    if (parsed?.kind !== 'widget-data') return null;
    return async (event) => {
      const permissions = await resolvePermissionSet(meta, { kind: 'user', id: user.id, label: user.id });
      // A table they may no longer read: nothing of it.
      if (!permissionSetAllows(permissions, widgetDataReadPermission(parsed.connectionId, parsed.table))) return null;
      // Whose the row is: a subscriber held to some rows of the table gets the frames of theirs, and nothing of anybody else's.
      const shown = forRowsReached(event, permissions, user, parsed.connectionId, parsed.table);
      if (shown === null) return null;
      const data = shown.data as { row?: Row | null } | null;
      if (data === null || typeof data !== 'object' || data.row === null || data.row === undefined) return shown;
      // Read as this person reads the table: without the columns their role does not show, and without a code no
      // desk hands out (`code.hiddenFromStaff`), which is left out for everybody, a role with no limit and the
      // Super Admin included. So no reader skips this, whatever their role.
      const view = readViewOf(await viewOf(parsed.connectionId), permissions);
      return { ...shown, data: { ...data, row: readableImage(view, parsed.table, data.row) } };
    };
  };
}

/**
 * "Something of this table changed": no key, no row, no count. What a screen
 * needs to look again, and nothing a row could be told from. Marked
 * `changed`, so the screen waits a moment and asks once for a burst of them
 * (`apps/dashboard/src/api/realtime.ts`): there is one for every write of a
 * busy table, by anybody.
 */
const bare = (event: RealtimeEvent): RealtimeEvent => ({ ...event, data: { type: event.type, pk: null, row: null, changed: true } });

/**
 * A table's frame as a subscriber gets it when a role holds them to some of
 * its rows (`crud/row-limit.ts`); as it is for everybody else.
 *
 *  - The row is theirs now: the frame.
 *  - It was theirs and is not any more (handed to a colleague): its key and
 *    no row, marked `gone`, so their screen lets go of it.
 *  - It is not theirs and was not: NOTHING. Not a key, not a "something
 *    changed": a colleague's work is not announced to them.
 *  - Whose it is cannot be told from the row alone — the table's people are
 *    found through a person's row, a listing or a parent, or a way of it can
 *    no longer be read, or the frame names no row (an undo, a file brought
 *    in): a bare "this table changed", for the screen to ask again through
 *    the door that does know.
 *  - It is theirs by its people, and the role reaches it only while a column
 *    holds some value: the same bare frame, and never one for a row that is
 *    not theirs by its people.
 *  - The role reaches the table's rows by a person of the row each hangs off
 *    (`via` with `by`): a table that hangs off another is never told from
 *    the row alone, so the frame is the bare one at most, and a row's own
 *    people never make it theirs.
 */
function forRowsReached(event: RealtimeEvent, permissions: PermissionSet, user: RealtimeUser, connectionId: string, table: string): RealtimeEvent | null {
  const reach = frameReachOf(event);
  // Read-logged: a frame opens no door, so nobody is told a row of it.
  if (reach?.readLog === true) return bare(event);
  const data = event.data as { pk?: unknown; row?: unknown } | null;
  const named = data !== null && typeof data === 'object' && ((data.pk !== null && data.pk !== undefined) || (data.row !== null && data.row !== undefined));
  // A frame that names a row and came with nothing said of whose it is: no publisher sends one, and one that did is told to nobody as a row.
  if (reach === undefined && named) return bare(event);
  // Private: their own rows, for everybody. Else what their roles say, which for nearly everyone is nothing.
  const reaches: readonly RowReach[] | null = reach?.private === true ? [{ reach: 'own' }] : rowReachesOf(permissions, connectionId, table, 'read');
  if (reaches === null) return event;
  if (reach === undefined || reach.columns === null || !named) return bare(event);
  // A frame about a row that came with no image of it (a file hung on a record): nothing to judge by.
  if (reach.after === null && reach.before === null) return bare(event);
  const columns = reach.columns;
  const led = permissions.reach?.ledIds ?? [];
  /** Whether a role's reach holds an image of the row: by who is in its staff columns, whatever else the reach asks. */
  const holds = (one: RowReach, image: Readonly<Record<string, unknown>> | null): boolean => {
    if (image === null) return false;
    // A reach held to a value (an app's role on an add-on's shared table, held to its own app): a row the image shows outside it is no one's here.
    if (one.while !== undefined && Object.prototype.hasOwnProperty.call(image, one.while.column) && !one.while.in.some((value) => String(value) === String(image[one.while!.column]))) return false;
    if (one.reach === 'all') return true;
    // Judged by a person of the row it hangs off (`via`): nothing in this row's own columns says it is theirs.
    if (one.via !== undefined) return false;
    if (columns.length === 0) return false;
    // Somebody is in a column that holds anything but nothing, as the query's own test reads it.
    const people = columns.map((column) => image[column]).filter((value) => value !== null && value !== undefined && value !== '').map((value) => String(value));
    return (one.unowned === true && people.length === 0) || people.includes(user.id) || (one.reach === 'team' && people.some((person) => led.includes(person)));
  };
  // The whole frame: a reach that asks nothing more of the row holds it as it is now.
  if (reaches.some((one) => one.while === undefined && one.by === undefined && holds(one, reach.after))) return event;
  // It was theirs and is a colleague's now: its key and no row, MARKED `gone`. Other frames carry a key and no row too (a file
  // hung on a record): the mark is what tells a screen to let go of the row, and nothing else does.
  if (reaches.some((one) => one.while === undefined && one.by === undefined && holds(one, reach.before))) return { ...event, data: { type: event.type, pk: (data as { pk?: unknown }).pk ?? null, row: null, gone: true } };
  // Theirs by its people, and whether it also holds the value the reach asks for is not told here: the screen asks again.
  if (reaches.some((one) => holds(one, reach.after) || holds(one, reach.before))) return bare(event);
  return null;
}

/**
 * A subscriber's frames only while their account is active, on EVERY channel:
 * a connection is signed in once, when it opens, and the role lookup below
 * does not ask about the account. An account found stopped gets no frame, and
 * `stop` ends the connection. A check that fails drops the frame
 * (`orderedSink`), so an outage never sends one unchecked.
 */
export function whileActive(isActive: (() => Promise<boolean>) | null, filter: FrameFilter | null, stop: () => void): FrameFilter | null {
  if (isActive === null) return filter;
  return async (event) => {
    if (!(await isActive())) {
      stop();
      return null;
    }
    return filter === null ? event : filter(event);
  };
}

/**
 * A sink that sends each frame through `filter` in the order they came: one
 * frame's check never overtakes the one before it. A filter that fails drops
 * that frame (a screen refetches on the next one).
 */
export function orderedSink(filter: FrameFilter | null, send: (event: RealtimeEvent) => void): (event: RealtimeEvent) => void {
  if (filter === null) return send;
  let chain: Promise<void> = Promise.resolve();
  return (event) => {
    chain = chain.then(async () => {
      const shown = await filter(event).catch(() => null);
      if (shown !== null) send(shown);
    });
  };
}
