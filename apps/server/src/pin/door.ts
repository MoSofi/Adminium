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
 *   Then the presses are judged in the order they were made, under the same
 *   limits, and the right ones count with their own time.
 * - What a tablet kept while it had no signal comes locked with this
 *   server's key. It is judged in the order of its times, at most five wrong
 *   for each person and sending; the answer says only that it arrived.
 */
import type { PinDoubt } from '@adminium/manifest';
import { formMarksRepo, pinDoorsRepo, usersRepo, type PinCode, type PinDevice, type PinLimits, type PinNoted, type PinWho } from '@adminium/meta';

import { pinDoorFor, type LivePinDoor } from './doors.js';
import { say } from '../status/draw.js';
import { easyPin, PIN_SHAPE, type PinKeys, type PinTicket } from './keys.js';
import { actOf, pinReads, type PinAct, type PinPerson, type PinShown } from './people.js';
import { dayAt, pinPresses, type PinPressDeps } from './press.js';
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
/** Wrong PINs judged for one person in one sending. */
export const PIN_QUEUE_WRONG = 5;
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

export type PinOpened =
  /** Wrong, locked, not on the list, not at work any more: one answer. */
  | { state: 'noted'; at: string }
  /** Listed, and never had a PIN. */
  | { state: 'none' }
  /** The tablet says nothing about PINs now: what do you want to do? */
  | { state: 'alike'; ticket: string; acts: PinAct[] }
  | {
      state: 'open';
      ticket: string;
      name: string;
      acts: PinAct[];
      shows: (PinShown & { more: PinShown[] })[];
      next: { label: string; starts: string | null; ends: string | null; says: string | null } | null;
      /** Somebody made this person a new start code, and no mail told them. */
      newCode: { at: string; by: string | null } | null;
    };
