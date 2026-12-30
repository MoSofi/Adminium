// SPDX-License-Identifier: MIT
/**
 * WHICH ROUTE, JOB OR SCHEDULE, as a pattern of ours.
 *
 * A route is reported as the pattern it was registered with, which our code
 * wrote (`/api/v1/data/:connection/:table`), never as the address asked for.
 * Two of our patterns are made from an installed app's own key, and a
 * customer's own app may be named after them: the app's part is replaced.
 */
import { reportRoute } from './format.js';

/** `/apps/bookings/staff/*` as `/apps/:app/staff/*`: an app's side is registered under its key. */
const APP_SIDE = /^\/apps\/[^/:*]+(?=\/|$)/;

/** Routes whose time says nothing: they stay open, or serve a file, or are asked by a machine all day. */
const UNTIMED = [/^\/ws$/, /\/events$/, /^\/assets\//, /^\/x\/assets\//, /^\/healthz?(?:\/|$)/, /^\/readyz?$/, /\/download$/, /\/stream$/];

/** The pattern to report for a registered route; null when there is none (nothing matched the address). */
export function routePattern(url: string | undefined): string | null {
  if (url === undefined || url === '') return null;
  const pattern = url.replace(APP_SIDE, '/apps/:app');
  return reportRoute.safeParse(pattern).success ? pattern : null;
}

/** The app whose side a registered route is, by its key; null for any other route. */
export function appOfRoute(url: string | undefined): string | null {
  return /^\/apps\/([a-z0-9][a-z0-9-]*)(?:\/|$)/.exec(url ?? '')?.[1] ?? null;
}

/** Whether a route's time is worth counting. */
export function isTimed(pattern: string): boolean {
  return !UNTIMED.some((one) => one.test(pattern));
}

/** An add-on's own job kinds are `add-on:<key>:<event>`: its key, else null. */
export function addOnOfJob(kind: string): string | null {
  return /^add-on:([a-z0-9][a-z0-9-]*):/.exec(kind)?.[1] ?? null;
}

/** A job by its kind: ours as written, an add-on's as `job:add-on` (its key and its event's name are its own). */
export function jobRoute(kind: string): string | null {
  if (kind.startsWith('add-on:')) return 'job:add-on';
  const route = `job:${kind}`;
  return reportRoute.safeParse(route).success ? route : null;
}

/** A schedule by its name, which our code gave it. */
export function scheduleRoute(name: string): string | null {
  const route = `schedule:${name}`;
  return reportRoute.safeParse(route).success ? route : null;
}
