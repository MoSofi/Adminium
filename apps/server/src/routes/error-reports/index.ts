// SPDX-License-Identifier: MIT
/**
 * Error reports, from this server's own browsers and to its own admins.
 *
 *   POST /api/v1/error-reports/browser   the dashboard had an error in somebody's browser (signed in)
 *   GET  /api/v1/settings/error-reports  what was sent to the operator, word for word, and whether it is on
 *   GET  /x/assets/errors.js             the script of a customer page that gives its errors
 *   POST /x/errors                       what it gives (the page's own origin only)
 *
 * On a server nobody operates all four answer 404 (`error-reports/reports.ts`).
 *
 * A browser's error is written to this server's own log, which the operator
 * shows its customer as their Logs page: the dashboard's always, a customer
 * page's while its script is served at all. From there on only
 * {@link ErrorReports.browserFailed} sees it, which keeps none of its words.
 * An error that names no file of a build of ours (a browser extension's, a
 * made-up one) is let go.
 *
 * There is no switch here: whether reports are sent is said on the operator's
 * account page, by whoever holds the account, and this page says so.
 */
import { join } from 'node:path';

import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { auditExempt } from '../../audit/coverage.js';
import { BROWSER_BODY_MAX, browserErrorBody, browserPlaces, isWorthTelling, pageErrorBody, type BrowserError } from '../../error-reports/browser.js';
import { errorBatchSchema } from '../../error-reports/format.js';
import { PAGE_ERRORS_DOOR, PAGE_ERRORS_SCRIPT, PAGE_ERRORS_SOURCE, isDrawnPage } from '../../error-reports/page-script.js';
import type { ErrorReports } from '../../error-reports/reports.js';
import { NotFoundError } from '../../errors.js';
import { rateAddress } from '../../public-api/limiter.js';
import { PERMISSIONS } from '../../rbac/permissions.js';
import { tagRoutes } from '../../security/route-audience.js';
import { sameOriginOf } from '../x-consent/index.js';
import { xDoorHeaders } from '../x-door/headers.js';
import { strangerDoor } from '../x-door/stranger.js';

/** How many batches the settings page is given at a time: a day and a half of them, one every ten minutes. */
const LISTED = 200;

export const settingsErrorReportsReply = z.object({
  data: z.object({
    on: z.boolean(),
    visitors: z.boolean(),
    changedAt: z.number().nullable(),
    /** Where the account's owner changes it; null where the operator gave no address. */
    accountUrl: z.string().nullable(),
    /** Every batch kept (90 days of them), and one part of them as they were sent, newest first. */
    total: z.number().int(),
    sent: z.array(z.object({ at: z.number(), batch: errorBatchSchema })),
    /** `before` of the part that follows; null after the last one. */
    next: z.number().nullable(),
  }),
});

function reportsOf(app: FastifyInstance): ErrorReports {
  const reports = app.errorReports;
  if (reports == null) throw new NotFoundError('This server sends no error reports: nobody operates it.');
  return reports;
}

/** The folder the dashboard is served from, or null where this server serves none. */
const spaRootOf = (app: FastifyInstance): string | null => (app as unknown as { spaRoot?: string | null }).spaRoot ?? null;

/** One line in this server's own log, with the words the browser gave cut short; no address and no person. */
function logged(request: FastifyRequest, where: 'dashboard' | 'customer page', error: BrowserError, places: string[], page: string | null): void {
  // With no class of its own, or the log would call it `Object` and not what the browser did.
  const err = Object.assign(Object.create(null) as object, { name: (error.name ?? 'Error').slice(0, 100), message: (error.message ?? '').slice(0, 500), stack: places.map((place) => `at ${place}`).join('\n') });
  request.log.error(
    { err, page },
    where === 'dashboard' ? 'an error in the dashboard, in a browser' : 'an error in a customer page, in a browser',
  );
}

