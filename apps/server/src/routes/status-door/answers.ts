// SPDX-License-Identifier: MIT
/**
 * WHAT THE HOLDER OF A STATUS LINK DOES ON ITS PAGE (`status/answer.ts`).
 *
 *   POST /x/status/api/answer   yes or no to each line of one card
 *   POST /x/status/api/say      asks to be called, or asks a question
 *   POST /x/status/api/file     a picture of a line, by the handle the page was given
 *   POST /x/status/api/pay      the pay page of something due
 *
 * Each carries the link's token in its body, as the read does, and each is
 * judged again from the token: a body names nothing but opaque refs, proofs
 * and handles made for that very link. A dead link has the one answer it has
 * everywhere. An answer refused is told why, with the page as it stands now.
 *
 * `sameSite` and a JSON body keep another website from pressing for a reader
 * whose browser holds nothing to send with it: there is no cookie here.
 */
import { ANSWER_LINES_MAX, ANSWER_QUESTION_MAX } from '@adminium/manifest';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { audited, auditExempt } from '../../audit/coverage.js';
import { DAY_MS } from '../../public-api/claim-code.js';
import type { FormCaps } from '../../forms/caps.js';
import { offeredLanguages } from '../../i18n/public-words.js';
import { sendPictureFile, type PictureServe } from '../../public-api/picture-serve.js';
import { parentByRef, takeAnswer, takeWord, wordHeld, type WordInput, type AnswerDeps, type AnswerInput, type AnswerRefusal } from '../../status/answer.js';
import { STATUS_PATH, statusTokenHash } from '../../status/links.js';
import { cardFacts, linkScope, openStatusLink, pageLanguages, readOwed, type StatusReadDeps } from '../../status/live.js';
import type { LiveStatusPage } from '../../status/pages.js';
import { PICTURE_HANDLE_MAX, pictureOf } from '../../status/pictures.js';
import { createFollowUp } from '../../status/settled.js';

/** Calls and questions one link may leave a day. */
export const WORDS_PER_DAY = 5;

export interface StatusAnswerDoorDeps extends StatusReadDeps {
  /** The key proofs, refs and handles are made with. */
  key: Buffer;
  answers: AnswerDeps;
  caps: Pick<FormCaps, 'once'>;
  /** Has the queue looked at now: a reader waits for what their answer set off. */
  nudge: () => void;
  pictures: PictureServe;
  /** The pay page of a row an app may be paid for; null when it cannot be paid online now. */
  startPay: (live: LiveStatusPage, rowKey: string) => Promise<string | null>;
}

/** What the door's own plugin shares with these routes. */
export interface StatusDoorParts {
  page: (request: FastifyRequest, token: string, language: string | null) => Promise<object | null>;
  subject: (request: FastifyRequest) => Promise<string>;
  /** The requests answered with a picture and its own headers. */
  pictures: WeakSet<FastifyRequest>;
  asked: (request: FastifyRequest) => Promise<boolean>;
  unavailable: (reply: FastifyReply) => FastifyReply;
}

const token = z.string().max(128);
const language = z.string().min(2).max(35);
/** A press's own key, made by the page: the same press sent again is one answer. */
const press = z.string().regex(/^[A-Za-z0-9_-]{16,64}$/);
const answerBody = z.object({ token, language, proof: z.string().min(1).max(200), choices: z.array(z.boolean()).min(1).max(ANSWER_LINES_MAX), gross: z.string().regex(/^-?\d{1,15}(\.\d{1,6})?$/), key: press }).strict();
const sayBody = z
  .object({ token, language, about: z.string().min(1).max(64), kind: z.enum(['call', 'question']), text: z.string().trim().min(1).max(ANSWER_QUESTION_MAX).optional(), key: press })
  .strict()
  .refine((body) => (body.kind === 'question') === (body.text !== undefined), { message: 'a question has words, and a call has none' });
const fileBody = z.object({ token, handle: z.string().min(1).max(PICTURE_HANDLE_MAX) }).strict();
const payBody = z.object({ token, ref: z.string().min(1).max(64) }).strict();

