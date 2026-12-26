// SPDX-License-Identifier: MIT
/**
 * pinDoorsRepo — the tablets, the PINs and the noted presses of a PIN door
 * (0286).
 *
 * What is counted is counted in one statement of the database, before anything
 * is looked at: tries that arrive together are held to the limit as surely as
 * tries one after another.
 */
import { sql, type Selectable } from 'kysely';

import type { MetaDb } from '../connect.js';
import { newId } from '../ids.js';
import { keptRead } from '../kept-reads.js';
import type { AdminiumPinCodesTable, AdminiumPinDevicesTable, AdminiumPinNotedTable } from '../schema/tables.js';
import { isDuplicateKeyError } from './util.js';

export type PinDevice = AdminiumPinDevicesTable;
export type PinCode = AdminiumPinCodesTable;
export type PinNoted = Omit<Selectable<AdminiumPinNotedTable>, 'late'> & { late: boolean };

/** Whose PIN: the person, at one door of one install. */
export interface PinWho {
  installId: string;
  door: string;
  whoKey: string;
}
export type PinDoorKey = Pick<PinWho, 'installId' | 'door'>;

/** How many wrong tries lock a person, for how long, and how many in a day until somebody makes a new start code. */
export interface PinLimits {
  misses: number;
  lockMs: number;
  dayMisses: number;
  dayMs: number;
}

const num = (value: unknown): number | null => (value === null || value === undefined ? null : Number(value));
const device = (row: PinDevice): PinDevice => ({ ...row, pairUntil: num(row.pairUntil), createdAt: Number(row.createdAt), pairedAt: num(row.pairedAt), lastSeenAt: num(row.lastSeenAt), endedAt: num(row.endedAt), alikeAt: num(row.alikeAt), fineAt: num(row.fineAt) });
const code = (row: PinCode): PinCode => ({
  ...row,
  digits: num(row.digits),
  round: Number(row.round),
  setAt: num(row.setAt),
  resetAt: num(row.resetAt),
  toldAt: num(row.toldAt),
  misses: Number(row.misses),
  dayMisses: Number(row.dayMisses),
  dayFrom: Number(row.dayFrom),
  lockedUntil: num(row.lockedUntil),
  stoppedAt: num(row.stoppedAt),
  setupUntil: num(row.setupUntil),
});
const noted = (row: Selectable<AdminiumPinNotedTable>): PinNoted => ({ ...row, saidAt: Number(row.saidAt), receivedAt: Number(row.receivedAt), settledAt: num(row.settledAt), late: row.late === true || Number(row.late) === 1 });

