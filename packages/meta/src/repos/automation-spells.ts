// SPDX-License-Identifier: MIT
/**
 * automationSpellsRepo — adminium_automation_spells: for a rule that visits a
 * row "once per spell", the spell each row is in and whether it is still open.
 *
 * One tick calls {@link settle} with every row that matches now. A row not
 * held yet starts spell 1; a row held with its spell closed starts the next
 * spell; a row held open is only stamped. Every row held open that the tick
 * did not see has its spell closed (unless the tick could not read them all).
 * What `settle` answers are the rows whose spell STARTED: the rows to run.
 *
 * Beside them stand the ANSWERS a rule goes by until they change
 * ({@link holdAnswers}), under spell 0 and a key that is no row's: they
 * belong to one step and one row, and no tick opens or closes them.
 */

import { createHash } from 'node:crypto';

import type { MetaDb } from '../connect.js';
import { readBool, writeBool } from './util.js';

export interface SpellStart {
  rowKey: string;
  spell: number;
}

/** The spell of an answer that is held; a row's spells count from 1. */
const ANSWER = 0;
const answerKey = (nodeId: string, rowKey: string): string => `answer:${createHash('sha256').update(JSON.stringify([nodeId, rowKey])).digest('hex')}`;

export function automationSpellsRepo(meta: MetaDb) {
  const { db } = meta;
  return {
    /**
     * @param matching The keys of the rows that match at this tick.
     * @param complete False when the tick stopped at its cap: rows it did not reach may still match, so none is closed.
     */
    async settle(automationId: string, matching: readonly string[], opts: { at: number; complete: boolean }): Promise<SpellStart[]> {
      const held = await db.selectFrom('adminium_automation_spells').select(['rowKey', 'spell', 'open']).where('automationId', '=', automationId).where('spell', '>', ANSWER).execute();
      const byKey = new Map(held.map((row) => [row.rowKey, { spell: row.spell, open: readBool(row.open) }]));
      const seen = new Set(matching);
      const started: SpellStart[] = [];
      for (const rowKey of seen) {
        const row = byKey.get(rowKey);
        if (row === undefined) {
          await db.insertInto('adminium_automation_spells').values({ automationId, rowKey, spell: 1, open: writeBool(meta, true), lastTick: opts.at }).execute();
          started.push({ rowKey, spell: 1 });
        } else if (!row.open) {
          await db
            .updateTable('adminium_automation_spells')
            .set({ spell: row.spell + 1, open: writeBool(meta, true), lastTick: opts.at })
            .where('automationId', '=', automationId)
            .where('rowKey', '=', rowKey)
            .execute();
          started.push({ rowKey, spell: row.spell + 1 });
        }
      }
      // The rows still in their spell: one stamp for all of them.
      const still = [...seen].filter((rowKey) => byKey.get(rowKey)?.open === true);
      for (let i = 0; i < still.length; i += 500) {
        await db.updateTable('adminium_automation_spells').set({ lastTick: opts.at }).where('automationId', '=', automationId).where('rowKey', 'in', still.slice(i, i + 500)).execute();
      }
      if (opts.complete) {
        const ended = held.filter((row) => readBool(row.open) && !seen.has(row.rowKey)).map((row) => row.rowKey);
        for (let i = 0; i < ended.length; i += 500) {
          await db
            .updateTable('adminium_automation_spells')
            .set({ open: writeBool(meta, false) })
            .where('automationId', '=', automationId)
            .where('rowKey', 'in', ended.slice(i, i + 500))
            .execute();
        }
      }
      return started;
    },

    /** A start that did not become a run (the run's key was taken, the queue refused it): the spell is as it was before the tick. */
    async undoStart(automationId: string, start: SpellStart): Promise<void> {
      if (start.spell === 1) {
        await db.deleteFrom('adminium_automation_spells').where('automationId', '=', automationId).where('rowKey', '=', start.rowKey).execute();
        return;
      }
      await db
        .updateTable('adminium_automation_spells')
        .set({ spell: start.spell - 1, open: writeBool(meta, false) })
        .where('automationId', '=', automationId)
        .where('rowKey', '=', start.rowKey)
        .execute();
    },

    /** The spell a row is in, or null for a row not held. */
    async heldSpell(automationId: string, rowKey: string): Promise<number | null> {
      const row = await db.selectFrom('adminium_automation_spells').select('spell').where('automationId', '=', automationId).where('rowKey', '=', rowKey).where('spell', '>', ANSWER).executeTakeFirst();
      return row?.spell ?? null;
    },

    /** Ends this spell of a row, as the tick that no longer finds the row would: matching again is the next one. A later spell stays as it is. */
    async close(automationId: string, spell: SpellStart): Promise<void> {
      await db.updateTable('adminium_automation_spells').set({ open: writeBool(meta, false) }).where('automationId', '=', automationId).where('rowKey', '=', spell.rowKey).where('spell', '=', spell.spell).execute();
    },

    async listFor(automationId: string): Promise<{ rowKey: string; spell: number; open: boolean; lastTick: number }[]> {
      const rows = await db.selectFrom('adminium_automation_spells').selectAll().where('automationId', '=', automationId).where('spell', '>', ANSWER).orderBy('rowKey', 'asc').execute();
      return rows.map((row) => ({ rowKey: row.rowKey, spell: row.spell, open: readBool(row.open), lastTick: row.lastTick }));
    },

    /**
     * End every spell of a rule: its conditions changed, so "matching again"
     * means something else now. Ended, not deleted: a row that still matches
     * starts its NEXT spell, with a number no run of the rule has used. Counted
     * from 1 again it would ask for a run that was made long ago, be refused
     * as a repeat, and never be told again.
     */
    async clear(automationId: string): Promise<void> {
      await db.updateTable('adminium_automation_spells').set({ open: writeBool(meta, false) }).where('automationId', '=', automationId).where('spell', '>', ANSWER).execute();
    },

    /** Holds what a step answered for these rows until its answer changes: the rule goes on for them as it did. */
    async holdAnswers(automationId: string, nodeId: string, rowKeys: readonly string[], at: number): Promise<void> {
      const held = new Set((await db.selectFrom('adminium_automation_spells').select('rowKey').where('automationId', '=', automationId).where('spell', '=', ANSWER).execute()).map((row) => row.rowKey));
      const fresh = [...new Set(rowKeys.map((rowKey) => answerKey(nodeId, rowKey)))].filter((key) => !held.has(key));
      for (let i = 0; i < fresh.length; i += 200) {
        await db
          .insertInto('adminium_automation_spells')
          .values(fresh.slice(i, i + 200).map((rowKey) => ({ automationId, rowKey, spell: ANSWER, open: writeBool(meta, true), lastTick: at })))
          .execute();
      }
    },

    /** Whether a step's answer is held for a row. */
    async holdsAnswer(automationId: string, nodeId: string, rowKey: string): Promise<boolean> {
      return (await db.selectFrom('adminium_automation_spells').select('spell').where('automationId', '=', automationId).where('rowKey', '=', answerKey(nodeId, rowKey)).executeTakeFirst()) !== undefined;
    },

    async dropAnswer(automationId: string, nodeId: string, rowKey: string): Promise<void> {
      await db.deleteFrom('adminium_automation_spells').where('automationId', '=', automationId).where('rowKey', '=', answerKey(nodeId, rowKey)).execute();
    },
  };
}
