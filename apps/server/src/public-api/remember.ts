// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "Keep me signed in on this device" (plan 92 LA13, Q20).
 *
 * A person who ticks the box at sign-in gets, beside their session, a DEVICE
 * token. The page keeps it (the public client: `localStorage`); the session
 * itself stays short and in memory. The device token opens nothing by
 * itself: `POST /public/session/renew` takes it and answers a new short
 * session and a NEW device token, and the old one is spent. The old token
 * presented again after a short grace (two tabs renewing at once) is a copy
 * someone else holds: the device ends, and every session it minted.
 *
 * A device lasts `idleDays` from its last use, never past `days` from the
 * sign-in. The app's manifest says both (at most the engine's own account
 * limits, 60 and 14); a school lowers them in its settings row, read at every
 * use, so a lower limit holds from the next one. A session a device minted is
 * never "a code typed moments ago": erase and money actions ask a new code.
 *
 * Never on a screen anyone walks up to: a kiosk's key (staff-bound) or a key
 * whose identity is a row's link refuses the box.
 */
import { z } from 'zod';

import { REMEMBER_DAYS_MAX, REMEMBER_IDLE_DAYS_MAX } from '@adminium/manifest';

const DAY_MS = 24 * 60 * 60_000;

/** A presented token that was replaced less than this long ago: another tab renewed first, not a copy. */
export const DEVICE_ROTATION_GRACE_MS = 20_000;

const settingSchema = z.object({ table: z.string().min(1).max(256), column: z.string().min(1).max(128) }).strict();

/** "Keep me signed in" as an endpoint and a scope keep it: the settings by their real tables. */
export const rememberDefinitionSchema = z
  .object({
    days: z.number().int().min(1).max(REMEMBER_DAYS_MAX),
    idleDays: z.number().int().min(1).max(REMEMBER_IDLE_DAYS_MAX),
    setting: z.object({ days: settingSchema.optional(), idleDays: settingSchema.optional() }).strict().optional(),
  })
  .strict()
  .refine((r) => r.idleDays <= r.days, { message: 'a device signed out after idle days cannot outlast its days', path: ['idleDays'] });
export type RememberDefinition = z.infer<typeof rememberDefinitionSchema>;

/** The limits a device is held to now. */
export interface RememberLimits {
  /** From the sign-in, the most a device lasts. */
  maxMs: number;
  /** From its last use. */
  idleMs: number;
}

/**
 * The limits now: the manifest's, lowered by the school's settings where it
 * says a whole number of days from 1 up to the manifest's. A value above it,
 * below one, not whole, missing or unreadable reads as the manifest's own:
 * the setting can only shorten.
 */
export async function rememberLimits(remember: RememberDefinition, read: (table: string, column: string) => Promise<unknown>): Promise<RememberLimits> {
  const lowered = async (ref: { table: string; column: string } | undefined, most: number): Promise<number> => {
    if (ref === undefined) return most;
    let value: unknown;
    try {
      value = await read(ref.table, ref.column);
    } catch {
      return most;
    }
    const n = typeof value === 'string' && /^\d+$/.test(value.trim()) ? Number(value) : value;
    return typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= most ? n : most;
  };
  const days = await lowered(remember.setting?.days, remember.days);
  const idleDays = Math.min(await lowered(remember.setting?.idleDays, remember.idleDays), days);
  return { maxMs: days * DAY_MS, idleMs: idleDays * DAY_MS };
}

/**
 * A rough name for a device, from its browser's own words: "Firefox on
 * Windows". Only so its person can tell their devices apart: never a version,
 * never anything that tells one person's browser from another's.
 */
export function deviceLabel(userAgent: string | undefined): string | null {
  if (typeof userAgent !== 'string' || userAgent === '') return null;
  const ua = userAgent.slice(0, 512);
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\/|Opera/.test(ua)
      ? 'Opera'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /SamsungBrowser\//.test(ua)
          ? 'Samsung Internet'
          : /Chrome\/|CriOS\//.test(ua)
            ? 'Chrome'
            : /Safari\//.test(ua)
              ? 'Safari'
              : null;
  const system = /iPhone/.test(ua)
    ? 'iPhone'
    : /iPad/.test(ua)
      ? 'iPad'
      : /Android/.test(ua)
        ? 'Android'
        : /Windows/.test(ua)
          ? 'Windows'
          : /Mac OS X|Macintosh/.test(ua)
            ? 'Mac'
            : /CrOS/.test(ua)
              ? 'ChromeOS'
              : /Linux/.test(ua)
                ? 'Linux'
                : null;
  if (browser === null && system === null) return null;
  if (browser === null) return system;
  return system === null ? browser : `${browser} on ${system}`;
}
