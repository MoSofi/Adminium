// SPDX-License-Identifier: MIT
/**
 * `/api/v1/documents` — the register, its bytes, and the mappings behind
 * it.
 *
 * ─── EVERY ROUTE NAMES ITS OWN GUARD ───────────────────────────────────────
 *
 * This server has NO ambient auth hook: a route that names no `preHandler` has
 * none, and serves to anybody who asks. That is not a hypothetical — `GET
 * /add-ons` and the bundle route shipped for a fortnight with a docblock
 * saying "authenticated" and no guard, serving the full installed inventory
 * and then the bundle bytes. `documents-routes.test.ts` asks the registered
 * route options the same question this file answers in prose.
 *
 * ─── THE HARD PART IS NOT AUTHENTICATION, IT IS WHICH TABLES ───────────────
 *
 * A document is built from the tables its profile MAPS, which is usually more
 * than one — an invoice reads the order AND its lines, often a customer too.
 * So "may this caller read this document" is not one grant, it is every mapped
 * table's read grant, resolved together. A statement reads more again: its
 * source tables (a client's invoices and payments) are what it lists, so
 * they are asked too — the same set on every door that shows or draws one
 * (`documentReads`). A caller holding `orders:read`
 * and not `order_lines:read` gets the row REDACTED, not hidden: its existence
 * is a fact the record page must not lie about, and its contents are not
 * theirs to read.
 *
 * ─── AND A ROW WITH NO MAPPED TABLES AT ALL ────────────────────────────────
 *
 * A request-shaped intent has no profile and no source row, so "every
 * mapped table's grant" resolves to an EMPTY set — which is vacuously true and
 * would let anybody read anybody's. The fallback the guard table names is
 * therefore explicit: such a row is visible to the person who asked for it, or
 * to `system:manifests:manage`.
 */

import { randomBytes } from 'node:crypto';

import { workspaceScope } from '../../workspaces/list-filter.js';
import { installReachOf } from '../../installs/reach.js';
import { installOnConnection, installsOf, resolveInstall, selectorOf } from '../../installs/resolve.js';
import type { AppManifest } from '@adminium/manifest';
import {
  appTablesRepo,
  auditRepo,
  connectionTenantConfig,
  documentProfilesRepo,
  documentsRepo,
  filesRepo,
  manifestsRepo,
  type DocumentProfile,
  type DocumentRow,
  type MetaDb,
} from '@adminium/meta';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { tableIdOrNull } from '../../installs/table-id.js';
import { z } from 'zod';
import type { FastifyReply, FastifyRequest } from 'fastify';

import { providersFor, type AddOnRuntimeState } from '../../add-ons/runtime.js';
import { audited } from '../../audit/coverage.js';
import { appDocumentOff, appProfileFor, ownedDocumentOff } from '../../documents/app-documents.js';
import { ephemeralDocumentReply, printOnce, registerAddOnRender } from './add-on-render.js';
import { moneyCodeOf } from '../../documents/money-code.js';
import { printStore, type PrintStore } from '../../documents/print-tokens.js';
import { loadSnapshotView } from '../../data-io/snapshot-view.js';
import {
  DOCUMENT_RENDER_CONTRACT,
  DOCUMENT_RENDER_VERSION,
  checkOriginal,
  checkUnsaved,
  renderDocument,
  type RenderDeps,
} from '../../documents/render.js';
import type { StatementSources } from '../../documents/statement.js';
import { recordKeyOf } from '../public/documents.js';
import { heldOf, issuedStateOf, issuingTable, originalView, saidOf, whyNot } from '../../documents/originals.js';
import { emailDocument } from '../../documents/deliver.js';
import { providerOf } from '../../documents/provider.js';
import { mayLackCurrency, NO_CURRENCY, payablesOf, paymentsInto } from '../../documents/currency.js';
import { printsAmounts, type CollectionSource, type ProfileMapping, type SubjectSlot } from '../../documents/subject.js';
import { documentReads, outboundKey, readsBeyondOwnRow } from '../../documents/compose.js';
import type { ResolvedTable, SnapshotView } from '../../crud/identifiers.js';
import type { ConnectionManager } from '../../connections/manager.js';
import type { Row } from '../../crud/mask.js';
import { sameValue } from '../../crud/write-values.js';
import { recipientLocale } from '../../i18n/server-i18n.js';
import type { UnsavedRow, UnsavedRows } from '../data/unsaved.js';
import { assertNotPrivate, type RowAction } from '../../crud/row-limit.js';
import { bodyReadInPart, documentRowsReached } from '../../documents/row-reach.js';
import { reachOfRequest, rowsForRequest } from '../../crud/row-reach-request.js';
import { readsHidden, readViewFor } from '../../crud/read-view.js';
import { tableRulesFor } from '../../crud/column-rules.js';
import { syncProfileTrigger } from '../../documents/trigger-sync.js';
import type { FileStore } from '../../files/store.js';
import { DOCUMENT_RENDER_KIND } from '../../jobs/document-render.js';
import { PERMISSIONS } from '../../rbac/permissions.js';
import { canReadTableFor } from '../../rbac/table-grants.js';
import { AppError, ConflictError, ForbiddenError, NotFoundError } from '../../errors.js';
import {
  appDocumentCheckBody,
  appDocumentCheckReply,
  appDocumentParams,
  appDocumentRenderBody,
  appDocumentRenderReply,
  documentContentQuery,
  documentIdParams,
  documentKindsReply,
  documentProfileCreateBody,
  documentProfilePatchBody,
  documentProfileReply,
  documentProfilesListQuery,
  documentProfilesListReply,
  documentProvidersReply,
  documentRenderBody,
  documentRenderReply,
  documentSendReply,
  documentVoidBody,
  documentsListQuery,
  documentsListReply,
} from './schema.js';

export interface DocumentRoutesDeps {
  meta: MetaDb;
  storage: FileStore;
  runtime: () => AddOnRuntimeState | null;
  enqueue: (input: {
    kind: string;
    payload: Record<string, unknown>;
    runAt?: number;
    dedupeKey?: string;
  }) => Promise<{ id: string }>;
  /** Where a row that is not saved is tried, for whoever asks what would hold its document back. Absent: only stored rows are asked about. */
  unsaved?: UnsavedRows | undefined;
  /**
   * The document pipeline, for the one route that draws while the caller
   * waits (an app's own screen). Absent: that route answers that documents
   * cannot be drawn here.
   */
  pipeline?: RenderDeps | undefined;
  /** The print tokens and tickets of this process; a test's own otherwise. */
  prints?: PrintStore | undefined;
  /**
   * Where the rows a document was drawn from are read, to ask whether its
   * reader reaches them (`crud/row-limit.ts`). Absent: somebody who reaches
   * only some rows is shown no document of a table at all.
   */
  manager?: ConnectionManager | undefined;
}

/** Where this server mounts its API (`routes/index.ts`), for the links a reply hands out. */
const API_PREFIX = '/api/v1';

