// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A DESK'S TRUSTED DOOR: another service (adminium.app) opens a request at the
 * desk, with a staff API key (`adm_sk_…`) whose role holds the desk's `intake`
 * right, `desk:<install>:intake`, and nothing else.
 *
 *   POST /desk/:connectionId/:table/requests   a request, for a person the
 *        caller signed in (`proof: "signed-in"`: their customer confirmed, the
 *        request worked at once, its clocks running, the desk's "received" mail
 *        sent, the caller's facts kept as a note of theirs), or for a guest
 *        (`proof: "none"`: exactly the web form's guest, whose request waits for
 *        the press of the confirm link mailed to them). The caller's `eventId`
 *        makes a repeat write nothing; a repeat with other words is refused
 *        (`event`). `resend` on a guest's repeat mails the confirm link again.
 *   GET  /desk/:connectionId/:table/requests   whether the door would take each
 *        kind of request now: the caller's check at its start-up
 *
 * The answer says only whether it was written, whether it waits for its press,
 * and its code once it does not: no ticket, no customer, nothing the key could
 * read. A refusal names one of a closed set of reasons (`details.reason`).
 *
 * Only a key passes: a person signed in is refused (they have the desk's own
 * screens), and so is a key of Super Admin, which holds every right by its
 * bypass and was made for something else, and a key whose role holds anything
 * besides the `intake` right (`DESK_INTAKE_KEY_TOO_WIDE`). A key without the right on this
 * desk's install, a table that is no desk and a desk of another install are
 * all the one answer, `DESK_INTAKE_NOT_HERE`, which an engine without this door
 * never gives (its own 404 says `NOT_FOUND`).
 */
import { LOCALES } from '@adminium/i18n';
import type { MetaDb } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { auditExempt, audited } from '../../audit/coverage.js';
import { isWriteConflict } from '../../crud/db-errors.js';
import type { ResolvedTable, SnapshotView } from '../../crud/identifiers.js';
import type { DeskCustomerDoor, DeskTrustedOutcome } from '../../desk/customer.js';
import { deskReaderKey } from '../../desk/mail/inbound.js';
import type { DeskTarget } from '../../desk/mail/rows.js';
import { AppError, ForbiddenError, UnauthorizedError } from '../../errors.js';
import { grantKeyOn } from '../../installs/resolve.js';
import { appKeyOfTable } from '../../leave/runtime.js';
import { appDeskPermission, isGranted } from '../../rbac/permissions.js';
import { getPrincipal } from '../../rbac/principal.js';
import { signedInGuard } from '../../security/route-audience.js';

export interface DeskIntakeRouteDeps {
  meta: MetaDb;
  viewFor: (connectionId: string) => Promise<SnapshotView | null>;
  /** A desk's tables, by its reader key. */
  target(readerKey: string): Promise<DeskTarget | null>;
  door: Pick<DeskCustomerDoor, 'trusted' | 'trustedReady'>;
}

const params = z.object({ connectionId: z.string().min(1).max(64), table: z.string().min(1).max(200) });

const facts = z
  .object({
    /** The person's account at the caller, by its id. */
    account: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
    /** Its plan, by name. */
    plan: z
      .string()
      .trim()
      .min(1)
      .max(40)
      .regex(/^[\p{L}\p{N} ._+-]+$/u)
      .optional(),
    /** How many deployments it has. */
    deployments: z.number().int().min(0).max(1_000_000).optional(),
  })
  .strict();

export const deskIntakeBody = z
  .object({
    /** The caller's own id for this request: a repeat of it writes nothing more. */
    eventId: z.string().regex(/^[A-Za-z0-9_-]{16,128}$/),
    /** What proved the address: a person the caller signed in to it, or nothing (a guest, who confirms by mail). */
    proof: z.enum(['signed-in', 'none']),
    email: z.string().trim().min(3).max(254),
    name: z.string().trim().min(1).max(200).optional(),
    subject: z.string().trim().min(1).max(200),
    body: z.string().trim().min(1).max(20_000),
    topicId: z.string().min(1).max(64).optional(),
    language: z.enum(LOCALES.map((locale) => locale.tag) as [string, ...string[]]).optional(),
    /** A signed-in person's facts, for staff alone; a guest's request takes none. */
    facts: facts.optional(),
    /** A guest's request sent again with its event: the confirm mail goes again while it waits for its press. */
    resend: z.boolean().optional(),
  })
  .strict();

const answer = z.object({ data: z.object({ created: z.boolean(), waitsForConfirm: z.boolean(), code: z.string().nullable() }) });
const ready = z.object({ data: z.object({ signedIn: z.boolean(), guest: z.boolean() }) });
const refusal = z.object({ error: z.object({ code: z.string(), message: z.string(), requestId: z.string(), details: z.unknown().optional() }) });
const refusals = { 400: refusal, 401: refusal, 403: refusal, 404: refusal, 409: refusal, 422: refusal, 429: refusal, 503: refusal };

/** What each refusal is said with: as the web form's where it is the same refusal. */
const REFUSED: Readonly<Record<Extract<DeskTrustedOutcome, { ok: false }>['reason'], number>> = { topic: 400, language: 400, address: 400, mail: 409, event: 409 };

/** Seconds a caller waits before it tries again, when another write of the same desk held it past its wait. */
const RETRY_AFTER_SECONDS = 2;

/** A desk's intake right, of any install: the only grant a key of this door holds. */
const INTAKE_GRANT = /^desk:[^:*]+:intake$/;

const notHere = () => new AppError(404, 'DESK_INTAKE_NOT_HERE', 'There is no desk here that this key may open requests at.');

/** Only a staff key passes: a person has the desk's own screens. */
const keyOnly = signedInGuard(async (request: FastifyRequest): Promise<void> => {
  const principal = getPrincipal(request);
  if (principal === null) throw new UnauthorizedError();
  if (principal.kind !== 'api-key') throw new ForbiddenError('Requests are opened here with a key made from the intake role.', 'FORBIDDEN', { reason: 'DESK_INTAKE_KEY_ONLY' });
});

export function deskIntakeRoutes(deps: DeskIntakeRouteDeps): FastifyPluginAsyncZod {
  return async (app) => {
    /** The desk the route names, when this key holds its install's `intake` right itself. */
    async function deskFor(request: FastifyRequest, at: z.infer<typeof params>): Promise<DeskTarget & { key: string }> {
      const set = await app.rbac.resolve(request);
      // Super Admin holds every right by its bypass: a key of it was made for something else, and opens nothing here.
      if (set.superAdmin) throw new ForbiddenError('Requests are opened here with a key made from the intake role, never a Super Admin key.', 'FORBIDDEN', { reason: 'DESK_INTAKE_SUPER_ADMIN' });
      // The intake right and nothing else: a key that may also read or change anything was made for something else too,
      // and one leak would carry both.
      if ([...set.grants].some((grant) => !INTAKE_GRANT.test(grant))) throw new ForbiddenError('Requests are opened here with a key whose role holds the intake right and nothing else.', 'FORBIDDEN', { reason: 'DESK_INTAKE_KEY_TOO_WIDE' });
      const view = await deps.viewFor(at.connectionId);
      if (view === null) throw notHere();
      let table: ResolvedTable;
      try {
        table = view.table(at.table);
      } catch {
        throw notHere();
      }
      if (table.table?.desk === undefined) throw notHere();
      const appKey = await appKeyOfTable(deps.meta, at.connectionId, table.id);
      if (appKey === null) throw notHere();
      // The grant itself: no wildcard reaches a desk right, and no bypass stands in for it.
      if (!isGranted(set.grants, appDeskPermission(await grantKeyOn(deps.meta, appKey, at.connectionId), 'intake'), set.named)) throw notHere();
      const key = deskReaderKey(at.connectionId, table.id);
      const target = await deps.target(key);
      if (target === null) throw notHere();
      return { ...target, key };
    }

    app.get(
      '/desk/:connectionId/:table/requests',
      {
        preHandler: keyOnly,
        config: { audit: auditExempt('asking whether a desk takes requests through its trusted door: nothing changes') },
        schema: { params, response: { 200: ready, ...refusals } },
      },
      async (request) => {
        const target = await deskFor(request, request.params);
        return { data: await deps.door.trustedReady(target) };
      },
    );

    app.post(
      '/desk/:connectionId/:table/requests',
      {
        preHandler: keyOnly,
        config: { audit: audited('rbac'), rateLimitBucket: 'desk-intake' },
        schema: { params, body: deskIntakeBody, response: { 200: answer, 201: answer, ...refusals } },
      },
      async (request, reply) => {
        const target = await deskFor(request, request.params);
        const body = request.body;
        if (body.proof === 'none' && body.facts !== undefined) throw new AppError(400, 'DESK_INTAKE_REFUSED', 'A guest’s request takes no facts: they are of a person the caller signed in.', { reason: 'facts' });
        const principal = request.apiKeyPrincipal!;
        let outcome: DeskTrustedOutcome;
        try {
          outcome = await deps.door.trusted(
            target,
            {
              eventId: body.eventId,
              proof: body.proof,
              email: body.email,
              name: body.name ?? null,
              subject: body.subject,
              body: body.body,
              topicId: body.topicId ?? null,
              language: body.language ?? null,
              facts: body.facts === undefined ? null : { account: body.facts.account, plan: body.facts.plan ?? null, deployments: body.facts.deployments ?? null },
              resend: body.resend === true,
            },
            { apiKeyId: principal.id, label: principal.label },
          );
        } catch (error) {
          // Another write of the same person or desk held it past its wait: the caller tries again in a moment.
          if ((error instanceof AppError && error.code === 'WRITE_CONFLICT') || isWriteConflict(error)) reply.header('retry-after', String(RETRY_AFTER_SECONDS));
          throw error;
        }
        if (!outcome.ok) throw new AppError(REFUSED[outcome.reason], 'DESK_INTAKE_REFUSED', 'This request could not be taken.', { reason: outcome.reason });
        if (outcome.created) {
          await app.rbac.audit(request, {
            category: 'data',
            action: 'desk.intake',
            connectionId: target.connectionId,
            entity: { connectionId: target.connectionId, table: target.tickets.id, pk: { id: outcome.ticketId }, label: outcome.ticketId },
            changes: { after: { proof: body.proof, waitsForConfirm: outcome.waitsForConfirm, facts: body.facts !== undefined } },
          } as never);
        }
        // Field by field: nothing of the ticket leaves but these three.
        return reply.code(outcome.created ? 201 : 200).send({ data: { created: outcome.created, waitsForConfirm: outcome.waitsForConfirm, code: outcome.code } });
      },
    );
  };
}
