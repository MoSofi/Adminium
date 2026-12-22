// SPDX-License-Identifier: MIT
/**
 * `rbac` plugin: decorates
 *
 * - `request.can(permission)` — lazy, per-request-cached allow/deny against
 *   the resolved permission set (union of role grants; super-admin bypass;
 *   deny-by-default),
 * - `app.rbac.require(permission)` — route `preHandler` that throws
 *   `ForbiddenError` with the missing permission in `details` and writes an
 *   `rbac`-category `permission.denied` audit entry,
 * - `app.rbac.audit(request, entry)` — actor/ip/ua/request-id-stamped audit
 *   append for the mutating routes in this wave,
 * - the API-key request-auth path: `Authorization: Bearer adm_sk_…` →
 * hashed lookup → `request.apiKeyPrincipal` acting with the key's role,
 *   with a throttled `last_used_at` touch.
 *
 * Session users arrive as `request.user` from `plugins/auth.ts`; this plugin
 * only *reads* that decoration (structurally — see rbac/principal.ts).
 */

import type { FastifyReply, FastifyRequest } from 'fastify';
import fp from 'fastify-plugin';
import {
  apiKeysRepo,
  auditRepo,
  usersRepo,
  type AuditEntryInput,
  type MetaDb,
} from '@adminium/meta';

import { ForbiddenError, UnauthorizedError } from '../errors.js';
import {
  API_KEY_TOUCH_INTERVAL_MS,
  hashApiKey,
  parseBearerApiKey,
} from '../rbac/api-keys.js';
import { demoWithholds } from '../demo/rights.js';
import { parsePermission } from '../rbac/permissions.js';
import { signedInGuard } from '../security/route-audience.js';
import { getPrincipal, type ApiKeyPrincipal } from '../rbac/principal.js';
import {
  permissionSetAllows,
  resolvePermissionSet,
  type PermissionSet,
} from '../rbac/resolver.js';
import { scrubUrlForLog } from '../log-scrub.js';

/** Audit fields the caller provides; actor/ip/ua/request-id come from the request. */
export type RequestAuditInput = Omit<
  AuditEntryInput,
  'actorKind' | 'actorId' | 'actorLabel' | 'ip' | 'userAgent' | 'requestId'
>;