export function pinDoorsRepo(meta: MetaDb) {
  const { db } = meta;
  const devices = 'adminium_pin_devices' as const;
  const codes = 'adminium_pin_codes' as const;
  const notes = 'adminium_pin_noted' as const;
  const flag = (value: boolean): boolean | 0 | 1 => (meta.dialect === 'postgres' ? value : value ? 1 : 0);

  const repo = {
    // ─── Tablets ──────────────────────────────────────────────────────────

    /** A tablet that may be paired with a code until `pairUntil`. Null when another one waits with the same code: take another. */
    async offer(input: PinDoorKey & { label: string; placeKey: string; language: string | null; pairHash: string; pairUntil: number; createdBy: string | null }, at: number): Promise<PinDevice | null> {
      const id = newId('pind');
      try {
        await db.insertInto(devices).values({ id, ...input, tokenHash: null, createdAt: at, pairedAt: null, lastSeenAt: null, endedAt: null, alikeAt: null, fineAt: null }).execute();
      } catch (error) {
        if (isDuplicateKeyError(error)) return null;
        throw error;
      }
      return repo.device(id);
    },

    async device(id: string): Promise<PinDevice | null> {
      const row = await db.selectFrom(devices).selectAll().where('id', '=', id).executeTakeFirst();
      return row === undefined ? null : device(row);
    },

    async deviceByToken(tokenHash: string): Promise<PinDevice | null> {
      const row = await db.selectFrom(devices).selectAll().where('tokenHash', '=', tokenHash).executeTakeFirst();
      return row === undefined ? null : device(row);
    },

    /** Takes a pairing code: once, and in its time. Of two tablets that type it at once, one is paired. */
    async pair(pairHash: string, tokenHash: string, at: number, language?: string): Promise<PinDevice | null> {
      const done = await db
        .updateTable(devices)
        .set({ pairHash: null, pairUntil: null, tokenHash, pairedAt: at, lastSeenAt: at, ...(language === undefined ? {} : { language }) })
        .where('pairHash', '=', pairHash)
        .where('pairUntil', '>', at)
        .where('endedAt', 'is', null)
        .executeTakeFirst();
      return Number(done.numUpdatedRows) === 0 ? null : repo.deviceByToken(tokenHash);
    },

    /** Whether a pairing code is known and has run out: said to whoever typed it, so they ask for another. */
    async pairingRanOut(pairHash: string, at: number): Promise<boolean> {
      const row = await db.selectFrom(devices).select('id').where('pairHash', '=', pairHash).where('pairUntil', '<=', at).where('endedAt', 'is', null).executeTakeFirst();
      return row !== undefined;
    },

    /** The tablets of a door, those that ended left out, the oldest first. */
    async devicesOf(key: PinDoorKey): Promise<PinDevice[]> {
      return (await db.selectFrom(devices).selectAll().where('installId', '=', key.installId).where('door', '=', key.door).where('endedAt', 'is', null).orderBy('createdAt').orderBy('id').execute()).map(device);
    },

    /** The tablets of a door, those that ended as well: what one noted before it ended is still somebody's press. */
    async devicesOfAll(key: PinDoorKey): Promise<PinDevice[]> {
      return (await db.selectFrom(devices).selectAll().where('installId', '=', key.installId).where('door', '=', key.door).execute()).map(device);
    },

    /** Ends a tablet: its token opens nothing from now on. */
    async endDevice(id: string, at: number): Promise<boolean> {
      const done = await db.updateTable(devices).set({ endedAt: at, tokenHash: null, pairHash: null, pairUntil: null }).where('id', '=', id).where('endedAt', 'is', null).executeTakeFirst();
      return Number(done.numUpdatedRows) > 0;
    },

    async seen(id: string, at: number): Promise<void> {
      await db.updateTable(devices).set({ lastSeenAt: at }).where('id', '=', id).where((eb) => eb.or([eb('lastSeenAt', 'is', null), eb('lastSeenAt', '<', at)])).execute();
    },

    /** Notes that a tablet says no more whether a PIN was right. Whether this call was the one that began it. */
    async beginAlike(id: string, at: number): Promise<boolean> {
      const done = await db.updateTable(devices).set({ alikeAt: at }).where('id', '=', id).where('alikeAt', 'is', null).executeTakeFirst();
      return Number(done.numUpdatedRows) > 0;
    },

    /** Somebody said it is fine again. Whether this call was the one that ended it. */
    async endAlike(id: string, at: number): Promise<boolean> {
      const done = await db.updateTable(devices).set({ alikeAt: null, fineAt: at }).where('id', '=', id).where('alikeAt', 'is not', null).executeTakeFirst();
      return Number(done.numUpdatedRows) > 0;
    },

    // ─── PINs ─────────────────────────────────────────────────────────────

    async code(who: PinWho): Promise<PinCode | null> {
      const row = await db.selectFrom(codes).selectAll().where('installId', '=', who.installId).where('door', '=', who.door).where('whoKey', '=', who.whoKey).executeTakeFirst();
      return row === undefined ? null : code(row);
    },

    async codesOf(key: PinDoorKey, whoKeys: readonly string[]): Promise<PinCode[]> {
      if (whoKeys.length === 0) return [];
      return (await db.selectFrom(codes).selectAll().where('installId', '=', key.installId).where('door', '=', key.door).where('whoKey', 'in', [...whoKeys]).execute()).map(code);
    },

    /** Makes sure somebody has a row to count on. */
    async begin(who: PinWho, at: number): Promise<void> {
      try {
        await db.insertInto(codes).values({ ...who, hash: null, digits: null, round: 0, setAt: null, resetBy: null, resetAt: null, toldAt: null, misses: 0, dayMisses: 0, dayFrom: at, lockedUntil: null, stoppedAt: null, setupHash: null, setupUntil: null }).execute();
      } catch (error) {
        if (!isDuplicateKeyError(error)) throw error;
      }
    },

    /**
     * Takes one try from what a person has, before the PIN is looked at.
     * False when none is left: locked, or stopped for the day.
     */
    async reserve(who: PinWho, limits: PinLimits, at: number): Promise<boolean> {
      const mine = () => db.updateTable(codes).where('installId', '=', who.installId).where('door', '=', who.door).where('whoKey', '=', who.whoKey);
      await mine().set({ dayMisses: 0, dayFrom: at }).where('dayFrom', '<=', at - limits.dayMs).where('stoppedAt', 'is', null).execute();
      const done = await mine()
        .set((eb) => ({ misses: eb('misses', '+', 1), dayMisses: eb('dayMisses', '+', 1) }))
        .where('stoppedAt', 'is', null)
        .where('misses', '<', limits.misses)
        .where('dayMisses', '<', limits.dayMisses)
        .where((eb) => eb.or([eb('lockedUntil', 'is', null), eb('lockedUntil', '<=', at)]))
        .executeTakeFirst();
      return Number(done.numUpdatedRows) > 0;
    },

    /** The try was right: it is given back, and the tries in a row begin anew. */
    async right(who: PinWho): Promise<void> {
      await db
        .updateTable(codes)
        .set((eb) => ({ misses: 0, dayMisses: eb('dayMisses', '-', 1) }))
        .where('installId', '=', who.installId)
        .where('door', '=', who.door)
        .where('whoKey', '=', who.whoKey)
        .where('dayMisses', '>', 0)
        .execute();
    },

    /** The try was wrong: the last of its row locks for a while, the last of its day until there is a new start code. */
    async wrong(who: PinWho, limits: PinLimits, at: number): Promise<void> {
      const mine = () => db.updateTable(codes).where('installId', '=', who.installId).where('door', '=', who.door).where('whoKey', '=', who.whoKey);
      await mine().set({ misses: 0, lockedUntil: at + limits.lockMs }).where('misses', '>=', limits.misses).execute();
      await mine().set({ stoppedAt: at }).where('dayMisses', '>=', limits.dayMisses).where('stoppedAt', 'is', null).execute();
    },

    /** A new start code: the old PIN is dead, what was missed is forgotten, and the next PIN belongs to a new round. */
    async reset(who: PinWho, setup: { hash: string; until: number; by: string | null }, at: number): Promise<void> {
      await repo.begin(who, at);
      await db
        .updateTable(codes)
        .set((eb) => ({ hash: null, digits: null, setAt: null, round: eb('round', '+', 1), resetBy: setup.by, resetAt: at, toldAt: null, misses: 0, dayMisses: 0, dayFrom: at, lockedUntil: null, stoppedAt: null, setupHash: setup.hash, setupUntil: setup.until }))
        .where('installId', '=', who.installId)
        .where('door', '=', who.door)
        .where('whoKey', '=', who.whoKey)
        .execute();
    },

    /** Uses a start code for a PIN: once. False when it was used or replaced meanwhile. */
    async setWithCode(who: PinWho, setupHash: string, pin: { hash: string; digits: number }, at: number): Promise<boolean> {
      const done = await db
        .updateTable(codes)
        .set({ ...pin, setAt: at, setupHash: null, setupUntil: null, misses: 0, lockedUntil: null })
        .where('installId', '=', who.installId)
        .where('door', '=', who.door)
        .where('whoKey', '=', who.whoKey)
        .where('setupHash', '=', setupHash)
        .where('setupUntil', '>', at)
        .executeTakeFirst();
      return Number(done.numUpdatedRows) > 0;
    },

    /** A PIN somebody signed in sets for themselves. A start code that waited is used up by it. */
    async setOwn(who: PinWho, pin: { hash: string; digits: number }, at: number): Promise<void> {
      await repo.begin(who, at);
      await db
        .updateTable(codes)
        .set({ ...pin, setAt: at, setupHash: null, setupUntil: null, misses: 0, dayMisses: 0, dayFrom: at, lockedUntil: null, stoppedAt: null })
        .where('installId', '=', who.installId)
        .where('door', '=', who.door)
        .where('whoKey', '=', who.whoKey)
        .execute();
    },

    /** Notes that a person was told of their new start code. Whether this call was the one. */
    async told(who: PinWho, round: number, at: number): Promise<boolean> {
      const done = await db.updateTable(codes).set({ toldAt: at }).where('installId', '=', who.installId).where('door', '=', who.door).where('whoKey', '=', who.whoKey).where('round', '=', round).where('toldAt', 'is', null).executeTakeFirst();
      return Number(done.numUpdatedRows) > 0;
    },

    /** Everybody who has a row at a door, a batch at a time: what is asked whether they are still there. */
    async whoAfter(key: PinDoorKey, whoKey: string, limit: number): Promise<string[]> {
      return (await db.selectFrom(codes).select('whoKey').where('installId', '=', key.installId).where('door', '=', key.door).where('whoKey', '>', whoKey).orderBy('whoKey').limit(limit).execute()).map((row) => row.whoKey);
    },

    /** Whether anybody has a PIN, or is noted, at any door: most servers have none, and are asked nothing more. Asked once by a save of many rows. */
    async any(): Promise<boolean> {
      return keptRead(meta, [codes, notes], 'pin-doors:any', async () => (await db.selectFrom(codes).select('whoKey').limit(1).executeTakeFirst()) !== undefined || (await db.selectFrom(notes).select('id').limit(1).executeTakeFirst()) !== undefined);
    },

    /** Whether something is kept of somebody at a door. */
    async keeps(who: PinWho): Promise<boolean> {
      const mine = { installId: who.installId, door: who.door, whoKey: who.whoKey };
      const of = (table: typeof codes | typeof notes) => db.selectFrom(table).select('whoKey').where('installId', '=', mine.installId).where('door', '=', mine.door).where('whoKey', '=', mine.whoKey).limit(1).executeTakeFirst();
      return (await of(codes)) !== undefined || (await of(notes)) !== undefined;
    },

    /** Forgets somebody at a door: their PIN, and who the noted presses were. */
    async forget(who: PinWho): Promise<void> {
      await db.deleteFrom(codes).where('installId', '=', who.installId).where('door', '=', who.door).where('whoKey', '=', who.whoKey).execute();
      await db.deleteFrom(notes).where('installId', '=', who.installId).where('door', '=', who.door).where('whoKey', '=', who.whoKey).execute();
    },

    // ─── Noted presses ────────────────────────────────────────────────────

    /** Notes a press. The same press again is the one that is there. */
    async note(input: Omit<PinNoted, 'id' | 'verdict' | 'settledBy' | 'settledAt' | 'outcome'>): Promise<PinNoted> {
      const id = newId('pinn');
      try {
        await db.insertInto(notes).values({ ...input, id, late: flag(input.late), verdict: null, settledBy: null, settledAt: null, outcome: null }).execute();
      } catch (error) {
        if (!isDuplicateKeyError(error)) throw error;
      }
      return (await repo.noteByPress(input.deviceId, input.press))!;
    },

    async noteByPress(deviceId: string, press: string): Promise<PinNoted | null> {
      const row = await db.selectFrom(notes).selectAll().where('deviceId', '=', deviceId).where('press', '=', press).executeTakeFirst();
      return row === undefined ? null : noted(row);
    },

    async noteById(id: string): Promise<PinNoted | null> {
      const row = await db.selectFrom(notes).selectAll().where('id', '=', id).executeTakeFirst();
      return row === undefined ? null : noted(row);
    },

    /** How many presses of somebody (null: of nobody known, on one tablet) were noted since a moment, for one of these reasons. */
    async notesSince(of: PinDoorKey & { whoKey: string | null; deviceId?: string }, whys: readonly string[], since: number): Promise<number> {
      let query = db.selectFrom(notes).select((eb) => eb.fn.countAll().as('n')).where('installId', '=', of.installId).where('door', '=', of.door).where('receivedAt', '>', since).where('why', 'in', [...whys]);
      query = of.whoKey === null ? query.where('whoKey', 'is', null).where('deviceId', '=', of.deviceId ?? '') : query.where('whoKey', '=', of.whoKey);
      return Number((await query.executeTakeFirst())?.n ?? 0);
    },

    /** The presses that wait for somebody, in the order they were made. */
    async open(key: PinDoorKey & { deviceIds?: readonly string[] | undefined; whoKey?: string | undefined }, limit = 5000): Promise<PinNoted[]> {
      if (key.deviceIds !== undefined && key.deviceIds.length === 0) return [];
      let query = db.selectFrom(notes).selectAll().where('installId', '=', key.installId).where('door', '=', key.door).where('settledAt', 'is', null);
      if (key.deviceIds !== undefined) query = query.where('deviceId', 'in', [...key.deviceIds]);
      if (key.whoKey !== undefined) query = query.where('whoKey', '=', key.whoKey);
      return (await query.orderBy('saidAt').orderBy('id').limit(limit).execute()).map(noted);
    },

    /**
     * How many presses named as one person a tablet handed in unjudged since a
     * moment, or since a lead last settled one of them there: whoever looked
     * at them made room. What settled by itself gives none back, for that
     * would say that its PIN was right. A PIN typed with a signal is no
     * press, nor is a wish for one.
     */
    async handedIn(of: { deviceId: string; whoKey: string }, since: number): Promise<number> {
      const mine = db.selectFrom(notes).where('deviceId', '=', of.deviceId).where('whoKey', '=', of.whoKey);
      const looked = await mine.select((eb) => eb.fn.max('settledAt').as('at')).where('settledBy', 'is not', null).executeTakeFirst();
      const row = await mine
        .select((eb) => eb.fn.countAll().as('n'))
        .where('receivedAt', '>', Math.max(since, Number(looked?.at ?? 0)))
        .where((eb) => eb.or([eb('act', 'is not', null), eb('late', '=', flag(true))]))
        .executeTakeFirst();
      return Number(row?.n ?? 0);
    },

    /** How many notes of nobody known one tablet made since a moment. */
    async ofNobody(deviceId: string, since: number): Promise<number> {
      const row = await db.selectFrom(notes).select((eb) => eb.fn.countAll().as('n')).where('deviceId', '=', deviceId).where('whoKey', 'is', null).where('receivedAt', '>', since).executeTakeFirst();
      return Number(row?.n ?? 0);
    },

    /** What one tablet handed in between two moments and waits for somebody, a batch after the other by id. */
    async openBetween(deviceId: string, from: number, to: number, after: string, limit: number): Promise<PinNoted[]> {
      return (await db.selectFrom(notes).selectAll().where('deviceId', '=', deviceId).where('settledAt', 'is', null).where('receivedAt', '>=', from).where('receivedAt', '<=', to).where('id', '>', after).orderBy('id').limit(limit).execute()).map(noted);
    },

    /** Closes these presses for somebody who said that none of them counts. How many this call closed. */
    async closeAll(ids: readonly string[], by: string, at: number): Promise<number> {
      let closed = 0;
      for (let i = 0; i < ids.length; i += 400) {
        const done = await db.updateTable(notes).set({ settledAt: at, settledBy: by, outcome: 'closed', sealedPin: null }).where('id', 'in', ids.slice(i, i + 400)).where('settledAt', 'is', null).executeTakeFirst();
        closed += Number(done.numUpdatedRows);
      }
      return closed;
    },

    /**
     * The held presses nobody has judged, or judged right and not written, in
     * the order they were received; those of one sending in the order they
     * were made. A wish for a PIN (no act, typed at the tablet) is no press.
     */
    async waiting(of: PinDoorKey & { deviceIds?: readonly string[] | undefined; whoKey?: string | undefined }): Promise<Pick<PinNoted, 'id' | 'deviceId' | 'whoKey'>[]> {
      if (of.deviceIds !== undefined && of.deviceIds.length === 0) return [];
      let query = db.selectFrom(notes).select(['id', 'deviceId', 'whoKey']).where('installId', '=', of.installId).where('door', '=', of.door).where('settledAt', 'is', null).where('why', '=', 'held').where((eb) => eb.or([eb('act', 'is not', null), eb('late', '=', flag(true))]));
      if (of.deviceIds !== undefined) query = query.where('deviceId', 'in', [...of.deviceIds]);
      if (of.whoKey !== undefined) query = query.where('whoKey', '=', of.whoKey);
      return query.orderBy('receivedAt').orderBy('saidAt').orderBy('id').execute();
    },

    /** A held press was judged right: it may be written. Its PIN is emptied. Whether this call was the one. */
    async judged(id: string): Promise<boolean> {
      const done = await db.updateTable(notes).set({ verdict: 'right', sealedPin: null }).where('id', '=', id).where('why', '=', 'held').where('verdict', 'is', null).where('settledAt', 'is', null).executeTakeFirst();
      return Number(done.numUpdatedRows) > 0;
    },

    /** A held press becomes one for the lead, and says why. `closedAt`: one too many of its day, so nobody is asked to look. */
    async becomes(id: string, why: string, closedAt: number | null = null): Promise<void> {
      await db.updateTable(notes).set({ why, verdict: null, sealedPin: null, ...(closedAt === null ? {} : { settledAt: closedAt, outcome: 'over' }) }).where('id', '=', id).where('why', '=', 'held').where('settledAt', 'is', null).execute();
    },

    /** Everything these tablets still hold becomes the lead's to look at, unjudged: in one statement, so none of it holds up another. */
    async leaveHeld(of: PinDoorKey & ({ deviceIds: readonly string[] } | { whoKey: string })): Promise<void> {
      if ('deviceIds' in of && of.deviceIds.length === 0) return;
      const query = db.updateTable(notes).set({ why: 'unchecked', verdict: null, sealedPin: null }).where('installId', '=', of.installId).where('door', '=', of.door).where('why', '=', 'held').where('settledAt', 'is', null).where((eb) => eb.or([eb('act', 'is not', null), eb('late', '=', flag(true))]));
      await ('deviceIds' in of ? query.where('deviceId', 'in', [...of.deviceIds]) : query.where('whoKey', '=', of.whoKey).where('verdict', 'is', null)).execute();
    },

    /** Settles a press. Whether this call was the one. */
    async settle(id: string, outcome: string, by: string | null, at: number): Promise<boolean> {
      const done = await db.updateTable(notes).set({ settledAt: at, settledBy: by, outcome, sealedPin: null }).where('id', '=', id).where('settledAt', 'is', null).executeTakeFirst();
      return Number(done.numUpdatedRows) > 0;
    },

    /** The row of a press is written: the press is settled, also when somebody closed it in that moment. Whether this call was the one. */
    async written(id: string, by: string | null, at: number): Promise<boolean> {
      const done = await db.updateTable(notes).set({ settledAt: at, settledBy: by, outcome: 'written', sealedPin: null }).where('id', '=', id).where((eb) => eb.or([eb('outcome', 'is', null), eb('outcome', '!=', 'written')])).executeTakeFirst();
      return Number(done.numUpdatedRows) > 0;
    },

    /** A right PIN typed again settles the wrong try just before it. */
    async settleRepeated(who: PinWho, deviceId: string, since: number, at: number): Promise<number> {
      const done = await db
        .updateTable(notes)
        .set({ settledAt: at, settledBy: null, outcome: 'repeated', sealedPin: null })
        .where('installId', '=', who.installId)
        .where('door', '=', who.door)
        .where('whoKey', '=', who.whoKey)
        .where('deviceId', '=', deviceId)
        .where('why', '=', 'wrong')
        .where('act', 'is', null)
        .where('receivedAt', '>=', since)
        .where('settledAt', 'is', null)
        .executeTakeFirst();
      return Number(done.numUpdatedRows);
    },

    // ─── Tidying ──────────────────────────────────────────────────────────

    /**
     * Forgets the presses received before `before`, and everything of installs
     * that are gone. A press that waits because its tablet tells nobody
     * whether a PIN was right stays while that lasts: it is somebody's hours.
     * A tablet that never took its code goes with the code.
     */
    async tidy(before: number, at: number): Promise<{ notes: number }> {
      const alike = await db.selectFrom(devices).select('id').where('alikeAt', 'is not', null).where('endedAt', 'is', null).execute();
      const kept = alike.map((row) => row.id);
      let query = db.deleteFrom(notes).where('receivedAt', '<', before);
      if (kept.length > 0) query = query.where((eb) => eb.or([eb('why', '!=', 'held'), eb('deviceId', 'not in', kept)]));
      const gone = await query.executeTakeFirst();
      // A PIN nobody could judge is no longer kept, whatever becomes of its press.
      await db.updateTable(notes).set({ sealedPin: null }).where('receivedAt', '<', before).where('sealedPin', 'is not', null).execute();
      await db.deleteFrom(devices).where('tokenHash', 'is', null).where('endedAt', 'is', null).where('pairUntil', '<', at - 86_400_000).execute();
      for (const table of [notes, codes, devices] as const) {
        await sql`delete from ${sql.table(table)} where install_id not in (select id from adminium_manifests)`.execute(db);
      }
      return { notes: Number(gone.numDeletedRows) };
    },
  };
  return repo;
}
export type PinDoorsRepo = ReturnType<typeof pinDoorsRepo>;
