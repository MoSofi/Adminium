// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Auth routes, mounted under /api/v1 by app.ts.
 *
 * Every route runs `requireMeta` (503 META_NOT_CONFIGURED when the server
 * boots without a meta DB); session-bound routes add `requireAuth`. The
 * credential-facing routes carry `config.rateLimitBucket` markers — the rate
 * limiter in `plugins/core.ts` keys its buckets off them (limits live in its
 * `RATE_BUCKETS` table; an unknown marker fails the boot).
 */
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { AppError, RateLimitedError } from '../../errors.js';
import type { AuthContext } from '../../plugins/auth.js';
import type { RateLimitBucket } from '../../plugins/core.js';
import {
  activate2faHandler,
  changePasswordHandler,
  disable2faHandler,
  enroll2faHandler,
  forgotPasswordHandler,
  listSessionsHandler,
  loginHandler,
  logoutHandler,
  resetPasswordHandler,
  revokeSessionHandler,
  sessionHandler,
  verify2faHandler,
} from './handlers.js';
import {
  auth2faActivateBody,
  auth2faActivateReply,
  auth2faDisableBody,
  auth2faEnrollBody,
  auth2faEnrollReply,
  auth2faVerifyBody,
  authForgotBody,
  authLoginBody,
  authLoginChallengeReply,
  authLoginReply,
  authPasswordChangeBody,
  authResetBody,
  authSessionListReply,
  authSessionReply,
  authSessionRevokeParams,
  authSignInOptionsReply,
  okReply,
} from './schema.js';
import { createHash } from 'node:crypto';

import { manifestsRepo, passwordResetsRepo, signInKey, usersRepo } from '@adminium/meta';
import type { FastifyReply, FastifyRequest } from 'fastify';

import { canonicalResetToken, hashToken } from '../../auth/sessions.js';
import { RATE_BUCKETS } from '../../plugins/core.js';
import { rateLimitScale } from '../../config/rate-limit-scale.js';

import { tagRoutes } from '../../security/route-audience.js';

/**
 * Rate-limit bucket markers (5/min login+verify+reset and the second factor, 3/hour forgot —
 * the limits themselves live in `RATE_BUCKETS`, plugins/core.ts).
 */
export const RATE_LIMIT_BUCKETS = {
  login: 'auth-login',
  loginIp: 'auth-login-ip',
  forgot: 'auth-password-forgot',
  reset: 'auth-password-reset',
  secondFactor: 'auth-second-factor',
} as const;

declare module 'fastify' {
  interface FastifyContextConfig {
    /**
     * The bucket key the core plugin's rate limiter attaches to. Typed as the
     * union of `RATE_BUCKETS` keys rather than `string`: the boot-time gate in
     * that plugin only fires for routes registered in THAT boot, and eleven
     * route groups are conditionally registered, so a typo in one of them
     * would otherwise stay invisible until the feature is enabled.
     */
    rateLimitBucket?: RateLimitBucket;
    /**
     * The CSRF opt-out. `exempt` skips the CSRF check in `security/csrf.ts`
     * — for cookie-authenticated callers that are structurally incapable of
     * carrying a token, and that carry a stronger control instead. Exactly one
     * route uses it: `POST /desktop/backup`, whose caller is the Electron main
     * process and whose substitute gate is a loopback socket peer plus
     * `system:settings:manage`.
     */
    csrf?: 'exempt' | 'form' | 'origin';
  }
}

