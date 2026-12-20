// SPDX-License-Identifier: AGPL-3.0-only
/**
 * OWN-KEY AI FOR AN ADD-ON'S PAGE: words and pictures made with this install's own AI, as the
 * signed-in person. Mounted under `/api/v1`:
 *
 *   POST /ai/make/text       a reply to a prompt, or one JSON object that fits a schema
 *   POST /ai/make/pictures   up to four pictures, kept as the person's own unattached files
 *
 * For an add-on's page (the data kit's `ai.text()` / `ai.pictures()`): a session, never an API key,
 * holding `ai.make` ("Make content with AI"). Neither reads or writes a row: what a page sends is
 * the page's own words, and what comes back is the page's to save, as the person, through the data
 * routes. Each call is audited (`ai.make.text`, `ai.make.pictures`): who, which model, what it spent,
 * the file ids; never the words.
 *
 * TEXT goes through the install's own AI connection (the one the assistant uses,
 * `aiConnections.default()`), on the person's daily allowance of tokens (`assistant.dailyTokens`,
 * the same day Milo counts): refused once it is used, and every round adds what it spent. Not where
 * the operator keeps its own AI to building dashboards (`ADMINIUM_AI_OPERATOR_SCOPE=dashboard`). The
 * provider clients take no JSON schema, so a schema is a prompt contract: said in the system text,
 * the reply read as one object and checked, and asked again once with what did not fit
 * (`ai-make/structured.ts`). No pictures go IN: the provider interface takes words only.
 *
 * PICTURES go through the picture maker the install chose, as the Designer resolves it
 * (`designer.pictures.maker`, behind the key it was chosen with), on the Designer's daily counts
 * (`designer.pictures.perDay` per person, `perDayAll` for everybody): taken before the call in one
 * check-and-add, given back only when the answer proves nothing was made. Each picture is kept as
 * the person's own unattached upload, cleaned, marked as made with AI (`made`), for the database
 * named, and answered by its file id.
 */
import { Readable } from 'node:stream';

import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { PictureError, type PictureMaker } from '@adminium/llm';
import { assistantUseDay, assistantUseResetsAt, pictureUseRepo, settingsRepo, type FileMade, type MetaDb } from '@adminium/meta';

import { readStructured, repairMessage, schemaContract, schemaRefusal } from '../../ai-make/structured.js';
import { readAllowance, roundTokens, spend } from '../../assistant/allowance.js';
import { audited } from '../../audit/coverage.js';
import { chatAiService } from '../../chat/answerer.js';
import { draftFailureOf } from '../../chat/draft.js';
import { resolvePictureMaker } from '../../designer/picture-jobs.js';
import { plainWords } from '../../designer/untrusted.js';
import { AppError, ForbiddenError, NotFoundError, UnauthorizedError, ValidationFailedError } from '../../errors.js';
import type { FileStore } from '../../files/store.js';
import type { AiConnections } from '../../llm/connections.js';
import { PERMISSIONS } from '../../rbac/permissions.js';
import { tagRoutes } from '../../security/route-audience.js';
import { MAKE_DEFAULT_TOKENS, MAKE_PICTURE_PROMPT_MAX, makePicturesBody, makePicturesReply, makeTextBody, makeTextReply } from './schema.js';

/** How long one text round waits for the model. */
export const MAKE_TEXT_TIMEOUT_MS = 120_000;
/** How long one picture call may take: a service can take two minutes for one picture. */
export const MAKE_PICTURES_TIMEOUT_MS = 180_000;
/** The system text when the page sends none. */
const DEFAULT_SYSTEM = 'You help a member of staff write content for their business, in the language their request is written in.';

export interface AiMakeRoutesDeps {
  meta: MetaDb;
  storage: FileStore;
  connections: Pick<AiConnections, 'default' | 'refusal' | 'client' | 'pictureMakers' | 'pictureMaker'>;
  /** Whether this server keeps a connection (or picture maker) from this use: the operator's AI kept to dashboards. */
  offHere?: ((connection: { id: string }) => boolean) | undefined;
  /** Whether this server may call outside services now (a cloud picture maker is off while it may not). */
  networkFeatures: () => boolean;
  /** A trial's per-file limit (`ADMINIUM_TRIAL_UPLOAD_MAX_MB`): a picture made is no larger. */
  uploadMaxBytes?: number | null | undefined;
  /** Told why a call to the model failed: never the prompt, never a key. */
  warn?: (fields: Record<string, unknown>, message: string) => void;
  textTimeoutMs?: number;
  now?: () => number;
}

class TimedOut extends Error {}

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new TimedOut('the model did not answer in time')), ms);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

const PICTURE_EXTENSIONS: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