export function errorReportRoutes(opts: { accountUrl: string | null }): FastifyPluginAsyncZod {
  return async (app) => {
    app.post(
      '/error-reports/browser',
      {
        preHandler: app.requireAuth,
        config: { rateLimitBucket: 'browser-errors', audit: auditExempt('an error the caller’s own browser had: a line in the server log, and no change to anything') },
        bodyLimit: BROWSER_BODY_MAX,
        schema: { body: browserErrorBody, response: { 204: z.null() } },
      },
      async (request, reply) => {
        const reports = reportsOf(app);
        const root = spaRootOf(app);
        const places = browserPlaces(request.body, root);
        if (places.length > 0 && isWorthTelling(request.body)) {
          logged(request, 'dashboard', request.body, places, request.body.screen ?? null);
          reports.browserFailed({ where: 'dashboard', error: request.body, userAgent: request.headers['user-agent'], root });
        }
        return reply.status(204).send(null);
      },
    );

    app.get(
      '/settings/error-reports',
      { preHandler: app.rbac.require(PERMISSIONS.settingsManage), schema: { querystring: z.object({ before: z.coerce.number().int().positive().optional() }), response: { 200: settingsErrorReportsReply } } },
      async (request) => {
        const reports = reportsOf(app);
        const { total, rows, next } = await reports.sent(LISTED, request.query.before ?? null);
        return { data: { ...reports.state(), accountUrl: opts.accountUrl, total, sent: rows, next } };
      },
    );
  };
}

/** The customer pages' half, on the public side of the server. */
export function pageErrorRoutes(): FastifyPluginAsyncZod {
  return async (app) => {
    tagRoutes(app, 'public');
    strangerDoor(app);
    xDoorHeaders(app, { framed: () => false, websites: async () => [], previewing: () => false });
    const config = {
      rateLimitBucket: 'page-errors' as const,
      rateLimitSubject: async (request: FastifyRequest) => `net:${rateAddress(request.ip)}`,
      // The origin check is this route's own; no session is read here.
      csrf: 'origin' as const,
      audit: auditExempt('an error a stranger’s page had: a line in the server log, and no change to anything'),
    };
    const visitorsAsked = (): ErrorReports | null => (app.errorReports?.state().visitors === true ? app.errorReports : null);

    app.get(PAGE_ERRORS_SCRIPT, { config: { rateLimitBucket: 'forms-door' }, schema: { hide: true } }, async (_request, reply) => {
      if (visitorsAsked() === null) return reply.status(404).send();
      return reply.type('text/javascript; charset=utf-8').header('cache-control', 'public, max-age=300').send(PAGE_ERRORS_SOURCE);
    });

    app.post(PAGE_ERRORS_DOOR, { config, bodyLimit: BROWSER_BODY_MAX, schema: { hide: true, body: pageErrorBody } }, async (request, reply) => {
      const reports = visitorsAsked();
      if (reports === null) return reply.status(404).send({ state: 'not-asked' });
      if (!sameOriginOf(request)) return reply.status(403).send({ state: 'refused' });
      const { app: key, ...error } = request.body;
      const surface = key === undefined ? undefined : app.surfaces.find((one) => one.appKey === key && one.side === 'customer');
      const spa = spaRootOf(app);
      // An app's page is drawn from its own files; a site's, and this server's own pages, from the `x` bundle.
      const site = surface?.site === true;
      const root = surface !== undefined && !site ? surface.root : spa === null ? null : join(spa, 'x');
      const places = browserPlaces(error, root);
      const route = surface !== undefined ? '/apps/:app/customer/*' : error.screen !== undefined && isDrawnPage(error.screen) ? error.screen : null;
      if (places.length > 0 && isWorthTelling(error)) {
        logged(request, 'customer page', error, places, route);
        reports.browserFailed({ where: 'customer page', error, userAgent: request.headers['user-agent'], root, appKey: surface?.appKey ?? null, site, route });
      }
      return reply.status(204).send();
    });
  };
}
