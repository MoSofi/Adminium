// SPDX-License-Identifier: AGPL-3.0-only
/**
 * AN APP'S PEOPLE DOOR: how its HR invites and stops ordinary staff without
 * holding `users.manage`.
 *
 * Every route needs a signed-in person (an API key is refused), resolves the
 * install first, and then asks `people:<grantKey>:manage` of THAT install, so
 * holding one install's grant opens no other. Somebody without it learns
 * nothing of the app. A person's row is read through the caller's own row limits.
 */
import { manifestsRepo, usersRepo, type InstalledManifest, type MetaDb } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { audited } from '../../audit/coverage.js';
import { rowLimitContextOf } from '../../crud/row-limit-context.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../../errors.js';
import { grantKeyOf, resolveInstall, selectorOf, splitInstallKey } from '../../installs/resolve.js';
import { peopleDoorOf, type PeopleDoor } from '../../people-accounts/guard.js';
import { accessStates, invitePeople, issueSignInLink, personTableOf, suspendPerson, type PersonTable } from '../../people-accounts/service.js';
import { claimOwnRow, confirmPersonLink, type ClaimDeps } from '../../people-accounts/links.js';
import type { StopAuditEntry } from '../../rbac/stop-account.js';
import { appPeoplePermission } from '../../rbac/permissions.js';
import { queueInviteMail, queueIssuedMail, queuePersonLinkMail } from '../users/invite.js';

/** An app's key, with a later install's slug: `hr~kiln`. */
const doorKey = z.string().regex(/^[a-z][a-z0-9-]{1,79}(~[a-z0-9][a-z0-9-]{0,39})?$/, 'an app key');
const doorParams = z.object({ key: doorKey });

const accessQuery = z.object({ rows: z.string().min(1).max(8192) }).strict();
const accessReply = z.object({
  people: z.array(
    z.object({
      row: z.string(),
      state: z.enum(['none', 'invited', 'active', 'suspended']),
      signInName: z.string().nullable(),
      linkLive: z.boolean(),
      linkExpiresAt: z.number().nullable(),
      mayIssue: z.boolean(),
      why: z.string().optional(),
    }),
  ),
});

const MAX_ROWS = 100;

/** Deliberately no role: the server picks it from the person's start date. */
const inviteBody = z
  .object({
    rows: z
      .array(
        z
          .object({
            row: z.string().min(1).max(200),
            signInName: z.string().min(1).max(64).optional(),
            deliver: z.enum(['mail', 'slip']).optional(),
            rehireOf: z.string().min(1).max(200).optional(),
          })
          .strict(),
      )
      .min(1)
      .max(MAX_ROWS),
  })
  .strict();
const claimBody = z.object({ name: z.string().trim().min(1).max(200).optional() }).strict();
const confirmBody = z.object({ token: z.string().min(1).max(256) }).strict();
const confirmReply = z.object({ row: z.string() });
const rowParams = z.object({ key: doorKey, row: z.string().min(1).max(200) });
const suspendReply = z.object({ state: z.enum(['none', 'invited', 'active', 'suspended']) });
const linkBody = z.object({ deliver: z.enum(['mail', 'slip']) }).strict();
const linkReply = z.object({
  emailSent: z.boolean(),
  slip: z.object({ token: z.string(), short: z.string().nullable(), expiresAt: z.number() }).optional(),
});
const inviteReply = z.object({
  results: z.array(
    z.object({
      row: z.string(),
      outcome: z.enum(['invited', 'confirm-sent', 'refused']),
      reason: z.string().optional(),
      suggestion: z.string().optional(),
      userId: z.string().optional(),
      emailSent: z.boolean().optional(),
      slip: z.object({ token: z.string(), short: z.string().nullable(), expiresAt: z.number() }).optional(),
    }),
  ),
});

