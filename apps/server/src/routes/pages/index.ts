// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Page-document + page-lifecycle routes:
 *
 *   GET    /api/v1/pages                 → the Studio manager list
 *   POST   /api/v1/pages                 → create a page
 *   GET    /api/v1/pages/:pageId         → { data: <page envelope> }
 *   PATCH  /api/v1/pages/:pageId         → title / slug / icon / nav / enabled
 *   PATCH  /api/v1/pages/:pageId/config  → the per-template config body
 *   PATCH  /api/v1/pages/:pageId/layout  → write the SHARED default layout
 *   POST   /api/v1/pages/:pageId/duplicate
 *   DELETE /api/v1/pages/:pageId
 *   PUT    /api/v1/pages/nav-order       → bulk sidebar reorder
 *
 * The dashboard's PageRenderer fetches the stored envelope by the id it got
 * from the bootstrap nav tree and runs client-side config migrations. On read
 * the server resolves `config.layout`: a per-user override (an `adminium_views`
 * row, `kind: 'layout'`) wins over the shared `adminium_pages` default;
 * otherwise the envelope is returned verbatim.
 *
 * TWO DIFFERENT GATES, deliberately:
 *
 * - Reading and editing ONE page's stored document rides the per-page grants
 *   `page:<id>:view` / `page:<id>:edit` — the same grants the bootstrap nav
 *   filter applies, so the nav never links to a 403, and the same
 *   `page:<id>:edit` the client reads back as `canEditLayout` to route a
 *   builder save to the shared default vs. a personal override.
 * - Changing WHICH pages exist — create, rename, retemplate, duplicate,
 *   delete, reorder the rail — rides the workspace-scoped
 *   `system:pages:manage`. It is not a per-page question: there is no page id
 *   to scope a create against, and a reorder writes every sibling at once.
 *
 * Every mutation is audited and publishes `config-changed` so open dashboards
 * refetch the nav instead of holding a stale sidebar until reload.
 */

import { z } from 'zod';
import { narrowToWorkspace, workspaceIdQuery } from '../../workspaces/list-filter.js';
import { seedPageGrants } from '../../pages/page-grants.js';
import {
  composeRequestedPage,
  fittingTables,
  isTableBoundTemplate,
  parseDatabaseModel,
  relatedDateTables,
  templateFit,
  templateTableDraft,
} from '@adminium/engine';
import {
  pageEnvelopeSchema,
  type PagePaddingConfig,
  type PageWidthConfig,
} from '@adminium/engine/config';
import { layoutChangeOf } from '../../pages/board-edits.js';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { FastifyRequest, preHandlerHookHandler } from 'fastify';
import {
  boardChangesRepo,
  newId,
  overridesRepo,
  pagesRepo,
  permissionsRepo,
  snapshotsRepo,
  userPrefsRepo,
  viewsRepo,
  type MetaDb,
  type Page,
} from '@adminium/meta';
import type { TablePrivilegeMap } from '@adminium/engine/adapter';
import { labelEditsOfInstall, NO_EDITS } from '../../i18n/label-for.js';

import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationFailedError,
} from '../../errors.js';
import { assertPagePartOn, cardsOfPartsOff, cardsOfPartsOn, withCardsOfPartsOn } from '../../rbac/app-parts.js';
import { applyCompositionOverrides, applyOverrides } from '../../connections/effective-schema.js';
import { writeRefused } from '../../connections/privileges.js';
import { canReadPii } from '../../crud/mask.js';
import type { SnapshotView } from '../../crud/identifiers.js';
import { columnFactsFor, factsViewFor, hiddenColumnsOf, labelWordsOf, withoutColumns, withReaderLabels, withReaderTitle, withStoredLabels, withLinkNames, withYesNoColumns } from './column-facts.js';
import { bulkActionFacts, stateActionFacts } from './state-actions.js';
import { recordPanelsFor } from '../../add-ons/record-panels.js';
import type { RecordActionsAsker, RecordAddOnFacts } from '../../leads/record-actions.js';
import { recordTabsFor, type TabInstalls } from '../../add-ons/record-tabs.js';
import { buildUserPageEnvelope, defaultIconFor, reidentifyEnvelope } from './envelope.js';
import { fitRefusalMessage } from './fit-prose.js';
import { pageLayoutSchema } from './layout-schema.js';
import {
  okReply,
  pageConfigPatchBody,
  pageCreateBody,
  pageFitDraftQuery,
  pageFitDraftReply,
  pageFitQuery,
  pageFitReply,
  pageDuplicateBody,
  pageLayoutPatchBody,
  pageLayoutReply,
  pageListReply,
  pageMutationReply,
  pageNavOrderBody,
  pageNavOrderReply,
  pageParams,
  pagePatchBody,
  pageReply,
} from './schema.js';

export interface PagesRoutesDeps {
  meta: MetaDb;
  /**
   * A stored page changed — drop anything derived from page
   * config.
   *
   * THE BUG THIS EXISTS FOR. `createColumnBlockReader` caches a table's `file`
   * blocks for 30 seconds and has always exposed `clear()`; nothing outside its
   * own tests ever called it. So for half a minute after an operator turned a
   * column into a file column — or, from 38, after the Attachments card created
   * one — `POST /files` still saw no block, took the workspace limits, and
   * minted the reference in the DEFAULT `url` shape rather than the configured
   * one. Every shape parses on read, so nothing errored and nothing logged; the
   * only trace was a column whose first rows held a different kind of value
   * from the rest.
   *
   * Optional because the read-only harness and several tests mount these routes
   * with nothing derived from them to invalidate.
   */
  onPageChanged?: ((connectionId: string | null) => void) | undefined;
  /**
   * What the connection's data role may do to each table
   * (`ConnectionManager.tablePrivileges`), so a table the database will not let
   * it change does not offer New, Edit or Delete. Absent, or null for a
   * connection, and the RBAC answer stands alone.
   */
  tablePrivileges?: ((connectionId: string) => Promise<TablePrivilegeMap | null>) | undefined;
  /** What is installed where, read again when it moved: which add-ons' tabs a record has. Absent, a record has none. */
  installs?: (() => Promise<TabInstalls>) | undefined;
  /** The add-ons' actions a record of a table shows a reader, and whose fields' notes it asks for (`leads/record-actions.ts`). Absent, none. */
  recordActions?: ((asker: RecordActionsAsker, view: SnapshotView, tableId: string) => Promise<RecordAddOnFacts>) | undefined;
}

/** The acting session user id, or null for keyless/API-key principals. */
function sessionUserId(request: FastifyRequest): string | null {
  if (request.apiKeyPrincipal !== null && request.apiKeyPrincipal !== undefined) return null;
  return (request as unknown as { user?: { id?: string } }).user?.id ?? null;
}

/**
 * What the summary says about the owning connection: its display name, and
 * whether an operator has paused it.
 */
interface ConnectionFacts {
  name: string | null;
  paused: boolean;
}

/** A page with no data source — nothing to name, nothing to pause. */
const NO_CONNECTION: ConnectionFacts = { name: null, paused: false };

