// SPDX-License-Identifier: MIT
/**
 * Automation rules (`/api/v1/automations`, 42-automations-and-workflow-
 * logs.md). Every route is behind `system:automations:manage` — one key
 * this wave, gating reads and writes alike.
 *
 * --- The save is where authority is checked --------------------------
 *
 * A run executes as the SYSTEM principal: it writes records without a
 * per-table grant check, because there is no user standing behind it. What
 * keeps that honest is this route. Every save re-resolves, FOR THE SAVING
 * USER, `read` on the trigger table, `create` on every table a Create-record
 * step names and `update` on the record table for an Update-field step, and
 * refuses with a 403 that names the table. A rule can never make its author
 * more powerful than they were when they saved it.
 *
 * (Re-validating on a later role change is a residual. Today, revoking
 * somebody's table access does not disarm the rules they already wrote —
 * which is why the key is seeded to super-admin only.)
 *
 * --- Enabling is a second, softer gate ------------------------------
 *
 * A half-built rule saves fine; it just cannot be switched on. `POST` with
 * "Enable immediately" stores it PAUSED and says so in the reply, and
 * `PATCH { enabled: true }` on an unfinished rule is a 422 naming the first
 * unfinished step — which is what the card's toggle snapping back and the
 * toast are built on.
 */

import { closedToOthers } from '../../connections/closed-to-others.js';
import { narrowToWorkspace } from '../../workspaces/list-filter.js';
import { shownInFilter, shownInOf, shownInSeenOnly } from '../../workspaces/shown-in.js';
import { assertNotPrivate } from '../../crud/row-limit.js';
import { reachOfRequest, requestReadsWhole } from '../../crud/row-reach-request.js';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import {
  automationRunsRepo,
  automationsRepo,
  pagesRepo,
  rolesRepo,
  settingsRepo,
  workspacesRepo,
  type Automation,
  type EnqueueJobInput,
  type Job,
  type MetaDb,
  TEXT_TEMPLATE_FALLBACK_LOCALE,
  textTemplatesRepo,
  userPrefsRepo,
} from '@adminium/meta';

import { audited, auditExempt } from '../../audit/coverage.js';
import type { ConnectionManager } from '../../connections/manager.js';
import { AppError, ForbiddenError, NotFoundError, ValidationFailedError } from '../../errors.js';
import { addressableTables, childTablesFor } from '../../connections/child-tables.js';
import { loadSnapshotView } from '../../data-io/snapshot-view.js';
import type { ResolvedColumn, ResolvedTable, SnapshotView } from '../../crud/identifiers.js';
import type { EffectiveModel, EffectiveTable } from '../../connections/effective-schema.js';
import { peopleTablesOf } from '../../people/tables-of.js';
import { pkLabel } from '../../crud/records.js';
import { labelColumnFor } from '../../crud/labels.js';
import type { Row } from '../../crud/mask.js';
import { PERMISSIONS } from '../../rbac/permissions.js';
import { heldBackOf } from '../../automations/first-starts.js';
import { forgetSpellsIfChosenAnew, nextTickFor } from '../../automations/schedule.js';
import { walkRule, type RunnerDeps } from '../../automations/runner.js';
import { companiesTablesOn } from '../../leads/companies.js';
import { freeRegisters } from '../../leads/registers.js';
import { isAddressColumn, relatedTargets } from '../../automations/related.js';
import { readViewForUser } from '../../crud/read-view.js';
import { liveTemplateKeySet, templateFamilies } from '../../automations/templates.js';
import { findStep, linkTargetOf, stepLookupOf, stepsOn } from '../../automations/add-on-steps.js';
import { labelEdits, labelIn, packageScope, withEdit } from '../../i18n/label-for.js';
import { grantKeyOf } from '../../installs/resolve.js';
import { loadAppParts, partIsOn } from '../../rbac/app-parts.js';
import { firstIncompleteNode, holdsAddOnStep, isOwnTable, requiredGrants, resolveRule, ruleWarnings, type RuleSteps } from '../../automations/validate.js';
import { historyToldBy } from '../../automations/told-changes.js';
import { historyPermission, requestReadsHistory } from '../../rbac/row-history.js';
import type { AddOnInstalls } from '../../apps/table-ref.js';
import { automationHashOf } from '../../apps/manifest-automations.js';
import { redactWebhookSecrets, sealWebhookSecrets } from '../../automations/webhook-secrets.js';
import { watchColumnFor } from '../../automations/watch-columns.js';
import { isDateColumn } from '../../automations/relative-time.js';
import {
  automationCreateBody,
  automationDeleteReply,
  automationIdParams,
  automationPatchBody,
  automationSourcesQuery,
  automationSourcesReply,
  automationStatsQuery,
  automationStatsReply,
  automationTestBody,
  automationTestReply,
  automationsListQuery,
  automationsListReply,
  ruleViewSchema,
  type RuleView,
} from './schema.js';
import { dayBoundsFor, DAY_MS } from './time.js';
import type { TrialPolicy } from '../../trial/policy.js';
import { triggerTableOf } from '../../automations/trigger-table.js';

