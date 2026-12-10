// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What is counted: the setting `analytics.tracking`, read and changed.
 *
 *   GET /api/v1/analytics/tracking   the setting, its lowerings with their sentences, whether the notice is set, and
 *                                    whether the business is established where the GDPR follows it (with the
 *                                    warning the screen shows beside every lowering, in `?locale=`)
 *   PUT /api/v1/analytics/tracking   the whole setting, with one typed sentence per new lowering
 *
 * ─── Who may ───────────────────────────────────────────────────────────────
 * Changing it: `system:privacy:manage`. Reading it: that grant, or `system:analytics:view` (the marketer's read-only
 * "What is counted"); the answer says which (`editable`). Staff only.
 *
 * ─── A LOWERING IS CONFIRMED HERE, NOT IN THE BROWSER ──────────────
 * An asking set below where its measure's class starts it (at the server, at a place, or by a region rule), or Global
 * Privacy Control no longer honoured, is a lowering. The server works out the whole set itself, from the setting
 * sent: every lowering the stored setting did not already hold needs its own sentence (`loweringSentence`), typed and
 * sent under the lowering's key; one missing or wrong refuses the whole change (422 `TRACKING_SENTENCE_NEEDED`, with
 * each sentence the change needs). A sentence names a place in plain words, by its app's own name ("your site Marrow
 * Lane"), never by its key. It is written in the admin's language (`locale`, one of the eight; English for any
 * other): the screen reads it in that language, and the sentence typed is checked against the one in the language
 * the change is sent in, which the audit row records with it. A known customer's activity is never lowered (O1 B): refused. The audit row holds the
 * lowerings before and after, every sentence typed, and whether the business is established in the EU, the EEA, the
 * UK or Switzerland (its country, `businessCountry`): there the GDPR applies to its visitors anywhere (Art. 3(1)), so
 * every lowering comes with a warning the server writes and the screen shows. A lowering applies only to visitors known
 * to be outside the EU, the EEA, the UK and Switzerland (`signals.ts`).
 *
 * ─── THE NOTICE ─────────────────────────────────────────────────────
 * A measure other than plain views turned on while the privacy notice is not set is refused (409
 * `TRACKING_NEEDS_NOTICE`); the counter also holds them off while it is not set.
 *
 * The setting is never portable (an import or a template never carries it), so no imported value lowers anything
 * without a sentence typed here.
 */
import { LOCALES, localeOf, visitLoweringWarning, type Locale } from '@adminium/legal-kit';
import {
  DOOR_KEY_RE,
  SIGNAL_IDS,
  STRICT_COUNTRIES,
  analyticsTrackingSchema,
  auditRepo,
  loweringKey,
  loweringSentence,
  loweringsOf,
  manifestsRepo,
  sentenceMatches,
  settingsRepo,
  type AnalyticsTracking,
  type AuditEntry,
  type DoorKey,
  type Lowering,
  type MetaDb,
} from '@adminium/meta';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { audited } from '../../audit/coverage.js';
import { AppError, ForbiddenError, ValidationFailedError } from '../../errors.js';
import { businessCountry, privacyNoticeReady } from '../../privacy/business.js';
import { PERMISSIONS } from '../../rbac/permissions.js';
import { tagRoutes } from '../../security/route-audience.js';
import { countryTable } from '../../views/geo.js';
import { trackingSnapshot } from '../../views/signals.js';
import { deleteDoorHistory } from '../../views/months.js';
import { writeTracking } from '../../views/tracking.js';
import { ANALYTICS_VIEW_PERMISSION } from './visitors.js';

export interface AnalyticsTrackingDeps {
  meta: MetaDb;
  /** The counter's own copy, changed at once after a save (`ViewCounter.setTracking`). */
  counting?: { setTracking(tracking: AnalyticsTracking): void; refresh?: () => Promise<unknown> } | undefined;
}

const loweringView = z.object({ key: z.string(), sentence: z.string(), signal: z.string().nullable(), door: z.string().nullable(), region: z.string().nullable(), to: z.string().nullable() });
/** Who made a change and when, as the audit log has it; null when the log no longer holds it. */
const changeView = z.object({ by: z.string(), at: z.number() }).nullable();
/** A public place visitors arrive at, as Tracking lists it. */
const placeView = z.object({ door: z.string(), kind: z.enum(['pages', 'forms', 'site', 'app']), name: z.string() });

