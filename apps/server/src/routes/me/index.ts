// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `me` routes, mounted under /api/v1 by app.ts: GET/PATCH /me (profile)
 * and GET/PATCH /me/prefs (preference axes). All of them require a live
 * session and a configured meta store.
 */
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { AppError } from '../../errors.js';
import type { AuthContext } from '../../plugins/auth.js';
import {
  confirmEmailChangeHandler,
  dismissSignInIssuedHandler,
  getMeHandler,
  getMePrefsHandler,
  patchMeHandler,
  patchMePrefsHandler,
} from './handlers.js';
import { meEmailConfirmBody, meGetReply, mePatchBody, mePatchReply, mePrefsPatchBody, mePrefsReply, meReply } from './schema.js';
import { okReply } from '../auth/schema.js';

export const meRoutes: FastifyPluginAsyncZod = async (app) => {
  const ctx = (): AuthContext => {
    if (app.authContext === null) {
      throw new AppError(503, 'META_NOT_CONFIGURED', 'No meta store is configured.');
    }
    return app.authContext;
  };

  const guarded = { preHandler: [app.requireMeta, app.requireAuth] };

  app.get(
    '/me',
    { ...guarded, schema: { response: { 200: meGetReply } } },
    async (request) => getMeHandler(ctx(), request),
  );

  // "HR issued a sign-in for you": the person has seen it (`auth/sign-in-issued.ts`).
  app.post(
    '/me/sign-in-issued/dismiss',
    { ...guarded, schema: { response: { 200: okReply } } },
    async (request) => dismissSignInIssuedHandler(ctx(), request),
  );

  app.patch(
    '/me',
    { ...guarded, schema: { body: mePatchBody, response: { 200: mePatchReply } } },
    async (request) => patchMeHandler(ctx(), request, request.body),
  );

  // The link mailed to a new address, opened by the account that asked for it.
  app.post(
    '/me/email/confirm',
    { ...guarded, schema: { body: meEmailConfirmBody, response: { 200: meReply } } },
    async (request) => confirmEmailChangeHandler(ctx(), request, request.body),
  );

  app.get(
    '/me/prefs',
    { ...guarded, schema: { response: { 200: mePrefsReply } } },
    async (request) => getMePrefsHandler(ctx(), request),
  );

  app.patch(
    '/me/prefs',
    { ...guarded, schema: { body: mePrefsPatchBody, response: { 200: mePrefsReply } } },
    async (request) => patchMePrefsHandler(ctx(), request, request.body),
  );
};
