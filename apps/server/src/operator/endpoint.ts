// SPDX-License-Identifier: MIT
/**
 * The operator endpoint: what the server's operator (whoever runs this
 * instance for its owner) asks of it and tells it, on a listener of its own.
 *
 *   GET  /api/v1/operator/status          totals: disk, mail, AI, sign-ins (`operator/status.ts`)
 *   POST /api/v1/operator/public-pages    hide or show every public page, with a reason
 *   GET  /api/v1/operator/public-content  what the instance serves to anybody (`operator/public-content.ts`)
 *   POST /api/v1/operator/reinstall       download again the catalog apps and add-ons whose files are missing (`operator/reinstall.ts`)
 *   POST /api/v1/operator/hand-over       give a trial started ahead its address, end date and start prompt, once (`operator/hand-over.ts`)
 *   GET  /api/v1/operator/packages        packages held for the operator's check, and the verdicts (`operator/packages.ts`)
 *   POST /api/v1/operator/packages/<id>/verdict  pass or refuse one, bound to its sha512
 *   POST /api/v1/operator/packages/<id>/preview  a one-use ticket to see a held skin as a visitor would
 *   POST /api/v1/operator/error-reports  turn the anonymous error reports on or off (`error-reports/reports.ts`)
 *
 * ── A LISTENER OF ITS OWN ──────────────────────────────────────────────────
 * `ADMINIUM_OPERATOR_LISTEN=<address>:<port>`, an address on the operator's
 * network, never every address. The routes are a second Fastify instance's,
 * sharing the server's services (the meta store, the holds, the surfaces) but
 * none of its routes, hooks or cookies:
 *
 *  - the public listener cannot answer `/api/v1/operator/*`: it has no such
 *    route, not a hook that refuses it, so no later hook or plugin can let one
 *    through. A proxy in front of the public listener refuses the path too;
 *  - this listener answers nothing else: no dashboard, no session, no host
 *    gate. The control service calls it by address, so the 421 the public
 *    listener answers to an unknown `Host` does not apply here, and nothing
 *    about the public listener's gate was loosened to make that so.
 *
 * Both share one process and one lifetime: this listener starts after the
 * public one is listening and closes with it.
 *
 * ── THE TOKEN ──────────────────────────────────────────────────────────────
 * Bearer `ADMINIUM_OPERATOR_TOKEN` (32 random bytes or more), held out of
 * `process.env` by `config/operator-secrets.ts`. Without it the endpoint is
 * not built at all. Compared in constant time (both sides hashed first, so
 * the length says nothing either); an address that sends a wrong one
 * {@link FAILURES_ALLOWED} times is answered 429 until its window passes,
 * before its token is even looked at.
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Readable } from 'node:stream';

import { fastify, type FastifyBaseLogger, type FastifyError, type FastifyInstance } from 'fastify';
import { serializerCompiler, validatorCompiler, type ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { auditRepo, OPERATOR_HOLD_REASON_WIDTH, PACKAGE_REVIEW_REASON_MAX, PACKAGE_REVIEW_STATES, type MetaDb, type PackageReview, type StoredFile } from '@adminium/meta';

import { resolveLogoFile } from '../branding/service.js';
import { AppError, errorEnvelope } from '../errors.js';
import { scrubPathForLog } from '../log-scrub.js';
import type { HiddenPageLogo, OperatorHolds } from './holds.js';
import type { OperatorStatus } from './status.js';
import type { PublicContent } from './public-content.js';
import type { HandOver } from './hand-over.js';
import type { ReinstallResult } from './reinstall.js';
import type { OperatorPackages } from './packages.js';
import type { ErrorReports } from '../error-reports/reports.js';

export const OPERATOR_PREFIX = '/api/v1/operator';

/** Wrong tokens from one address within {@link FAILURE_WINDOW_MS} before it is refused unheard. */
export const FAILURES_ALLOWED = 10;
export const FAILURE_WINDOW_MS = 10 * 60_000;
/** Requests from one address in a minute, right token or not. */
export const REQUESTS_PER_MINUTE = 120;

/** Who the audit log names for what the operator asked: a hold changed, packages put back. */
export const OPERATOR_ACTOR_LABEL = 'Server operator';

