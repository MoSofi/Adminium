// SPDX-License-Identifier: MIT
/**
 * THE ONE ROW A PRESS MAKES. Everything in it but the act's own values is
 * filled in here: whose it is, when, on which tablet, by which start code's
 * PIN, and what speaks against its time. Written through the write service
 * like every record, with the add-on's own rules, and told once it is saved.
 *
 * A press has a key of its own. The same press sent again finds its row; two
 * at the same moment meet at the unique column, and one row is made.
 */
import { createHash } from 'node:crypto';

import type { PinDoubt } from '@adminium/manifest';
import type { MetaDb } from '@adminium/meta';
import type { FastifyInstance } from 'fastify';

import { afterRecordWrite, heardOrigin } from '../crud/after-record-write.js';
import { isWriteConflict, ranOutOfTime } from '../crud/db-errors.js';
import type { Row } from '../crud/mask.js';
import { dayPlus } from '../crud/moments.js';
import { pkLabel } from '../crud/records.js';
import type { WriteActor, WriteContext } from '../crud/write-context.js';
import type { RecordWriteService } from '../crud/write-service.js';
import { normalizeWriteValue } from '../crud/write-values.js';
import { AppError } from '../errors.js';
import { tellPostings } from '../ledgers/announce.js';
import type { PayableSources } from '../payments/payables.js';
import { announceEffects, effectsOf } from '../states/effects.js';
import type { LivePinDoor } from './doors.js';
import { actOf } from './people.js';

export interface PinPressDeps {
  meta: MetaDb;
  sources: Pick<PayableSources, 'table'>;
  writes: () => Pick<RecordWriteService, 'create'>;
  app?: FastifyInstance | undefined;
}

export interface PinPress {
  /** The person's row at the tablet's place. */
  row: Row;
  act: string;
  saidAt: number;
  zone: string;
  device: { id: string; label: string };
  round: number;
  doubt: PinDoubt | null;
  late: boolean;
  /** The press's own key, as the tablet made it. */
  press: string;
  /** Who of the staff counted it; null when the PIN did. */
  by: { id: string; name: string } | null;
}

/** What is kept of a press's key: nobody's tablet can take the key of another's. */
export const pressKey = (deviceId: string, press: string): string => createHash('sha256').update(JSON.stringify([deviceId, press]), 'utf8').digest('hex');

/** The day of a moment on a place's clock. */
export const dayAt = (at: number, zone: string): string => new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(at));

const BUSY = new Set(['WRITE_CONFLICT', 'CAPACITY_BUSY', 'NUMBER_BUSY', 'BOOKING_BUSY']);
const reasonOf = (error: unknown): unknown => (error instanceof AppError ? (error.details as { reason?: unknown } | null | undefined)?.reason : undefined);
/** The add-on that has a say in a press cannot be asked at all: it is off, or being updated. */
export const isAway = (error: unknown): boolean => reasonOf(error) === 'add-on-unavailable';
/**
 * Whether a press failed for the moment alone: the add-on did not answer in
 * its time or cannot be asked, or somebody else held the rows. Nothing was
 * saved and nothing is wrong with the press, so the same one goes again. Any
 * other refusal is meant.
 */
export const isNotNow = (error: unknown): boolean => isAway(error) || reasonOf(error) === 'planner-failed' || isWriteConflict(error) || ranOutOfTime(error) || (error instanceof AppError && BUSY.has(error.code));