const trackingReply = z.object({
  data: z.object({
    /** The setting as stored (a newer server's value reads as Off). */
    tracking: z.unknown(),
    /** Each lowering the setting holds, with who confirmed it and when. */
    lowerings: z.array(loweringView.extend({ changed: changeView })),
    /** The last change of the setting. */
    changed: changeView,
    /** Landing pages, forms, and each installed app's site and customer side. */
    places: z.array(placeView),
    noticeReady: z.boolean(),
    editable: z.boolean(),
    /** The country table: whether one is read, and the month it was built. */
    countryTable: z.object({ state: z.enum(['ready', 'missing', 'unreadable']), month: z.string().nullable() }),
    /**
     * The business's own country, and whether it is in the EU, the EEA, the UK or Switzerland: then `warning` is what
     * the screen shows beside every lowering and in the sentence dialog, in the language asked; else null.
     */
    business: z.object({ country: z.string().nullable(), inStrictRegion: z.boolean(), warning: z.string().nullable() }),
    /** The language of `business.warning`. */
    locale: z.enum(LOCALES),
  }),
});

const trackingQuery = z.object({ locale: z.string().max(20).optional() }).strict();

const historyDeletedReply = z.object({
  data: z.object({ door: z.string(), deleted: z.object({ months: z.number(), days: z.number(), breakdowns: z.number(), visitors: z.number() }) }),
});

const trackingBody = z
  .object({
    tracking: z.unknown(),
    /** A typed sentence per lowering, by its key. */
    sentences: z.record(z.string().max(200), z.string().max(400)).optional(),
    /** The language the reply's warning is written in. */
    locale: z.string().max(20).optional(),
  })
  .strict();

/** An app's own name by a place's key (`site:<app>`, `app:<app>`); null for any other place, or an app not found. */
type PlaceNames = (door: DoorKey) => string | null;

/** The names of the installed apps, by key: what a sentence names a site's or a customer side's place by. */
export async function placeNamesOf(meta: MetaDb): Promise<PlaceNames> {
  const rows = await meta.db.selectFrom('adminium_manifests').select(['manifestKey', 'manifest']).where('kind', '=', 'app').execute();
  const names = new Map<string, string>();
  for (const row of rows) {
    let manifest: unknown = row.manifest;
    if (typeof manifest === 'string') {
      try {
        manifest = JSON.parse(manifest);
      } catch {
        manifest = null;
      }
    }
    const name = (manifest as { name?: unknown } | null)?.name;
    if (typeof name === 'string' && name.trim() !== '' && !names.has(row.manifestKey)) names.set(row.manifestKey, name.trim());
  }
  return (door) => (door.startsWith('site:') || door.startsWith('app:') ? (names.get(door.slice(door.indexOf(':') + 1)) ?? null) : null);
}

const STRICT: ReadonlySet<string> = new Set(STRICT_COUNTRIES);

/** The business's country and whether the GDPR follows it to visitors anywhere, with the warning in a language. */
async function businessOf(meta: MetaDb, locale: Locale): Promise<{ country: string | null; inStrictRegion: boolean; warning: string | null }> {
  const country = await businessCountry(meta);
  const inStrictRegion = country !== null && STRICT.has(country);
  return { country, inStrictRegion, warning: inStrictRegion ? visitLoweringWarning(locale) : null };
}

function viewOf(lowering: Lowering, nameOf: PlaceNames, locale: Locale): z.infer<typeof loweringView> {
  const base = { key: loweringKey(lowering), sentence: loweringSentence(lowering, nameOf, locale) };
  return lowering.kind === 'gpc' ? { ...base, signal: null, door: null, region: null, to: null } : { ...base, signal: lowering.signal, door: lowering.door, region: lowering.region, to: lowering.to };
}

/** The lowerings of `after` that `before` did not already hold: each needs its own sentence. */
export function newLowerings(before: AnalyticsTracking, after: AnalyticsTracking): Lowering[] {
  const held = new Set(loweringsOf(before).map(loweringKey));
  return loweringsOf(after).filter((one) => !held.has(loweringKey(one)));
}

const NO_SECRETS = {
  encrypt: (): string => {
    throw new Error('listing the public places never stores a credential');
  },
  decrypt: (): string => {
    throw new Error('listing the public places never reads a credential');
  },
};

/** How far back the audit log is read for who lowered what. */
const AUDIT_LOOK_BACK = 200;

/**
 * Who confirmed each lowering and when: the newest change whose "after" holds the lowering and whose "before" did
 * not. The record of a lowering lives in the audit log, not the setting.
 */
