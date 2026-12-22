// SPDX-License-Identifier: MIT
/**
 * WHETHER SOMEONE IS THERE TO ANSWER A CHAT: each agent's "Available" switch,
 * and whether they are at a dashboard now.
 *
 * A person counts as there for a chat while all of this holds:
 *
 *  - their switch is on for the chat's install (`adminium_chat_available`,
 *    pressed in the chat's inbox; no row is off);
 *  - their account stands, and they may still answer the chat's
 *    conversations (`table:<conn>:<conversations>:update`, as a hand-over
 *    asks): a grant taken away, or a suspension, counts at once;
 *  - a dashboard page of theirs holds a live connection to this server now
 *    (every page opens one for their notifications), or its last one ended
 *    under {@link HERE_WITHIN_MS} ago (a reload, a page closed a moment), or
 *    a session of theirs made a request in that time (`last_seen_at`, which
 *    is touched at most once a minute: a server restarted, or a page with no
 *    socket, still counts).
 *
 * "Someone is there" for a chat is any one such person. It is read on every
 * window's config and poll while the chat's `needs_someone` setting is on,
 * so it is kept {@link SOMEONE_CACHE_MS} per install, and forgotten at once
 * when a switch on that install moves.
 *
 * ONE PROCESS: the live connections are this process's own (`realtime/hub.ts`).
 * Behind a second process, a person whose page holds its socket there counts
 * through their session's last request instead: at worst the chat shows
 * someone there up to ten minutes after they left.
 */
import { chatAvailableRepo, sessionsRepo, usersRepo, type MetaDb } from '@adminium/meta';

import { isChallengeSession } from '../auth/sessions.js';
import type { RealtimeHub } from '../realtime/hub.js';
import { permissionSetAllows, resolvePermissionSet } from '../rbac/resolver.js';
import type { LiveChat } from './catalog.js';
import { VisitorMap } from '../demo/per-visitor.js';

/** How long after a page closed, or a request, a person still counts as there. */
export const HERE_WITHIN_MS = 10 * 60_000;
/** How long one chat's "someone is there" is kept before it is read again. */
export const SOMEONE_CACHE_MS = 15_000;
/** The most installs kept at once. */
const CACHE_MAX = 200;

/** The parts of a chat presence reads: its install, and who may answer its conversations. */
export type PresenceChat = Pick<LiveChat, 'installId' | 'connectionId' | 'conversations'>;

/** One person whose switch is on, as the inbox shows them. */
export interface ChatHere {
  userId: string;
  /** Their switch is on. */
  available: boolean;
  /** At a dashboard now, or in the last ten minutes. */
  here: boolean;
  /** Their account stands and they may answer the chat's conversations. */
  answers: boolean;
}

export interface ChatPresenceDeps {
  meta: MetaDb;
  /** This process's live connections; absent, only sessions' last requests count. */
  hub?: () => Pick<RealtimeHub, 'isConnected' | 'lastReleasedAt'> | null | undefined;
  now?: () => number;
}

export function createChatPresence(deps: ChatPresenceDeps) {
  const { meta } = deps;
  const now = deps.now ?? Date.now;
  const switches = chatAvailableRepo(meta);
  const kept = new VisitorMap<string, { at: number; someone: boolean }>();

  /** At a dashboard now: a live connection, one that ended under ten minutes ago, or a request in that time. */
  async function hereNow(userId: string, at: number): Promise<boolean> {
    const hub = deps.hub?.() ?? null;
    if (hub !== null) {
      if (hub.isConnected(userId)) return true;
      const released = hub.lastReleasedAt(userId);
      if (released !== null && released >= at - HERE_WITHIN_MS) return true;
    }
    const sessions = await sessionsRepo(meta).listForUser(userId, at);
    const latest = sessions.find((session) => !isChallengeSession(session));
    return latest !== undefined && Number(latest.lastSeenAt) >= at - HERE_WITHIN_MS;
  }

  /** Whether the person's account stands and they may answer the chat's conversations. */
  async function answers(chat: PresenceChat, userId: string): Promise<boolean> {
    try {
      const user = await usersRepo(meta).findById(userId);
      if (user === null || user.status !== 'active') return false;
      const set = await resolvePermissionSet(meta, { kind: 'user', id: userId, label: '' });
      return permissionSetAllows(set, `table:${chat.connectionId}:${chat.conversations.table.id}:update`);
    } catch {
      // A person whose rights cannot be read is not counted.
      return false;
    }
  }

  /** Everyone whose switch is on for the chat, each with whether they answer it and are there now. */
  async function people(chat: PresenceChat, at: number = now()): Promise<ChatHere[]> {
    const out: ChatHere[] = [];
    for (const one of await switches.listOn(chat.installId)) {
      if (!one.available) continue;
      const mayAnswer = await answers(chat, one.userId);
      out.push({ userId: one.userId, available: true, answers: mayAnswer, here: mayAnswer && (await hereNow(one.userId, at)) });
    }
    return out;
  }

  return {
    hereNow,
    people,

    /** One person's own switch and whether they count as there (their own request just now counts). */
    async mine(chat: PresenceChat, userId: string, at: number = now()): Promise<{ available: boolean; here: boolean }> {
      const available = (await switches.of(chat.installId, userId))?.available ?? false;
      return { available, here: available && (await answers(chat, userId)) && (await hereNow(userId, at)) };
    },

    /** Whether anyone is there for the chat now, kept {@link SOMEONE_CACHE_MS}. */
    async someoneHere(chat: PresenceChat, at: number = now()): Promise<boolean> {
      const was = kept.get(chat.installId);
      if (was !== undefined && at - was.at >= 0 && at - was.at < SOMEONE_CACHE_MS) return was.someone;
      const someone = (await people(chat, at)).some((one) => one.here);
      if (kept.size >= CACHE_MAX) kept.clear();
      kept.set(chat.installId, { at, someone });
      return someone;
    },

    /** A person switched on or off: their answer, and the install's "someone is there" read again. */
    async set(chat: PresenceChat, userId: string, available: boolean, at: number = now()): Promise<void> {
      await switches.set({ installId: chat.installId, userId, available }, at);
      kept.delete(chat.installId);
    },

    /** Forgets what is kept (a test, or a grant changed). */
    forget(installId?: string): void {
      if (installId === undefined) kept.clear();
      else kept.delete(installId);
    },
  };
}

export type ChatPresence = ReturnType<typeof createChatPresence>;