export interface OperatorEndpointDeps {
  meta: MetaDb;
  /** The bearer token; the endpoint is not built without one. */
  token: string;
  holds: OperatorHolds;
  status: () => Promise<OperatorStatus>;
  publicContent: () => Promise<PublicContent>;
  /** Put back the packages whose files are gone (`operator/reinstall.ts`). */
  reinstall: () => Promise<ReinstallResult>;
  /** Hand this trial to its person; absent or null where it was not started to be handed over, and the route answers 404. */
  handOver?: HandOver | null | undefined;
  /** Packages held for the operator's check; absent or null, the routes answer 404. */
  packages?: OperatorPackages | null | undefined;
  /** The error reports' switch; absent or null (no events address), the route answers 404. */
  errorReports?: Pick<ErrorReports, 'state' | 'set'> | null | undefined;
  logger: FastifyBaseLogger;
  now?: () => number;
}

const holdView = z.object({ hidden: z.boolean(), reason: z.string().nullable(), changedAt: z.number().nullable() });

const errorReportsView = z.object({ on: z.boolean(), visitors: z.boolean(), changedAt: z.number().nullable() });
/** `visitors`: whether the browsers of the customer's own visitors report too; it means nothing while `on` is false. */
const errorReportsBody = z.object({ on: z.boolean(), visitors: z.boolean().default(false) }).strict();

const statusReply = z.object({
  data: z.object({
    at: z.number(),
    storage: z.object({ dataDir: z.number().nullable(), files: z.number(), projectFolder: z.number().nullable() }),
    emails: z.object({ today: z.number().nullable(), thisHour: z.number().nullable() }),
    superAdminSignIns: z.array(z.object({ at: z.number(), ip: z.string().nullable() })),
    lastSignInAt: z.number().nullable(),
    operatorAiTokens: z.number().nullable(),
    publicPages: holdView,
    errorReports: errorReportsView.nullable(),
  }),
});

const publicPagesBody = z
  .object({
    hidden: z.boolean(),
    /** Shown to the instance's owner in Studio while the pages are hidden. */
    reason: z.string().trim().min(1).max(OPERATOR_HOLD_REASON_WIDTH).optional(),
  })
  .strict()
  .refine((body) => !body.hidden || body.reason !== undefined, { message: 'A reason is required to hide the public pages.', path: ['reason'] });

const publicFile = z.object({ path: z.string(), bytes: z.number(), sha256: z.string(), text: z.string().optional(), truncated: z.boolean().optional() });
const publicContentReply = z.object({
  data: z.object({
    at: z.number(),
    sides: z.array(z.object({ appKey: z.string(), path: z.string(), files: z.array(publicFile), truncated: z.boolean() })),
    /** The published sites (`operator/public-content.ts` `PublicSite`): a site app's folder is never a side. */
    sites: z
      .array(
        z.object({
          appKey: z.string(),
          mount: z.string(),
          hosts: z.array(z.string()),
          rev: z.number(),
          words: z.record(z.string(), z.record(z.string(), z.unknown())),
          pages: z.array(z.object({ id: z.string(), address: z.string() })),
          links: z.array(z.string()),
          pictures: z.array(z.object({ src: z.string(), sha256: z.string().nullable() })),
          forms: z.array(z.object({ element: z.string(), entry: z.string(), fields: z.array(z.object({ column: z.string(), kind: z.string(), required: z.boolean() })) })),
        }),
      )
      .optional(),
    forms: z.array(z.object({ slug: z.string(), addOn: z.string(), form: z.unknown() })),
    pages: z.array(
      z.object({
        addOn: z.string(),
        key: z.string(),
        slug: z.string(),
        page: z.unknown(),
        pictures: z.array(z.object({ file: z.string(), sha256: z.string(), mime: z.string(), bytes: z.number() })),
        links: z.array(z.string()),
      }),
    ),
    /** The skin packages attached to customer sides, with their files (`operator/public-content.ts`). */
    packages: z
      .array(
        z.object({
          kind: z.enum(['add-on', 'app']),
          key: z.string(),
          version: z.string(),
          sha512: z.string().nullable(),
          attachedTo: z.array(z.string()),
          held: z.boolean(),
          files: z.array(publicFile),
          truncated: z.boolean(),
        }),
      )
      .optional(),
  }),
});

const handOverBody = z
  .object({
    publicOrigin: z.string().min(1).max(500),
    previewOrigin: z.string().min(1).max(500).nullish(),
    endsAt: z.string().min(1).max(64),
    upgradeUrl: z.string().min(1).max(2000).nullish(),
    startPrompt: z.string().max(8000).nullish(),
    startTemplate: z.string().min(1).max(120).nullish(),
  })
  .strict();
const handOverReply = z.object({ data: z.object({ at: z.number(), publicOrigin: z.string(), previewOrigin: z.string().nullable(), endsAt: z.string() }) });