/**
 * The `GET /pages` row shape, from a full page row.
 *
 * The connection facts are passed in rather than looked up here: the list
 * resolves every connection in ONE query and the single-row mutation replies
 * resolve their own, so the shape has no say in how they were fetched.
 */
function toSummary(page: Page, connection: ConnectionFacts): {
  id: string;
  connectionId: string | null;
  connectionName: string | null;
  connectionPaused: boolean;
  slug: string;
  type: string;
  title: string;
  icon: string | null;
  navGroup: string | null;
  navOrder: number;
  origin: string;
  manifestId: string | null;
  isEnabled: boolean;
  revision: number;
  updatedAt: number;
} {
  return {
    id: page.id,
    connectionId: page.connectionId,
    connectionName: connection.name,
    connectionPaused: connection.paused,
    slug: page.slug,
    type: page.type,
    title: page.title,
    icon: page.icon,
    navGroup: page.navGroup,
    navOrder: page.navOrder,
    origin: page.origin,
    manifestId: page.manifestId,
    isEnabled: page.isEnabled,
    revision: page.revision,
    updatedAt: page.updatedAt,
  };
}

export function pagesRoutes(deps: PagesRoutesDeps): FastifyPluginAsyncZod {
  const pages = pagesRepo(deps.meta);
  const views = viewsRepo(deps.meta);
  const permissions = permissionsRepo(deps.meta);

  return async (app) => {
    /**
     * Tell every open client the nav changed. `configVersion` is `max(updatedAt)`
     * over all pages, which the client uses to drop stale page caches. Guarded
     * because the minimal read-only harness mounts these routes without the
     * realtime plugin.
     */
    async function publishConfigChanged(connectionId: string | null): Promise<void> {
      // Every mutating handler here funnels through this call, which is why the
      // server-side invalidation rides it rather than being repeated at seven
      // call sites — one of which would eventually be added without it.
      deps.onPageChanged?.(connectionId);
      if (!app.hasDecorator('realtime')) return;
      app.realtime.publish('config-changed', 'config-changed', {
        connectionId,
        configVersion: await pages.configVersion(),
      });
    }

    /**
     * Name + pause state of one connection, for the summary reply.
     *
     * Read straight off the row like `composeForTable` does, not through
     * `connectionsRepo`: that repo carries the DSN crypto, and nothing on this
     * route has any business decrypting a connection string to print a label.
     * A missing row falls back to `NO_CONNECTION` — a page can outlive the
     * connection it was generated from, and the manager is the screen where you
     * go to notice.
     */
    async function connectionFactsOf(connectionId: string | null): Promise<ConnectionFacts> {
      if (connectionId === null) return NO_CONNECTION;
      const row = await deps.meta.db
        .selectFrom('adminium_connections')
        .select(['name', 'disabledAt'])
        .where('id', '=', connectionId)
        .executeTakeFirst();
      return row === undefined ? NO_CONNECTION : { name: row.name, paused: row.disabledAt !== null };
    }

    /**
     * Reject a slug any other page already holds — GLOBALLY, not per
     * connection.
     *
     * The database index is `uq_adminium_pages_conn_slug`, i.e. per-connection,
     * and that is deliberately NOT the rule enforced here. Routing is global:
     * `/p/$slug` is resolved client-side by `findNavItemBySlug`, a
     * first-match-wins scan over the whole flattened nav tree. So two pages
     * sharing a slug across connections — or a connection-less page colliding
     * with a generated one — are not a storage problem, they are a page that
     * silently becomes unreachable because its sibling is found first.
     *
     * The index cannot express this anyway: NULLs are distinct in a unique
     * index on all three dialects, so connection-less pages have no
     * database-level uniqueness at all. Checking here also turns what would be
     * a raw driver error into a typed 409 the UI can attach to the field.
     */
    /**
     * A page written in the project folder (`pages/<slug>.tsx`) belongs to that
     * code: the server rewrites its row at every start, so a change made here
     * would be silently undone. Refused, with the file named. A sidebar reorder
     * is the one change allowed, for pages whose code sets no order
     * (`project/project-pages.ts`).
     */
    function refuseProjectPage(page: { id: string; slug: string; origin: string }): void {
      if (page.origin !== 'project') return;
      throw new ConflictError(
        `This page comes from pages/${page.slug}.tsx in the project folder. Change it there.`,
        'CONFLICT',
        { pageId: page.id, source: `pages/${page.slug}.tsx` },
      );
    }

    async function assertSlugFree(slug: string, exceptPageId?: string): Promise<void> {
      const clash = (await pages.listAll()).find(
        (row) => row.slug === slug && row.id !== exceptPageId,
      );
      if (clash === undefined) return;
      throw new ConflictError(
        `The address "${slug}" is already used by another page.`,
        'UNIQUE_VIOLATION',
        { slug, pageId: clash.id },
      );
    }

    /**
     * Compose a page body from a real table, via the Engine's own pipeline.
     *
     * Shared by create and patch so a page bound at birth and a page rebound
     * later are byte-identical documents. Throws a 422 with the Engine's own
     * reason when the table cannot back this template — the picker offers every
     * table, but not every table has, say, the date columns a calendar needs.
     */
    async function composeForTable(input: {
      pageId: string;
      connectionId: string;
      table: string;
      template: string;
      slug: string;
      title: string;
      navGroup: string;
      navIcon: string;
      navOrder: number;
      /** Title each row through this FK column (remedy 2). */
      titleThrough?: string | undefined;
    }): Promise<Record<string, unknown>> {
      // Existence is checked on the row rather than through `connectionsRepo`,
      // which needs the DSN crypto this route has no business holding — nothing
      // here reads or decrypts a connection string.
      //
      // The snapshot is the RAW model; what an operator asserted about their
      // columns — the semantic, and the values an enum may hold — lives in the
      // override rows beside it. Composition reads both to decide which widgets
      // a table can back, so without this overlay tagging `date` as the event
      // date left the calendar refusing to compose: the override was visible
      // everywhere except the thing it was made to correct.
      const model = await compositionModel(input.connectionId);
      // A calendar over a table with a booking rule plots by the time the rule
      // books — as an app's install does — not by the first date it finds (a
      // date of birth).
      const booked = input.template === 'page-calendar' ? await bookingStart(input.connectionId, input.table) : undefined;
      const built = composeRequestedPage(
        model,
        input.table,
        input.template,
        {
          connectionId: input.connectionId,
          id: input.pageId,
          slug: input.slug,
          navGroup: input.navGroup as 'workspace' | 'library' | 'planning' | 'people' | 'account',
          navIcon: input.navIcon,
          navOrder: input.navOrder,
          ...(input.titleThrough === undefined ? {} : { titleThrough: input.titleThrough }),
          ...(booked === undefined ? {} : { calendar: { start: booked } }),
        },
      );
      if (built.envelope === null && input.titleThrough !== undefined) {
        // The fit report describes the table ALONE, which is exactly what the
        // operator stepped around by asking for the related title. The
        // engine's own reason names the key or the table that stopped it.
        throw new ValidationFailedError(built.reason, {
          template: input.template,
          table: input.table,
          titleThrough: input.titleThrough,
        });
      }
      if (built.envelope === null) {
        // D6: the FIELD stays where it was — the CLI and the page editor read
        // `message` by name — and only the wording changes, from joined engine
        // warnings to a sentence about the operator's table. The structured
        // report rides alongside for callers that can act on it instead of
        // only displaying it.
        const fit = templateFit(model, input.table, input.template);
        throw new ValidationFailedError(fitRefusalMessage(fit, built.reason), {
          template: input.template,
          table: input.table,
          fit,
        });
      }

      const composed = { ...built.envelope };

      // The Engine titles a composed page after its TABLE. The admin typed a
      // title, and on create there is no later mirror pass to restore it.
      const title = composed['title'];
      composed['title'] =
        typeof title === 'object' && title !== null
          ? { ...(title as Record<string, unknown>), fallback: input.title }
          : { key: `nav.${input.slug}`, fallback: input.title };

      // A composed document must not claim a `generatedHash`. The hash is the
      // generator's assertion that it emitted this exact document, and
      // `isEditedEnvelope` reads a document matching its hash as UNTOUCHED —
      // which is the overwritable, prunable state, not the protected one.
      // `composeRequestedPage` stamps no hash today (only `generatePages` and
      // the LLM materializer do), so this is a normalization rather than a
      // repair, and it keeps that true if the engine ever starts stamping.
      //
      // Absence is not protection either. Create is safe because it writes
      // `origin: 'user'`, which regeneration skips on origin alone; recompose
      // stays `origin: 'generated'` and re-attaches the row's ORIGINAL hash
      // afterwards — see `carryGeneratedHash`.
      const body = composed['config'];
      if (typeof body === 'object' && body !== null) {
        const hashless = { ...(body as Record<string, unknown>) };
        delete hashless['generatedHash'];
        composed['config'] = hashless;
      }
      return composed;
    }

    /**
     * Rebuild a page's body when the admin changed its template or its bound
     * table — the "this page shows nothing useful" fix.
     *
     * Retemplating cannot be a column write. The per-template bodies are
     * different documents: `page-crud` stores `{columns, detail, form}` derived
     * from a table's classified schema, the nine archetypes store
     * `{layout, toolbar, overlays}` of composed widget instances. Flipping
     * `type` alone leaves the old body in place, so the new renderer finds
     * nothing it understands and the page renders empty — which is exactly the
     * state a hand-created `page-crud` is stuck in today, since nothing has
     * ever bound it to a table.
     *
     * So a template/table change re-runs the Engine's own composition against
     * the connection's active snapshot, the same machinery `generatePages` uses,
     * and returns a full replacement envelope. Returns `{}` when nothing that
     * affects the body changed, so an ordinary rename stays a cheap column write
     * and never touches the document.
     */
    /** The page's stored envelope, or an empty document if the row has none. */
    function currentEnvelope(page: Page): Record<string, unknown> {
      return typeof page.config === 'object' && page.config !== null
        ? (page.config as Record<string, unknown>)
        : {};
    }

    /** The envelope's `source` binding, when it names both a connection and a table. */
    function sourceBinding(page: Page): { connectionId: string; table: string } | null {
      const source = currentEnvelope(page)['source'];
      if (typeof source !== 'object' || source === null) return null;
      const { connectionId, table } = source as Record<string, unknown>;
      return typeof connectionId === 'string' &&
        connectionId !== '' &&
        typeof table === 'string' &&
        table !== ''
        ? { connectionId, table }
        : null;
    }

    /**
     * Sets or clears one of the envelope's page-chrome overrides (`padding`,
     * `width`). Null DELETES the key rather than storing a null, so a cleared
     * page is byte-identical to one that never had an override and reads as
     * the template default everywhere.
     *
     * One function over the two keys because the contract is identical and a
     * second copy is where the two quietly diverge — the null-deletes rule is
     * the whole reason a cleared page round-trips clean.
     */
    function applyChrome(
      envelope: Record<string, unknown>,
      key: 'padding' | 'width',
      value: PagePaddingConfig | PageWidthConfig | null,
    ): Record<string, unknown> {
      if (value === null) {
        const rest = { ...envelope };
        delete rest[key];
        return rest;
      }
      return { ...envelope, [key]: value };
    }

    /**
     * Copy a page's `config.generatedHash` onto a replacement document.
     *
     * Only meaningful for `origin: 'generated'` rows — nothing else is hashed,
     * and nothing else is what `upsertGenerated` overwrites or prunes. A row
     * without a string hash (hand-authored, llm-seeded, or written by a
     * pre-M5 build) is returned unchanged: there is nothing to carry, and
     * inventing a hash would be a false claim that the generator emitted this.
     */
    function carryGeneratedHash(
      stored: Record<string, unknown>,
      next: Record<string, unknown>,
    ): Record<string, unknown> {
      const storedBody = stored['config'];
      const hash =
        typeof storedBody === 'object' && storedBody !== null
          ? (storedBody as Record<string, unknown>)['generatedHash']
          : undefined;
      if (typeof hash !== 'string') return next;
      const body = next['config'];
      const withHash =
        typeof body === 'object' && body !== null ? { ...(body as Record<string, unknown>) } : {};
      withHash['generatedHash'] = hash;
      return { ...next, config: withHash };
    }

    async function recomposeIfRequested(
      page: Page,
      next: {
        template?: string;
        table?: string | null;
        connectionId?: string | null;
        slug?: string;
        title?: string;
        navGroup?: string | null;
        icon?: string | null;
        titleThrough?: string;
      },
    ): Promise<{ type?: string; connectionId?: string | null; envelope?: Record<string, unknown> }> {
      const envelope =
        typeof page.config === 'object' && page.config !== null
          ? (page.config as Record<string, unknown>)
          : {};
      const source =
        typeof envelope['source'] === 'object' && envelope['source'] !== null
          ? (envelope['source'] as Record<string, unknown>)
          : {};

      const template = next.template ?? page.type;
      const connectionId =
        next.connectionId === undefined ? page.connectionId : next.connectionId;
      const currentTable = typeof source['table'] === 'string' ? source['table'] : null;
      const table = next.table === undefined ? currentTable : next.table;

      const unchanged =
        next.titleThrough === undefined &&
        template === page.type &&
        connectionId === page.connectionId &&
        table === currentTable;
      if (unchanged) return {};

      // Unbinding, or a template whose body is not composed from one table
      // (`page-dashboard` composes from a domain and is edited in the builder;
      // the tool surfaces ignore their body entirely). Record the new type and
      // source but leave the body alone — blanking a dashboard's widgets
      // because its `type` was re-picked would destroy real work.
      if (table === null || connectionId === null || !isTableBoundTemplate(template)) {
        return {
          type: template,
          connectionId,
          envelope: { ...envelope, template, source: { ...source, connectionId, table } },
        };
      }

      // The body is replaced, but the ROW stays `origin: 'generated'`, so the
      // only thing standing between this choice and the next generation run
      // is the H5 edited-page guard — and that guard is a MISMATCH
      // against `config.generatedHash`, not the hash's absence. Carrying the
      // row's original hash onto the new document is what leaves the mismatch
      // behind; it is the same move every other in-place edit makes
      // (`setLayout`, `setTemplateConfig` and `mergeEnvelopeMeta` all leave
      // the stored hash exactly as found). The mismatch is guaranteed, not
      // merely likely: this line is unreachable unless the template,
      // connection or table actually changed, and all three are hashed — or a
      // `titleThrough` was asked for, which composes a body no generator emits.
      //
      // The non-composed branch above needs none of this — it spreads the
      // stored envelope, so the hash rides along with it.
      return {
        type: template,
        connectionId,
        envelope: carryGeneratedHash(
          envelope,
          await composeForTable({
            pageId: page.id,
            connectionId,
            table,
            template,
            slug: next.slug ?? page.slug,
            title: next.title ?? page.title,
            navGroup: next.navGroup ?? page.navGroup ?? 'library',
            navIcon: next.icon ?? page.icon ?? 'table',
            navOrder: page.navOrder,
            ...(next.titleThrough === undefined ? {} : { titleThrough: next.titleThrough }),
          }),
        ),
      };
    }

    /**
     * Next free slot at the end of a nav group.
     *
     * Producers use three different strides today (10,11,12… for dashboards,
     * 20,30,40… per-group for crud, 25,35,45… for archetypes), so "append"
     * cannot assume a step — it takes max+1. A reorder renumbers the group
     * densely from 0 afterwards, which is what eventually normalizes the mix.
     */
    async function nextNavOrder(navGroup: string): Promise<number> {
      const rows = await pages.listAll();
      const orders = rows.filter((row) => row.navGroup === navGroup).map((row) => row.navOrder);
      return orders.length === 0 ? 0 : Math.max(...orders) + 1;
    }

    app.get(
      '/pages/:pageId',
      {
        preHandler: app.requireAuth,
        schema: {
          params: pageParams,
          response: { 200: pageReply },
        },
      },
      async (request) => {
        const page = await pages.findById(request.params.pageId);
        if (page === null || !page.isEnabled) {
          throw new NotFoundError(`page ${request.params.pageId} does not exist`);
        }
        // A page of a part of its app that is switched off: refused by address too, whoever asks.
        await assertPagePartOn(deps.meta, page);

        // View gate: the same `page:<id>:view` grant the bootstrap
        // nav filter applies (super-admins bypass inside `request.can`). The
        // `typeof` guard covers the rbac-less minimal read-only harness.
        //
        // `system:pages:manage` also opens the door, and has to: the Studio
        // page manager edits a page's stored config through this document, and
        // page-view grants are per-page and hand-assigned. Without this an
        // admin who may DELETE a page could not read it — the manager's item
        // editor would 403 on exactly the pages it exists to fix. Strictly
        // narrower than the mutation it enables.
        if (
          typeof request.can === 'function' &&
          !(await request.can(`page:${page.id}:view`)) &&
          !(await request.can('system:pages:manage'))
        ) {
          throw new ForbiddenError(
            'You do not have permission to view this page.',
            'PAGE_FORBIDDEN',
            { pageId: page.id },
          );
        }

        // Per-page edit capability: the SAME `page:<id>:edit` grant the
        // PATCH is gated on (super-admins bypass). The dashboard builder uses
        // this — never role slugs — to route edits to the shared default vs. a
        // personal override, so it matches the server exactly. Guarded for the
        // minimal read-only harness that mounts this route without rbacPlugin.
        const canEditLayout =
          typeof request.can === 'function' ? await request.can(`page:${page.id}:edit`) : false;

        // Per-table write capabilities (follow-up): the
        // SAME `table:<connectionId>:<table>:<action>` permissions the data
        // routes enforce, checked against the envelope's `source` — exactly
        // the connection and table the client's CrudApi will call, so a false
        // here is precisely a 403 there. Only table-bound envelopes read under
        // RBAC carry them; when absent the client keeps its permissive default
        // (absent means "not computed", never "denied").
        const source = sourceBinding(page);
        // AND the database's own grants: a false there is the same refusal a
        // write gets from the data routes.
        const rights =
          source !== null && deps.tablePrivileges !== undefined ? await deps.tablePrivileges(source.connectionId) : null;
        // A trial database over its size cap is NOT folded in: these say what the person may do by
        // grant, and the page shows the hold itself, its create and edit locked with the reason
        // (`GET /system/size-caps`), as it does once a trial has ended. The data routes refuse the write.
        const tableCapabilities =
          source !== null && typeof request.can === 'function'
            ? {
                canCreate:
                  (await request.can(`table:${source.connectionId}:${source.table}:create`)) &&
                  !writeRefused(rights, source.table, 'create'),
                canUpdate:
                  (await request.can(`table:${source.connectionId}:${source.table}:update`)) &&
                  !writeRefused(rights, source.table, 'update'),
                canDelete:
                  (await request.can(`table:${source.connectionId}:${source.table}:delete`)) &&
                  !writeRefused(rights, source.table, 'delete'),
                // The same grant `POST /files` checks. Resolved here rather
                // than derived from `canUpdate` on the client, because a
                // sidecar attach ignores the source's `read_only` flag — the
                // sidecar is Adminium's own data — and a client that inferred
                // it from `canUpdate` would hide the panel on exactly the
                // connections it exists for.
                canAttach: await request.can(`table:${source.connectionId}:${source.table}:update`),
                // The SAME unmask check the data routes mask rows with, for
                // this table — when true the caller's reads carry PII in
                // clear, so the grid may render its reveal affordance
                // (schema.ts pageReply).
                canUnmask: await canReadPii(request, source.connectionId, source.table),
              }
            : {};
        /*
         * The table as it stands TODAY, for the create dialog: which columns
         * exist, which are filled in for the person, which must be supplied.
         * The stored `config.columns[]` goes stale the moment the schema moves
         * and regeneration will not touch an edited page; these do not. Absent
         * means "not computed" and the client keeps using the stored spec.
         */
        // Read in the person's own language, where the app's labels have one.
        const reader = request.user === null || request.user === undefined ? undefined : (await userPrefsRepo(deps.meta).resolve(request.user.id)).locale;
        // As the person reads the table: a column their role does not show is neither a field nor a column here.
        const permissions = typeof request.server.rbac?.resolve === 'function' ? await request.server.rbac.resolve(request) : undefined;
        const columnFacts =
          source === null ? null : await columnFactsFor(deps.meta, source.connectionId, source.table, reader, rights, permissions);
        // The buttons this caller may use on a row of the table (`states.actions`), each with the states it shows in.
        const factsView = source === null || permissions === undefined || typeof request.can !== 'function' ? null : await factsViewFor(deps.meta, source.connectionId, reader);
        const stateActions =
          factsView === null || source === null || permissions === undefined
            ? undefined
            : await stateActionFacts(deps.meta, { can: (permission) => request.can(permission), permissions, locale: reader, rights, log: request.log }, factsView, source.table);
        // The list's own bulk actions (`config.bulk`, written at the app's install) this caller may run.
        const storedBulk = ((page.config as { config?: { bulk?: unknown } } | null)?.config ?? {}).bulk;
        const bulkActions = factsView === null || permissions === undefined || storedBulk === undefined ? undefined : await bulkActionFacts({ can: (permission) => request.can(permission), permissions, locale: reader, rights, log: request.log }, factsView, storedBulk);
        // The tabs of add-ons' rows this record has (`addOn.recordTabs`), for this caller.
        const recordTabs =
          factsView === null || source === null || permissions === undefined || deps.installs === undefined
            ? undefined
            : await recordTabsFor(deps.meta, await deps.installs(), { can: (permission) => request.can(permission), permissions, locale: reader, rights, log: request.log }, factsView, source.table);
        // The add-ons' own screens this record has (`addOn.panels`), for this caller.
        const recordPanels =
          factsView === null || source === null || deps.installs === undefined
            ? undefined
            : await recordPanelsFor(await deps.installs(), { can: (permission) => request.can(permission), locale: reader, log: request.log }, factsView, source.table);
        // The add-ons' actions a record of the table shows this caller (`record.actions` on a declared kind of table).
        const addOnFacts = factsView === null || source === null || deps.recordActions === undefined ? {} : await deps.recordActions({ request, locale: reader, rights }, factsView, source.table);
        const facts = {
          ...(columnFacts === null ? {} : { columnFacts }),
          ...(stateActions === undefined ? {} : { stateActions }),
          ...(bulkActions === undefined ? {} : { bulkActions }),
          ...(recordTabs === undefined ? {} : { recordTabs }),
          ...(recordPanels === undefined ? {} : { recordPanels }),
          ...(addOnFacts.actions === undefined ? {} : { recordActions: addOnFacts.actions }),
          ...(addOnFacts.notes === undefined ? {} : { fieldNotes: addOnFacts.notes }),
        };
        const hiddenColumns = source === null || permissions === undefined ? [] : await hiddenColumnsOf(deps.meta, source.connectionId, source.table, permissions);
        // A column marked a yes/no since the page was stored reads as one here too.
        // …and a link is named as its table names its rows today, as the form's picker names them.
        const titleEdits = reader === undefined ? NO_EDITS : await labelEditsOfInstall(deps.meta, page.manifestId, reader);
        const yesNo = withLinkNames(withYesNoColumns(withReaderTitle(page.config, reader, titleEdits), columnFacts), columnFacts);
        // A heading that is still the column's own name is read in the person's language, as the form's field is.
        const typed =
          source === null || columnFacts === null
            ? yesNo
            : withReaderLabels(yesNo, columnFacts, labelWordsOf(await overridesRepo(deps.meta).listForConnection(source.connectionId, { status: 'active' }), source.table));
        // A card of a part of the app that is off is not drawn (`layout.items[].module`), as a page of it is not.
        const config = await withCardsOfPartsOn(deps.meta, page, hiddenColumns.length === 0 ? typed : withoutColumns(typed, hiddenColumns));

        // Layout resolution: a per-user override wins over the shared
        // default baked into the envelope's `config.layout`. Only applies when
        // the caller is a session user and their override parses as a valid
        // layout document; anything else falls back to the stored default.
        const userId = sessionUserId(request);
        if (userId !== null && typeof config === 'object' && config !== null) {
          const override = await views.findLayoutOverride(page.id, userId);
          if (override !== null) {
            const parsed = pageLayoutSchema.safeParse(override.config);
            if (parsed.success) {
              const envelope = config as Record<string, unknown>;
              const templateConfig =
                typeof envelope['config'] === 'object' && envelope['config'] !== null
                  ? (envelope['config'] as Record<string, unknown>)
                  : {};
              // Staleness signal: the PUT stamped the shared document's
              // revision into the override; the default moving past it —
              // regeneration or a shared PATCH — means this caller keeps a
              // pre-change layout (after a schema-driven regeneration that is
              // per-widget WIDGET_DATA errors with no hint). Flag it so the
              // client can offer "Reset layout". Pre-stamp rows read as fresh.
              const authoredAt = (override.config as Record<string, unknown>)['pageRevision'];
              const layoutStale = typeof authoredAt === 'number' && authoredAt < page.revision;
              // The caller's own layout loses a card of a part that is off too.
              const items = await cardsOfPartsOn(deps.meta, { config: envelope, manifestId: page.manifestId, connectionId: page.connectionId }, parsed.data.items);
              return {
                data: { ...envelope, config: { ...templateConfig, layout: { ...parsed.data, items: [...items] } } },
                canEditLayout,
                revision: page.revision,
                ...tableCapabilities,
                ...facts,
                ...(layoutStale ? { layoutStale: true } : {}),
              };
            }
          }
        }
        return { data: config, canEditLayout, revision: page.revision, ...tableCapabilities, ...facts };
      },
    );

    app.patch(
      '/pages/:pageId/layout',
      {
        preHandler: app.requireAuth,
        schema: {
          params: pageParams,
          body: pageLayoutPatchBody,
          response: { 200: pageLayoutReply },
        },
      },
      async (request) => {
        const { pageId } = request.params;
        const page = await pages.findById(pageId);
        if (page === null || !page.isEnabled) {
          throw new NotFoundError(`page ${pageId} does not exist`);
        }
        refuseProjectPage(page);

        // Shared-default writes need page-EDIT (Admin+); super-admins bypass.
        if (!(await request.can(`page:${pageId}:edit`))) {
          throw new ForbiddenError(
            'You do not have permission to edit this page.',
            'PAGE_FORBIDDEN',
            { pageId },
          );
        }

        // The cards of a part that is off were not drawn, so a layout saved without them keeps them where they were.
        const stored = pageLayoutSchema.safeParse(((page.config as { config?: { layout?: unknown } } | null)?.config ?? {}).layout);
        const hidden = stored.success ? await cardsOfPartsOff(deps.meta, page, stored.data.items) : [];
        const sent = new Set(request.body.items.map((item) => item.i));
        const kept = hidden.filter((item) => !sent.has(item.i));
        const layout = kept.length === 0 ? request.body : { ...request.body, items: [...request.body.items, ...kept] };
        const updated = await pages.setLayout(pageId, layout, app.rbac.now());
        if (updated === null) {
          throw new NotFoundError(`page ${pageId} does not exist`);
        }

        await app.rbac.audit(request, {
          category: 'data',
          action: 'page.layout.update',
          changes: { after: { pageId, items: request.body.items.length } },
        });
        // A board keeps its versions: this save is one, beside Milo's changes, so its History shows it and can put
        // back the one before.
        if (page.type === 'page-dashboard' && request.user !== null && request.user !== undefined && stored.success) {
          const before = (page.config as { config?: Record<string, unknown> } | null)?.config ?? {};
          await boardChangesRepo(deps.meta).record({
            pageId,
            userId: request.user.id,
            tool: 'layout',
            summary: layoutChangeOf(stored.data.items, layout.items),
            configBefore: before,
            revisionAfter: updated.revision,
            at: app.rbac.now(),
          });
        }

        // The shared default is what every viewer sees, so an open tab holding
        // the previous layout is stale. Historically this route published
        // nothing and other tabs simply kept the old grid until reload.
        await publishConfigChanged(page.connectionId);

        return { data: { layout: request.body } };
      },
    );

    // --- lifecycle surface ---------------------------------------------------
    //
    // Everything above mounts in the minimal read-only harness, which registers
    // this module WITHOUT `rbacPlugin` — hence the `typeof request.can ===
    // 'function'` guards in the GET. The lifecycle routes cannot degrade the
    // same way: `app.rbac.require` resolves at REGISTRATION time (it validates
    // the permission string and throws on an unknown one), so calling it
    // unconditionally would make the whole module fail to load without the
    // plugin.
    //
    // The guard is on the PREHANDLER, not on registration. An earlier version
    // returned early instead, which un-registered all nine routes — and a
    // missing route is the worst possible failure here, because `404 Route
    // GET:/api/v1/pages not found` is exactly what a stale deployment looks
    // like too. There is no way to tell "your server predates this feature"
    // from "your server has it but declined to mount it". Always registering
    // and refusing with a 403 keeps those two cases distinguishable, and is
    // still fail-closed: no RBAC, no page management.
    const requireManage: preHandlerHookHandler = app.hasDecorator('rbac')
      ? app.rbac.require('system:pages:manage')
      : async () => {
          throw new ForbiddenError(
            'Page management is unavailable because this server has no permission system loaded.',
            'FORBIDDEN',
          );
        };

    app.get(
      '/pages',
      {
        preHandler: [app.requireAuth, requireManage],
        preSerialization: narrowToWorkspace(() => app.rbac.meta, 'data', (row) => row['connectionId'] as string | null),
        schema: { querystring: z.object({ workspaceId: workspaceIdQuery }), response: { 200: pageListReply } },
      },
      async () => {
        // One query for every connection, not one per row: the list is ~100
        // pages wide and `connectionFactsOf` per row would be a fan-out on a
        // screen that already renders in one round trip.
        const [rows, connections] = await Promise.all([
          pages.listAll(),
          deps.meta.db
            .selectFrom('adminium_connections')
            .select(['id', 'name', 'disabledAt'])
            .execute(),
        ]);
        const facts = new Map<string, ConnectionFacts>(
          connections.map((row) => [row.id, { name: row.name, paused: row.disabledAt !== null }]),
        );
        return {
          data: rows.map((row) => {
            const connection =
              row.connectionId === null
                ? NO_CONNECTION
                : (facts.get(row.connectionId) ?? NO_CONNECTION);
            return {
              ...row,
              connectionName: connection.name,
              connectionPaused: connection.paused,
            };
          }),
        };
      },
    );

    /**
     * The model page composition reads for a connection: the latest snapshot
     * with the operator's column meanings laid over it.
     *
     * The SAME model `composeForTable` composes from, overlay included —
     * otherwise a fit report would answer about a schema the create route does
     * not use, and an operator who had already tagged a column would be told to
     * tag it again.
     */
    /** The column a table's booking rule books by, if it has one. */
    async function bookingStart(connectionId: string, table: string): Promise<string | undefined> {
      const snapshot = await snapshotsRepo(deps.meta).latest(connectionId);
      if (snapshot === null) return undefined;
      const overrides = await overridesRepo(deps.meta).listForConnection(connectionId, { status: 'active' });
      const effective = applyOverrides(parseDatabaseModel(snapshot.schema), overrides);
      return effective.tables.find((t) => t.id === table)?.booking?.start;
    }

    async function compositionModel(connectionId: string) {
      const connection = await deps.meta.db
        .selectFrom('adminium_connections')
        .select(['id'])
        .where('id', '=', connectionId)
        .executeTakeFirst();
      if (connection === undefined) {
        throw new ValidationFailedError('That data source no longer exists.', { connectionId });
      }
      const snapshot = await snapshotsRepo(deps.meta).latest(connectionId);
      if (snapshot === null) {
        throw new ValidationFailedError(
          'This connection has not been analysed yet. Run introspection from Studio → Data connections first.',
          { connectionId },
        );
      }
      const overrides = await overridesRepo(deps.meta).listForConnection(connectionId, {
        status: 'active',
      });
      return applyCompositionOverrides(parseDatabaseModel(snapshot.schema), overrides);
    }

    /**
     * `GET /pages/fit` — what this template needs from this table.
     *
     * The create screen asks the moment a table is picked, BEFORE anything is
     * created. That ordering is the whole feature: the same answer delivered
     * after a failed create is a refusal, and delivered before it is an offer.
     *
     * Read-only and side-effect free — it composes in memory and throws the
     * result away — but it is gated by `system:pages:manage` all the same: the
     * report names every column of a table and which one plays which part,
     * which is schema detail nobody without page-management rights has a reason
     * to enumerate.
     */
    app.get(
      '/pages/fit',
      {
        preHandler: [app.requireAuth, requireManage],
        schema: { querystring: pageFitQuery, response: { 200: pageFitReply } },
      },
      async (request) => {
        const { connectionId, table, template } = request.query;
        const model = await compositionModel(connectionId);
        const fit = templateFit(model, table, template);
        return {
          data: {
            ...fit,
            ...(request.query.alternatives === true
              ? {
                  alternatives: fittingTables(model, template, { exclude: table }),
                  related: relatedDateTables(model, table, template),
                }
              : {}),
          },
        };
      },
    );

    /**
     * `GET /pages/fit/new-table` — remedy 4's draft.
     *
     * Read-only like `/pages/fit`: it proposes the table and proves the
     * proposal composes, and creates nothing. The create itself goes through
     * plan 35's plan → review → apply doors, where the DDL grant, the exact SQL
     * and the checksum live. Gated by `system:pages:manage` for the same reason
     * as its sibling — it enumerates the connection's tables.
     */
    app.get(
      '/pages/fit/new-table',
      {
        preHandler: [app.requireAuth, requireManage],
        schema: { querystring: pageFitDraftQuery, response: { 200: pageFitDraftReply } },
      },
      async (request) => {
        const { connectionId, template, name, people } = request.query;
        const model = await compositionModel(connectionId);
        return { data: { draft: templateTableDraft(model, template, { name, people }) } };
      },
    );

    app.post(
      '/pages',
      {
        preHandler: [app.requireAuth, requireManage],
        schema: { body: pageCreateBody, response: { 200: pageMutationReply } },
      },
      async (request) => {
        const body = request.body;
        const connectionId = body.connectionId ?? null;
        await assertSlugFree(body.slug);

        // Mint the id first: the envelope embeds its own id, so the
        // document cannot be built until the row id is known. `newId` gives a
        // `page_<ULID>` rather than the generator's deterministic
        // `page_<hash>_<slug>` on purpose — a user page squatting on a
        // generator id would land in `upsertGenerated`'s `preserved` list
        // forever, silently blocking that generated page from materializing.
        const id = newId('page');
        const navOrder = await nextNavOrder(body.navGroup);

        // Bound at creation when a table was chosen, so a new `page-crud` opens
        // with real columns instead of the empty grid it would otherwise be
        // stuck in until someone found the editor. Unbound pages still get the
        // valid-but-empty frame — a blank dashboard is a legitimate thing to
        // want, and the non-table-bound templates only have that.
        const bindable =
          connectionId !== null &&
          body.table !== null &&
          body.table !== undefined &&
          isTableBoundTemplate(body.template);

        const composedEnvelope = bindable
          ? await composeForTable({
              pageId: id,
              connectionId,
              table: body.table as string,
              template: body.template,
              slug: body.slug,
              title: body.title,
              navGroup: body.navGroup,
              navIcon: body.icon ?? defaultIconFor(body.template),
              navOrder,
              ...(body.titleThrough == null ? {} : { titleThrough: body.titleThrough }),
            })
          : buildUserPageEnvelope({
              id,
              slug: body.slug,
              title: body.title,
              template: body.template,
              navGroup: body.navGroup,
              navOrder,
              icon: body.icon ?? null,
              connectionId,
              table: body.table ?? null,
            });

        // Chrome chosen on the New page screen. `null` and absent both mean
        // "template default", so neither writes a key.
        const withGutter =
          body.padding === undefined || body.padding === null
            ? composedEnvelope
            : applyChrome(composedEnvelope, 'padding', body.padding);
        const envelope =
          body.width === undefined || body.width === null
            ? withGutter
            : applyChrome(withGutter, 'width', body.width);

        const page = await pages.create(
          {
            id,
            connectionId,
            slug: body.slug,
            type: body.template,
            title: body.title,
            icon: (envelope['nav'] as { icon: string }).icon,
            navGroup: body.navGroup,
            navOrder,
            config: envelope,
            origin: 'user',
            createdBy: sessionUserId(request),
          },
          app.rbac.now(),
        );

        await seedPageGrants(deps.meta, page);

        await app.rbac.audit(request, {
          category: 'settings',
          action: 'page.create',
          ...(connectionId === null ? {} : { connectionId }),
          changes: {
            after: { pageId: page.id, slug: page.slug, template: page.type, navGroup: page.navGroup },
          },
        });
        await publishConfigChanged(connectionId);
        return { data: toSummary(page, await connectionFactsOf(page.connectionId)) };
      },
    );

    /**
     * `PUT /pages/nav-order` — bulk sidebar reorder.
     *
     * Registered BEFORE `/pages/:pageId`-shaped mutations would be a concern
     * only if it shared their method; it does not. It takes the whole rail
     * because one drag renumbers every sibling, and a partial write is a
     * visibly scrambled sidebar.
     */
    app.put(
      '/pages/nav-order',
      {
        preHandler: [app.requireAuth, requireManage],
        schema: { body: pageNavOrderBody, response: { 200: pageNavOrderReply } },
      },
      async (request) => {
        const moved = await pages.reorderNav(
          request.body.items.map((item) => ({ id: item.pageId, navGroup: item.navGroup })),
          app.rbac.now(),
        );
        await app.rbac.audit(request, {
          category: 'settings',
          action: 'page.nav.reorder',
          changes: { after: { pages: request.body.items.length, moved } },
        });
        await publishConfigChanged(null);
        return { data: { moved } };
      },
    );

    app.patch(
      '/pages/:pageId',
      {
        preHandler: [app.requireAuth, requireManage],
        schema: {
          params: pageParams,
          body: pagePatchBody,
          response: { 200: pageMutationReply },
        },
      },
      async (request) => {
        const { pageId } = request.params;
        const { expectedRevision, ...patch } = request.body;
        // Unlike the render path this deliberately does NOT require
        // `isEnabled`: a disabled page is exactly the one an admin needs to
        // reach in order to re-enable it.
        const page = await pages.findById(pageId);
        if (page === null) throw new NotFoundError(`page ${pageId} does not exist`);
        refuseProjectPage(page);

        if (patch.slug !== undefined && patch.slug !== page.slug) {
          await assertSlugFree(patch.slug, pageId);
        }

        const { template, table, connectionId, padding, width, titleThrough, ...meta } = patch;
        const recomposed = await recomposeIfRequested(page, {
          ...(titleThrough === undefined ? {} : { titleThrough }),
          ...(template === undefined ? {} : { template }),
          ...(table === undefined ? {} : { table }),
          ...(connectionId === undefined ? {} : { connectionId }),
          ...(meta.slug === undefined ? {} : { slug: meta.slug }),
          ...(meta.title === undefined ? {} : { title: meta.title }),
          ...(meta.navGroup === undefined ? {} : { navGroup: meta.navGroup }),
          ...(meta.icon === undefined ? {} : { icon: meta.icon }),
        });

        // `padding` and `width` are TOP-LEVEL envelope fields (page chrome, not
        // the per-template body), so they ride the same replacement-envelope
        // channel a recompose uses — layered on top of the recomposed document
        // when several change in one patch, so no write drops another. An
        // explicit null deletes the key, restoring the template's default.
        //
        // Threaded through ONE envelope rather than computed side by side:
        // two independent `recomposed.envelope ?? current` expressions would
        // each start from the pre-patch document, so a patch carrying both
        // padding and width would keep only whichever landed last.
        const withPadding =
          padding === undefined
            ? recomposed
            : { ...recomposed, envelope: applyChrome(recomposed.envelope ?? currentEnvelope(page), 'padding', padding) };
        const withChrome =
          width === undefined
            ? withPadding
            : { ...withPadding, envelope: applyChrome(withPadding.envelope ?? currentEnvelope(page), 'width', width) };

        const result = await pages.updateMeta(pageId, { ...meta, ...withChrome }, {
          ...(expectedRevision === undefined ? {} : { expectedRevision }),
          at: app.rbac.now(),
        });
        if (result === 'not-found') throw new NotFoundError(`page ${pageId} does not exist`);
        if (result === 'conflict') {
          throw new ConflictError(
            'This page changed since you loaded it. Reload and try again.',
            'CONFLICT',
            { pageId, revision: page.revision },
          );
        }

        await app.rbac.audit(request, {
          category: 'settings',
          action: 'page.update',
          ...(page.connectionId === null ? {} : { connectionId: page.connectionId }),
          changes: {
            before: {
              slug: page.slug,
              title: page.title,
              navGroup: page.navGroup,
              navOrder: page.navOrder,
              isEnabled: page.isEnabled,
            },
            after: {
              slug: result.slug,
              title: result.title,
              navGroup: result.navGroup,
              navOrder: result.navOrder,
              isEnabled: result.isEnabled,
            },
          },
        });
        await publishConfigChanged(page.connectionId);
        return { data: toSummary(result, await connectionFactsOf(result.connectionId)) };
      },
    );

    /**
     * `PATCH /pages/:pageId/config` — replace the per-template config body.
     *
     * This is the "edit the items on this page" write: a `page-crud` page's
     * `columns[]`, an archetype's `layout`. It rides `system:pages:manage`
     * rather than `page:<id>:edit` because the body can change what the page
     * fundamentally is, and because the surface that sends it is the Studio
     * page manager. Editing a dashboard's grid from the page itself keeps
     * using the narrower `/layout` route and its per-page grant.
     *
     * Validation is best-effort by design: only `page-dashboard` (via the
     * envelope's superRefine) and the archetypes have a layout schema, and
     * `page-crud`'s columns have a per-item schema and no body schema. So the
     * route validates the ASSEMBLED envelope, which catches everything the
     * renderer's own parse would reject, and lets template-specific keys it
     * has no schema for pass through — the documented forward-compat rule
     * (unknown fields are preserved on round-trip).
     */
    app.patch(
      '/pages/:pageId/config',
      {
        preHandler: [app.requireAuth, requireManage],
        schema: {
          params: pageParams,
          body: pageConfigPatchBody,
          response: { 200: pageMutationReply },
        },
      },
      async (request) => {
        const { pageId } = request.params;
        const page = await pages.findById(pageId);
        if (page === null) throw new NotFoundError(`page ${pageId} does not exist`);
        refuseProjectPage(page);

        const envelope =
          typeof page.config === 'object' && page.config !== null
            ? (page.config as Record<string, unknown>)
            : {};
        // The editor was shown the headings in its reader's language: one that comes back untouched is kept as stored.
        const from = envelope['source'] as { connectionId?: unknown; table?: unknown } | undefined;
        const config =
          typeof from?.connectionId === 'string' && typeof from.table === 'string'
            ? (withStoredLabels(request.body.config, envelope, labelWordsOf(await overridesRepo(deps.meta).listForConnection(from.connectionId, { status: 'active' }), from.table)) as typeof request.body.config)
            : request.body.config;
        const candidate = { ...envelope, config };
        const parsed = pageEnvelopeSchema.safeParse(candidate);
        if (!parsed.success) {
          throw new ValidationFailedError(
            'The page configuration is not valid for this template.',
            { issues: parsed.error.issues.slice(0, 10) },
          );
        }

        const result = await pages.setTemplateConfig(pageId, config, {
          ...(request.body.expectedRevision === undefined
            ? {}
            : { expectedRevision: request.body.expectedRevision }),
          at: app.rbac.now(),
        });
        if (result === 'not-found') throw new NotFoundError(`page ${pageId} does not exist`);
        if (result === 'conflict') {
          throw new ConflictError(
            'This page changed since you loaded it. Reload and try again.',
            'CONFLICT',
            { pageId, revision: page.revision },
          );
        }

        await app.rbac.audit(request, {
          category: 'settings',
          action: 'page.config.update',
          ...(page.connectionId === null ? {} : { connectionId: page.connectionId }),
          changes: { after: { pageId, template: page.type } },
        });
        await publishConfigChanged(page.connectionId);
        return { data: toSummary(result, await connectionFactsOf(result.connectionId)) };
      },
    );

    app.post(
      '/pages/:pageId/duplicate',
      {
        preHandler: [app.requireAuth, requireManage],
        schema: {
          params: pageParams,
          body: pageDuplicateBody,
          response: { 200: pageMutationReply },
        },
      },
      async (request) => {
        const { pageId } = request.params;
        const source = await pages.findById(pageId);
        if (source === null) throw new NotFoundError(`page ${pageId} does not exist`);
        // A copy would be a user page running the project's code under another address.
        refuseProjectPage(source);
        await assertSlugFree(request.body.slug);

        const id = newId('page');
        const navOrder = await nextNavOrder(source.navGroup ?? 'workspace');
        // The copy is always `origin: 'user'`, whatever the source was. A copy
        // of a generated page is not something the generator can reproduce, so
        // claiming `generated` would make regeneration try to own — and prune —
        // a document it never emitted.
        const copy = await pages.create(
          {
            id,
            connectionId: source.connectionId,
            slug: request.body.slug,
            type: source.type,
            title: request.body.title,
            icon: source.icon,
            navGroup: source.navGroup,
            navOrder,
            config: reidentifyEnvelope(source.config, {
              id,
              slug: request.body.slug,
              title: request.body.title,
              navOrder,
            }),
            origin: 'user',
            createdBy: sessionUserId(request),
          },
          app.rbac.now(),
        );

        // The copy inherits the ORIGINAL's audience, not its siblings' — a
        // duplicate is meant to be visible to whoever could see the source.
        for (const grant of await permissions.listForResource('page', source.id)) {
          await permissions.grant(grant.roleId, 'page', copy.id, grant.actions);
        }

        await app.rbac.audit(request, {
          category: 'settings',
          action: 'page.duplicate',
          ...(source.connectionId === null ? {} : { connectionId: source.connectionId }),
          changes: { after: { from: source.id, to: copy.id, slug: copy.slug } },
        });
        await publishConfigChanged(source.connectionId);
        return { data: toSummary(copy, await connectionFactsOf(copy.connectionId)) };
      },
    );

    app.delete(
      '/pages/:pageId',
      {
        preHandler: [app.requireAuth, requireManage],
        schema: { params: pageParams, response: { 200: okReply } },
      },
      async (request) => {
        const { pageId } = request.params;
        const page = await pages.findById(pageId);
        if (page === null) throw new NotFoundError(`page ${pageId} does not exist`);

        // A manifest-installed page belongs to its add-on's or app's
        // lifecycle: the installer created it and an uninstall is what removes
        // it. Deleting it here would leave the manifest believing it is still
        // installed. A page whose manifest row is GONE is an orphan of an
        // uninstall that predates releasing pages, and nothing else can ever
        // remove it — so that one may go.
        const owner =
          page.manifestId === null
            ? undefined
            : await deps.meta.db
                .selectFrom('adminium_manifests')
                .select('id')
                .where('id', '=', page.manifestId)
                .executeTakeFirst();
        if (owner !== undefined) {
          throw new ConflictError(
            'This page was installed by an app or add-on. Uninstall it to remove the page.',
            'CONFLICT',
            { pageId, manifestId: page.manifestId },
          );
        }
        refuseProjectPage(page);

        // Order matters: drop the grants first. `adminium_views` (saved filters
        // AND every user's personal layout override) and
        // `adminium_scheduled_reports` cascade off the page row's FKs, but
        // `adminium_role_permissions.resource_ref` is a polymorphic varchar no
        // FK can reach. Page ids are deterministic for generated pages, so a
        // leaked grant would be silently re-inherited by a page regenerated at
        // the same id later.
        const revoked = await permissions.revokeAllForResource('page', pageId);
        await pages.delete(pageId);

        await app.rbac.audit(request, {
          category: 'settings',
          action: 'page.delete',
          ...(page.connectionId === null ? {} : { connectionId: page.connectionId }),
          changes: {
            before: {
              pageId,
              slug: page.slug,
              title: page.title,
              origin: page.origin,
              grantsRevoked: revoked,
            },
          },
        });
        await publishConfigChanged(page.connectionId);
        return { data: { ok: true as const } };
      },
    );
  };
}
