// SPDX-License-Identifier: MIT
import {
  Badge,
  Button,
  ConfirmModal,
  EmptyState,
  MonoText,
  Spinner,
  Tabs,
  Tag,
  TabsContent,
  TabsList,
  TabsTrigger,
  ToastStack,
  useToastQueue,
} from '@adminium/ui';
import { entityFromTable, plainTableName } from '../../lib/names.js';
import { useMaybeT } from '../../lib/i18n.js';
import { useBoundPlaces } from '../page-crud/controls/use-bound-places.js';
import { ArrowRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import { RecordFormDialog } from '../page-crud/RecordFormDialog.js';
import type { ColumnFacts, ListOptionsResolver } from '../page-crud/field-mapping.js';
import type { CrudFormConfig, FormColumnFact, FormRelationFact } from '../../page-config/index.js';
import { editableColumnsOf, editFormDocumentOf, listedChildFacts, readRecordLinks, readChildFacts, readRelations, useEditChildren, type RecordLinks } from '../page-crud/edit-form.js';
import type { ChildFacts, ChildRow, StateMovesFact } from '../page-crud/RecordForm.js';
import { DeleteConsequences } from '../page-crud/DeleteConsequences.js';
import { DELETE_REASON_MAX, isDeletePreview } from '../page-crud/crud-api.js';
import type { PageCrudFiles } from '../page-crud/PageCrud.js';
import type { ResolvedFile } from '../../families/tables/cells.js';
import { parseRefList } from '../../page-config/file-refs.js';
import type {
  CrudApi,
  CrudGetResult,
  CrudListParams,
  CrudListResult,
  CrudReferenceCount,
  CrudRow,
  CrudSort,
} from '../page-crud/crud-api.js';
import { AttachmentList } from '../../families/media/AttachmentList.js';
import { UploadDropzone } from '../../families/media/UploadDropzone.js';
import { UploadProgressList } from '../../families/media/UploadProgressList.js';
import { DataGrid } from '../../families/tables/DataGrid.js';
import { DetailKeyValue } from '../../families/tables/DetailKeyValue.js';
import { PaginationFooter } from '../../families/tables/PaginationFooter.js';
import { CellValue } from '../../families/tables/cells.js';
import type { CellContext } from '../../families/tables/cells.js';
import { displayValueOf, rowIdOf } from '../../families/tables/column-spec.js';
import type { GridColumnSpec } from '../../families/tables/column-spec.js';
import { TimelineVertical } from '../../families/feeds/TimelineVertical.js';
import type { TimelineEntry } from '../../families/feeds/feeds-types.js';
import type { WidgetEvent } from '../../registry/types.js';
import { useWriteLock, WriteControl, WriteLockScope } from '../../lib/write-lock.js';

/**
 * `page-record` — the record detail page (Customer 360 comp): the template
 * every generated `page-crud` body has named in `config.detail.template`
 * since the body vocabulary was written, now rendered for real at
 * `/p/$slug/r/$recordId`.
 *
 * Composition: key-field hero (+ status/timestamp meta and Edit/Delete per
 * grants and `readOnly`), the `detail-key-value` field grid (two columns at
 * `lg`), then one tab per `detail.tabs[]` entry — each a REAL paginated
 * `data-grid` over the referencing table, count-pilled from
 * `referenceCounts` — plus the per-record Activity timeline when the host
 * wires one (absent otherwise).
 *
 * All data access flows through the injected seams: the page's own `CrudApi`,
 * a `PageRecordRelated` host adapter for the referencing tables (list +
 * column resolution + linkability), and a `RecordActivityFeed` for the
 * audit-backed timeline. Widgets never import the dashboard's api layer.
 */

export const PAGE_RECORD_TEMPLATE_ID = 'page-record';

/** Default related-tab page size — a record's related list, not a workbench. */
const RELATED_PAGE_SIZE = 10;

/** One `detail.tabs[]` entry, as stored (schema). */
export interface PageRecordTabConfig {
  /** Referencing table id ("public.invoice_items"). */
  table: string;
  /** FK column into this page's table; absent ⇒ counts only, no body. */
  fkColumn?: string | undefined;
  label?: string | undefined;
  /** What the tab says while it holds no row — already in the reader's language (the host picks). Absent: the general words. */
  empty?: { title: string; body?: string | undefined } | undefined;
  /** The tab offers no "New": its rows are made elsewhere (by a button of the record, by a posting). */
  noNew?: boolean | undefined;
}

/** Grid metadata for a referencing table that has its own page. */
export interface PageRecordRelatedResolution {
  columns: readonly GridColumnSpec[];
  defaultSort: CrudSort | null;
  /**
   * May the caller CREATE rows of this table (the in-tab "New row" flow)?
   * Resolved by the host from the target page's own reply — its per-caller
   * `canCreate` and its `readOnly` — so the tab never offers a button the
   * server would 403 or the target page itself refuses. Absent means "not
   * computed" and the button stays hidden: unlike the page-level write
   * capabilities (where absent defaults open for older servers), this
   * affordance is NEW, so nothing regresses by requiring the signal.
   */
  canCreate?: boolean | undefined;
  /*
   * What the table's own page creates a row with, so the tab's "New row" is
   * the same form: the page's designed form (or none), every column of the
   * table as the server knows it now, those facts by column (the words of a
   * choice, what may be written), and the file transport for its file
   * columns. Absent, the tab's form is the flat stack of the list's columns
   * it always was: no picture field, and a choice's raw values.
   */
  form?: CrudFormConfig | null | undefined;
  formColumns?: readonly FormColumnFact[] | undefined;
  facts?: ColumnFacts | undefined;
  files?: PageCrudFiles | undefined;
}

/** Host adapter for the related-record tabs. */
export interface PageRecordRelated {
  /** List rows of `table` — the host's CrudApi bound to that table. */
  list(table: string, params: CrudListParams): Promise<CrudListResult>;
  /**
   * The table's own page metadata (its column specs + default sort), or null
   * when no page shows it — the tab then derives text columns from the rows.
   */
  resolve(table: string): Promise<PageRecordRelatedResolution | null>;
  /** Whether rows of `table` navigate to that table's record page. */
  linkable(table: string): boolean;
  /**
   * The host's full CrudApi bound to `table` — what the in-tab create writes
   * through (and where its FK combobox lookups come from). Optional so hosts
   * and fixtures predating the flow keep working; without it the tab is
   * read-only exactly as before.
   */
  api?(table: string): CrudApi | null;
}

/** One per-record audit entry, already shaped for display. */
export interface RecordActivityEntry {
  id: string;
  /** Actor display label ("Ava Reyes"). */
  actorLabel: string;
  /** Dotted verb — `record.create` / `record.update` / `record.delete` / `record.undo`. */
  action: string;
  /** Epoch ms. */
  at: number;
  /** Changed-column count — never the images themselves. */
  changedFields?: number | undefined;
}

export interface RecordActivityPage {
  entries: RecordActivityEntry[];
  nextCursor: string | null;
}

/** Host adapter over the audit entity filter (30 WS-A). */
export interface RecordActivityFeed {
  list(params: { cursor?: string | undefined }): Promise<RecordActivityPage>;
}

/** One sidecar attachment, as the panel shows it. */
export interface RecordAttachment {
  id: string;
  filename: string;
  mime: string;
  sizeBytes: number;
  createdAt: number;
  /** Same-origin path — never a destination's public URL. */
  contentPath: string;
  /** That AI made it, and with what: "Made with AI" beside its name. */
  made?: { service: string; model: string } | null | undefined;
}

/**
 * Host adapter for record attachments.
 *
 * ONE PANEL, TWO ADAPTERS. The four calls below say nothing about where the
 * files live, and that is deliberate — the host decides:
 *
 *   - SIDECAR (37): linked on Adminium's side only, through
 *     `entity_connection_id` / `entity_table` / `entity_id`. Needs no column in
 * the customer's table, so it works on a READ-ONLY source — which after is the
 *     only reason it still exists.
 *   - COLUMN (38): the page's `config.attachments.column` names a column on the
 *     customer's own table holding a JSON list of references. `list` reads that
 *     value, `upload`/`remove` write it back through the CRUD route, and the
 *     server's reconcile hook attaches and trashes accordingly.
 *
 * Keeping the seam here rather than branching inside the panel is what lets the
 * component stay unaware: it renders a list, a dropzone and an undo, and the
 * two modes differ only in what the promises do.
 *
 * ABSENT ⇒ NO PANEL, exactly like `related` and `activity`. A page whose
 * `config.attachments` is off passes nothing and renders as it always did.
 */
export interface PageRecordAttachments {
  list(): Promise<RecordAttachment[]>;
  upload(input: {
    file: File;
    signal: AbortSignal;
    onProgress: (fraction: number) => void;
  }): Promise<RecordAttachment>;
  remove(fileId: string): Promise<void>;
  /** Restore a file the panel just removed — the undo affordance. */
  restore?(fileId: string): Promise<void>;
  /** The Files page, for someone who can open it: the panel links to it. Absent: no link. */
  allFilesHref?: string | undefined;
  /** The record's own column the panel keeps its list in (the column mode): its files are the panel's to delete. */
  column?: string | undefined;
}

/** An Adminium file's id inside a stored value: the value itself, or its content link on any origin. */
const FILE_ID_IN = /file_[0-9A-HJKMNP-TV-Z]{26}/;

export interface PageRecordLabels {
  edit?: string | undefined;
  delete?: string | undefined;
  close?: string | undefined;
  dismiss?: string | undefined;
  undo?: string | undefined;
  activityTab?: string | undefined;
  attachmentsTab?: string | undefined;
}

export interface PageRecordProps {
  api: CrudApi;
  columns: readonly GridColumnSpec[];
  /** Page scope (envelope `source`) — events carry it. */
  source: { connectionId: string | null; table: string };
  recordId: string;
  /** Singular entity noun for domain framing ("invoice"). */
  entityName?: string | undefined;
  /** `config.keyField` — hero headline column; falls back to the display value. */
  keyField?: string | null | undefined;
  /**
   * What the server says about each column RIGHT NOW (`columnFacts` on the
   * page reply): who fills it, whether this role may set it, its values' words
   * in the reader's language. The edit dialog reads them as the list's does,
   * so a choice offers "Sent again" rather than `superseded`. Absent ⇒ the
   * stored spec decides.
   */
  fieldFacts?: ColumnFacts | undefined;
  /**
   * The edit form as the list's edit draws it: the page's designed `config.form`
   * (already parsed by the host; `null` when nobody designed one, and then the
   * form is derived from `formColumns`), the table's columns as the server has
   * them, the answers of a column whose options name a list, and the tables a
   * line-items field draws from. All absent ⇒ the flat stack of `columns`.
   */
  form?: CrudFormConfig | null | undefined;
  formColumns?: readonly FormColumnFact[] | undefined;
  listOptions?: ListOptionsResolver | undefined;
  childFacts?: Readonly<Record<string, ChildFacts>> | undefined;
  /** The table's states: the edit dialog offers only the moves they allow from the record's state. */
  stateMoves?: StateMovesFact | undefined;
  /** `config.readOnly` — no write affordance anywhere on the page. */
  readOnly?: boolean | undefined;
  /** `config.detail.tabs`. */
  tabs?: readonly PageRecordTabConfig[] | undefined;
  related?: PageRecordRelated | undefined;
  /** Absent/null ⇒ the Activity tab does not render. */
  activity?: RecordActivityFeed | null | undefined;
  /** Absent/null ⇒ the Attachments panel does not render. */
  attachments?: PageRecordAttachments | null | undefined;
  /**
   * The file transport for the edit dialog's file columns (upload, resolve,
   * and choosing a picture the workspace has). Absent ⇒ a file column edits
   * as the plain text it holds, as it always did here.
   */
  files?: PageCrudFiles | undefined;
  /**
   * May this caller attach a file? Beside `canUpdate`/`canDelete` and NOT the
   * same as either: a sidecar attach is authorised by `update` on the entity's
   * table but the page reply carries it explicitly so the panel never offers a
   * dropzone the server would refuse.
   */
  canAttach?: boolean | undefined;
  /** Workspace upload cap, so the dropzone refuses before a request starts. */
  maxFileBytes?: number | undefined;
  canUpdate?: boolean | undefined;
  canDelete?: boolean | undefined;
  /** A removal of the record asks WHY (`table.removal.reason`): the delete dialog asks too. Absent: it asks nothing. */
  removalReason?: 'optional' | 'required' | undefined;
  canUnmask?: boolean | undefined;
  /**
   * The link relations this table can write through. The record shows what
   * each one points at as chips, and the edit dialog offers the same field.
   */
  relations?: readonly FormRelationFact[] | undefined;
  onEvent?: ((event: WidgetEvent) => void) | undefined;
  /** The record was deleted — navigate off the page. */
  onDeleted?: ((undoToken: string | null) => void) | undefined;
  /** The record does not exist (404) — host renders its not-found state. */
  onMissing?: (() => void) | undefined;
  /** Fired when the record loads/reloads — hero feeds breadcrumb/doc title. */
  onLoaded?: ((info: { hero: string }) => void) | undefined;
  locale?: string | undefined;
  currency?: string | undefined;
  /**
   * EXTRA PANELS the host wants on this record.
   *
   * ─── Why a seam and not another typed adapter ──────────────────────────
   *
   * `related`, `activity` and `attachments` are each a TYPED adapter, because
   * this component draws them: it knows what a related row is and what a
   * dropzone does. It does not know what a document is, and it should not —
   * the panel that lists documents belongs to whatever produced them, and a
   * second consumer (a certificate provider, a delivery note) would otherwise
   * mean a fourth adapter and a fifth.
   *
   * So this is a rendering seam. The host passes nodes; the page gives them a
   * place and a heading and has no opinion about their contents. That is also
   * what 30's follow-up chips need for grants-driven affordances, which is why
   * calls it owed regardless.
   *
   * ABSENT ⇒ NOTHING EXTRA RENDERS, exactly like the three adapters above. A
   * deployment with no `document-render` provider installed passes nothing and
   * the page is what it always was.
   */
  panels?: readonly PageRecordPanel[] | undefined;
  /**
   * TABS OF THE HOST'S OWN — rows that belong to this record and are found by
   * something other than a foreign key (an add-on's rows for it). The same
   * seam as `panels`, inside the tab strip: the host passes each tab's name
   * and its content, and the page gives it a place — after the tabs of linked
   * tables, before Files and Activity. A record with no other tab opens on
   * the first of them.
   */
  hostTabs?: readonly PageRecordHostTab[] | undefined;
  /**
   * EXTRA TOPBAR ACTIONS — the "Make ▾" menu's home.
   *
   * Same seam, different place: the host owns what the action does, this
   * component owns where it sits. Rendered beside Edit and Delete and after
   * them, so a destructive action never moves under somebody's cursor because
   * an add-on was installed.
   */
  actions?: readonly PageRecordAction[] | undefined;
  /**
   * A LINE UNDER A FIELD, by column name: what the host knows of the value
   * (where it came from, "From Companies House · 28 Jul"). The host decides
   * which fields have one and draws it; the page gives it a place under the
   * value. Absent: none.
   */
  fieldNotes?: Readonly<Record<string, ReactNode>> | undefined;
  /**
   * Something the host has to say about the record, drawn between its heading
   * and its fields — why an action was refused. Announced as it appears
   * (`role="alert"`); the host takes it away again.
   */
  notice?: ReactNode;
  labels?: PageRecordLabels | undefined;
  testId?: string | undefined;
}

/** One host-supplied tab. `id` is a React key and the tab's value, nothing more. */
export interface PageRecordHostTab {
  id: string;
  /** Already translated by the host. */
  label: string;
  /** How many rows it holds, when the host knows: the count beside the name. */
  count?: number | undefined;
  content: ReactNode;
}

/** One host-supplied panel. `id` is a React key and a test handle, nothing more. */
export interface PageRecordPanel {
  id: string;
  /** Already translated by the host — this component has no bundle for it. */
  title: string;
  /** Rendered inside the page's own panel chrome, so it matches the rest. */
  content: ReactNode;
  /**
   * The content is a card with a heading of its own (the e-mail consent
   * panel, drawn as its comp draws it): the page then draws no heading over
   * it, and `title` names nothing on screen.
   */
  ownHeading?: boolean | undefined;
}

/** One host-supplied topbar action. */
export interface PageRecordAction {
  id: string;
  /** Already translated by the host. */
  label: string;
  content: ReactNode;
}

function isNotFound(reason: unknown): boolean {
  return (
    typeof reason === 'object' &&
    reason !== null &&
    'status' in reason &&
    (reason as { status: unknown }).status === 404
  );
}

/**
 * Minimal text specs derived from row keys — the degradation for a
 * referencing table with no page of its own. Masking still renders
 * faithfully: `CellValue` reads the row's `_masked` marker, not the spec.
 */
function derivedColumns(rows: readonly CrudRow[]): GridColumnSpec[] {
  return Object.keys(rows[0] ?? {})
    .filter((key) => key !== '_masked')
    .slice(0, 6)
    .map((key, index) => ({
      name: key,
      label: key,
      logicalType: 'text',
      semantic: null,
      format: null,
      pii: false,
      mono: false,
      sortable: false,
      hidden: false,
      primaryKey: false,
      nullable: true,
      hasDefault: false,
      unique: false,
      readOnly: true,
      maxLength: null,
      isDisplay: index === 0,
    }));
}

// --- related tab -------------------------------------------------------------

function RelatedRecordsTab({
  tab,
  related,
  pkValue,
  count,
  connectionId,
  writable,
  onCreated,
  onEvent,
  cellContext,
  locale,
}: {
  tab: PageRecordTabConfig;
  related: PageRecordRelated;
  pkValue: unknown;
  /** The pill count — doubles as the footer total. */
  count: number | null;
  connectionId: string | null;
  /** The PARENT page's write gate: readOnly hides every affordance. */
  writable: boolean;
  /** A row was created here — the parent refreshes its count pills. */
  onCreated?: (() => void) | undefined;
  onEvent?: ((event: WidgetEvent) => void) | undefined;
  cellContext: CellContext;
  locale?: string | undefined;
}) {
  const t = useMaybeT();
  const queue = useToastQueue();
  const [resolution, setResolution] = useState<PageRecordRelatedResolution | null | 'pending'>('pending');
  const [rows, setRows] = useState<CrudRow[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [cursorStack, setCursorStack] = useState<string[]>([]);
  const [cursor, setCursor] = useState('');
  const [pageSize, setPageSize] = useState(RELATED_PAGE_SIZE);
  const [sort, setSort] = useState<CrudSort | null>(null);
  const [sortTouched, setSortTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createErrors, setCreateErrors] = useState<Record<string, string>>({});
  /** Bumped after a create so the current page refetches even at cursor ''. */
  const [refreshTick, setRefreshTick] = useState(0);

  // Resolve the target table's own page metadata once per tab activation
  // (Radix mounts a tab's content on first activation — the lazy-fetch
  // contract the fan-out risk note pins).
  useEffect(() => {
    let alive = true;
    related
      .resolve(tab.table)
      .then((resolved) => {
        if (alive) setResolution(resolved);
      })
      .catch(() => {
        if (alive) setResolution(null);
      });
    return () => {
      alive = false;
    };
  }, [related, tab.table]);

  const fkColumn = tab.fkColumn;
  // The related table's own default sort until the user sorts by hand.
  const effectiveSort = sortTouched
    ? sort
    : resolution === 'pending'
      ? null
      : (resolution?.defaultSort ?? null);

  useEffect(() => {
    if (fkColumn === undefined || resolution === 'pending') return;
    let alive = true;
    setError(null);
    related
      .list(tab.table, {
        limit: pageSize,
        cursor,
        where: { column: fkColumn, op: 'eq', value: pkValue },
        ...(effectiveSort === null ? {} : { order: [effectiveSort] }),
      })
      .then((result) => {
        if (!alive) return;
        setRows(result.data);
        setNextCursor(result.cursor?.next ?? null);
      })
      .catch((reason: unknown) => {
        if (!alive) return;
        setRows([]);
        setError(reason instanceof Error ? reason.message : t('ui:state.error', 'Something went wrong'));
      });
    return () => {
      alive = false;
    };
  }, [related, tab.table, fkColumn, pkValue, pageSize, cursor, effectiveSort, resolution, refreshTick]);

  /*
   * The in-tab create (30 follow-up): the child row is born already attached —
   * the FK column never renders as a field; its value is THIS record, injected
   * at submit. Offered only when every gate agrees: the parent page is
   * writable, the target table's own page resolved AND said the caller
   * may create (its per-caller `canCreate` + its own readOnly — see
   * `PageRecordRelatedResolution.canCreate`), and the host wired a write api.
   */
  const crud = related.api?.(tab.table) ?? null;
  const creatable =
    writable &&
    fkColumn !== undefined &&
    resolution !== 'pending' &&
    resolution !== null &&
    resolution.canCreate === true &&
    // A tab whose rows are made elsewhere (by a button of the record, by a posting) offers no New.
    tab.noNew !== true &&
    crud !== null;
  // Domain framing from the tab's label ("Invoice items" → "invoice item"),
  // falling back to the table-derived noun; singularized ONCE either way.
  const childEntity =
    tab.label !== undefined
      ? tab.label.toLowerCase().endsWith('s')
        ? tab.label.toLowerCase().slice(0, -1)
        : tab.label.toLowerCase()
      : entityFromTable(tab.table);
  /*
   * The table page's own create form: its designed sections over every column
   * of the table, and the link to this record left out (its value is this
   * record's, put in at submit).
   */
  const createColumns = useMemo(
    () =>
      resolution === 'pending' || resolution === null
        ? []
        : editableColumnsOf(resolution.columns, resolution.formColumns).filter((column) => column.name !== fkColumn),
    [resolution, fkColumn],
  );
  const createDocument = useMemo(
    () => (resolution === 'pending' || resolution === null ? null : editFormDocumentOf(resolution.form, resolution.formColumns, undefined, resolution.columns)),
    [resolution],
  );
  const createFacts = resolution === 'pending' || resolution === null ? undefined : resolution.facts;
  const createFiles = resolution === 'pending' || resolution === null ? undefined : resolution.files;

  const handleCreate = (values: CrudRow) => {
    if (crud === null || fkColumn === undefined) return;
    setCreateErrors({});
    crud
      .create({ ...values, [fkColumn]: pkValue })
      .then(() => {
        setCreateOpen(false);
        queue.push({
          variant: 'success',
          title: t('ui:templates.crud.toast.created', '{entity} created.', {
            entity: childEntity.charAt(0).toUpperCase() + childEntity.slice(1),
          }),
        });
        // Refetch this tab's current page and let the parent refresh pills.
        setRefreshTick((tick) => tick + 1);
        onCreated?.();
      })
      .catch((reason: unknown) => {
        const fieldErrors =
          typeof reason === 'object' && reason !== null && 'fieldErrors' in reason
            ? (reason as { fieldErrors: Record<string, string> }).fieldErrors
            : null;
        if (fieldErrors !== null) {
          setCreateErrors(fieldErrors);
          return;
        }
        queue.push({
          variant: 'error',
          title:
            reason instanceof Error
              ? reason.message
              : t('ui:templates.crud.toast.createFailed', 'Create failed.'),
        });
      });
  };

  const addButton = creatable ? (
    <WriteControl action="create">
      <Button size="sm" variant="secondary" iconLeft={<Plus />} onClick={() => setCreateOpen(true)}>
        {t('ui:templates.crud.newRow', 'New row')}
      </Button>
    </WriteControl>
  ) : null;
  /*
   * The related tab's "New row" — the SAME dialog as the table page's create.
   * The parent key is still injected at submit and its column is still
   * stripped from the form; what changed is the container it lives in.
   */
  const createDrawer = creatable ? (
    <RecordFormDialog
      open={createOpen}
      onOpenChange={(open) => !open && setCreateOpen(false)}
      mode="create"
      entity={childEntity}
      tableName={plainTableName(tab.table)}
      formId={`page-record-add-${tab.table}`}
      document={createDocument}
      columns={createColumns}
      errors={createErrors}
      {...(createFacts === undefined ? {} : { facts: createFacts })}
      {...(createFiles === undefined ? {} : { uploadFile: createFiles.upload })}
      {...(createFiles?.choose === undefined ? {} : { chooseFile: createFiles.choose })}
      {...(createFiles?.maxBytes === undefined ? {} : { maxFileBytes: createFiles.maxBytes })}
      {...(cellContext.currency === undefined ? {} : { currency: cellContext.currency })}
      {...(locale === undefined ? {} : { locale })}
      lookup={crud.lookup?.bind(crud)}
      availability={crud.availability?.bind(crud)}
      onSubmit={handleCreate}
    />
  ) : null;

  if (fkColumn === undefined) {
    // A tab whose FK column the config no longer names: counts only.
    return (
      <p className="px-1 py-3 text-body-sm text-fg-muted">
        {t(
          'ui:templates.crud.detail.relatedCount',
          '{count, plural, one {{n} related record in {table}} other {{n} related records in {table}}}',
          { count: count ?? 0, n: String(count ?? 0), table: tab.table },
        )}
      </p>
    );
  }
  if (error !== null) {
    return (
      <p role="alert" className="px-1 py-3 text-body-sm text-danger">
        {error}
      </p>
    );
  }
  if (rows === null || resolution === 'pending') {
    return (
      <div className="flex items-center justify-center py-8">
        <Spinner label={t('ui:templates.crud.loadingRows', 'Loading rows')} />
      </div>
    );
  }
  if (rows.length === 0 && cursorStack.length === 0) {
    // The empty tab is exactly where "New row" earns its place — the first
    // child of a fresh parent starts here.
    return (
      <>
        <EmptyState
          compact
          preset="no-data"
          // The tab's own words where its page gave some (already in the reader's language); else the general ones.
          title={tab.empty?.title ?? t('ui:templates.record.relatedEmptyTitle', 'No related records')}
          {...(tab.empty?.body === undefined ? {} : { body: tab.empty.body })}
          {...(addButton === null ? {} : { actions: addButton })}
        />
        {createDrawer}
      </>
    );
  }

  const columns = resolution?.columns ?? derivedColumns(rows);
  // Rows navigate only when the table has a page of its own — a link that
  // goes nowhere is worse than no link.
  const linkable = resolution !== null && related.linkable(tab.table);
  const rangeStart = rows.length === 0 ? 0 : cursorStack.length * pageSize + 1;
  const rangeEnd = cursorStack.length * pageSize + rows.length;

  return (
    <div data-part="record-related-tab" data-table={tab.table}>
      {addButton !== null && <div className="mb-2 flex justify-end">{addButton}</div>}
      <div className="overflow-hidden rounded-lg border border-border bg-surface">
        <DataGrid
        columns={columns}
        rows={rows}
        sort={effectiveSort}
        onSortChange={(next) => {
          setSortTouched(true);
          setSort(next);
          setCursor('');
          setCursorStack([]);
        }}
        {...(linkable
          ? {
              onRowOpen: (row: CrudRow) => {
                onEvent?.({
                  type: 'record-open',
                  ...(connectionId === null ? {} : { connectionId }),
                  table: tab.table,
                  recordId: rowIdOf(columns, row),
                });
              },
            }
          : {})}
        cellContext={cellContext}
        density="compact"
      />
      <PaginationFooter
        {...(locale === undefined ? {} : { locale })}
        rangeStart={rangeStart}
        rangeEnd={rangeEnd}
        total={count}
        hasPrev={cursorStack.length > 0}
        hasNext={nextCursor !== null}
        onPrev={() => {
          const previous = cursorStack.at(-1);
          if (previous === undefined) return;
          setCursorStack((stack) => stack.slice(0, -1));
          setCursor(previous);
        }}
        onNext={() => {
          if (nextCursor === null) return;
          setCursorStack((stack) => [...stack, cursor]);
          setCursor(nextCursor);
        }}
        pageSize={pageSize}
        onPageSizeChange={(size) => {
          setPageSize(size);
          setCursor('');
          setCursorStack([]);
        }}
      />
      </div>
      {createDrawer}
    </div>
  );
}

// --- attachments panel --------------------------------------------------------

/**
 * The record's sidecar files.
 *
 * THIS IS THE FIRST CALLER THE MEDIA FAMILY HAS EVER HAD. `UploadDropzone`,
 * `AttachmentList` and `UploadProgressList` shipped in M7 and have sat
 * transport-less since — the dropzone's own docblock says so: "there are no
 * files routes yet, so the host owns the transport; when they land, the
 * dashboard wires `onFiles` to them". They have landed, and this is the wiring.
 *
 * Deleting is soft everywhere in this feature, so the panel offers Undo
 * rather than a confirmation: the file is in the trash for
 * `retention.filesTrashDays` and putting it back is one call. A confirm dialog
 * in front of a reversible action is a dialog nobody reads.
 */
function AttachmentsPanel({
  attachments,
  canAttach,
  maxBytes,
  locale,
  items,
  setItems,
  reload,
  heldIn,
  listError,
}: {
  attachments: PageRecordAttachments;
  canAttach: boolean;
  maxBytes?: number | undefined;
  locale?: string | undefined;
  /** What the record holds, as the page read it (null while it reads): the tab counts it too. */
  items: RecordAttachment[] | null;
  setItems: (update: (current: RecordAttachment[] | null) => RecordAttachment[] | null) => void;
  reload: () => void;
  /** The column of the record that names a file, by the file's id: such a file is changed in that field, not here. */
  heldIn: ReadonlyMap<string, string>;
  /** Why the list could not be read, when it could not. */
  listError: string | null;
}) {
  const t = useMaybeT();
  // Kept in a column of the record, a file is a change to the record; kept beside it, the installation's own data.
  const inColumn = attachments.column !== undefined;
  const addLock = useWriteLock(inColumn ? 'update' : 'create', inColumn ? undefined : null);
  const deleteLock = useWriteLock(inColumn ? 'update' : 'delete', inColumn ? undefined : null);
  const [uploads, setUploads] = useState<{ id: string; name: string; fraction: number }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [undoable, setUndoable] = useState<RecordAttachment | null>(null);

  async function send(file: File): Promise<void> {
    const id = `${file.name}:${String(Date.now())}`;
    setError(null);
    setUploads((current) => [...current, { id, name: file.name, fraction: 0 }]);
    const abort = new AbortController();
    try {
      const uploaded = await attachments.upload({
        file,
        signal: abort.signal,
        onProgress: (fraction) =>
          setUploads((current) => current.map((entry) => (entry.id === id ? { ...entry, fraction } : entry))),
      });
      setItems((current) => [...(current ?? []), uploaded]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setUploads((current) => current.filter((entry) => entry.id !== id));
    }
  }

  return (
    <div className="flex flex-col gap-3" data-part="record-attachments">
      <p className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-body-sm text-fg-muted" data-part="record-attachments-lead">
        <span>{t('ui:templates.record.attachments.lead', 'Files kept with this record.')}</span>
        {attachments.allFilesHref === undefined ? null : (
          <a href={attachments.allFilesHref} className="inline-flex items-center gap-1 font-semibold text-accent underline-offset-2 hover:underline" data-part="record-attachments-all">
            {t('ui:templates.record.attachments.allFiles', 'All files are on the Files page')}
            <ArrowRight aria-hidden className="size-3.5 rtl:-scale-x-100" />
          </a>
        )}
      </p>
      {canAttach && (
        <UploadDropzone
          multiple
          lockedReason={addLock}
          {...(maxBytes === undefined ? {} : { maxSize: maxBytes })}
          {...(locale === undefined ? {} : { locale })}
          onFiles={(files) => {
            for (const file of files) void send(file);
          }}
          onReject={() =>
            setError(
              t('ui:templates.record.attachments.tooLarge', 'That file is larger than this server allows.'),
            )
          }
        />
      )}

      {uploads.length > 0 && (
        // `UploadProgressList` is the widget this family shipped for exactly
        // this and has never had a caller. Its own bar is tone-mapped and
        // token-backed; a hand-rolled one here would be a second progress
        // treatment in the same product.
        <UploadProgressList
          jobs={uploads.map((entry) => ({
            id: entry.id,
            name: entry.name,
            status: 'uploading' as const,
            pct: Math.round(entry.fraction * 100),
          }))}
          {...(locale === undefined ? {} : { locale })}
        />
      )}

      {(error ?? listError) !== null && (
        <p role="alert" className="text-body-sm text-danger" data-part="record-attachments-error">
          {error ?? listError}
        </p>
      )}

      {undoable !== null && attachments.restore !== undefined && (
        <div className="flex items-center gap-2 text-body-sm" data-part="record-attachments-undo">
          <span className="text-fg-muted">
            {t('ui:templates.record.attachments.removed', '{name} was moved to the trash.', {
              name: undoable.filename,
            })}
          </span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              const file = undoable;
              setUndoable(null);
              void attachments.restore?.(file.id).then(reload);
            }}
          >
            {t('ui:action.undo', 'Undo')}
          </Button>
        </div>
      )}

      {items === null ? (
        <Spinner label={t('ui:templates.record.attachments.loading', 'Loading files')} />
      ) : (
        <AttachmentList
          limit={500}
          items={items.map((file) => {
            const column = heldIn.get(file.id);
            return {
              id: file.id,
              name: file.filename,
              size: file.sizeBytes,
              mime: file.mime,
              url: file.contentPath,
              made: file.made,
              // A file a column of the record names is changed in that field: here it has no Delete.
              ...(column === undefined
                ? {}
                : {
                    heldIn: {
                      tag: t('ui:templates.record.attachments.inColumn', 'In {column}', { column }),
                      note: t('ui:templates.record.attachments.inColumnHelp', "Change it in the record's {column} field.", { column }),
                    },
                  }),
            };
          })}
          actions={canAttach ? ['download', 'delete'] : ['download']}
          deleteLock={deleteLock}
          {...(locale === undefined ? {} : { locale })}
          emptyTitle={t('ui:templates.record.attachments.emptyTitle', 'No files yet')}
          emptyBody={t(
            'ui:templates.record.attachments.emptyBody',
            'Files kept with this record appear here.',
          )}
          onDelete={(item) => {
            const file = items.find((entry) => entry.id === item.id);
            if (heldIn.has(item.id)) return;
            setItems((current) => (current ?? []).filter((entry) => entry.id !== item.id));
            if (file !== undefined) setUndoable(file);
            void attachments.remove(item.id).catch((reason: unknown) => {
              setError(reason instanceof Error ? reason.message : String(reason));
              reload();
            });
          }}
        />
      )}
    </div>
  );
}

// --- activity tab ------------------------------------------------------------

const ACTIVITY_TONE: Record<string, string> = {
  'record.create': 'pos',
  'record.update': 'accent',
  'record.delete': 'danger',
  'record.undo': 'warn',
};

function ActivityTab({ feed, locale }: { feed: RecordActivityFeed; locale?: string | undefined }) {
  const t = useMaybeT();
  const [entries, setEntries] = useState<RecordActivityEntry[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    (cursor: string | undefined) => {
      setLoading(true);
      feed
        .list(cursor === undefined ? {} : { cursor })
        .then((page) => {
          setEntries((current) => [...(cursor === undefined ? [] : (current ?? [])), ...page.entries]);
          setNextCursor(page.nextCursor);
          setLoading(false);
        })
        .catch((reason: unknown) => {
          setError(reason instanceof Error ? reason.message : t('ui:state.error', 'Something went wrong'));
          setLoading(false);
        });
    },
    [feed, t],
  );

  useEffect(() => {
    load(undefined);
  }, [load]);

  if (error !== null) {
    return (
      <p role="alert" className="px-1 py-3 text-body-sm text-danger">
        {error}
      </p>
    );
  }
  if (entries === null) {
    return (
      <div className="flex items-center justify-center py-8">
        <Spinner label={t('ui:templates.record.loadingActivity', 'Loading activity')} />
      </div>
    );
  }

  const sentenceFor = (entry: RecordActivityEntry): string => {
    const actor = entry.actorLabel;
    switch (entry.action) {
      case 'record.create':
        return t('ui:templates.record.activity.created', '{actor} created this record', { actor });
      case 'record.update':
        return t('ui:templates.record.activity.updated', '{actor} updated this record', { actor });
      case 'record.delete':
        return t('ui:templates.record.activity.deleted', '{actor} deleted this record', { actor });
      case 'record.undo':
        return t('ui:templates.record.activity.undone', '{actor} undid a change', { actor });
      default:
        return `${actor} · ${entry.action}`;
    }
  };

  const timeline: TimelineEntry[] = entries.map((entry) => ({
    id: entry.id,
    title: sentenceFor(entry),
    ts: new Date(entry.at).toISOString(),
    tone: ACTIVITY_TONE[entry.action] ?? 'neutral',
    ...(entry.changedFields === undefined || entry.changedFields === 0
      ? {}
      : {
          body: t(
            'ui:templates.record.activity.changedFields',
            '{count, plural, one {{n} field changed} other {{n} fields changed}}',
            { count: entry.changedFields, n: String(entry.changedFields) },
          ),
        }),
  }));

  return (
    <div className="flex flex-col gap-2" data-part="record-activity">
      <TimelineVertical
        entries={timeline}
        {...(locale === undefined ? {} : { locale })}
        // D6: honest emptiness — the feed shows what Adminium recorded, which
        // is not a claim that nothing ever happened (bulk writes carry no
        // per-row entity; other tools never audited here at all).
        emptyTitle={t('ui:templates.record.activityEmptyTitle', 'No activity recorded')}
        emptyBody={t(
          'ui:templates.record.activityEmptyBody',
          'Changes made through Adminium will appear here.',
        )}
      />
      {nextCursor !== null && (
        <div className="px-3 pb-2">
          <Button size="sm" variant="secondary" disabled={loading} onClick={() => load(nextCursor)}>
            {t('ui:templates.record.activityLoadOlder', 'Load older activity')}
          </Button>
        </div>
      )}
    </div>
  );
}

// --- the page ----------------------------------------------------------------

/**
 * The row of tabs, one for each related table: more than fit scroll in the row, never the page. A tab keeps its width,
 * and one reached by keyboard is brought into view (a browser leaves one that shows in part). The line under the row is drawn inside it, so that the active tab's
 * own line covers it without reaching out of a box that scrolls; the focus ring is drawn inside a tab for the same reason.
 */
const TAB_ROW =
  'nb-scroll max-w-full overflow-x-auto overflow-y-hidden border-b-0 shadow-[inset_0_-1px_0_var(--border)] ' +
  '[&>*]:mb-0 [&>*]:shrink-0 [&>*]:whitespace-nowrap [&>*]:focus-visible:-outline-offset-2';

// A test's page has no layout and nothing to scroll.
const intoView = (event: { target: Element }): void => (event.target as Partial<Element>).scrollIntoView?.({ block: 'nearest', inline: 'nearest' });

/** A record page: its write controls follow the locks of its own database. */
export function PageRecord(props: PageRecordProps) {
  return (
    <WriteLockScope connectionId={props.source.connectionId}>
      <PageRecordPage {...props} />
    </WriteLockScope>
  );
}

function PageRecordPage({
  api,
  columns,
  source,
  recordId,
  entityName,
  keyField,
  readOnly = false,
  tabs = [],
  related,
  activity,
  canUpdate = true,
  canDelete = true,
  removalReason,
  canUnmask = false,
  relations,
  attachments,
  files,
  canAttach = false,
  maxFileBytes,
  panels,
  hostTabs,
  notice,
  fieldNotes,
  actions,
  onEvent,
  onDeleted,
  onMissing,
  onLoaded,
  locale,
  currency,
  labels,
  fieldFacts,
  stateMoves,
  form,
  formColumns,
  listOptions,
  childFacts,
  testId,
}: PageRecordProps) {
  const t = useMaybeT();
  // One search function for as long as the table is the same: a field's search is not started again by a draw.
  const places = useBoundPlaces(api);
  const queue = useToastQueue();
  const entity = entityName ?? entityFromTable(source.table);

  const [result, setResult] = useState<CrudGetResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [editOpen, setEditOpen] = useState(false);
  /** What the record's file columns name, resolved when the edit dialog opens: a picture field shows its picture. */
  const [editFiles, setEditFiles] = useState<ReadonlyMap<string, ResolvedFile | null>>(() => new Map());
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});
  /**
   * What each link relation points at, with names: the chips this record shows,
   * and the set the edit dialog starts from. Re-read whenever the record is.
   */
  const [linkRead, setLinkRead] = useState<RecordLinks & { read: boolean }>(() => ({ links: {}, unread: new Set(), read: false }));
  const [deleteTarget, setDeleteTarget] = useState<{ references: CrudReferenceCount[]; loaded: boolean } | null>(null);

  useEffect(() => {
    let alive = true;
    setError(null);
    api
      .get(recordId, { include: 'inboundCounts' })
      .then((loaded) => {
        if (alive) setResult(loaded);
      })
      .catch((reason: unknown) => {
        if (!alive) return;
        if (isNotFound(reason)) {
          onMissing?.();
          return;
        }
        setError(reason instanceof Error ? reason.message : t('ui:templates.record.loadError', 'Failed to load the record.'));
      });
    return () => {
      alive = false;
    };
  }, [api, recordId, reloadTick]);

  /*
   * The links, one read per relation, alongside the record's own. A table with
   * no link relation — or a host whose api cannot read them — makes no request
   * at all and renders exactly as it did before link fields existed. A relation
   * this caller cannot read shows nothing rather than breaking the record, and
   * is left out of the edit form: saved as an empty set, it would unlink
   * everything the record has.
   */
  useEffect(() => {
    const readLinks = api.links?.bind(api);
    if (relations === undefined || relations.length === 0 || readLinks === undefined) {
      setLinkRead({ links: {}, unread: new Set(), read: true });
      return;
    }
    let alive = true;
    setLinkRead((current) => ({ ...current, read: false }));
    void readRecordLinks(readLinks, recordId, relations).then((read) => {
      if (alive) setLinkRead({ ...read, read: true });
    });
    return () => {
      alive = false;
    };
  }, [api, recordId, reloadTick, relations]);
  const links = linkRead.links;
  const editRelations = useMemo(() => readRelations(relations, linkRead.unread), [relations, linkRead.unread]);

  const cellContext: CellContext = useMemo(
    () => ({
      onEvent,
      canUnmask,
      connectionId: source.connectionId ?? undefined,
      locale,
      currency,
    }),
    [onEvent, canUnmask, source.connectionId, locale, currency],
  );

  const record = result?.data ?? null;

  /*
   * The edit dialog's form, built as the list's edit builds it (`edit-form.ts`):
   * the same row edits with the same fields, order and words on both pages.
   */
  const editDocument = useMemo(
    () => editFormDocumentOf(form, formColumns, relations, columns),
    [form, formColumns, relations, columns],
  );
  const editColumns = useMemo(() => editableColumnsOf(columns, formColumns), [columns, formColumns]);
  // The lines a line-items field holds, read when Edit is pressed: the dialog opens once they are in.
  const listedChildren = useMemo(() => listedChildFacts(editDocument, childFacts), [editDocument, childFacts]);
  const { children: editChildren, unread: unreadChildren, pending: editChildrenPending } = useEditChildren(editOpen ? record : null, listedChildren, api);
  // A line-items field whose lines could not be read is left out: saved as no lines, it would remove them.
  const editChildFacts = useMemo(() => readChildFacts(listedChildren, unreadChildren), [listedChildren, unreadChildren]);

  // The file columns' values, resolved when the edit dialog opens (one call for the record).
  useEffect(() => {
    if (!editOpen || files === undefined || record === null) return undefined;
    const refs = columns.filter((column) => column.file !== undefined).flatMap((column) => parseRefList(record[column.name]));
    if (refs.length === 0) return undefined;
    let alive = true;
    files
      .resolve(refs)
      .then((resolved) => {
        if (alive) setEditFiles(resolved);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [editOpen, files, record, columns]);
  const counts = result?.inboundCounts ?? [];

  const heroValue = useMemo(() => {
    if (record === null) return null;
    // Key-field highlight — read off the RECORD, not the column specs:
    // `keyField` is generation's chosen display column, and the ~8-column
    // list cap routinely drops it from `config.columns` (a free-text company
    // name never makes the grid) while `api.get` still returns it. Masked or
    // absent values fall through to the drawer's PK fallback — row identity
    // always resolves.
    const keyed = keyField == null ? undefined : record[keyField];
    // A choice column's word for the value ("Lettering"), as its cell shows it, and not the stored value.
    const words = keyField == null ? undefined : columns.find((column) => column.name === keyField)?.enumLabels;
    return keyed !== null && keyed !== undefined && String(keyed) !== ''
      ? (words?.[String(keyed)] ?? String(keyed))
      : displayValueOf(columns, record);
  }, [record, columns, keyField]);

  useEffect(() => {
    if (heroValue !== null) onLoaded?.({ hero: heroValue });
  }, [heroValue, onLoaded]);

  const countFor = (tab: PageRecordTabConfig): number | null => {
    const match = counts.find(
      (count) =>
        count.table === tab.table && (tab.fkColumn === undefined || count.column === tab.fkColumn),
    );
    return match?.count ?? null;
  };

  const writable = !readOnly;
  const showEdit = writable && canUpdate;
  const showDelete = writable && canDelete;

  const handleUpdate = (values: CrudRow, changedLinks?: Record<string, string[]>, children?: Record<string, ChildRow[]>) => {
    setEditErrors({});
    api
      // The record as the page loaded it: the state the person saw, when the save moves it.
      .update(recordId, values, children !== undefined ? (changedLinks ?? {}) : changedLinks, children, record ?? undefined)
      .then((updated) => {
        setEditOpen(false);
        queue.push({
          variant: 'success',
          title: t('ui:templates.crud.toast.saved', 'Changes saved.'),
          ...(updated.undoToken === null
            ? {}
            : {
                action: {
                  label: labels?.undo ?? t('ui:action.undo', 'Undo'),
                  onAction: () => {
                    api
                      .undo(updated.undoToken as string)
                      .then(() => {
                        queue.push({ variant: 'info', title: t('ui:templates.crud.toast.undone', 'Change undone.') });
                        setReloadTick((tick) => tick + 1);
                      })
                      .catch((reason: unknown) => {
                        queue.push({
                          variant: 'error',
                          title: reason instanceof Error ? reason.message : t('ui:templates.crud.toast.undoFailed', 'Undo failed.'),
                        });
                      });
                  },
                },
              }),
        });
        setReloadTick((tick) => tick + 1);
      })
      .catch((reason: unknown) => {
        const fieldErrors =
          typeof reason === 'object' && reason !== null && 'fieldErrors' in reason
            ? (reason as { fieldErrors: Record<string, string> }).fieldErrors
            : null;
        if (fieldErrors !== null) {
          setEditErrors(fieldErrors);
          return;
        }
        queue.push({
          variant: 'error',
          title: reason instanceof Error ? reason.message : t('ui:templates.crud.toast.updateFailed', 'Update failed.'),
        });
      });
  };

  // Why the record goes, for a table that asks: written in the dialog, sent with the delete.
  const [deleteReason, setDeleteReason] = useState('');
  const openDelete = () => {
    setDeleteReason('');
    setDeleteTarget({ references: [], loaded: false });
    api
      .remove(recordId, { dryRun: true })
      .then((preview) => {
        setDeleteTarget((current) =>
          current === null
            ? current
            : { references: isDeletePreview(preview) ? preview.references : [], loaded: true },
        );
      })
      .catch(() => {
        setDeleteTarget((current) => (current === null ? current : { ...current, loaded: true }));
      });
  };

  const confirmDelete = async () => {
    try {
      const removed = await api.remove(recordId, { confirm: true, ...(removalReason === undefined || deleteReason.trim() === '' ? {} : { reason: deleteReason.trim() }) });
      setDeleteTarget(null);
      // The record no longer exists — staying is a 404 with extra
      // steps. The host owns the navigation and the undo toast.
      onDeleted?.(isDeletePreview(removed) ? null : removed.undoToken);
    } catch (reason) {
      queue.push({
        variant: 'error',
        title: reason instanceof Error ? reason.message : t('ui:templates.crud.toast.deleteFailed', 'Delete failed.'),
      });
    }
  };

  /*
   * WHAT THE RECORD HOLDS, read with the record: the Files tab counts it, and
   * the panel lists it. A file one of the record's columns names (its photo)
   * is listed with that column's name and no Delete, because deleting it
   * would trash a picture the column still names: it is changed in its field.
   */
  const [fileItems, setFileItems] = useState<RecordAttachment[] | null>(null);
  const [fileItemsError, setFileItemsError] = useState<string | null>(null);
  const reloadFiles = useCallback(() => {
    if (attachments === null || attachments === undefined) return;
    void attachments
      .list()
      .then((items) => {
        setFileItemsError(null);
        setFileItems(items);
      })
      .catch((reason: unknown) => {
        setFileItemsError(reason instanceof Error ? reason.message : String(reason));
        setFileItems([]);
      });
  }, [attachments]);
  useEffect(() => {
    setFileItems(null);
    reloadFiles();
  }, [reloadFiles, recordId, reloadTick]);
  const [heldKeys, setHeldKeys] = useState<ReadonlyMap<string, ResolvedFile | null>>(() => new Map());
  const heldRefs = useMemo(() => {
    if (record === null) return [] as { ref: string; column: string }[];
    return columns
      .filter((column) => column.name !== attachments?.column)
      .flatMap((column) => parseRefList(typeof record[column.name] === 'string' ? record[column.name] : Array.isArray(record[column.name]) ? JSON.stringify(record[column.name]) : null).map((ref) => ({ ref, column: column.label })));
  }, [record, columns, attachments?.column]);
  // A column that keeps a file by its storage key names it in words only the server can read.
  useEffect(() => {
    const keys = heldRefs.filter((one) => FILE_ID_IN.exec(one.ref) === null).map((one) => one.ref);
    if (files === undefined || keys.length === 0 || fileItems === null || fileItems.length === 0) return undefined;
    let alive = true;
    files
      .resolve(keys)
      .then((resolved) => {
        if (alive) setHeldKeys(resolved);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [files, heldRefs, fileItems]);
  const heldIn = useMemo(() => {
    const out = new Map<string, string>();
    for (const { ref, column } of heldRefs) {
      const id = FILE_ID_IN.exec(ref)?.[0] ?? heldKeys.get(ref)?.id;
      if (id !== undefined && !out.has(id)) out.set(id, column);
    }
    return out;
  }, [heldRefs, heldKeys]);

  if (error !== null) {
    return (
      <EmptyState
        tone="danger"
        title={t('ui:templates.record.loadError', 'Failed to load the record.')}
        body={error}
        actions={
          <Button size="sm" variant="secondary" onClick={() => setReloadTick((tick) => tick + 1)}>
            {t('ui:action.retry', 'Retry')}
          </Button>
        }
      />
    );
  }
  if (record === null) {
    return (
      <div className="flex items-center justify-center py-16">
        <Spinner label={t('ui:templates.common.loadingRecord', 'Loading record')} />
      </div>
    );
  }

  const hero = heroValue ?? displayValueOf(columns, record);
  const statusColumn = columns.find((column) => column.semantic === 'status-workflow' && !column.hidden);
  const stampColumn =
    columns.find((column) => column.semantic === 'updated-at' && !column.hidden) ??
    columns.find((column) => column.semantic === 'created-at' && !column.hidden);

  const visibleColumns = columns.filter((column) => !column.hidden);
  const splitAt = Math.ceil(visibleColumns.length / 2);
  const fieldHalves =
    visibleColumns.length > 6
      ? [visibleColumns.slice(0, splitAt), visibleColumns.slice(splitAt)]
      : [visibleColumns];

  const hasTabs = tabs.length > 0 && related !== undefined;
  const ownTabs = hostTabs ?? [];
  const hasHostTabs = ownTabs.length > 0;
  const hasActivity = activity !== null && activity !== undefined;
  // Absent ⇒ no panel, the same rule `related` and `activity` follow.
  const hasAttachments = attachments !== null && attachments !== undefined;
  const pkValue = pkValueOf(columns, record);

  return (
    <div data-part="page-record" data-testid={testId} className="flex flex-col gap-5">
      {/* Hero — key field + meta chips + actions. */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            <h2 className="min-w-0 truncate text-title text-fg">{hero}</h2>
            {statusColumn !== undefined && (
              <CellValue column={statusColumn} row={record} context={cellContext} />
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-body-sm text-fg-muted">
            <span className="capitalize">{entity}</span>
            <span aria-hidden="true">·</span>
            <MonoText className="text-body-sm">{recordId}</MonoText>
            {stampColumn !== undefined && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  {stampColumn.label}
                  <CellValue column={stampColumn} row={record} context={cellContext} />
                </span>
              </>
            )}
          </div>
        </div>
        {(showEdit || showDelete || (actions !== undefined && actions.length > 0)) && (
          <div className="flex max-w-full shrink-0 flex-wrap items-center gap-1.5">
            {/*
              * Host actions FIRST, then Edit, then Delete — and the order is
              * the point rather than a preference. Delete stays last, where it
              * has always been: a destructive control that moves because an
              * add-on was installed is a control somebody clicks by muscle
              * memory and means to have clicked something else.
              */}
            {actions?.map((action) => (
              <span key={action.id} data-testid={`record-action-${action.id}`}>
                {action.content}
              </span>
            ))}
            {showEdit && (
              <WriteControl action="update">
                <Button size="sm" variant="secondary" iconLeft={<Pencil />} onClick={() => setEditOpen(true)}>
                  {labels?.edit ?? t('ui:action.edit', 'Edit')}
                </Button>
              </WriteControl>
            )}
            {showDelete && (
              <WriteControl action="delete">
                <Button size="sm" variant="destructive" iconLeft={<Trash2 />} onClick={openDelete}>
                  {labels?.delete ?? t('ui:action.delete', 'Delete')}
                </Button>
              </WriteControl>
            )}
          </div>
        )}
      </div>

      {notice === undefined || notice === null || notice === false ? null : (
        <div role="alert" data-part="record-notice" className="mb-4">
          {notice}
        </div>
      )}

      {/* Field grid — two columns at lg, one below. */}
      <div
        data-part="record-fields"
        className={`grid grid-cols-1 gap-x-8 ${fieldHalves.length === 2 ? 'lg:grid-cols-2' : ''}`}
      >
        {fieldHalves.map((half, index) => (
          <DetailKeyValue
            key={index}
            columns={half}
            record={record}
            cellContext={cellContext}
            {...(fieldNotes === undefined ? {} : { notes: fieldNotes })}
          />
        ))}
      </div>

      {/*
        * What this record is LINKED to. Chips rather than a tab: a
        * relation is a property of the record — "this booking's services" —
        * and a tab would file it with the child rows that belong to it.
        */}
      {(relations ?? []).some((relation) => (links[relation.relationId] ?? []).length > 0) && (
        <div className="flex flex-col gap-3" data-part="record-links">
          {(relations ?? []).map((relation) => {
            const rows = links[relation.relationId] ?? [];
            if (rows.length === 0) return null;
            return (
              <div key={relation.relationId} className="flex flex-col gap-1.5">
                <span className="text-caption text-fg-subtle">{relation.label}</span>
                <ul className="flex flex-wrap gap-1.5">
                  {rows.map((row) => (
                    <li key={row.value}>
                      <Tag tone="accent">{row.label ?? row.value}</Tag>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}

      {/* Related-record tabs + Activity. */}
      {(hasTabs || hasHostTabs || hasActivity || hasAttachments) && (
        <Tabs defaultValue={hasTabs ? `tab-0` : hasHostTabs ? `host-${ownTabs[0]!.id}` : hasAttachments ? '__attachments' : '__activity'}>
          <TabsList className={TAB_ROW} onFocus={intoView}>
            {hasTabs &&
              tabs.map((tab, index) => (
                <TabsTrigger
                  key={`${tab.table}:${tab.fkColumn ?? ''}`}
                  value={`tab-${String(index)}`}
                  {...(countFor(tab) === null ? {} : { count: countFor(tab) as number })}
                >
                  {tab.label ?? tab.table.split('.').pop()}
                </TabsTrigger>
              ))}
            {ownTabs.map((tab) => (
              <TabsTrigger key={`host-${tab.id}`} value={`host-${tab.id}`} {...(tab.count === undefined ? {} : { count: tab.count })}>
                {tab.label}
              </TabsTrigger>
            ))}
            {hasAttachments && (
              <TabsTrigger value="__attachments" {...(fileItems === null ? {} : { count: fileItems.length })}>
                {labels?.attachmentsTab ?? t('ui:templates.record.attachmentsTab', 'Files')}
              </TabsTrigger>
            )}
            {hasActivity && (
              <TabsTrigger value="__activity">
                {labels?.activityTab ?? t('ui:templates.record.activityTab', 'Activity')}
              </TabsTrigger>
            )}
          </TabsList>
          {hasTabs &&
            tabs.map((tab, index) => (
              <TabsContent key={`${tab.table}:${tab.fkColumn ?? ''}`} value={`tab-${String(index)}`}>
                <RelatedRecordsTab
                  tab={tab}
                  related={related}
                  pkValue={pkValue}
                  count={countFor(tab)}
                  connectionId={source.connectionId}
                  writable={writable}
                  onCreated={() => {
                    // A child was born — the pill counts (and the record's
                    // inbound-reference chip) refresh through the same reload
                    // the edit flow uses.
                    setReloadTick((tick) => tick + 1);
                  }}
                  onEvent={onEvent}
                  cellContext={cellContext}
                  {...(locale === undefined ? {} : { locale })}
                />
              </TabsContent>
            ))}
          {ownTabs.map((tab) => (
            <TabsContent key={`host-${tab.id}`} value={`host-${tab.id}`}>
              {tab.content}
            </TabsContent>
          ))}
          {hasAttachments && (
            <TabsContent value="__attachments">
              <AttachmentsPanel
                attachments={attachments}
                // NOT `writable && canAttach`. A read-only SOURCE is exactly the
                // case the sidecar exists for: the row cannot be edited and a
                // file still can be attached beside it. The
                // server already says so — `routes/pages/index.ts` computes
                // `canAttach` from the table's `:update` grant and deliberately
                // does NOT derive it from `canUpdate`, "or it would hide the
                // panel on exactly the connections it exists for". ANDing
                // `writable` back in here undid that on every page the engine
                // stamps `readOnly` (every `read-only-analytics` intent).
                canAttach={canAttach}
                {...(maxFileBytes === undefined ? {} : { maxBytes: maxFileBytes })}
                {...(locale === undefined ? {} : { locale })}
                items={fileItems}
                setItems={setFileItems}
                reload={reloadFiles}
                heldIn={heldIn}
                listError={fileItemsError}
              />
            </TabsContent>
          )}
          {hasActivity && (
            <TabsContent value="__activity">
              <ActivityTab feed={activity} {...(locale === undefined ? {} : { locale })} />
            </TabsContent>
          )}
        </Tabs>
      )}

      {/*
        * HOST-SUPPLIED PANELS.
        *
        * BELOW the tabs rather than inside them, and that is the decision worth
        * recording. A tab hides its contents until somebody clicks it, and the
        * first thing a host wants here is "which documents exist for this row"
        * — a fact somebody should see without hunting for it. It is also the
        * honest place for content this component knows nothing about: a tab
        * strip is a navigation model, and adding an unknown number of unknown
        * tabs to one turns a stable row of three into a scrolling list.
        */}
      {panels !== undefined && panels.length > 0 && (
        <div className="flex flex-col gap-4" data-testid="record-host-panels">
          {panels.map((panel) =>
            panel.ownHeading === true ? (
              <div key={panel.id} data-testid={`record-panel-${panel.id}`}>
                {panel.content}
              </div>
            ) : (
              <section key={panel.id} data-testid={`record-panel-${panel.id}`}>
                <h2 className="mb-2 text-sm font-medium text-fg-muted">{panel.title}</h2>
                {panel.content}
              </section>
            ),
          )}
        </div>
      )}

      {/* Edit — the same dialog as every other form in the product. */}
      {showEdit && (
        <RecordFormDialog
          open={editOpen && !editChildrenPending && linkRead.read}
          onOpenChange={(open) => !open && setEditOpen(false)}
          mode="edit"
          entity={entity}
          tableName={plainTableName(source.table)}
          formId="page-record-edit-form"
          document={editDocument}
          columns={editColumns}
          {...(editRelations === undefined ? {} : { relations: editRelations, initialLinks: links })}
          {...(editChildFacts === undefined ? {} : { childFacts: editChildFacts })}
          {...(editChildren === undefined ? {} : { initialChildren: editChildren })}
          initialValues={record}
          recordId={recordId}
          errors={editErrors}
          {...(files === undefined ? {} : { uploadFile: files.upload, files: editFiles })}
          {...(files?.choose === undefined ? {} : { chooseFile: files.choose })}
          {...(files?.maxBytes === undefined ? {} : { maxFileBytes: files.maxBytes })}
          lookup={api.lookup?.bind(api)}
          availability={api.availability?.bind(api)}
          places={places}
          {...(fieldFacts === undefined ? {} : { facts: fieldFacts })}
          {...(stateMoves === undefined ? {} : { stateMoves })}
          {...(listOptions === undefined ? {} : { listOptions })}
          {...(currency === undefined ? {} : { currency })}
          {...(locale === undefined ? {} : { locale })}
          onSubmit={handleUpdate}
          {...(labels?.close === undefined ? {} : { labels: { close: labels.close } })}
        />
      )}

      {/* Cascade-aware type-to-confirm delete — same flow as the list. */}
      {showDelete && (
        <ConfirmModal
          open={deleteTarget !== null}
          onOpenChange={(open) => !open && setDeleteTarget(null)}
          title={t('ui:templates.crud.deleteTitle', 'Delete {entity}', { entity })}
          body={
            deleteTarget === null ? null : !deleteTarget.loaded ? (
              t('ui:templates.crud.deletePreflight', 'Checking references…')
            ) : deleteTarget.references.length === 0 ? (
              t('ui:templates.crud.deleteNoReferences', 'This row has no inbound references.')
            ) : (
              <DeleteConsequences references={deleteTarget.references} />
            )
          }
          confirmWord={displayValueOf(columns, record)}
          promptLabel={confirmPromptFor(t, displayValueOf(columns, record))}
          {...(removalReason === undefined
            ? {}
            : {
                reason: {
                  label:
                    removalReason === 'required'
                      ? t('ui:templates.crud.deleteReason', 'Why is it removed?')
                      : t('ui:templates.crud.deleteReasonOptional', 'Why is it removed? (optional)'),
                  required: removalReason === 'required',
                  value: deleteReason,
                  onChange: setDeleteReason,
                  maxLength: DELETE_REASON_MAX,
                },
              })}
          confirmLabel={t('ui:action.delete', 'Delete')}
          cancelLabel={t('ui:action.cancel', 'Cancel')}
          closeLabel={labels?.close ?? t('ui:action.close', 'Close')}
          onConfirm={confirmDelete}
        />
      )}

      <ToastStack
        {...queue.stackProps}
        aria-live="polite"
        dismissLabel={labels?.dismiss ?? t('ui:widgets.feeds.toastStack.dismissLabel', 'Dismiss')}
      />
      {counts.length > 0 && (
        <p className="text-caption text-fg-subtle">
          <Badge tone="info">{counts.reduce((sum, reference) => sum + reference.count, 0)}</Badge>{' '}
          {t('ui:templates.crud.detail.inboundReferences', 'inbound references')}
        </p>
      )}
    </div>
  );
}

function pkValueOf(columns: readonly GridColumnSpec[], record: CrudRow): unknown {
  const pk = columns.find((column) => column.primaryKey);
  return pk === undefined ? null : record[pk.name];
}

/**
 * 'Type {value} to confirm' with the value spliced in as MonoText — the same
 * sentinel splice PageCrud uses (rich text through an ICU arg seam).
 */
function confirmPromptFor(t: ReturnType<typeof useMaybeT>, value: string) {
  const [before = '', after = ''] = t('ui:templates.crud.confirmPrompt', 'Type {value} to confirm', {
    value: '\u0000',
  }).split('\u0000');
  return (
    <>
      {before}
      <MonoText>{value}</MonoText>
      {after}
    </>
  );
}
