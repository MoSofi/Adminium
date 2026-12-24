// SPDX-License-Identifier: MIT
/**
 * `auth` plugin: resolves the signed `adminium_session` cookie (or an
 * `Authorization: Bearer adm_…` API key — stub for the key-management
 * routes) to a principal on every request and decorates `request.user` /
 * `request.session` / `request.apiKey`.
 *
 * Exposes:
 * - `app.authContext` — meta handle + derived keys + delivery hooks, `null`
 *   when the server boots without a meta DB (wave-1 compatible);
 * - `app.requireMeta` — preHandler: 503 META_NOT_CONFIGURED without meta;
 * - `app.requireAuth` — preHandler: 401 UNAUTHENTICATED (no/invalid/revoked
 *   token) or 401 SESSION_EXPIRED (session existed but idle/absolute timed out).
 */
import fp from 'fastify-plugin';
import type { FastifyReply, FastifyRequest } from 'fastify';
import {
  apiKeysRepo,
  sessionsRepo,
  usersRepo,
  type ApiKey,
  type MetaDb,
  type Session,
  type User,
} from '@adminium/meta';

import type { Env } from '../config/env.js';
import { AppError, UnauthorizedError } from '../errors.js';
import {
  hashToken,
  readSessionCookie,
  resolveSessionByToken,
  sessionTouchInterval,
} from '../auth/sessions.js';
import { totpEncryptionKey } from '../auth/totp.js';
import { sessionBelongsHere } from '../designer/live-preview.js';
import { forgetKeeper, heldToCaller } from '../offline/owner.js';
import { API_KEY_PREFIX } from '../rbac/api-keys.js';
import { signedInGuard } from '../security/route-audience.js';

/** The API key a request carries, right or wrong; null for one that carries none. With one, the session cookie beside it is not read. */
function keyOf(request: FastifyRequest): string | null {
  const authorization = request.headers.authorization;
  if (typeof authorization !== 'string' || !authorization.startsWith('Bearer ')) return null;
  const bearer = authorization.slice('Bearer '.length).trim();
  return bearer.startsWith(API_KEY_PREFIX) ? bearer : null;
}

/** Payload handed to the reset-delivery hook (email transport lands later). */
export interface PasswordResetDelivery {
  userId: string;
  email: string;
  /** Plaintext single-use token — never stored, never logged. */
  token: string;
  expiresAt: number;
}

/** A link for a new sign-in address, to the address it would become (the plaintext token, once). */
export interface EmailChangeDelivery {
  userId: string;
  email: string;
  token: string;
  expiresAt: number;
}

export interface AuthContext {
  meta: MetaDb;
  env: Env;
  /** HKDF-derived AES key for TOTP secrets at rest. */
  totpKey: Buffer;
  /** Test/email hook: receives plaintext reset tokens on `password/forgot`. */
  deliverResetToken: ((delivery: PasswordResetDelivery) => void) | undefined;
  /** Test/embedder hook: receives the plaintext link token of a new sign-in address. */
  deliverEmailChangeToken: ((delivery: EmailChangeDelivery) => void) | undefined;
}

export interface AuthPluginOptions {
  env: Env;
  metaDb?: MetaDb | null | undefined;
  deliverResetToken?: ((delivery: PasswordResetDelivery) => void) | undefined;
  deliverEmailChangeToken?: ((delivery: EmailChangeDelivery) => void) | undefined;
}

/*
 * The API-key prefix is `adm_sk_`, IMPORTED from `rbac/api-keys.ts` rather than
 * redeclared here.
 *
 * This file used to carry its own looser copy — `const API_KEY_PREFIX = 'adm_'`
 * — which drifted from the real one and cost two things. First, ANY bearer
 * beginning `adm_` bought an unconditional `adminium_api_keys` lookup, in an
 * instance `onRequest` hook that runs BEFORE route-level rate limiting: an
 * unauthenticated caller could spend the meta store a query at a time with
 * `adm_x`. Second, and the reason it blocks this wave, an `adm_pub_` token
 * would fall into this branch and be resolved against the wrong table —
 * defeating the property that makes a publishable key inert everywhere else,
 * which is the whole basis of the off switch.
 *
 * One constant, one meaning. `parseBearerApiKey` gates on the same import.
 */

