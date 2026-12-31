// SPDX-License-Identifier: MIT
/**
 * `page-record` binding (WS-C): mounts the record detail page for
 * `/p/$slug/r/$recordId` — the envelope's `config.detail.template` resolved
 * by TemplateMount.
 *
 * What the binding wires that the widget cannot know:
 *
 * - the typed body (`columns`, `keyField`, `readOnly`, `detail`);
 * - the related-tab adapter: per-tab lists through a CrudApi bound to the
 * REFERENCING table, column specs + default sort from that table's own page
 * envelope when one exists (the runtime table→slug map from bootstrap),
 * honest linklessness otherwise;
 * - the per-record activity feed over the audit entity filter (WS-A),
 * gated by the same role check the audit page uses — absent, not disabled,
 * for a viewer (the server enforces regardless);
 * - the sidecar attachments adapter and its realtime refresh: the
 * table's widget-data channel re-creates the adapter, so a file attached in
 * another tab appears in an open panel without a remount;
 * - the per-caller `canUpdate`/`canDelete` capabilities the page reply
 * resolved from the caller's table grants — a read-only grantee's record
 *   page has no Edit/Delete to 403 on;
 * - breadcrumb/back + document title, delete → back to the list with the
 *   undo toast at app level, and the deleted-record 404 state in-outlet.
 */
