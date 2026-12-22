// SPDX-License-Identifier: MIT
/**
 * AN ANSWER NOTED FOR SOMEBODY who gave it at the counter, by phone or in a
 * message, instead of on their status page.
 *
 *   GET  /api/v1/status-answers   what the row's page asks and was answered, as its reader sees it
 *   POST /api/v1/status-answers   notes an answer to one card
 *
 * It makes the same record as a press on the page, and says that staff noted
 * it: who, how it came, whose word it was and when. So it asks for more than
 * a copy of the link does: the right to read all of the page, to change the
 * row, and the app's own right to note answers (`answers:@:note`). What is
 * noted is what stood on the screen: a card changed since is refused, exactly
 * as on the page.
 */
import { ANSWER_LINES_MAX } from '@adminium/manifest';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { audited } from '../../audit/coverage.js';
import { ConflictError, ForbiddenError, NotFoundError, ValidationFailedError } from '../../errors.js';
import { offeredLanguages } from '../../i18n/public-words.js';
import { bcp47 } from '../../i18n/bcp47.js';
import { recipientLocale } from '../../i18n/server-i18n.js';
import { grantKeyOn } from '../../installs/resolve.js';
import { rowKeyOf } from '../../payments/payables.js';
import { appAnswersNotePermission } from '../../rbac/permissions.js';
import { takeAnswer, type AnswerDeps, type AnswerRefusal } from '../../status/answer.js';
import { cardFacts, pageLanguages, readAsks, type StatusReadDeps } from '../../status/live.js';
import type { LiveStatusPage } from '../../status/pages.js';
import { staffStatusRows, statusRowBody } from '../status-links/index.js';

/** How long after it was said an answer may be noted. */
export const NOTED_WITHIN_DAYS = 7;
const DAY_MS = 86_400_000;

const noteBody = statusRowBody
  .extend({
    proof: z.string().min(1).max(200),
    choices: z.array(z.boolean()).min(1).max(ANSWER_LINES_MAX),
    gross: z.string().regex(/^-?\d{1,15}(\.\d{1,6})?$/),
    key: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/),
    channel: z.enum(['counter', 'phone', 'message']),
    /** Whose word it was, when it was not the person the row is for. */
    name: z.string().trim().min(1).max(120).optional(),
    /** When it was said; now when left out. */
    saidAt: z.iso.datetime({ offset: true }).optional(),
  })
  .strict();

// The cards are what the page's own reader gets, drawn by `status/cards.ts`.
const cardsReply = z.object({ data: z.object({ language: z.string(), zone: z.string(), cards: z.array(z.record(z.string(), z.unknown())), /** How many wait for an answer and cannot be shown: a line without its price, too many lines, amounts of no one currency. */ unshown: z.number(), mayNote: z.boolean() }) });
const notedReply = z.object({ data: z.object({ noted: z.literal(true) }) });

const WHY: Record<AnswerRefusal, string> = {
  answered: 'This has been answered already.',
  changed: 'Something on it has changed since you opened it. Look at it again before you note the answer.',
  newer: 'A newer one has taken its place. The answer has to be to that one.',
  expired: 'It is no longer valid.',
  gone: 'It is no longer waiting for an answer.',
  call: 'Such an amount cannot be noted here.',
};

export function statusAnswerStaffRoutes(deps: StatusReadDeps & { key: Buffer; answers: AnswerDeps }): FastifyPluginAsyncZod {
  return async (app) => {
    const { rowFor } = staffStatusRows(app, deps);
    const nowOf = () => (deps.now ?? Date.now)();

    /** The page as this person reads it. Pictures are left to the app's own record screens: a handle opens for a link only. */
    async function drawn(live: LiveStatusPage, userId: string) {
      const { db } = await deps.data(live.connectionId);
      const written = pageLanguages(live, await offeredLanguages(deps.meta));
      const own = bcp47(await recipientLocale(deps.meta, userId));
      const language = written.includes(own) ? own : (written.find((tag) => tag === 'en-US') ?? written[0] ?? 'en-US');
      return { db, language, reader: { key: deps.key, scope: `user:${userId}` as const }, ...(await cardFacts(deps, live, db, language)) };
    }

    const mayNote = async (request: Parameters<typeof rowFor>[0], live: LiveStatusPage) => request.can(appAnswersNotePermission(await grantKeyOn(deps.meta, live.owner, live.connectionId)));

    app.get('/status-answers', { preHandler: app.requireAuth, schema: { querystring: statusRowBody, response: { 200: cardsReply } } }, async (request) => {
      const { live, row } = await rowFor(request, request.query, 'read');
      const page = await drawn(live, request.user!.id);
      // One said in time is noted some days later: what ran out since is still there for it, with its last day on it.
      const asks = await readAsks(page.db, page.said, row, page.facts, page.zone, page.reader, nowOf() - NOTED_WITHIN_DAYS * DAY_MS);
      const cards = (asks?.cards ?? []).map((card) => (card.state === 'open' ? { ...card, lines: card.lines.map(({ pictures, ...line }) => ({ ...line, pictures: pictures.length })) } : { ...card }));
      return { data: { language: page.language, zone: page.zone, cards, unshown: asks?.unshown ?? 0, mayNote: await mayNote(request, live) } };
    });

    app.post('/status-answers', { preHandler: app.requireAuth, config: { audit: audited('rbac') }, schema: { body: noteBody, response: { 200: notedReply } } }, async (request) => {
      const { body } = request;
      const { live } = await rowFor(request, { connection: body.connection, table: body.table, row: body.row, page: body.page, owner: body.owner }, 'update');
      const { row } = await rowFor(request, { connection: body.connection, table: body.table, row: body.row, page: live.page.id, owner: live.owner }, 'read');
      if (!(await mayNote(request, live))) throw new ForbiddenError('You may not note answers for somebody else.');
      if (live.answers === null) throw new NotFoundError('Nothing is asked on this page.');
      const now = nowOf();
      const saidAt = body.saidAt === undefined ? new Date(now) : new Date(body.saidAt);
      if (saidAt.getTime() > now + 60_000 || saidAt.getTime() < now - NOTED_WITHIN_DAYS * DAY_MS) throw new ValidationFailedError(`An answer is noted within ${String(NOTED_WITHIN_DAYS)} days of being given, and not before it is.`);
      const page = await drawn(live, request.user!.id);
      const outcome = await takeAnswer(deps.answers, {
        live: page.said,
        row,
        by: { channel: body.channel, userId: request.user!.id, userName: request.user!.name, name: body.name ?? null, saidAt },
        scope: page.reader.scope,
        key: deps.key,
        facts: page.facts,
        zone: page.zone,
        proof: body.proof,
        choices: body.choices,
        gross: body.gross,
        press: body.key,
        request,
      });
      if (!outcome.ok) throw new ConflictError(WHY[outcome.why], undefined, { why: outcome.why });
      await app.rbac.audit(request, { category: 'settings', action: 'status-answer.note', changes: { after: { page: live.page.id, table: live.table.id, row: rowKeyOf(live.table, row), channel: body.channel } } });
      return { data: { noted: true as const } };
    });
  };
}
