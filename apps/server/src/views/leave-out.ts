// SPDX-License-Identifier: AGPL-3.0-only
/**
 * LEAVE OUT (plan 89 C5): views never counted, whatever Tracking says.
 *
 *  - **Address ranges** (`leaveOut.ranges`, at most 50): an IPv4 or IPv6
 *    address or CIDR range. Checked FIRST, before any lookup: a view from one
 *    is never asked its country, noted, hashed or counted, not even as a view.
 *  - **Signed-in staff** (`leaveOut.staff`): a request that arrived with a
 *    live staff session. A stranger's door lets go of the session in its own
 *    `onRequest` hook (`strangerDoor`), so that hook first marks the request
 *    here ({@link markStaff}, FP-12); a door that keeps the session is read
 *    from `request.user` itself.
 *  - **Places** (`leaveOut.doors`): decided by the snapshot (`offered`).
 *  - **Query parameters** (`leaveOut.queryParams`, at most 20): a view whose
 *    address, or whose page's address (the `Referer`, for a door's read from
 *    the page), carries one of them by name (`?preview`, `?internal=1`).
 *
 * {@link leaveOutOf} compiles one setting's rules once; the counter and the
 * arrivals ask it with every view.
 */
import { BlockList, isIP } from 'node:net';

import type { AnalyticsTracking } from '@adminium/meta';

/** A request as leaving out reads it. */
export interface LeaveOutRequest {
  ip: string;
  /** The address asked for, path and query (a Fastify request's `url`). */
  url?: string | undefined;
  headers: Readonly<Record<string, string | readonly string[] | undefined>>;
}

/** One setting's leave-out, compiled. */
export interface LeaveOut {
  /** Whether a view from this request is left out by its address or its query (the staff aside). */
  leaves(request: LeaveOutRequest): boolean;
  /** Whether signed-in staff are left out. */
  readonly staff: boolean;
}

/** An address or CIDR range as typed, or null when it is none. */
export function parseRange(text: string): { address: string; prefix: number; family: 'ipv4' | 'ipv6' } | null {
  const trimmed = text.trim();
  const slash = trimmed.indexOf('/');
  const address = slash === -1 ? trimmed : trimmed.slice(0, slash);
  const version = isIP(address);
  if (version === 0) return null;
  const most = version === 4 ? 32 : 128;
  let prefix = most;
  if (slash !== -1) {
    const raw = trimmed.slice(slash + 1);
    if (!/^\d{1,3}$/.test(raw)) return null;
    prefix = Number(raw);
    if (prefix > most) return null;
  }
  return { address, prefix, family: version === 4 ? 'ipv4' : 'ipv6' };
}

/** A request's address as a range check reads it: an IPv4 address mapped into IPv6 as itself. */
function plainAddress(ip: string): { address: string; family: 'ipv4' | 'ipv6' } | null {
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(ip);
  const address = mapped === null ? ip : mapped[1]!;
  const version = isIP(address);
  return version === 0 ? null : { address, family: version === 4 ? 'ipv4' : 'ipv6' };
}

function queryNames(url: string | undefined): string[] {
  if (url === undefined) return [];
  const at = url.indexOf('?');
  if (at === -1) return [];
  const end = url.indexOf('#', at);
  const query = url.slice(at + 1, end === -1 ? undefined : end);
  const names: string[] = [];
  for (const part of query.split('&')) {
    if (part === '') continue;
    const name = part.split('=')[0]!;
    try {
      names.push(decodeURIComponent(name.replace(/\+/g, ' ')).toLowerCase());
    } catch {
      names.push(name.toLowerCase());
    }
  }
  return names;
}

const NONE: LeaveOut = { leaves: () => false, staff: false };

/** Compiles one setting's leave-out (see the header). */
export function leaveOutOf(tracking: Readonly<AnalyticsTracking>): LeaveOut {
  const { ranges, queryParams, staff } = tracking.leaveOut;
  if (ranges.length === 0 && queryParams.length === 0) return staff ? { ...NONE, staff } : NONE;
  const blocks = new BlockList();
  for (const text of ranges) {
    const range = parseRange(text);
    if (range === null) continue;
    if ((range.family === 'ipv4' && range.prefix === 32) || (range.family === 'ipv6' && range.prefix === 128)) blocks.addAddress(range.address, range.family);
    else blocks.addSubnet(range.address, range.prefix, range.family);
  }
  const params: ReadonlySet<string> = new Set(queryParams.map((name) => name.toLowerCase()));
  return {
    staff,
    leaves(request) {
      if (ranges.length > 0) {
        const plain = plainAddress(request.ip);
        if (plain !== null && blocks.check(plain.address, plain.family)) return true;
      }
      if (params.size > 0) {
        const referer = request.headers['referer'];
        for (const url of [request.url, typeof referer === 'string' ? referer : undefined]) {
          if (queryNames(url).some((name) => params.has(name))) return true;
        }
      }
      return false;
    },
  };
}

/** The requests a stranger's door saw arrive with a live staff session, before it let go of it (FP-12). */
const staffRequests = new WeakSet<object>();

/** Marks a request whose staff session is about to be let go of. */
export function markStaff(request: object): void {
  staffRequests.add(request);
}

/** Whether a request came from signed-in staff: marked by a stranger's door, or still holding its session. */
export function isStaffRequest(request: object): boolean {
  if (staffRequests.has(request)) return true;
  const held = request as { user?: unknown; session?: unknown };
  return held.user != null && held.session != null;
}