const NO_SECRETS = {
  encrypt: (): string => {
    throw new Error('documents never store a credential');
  },
  decrypt: (): string => {
    throw new Error('documents never read a credential');
  },
};

/**
 * The first table a document drawn by this profile reads a column of that
 * the caller's role does not read (their read of it is limited to other
 * columns), or null: a document prints what it maps, so it is theirs only
 * when every column it prints is. `view` is the caller's own view.
 */
function documentColumnRefused(profile: DocumentProfile, view: SnapshotView): string | null {
  if (!view.readLimited) return null;
  const hidden = (tableId: string | undefined, column: string | undefined): boolean =>
    tableId !== undefined && column !== undefined && view.linkTable(tableId)?.columns.get(column)?.unreadable === true;
  let base: ResolvedTable | null = null;
  try {
    base = view.linkTable(profile.table);
  } catch {
    base = null;
  }
  const own = (column: string | undefined) => hidden(profile.table, column);
  const listed = (source: CollectionSource): boolean =>
    // An add-on's rows found by a pair are no table of this reader's view to hide a column of: they are this row's own, wherever it is read.
    // The link the rows are found by is read too: which rows point at this one is what the list tells.
    source.pair === undefined &&
    (own(source.of) ||
      [source.fkColumn, ...Object.values(source.columns), source.orderBy, source.where?.column, source.unless].some((column) => hidden(source.table, column)) ||
      Object.values(source.lists ?? {}).some((list) => hidden(list.table, list.fkColumn) || hidden(list.table, list.column) || hidden(list.table, list.orderBy)));
  // A night's own figures are the price's dates and rates; `<via>.<column>` is a column of the rate row.
  const nightly = (source: { column: string; columns: Record<string, string> }): boolean => {
    if (own(source.column)) return true;
    if (base !== null && readsHidden(view, tableRulesFor({ view, table: base })?.perNight)) return true;
    return Object.values(source.columns).some((read) => {
      const [via, column] = read.split('.') as [string, string | undefined];
      return column !== undefined && base !== null && (own(via) || hidden(outboundKey(view, base, via)?.tableId, column));
    });
  };
  for (const mapped of Object.values(profile.mapping as ProfileMapping)) {
    if ('collection' in mapped) {
      if (listed(mapped.collection)) return mapped.collection.table;
    } else if ('sources' in mapped) {
      for (const source of mapped.sources) {
        if ('nightly' in source ? nightly(source.nightly) : listed(source.collection)) return 'nightly' in source ? profile.table : source.collection.table;
      }
    } else if ('ref' in mapped) {
      // A column of the row a link points at is read through the link: a link the role does not read hides that row.
      if (own(mapped.ref)) return profile.table;
      const target = mapped.table ?? (base === null ? undefined : outboundKey(view, base, mapped.ref)?.tableId);
      if (hidden(target, mapped.column)) return target ?? profile.table;
    } else if (own(mapped.column)) return profile.table;
  }
  const options = profile.options as {
    numberColumn?: string;
    statement?: StatementSources;
    balanceAfter?: { via: string; column: string; of?: string; minus?: string[]; sum?: string; times?: string; where?: { column: string }; unlessSet?: string; date?: string };
  };
  if (own(options.numberColumn)) return profile.table;
  // A receipt's balance after it: the linked row's balance and what it is worked out of, and this table's amounts.
  const after = options.balanceAfter;
  if (after !== undefined) {
    const linked = base === null ? undefined : outboundKey(view, base, after.via)?.tableId;
    if ([after.column, after.of, ...(after.minus ?? [])].some((column) => hidden(linked, column))) return linked ?? profile.table;
    if ([after.via, after.sum, after.times, after.where?.column, after.unlessSet, after.date].some((column) => own(column))) return profile.table;
  }
  for (const source of options.statement === undefined ? [] : [options.statement.documents, options.statement.payments]) {
    if ([source.date, source.amount, source.number, source.where?.column, source.unless].some((column) => hidden(source.table, column))) return source.table;
  }
  return null;
}

/** The same answer for an app, a table, a kind and a row that are not there — or not the caller's to read. */
function notFound(): never {
  throw new NotFoundError('No such document for this app.');
}