import { useQueries, useQuery, useSuspenseQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { parseCrudAttachmentsConfig, parseCrudDetailConfig, parseCrudForm } from '@adminium/engine/config';
// The DEEP path, not `@adminium/engine/config`: that barrel is entry-resident
// (its blocks are read on first paint) and a re-export through it would pull
// this module into every cold boot for one lazy binding's sake.
import { formatRefList, parseRefList } from '@adminium/widgets/page-config';
import {
  PageRecord,
  withFactChoices,
  type CrudApi,
  type CrudListParams,
  type PageRecordAttachments,
  type PageRecordRelated,
  type RecordAttachment,
  type PageRecordRelatedResolution,
  type RecordActivityFeed,
  type PageCrudFiles,
} from '@adminium/widgets';
import { streamChannel } from '@adminium/widgets/binding';

import { api, ApiError } from '../app/api.js';
import { bootstrapQuery, findPageBySlug, flattenNav, holdsSystemAction, slugForTable } from '../app/bootstrap.js';
import { hrefForPage } from '../app/links.js';
import { createCrudApi } from '../api/crud.js';
import { withPlaces } from '../api/places.js';
import { listKeysOf, useListOptions } from '../api/optionLists.js';
import { pageQuery } from '../api/pages.js';
import { diffRows, type AuditListReply } from '../audit/auditApi.js';
import {
  deleteFile,
  listRecordFiles,
  resolveFiles,
  restoreFile,
  uploadFile,
  type FileDto,
} from '../files/api.js';
import { pictureChooser } from '../files/pictureChooser.js';
import { useCommonWords } from '../i18n/commonWords.js';
import { getI18nInstance, t, useWordsRevision } from '../i18n/t.js';
import { formatStamp } from '../team/teamApi.js';
import { PageActions } from '../shell/PageActionsProvider.js';
import { hasStudioAccess } from '../studio/StudioGuard.js';
import {
  DocumentsPanel,
  MakeDocumentButton,
  useDocumentProviders,
  useProfilesForTable,
  documentsQueryKey,
} from '../documents/DocumentsPanel.js';
import { entityKey, fetchDocumentsForEntity } from '../documents/documentsApi.js';
import { fetchPaymentPanel, panelQueryKey, type PanelRecord } from '../payments-panel/paymentPanelApi.js';
import { fetchMemberPanel, memberQueryKey, type MemberRecord } from '../payments-panel/memberPanelApi.js';
import { consentQueryKey, dashboardConsentClient } from '../consent/consentApi.js';
import { StatePage } from '../states/StatePage.js';
import { statusPagesQuery } from '../status-links/statusLinksApi.js';
import { appStreamTransport } from './lmc/stream.js';
import { ProjectActionButtons, useProjectActions } from './projectActions.js';
import {
  parseColumns,
  parseDefaultSort,
  projectionParamsOf,
  withFactSpecs,
  withFkDisplay,
  withLookups,
  withRestOfTable,
} from './columnSpecs.js';
import { Alert } from '@adminium/ui';
import { addOnWords } from '../add-ons/messages.js';
import { leftToOthers, RecordStateActions } from './RecordStateActions.js';
import { childWritable, deleteRefused, linkKeptColumns, lockedFields, lockedIn, releasedColumns, stateFactsQuery, stateOf, timedMove, type TableStateFacts } from './recordLocks.js';
import { childFactsOf } from './formChildren.js';
import { useFieldNotes } from './record/AddOnFieldNotes.js';
import type { PageTemplateProps } from './template-types.js';

// The tab of an add-on's rows is loaded when a record has one, never with the page.
const LinkedRowsTab = lazy(() => import('../add-ons/LinkedRowsTab.js'));
// An add-on's own screen on a record is loaded when the record has one, never with the page.
const RecordPanelHost = lazy(() => import('../add-ons/RecordPanelHost.js'));
// An add-on's action beside Edit (a companies table's "Fill in details") is loaded when the record has one.
const AddOnRecordAction = lazy(() => import('./record/AddOnRecordAction.js'));
// The Payment panel and its words load only on a record that takes payments.
const PaymentPanel = lazy(() => import('../payments-panel/PaymentPanel.js'));
// The member panel (memberships) and its words load only on a member's record.
const MemberPanel = lazy(() => import('../payments-panel/MemberPanel.js'));
// The e-mail consent panel and its words load only on a record of a table an app declares as people.
const RecordConsentPanel = lazy(() => import('../consent/RecordConsentPanel.js'));
// The status page's link and its words load only on a record of a table a status page opens.
const StatusLinkPanel = lazy(() => import('../status-links/StatusLinkPanel.js'));

export function PageRecordBinding({
  page,
  adapters,
  recordId,
  canUpdate,
  canAttach,
  canDelete,
  canUnmask,
  stateActions,
  recordTabs,
  recordPanels,
  recordActions: addOnActions,
  fieldNotes,
  columnFacts,
  formColumns,
  formRelations,
  formChildren,
  currency,
  tableLabelPlural,
  removalReason,
}: PageTemplateProps) {
  // Its words are a group of `common` that comes after the first paint.
  useCommonWords();
  const crud = adapters.crud;
  const { data: bootstrap } = useSuspenseQuery(bootstrapQuery());
  const queryClient = useQueryClient();
  const router = useRouter();

  // The stored columns, told what the server knows of them now, then the rest of the table's: the record shows and
  // edits every column, not only the handful its list keeps (a proof's picture, its note).
  const { columns, lookups } = useMemo(
    () => withFkDisplay(withRestOfTable(withFactSpecs(parseColumns(page.config, page.id), formColumns), formColumns)),
    [page.config, page.id, formColumns],
  );
  // A choice column reads as the list beside it does: the server's words for
  // its values, in this person's language, where the page sets none.
  const shownColumns = useMemo(() => withFactChoices(columns, columnFacts), [columns, columnFacts]);
  /*
   * The edit dialog draws the form the list's edit draws for the same row: the
   * page's designed form (or the one derived from the table), the answers of a
   * column whose options name a list, and the tables a line-items field holds.
   */
  const form = useMemo(() => parseCrudForm(page.config), [page.config]);
  const listOptions = useListOptions(useMemo(() => listKeysOf(columnFacts), [columnFacts]));
  const childFacts = useMemo(() => childFactsOf(formChildren, columns, page.id), [formChildren, columns, page.id]);
  // The record fetch carries the page's lookup + aggregate params — explicit
  // AND the derived FK-display ones — so lookup, reverse-link and FK-chip
  // columns render on the record page exactly as in the list.
  const boundCrud = useMemo(
    () => {
      if (crud === null) return null;
      const { agg, compute } = projectionParamsOf(columns, page.config);
      return withLookups(crud, lookups, agg, compute);
    },
    [crud, columns, lookups, page.config],
  );
  const detail = useMemo(() => parseCrudDetailConfig(page.config), [page.config]);
  const attachmentsConfig = useMemo(() => parseCrudAttachmentsConfig(page.config), [page.config]);
  const keyField = typeof page.config['keyField'] === 'string' ? page.config['keyField'] : null;
  const readOnly = page.config['readOnly'] === true;
  const connectionId = page.source.connectionId;
  const sourceTable = page.source.table;

  /*
   * The edit dialog's file columns: uploaded for their column, resolved when
   * it opens, and, on a picture column, chosen from this table's pictures or
   * (for someone who can open the Files page) that page's own uploads, each
   * choice copied for the record by the server. The same transport the list's
   * form has; absent ⇒ the dialog edits a file column as its text.
   */
  const pictureTitle = t(page.title.key, page.title.fallback);
  const pictureTable = tableLabelPlural ?? pictureTitle;
  const filesPage = holdsSystemAction(bootstrap, 'files.manage');
  const editFiles = useMemo<PageCrudFiles | undefined>(() => {
    if (connectionId === null || !columns.some((column) => column.file !== undefined)) return undefined;
    const table = sourceTable ?? crud?.table ?? '';
    return {
      resolve: (refs) => resolveFiles([...refs]),
      choose: pictureChooser({ connectionId, table, pageTitle: pictureTitle, tableLabel: pictureTable, filesPage, labelColumn: columns.find((column) => column.isDisplay === true)?.name ?? keyField ?? undefined }),
      upload: async ({ file, column, signal, onProgress }) => {
        const result = await uploadFile({ file, connectionId, table, column, signal, onProgress });
        // The reference the SERVER minted, in the shape this column is configured for.
        return { ref: result.ref ?? result.data.id, file: result.data };
      },
    };
  }, [connectionId, columns, sourceTable, crud, pictureTitle, pictureTable, filesPage, keyField]);

  // The list URL this record page is a child of — derived from bootstrap by
  // pageId (PageTemplateProps carries no slug). Hidden pages included: a
  // cascade-owned child's record page still breadcrumbs back to its (hidden,
  // but routable) list.
  const navItem = useMemo(
    () =>
      [...flattenNav(bootstrap.nav), ...(bootstrap.hiddenPages ?? [])].find(
        (item) => item.pageId === page.id,
      ) ?? null,
    [bootstrap, page.id],
  );
  const listSlug = navItem?.slug ?? null;
  const listHref = listSlug === null ? '/' : hrefForPage(listSlug);
  const pageTitle = navItem?.fallback ?? page.title.fallback;

  // A deleted/unknown record renders the in-outlet 404 (criterion 7); reset
  // when the route moves to another record of the same page.
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    setMissing(false);
  }, [recordId]);

  // Key-field value, reported by the widget once the record loads — feeds the
  // breadcrumb title and the document title.
  const [hero, setHero] = useState<string | null>(null);
  useEffect(() => {
    setHero(null);
  }, [recordId]);

  /** The related-tab host adapter — resolution is per activation. */
  /*
   * Bumped after an action (a project action, a state button, a member-panel
   * action): the record and its related tabs are read again.
   */
  const [actionRuns, setActionRuns] = useState(0);
  const related = useMemo<PageRecordRelated>(() => {
    const listApiFor = (table: string) =>
      connectionId === null ? null : createCrudApi(connectionId, table);
    // Projection params per resolved table, captured by resolve() below: a tab
    // whose lending page carries lookup, reverse-link or DERIVED columns lists
    // with them, so those cells render values instead of dashes. Unresolved
    // tables list bare.
    //
    // `agg` and `compute` were the defect this closes: the tab forwarded
    // `lookup` and nothing else, so a related tab showed an em-dash where the
    // lending page showed a count — and would have shown one where it shows a
    // total.
    const tabLookups = new Map<string, string[]>();
    const tabProjections = new Map<string, { agg: string[]; compute: string | undefined }>();
    return {
      list: (table: string, params: CrudListParams) => {
        const bound = listApiFor(table);
        if (bound === null) return Promise.resolve({ data: [] });
        const lookups = tabLookups.get(table) ?? [];
        const projections = tabProjections.get(table);
        return bound.list({
          ...params,
          ...(lookups.length === 0 ? {} : { lookup: lookups }),
          ...(projections === undefined || projections.agg.length === 0
            ? {}
            : { agg: projections.agg }),
          ...(projections?.compute === undefined ? {} : { compute: projections.compute }),
        });
      },
      resolve: async (table: string): Promise<PageRecordRelatedResolution | null> => {
        // Hidden pages resolve too (30 follow-up): a cascade-owned child's
        // page keeps lending its column specs to this tab even though the
        // sidebar no longer lists it.
        const slug = slugForTable(bootstrap, connectionId, table);
        if (slug === null) return null;
        const item = findPageBySlug(bootstrap, slug);
        if (item === null) return null;
        try {
          const result = await queryClient.ensureQueryData(pageQuery(item.pageId));
          if (result.status !== 'ok') return null;
          // The lending page's plan, FK-display lookups included — tab rows
          // show FK chips too, and they deserve names the same way — each column
          // told what the server knows of it now, as the page's own list is.
          const plan = withFkDisplay(withFactSpecs(parseColumns(result.page.config, item.pageId), result.formColumns));
          tabLookups.set(table, plan.lookups);
          tabProjections.set(table, projectionParamsOf(plan.columns, result.page.config));
          return {
            // Its choice columns in the words its own list uses.
            columns: withFactChoices(plan.columns, result.columnFacts),
            defaultSort: parseDefaultSort(result.page.config),
            // Its "New row" is the page's own create form: designed sections, every column, the
            // words of a choice, and a file column's upload (a proof's picture), not the list's columns.
            form: parseCrudForm(result.page.config),
            formColumns: result.formColumns as never,
            facts: result.columnFacts,
            ...(connectionId === null
              ? {}
              : {
                  files: {
                    resolve: (refs: readonly string[]) => resolveFiles([...refs]),
                    upload: async ({ file, column, signal, onProgress }: Parameters<PageCrudFiles['upload']>[0]) => {
                      const uploaded = await uploadFile({ file, connectionId, table, column, signal, onProgress });
                      return { ref: uploaded.ref ?? uploaded.data.id, file: uploaded.data };
                    },
                  } satisfies PageCrudFiles,
                }),
            // The in-tab "New row" gate: the TARGET page's per-caller create
            // capability AND its own readOnly — the same pair that governs the
            // button on that page itself, so the tab can never offer a write
            // the child page would refuse.
            canCreate:
              result.canCreate !== false &&
              (result.page.config as { readOnly?: unknown }).readOnly !== true &&
              childOpen(table),
          };
        } catch {
          // A page we cannot read degrades the tab to derived columns — the
          // rows still render (never-crash).
          return null;
        }
      },
      linkable: (table: string) => slugForTable(bootstrap, connectionId, table) !== null,
      // The write half of the same seam `list` reads through — the in-tab
      // create posts to the child table with the caller's session.
      api: (table: string) => listApiFor(table),
    };
    // Read through a ref: the tab resolves once, the record's state can move.
    function childOpen(table: string): boolean {
      const { facts, row } = lockRef.current;
      const self = facts?.get(sourceTable ?? '') ?? null;
      const child = facts?.get(table);
      if (self === null || child === undefined || row === null) return true;
      const tie = child.stateParents.find((parent) => parent.table === self.id);
      return tie === undefined || childWritable(tie, stateOf(self, row), 'create');
    }
    // `actionRuns` makes a new adapter after an action, so the related tabs read again.
  }, [bootstrap, connectionId, queryClient, sourceTable, actionRuns]);

  /**
   * Per-record activity over the WS-A entity filter. Same UX gate as the
   * audit page (role ≥ Admin — StudioGuard's rule); the server independently
   * enforces `system:audit:read`. A viewer's record page simply has fields
   * and related records (absent, not disabled).
   */
  /**
   * The entity's table, as both the attachments adapter and the subscription
   * below name it: the envelope's own source first, because that is the value
   * the server denormalizes onto `adminium_files` and publishes the channel
   * for.
   */
  const entityTable = sourceTable ?? crud?.table ?? '';

  /**
   * A file attached or replaced in another tab — or by another user — has to
   * reach an open panel. Without this the list changes only for the session
   * that did the upload, and everyone else sees yesterday's files until they
   * remount the page.
   *
   * A NONCE, not a query invalidation, because the panel is not a react-query
   * consumer: `AttachmentsPanel` owns its list state and reloads when the
   * `attachments` adapter's identity changes (`useEffect(reload, [reload])`
   * over a `reload` keyed on the adapter — packages/widgets page-record). So
   * re-creating the adapter is, for this widget, the same act
   * `invalidateQueries(['data', …])` performs for a query: the server said
   * this changed, go read it again.
   *
   * The channel is the table's widget-data channel — the one the server
   * publishes the event on, and the only channel over this table a client may
   * subscribe to (`table:*` is publish-only, see routes/data/index.ts). The
   * shared transport reference-counts it, so a record page adds a channel and
   * never a second socket.
   *
   * It reloads on ANY attachments event for the table rather than matching the
   * record: the publisher masks the pk it carries, so a PII natural key would
   * never compare equal to the id in this URL. The cost of being imprecise is
   * one small GET, and only when somebody actually attaches a file.
   */
  const [attachmentsVersion, setAttachmentsVersion] = useState(0);
  useEffect(() => {
    if (attachmentsConfig?.enabled !== true) return;
    if (connectionId === null || entityTable === '') return;
    return appStreamTransport().subscribe(streamChannel(connectionId, entityTable), (event) => {
      if (event.type === 'record.attachments') setAttachmentsVersion((current) => current + 1);
    });
  }, [attachmentsConfig, connectionId, entityTable]);

  /**
   * The record's attachments — in whichever of the two modes this page
   * uses.
   *
   * `config.attachments.column` names a column on the customer's own table
   * (38's default) and the list lives in that column's value; without it the
   * files are linked on Adminium's side (37's sidecar, now the fallback for a
   * source whose schema Adminium cannot author). Built only when the block
   * says so — a page without one gets `null` and the panel does not render.
   */
  const attachments = useMemo<PageRecordAttachments | null>(() => {
    // A dependency, not a value: a bump re-creates this adapter, which is what
    // makes the panel reload (see the subscription above).
    void attachmentsVersion;
    if (attachmentsConfig?.enabled !== true) return null;
    if (attachmentsConfig.column !== undefined) {
      const inColumn = columnAttachments({
        column: attachmentsConfig.column,
        crud: boundCrud,
        connectionId,
        table: entityTable,
        recordId: recordId ?? '',
        ...(attachmentsConfig.destinationId === undefined
          ? {}
          : { destinationId: attachmentsConfig.destinationId }),
      });
      // The panel edits this column itself: its files are the panel's, not another field's.
      return inColumn === null ? null : { ...inColumn, column: attachmentsConfig.column, ...(filesPage ? { allFilesHref: '/files' } : {}) };
    }
    if (connectionId === null || recordId === undefined) return null;
    const table = entityTable;
    const toAttachment = (file: FileDto): RecordAttachment => ({
      id: file.id,
      filename: file.filename,
      mime: file.mime,
      sizeBytes: file.sizeBytes,
      createdAt: file.createdAt,
      contentPath: file.contentPath,
      made: file.made,
    });
    return {
      // The Files page, for someone who can open it: the tab is that page, filtered to this record.
      ...(filesPage ? { allFilesHref: '/files' } : {}),
      list: async () => (await listRecordFiles({ connectionId, table, recordId })).map(toAttachment),
      upload: async ({ file, signal, onProgress }) =>
        toAttachment(
          (
            await uploadFile({
              file,
              connectionId,
              table,
              // Attached on upload: the record already exists on this page, so
              // there is no unattached window to sweep up.
              recordId,
              ...(attachmentsConfig.destinationId === undefined
                ? {}
                : { destinationId: attachmentsConfig.destinationId }),
              signal,
              onProgress,
            })
          ).data,
        ),
      remove: async (fileId) => {
        await deleteFile(fileId);
      },
      restore: async (fileId) => {
        await restoreFile(fileId);
      },
    };
  }, [attachmentsConfig, connectionId, recordId, entityTable, attachmentsVersion, filesPage]);

  const activity = useMemo<RecordActivityFeed | null>(() => {
    if (!hasStudioAccess(bootstrap.roles)) return null;
    if (connectionId === null || recordId === undefined) return null;
    return {
      list: async ({ cursor }) => {
        const params = new URLSearchParams({
          connectionId,
          entityTable: sourceTable ?? '',
          entityId: recordId,
        });
        if (cursor !== undefined && cursor !== '') params.set('cursor', cursor);
        const reply = await api.get<AuditListReply>(`/api/v1/audit?${params.toString()}`);
        return {
          entries: reply.entries.map((entry) => ({
            id: entry.id,
            actorLabel: entry.actorLabel,
            action: entry.action,
            at: entry.createdAt,
            // Changed-column count from the before/after images — never the
            // images themselves in v1. `diffRows` returns the UNION of
            // both images' fields with a `changed` flag; only the flagged rows
            // are the count (the union is every column of the row).
            changedFields:
              entry.action === 'record.update'
                ? diffRows(entry.changes).filter((row) => row.changed).length
                : undefined,
          })),
          nextCursor: reply.nextCursor,
        };
      },
    };
  }, [bootstrap.roles, connectionId, sourceTable, recordId]);

  const invalidateList = useCallback(() => {
    if (crud !== null) {
      void queryClient.invalidateQueries({ queryKey: ['data', crud.connectionId, crud.table] });
    }
  }, [queryClient, crud]);

  /** Delete lands back on the list with the row gone + the undo toast. */
  const handleDeleted = useCallback(
    (undoToken: string | null) => {
      invalidateList();
      adapters.notifyUndoable({
        title: t('mutation.deleted', 'Record deleted'),
        undoToken,
        onUndone: invalidateList,
      });
      router.history.push(listHref);
    },
    [adapters, invalidateList, router, listHref],
  );

  /*
   * DOCUMENTS.
   *
   * Two questions, in this order, and both are queries rather than build
   * flags: is a `document-render` provider installed at all, and does any
   * MAPPING cover this table. The first says a document can be drawn
   * somewhere; only the second says it can be drawn from here.
   *
   * The hooks run unconditionally — a conditional hook is a different
   * component on the next render — and answer `enabled: false` until they have
   * something to ask about.
   */
  const providers = useDocumentProviders();
  const profiles = useProfilesForTable(connectionId, sourceTable ?? crud?.table ?? '');
  const hasProvider = providers.data?.installed === true;

  // Recomputed when the words change: what it bakes in is translated text.
  const words = useWordsRevision();
  const documentPanels = useMemo(() => {
    if (!hasProvider || recordId === undefined || crud === null) return [];
    return [
      {
        id: 'documents',
        title: t('ui:documents.panel.title', 'Documents'),
        content: (
          <DocumentsPanel
            entityTable={sourceTable ?? crud.table}
            /*
             * The REGISTER's key for this row, not the row's id. The register
             * stores `id=7`, built from the source table's whole primary key,
             * and a panel asking for `7` matched nothing — which looked
             * exactly like "this record has no documents". The panel's own
             * test had the encoded form hard-coded in its fixture, so it went
             * on passing.
             */
            entityId={entityKey({ id: recordId })}
          />
        ),
      },
    ];
  }, [hasProvider, recordId, crud, sourceTable, words]);

  /*
   * Payment. ABSENT on a table that takes no payments: the server answers
   * `null` for one nobody marked payable and that is not built on the
   * invoice shape, and the panel (with its words) is then never loaded.
   */
  const panelRecord: PanelRecord | null =
    connectionId === null || recordId === undefined || crud === null ? null : { connectionId, table: sourceTable ?? crud.table, recordId: String(recordId) };
  const paymentPanel = useQuery({
    queryKey: panelRecord === null ? ['payment-panel', 'none'] : panelQueryKey(panelRecord),
    queryFn: () => fetchPaymentPanel(panelRecord!),
    enabled: panelRecord !== null,
    staleTime: 30_000,
    // A refusal (no read on the table) means no panel, not a retried error.
    retry: false,
  });
  const paymentView = paymentPanel.data ?? null;
  const paymentPanels = useMemo(() => {
    if (panelRecord === null || paymentView === null) return [];
    return [
      {
        id: 'payment',
        title: t('ui:payments.panel.title', 'Payment'),
        content: (
          <Suspense fallback={null}>
            <PaymentPanel
              record={panelRecord}
              view={paymentView}
              onChanged={() => {
                if (crud !== null) void queryClient.invalidateQueries({ queryKey: ['data', crud.connectionId, crud.table] });
              }}
            />
          </Suspense>
        ),
      },
    ];
    // The record is named by its three parts; the object itself is new on every render.
  }, [paymentView, panelRecord?.connectionId, panelRecord?.table, panelRecord?.recordId, crud, queryClient, words]);

  /*
   * Membership. ABSENT unless the record is a member of an app's member
   * table with a membership this person may read: the server answers
   * `{ data: null }` for any other record, and the panel (with its words) is
   * then never loaded.
   */
  const memberRecord: MemberRecord | null =
    connectionId === null || recordId === undefined || crud === null ? null : { connectionId, table: sourceTable ?? crud.table, memberKey: String(recordId) };
  const memberPanel = useQuery({
    queryKey: memberRecord === null ? ['member-panel', 'none'] : memberQueryKey(memberRecord),
    queryFn: () => fetchMemberPanel(memberRecord!),
    enabled: memberRecord !== null,
    staleTime: 30_000,
    retry: false,
  });
  const memberView = memberPanel.data ?? null;
  const memberPanels = useMemo(() => {
    if (memberRecord === null || memberView === null) return [];
    return [
      {
        id: 'membership',
        title: t('ui:payments.panel.membership', 'Membership'),
        content: (
          <Suspense fallback={null}>
            <MemberPanel
              record={memberRecord}
              view={memberView}
              onChanged={() => {
                setActionRuns((n) => n + 1);
                if (crud !== null) void queryClient.invalidateQueries({ queryKey: ['data', crud.connectionId, crud.table] });
              }}
            />
          </Suspense>
        ),
      },
    ];
    // The record is named by its three parts; the object itself is new on every render.
  }, [memberView, memberRecord?.connectionId, memberRecord?.table, memberRecord?.memberKey, crud, queryClient, words]);

  const documentActions = useMemo(() => {
    const usable = profiles.data ?? [];
    if (!hasProvider || usable.length === 0 || recordId === undefined) return [];
    return [
      {
        id: 'make-document',
        label: t('ui:documents.make.label', 'Make a document'),
        content: (
          <MakeDocumentButton
            profiles={usable}
            // The record's own primary key, as the page addresses it. The
            // server re-reads the row from this, with the caller's grants.
            pk={{ id: recordId }}
          />
        ),
      },
    ];
  }, [hasProvider, profiles.data, recordId, words]);

  /*
   * PROJECT ACTIONS — buttons the project's own code defines for this table.
   * After one runs, the record is read again: a new `api` object is what
   * makes PageRecord fetch, and a derived object keeps every method the
   * bound adapter has.
   */
  const projectActions = useProjectActions(
    connectionId,
    sourceTable ?? crud?.table,
    useCallback(() => setActionRuns((n) => n + 1), []),
  );
  /*
   * A DOCUMENT'S STATES, drawn before the click: a locked row's fields
   * read-only, no Delete where the server would refuse one, a child row
   * read-only while its parent's state closes it. The server's 409 stays the
   * authority — a refused delete is said in words when it comes.
   */
  const [row, setRow] = useState<Readonly<Record<string, unknown>> | null>(null);
  useEffect(() => {
    setRow(null);
  }, [recordId]);
  const stateFacts = useQuery({ ...stateFactsQuery(connectionId ?? ''), enabled: connectionId !== null });
  const facts: TableStateFacts | null = stateFacts.data?.get(sourceTable ?? crud?.table ?? '') ?? null;
  const lockRef = useRef<{ facts: ReadonlyMap<string, TableStateFacts> | undefined; row: Readonly<Record<string, unknown>> | null }>({ facts: undefined, row: null });
  lockRef.current = { facts: stateFacts.data, row };
  // This row's parents, read for their state: a line of a sent invoice takes no change.
  const parentStates = useQueries({
    queries: (facts?.stateParents ?? []).map((parent) => {
      const key = row?.[parent.via];
      // By its snapshot id, which the data API always answers to.
      const table = parent.table;
      return {
        queryKey: ['record-locks', 'parent', connectionId, table, String(key)],
        enabled: connectionId !== null && key !== null && key !== undefined,
        queryFn: async () => {
          const found = await createCrudApi(connectionId ?? '', table).get(String(key));
          const value = found.data[parent.column];
          return value === null || value === undefined ? null : String(value);
        },
      };
    }),
  });
  // A parent that closes the row: whole, or but for the columns its state lets the row empty (a void invoice's line letting go of the time it billed).
  const closing = (facts?.stateParents ?? []).flatMap((parent, index) => {
    const state = parentStates[index]?.data;
    return state === undefined || childWritable(parent, state) ? [] : [releasedColumns(parent, state)];
  });
  const parentClosed = closing.some((columns) => columns === null);
  // The columns a released row may still empty, as one key (null: not released).
  const releasedKey = !parentClosed && closing.length > 0 ? closing.flatMap((columns) => columns ?? []).join('\u0000') : null;
  // What rows linking here keep (the hours of time on an invoice): read, as the server judges it.
  const linkKept = useQuery({
    queryKey: ['record-locks', 'linked', connectionId, facts?.id, row === null ? null : JSON.stringify((facts?.linkLocks ?? []).map((lock) => row[lock.key]))],
    enabled: connectionId !== null && facts !== null && row !== null && (facts.linkLocks ?? []).length > 0,
    queryFn: async () =>
      linkKeptColumns(facts!, row!, {
        parentKeys: async (lock, key) =>
          (await createCrudApi(connectionId ?? '', lock.table).list({ where: { column: lock.via, op: 'eq', value: key } as never, select: [lock.parent.via], limit: 50 })).data.map(
            (line) => line[lock.parent.via],
          ),
        parentState: async (lock, key) => {
          const value = (await createCrudApi(connectionId ?? '', lock.parent.table).get(String(key))).data[lock.parent.column];
          return value === null || value === undefined ? null : String(value);
        },
      }),
  });
  const kept = linkKept.data;
  // What an issued row's document waits for may still be filled in, as the documents panel says it.
  const isLocked = facts !== null && row !== null && lockedIn(facts, row) !== null;
  const documentsKey = recordId === undefined || crud === null ? null : { entityTable: sourceTable ?? crud.table, entityId: entityKey({ id: recordId }) };
  const ownDocuments = useQuery({
    queryKey: [...documentsQueryKey, 'entity', documentsKey?.entityTable, documentsKey?.entityId],
    enabled: isLocked && hasProvider && documentsKey !== null,
    queryFn: () => fetchDocumentsForEntity(documentsKey!),
  });
  const waited = (ownDocuments.data ?? []).flatMap((document) => document.held?.open ?? []);
  const locked = facts === null || row === null ? null : lockedFields(facts, row, waited);
  const lockedState = facts === null || row === null ? null : lockedIn(facts, row);
  const selfMove = facts === null || row === null ? null : timedMove(facts, row);
  const selfMoveAt = selfMove === null || selfMove.at === null ? null : formatStamp(Date.parse(selfMove.at), getI18nInstance()?.language ?? 'en-US');
  const selfMovePanels =
    selfMove === null
      ? []
      : [
          {
            id: 'record-timed',
            title:
              selfMoveAt === null
                ? t('ui:record.timedMoveSoon', 'Moves to {to} on its own.', { to: selfMove.to })
                : t('ui:record.timedMoveAt', 'Moves to {to} on its own at {time}.', { to: selfMove.to, time: selfMoveAt }),
            content: null,
          },
        ];
  /*
   * The columns this record holds still: locked by its state, not released by
   * the move under way, or kept by a link. Judged over every column the edit
   * form can draw, not only those the page shows: the form draws the table's
   * own columns too, one this dashboard has no spec for among them.
   */
  const heldColumns = useMemo(() => {
    const released = releasedKey === null ? null : new Set(releasedKey.split('\u0000'));
    if (locked === null && released === null && (kept === undefined || kept.size === 0)) return null;
    const names = new Set([
      ...shownColumns.map((column) => column.name),
      ...(formColumns ?? []).map((column) => String(column.spec['name'] ?? '')),
      ...Object.keys(columnFacts ?? {}),
    ]);
    return new Set(
      [...names].filter((name) => name !== '' && ((locked?.(name) ?? false) || (released !== null && !released.has(name)) || (kept?.has(name) ?? false))),
    );
  }, [locked, releasedKey, kept, shownColumns, formColumns, columnFacts]);
  const pageColumns = useMemo(
    () => (heldColumns === null ? shownColumns : shownColumns.map((column) => (heldColumns.has(column.name) ? { ...column, readOnly: true } : column))),
    [heldColumns, shownColumns],
  );
  /*
   * What the server says of each column, for the edit dialog, as the list's
   * edit has it: a choice reads in the person's words, a place gets its field.
   * A held column is not writable on this record, whatever the table allows:
   * the server's facts know nothing of the row's state.
   */
  const fieldFacts = useMemo(() => {
    if (columnFacts === undefined || heldColumns === null) return columnFacts;
    return Object.fromEntries(
      Object.entries(columnFacts).map(([name, fact]) => [name, heldColumns.has(name) ? { ...fact, writable: false } : fact]),
    );
  }, [columnFacts, heldColumns]);
  const noDelete = facts !== null && row !== null && deleteRefused(facts, row);

  const recordApi = useMemo(() => {
    const base = boundCrud ?? crud;
    if (base === null) return base;
    // The row as it loads (its state decides the rest), and a refused delete in words.
    const api = withPlaces(base);
    api.get = async (...args: Parameters<typeof base.get>) => {
      const result = await base.get(...args);
      setRow(result.data);
      return result;
    };
    api.remove = async (...args: Parameters<typeof base.remove>) => {
      try {
        return await base.remove(...args);
      } catch (error) {
        if (error instanceof ApiError && error.code === 'DELETE_REFUSED') {
          throw new Error(t('ui:record.deleteRefused', 'This record cannot be deleted. Void it instead.'));
        }
        throw error;
      }
    };
    return api;
    // `actionRuns` makes a new object after a project action, so the record is read again.
  }, [boundCrud, crud, actionRuns]);
  /*
   * THE RECORD'S OWN ACTIONS — the buttons its table's states declare, as the
   * server offered them to this reader. First among the host's actions, so
   * before Edit and Delete. Why one was refused is said under the record's
   * heading, and stays there until the next action.
   */
  const [refusal, setRefusal] = useState<string | null>(null);
  const rowState = facts === null || row === null ? null : stateOf(facts, row);
  const afterAction = useCallback(() => {
    setActionRuns((n) => n + 1);
    invalidateList();
  }, [invalidateList]);
  const stateButtons = useMemo(() => {
    const table = sourceTable ?? crud?.table;
    if (recordId === undefined || connectionId === null || table === undefined || stateActions === undefined || stateActions.length === 0) return [];
    // Nothing is offered in the state the row is in: no empty slot in the heading.
    if (rowState === null || !stateActions.some((action) => action.from.includes(rowState) && (!(readOnly || parentClosed) || action.kind === 'link') && !leftToOthers(action, row, bootstrap.user.id))) return [];
    return [
      {
        id: 'state-actions',
        label: t('ui:pages.record.more', 'More'),
        content: (
          <RecordStateActions actions={stateActions} state={rowState} connectionId={connectionId} table={table} recordId={recordId} linksOnly={readOnly || parentClosed} row={row} me={bootstrap.user.id} onDone={afterAction} onRefused={setRefusal} />
        ),
      },
    ];
  }, [stateActions, rowState, recordId, connectionId, sourceTable, crud, readOnly, parentClosed, afterAction, row, bootstrap.user.id, words]);
  /** Each related tab with its own empty words in the reader's language, where its page gave some. */
  const locale = bootstrap.prefs.locale;
  const tabs = useMemo(
    () =>
      (detail?.tabs ?? []).map((tab) =>
        tab.empty === undefined
          ? tab
          : {
              ...tab,
              empty: {
                title: tab.empty.titles?.[locale] ?? tab.empty.title,
                ...((tab.empty.bodies?.[locale] ?? tab.empty.body) === undefined ? {} : { body: tab.empty.bodies?.[locale] ?? tab.empty.body }),
              },
            },
      ),
    [detail, locale],
  );
  // The tabs of add-ons' rows this record has, as the server offered them to this reader.
  const hostTabs = useMemo(() => {
    if (recordId === undefined || connectionId === null || recordTabs === undefined) return [];
    return recordTabs.map((tab) => ({
      id: `${tab.addOn}-${tab.id}`,
      label: addOnWords(tab.addOn, tab.labelKey, tab.label),
      content: (
        <Suspense fallback={null}>
          <LinkedRowsTab tab={tab} connectionId={connectionId} recordId={recordId} />
        </Suspense>
      ),
    }));
  }, [recordTabs, recordId, connectionId]);
  // The add-ons' own screens this record has, as the server offered them to this reader: tabs beside the add-ons' rows.
  const panelTabs = useMemo(() => {
    const table = sourceTable ?? crud?.table;
    if (recordId === undefined || connectionId === null || table === undefined || recordPanels === undefined) return [];
    return recordPanels.map((panel) => ({
      id: `${panel.addOn}-panel-${panel.id}`,
      label: addOnWords(panel.addOn, panel.titleKey, panel.title),
      content: (
        <Suspense fallback={null}>
          <RecordPanelHost panel={panel} connectionId={connectionId} table={table} recordId={String(recordId)} row={row} />
        </Suspense>
      ),
    }));
  }, [recordPanels, recordId, connectionId, sourceTable, crud, row]);

  /*
   * E-mail consent. ABSENT on a table no app declares as people: the server
   * says so (`declared`), and the panel (with its words) is then never
   * loaded. A reader the server refuses gets no panel, not a retried error.
   */
  const consentPanel = useQuery({
    queryKey: panelRecord === null ? ['consent-panel', 'none'] : consentQueryKey(panelRecord),
    queryFn: () => dashboardConsentClient.panel(panelRecord!),
    enabled: panelRecord !== null,
    staleTime: 30_000,
    retry: false,
  });
  const consentView = consentPanel.data?.declared === true ? consentPanel.data : null;
  // The person as this page holds them for the reader: a masked address is null here, and stays out of the panel.
  const textOf = (column: string | null): string | null => {
    if (column === null || row === null) return null;
    const value = row[column];
    return typeof value === 'string' && value.trim() !== '' ? value : null;
  };
  const consentName = consentView === null ? null : (textOf(consentView.columns.name) ?? hero);
  const consentAddress = consentView === null ? null : textOf(consentView.columns.address);
  const consentPanels = useMemo(() => {
    if (panelRecord === null || consentView === null) return [];
    return [
      {
        id: 'consent',
        // Named by the panel's own heading, in words it waits for: the page draws none over it.
        title: '',
        ownHeading: true,
        content: (
          <Suspense fallback={null}>
            <RecordConsentPanel record={panelRecord} view={consentView} name={consentName} address={consentAddress} />
          </Suspense>
        ),
      },
    ];
    // The record is named by its three parts; the object itself is new on every render.
  }, [consentView, consentName, consentAddress, panelRecord?.connectionId, panelRecord?.table, panelRecord?.recordId, words]);

  // The status page's private link. ABSENT unless a page opens this table and this reader may hand its link out.
  const statusPages = useQuery({ ...statusPagesQuery(connectionId ?? '', sourceTable ?? crud?.table ?? ''), enabled: panelRecord !== null }).data;
  const statusPanels = useMemo(() => {
    if (panelRecord === null || statusPages === undefined || statusPages.length === 0) return [];
    return [
      {
        id: 'status-link',
        // Named by the panel's own heading, in words it waits for.
        title: '',
        ownHeading: true,
        content: (
          <Suspense fallback={null}>
            <StatusLinkPanel key={panelRecord.recordId} record={{ connection: panelRecord.connectionId, table: panelRecord.table, row: panelRecord.recordId }} pages={statusPages} canChange={canUpdate !== false} />
          </Suspense>
        ),
      },
    ];
    // The record is named by its three parts; the object itself is new on every render.
  }, [statusPages, canUpdate, panelRecord?.connectionId, panelRecord?.table, panelRecord?.recordId, words]);

  /*
   * The add-ons' actions on this record, as the server offered them to this
   * reader (only one who may change the table): last among the host's
   * actions, so beside Edit. Not on a record that cannot be changed now.
   */
  const addOnButtons = useMemo(() => {
    if (recordId === undefined || addOnActions === undefined || addOnActions.length === 0) return [];
    const changes = canUpdate !== false && !readOnly && !parentClosed;
    if (!changes) return [];
    return addOnActions.map((action) => ({
      id: `add-on-${action.addOn}-${action.client}`,
      label: action.label,
      content: (
        <Suspense fallback={null}>
          <AddOnRecordAction action={action} recordId={String(recordId)} row={row} canUpdate={changes} recordName={hero} onClosed={afterAction} />
        </Suspense>
      ),
    }));
  }, [addOnActions, recordId, row, canUpdate, readOnly, parentClosed, hero, afterAction]);
  // Where each field came from ("From {source} · {date}"), while it holds what was filled.
  const notes = useFieldNotes(fieldNotes, recordId === undefined ? undefined : String(recordId), row);

  const recordActions = useMemo(() => {
    if (recordId === undefined || projectActions.record.length === 0) return [...stateButtons, ...documentActions, ...addOnButtons];
    return [
      ...stateButtons,
      ...documentActions,
      {
        id: 'project-actions',
        label: t('projectAction.menu', 'Actions'),
        content: <ProjectActionButtons actions={projectActions} id={recordId} />,
      },
      ...addOnButtons,
    ];
  }, [stateButtons, documentActions, addOnButtons, projectActions, recordId, words]);

  if (crud === null) {
    // Bad generation output (record page without a source) — caught by the
    // PageRenderer error boundary and rendered as the page error card.
    throw new Error(`page-record document ${page.id} has no source table`);
  }
  if (recordId === undefined) {
    // Envelope-level `template: 'page-record'` visited at `/p/$slug` — a
    // hand-authored shell with no record to show. Degrade honestly.
    return (
      <StatePage stateId="not-found" fullPage={false} />
    );
  }
  if (missing) {
    return <StatePage stateId="not-found" fullPage={false} />;
  }

  return (
    <>
      {/* Breadcrumb: page title → key-field value. The topbar back control
          returns to the list; the h1 carries the record's key field once
          loaded (the shell's nav label names the list, not the record). */}
      <PageActions
        {...(hero === null
          ? {}
          : // The tab carries BOTH halves of the breadcrumb, because the h1
            // alone is the record — "Northwind" in a tab strip does not say
            // which page you are on, and two records of two pages would be two
            // unrelated names. Until the key field loads there is nothing
            // honest to say, so the tab keeps the shell's name for the list.
            { title: hero, documentTitle: `${hero} · ${pageTitle}` })}
        subtitle={pageTitle}
        backTo={listHref}
      />
      <PageRecord
        api={recordApi ?? crud}
        columns={pageColumns}
        source={{ connectionId, table: sourceTable ?? crud.table }}
        recordId={recordId}
        keyField={keyField}
        readOnly={readOnly || parentClosed}
        // Grants-driven affordances: the envelope's `readOnly` blanks
        // everything structurally; these blank per-action on the caller's
        // table grants. Undefined keeps the widget's permissive default.
        canUpdate={canUpdate}
        canDelete={noDelete ? false : canDelete}
        {...(removalReason === undefined ? {} : { removalReason })}
        // PII fields reveal only for callers the server sent clear values to.
        canUnmask={canUnmask}
        // The link relations the table can write through: chips on the record,
        // and the same field in its edit dialog.
        {...(formRelations === undefined ? {} : { relations: formRelations })}
        {...(fieldFacts === undefined ? {} : { fieldFacts })}
        // Its states: the edit dialog offers only the moves they allow from the record's state.
        {...(facts?.states?.moves === undefined ? {} : { stateMoves: { column: facts.states.column, initial: facts.states.initial, moves: facts.states.moves } })}
        form={form}
        {...(formColumns === undefined ? {} : { formColumns: formColumns as never })}
        listOptions={listOptions}
        {...(childFacts === undefined ? {} : { childFacts })}
        // The connection's own currency for money cells.
        {...(currency === undefined ? {} : { currency })}
        tabs={tabs}
        related={related}
        // An add-on's rows for this record (the stock links of a dish): a tab each, drawn by its own lazy part.
        {...(hostTabs.length + panelTabs.length === 0 ? {} : { hostTabs: [...hostTabs, ...panelTabs] })}
        activity={activity}
        // Sidecar attachments. Absent ⇒ no panel, the same rule
        // `related` and `activity` follow — a page whose `config.attachments`
        // is off renders exactly as it did before the feature existed.
        attachments={attachments}
        {...(editFiles === undefined ? {} : { files: editFiles })}
        // Not the same as `canUpdate`: an attach is authorised by `update` on
        // the entity's table but it is stated separately so the panel
        // never offers a dropzone the server would refuse. On a READ-ONLY
        // source the record cannot be edited and a sidecar file still can be —
        // that asymmetry is the whole point of the sidecar mode.
        canAttach={canAttach}
        {...(attachmentsConfig?.maxBytes === undefined ? {} : { maxFileBytes: attachmentsConfig.maxBytes })}
        /*
         * Documents. Both the panel and the Make button are ABSENT until a
         * `document-render` provider is installed AND a mapping covers this
         * table — an affordance that cannot do anything is worse than no
         * affordance, because it invites a click and then explains itself.
         */
        {...(lockedState === null && selfMovePanels.length === 0 && paymentPanels.length === 0 && memberPanels.length === 0 && consentPanels.length === 0 && statusPanels.length === 0 && documentPanels.length === 0
          ? {}
          : {
              panels: [
                ...(lockedState === null
                  ? []
                  : [{ id: 'record-locked', title: t('ui:record.lockedHint', 'Locked once {state}', { state: lockedState }), content: null }]),
                ...selfMovePanels,
                ...memberPanels,
                ...paymentPanels,
                ...consentPanels,
                ...statusPanels,
                ...documentPanels,
              ],
            })}
        {...(recordActions.length === 0 ? {} : { actions: recordActions })}
        {...(Object.keys(notes).length === 0 ? {} : { fieldNotes: notes })}
        {...(refusal === null ? {} : { notice: <Alert tone="warn" title={refusal} /> })}
        onEvent={adapters.onEvent}
        onDeleted={handleDeleted}
        onMissing={() => setMissing(true)}
        onLoaded={({ hero: value }) => setHero(value)}
      />
      {projectActions.dialog}
    </>
  );
}

