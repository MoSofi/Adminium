// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A QUIZ'S ANSWER KEY, FOR STAFF (plan 92, LA4; CR-FORMS-1 is its caller):
 *
 *   GET /quiz-keys/:connectionId/:addOn/:form   the key, whether it came as a sample, how many attempts hold it,
 *                                               and what is wrong with it for the quiz's draft
 *   PUT /quiz-keys/:connectionId/:addOn/:form   the key written, checked against the quiz's draft
 *
 * `:addOn` is a forms add-on installed on that database; `:form` the form
 * row's primary key. The key lives in the engine's meta store, never in the
 * add-on's tables, so nothing that reads those (a forms door, a Forms role,
 * an export, a sample file) carries it.
 *
 * Read and written by a signed-in person who may change that form row: the
 * forms table's update grant and the row inside their update reach (a
 * teacher reaches their own course's quizzes, LA18), or the Super Admin.
 * Never an API key. Anyone else is answered as if the form were not there.
 *
 * Once an attempt was drawn from the quiz, its key is held (409
 * `QUIZ_HAS_ATTEMPTS`), as its published copy, kind and row are
 * (`quizzes/keys.ts`). The audit log keeps the key's hash, never the key.
 */
import { formDefinitionSchema, quizKeyIssues, quizKeySchema, type QuizKey, type QuizKeyIssue } from '@adminium/add-on-contracts/forms';
import { quizStoreRepo, type MetaDb } from '@adminium/meta';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { audited } from '../../audit/coverage.js';
import type { ConnectionManager } from '../../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../../crud/identifiers.js';
import type { Row } from '../../crud/mask.js';
import { fetchByPk, parseRecordId } from '../../crud/records.js';
import { rowLimitContextOf } from '../../crud/row-limit-context.js';
import { fetchVisible } from '../../crud/row-limit.js';
import { ConflictError, ForbiddenError, NotFoundError, ValidationFailedError } from '../../errors.js';
import { isQuizRow, jsonOf } from '../../forms/catalog.js';
import { formsAddOnsOn } from '../../forms/installed.js';
import { getPrincipal } from '../../rbac/principal.js';
import { hashOf } from '../../quizzes/keys.js';
import { factsViewFor } from '../pages/column-facts.js';

export interface QuizKeyRoutesDeps {
  meta: MetaDb;
  manager: Pick<ConnectionManager, 'data'>;
}

const params = z.object({ connectionId: z.string().min(1).max(200), addOn: z.string().min(1).max(64), form: z.string().min(1).max(64) });
const issue = z.object({ code: z.string(), path: z.array(z.union([z.string(), z.number()])) });
const keyReply = z.object({
  data: z.object({
    /** The key, or null when none is written. */
    key: z.unknown().nullable(),
    /** It came with an app's sample rows: a live exam refuses it until it is written again. */
    sample: z.boolean(),
    /** How many attempts were drawn from the quiz: with one or more, the key, the published copy and the kind are held. */
    attempts: z.number().int(),
    /** What is wrong with the key for the quiz's draft; empty: it fits. */
    issues: z.array(issue),
  }),
});
const putBody = z.object({ key: z.unknown() }).strict();

/** The quiz the route names, in the reader's reach for a change; a 404 for everything else. */
async function quizInReach(app: FastifyInstance, deps: QuizKeyRoutesDeps, request: FastifyRequest, wanted: z.infer<typeof params>): Promise<{ view: SnapshotView; forms: ResolvedTable; row: Row }> {
  const gone = () => new NotFoundError('No such quiz.', { connectionId: wanted.connectionId, addOn: wanted.addOn, form: wanted.form });
  if (getPrincipal(request)?.kind !== 'user') throw new ForbiddenError("A quiz's key is read and written by a person, never by a key.");
  const view = await factsViewFor(deps.meta, wanted.connectionId);
  if (view === null) throw gone();
  const addOn = (await formsAddOnsOn(deps.meta, wanted.connectionId, view)).find((one) => one.key === wanted.addOn);
  const forms = addOn?.forms ?? null;
  if (forms === null || forms.primaryKey.length !== 1) throw gone();
  if (!(await request.can(`table:${wanted.connectionId}:${forms.id}:update`))) throw gone();
  const type = forms.columns.get(forms.primaryKey[0]!)?.logicalType;
  if ((type === 'integer' || type === 'bigint') && !/^-?\d{1,19}$/.test(wanted.form)) throw gone();
  let pk: Row;
  try {
    pk = parseRecordId(forms, wanted.form);
  } catch {
    throw gone();
  }
  const { db } = await deps.manager.data(wanted.connectionId);
  const limits = await rowLimitContextOf(deps.meta, await app.rbac.resolve(request), wanted.connectionId, view.model);
  const row = limits === null ? await fetchByPk(db, forms, pk) : await fetchVisible(limits, db, forms, pk, 'update');
  if (row === undefined) throw gone();
  return { view, forms, row };
}