export function loweringChanges(entries: readonly AuditEntry[]): { changed: { by: string; at: number } | null; byKey: Map<string, { by: string; at: number }> } {
  const byKey = new Map<string, { by: string; at: number }>();
  const listOf = (side: unknown): string[] => {
    const held = (side as { lowerings?: unknown } | null | undefined)?.lowerings;
    return Array.isArray(held) ? held.filter((one): one is string => typeof one === 'string') : [];
  };
  for (const entry of entries) {
    const before = new Set(listOf(entry.changes?.['before']));
    for (const key of listOf(entry.changes?.['after'])) {
      if (!before.has(key) && !byKey.has(key)) byKey.set(key, { by: entry.actorLabel, at: entry.createdAt });
    }
  }
  const last = entries[0];
  return { changed: last === undefined ? null : { by: last.actorLabel, at: last.createdAt }, byKey };
}

/** The public places of this server: landing pages, forms, each app's site and customer side, and any place the setting names. */
async function placesOf(meta: MetaDb, surfaces: readonly { appKey: string; side: string; site?: true }[], tracking: AnalyticsTracking): Promise<z.infer<typeof placeView>[]> {
  const names = new Map<string, string>();
  for (const one of await manifestsRepo(meta, NO_SECRETS).list('app')) {
    const name = (one.document as { name?: unknown } | null)?.name;
    names.set(one.row.manifestKey, typeof name === 'string' && name.trim() !== '' ? name : one.row.manifestKey);
  }
  const out: z.infer<typeof placeView>[] = [
    { door: 'pages', kind: 'pages', name: '' },
    { door: 'forms', kind: 'forms', name: '' },
  ];
  const seen = new Set(['pages', 'forms']);
  const add = (door: DoorKey): void => {
    if (seen.has(door)) return;
    seen.add(door);
    const [kind, key] = door.split(':') as ['site' | 'app', string];
    out.push({ door, kind, name: names.get(key) ?? key });
  };
  for (const surface of surfaces) if (surface.side === 'customer' && DOOR_KEY_RE.test(`app:${surface.appKey}`)) add(surface.site === true ? `site:${surface.appKey}` : `app:${surface.appKey}`);
  for (const door of [...(Object.keys(tracking.doors) as DoorKey[]), ...tracking.leaveOut.doors]) if (door !== 'pages' && door !== 'forms') add(door);
  return out;
}

/** The signed-in person changing it; null for a key. */
const actingUserId = (request: { apiKeyPrincipal?: unknown; user?: unknown }): string | null =>
  request.apiKeyPrincipal == null ? ((request as unknown as { user?: { id?: string } }).user?.id ?? null) : null;

