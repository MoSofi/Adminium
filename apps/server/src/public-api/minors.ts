// SPDX-License-Identifier: MIT
/**
 * WHETHER A PERSON IS A MINOR NOW, by what their own row says: a yes/no
 * column the app keeps, or a birth date and the age it stops at, read on the
 * business's own calendar at the moment it is asked, so a birthday counts from
 * the morning of the day.
 *
 * Three answers, not two: with a birth date, a person who gave none is neither
 * a minor nor of age. A door that sells refuses both, each by its own reason:
 * a minor needs a guardian, the other only their date of birth.
 */
import type { Row } from '../crud/mask.js';
import { localDate } from '../payments/record.js';

/** A yes/no column, or the birth-date column and the age from which a person decides for themself. */
export type MinorSpec = string | AgedSpec;
export interface AgedSpec {
  born: string;
  age: number;
  /** A setting that says the age instead (`agedBy` reads it). */
  setting?: { table: string; column: string } | undefined;
  /** The person writes their birth date themself, while none is kept. */
  once?: true | undefined;
}

/** The ages a setting may say; any other value is not one, and the manifest's own holds. */
const SETTING_AGES = { least: 13, most: 25 } as const;

/** The spec with the age it is judged by now: the setting's, where it says a whole age, else the manifest's. */
export async function agedBy(spec: MinorSpec, read: (table: string, column: string) => Promise<unknown>): Promise<MinorSpec> {
  if (typeof spec === 'string' || spec.setting === undefined) return spec;
  const value = await read(spec.setting.table, spec.setting.column).catch(() => undefined);
  const age = typeof value === 'string' && /^\d{1,3}$/.test(value.trim()) ? Number(value) : typeof value === 'bigint' ? Number(value) : value;
  return typeof age === 'number' && Number.isInteger(age) && age >= SETTING_AGES.least && age <= SETTING_AGES.most ? { ...spec, age } : spec;
}

/** The oldest anybody is taken to be: a birth date before that is a slip of the keyboard. */
const OLDEST = 120;

/** Whether a day may be somebody's birth date: a real one, not ahead, and not before anybody living. */
export function plausibleBirth(born: string, today: string): boolean {
  const real = /^\d{4}-\d{2}-\d{2}$/.test(born) && !Number.isNaN(Date.parse(`${born}T00:00:00Z`)) && new Date(`${born}T00:00:00Z`).toISOString().slice(0, 10) === born;
  return real && born <= today && ageOn(born, today) <= OLDEST;
}

/** A birth date as `YYYY-MM-DD`: text as it is stored, a driver's Date by its own calendar day. */
export function dayOf(value: unknown): string | null {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    // A driver hands a plain date back at local midnight, or at midnight UTC.
    const pad = (n: number) => String(n).padStart(2, '0');
    if (value.getUTCHours() === 0 && value.getUTCMinutes() === 0) return value.toISOString().slice(0, 10);
    return `${String(value.getFullYear()).padStart(4, '0')}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
  }
  const text = typeof value === 'string' ? /^(\d{4}-\d{2}-\d{2})/.exec(value.trim())?.[1] : undefined;
  return text === undefined || Number.isNaN(Date.parse(`${text}T00:00:00Z`)) ? null : text;
}

/** The whole years between a birth date and a day, both `YYYY-MM-DD`. One born on 29 February has their birthday on 1 March in other years. */
export function ageOn(born: string, day: string): number {
  const years = Number(day.slice(0, 4)) - Number(born.slice(0, 4));
  return day.slice(5) >= born.slice(5) ? years : years - 1;
}

/** `unknown`: nothing kept says how old they are. Never read it as `of-age`. */
export type MinorAnswer = 'minor' | 'of-age' | 'unknown';

/**
 * Whether the person of this row is a minor at `now`. A yes/no column says
 * one or the other, a missing row counting as a minor; a birth date not kept,
 * not readable or still ahead is `unknown`.
 */
export function minorNow(spec: MinorSpec, row: Row | null | undefined, clock: { now: number; timezone: string }): MinorAnswer {
  if (typeof spec === 'string') {
    if (row === null || row === undefined) return 'minor';
    const value = row[spec];
    return value === true || value === 1 || value === 1n || value === '1' || value === 't' || value === 'true' ? 'minor' : 'of-age';
  }
  const born = dayOf(row?.[spec.born]);
  const today = localDate(clock.now, clock.timezone);
  if (born === null || born > today) return 'unknown';
  // An age that is not a number judges nobody of age.
  return ageOn(born, today) >= spec.age ? 'of-age' : 'minor';
}

/** Why somebody may not buy here, as a door's reason. */
export interface BuyerRefusal {
  reason: 'minor' | 'age-unknown';
  message: string;
}

/** A minor never buys; one whose age nobody knows is asked for it first. Null: they may. */
export function buyerRefusal(answer: MinorAnswer): BuyerRefusal | null {
  if (answer === 'of-age') return null;
  return answer === 'minor' ? { reason: 'minor', message: 'A parent or guardian buys this for you.' } : { reason: 'age-unknown', message: 'We need your date of birth first.' };
}