export function peopleAccountsRoutes(deps: ClaimDeps): FastifyPluginAsyncZod {
  return async (app) => {
    const manifests = manifestsRepo(deps.meta, { encrypt: (value) => value, decrypt: (value) => value });
    const actorOf = (request: FastifyRequest): string => (request.user as { id: string }).id;

    /** The install first, then that install's grant. Somebody with no grant learns nothing of the app. */
    async function doorFor(request: FastifyRequest, key: string): Promise<{ door: PeopleDoor; person: PersonTable }> {
      const refuse = () => new ForbiddenError('You do not have the required permission.', 'FORBIDDEN', { reason: 'NO_PEOPLE_ACCESS', appKey: key });
      const may = (grantKey: string): Promise<boolean> => request.can(appPeoplePermission(grantKey));
      let found: InstalledManifest | null;
      try {
        found = await resolveInstall(manifests, splitInstallKey(key).key, selectorOf(request, key), { kind: 'app', reaches: (one) => may(grantKeyOf(one.row)), unreached: refuse });
      } catch (error) {
        if (error instanceof ConflictError || error instanceof ForbiddenError) throw error;
        throw refuse();
      }
      if (found === null || !(await may(grantKeyOf(found.row)))) throw refuse();
      const door = peopleDoorOf(found);
      if (door === null) throw new NotFoundError('This app keeps no staff accounts.');
      const person = await personTableOf(deps, door);
      if (person === null) throw new NotFoundError('This app\'s table of people is not there.');
      // The grant says what the door does; reading the person's row is the table's own right.
      if (!(await request.can(`table:${person.connectionId}:${person.table.id}:read`))) throw refuse();
      return { door, person };
    }

    app.get(
      '/apps/:key/people/access',
      {
        onRequest: app.requireAuth,
        config: { audience: 'staff', rateLimitBucket: 'people-door' },
        schema: { params: doorParams, querystring: accessQuery, response: { 200: accessReply } },
      },
      async (request) => {
        const { door, person } = await doorFor(request, request.params.key);
        const keys = request.query.rows.split(',').map((one) => one.trim()).filter((one) => one !== '').slice(0, MAX_ROWS);
        const rows = await rowLimitContextOf(deps.meta, await app.rbac.resolve(request), person.connectionId, person.view.model);
        return { people: await accessStates(deps, door, person, rows, actorOf(request), keys) };
      },
    );

    app.post(
      '/apps/:key/people/invite',
      {
        onRequest: app.requireAuth,
        config: { audience: 'staff', rateLimitBucket: 'people-door', audit: audited('rbac') },
        schema: { params: doorParams, body: inviteBody, response: { 200: inviteReply } },
      },
      async (request, reply) => {
        const { door, person } = await doorFor(request, request.params.key);
        const rows = await rowLimitContextOf(deps.meta, await app.rbac.resolve(request), person.connectionId, person.view.model);
        const actorId = actorOf(request);
        const secret = app.authContext?.env.ADMINIUM_SECRET;
        const results = await invitePeople(deps, {
          door,
          person,
          rows,
          actorId,
          mail: (user, invite) => queueInviteMail({ meta: deps.meta, ...(secret === undefined ? {} : { secret }) }, request, user, invite, actorId),
          mailConfirm: (user, token, expiresAt) => queuePersonLinkMail({ meta: deps.meta, ...(secret === undefined ? {} : { secret }) }, request, user, token, expiresAt),
          audit: (entry) => app.rbac.audit(request, entry),
        }, request.body.rows, app.rbac.now());
        // A reply may carry a working sign-in link.
        void reply.header('cache-control', 'no-store');
        return { results };
      },
    );

    app.post(
      '/apps/:key/people/claim-me',
      {
        onRequest: app.requireAuth,
        config: { audience: 'staff', rateLimitBucket: 'people-door', audit: audited('rbac') },
        schema: { params: doorParams, body: claimBody, response: { 200: confirmReply } },
      },
      async (request) => {
        const { door, person } = await doorFor(request, request.params.key);
        // Not the door's grant: HR holds that, and could then take an unlinked colleague's row.
        if ((await app.rbac.resolve(request)).superAdmin !== true) throw new ForbiddenError('Only a Super Admin can claim their own row.', 'FORBIDDEN', { reason: 'NOT_SUPER_ADMIN' });
        const user = await usersRepo(deps.meta).findById(actorOf(request));
        if (user === null) throw new NotFoundError('This account is not here.');
        const out = await claimOwnRow(deps, door, person, user, request.body.name, app.rbac.now());
        await app.rbac.audit(request, { category: 'rbac', action: 'user.person_link.claim', changes: { after: { userId: user.id, table: person.table.id, row: out.row } } });
        return out;
      },
    );

    app.post(
      '/me/person-link/confirm',
      {
        onRequest: app.requireAuth,
        config: { audience: 'staff', rateLimitBucket: 'people-door', audit: audited('rbac') },
        schema: { body: confirmBody, response: { 200: confirmReply } },
      },
      async (request) => {
        const user = await usersRepo(deps.meta).findById(actorOf(request));
        if (user === null) throw new NotFoundError('This account is not here.');
        const out = await confirmPersonLink(deps, user, request.body.token, app.rbac.now());
        await app.rbac.audit(request, { category: 'rbac', action: 'user.person_link.confirm', changes: { after: { userId: user.id, row: out.row } } });
        return out;
      },
    );

    /** What suspending and issuing a link share: who, on what, and how what is open closes. */
    async function actContext(request: FastifyRequest, key: string) {
      const { door, person } = await doorFor(request, key);
      const rows = await rowLimitContextOf(deps.meta, await app.rbac.resolve(request), person.connectionId, person.view.model);
      const decorated = app as unknown as {
        closeUserConnections?: (id: string) => number;
        connectionsLeavingWith?: (who: { id: string; email: string }) => Promise<() => Promise<void>>;
      };
      return {
        door,
        person,
        rows,
        actorId: actorOf(request),
        closeConnections: (userId: string) => void decorated.closeUserConnections?.(userId),
        connectionsLeavingWith: decorated.connectionsLeavingWith === undefined ? undefined : (who: { id: string; email: string }) => decorated.connectionsLeavingWith!(who),
        audit: (entry: StopAuditEntry, on?: MetaDb) => app.rbac.audit(request, entry, on),
      };
    }

    app.post(
      '/apps/:key/people/:row/suspend',
      {
        onRequest: app.requireAuth,
        config: { audience: 'staff', rateLimitBucket: 'people-door', audit: audited('rbac') },
        schema: { params: rowParams, response: { 200: suspendReply } },
      },
      async (request) => suspendPerson(deps, await actContext(request, request.params.key), request.params.row, app.rbac.now()),
    );

    app.post(
      '/apps/:key/people/:row/sign-in-link',
      {
        onRequest: app.requireAuth,
        config: { audience: 'staff', rateLimitBucket: 'people-door', audit: audited('rbac') },
        schema: { params: rowParams, body: linkBody, response: { 200: linkReply } },
      },
      async (request, reply) => {
        const ctx = await actContext(request, request.params.key);
        const secret = app.authContext?.env.ADMINIUM_SECRET;
        const mailDeps = { meta: deps.meta, ...(secret === undefined ? {} : { secret }) };
        const out = await issueSignInLink(deps, {
          ...ctx,
          mailInvite: (user, invite) => queueInviteMail(mailDeps, request, user, invite, ctx.actorId),
          mailIssued: (user, link) => queueIssuedMail(mailDeps, request, user, link),
        }, request.params.row, request.body.deliver, app.rbac.now());
        void reply.header('cache-control', 'no-store');
        return out;
      },
    );
  };
}
