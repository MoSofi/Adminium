// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The privacy-notice paragraph for counting visits (plan 89 C4, PL-8):
 *
 *   GET  /api/v1/analytics/notice?locale=   the paragraph built from the switches now, in a language; its version;
 *                                           the copy last recorded and whether it is out of date; the banner's
 *                                           words and each group's wording version
 *   POST /api/v1/analytics/notice/copied    { version }: the admin copied that paragraph (refused once it changed)
 *
 * AWAITING THE OWNER'S LEGAL READ: every reply says `awaitingLegalRead: true`, and nothing shows these words to an
 * admin or a visitor before that read (the screen that shows them, "Your notice paragraph is out of date" + Copy, is
 * comped and waits too).
 *
 * Read by whoever may see what is counted (the Tracking screen's own rule); a copy is recorded by whoever may change
 * it (`system:privacy:manage`), one audit row each.
 */
import { localeOf, LOCALES, VISIT_WORDING_AWAITS_LEGAL_READ, visitBannerWords, visitNotice, visitNoticeVersion, type Locale } from '@adminium/legal-kit';
import { CHOICE_GROUPS, settingsRepo, usersRepo, type MetaDb } from '@adminium/meta';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { audited } from '../../audit/coverage.js';
import { AppError, ForbiddenError } from '../../errors.js';
import { PERMISSIONS } from '../../rbac/permissions.js';
import { tagRoutes } from '../../security/route-audience.js';
import { noticeFactsOf } from '../../views/notice.js';
import { groupVersions } from '../../views/choice.js';
import { ANALYTICS_VIEW_PERMISSION } from './visitors.js';

export interface AnalyticsNoticeDeps {
  meta: MetaDb;
  now?: () => number;
}

const groupWords = z.object({ name: z.string(), text: z.string() });

const noticeReply = z.object({
  data: z.object({
    /** The words are a draft until the owner's legal read: nothing shows them while this is true. */
    awaitingLegalRead: z.boolean(),
    locale: z.enum(LOCALES),
    /** False while the privacy notice names no business: there is no paragraph. */
    ready: z.boolean(),
    /** The paragraph, in the legal texts' small Markdown; null while not ready. */
    paragraph: z.string().nullable(),
    version: z.string().nullable(),
    /** The copy last recorded: its version, when, by whom (their id, and their name while their account exists). */
    copied: z.object({ version: z.string(), at: z.number(), by: z.string().nullable(), byName: z.string().nullable() }).nullable(),
    /** A paragraph exists and the copy last recorded is not of it (or none was). */
    outOfDate: z.boolean(),
    banner: z.object({
      title: z.string(),
      text: z.string(),
      acceptAll: z.string(),
      rejectAll: z.string(),
      choose: z.string(),
      save: z.string(),
      groups: z.object({ measure: groupWords, remember: groupWords, link: groupWords }),
      footerLink: z.string(),
      optOut: z.string(),
      deleteHistory: z.string(),
    }),
    /** Each group's wording version: what a visitor's answer is kept with, in the ledger. */
    wordingVersions: z.object({ measure: z.string(), remember: z.string(), link: z.string() }),
  }),
});

const noticeQuery = z.object({ locale: z.string().max(20).optional() }).strict();
const copiedBody = z.object({ version: z.string().regex(/^n-[0-9a-f]{16}$/), locale: z.string().max(20).optional() }).strict();

/** The signed-in person; null for a key. */
const actingUserId = (request: { apiKeyPrincipal?: unknown; user?: unknown }): string | null =>
  request.apiKeyPrincipal == null ? ((request as unknown as { user?: { id?: string } }).user?.id ?? null) : null;

export function analyticsNoticeRoutes(deps: AnalyticsNoticeDeps): FastifyPluginAsyncZod {
  const { meta } = deps;
  const now = deps.now ?? Date.now;
  const settings = settingsRepo(meta);

  const state = async (locale: Locale): Promise<z.infer<typeof noticeReply>> => {
    const tracking = await settings.get('analytics.tracking');
    const facts = await noticeFactsOf(meta, tracking);
    const version = facts === null ? null : visitNoticeVersion(facts);
    const held = await settings.get('analytics.noticeCopied');
    const byName = held?.by == null ? null : ((await usersRepo(meta).findById(held.by))?.name ?? null);
    const copied = held === null ? null : { version: held.version, at: held.at, by: held.by ?? null, byName };
    const versions = groupVersions(tracking);
    return {
      data: {
        awaitingLegalRead: VISIT_WORDING_AWAITS_LEGAL_READ,
        locale,
        ready: facts !== null,
        paragraph: facts === null ? null : visitNotice(facts, locale),
        version,
        copied,
        outOfDate: version !== null && copied?.version !== version,
        banner: visitBannerWords(locale),
        wordingVersions: Object.fromEntries(CHOICE_GROUPS.map((group) => [group, versions[group]])) as Record<(typeof CHOICE_GROUPS)[number], string>,
      },
    };
  };

  return async (app) => {
    tagRoutes(app, 'staff');
    const manage = app.rbac.require(PERMISSIONS.privacyManage);

    app.get('/analytics/notice', { preHandler: [app.requireAuth], schema: { querystring: noticeQuery, response: { 200: noticeReply } } }, async (request) => {
      if (!(await request.can(PERMISSIONS.privacyManage)) && !(await request.can(ANALYTICS_VIEW_PERMISSION))) {
        throw new ForbiddenError('You may not see what is counted.', 'FORBIDDEN', { permission: ANALYTICS_VIEW_PERMISSION });
      }
      return state(localeOf(request.query.locale));
    });

    app.post(
      '/analytics/notice/copied',
      { preHandler: manage, config: { audit: audited('rbac') }, schema: { body: copiedBody, response: { 200: noticeReply } } },
      async (request) => {
        const locale = localeOf(request.body.locale);
        const current = await state(locale);
        // Only the paragraph built now is recorded: one copied before a switch changed is already out of date.
        if (current.data.version === null || current.data.version !== request.body.version) {
          throw new AppError(409, 'ANALYTICS_NOTICE_CHANGED', 'The paragraph changed since it was shown: copy it again.', { version: current.data.version });
        }
        const before = current.data.copied === null ? null : { version: current.data.copied.version, at: current.data.copied.at, by: current.data.copied.by };
        const after = { version: current.data.version, at: now(), by: actingUserId(request) };
        await settings.set('analytics.noticeCopied', after);
        await app.rbac.audit(request, { category: 'settings', action: 'analytics.notice.copied', changes: { before: { copied: before }, after: { copied: after } } });
        return state(locale);
      },
    );
  };
}
