// SPDX-License-Identifier: MIT
/**
 * A PROOF HANDED IN BY THE PERSON IT IS ABOUT (`special.proof`): one file for
 * one row of the app's, through their own session, while the row is open.
 *
 *   GET    /public/proofs/:table/:id    whether one is taken, until when, and whether one is there
 *   POST   /public/proofs/:table/:id    the file: the request's body is the file itself. It takes the place of an earlier one
 *   DELETE /public/proofs/:table/:id    taken back
 *
 * `:table` is the app's own short name for the table the file is for, `:id`
 * that row's key, as the link in the app's mail carries it. A link is no
 * credential: the session must be the very person the row names, signed in
 * with a proved mailbox. Anything else, a row of somebody else's or one that
 * is not there, is the same 404.
 *
 * The file is never handed back here, not even to the person: it is opened by
 * the business's owner, through the logged door, and by nobody else.
 */
import type { Readable } from 'node:stream';

import { appTablesRepo, filesRepo, realTableOf, type MetaDb } from '@adminium/meta';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { audited, auditExempt } from '../../audit/coverage.js';
import type { ConnectionManager } from '../../connections/manager.js';
import type { ResolvedTable } from '../../crud/identifiers.js';
import type { Row } from '../../crud/mask.js';
import { loadSnapshotView } from '../../data-io/snapshot-view.js';
import { ConflictError } from '../../errors.js';
import { recordOf } from '../../files/row-naming.js';
import type { PublicSessionContext } from '../../public-api/claim.js';
import type { PublicLimit } from '../../public-api/limiter.js';
import type { ResolvedKey } from '../../public-api/resolve.js';
import { columnUploadKey, uploadKindsOf, type ColumnUploads } from '../../public-uploads/columns.js';
import { COLUMN_UPLOAD_KIND, UPLOAD_REFUSAL_STATUS, type PublicUploads } from '../../public-uploads/store.js';
import { dropProof, giverOf, isOpen, onlyNamed, proofTablesOf, proofTarget, takeAway, takenUntil, type ProofDeps, type ProofTable } from '../../special/proofs.js';
import { insertSpecial, specialRowsWhere } from '../../special/rows.js';
import { publicErrorReply, type PublicErrorCode } from './schema.js';
import { UPLOAD_BODY_LIMIT, UPLOAD_BODY_SLACK } from './uploads.js';

type Ok = { key: ResolvedKey; session: PublicSessionContext | null };

export interface ProofPublicDeps extends ProofDeps {
  meta: MetaDb;
  uploads: PublicUploads;
  columns: ColumnUploads;
  gate(request: FastifyRequest, reply: FastifyReply, limit: PublicLimit): Promise<Ok | null>;
  fail(reply: FastifyReply, status: number, code: PublicErrorCode, message: string, params?: Record<string, unknown>): FastifyReply;
  preflight(request: FastifyRequest, reply: FastifyReply): Promise<null>;
  person(request: FastifyRequest, reply: FastifyReply, ok: Ok): Promise<{ table: ResolvedTable; row: Row } | null>;
  audit(request: FastifyRequest, ok: Ok, action: string, changes: Record<string, unknown>, at: { table: string; personKey: string }): Promise<void>;
  now?: (() => number) | undefined;
}

const errors = { 400: publicErrorReply, 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 409: publicErrorReply, 413: publicErrorReply, 415: publicErrorReply, 422: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply, 507: publicErrorReply };
const params = z.object({ table: z.string().regex(/^[a-z][a-z0-9_]{0,62}$/), id: z.string().min(1).max(200) });
const stateReply = z.object({ data: z.object({ open: z.boolean(), until: z.string().nullable(), given: z.boolean(), kinds: z.array(z.string()), maxBytes: z.number() }) });