export function aiMakeRoutes(deps: AiMakeRoutesDeps) {
  const { meta, storage } = deps;
  const now = deps.now ?? Date.now;
  const settings = settingsRepo(meta);

  /** The person behind a request, holding `ai.make`: their id. */
  async function person(request: FastifyRequest): Promise<string> {
    if (request.apiKeyPrincipal != null) throw new ForbiddenError('Content is made with AI by a signed-in person, never with an API key.', 'FORBIDDEN', { reason: 'api-key' });
    const userId = request.user?.id;
    if (userId === undefined) throw new UnauthorizedError();
    if (!(await request.can(PERMISSIONS.aiMake))) throw new ForbiddenError('You do not have permission to make content with AI.', 'FORBIDDEN', { permission: PERMISSIONS.aiMake });
    return userId;
  }

  return async (app: FastifyInstance): Promise<void> => {
    // For the instance's own people, not the public (`security/route-audience.ts`).
    tagRoutes(app, 'staff');
    const api = app.withTypeProvider<ZodTypeProvider>();

    api.post(
      '/ai/make/text',
      { config: { rateLimitBucket: 'ai-make', audit: audited('rbac') }, schema: { body: makeTextBody, response: { 200: makeTextReply } } },
      async (request) => {
        const userId = await person(request);
        const body = request.body;
        const schema = body.schema;
        if (schema !== undefined) {
          const refused = schemaRefusal(schema);
          if (refused !== null) throw new ValidationFailedError(refused, { schema: 'not-taken' });
        }
        const service = await chatAiService({ connections: deps.connections, ...(deps.offHere === undefined ? {} : { offHere: deps.offHere }) });
        if (service.refusal !== null || service.connection === null) {
          throw new AppError(503, 'AI_UNAVAILABLE', 'No AI service may make content on this server now. Ask whoever runs it to set one up.', { reason: service.refusal ?? 'no-provider' });
        }
        const at = now();
        const allowance = await readAllowance(meta, userId, at);
        if (!allowance.left) throw new AppError(429, 'AI_ALLOWANCE_USED', 'You have used today’s AI allowance. It starts again tomorrow.', { resetsAt: allowance.resetsAt, limit: allowance.limit });

        const system = [body.system?.trim() || DEFAULT_SYSTEM, ...(schema === undefined ? [] : [schemaContract(schema)])].join('\n\n');
        const messages: { role: 'user' | 'assistant'; content: string }[] = [{ role: 'user', content: body.prompt }];
        const maxTokens = body.maxTokens ?? MAKE_DEFAULT_TOKENS;
        const resolved = await deps.connections.client(service.connection.id, service.model);
        let tokens = 0;
        const round = async (): Promise<string> => {
          let reply: { text: string; usage?: { inputTokens: number; outputTokens: number } };
          try {
            // Temperature 0: every provider client refuses any other (`@adminium/llm` `assertEnrichmentTemperature`).
            reply = await withTimeout(resolved.client.complete({ system, messages, model: resolved.model, maxTokens, temperature: 0 }), deps.textTimeoutMs ?? MAKE_TEXT_TIMEOUT_MS);
          } catch (error) {
            deps.warn?.(draftFailureOf(error), 'an add-on page’s text could not be made');
            throw error instanceof TimedOut ? new AppError(504, 'AI_TIMEOUT', 'The AI took too long to answer. Try again in a moment.') : new AppError(502, 'AI_FAILED', 'The AI could not make this. Try again in a moment.');
          }
          const spent = roundTokens({ system, messages, reply: reply.text, usage: reply.usage });
          tokens += spent;
          await spend(meta, userId, { tokens: spent }, now());
          return reply.text;
        };

        let text = await round();
        let json: Record<string, unknown> | undefined;
        let repaired = false;
        if (schema !== undefined) {
          let read = readStructured(text, schema);
          if (!read.ok) {
            // Asked again once, with what did not fit: the same allowance pays for it.
            messages.push({ role: 'assistant', content: text }, { role: 'user', content: repairMessage(read.failures) });
            repaired = true;
            text = await round();
            read = readStructured(text, schema);
          }
          if (!read.ok) {
            await audit(request, { model: resolved.model, tokens, schema: true, repaired, outcome: 'did-not-fit' });
            throw new AppError(422, 'AI_OUTPUT_INVALID', 'The AI’s answer did not fit the schema, even when asked again.', { failures: read.failures.slice(0, 10) });
          }
          json = read.value;
        }
        await audit(request, { model: resolved.model, tokens, schema: schema !== undefined, repaired, outcome: 'made' });
        return { data: { text, ...(json === undefined ? {} : { json }), repaired, tokens, model: resolved.model } };
      },
    );

    api.post(
      '/ai/make/pictures',
      { config: { rateLimitBucket: 'ai-make', audit: audited('rbac') }, schema: { body: makePicturesBody, response: { 200: makePicturesReply } } },
      async (request) => {
        const userId = await person(request);
        const body = request.body;
        const words = plainWords(body.prompt, MAKE_PICTURE_PROMPT_MAX);
        if (words === '') throw new ValidationFailedError('Say what the picture shows.', { prompt: 'empty' });
        if (body.connectionId !== undefined && (await meta.db.selectFrom('adminium_connections').select('id').where('id', '=', body.connectionId).executeTakeFirst()) === undefined) {
          throw new NotFoundError('That database was not found.', { connectionId: body.connectionId });
        }
        const limits = { mine: await settings.get('designer.pictures.perDay'), all: await settings.get('designer.pictures.perDayAll') };
        if (limits.mine === 0 || limits.all === 0) throw new AppError(503, 'AI_PICTURES_OFF', 'Making pictures with AI is switched off on this server.', { reason: 'switched-off' });
        const resolved = await resolvePictureMaker({ settings, connections: deps.connections, networkFeatures: deps.networkFeatures });
        if (resolved.state !== 'ok') throw new AppError(503, 'AI_PICTURES_UNAVAILABLE', 'No picture service is ready on this server. Ask whoever sets up AI to choose one.', { reason: resolved.state });
        if (deps.offHere?.({ id: resolved.info.id }) === true) throw new AppError(503, 'AI_PICTURES_UNAVAILABLE', 'No picture service may make content on this server now.', { reason: 'off-here' });

        const at = now();
        const day = assistantUseDay(at);
        const uses = pictureUseRepo(meta);
        const taken = await uses.take(userId, day, body.count, limits);
        if (!taken.ok) {
          throw new AppError(429, 'AI_PICTURE_ALLOWANCE', 'Today’s pictures made with AI are used up. They start again tomorrow.', {
            over: taken.over,
            left: { mine: Math.max(0, limits.mine - taken.use.mine), all: Math.max(0, limits.all - taken.use.all) },
            resetsAt: assistantUseResetsAt(at),
          });
        }
        const maker: PictureMaker = resolved.maker;
        let made: Awaited<ReturnType<PictureMaker['make']>>;
        try {
          made = await maker.make({ prompt: words, model: resolved.model, shape: body.shape, count: body.count, signal: AbortSignal.timeout(MAKE_PICTURES_TIMEOUT_MS) });
        } catch (error) {
          const known = error instanceof PictureError ? error : new PictureError('server', 'the call failed');
          // Back to the day only when the answer proves nothing was made.
          if (!known.maybeCharged) await uses.giveBack(userId, day, body.count).catch(() => undefined);
          await audit(request, { action: 'ai.make.pictures', maker: resolved.info.id, model: resolved.model, asked: body.count, made: 0, outcome: known.code, files: [] });
          if (known.code === 'refused') throw new AppError(422, 'AI_PICTURE_REFUSED', 'The picture service declined to make this. Change the words and try again.', { code: known.code });
          throw new AppError(502, 'AI_PICTURE_FAILED', 'The picture service could not make this. Try again in a moment.', { code: known.code });
        }

        const configured = await settings.get('files.maxBytes');
        const maxBytes = deps.uploadMaxBytes == null ? configured : Math.min(configured, deps.uploadMaxBytes);
        const mark: FileMade = { by: 'ai', service: resolved.provider, model: resolved.model, at: new Date(at).toISOString() };
        const pictures: { fileId: string; mime: string; width: number; height: number; contentPath: string; made: { service: string; model: string } }[] = [];
        let failed = made.dropped - made.refused;
        for (const [index, picture] of made.pictures.entries()) {
          try {
            const stored = await storage.putUpload({
              kind: 'upload',
              filename: `ai-picture-${String(index + 1)}.${PICTURE_EXTENSIONS[picture.type] ?? 'png'}`,
              claimedMime: picture.type,
              source: Readable.from([Buffer.from(picture.bytes.buffer, picture.bytes.byteOffset, picture.bytes.byteLength)]),
              maxBytes,
              allowedTypes: ['png', 'jpeg', 'webp'],
              uploadedBy: userId,
              clean: true,
              made: mark,
              // Unclaimed: the save that puts it into a column claims it, or the sweep takes it (`files.unattachedHours`).
              claimed: false,
              ...(body.connectionId === undefined ? {} : { entityConnectionId: body.connectionId }),
            });
            pictures.push({ fileId: stored.file.id, mime: stored.file.mime, width: picture.width, height: picture.height, contentPath: `/api/v1/files/${stored.file.id}/content`, made: { service: mark.service, model: mark.model } });
          } catch (error) {
            // Made and paid for, but not one this server keeps (past the upload limit): counted, and said.
            if (!(error instanceof AppError)) throw error;
            failed += 1;
          }
        }
        await audit(request, { action: 'ai.make.pictures', maker: resolved.info.id, model: resolved.model, asked: body.count, made: pictures.length, refused: made.refused, outcome: 'made', files: pictures.map((one) => one.fileId) });
        const use = await uses.use(userId, day);
        return {
          data: {
            pictures,
            asked: body.count,
            refused: made.refused,
            failed,
            left: { mine: Math.max(0, limits.mine - use.mine), all: Math.max(0, limits.all - use.all) },
          },
        };
      },
    );

    /** One audit row: who, which model, what it spent; never the words. */
    async function audit(request: FastifyRequest, after: Record<string, unknown> & { action?: string }): Promise<void> {
      const { action = 'ai.make.text', ...rest } = after;
      await app.rbac.audit(request, { category: 'app', action, changes: { after: rest } });
    }
  };
}
