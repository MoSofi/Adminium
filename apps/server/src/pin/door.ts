// SPDX-License-Identifier: MIT
/**
 * THE PIN DOOR'S OWN RULES: what a shared tablet is told, and what becomes of
 * a press.
 *
 * The tablet is a stranger's. What guards the hours people work is this:
 *
 * - A try is counted before it is looked at, on the person and on the
 *   tablet, and handed back when it was right. So tries that come together
 *   find the same limits as tries one after another.
 * - Five wrong in a row lock a person for a quarter of an hour, fifteen in a
 *   day until they get a new start code: on every tablet.
 * - No press is thrown away. A wrong PIN, a locked person, somebody who is
 *   not on the list: all get the same answer, after the same time, and a
 *   note for the lead. Nobody loses a colleague's tap by typing wrong PINs.
 * - After thirty wrong within an hour a tablet judges nothing any more: every
 *   press gets one answer and is held, until a lead says it is fine again.
 * - What a tablet kept while it had no signal comes locked with this
 *   server's key. The answer says only that it arrived.
 * - A HELD PRESS TELLS THE TABLET NOTHING OF ITS PIN: not by an answer, not
 *   by a time, not by what is kept of it. All are kept the same way, whoever
 *   they name. They are judged afterwards, away from every request, in the
 *   order they were received and against the limits every try counts against.
 *   A right one is written with its own time, a wrong one is the lead's.
 * - ROOM IS COUNTED FOR EACH PERSON at a tablet, never for the tablet as a
 *   whole: presses somebody makes up under one name keep nobody else's out.
 *   What is over it stays on the tablet, and a lead who settles any of that
 *   person's there makes room again. A name or number of nobody has the same
 *   room, so the limit does not say whose number is somebody's.
 */
import type { PinDoubt } from '@adminium/manifest';
import { formMarksRepo, pinDoorsRepo, usersRepo, type PinCode, type PinDevice, type PinLimits, type PinNoted, type PinWho } from '@adminium/meta';

import { pinDoorNow, type LivePinDoor } from './doors.js';
import { AppError } from '../errors.js';
import { say } from '../status/draw.js';
import { easyPin, PIN_SHAPE, type PinKeys, type PinTicket } from './keys.js';
import { actOf, pinReads, type PinAct, type PinPerson, type PinShown } from './people.js';
import { dayAt, isAway, isNotNow, pinPresses, type PinPressDeps } from './press.js';
import { pinTells, type PinTellDeps } from './tell.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const PIN_LIMITS: PinLimits = { misses: 5, lockMs: 15 * MINUTE, dayMisses: 15, dayMs: DAY };
/** Wrong tries within an hour on one tablet, after which it judges nothing. */
export const PIN_DEVICE_MISSES = 30;
/** Notes kept of one person a day. */
export const PIN_NOTES_A_DAY = 20;
export const PIN_TICKET_MS = 30_000;
export const PIN_PAIR_MS = 10 * MINUTE;
export const PIN_CODE_MS = DAY;
/** How far a tablet's clock may be off. */
export const PIN_CLOCK_MS = 5 * MINUTE;
/** How long a right PIN takes back the wrong one typed just before. */
export const PIN_AGAIN_MS = 2 * MINUTE;
export const PIN_KEEP_MS = 14 * DAY;
/** Presses of one person a tablet may hand in within a day, unjudged. Over it none of theirs is taken: the tablet keeps them and tries again. */
export const PIN_KEPT_A_DAY = 100;
/** Notes kept a day of names and numbers that are nobody's, from one tablet. What is over it is answered alike and kept nowhere. */
export const PIN_NOBODY_A_DAY = 1_000;
/** Presses a server remembers of numbers that are nobody's, to count them as everybody's are. */
const NOBODY_COUNTED = 100_000;
/** A press may be this old, and this far ahead; a time beyond is no time somebody pressed at. */
export const PIN_OLDEST_MS = 60 * DAY;
export const PIN_AHEAD_MS = DAY;
/** Notes kept of one person a day that came with no PIN to look at: a limit of their own, so wrong PINs drop none of them. */
export const PIN_UNCHECKED_A_DAY = 50;
/** How many days a tablet says that somebody made a new start code. */
export const PIN_NEW_CODE_MS = 7 * DAY;
/** Wrong pairing codes in ten minutes, from everywhere together. */
export const PIN_PAIR_WRONG = 100;
/** How long somebody waits for held presses to be judged; the rest goes on without them. */
const WAIT_MS = 8_000;
const OWN_WAIT_MS = 2_000;
/** A held press that failed once is tried again this soon: sooner than the tablet asks again. */
const TRY_AGAIN_MS = 2_000;
/** Every judged answer takes this long, whatever was found: how long it took tells nothing. */
export const PIN_ANSWER_MS = 400;

export interface PinDoorDeps extends PinTellDeps, PinPressDeps {
  keys: PinKeys;
  now?: (() => number) | undefined;
  /** Tests shorten it. */
  answerMs?: number | undefined;
}

/** A tablet that may be spoken to, with its door and place. */
export interface PinTablet {
  device: PinDevice;
  live: LivePinDoor;
  place: { key: string; name: string; zone: string };
  language: string;
}

export interface QueuedPress {
  person: string;
  by: 'row' | 'number';
  act: string;
  key: string;
  saidAt: string;
  sealed: string | null;
}

/** What somebody whose PIN is right reads and may press. */
export interface PinLet {
  /** For one act, within seconds. */
  ticket: string;
  name: string;
  acts: PinAct[];
  shows: (PinShown & { more: PinShown[] })[];
  next: { label: string; starts: string | null; ends: string | null; says: string | null } | null;
}
export type PinOpened =
  /** Wrong, locked, not on the list, not at work any more: one answer. */
  | { state: 'noted'; at: string }
  /** Listed, and never had a PIN. */
  | { state: 'none' }
  /** The tablet says nothing about PINs now: what do you want to do? */
  | { state: 'alike'; ticket: string; acts: PinAct[] }
  | (PinLet & {
      state: 'open';
      /** Somebody made this person a new start code, and no mail told them. */
      newCode: { at: string; by: string | null } | null;
    });