declare module 'fastify' {
  interface FastifyRequest {
    /** Active-session user; `null` for anonymous or API-key principals. */
    user: User | null;
    /** The resolved live session row backing `user`. */
    session: Session | null;
    /** API-key principal (bearer) — RBAC wiring is the rbac plugin's. */
    apiKey: ApiKey | null;
    /** True when a session token was presented but timed out. */
    sessionExpired: boolean;
  }
  interface FastifyInstance {
    authContext: AuthContext | null;
    requireMeta: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    requireAuth: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

export const authPlugin = fp<AuthPluginOptions>(
  async (app, opts) => {
    const meta = opts.metaDb ?? null;
    const context: AuthContext | null =
      meta === null
        ? null
        : {
            meta,
            env: opts.env,
            totpKey: totpEncryptionKey(opts.env.ADMINIUM_SECRET),
            deliverResetToken: opts.deliverResetToken,
            deliverEmailChangeToken: opts.deliverEmailChangeToken,
          };

    app.decorate('authContext', context);
    app.decorateRequest('user', null);
    app.decorateRequest('session', null);
    app.decorateRequest('apiKey', null);
    app.decorateRequest('sessionExpired', false);

    app.decorate('requireMeta', async () => {
      if (context === null) {
        throw new AppError(
          503,
          'META_NOT_CONFIGURED',
          'No meta store is configured — authentication is unavailable.',
        );
      }
    });

    app.decorate(
      'requireAuth',
      signedInGuard(async (request: FastifyRequest) => {
        if (request.user !== null && request.session !== null) return;
        if (request.sessionExpired) throw new UnauthorizedError('SESSION_EXPIRED');
        throw new UnauthorizedError('UNAUTHENTICATED');
      }),
    );

    if (context === null) return;

    app.addHook('onRequest', async (request, reply) => {
      const now = Date.now();

      // API-key bearer stub: resolves the principal; RBAC comes later.
      const carried = keyOf(request);
      if (carried !== null) {
        const key = await apiKeysRepo(context.meta).findValidByTokenHash(hashToken(carried), now);
        // Its `last_used_at` is the rbac hook's to write, at most once a minute (`plugins/rbac.ts`), with this row.
        if (key !== null) request.apiKey = key;
        return;
      }

      const token = readSessionCookie(request);
      if (token === null) return;

      const resolution = await resolveSessionByToken(context.meta, token, now);
      if (resolution.state === 'expired') {
        request.sessionExpired = true;
        return;
      }
      if (resolution.state !== 'active') return;

      const user = await usersRepo(context.meta).findById(resolution.session.userId);
      if (user === null || user.status !== 'active') return;
      // The preview's address signs in the preview user and nobody else, and that user is signed in nowhere else.
      if (!sessionBelongsHere(app.hasDecorator('livePreview') ? app.livePreview : null, request, user)) return;

      request.user = user;
      request.session = resolution.session;
      // What this browser keeps is for the person it was named for (`offline/owner.ts`): not them any more, and the name goes.
      forgetKeeper(reply, request, user.id);
      await heldToCaller(context.meta, request);
      // Sliding idle window: throttled by the repo, to a minute or less where the session's own limit is short.
      await sessionsRepo(context.meta).touch(resolution.session.id, now, sessionTouchInterval(resolution.session));
    });

    app.addHook('onSend', async (request, reply) => {
      // A wrong key says nothing of who is signed in beside it: that session was not read.
      if (request.user === null && keyOf(request) === null && reply.statusCode === 401) forgetKeeper(reply, request);
    });
  },
  { name: 'adminium-auth', fastify: '5.x', dependencies: ['adminium-core'] },
);
