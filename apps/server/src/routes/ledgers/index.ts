// SPDX-License-Identifier: MIT
/**
 * THE RULES THAT HAND ROWS TO A LEDGER — read, drawn, switched, taken away.
 *
 * An add-on that keeps a ledger is posted into by rules on other tables: an
 * app's (its manifest stored them) and the owner's own. These routes are the
 * owner's side of that.
 *
 *  - Two READS for the add-on's rules page: every rule that posts into one
 *    ledger on a connection — whose it is, whether it runs, how many rows
 *    hold something under it, how many saves wait to be worked out — and the
 *    tables and columns a new rule may be drawn from. A session and the
 *    connection are enough: they show rules and row counts, never rows, and a
 *    count only to somebody who reads every row of its table.
 *  - Three WRITES of an owner's rule on a table — store or change, remove,
 *    switch — each needing the grant that changes what a table's columns
 *    mean (`system:schema:remap`). An app's rule is never changed here: the
 *    owner switches it off instead, and an app update leaves the switch be.
 *    A rule that rows still hold something under keeps where it goes, when
 *    it fires and what it hands over until they are put back.
 *  - Two RUNS: "make items from this table" (the ledger's own `adopt` action,
 *    once a row, each its own save) and "record what waited" (the saves let
 *    through while the add-on could not be asked, oldest first).
 *  - One ASK of a person who puts rows right by hand: "work this row out
 *    again", for one that produced nothing. Not under the schema grant but
 *    under the right the ADD-ON names for it (`again` of its action): an
 *    action that names none is worked out again for nobody.
 *  - One WORD of the person in charge: "let them try again", for somebody whose
 *    count of wrong proofs is used up (`ledgers/proof-tries.ts`). Given by
 *    whoever reads the person's details, who needs no proof of them either.
 *
 * After changing this file: build, then `pnpm openapi`.
 */
import { assertNotPrivate } from '../../crud/row-limit.js';
import { isDeepStrictEqual } from 'node:util';

import type { Ledger, Posting } from '@adminium/manifest';
import { connectionTenantConfig, type MetaDb } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { sql } from 'kysely';
import type { z } from 'zod';

import { audited } from '../../audit/coverage.js';
import { columnPolicyFor, type EffectiveTable, type TablePosting, type TableSwitchedOff } from '../../connections/effective-schema.js';
import type { ConnectionManager } from '../../connections/manager.js';
import { ruleDecidedColumns } from '../../crud/decided-columns.js';
import type { ResolvedTable, SnapshotView } from '../../crud/identifiers.js';
import { requestReadsWhole, wholeTableReader } from '../../crud/row-reach-request.js';
import type { Row } from '../../crud/mask.js';
import { readReachedRow } from '../../crud/row-reached.js';
import { receiptsOfSource } from '../../crud/ledger-receipts.js';
import { requestWriteContext, type RecordWriteService, type WriteTarget } from '../../crud/write-service.js';
import { normalizeWriteValue } from '../../crud/write-values.js';
import { loadSnapshotView } from '../../data-io/snapshot-view.js';
import { AppError, ConflictError, ForbiddenError, NotFoundError, PostingRefusedError, ValidationFailedError } from '../../errors.js';
import { tellPostings } from '../../ledgers/announce.js';
import { knowsThePeople, proofPlaces } from '../../ledgers/proof-people.js';
import { proofPeopleOf } from '../../ledgers/proof-tries.js';
import { RULE_STOPS, askedInVain, catchUpOne, givenUp, lastCatchUp, lastPast, ruleStops, waitingReceipts, type Wait } from '../../ledgers/catch-up.js';
import { closeReceipts } from '../../ledgers/close-receipts.js';
import type { LedgerRuntime, ResolvedLedger } from '../../ledgers/registry.js';
import { changeTableRule, columnsHanded, holdingCount, holdsChanged, ledgersOf, ownerPostingIssue, ownTableRule, statesOf, unplannedCount, type RuleReceipts } from '../../ledgers/rules.js';
import { SCHEMA_REMAP } from '../schema/index.js';
import {
  againBody,
  againReply,
  catchUpBody,
  catchUpReply,
  closeBody,
  closeReply,
  ledgerParams,
  ledgerQuery,
  liftProofsBody,
  liftProofsReply,
  makeItemsBody,
  makeItemsReply,
  postingBody,
  postingParams,
  postingsReply,
  sourcesReply,
  storedReply,
  switchBody,
  switchReply,
  waitingReply,
} from './schema.js';
import { tagRoutes } from '../../security/route-audience.js';


/**
 * Who changed a rule, for the rule's own record: a signed-in person. An API
 * key that holds the right changes rules too, and its id is no user's — the
 * record's author is a link to a user, so a key's change is written with none
 * (the audit log still names the key).
 */
function changedBy(request: FastifyRequest): string | null {
  const actor = requestWriteContext(request, 'dashboard').actor;
  return actor?.kind === 'user' ? actor.id : null;
}
export interface LedgerRoutesDeps {
  manager: ConnectionManager;
  meta: MetaDb;
  ledgers: LedgerRuntime;
  writes: RecordWriteService;
  /** How long one of the two runs may go on before it answers what it has done (a test's shorter one). */
  runBudgetMs?: number | undefined;
}