export type PinActed = { state: 'done'; act: string; at: string } | { state: 'noted'; at: string } | { state: 'over' };
/** Why a tablet that is connected cannot be spoken to: in a moment again, or while the owner has the door switched off. */
export type PinClosed = 'wait' | 'off';
/** Something this person pressed before could not be written yet: the tablet keeps this one too, so theirs arrive in the order they were made. */
export class PinDoorWait extends AppError {
  constructor() {
    super(503, 'PIN_DOOR_WAIT', 'This press waits for the one before it.');
  }
}

/** A tablet handed in more of somebody than is kept a day: it keeps the press itself, and goes on with everybody else. */
export class PinDoorFull extends AppError {
  constructor() {
    super(503, 'PIN_DOOR_FULL', 'This press stays on the tablet for now.');
  }
}
export type PinSetUp = { state: 'noted'; at: string } | { state: 'later' } | { state: 'old' } | { state: 'choose' } | { state: 'easy'; why: 'same' | 'run' | 'year' | 'digits' } | (PinLet & { state: 'set' });

export function createPinDoor(deps: PinDoorDeps) {
  const { meta, keys } = deps;
  const pins = pinDoorsRepo(meta);
  const marks = formMarksRepo(meta);
  const reads = pinReads(deps);
  const presses = pinPresses(deps);
  const tells = pinTells(deps);
  const now = () => (deps.now ?? Date.now)();
  const whoOf = (live: LivePinDoor, person: Pick<PinPerson, 'whoKey'>): PinWho => ({ ...live.key, whoKey: person.whoKey });
  const codeAbout = (who: PinWho): string => JSON.stringify([who.installId, who.door, who.whoKey]);
  const pairAbout = 'pair';

  // ─── The tablet's own count ─────────────────────────────────────────────

  const missSubject = (device: PinDevice): string => `pin-tablet:${device.id}`;
  const MISS = 'pin-miss';
  /** Counts a try on the tablet. `alike`: there were too many, so this one is not looked at. */
  async function countTry(tablet: Pick<PinTablet, 'device' | 'live' | 'place'>): Promise<{ alike: true } | { alike: false; right: () => Promise<void>; wrong: () => Promise<void> }> {
    const { device, live, place } = tablet;
    const at = now();
    const since = Math.max(at - HOUR, device.fineAt ?? 0);
    const mark = await marks.mark({ subject: missSubject(device), purpose: MISS }, at);
    const alike = async () => {
      if (await pins.beginAlike(device.id, at)) await tells.tooManyMisses(live, place, device.label, at);
    };
    if ((await marks.sentSince(missSubject(device), since, MISS)) > PIN_DEVICE_MISSES) {
      await alike();
      return { alike: true };
    }
    return {
      alike: false,
      right: () => marks.unmark([mark]),
      wrong: async () => {
        if ((await marks.sentSince(missSubject(device), since, MISS)) >= PIN_DEVICE_MISSES) await alike();
      },
    };
  }

  // ─── Notes ──────────────────────────────────────────────────────────────

  type NoteInput = Pick<PinNoted, 'why' | 'act' | 'press'> & { saidAt?: number; pin?: string | null; doubt?: PinDoubt | null; late?: boolean };
  const write = (tablet: PinTablet, person: PinPerson | null, input: NoteInput): Promise<PinNoted> => {
    const at = now();
    return pins.note({
      ...tablet.live.key,
      deviceId: tablet.device.id,
      whoKey: person?.whoKey ?? null,
      rowKey: person?.rowKey ?? null,
      act: input.act,
      press: input.press,
      saidAt: input.saidAt ?? at,
      receivedAt: at,
      why: input.why,
      // Kept of a number that is nobody's as well: a press with no PIN to look at is told apart from a wrong one, whoever it names.
      sealedPin: input.pin == null || !PIN_SHAPE.test(input.pin) ? null : keys.keepPin(input.pin),
      doubt: input.doubt ?? null,
      late: input.late ?? false,
    });
  };
  /** Notes a press for the lead, at most so many of a person a day. */
  async function note(tablet: PinTablet, person: PinPerson | null, input: NoteInput): Promise<void> {
    if (!(await full(tablet.live, person?.whoKey ?? null, tablet.device.id, input.why))) await write(tablet, person, input);
  }
  const KINDS = { unchecked: ['unchecked', 'date'], other: ['wrong', 'locked', 'code', 'unknown', 'inactive'] } as const;
  /** Whether there are enough notes of somebody (null: of nobody known, on one tablet) for a day. */
  const full = async (live: LivePinDoor, whoKey: string | null, deviceId: string, why: string): Promise<boolean> =>
    KINDS.unchecked.some((one) => one === why)
      ? (await pins.notesSince({ ...live.key, whoKey, deviceId }, KINDS.unchecked, now() - DAY)) >= PIN_UNCHECKED_A_DAY
      : (await pins.notesSince({ ...live.key, whoKey, deviceId }, KINDS.other, now() - DAY)) >= PIN_NOTES_A_DAY;

  // ─── Room for what is handed in ─────────────────────────────────────────

  /** What was handed in under names and numbers that are nobody's: by tablet, by what was typed, each press once. */
  const nobodys = new Map<string, Map<string, Map<string, number>>>();
  let remembered = 0;
  const forgetNobodys = (deviceId: string): void => {
    for (const presses of nobodys.get(deviceId)?.values() ?? []) remembered -= presses.size;
    nobodys.delete(deviceId);
  };
  /** Takes room for a press that names nobody, as `handedIn` counts it for somebody. Counted here alone, so junk fills no table. */
  function roomForNobody(deviceId: string, typed: string, press: string, since: number, at: number): boolean {
    const mine = nobodys.get(deviceId) ?? new Map<string, Map<string, number>>();
    const presses = mine.get(typed) ?? new Map<string, number>();
    for (const [key, when] of presses) if (when <= since && presses.delete(key)) remembered -= 1;
    const has = presses.has(press) || presses.size < PIN_KEPT_A_DAY;
    if (has && !presses.has(press)) {
      presses.set(press, at);
      remembered += 1;
    }
    // The one just used goes last, so the first is the one longest unused.
    mine.delete(typed);
    mine.set(typed, presses);
    nobodys.delete(deviceId);
    nobodys.set(deviceId, mine);
    while (remembered > NOBODY_COUNTED) {
      const [first, all] = nobodys.entries().next().value!;
      const [oldest, gone] = all.entries().next().value!;
      remembered -= gone.size;
      all.delete(oldest);
      if (all.size === 0) nobodys.delete(first);
    }
    return has;
  }
  /**
   * Whether a tablet may hand in one more press under a name: `full` when it
   * keeps it itself, `unkept` for one of nobody that nobody needs to see. The
   * same is asked of the database whoever it names.
   */
  async function room(device: PinDevice, person: PinPerson | null, typed: string, press: string): Promise<'room' | 'full' | 'unkept'> {
    const at = now();
    const since = Math.max(at - DAY, device.fineAt ?? 0);
    const had = await pins.handedIn({ deviceId: device.id, whoKey: person?.whoKey ?? '' }, since);
    const nobody = await pins.ofNobody(device.id, at - DAY);
    if (person !== null) return had < PIN_KEPT_A_DAY ? 'room' : 'full';
    if (!roomForNobody(device.id, typed, press, since, at)) return 'full';
    return nobody < PIN_NOBODY_A_DAY ? 'room' : 'unkept';
  }

  /** A press with a time nobody can have pressed at: judged by nobody, and the lead's, at most so many of a person a day. */
  async function noteDate(tablet: PinTablet, person: PinPerson | null, about: Omit<NoteInput, 'why'>): Promise<void> {
    const over = await full(tablet.live, person?.whoKey ?? null, tablet.device.id, 'date');
    const { id } = await write(tablet, person, { ...about, why: over ? 'held' : 'date' });
    if (over) await pins.becomes(id, 'date', now());
  }

  const nonce = (): string => keys.newToken().slice(0, 32);
  const iso = (at: number): string => new Date(at).toISOString();

  /** Answers after the same time whatever was found. */
  async function evenly<T>(run: () => Promise<T>): Promise<T> {
    const until = Date.now() + (deps.answerMs ?? PIN_ANSWER_MS);
    try {
      return await run();
    } finally {
      const left = until - Date.now();
      if (left > 0) await new Promise((resolve) => setTimeout(resolve, left));
    }
  }

  /** Whether a person has a PIN a tablet can take: one with the digits the owner asks for now. */
  const pinOf = (live: LivePinDoor, code: PinCode | null): string | null => (code?.hash != null && code.digits === live.settings.digits ? code.hash : null);

  /**
   * Judges one PIN of somebody listed, under the limits. The same work is
   * done whether the person is known, locked or neither. `match`: whether it
   * was their PIN, also when they had no try left. That is for what the lead
   * finds, and never for the tablet.
   */
  async function judge(live: LivePinDoor, person: Pick<PinPerson, 'whoKey'> | null, pin: string, at: number): Promise<{ verdict: 'right' | 'wrong' | 'locked'; match: boolean }> {
    const who = person === null ? { ...live.key, whoKey: '' } : whoOf(live, person);
    if (person !== null) await pins.begin(who, at);
    const had = person !== null && (await pins.reserve(who, PIN_LIMITS, at));
    const match = await keys.isPin(who, pin, person === null ? null : pinOf(live, await pins.code(who)));
    if (!had) return { verdict: person === null ? 'wrong' : 'locked', match };
    if (match) await pins.right(who);
    else await pins.wrong(who, PIN_LIMITS, at);
    return { verdict: match ? 'right' : 'wrong', match };
  }

  // ─── Held presses ───────────────────────────────────────────────────────

  const warn = (error: unknown): void => deps.logger?.warn({ err: error }, 'a held press at a PIN door could not be judged or written now');
  /** What goes on after an answer: nobody waits for it, and nothing is said of it. */
  const behind = new Set<Promise<void>>();
  function after(run: () => Promise<unknown>): Promise<void> {
    const going: Promise<void> = run().then(() => undefined, warn).finally(() => behind.delete(going));
    behind.add(going);
    return going;
  }
  /** One held press after the other at a door, whoever asked: none is judged twice. */
  const turns = new Map<string, Promise<unknown>>();
  function inTurn<T>(live: LivePinDoor, run: () => Promise<T>): Promise<T> {
    const name = JSON.stringify([live.key.installId, live.key.door]);
    const next = (turns.get(name) ?? Promise.resolve()).then(run);
    const over = next.then(
      () => undefined,
      () => undefined,
    );
    turns.set(name, over);
    void over.then(() => turns.get(name) === over && turns.delete(name));
    return next;
  }

  /**
   * Judges one held press by the moment it was received, under the limits
   * every try is under. `place`: its tablet speaks, so the try counts there
   * as well, unless a lead said since that the tablet is fine. The press when
   * its row may be written, `stop` when the tablet judges nothing any more.
   */
  async function judgeOne(live: LivePinDoor, id: string, place: PinTablet['place'] | null): Promise<PinNoted | 'stop' | null> {
    const one = await pins.noteById(id);
    if (one === null || one.why !== 'held' || one.settledAt !== null) return null;
    const device = await pins.device(one.deviceId);
    if (device === null || device.endedAt !== null) return null;
    if (place !== null && device.alikeAt !== null) return 'stop';
    if (one.verdict === 'right') return one;
    const act = actOf(live.door, one.act);
    const pin = one.sealedPin === null ? null : keys.keptPin(one.sealedPin);
    // No PIN to look at, or an act no tablet could offer without asking first: that is no try, whoever it names.
    if (pin === null || act === null || act.only !== undefined) {
      await pins.becomes(id, 'unchecked', (await full(live, one.whoKey, one.deviceId, 'unchecked')) ? now() : null);
      return null;
    }
    const tried = place !== null && one.receivedAt > (device.fineAt ?? 0) ? await countTry({ device, live, place }) : null;
    if (tried?.alike === true) return 'stop';
    const { verdict, match } = await judge(live, one.whoKey === null ? null : { whoKey: one.whoKey }, pin, one.receivedAt);
    if (verdict === 'right') {
      await tried?.right();
      return (await pins.judged(id)) ? { ...one, verdict: 'right', sealedPin: null } : null;
    }
    const why = one.whoKey === null ? 'unknown' : verdict;
    // Beside the many a stranger may have typed, one with the right PIN stays the lead's to look at.
    const over = !match && (await full(live, one.whoKey, one.deviceId, why));
    await pins.becomes(id, why, over ? now() : null);
    await tried?.wrong();
    return null;
  }

  /** Judges one held press and writes its row when it was right. */
  async function settleOne(live: LivePinDoor, id: string, place: PinTablet['place']): Promise<'written' | 'stop' | null> {
    const one = await judgeOne(live, id, place);
    if (one === null || one === 'stop') return one;
    const out = await count(live, one, one.act!, null);
    if (out === 'written') return 'written';
    await pins.becomes(id, out === 'refused' ? 'refused' : 'inactive');
    return null;
  }

  /** The held presses that could not be judged or written: how often, when each is tried again, and whether it was for the moment alone. */
  const failed = new Map<string, { times: number; next: number; notNow: boolean }>();
  /** About an hour. */
  const TRIES = 8;
  /** About a day: an add-on that is off or updated for so long. */
  const TRIES_AWAY = 30;
  /**
   * One held press, in its turn. One that fails is tried again, at once
   * almost and then later and later, and in the end it is the lead's. It
   * holds up nobody else's. `later`: it failed for the moment alone, so what
   * the same person pressed after it waits for it.
   */
  async function settleNext(live: LivePinDoor, id: string, place: PinTablet['place']): Promise<'written' | 'stop' | 'later' | null> {
    const had = failed.get(id);
    if (had !== undefined && had.next > now()) return had.notNow ? 'later' : null;
    try {
      const out = await inTurn(live, () => settleOne(live, id, place));
      failed.delete(id);
      return out;
    } catch (error) {
      warn(error);
      // The database itself does not answer: everything waits as it is.
      await reads.place(live, place.key);
      const times = (failed.get(id)?.times ?? 0) + 1;
      if (times < (isAway(error) ? TRIES_AWAY : TRIES)) {
        const notNow = isNotNow(error);
        failed.set(id, { times, next: now() + (times === 1 ? TRY_AGAIN_MS : Math.min(MINUTE * 2 ** (times - 2), HOUR)), notNow });
        return notNow ? 'later' : null;
      }
      failed.delete(id);
      await pins.becomes(id, 'refused').catch(warn);
      return null;
    }
  }

  /** The runs that go on, by tablet: one after the other. */
  const runs = new Map<string, Promise<void>>();
  /** The tablets whose held presses were looked for since this server started. */
  const looked = new Set<string>();
  /** Judges and writes what a tablet that speaks still holds. */
  function settleHeld(deviceId: string, given?: LivePinDoor): { counted: number; done: Promise<void> } {
    const run = { counted: 0, done: Promise.resolve() };
    const before = runs.get(deviceId) ?? Promise.resolve();
    looked.add(deviceId);
    run.done = after(async () => {
      await before;
      const device = await pins.device(deviceId);
      if (device === null || device.endedAt !== null || device.alikeAt !== null) return;
      let over = false;
      try {
        const live = given ?? (await pinDoorNow(deps, device));
        const place = live === null || typeof live === 'string' ? null : await reads.place(live, device.placeKey);
        if (live === null || typeof live === 'string' || place === null) return;
        let again = false;
        const later = new Set<string>();
        for (const { id, whoKey } of await pins.waiting({ ...live.key, deviceIds: [deviceId] })) {
          if (whoKey !== null && later.has(whoKey)) continue;
          const out = await settleNext(live, id, { key: device.placeKey, ...place });
          if (out === 'stop') break;
          if (out === 'written') run.counted += 1;
          if (out === 'later' && whoKey !== null) later.add(whoKey);
          again ||= failed.has(id);
        }
        over = !again;
      } finally {
        // Not now, or not all: the next time the tablet is heard they are looked for again.
        if (!over) looked.delete(deviceId);
      }
    });
    runs.set(deviceId, run.done);
    void run.done.then(() => runs.get(deviceId) === run.done && runs.delete(deviceId));
    return run;
  }
  const atMost = async (run: Promise<unknown>, ms: number): Promise<void> => {
    let timer: NodeJS.Timeout | undefined;
    await Promise.race([run, new Promise((resolve) => (timer = setTimeout(resolve, ms)))]);
    clearTimeout(timer);
  };

  /** What this person made at this tablet before is written before what they press now: while it cannot be, this one waits too. */
  async function settleOwn(tablet: PinTablet, person: PinPerson): Promise<boolean> {
    const { live, device, place } = tablet;
    const own = device.alikeAt === null ? await pins.waiting({ ...live.key, deviceIds: [device.id], whoKey: person.whoKey }) : [];
    const until = performance.now() + OWN_WAIT_MS;
    for (const { id } of own) {
      if (performance.now() > until) break;
      const out = await settleNext(live, id, place);
      if (out === 'later') throw new PinDoorWait();
      if (out === 'stop') break;
    }
    return own.length > 0;
  }

  /** Before a PIN is replaced: what was typed with the old one is judged while it is known. No row is written by it. */
  async function judgeOld(live: LivePinDoor, whoKey: string): Promise<void> {
    const until = performance.now() + WAIT_MS;
    for (const { id } of await pins.waiting({ ...live.key, whoKey })) {
      if (performance.now() > until) return pins.leaveHeld({ ...live.key, whoKey });
      await inTurn(live, () => judgeOne(live, id, null));
    }
  }

  /** Writes the row of a noted press: first the row, whose key makes it one, then the note is settled. A stop between the two loses nothing. */
  async function count(live: LivePinDoor, given: PinNoted, act: string, by: { id: string; name: string } | null): Promise<'written' | 'refused' | 'gone'> {
    const one = await pins.noteById(given.id);
    if (one === null || one.settledAt !== null) return 'gone';
    const row = one.rowKey === null ? null : await reads.rowBy(live, live.door.people.table, one.rowKey);
    const device = await pins.device(one.deviceId);
    if (row === null || device === null || one.whoKey === null) return 'gone';
    const place = await reads.place(live, String(row[live.door.people.place]));
    const code = await pins.code({ ...live.key, whoKey: one.whoKey });
    const out = await presses.write(live, { row, act, saidAt: one.saidAt, zone: place?.zone ?? 'UTC', device, round: code?.round ?? 0, doubt: one.doubt as PinDoubt | null, late: one.late, press: one.press, by });
    if (out === 'refused') return out;
    return (await pins.written(one.id, by?.id ?? null, now())) ? 'written' : 'gone';
  }

  // ─── What a tablet may ask ──────────────────────────────────────────────

  /** The typed person: a row where names are listed, else a number. */
  const personOf = (tablet: PinTablet, typed: string): Promise<PinPerson | null> => reads.person(tablet.live, tablet.place.key, typed, tablet.live.settings.names ? 'row' : 'number');

  const lets = async ({ device, live, language }: PinTablet, person: PinPerson, at: number): Promise<PinLet> => ({
    ticket: keys.ticket({ device: device.id, row: person.rowKey, typed: null, nonce: nonce(), until: at + PIN_TICKET_MS }),
    name: person.name,
    acts: reads.acts(live, person, at, language),
    shows: reads.shows(live, person, language),
    next: await reads.next(live, person, at, language),
  });

  const readTicket = (tablet: PinTablet, sealed: string) => {
    const ticket = keys.readTicket(sealed);
    return ticket === null || ticket.device !== tablet.device.id ? null : ticket;
  };

  return {
    reads,
    pins,

    /** The tablet a token belongs to; null for every other: never paired, or ended. One that is connected and has no door now is told why. */
    async tablet(token: string, language?: string | null): Promise<PinTablet | PinClosed | null> {
      const device = /^[A-Za-z0-9_-]{43}$/.test(token) ? await pins.deviceByToken(keys.tokenHash(token)) : null;
      if (device === null || device.endedAt !== null) return null;
      const drawn = device.language ?? language ?? 'en-US';
      const live = await pinDoorNow(deps, device, drawn);
      if (live === null || typeof live === 'string') return live;
      const place = await reads.place(live, device.placeKey);
      return place === null ? 'off' : { device, live, place: { key: device.placeKey, ...place }, language: drawn };
    },

    /** The id of the tablet a token belongs to, for what is counted by tablet. */
    async device(token: string): Promise<string | null> {
      return /^[A-Za-z0-9_-]{43}$/.test(token) ? ((await pins.deviceByToken(keys.tokenHash(token)))?.id ?? null) : null;
    },

    /** Six digits are few: guesses from everywhere are counted as one, each before it is tried. */
    async pair(code: string, language: string | undefined): Promise<{ token: string } | { state: 'old' | 'wrong' | 'wait' }> {
      const about = { subject: 'pin-pair:all', purpose: 'pin-pair' };
      const mark = await marks.mark(about, now());
      if ((await marks.sentSince(about.subject, now() - PIN_PAIR_MS, about.purpose)) > PIN_PAIR_WRONG) {
        await marks.unmark([mark]);
        return { state: 'wait' };
      }
      const hash = keys.codeHash(pairAbout, code);
      const token = keys.newToken();
      const device = await pins.pair(hash, keys.tokenHash(token), now(), language);
      if (device !== null) {
        await marks.unmark([mark]);
        return { token };
      }
      return { state: (await pins.pairingRanOut(hash, now())) ? 'old' : 'wrong' };
    },

    /** What the first screen shows. `kept`: how many presses the tablet still holds; while it does, it was not heard from. */
    async names(tablet: PinTablet, kept: number) {
      const { live, place, device, language } = tablet;
      const at = now();
      if (kept === 0) await pins.seen(device.id, at);
      // What a stop of this server left unjudged.
      if (device.alikeAt === null && !looked.has(device.id)) settleHeld(device.id);
      const { names, digits } = live.settings;
      const people = names ? await reads.people(live, place.key) : [];
      const near = await reads.near(live, people.map((one) => one.row[live.table(live.door.people.table).primaryKey[0]!]), at);
      // Where the owner does not say who is there, nobody's times are said either.
      const nearOf = (key: string) => {
        const one = near.get(key);
        return one === undefined ? null : live.settings.here ? { at: iso(one.at), ends: one.ends } : { at: null, ends: false };
      };
      return {
        title: say(live.door.title, language),
        place: place.name,
        zone: place.zone,
        now: iso(at),
        digits,
        alike: device.alikeAt !== null,
        lock: keys.publicKey,
        // With the names switched off a person types their number.
        people: names ? people.map((one) => ({ key: one.rowKey, name: one.name, here: reads.isHere(live, one.row), near: nearOf(one.rowKey) })) : null,
        acts: reads.acts(live, null, at, language),
      };
    },

    open: (tablet: PinTablet, typed: string, pin: string): Promise<PinOpened> =>
      evenly(async () => {
        const { live, device, language } = tablet;
        const at = now();
        const person = await personOf(tablet, typed);
        const alike = async (): Promise<PinOpened> => {
          // The work a judged PIN takes, and nothing is made of it.
          await keys.isPin({ ...live.key, whoKey: '' }, pin, null);
          return { state: 'alike', ticket: keys.ticket({ device: device.id, row: null, typed: { person: typed, pin }, nonce: nonce(), until: at + PIN_TICKET_MS * 4 }), acts: reads.acts(live, null, at, language) };
        };
        if (device.alikeAt !== null) return alike();
        // Said only where the names hang there for everybody to read. A PIN that is none is no guess.
        if (person !== null && live.settings.names) {
          const code = await pins.code(whoOf(live, person));
          if (pinOf(live, code) === null && code?.stoppedAt == null && (code?.lockedUntil ?? 0) <= at) return { state: 'none' };
        }
        const tried = await countTry(tablet);
        if (tried.alike) return alike();
        const { verdict, match } = await judge(live, person, pin, at);
        if (verdict !== 'right' || person === null) {
          const about: NoteInput = { why: person === null ? 'unknown' : verdict, act: null, press: nonce(), saidAt: at };
          if (!(await full(live, person?.whoKey ?? null, device.id, about.why))) await write(tablet, person, about);
          // Beside the many a stranger may have typed one with the right PIN is kept: written after the answer, so its time says nothing.
          else if (match) void after(() => write(tablet, person, about));
          await tried.wrong();
          return { state: 'noted', at: iso(at) };
        }
        await tried.right();
        const who = whoOf(live, person);
        await pins.settleRepeated(who, device.id, at - PIN_AGAIN_MS, at);
        const code = (await pins.code(who))!;
        // The first start code is one they asked for; a later one somebody else may have made, and used. So it is said for days, not to the first who types it.
        const isNew = code.round > 1 && code.resetAt !== null && code.toldAt === null && code.resetAt > at - PIN_NEW_CODE_MS;
        const newCode = isNew ? { at: iso(code.resetAt!), by: code.resetBy === null ? null : ((await usersRepo(meta).findById(code.resetBy))?.name ?? null) } : null;
        return { state: 'open', ...(await lets(tablet, person, at)), newCode };
      }),

    /** One press with a ticket: one act, once. Sent again with its own key it is the same press. */
    act: (tablet: PinTablet, input: { ticket: string; act: string; key: string; saidAt: string }): Promise<PinActed> =>
      evenly(async () => {
        const { live, device, place, language } = tablet;
        const at = now();
        const ticket = readTicket(tablet, input.ticket);
        if (ticket === null || ticket.until <= at || actOf(live.door, input.act) === null) return { state: 'over' };
        const said = Date.parse(input.saidAt);
        // A tablet's clock that is off is not believed: the time here counts, and the row says so.
        const off = Number.isNaN(said) || Math.abs(said - at) > PIN_CLOCK_MS;
        const saidAt = off ? at : said;
        const doubt: PinDoubt | null = off ? 'clock' : null;

        if (ticket.typed !== null) {
          const { typed } = ticket;
          return once(ticket, at, { state: 'noted', at: iso(saidAt) }, async () => {
            const person = await personOf(tablet, typed.person);
            const has = await room(device, person, typed.person, input.key);
            if (has === 'full') throw new PinDoorFull();
            if (has === 'room') await write(tablet, person, { why: 'held', act: input.act, press: input.key, saidAt, pin: typed.pin, doubt });
            return { state: 'noted', at: iso(saidAt) };
          });
        }

        const listed = ticket.row === null ? null : await reads.person(live, place.key, ticket.row, 'row');
        const person = listed !== null && (await settleOwn(tablet, listed)) ? await reads.person(live, place.key, listed.rowKey, 'row') : listed;
        // Ended, or moved elsewhere, while their name stood open here: the PIN was right, so the lead is told who it was.
        const left = person === null && ticket.row !== null ? await reads.former(live, ticket.row) : null;
        const who = person ?? (left !== null && (await pins.code(whoOf(live, left)))?.hash != null ? left : null);
        if (who === null) return { state: 'over' };
        const done = (when: number): PinActed => ({ state: 'done', act: input.act, at: iso(when) });
        const before = await presses.madeByAny(live, device.id, input.key);
        if (before !== null) return String(before[live.door.writes.row]) === who.rowKey ? done(saidAt) : { state: 'over' };
        // Of a press that is somebody else's nothing is said.
        const noted = await pins.noteByPress(device.id, input.key);
        if (noted !== null) return noted.whoKey === who.whoKey ? { state: 'noted', at: iso(saidAt) } : { state: 'over' };
        if (person === null)
          return once(ticket, at, { state: 'over' }, async () => {
            await write(tablet, who, { why: 'inactive', act: input.act, press: input.key, saidAt, doubt });
            return { state: 'noted', at: iso(saidAt) };
          });
        if (!reads.acts(live, person, at, language).some((one) => one.id === input.act)) return { state: 'over' };
        return once(ticket, at, { state: 'over' }, async () => {
          const code = await pins.code(whoOf(live, person));
          const out = await presses.write(live, { row: person.row, act: input.act, saidAt, zone: place.zone, device, round: code?.round ?? 0, doubt, late: false, press: input.key, by: null });
          if (out === 'written') return done(saidAt);
          // A rule of the add-on's own did not take it: the lead looks at it.
          await write(tablet, person, { why: 'refused', act: input.act, press: input.key, saidAt, doubt });
          return { state: 'noted', at: iso(saidAt) };
        });
      }),

    /** Chooses a PIN with a start code. Without a PIN: whether the code is right. */
    setup: (tablet: PinTablet, typed: string, code: string, pin: string | null): Promise<PinSetUp> =>
      evenly(async () => {
        const { live, device, place } = tablet;
        const at = now();
        const person = await personOf(tablet, typed);
        const later = async (): Promise<PinSetUp> => {
          if (person === null) await note(tablet, null, { why: 'unknown', act: null, press: nonce() });
          else if ((await pins.notesSince({ ...live.key, whoKey: person.whoKey }, ['held'], at - DAY)) < PIN_KEPT_A_DAY) await write(tablet, person, { why: 'held', act: null, press: nonce() });
          return { state: 'later' };
        };
        if (device.alikeAt !== null) return later();
        const tried = await countTry(tablet);
        if (tried.alike) return later();
        const noted = async (why: string): Promise<PinSetUp> => {
          await note(tablet, person, { why, act: null, press: nonce() });
          await tried.wrong();
          return { state: 'noted', at: iso(at) };
        };
        if (person === null) return noted('unknown');
        const who = whoOf(live, person);
        await pins.begin(who, at);
        if (!(await pins.reserve(who, PIN_LIMITS, at))) return noted('locked');
        const held = (await pins.code(who))!;
        const hash = keys.codeHash(codeAbout(who), code);
        if (held.setupHash === null || !keys.sameHash(held.setupHash, hash)) {
          await pins.wrong(who, PIN_LIMITS, at);
          return noted('code');
        }
        await pins.right(who);
        await tried.right();
        if ((held.setupUntil ?? 0) <= at) return { state: 'old' };
        if (pin === null) return { state: 'choose' };
        const easy = why(live, pin, at, place.zone);
        if (easy !== null) return { state: 'easy', why: easy };
        const set = await pins.setWithCode(who, hash, { hash: await keys.hashPin(who, pin), digits: pin.length }, at);
        // Whoever chose it here just now is in, once, as after typing it: a ticket for one press and as many seconds.
        return set ? { state: 'set', ...(await lets(tablet, person, at)) } : { state: 'old' };
      }),

    /**
     * What a tablet kept while it had no signal. Each is noted the same way,
     * whomever it names and whatever its PIN is; the answer says which
     * arrived. Judging them begins once they are noted, and is no part of it.
     * One with a time nobody can have pressed at is the lead's at once, under
     * the time it arrived, and waits before nobody else's.
     */
    queue: (tablet: PinTablet, items: readonly QueuedPress[], more: boolean): Promise<{ taken: string[] }> =>
      evenly(async () => {
        const { live, device, place } = tablet;
        const at = now();
        const taken: string[] = [];
        for (const item of [...items].sort((a, b) => Date.parse(a.saidAt) - Date.parse(b.saidAt))) {
          const said = Date.parse(item.saidAt);
          const impossible = Number.isNaN(said) || said < at - PIN_OLDEST_MS || said > at + PIN_AHEAD_MS;
          const doubt: PinDoubt | null = impossible ? 'clock' : said > at + PIN_CLOCK_MS ? 'ahead' : device.lastSeenAt !== null && said < device.lastSeenAt - MINUTE ? 'before-seen' : null;
          const person = await reads.person(live, place.key, item.person, item.by);
          const pin = item.sealed === null ? null : keys.unlock(item.sealed, { person: item.person, act: item.act, key: item.key, saidAt: item.saidAt });
          const [noted, made] = [await pins.noteByPress(device.id, item.key), await presses.madeByAny(live, device.id, item.key)];
          if (noted === null && made === null) {
            const has = await room(device, person, item.person, item.key);
            if (has === 'full') continue;
            const about = { act: actOf(live.door, item.act)?.id ?? null, press: item.key, doubt, late: true };
            if (has === 'room') await (impossible ? noteDate(tablet, person, about) : write(tablet, person, { ...about, why: 'held', saidAt: said, pin }));
          }
          taken.push(item.key);
        }
        if (!more && taken.length === items.length) await pins.seen(device.id, at);
        if (device.alikeAt === null) settleHeld(device.id);
        return { taken };
      }),

    // ─── For staff ────────────────────────────────────────────────────────

    /** A code a new tablet is connected with. */
    async offer(live: LivePinDoor, input: { label: string; placeKey: string; language: string | null; by: string }): Promise<{ device: PinDevice; code: string }> {
      for (;;) {
        const { code, hash } = keys.newCode(pairAbout);
        const device = await pins.offer({ ...live.key, label: input.label, placeKey: input.placeKey, language: input.language, createdBy: input.by, pairHash: hash, pairUntil: now() + PIN_PAIR_MS }, now());
        if (device !== null) return { device, code };
      }
    },

    /** "It is fine again": the tablet says whether a PIN is right, and what it held is judged. How many counted by themselves so far. */
    async fine(live: LivePinDoor, device: PinDevice): Promise<{ counted: number }> {
      await pins.endAlike(device.id, now());
      forgetNobodys(device.id);
      const run = settleHeld(device.id, live);
      await atMost(run.done, WAIT_MS);
      return { counted: run.counted };
    },

    /** Closes one noted press. False when somebody looked at it already. */
    async close(one: PinNoted, by: string): Promise<boolean> {
      const closed = await pins.settle(one.id, 'closed', by, now());
      if (closed && one.whoKey === null) forgetNobodys(one.deviceId);
      return closed;
    },

    /**
     * "None of these count": closes what a tablet handed in between two
     * moments. Those that fit what is planned for their person stay, unless
     * it is said that they do not count either.
     */
    async closeBetween(live: LivePinDoor, device: PinDevice, span: { from: number; to: number; fitting: boolean }, by: string): Promise<{ closed: number; left: number }> {
      const out = { closed: 0, left: 0 };
      // Never what arrives after the lead looked.
      const to = Math.min(span.to, now());
      for (let after = ''; ; ) {
        const batch = await pins.openBetween(device.id, span.from, to, after, 500);
        if (batch.length === 0) break;
        after = batch.at(-1)!.id;
        const fits = span.fitting ? null : await fitting(live, batch);
        const going = batch.filter((one) => fits?.get(one.id) !== true).map((one) => one.id);
        out.closed += await pins.closeAll(going, by, now());
        out.left += batch.length - going.length;
      }
      forgetNobodys(device.id);
      return out;
    },

    fitting,

    /** Ends a tablet: first it opens nothing any more. What it held is the lead's to look at, unjudged, so nothing of it is waited for. */
    async end(live: LivePinDoor, device: PinDevice): Promise<boolean> {
      const ended = await pins.endDevice(device.id, now());
      await pins.leaveHeld({ ...live.key, deviceIds: [device.id] });
      return ended;
    },

    /** Before a lead reads what is noted: what these tablets handed in is judged, as far as it can be now. */
    async settled(live: LivePinDoor, devices: readonly PinDevice[]): Promise<void> {
      // One handed in while its tablet was being ended.
      await pins.leaveHeld({ ...live.key, deviceIds: devices.filter((device) => device.endedAt !== null).map((device) => device.id) });
      const speaking = new Set(devices.filter((device) => device.endedAt === null && device.alikeAt === null).map((device) => device.id));
      const waiting = new Set((await pins.waiting({ ...live.key, deviceIds: [...speaking] })).map((one) => one.deviceId));
      await atMost(Promise.all([...waiting].map((id) => settleHeld(id, live).done)), WAIT_MS);
    },

    /** Once everything that goes on after an answer is over. */
    async idle(): Promise<void> {
      while (behind.size > 0) await Promise.all(behind);
    },

    /** A new start code for a person: the old PIN is dead from now on. */
    async reset(live: LivePinDoor, person: PinPerson, by: { id: string; name: string }): Promise<{ code: string; until: number; told: boolean }> {
      const who = whoOf(live, person);
      // What was typed with the old PIN is judged while it is known.
      await judgeOld(live, person.whoKey);
      const { code, hash } = keys.newCode(codeAbout(who));
      const at = now();
      await pins.reset(who, { hash, until: at + PIN_CODE_MS, by: by.id }, at);
      const round = (await pins.code(who))?.round ?? 1;
      const told = await tells.newCode(live, person, by.name, at);
      if (told) await pins.told(who, round, at);
      return { code, until: at + PIN_CODE_MS, told };
    },

    /** A PIN somebody signed in sets themselves. Null, or why it is refused. */
    async setMine(live: LivePinDoor, person: PinPerson, pin: string, zone: string): Promise<'same' | 'run' | 'year' | 'digits' | null> {
      const at = now();
      const easy = why(live, pin, at, zone);
      if (easy !== null) return easy;
      await judgeOld(live, person.whoKey);
      await pins.setOwn(whoOf(live, person), { hash: await keys.hashPin(whoOf(live, person), pin), digits: pin.length }, at);
      return null;
    },

    count,
    now,
  };

  /** Which noted presses fit what is planned for their person: true or false, null where nothing can be said. By the press's id. */
  async function fitting(live: LivePinDoor, noted: readonly PinNoted[]): Promise<Map<string, boolean | null>> {
    const out = new Map<string, boolean | null>(noted.map((one) => [one.id, null]));
    // A time nobody pressed at fits nothing, and is no time to ask a database about.
    const known = noted.filter((one) => one.rowKey !== null && one.saidAt >= one.receivedAt - PIN_OLDEST_MS && one.saidAt <= one.receivedAt + PIN_AHEAD_MS);
    if (live.door.next === undefined || known.length === 0) return out;
    const times = known.map((one) => one.saidAt);
    const planned = await reads.planned(live, [...new Set(known.map((one) => one.rowKey!))], times.reduce((a, b) => Math.min(a, b)) - HOUR, times.reduce((a, b) => Math.max(a, b)) + HOUR);
    for (const one of known) {
      const icon = actOf(live.door, one.act)?.icon;
      const near = (at: number): boolean => Math.abs(one.saidAt - at) <= HOUR;
      // Coming fits a beginning, going an end, anything else the time between.
      out.set(one.id, (planned.get(one.rowKey!) ?? []).some(({ starts, ends }) => (icon === 'in' ? near(starts) : icon === 'out' ? near(ends) : one.saidAt >= starts - HOUR && one.saidAt <= ends + HOUR)));
    }
    return out;
  }

  /** Why a PIN is not taken. */
  function why(live: LivePinDoor, pin: string, at: number, zone: string): 'same' | 'run' | 'year' | 'digits' | null {
    return !PIN_SHAPE.test(pin) || pin.length !== live.settings.digits ? 'digits' : easyPin(pin, Number(dayAt(at, zone).slice(0, 4)));
  }

  /** Uses a ticket: once, and in its time. What fails on the way gives it back, for the same press sent again. */
  async function once(ticket: PinTicket, at: number, used: PinActed, run: () => Promise<PinActed>): Promise<PinActed> {
    const subject = `pin-ticket:${ticket.nonce}`;
    const id = await marks.mark({ subject, purpose: 'pin-ticket' }, at);
    if ((await marks.sentSince(subject, at - HOUR, 'pin-ticket')) > 1) {
      await marks.unmark([id]);
      return used;
    }
    try {
      return await run();
    } catch (error) {
      await marks.unmark([id]);
      throw error;
    }
  }
}
export type PinDoorService = ReturnType<typeof createPinDoor>;