export function documentRoutes(deps: DocumentRoutesDeps): FastifyPluginAsyncZod {
  const documents = documentsRepo(deps.meta);
  const profiles = documentProfilesRepo(deps.meta);

  /** The connection's schema, loaded only when asked (a linked table a mapping does not name). */
  const viewOf = (connectionId: string) => async (): Promise<SnapshotView | null> =>
    await loadSnapshotView(deps.meta, connectionId).catch(() => null);

  /**
   * May this caller read this document's CONTENTS?
   *
   * The answer for a profile-backed row is "every table it reads, all of them";
   * for a profile-less intent it is "you asked for it, or you administer
   * add-ons". Both branches return a boolean AND the table that refused, so a
   * 403 can name it instead of saying no.
   */
  /**
   * Whether this caller reaches the rows a document was drawn from, when a
   * role of theirs holds them to some rows. The record it is about is asked
   * as a record is (`fetchVisible`): one out of their reach is a document
   * that is not there. And every OTHER table it read — its lines, a
   * statement's invoices — must be one they read whole: a page drawn from
   * every row cannot be cut down to theirs after the fact.
   */
  async function reachesRows(request: FastifyRequest, row: DocumentRow, profile: DocumentProfile | null, action: RowAction): Promise<boolean> {
    if (row.connectionId === null) return true;
    const connectionId = row.connectionId;
    // Nearly everyone: nothing could limit them, and no schema is loaded to say so.
    const reach = await reachOfRequest(deps.meta, request, connectionId);
    if (reach === null) return true;
    if (reach === 'unreadable') return false;
    const manager = deps.manager;
    return documentRowsReached({
      rows: reach.rows,
      view: reach.view,
      db: manager === undefined ? undefined : async () => (await manager.data(connectionId)).db,
      // A document about no record (a statement of nothing in particular) has no row to ask about; its tables are still asked.
      head: row.entity === null ? null : row.entityTable,
      // The record's key as the document kept it (`entityId` is that key flattened for an index, not an address).
      pk: row.entity === null ? null : (row.entity.pk as Row),
      reads: profile === null ? [] : await documentReads(profile, async () => reach.view),
      beyondRow: profile !== null && readsBeyondOwnRow(profile, reach.view),
      action,
    });
  }

  /**
   * A table a document reads beside its own record's that this caller reads
   * only in part, or null: such a document is not drawn for them at all
   * (`documents/row-reach.ts`). The record itself is asked about where it is
   * read, so one out of reach answers as one that is not there.
   */
  async function bodyInPart(request: FastifyRequest, profile: DocumentProfile, view: SnapshotView): Promise<string | null> {
    return bodyReadInPart(await rowsForRequest(deps.meta, request, profile.connectionId, view.model), view, profile.table, await documentReads(profile, async () => view), readsBeyondOwnRow(profile, view));
  }

  async function readable(
    request: FastifyRequest,
    row: DocumentRow,
  ): Promise<{ ok: true } | { ok: false; table: string | null; hidden?: true }> {
    const userId = request.user?.id ?? null;
    /*
     * WHOSE ROWS, before anything else is answered: a document of a record
     * out of the caller's reach is not there, and no other refusal — a table
     * their role lacks, a column it hides, a profile that is gone — may say
     * "there, and not yours" in its place.
     */
    const drawnBy = row.profileId === null ? null : await profiles.findById(row.profileId);
    if (!(await reachesRows(request, row, drawnBy, 'read'))) return { ok: false, table: null, hidden: true };

    if (row.profileId === null || row.connectionId === null) {
      // No profile, no source row — the vacuous case the header names.
      if (row.requestedBy !== null && row.requestedBy === userId) return { ok: true };
      const admin = await request.can?.(PERMISSIONS.manifestsManage);
      return admin === true ? { ok: true } : { ok: false, table: null };
    }

    const profile = await profiles.findById(row.profileId);
    if (profile === null) {
      // The mapping is gone, so the set of tables cannot be resolved. The
      // document survives a deleted profile by design, and this is the price:
      // only an administrator can read one afterwards.
      const admin = await request.can?.(PERMISSIONS.manifestsManage);
      return admin === true ? { ok: true } : { ok: false, table: null };
    }

    const canRead = await canReadTableFor(deps.meta, userId, row.connectionId);
    for (const table of await documentReads(profile, viewOf(row.connectionId))) {
      if (!(await canRead(table))) return { ok: false, table };
    }
    // …and every column it prints, when the caller's role reads a table only in part.
    const whole = await viewOf(row.connectionId)();
    const refused = whole === null ? null : documentColumnRefused(profile, await readViewFor(request, whole));
    if (refused !== null) return { ok: false, table: refused };
    return { ok: true };
  }

  /**
   * A mapping that draws from a private table — as the record it is about,
   * or as rows it lists — is refused where it is written: no page is drawn
   * of one (`documents/compose.ts`), so the mapping could never draw.
   */
  async function assertReadsNoPrivateTable(profile: Pick<DocumentProfile, 'connectionId' | 'table' | 'mapping' | 'options'>): Promise<void> {
    const whole = await viewOf(profile.connectionId)();
    if (whole === null) return;
    const drawn = { ...profile, mapping: profile.mapping ?? {}, options: profile.options ?? {} } as DocumentProfile;
    for (const table of await documentReads(drawn, async () => whole)) assertNotPrivate(whole.linkTable(table), 'no document is drawn from it');
  }

  /** A document of rows out of the caller's reach answers as a document that is not there. */
  const hiddenAs = (row: DocumentRow): never => {
    throw new NotFoundError(`Document ${row.id} not found.`);
  };

  const currencyOf = async (connectionId: string | null): Promise<string | null> => (connectionId === null ? null : ((await connectionTenantConfig(deps.meta, connectionId))?.currency ?? null));

  async function toReply(row: DocumentRow, replaced = false) {
    return {
      replaced,
      id: row.id,
      profileId: row.profileId,
      addOnKey: row.addOnKey,
      kind: row.kind,
      connectionId: row.connectionId,
      entityTable: row.entityTable,
      entityId: row.entityId,
      subject: row.subject,
      number: row.number,
      locale: row.locale,
      format: row.format,
      status: row.status,
      error: row.error,
      delivery: row.delivery,
      renderedAt: row.renderedAt,
      voidedAt: row.voidedAt,
      voidReason: row.voidReason,
      createdAt: row.createdAt,
      redacted: row.redacted,
      hasContent: row.fileId !== null || row.htmlFileId !== null,
      hasXml: row.xmlFileId !== null,
      clearedAt: row.clearedAt,
      original: originalView(row),
      copy: row.copy,
      held: row.status === 'failed' ? heldOf(row.subject) : null,
      originalMissing: saidOf(row.subject?.['originalMissing']),
      // Said while it can still be mended: with a currency set since, a new draw has it.
      noCurrency: !row.redacted && (row.subject?.['noCurrency'] === true || row.error?.startsWith(NO_CURRENCY) === true) && (await currencyOf(row.connectionId)) === null,
    };
  }

  /** The header table's `update` grant — the alternative to being an admin. */
  async function mayAdminister(request: FastifyRequest, row: DocumentRow): Promise<boolean> {
    if ((await request.can?.(PERMISSIONS.manifestsManage)) === true) return true;
    if (row.connectionId === null || row.entityTable === null) return false;
    const set = await canReadTableFor(deps.meta, request.user?.id ?? null, row.connectionId);
    // `canReadTableFor` resolves the whole permission set once; the update
    // grant is asked for through the request's own checker, which caches per
    // request the same way.
    void set;
    return (
      (await request.can?.(`table:${row.connectionId}:${row.entityTable}:update`)) === true
    );
  }

  /**
   * Make the rule match the mapping, and record which rule that is.
   *
   * TWO WRITES, not one transaction, and the ordering is what makes that safe:
   * the profile is already saved when this runs, so a failure here leaves a
   * mapping with no rule — which draws nothing until the next save, and is
   * visible as an absent rule. The reverse order could leave a rule firing at
   * a profile that was never stored, which draws documents from a mapping
   * nobody agreed to.
   *
   * `syncProfileTrigger` is a full reconcile, so the second write is also the
   * repair: a rule somebody deleted by hand comes back on the next save.
   */
  async function reconcile(
    request: FastifyRequest,
    profile: DocumentProfile,
    previous: DocumentProfile | null,
    userId: string | null,
  ): Promise<DocumentProfile> {
    let result: Awaited<ReturnType<typeof syncProfileTrigger>>;
    try {
      result = await syncProfileTrigger(deps.meta, profile, { previous, userId });
    } catch (error) {
      /*
       * THE MAPPING IS ALREADY SAVED when this runs. A bare 500 would tell an
       * operator their save failed when it did not, and they would make it
       * again — and have two mappings drawing the same document.
       *
       * It is not swallowed either: a trigger that was chosen and did not take
       * effect is exactly what somebody must be told about, or they wait for
       * documents that never come. So the refusal says both halves, and the
       * cause goes to the log rather than into a reply an operator cannot act
       * on.
       */
      request.log.warn(
        { err: error, profileId: profile.id },
        'the document mapping was stored but its automation could not be written',
      );
      /*
       * Not `ValidationFailedError`: nothing about the request was invalid, and
       * a 422 sends a form to highlight fields that are all fine. 409 is the
       * nearest true thing — the stored state and the state asked for disagree.
       *
       * The wording is deliberate on the CREATE path. "Save it again" would
       * read as "submit this form again", which is how you end up with two
       * mappings drawing the same document; the mapping is already in the list
       * by now, so the instruction is to open THAT one.
       */
      throw new AppError(
        409,
        'DOCUMENT_TRIGGER_NOT_WRITTEN',
        `The mapping “${profile.name}” was saved, but the rule that fires it could not be ` +
          'written — it will only draw on request. Open the mapping and save it again to add ' +
          'the rule.',
        { profileId: profile.id },
      );
    }
    const current = (profile.trigger ?? null) as { automationId?: string | null } | null;
    if (current === null || current.automationId === result.automationId) return profile;
    const updated = await profiles.patch(profile.id, {
      trigger: { ...profile.trigger!, automationId: result.automationId },
    });
    return updated ?? profile;
  }

  async function load(id: string): Promise<DocumentRow> {
    const row = await documents.findById(id);
    if (row === null) throw new NotFoundError(`Document ${id} not found.`);
    return row;
  }

  return async (app) => {
    // ── what a provider offers ───────────────────────────────────────────
    app.get(
      '/documents/kinds',
      { preHandler: app.requireAuth, schema: { response: { 200: documentKindsReply } } },
      async () => {
        const state = deps.runtime();
        if (state === null) return { kinds: [] };
        const kinds: {
          addOnKey: string;
          kind: string;
          label: Record<string, string>;
          formats: string[];
          paper: string[];
          coverage: string;
          outline: { slots: unknown[] };
        }[] = [];
        for (const entry of providersFor(state, DOCUMENT_RENDER_CONTRACT, DOCUMENT_RENDER_VERSION)) {
          const provider = providerOf(entry.module);
          if (provider === null) continue;
          for (const kind of provider.kinds()) {
            kinds.push({
              addOnKey: entry.addOnKey,
              kind: kind.id,
              label: kind.label,
              formats: [...kind.formats],
              paper: [...kind.paper],
              coverage: kind.coverage,
              outline: { slots: [...provider.describe(kind.id).slots] },
            });
          }
        }
        return { kinds };
      },
    );

    app.get(
      '/documents/providers',
      { preHandler: app.requireAuth, schema: { response: { 200: documentProvidersReply } } },
      async () => {
        const state = deps.runtime();
        const entries =
          state === null
            ? []
            : providersFor(state, DOCUMENT_RENDER_CONTRACT, DOCUMENT_RENDER_VERSION);
        return { installed: entries.length > 0, addOnKeys: entries.map((e) => e.addOnKey) };
      },
    );

    // ── the mappings ─────────────────────────────────────────────────────
    /*
     * `manifests.manage` and NOT a new key. A profile decides what an
     * add-on may read and what it renders — the same authority as installing
     * one — so it rides the grant that already exists rather than un-reserving
     * a `documents.manage` nobody enforces yet. A lighter key stays deposited.
     *
     * These are registered BEFORE `/documents/:id` so that `profiles` is not
     * captured as an id. Fastify's radix tree prefers static segments over
     * parametric ones, so the order is belt and braces — but a reader
     * reordering this file should know why it looks deliberate.
     */
    app.get(
      '/documents/profiles',
      {
        /*
         * Read by everyone signed in, set up by `manifests.manage` alone. A
         * record page asks which mappings draw from its table to show its
         * Make button, and drawing (`POST /documents/render`) is anyone's
         * who reads every table the document does: asked by a person without
         * the grant, this answered 403 on every record page and the button
         * never showed. Such a person gets the switched-on mappings they
         * could draw (every check the draw makes, made here), each with its name only: what it reads, how it is
         * triggered and where it is sent stay the manager's.
         */
        preHandler: app.requireAuth,
        schema: { querystring: documentProfilesListQuery, response: { 200: documentProfilesListReply } },
      },
      async (request) => {
        // A workspace's databases, narrowed in the query.
        const scope = await workspaceScope(app.rbac.meta, request);
        const { connectionId, addOnKey } = request.query;
        const all = await profiles.list({ connectionId, addOnKey, ...(scope === undefined ? {} : { connectionIds: [...scope] }) });
        if (typeof request.can !== 'function' || (await request.can(PERMISSIONS.manifestsManage))) return { profiles: await Promise.all(all.map(toProfileReply)) };
        const drawable: DocumentProfile[] = [];
        for (const profile of all) {
          if (!profile.enabled) continue;
          const canRead = await canReadTableFor(deps.meta, request.user?.id ?? null, profile.connectionId);
          let reads = true;
          for (const table of await documentReads(profile, viewOf(profile.connectionId))) {
            if (!(await canRead(table))) {
              reads = false;
              break;
            }
          }
          if (!reads) continue;
          // …and the rest of what a draw asks (`POST /documents/render`), so Make never offers what it would refuse:
          // no column their role does not read, no rows of a table they read in part, and its add-on switched on.
          const whole = await viewOf(profile.connectionId)();
          if (whole !== null && documentColumnRefused(profile, await readViewFor(request, whole)) !== null) continue;
          if (whole !== null && (await bodyInPart(request, profile, whole)) !== null) continue;
          if ((await ownedDocumentOff(deps.meta, profile, deps.runtime)) !== null) continue;
          drawable.push(profile);
        }
        return { profiles: await Promise.all(drawable.map(async (profile) => ({ ...(await toProfileReply(profile)), mapping: {}, options: {}, trigger: null, deliver: {} }))) };
      },
    );

    app.post(
      '/documents/profiles',
      {
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        // A profile decides what an add-on may read and what it renders —
        // the same weight as installing one, and audited the same way.
        config: { audit: audited('rbac') },
        schema: { body: documentProfileCreateBody, response: { 200: documentProfileReply } },
      },
      async (request) => {
        await assertReadsNoPrivateTable(request.body as unknown as DocumentProfile);
        const profile = await profiles.create({
          ...request.body,
          createdBy: request.user?.id ?? null,
          // The add-on that renders it, as this database has it.
          installId: (await installOnConnection(installsOf(deps.meta), request.body.addOnKey, request.body.connectionId))?.row.id ?? null,
        });
        return await toProfileReply(await reconcile(request, profile, null, request.user?.id ?? null));
      },
    );

    app.put(
      '/documents/profiles/:id',
      {
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        config: { audit: audited('rbac') },
        schema: {
          params: documentIdParams,
          body: documentProfilePatchBody,
          response: { 200: documentProfileReply },
        },
      },
      async (request) => {
        // The PREVIOUS profile, read before the write: a patch that removes a
        // trigger leaves no `automationId` behind to find the rule by, so the
        // reconcile needs the state it is replacing.
        const previous = await profiles.findById(request.params.id);
        if (previous !== null) await assertReadsNoPrivateTable({ ...previous, ...(request.body as Partial<DocumentProfile>) });
        const profile = await profiles.patch(request.params.id, request.body);
        if (profile === null) throw new NotFoundError(`Profile ${request.params.id} not found.`);
        return await toProfileReply(await reconcile(request, profile, previous, request.user?.id ?? null));
      },
    );

    app.delete(
      '/documents/profiles/:id',
      {
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        config: { audit: audited('rbac') },
        schema: { params: documentIdParams },
      },
      async (request, reply) => {
        /*
         * The documents SURVIVE this (`profile_id → SET NULL`). Deleting a
         * mapping stops new documents being made from it; it does not unmake
         * the ones already issued, which is why this is a DELETE on the
         * profile rather than anything that touches the register.
         */
        const previous = await profiles.findById(request.params.id);
        if (!(await profiles.remove(request.params.id))) {
          throw new NotFoundError(`Profile ${request.params.id} not found.`);
        }
        // The rule goes with the mapping. A rule whose `document.render` step
        // names a profile that no longer exists would fire on every write and
        // skip every time.
        await syncProfileTrigger(deps.meta, null, { previous });
        return reply.status(204).send();
      },
    );

    // ── the register ─────────────────────────────────────────────────────
    app.get(
      '/documents',
      {
        preHandler: app.requireAuth,
        schema: { querystring: documentsListQuery, response: { 200: documentsListReply } },
      },
      async (request) => {
        const rows = await documents.list(request.query);
        // Which of them a later draw of the same row replaced: the register says which one stands.
        const replaced = await documents.replacedAmong(rows.map((row) => row.id));
        const out = [];
        for (const row of rows) {
          const verdict = await readable(request, row);
          // …except a document of rows the caller does not reach: for them neither the row nor its documents exist.
          if (!verdict.ok && verdict.hidden === true) continue;
          // A refusal REDACTS rather than removes: the row's existence is a
          // fact the record page must not lie about.
          out.push(
            await toReply(verdict.ok ? row : (await documents.findById(row.id, { redacted: true }))!, replaced.has(row.id)),
          );
        }
        return { documents: out };
      },
    );

    app.get(
      '/documents/:id',
      {
        preHandler: app.requireAuth,
        schema: { params: documentIdParams, response: { 200: documentReplyOrRedacted } },
      },
      async (request) => {
        const row = await load(request.params.id);
        const verdict = await readable(request, row);
        if (!verdict.ok && verdict.hidden === true) hiddenAs(row);
        return await toReply(
          verdict.ok ? row : (await documents.findById(row.id, { redacted: true }))!,
        );
      },
    );

    app.get(
      '/documents/:id/content',
      { preHandler: app.requireAuth, schema: { params: documentIdParams, querystring: documentContentQuery } },
      async (request, reply) => {
        const row = await load(request.params.id);
        const verdict = await readable(request, row);
        if (!verdict.ok && verdict.hidden === true) hiddenAs(row);
        if (!verdict.ok) {
          // NAME THE TABLE. "You may not read this" sends an operator to
          // guess; "you may not read public.order_lines" sends them to the
          // grant that is missing.
          throw new ForbiddenError(
            verdict.table === null
              ? 'This document was not made for you.'
              : `This document is built from ${verdict.table}, which you may not read.`,
          );
        }
        return await serveBytes(reply, row, { inline: row.fileId !== null, xml: request.query.format === 'xml' });
      },
    );

    app.get(
      '/documents/:id/print',
      { preHandler: app.requireAuth, schema: { params: documentIdParams } },
      async (request, reply) => {
        const row = await load(request.params.id);
        const verdict = await readable(request, row);
        if (!verdict.ok && verdict.hidden === true) hiddenAs(row);
        if (!verdict.ok) throw new ForbiddenError('This document is not yours to read.');
        return await serveBytes(reply, row, { inline: true, print: true });
      },
    );

    app.post(
      '/documents/render',
      {
        preHandler: app.requireAuth,
        /*
         * `worker`, not `rbac`. This route ENQUEUES; the audit row is written
         * when the job runs, by the pipeline, and carries the document id and
         * number that only exist by then. A row written here would say
         * somebody asked for a document, and a row written there says which
         * document they got.
         */
        config: { audit: audited('worker') },
        schema: { body: documentRenderBody, response: { 200: z.union([documentRenderReply, ephemeralDocumentReply]) } },
      },
      async (request) => {
        const profile = await profiles.findById(request.body.profileId);
        if (profile === null) throw new NotFoundError('That document mapping does not exist.');

        // The caller's grants over every table the document reads, checked
        // BEFORE anything is enqueued — a job that would be refused at read
        // time should never reach the queue.
        const canRead = await canReadTableFor(
          deps.meta,
          request.user?.id ?? null,
          profile.connectionId,
        );
        for (const table of await documentReads(profile, viewOf(profile.connectionId))) {
          if (!(await canRead(table))) {
            throw new ForbiddenError(`This document reads ${table}, which you may not read.`);
          }
        }
        // …and prints no column the caller's role does not read.
        const whole = await viewOf(profile.connectionId)();
        const hiddenIn = whole === null ? null : documentColumnRefused(profile, await readViewFor(request, whole));
        if (hiddenIn !== null) throw new ForbiddenError(`This document prints columns of ${hiddenIn} your role does not read.`, 'COLUMN_FORBIDDEN', { table: hiddenIn, reason: 'read-limit' });
        // …and lists no rows of a table their role reads only in part: a page of some of the lines is a wrong page.
        const inPart = whole === null ? null : await bodyInPart(request, profile, whole);
        if (inPart !== null) throw new ForbiddenError(`This document lists rows of ${inPart}, of which your role reads only some.`, 'TABLE_FORBIDDEN', { table: inPart, reason: 'row-limit' });
        // An app's document with its add-on switched off for the app is off
        // here too, as it is on the app's own door (and the job skips it).
        const off = await ownedDocumentOff(deps.meta, profile, deps.runtime);
        if (off !== null) {
          throw new AppError(409, 'FEATURE_OFF', `This document is not available right now: ${off.reason}.`, {
            addOn: off.addOn,
            feature: off.feature,
          });
        }

        // A document that prints a money code is kept nowhere: nothing is queued, and what is answered is an address that prints it once.
        if (whole !== null && moneyCodeOf(whole, profile) !== null) {
          const userId = request.user?.id ?? null;
          // The row's key as its column holds it, and nothing else a caller sent beside it.
          const table = whole.table(profile.table);
          const sent = request.body.pk as Record<string, unknown>;
          const pk = recordKeyOf(table, (table.primaryKey.length === 1 ? sent[table.primaryKey[0]!] : JSON.stringify(sent)) as never);
          if (userId === null || pk === null) throw new NotFoundError('That document mapping does not exist.');
          return printOnce(deps.prints ?? printStore, deps.runtime(), API_PREFIX, { userId, profile, pk, locale: request.body.locale, once: false })!;
        }

        const job = await deps.enqueue({
          kind: DOCUMENT_RENDER_KIND,
          payload: {
            profileId: profile.id,
            pk: request.body.pk,
            requestedBy: request.user?.id ?? null,
            actorKind: 'user',
            ...(request.body.locale === undefined ? {} : { locale: request.body.locale }),
            ...(request.body.period === undefined ? {} : { period: request.body.period }),
          },
          // NO DELAY. The undo window exists for a write somebody might take
          // back; pressing Make is the taking of an action, not a side effect
          // of one, and waiting a minute to start it would be inexplicable.
          runAt: Date.now(),
        });
        return { jobId: job.id };
      },
    );

    /** The app's document a staff page names: its profile, its table and the app, or the refusal every such door answers. */
    async function appProfileOf(request: FastifyRequest, key: string, body: { ref: string; kind: string }) {
      const pipeline = deps.pipeline;
      if (pipeline === undefined) {
        throw new AppError(503, 'DOCUMENTS_UNAVAILABLE', 'Documents cannot be drawn on this server.');
      }
      // The install the request names (the header, or ?connectionId=), else the key's only one.
      const installed = await resolveInstall(manifestsRepo(deps.meta, NO_SECRETS), key, selectorOf(request), { kind: 'app', reaches: installReachOf(deps.meta, request) });
      const manifest = installed?.document as AppManifest | undefined;
      const connectionId = installed?.row.connectionId ?? null;
      if (installed === null || installed === undefined || installed.row.kind !== 'app' || installed.row.status !== 'installed' || connectionId === null || manifest?.kind !== 'app') {
        notFound();
      }

      // The table by the app's own name, then its real one on the connection.
      const own = manifest.requiredSchema.tables.find((t) => t.ref === body.ref);
      if (own === undefined) notFound();
      const names = await appTablesRepo(deps.meta).realNames(connectionId, key);
      const view = await loadSnapshotView(deps.meta, connectionId).catch(() => null);
      const real = names[body.ref];
      const tableId = real === undefined || view === null ? undefined : (tableIdOrNull(view.model, real) ?? undefined);
      if (view === null || tableId === undefined) notFound();

      // A kind the app declares for this table: its own entry, or its shape's profile.
      const entry = (manifest.documents ?? []).some((d) => d.table === body.ref && d.kind === body.kind);
      const profile = await appProfileFor(deps.meta, connectionId, key, tableId, body.kind);
      if (!entry && (own.builtOn === undefined || profile === null)) notFound();

      // Every table the document reads, as the record page asks it.
      if (profile !== null) {
        const canRead = await canReadTableFor(deps.meta, request.user?.id ?? null, connectionId);
        for (const table of await documentReads(profile, async () => view)) if (!(await canRead(table))) notFound();
        // …and every column it prints: a role that reads the table in part draws no document of the rest.
        if (documentColumnRefused(profile, await readViewFor(request, view)) !== null) notFound();
        // …and every row of the tables it lists beside its own record.
        if ((await bodyInPart(request, profile, view)) !== null) notFound();
      }

      // Declared, readable — and switched on?
      const off =
        profile === null
          ? { addOn: (manifest.documents ?? []).find((d) => d.table === body.ref && d.kind === body.kind)?.addOn ?? '', feature: null, reason: 'this document was not made for the app, because its add-on was not available when the app was installed' }
          : await appDocumentOff({ meta: deps.meta, manifest, profile, table: body.ref, runtime: deps.runtime });
      if (off !== null || profile === null || !profile.enabled) {
        throw new AppError(409, 'FEATURE_OFF', `This document is not available for ${manifest.name} right now: ${off?.reason ?? 'its profile is switched off'}.`, {
          addOn: off?.addOn ?? profile?.addOnKey ?? null,
          feature: off?.feature ?? null,
        });
      }

      return { pipeline, profile, manifest, connectionId, table: view.table(tableId) };
    }

    /** The same of one stored row: its key as its column holds it, and there. */
    async function appDocumentOf(request: FastifyRequest, key: string, body: { ref: string; kind: string; pk: Record<string, string | number> }) {
      const { table, ...of } = await appProfileOf(request, key, body);
      const single = table.primaryKey.length === 1 ? body.pk[table.primaryKey[0]!] : JSON.stringify(body.pk);
      const pk = recordKeyOf(table, single);
      if (pk === null) notFound();
      return { ...of, pk };
    }

    /**
     * What would hold back the original of a row nobody has saved: the save
     * tried with the caller's own rights, the add-on asked inside it, and all
     * of it rolled back. The number is not taken: another stands in for it.
     */
    async function unsavedCheck(request: FastifyRequest, key: string, body: { ref: string; kind: string; values: Row; children?: UnsavedRow['children'] }): Promise<Awaited<ReturnType<typeof checkUnsaved>>> {
      const { pipeline, profile, connectionId, table } = await appProfileOf(request, key, body);
      const tryRow = deps.unsaved?.tryRow ?? null;
      if (tryRow === null) throw new AppError(503, 'DOCUMENTS_UNAVAILABLE', 'Documents cannot be drawn on this server.');
      const found = await issuingTable(deps.meta, connectionId, table, key);
      const number = found === null ? undefined : found.part === 'credits' ? found.words.credits!.number : found.words.document.number;
      const ownLanguage = (await recipientLocale(deps.meta, null)).replaceAll('_', '-');
      let says: Awaited<ReturnType<typeof checkUnsaved>> = { status: 'checked', reasons: [], hints: [] };
      await tryRow(request, {
        connectionId,
        table: table.id,
        values: body.values,
        children: body.children,
        look: {
          standIn: number === undefined ? {} : { [number]: randomBytes(6).toString('hex').slice(0, table.table?.columns.find((column) => column.name === number)?.maxLength ?? 12) },
          at: async (db, root) => {
            if (found === null) return;
            const forRows = (profile.options as { where?: { column: string; in: unknown[] } }).where;
            if (forRows !== undefined && !forRows.in.some((value) => sameValue(value, root[forRows.column]))) return;
            // A draft is asked about as it would be once it is issued.
            const as = issuedStateOf(found, root).state ?? (found.part === 'credits' ? 'credited' : 'issued');
            says = await checkUnsaved(pipeline, { profile, pk: Object.fromEntries(table.primaryKey.map((column) => [column, root[column]])), as, db, ownLanguage });
          },
        },
      });
      return says;
    }

    /*
     * AN APP'S OWN SCREEN ASKS FOR A DOCUMENT.
     *
     * The staff side of an installed app — a till printing a receipt, a desk
     * sending an invoice — names what it knows: its own table name, the row,
     * the kind, and values for slots nothing maps (how many labels to print).
     * The document is the app's own profile for that kind on that
     * table, drawn now (or the one already drawn, while the row is unchanged)
     * and handed back with where its bytes are.
     *
     * The record page's rule, exactly: signed in, and able to read every
     * table the document reads. Anything that is not there or not theirs — no
     * such app on its connection, a kind the app does not declare for that
     * table, a row that does not exist, a table they may not read — is the one
     * 404, so the route answers no question a record read would not. The add-on
     * being detached (or the app's feature for it switched off) is said as
     * such: 409 FEATURE_OFF, since the page should say "not available" rather
     * than "not found".
     */
    app.post(
      '/apps/:key/documents/render',
      {
        preHandler: app.requireAuth,
        // The pipeline writes `document.rendered` itself, with the number.
        config: { audit: audited('rbac') },
        schema: {
          params: appDocumentParams,
          body: appDocumentRenderBody,
          response: { 200: appDocumentRenderReply, 201: appDocumentRenderReply },
        },
      },
      async (request, reply) => {
        const { key } = request.params;
        const body = request.body;
        const { pipeline, profile, pk, manifest } = await appDocumentOf(request, key, body);

        const outcome = await renderDocument(pipeline, {
          profileId: profile.id,
          pk,
          requestedBy: request.user?.id ?? null,
          actorKind: 'user',
          reuse: true,
          ...(body.period === undefined ? {} : { period: body.period }),
          ...(body.locale === undefined ? {} : { locale: body.locale }),
          ...(body.values === undefined ? {} : { values: body.values }),
          ...(body.copy === undefined ? {} : { copy: body.copy }),
        });
        if (outcome.status === 'skipped') {
          if (outcome.reason === 'row-gone') notFound();
          if (outcome.reason === 'not-for-row') {
            throw new AppError(409, 'DOCUMENT_NOT_FOR_ROW', `This row has no ${profile.kind} document.`, { kind: profile.kind });
          }
          throw new AppError(409, 'FEATURE_OFF', `This document is not available for ${manifest.name} right now: its add-on draws nothing.`, { addOn: profile.addOnKey, feature: null });
        }
        if (outcome.status === 'failed') {
          if (outcome.waiting === true) throw new AppError(409, 'DOCUMENT_BEING_MADE', await whyNot(deps.meta, outcome, request.user?.id ?? null), { retry: true });
          throw new AppError(422, 'DOCUMENT_NOT_DRAWN', await whyNot(deps.meta, outcome, request.user?.id ?? null), {
            documentId: outcome.document?.id ?? null,
            ...(outcome.held === undefined ? {} : { reasons: outcome.held.reasons }),
          });
        }
        const id = outcome.document.id;
        return reply.code(outcome.reused === true ? 200 : 201).send({
          id,
          contentUrl: `${API_PREFIX}/documents/${encodeURIComponent(id)}/content`,
          printUrl: `${API_PREFIX}/documents/${encodeURIComponent(id)}/print`,
          reused: outcome.reused === true,
          document: await toReply(outcome.document),
        });
      },
    );

    /*
     * What would hold this row's original back, before it is issued: read with
     * the caller's own grants, asked of the add-on, and nothing is drawn or
     * kept. An empty list where nothing does, or where the add-on makes no
     * originals: a page may always ask. A row that is not saved is asked about
     * by its values, as a create would be sent them.
     */
    app.post(
      '/apps/:key/documents/check',
      {
        preHandler: app.requireAuth,
        config: { audit: audited('rbac') },
        schema: { params: appDocumentParams, body: appDocumentCheckBody, response: { 200: appDocumentCheckReply } },
      },
      async (request) => {
        const { kind, ref, pk: named, values, children } = request.body;
        const stored = async () => {
          const { pipeline, profile, pk } = await appDocumentOf(request, request.params.key, { kind, ref, pk: named! });
          return await checkOriginal(pipeline, { profileId: profile.id, pk, requestedBy: request.user?.id ?? null, actorKind: 'user' });
        };
        const outcome = values === undefined ? await stored() : await unsavedCheck(request, request.params.key, { kind, ref, values, children });
        if (outcome.status === 'checked') return { reasons: outcome.reasons, hints: outcome.hints };
        if (outcome.status === 'skipped') {
          if (outcome.reason === 'row-gone') notFound();
          return { reasons: [], hints: [] };
        }
        throw new AppError(422, 'DOCUMENT_NOT_DRAWN', await whyNot(deps.meta, outcome, request.user?.id ?? null), { documentId: null });
      },
    );

    // An add-on's own page asks for a document of one of its own tables: the same rule, by the add-on's names.
    registerAddOnRender(app, { meta: deps.meta, runtime: deps.runtime, pipeline: deps.pipeline, prints: deps.prints }, { apiPrefix: API_PREFIX, notFound, documentReads, documentColumnRefused, bodyInPart, toReply });

    app.post(
      '/documents/:id/void',
      {
        preHandler: app.requireAuth,
        config: { audit: audited('rbac') },
        schema: { params: documentIdParams, body: documentVoidBody, response: { 200: documentReplyOrRedacted } },
      },
      async (request) => {
        const row = await load(request.params.id);
        // Voiding it changes the record's own document: of a record the caller's update reaches.
        if (!(await reachesRows(request, row, row.profileId === null ? null : await profiles.findById(row.profileId), 'update'))) hiddenAs(row);
        if (!(await mayAdminister(request, row))) {
          throw new ForbiddenError('You may not void this document.');
        }
        // An issued original is what was sent: its row is cancelled in its app, and the original of that says so.
        if (row.original !== null) {
          throw new ConflictError('This is the original of an issued record, and stays what it is. Cancel the record itself instead.', 'DOCUMENT_IS_ORIGINAL', { documentId: row.id });
        }
        const voided = await documents.markVoided(row.id, request.body.reason);
        if (voided === null) return await toReply(row);
        await auditRepo(deps.meta).append({
          actorKind: 'user',
          actorId: request.user?.id ?? null,
          actorLabel: request.user?.id ?? 'user',
          category: 'data',
          action: 'document.voided',
          connectionId: row.connectionId,
          // The record's table, so the log leaves the entry out for a reader who reaches only some of its rows.
          changes: { after: { documentId: row.id, reason: request.body.reason, ...(row.entityTable === null ? {} : { table: row.entityTable }) } },
        });
        return await toReply(voided);
      },
    );

    app.post(
      '/documents/:id/send',
      {
        preHandler: app.requireAuth,
        config: { audit: audited('rbac') },
        schema: { params: documentIdParams, response: { 200: documentSendReply } },
      },
      async (request) => {
        /*
         * THE HUMAN SETTLEMENT OF A `pending-review` ROW.
         *
         * A public caller's document is never emailed unattended — that is the
         * whole reason `delivery` starts `pending-review` — so somebody with
         * authority over the record has to press this.
         *
         * Until 34d this route MARKED the row sent and sent nothing, which is
         * the worst of both: the operator has made their decision, the register
         * says it was delivered, and no message exists. It now queues the
         * message and records what actually happened — including the refusals,
         * which are outcomes an operator can act on rather than errors.
         */
        const row = await load(request.params.id);
        if (!(await reachesRows(request, row, row.profileId === null ? null : await profiles.findById(row.profileId), 'update'))) hiddenAs(row);
        if (!(await mayAdminister(request, row))) {
          throw new ForbiddenError('You may not send this document.');
        }
        if (row.status !== 'rendered') {
          throw new ForbiddenError('Only a document that was drawn can be sent.');
        }
        const profile =
          row.profileId === null ? null : await profiles.findById(row.profileId);
        const delivery = await emailDocument(
          { meta: deps.meta, runtime: deps.runtime, logger: request.log, untold: deps.pipeline?.untold },
          /*
           * No `to`. A mapped document goes to its mapping's address slot and
           * an intent goes to the claim that made it — both read from the row
           * by `emailDocument`. The person pressing send decides WHETHER, never
           * WHERE: an address taken from this request would make the route a
           * way to send somebody else's document anywhere.
           */
          { document: row, profile },
        );
        await auditRepo(deps.meta).append({
          actorKind: 'user',
          actorId: request.user?.id ?? null,
          actorLabel: request.user?.id ?? 'user',
          category: 'data',
          action: 'document.sent',
          connectionId: row.connectionId,
          changes: { after: { documentId: row.id, delivery, ...(row.entityTable === null ? {} : { table: row.entityTable }) } },
        });
        return { delivery };
      },
    );
  };

  /** Whether what this mapping draws has amounts nobody named a currency for: a manager is told on the Documents page. */
  async function lacksCurrency(profile: DocumentProfile): Promise<boolean> {
    if ((await currencyOf(profile.connectionId)) !== null) return false;
    const state = deps.runtime();
    const provider = state === null ? null : providerOf(providersFor(state, DOCUMENT_RENDER_CONTRACT, DOCUMENT_RENDER_VERSION).find((entry) => entry.addOnKey === profile.addOnKey)?.module);
    if (provider == null || !provider.kinds().some((kind) => kind.id === profile.kind)) return false;
    const slots = provider.describe(profile.kind).slots as readonly SubjectSlot[];
    if (!printsAmounts(slots)) return false;
    const view = await viewOf(profile.connectionId)();
    if (view === null) return false;
    const payables = await payablesOf(deps.meta, profile.connectionId);
    const options = profile.options as { statement?: StatementSources; balanceAfter?: { via?: string }; literals?: Record<string, unknown> };
    const table = view.linkTable(profile.table);
    const via = table === null ? undefined : (paymentsInto(payables, table)?.link ?? options.balanceAfter?.via);
    const paid = table === null || via === undefined ? null : outboundKey(view, table, via);
    return mayLackCurrency({
      payables,
      tables: [table, paid === null ? null : view.linkTable(paid.tableId), options.statement === undefined ? null : view.linkTable(options.statement.documents.table)],
      connection: null,
      named: slots.some((slot) => slot.type === 'currency' && (slot.id in profile.mapping || options.literals?.[slot.id] !== undefined)),
    });
  }

  async function toProfileReply(profile: DocumentProfile) {
    return {
      id: profile.id,
      addOnKey: profile.addOnKey,
      kind: profile.kind,
      name: profile.name,
      connectionId: profile.connectionId,
      table: profile.table,
      mapping: profile.mapping,
      options: profile.options,
      trigger: profile.trigger,
      deliver: profile.deliver,
      enabled: profile.enabled,
      noCurrency: await lacksCurrency(profile),
      createdAt: profile.createdAt,
      updatedAt: profile.updatedAt,
    };
  }

  /**
   * Serve a document's bytes with the headers a document needs.
   *
   * `print` is the print route: the HTML copy first, and that copy RENDERED —
   * in the tab it was opened in, where the browser's print dialog can reach
   * it. A document that is HTML only (one in a script the PDF writer cannot
   * draw) has no other way to be printed.
   */
  async function serveBytes(
    reply: FastifyReply,
    row: DocumentRow,
    opts: { inline: boolean; print?: boolean; xml?: boolean },
  ) {
    const fileId = opts.xml === true ? row.xmlFileId : opts.print === true ? (row.htmlFileId ?? row.fileId) : (row.fileId ?? row.htmlFileId);
    if (fileId === null) throw new NotFoundError('This document has no bytes.');
    const file = await filesRepo(deps.meta).findById(fileId);
    if (file === null) throw new NotFoundError('This document has no bytes.');

    const rendered = opts.print === true && /^text\/html\b/i.test(file.mime);
    const pdf = file.mime === 'application/pdf';
    // A PDF is served as the content route serves it: a PDF viewer is no
    // page, and one may not open at all under a sandbox. Anything else the
    // print route hands out is sandboxed, whatever type it claims.
    if (opts.print === true && !pdf) {
      /*
       * The print copy, sandboxed. These bytes came out of an add-on and are
       * full of customer-supplied text; served same-origin they would be a
       * stored-XSS primitive. `sandbox` with no allow-list means no script, no
       * forms, no navigation, and an opaque origin that holds none of this
       * server's cookies; `default-src 'none'` means nothing is fetched. What
       * is left is what a document draws with: its own `<style>`, and images
       * and fonts carried inline as `data:`. A page that draws and prints and
       * does nothing else.
       */
      reply.header(
        'content-security-policy',
        "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; " +
          "base-uri 'none'; form-action 'none'; frame-ancestors 'self'",
      );
    }

    const opened = await deps.storage.open(file);
    return reply
      // Said, never sniffed, and UTF-8 whatever the stored type left out: a
      // receipt in Arabic or Japanese is why the HTML copy exists at all.
      .header('content-type', rendered ? 'text/html; charset=utf-8' : file.mime)
      .header('content-length', String(opened.sizeBytes))
      // A PDF renders inline; HTML is ALWAYS an attachment on the content
      // route, because HTML served same-origin from a document an add-on drew
      // is a stored-XSS primitive. `/print` is the one place it renders, and
      // only under the sandbox above.
      .header('content-disposition', documentDisposition(opts.xml !== true && ((opts.inline && pdf) || rendered) ? 'inline' : 'attachment', file.filename, opts.xml === true ? 'xml' : pdf ? 'pdf' : 'html'))
      .header('x-content-type-options', 'nosniff')
      // sha256 is the content's identity — a free, exact ETag.
      .header('etag', `"${file.sha256}"`)
      // Private and revalidated: a grant can be revoked, and a shared cache
      // must not hold somebody else's invoice.
      .header('cache-control', 'private, max-age=0, must-revalidate')
      .send(opened.stream);
  }
}

/**
 * A `Content-Disposition` for a name an add-on chose. The name is the
 * add-on's, so nothing in it may reach the header as it is: line breaks and
 * every other control character are dropped, quotes and backslashes become
 * `_`, and a name left empty is `document`. The plain `filename` is that name
 * in ASCII (`_` for the rest) for old clients; `filename*` carries it whole,
 * percent-encoded (RFC 5987), for every browser that reads it.
 */
function documentDisposition(disposition: 'inline' | 'attachment', filename: string, extension: 'pdf' | 'html' | 'xml'): string {
  // eslint-disable-next-line no-control-regex -- the control characters are what this removes
  const cleaned = filename.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, '').replace(/["\\]/g, '_').trim();
  const name = cleaned.replace(/^[.\s]+$/, '') === '' ? `document.${extension}` : cleaned;
  const ascii = name.replace(/[^\x20-\x7e]/g, '_');
  return `${disposition}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`;
}

/** The get/void reply — the same shape as a list row. */
const documentReplyOrRedacted = documentsListReply.shape.documents.element;