/** What is wrong with a key for a quiz's draft (its `definition`); a form that is no quiz says so. */
function issuesFor(row: Row, key: QuizKey): QuizKeyIssue[] {
  if (!isQuizRow(row)) return [{ code: 'key-not-quiz', path: [] }];
  const draft = formDefinitionSchema.safeParse(jsonOf(row['definition']));
  if (!draft.success) return [{ code: 'key-not-quiz', path: ['definition'] }];
  return quizKeyIssues(draft.data, key);
}

export function quizKeyRoutes(deps: QuizKeyRoutesDeps): FastifyPluginAsyncZod {
  return async (app) => {
    app.get(
      '/quiz-keys/:connectionId/:addOn/:form',
      { preHandler: app.requireAuth, config: { audit: audited('rbac') }, schema: { params, response: { 200: keyReply } } },
      async (request, reply) => {
        const wanted = request.params;
        const { forms, row } = await quizInReach(app, deps, request, wanted);
        const name = { connectionId: wanted.connectionId, addOn: wanted.addOn, formKey: String(row[forms.primaryKey[0]!]) };
        const store = quizStoreRepo(deps.meta);
        const kept = await store.keyOf(name);
        const parsed = kept === null ? null : quizKeySchema.safeParse(JSON.parse(kept.key));
        const key = parsed?.success === true ? parsed.data : null;
        const entity = { connectionId: wanted.connectionId, table: forms.id, pk: { [forms.primaryKey[0]!]: row[forms.primaryKey[0]!] }, label: name.formKey };
        // Who read it and when, and which key: its hash, never the key.
        await app.rbac.audit(request, { category: 'data', action: 'quiz.key.read', connectionId: wanted.connectionId, entity, changes: { before: null, after: { hash: kept?.hash ?? null } } });
        return reply.send({ data: { key, sample: kept?.sample ?? false, attempts: await store.countDraws(name), issues: key === null ? [] : issuesFor(row, key) } });
      },
    );

    app.put(
      '/quiz-keys/:connectionId/:addOn/:form',
      { preHandler: app.requireAuth, config: { audit: audited('rbac') }, schema: { params, body: putBody, response: { 200: keyReply } } },
      async (request, reply) => {
        const wanted = request.params;
        const { forms, row } = await quizInReach(app, deps, request, wanted);
        const parsed = quizKeySchema.safeParse(request.body.key);
        if (!parsed.success) throw new ValidationFailedError('That is not a quiz key.', { issues: parsed.error.issues.map((one) => ({ code: one.code, path: one.path })) });
        const issues = issuesFor(row, parsed.data);
        if (issues.length > 0) throw new ValidationFailedError("The key does not fit the quiz's questions.", { issues });
        const name = { connectionId: wanted.connectionId, addOn: wanted.addOn, formKey: String(row[forms.primaryKey[0]!]) };
        const store = quizStoreRepo(deps.meta);
        const attempts = await store.countDraws(name);
        if (attempts > 0) throw new ConflictError('Students have taken this quiz: its questions, key and kind stay as they are. Close it, or make a copy.', 'QUIZ_HAS_ATTEMPTS', { forms: [name.formKey] });
        const before = await store.keyOf(name);
        const text = JSON.stringify(parsed.data);
        const hash = hashOf(text);
        const principal = getPrincipal(request);
        await store.writeKey({ ...name, key: text, hash, sample: false, updatedBy: principal?.kind === 'user' ? principal.id : null });
        const entity = { connectionId: wanted.connectionId, table: forms.id, pk: { [forms.primaryKey[0]!]: row[forms.primaryKey[0]!] }, label: name.formKey };
        await app.rbac.audit(request, { category: 'data', action: 'quiz.key.written', connectionId: wanted.connectionId, entity, changes: { before: { hash: before?.hash ?? null }, after: { hash } } });
        return reply.send({ data: { key: parsed.data, sample: false, attempts: 0, issues: [] } });
      },
    );
  };
}
