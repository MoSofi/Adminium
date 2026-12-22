// SPDX-License-Identifier: MIT
/**
 * THE STATUS DOOR: how far one row has come, for whoever holds its private
 * link (`status/`).
 *
 *   GET  /x/status            the page. The token stands behind `#`, so this request never carries it
 *   POST /x/status/api/open   what the link shows, with the token in the body
 *
 * The link is the only gate, so:
 *
 * - A link that opens nothing has one answer, whatever the reason: never
 *   made, ended, replaced, run out, the row gone or somebody else's, the page
 *   switched off, this server not reachable by strangers.
 * - Nothing is written, and nothing on the page can be pressed that changes
 *   anything: a mail scanner that opens the link, runs its script even, does
 *   no harm, and a link read twice is read twice.
 * - The page is in no search engine (`noindex`), sends no referrer, is kept
 *   by no cache and stands in no frame.
 * - A genuine link is counted by itself, a made-up one by network: an IPv6
 *   network's addresses count as one. Behind a proxy this server does not
 *   trust every guess comes from the proxy and is counted together; the
 *   links themselves work, also where it passes a host name of its own: the
 *   page asks from the address its links are made with.
 *
 * Tagged `public`: hidden with every other page strangers open.
 */
import type { MetaDb } from '@adminium/meta';
import { statusLinksRepo } from '@adminium/meta';
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { auditExempt } from '../../audit/coverage.js';
import { mailDoorReach, type MailDoorReachFacts } from '../../email/door-reach.js';
import { strangerBusiness } from '../../forms/view.js';
import { offeredLanguages, publicI18n } from '../../i18n/public-words.js';
import { rateAddress } from '../../public-api/limiter.js';
import { tagRoutes } from '../../security/route-audience.js';
import { STATUS_PATH, STATUS_TOKEN, statusTokenHash } from '../../status/links.js';
import { readStatus, type StatusReadDeps } from '../../status/live.js';
import { framedPageOf, xDoorHeaders } from '../x-door/headers.js';
import { xPages, type XPageWords } from '../x-door/page.js';
import { sameSite } from '../x-door/same-site.js';
import { strangerDoor } from '../x-door/stranger.js';

const PAGE_WORDS: XPageWords = {
  live: { key: 'x:pages.noScript', fallback: 'This page needs JavaScript.' },
  closed: { key: 'x:connect.unavailable', fallback: 'This link doesn’t work any more. Ask for a new one.' },
  unavailable: { key: 'x:connect.unavailable', fallback: 'This link doesn’t work any more. Ask for a new one.' },
};

/** The token's shape is judged by the read, not here: a wrong shape gets the answer every other dead link gets. */
const openBody = z.object({ token: z.string().max(128), language: z.string().max(35).optional() }).strict();

const unavailable = (reply: FastifyReply) => reply.status(404).send({ error: 'unavailable' });

export interface StatusDoorDeps extends StatusReadDeps {
  meta: MetaDb;
  /** What says whether strangers reach this server: the same answer whoever gives a link away goes by. */
  reach: MailDoorReachFacts;
}

export function statusDoorRoutes(deps: StatusDoorDeps): FastifyPluginAsync {
  const { meta } = deps;
  const open = async (): Promise<boolean> => (await mailDoorReach(meta, deps.reach)).open;
  /** Whether the page itself asks, at the address its links are made with, and strangers reach it there. */
  const asked = async (request: FastifyRequest): Promise<boolean> => {
    const reached = await mailDoorReach(meta, deps.reach);
    return reached.open && sameSite(request, reached.origin);
  };

  /** A link that was really made is counted by itself, anything else by the network it comes from. */
  const subject = async (request: FastifyRequest): Promise<string> => {
    const network = `net:${rateAddress(request.ip)}`;
    const token = (request.body as { token?: unknown } | null | undefined)?.token;
    if (typeof token !== 'string' || !STATUS_TOKEN.test(token)) return network;
    const hash = statusTokenHash(token);
    return (await statusLinksRepo(meta).byHash(hash)) === null ? network : hash;
  };

  const door: FastifyPluginAsyncZod = async (app) => {
    tagRoutes(app, 'public');
    strangerDoor(app);
    xDoorHeaders(app, { framed: framedPageOf([]), websites: () => Promise.resolve([]), previewing: () => false });
    const { page } = xPages(app, meta, PAGE_WORDS);
    const audit = auditExempt('a stranger\'s page that changes nothing');

    app.get(STATUS_PATH, { config: { rateLimitBucket: 'status-door', audit }, schema: { hide: true } }, async (request, reply) => page(request, reply, (await open()) ? 'live' : 'unavailable'));

    app.post(
      `${STATUS_PATH}/api/open`,
      { config: { rateLimitBucket: 'status-read', rateLimitSubject: subject, rateLimitHook: 'preHandler', csrf: 'exempt', audit }, schema: { hide: true, body: openBody } },
      async (request, reply) => {
        if (!(await asked(request))) return unavailable(reply);
        const { token, language } = request.body;
        const read = await readStatus(deps, token, { language: language ?? null, accepts: request.headers['accept-language'], offered: await offeredLanguages(meta) });
        if (read === null) return unavailable(reply);
        return { ...(await strangerBusiness(meta)), ...read, ...(await publicI18n(meta, read.language, ['x', 'xStatus'])) };
      },
    );
  };
  return door as unknown as FastifyPluginAsync;
}