export function pinPresses(deps: PinPressDeps) {
  /** The row a press made, when it made one. */
  async function made(live: LivePinDoor, act: string, deviceId: string, press: string): Promise<Row | null> {
    const found = await deps.sources.table(live.connectionId, live.table(actOf(live.door, act)!.create.table).id);
    if (found === null) return null;
    const { db } = found.target;
    return ((await db.selectFrom(found.table.id).selectAll().where(db.dynamic.ref(live.door.writes.key), '=', pressKey(deviceId, press) as never).executeTakeFirst()) as Row | undefined) ?? null;
  }

  /** The row a press made through any act of the door: its key is one press, whatever is pressed with it. */
  async function madeByAny(live: LivePinDoor, deviceId: string, press: string): Promise<Row | null> {
    const seen = new Set<string>();
    for (const act of live.door.acts) {
      if (seen.has(act.create.table)) continue;
      seen.add(act.create.table);
      const row = await made(live, act.id, deviceId, press);
      if (row !== null) return row;
    }
    return null;
  }

  /** Writes a press. `refused`: a rule of the add-on's own tables does not take it. What fails for the moment alone is thrown (`isNotNow`). */
  async function write(live: LivePinDoor, input: PinPress): Promise<'written' | 'refused'> {
    const { door } = live;
    const { writes } = door;
    const act = actOf(door, input.act);
    if (act === null) return 'refused';
    if ((await madeByAny(live, input.device.id, input.press)) !== null) return 'written';
    const found = await deps.sources.table(live.connectionId, live.table(act.create.table).id);
    if (found === null) return 'refused';
    const { table, target } = found;
    const said = new Date(input.saidAt).toISOString();
    const day = dayAt(input.saidAt, input.zone);
    const filled: Row = {
      ...act.create.set,
      [writes.row]: input.row[live.table(door.people.table).primaryKey[0]!],
      [writes.saidAt]: said,
      ...(writes.saidOn === undefined ? {} : { [writes.saidOn]: day }),
      ...(writes.dayBefore === undefined ? {} : { [writes.dayBefore]: dayPlus(day, -1) }),
      [writes.device]: input.device.label,
      ...(writes.codeRound === undefined ? {} : { [writes.codeRound]: input.round }),
      [writes.doubt]: input.doubt,
      ...(writes.late === undefined ? {} : { [writes.late]: input.late }),
      ...(writes.channel === undefined ? {} : { [writes.channel.column]: writes.channel.is }),
      [writes.key]: pressKey(input.device.id, input.press),
    };
    const values = Object.fromEntries(Object.entries(filled).flatMap(([name, value]) => (table.columns.has(name) ? [[name, value === null ? null : normalizeWriteValue(table.columns.get(name)!, value)]] : [])));
    const actor: WriteActor = input.by === null ? { kind: 'system', id: null, label: `Tablet: ${input.device.label}` } : { kind: 'user', id: input.by.id, label: input.by.name };
    const context: WriteContext = { origin: 'automation', hops: 0, actor, request: null };
    try {
      await deps.writes().create({
        target,
        values,
        context,
        announce: async (row, written, postings) => {
          const { app } = deps;
          if (app === undefined) return;
          const pk = Object.fromEntries(table.primaryKey.map((name) => [name, row[name]]));
          const heard = { kind: actor.kind === 'user' ? ('user' as const) : ('system' as const), id: actor.id, label: actor.label };
          await afterRecordWrite(app, { request: null, actor: heard, meta: deps.meta, connectionId: live.connectionId, table, action: 'create', entity: { connectionId: live.connectionId, table: table.id, pk, label: pkLabel(table, pk) }, before: null, after: row, origin: heardOrigin(context.origin) });
          await tellPostings(app, { connectionId: live.connectionId, view: target.view, postings, origin: heardOrigin(context.origin), actor: heard });
          await announceEffects(app, { connectionId: live.connectionId, view: target.view, effects: effectsOf(written), origin: heardOrigin(context.origin), actor: heard, meta: deps.meta });
        },
      });
      return 'written';
    } catch (error) {
      // The same press at the same moment, taken the other time; or saved, and only the telling failed.
      if ((await madeByAny(live, input.device.id, input.press)) !== null) return 'written';
      if (error instanceof AppError && error.statusCode < 500 && !isNotNow(error)) return 'refused';
      throw error;
    }
  }

  return { write, madeByAny };
}
export type PinPresses = ReturnType<typeof pinPresses>;
