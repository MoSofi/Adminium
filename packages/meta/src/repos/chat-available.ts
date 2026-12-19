// SPDX-License-Identifier: AGPL-3.0-only
/**
 * chatAvailableRepo — adminium_chat_available (0232): each person's
 * "Available" switch on one website chat install.
 *
 * Written only by the chat's staff route, as the person themselves. No row
 * is the switch off. Whether someone counts as there is the server's
 * question (`chat/presence.ts`): the switch, and a page of theirs open or a
 * request of theirs in the last ten minutes.
 */
import type { MetaDb } from '../connect.js';
import { CHAT_AVAILABLE_INSTALL_WIDTH } from '../migrations/0232_chat_available.js';
import { isDuplicateKeyError, readBool, writeBool } from './util.js';

export { CHAT_AVAILABLE_INSTALL_WIDTH };

/** One person's switch on one chat install. */
export interface ChatAvailable {
  userId: string;
  available: boolean;
  changedAt: number;
}

export interface ChatAvailableInput {
  installId: string;
  userId: string;
  available: boolean;
}

export function chatAvailableRepo(meta: MetaDb) {
  const { db } = meta;
  const table = 'adminium_chat_available' as const;
  const read = (row: { userId: string; available: unknown; changedAt: unknown }): ChatAvailable => ({ userId: row.userId, available: readBool(row.available), changedAt: Number(row.changedAt) });

  async function update(input: ChatAvailableInput, at: number): Promise<void> {
    await db
      .updateTable(table)
      .set({ available: writeBool(meta, input.available), changedAt: at })
      .where('installId', '=', input.installId)
      .where('userId', '=', input.userId)
      .execute();
  }

  return {
    /** Switches a person on or off on one install: one row, made the first time. */
    async set(input: ChatAvailableInput, at: number = Date.now()): Promise<ChatAvailable> {
      if (input.installId.length === 0 || input.installId.length > CHAT_AVAILABLE_INSTALL_WIDTH) throw new RangeError('chatAvailableRepo.set: install id width');
      try {
        await db.insertInto(table).values({ installId: input.installId, userId: input.userId, available: writeBool(meta, input.available), changedAt: at }).execute();
      } catch (error) {
        // There already: the switch moves (one statement, whoever pressed last wins).
        if (!isDuplicateKeyError(error)) throw error;
        await update(input, at);
      }
      return { userId: input.userId, available: input.available, changedAt: at };
    },

    /** One person's switch on one install; null when they never pressed it (off). */
    async of(installId: string, userId: string): Promise<ChatAvailable | null> {
      const row = await db.selectFrom(table).select(['userId', 'available', 'changedAt']).where('installId', '=', installId).where('userId', '=', userId).executeTakeFirst();
      return row === undefined ? null : read(row);
    },

    /** Everyone's switch on one install, on or off, by person. */
    async listOn(installId: string): Promise<ChatAvailable[]> {
      const rows = await db.selectFrom(table).select(['userId', 'available', 'changedAt']).where('installId', '=', installId).orderBy('userId').execute();
      return rows.map(read);
    },
  };
}

export type ChatAvailableRepo = ReturnType<typeof chatAvailableRepo>;
