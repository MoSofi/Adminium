// SPDX-License-Identifier: MIT
/**
 * "Texts that may be left from removed people", on "A person's data"
 * (`privacy/maybe-removed.ts` says which they are), and what an add-on may
 * still hold of them (`privacy/copies-left.ts`).
 *
 *   GET  /privacy/texts-left   the rows to look at: each text as it stands, and as it would be after
 *   POST /privacy/texts-left   the chosen ones: `empty` them for good, or `keep` them and take them off the list
 *
 * Under the same action as erasing a person, by a signed-in person alone, and
 * within the same reach. Rows of read-logged tables are written to the read
 * log before they are answered. The audit entry says how many, never whose.
 */
import type { MetaDb } from '@adminium/meta';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { audited, auditExempt } from '../../audit/coverage.js';
import { logOpens } from '../../crud/read-log-door.js';
import { ForbiddenError } from '../../errors.js';
import type { CopiesLeftDeps } from '../../privacy/copies-left.js';
import { createMaybeRemoved } from '../../privacy/maybe-removed.js';
import { privacyScopeOf, type AppScope } from '../../privacy/scope.js';
import type { WorkedOutAgainDeps } from '../../privacy/worked-out-again.js';
import { PERMISSIONS } from '../../rbac/permissions.js';

const reply = z.object({
  data: z.object({
    looking: z.boolean(),
    total: z.number(),
    more: z.number(),
    rows: z.array(
      z.object({
        connectionId: z.string(),
        database: z.string(),
        table: z.string(),
        tableLabel: z.string(),
        key: z.string(),
        addOn: z.string().nullable(),
        whole: z.boolean(),
        texts: z.array(z.object({ column: z.string(), label: z.string(), text: z.string(), after: z.string().nullable() })),
      }),
    ),
  }),
});

const body = z
  .object({
    action: z.enum(['empty', 'keep']),
    rows: z.array(z.object({ connectionId: z.string().min(1).max(64), table: z.string().min(1).max(512), key: z.string().min(1).max(2048) }).strict()).min(1).max(50),
  })
  .strict();

export interface MaybeRemovedRoutesDeps {
  meta: MetaDb;
  manager: WorkedOutAgainDeps['manager'];
  letGo: CopiesLeftDeps['letGo'];
  enqueue: CopiesLeftDeps['enqueue'];
  /** Looks for the rows the list had no room for. */
  lookOn?: (() => void) | undefined;
  /** Who may: the preHandler of a person's data. */
  people: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  personOf: (request: FastifyRequest) => string;
}

export function registerMaybeRemoved(instance: FastifyInstance, deps: MaybeRemovedRoutesDeps): void {
  const app = instance.withTypeProvider<ZodTypeProvider>();
  const { meta, people } = deps;
  const texts = createMaybeRemoved({ meta, manager: deps.manager, letGo: deps.letGo, enqueue: deps.enqueue, lookOn: deps.lookOn });
  const scopeOf = async (request: FastifyRequest): Promise<AppScope> => {
    const scope = await privacyScopeOf(meta, deps.personOf(request));
    if (scope === null) throw new ForbiddenError('You do not have the required permission.', 'FORBIDDEN', { permission: PERMISSIONS.privacyPeople });
    return scope.apps;
  };

  app.get('/privacy/texts-left', { preHandler: people, config: { audit: auditExempt('looking at the list changes nothing') }, schema: { response: { 200: reply } } }, async (request) => {
    const { logged, ...data } = await texts.list(await scopeOf(request));
    await logOpens(meta, request, logged);
    return { data };
  });

  app.post(
    '/privacy/texts-left',
    { preHandler: people, config: { audit: audited('rbac'), rateLimitBucket: 'privacy-erase' }, schema: { body, response: { 200: z.object({ data: z.object({ rows: z.number(), kept: z.number() }) }) } } },
    async (request) => {
      const { action, rows } = request.body;
      const done = await texts.decide(await scopeOf(request), action, rows);
      await app.rbac.audit(request, { category: 'data', action: action === 'empty' ? 'privacy.texts-left.empty' : 'privacy.texts-left.keep', changes: { after: { rows: done.rows, ...(done.audit === 0 ? {} : { audit: done.audit }), ...(done.kept === 0 ? {} : { kept: done.kept }) } } });
      return { data: { rows: done.rows, kept: done.kept } };
    },
  );
}
