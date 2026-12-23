// SPDX-License-Identifier: MIT
/**
 * Realtime channel hub. In-process pub/sub that both the WS gateway
 * (`realtime/ws.ts`) and the SSE fallback (`realtime/sse.ts`) attach to, and
 * that the jobs worker publishes into.
 *
 * Wave-2 channels:
 * - `notifications:<userId>`             — own userId only
 * - `jobs:<jobId>`                       — job owner or `system:jobs:read`
 * - `config-changed`                     — any authenticated session
 * - `widget-data:<connectionId>:<table>` — table read permission
 * - `texts`, `texts:<app>`               — a conversation changed: whoever may
 *                                          read every one, or that app's
 *
 * Authorization runs at subscribe time (`authorizeChannel`), mirroring the
 * REST RBAC checks; publishing is server-internal and unchecked. Stream
 * payloads on `widget-data:*` are PII-masked at the publisher so a subscriber
 * who passes the table-read check still never receives a forbidden column.
 */

import { VisitorMap } from '../demo/per-visitor.js';

/** Minimal identity the realtime layer needs; the auth plugin supplies it. */
export interface RealtimeUser {
  id: string;
}

/** The wire shape of every server→client realtime event (protocol). */
export interface RealtimeEvent {
  channel: string;
  type: string;
  data: unknown;
  /** ISO-8601 UTC. */
  ts: string;
}

/** A delivery sink — one per WS socket / SSE response per channel. */
export type RealtimeSink = (event: RealtimeEvent) => void;

/**
 * Whose a written row is, as the publisher of a table's frame knew it: what
 * a subscriber's filter needs to decide whether the frame is theirs to get
 * (`realtime/read-frames.ts`), kept BESIDE the event and never in it — a
 * frame is serialised whole, and a colleague's id is not for the wire.
 */
export interface FrameReach {
  /** The table is private: everybody is held to their own rows there. */
  private: boolean;
  /** The table is read-logged: a frame says only that something changed, to everybody, the Super Admin included. */
  readLog?: boolean;
  /**
   * The staff columns people belong to a row by, when every way the table
   * declares is such a column; null when a way goes through a person's row,
   * a listing or a parent — then nothing here can say whose the row is.
   */
  columns: readonly string[] | null;
  /** Those columns' values in the row as it was, and as it is; null where there is no such image. */
  before: Readonly<Record<string, unknown>> | null;
  after: Readonly<Record<string, unknown>> | null;
}

const frameReaches = new WeakMap<RealtimeEvent, FrameReach>();

/** What a frame's publisher said of whose its row is; undefined for a frame that came with nothing. */
export function frameReachOf(event: RealtimeEvent): FrameReach | undefined {
  return frameReaches.get(event);
}

/** Permission key guarding non-owner access to `jobs:<jobId>` channels. */
export const JOBS_READ_PERMISSION = 'system:jobs:read';

/** Permission key guarding job enqueue/cancel for non-owners. */
export const JOBS_MANAGE_PERMISSION = 'system:jobs:manage';

const MAX_CHANNEL_LENGTH = 200;

/** Parsed identity of a channel name; `null` for unknown/invalid names. */
export type ChannelDescriptor =
  | { kind: 'notifications'; userId: string }
  | { kind: 'jobs'; jobId: string }
  | { kind: 'config-changed' }
  | { kind: 'widget-data'; connectionId: string; table: string }
  | { kind: 'designer'; sessionId: string }
  | { kind: 'texts'; app: string | null };

/** `designer:<sessionId>` — what one Adminium Designer session says while it works. */
export function designerChannel(sessionId: string): string {
  return `designer:${sessionId}`;
}

/** Who may follow a Designer session: whoever may use the Designer. */
export const DESIGNER_USE_PERMISSION = 'system:designer:use';

/** Prefix of the widget-data stream channels. */
export const WIDGET_DATA_CHANNEL_PREFIX = 'widget-data';

/** `widget-data:<connectionId>:<qualifiedTable>` — the stream channel name. */
export function widgetDataChannel(connectionId: string, table: string): string {
  return `${WIDGET_DATA_CHANNEL_PREFIX}:${connectionId}:${table}`;
}

/** RBAC permission gating a widget-data stream subscription (read on the table). */
export function widgetDataReadPermission(connectionId: string, table: string): string {
  return `table:${connectionId}:${table}:read`;
}

