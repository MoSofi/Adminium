// SPDX-License-Identifier: MIT
/**
 * THE PIN DOOR: a shared tablet people use with a few digits, signed in to
 * nothing (`pin/`).
 *
 *   GET  /x/pin             the page, the same for everybody
 *   GET  /x/pin/sw.js       its worker: the page opens again without a signal (`pin/worker.ts`)
 *   POST /x/pin/api/pair    a pairing code for the tablet's own token, once
 *   POST /x/pin/api/names   the short names of the tablet's place
 *   POST /x/pin/api/open    who, and a PIN: what fits now, and a ticket for one act
 *   POST /x/pin/api/act     one act
 *   POST /x/pin/api/setup   a start code, and the PIN somebody chooses
 *   POST /x/pin/api/queue   what was pressed while there was no signal
 *
 * The tablet's token is the only gate, and it opens this door alone:
 *
 * - Whatever is wrong with a tablet has one answer: never connected, ended,
 *   its door or its add-on switched off, its place gone.
 * - Whoever is signed in on the same browser is nobody here, so a tablet
 *   somebody set up while signed in holds no more than any other.
 * - The token travels in the body, never in an address a log keeps.
 * - Pairing is limited by network and for everybody together; everything else
 *   by the tablet. A tablet that is held up keeps the press and sends it later.
 *
 * Tagged `public`: hidden with every other page strangers open.
 */
import type { MetaDb } from '@adminium/meta';
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { auditExempt } from '../../audit/coverage.js';
import { mailDoorReach, type MailDoorReachFacts } from '../../email/door-reach.js';
import { strangerBusiness } from '../../forms/view.js';
import { offeredLanguages, pickOffered, publicI18n } from '../../i18n/public-words.js';
import { offlinePagesOn } from '../../offline/switch.js';
import { PinDoorFull, type PinClosed, type PinDoorService, type PinTablet } from '../../pin/door.js';
import { PIN_WORKER, PIN_WORKER_LEAVING, PIN_WORKER_PATH, PIN_WORKER_POLICY } from '../../pin/worker.js';
import { rateAddress } from '../../public-api/limiter.js';
import { tagRoutes } from '../../security/route-audience.js';
import { framedPageOf, xDoorHeaders } from '../x-door/headers.js';
import { xPages, type XPageWords } from '../x-door/page.js';
import { sameSite } from '../x-door/same-site.js';
import { strangerDoor } from '../x-door/stranger.js';

export const PIN_PATH = '/x/pin';
/** The most presses in one sending. */
export const PIN_QUEUE_MAX = 25;

const PAGE_WORDS: XPageWords = {
  live: { key: 'x:pages.noScript', fallback: 'This page needs JavaScript.' },
  closed: { key: 'x:pages.noScript', fallback: 'This page needs JavaScript.' },
  unavailable: { key: 'x:pages.noScript', fallback: 'This page needs JavaScript.' },
};

const token = z.string().max(64);
const person = z.string().min(1).max(200);
const digits = z.string().regex(/^\d{4,6}$/);
const press = z.string().regex(/^[A-Za-z0-9-]{16,64}$/);
const actId = z.string().max(40);
const moment = z.string().datetime({ offset: false }).max(40);
const language = z.string().max(35).optional();

const pairBody = z.object({ code: z.string().regex(/^\d{6}$/), language }).strict();
const namesBody = z.object({ device: token, language, kept: z.number().int().min(0).max(100_000).default(0) }).strict();
const openBody = z.object({ device: token, person, pin: digits }).strict();
const actBody = z.object({ device: token, ticket: z.string().max(2_000), act: actId, key: press, saidAt: moment }).strict();
const setupBody = z.object({ device: token, person, code: z.string().regex(/^\d{6}$/), pin: digits.optional() }).strict();
const queueBody = z
  .object({
    device: token,
    items: z.array(z.object({ person, by: z.enum(['row', 'number']), act: actId, key: press, saidAt: moment, sealed: z.string().max(400).nullable() }).strict()).max(PIN_QUEUE_MAX),
    more: z.boolean(),
  })
  .strict();

const unconnected = (reply: FastifyReply) => reply.status(404).send({ error: 'unconnected' });
/** A connected tablet that cannot be spoken to now keeps what is pressed: `wait`, in a moment again, also where Adminium or the add-on failed just then; `off`, the owner has it switched off; `full`, enough was kept of whom this press names, so this one stays there and everybody else goes on. */
const closed = (reply: FastifyReply, why: PinClosed | 'full') => reply.status(503).send({ error: why });

export interface PinDoorRouteDeps {
  meta: MetaDb;
  door: PinDoorService;
  /** Whether strangers reach this server, and at which address: the page asks from there. */
  reach: MailDoorReachFacts;
}