/**
 * The COLUMN-mode attachments adapter.
 *
 * The files this record owns are the value of one column on the customer's own
 * table, so every operation here goes through the CRUD route rather than
 * through `/files`:
 *
 *   list    read the record, split the column value, resolve the references
 *   upload  POST /files (naming the column, so the server mints the configured
 *           reference shape), then PATCH the record with it appended
 *   remove  PATCH with the reference gone — the server's reconcile hook is
 *           what trashes the file, exactly as it does for a form edit
 *   restore un-trash the file, then PATCH it back into the list
 *
 * WHY REMOVE DOES NOT CALL `DELETE /files/:id`. The column is the truth. A
 * delete that left the reference in place would produce a record pointing at a
 * trashed file — the panel would show it gone and the grid would still show
 * the chip. Writing the column and letting the hook follow keeps one authority
 * for what this record owns, and gives Undo something coherent to restore.
 *
 * RE-READ BEFORE EVERY WRITE, rather than trusting a list this adapter cached:
 * the record may have been edited in another tab or by the form on this page,
 * and a PATCH built from a stale list would silently drop whatever it missed.
 */
function columnAttachments(input: {
  column: string;
  crud: CrudApi | null;
  connectionId: string | null;
  table: string;
  recordId: string;
  destinationId?: string | undefined;
}): PageRecordAttachments | null {
  const { column, connectionId, table, recordId } = input;
  const crud = input.crud;
  if (crud === null || connectionId === null || table === '' || recordId === '') return null;

  const toAttachment = (file: FileDto): RecordAttachment => ({
    id: file.id,
    filename: file.filename,
    mime: file.mime,
    sizeBytes: file.sizeBytes,
    createdAt: file.createdAt,
    contentPath: file.contentPath,
    made: file.made,
  });

  // `const` arrows rather than hoisted declarations: a function declaration can
  // in principle be reached before the null guard above, so TypeScript will not
  // carry the narrowing of `crud` into one.
  /** The references this record's column names right now, straight from the row. */
  const currentRefs = async (): Promise<string[]> => {
    const { data } = await crud.get(recordId);
    return parseRefList(data[column]);
  };

  const writeRefs = async (refs: readonly string[]): Promise<void> => {
    await crud.update(recordId, { [column]: formatRefList(refs) });
  };

  return {
    async list() {
      const refs = await currentRefs();
      if (refs.length === 0) return [];
      const resolved = await resolveFiles(refs);
      // Order follows the COLUMN, not the resolve reply: the list is the
      // customer's data and its order is theirs. An entry that resolves to
      // nothing — a foreign link, or a file this reader may not see — is
      // dropped here, because the panel has no way to render one.
      return refs
        .map((ref) => resolved.get(ref) ?? null)
        .filter((file): file is FileDto => file !== null)
        .map(toAttachment);
    },

    async upload({ file, signal, onProgress }) {
      const result = await uploadFile({
        file,
        connectionId,
        table,
        // The COLUMN, not the record: the server mints the reference in this
        // column's configured shape, and the PATCH below is what attaches it.
        column,
        ...(input.destinationId === undefined ? {} : { destinationId: input.destinationId }),
        signal,
        onProgress,
      });
      const ref = result.ref ?? result.data.id;
      await writeRefs([...(await currentRefs()), ref]);
      return toAttachment(result.data);
    },

    async remove(fileId) {
      const refs = await currentRefs();
      const resolved = await resolveFiles(refs);
      // Matched by the FILE the reference resolves to, not by string equality:
      // the same file can be named by an id, a content URL or a destination
      // key, and the panel only ever knows the id.
      await writeRefs(refs.filter((ref) => resolved.get(ref)?.id !== fileId));
    },

    async restore(fileId) {
      // Bytes back first, then the reference: a column naming a trashed file
      // renders as unresolved, which is the state this is undoing.
      const file = await restoreFile(fileId);
      const refs = await currentRefs();
      await writeRefs([...refs, file.id]);
    },
  };
}