export interface AutomationsRoutesDeps {
  meta: MetaDb;
  manager: ConnectionManager;
  secret: string;
  enqueue(input: EnqueueJobInput): Promise<Job>;
  /** Rebuild the matcher's index after every rule write. */
  onRulesChanged?: (() => Promise<void> | void) | undefined;
  now?: (() => number) | undefined;
  blockLoopback?: boolean | undefined;
  /** Trial mode and the hosted profile (`trial/policy.ts`): a webhook step is refused at the save in trial mode. Default: allowed. */
  policy?: Pick<TrialPolicy, 'allows'> | undefined;
  /** Test seam for the dry run's transport and outbound HTTP. */
  runner?: Partial<RunnerDeps> | undefined;
  /** What is installed where, read fresh: the steps add-ons give to a rule. Absent: none is offered or judged. */
  installs?: (() => Promise<AddOnInstalls>) | undefined;
  /** Whether a text provider is connected and its key opens. Absent: the sources say nothing about texts' provider. */
  textsConnected?: (() => Promise<boolean>) | undefined;
}

const THIRTY_DAYS = 30 * DAY_MS;
const SEVEN_DAYS = 7 * DAY_MS;

export function automationsRoutes(deps: AutomationsRoutesDeps): FastifyPluginAsyncZod {
  const { meta, manager } = deps;
  const now = deps.now ?? Date.now;
  const rules = automationsRepo(meta);
  const runs = automationRunsRepo(meta);

  /** The steps installed add-ons give on one database, as they stand now; undefined where nothing can be asked. */
  async function stepsFor(connectionId: string | null): Promise<RuleSteps | undefined> {
    if (deps.installs === undefined) return undefined;
    if (connectionId === null) return () => ({ state: 'no-add-on' });
    const installs = await deps.installs();
    return (addOn, step) => findStep(installs, connectionId, addOn, step);
  }

  /** The text templates a Send text step may name, each by its US English words (what the step's counter shows). */
  async function liveTextTemplates(): Promise<{ key: string; name: string; body: string }[]> {
    const repo = textTemplatesRepo(meta);
    const out = [];
    for (const key of await repo.liveKeys()) {
      const row = await repo.findSendable(key, TEXT_TEMPLATE_FALLBACK_LOCALE);
      if (row !== null) out.push({ key, name: row.name, body: row.body });
    }
    return out;
  }

  /** The columns of a table that name a row of a table of people, one hop (a link, or a column that copies one): a step's person. */
  function personLinksOf(view: SnapshotView, table: ResolvedTable, people: ReadonlySet<string>): { personLinks?: { column: string; table: string }[] } {
    if (people.size === 0) return {};
    const out: { column: string; table: string }[] = [];
    for (const column of table.columns.keys()) {
      const target = linkTargetOf(view, table, column);
      if (target !== null && people.has(target.tableId)) out.push({ column, table: target.tableId });
    }
    return out.length === 0 ? {} : { personLinks: out };
  }

  /** The column a table's rows are shown by in a picker, or null. */
  function labelColumnOf(view: SnapshotView, tableId: string | null): string | null {
    if (tableId === null) return null;
    try {
      return labelColumnFor(view, view.table(tableId));
    } catch {
      return null;
    }
  }

  /** The one column a table's rows are told apart by, or null when it has none or several. */
  function keyColumnOf(view: SnapshotView, tableId: string | null): string | null {
    if (tableId === null) return null;
    try {
      const key = view.table(tableId).primaryKey;
      return key.length === 1 ? (key[0] as string) : null;
    } catch {
      return null;
    }
  }

  /** The tables of a database an app declares as people (not companies), by id. */
  async function peopleTableIds(connectionId: string, model: EffectiveModel): Promise<Set<string>> {
    return new Set((await peopleTablesOf(meta).all(connectionId, model)).filter((table) => table.kind === 'people').map((table) => table.table));
  }

  /** The view a rule is checked in when a person saves it: their own read of the schema, column limits included. */
  async function authorViewFor(request: FastifyRequest, connectionId: string | null) {
    const whole = await viewFor(connectionId);
    const userId = request.user?.id;
    return whole === null || userId === undefined ? whole : readViewForUser(meta, userId, whole);
  }

  /** The schema a rule's warnings are read from: never a reason to fail a read of the rule. */
  function quietViews(): (connectionId: string | null) => Promise<Awaited<ReturnType<typeof viewFor>>> {
    const seen = new Map<string, Promise<Awaited<ReturnType<typeof viewFor>>>>();
    return (connectionId) => {
      if (connectionId === null) return Promise.resolve(null);
      const held = seen.get(connectionId);
      if (held !== undefined) return held;
      const loading = viewFor(connectionId).catch(() => null);
      seen.set(connectionId, loading);
      return loading;
    };
  }

  async function viewFor(connectionId: string | null) {
    if (connectionId === null) return null;
    try {
      return await loadSnapshotView(meta, connectionId);
    } catch {
      throw new ValidationFailedError('That connection has no schema snapshot yet.', {
        connectionId,
      });
    }
  }

  type RulePart = NonNullable<NonNullable<RuleView['managed']>['part']>;
  interface RuleOwner {
    name: string;
    kind: 'app' | 'add-on';
    /** The app's parts by id, in its manifest's order; empty for an app without parts, and for an add-on. */
    parts: ReadonlyMap<string, RulePart>;
  }

  /**
   * What shipped a rule: its manifest's key, name and kind — its key alone
   * once that manifest is gone — and the parts of the app's install on the
   * rule's database, named for `locale`.
   */
  async function ownerOf(key: string, connectionId: string | null, locale: string): Promise<RuleOwner> {
    // key-wide: the owner's name and kind are its manifest's, the same on every copy; its parts are read from the copy on the rule's database.
    const rows = await meta.db.selectFrom('adminium_manifests').select(['id', 'manifest', 'kind', 'connectionId', 'manifestKey', 'instanceSlug']).where('manifestKey', '=', key).execute();
    const row = rows.find((one) => one.connectionId === connectionId) ?? rows.find((one) => one.connectionId === null) ?? rows[0];
    if (row === undefined) return { name: key, kind: 'add-on', parts: new Map() };
    interface Declared { name?: unknown; modules?: unknown }
    let manifest: Declared | null = null;
    try {
      manifest = (typeof row.manifest === 'string' ? JSON.parse(row.manifest) : row.manifest) as Declared | null;
    } catch {
      manifest = null;
    }
    const name = typeof manifest?.name === 'string' && manifest.name !== '' ? manifest.name : key;
    const kind = row.kind === 'app' ? 'app' : 'add-on';
    const parts = new Map<string, RulePart>();
    const declared = kind === 'app' && Array.isArray(manifest?.modules) ? (manifest.modules as { id: string; label: Record<string, string> }[]) : [];
    if (declared.length > 0) {
      const state = (await loadAppParts(meta, [key])).get(row.id);
      const edits = await labelEdits(meta, packageScope('app', key), grantKeyOf(row), locale);
      for (const [order, part] of declared.entries()) {
        parts.set(part.id, { id: part.id, name: labelIn(edits, part.label, locale, `part:${part.id}`) ?? part.id, order, on: partIsOn(state, part.id) });
      }
    }
    return { name, kind, parts };
  }

  /** {@link ownerOf} for one request: each app's manifest is read once, however many of its rules are listed. */
  function ownersFor(request: FastifyRequest): (key: string, connectionId: string | null) => Promise<RuleOwner> {
    const held = new Map<string, Promise<RuleOwner>>();
    let locale: Promise<string> | undefined;
    return (key, connectionId) => {
      const id = JSON.stringify([key, connectionId]);
      let owner = held.get(id);
      if (owner === undefined) {
        locale ??= readerOf(request);
        owner = locale.then((reader) => ownerOf(key, connectionId, reader));
        held.set(id, owner);
      }
      return owner;
    };
  }

  const readerOf = async (request: FastifyRequest): Promise<string> =>
    request.user === null || request.user === undefined ? 'en-US' : (await userPrefsRepo(meta).resolve(request.user.id)).locale;

  const readFirstStarts = () => settingsRepo(meta).get('automations.firstStarts');

  async function toView(
    rule: Automation,
    stats: Map<string, { runs: number; succeeded: number; failed: number }>,
    owners: ReturnType<typeof ownersFor>,
    views: ReturnType<typeof quietViews> = quietViews(),
    firstStarts: ReturnType<typeof readFirstStarts> = readFirstStarts(),
  ): Promise<RuleView> {
    const owner = rule.managedBy === null || rule.templateKey === null ? null : await owners(rule.managedBy, rule.connectionId);
    const incomplete = firstIncompleteNode(rule.graph, await stepsFor(rule.connectionId));
    const period = stats.get(rule.id) ?? { runs: 0, succeeded: 0, failed: 0 };
    const finished = period.succeeded + period.failed;
    return ruleViewSchema.parse({
      id: rule.id,
      connectionId: rule.connectionId,
      name: rule.name,
      description: rule.description,
      enabled: rule.enabled,
      trigger: rule.trigger,
      // A webhook's header value never leaves the server.
      graph: redactWebhookSecrets(rule.graph),
      timeSavedMinutes: rule.timeSavedMinutes,
      nextRunAt: rule.nextRunAt,
      valid: incomplete === null,
      incompleteNodeId: incomplete?.id ?? null,
      warnings: ruleWarnings(rule.trigger, rule.graph, await views(rule.connectionId)),
      stats: {
        runs30d: period.runs,
        successRate30d: finished === 0 ? null : period.succeeded / finished,
        lastRunAt: rule.lastRunAt,
      },
      managed:
        owner === null
          ? null
          : { key: rule.managedBy, name: owner.name, kind: owner.kind, templateKey: rule.templateKey, edited: rule.contentHash === null || automationHashOf(rule) !== rule.contentHash, part: rule.module === null ? null : (owner.parts.get(rule.module) ?? null) },
      heldBack: heldBackOf(await firstStarts, rule),
      createdAt: rule.createdAt,
      updatedAt: rule.updatedAt,
    });
  }

  /** One column as the builder is told of it. */
  function columnOf(table: ResolvedTable, column: ResolvedColumn) {
    return {
      name: column.name,
      label: table.table.columns.find((c) => c.name === column.name)?.label ?? column.name,
      logicalType: column.logicalType,
      isPk: column.isPrimaryKey,
      pii: column.masked || column.secret,
      emailLike: isAddressColumn(table, column.name),
      dateLike: isDateColumn(column),
      // Holds a staff member: a step may tell "the person in this column".
      ...(table.table.columns.find((c) => c.name === column.name)?.staff === true ? { staff: true } : {}),
    };
  }

  /** Where a table's links lead, for a step that reaches one hop: only tables the asker may read. */
  async function linksOf(view: SnapshotView, table: ResolvedTable, connectionId: string, request: FastifyRequest) {
    const out = [];
    for (const { link, target } of relatedTargets(view, table)) {
      if (isOwnTable(target.table) || !(await request.can(`table:${connectionId}:${target.table.id}:read`))) continue;
      out.push({
        column: link,
        table: target.table.id,
        label: target.table.table.label ?? target.table.name,
        columns: [...target.table.columns.values()].filter((column) => !column.secret && column.unreadable !== true).map((column) => columnOf(target.table, column)),
      });
    }
    return out;
  }

  /**
   * The tables that list people against a table's rows (its `belongs` ways
   * `through` them), for a step to "the people listed": only those the asker
   * may read, as a step's other tables are.
   */
  async function listingsOf(model: SnapshotView['model'], table: EffectiveTable, connectionId: string, request: FastifyRequest) {
    const out: { table: string; label: string }[] = [];
    for (const way of table.belongs ?? []) {
      // A listing that names the people of a row it links to holds nobody of its own to tell.
      if (!('through' in way) || way.through.user === undefined || out.some((one) => one.table === way.through.table)) continue;
      const list = model.tables.find((candidate) => candidate.id === way.through.table);
      if (list === undefined || closedToOthers(list) || !(await request.can(`table:${connectionId}:${list.id}:read`))) continue;
      out.push({ table: list.id, label: list.label ?? list.name });
    }
    return out;
  }

  /** D2 — the SAVING USER must already hold every grant the rule will use. */
  async function assertAuthorGrants(
    request: FastifyRequest,
    rule: { trigger: Automation['trigger']; graph: Automation['graph']; connectionId: string | null },
  ): Promise<void> {
    // With the schema, so a table reached through a link counts: reading a related row is reading its table.
    const view = await viewFor(rule.connectionId).catch(() => null);
    await assertAuthorReadsHistory(request, rule);
    for (const { permission, table } of requiredGrants(rule.trigger, rule.graph, rule.connectionId, view, await stepsFor(rule.connectionId))) {
      if (await request.can(permission)) continue;
      throw new ForbiddenError(
        `You do not have access to ${table}, so this rule cannot use it.`,
        'TABLE_FORBIDDEN',
        { permission, table },
      );
    }
    await assertAuthorReadsWhole(request, rule, view);
  }

  /** A rule set off by a change tells of it: of a table that keeps its history, only by somebody who reads all of it (`automations/told-changes.ts`). */
  async function assertAuthorReadsHistory(request: FastifyRequest, rule: { trigger: Automation['trigger'] }): Promise<void> {
    const told = await historyToldBy(meta, rule.trigger);
    if (told === null || (await requestReadsHistory(meta, request, told.connectionId, told.table))) return;
    throw new ForbiddenError(`Your role does not read the history of ${told.table}, so no rule of yours can tell what changes there.`, 'TABLE_FORBIDDEN', { permission: historyPermission(told.connectionId, told.table), table: told.table, reason: 'history' });
  }

  /**
   * WHOSE ROWS A RULE READS. A rule runs as the system: it is handed every
   * row of the table it watches, and of each table it reads beside it, and
   * its steps send what they read wherever its author says. So its author
   * must be somebody who reads EVERY row of those tables — a person held to
   * their own deals who could write "on any deal, mail me" would read
   * everybody's by mail, and one who changes only their own could write
   * "on any deal, set the owner". Asked whenever a rule is saved, switched on, copied
   * or tried, of whoever does it.
   */
  async function assertAuthorReadsWhole(
    request: FastifyRequest,
    rule: { trigger: Automation['trigger']; graph: Automation['graph']; connectionId: string | null },
    known?: SnapshotView | null,
  ): Promise<void> {
    if (rule.connectionId === null) return;
    // Nearly everyone: nothing could limit them, and nothing more is read.
    if ((await reachOfRequest(meta, request, rule.connectionId)) === null) return;
    const view = known === undefined ? await viewFor(rule.connectionId).catch(() => null) : known;
    for (const { permission, table } of requiredGrants(rule.trigger, rule.graph, rule.connectionId, view, await stepsFor(rule.connectionId))) {
      // What the rule reads, and the row it changes: each of a table its author reaches every row of, for that.
      const action = permission.endsWith(':read') ? 'read' : permission.endsWith(':update') ? 'update' : null;
      // A private table: for everybody, whatever the rule would do there, and said as what it is.
      assertNotPrivate(view?.linkTable(table) ?? null, 'no rule reads or changes it');
      if (action === null) continue;
      if (await requestReadsWhole(meta, request, rule.connectionId, table, action)) continue;
      throw new ForbiddenError(`Your role reaches only some rows of ${table}, so this rule cannot use it.`, 'TABLE_FORBIDDEN', { permission, table, reason: 'row-limit' });
    }
  }

  async function validateOrThrow(
    request: FastifyRequest,
    input: {
      trigger: Automation['trigger'];
      graph: Automation['graph'];
      connectionId: string | null;
    },
  ): Promise<void> {
    const view = await authorViewFor(request, input.connectionId);
    resolveRule(input.trigger, input.graph, {
      // As its author reads the schema: a rule names no column their role is not shown, its own or one a link leads to.
      view,
      templateKeys: await liveTemplateKeySet(meta),
      textTemplateKeys: new Set(await textTemplatesRepo(meta).liveKeys()),
      blockLoopback: deps.blockLoopback ?? process.env['NODE_ENV'] === 'production',
      blockPrivate: deps.manager.networkPolicy === 'strict',
      steps: await stepsFor(input.connectionId),
      // Trial mode: a webhook step is refused at the save.
      policy: deps.policy,
      // A step's person is a row of a table an app declares as people: the record's own, or one link away.
      ...(view === null || input.connectionId === null ? {} : { peopleTables: await peopleTableIds(input.connectionId, view.model) }),
    });
  }

  /** A schedule rule's first tick, and a figure rule's first check; record rules park at null. */
  function firstTick(trigger: Automation['trigger'], at: number): number | null {
    return trigger.kind === 'schedule' || trigger.kind === 'figure' ? nextTickFor(trigger.schedule, at) : null;
  }

  async function changed(): Promise<void> {
    await deps.onRulesChanged?.();
  }

  return async (app) => {
    // A "Shown in" names only the workspaces this person sees.
    app.addHook('preSerialization', shownInSeenOnly(meta));
    const guard = app.rbac.require(PERMISSIONS.automationsManage);

    app.get(
      '/automations',
      {
        preHandler: guard,
        config: { audit: auditExempt('read-only rule list') },
        preSerialization: narrowToWorkspace(() => app.rbac.meta, 'rules', (row) => row['connectionId'] as string | null),
        schema: { querystring: automationsListQuery, response: { 200: automationsListReply } },
      },
      async (request) => {
        const rows = await rules.list(
          request.query.connectionId === undefined ? {} : { connectionId: request.query.connectionId },
        );
        const stats = await runs.perRule(now() - THIRTY_DAYS);
        const views = quietViews();
        const firstStarts = readFirstStarts();
        const owners = ownersFor(request);
        return { rules: await Promise.all(rows.map((row) => toView(row, stats, owners, views, firstStarts))) };
      },
    );

    // --- static segments, registered before the `:id` matcher ---------------

    app.get(
      '/automations/sources',
      {
        preHandler: guard,
        config: { audit: auditExempt('read-only source catalogue') },
        schema: { querystring: automationSourcesQuery, response: { 200: automationSourcesReply } },
      },
      async (request) => {
        // Asked first: a workspace this person cannot see is not found, before any work.
        const inWorkspace = await shownInFilter(meta, request, 'email-template', request.query.workspaceId);
        const reader = await readerOf(request);
        const connections = await manager.connections.list();
        const out: (typeof automationSourcesReply)['_output']['connections'] = [];
        for (const connection of connections) {
          let view;
          try {
            view = await loadSnapshotView(meta, connection.id);
          } catch {
            // Never introspected: it has no tables to offer, and saying so by
            // omission is better than an empty card with a spinner.
            continue;
          }
          const pages = await pagesRepo(meta).listForConnection(connection.id);
          // Resolved before the loop: every table's child edges are checked
          // against the same set (`child-tables.ts` says why).
          const offered = addressableTables(view.model);
          // The tables an app declares as people: what a step's person may be read from.
          const people = await peopleTableIds(connection.id, view.model);
          const tables = [];
          for (const table of view.model.tables) {
            // The view indexes neither a system table nor an excluded one, so
            // both are skipped BEFORE they are resolved: an app installed with
            // sample data leaves an excluded ledger table behind, and
            // resolving it answered this whole request with a 422.
            if (table.system || table.excluded === true) continue;
            // …nor a private one: no rule reads it, so none is offered it.
            if (closedToOthers(table)) continue;
            const resolved = view.table(`${table.schema}.${table.name}`);
            const permission = (action: string): string =>
              `table:${connection.id}:${resolved.id}:${action}`;
            const page = pages.find((row) => sourceTableOf(row) === resolved.id);
            tables.push({
              id: resolved.id,
              label: resolved.table.label ?? resolved.name,
              canRead: await request.can(permission('read')),
              canCreate: await request.can(permission('create')),
              canUpdate: await request.can(permission('update')),
              watch: {
                created: watchColumnFor(resolved, 'created')?.column ?? null,
                updated: watchColumnFor(resolved, 'updated')?.column ?? null,
              },
              columns: [...resolved.columns.values()].map((column) => columnOf(resolved, column)),
              links: await linksOf(view, resolved, connection.id, request),
              listings: await listingsOf(view.model, resolved.table, connection.id, request),
              // The picker seed — only edges a mapping can store.
              children: childTablesFor(view.model, resolved.id, offered),
              pageSlug: page?.slug ?? null,
              ...(people.has(resolved.id) ? { people: true as const } : {}),
              ...personLinksOf(view, resolved, people),
            });
          }
          const steps = [];
          for (const installed of deps.installs === undefined ? [] : stepsOn(await deps.installs(), connection.id)) {
            // The step's words as somebody here reworded them, in the reader's language.
            const edits = await labelEdits(meta, packageScope('add-on', installed.addOn), installed.addOn, reader);
            steps.push({
              addOn: installed.addOn,
              addOnName: installed.addOnName,
              key: installed.step.key,
              name: withEdit(edits, installed.step.name, reader),
              does: withEdit(edits, installed.step.does, reader),
              table: installed.table,
              canCreate: installed.table !== null && (await request.can(`table:${connection.id}:${installed.table}:create`)),
              inputs: installed.step.inputs.map((input) => ({
                key: input.key,
                label: withEdit(edits, input.label, reader),
                kind: input.kind,
                required: input.required === true,
                ...(input.help === undefined ? {} : { help: withEdit(edits, input.help, reader) }),
                ...(input.options === undefined ? {} : { options: input.options.map((option) => ({ ...option, label: withEdit(edits, option.label, reader), ...(option.help === undefined ? {} : { help: withEdit(edits, option.help, reader) }) })) }),
                ...(input.table === undefined ? {} : { table: installed.inputTables[input.key] ?? null, tableKey: keyColumnOf(view, installed.inputTables[input.key] ?? null) }),
                ...(input.table === undefined ? {} : { tableLabel: labelColumnOf(view, installed.inputTables[input.key] ?? null) }),
                ...(input.by === undefined ? {} : { by: input.by }),
                ...(input.where === undefined ? {} : { where: input.where }),
              })),
            });
          }
          // "Fill in the company": each lead source add-on here with a free register, and the companies tables it may fill.
          const companyFill = [];
          const installsHere = deps.installs === undefined ? null : await deps.installs();
          const companiesHere = installsHere === null ? [] : (await companiesTablesOn(meta, connection.id, view)).map((one) => one.table.id);
          for (const key of [...(installsHere?.keys?.(connection.id) ?? [])].sort()) {
            const found = installsHere!.installed(connection.id, key);
            if (found === null || found.status !== 'installed' || companiesHere.length === 0) continue;
            const registers = freeRegisters(found.manifest as Parameters<typeof freeRegisters>[0]).map((entry) => entry.id);
            if (registers.length === 0) continue;
            companyFill.push({ addOn: key, addOnName: typeof found.manifest.name === 'string' && found.manifest.name !== '' ? found.manifest.name : key, registers, tables: companiesHere });
          }
          out.push({
            id: connection.id,
            name: connection.name,
            dialect: connection.engine,
            timezone: connection.timezone ?? 'UTC',
            tables,
            steps,
            companyFill,
          });
        }
        const families = await templateFamilies(meta);
        const roles = await rolesRepo(meta).list();
        const links = await workspacesRepo(meta).linksOfKind('email-template');
        const listed = families.live.map((family) => ({ ...family, shownIn: shownInOf(family.shownIn, links, family.faceId) }));
        const here = (family: (typeof families.live)[number]): boolean => inWorkspace === null || inWorkspace({ id: family.faceId, shownIn: family.shownIn });
        return {
          connections: out,
          templates: listed.filter((_family, index) => here(families.live[index]!)),
          hiddenTemplates: listed.filter((_family, index) => !here(families.live[index]!)),
          templatesOff: families.off,
          roles: roles.map((role) => ({ id: role.id, name: role.name })),
          textTemplates: await liveTextTemplates(),
          ...(deps.textsConnected === undefined ? {} : { textsConnected: await deps.textsConnected() }),
        };
      },
    );

    app.get(
      '/automations/stats',
      {
        preHandler: guard,
        config: { audit: auditExempt('read-only KPI strip') },
        schema: { querystring: automationStatsQuery, response: { 200: automationStatsReply } },
      },
      async (request) => {
        const at = now();
        const { todayStart, yesterdayStart } = dayBoundsFor(at, request.query.tz);
        const all = await rules.list();
        const [today, yesterday] = await Promise.all([
          runs.stats(todayStart, at),
          runs.stats(yesterdayStart, todayStart),
        ]);
        const rate = (period: { succeeded: number; failed: number }): number | null => {
          const finished = period.succeeded + period.failed;
          return finished === 0 ? null : period.succeeded / finished;
        };
        // "Time saved" is runs × the rule's own minutes, which is why it
        // is computed here rather than stored: the number an operator typed
        // applies to every run the rule has ever made, including past ones.
        const savedFor = async (from: number): Promise<number> => {
          const perRule = await runs.perRule(from);
          let total = 0;
          for (const rule of all) {
            if (rule.timeSavedMinutes === null) continue;
            total += (perRule.get(rule.id)?.succeeded ?? 0) * rule.timeSavedMinutes;
          }
          return total;
        };
        return {
          activeRules: all.filter((rule) => rule.enabled).length,
          rulesCreated7d: all.filter((rule) => rule.createdAt >= at - SEVEN_DAYS).length,
          runsToday: today.runs,
          runsYesterday: yesterday.runs,
          successToday: rate(today),
          successYesterday: rate(yesterday),
          timeSavedMinutes30d: await savedFor(at - THIRTY_DAYS),
          timeSavedMinutesPrev30d: 0,
        };
      },
    );

    // --- one rule ------------------------------------------------------------

    app.get(
      '/automations/:id',
      {
        preHandler: guard,
        config: { audit: auditExempt('read-only rule detail') },
        schema: { params: automationIdParams, response: { 200: ruleViewSchema } },
      },
      async (request) => {
        const rule = await rules.findById(request.params.id);
        if (rule === null) throw new NotFoundError('No such rule.', { id: request.params.id });
        return toView(rule, await runs.perRule(now() - THIRTY_DAYS), ownersFor(request));
      },
    );

    app.post(
      '/automations',
      {
        preHandler: guard,
        config: { audit: audited('rbac') },
        schema: { body: automationCreateBody, response: { 201: ruleViewSchema } },
      },
      async (request, reply) => {
        const body = request.body;
        await validateOrThrow(request, body);
        await assertAuthorGrants(request, body);
        const at = now();
        // D12 — "Enable immediately" is honoured only when the rule is
        // complete; a rule whose action still needs a template is stored
        // paused, and the modal's success copy tells the truth.
        const complete = firstIncompleteNode(body.graph, await stepsFor(body.connectionId)) === null;
        const rule = await rules.create(
          {
            connectionId: body.connectionId,
            name: body.name,
            description: body.description ?? null,
            trigger: body.trigger,
            graph: sealWebhookSecrets(body.graph, null, deps.secret),
            enabled: body.enabled && complete,
            timeSavedMinutes: body.timeSavedMinutes ?? null,
            nextRunAt: body.enabled && complete ? firstTick(body.trigger, at) : null,
            createdBy: request.user?.id ?? null,
          },
          at,
        );
        await app.rbac.audit(request, {
          category: 'automation',
          action: 'automation.create',
          connectionId: rule.connectionId,
          changes: { after: { id: rule.id, name: rule.name, enabled: rule.enabled } },
        });
        await changed();
        return reply.status(201).send(await toView(rule, new Map(), ownersFor(request)));
      },
    );

    app.patch(
      '/automations/:id',
      {
        preHandler: guard,
        config: { audit: audited('rbac') },
        schema: {
          params: automationIdParams,
          body: automationPatchBody,
          response: { 200: ruleViewSchema },
        },
      },
      async (request) => {
        const rule = await rules.findById(request.params.id);
        if (rule === null) throw new NotFoundError('No such rule.', { id: request.params.id });
        const body = request.body;
        const next = {
          trigger: body.trigger ?? rule.trigger,
          graph: body.graph ?? rule.graph,
          connectionId: rule.connectionId,
        };
        // A step an add-on gives is judged only while its add-on is installed: a rule saved without it is
        // judged when it is switched on, by whoever switches it on.
        const switchedOn = body.enabled === true && !rule.enabled && holdsAddOnStep(next.graph);
        if (body.trigger !== undefined || body.graph !== undefined || switchedOn) {
          await validateOrThrow(request, next);
          await assertAuthorGrants(request, next);
        } else if (body.enabled === true && !rule.enabled) {
          // Switching a rule on is setting it to read: by somebody who reads every row it will, and what it tells of them.
          await assertAuthorReadsHistory(request, next);
          await assertAuthorReadsWhole(request, next);
        }

        const incomplete = firstIncompleteNode(next.graph, await stepsFor(next.connectionId));
        if (body.enabled === true && incomplete !== null) {
          throw new AppError(
            422,
            'AUTOMATION_INCOMPLETE',
            `Finish “${incomplete.title}” before switching this rule on.`,
            { nodeId: incomplete.id, nodeTitle: incomplete.title },
          );
        }

        const at = now();
        const enabled = body.enabled ?? rule.enabled;
        const answersForIt = (body.trigger !== undefined || body.graph !== undefined || (body.enabled === true && !rule.enabled)) && (await historyToldBy(meta, next.trigger)) !== null;
        const updated = await rules.update(
          rule.id,
          {
            ...(body.name === undefined ? {} : { name: body.name }),
            ...(body.description === undefined ? {} : { description: body.description }),
            ...(body.trigger === undefined ? {} : { trigger: body.trigger }),
            ...(body.graph === undefined ? {} : { graph: sealWebhookSecrets(body.graph, rule.graph, deps.secret) }),
            ...(body.enabled === undefined ? {} : { enabled: body.enabled }),
            ...(body.timeSavedMinutes === undefined ? {} : { timeSavedMinutes: body.timeSavedMinutes }),
            // A rule that has just been switched on (or whose schedule
            // changed) needs a tick; one switched off parks at null so
            // `listDue` never sees it again.
            nextRunAt: enabled ? firstTick(next.trigger, at) : null,
            // It stands on their right from now on, each time it runs.
            ...(answersForIt ? { createdBy: request.user?.id ?? null } : {}),
          },
          at,
        );
        if (body.trigger !== undefined) await forgetSpellsIfChosenAnew(deps.meta, rule.id, rule.trigger, next.trigger);
        // A figure rule changed, or switched on again after a pause, starts afresh: no side, no failures.
        if (next.trigger.kind === 'figure' && ((body.trigger !== undefined && JSON.stringify(body.trigger) !== JSON.stringify(rule.trigger)) || (body.enabled === true && !rule.enabled))) await rules.resetFigure(rule.id);
        if (updated === null) throw new NotFoundError('No such rule.', { id: rule.id });
        await app.rbac.audit(request, {
          category: 'automation',
          action:
            body.enabled === undefined
              ? 'automation.update'
              : body.enabled
                ? 'automation.enable'
                : 'automation.disable',
          connectionId: updated.connectionId,
          changes: { before: { enabled: rule.enabled }, after: { id: updated.id, enabled: updated.enabled } },
        });
        await changed();
        return toView(updated, await runs.perRule(now() - THIRTY_DAYS), ownersFor(request));
      },
    );

    app.delete(
      '/automations/:id',
      {
        preHandler: guard,
        config: { audit: audited('rbac') },
        schema: { params: automationIdParams, response: { 200: automationDeleteReply } },
      },
      async (request) => {
        const rule = await rules.findById(request.params.id);
        if (rule === null) throw new NotFoundError('No such rule.', { id: request.params.id });
        // A rule an app or an add-on shipped is switched off, or copied — never deleted: its next update would bring it back.
        if (rule.managedBy !== null) {
          const owner = await ownersFor(request)(rule.managedBy, rule.connectionId);
          throw new AppError(409, 'AUTOMATION_MANAGED', `This rule came with ${owner.name}. Switch it off, or edit a copy.`, { owner: owner.name });
        }
        // The FK cascades the runs; the history goes with the rule, which the
        // confirm modal says out loud.
        await rules.remove(rule.id);
        await app.rbac.audit(request, {
          category: 'automation',
          action: 'automation.delete',
          connectionId: rule.connectionId,
          changes: { before: { id: rule.id, name: rule.name } },
        });
        await changed();
        return { deleted: true as const };
      },
    );

    app.post(
      '/automations/:id/duplicate',
      {
        preHandler: guard,
        config: { audit: audited('rbac') },
        schema: { params: automationIdParams, response: { 201: ruleViewSchema } },
      },
      async (request, reply) => {
        const rule = await rules.findById(request.params.id);
        if (rule === null) throw new NotFoundError('No such rule.', { id: request.params.id });
        // The copy is its maker's rule: of tables they read every row of.
        await assertAuthorReadsHistory(request, rule);
        await assertAuthorReadsWhole(request, rule);
        const at = now();
        const copy = await rules.create(
          {
            connectionId: rule.connectionId,
            name: `${rule.name} (copy)`.slice(0, 120),
            description: rule.description,
            trigger: rule.trigger,
            graph: rule.graph,
            // Always paused: two live rules doing the same thing is never what
            // "duplicate" meant.
            enabled: false,
            timeSavedMinutes: rule.timeSavedMinutes,
            nextRunAt: null,
            createdBy: request.user?.id ?? null,
          },
          at,
        );
        await app.rbac.audit(request, {
          category: 'automation',
          action: 'automation.duplicate',
          connectionId: copy.connectionId,
          changes: { after: { id: copy.id, from: rule.id } },
        });
        await changed();
        return reply.status(201).send(await toView(copy, new Map(), ownersFor(request)));
      },
    );

    app.post(
      '/automations/:id/test',
      {
        preHandler: guard,
        config: { audit: audited('rbac') },
        schema: {
          params: automationIdParams,
          body: automationTestBody,
          response: { 200: automationTestReply },
        },
      },
      async (request) => {
        const rule = await rules.findById(request.params.id);
        if (rule === null) throw new NotFoundError('No such rule.', { id: request.params.id });
        // The ON-SCREEN document, not the stored one: Test acts on what
        // the person is looking at, which is why it needs no save first.
        const trigger = request.body.trigger;
        const graph = request.body.graph;
        await validateOrThrow(request, { trigger, graph, connectionId: rule.connectionId });
        await assertAuthorGrants(request, { trigger, graph, connectionId: rule.connectionId });

        const at = now();
        const sample = await pickSample(trigger, rule.connectionId, request.body.sampleRecordId);
        const outcome = await walkRule(
          {
            meta,
            manager,
            secret: deps.secret,
            now,
            ...(deps.installs === undefined ? {} : { steps: stepLookupOf(deps.installs) }),
            ...deps.runner,
            // No `app`: a dry run must not reach `afterRecordWrite` at all.
            app: undefined,
          },
          {
            // The on-screen steps, with the header values stored for them.
            rule: { ...rule, trigger, graph: sealWebhookSecrets(graph, rule.graph, deps.secret) },
            runId: `test:${rule.id}`,
            event: {
              event: 'test',
              origin: 'test',
              ruleId: null,
              hops: 0,
              record: sample?.ref ?? null,
              snapshot: null,
              occurredAt: at,
            },
            dryRun: true,
          },
        );
        await app.rbac.audit(request, {
          category: 'automation',
          action: 'automation.test',
          connectionId: rule.connectionId,
          changes: { after: { id: rule.id, steps: outcome.trace.steps.length } },
        });
        return {
          trace: outcome.trace,
          sample:
            sample === null
              ? null
              : { table: sample.ref.table, pk: sample.ref.pk, label: sample.ref.label },
        };
      },
    );

  };

  /**
   * The record a dry run walks over: the one the caller chose, else the newest
   * row of the trigger table. An empty table has none, and the toast says so
   * rather than the Test button doing nothing.
   */
  async function pickSample(
    trigger: Automation['trigger'],
    connectionId: string | null,
    chosen: string | undefined,
  ): Promise<{ ref: { connectionId: string; table: string; pk: Row; label: string } } | null> {
    const tableId = triggerTableOf(trigger);
    if (tableId === null || connectionId === null) return null;
    const view = await loadSnapshotView(meta, connectionId);
    const table: ResolvedTable = view.table(tableId);
    const { db } = await manager.data(connectionId);

    let query = db.selectFrom(table.id).selectAll().limit(1);
    if (chosen !== undefined && table.primaryKey.length === 1) {
      query = query.where(db.dynamic.ref(table.primaryKey[0] as string), '=', chosen as never);
    } else {
      for (const column of table.primaryKey) query = query.orderBy(db.dynamic.ref(column), 'desc');
    }
    const row = (await query.executeTakeFirst()) as Row | undefined;
    if (row === undefined) {
      throw new AppError(422, 'NO_SAMPLE_RECORD', 'No record to test with — add one first.', {
        table: table.id,
      });
    }
    const pk = Object.fromEntries(table.primaryKey.map((c) => [c, row[c]]));
    return { ref: { connectionId, table: table.id, pk, label: pkLabel(table, pk) } };
  }
}

/** `config.source.table`, the same read three other modules make. */
function sourceTableOf(page: { config: unknown }): string | null {
  const source = (page.config as { source?: { table?: unknown } } | null)?.source;
  return typeof source?.table === 'string' && source.table.length > 0 ? source.table : null;
}
