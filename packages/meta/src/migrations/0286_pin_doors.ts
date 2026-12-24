// SPDX-License-Identifier: MIT
/**
 * Wave 0286 — the tablets of a PIN door, its PINs, and the presses that were
 * noted and not written.
 *
 * `pin_devices`: one row a tablet. Made with a pairing code, which is gone
 * once the tablet took it; from then on the tablet is known by the hash of
 * its token. `alike_at` is when it stopped saying whether a PIN was right,
 * `fine_at` when somebody last said it is fine again.
 *
 * `pin_codes`: one row a person and door. The PIN is kept only as a hash made
 * with a key of this server's; what was missed is counted beside it. A start
 * code is kept as a hash too, until it is used or a day old.
 *
 * `pin_noted`: presses somebody has to look at. A PIN that could not be
 * judged yet is kept sealed with this server's key and emptied once it was.
 *
 * No value of an add-on's rows is here, and no archive carries any of it.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { createIndexUnlessMade } from './probe.js';

export const PIN_DOOR_WIDTH = 40;
export const PIN_LABEL_WIDTH = 64;
export const PIN_ROW_WIDTH = 200;
export const PIN_PRESS_WIDTH = 64;

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const devices = metaTable('pin_devices');
  await db.schema
    .createTable(devices)
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('install_id', c.str(64), (col) => col.notNull())
    .addColumn('door', c.str(PIN_DOOR_WIDTH), (col) => col.notNull())
    .addColumn('label', c.str(PIN_LABEL_WIDTH), (col) => col.notNull())
    .addColumn('place_key', c.str(PIN_ROW_WIDTH), (col) => col.notNull())
    .addColumn('language', c.str(35))
    .addColumn('pair_hash', c.str(64))
    .addColumn('pair_until', c.ts)
    .addColumn('token_hash', c.str(64))
    .addColumn('created_by', c.str(64))
    .addColumn('created_at', c.ts, (col) => col.notNull())
    .addColumn('paired_at', c.ts)
    .addColumn('last_seen_at', c.ts)
    .addColumn('ended_at', c.ts)
    .addColumn('alike_at', c.ts)
    .addColumn('fine_at', c.ts)
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'uq_adminium_pin_devices_token', devices, ['token_hash'], { unique: true });
  await createIndexUnlessMade(db, c.dialect, 'uq_adminium_pin_devices_pair', devices, ['pair_hash'], { unique: true });
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_pin_devices_install', devices, ['install_id', 'door']);

  await db.schema
    .createTable(metaTable('pin_codes'))
    .ifNotExists()
    .addColumn('install_id', c.str(64), (col) => col.notNull())
    .addColumn('door', c.str(PIN_DOOR_WIDTH), (col) => col.notNull())
    .addColumn('who_key', c.str(PIN_ROW_WIDTH), (col) => col.notNull())
    .addColumn('hash', c.str(255))
    .addColumn('digits', c.int)
    .addColumn('round', c.int, (col) => col.notNull())
    .addColumn('set_at', c.ts)
    .addColumn('reset_by', c.str(64))
    .addColumn('reset_at', c.ts)
    .addColumn('told_at', c.ts)
    .addColumn('misses', c.int, (col) => col.notNull())
    .addColumn('day_misses', c.int, (col) => col.notNull())
    .addColumn('day_from', c.ts, (col) => col.notNull())
    .addColumn('locked_until', c.ts)
    .addColumn('stopped_at', c.ts)
    .addColumn('setup_hash', c.str(64))
    .addColumn('setup_until', c.ts)
    .addPrimaryKeyConstraint('pk_adminium_pin_codes', ['install_id', 'door', 'who_key'])
    .execute();

  const noted = metaTable('pin_noted');
  await db.schema
    .createTable(noted)
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('install_id', c.str(64), (col) => col.notNull())
    .addColumn('door', c.str(PIN_DOOR_WIDTH), (col) => col.notNull())
    .addColumn('device_id', c.id, (col) => col.notNull())
    .addColumn('who_key', c.str(PIN_ROW_WIDTH))
    .addColumn('row_key', c.str(PIN_ROW_WIDTH))
    .addColumn('act', c.str(PIN_DOOR_WIDTH))
    .addColumn('press', c.str(PIN_PRESS_WIDTH), (col) => col.notNull())
    .addColumn('said_at', c.ts, (col) => col.notNull())
    .addColumn('received_at', c.ts, (col) => col.notNull())
    .addColumn('why', c.str(16), (col) => col.notNull())
    .addColumn('verdict', c.str(8))
    .addColumn('sealed_pin', c.str(255))
    .addColumn('doubt', c.str(16))
    .addColumn('late', c.bool, (col) => col.notNull())
    .addColumn('settled_by', c.str(64))
    .addColumn('settled_at', c.ts)
    .addColumn('outcome', c.str(12))
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'uq_adminium_pin_noted_press', noted, ['device_id', 'press'], { unique: true });
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_pin_noted_open', noted, ['install_id', 'door', 'settled_at']);
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_pin_noted_received', noted, ['received_at']);
}