export const authRoutes: FastifyPluginAsyncZod = async (app) => {
  // For the instance's own people, not the public: kept while the public pages are hidden (`security/route-audience.ts`).
  tagRoutes(app, 'staff');
  /** Non-null under requireMeta — the preHandler 503s before handlers run. */
  const ctx = (): AuthContext => {
    if (app.authContext === null) {
      throw new AppError(503, 'META_NOT_CONFIGURED', 'No meta store is configured.');
    }
    return app.authContext;
  };

  /*
   * THE SECOND COUNTER ON A SIGN-IN: five tries for one name from one address.
   * The route's own bucket is the ceiling for the address, so a room of people
   * on one network all get in, and neither alone lets passwords be guessed.
   */
  const countName =
    typeof app.createRateLimit === 'function'
      ? app.createRateLimit({
          max: () => RATE_BUCKETS['auth-login'].max * rateLimitScale(ctx().env).scale,
          timeWindow: RATE_BUCKETS['auth-login'].timeWindowMs,
          keyGenerator: (request) => {
            const typed = (request.body as { email?: unknown } | undefined)?.email;
            return `auth-login-name:${request.ip}:${createHash('sha256').update(signInKey(typeof typed === 'string' ? typed : '')).digest('base64url')}`;
          },
        })
      : null;
  // Asked by hand: the plugin runs only one of its own handlers per request, and the route's bucket is that one.
  const perNameOnAddress = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    if (countName === null) return;
    const count = await countName(request);
    if (count.isAllowed || !count.isExceeded) return;
    void reply.header('x-ratelimit-limit', count.max).header('x-ratelimit-remaining', 0).header('x-ratelimit-reset', count.ttlInSeconds).header('retry-after', count.ttlInSeconds);
    throw new RateLimitedError(`Too many requests. Try again in ${String(count.ttlInSeconds)} seconds.`, {
      bucket: RATE_LIMIT_BUCKETS.loginIp,
      limit: count.max,
      resetAt: new Date(Date.now() + count.ttl).toISOString(),
    });
  };

  /** A link that is genuine and unused is counted by itself; anything else, however it is spelt, by its address. */
  const genuineLink = async (request: FastifyRequest): Promise<string | null> => {
    const token = (request.body as { token?: unknown } | undefined)?.token;
    if (typeof token !== 'string') return null;
    const hash = hashToken(canonicalResetToken(token));
    return (await passwordResetsRepo(ctx().meta).findValidByTokenHash(hash)) === null ? null : hash;
  };

  app.post(
    '/auth/login',
    {
      preHandler: [app.requireMeta, perNameOnAddress],
      // Its authority is the password in the body, never a session already in the browser.
      config: { rateLimitBucket: RATE_LIMIT_BUCKETS.loginIp, csrf: 'origin' },
      schema: {
        body: authLoginBody,
        response: { 200: authLoginReply, 202: authLoginChallengeReply },
      },
    },
    async (request, reply) => loginHandler(ctx(), request, reply, request.body),
  );

  // Open before anybody has signed in, and kept while the public pages are hidden: the sign-in form depends on it.
  app.get(
    '/auth/sign-in-options',
    {
      preHandler: [app.requireMeta],
      config: { rateLimitBucket: 'api' },
      schema: { response: { 200: authSignInOptionsReply } },
    },
    async () => {
      const { meta } = ctx();
      // A code is offered where an app can print a slip: one with staff accounts of its own.
      const apps = await manifestsRepo(meta, { encrypt: (value) => value, decrypt: (value) => value }).list('app');
      return { names: await usersRepo(meta).hasSignInNames(), codes: apps.some((one) => (one.document as { staffAccounts?: unknown } | null)?.staffAccounts !== undefined) };
    },
  );

  app.post(
    '/auth/2fa/verify',
    {
      preHandler: [app.requireMeta],
      // The second half of a sign-in: its authority is the challenge in the body.
      config: { rateLimitBucket: RATE_LIMIT_BUCKETS.login, csrf: 'origin' },
      schema: { body: auth2faVerifyBody, response: { 200: authLoginReply } },
    },
    async (request, reply) => verify2faHandler(ctx(), request, reply, request.body),
  );

  app.post(
    '/auth/logout',
    {
      preHandler: [app.requireMeta, app.requireAuth],
      schema: { response: { 200: okReply } },
    },
    async (request, reply) => logoutHandler(ctx(), request, reply),
  );

  app.get(
    '/auth/session',
    {
      preHandler: [app.requireMeta, app.requireAuth],
      schema: { response: { 200: authSessionReply } },
    },
    async (request) => sessionHandler(ctx(), request),
  );

  // The caller's own devices and credential. Session-bound but NOT
  // RBAC-guarded: every one of them reads or writes the requesting account and
  // nothing else, so there is no grant that could gate them — the session IS
  // the authorization.

  app.get(
    '/auth/sessions',
    {
      preHandler: [app.requireMeta, app.requireAuth],
      schema: { response: { 200: authSessionListReply } },
    },
    async (request) => listSessionsHandler(ctx(), request),
  );

  app.delete(
    '/auth/sessions/:id',
    {
      preHandler: [app.requireMeta, app.requireAuth],
      schema: { params: authSessionRevokeParams, response: { 200: okReply } },
    },
    async (request, reply) => revokeSessionHandler(ctx(), request, reply, request.params),
  );

  app.post(
    '/auth/password/change',
    {
      preHandler: [app.requireMeta, app.requireAuth],
      // Shares the reset bucket: it is the same act (choosing a new password)
      // behind the same argon2 verify, and one budget across both doors is the
      // point of keying buckets by act rather than by route.
      config: { rateLimitBucket: RATE_LIMIT_BUCKETS.reset },
      schema: { body: authPasswordChangeBody, response: { 200: okReply } },
    },
    async (request, reply) => changePasswordHandler(ctx(), request, reply, request.body),
  );

  app.post(
    '/auth/password/forgot',
    {
      preHandler: [app.requireMeta],
      config: { rateLimitBucket: RATE_LIMIT_BUCKETS.forgot, csrf: 'origin' },
      schema: { body: authForgotBody, response: { 200: okReply } },
    },
    async (request) => forgotPasswordHandler(ctx(), request, request.body),
  );

  app.post(
    '/auth/password/reset',
    {
      preHandler: [app.requireMeta],
      // The token CONSUME side: single-use + 30-min TTL bounds a
      // token's lifetime, this bounds how fast one can be guessed within it.
      // The token is the authority: an invitation opened where somebody else
      // is signed in sets the invitee's password, and asks that session nothing.
      config: { rateLimitBucket: RATE_LIMIT_BUCKETS.reset, rateLimitHook: 'preHandler', rateLimitSubject: genuineLink, csrf: 'origin' },
      schema: { body: authResetBody, response: { 200: okReply } },
    },
    async (request) => resetPasswordHandler(ctx(), request, request.body),
  );

  app.post(
    '/auth/2fa/enroll',
    {
      preHandler: [app.requireMeta, app.requireAuth],
      // It checks the password: counted per address, as the other password doors are.
      config: { rateLimitBucket: RATE_LIMIT_BUCKETS.secondFactor },
      schema: { body: auth2faEnrollBody, response: { 200: auth2faEnrollReply } },
    },
    async (request) => enroll2faHandler(ctx(), request, request.body),
  );

  app.post(
    '/auth/2fa/activate',
    {
      preHandler: [app.requireMeta, app.requireAuth],
      schema: { body: auth2faActivateBody, response: { 200: auth2faActivateReply } },
    },
    async (request) => activate2faHandler(ctx(), request, request.body),
  );

  app.post(
    '/auth/2fa/disable',
    {
      preHandler: [app.requireMeta, app.requireAuth],
      config: { rateLimitBucket: RATE_LIMIT_BUCKETS.secondFactor },
      schema: { body: auth2faDisableBody, response: { 200: okReply } },
    },
    async (request) => disable2faHandler(ctx(), request, request.body),
  );
};