/** Parses a channel name into its descriptor (`null` = unknown channel). */
export function parseChannel(channel: string): ChannelDescriptor | null {
  if (channel.length === 0 || channel.length > MAX_CHANNEL_LENGTH) return null;
  if (channel === 'config-changed') return { kind: 'config-changed' };
  if (channel === 'texts') return { kind: 'texts', app: null };
  const sep = channel.indexOf(':');
  if (sep <= 0) return null;
  const prefix = channel.slice(0, sep);
  const rest = channel.slice(sep + 1);
  if (rest.length === 0) return null;
  if (prefix === 'notifications') return { kind: 'notifications', userId: rest };
  if (prefix === 'jobs') return { kind: 'jobs', jobId: rest };
  if (prefix === 'designer') return /^ds_[0-9a-z]{24}$/.test(rest) ? { kind: 'designer', sessionId: rest } : null;
  if (prefix === 'texts') return /^[a-z0-9][a-z0-9_~-]{0,119}$/.test(rest) ? { kind: 'texts', app: rest } : null;
  if (prefix === WIDGET_DATA_CHANNEL_PREFIX) {
    // `widget-data:<connectionId>:<table>` — split off the connection id; the
    // rest is the qualified table id (`schema.name`, no colons).
    const sep2 = rest.indexOf(':');
    if (sep2 <= 0) return null;
    const connectionId = rest.slice(0, sep2);
    const table = rest.slice(sep2 + 1);
    if (table.length === 0) return null;
    return { kind: 'widget-data', connectionId, table };
  }
  return null;
}

/** What `authorizeChannel` needs from the auth/RBAC layer. */
export interface ChannelAuthDeps {
  /** RBAC check, e.g. `can(user, 'system:jobs:read')`. Wired by the integrator. */
  can(user: RealtimeUser, permission: string): Promise<boolean> | boolean;
  /**
   * Resolves the owning userId of a job (payload `userId` convention) so job
   * owners can follow their own `jobs:<jobId>` channel without the global
   * read permission. Optional — without it only `system:jobs:read` grants.
   */
  getJobOwner?(jobId: string): Promise<string | null> | string | null;
  /**
   * The frames of a channel as one subscriber reads them (a table their role
   * reads only in part: its other columns taken out), judged per frame as
   * their roles are then; null: send them as they are.
   */
  frameFor?(user: RealtimeUser, channel: string): Promise<((event: RealtimeEvent) => Promise<RealtimeEvent | null>) | null>;
  /**
   * A channel as the hub publishes it. A table's frames go out under its full
   * id (`main.crm_deals`, `public.crm_deals`); an app's own screen knows the
   * table by the name its config gives (`crm_deals`), and asks by that. This
   * answers the id's channel for either spelling, and the channel unchanged
   * for anything it does not know (the checks that follow refuse it).
   */
  canonicalChannel?(channel: string): Promise<string>;
}

/**
 * Subscribe-time authorization (topics table). Unknown channels are always
 * denied — deny-by-default, so a typo never becomes an open firehose.
 */
export async function authorizeChannel(
  user: RealtimeUser,
  channel: string,
  deps: ChannelAuthDeps,
): Promise<boolean> {
  const parsed = parseChannel(channel);
  if (parsed === null) return false;
  switch (parsed.kind) {
    case 'config-changed':
      return true; // any authenticated session
    case 'notifications':
      return parsed.userId === user.id;
    case 'jobs': {
      if (await deps.can(user, JOBS_READ_PERMISSION)) return true;
      if (deps.getJobOwner === undefined) return false;
      const owner = await deps.getJobOwner(parsed.jobId);
      return owner !== null && owner === user.id;
    }
    case 'widget-data':
      // Same gate as a widget-data query: read permission on the resolved
      // table. PII/secret columns are stripped at publish time.
      return deps.can(user, widgetDataReadPermission(parsed.connectionId, parsed.table));
    case 'designer':
      return deps.can(user, DESIGNER_USE_PERMISSION);
    case 'texts': {
      // The notice holds no number and no word; still, only whoever may read those conversations hears it.
      if ((await deps.can(user, 'system:texts:read')) || (await deps.can(user, 'system:texts:reply'))) return true;
      if (parsed.app === null) return false;
      return (await deps.can(user, `texts:${parsed.app}:read`)) || (await deps.can(user, `texts:${parsed.app}:reply`));
    }
  }
}

