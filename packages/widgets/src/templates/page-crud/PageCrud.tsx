// SPDX-License-Identifier: MIT
import {
  Alert,
  Button,
  ConfirmModal,
  Drawer,
  DrawerBody,
  DrawerHeader,
  EmptyState,
  IconButton,
  KeyValueList,
  KeyValueRow,
  MonoText,
  SearchInput,
  Spinner,
  ToastStack,
  useToastQueue,
} from '@adminium/ui';
import { getFormatters } from '@adminium/i18n';
import { entityFromTable, plainTableName } from '../../lib/names.js';
import { useMaybeT } from '../../lib/i18n.js';
import { useBoundPlaces } from './controls/use-bound-places.js';
import { ArrowUpRight, Eye, Plus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { RecordDetail } from './RecordDetail.js';
import { parseRefList } from '../../page-config/file-refs.js';
import type { FileFieldUpload } from './FileField.js';
import type { PictureChooser } from '../../pictures/PictureField.js';
import { RecordForm, type ChildFacts, type StateMovesFact } from './RecordForm.js';
import { RecordFormDialog } from './RecordFormDialog.js';
import { editableColumnsOf, editFormDocumentOf, listedChildFacts, readChildFacts, readRelations, useEditChildren, useEditLinks } from './edit-form.js';
import {
  filterControlFor,
  type CrudFilterField,
  type CrudFormConfig,
  type FormColumnFact,
  type FormRelationFact,
} from '../../page-config/index.js';
import { FilterBar, ReferenceFilterPicker, type FilterSpec } from './filters/FilterBar.js';
import { LinkFilterChips, type PageCrudLinkFilter } from './filters/LinkFilterChips.js';
import { optionsForColumn, withFactChoices } from './field-mapping.js';
import type { ColumnFacts, ListOptionsResolver } from './field-mapping.js';
import { fieldMessagesOf } from './field-issues.js';
import { DELETE_REASON_MAX, isDeletePreview, PageSettingsChangedError } from './crud-api.js';
import { isPictureBlock } from '../../page-config/picture-kinds.js';
import type {
  CrudApi,
  CrudExportFormat,
  CrudFilterCondition,
  CrudListParams,
  CrudReferenceCount,
  CrudRow,
  CrudSort,
} from './crud-api.js';
import { BulkActionToolbar } from '../../families/tables/BulkActionToolbar.js';
import { DataGrid } from '../../families/tables/DataGrid.js';
import { PaginationFooter } from '../../families/tables/PaginationFooter.js';
import type { CellContext, ResolvedFile } from '../../families/tables/cells.js';
import { displayValueOf, gridColumnSpecSchema, rowIdOf } from '../../families/tables/column-spec.js';
import type { GridColumnSpec } from '../../families/tables/column-spec.js';
import type { WidgetEvent } from '../../registry/types.js';
import { describeDataError } from '../../lib/data-error.js';
import { WriteControl, WriteLockScope, type WriteAction } from '../../lib/write-lock.js';

/**
 * `page-crud` — the per-table resource template (annex): toolbar (search +
 * filter chips + "New row" — DB framing) that morphs into
 * `bulk-action-toolbar` on selection (CSV export + cascade delete),
 * type-aware `data-grid` over the CRUD API, keyset `pagination-footer`,
 * the designed create/edit dialog (`RecordFormDialog`),
 * references-preflight type-to-confirm cascade delete, and undo toasts on
 * every mutation.
 *
 * ROW SEMANTICS: a row is a LINK — click/Enter emit `record-open` and the
 * host navigates to the record PAGE (`/p/$slug/r/$recordId`, rendered by
 * `page-record`). The old route-controlled detail drawer survives as an
 * ephemeral PEEK behind the eye action in the row-actions column: plain
 * component state, no URL write, and an "Open page" affordance in its header
 * so the peek is a step toward the page, never a dead end.
 *
 * All data access flows through the injected `CrudApi` — the dashboard
 * interpreter implements it against `/api/v1/data/:connectionId/:table`; the
 * host owns all navigation through the `record-open` events.
 */

export const PAGE_CRUD_TEMPLATE_ID = 'page-crud';

/**
 * The format the selection bar's Export produces. One button, one format:
 * `bulk-action-toolbar` renders flat buttons with nowhere to put a chooser,
 * and CSV is the interchange default every consumer of an admin export
 * expects. JSON-lines stays reachable through `CrudApi.export` and the Data
 * exports page; `xlsx` is a server 422 (see `lib/export.ts`).
 */
const BULK_EXPORT_FORMAT: CrudExportFormat = 'csv';

export interface PageCrudLabels {
  /** Header CTA — DB framing ("New row"). */
  newRow?: string | undefined;
  /** Create-modal title — domain framing ("Add customer"). */
  createTitle?: string | undefined;
  createSubmit?: string | undefined;
  searchPlaceholder?: string | undefined;
  deleteAction?: string | undefined;
  /** Bulk export of the selection (CSV — see `BULK_EXPORT_FORMAT`). */
  exportAction?: string | undefined;
  dismiss?: string | undefined;
  undo?: string | undefined;
  editTitle?: string | undefined;
  close?: string | undefined;
  /** Accessible name of the row's eye action. */
  peek?: string | undefined;
}

/**
 * The saved-view-relevant slice of the toolbar query state. The host
 * serializes this into `adminium_views.config` and restores it via the initial
 * props (`initialSearch`/`defaultSort`/`initialFilters`/`pageSize`) on
 * remount.
 */
export interface PageCrudGridState {
  search: string;
  sort: CrudSort | null;
  filters: CrudFilterCondition[];
  pageSize: number;
}

export interface PageCrudProps {
  api: CrudApi;
  /**
   * THE TABLE AS ONE RECORD — a settings page (`page-settings` bound to a
   * table). The page opens straight on its row's form, with Save, and has no
   * list, search, New or Delete: a table of an app's settings holds one row,
   * and a list of one row asked the person to find the record they came to
   * edit. With no row yet, the form makes the first one. With more than one,
   * it edits the first and says the others are not read.
   */
  oneRecord?: boolean | undefined;
  columns: readonly GridColumnSpec[];
  /** Page scope (envelope `source`) — events carry it. */
  source: { connectionId: string | null; table: string };
  /** Singular entity noun for domain framing ("customer"). */
  entityName?: string | undefined;
  /**
   * What a person calls the table as a whole ("Categories") — searched, named
   * when it is empty, and in the form's subtitle. Absent, the table's own name.
   */
  tableLabel?: string | undefined;
  pageSize?: number | undefined;
  defaultSort?: CrudSort | null | undefined;
  /** Seeded filter conditions (chips scaffold). */
  initialFilters?: readonly CrudFilterCondition[] | undefined;
  /** Seeded toolbar search text (saved-view restore). */
  initialSearch?: string | undefined;
  /** Rendered at the start of the toolbar — e.g. the saved-views switcher. */
  toolbarAccessory?: ReactNode | undefined;
  /** Notified whenever the saved-view-relevant query state changes. */
  onGridStateChange?: ((state: PageCrudGridState) => void) | undefined;
  /** Notified with the keys of the ticked rows whenever the selection changes. */
  onSelectionChange?: ((ids: readonly string[]) => void) | undefined;
  /** Notified with how many rows the list counts under its search and filters (null while it does not know). */
  onTotalChange?: ((total: number | null) => void) | undefined;
  canCreate?: boolean | undefined;
  canUpdate?: boolean | undefined;
  canDelete?: boolean | undefined;
  /**
   * A removal of one of the table's rows asks WHY (`table.removal.reason`):
   * the delete dialogs (one row, and the bulk one) ask too, `required` holding
   * the button until something is written. Absent: they ask nothing.
   */
  removalReason?: 'optional' | 'required' | undefined;
  /** Caller may reveal PII cells (server sends them unmasked). */
  canUnmask?: boolean | undefined;
  /**
   * The source table as the server sees it RIGHT NOW (`columnFacts` on the
   * page reply): who fills each column and which ones the form has to ask
   * for. Absent ⇒ the stored spec decides, exactly as before.
   */
  columnFacts?: ColumnFacts | undefined;
  /**
   * Resolves a `column.options` rule that names a LIST into the answers it
   * holds, in the reader's own language. The host owns it because
   * the host is what knows the reader.
   */
  listOptions?: ListOptionsResolver | undefined;
  /**
   * The link relations this table can write through (`columnFacts.relations`).
   * Absent ⇒ a form of columns only, which is every form that predates them.
   */
  formRelations?: readonly FormRelationFact[] | undefined;
  /**
   * The tables this one can hold a LIST of rows from, by relation id — an
   * invoice's lines. Absent ⇒ a `child-rows` field renders nothing, the same
   * degradation every other fact-dependent control follows.
   */
  childFacts?: Readonly<Record<string, ChildFacts>> | undefined;
  /**
   * The filters this page offers: the ones an admin defined, else the two the
   * table derives. Absent ⇒ no bar at all, which is what every page
   * rendered before filters existed.
   */
  filterFields?: readonly CrudFilterField[] | undefined;
  /**
   * The same block UNKEYED and whole, in table order.
   *
   * `columnFacts` answers "what does the server say about this column", which
   * is all the flat form needed because it rendered `config.columns[]`. The
   * form document needs the columns themselves — including the ones the grid's
   * eight-column cap never listed, which a form has to be able to set.
   */
  formColumns?: readonly FormColumnFact[] | undefined;
  /** The table's states: a row's edit offers only the moves they allow from its state. */
  stateMoves?: StateMovesFact | undefined;
  /**
   * The page's own `config.form` block, already parsed by the host (the binding
   * parses `config.labels` the same way). `null` — the norm — means nobody has
   * designed a form and the document is derived from `formColumns`.
   */
  form?: CrudFormConfig | null | undefined;
  /** Host event sink: row click/Enter and FK chips emit `record-open` here
   * (the host navigates to the record page), drill-through, mutate. */
  onEvent?: ((event: WidgetEvent) => void) | undefined;
  locale?: string | undefined;
  currency?: string | undefined;
  labels?: PageCrudLabels | undefined;
  /** Who is signed in — a form field may start as them (`initial: current-user`). */
  currentUser?: { id: string; name: string } | undefined;
  /**
   * The file adapter. Absent ⇒ every `file` column renders exactly as it
   * did before its block existed: a link in the grid, a `url` input in the
   * form. This package has no transport of its own, so this is the whole of
   * what a host must supply.
   */
  files?: PageCrudFiles | undefined;
  testId?: string | undefined;
  /**
   * EXTRA ROW ACTIONS, beside Peek.
   *
   * A PASS-THROUGH and nothing more: the host decides what the action is,
   * this component decides where it sits. `PageCrud` does not know what a
   * document is and should not — a second consumer would otherwise mean a
   * second prop with the same shape and a different name.
   *
   * ABSENT ⇒ the row ends where it always did.
   */
  rowActions?: ((row: Record<string, unknown>) => ReactNode) | undefined;
  /**
   * EXTRA BULK ACTIONS, after Export and before Delete (a project's own
   * actions). A pass-through like {@link PageCrudProps.rowActions}: the host
   * decides what they do, this component only places them.
   *
   * ABSENT ⇒ the bulk bar is what it always was.
   */
  bulkActions?: readonly PageCrudBulkAction[] | undefined;
  /**
   * THE FILTERS A LINK OPENED THIS LIST WITH (`?f.<column>=<op>:<value>`),
   * as the host's server worked them out. The host narrows every read of
   * `api` by them; this draws them as chips so a narrowed list never looks
   * like the whole table, and treats "nothing matches" as a filtered result.
   *
   * ABSENT or empty ⇒ the toolbar is what it always was.
   */
  linkFilters?: readonly PageCrudLinkFilter[] | undefined;
  /** Drop one link filter (by position). Required for the chips to render. */
  onRemoveLinkFilter?: ((index: number) => void) | undefined;
  /** Drop them all — the empty result's "Clear filters" also clears these. */
  onClearLinkFilters?: (() => void) | undefined;
}

/** One host bulk action. */
export interface PageCrudBulkAction {
  key: string;
  /** Already translated by the host. */
  label: string;
  disabled?: boolean | undefined;
  /** The write it makes (none for one that only reads): locked with the reason while a write lock holds it. */
  write?: WriteAction | undefined;
  /** Called with the selected row ids. */
  run: (ids: readonly string[]) => void;
}

/** Host bulk-action keys, kept apart from the bar's own `export` and `delete`. */
const HOST_BULK_PREFIX = 'host:';

/** The host's file transport for one crud page. */
export interface PageCrudFiles {
  /**
   * Resolve the file references on a page of rows — ONE call per page, not one
   * per row. Keys are the stored values; an unrecognised or unreadable value
   * maps to `null` and renders as today's link.
   */
  resolve(refs: readonly string[]): Promise<ReadonlyMap<string, ResolvedFile | null>>;
  upload: FileFieldUpload;
  /**
   * Choosing a picture the workspace already has, for a picture column: the
   * lists to choose from and the copy each choice makes. Absent ⇒ a picture
   * column offers upload only.
   */
  choose?: PictureChooser | undefined;
  /** The workspace cap, so the form can refuse before a request starts. */
  maxBytes?: number | undefined;
  /** Above this an image column shows a chip rather than a preview. */
  thumbnailMaxBytes?: number | undefined;
}

/** Debounce for the toolbar search → `q` param. */
export const SEARCH_DEBOUNCE_MS = 250;

interface ListState {
  rows: CrudRow[];
  nextCursor: string | null;
  loading: boolean;
  /**
   * The REJECTION, not its message.
   *
   * This was a flattened string, which threw away the server's error code
   * before anything could read it — so a connection an operator had paused
   * (meta wave 0019) rendered as "Query failed" under a Retry button that
   * could never work. `describeDataError` needs the object.
   */
  error: unknown;
}

interface DeleteTarget {
  record: CrudRow;
  references: CrudReferenceCount[];
  /** null while the preflight is in flight. */
  loaded: boolean;
}

/** A table page: its write controls follow the locks of its own database. */
export function PageCrud(props: PageCrudProps) {
  return (
    <WriteLockScope connectionId={props.source.connectionId}>
      <PageCrudPage {...props} />
    </WriteLockScope>
  );
}

function PageCrudPage({
  api,
  oneRecord = false,
  columns,
  source,
  entityName,
  tableLabel,
  pageSize: initialPageSize = 50,
  defaultSort = null,
  initialFilters = [],
  initialSearch = '',
  toolbarAccessory,
  onGridStateChange,
  onSelectionChange,
  onTotalChange,
  canCreate = true,
  canUpdate = true,
  canDelete = true,
  removalReason,
  canUnmask = false,
  columnFacts,
  listOptions,
  formRelations,
  childFacts,
  filterFields,
  formColumns,
  stateMoves,
  form,
  files,
  onEvent,
  locale,
  currentUser,
  currency,
  rowActions,
  bulkActions,
  labels,
  testId,
  linkFilters = [],
  onRemoveLinkFilter,
  onClearLinkFilters,
}: PageCrudProps) {
  const entity = entityName ?? entityFromTable(source.table);
  const tableName = tableLabel ?? plainTableName(source.table);
  // A link's filter narrows the list as much as the toolbar's own do.
  const linkNarrowed = linkFilters.some((filter) => filter.status === 'applied');
  /** A column's name and value words, for the link's chips. */
  const describeColumn = useCallback(
    (name: string) => {
      const spec = columns.find((column) => column.name === name);
      // A column the grid does not list (the link may filter on any of the
      // table's) is named as the form names it, else by itself.
      const fact = formColumns?.find((column) => column.spec.name === name)?.spec as { label?: unknown } | undefined;
      const label = spec?.label ?? (typeof fact?.label === 'string' ? fact.label : name);
      return { label, valueLabel: (value: string) => spec?.enumLabels?.[value] ?? value };
    },
    [columns, formColumns],
  );
  const queue = useToastQueue();
  const t = useMaybeT();
  // One search function for as long as the table is the same: a field's search is not started again by a draw.
  const places = useBoundPlaces(api);

  // --- query state -----------------------------------------------------------
  const [search, setSearch] = useState(initialSearch);
  const [q, setQ] = useState(initialSearch);
  const [sort, setSort] = useState<CrudSort | null>(defaultSort);
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [filters, setFilters] = useState<readonly CrudFilterCondition[]>(initialFilters);
  /** Keyset history: cursors of the pages before the current one ('' = first). */
  const [cursorStack, setCursorStack] = useState<string[]>([]);
  const [cursor, setCursor] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  // --- data ------------------------------------------------------------------
  const [list, setList] = useState<ListState>({ rows: [], nextCursor: null, loading: true, error: null });
  const [total, setTotal] = useState<number | null>(null);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  /**
   * THE SELECTED ROWS THEMSELVES, kept because the selection outlives the page
   * it was made on. Paging forward replaces `list.rows`, and the browser-side
   * export used to filter that array by the selected ids — so selecting on page
   * one, paging forward, selecting again and exporting silently wrote a file
   * with only the second page's rows in it. Nothing said so; the file just had
   * fewer rows than the toolbar's count.
   *
   * A row must be ON SCREEN to be selected, which is what makes the snapshot
   * fillable at all — and what decides where each half of it is maintained:
   * membership on selection, removal on state, freshness on the list. Held in a
   * ref rather than state because nothing renders from it — writing it during
   * render would be a second source of truth for the same selection.
   */
  const selectedRows = useRef(new Map<string, CrudRow>());

  /**
   * Membership is captured HERE, in the handler, from the rows the grid was
   * rendering when the click happened — not in an effect keyed on `list.rows`.
   * An effect can only add rows that are loaded when it runs, so it made
   * membership depend on effect ordering against the list, which is the same
   * class of bug as the one this snapshot exists to fix. The handler cannot
   * miss: the row was on screen, or it could not have been clicked.
   */
  const changeSelection = useCallback(
    (next: ReadonlySet<string>) => {
      const snapshot = selectedRows.current;
      for (const row of list.rows) {
        const id = rowIdOf(columns, row);
        if (next.has(id)) snapshot.set(id, row);
      }
      setSelected(next);
    },
    [columns, list.rows],
  );

  // REMOVAL is derived from state instead, because several paths drop a
  // selection without going through the grid at all — Clear, bulk delete, and
  // the single-row delete. Deriving it means none of them can forget.
  useEffect(() => {
    const snapshot = selectedRows.current;
    for (const id of snapshot.keys()) if (!selected.has(id)) snapshot.delete(id);
  }, [selected]);

  // FRESHNESS, and nothing else: a row that is already in the snapshot takes
  // the newer copy when the list reloads, so an edited row exports what it
  // says on screen. This cannot add or drop membership.
  useEffect(() => {
    const snapshot = selectedRows.current;
    for (const row of list.rows) {
      const id = rowIdOf(columns, row);
      if (snapshot.has(id)) snapshot.set(id, row);
    }
  }, [columns, list.rows]);

  /** What narrows the rows: the search and the filters. The list and its count are asked with the same. */
  const narrowing = useMemo<Pick<CrudListParams, 'q' | 'where'>>(
    () => ({
      ...(q === '' ? {} : { q }),
      ...(filters.length === 0 ? {} : { where: filters.length === 1 ? (filters[0] as CrudFilterCondition) : { and: [...filters] } }),
    }),
    [q, filters],
  );

  const listParams = useMemo<CrudListParams>(
    () => ({
      limit: pageSize,
      cursor,
      ...narrowing,
      ...(sort === null ? {} : { order: [sort] }),
    }),
    [pageSize, cursor, narrowing, sort],
  );

  /**
   * Debounced search → q, AND ONLY WHEN THERE IS SOMETHING TO DEBOUNCE.
   *
   * Without the guard this effect also runs on mount, and 250ms later it fired
   * `setCursor('')` on a table nobody had searched — snapping the grid back to
   * page one under anyone who had paged forward inside that window, and
   * unmounting the rows they were looking at. Rare by hand, reliable on a busy
   * machine where the timer lands late: it is what made the cross-page export
   * test fail one run in three, by detaching the checkbox mid-click.
   *
   * `search === q` is exactly "the live query already says this" — true on
   * mount, and true again the moment the timer below has fired, which is what
   * keeps this from re-arming itself.
   */
  useEffect(() => {
    if (search === q) return;
    const timer = setTimeout(() => {
      setQ(search);
      setCursor('');
      setCursorStack([]);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search, q]);

  // Report the saved-view-relevant query state so the host can persist a view
  // from the current grid. Pagination cursor is intentionally excluded
  // — a view restores a query, not a scroll position.
  useEffect(() => {
    onGridStateChange?.({ search, sort, filters: [...filters], pageSize });
  }, [onGridStateChange, search, sort, filters, pageSize]);

  // Main list load (keyset mode).
  useEffect(() => {
    let alive = true;
    setList((current) => ({ ...current, loading: true, error: null }));
    api
      .list(listParams)
      .then((result) => {
        if (!alive) return;
        setList({ rows: result.data, nextCursor: result.cursor?.next ?? null, loading: false, error: null });
      })
      .catch((reason: unknown) => {
        if (!alive) return;
        setList({ rows: [], nextCursor: null, loading: false, error: reason });
      });
    return () => {
      alive = false;
    };
  }, [api, listParams, reloadTick]);

  // Count probe — keyset replies carry no total, so the footer's
  // "of 8,402" and the unique-check microcopy come from one estimated count.
  // It counts the rows the list shows: a total of the whole table under a
  // filtered grid reads "of 800" beside 76 rows.
  useEffect(() => {
    let alive = true;
    api
      .list({ limit: 1, offset: 0, count: 'estimated', ...narrowing })
      .then((result) => {
        if (alive) setTotal(result.page?.total ?? null);
      })
      .catch(() => {
        if (alive) setTotal(null);
      });
    return () => {
      alive = false;
    };
  }, [api, narrowing, reloadTick]);

  const refetch = useCallback(() => {
    setReloadTick((tick) => tick + 1);
  }, []);

  /**
   * The error panel's contents, or null while the list is fine.
   *
   * Split out because a PAUSED connection is not a failed query: it gets its
   * own title, a calmer tone and no Retry (`lib/data-error.ts`).
   */
  const listError =
    list.error == null
      ? null
      : describeDataError(
          list.error,
          t('ui:templates.crud.queryFailed', 'Query failed'),
          t('ui:templates.common.connectionPaused', 'This connection is paused'),
        );

  // --- peek ----------------------------------------------------------
  // EPHEMERAL local state, deliberately: the record URL now means the record
  // PAGE, so the peek writes nothing to the URL — closing it leaves search,
  // sort, filters and pagination exactly as they were.
  const [peekId, setPeekId] = useState<string | null>(null);

  /** Row click/Enter → the host navigates to the record page. */
  const openRecordPage = useCallback(
    (recordId: string) => {
      onEvent?.({
        type: 'record-open',
        ...(source.connectionId === null ? {} : { connectionId: source.connectionId }),
        table: source.table,
        recordId,
      });
    },
    [onEvent, source.connectionId, source.table],
  );

  // --- create ----------------------------------------------------------------
  const [createOpen, setCreateOpen] = useState(false);
  const [createErrors, setCreateErrors] = useState<Record<string, string>>({});
  /** A refusal of the whole form, said at its top: the page's settings changed while it was open. */
  const [formAlert, setFormAlert] = useState<string | null>(null);

  // --- edit ------------------------------------------------------------------
  const [editRecord, setEditRecord] = useState<CrudRow | null>(null);
  /**
   * The links the record being edited already has, per relation, with their
   * names — read when the dialog opens, so the chips say what they point at
   * instead of showing raw keys, and so a save that touches nothing else
   * replaces each set with itself.
   */
  /**
   * The child rows each line-items relation already holds, read when the edit
   * dialog opens. A create has none — there is no parent to hold any.
   */
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});

  // --- delete ----------------------------------------------------------------
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [bulkDeleteIds, setBulkDeleteIds] = useState<readonly string[] | null>(null);
  // Why the row (or the rows) go, for a table that asks: written in the dialog, sent with the delete, emptied with each new one.
  const [deleteReason, setDeleteReason] = useState('');
  const reasonSent = (): { reason?: string } => (removalReason === undefined || deleteReason.trim() === '' ? {} : { reason: deleteReason.trim() });
  const reasonBox =
    removalReason === undefined
      ? undefined
      : {
          label:
            removalReason === 'required'
              ? t('ui:templates.crud.deleteReason', 'Why is it removed?')
              : t('ui:templates.crud.deleteReasonOptional', 'Why is it removed? (optional)'),
          required: removalReason === 'required',
          value: deleteReason,
          onChange: setDeleteReason,
          maxLength: DELETE_REASON_MAX,
        };

  // --- export ----------------------------------------------------------------
  const [exporting, setExporting] = useState(false);

  /**
   * Resolved file references for the rows currently on screen.
   *
   * ONE request per page of rows. The effect keys on the row identities rather
   * than on the rows themselves so a re-render that did not change the data
   * does not re-ask; a page with no `file` column never asks at all, which is
   * what keeps this free for every table that has none.
   */
  const [resolvedFiles, setResolvedFiles] = useState<ReadonlyMap<string, ResolvedFile | null>>(
    () => new Map(),
  );
  const fileColumns = useMemo(() => columns.filter((column) => column.file !== undefined), [columns]);
  const fileRefs = useMemo(() => {
    if (fileColumns.length === 0) return [];
    const seen = new Set<string>();
    for (const row of list.rows) {
      for (const column of fileColumns) {
        // `parseRefList` for BOTH shapes: a single-value column is a
        // list of one, so the batch is built the same way whether or not the
        // column is `multiple`. Resolving the raw value of a list column would
        // ask the server about the JSON array itself, which names nothing.
        for (const ref of parseRefList(row[column.name])) seen.add(ref);
      }
    }
    return [...seen];
  }, [list.rows, fileColumns]);
  const fileRefsKey = fileRefs.join('\u0000');

  useEffect(() => {
    if (files === undefined || fileRefs.length === 0) {
      setResolvedFiles(new Map());
      return;
    }
    let live = true;
    void files
      .resolve(fileRefs)
      .then((resolved) => {
        if (live) setResolvedFiles(resolved);
      })
      .catch(() => {
        // A failed resolve is not a failed page: every value falls back to the
        // link it rendered before, which is exactly what an unresolved value
        // means anyway.
        if (live) setResolvedFiles(new Map());
      });
    return () => {
      live = false;
    };
    // Keyed on `fileRefsKey` — the ref SET — rather than on `fileRefs`, whose
    // array identity changes on every render and would re-ask per keystroke.
  }, [files, fileRefsKey, fileRefs]);

  // The page's picture columns: an avatar beside one of this table's own values shows the row's picture.
  const pictureColumns = useMemo(() => columns.filter((column) => isPictureBlock(column.file)).map((column) => column.name), [columns]);
  const cellContext: CellContext = useMemo(
    () => ({
      onEvent,
      canUnmask,
      connectionId: source.connectionId ?? undefined,
      locale,
      currency,
      files: resolvedFiles,
      pictureColumns,
      ...(files?.thumbnailMaxBytes === undefined ? {} : { thumbnailMaxBytes: files.thumbnailMaxBytes }),
    }),
    [onEvent, canUnmask, source.connectionId, locale, currency, resolvedFiles, files?.thumbnailMaxBytes, pictureColumns],
  );

  const pushUndoToast = useCallback(
    (title: string, undoToken: string | null) => {
      queue.push({
        variant: 'success',
        title,
        ...(undoToken === null
          ? {}
          : {
              action: {
                label: labels?.undo ?? t('ui:action.undo', 'Undo'),
                onAction: () => {
                  api
                    .undo(undoToken)
                    .then(() => {
                      queue.push({ variant: 'info', title: t('ui:templates.crud.toast.undone', 'Change undone.') });
                      refetch();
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
    },
    [queue, api, refetch, labels?.undo, t],
  );

  /**
   * A refused write, as messages under the fields it names.
   *
   * This path used to be UNREACHABLE: nothing produced `fieldErrors`, so every
   * failed save — a missing required value, a value outside an enum, a number
   * out of range — was a toast with the server's generic text, and the field
   * that caused it stayed unmarked. The API client now attaches `fieldIssues`
   * from the envelope's `details.fields` and the wording is chosen here, from
   * the code, in the reader's language.
   */
  const fieldErrorsOf = (reason: unknown): Record<string, string> | null => fieldMessagesOf(t, reason);

  /*
   * The record's links, read when the edit dialog is asked for: it opens once
   * they are in, and a relation that could not be read is left out of the form
   * rather than saved as an empty set.
   */
  const editLinkRead = useEditLinks(editRecord, editRecord === null ? null : rowIdOf(columns, editRecord), formRelations, api);
  const editLinks = editLinkRead.links;
  const editRelations = useMemo(() => readRelations(formRelations, editLinkRead.unread), [formRelations, editLinkRead.unread]);

  const formDocument = useMemo(
    () => editFormDocumentOf(form, formColumns, formRelations, columns),
    [form, formColumns, formRelations, columns],
  );

  // The lines each line-items field already holds, read when the edit dialog is asked for: it opens once they are in.
  const listedChildren = useMemo(() => listedChildFacts(formDocument, childFacts), [formDocument, childFacts]);
  const { children: editChildren, unread: unreadChildren, pending: editChildrenPending } = useEditChildren(editRecord, listedChildren, api);
  // A line-items field whose lines could not be read is left out: saved as no lines, it would remove them.
  const editChildFacts = useMemo(() => readChildFacts(listedChildren, unreadChildren), [listedChildren, unreadChildren]);

  // One record: the row being edited is always the table's first, read again after each save.
  const settingsRow = oneRecord ? (list.rows[0] ?? null) : null;
  useEffect(() => {
    if (oneRecord) setEditRecord(list.rows[0] ?? null);
  }, [oneRecord, list.rows]);

  /**
   * The bar's own view of each filter: what it is called, and what it offers.
   *
   * The options come from the SAME resolver the form's choice controls use, so
   * a menu row and a field row say the same word for the same value — including
   * a value whose label lives in an option list.
   */
  const filterSpecs = useMemo((): FilterSpec[] => {
    const byName = new Map(columns.map((column) => [column.name, column]));
    return (filterFields ?? []).flatMap((filter): FilterSpec[] => {
      const column = byName.get(filter.column);
      const fact = columnFacts?.[filter.column];
      const shape = column ?? formColumns?.find((entry) => entry.spec.name === filter.column)?.spec;
      if (shape === undefined) return [];
      const control = filter.control ?? filterControlFor(shape as never);
      if (control === null) return [];
      /*
       * The grid's eight-column cap is not a filter's business: a page may
       * perfectly well be filtered by a column it does not SHOW, and reading
       * the menu's values off the grid column alone left that filter opening
       * onto nothing. The reply's own spec answers for it.
       */
      const spec = (column ?? shape) as typeof columns[number];
      return [
        {
          column: filter.column,
          control,
          label: filter.label ?? (spec.label ?? filter.column),
          options: optionsForColumn(spec, fact, listOptions),
          ...(control === 'record'
            ? {
                picker: (
                  <ReferenceFilterPicker
                    column={spec}
                    lookup={api.lookup?.bind(api)}
                    value={filters.find((condition) => condition.column === filter.column)?.value}
                    onChange={(next) =>
                      setFilters((current) => [
                        ...current.filter((condition) => condition.column !== filter.column),
                        ...(next === null ? [] : [{ column: filter.column, op: 'eq' as const, value: next }]),
                      ])
                    }
                  />
                ),
              }
            : {}),
        },
      ];
    });
  }, [filterFields, columns, columnFacts, formColumns, listOptions, filters, api]);

  const handleCreate = (
    values: CrudRow,
    links?: Record<string, string[]>,
    children?: Record<string, { key?: CrudRow | undefined; values: CrudRow }[]>,
    repeat?: { column: string; values: string[] },
  ) => {
    setCreateErrors({});
    setFormAlert(null);
    api
      // One argument when the form has no relation fields: an adapter written
      // before they existed takes exactly one, and handing it `undefined`
      // would be a second argument it never asked for.
      .create(
        ...((repeat !== undefined
          ? [values, undefined, undefined, repeat]
          : children !== undefined
            ? [values, links ?? {}, children]
            : links === undefined
              ? [values]
              : [values, links]) as [
          CrudRow,
          Record<string, string[]>?,
          Record<string, { key?: CrudRow | undefined; values: CrudRow }[]>?,
          { column: string; values: string[] }?,
        ]),
      )
      .then((result) => {
        /*
         * The dialog CLOSES on success. It used to stay open on a second
         * "added — Done" panel, after the toast below had already said the row
         * was added and offered the Undo — a second confirmation of something
         * the person had just watched happen, in front of the grid that now
         * shows it.
         */
        setCreateOpen(false);
        pushUndoToast(
          // A `repeat` create wrote several rows under one token, and a toast
          // that said "Invite created" about five of them would be wrong in the
          // one place somebody checks before pressing Undo.
          result.created !== undefined && result.created > 1
            ? t('ui:templates.crud.toast.createdMany', '{count} records created.', {
                count: result.created,
              })
            : t('ui:templates.crud.toast.created', '{entity} created.', {
                entity: `${entity[0]?.toUpperCase() ?? ''}${entity.slice(1)}`,
              }),
          result.undoToken,
        );
        refetch();
      })
      .catch((reason: unknown) => {
        if (reason instanceof PageSettingsChangedError) {
          setFormAlert(t('ui:templates.crud.pageChanged', "This page's settings changed. Your picture is kept; save again."));
          return;
        }
        const fieldErrors = fieldErrorsOf(reason);
        if (fieldErrors !== null) {
          setCreateErrors(fieldErrors);
          return;
        }
        queue.push({
          variant: 'error',
          title: reason instanceof Error ? reason.message : t('ui:templates.crud.toast.createFailed', 'Create failed.'),
        });
      });
  };

  const handleUpdate = (
    values: CrudRow,
    links?: Record<string, string[]>,
    children?: Record<string, { key?: CrudRow | undefined; values: CrudRow }[]>,
  ) => {
    if (editRecord === null) return;
    const recordId = rowIdOf(columns, editRecord);
    setEditErrors({});
    setFormAlert(null);
    api
      .update(
        recordId,
        values,
        children !== undefined ? (links ?? {}) : links,
        children,
        // The row as the form opened it: the state the person saw, when the save moves it.
        editRecord,
      )
      .then((result) => {
        setEditRecord(null);
        pushUndoToast(t('ui:templates.crud.toast.saved', 'Changes saved.'), result.undoToken);
        refetch();
      })
      .catch((reason: unknown) => {
        if (reason instanceof PageSettingsChangedError) {
          setFormAlert(t('ui:templates.crud.pageChanged', "This page's settings changed. Your picture is kept; save again."));
          return;
        }
        const fieldErrors = fieldErrorsOf(reason);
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

  const openDeleteFor = (record: CrudRow) => {
    setDeleteReason('');
    setDeleteTarget({ record, references: [], loaded: false });
    const recordId = rowIdOf(columns, record);
    // References preflight — consequences render in the confirm modal.
    api
      .remove(recordId, { dryRun: true })
      .then((result) => {
        setDeleteTarget((current) =>
          current !== null && rowIdOf(columns, current.record) === recordId
            ? { ...current, references: isDeletePreview(result) ? result.references : [], loaded: true }
            : current,
        );
      })
      .catch(() => {
        setDeleteTarget((current) =>
          current !== null && rowIdOf(columns, current.record) === recordId ? { ...current, loaded: true } : current,
        );
      });
  };

  const confirmDelete = async () => {
    if (deleteTarget === null) return;
    const recordId = rowIdOf(columns, deleteTarget.record);
    try {
      const result = await api.remove(recordId, { confirm: true, ...reasonSent() });
      setDeleteTarget(null);
      if (peekId === recordId) setPeekId(null);
      // A deleted row cannot stay SELECTED. The bulk bar would go on counting
      // it, and — now that the export carries the whole selection rather than
      // whatever the loaded page happens to hold — the file would carry a row
      // the table no longer has. The bulk-delete path already clears the whole
      // selection; this is the same rule for the single-row path.
      setSelected((current) => {
        if (!current.has(recordId)) return current;
        const next = new Set(current);
        next.delete(recordId);
        return next;
      });
      pushUndoToast(
        t('ui:templates.crud.toast.deleted', '{name} deleted.', { name: displayValueOf(columns, deleteTarget.record) }),
        isDeletePreview(result) ? null : result.undoToken,
      );
      refetch();
    } catch (reason) {
      queue.push({
        variant: 'error',
        title: reason instanceof Error ? reason.message : t('ui:templates.crud.toast.deleteFailed', 'Delete failed.'),
      });
    }
  };

  const confirmBulkDelete = async () => {
    if (bulkDeleteIds === null) return;
    try {
      // `count` drives the ICU plural; `n` is the pre-stringified count so the
      // digits render exactly as before (no locale regrouping).
      const bulkDeletedTitle = (count: number) =>
        t('ui:templates.crud.toast.bulkDeleted', '{count, plural, one {{n} row deleted.} other {{n} rows deleted.}}', {
          count,
          n: String(count),
        });
      if (api.bulk !== undefined) {
        const result = await api.bulk('delete', [...bulkDeleteIds], undefined, reasonSent());
        pushUndoToast(bulkDeletedTitle(result.results.filter((r) => r.ok).length), result.undoToken);
      } else {
        for (const id of bulkDeleteIds) await api.remove(id, { confirm: true, ...reasonSent() });
        pushUndoToast(bulkDeletedTitle(bulkDeleteIds.length), null);
      }
      setBulkDeleteIds(null);
      setSelected(new Set());
      refetch();
    } catch (reason) {
      queue.push({
        variant: 'error',
        title: reason instanceof Error ? reason.message : t('ui:templates.crud.toast.bulkDeleteFailed', 'Bulk delete failed.'),
      });
    }
  };

  /**
   * Bulk Export. `api.export` queues the server-side run (whole result set,
   * server-side masking, artifact in Data exports); without it the selected
   * rows — already on screen — are serialized and downloaded here, which is
   * the difference between an export button and a dead one. `xlsx` is offered
   * by neither path: `POST /exports` rejects it 422 by design.
   *
   * The format is fixed at CSV rather than chosen here. `BulkActionToolbar`
   * takes flat buttons and cannot host a chooser, so a second format would
   * mean a second permanent button in the selection bar; JSON-lines is a
   * pipeline format whose home is the Data exports page's format selector,
   * and `lib/export.ts` + `CrudApi.export` still carry both.
   */
  const runExport = async (format: CrudExportFormat, ids: readonly string[]) => {
    setExporting(true);
    try {
      if (api.export !== undefined) {
        await api.export({ format, ids: [...ids], params: listParams });
        queue.push({
          variant: 'success',
          // Nothing visible happens on the queued path — the artifact shows up
          // on another page — so this one has to say so. `exportBuilder.running`
          // is the bundle's existing "Preparing your export…"; the export-run it
          // describes is literally the one being queued here.
          title: t('ui:widgets.forms.exportBuilder.running', 'Preparing your export…'),
        });
      } else {
        // Dynamic: DOM-only serialization behind a click, and `/p/$slug` is in
        // the dashboard's entry chunk (scripts/check-entry-budget.mjs).
        const { downloadRows } = await import('../../lib/export.js');
        // From the SNAPSHOT, not from `list.rows` — the selection spans pages
        // and the loaded page is only the last of them. In `ids` order, which
        // is the order the rows were selected in.
        const snapshot = selectedRows.current;
        const rows = ids.flatMap((id) => {
          const row = snapshot.get(id);
          return row === undefined ? [] : [row];
        });
        downloadRows(format, columns.map((column) => column.name), rows, source.table);
        // No toast on the whole-selection path: the file lands in the browser's
        // own download UI, which is the confirmation. A toast would restate it.
        if (rows.length < ids.length) {
          // Unreachable by design — every id in `ids` was selected from a row
          // that had been rendered, which is what fills the snapshot. It is
          // here so that this export can never again be quietly short: an
          // incomplete file has to say the number it wrote.
          queue.push({
            variant: 'warning',
            title: t(
              'ui:templates.crud.toast.exportIncomplete',
              'Exported {written, number} of {selected, number} selected rows — reload and try again.',
              { written: rows.length, selected: ids.length },
            ),
          });
        }
      }
      // The selection SURVIVES an export: it is not destructive, and the rows
      // are usually still wanted afterwards.
    } catch (reason) {
      queue.push({
        variant: 'error',
        title: reason instanceof Error ? reason.message : t('ui:state.error', 'Something went wrong'),
      });
    } finally {
      setExporting(false);
    }
  };

  // The form document: designed, or derived from the live column facts (see `edit-form.ts`).

  // The columns the FORM renders: every column of the table, the stored spec winning.
  const editableColumns = useMemo(() => editableColumnsOf(columns, formColumns), [columns, formColumns]);
  /**
   * The columns the record PANEL shows: the grid's, as the page set them, then
   * the rest of the table's. A grid keeps to a handful of columns and the panel
   * showed only those — an order with no number or status, an enquiry with no
   * note. Without the server's facts it is the stored columns, as before.
   */
  const panelColumns = useMemo(() => {
    if (formColumns === undefined || formColumns.length === 0) return columns;
    const held = new Set(columns.map((column) => column.name));
    const rest = formColumns.flatMap((fact) => {
      if (held.has(String((fact.spec as { name?: unknown }).name ?? ''))) return [];
      const parsed = gridColumnSpecSchema.safeParse(fact.spec);
      return parsed.success ? [parsed.data] : [];
    });
    return rest.length === 0 ? columns : [...columns, ...withFactChoices(rest, columnFacts)];
  }, [columns, formColumns, columnFacts]);
  const selectedIds = useMemo(() => [...selected], [selected]);
  useEffect(() => {
    onSelectionChange?.(selectedIds);
  }, [onSelectionChange, selectedIds]);
  useEffect(() => {
    onTotalChange?.(total);
  }, [onTotalChange, total]);
  const rangeStart = list.rows.length === 0 ? 0 : cursorStack.length * pageSize + 1;
  const rangeEnd = cursorStack.length * pageSize + list.rows.length;
  const numberFormat = useMemo(() => getFormatters(locale ?? 'en-US'), [locale]);

  // 'Type {value} to confirm' is rich text (the value renders in MonoText):
  // format with a sentinel arg, then splice the styled node in at the seam.
  const confirmPromptFor = (value: string): ReactNode => {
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
  };

  if (oneRecord) {
    const saveLabel = t('ui:templates.settingsRecord.save', 'Save');
    const formId = 'page-settings-form';
    const ready = settingsRow === null || (!editChildrenPending && !editLinkRead.pending);
    return (
      <div data-part="page-settings" data-testid={testId} className="flex min-h-0 flex-col gap-3">
        {listError !== null ? (
          <EmptyState
            tone={listError.tone}
            title={listError.title}
            body={listError.body}
            actions={
              listError.retryable ? (
                <Button size="sm" variant="secondary" onClick={refetch}>
                  {t('ui:action.retry', 'Retry')}
                </Button>
              ) : undefined
            }
          />
        ) : (list.loading && list.rows.length === 0) || !ready ? (
          <div className="flex items-center justify-center py-16">
            <Spinner label={t('ui:templates.settingsRecord.loading', 'Loading the settings')} />
          </div>
        ) : (
          <section className="w-full max-w-[880px] rounded-lg border border-border bg-surface p-5 shadow-card">
            {list.rows.length > 1 ? (
              <Alert
                tone="warn"
                data-part="settings-extra-rows"
                className="mb-4"
                title={t(
                  'ui:templates.settingsRecord.extraRows',
                  '{count, plural, one {This table holds # more row. Only the first is edited here, and the other is not read as a setting.} other {This table holds # more rows. Only the first is edited here, and the others are not read as settings.}}',
                  { count: list.rows.length - 1 },
                )}
              />
            ) : null}
            {settingsRow === null && !canCreate ? (
              <EmptyState
                title={t('ui:templates.settingsRecord.emptyTitle', 'Nothing is set yet')}
                body={t('ui:templates.settingsRecord.emptyReadOnly', 'Someone who may change these settings has to fill them in first.')}
              />
            ) : settingsRow !== null && !canUpdate ? (
              <RecordDetail api={api} columns={panelColumns} recordId={rowIdOf(columns, settingsRow)} cellContext={cellContext} />
            ) : (
              <>
                {settingsRow === null ? (
                  <p className="mb-4 text-sm text-fg-muted">
                    {t('ui:templates.settingsRecord.empty', 'Nothing is set yet. Fill these in and save.')}
                  </p>
                ) : null}
                {formAlert !== null ? (
                  <p role="alert" className="mb-4 text-sm text-danger">
                    {formAlert}
                  </p>
                ) : null}
                <RecordForm
                  // The form starts again from the row as saved, each time it is read back.
                  key={settingsRow === null ? 'first' : JSON.stringify(settingsRow)}
                  formId={formId}
                  mode={settingsRow === null ? 'create' : 'edit'}
                  {...(formDocument === null ? {} : { document: formDocument })}
                  columns={editableColumns}
                  {...(settingsRow === null
                    ? {}
                    : { initialValues: settingsRow, recordId: rowIdOf(columns, settingsRow), initialLinks: editLinks })}
                  {...(stateMoves === undefined ? {} : { stateMoves })}
                  {...(settingsRow === null
                    ? formRelations === undefined
                      ? {}
                      : { relations: formRelations }
                    : editRelations === undefined
                      ? {}
                      : { relations: editRelations })}
                  {...(settingsRow === null
                    ? childFacts === undefined
                      ? {}
                      : { childFacts }
                    : editChildFacts === undefined
                      ? {}
                      : { childFacts: editChildFacts })}
                  {...(settingsRow === null || editChildren === undefined ? {} : { initialChildren: editChildren })}
                  errors={settingsRow === null ? createErrors : editErrors}
                  {...(columnFacts === undefined ? {} : { facts: columnFacts })}
                  {...(listOptions === undefined ? {} : { listOptions })}
                  lookup={api.lookup?.bind(api)}
                  availability={api.availability?.bind(api)}
                  places={places}
                  {...(files === undefined ? {} : { uploadFile: files.upload, files: resolvedFiles })}
                  {...(files?.choose === undefined ? {} : { chooseFile: files.choose })}
                  {...(files?.maxBytes === undefined ? {} : { maxFileBytes: files.maxBytes })}
                  {...(currency === undefined ? {} : { currency })}
                  {...(locale === undefined ? {} : { locale })}
                  {...(currentUser === undefined ? {} : { currentUser })}
                  onSubmit={settingsRow === null ? handleCreate : handleUpdate}
                  footer={
                    <div className="mt-5 flex justify-end border-t border-border pt-4">
                      <WriteControl action={settingsRow === null ? 'create' : 'update'}>
                        <Button type="submit" form={formId}>
                          {saveLabel}
                        </Button>
                      </WriteControl>
                    </div>
                  }
                />
              </>
            )}
          </section>
        )}
        <ToastStack
          {...queue.stackProps}
          aria-live="polite"
          dismissLabel={labels?.dismiss ?? t('ui:widgets.feeds.toastStack.dismissLabel', 'Dismiss')}
        />
      </div>
    );
  }

  return (
    <div data-part="page-crud" data-testid={testId} className="flex h-full min-h-0 flex-col">
      {/* ONE card holds toolbar + grid + footer, each pair separated by a
          hairline — the composition both comps use (Data Table.dc.html and
          CRUD Admin.dc.html are identical on this point). The toolbar used to
          float above a separate card, which read as two unrelated slabs and
          left the grid's card without the elevation every other surface has.
          `shadow-card` is `--shadow`, the token the comps set on this box.

          Height is content-driven and only CAPPED by the viewport
          (`max-h-full`, not `flex-1`): a page holding ten rows draws a card
          that ends just under its footer instead of one stretched to the
          bottom of the window with a band of empty surface between the last
          row and the pagination bar. Past the cap the card stops growing and
          the grid region below scrolls inside it, so the toolbar and footer
          stay pinned exactly as before. The outer `h-full` is what
          `max-h-full` resolves against, so both are load-bearing. */}
      <div className="flex max-h-full min-h-0 flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-card">
        {/* Toolbar. Search first, then the views/filter control, then the
            active filter chips; only the END slot swaps on selection (
            "morphs"). Selecting rows used to replace the WHOLE rail, which took
            the search box and the chips off screen exactly when a user is
            mid-way through narrowing a set — so they could no longer see, let
            alone adjust, the query their selection came from. */}
        <div className="flex min-h-[62px] items-center gap-2.5 border-b border-border px-4 py-3.5">
          <SearchInput
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={
              labels?.searchPlaceholder ??
              t('ui:templates.crud.searchPlaceholder', 'Search {table}…', { table: tableName })
            }
            className="w-72"
            onClear={() => setSearch('')}
            clearLabel={t('ui:action.clearSearch', 'Clear search')}
          />
          {toolbarAccessory}
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {onRemoveLinkFilter === undefined ? null : (
              <LinkFilterChips filters={linkFilters} describeColumn={describeColumn} onRemove={onRemoveLinkFilter} />
            )}
            <FilterBar
              filters={filterSpecs}
              active={filters}
              onChange={(next) => {
                setFilters(next);
                // A new question is a new first page: keeping the cursor would
                // ask the server for page three of a result that has changed.
                setCursor('');
                setCursorStack([]);
              }}
            />
          </div>
          {selectedIds.length > 0 ? (
            <BulkActionToolbar
              selectedIds={selectedIds}
              actions={[
                {
                  key: 'export',
                  label: labels?.exportAction ?? t('ui:templates.crud.exportAction', 'Export'),
                  disabled: exporting,
                },
                ...(bulkActions ?? []).map((action) => ({
                  key: `${HOST_BULK_PREFIX}${action.key}`,
                  label: action.label,
                  ...(action.disabled === undefined ? {} : { disabled: action.disabled }),
                  ...(action.write === undefined ? {} : { write: action.write }),
                })),
                // Under a write lock: in reach, with the reason (a database's lock leaves deletes open).
                ...(canDelete ? [{ key: 'delete', label: labels?.deleteAction ?? t('ui:action.delete', 'Delete'), danger: true, write: 'delete' as const }] : []),
              ]}
              onAction={(key, ids) => {
                if (key === 'delete') {
                  setDeleteReason('');
                  setBulkDeleteIds(ids);
                }
                if (key === 'export') void runExport(BULK_EXPORT_FORMAT, ids);
                if (key.startsWith(HOST_BULK_PREFIX)) {
                  bulkActions?.find((action) => `${HOST_BULK_PREFIX}${action.key}` === key)?.run(ids);
                }
              }}
              onClear={() => setSelected(new Set())}
            />
          ) : (
            canCreate && (
              /* `topbar` is the size authored for exactly this CTA — the comp's
                 700 weight and asymmetric inset that keeps the leading `+` from
                 drifting off its label. The default `md` rendered it a weight
                 lighter and evenly padded. */
              <WriteControl action="create">
                <Button size="topbar" iconLeft={<Plus />} onClick={() => setCreateOpen(true)}>
                  {labels?.newRow ?? t('ui:templates.crud.newRow', 'New row')}
                </Button>
              </WriteControl>
            )
          )}
        </div>

        {listError !== null ? (
          <EmptyState
            tone={listError.tone}
            title={listError.title}
            body={listError.body}
            actions={
              // A paused connection offers no Retry: see `describeDataError`.
              listError.retryable ? (
                <Button size="sm" variant="secondary" onClick={refetch}>
                  {t('ui:action.retry', 'Retry')}
                </Button>
              ) : undefined
            }
          />
        ) : list.loading && list.rows.length === 0 ? (
          <div className="flex flex-1 items-center justify-center py-16">
            <Spinner label={t('ui:templates.crud.loadingRows', 'Loading rows')} />
          </div>
        ) : list.rows.length === 0 ? (
          q !== '' || filters.length > 0 || linkNarrowed ? (
            <EmptyState
              preset="no-matches"
              title={t('ui:templates.crud.noMatchesTitle', 'No matching rows')}
              body={t('ui:templates.common.noMatchesBody', 'Try a different search or remove a filter.')}
              // F18: the way out, where the person is looking. A filtered-away
              // table with the only Clear button up in the toolbar is a screen
              // that says "nothing here" and hides the reason.
              {...(filters.length === 0 && !linkNarrowed
                ? {}
                : {
                    actions: (
                      <Button
                        variant="secondary"
                        onClick={() => {
                          setFilters([]);
                          setCursor('');
                          setCursorStack([]);
                          if (linkNarrowed) onClearLinkFilters?.();
                        }}
                        data-testid="filter-clear-empty"
                      >
                        {t('ui:templates.common.clearFilters', 'Clear filters')}
                      </Button>
                    ),
                  })}
            />
          ) : (
            <EmptyState
              preset="no-data"
              // `count` is the row total behind this state (always 0 here) so
              // locales get the ICU plural machinery on the entity noun.
              title={
                tableLabel !== undefined
                  ? t('ui:templates.crud.emptyTitleNamed', 'No {things} yet', { things: tableLabel })
                  : t('ui:templates.crud.emptyTitle', '{count, plural, one {No {entity} yet} other {No {entity}s yet}}', {
                      count: 0,
                      entity,
                    })
              }
              {...(canCreate
                ? {
                    actions: (
                      <WriteControl action="create">
                        <Button size="sm" iconLeft={<Plus />} onClick={() => setCreateOpen(true)}>
                          {labels?.newRow ?? t('ui:templates.crud.newRow', 'New row')}
                        </Button>
                      </WriteControl>
                    ),
                  }
                : {})}
            />
          )
        ) : (
          <div className="nb-scroll min-h-0 flex-1 overflow-y-auto">
            <DataGrid
              columns={columns}
              rows={list.rows}
              sort={sort}
              onSortChange={(next) => {
                setSort(next === null ? null : next);
                setCursor('');
                setCursorStack([]);
              }}
              selectable
              selected={selected}
              onSelectedChange={changeSelection}
              onRowOpen={(row) => openRecordPage(rowIdOf(columns, row))}
              rowEnd={(row) => (
                <>
                  {/*
                    * Host row actions BESIDE Peek, before it. Peek stays
                    * rightmost because it is the row's own affordance and has
                    * been in that position since the grid shipped; an
                    * add-on's action arriving to the LEFT of it moves nothing
                    * a person has already learned.
                    */}
                  {rowActions?.(row)}
                  <IconButton
                    size="sm"
                    variant="ghost"
                    label={labels?.peek ?? t('ui:templates.crud.peekAction', 'Peek')}
                    onClick={() => setPeekId(rowIdOf(columns, row))}
                  >
                    <Eye className="size-3.5" />
                  </IconButton>
                </>
              )}
              labels={{ rowActions: t('ui:widgets.tables.dataGrid.rowActionsLabel', 'Row actions') }}
              cellContext={cellContext}
            />
          </div>
        )}
        <PaginationFooter
          {...(locale === undefined ? {} : { locale })}
          rangeStart={rangeStart}
          rangeEnd={rangeEnd}
          total={total}
          hasPrev={cursorStack.length > 0}
          hasNext={list.nextCursor !== null}
          onPrev={() => {
            const previous = cursorStack.at(-1);
            if (previous === undefined) return;
            setCursorStack((stack) => stack.slice(0, -1));
            setCursor(previous);
          }}
          onNext={() => {
            if (list.nextCursor === null) return;
            setCursorStack((stack) => [...stack, cursor]);
            setCursor(list.nextCursor);
          }}
          pageSize={pageSize}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setCursor('');
            setCursorStack([]);
          }}
          disabled={list.loading}
        />
      </div>

      {/*
        * CREATE — the designed dialog.
        *
        * It was a `TwoPhaseModal` whose second phase said "added — Done" after
        * the toast had already said so and offered the Undo. One dialog, one
        * confirmation, and the row is in the grid behind it.
        */}
      <RecordFormDialog
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open) {
            setCreateErrors({});
            setFormAlert(null);
          }
        }}
        {...(createOpen && formAlert !== null ? { alert: formAlert } : {})}
        mode="create"
        entity={entity}
        tableName={tableName}
        formId="page-crud-create-form"
        document={formDocument}
        columns={editableColumns}
        {...(formRelations === undefined ? {} : { relations: formRelations })}
        {...(childFacts === undefined ? {} : { childFacts })}
        errors={createErrors}
        {...(columnFacts === undefined ? {} : { facts: columnFacts })}
        {...(listOptions === undefined ? {} : { listOptions })}
        lookup={api.lookup?.bind(api)}
        availability={api.availability?.bind(api)}
        places={places}
        {...(files === undefined ? {} : { uploadFile: files.upload, files: resolvedFiles })}
        {...(files?.choose === undefined ? {} : { chooseFile: files.choose })}
        {...(files?.maxBytes === undefined ? {} : { maxFileBytes: files.maxBytes })}
        {...(currency === undefined ? {} : { currency })}
        {...(locale === undefined ? {} : { locale })}
        {...(currentUser === undefined ? {} : { currentUser })}
        onSubmit={handleCreate}
        {...(labels?.createTitle === undefined && labels?.createSubmit === undefined && labels?.close === undefined
          ? {}
          : {
              labels: {
                ...(labels?.createTitle === undefined ? {} : { title: labels.createTitle }),
                ...(labels?.createSubmit === undefined ? {} : { submit: labels.createSubmit }),
                ...(labels?.close === undefined ? {} : { close: labels.close }),
              },
            })}
        uniqueHelper={() =>
          total === null
            ? t('ui:templates.crud.uniqueHelper', 'Must be unique in {table}.', { table: tableName })
            : // `count` drives the ICU plural; `n` keeps the pre-formatted digits.
              t(
                'ui:templates.crud.uniqueHelperCounted',
                '{count, plural, one {Checked against {n} row.} other {Checked against {n} rows.}}',
                { count: total, n: numberFormat.number(total) },
              )
        }
      />

      {/* Peek — ephemeral row preview behind the eye action. The
          header's "Open page" lands on the record page, so the peek is a step
          toward it, never a dead end. */}
      <Drawer open={peekId !== null} onOpenChange={(open) => !open && setPeekId(null)} size="md">
        <DrawerHeader title={entity} closeLabel={labels?.close ?? t('ui:action.close', 'Close')}>
          <button
            type="button"
            data-part="peek-open-page"
            className="mt-0.5 inline-flex items-center gap-1 text-body-sm font-semibold text-accent hover:underline"
            onClick={() => {
              const target = peekId;
              setPeekId(null);
              if (target !== null) openRecordPage(target);
            }}
          >
            {t('ui:templates.crud.openPage', 'Open page')}
            <ArrowUpRight className="size-3.5 rtl:-scale-x-100" aria-hidden="true" />
          </button>
        </DrawerHeader>
        <DrawerBody>
          {peekId !== null && (
            <RecordDetail
              api={api}
              columns={panelColumns}
              recordId={peekId}
              cellContext={cellContext}
              {...(canUpdate ? { onEdit: (record: CrudRow) => setEditRecord(record) } : {})}
              {...(canDelete ? { onDelete: (record: CrudRow) => openDeleteFor(record) } : {})}
            />
          )}
        </DrawerBody>
      </Drawer>

      {/*
        * EDIT — the same dialog as create. It was a 480px drawer, which
        * made editing a row look like a different operation from adding one.
        * The PEEK below stays a drawer: it is a preview, not a form.
        */}
      <RecordFormDialog
        open={!oneRecord && editRecord !== null && !editChildrenPending && !editLinkRead.pending}
        onOpenChange={(open) => {
          if (!open) {
            setEditRecord(null);
            setEditErrors({});
            setFormAlert(null);
          }
        }}
        {...(editRecord !== null && formAlert !== null ? { alert: formAlert } : {})}
        mode="edit"
        entity={entity}
        tableName={tableName}
        formId="page-crud-edit-form"
        document={formDocument}
        columns={editableColumns}
        {...(stateMoves === undefined ? {} : { stateMoves })}
        {...(editRelations === undefined ? {} : { relations: editRelations })}
        {...(editChildFacts === undefined ? {} : { childFacts: editChildFacts })}
        {...(editChildren === undefined ? {} : { initialChildren: editChildren })}
        initialLinks={editLinks}
        {...(editRecord === null
          ? {}
          : { initialValues: editRecord, recordId: rowIdOf(columns, editRecord) })}
        errors={editErrors}
        {...(columnFacts === undefined ? {} : { facts: columnFacts })}
        {...(listOptions === undefined ? {} : { listOptions })}
        lookup={api.lookup?.bind(api)}
        availability={api.availability?.bind(api)}
        places={places}
        {...(files === undefined ? {} : { uploadFile: files.upload, files: resolvedFiles })}
        {...(files?.choose === undefined ? {} : { chooseFile: files.choose })}
        {...(files?.maxBytes === undefined ? {} : { maxFileBytes: files.maxBytes })}
        {...(currency === undefined ? {} : { currency })}
        {...(locale === undefined ? {} : { locale })}
        onSubmit={handleUpdate}
        {...(labels?.editTitle === undefined && labels?.close === undefined
          ? {}
          : {
              labels: {
                ...(labels?.editTitle === undefined ? {} : { title: labels.editTitle }),
                ...(labels?.close === undefined ? {} : { close: labels.close }),
              },
            })}
      />

      {/* Cascade-aware type-to-confirm delete. */}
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
            <div className="flex flex-col gap-2">
              <span>{t('ui:templates.crud.deleteConsequencesIntro', 'Deleting this row also affects:')}</span>
              <KeyValueList data-part="delete-consequences">
                {deleteTarget.references.map((reference) => (
                  <KeyValueRow key={reference.relationId} label={`${reference.table}.${reference.column}`} mono>
                    {t('ui:templates.crud.referenceRows', '{count, plural, one {{n} row} other {{n} rows}}', {
                      count: reference.count,
                      n: String(reference.count),
                    })}
                  </KeyValueRow>
                ))}
              </KeyValueList>
            </div>
          )
        }
        confirmWord={deleteTarget === null ? '' : displayValueOf(columns, deleteTarget.record)}
        promptLabel={deleteTarget === null ? '' : confirmPromptFor(displayValueOf(columns, deleteTarget.record))}
        {...(reasonBox === undefined ? {} : { reason: reasonBox })}
        confirmLabel={t('ui:action.delete', 'Delete')}
        cancelLabel={t('ui:action.cancel', 'Cancel')}
        closeLabel={labels?.close ?? t('ui:action.close', 'Close')}
        onConfirm={confirmDelete}
      />

      {/* Bulk delete — consequence totals + type-to-confirm count. */}
      <ConfirmModal
        open={bulkDeleteIds !== null}
        onOpenChange={(open) => !open && setBulkDeleteIds(null)}
        title={t('ui:templates.crud.bulkDeleteTitle', '{count, plural, one {Delete {n} row} other {Delete {n} rows}}', {
          count: bulkDeleteIds?.length ?? 0,
          n: String(bulkDeleteIds?.length ?? 0),
        })}
        body={t('ui:templates.crud.bulkDeleteBody', 'Referential consequences apply to every selected row.')}
        confirmWord={String(bulkDeleteIds?.length ?? 0)}
        promptLabel={confirmPromptFor(String(bulkDeleteIds?.length ?? 0))}
        {...(reasonBox === undefined ? {} : { reason: reasonBox })}
        confirmLabel={t('ui:templates.crud.bulkDeleteConfirm', 'Delete rows')}
        cancelLabel={t('ui:action.cancel', 'Cancel')}
        closeLabel={labels?.close ?? t('ui:action.close', 'Close')}
        onConfirm={confirmBulkDelete}
      />

      {/* aria-live keeps the stack out of Radix's modal hideOthers sweep
          (aria-hidden pkg preserves live regions) — undo toasts fired while
          the create/confirm modal is still open stay reachable. */}
      <ToastStack
        {...queue.stackProps}
        aria-live="polite"
        dismissLabel={labels?.dismiss ?? t('ui:widgets.feeds.toastStack.dismissLabel', 'Dismiss')}
      />
    </div>
  );
}
