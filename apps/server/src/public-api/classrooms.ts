// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A browser key's classrooms: the addresses a class sits behind.
 *
 * ── WHY ────────────────────────────────────────────────────────────────────
 * The public limiter counts anonymous traffic by address, and counts every
 * request of an address once more before any key is read (the flood guard,
 * 450 a minute, and the core backstop, 600). A school's class is thirty
 * students on one Wi-Fi: one address to the server. A lesson page polled by
 * each of them every few seconds spends one address's minute in seconds,
 * and the page stops for the whole room.
 *
 * ── WHAT IT DOES ───────────────────────────────────────────────────────────
 * The owner names, on a browser key, an address (IPv4, or an IPv6 /64) and
 * how many seats sit behind it (2–{@link CLASSROOM_SEATS_MAX}). From that
 * address:
 *
 * - before the key is read, the flood guard and the core backstop take the
 *   largest classroom any live key names there, by
 *   {@link CLASSROOM_SEAT_BUDGET} a seat ({@link classroomFloodMax});
 * - after it is read, THAT key's per-address counts (reads, writes, sign-in
 *   links asked for and opened) and its visitor's share of the whole key are
 *   each multiplied by the seats, the share never past the key's whole
 *   budget.
 *
 * What stays one address's: a claim (a guess at a person's details) and a
 * typed code (a guess at a discount or a card), which no number of students
 * makes more legitimate; a signed-in student already counts on their own
 * session. Another key's counts from the same address are untouched, so a
 * classroom on the school's lesson key gives nothing to the same school's
 * shop key.
 *
 * ── WHY ONLY NAMED ADDRESSES ───────────────────────────────────────────────
 * Multiplying a key's per-address counts for every address would let one
 * visitor spend what thirty may, and a key anyone can copy out of a page
 * would be a key one abuser can spend whole. Naming the address keeps the
 * multiplier where the class is: someone has to sit on the school's network.
 */
import { isIP } from 'node:net';

import { z } from 'zod';

import { rateAddress } from './limiter.js';

export { CLASSROOM_SEAT_BUDGET, classroomFloodMax } from './limiter.js';

/** The most seats one classroom counts: a lecture hall. */
export const CLASSROOM_SEATS_MAX = 200;
/** The most classrooms one key names (a school's sites, each with its own line). */
export const CLASSROOMS_PER_KEY = 20;

/** One classroom as the owner writes it. */
export const classroomSchema = z
  .object({
    /** The address the class reaches the server from: IPv4, or IPv6 (counted by its /64). */
    address: z
      .string()
      .trim()
      .min(2)
      .max(64)
      .refine((value) => isIP(value.split('/', 1)[0] as string) !== 0, 'an IPv4 or IPv6 address'),
    seats: z.number().int().min(2).max(CLASSROOM_SEATS_MAX),
    label: z.string().trim().max(80).nullable().optional(),
  })
  .strict();

export const classroomsSchema = z.array(classroomSchema).max(CLASSROOMS_PER_KEY);

export type ClassroomInput = z.infer<typeof classroomSchema>;

/** A classroom as kept: its address as the limiter counts it. */
export interface Classroom {
  address: string;
  seats: number;
  label: string | null;
}

/**
 * The classrooms to keep: each address as the limiter counts it (IPv6 by its
 * /64, an IPv4-mapped one as IPv4), one line per address (the larger seats
 * kept when written twice).
 */
export function normaliseClassrooms(input: readonly ClassroomInput[]): Classroom[] {
  const byAddress = new Map<string, Classroom>();
  for (const one of input) {
    const address = rateAddress(one.address.split('/', 1)[0] as string);
    const seen = byAddress.get(address);
    if (seen !== undefined && seen.seats >= one.seats) continue;
    byAddress.set(address, { address, seats: one.seats, label: one.label === undefined || one.label === null || one.label === '' ? null : one.label });
  }
  return [...byAddress.values()];
}

/** A key's stored classrooms, read leniently: a line that does not read is no classroom. */
export function readClassrooms(stored: string | null | undefined): Classroom[] {
  if (stored === null || stored === undefined) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(stored);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const out: Classroom[] = [];
  for (const line of parsed) {
    const read = classroomSchema.safeParse(line);
    if (read.success) out.push(...normaliseClassrooms([read.data]));
  }
  return out.slice(0, CLASSROOMS_PER_KEY);
}

/** A key's seats by counted address. */
export function seatsByAddress(classrooms: readonly Classroom[]): ReadonlyMap<string, number> {
  return new Map(classrooms.map((one) => [one.address, one.seats]));
}

/** The seats a key gives this caller's address, or null when it names no classroom there. */
export function seatsFor(byAddress: ReadonlyMap<string, number> | null | undefined, ip: string): number | null {
  if (byAddress === null || byAddress === undefined || byAddress.size === 0) return null;
  return byAddress.get(rateAddress(ip)) ?? null;
}


/**
 * The largest classroom any live key names at each address: what the counts
 * before a key is read go by. Loaded at start, again after a key's
 * classrooms change here, and every minute (another instance's change).
 */
export interface ClassroomIndex {
  /** The most seats any live key names at this caller's address, or null. */
  seatsAt: (ip: string) => number | null;
  /** Read every live key's classrooms again. */
  reload: () => Promise<void>;
  /** Stop the minute's reload. */
  close: () => void;
}

export function createClassroomIndex(deps: { list: () => Promise<readonly { classrooms: string | null }[]>; everyMs?: number; onError?: (error: unknown) => void }): ClassroomIndex {
  let byAddress = new Map<string, number>();
  const reload = async (): Promise<void> => {
    const next = new Map<string, number>();
    for (const key of await deps.list()) {
      for (const one of readClassrooms(key.classrooms)) next.set(one.address, Math.max(next.get(one.address) ?? 0, one.seats));
    }
    byAddress = next;
  };
  const timer = setInterval(() => {
    reload().catch((error: unknown) => deps.onError?.(error));
  }, deps.everyMs ?? 60_000);
  timer.unref();
  return {
    seatsAt: (ip) => (byAddress.size === 0 ? null : (byAddress.get(rateAddress(ip)) ?? null)),
    reload,
    close: () => clearInterval(timer),
  };
}