export type PinActed = { state: 'done'; act: string; at: string } | { state: 'noted'; at: string } | { state: 'over' };
export type PinSetUp = { state: 'noted'; at: string } | { state: 'later' } | { state: 'old' } | { state: 'choose' } | { state: 'easy'; why: 'same' | 'run' | 'year' | 'digits' } | { state: 'set'; name: string };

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
  async function countTry(tablet: PinTablet): Promise<{ alike: true } | { alike: false; right: () => Promise<void>; wrong: () => Promise<void> }> {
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
  /** Notes a press, at most so many of a person a day. `keep`: this one is kept over that. */
  async function note(tablet: PinTablet, person: PinPerson | null, input: NoteInput, keep = false): Promise<void> {
    const { device, live } = tablet;
    const at = now();
    if (!keep && (await full(tablet, person, input.why, at))) return;
    await pins.note({
      ...live.key,
      deviceId: device.id,
      whoKey: person?.whoKey ?? null,
      rowKey: person?.rowKey ?? null,
      act: input.act,
      press: input.press,
      saidAt: input.saidAt ?? at,
      receivedAt: at,
      why: input.why,
      sealedPin: input.pin == null || person === null ? null : keys.keepPin(input.pin),
      doubt: input.doubt ?? null,
      late: input.late ?? false,
    });
  }
  const KINDS = { held: ['held'], other: ['wrong', 'locked', 'code', 'unknown', 'inactive', 'unchecked', 'refused'] } as const;
  const full = async (tablet: PinTablet, person: PinPerson | null, why: string, at: number): Promise<boolean> =>
    (await pins.notesSince({ ...tablet.live.key, whoKey: person?.whoKey ?? null, deviceId: tablet.device.id }, why === 'held' ? KINDS.held : KINDS.other, at - DAY)) >= PIN_NOTES_A_DAY;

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
   * done whether the person is known, locked or neither.
   */
  async function judge(live: LivePinDoor, person: PinPerson | null, pin: string, at: number): Promise<'right' | 'wrong' | 'locked'> {
    const who = person === null ? { ...live.key, whoKey: '' } : whoOf(live, person);
    if (person !== null) await pins.begin(who, at);
    const had = person !== null && (await pins.reserve(who, PIN_LIMITS, at));
    const hash = had ? pinOf(live, await pins.code(who)) : null;
    const right = await keys.isPin(who, pin, hash);
    if (!had) return person === null ? 'wrong' : 'locked';
    if (right) await pins.right(who);
    else await pins.wrong(who, PIN_LIMITS, at);
    return right ? 'right' : 'wrong';
  }

  // ─── Held presses ───────────────────────────────────────────────────────

  /**
   * Judges what was held of one person, in the order it was typed and under
   * the limits that would have held then. Says nothing to anybody and writes
   * no row; also run before a PIN is replaced, while the old one is known.
   */
  async function judgeHeld(live: LivePinDoor, whoKey: string): Promise<void> {
    const who = { ...live.key, whoKey };
    const held = await pins.heldOf(who);
    if (!held.some((one) => one.verdict === null && one.sealedPin !== null)) return;
    const hash = pinOf(live, await pins.code(who));
    let row = 0;
    let lockedUntil = 0;
    const wrongs: number[] = [];
    for (const one of held) {
      const at = one.receivedAt;
      const none = at < lockedUntil || wrongs.filter((when) => when > at - PIN_LIMITS.dayMs).length >= PIN_LIMITS.dayMisses;
      let verdict = one.verdict as 'right' | 'wrong' | 'locked' | null;
      if (verdict === null) {
        const pin = one.sealedPin === null ? null : keys.keptPin(one.sealedPin);
        verdict = none ? 'locked' : pin !== null && (await keys.isPin(who, pin, hash)) ? 'right' : 'wrong';
        await pins.judged(one.id, verdict);
      }
      if (verdict === 'right') row = 0;
      if (verdict === 'wrong') {
        wrongs.push(at);
        row += 1;
        if (row >= PIN_LIMITS.misses) {
          row = 0;
          lockedUntil = at + PIN_LIMITS.lockMs;
        }
      }
    }
  }

  /** Writes the row of a noted press, once: whoever settles it first. */
  async function count(live: LivePinDoor, one: PinNoted, act: string, by: { id: string; name: string } | null): Promise<'written' | 'refused' | 'gone'> {
    const row = one.rowKey === null ? null : await reads.rowBy(live, live.door.people.table, one.rowKey);
    const device = await pins.device(one.deviceId);
    if (row === null || device === null || one.whoKey === null) return 'gone';
    const place = await reads.place(live, String(row[live.door.people.place]));
    if (!(await pins.settle(one.id, 'written', by?.id ?? null, now()))) return 'gone';
    const code = await pins.code({ ...live.key, whoKey: one.whoKey });
    try {
      const out = await presses.write(live, { row, act, saidAt: one.saidAt, zone: place?.zone ?? 'UTC', device, round: code?.round ?? 0, doubt: one.doubt as PinDoubt | null, late: one.late, press: one.press, by });
      if (out === 'refused') await pins.unsettle(one.id);
      return out;
    } catch (error) {
      await pins.unsettle(one.id);
      throw error;
    }
  }

  /** Judges and counts everything held on a door's tablets that speak again. How many counted by themselves. */
  async function countHeld(live: LivePinDoor, devices: readonly PinDevice[]): Promise<number> {
    const ids = devices.filter((device) => device.alikeAt === null).map((device) => device.id);
    const held = (await pins.open({ ...live.key, deviceIds: ids })).filter((one) => one.why === 'held' && one.whoKey !== null);
    for (const whoKey of new Set(held.map((one) => one.whoKey!))) await judgeHeld(live, whoKey);
    let counted = 0;
    for (const one of held) {
      const judged = await pins.noteById(one.id);
      // A start code typed meanwhile is a wish for a PIN, no press: nothing to count.
      if (judged === null || judged.verdict !== 'right' || judged.settledAt !== null || judged.act === null) continue;
      if ((await count(live, judged, judged.act, null)) === 'written') counted += 1;
    }
    return counted;
  }

  // ─── What a tablet may ask ──────────────────────────────────────────────

  /** The typed person: a row where names are listed, else a number. */
  const personOf = (tablet: PinTablet, typed: string): Promise<PinPerson | null> => reads.person(tablet.live, tablet.place.key, typed, tablet.live.settings.names ? 'row' : 'number');

  const readTicket = (tablet: PinTablet, sealed: string) => {
    const ticket = keys.readTicket(sealed);
    return ticket === null || ticket.device !== tablet.device.id ? null : ticket;
  };

  return {
    reads,
    pins,

    /** The tablet a token belongs to; null for every other: never paired, ended, its door off or its place gone. */
    async tablet(token: string, language?: string | null): Promise<PinTablet | null> {
      const device = /^[A-Za-z0-9_-]{43}$/.test(token) ? await pins.deviceByToken(keys.tokenHash(token)) : null;
      if (device === null || device.endedAt !== null) return null;
      const drawn = device.language ?? language ?? 'en-US';
      const live = await pinDoorFor(deps, device, drawn);
      const place = live === null ? null : await reads.place(live, device.placeKey);
      return live === null || place === null ? null : { device, live, place: { key: device.placeKey, ...place }, language: drawn };
    },

    /** The id of the tablet a token belongs to, for what is counted by tablet. */
    async device(token: string): Promise<string | null> {
      return /^[A-Za-z0-9_-]{43}$/.test(token) ? ((await pins.deviceByToken(keys.tokenHash(token)))?.id ?? null) : null;
    },

    async pair(code: string, language: string | undefined): Promise<{ token: string } | { state: 'old' | 'wrong' }> {
      const hash = keys.codeHash(pairAbout, code);
      const token = keys.newToken();
      const device = await pins.pair(hash, keys.tokenHash(token), now(), language);
      if (device !== null) return { token };
      return { state: (await pins.pairingRanOut(hash, now())) ? 'old' : 'wrong' };
    },

    /** What the first screen shows. `kept`: how many presses the tablet still holds; while it does, it was not heard from. */
    async names(tablet: PinTablet, kept: number) {
      const { live, place, device, language } = tablet;
      const at = now();
      if (kept === 0) await pins.seen(device.id, at);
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
        const verdict = await judge(live, person, pin, at);
        if (verdict !== 'right' || person === null) {
          const lost = person !== null && verdict === 'locked' && (await full(tablet, person, 'locked', at)) ? await keys.isPin(whoOf(live, person), pin, pinOf(live, await pins.code(whoOf(live, person)))) : false;
          await note(tablet, person, { why: person === null ? 'unknown' : verdict, act: null, press: nonce() }, lost);
          await tried.wrong();
          return { state: 'noted', at: iso(at) };
        }
        await tried.right();
        const who = whoOf(live, person);
        await pins.settleRepeated(who, device.id, at - PIN_AGAIN_MS, at);
        const code = (await pins.code(who))!;
        // The first start code is one they asked for; a later one somebody else may have made.
        const isNew = code.round > 1 && code.resetAt !== null && code.toldAt === null;
        const newCode = isNew && (await pins.told(who, code.round, at)) ? { at: iso(code.resetAt!), by: code.resetBy === null ? null : ((await usersRepo(meta).findById(code.resetBy))?.name ?? null) } : null;
        return {
          state: 'open',
          ticket: keys.ticket({ device: device.id, row: person.rowKey, typed: null, nonce: nonce(), until: at + PIN_TICKET_MS }),
          name: person.name,
          acts: reads.acts(live, person, at, language),
          shows: reads.shows(live, person, language),
          next: await reads.next(live, person, at, language),
          newCode,
        };
      }),

    /** One press with a ticket: one act, once. Sent again with its own key it is the same press. */
    act: (tablet: PinTablet, input: { ticket: string; act: string; key: string; saidAt: string }): Promise<PinActed> =>
      evenly(async () => {
        const { live, device, place, language } = tablet;
        const at = now();
        const ticket = readTicket(tablet, input.ticket);
        if (ticket === null || actOf(live.door, input.act) === null) return { state: 'over' };
        const said = Date.parse(input.saidAt);
        // A tablet's clock that is off is not believed: the time here counts, and the row says so.
        const off = Number.isNaN(said) || Math.abs(said - at) > PIN_CLOCK_MS;
        const saidAt = off ? at : said;
        const doubt: PinDoubt | null = off ? 'clock' : null;

        if (ticket.typed !== null) {
          const { typed } = ticket;
          // A ticket that was used says "noted" whatever became of it: whether a press was kept tells of its PIN.
          return once(ticket, at, { state: 'noted', at: iso(saidAt) }, async () => {
            const person = await personOf(tablet, typed.person);
            // Beside the many a stranger may have typed, one with the right PIN is always kept.
            const right = await keys.isPin(person === null ? { ...live.key, whoKey: '' } : whoOf(live, person), typed.pin, person === null ? null : pinOf(live, await pins.code(whoOf(live, person))));
            await note(tablet, person, { why: person === null ? 'unknown' : 'held', act: input.act, press: input.key, saidAt, pin: typed.pin, doubt }, right);
            return { state: 'noted', at: iso(saidAt) };
          });
        }

        const person = ticket.row === null ? null : await reads.person(live, place.key, ticket.row, 'row');
        if (person === null) return { state: 'over' };
        const done = (when: number): PinActed => ({ state: 'done', act: input.act, at: iso(when) });
        const before = await presses.madeByAny(live, device.id, input.key);
        if (before !== null) return String(before[live.door.writes.row]) === person.rowKey ? done(saidAt) : { state: 'over' };
        if ((await pins.noteByPress(device.id, input.key)) !== null) return { state: 'noted', at: iso(saidAt) };
        if (!reads.acts(live, person, at, language).some((one) => one.id === input.act)) return { state: 'over' };
        return once(ticket, at, { state: 'over' }, async () => {
          const code = await pins.code(whoOf(live, person));
          const out = await presses.write(live, { row: person.row, act: input.act, saidAt, zone: place.zone, device, round: code?.round ?? 0, doubt, late: false, press: input.key, by: null });
          if (out === 'written') return done(saidAt);
          // A rule of the add-on's own did not take it: the lead looks at it.
          await note(tablet, person, { why: 'refused', act: input.act, press: input.key, saidAt, doubt }, true);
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
          await note(tablet, person, { why: person === null ? 'unknown' : 'held', act: null, press: nonce() });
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
        return set ? { state: 'set', name: person.name } : { state: 'old' };
      }),

    /** What a tablet kept while it had no signal. Answers which presses arrived, and nothing of what became of them. */
    async queue(tablet: PinTablet, items: readonly QueuedPress[], more: boolean): Promise<{ taken: string[] }> {
      const { live, device, place } = tablet;
      const at = now();
      const wrongs = new Map<string, number>();
      const taken: string[] = [];
      let silent = device.alikeAt !== null;
      for (const item of [...items].sort((a, b) => Date.parse(a.saidAt) - Date.parse(b.saidAt))) {
        taken.push(item.key);
        if ((await pins.noteByPress(device.id, item.key)) !== null || (await presses.madeByAny(live, device.id, item.key)) !== null) continue;
        const said = Date.parse(item.saidAt);
        const ahead = Number.isNaN(said) || said > at + PIN_CLOCK_MS;
        const doubt: PinDoubt | null = ahead ? 'ahead' : device.lastSeenAt !== null && said < device.lastSeenAt - MINUTE ? 'before-seen' : null;
        const saidAt = Number.isNaN(said) ? at : said;
        const act = actOf(live.door, item.act);
        const person = await reads.person(live, place.key, item.person, item.by);
        const pin = item.sealed === null ? null : keys.unlock(item.sealed, { person: item.person, act: item.act, key: item.key, saidAt: item.saidAt });
        const about = { act: act === null ? null : act.id, press: item.key, saidAt, doubt, late: true };
        if (person === null) {
          await note(tablet, null, { ...about, why: 'unknown' });
          continue;
        }
        const right = async () => keys.isPin(whoOf(live, person), pin ?? '', pin === null ? null : pinOf(live, await pins.code(whoOf(live, person))));
        if (silent) {
          await note(tablet, person, { ...about, why: pin === null ? 'unchecked' : 'held', pin }, await right());
          continue;
        }
        // An act for now only is none a tablet without a signal could offer.
        const wrong = wrongs.get(person.whoKey) ?? 0;
        if (pin === null || !PIN_SHAPE.test(pin) || act === null || act.only !== undefined || wrong >= PIN_QUEUE_WRONG || !(await fewWrong(live, person, at))) {
          // Not said to be right or wrong; but beside the many a stranger may have typed, one with the right PIN is kept.
          await note(tablet, person, { ...about, why: 'unchecked' }, await right());
          continue;
        }
        const tried = await countTry(tablet);
        if (tried.alike) {
          silent = true;
          await note(tablet, person, { ...about, why: 'held', pin }, await right());
          continue;
        }
        if (!(await right())) {
          wrongs.set(person.whoKey, wrong + 1);
          await marks.mark({ subject: queueSubject(live, person), purpose: 'pin-queue' }, at);
          await note(tablet, person, { ...about, why: 'wrong' });
          await tried.wrong();
          continue;
        }
        await tried.right();
        const code = await pins.code(whoOf(live, person));
        const out = await presses.write(live, { row: person.row, act: act.id, saidAt, zone: place.zone, device, round: code?.round ?? 0, doubt, late: true, press: item.key, by: null });
        if (out === 'refused') await note(tablet, person, { ...about, why: 'refused' }, true);
      }
      if (!more) await pins.seen(device.id, at);
      return { taken };
    },

    // ─── For staff ────────────────────────────────────────────────────────

    /** A code a new tablet is connected with. */
    async offer(live: LivePinDoor, input: { label: string; placeKey: string; language: string | null; by: string }): Promise<{ device: PinDevice; code: string }> {
      for (;;) {
        const { code, hash } = keys.newCode(pairAbout);
        const device = await pins.offer({ ...live.key, label: input.label, placeKey: input.placeKey, language: input.language, createdBy: input.by, pairHash: hash, pairUntil: now() + PIN_PAIR_MS }, now());
        if (device !== null) return { device, code };
      }
    },

    /** "It is fine again": the tablet says whether a PIN is right, and what it held is judged. */
    async fine(live: LivePinDoor, device: PinDevice): Promise<{ counted: number }> {
      await pins.endAlike(device.id, now());
      const fresh = await pins.device(device.id);
      return { counted: fresh === null ? 0 : await countHeld(live, [fresh]) };
    },
    countHeld,

    /** A new start code for a person: the old PIN is dead from now on. */
    async reset(live: LivePinDoor, person: PinPerson, by: { id: string; name: string }): Promise<{ code: string; until: number; told: boolean }> {
      const who = whoOf(live, person);
      // What was typed with the old PIN is judged while it is known.
      await judgeHeld(live, person.whoKey);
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
      await judgeHeld(live, person.whoKey);
      await pins.setOwn(whoOf(live, person), { hash: await keys.hashPin(whoOf(live, person), pin), digits: pin.length }, at);
      return null;
    },

    count,
    now,
  };

  /** Why a PIN is not taken. */
  function why(live: LivePinDoor, pin: string, at: number, zone: string): 'same' | 'run' | 'year' | 'digits' | null {
    return !PIN_SHAPE.test(pin) || pin.length !== live.settings.digits ? 'digits' : easyPin(pin, Number(dayAt(at, zone).slice(0, 4)));
  }

  function queueSubject(live: LivePinDoor, person: PinPerson): string {
    return `pin-queue:${keys.tokenHash(JSON.stringify([live.key.installId, live.key.door, person.whoKey]))}`;
  }
  /** Fewer than a day's wrong PINs came for somebody from tablets without a signal. */
  async function fewWrong(live: LivePinDoor, person: PinPerson, at: number): Promise<boolean> {
    return (await marks.sentSince(queueSubject(live, person), at - DAY, 'pin-queue')) < PIN_LIMITS.dayMisses;
  }

  /** Uses a ticket: once, and in its time. What fails on the way gives it back, for the same press sent again. */
  async function once(ticket: PinTicket, at: number, used: PinActed, run: () => Promise<PinActed>): Promise<PinActed> {
    const subject = `pin-ticket:${ticket.nonce}`;
    const id = await marks.mark({ subject, purpose: 'pin-ticket' }, at);
    if ((await marks.sentSince(subject, at - HOUR, 'pin-ticket')) > 1) {
      await marks.unmark([id]);
      return used;
    }
    if (ticket.until <= at) {
      await marks.unmark([id]);
      return { state: 'over' };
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