const reinstallPackage = z.object({ kind: z.enum(['add-on', 'app']), key: z.string(), version: z.string() });
const reinstallReply = z.object({
  data: z.object({
    reinstalled: z.array(reinstallPackage),
    present: z.array(reinstallPackage),
    failed: z.array(reinstallPackage.extend({ reason: z.string(), message: z.string() })),
  }),
});

const packageReview = z.object({
  id: z.string(),
  kind: z.enum(['add-on', 'app']),
  key: z.string(),
  version: z.string(),
  sha512: z.string(),
  state: z.enum(PACKAGE_REVIEW_STATES),
  source: z.enum(['upload', 'installed', 'catalogue']),
  reason: z.string().nullable(),
  createdAt: z.number(),
  decidedAt: z.number().nullable(),
});
const reviewView = (row: PackageReview): z.infer<typeof packageReview> => ({
  id: row.id,
  kind: row.kind,
  key: row.key,
  version: row.version,
  sha512: row.sha512,
  state: row.state,
  source: row.source,
  reason: row.reason,
  createdAt: row.createdAt,
  decidedAt: row.decidedAt,
});
const reviewParams = z.object({ id: z.string().regex(/^pkr_[0-9A-HJKMNP-TV-Z]{26}$/) });
const verdictBody = z
  .object({
    verdict: z.enum(['pass', 'refuse']),
    /** The bytes the verdict is about: the sha512 the package's event carried. */
    sha512: z.string().min(1).max(200),
    /** Shown to the instance's admins: required to refuse. */
    reason: z.string().trim().min(1).max(PACKAGE_REVIEW_REASON_MAX).optional(),
  })
  .strict()
  .refine((body) => body.verdict === 'pass' || body.reason !== undefined, { message: 'A reason is required to refuse a package.', path: ['reason'] });
const previewReply = z.object({ data: z.object({ ticket: z.string(), expiresAt: z.number(), open: z.string(), pages: z.array(z.string()) }) });

const digest = (value: string): Buffer => createHash('sha256').update(value, 'utf8').digest();

/** Whether `given` is the token, in time that does not depend on how much of it was right. */
export function tokenMatches(given: string, token: string): boolean {
  return timingSafeEqual(digest(given), digest(token));
}

interface Window {
  start: number;
  count: number;
}

/** Counts per address in fixed windows; forgets an address once its window has passed. */
function counter(windowMs: number, now: () => number) {
  const windows = new Map<string, Window>();
  const current = (key: string): Window => {
    const at = now();
    let window = windows.get(key);
    if (window === undefined || at - window.start >= windowMs) {
      // Old windows go as new ones open, so the map holds only the addresses heard from lately.
      for (const [other, seen] of windows) if (at - seen.start >= windowMs) windows.delete(other);
      window = { start: at, count: 0 };
      windows.set(key, window);
    }
    return window;
  };
  return {
    count: (key: string): number => current(key).count,
    add: (key: string): number => (current(key).count += 1),
    retryAfter: (key: string): number => Math.max(1, Math.ceil((current(key).start + windowMs - now()) / 1000)),
  };
}

declare module 'fastify' {
  interface FastifyInstance {
    /** The operator endpoint's listener, or null where it is not set up (`operator/endpoint.ts`). */
    operatorEndpoint: OperatorListener | null;
  }
}

export interface OperatorListener {
  /** The endpoint's own server, for a test to `inject` into. */
  server: FastifyInstance;
  host: string;
  port: number;
  /** Start listening; the public listener calls it once it listens itself. */
  listen(): Promise<void>;
}

export function operatorListener(server: FastifyInstance, address: { host: string; port: number }): OperatorListener {
  return {
    server,
    host: address.host,
    port: address.port,
    listen: async () => {
      await server.listen({ host: address.host, port: address.port });
      server.log.info({ host: address.host, port: address.port }, 'operator endpoint listening');
    },
  };
}

/** The largest logo the hidden page carries inline; a bigger one is left out, the name stays. */
export const HIDDEN_PAGE_LOGO_MAX_BYTES = 256 * 1024;

/** The instance's logo, read once per stored file, for the page a hidden public page answers with. */
export function hiddenPageLogoReader(meta: MetaDb, storage: { read(file: StoredFile): Promise<Readable> }): () => Promise<HiddenPageLogo | null> {
  let kept: { id: string; logo: HiddenPageLogo | null } | null = null;
  return async () => {
    const file = await resolveLogoFile(meta);
    if (file === null) return null;
    if (kept?.id === file.id) return kept.logo;
    let logo: HiddenPageLogo | null = null;
    if (file.sizeBytes <= HIDDEN_PAGE_LOGO_MAX_BYTES && /^image\/(png|jpeg|gif|webp|svg\+xml|avif)$/.test(file.mime)) {
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of await storage.read(file)) {
        const bytes = typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer);
        size += bytes.length;
        if (size > HIDDEN_PAGE_LOGO_MAX_BYTES) return null;
        chunks.push(bytes);
      }
      logo = { mime: file.mime, bytes: Buffer.concat(chunks) };
    }
    kept = { id: file.id, logo };
    return logo;
  };
}

