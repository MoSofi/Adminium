// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "Check a visitor": what a visitor from one country would be asked at each place, under a setting that may not be
 * saved yet (Tracking's draft).
 *
 *   POST /api/v1/analytics/tracking/check   { tracking, country, doors } → per place: left out, or the measures asked
 *                                           first, told about (they may say no), and counted without asking
 *   GET  /api/v1/analytics/tracking/you     the reader's own address (as a range of one) and country, read as a
 *                                           visitor's are: "Add my current address", "Your own visit right now"
 *
 * The answer is the counter's own reading (`trackingSnapshot().askingOf`), the floor for the strict countries and an
 * unknown country included, so the screen never keeps a copy of where each measure's asking starts. Nothing is
 * stored.
 *
 * Changing what is counted is `system:privacy:manage`; so is checking it.
 */
import { analyticsTrackingSchema, DOOR_KEY_RE, SIGNAL_IDS, SIGNALS, type DoorKey, type MetaDb, type SignalId } from '@adminium/meta';
import { isIP } from 'node:net';

import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { auditExempt } from '../../audit/coverage.js';
import { ValidationFailedError } from '../../errors.js';
import { privacyNoticeReady } from '../../privacy/business.js';
import { PERMISSIONS } from '../../rbac/permissions.js';
import { tagRoutes } from '../../security/route-audience.js';
import { parseAddress } from '../../views/geo-table.js';
import { countryOf, isPublicAddress } from '../../views/geo.js';
import { trackingSnapshot } from '../../views/signals.js';

export interface TrackingCheckDeps {
  meta: MetaDb;
  /** `ADMINIUM_TRUST_PROXY`: how the caller's own country is read. */
  trustProxy: boolean;
}

const checkBody = z
  .object({
    tracking: z.unknown(),
    /** ISO 3166-1 alpha-2; null for a visitor whose country is not known. */
    country: z
      .string()
      .regex(/^[A-Z]{2}$/)
      .nullable(),
    doors: z.array(z.string().regex(DOOR_KEY_RE).max(96)).min(1).max(200),
  })
  .strict();

const placeCheck = z.object({
  door: z.string(),
  leftOut: z.boolean(),
  /** Asked first: counted only after a yes. */
  asked: z.array(z.string()),
  /** Counted after telling them; they may say no. */
  told: z.array(z.string()),
  /** Counted without asking. */
  counted: z.array(z.string()),
  /** The banner groups a visitor here is asked about. */
  groups: z.array(z.enum(['measure', 'remember', 'link'])),
});

const checkReply = z.object({ data: z.object({ country: z.string().nullable(), places: z.array(placeCheck) }) });

const youReply = z.object({
  data: z.object({
    /** The reader's address as a range of one (`192.0.2.41/32`); null when it is a proxy's, or not a public address. */
    address: z.string().nullable(),
    country: z.string().nullable(),
  }),
});

/** An address as written, without an IPv4-mapped IPv6 prefix (`::ffff:192.0.2.41` is `192.0.2.41`). */
function plainIp(ip: string): string {
  return ip.startsWith('::ffff:') && isIP(ip.slice(7)) === 4 ? ip.slice(7) : ip;
}

export function analyticsTrackingCheckRoutes(deps: TrackingCheckDeps): FastifyPluginAsyncZod {
  const { meta } = deps;
  return async (app) => {
    tagRoutes(app, 'staff');
    const manage = app.rbac.require(PERMISSIONS.privacyManage);

    app.post(
      '/analytics/tracking/check',
      { preHandler: manage, config: { audit: auditExempt('works out what a visitor would be asked under a setting sent with it; stores nothing') }, schema: { body: checkBody, response: { 200: checkReply } } }, async (request) => {
      const raw = request.body.tracking;
      if (typeof raw !== 'object' || raw === null || (raw as { v?: unknown }).v !== 1) throw new ValidationFailedError('Send what is counted as version 1.', { field: 'tracking.v' });
      const read = analyticsTrackingSchema.safeParse(raw);
      if (!read.success) throw new ValidationFailedError('That is not a setting of what is counted.', { field: 'tracking' });
      const snapshot = trackingSnapshot(read.data, { noticeReady: await privacyNoticeReady(meta) });
      const { country } = request.body;
      const leftOut = new Set<string>(read.data.leaveOut.doors);
      const places = request.body.doors.map((raw) => {
        const door = raw as DoorKey;
        const out = { door, leftOut: leftOut.has(door), asked: [] as SignalId[], told: [] as SignalId[], counted: [] as SignalId[], groups: [] as ('measure' | 'remember' | 'link')[] };
        if (out.leftOut) return out;
        for (const signal of SIGNAL_IDS) {
          if (!snapshot.offered(signal, door)) continue;
          const asking = snapshot.askingOf(signal, door, { country });
          if (asking === 'none') out.counted.push(signal);
          else if (asking === 'notice') out.told.push(signal);
          else out.asked.push(signal);
          const group = SIGNALS[signal].group;
          if (asking === 'yes' && group !== null && !out.groups.includes(group)) out.groups.push(group);
        }
        return out;
      });
      return { data: { country, places } };
    });

    app.get('/analytics/tracking/you', { preHandler: manage, schema: { response: { 200: youReply } } }, async (request) => {
      const headers = request.headers as Record<string, string | string[] | undefined>;
      const proxied = !deps.trustProxy && (headers['x-forwarded-for'] !== undefined || headers['forwarded'] !== undefined);
      const parsed = proxied ? null : parseAddress(request.ip);
      const address = parsed === null || !isPublicAddress(parsed) ? null : `${plainIp(request.ip)}/${isIP(plainIp(request.ip)) === 4 ? '32' : '128'}`;
      return { data: { address, country: countryOf({ ip: request.ip, headers }, deps.trustProxy) } };
    });
  };
}