export function pinDoorRoutes(deps: PinDoorRouteDeps): FastifyPluginAsync {
  const { meta, door } = deps;
  /** Whether the door's own page asks. A tablet in the house may use this server where nobody outside reaches it. */
  const asked = async (request: FastifyRequest): Promise<boolean> => sameSite(request, (await mailDoorReach(meta, deps.reach)).origin);

  /** A connected tablet is counted by itself, anything else by its network. */
  const subject = async (request: FastifyRequest): Promise<string> => {
    const given = (request.body as { device?: unknown } | null | undefined)?.device;
    const known = typeof given === 'string' && given.length <= 64 ? await door.device(given) : null;
    return known === null ? `net:${rateAddress(request.ip)}` : `tablet:${known}`;
  };

  const routes: FastifyPluginAsyncZod = async (app) => {
    tagRoutes(app, 'public');
    strangerDoor(app);
    xDoorHeaders(app, {
      framed: framedPageOf([]),
      websites: () => Promise.resolve([]),
      previewing: () => false,
      worker: { path: PIN_WORKER_PATH, policy: PIN_WORKER_POLICY },
      ownHeaders: (request) => request.url.split('?', 1)[0] === PIN_WORKER_PATH,
    });
    const { page } = xPages(app, meta, PAGE_WORDS);
    const read = auditExempt('a shared tablet’s read, which changes nothing of the business');
    const pressed = auditExempt('a press on a shared tablet: the row it makes has its own audit entry, and a wrong PIN is a note for the lead');
    const by = (rateLimitBucket: 'pin-read' | 'pin-press' | 'pin-queue', audit: typeof read) => ({ rateLimitBucket, rateLimitSubject: subject, rateLimitHook: 'preHandler' as const, csrf: 'exempt' as const, audit });

    const offered = async (request: FastifyRequest, wish: string | undefined): Promise<string> => pickOffered(await offeredLanguages(meta), [...(wish === undefined ? [] : [wish]), ...(request.headers['accept-language'] ?? '').split(',').map((one) => one.split(';')[0]!.trim()).filter((one) => one !== '')]);
    /** Answers for a connected tablet; anything else is told that it is none, or why not now. */
    const forTablet = async (request: FastifyRequest, reply: FastifyReply, run: (tablet: PinTablet) => Promise<unknown>, wish?: string) => {
      const found = (await asked(request)) ? await door.tablet((request.body as { device: string }).device, await offered(request, wish)) : null;
      if (found === null) return unconnected(reply);
      if (typeof found === 'string') return closed(reply, found);
      try {
        return await run(found);
      } catch (error) {
        if (error instanceof PinDoorFull) return closed(reply, 'full');
        // Whatever failed here, nothing is wrong with what was pressed: the tablet keeps it and sends it again.
        request.log.warn({ err: error }, 'a PIN door could not answer its tablet now');
        return closed(reply, 'wait');
      }
    };

    app.get(PIN_PATH, { config: { rateLimitBucket: 'pin-door', audit: read }, schema: { hide: true } }, async (request, reply) => page(request, reply, 'live'));

    app.get(PIN_WORKER_PATH, { config: { rateLimitBucket: 'pin-door', audit: read }, schema: { hide: true } }, async (_request, reply) =>
      reply
        .header('cache-control', 'no-cache')
        // It lies below the page's own address, and answers for that one address too.
        .header('service-worker-allowed', PIN_PATH)
        .header('content-security-policy', "default-src 'none'; connect-src 'self'")
        .type('text/javascript; charset=utf-8')
        .send((await offlinePagesOn(meta)) ? PIN_WORKER : PIN_WORKER_LEAVING),
    );

    app.post(`${PIN_PATH}/api/pair`, { config: { rateLimitBucket: 'pin-pair', csrf: 'exempt', audit: pressed }, schema: { hide: true, body: pairBody } }, async (request, reply) => {
      if (!(await asked(request))) return unconnected(reply);
      const { code, language: wish } = request.body;
      const out = await door.pair(code, wish === undefined ? undefined : await offered(request, wish));
      if ('token' in out) return out;
      return reply.status(out.state === 'wait' ? 429 : 404).send({ error: out.state });
    });

    app.post(`${PIN_PATH}/api/names`, { config: by('pin-read', read), schema: { hide: true, body: namesBody } }, async (request, reply) =>
      forTablet(
        request,
        reply,
        async (found) => ({ ...(await strangerBusiness(meta)), language: found.language, keeps: await offlinePagesOn(meta), ...(await door.names(found, request.body.kept)), ...(await publicI18n(meta, found.language, ['x', 'xPin'])) }),
        request.body.language,
      ),
    );

    app.post(`${PIN_PATH}/api/open`, { config: by('pin-press', pressed), schema: { hide: true, body: openBody } }, async (request, reply) => forTablet(request, reply, (found) => door.open(found, request.body.person, request.body.pin)));

    app.post(`${PIN_PATH}/api/act`, { config: by('pin-press', pressed), schema: { hide: true, body: actBody } }, async (request, reply) => forTablet(request, reply, (found) => door.act(found, request.body)));

    app.post(`${PIN_PATH}/api/setup`, { config: by('pin-press', pressed), schema: { hide: true, body: setupBody } }, async (request, reply) => forTablet(request, reply, (found) => door.setup(found, request.body.person, request.body.code, request.body.pin ?? null)));

    app.post(`${PIN_PATH}/api/queue`, { config: by('pin-queue', pressed), schema: { hide: true, body: queueBody } }, async (request, reply) => forTablet(request, reply, (found) => door.queue(found, request.body.items, request.body.more)));
  };
  return routes as unknown as FastifyPluginAsync;
}