/** The most postings one table carries, an app's and the owner's together. */
const POSTINGS_MAX = 6;
/** The action "make items from this table" runs, where a ledger declares it. */
const ADOPT = 'adopt';
/** The name its receipts carry: one no stored rule can take (a rule's id is a plain word), so it shadows none and no switch names it. */
const ADOPT_RULE = '~adopt';
/** Refusals told a call of "make items": past these the call answers, so a setting that refuses every row is said once and not five hundred times. */
const REFUSALS_TOLD = 20;
/** The most rows holding one address whose tries are lifted with it. */
const LIFTED_ROWS_MAX = 100;

/** How many waiting rows of a ledger are named; the rest are counted. */
const WAITING_TOLD = 50;

export function ledgerRoutes(deps: LedgerRoutesDeps): FastifyPluginAsyncZod {
  const { manager, meta, ledgers, writes } = deps;

  return async (app) => {
    // For the instance's own people, not the public: kept while the public pages are hidden (`security/route-audience.ts`).
    tagRoutes(app, 'staff');
    async function requireSession(request: FastifyRequest): Promise<void> {
      await app.rbac.resolve(request);
    }

    /** A connection's tables as they stand now, with what is installed read again. */
    async function viewOf(connectionId: string): Promise<SnapshotView> {
      await manager.mustFind(connectionId);
      await ledgers.refresh?.();
      return loadSnapshotView(meta, connectionId, { lists: true });
    }

    /** An installed add-on's ledger: as its manifest declares it, and with its tables here (null while they cannot be found). */
    function ledgerOf(view: SnapshotView, addOn: string, id: string): { declared: Ledger; resolved: ResolvedLedger | null } {
      const manifest = ledgers.manifestOf(view.connectionId, addOn);
      const declared = manifest === null ? undefined : ledgersOf(manifest).find((candidate) => candidate.id === id);
      if (declared === undefined) throw new NotFoundError('There is no such ledger on this connection.', { addOn, ledger: id });
      return { declared, resolved: ledgers.ledgerOf?.(view, addOn, id) ?? null };
    }

    const tableOf = (view: SnapshotView, id: string): ResolvedTable => {
      let found: ResolvedTable;
      try {
        found = view.table(id);
      } catch {
        throw new NotFoundError('There is no such table on this connection.', { table: id });
      }
      // A ledger's rules read and copy a table's rows for everybody who reads the ledger: never a private table's.
      assertNotPrivate(found, 'no ledger or price rule takes its rows');
      return found;
    };

    const receiptsOf = (view: SnapshotView, table: EffectiveTable, posting: Pick<TablePosting, 'id' | 'via' | 'into'>): RuleReceipts => ({
      ledger: posting.into.ledger,
      tableRef: ledgers.refOf(view.connectionId, table.id),
      posting: posting.id,
      lines: posting.via !== undefined,
    });

    /** Whether a table is one the add-on made for itself: its own manifest posts from those, never an owner's rule or run. */
    const ownTable = (view: SnapshotView, addOn: string, tableId: string): boolean => ledgers.refOf(view.connectionId, tableId).startsWith(`${addOn}:`);

    /**
     * A column whose values are kept from readers (a secret, masked personal
     * data) is handed to an add-on's code, and written into its rows, only on
     * the word of somebody who may show it anyway.
     */
    async function refuseKeptColumns(request: FastifyRequest, table: EffectiveTable, columns: readonly string[]): Promise<void> {
      const policy = columnPolicyFor(table);
      const kept = columns.find((column) => policy.secret.has(column) || policy.masked.has(column));
      if (kept === undefined || (await app.rbac.resolve(request)).superAdmin) return;
      throw new ForbiddenError(`${table.name}.${kept} is kept from readers: handing it to an add-on requires Super Admin.`);
    }

    const budget = () => {
      const started = Date.now();
      return () => Date.now() - started > (deps.runBudgetMs ?? 25_000);
    };

    // ── the two reads ─────────────────────────────────────────────────────────

    app.get(
      '/ledgers/:addOn/:ledger/postings',
      { preHandler: requireSession, schema: { params: ledgerParams, querystring: ledgerQuery, response: { 200: postingsReply } } },
      async (request) => {
        const { addOn, ledger: ledgerId } = request.params;
        const { connectionId } = request.query;
        const view = await viewOf(connectionId);
        const { resolved } = ledgerOf(view, addOn, ledgerId);
        const db = resolved === null ? null : (await manager.data(connectionId)).db;
        const postings: z.infer<typeof postingsReply>['postings'] = [];
        const readsWhole = wholeTableReader(meta, request);
        for (const table of view.model.tables) {
          // Only the rules of a table the person reads: a rule's counts are counts of that table's rows.
          if (!(table.postings ?? []).some((posting) => posting.into.addOn === addOn && posting.into.ledger === ledgerId)) continue;
          if (!(await request.can(`table:${connectionId}:${table.id}:read`))) continue;
          // …and their number is told to somebody who reads every one of them.
          const whole = await readsWhole(connectionId, table.id);
          for (const posting of table.postings ?? []) {
            if (posting.into.addOn !== addOn || posting.into.ledger !== ledgerId) continue;
            const at = tableOf(view, table.id);
            const where = receiptsOf(view, table, posting);
            const { into, ...rule } = posting;
            postings.push({
              ...rule,
              action: into.action,
              table: table.id,
              tableLabel: table.label ?? table.name,
              owner: ledgers.ownerOf?.(view, at, posting) ?? null,
              enabled: table.switchedOff?.postings.includes(posting.id) !== true,
              state: ledgers.resolve(view, at, posting).state,
              holding: !whole ? null : resolved === null || db === null ? 0 : await holdingCount(db, resolved, where),
              unplanned: !whole ? null : resolved === null || db === null ? 0 : await unplannedCount(db, resolved, where),
            });
          }
        }
        return { postings, canChange: await request.can(SCHEMA_REMAP) };
      },
    );

    app.get(
      '/ledgers/:addOn/:ledger/sources',
      // Every table of the connection with its columns: what somebody drawing a rule needs, and only they.
      { preHandler: app.rbac.require(SCHEMA_REMAP), schema: { params: ledgerParams, querystring: ledgerQuery, response: { 200: sourcesReply } } },
      async (request) => {
        const { addOn, ledger: ledgerId } = request.params;
        const { connectionId } = request.query;
        const view = await viewOf(connectionId);
        const { declared, resolved } = ledgerOf(view, addOn, ledgerId);
        const tables = view.model.tables
          // A row a rule can name; and never the add-on's own tables, which its manifest posts from.
          .filter((table) => table.columns.filter((column) => column.isPrimaryKey).length === 1 && !ownTable(view, addOn, table.id))
          .map((table) => {
            const decided = ruleDecidedColumns(table, view.model);
            const states = statesOf(table);
            const lineOf = view.model.relations
              .filter((relation) => relation.through === null && relation.from.tableId === table.id && relation.from.columns.length === 1)
              .map((relation) => ({ table: relation.to.tableId, via: relation.from.columns[0]! }));
            return {
              table: table.id,
              label: table.label ?? table.name,
              ...(states.length === 0 ? {} : { states }),
              columns: table.columns.map((column) => {
                const values = column.options !== undefined && 'values' in column.options ? column.options.values.map((item) => item.value) : undefined;
                return { name: column.name, label: column.label ?? column.name, type: String(column.logicalType), ...(values === undefined ? {} : { enum: [...values] }), decided: decided.has(column.name) };
              }),
              ...(lineOf.length === 0 ? {} : { lineOf }),
            };
          });
        return {
          tables,
          actions: Object.fromEntries(Object.entries(declared.actions).map(([id, action]) => [id, { inputs: { ...action.inputs } }])),
          settings: resolved?.settings === null || resolved === null ? [] : [...resolved.settings.columns.keys()].filter((column) => !resolved.settings!.primaryKey.includes(column)),
        };
      },
    );

    // ── an owner's rule on a table ────────────────────────────────────────────

    /** The table a rule's address names, with the owner's stored postings on it and the ids an app's manifest put there. */
    async function ruleAt(connectionId: string, tableId: string) {
      const view = await viewOf(connectionId);
      const at = tableOf(view, tableId);
      const own = (await ownTableRule<{ postings?: Posting[] }>(meta, { connectionId, table: at.id, op: 'table.postings' }))?.postings ?? [];
      return { view, at, table: at.table, own, managed: new Set(at.table.managedPostings ?? []) };
    }

    const managedRefusal = (posting: string) => new ConflictError("This rule is the app's own: it can be switched off, not changed.", 'CONFLICT', { reason: 'managed', posting });
    /** The rule a table's price rule records its uses by stays, and stays that rule, while the price rule names it. */
    const usesRefusal = (posting: string) => new ConflictError("This table's price rule records what an order used through this rule: remove the price rule first.", 'CONFLICT', { reason: 'adjust-uses', posting });
    const holdingRefusal = (posting: string, rows: number) => new PostingRefusedError('Rows still hold something under this rule: put them back first.', { reason: 'receipt-open', posting, rows });
    /** What was read is what is stored still: of two people changing a table's rules at once, the second is asked to look again. */
    const unmoved = (own: readonly Posting[]) => (stored: { postings?: Posting[] } | null) => {
      if (!isDeepStrictEqual(stored?.postings ?? [], own)) throw new ConflictError('The rules of this table were changed a moment ago. Read them again.', 'CONFLICT', { retry: true });
    };

    /** How many rows hold something under a stored rule, as the ledger's receipts tell it. */
    async function holding(view: SnapshotView, table: EffectiveTable, posting: Posting): Promise<number> {
      const resolved = ledgers.ledgerOf?.(view, posting.into.addOn, posting.into.ledger) ?? null;
      if (resolved === null) return 0;
      return holdingCount((await manager.data(view.connectionId)).db, resolved, receiptsOf(view, table, posting));
    }

    app.put(
      '/connections/:id/tables/:table/postings/:posting',
      { preHandler: app.rbac.require(SCHEMA_REMAP), config: { audit: audited('rbac') }, schema: { params: postingParams, body: postingBody, response: { 200: storedReply } } },
      async (request) => {
        const { id: connectionId, posting: id } = request.params;
        const { view, at, table, own, managed } = await ruleAt(connectionId, request.params.table);
        const before = own.find((candidate) => candidate.id === id);
        if (before === undefined && managed.has(id)) throw managedRefusal(id);
        // A rule whose rows are lines of another row is drawn in a file, where its link can be said: this sheet would lose it.
        if (before?.via !== undefined) throw new ValidationFailedError('This rule reads its rows as lines of another row, which is not changed here: change it where it was drawn.', { table: at.id, posting: id });
        const posting = { id, ...request.body } as Posting;
        if (before !== undefined && table.adjust?.uses === id && !isDeepStrictEqual(before.into, posting.into)) throw usesRefusal(id);
        if (ownTable(view, posting.into.addOn, at.id)) throw new ValidationFailedError(`${at.name} is one of the add-on's own tables: its own rules post from it.`, { table: at.id, posting: id });
        const beside = own.filter((candidate) => candidate.id !== id);
        if (before === undefined && (table.postings ?? []).length >= POSTINGS_MAX) throw new ValidationFailedError(`A table carries ${String(POSTINGS_MAX)} postings at most.`, { table: at.id });
        const issue = ownerPostingIssue({ model: view.model, table, posting, beside, manifest: ledgers.manifestOf(connectionId, posting.into.addOn) });
        if (issue !== null) throw new ValidationFailedError(issue, { table: at.id, posting: id });
        await refuseKeptColumns(request, table, columnsHanded(posting));
        if (before !== undefined && holdsChanged(before, posting)) {
          const rows = await holding(view, table, before);
          if (rows > 0) throw holdingRefusal(id, rows);
        }
        // The rule keeps its place among the table's own.
        const next = before === undefined ? [...own, posting] : own.map((candidate) => (candidate.id === id ? posting : candidate));
        const same = unmoved(own);
        await changeTableRule<{ postings?: Posting[] }>(meta, { connectionId, table: at.id, op: 'table.postings', by: changedBy(request) }, (stored) => {
          same(stored);
          return { postings: next };
        });
        await app.rbac.audit(request, {
          category: 'schema',
          action: 'ledger.rule.stored',
          connectionId,
          changes: { ...(before === undefined ? {} : { before: { posting: before } }), after: { table: at.id, posting } },
        });
        return posting;
      },
    );

    app.delete(
      '/connections/:id/tables/:table/postings/:posting',
      { preHandler: app.rbac.require(SCHEMA_REMAP), config: { audit: audited('rbac') }, schema: { params: postingParams } },
      async (request, reply) => {
        const { id: connectionId, posting: id } = request.params;
        const { view, at, table, own, managed } = await ruleAt(connectionId, request.params.table);
        // The owner's own row first: one whose name an app's rule took later is still the owner's to take away.
        const before = own.find((candidate) => candidate.id === id);
        if (before === undefined) {
          if (managed.has(id)) throw managedRefusal(id);
          throw new NotFoundError('There is no such rule on this table.', { table: at.id, posting: id });
        }
        if (!managed.has(id) && table.adjust?.uses === id) throw usesRefusal(id);
        const rows = managed.has(id) ? 0 : await holding(view, table, before);
        if (rows > 0) throw holdingRefusal(id, rows);
        const next = own.filter((candidate) => candidate.id !== id);
        const same = unmoved(own);
        const by = changedBy(request);
        await changeTableRule<{ postings?: Posting[] }>(meta, { connectionId, table: at.id, op: 'table.postings', by }, (stored) => {
          same(stored);
          return next.length === 0 ? null : { postings: next };
        });
        // A switch for a rule that is gone would switch off the next rule given its name.
        if (!managed.has(id)) {
          await changeTableRule<TableSwitchedOff>(meta, { connectionId, table: at.id, op: 'table.switchedOff', by }, (stored) => {
            if (stored === null || !stored.postings.includes(id)) return stored;
            const left = stored.postings.filter((other) => other !== id);
            return left.length === 0 && stored.adjust !== true ? null : { ...stored, postings: left };
          });
        }
        await app.rbac.audit(request, { category: 'schema', action: 'ledger.rule.removed', connectionId, changes: { before: { table: at.id, posting: before } } });
        return reply.code(204).send();
      },
    );

    app.patch(
      '/connections/:id/tables/:table/postings/:posting/switch',
      { preHandler: app.rbac.require(SCHEMA_REMAP), config: { audit: audited('rbac') }, schema: { params: postingParams, body: switchBody, response: { 200: switchReply } } },
      async (request) => {
        const { id: connectionId, posting: id } = request.params;
        const { enabled } = request.body;
        const { at, table } = await ruleAt(connectionId, request.params.table);
        // An app's rule and the owner's are both the owner's to switch.
        if (!(table.postings ?? []).some((posting) => posting.id === id)) throw new NotFoundError('There is no such rule on this table.', { table: at.id, posting: id });
        let was = true;
        await changeTableRule<TableSwitchedOff>(meta, { connectionId, table: at.id, op: 'table.switchedOff', by: changedBy(request) }, (stored) => {
          was = stored?.postings.includes(id) !== true;
          if (was === enabled) return stored;
          const postings = enabled ? (stored?.postings ?? []).filter((other) => other !== id) : [...(stored?.postings ?? []), id];
          return postings.length === 0 && stored?.adjust !== true ? null : { postings, ...(stored?.adjust === true ? { adjust: true as const } : {}) };
        });
        if (was !== enabled) {
          await app.rbac.audit(request, { category: 'schema', action: 'ledger.rule.switched', connectionId, changes: { before: { table: at.id, posting: id, enabled: was }, after: { table: at.id, posting: id, enabled } } });
        }
        return { enabled };
      },
    );

    // ── the two runs ──────────────────────────────────────────────────────────

    /** A table as a save's target, on the connection's own handle. */
    async function targetOf(view: SnapshotView, table: ResolvedTable): Promise<WriteTarget> {
      const { db, dialect } = await manager.data(view.connectionId);
      return { connectionId: view.connectionId, view, table, db, dialect, timezone: (await connectionTenantConfig(meta, view.connectionId))?.timezone ?? 'UTC' };
    }

    /** A refusal as a run tells it of one row: its reason, or its code. Anything that is no refusal is the server's own fault and fails the call. */
    const reasonOf = (error: unknown): string => {
      if (!(error instanceof AppError) || error.statusCode >= 500) throw error;
      const reason = (error.details as { reason?: unknown } | undefined)?.reason;
      return typeof reason === 'string' ? reason : error.code;
    };

    app.post(
      '/ledgers/:addOn/:ledger/make-items',
      { preHandler: app.rbac.require(SCHEMA_REMAP), config: { audit: audited('rbac') }, schema: { params: ledgerParams, body: makeItemsBody, response: { 200: makeItemsReply } } },
      async (request) => {
        const { addOn, ledger: ledgerId } = request.params;
        const { connectionId, label } = request.body;
        const limit = request.body.limit ?? 500;
        const view = await viewOf(connectionId);
        const { declared } = ledgerOf(view, addOn, ledgerId);
        if (declared.actions[ADOPT] === undefined) throw new NotFoundError('This ledger makes no items from another table.', { addOn, ledger: ledgerId });
        const at = tableOf(view, request.body.table);
        if (ownTable(view, addOn, at.id)) throw new ValidationFailedError(`${at.name} is one of the add-on's own tables.`, { table: at.id });
        if (at.primaryKey.length !== 1) throw new ValidationFailedError(`${at.name} has no single-column key, so its rows cannot be named.`, { table: at.id });
        if (!at.columns.has(label)) throw new ValidationFailedError(`${at.name} has no column ${JSON.stringify(label)}.`, { table: at.id, column: label });
        await refuseKeptColumns(request, at.table, [label]);
        const key = at.primaryKey[0]!;
        // The table as it is, with one more rule on it for this call alone: the row itself, named by the chosen column.
        const rule = { id: ADOPT_RULE, into: { addOn, ledger: ledgerId, action: ADOPT }, map: { what: { row: true }, name: label }, post: { on: { create: true } } } as unknown as TablePosting;
        const adopting: ResolvedTable = { ...at, table: { ...at.table, postings: [...(at.table.postings ?? []), rule] } };
        const target = await targetOf(view, adopting);
        let query = target.db.selectFrom(at.id as never).select(sql.ref(key).as('key')).orderBy(sql.ref(key)).limit(limit + 1);
        if (request.body.after !== undefined) query = query.where(sql.ref(key), '>', normalizeWriteValue(at.columns.get(key)!, request.body.after) as never);
        const found = (await query.execute()) as { key: unknown }[];
        const context = requestWriteContext(request, 'dashboard');
        const late = budget();
        const refused: { row: string; reason: string }[] = [];
        let made = 0;
        let skipped = 0;
        let done = 0;
        let last: unknown;
        for (const row of found.slice(0, limit)) {
          if (late() || refused.length >= REFUSALS_TOLD) break;
          try {
            const posted = await writes.post({
              target,
              pk: { [key]: row.key },
              posting: ADOPT_RULE,
              phase: 'post',
              context,
              announce: async (_row, postings) => {
                await tellPostings(app, { connectionId, view, postings, origin: 'dashboard', request });
              },
            });
            // A row the ledger has already: its own code answers nothing for it.
            if (posted.some((outcome) => outcome.rows > 0)) made += 1;
            else skipped += 1;
          } catch (error) {
            // One row that cannot be taken does not stop the rows after it.
            refused.push({ row: String(row.key), reason: reasonOf(error) });
          }
          done += 1;
          last = row.key;
        }
        const more = done < found.length;
        await app.rbac.audit(request, { category: 'data', action: 'ledger.items.made', connectionId, changes: { after: { addOn, ledger: ledgerId, table: at.id, label, made, skipped, refused: refused.length, more } } });
        return { made, skipped, refused, more, ...(more && last !== undefined ? { next: String(last) } : {}) };
      },
    );

    /**
     * Which of these a person may settle, and why: those Adminium does not ask for now, and those it goes on asking
     * for in vain (`asks`), which may be closed all the same. Not here: it is Adminium's.
     */
    async function notAsked(view: SnapshotView, ledger: ResolvedLedger, found: Awaited<ReturnType<typeof waitingReceipts>>, last: Awaited<ReturnType<typeof lastCatchUp>>): Promise<Map<string, { reason: string; left: boolean; asks?: true }>> {
      const out = new Map<string, { reason: string; left: boolean; asks?: true }>();
      if (found.length === 0) return out;
      const { db } = await manager.data(view.connectionId);
      const mine = (one: { addOn: string; ledger: string }): boolean => one.addOn === ledger.addOn && one.ledger === ledger.id;
      const known = new Map((last?.waits ?? []).filter(mine).map((wait): [string, Wait] => [wait.receipt, wait]));
      const past = await lastPast(db, ledgers, view.connectionId, ledger, found[0]!);
      const since = last?.away?.find(mine)?.since;
      for (const receipt of found) {
        const was = known.get(String(receipt.id));
        const gone = givenUp(receipt, { past, from: was?.since ?? since ?? Date.now() });
        const stops = ruleStops(ledgers, view, receipt);
        if (gone === 'counted-since' || was?.next === null) out.set(String(receipt.id), { reason: gone ?? was?.reason ?? 'too-old', left: true });
        else if (stops !== null) out.set(String(receipt.id), { reason: stops, left: false });
        else if (gone !== null) out.set(String(receipt.id), { reason: gone, left: true });
        else if (was !== undefined && askedInVain(receipt, was)) out.set(String(receipt.id), { reason: was.reason, left: false, asks: true });
      }
      return out;
    }

    /** What waits in every ledger here, for whoever keeps the add-ons: how much, since when, why, and when it is tried again. */
    app.get(
      '/ledgers/waiting',
      { preHandler: app.rbac.require(SCHEMA_REMAP), schema: { querystring: ledgerQuery, response: { 200: waitingReply } } },
      async (request) => {
        const { connectionId } = request.query;
        const view = await viewOf(connectionId);
        const here = ledgers.ledgersHere?.(view) ?? [];
        if (here.length === 0) return { ledgers: [] };
        const { db } = await manager.data(connectionId);
        const last = await lastCatchUp(meta, connectionId);
        const known = new Map((last?.waits ?? []).map((wait) => [`${wait.addOn}\u0000${wait.ledger}\u0000${wait.receipt}`, wait]));
        const readsWhole = wholeTableReader(meta, request);
        const out: z.infer<typeof waitingReply>['ledgers'] = [];
        for (const ledger of here) {
          const found = await waitingReceipts(db, ledger, { limit: WAITING_TOLD });
          if (found.length === 0) continue;
          const rows: (typeof out)[number]['rows'] = [];
          const stands = await notAsked(view, ledger, found, last);
          for (const receipt of found) {
            const wait = known.get(`${ledger.addOn}\u0000${ledger.id}\u0000${String(receipt.id)}`);
            const tableId = ledgers.tableOfRef?.(connectionId, receipt.sourceTable) ?? null;
            const table = tableId === null ? undefined : view.model.tables.find((candidate) => candidate.id === tableId);
            // Which row it is, only for somebody who reads that table whole.
            const reads = table !== undefined && (await request.can(`table:${connectionId}:${table.id}:read`)) && (await readsWhole(connectionId, table.id));
            const not = stands.get(String(receipt.id));
            rows.push({
              receipt: String(receipt.id),
              table: table?.label ?? table?.name ?? receipt.sourceTable,
              ...(reads ? { row: receipt.sourceRow } : {}),
              phase: receipt.phase,
              since: receipt.at?.toISOString() ?? null,
              tries: wait?.tries ?? 0,
              next: (not !== undefined && not.asks !== true) || wait === undefined || wait.next === null ? null : new Date(wait.next).toISOString(),
              left: not?.left === true,
              closes: not !== undefined,
              // (What stopped its rule may be mended since: it is asked for in a moment.)
              reason: not?.reason ?? (wait === undefined || RULE_STOPS.has(wait.reason) ? null : wait.reason),
            });
          }
          out.push({ addOn: ledger.addOn, ledger: ledger.id, waiting: await unplannedCount(db, ledger), rows });
        }
        return { ledgers: out };
      },
    );

    app.post(
      '/ledgers/:addOn/:ledger/proofs/lift',
      { preHandler: requireSession, config: { audit: audited('rbac') }, schema: { params: ledgerParams, body: liftProofsBody, response: { 200: liftProofsReply } } },
      async (request) => {
        const { addOn, ledger: ledgerId } = request.params;
        const { connectionId, action: actionId, person } = request.body;
        const view = await viewOf(connectionId);
        const { declared, resolved } = ledgerOf(view, addOn, ledgerId);
        const action = declared.actions[actionId];
        if (resolved === null || action?.proof === undefined) throw new NotFoundError('This ledger has no such action that asks for a proof.', { addOn, ledger: ledgerId, action: actionId });
        const { of } = action.proof;
        const strange = Object.keys(person).find((input) => !of.includes(input));
        if (strange !== undefined) throw new ValidationFailedError(`"${strange}" does not say who the person is: name them by ${of.map((input) => `"${input}"`).join(', ')}.`, { person: strange });
        const { db } = await manager.data(connectionId);
        if (!(await (await knowsThePeople(request, { connectionId, action, ledger: resolved, db }))(person))) throw new ForbiddenError('Only somebody who reads this person\'s details may let them try again.', 'TABLE_FORBIDDEN', { action: actionId });
        // Named by their row alone, they are counted by the address in it as well: both are lifted.
        const said: Record<string, unknown> = { ...person };
        const places = proofPlaces(action, resolved);
        for (const at of places) {
          if (!at.link || person[at.input] === undefined) continue;
          const others = places.filter((other) => !other.link && other.table.id === at.table.id && said[other.input] === undefined);
          if (others.length === 0) continue;
          const row = (await db.selectFrom(at.table.id as never).select(others.map((other) => sql.ref(other.column).as(other.column)) as never).where(sql.ref(at.column), '=', normalizeWriteValue(at.table.columns.get(at.column)!, person[at.input]) as never).executeTakeFirst()) as Row | undefined;
          for (const other of others) said[other.input] = row?.[other.column] ?? undefined;
        }
        // …and named by the address alone, by each row that holds it.
        const people: Record<string, unknown>[] = [said];
        for (const at of places) {
          if (at.link || typeof person[at.input] !== 'string' || !at.table.columns.has(at.column)) continue;
          for (const link of places.filter((other) => other.link && other.table.id === at.table.id && said[other.input] === undefined)) {
            const rows = (await db.selectFrom(at.table.id as never).select(sql.ref(link.column).as('key') as never).where(sql<boolean>`lower(trim(${sql.ref(at.column)})) = ${(person[at.input] as string).trim().toLowerCase()}`).limit(LIFTED_ROWS_MAX).execute()) as { key: unknown }[];
            for (const row of rows) people.push({ ...said, [link.input]: row.key });
          }
        }
        const names = ['staff', 'public'].flatMap((side) => people.flatMap((said) => proofPeopleOf(action, said, { scope: [connectionId, addOn, side], keyOf: (ref) => resolved.table(ref)?.primaryKey[0] })));
        const lifted = ledgers.proofs?.lift(names) ?? false;
        if (lifted) await app.rbac.audit(request, { category: 'data', action: 'ledger.proofs-lifted', connectionId, changes: { after: { addOn, ledger: ledgerId, action: actionId } } });
        return { lifted };
      },
    );

    app.post(
      '/ledgers/:addOn/:ledger/catch-up',
      { preHandler: app.rbac.require(SCHEMA_REMAP), config: { audit: audited('rbac') }, schema: { params: ledgerParams, body: catchUpBody, response: { 200: catchUpReply } } },
      async (request) => {
        const { addOn, ledger: ledgerId } = request.params;
        const { connectionId } = request.body;
        const limit = request.body.limit ?? 200;
        const view = await viewOf(connectionId);
        const { resolved } = ledgerOf(view, addOn, ledgerId);
        if (resolved === null) throw new NotFoundError("This ledger's tables are not on this connection.", { addOn, ledger: ledgerId });
        const { db } = await manager.data(connectionId);
        // One that could not be worked out stays where it is: the next call starts after it.
        const named = request.body.receipts;
        const found = await waitingReceipts(db, resolved, { limit: limit + 1, after: request.body.after, only: named });
        // One that a count since may have in it is worked out only for somebody who asks for it by name.
        const past = named !== undefined || found.length === 0 ? null : await lastPast(db, ledgers, connectionId, resolved, found[0]!);
        // The one who asked, and the add-on told it is the system catching up (never a customer, whoever saved first).
        const context = { ...requestWriteContext(request, 'dashboard'), origin: 'automation' as const };
        const refused: { receipt: string; reason: string }[] = [];
        /** A phase of a row that gave no answer: asked once a call, for every line of the row that waits for it. */
        const asked = new Set<string>();
        const late = budget();
        let planned = 0;
        let done = 0;
        let last: string | number | undefined;
        for (const receipt of found.slice(0, limit)) {
          if (late()) break;
          done += 1;
          last = receipt.id;
          // One call plans a phase for every line of the row it waits for.
          const once = `${receipt.sourceTable}\u0000${receipt.sourceRow}\u0000${receipt.posting}\u0000${receipt.phase}`;
          if (asked.has(once)) continue;
          if (past !== null && Number(receipt.id) < past) {
            refused.push({ receipt: String(receipt.id), reason: 'counted-since' });
            continue;
          }
          const answer = await catchUpOne({ meta, manager, ledgers, writes }, { view, ledger: resolved, receipt, context, tell: (postings) => tellPostings(app, { connectionId, view, postings, origin: 'automation', request }) });
          if (answer.state === 'answered') planned += answer.planned;
          // One that cannot be worked out yet goes on waiting, and is said so; the next is tried.
          if (answer.state !== 'waits') continue;
          asked.add(once);
          refused.push({ receipt: String(receipt.id), reason: answer.reason });
        }
        const left = await unplannedCount(db, resolved);
        const more = done < found.length;
        await app.rbac.audit(request, { category: 'data', action: 'ledger.caught-up', connectionId, changes: { after: { addOn, ledger: ledgerId, planned, refused: refused.length, left } } });
        return { planned, refused, left, ...(more && last !== undefined ? { next: String(last) } : {}) };
      },
    );

    app.post(
      '/ledgers/:addOn/:ledger/close',
      { preHandler: app.rbac.require(SCHEMA_REMAP), config: { audit: audited('rbac') }, schema: { params: ledgerParams, body: closeBody, response: { 200: closeReply } } },
      async (request) => {
        const { addOn, ledger: ledgerId } = request.params;
        const { connectionId, receipts } = request.body;
        const view = await viewOf(connectionId);
        const { resolved } = ledgerOf(view, addOn, ledgerId);
        if (resolved === null) throw new NotFoundError("This ledger's tables are not on this connection.", { addOn, ledger: ledgerId });
        const { db } = await manager.data(connectionId);
        const found = await waitingReceipts(db, resolved, { limit: receipts.length, only: receipts });
        // Only one a person may settle: another may be answered at this moment. (One that is, meanwhile, is no longer waiting: it is not closed.)
        const stands = await notAsked(view, resolved, found, await lastCatchUp(meta, connectionId));
        const mine = found.filter((receipt) => stands.has(String(receipt.id)));
        const closed = await closeReceipts(db, resolved, mine.map((receipt) => receipt.id));
        const left = await unplannedCount(db, resolved);
        const rows = mine.map((receipt) => ({ receipt: String(receipt.id), table: receipt.sourceTable, row: receipt.sourceRow, posting: receipt.posting, phase: receipt.phase }));
        await app.rbac.audit(request, { category: 'data', action: 'ledger.closed', connectionId, changes: { after: { addOn, ledger: ledgerId, closed, rows } } });
        return { closed, left };
      },
    );

    /** The rule of a row by its id: one on its own table, or on a table whose rows hang under it. */
    function ruleOver(view: SnapshotView, source: ResolvedTable, id: string, into: { addOn: string; ledger: string }): TablePosting | null {
      const here = (posting: TablePosting): boolean => posting.id === id && posting.into.addOn === into.addOn && posting.into.ledger === into.ledger;
      const own = (source.table?.postings ?? []).find((posting) => here(posting) && posting.via === undefined);
      if (own !== undefined) return own;
      for (const link of view.model.relations) {
        if (link.through !== null || link.to.tableId !== source.id || link.from.columns.length !== 1) continue;
        const under = (view.model.tables.find((table) => table.id === link.from.tableId)?.postings ?? []).find((posting) => here(posting) && posting.via === link.from.columns[0]);
        if (under !== undefined) return under;
      }
      return null;
    }

    app.post(
      '/ledgers/:addOn/:ledger/again',
      { preHandler: requireSession, config: { audit: audited('rbac') }, schema: { params: ledgerParams, body: againBody, response: { 200: againReply } } },
      async (request) => {
        const { addOn, ledger: ledgerId } = request.params;
        const { connectionId, row, posting } = request.body;
        const view = await viewOf(connectionId);
        const { declared, resolved } = ledgerOf(view, addOn, ledgerId);
        // One answer for a table, a rule and a row that are not there, and for a row out of the person's reach.
        const missing = () => new NotFoundError('There is no such row to work out again.', { addOn, ledger: ledgerId });
        const tableId = ledgers.tableOfRef?.(connectionId, request.body.table) ?? null;
        if (resolved === null || tableId === null || !(await request.can(`table:${connectionId}:${tableId}:read`))) throw missing();
        const source = tableOf(view, tableId);
        const rule = ruleOver(view, source, posting, { addOn, ledger: ledgerId });
        const again = rule === null ? undefined : declared.actions[rule.into.action]?.again;
        // (A rule that records what an order used is written from the order's price, once: it is no row of its own to ask for.)
        if (rule === null || again === undefined || source.primaryKey.length !== 1 || source.table?.adjust?.uses === posting) throw missing();
        const right = resolved.table(again.table);
        const denied = () => new ForbiddenError('Working a row out again takes the right to correct it.', 'TABLE_FORBIDDEN', { table: again.table, needs: again.may });
        if (right === null || !(await request.can(`table:${connectionId}:${right.id}:${again.may}`))) throw denied();
        // Somebody who corrects only some rows works out only what they are held to as well: never a row their correcting does not reach.
        // (A right to add has no limit of its own: how far they read or change those rows says it.)
        let some = false;
        for (const action of again.may === 'update' ? (['update'] as const) : (['read', 'update'] as const)) some ||= !(await requestReadsWhole(meta, request, connectionId, right.id, action));
        if (some && (await requestReadsWhole(meta, request, connectionId, source.id))) throw denied();
        const stored = await readReachedRow({ meta, data: (id) => manager.data(id), resolve: (one) => app.rbac.resolve(one) }, request, connectionId, source.id, row);
        if (stored === undefined) throw missing();

        const key = source.primaryKey[0]!;
        const { db } = await manager.data(connectionId);
        const receipts = await receiptsOfSource(db, resolved, { table: ledgers.refOf(connectionId, source.id), row: String(stored[key]) });
        // What nobody planned yet comes first, in the order it came; only then what was planned and produced nothing.
        // A receipt of a rule that is not there any more may be this one's under its old id: what it did, it did.
        const renamed = receipts.some((receipt) => receipt.ledger === ledgerId && receipt.posting !== posting && ruleOver(view, source, receipt.posting, { addOn, ledger: ledgerId }) === null);
        const waits = renamed ? [] : [...new Set(receipts.filter((receipt) => receipt.posting === posting && receipt.ledger === ledgerId && receipt.state === 'unplanned').map((receipt) => receipt.phase))];
        const context = { ...requestWriteContext(request, 'dashboard'), origin: 'automation' as const };
        const answer: z.infer<typeof againReply> = { state: 'not-due', rows: 0 };
        try {
          for (const run of renamed ? [] : waits.length > 0 ? waits.map((phase) => ({ phase, catchUp: true })) : [{ phase: 'post' as const, again: true }]) {
            const posted = await writes.post({
              target: await targetOf(view, source),
              pk: { [key]: stored[key] },
              posting,
              ...run,
              context,
              announce: async (_row, postings) => {
                await tellPostings(app, { connectionId, view, postings, origin: 'automation', request });
              },
            });
            answer.rows += posted.reduce((sum, outcome) => sum + outcome.rows, 0);
            if (posted.length > 0) answer.state = answer.rows > 0 ? 'made' : 'nothing';
          }
        } catch (error) {
          // The reason alone: what a refusal says of the ledger's own rows is not everybody's who corrects one.
          answer.state = 'refused';
          answer.reason = reasonOf(error);
        }
        await app.rbac.audit(request, { category: 'data', action: 'ledger.worked-out-again', connectionId, changes: { after: { addOn, ledger: ledgerId, table: source.id, row: String(stored[key]), posting, state: answer.state, rows: answer.rows } } });
        return answer;
      },
    );
  };
}