/** The operator endpoint's own server: not listening yet. */
export async function buildOperatorEndpoint(deps: OperatorEndpointDeps): Promise<FastifyInstance> {
  const now = deps.now ?? Date.now;
  const failures = counter(FAILURE_WINDOW_MS, now);
  const requests = counter(60_000, now);

  const app = fastify({
    loggerInstance: deps.logger,
    // Requests come from the operator's network, by address: no proxy, no forwarded header believed.
    trustProxy: false,
    requestIdHeader: false,
    genReqId: () => `req_${randomBytes(4).toString('hex')}`,
    forceCloseConnections: true,
    bodyLimit: 16 * 1024,
  }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (error instanceof AppError) {
      if (error.statusCode === 429) void reply.header('retry-after', String((error.details as { retryAfter: number }).retryAfter));
      return reply.status(error.statusCode).send(errorEnvelope(error.code, error.message, request.id, error.statusCode === 429 ? undefined : error.details));
    }
    if (Array.isArray(error.validation) && error.validation.length > 0) {
      return reply.status(422).send(errorEnvelope('VALIDATION_FAILED', `Request ${error.validationContext ?? 'input'} failed validation.`, request.id, { issues: error.validation.map((issue) => ({ path: issue.instancePath, message: issue.message })) }));
    }
    const status = typeof error.statusCode === 'number' && error.statusCode >= 400 && error.statusCode < 500 ? error.statusCode : 500;
    if (status === 500) request.log.error({ err: error }, 'operator endpoint: unhandled error');
    const code = status === 500 ? 'INTERNAL' : status === 413 ? 'PAYLOAD_TOO_LARGE' : status === 404 ? 'NOT_FOUND' : 'VALIDATION_FAILED';
    return reply.status(status).send(errorEnvelope(code, status === 500 ? 'Something went wrong.' : error.message, request.id));
  });
  app.setNotFoundHandler((request, reply) => reply.status(404).send(errorEnvelope('NOT_FOUND', 'Nothing is served at this address.', request.id)));

  app.addHook('onSend', async (request, reply) => {
    void reply.header('x-request-id', request.id).header('cache-control', 'no-store').header('x-robots-tag', 'noindex, nofollow');
  });

  // The token, before anything else: a wrong one counts against its address, which is refused unheard once it is spent.
  app.addHook('onRequest', async (request, reply) => {
    const from = request.ip;
    if (requests.add(from) > REQUESTS_PER_MINUTE) throw new AppError(429, 'RATE_LIMITED', 'Too many requests. Try again shortly.', { retryAfter: requests.retryAfter(from) });
    if (failures.count(from) >= FAILURES_ALLOWED) throw new AppError(429, 'RATE_LIMITED', 'Too many wrong tokens from this address. Try again later.', { retryAfter: failures.retryAfter(from) });
    const header = request.headers.authorization;
    const given = typeof header === 'string' && /^bearer /i.test(header) ? header.slice('bearer '.length).trim() : '';
    if (given !== '' && tokenMatches(given, deps.token)) return;
    failures.add(from);
    request.log.warn({ ip: from, path: scrubPathForLog(request.url.split('?')[0] ?? '') }, 'operator endpoint: wrong or missing token');
    void reply.header('www-authenticate', 'Bearer');
    throw new AppError(401, 'UNAUTHENTICATED', 'The operator token is missing or wrong.');
  });

  await app.register(
    async (scope) => {
      const operator = scope.withTypeProvider<ZodTypeProvider>();
      operator.get('/status', { schema: { response: { 200: statusReply } } }, async () => ({ data: await deps.status() }));

      operator.post('/public-pages', { schema: { body: publicPagesBody, response: { 200: z.object({ data: holdView }) } } }, async (request) => {
        const before = deps.holds.publicPages();
        const after = await deps.holds.setPublicPages({ hidden: request.body.hidden, reason: request.body.reason ?? null }, now());
        await auditRepo(deps.meta).append({
          actorKind: 'system',
          actorLabel: OPERATOR_ACTOR_LABEL,
          category: 'system',
          action: after.hidden ? 'operator.public_pages.hidden' : 'operator.public_pages.shown',
          changes: { before: { hidden: before.hidden, reason: before.reason }, after: { hidden: after.hidden, reason: after.reason } },
          ip: request.ip,
          requestId: request.id,
        });
        return { data: after };
      });

      operator.post('/error-reports', { schema: { body: errorReportsBody, response: { 200: z.object({ data: errorReportsView }) } } }, async (request) => {
        const reports = deps.errorReports;
        if (reports == null) throw new AppError(404, 'NOT_FOUND', 'This server sends no error reports (ADMINIUM_OPERATOR_EVENTS_URL is not set).');
        const before = reports.state();
        const after = await reports.set({ on: request.body.on, visitors: request.body.visitors }, now());
        // Said again unchanged (the operator repeats it after every wake): not a second row in the audit log.
        if (before.on !== after.on || before.visitors !== after.visitors) {
          await auditRepo(deps.meta).append({
            actorKind: 'system',
            actorLabel: OPERATOR_ACTOR_LABEL,
            category: 'system',
            action: after.on ? 'operator.error_reports.on' : 'operator.error_reports.off',
            changes: { before: { on: before.on, visitors: before.visitors }, after: { on: after.on, visitors: after.visitors } },
            ip: request.ip,
            requestId: request.id,
          });
        }
        return { data: after };
      });

      operator.get('/public-content', { schema: { response: { 200: publicContentReply } } }, async () => ({ data: await deps.publicContent() }));

      // No body: what is put back is what the meta store says is installed and this server lacks.
      operator.post('/reinstall', { schema: { response: { 200: reinstallReply } } }, async (request) => {
        const result = await deps.reinstall();
        await auditRepo(deps.meta).append({
          actorKind: 'system',
          actorLabel: OPERATOR_ACTOR_LABEL,
          category: 'system',
          action: 'operator.packages.reinstalled',
          changes: { after: { reinstalled: result.reinstalled, present: result.present.length, failed: result.failed } },
          ip: request.ip,
          requestId: request.id,
        });
        return { data: result };
      });

      // A trial started ahead, given to its person. What they asked for is their words: neither the reply nor the audit row holds it.
      operator.post('/hand-over', { schema: { body: handOverBody, response: { 200: handOverReply } } }, async (request) => {
        if (deps.handOver == null) throw new AppError(404, 'NOT_FOUND', 'This server was not started to be handed over (ADMINIUM_TRIAL_HAND_OVER is off).');
        const done = await deps.handOver(request.body);
        await auditRepo(deps.meta).append({
          actorKind: 'system',
          actorLabel: OPERATOR_ACTOR_LABEL,
          category: 'system',
          action: 'operator.handed_over',
          changes: { after: { publicOrigin: done.publicOrigin, previewOrigin: done.previewOrigin, endsAt: done.endsAt } },
          ip: request.ip,
          requestId: request.id,
        });
        return { data: done };
      });

      const packages = (): OperatorPackages => {
        if (deps.packages == null) throw new AppError(404, 'NOT_FOUND', 'This server does not hold packages for a check (ADMINIUM_PACKAGE_REVIEW is off).');
        return deps.packages;
      };
      operator.get(
        '/packages',
        { schema: { querystring: z.object({ state: z.enum(PACKAGE_REVIEW_STATES).optional() }), response: { 200: z.object({ data: z.array(packageReview) }) } } },
        async (request) => ({ data: (await packages().list(request.query.state)).map(reviewView) }),
      );
      // The verdict's own audit row is written where it is decided (`add-ons/package-review.ts`).
      operator.post('/packages/:id/verdict', { schema: { params: reviewParams, body: verdictBody, response: { 200: z.object({ data: packageReview }) } } }, async (request) => {
        const row = await packages().verdict(request.params.id, { verdict: request.body.verdict, sha512: request.body.sha512, reason: request.body.reason ?? null }, { ip: request.ip, requestId: request.id });
        return { data: reviewView(row) };
      });
      operator.post('/packages/:id/preview', { schema: { params: reviewParams, response: { 200: previewReply } } }, async (request) => {
        const preview = await packages().preview(request.params.id);
        await auditRepo(deps.meta).append({
          actorKind: 'system',
          actorLabel: OPERATOR_ACTOR_LABEL,
          category: 'add-on',
          action: 'operator.package.preview',
          changes: { after: { review: request.params.id, pages: preview.pages.length, expiresAt: preview.expiresAt } },
          ip: request.ip,
          requestId: request.id,
        });
        return { data: preview };
      });
    },
    { prefix: OPERATOR_PREFIX },
  );

  return app;
}