export function analyticsTrackingRoutes(deps: AnalyticsTrackingDeps): FastifyPluginAsyncZod {
  const { meta } = deps;
  const settings = settingsRepo(meta);
  return async (app) => {
    tagRoutes(app, 'staff');
    const manage = app.rbac.require(PERMISSIONS.privacyManage);

    const now = async (editable: boolean, locale: Locale): Promise<z.infer<typeof trackingReply>> => {
      const tracking = await settings.get('analytics.tracking');
      const table = countryTable();
      const nameOf = await placeNamesOf(meta);
      const log = loweringChanges(await auditRepo(meta).list({ category: 'settings', action: 'analytics.tracking.update', limit: AUDIT_LOOK_BACK }));
      const surfaces = (app as unknown as { surfaces?: readonly { appKey: string; side: string; site?: true }[] }).surfaces ?? [];
      return {
        data: {
          tracking,
          lowerings: loweringsOf(tracking).map((one) => ({ ...viewOf(one, nameOf, locale), changed: log.byKey.get(loweringKey(one)) ?? null })),
          changed: log.changed,
          places: await placesOf(meta, surfaces, tracking),
          noticeReady: await privacyNoticeReady(meta),
          editable,
          countryTable: { state: table.state, month: table.state === 'ready' ? table.table.month : null },
          business: await businessOf(meta, locale),
          locale,
        },
      };
    };

    app.get('/analytics/tracking', { preHandler: [app.requireAuth], schema: { querystring: trackingQuery, response: { 200: trackingReply } } }, async (request) => {
      const editable = await request.can(PERMISSIONS.privacyManage);
      if (!editable && !(await request.can(ANALYTICS_VIEW_PERMISSION))) throw new ForbiddenError('You may not see what is counted.', 'FORBIDDEN', { permission: ANALYTICS_VIEW_PERMISSION });
      return now(editable, localeOf(request.query.locale));
    });

    app.put(
      '/analytics/tracking',
      { preHandler: manage, config: { audit: audited('rbac') }, schema: { body: trackingBody, response: { 200: trackingReply } } },
      async (request) => {
        const raw = request.body.tracking;
        // Only this server's version is taken: a newer one would read as Off.
        if (typeof raw !== 'object' || raw === null || (raw as { v?: unknown }).v !== 1) throw new ValidationFailedError('Send what is counted as version 1.', { field: 'tracking.v' });
        const read = analyticsTrackingSchema.safeParse(raw);
        if (!read.success) throw new ValidationFailedError('That is not a setting of what is counted.', { field: 'tracking', issues: read.error.issues.slice(0, 20).map((issue) => ({ path: issue.path.join('.'), message: issue.message })) });
        const next = read.data;
        const before = await settings.get('analytics.tracking');

        // A known customer's activity never goes below a "yes" (O1 B).
        const all = loweringsOf(next);
        if (all.some((one) => one.kind === 'consent' && one.signal === 'customer')) {
          throw new ValidationFailedError('A signed-in customer\'s activity is always asked first.', { field: 'tracking.signals.customer.consent' });
        }
        // Every new lowering, confirmed by its own sentence, its place named as the screen names it.
        const locale = localeOf(request.body.locale);
        const nameOf = await placeNamesOf(meta);
        const business = await businessOf(meta, locale);
        const needed = newLowerings(before, next);
        const typed = request.body.sentences ?? {};
        // Checked against the sentence in the language the change is sent in: the one the screen showed.
        const missing = needed.filter((one) => !sentenceMatches(typed[loweringKey(one)] ?? '', one, nameOf, locale));
        if (missing.length > 0) {
          throw new AppError(422, 'TRACKING_SENTENCE_NEEDED', 'Type the sentence for each lowered asking.', { needed: missing.map((one) => viewOf(one, nameOf, locale)), warning: business.warning, locale });
        }
        // Anything beyond plain views needs the privacy notice.
        const was = trackingSnapshot(before);
        const will = trackingSnapshot(next);
        const turnedOn = SIGNAL_IDS.filter((id) => id !== 'views' && will.onAnywhere(id) && !was.onAnywhere(id));
        if (turnedOn.length > 0 && !(await privacyNoticeReady(meta))) {
          throw new AppError(409, 'TRACKING_NEEDS_NOTICE', 'Set the privacy notice first: visitors must be able to read what is counted.', { field: 'tracking', measures: turnedOn });
        }

        const at = app.rbac.now();
        const written = await writeTracking(meta, next, { by: actingUserId(request), at });
        deps.counting?.setTracking(written.after);
        // Read again whole (the notice with it), so this process decides on the new setting at once.
        await deps.counting?.refresh?.().catch(() => undefined);
        const on = (tracking: AnalyticsTracking) => SIGNAL_IDS.filter((id) => trackingSnapshot(tracking).onAnywhere(id));
        await app.rbac.audit(request, {
          category: 'settings',
          action: 'analytics.tracking.update',
          changes: {
            before: { preset: written.before.preset, on: on(written.before), lowerings: loweringsOf(written.before).map(loweringKey) },
            after: {
              preset: written.after.preset,
              on: on(written.after),
              lowerings: loweringsOf(written.after).map(loweringKey),
              // Each sentence typed, and the language it was asked and typed in.
              sentences: needed.map((one) => ({ key: loweringKey(one), sentence: typed[loweringKey(one)], locale })),
              // Where the business is, as the lowering was made: the GDPR follows a business established there.
              businessCountry: business.country,
              businessInStrictRegion: business.inStrictRegion,
              ...(written.deleted === null ? {} : { deleted: written.deleted }),
            },
          },
        });
        return now(true, locale);
      },
    );

    // "Delete this door's history": its months kept forever, and its days, breakdowns and visitors.
    app.delete(
      '/analytics/history',
      {
        preHandler: manage,
        config: { audit: audited('rbac') },
        schema: { querystring: z.object({ door: z.string().regex(DOOR_KEY_RE).max(96) }).strict(), response: { 200: historyDeletedReply } },
      },
      async (request) => {
        const { door } = request.query;
        const deleted = await deleteDoorHistory(meta, door);
        await app.rbac.audit(request, { category: 'settings', action: 'analytics.history.delete', changes: { before: { door }, after: { deleted } } });
        return { data: { door, deleted } };
      },
    );
  };
}