export function statusAnswerRoutes(server: FastifyInstance, deps: StatusAnswerDoorDeps, door: StatusDoorParts): void {
  const app = server.withTypeProvider<ZodTypeProvider>();
  const { unavailable } = door;
  const nowOf = () => (deps.now ?? Date.now)();
  const config = (rateLimitBucket: 'status-answer' | 'status-file' | 'status-pay') => ({ rateLimitBucket, rateLimitSubject: door.subject, rateLimitHook: 'preHandler' as const, csrf: 'exempt' as const });

  const followedUp = createFollowUp({ meta: deps.meta, sources: deps.answers.sources, nudge: deps.nudge });

  /** The link's row, when the request may be heard at all. */
  const opened = async (request: FastifyRequest, given: string) => (!(await door.asked(request)) ? null : openStatusLink(deps, given));

  app.post(`${STATUS_PATH}/api/answer`, { config: { ...config('status-answer'), audit: audited('rbac') }, schema: { hide: true, body: answerBody } }, async (request, reply) => {
    const { body } = request;
    const link = await opened(request, body.token);
    if (link === null || link.live.answers === null) return unavailable(reply);
    // The words on the button are kept with the answer: only a language the page is written in.
    if (!pageLanguages(link.live, await offeredLanguages(deps.meta)).includes(body.language)) return unavailable(reply);
    const { said, facts, zone } = await cardFacts(deps, link.live, link.db, body.language);
    const input: AnswerInput = { live: said, row: link.row, by: { channel: 'link', link: link.link }, scope: linkScope(body.token), key: deps.key, facts, zone, proof: body.proof, choices: body.choices, gross: body.gross, press: body.key, request };
    const outcome = await takeAnswer(deps.answers, input);
    // The page as it stands after the answer, whoever gave it: what the app does next may move the rows on.
    const settled = outcome.ok || outcome.why === 'answered' ? await followedUp(link.live, link.row, link.db, (error) => request.log.warn({ err: error }, 'status page: what an answer set off could not be waited for')) : true;
    const page = await door.page(request, body.token, body.language);
    if (page === null) return unavailable(reply);
    const why: AnswerRefusal | null = outcome.ok ? null : outcome.why;
    return { ok: outcome.ok, why, settled, page };
  });

  app.post(`${STATUS_PATH}/api/say`, { config: { ...config('status-answer'), audit: audited('rbac') }, schema: { hide: true, body: sayBody } }, async (request, reply) => {
    const { body } = request;
    const link = await opened(request, body.token);
    if (link === null || link.live.answers?.word.say?.includes(body.kind) !== true) return unavailable(reply);
    if (!pageLanguages(link.live, await offeredLanguages(deps.meta)).includes(body.language)) return unavailable(reply);
    const reader = { key: deps.key, scope: linkScope(body.token) };
    const parent = await parentByRef(link.db, link.live, link.row, body.about, reader);
    if (parent === null) return unavailable(reply);
    const word: WordInput = { live: link.live, row: link.row, parent, by: { channel: 'link', link: link.link }, scope: reader.scope, kind: body.kind, text: body.text ?? null, language: body.language, press: body.key, request };
    // The same press again is the same word, and none of the day's.
    const held = await wordHeld(deps.answers, word);
    if (held !== null) return held ? { ok: true } : reply.status(409).send({ error: 'not-now' });
    if (!(await deps.caps.once(`status:${statusTokenHash(body.token)}`, 'status-say', WORDS_PER_DAY, DAY_MS, nowOf()))) return reply.status(429).send({ error: 'tries' });
    await takeWord(deps.answers, word);
    return { ok: true };
  });

  app.post(`${STATUS_PATH}/api/file`, { config: { ...config('status-file'), audit: auditExempt('a stranger\'s read of a picture, which changes nothing') }, schema: { hide: true, body: fileBody } }, async (request, reply) => {
    const link = await opened(request, request.body.token);
    if (link === null) return unavailable(reply);
    const found = await pictureOf({ meta: deps.meta, db: link.db, key: deps.key, now: nowOf() }, link.live, link.row, linkScope(request.body.token), request.body.handle);
    if (found === null) return unavailable(reply);
    door.pictures.add(request);
    const plain = () => void door.pictures.delete(request);
    return sendPictureFile(request, reply, found.file, found.column, deps.pictures, {
      none: () => (plain(), unavailable(reply)),
      busy: () => (plain(), reply.status(503).header('retry-after', '1').send({ error: 'busy' })),
    });
  });

  app.post(`${STATUS_PATH}/api/pay`, { config: { ...config('status-pay'), audit: auditExempt('makes the pay page of a row, which the payments log keeps') }, schema: { hide: true, body: payBody } }, async (request, reply) => {
    const link = await opened(request, request.body.token);
    if (link === null) return unavailable(reply);
    const owed = (await readOwed(deps, link.db, link.live, link.row, { key: deps.key, scope: linkScope(request.body.token) })).find((one) => one.ref === request.body.ref && one.online);
    const url = owed === undefined ? null : await deps.startPay(link.live, owed.rowKey);
    return url === null ? reply.status(409).send({ error: 'not-now' }) : { url };
  });
}