export interface RbacDecoration {
  meta: MetaDb;
  /** Route guard: 401 without a principal, 403 (+ audit) without the grant. */
  require(permission: string): (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  /** Resolve (and per-request cache) the acting principal's permission set. */
  resolve(request: FastifyRequest): Promise<PermissionSet>;
  /** Append an audit entry stamped with the request's actor + transport info. */
  audit(request: FastifyRequest, entry: RequestAuditInput, on?: MetaDb): Promise<void>;
  now(): number;
}

declare module 'fastify' {
  interface FastifyInstance {
    rbac: RbacDecoration;
  }
  interface FastifyRequest {
    /** Set by the rbac plugin when a valid `adm_sk_…` bearer key is presented. */
    apiKeyPrincipal: ApiKeyPrincipal | null;
    /** Allow/deny check against the resolved permission set (cached per request). */
    can(permission: string): Promise<boolean>;
    /** @internal per-request resolution cache — use `request.can()` instead. */
    rbacResolution: PermissionSet | null;
  }
}

export interface RbacPluginOptions {
  meta: MetaDb;
  /** Injectable clock (tests: last-used throttling, key expiry). */
  now?: () => number;
}

export const rbacPlugin = fp<RbacPluginOptions>(
  async (app, opts) => {
    const { meta } = opts;
    // Read through `Date` each time, not held as the function it is at start-up: a test that
    // walks the clock must walk the server's too, or the two disagree about what day it is.
    const now = opts.now ?? ((): number => Date.now());
    const audit = auditRepo(meta);
    const apiKeys = apiKeysRepo(meta);
    const users = usersRepo(meta);

    app.decorateRequest('apiKeyPrincipal', null);
    app.decorateRequest('rbacResolution', null);

    async function resolve(request: FastifyRequest): Promise<PermissionSet> {
      // `!= null` (not `!== null`): routes registered in encapsulation
      // contexts created BEFORE this plugin (e.g. bootstrap, inside
      // buildServer) never get the decorator default, so the property reads
      // `undefined` there — which must mean "not resolved yet", not a cache hit.
      if (request.rbacResolution != null) return request.rbacResolution;
      const principal = getPrincipal(request);
      if (principal === null) {
        throw new UnauthorizedError();
      }
      const held = await resolvePermissionSet(meta, principal);
      const set = !app.hasDecorator('trialPolicy') || app.trialPolicy.allows('setupWrites').allowed ? held : { ...held, withholds: demoWithholds };
      request.rbacResolution = set;
      return set;
    }

    app.decorateRequest('can', async function can(this: FastifyRequest, permission: string) {
      if (getPrincipal(this) === null) return false;
      return permissionSetAllows(await resolve(this), permission);
    });

    /** `on`: the transaction this entry stands or falls with; absent, the store itself. */
    async function auditFromRequest(request: FastifyRequest, entry: RequestAuditInput, on?: MetaDb): Promise<void> {
      const principal = getPrincipal(request);
      // A write confirmed in a conversation with the assistant says so: the request came through
      // the assistant's door, which set this only after its ticket was found and matched.
      const via = request.assistantVia;
      // Somebody who only uses an app's screens: the entry says what they did, not from where.
      const screensOnly = principal !== null && principal.kind === 'user' && (await resolve(request).then((set) => set.screensOnly !== null, () => false));
      await (on === undefined ? audit : auditRepo(on)).append(
        {
          ...entry,
          ...(via === null || via === undefined ? {} : { changes: { ...(entry.changes ?? {}), via: { assistant: { sessionId: via.sessionId, turnId: via.turnId } } } }),
          actorKind: principal?.kind ?? 'system',
          actorId: principal?.id ?? null,
          actorLabel: principal?.label ?? 'Adminium',
          ip: screensOnly ? null : (request.ip ?? null),
          userAgent: screensOnly ? null : typeof request.headers['user-agent'] === 'string' ? request.headers['user-agent'] : null,
          requestId: request.id,
        },
        now(),
      );
    }

    function require(permission: string) {
      if (parsePermission(permission) === null) {
        // Fail at registration time, not per-request: a guard on a permission
        // outside the grammar is a programming error, not a client 403.
        throw new Error(`rbac.require(): invalid permission ${JSON.stringify(permission)}`);
      }
      return signedInGuard(async (request: FastifyRequest): Promise<void> => {
        const set = await resolve(request); // throws 401 when unauthenticated
        if (permissionSetAllows(set, permission)) return;
        await auditFromRequest(request, {
          category: 'rbac',
          action: 'permission.denied',
          changes: { after: { permission, method: request.method, url: scrubUrlForLog(request.url) } },
        });
        throw new ForbiddenError('You do not have the required permission.', 'FORBIDDEN', {
          permission,
        });
      });
    }

    app.decorate('rbac', { meta, require, resolve, audit: auditFromRequest, now });

    // API-key request-auth path: only engages for Bearer adm_sk_*
    // cookie sessions and other bearer schemes pass through untouched.
    app.addHook('onRequest', async (request) => {
      const key = parseBearerApiKey(request.headers.authorization);
      if (key === null) return;
      const at = now();
      const hash = hashApiKey(key);
      // The auth plugin read this very key already on this request: its row is used again, never looked up twice.
      const known = request.apiKey;
      const row =
        known !== null && known !== undefined && known.tokenHash === hash && known.revokedAt === null && (known.expiresAt === null || known.expiresAt > at)
          ? known
          : await apiKeys.findValidByTokenHash(hash, at);
      if (row === null) {
        throw new UnauthorizedError('UNAUTHENTICATED', 'Invalid, expired, or revoked API key.');
      }
      // A stop revokes the keys, and a date passing is no stop: until the leaving run has been, the maker's end date answers.
      if (row.createdBy !== null) {
        const maker = await users.findById(row.createdBy);
        if (maker !== null && maker.status !== 'active' && maker.accessEndsAt !== null) {
          throw new UnauthorizedError('UNAUTHENTICATED', 'Invalid, expired, or revoked API key.');
        }
      }
      request.apiKeyPrincipal = { kind: 'api-key', id: row.id, label: row.name, roleId: row.roleId, madeBy: row.createdBy };
      if (row.lastUsedAt === null || at - row.lastUsedAt >= API_KEY_TOUCH_INTERVAL_MS) {
        await apiKeys.touchLastUsed(row.id, at);
      }
    });
  },
  { name: 'adminium-rbac', fastify: '5.x' },
);