export async function registerProofsPublic(app: FastifyInstance, deps: ProofPublicDeps): Promise<void> {
  const { fail } = deps;
  const now = deps.now ?? Date.now;
  const notFound = (reply: FastifyReply) => fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');

  interface At {
    ok: Ok;
    proof: ProofTable;
    row: Row;
    key: unknown;
    person: string;
    db: Awaited<ReturnType<ConnectionManager['data']>>['db'];
    dialect: Awaited<ReturnType<ConnectionManager['data']>>['dialect'];
    /** Taken now: the row is open and its days are not over. */
    open: boolean;
    until: number | null;
  }

  async function at(request: FastifyRequest<{ Params: z.infer<typeof params> }>, reply: FastifyReply, limit: PublicLimit): Promise<At | null> {
    reply.header('cache-control', 'no-store');
    const ok = await deps.gate(request, reply, limit);
    if (ok === null) return null;
    if (ok.key.managedBy === null || ok.key.requiresStaff !== null) {
      notFound(reply);
      return null;
    }
    const me = await deps.person(request, reply, ok);
    if (me === null) return null;
    const { connectionId, managedBy } = ok.key;
    const record = (await appTablesRepo(deps.meta).forConnection(connectionId)).find((one) => one.appKey === managedBy && one.ref === request.params.table && one.state !== 'dropped');
    const view = await loadSnapshotView(deps.meta, connectionId);
    const target = record === undefined ? null : view.linkTable(realTableOf(record));
    const proof = target === null ? undefined : proofTablesOf(view).find((one) => one.target.id === target.id);
    if (proof === undefined) {
      notFound(reply);
      return null;
    }
    // Who may give it is a person of the table the session signed in on, by the row's own link.
    const people = view.model.relations.find((one) => one.through === null && one.from.tableId === proof.target.id && one.from.columns.length === 1 && one.from.columns[0] === proof.rule.person[0]);
    const { db, dialect } = await deps.manager.data(connectionId);
    const row = people?.to.tableId === me.table.id ? await proofTarget(db, proof, request.params.id).catch(() => null) : null;
    const person = String(me.row[me.table.primaryKey[0]!]);
    if (row === null || giverOf(proof.rule, row) !== person) {
      notFound(reply);
      return null;
    }
    const until = takenUntil(proof.rule, row);
    return { ok, proof, row, key: row[proof.target.primaryKey[0]!], person, db, dialect, until, open: isOpen(proof.rule, row) && until !== null && now() < until };
  }

  const line = (request: FastifyRequest, found: At, action: string) => deps.audit(request, found.ok, action, { for: { table: found.proof.target.id, key: String(found.key) } }, { table: found.proof.table.id, personKey: found.person });

  await app.register(async (door) => {
    // The body is the file: every type is handed over as the stream it is, inside this plugin only.
    door.removeAllContentTypeParsers();
    door.addContentTypeParser('*', (_request, payload, done) => done(null, payload));
    door.options('/public/proofs/:table/:id', { schema: { hide: true } }, deps.preflight);

    const says = async (found: At) => {
      const rule = found.proof.table.columns.get(found.proof.rule.file)?.file;
      const given = found.open && (await specialRowsWhere(found.db, found.proof.table, found.proof.rule.for, found.key, 1)).length > 0;
      return { data: { open: found.open, until: found.until === null ? null : new Date(found.until).toISOString(), given, kinds: uploadKindsOf(rule?.upload?.kinds ?? []), maxBytes: Math.min(rule?.upload?.maxBytes ?? 0, rule?.maxBytes ?? 0) } };
    };

    door.get<{ Params: z.infer<typeof params> }>(
      '/public/proofs/:table/:id',
      { config: { rateLimitBucket: 'public', audit: auditExempt('Says whether a file is taken for a row, to the person it is about; opens none.') }, schema: { params, response: { 200: stateReply, ...errors } } },
      async (request, reply) => {
        const found = await at(request, reply, 'public-read');
        return found === null ? reply : reply.send(await says(found));
      },
    );

    door.post<{ Params: z.infer<typeof params> }>(
      '/public/proofs/:table/:id',
      { bodyLimit: UPLOAD_BODY_LIMIT, config: { rateLimitBucket: 'public', audit: audited('worker') }, schema: { params, response: { 200: stateReply, ...errors } } },
      async (request, reply) => {
        const found = await at(request, reply, 'public-write');
        if (found === null) return reply;
        const refused = (status: number, reason: string) => fail(reply, status, 'PUBLIC_UPLOAD_REFUSED', 'That file was not taken.', { reason });
        if (!found.open) return refused(409, 'closed');
        const { proof, db, dialect } = found;
        const rule = proof.table.columns.get(proof.rule.file)?.file;
        if (rule?.upload === undefined) return notFound(reply);
        const maxBytes = Math.min(rule.upload.maxBytes, rule.maxBytes);
        const declared = Number(request.headers['content-length']);
        if (Number.isFinite(declared) && declared > maxBytes + UPLOAD_BODY_SLACK) {
          reply.header('connection', 'close');
          return refused(413, 'too-big');
        }
        const taken = await deps.uploads.take({
          source: request.body as Readable,
          // Never the name their file had: it often says what is wrong with them.
          name: 'proof',
          binding: { kind: COLUMN_UPLOAD_KIND, key: columnUploadKey(proof.connectionId, proof.table.id, proof.rule.file) },
          ip: request.ip,
          kinds: uploadKindsOf(rule.upload.kinds),
          maxBytes,
        });
        if (!taken.ok) return refused(UPLOAD_REFUSAL_STATUS[taken.code], taken.code);
        const values: Row = { [proof.rule.file]: taken.upload.id };
        /** A file that did not come to a row is not left waiting a day for one. */
        const letGo = async (): Promise<void> => {
          const left = await deps.uploads.open(taken.upload.id).catch(() => null);
          if (left === null) return;
          await deps.storage.remove(left.file).catch(() => undefined);
          await filesRepo(deps.meta).purge(left.file.id).catch(() => undefined);
        };
        const hold = await deps.columns.hold(proof.connectionId, [{ table: proof.table, uploads: new Set([proof.rule.file]), values }]);
        if (!hold.ok) {
          await letGo();
          return refused(409, 'closed');
        }
        try {
          // One file a row: an earlier one goes first, its bytes with it.
          await dropProof(deps, proof, db, found.key);
          await insertSpecial(db, dialect, proof.table, { ...values, [proof.rule.for]: found.key, [proof.subject]: found.person });
        } catch (error) {
          await hold.held.release();
          await letGo();
          if (error instanceof ConflictError) return refused(409, 'changed');
          throw error;
        }
        const [row] = await specialRowsWhere(db, proof.table, proof.rule.for, found.key, 1);
        if (row !== undefined) await hold.held.adopt([{ table: proof.table, record: row }]);
        // Several sent at once: the row names one of them, and no other is kept.
        const mine = String(values[proof.rule.file]);
        const kept = await onlyNamed(deps, proof, db, found.key);
        if (kept !== mine) await takeAway(deps, await filesRepo(deps.meta).findById(mine));
        // Decided while the file was on its way: it is not kept a moment longer.
        if (!isOpen(proof.rule, await proofTarget(db, proof, String(found.key)))) {
          await dropProof(deps, proof, db, found.key);
          return refused(409, 'closed');
        }
        // Another took its place meanwhile: that one stays.
        if (kept !== mine) return refused(409, 'changed');
        // A file whose row could not be made its own is no proof the owner can open: say so now, not when it is looked for.
        if (row === undefined || (await filesRepo(deps.meta).listByEntity({ connectionId: proof.connectionId, table: proof.table.id, recordId: recordOf(proof.connectionId, proof.table, row).label }, 1)).length === 0) {
          await dropProof(deps, proof, db, found.key);
          return refused(409, 'changed');
        }
        await line(request, found, 'proof.given');
        return reply.send(await says(found));
      },
    );

    door.delete<{ Params: z.infer<typeof params> }>(
      '/public/proofs/:table/:id',
      { config: { rateLimitBucket: 'public', audit: audited('worker') }, schema: { params, response: { 200: stateReply, ...errors } } },
      async (request, reply) => {
        const found = await at(request, reply, 'public-write');
        if (found === null) return reply;
        if ((await dropProof(deps, found.proof, found.db, found.key)) > 0) await line(request, found, 'proof.withdrawn');
        return reply.send(await says(found));
      },
    );
  });
}
