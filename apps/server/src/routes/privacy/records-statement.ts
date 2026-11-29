// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `GET /apps/:key/records-statement`: what an app records, who can read it
 * and for how long, worked out when it is asked (`privacy/records-statement.ts`).
 *
 * It is the app's privacy notice to its own staff, so it is theirs to read:
 * anyone signed in who holds a role of THAT install (its screens' people,
 * screens-only included), its HR (`people:<install>:manage`), a Record keeper
 * or privacy manager, and the Super Admin. Anyone else learns nothing of the
 * app. A person reads it, never an API key. It carries no row of the app's
 * database, so it is safe for every one of them.
 */
import { BARE_SLUG, manifestsRepo, rolesRepo, type CredentialCrypto, type InstalledManifest, type MetaDb } from '@adminium/meta';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { auditExempt } from '../../audit/coverage.js';
import { ConflictError, ForbiddenError, NotFoundError, UnauthorizedError } from '../../errors.js';
import { grantKeyOf, resolveInstall, selectorOf, splitInstallKey } from '../../installs/resolve.js';
import { recordsStatement, statementLocale } from '../../privacy/records-statement.js';
import { PERMISSIONS, appPeoplePermission } from '../../rbac/permissions.js';
import { doorKey } from '../people-accounts/door.js';

const params = z.object({ key: doorKey });
const query = z.object({ locale: z.string().regex(/^[A-Za-z]{2,3}([-_][A-Za-z0-9]{2,8}){0,2}$/).optional(), connectionId: z.string().min(1).max(64).optional() });

const period = z.object({ n: z.number(), unit: z.enum(['hours', 'days', 'months', 'years']) });
const reader = z.object({ role: z.string(), name: z.string() });
const statementReply = z.object({
  data: z.object({
    app: z.string(),
    installId: z.string(),
    connectionId: z.string(),
    name: z.string(),
    locale: z.string(),
    at: z.number(),
    classes: z.array(
      z.object({
        key: z.string(),
        label: z.string(),
        what: z.string().nullable(),
        tables: z.array(z.string()),
        keep: period,
        changed: z.boolean(),
        then: z.enum(['delete', 'empty', 'bundle']),
        law: z.string().nullable(),
        words: z.object({ keep: z.string(), then: z.string(), law: z.string().nullable() }),
      }),
    ),
    tables: z.array(
      z.object({
        ref: z.string(),
        label: z.string(),
        class: z.string().nullable(),
        named: z.boolean(),
        logged: z.boolean(),
        private: z.boolean(),
        readers: z.array(reader.extend({ rows: z.enum(['all', 'own', 'team', 'some']), columns: z.enum(['all', 'some']) })),
        words: z.object({ readers: z.string(), keep: z.string(), notes: z.array(z.string()) }),
      }),
    ),
    server: z.array(
      z.object({
        key: z.enum(['activity-log', 'read-log', 'sign-ins', 'notifications', 'sessions', 'exports']),
        keep: period,
        untilRead: z.boolean(),
        floor: z.boolean(),
        readers: z.array(reader),
        alsoYou: z.boolean(),
        words: z.object({ what: z.string(), keep: z.string(), readers: z.string() }),
      }),
    ),
    always: z.array(z.object({ key: z.string(), text: z.string() })),
  }),
});

export interface RecordsStatementDeps {
  meta: MetaDb;
  crypto: CredentialCrypto;
}

export function registerRecordsStatement(app: FastifyInstance, deps: RecordsStatementDeps): void {
  const { meta } = deps;
  const manifests = manifestsRepo(meta, deps.crypto);
  const refuse = (key: string) => new ForbiddenError('You do not have the required permission.', 'FORBIDDEN', { reason: 'NO_STATEMENT_ACCESS', appKey: key });

  /** Whether this person may read the install's statement: one of its people, its HR, record keeping, or the top administrator. */
  async function mayRead(request: FastifyRequest, userId: string, install: InstalledManifest): Promise<boolean> {
    if ((await app.rbac.resolve(request)).superAdmin) return true;
    if ((await request.can(PERMISSIONS.privacyRecords)) || (await request.can(PERMISSIONS.privacyManage))) return true;
    if (await request.can(appPeoplePermission(grantKeyOf(install.row)))) return true;
    const bare = install.row.instanceSlug === BARE_SLUG;
    return (await rolesRepo(meta).rolesForUser(userId)).some((role) => role.manifestId === install.row.id || (role.manifestId === null && bare && role.appKey === install.row.manifestKey));
  }

  app.withTypeProvider<ZodTypeProvider>().get(
    '/apps/:key/records-statement',
    {
      onRequest: app.requireAuth,
      config: { audience: 'staff', audit: auditExempt('reading what an app records changes nothing') },
      schema: { params, querystring: query, response: { 200: statementReply } },
    },
    async (request) => {
      if (request.apiKeyPrincipal != null) throw new ForbiddenError('This statement is read by a signed-in person, not an API key.', 'FORBIDDEN');
      const userId = (request.user as { id?: string } | undefined)?.id;
      if (userId === undefined) throw new UnauthorizedError();
      const { key } = request.params;
      let install: InstalledManifest | null;
      try {
        install = await resolveInstall(manifests, splitInstallKey(key).key, selectorOf(request, key), { kind: 'app', reaches: (one) => mayRead(request, userId, one), unreached: () => refuse(key) });
      } catch (error) {
        if (error instanceof ConflictError || error instanceof ForbiddenError) throw error;
        throw refuse(key);
      }
      if (install === null || !(await mayRead(request, userId, install))) throw refuse(key);
      if (install.row.connectionId === null) throw new NotFoundError('This app keeps no records on a database.');
      const locale = await statementLocale(meta, userId, request.query.locale);
      return { data: await recordsStatement({ meta, now: () => app.rbac.now() }, install, locale) };
    },
  );
}