/**
 * The in-process hub. Publishing with zero subscribers is a silent no-op; a
 * throwing sink never breaks fan-out to its siblings (it is dropped).
 */
export class RealtimeHub {
  /** The clock a connection's end is stamped by (a test's own). */
  constructor(private readonly clock: () => number = Date.now) {}

  private readonly channels = new VisitorMap<string, Set<RealtimeSink>>();
  /** Each person's open sockets and streams, by how to close them. */
  private readonly connections = new VisitorMap<string, Set<() => void>>();
  /** When each person's last open connection ended (a page closed or reloaded), while they hold none. */
  private readonly released = new VisitorMap<string, number>();

  /** Registers one open connection of a person; returns what to call when it ends. */
  holdConnection(userId: string, close: () => void): () => void {
    let held = this.connections.get(userId);
    if (held === undefined) {
      held = new Set();
      this.connections.set(userId, held);
    }
    held.add(close);
    this.released.delete(userId);
    let done = false;
    return () => {
      if (done) return;
      done = true;
      const set = this.connections.get(userId);
      if (set === undefined) return;
      set.delete(close);
      if (set.size === 0) {
        this.connections.delete(userId);
        this.released.set(userId, this.clock());
      }
    };
  }

  /** Whether this process holds an open socket or stream of the person now (a dashboard page of theirs is open). */
  isConnected(userId: string): boolean {
    return (this.connections.get(userId)?.size ?? 0) > 0;
  }

  /**
   * When the person's last open connection here ended, while they hold none
   * (a reload closes one page's socket a moment before the next opens);
   * null when they hold one now, or none ended since this process started.
   */
  lastReleasedAt(userId: string): number | null {
    if (this.isConnected(userId)) return null;
    return this.released.get(userId) ?? null;
  }

  /**
   * Closes every socket and stream this process holds for a person: their
   * account was suspended or removed. Another process's are refused by their
   * next frame (`whileActive`). Answers how many were closed.
   */
  closeUserConnections(userId: string): number {
    const held = [...(this.connections.get(userId) ?? [])];
    this.connections.delete(userId);
    // Stopped, not gone for a moment: no grace counts them as there.
    this.released.delete(userId);
    for (const close of held) {
      try {
        close();
      } catch {
        // One connection already torn down must not keep the others open.
      }
    }
    return held.length;
  }

  /** Attach `sink` to `channel`; returns the matching unsubscribe function. */
  subscribe(channel: string, sink: RealtimeSink): () => void {
    let sinks = this.channels.get(channel);
    if (sinks === undefined) {
      sinks = new Set();
      this.channels.set(channel, sinks);
    }
    sinks.add(sink);
    return () => {
      const set = this.channels.get(channel);
      if (set === undefined) return;
      set.delete(sink);
      if (set.size === 0) this.channels.delete(channel);
    };
  }

  /** Build the event frame and fan it out to current subscribers. */
  publish(channel: string, type: string, data: unknown, at: number = Date.now(), reach?: FrameReach): RealtimeEvent {
    const event: RealtimeEvent = { channel, type, data, ts: new Date(at).toISOString() };
    // Before any sink sees the event: a subscriber's filter reads it.
    if (reach !== undefined) frameReaches.set(event, reach);
    const sinks = this.channels.get(channel);
    if (sinks !== undefined) {
      for (const sink of [...sinks]) {
        try {
          sink(event);
        } catch {
          // A broken sink (e.g. socket torn down mid-send) must not starve
          // the other subscribers; drop it.
          sinks.delete(sink);
        }
      }
      if (sinks.size === 0) this.channels.delete(channel);
    }
    return event;
  }

  /** Current subscriber count for a channel (tests/metrics). */
  subscriberCount(channel: string): number {
    return this.channels.get(channel)?.size ?? 0;
  }

  /** Total distinct channels with at least one subscriber. */
  get channelCount(): number {
    return this.channels.size;
  }

  /** Drop every subscription (server shutdown). */
  close(): void {
    this.channels.clear();
    this.connections.clear();
    this.released.clear();
  }
}
