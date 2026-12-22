// SPDX-License-Identifier: MIT
import { mentionText } from '../forms/mentions.js';
import { usePersonName } from '../forms/people-source.js';
import { pointCount } from '../geo/map-shapes.js';
import { areaValueOf, coordinateText, placeValueOf } from '../geo/place-value.js';
import { useMaybeT } from '../../lib/i18n.js';
import { Avatar, Badge, MonoText, StatusPill, type Tone } from '@adminium/ui';
import { Check, Eye, EyeOff, Paperclip, X } from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';

import {
  cellCurrencyOf,
  columnAlign,
  dateOnlyValue,
  formatAbsoluteTime,
  formatCalendarDate,
  formatDisplayValue,
  formatMoneyCell,
  formatRelativeTime,
  maskedColumnsOf,
  uiToneOf,
} from './column-spec.js';
import type { GridColumnSpec, GridRow } from './column-spec.js';
import { useCustomCellRenderer } from './custom-cells.js';
import { MadeWithAiChip, type FileMadeBy } from './made-chip.js';
import { isSafeHref } from '../chrome/chrome-lib.js';
import { parseRefList } from '../../page-config/file-refs.js';
import type { WidgetEvent } from '../../registry/types.js';

/**
 * Where a url cell's value links to, or null when it is no link: a web
 * address (`https://`, `http://`), a path on this site, an e-mail address
 * (`mailto:`) or a phone number (`tel:`). A bare `www.` address is a web
 * address with its `https://` left out, so it links there rather than to a
 * path of this site. Any other scheme (`javascript:`, `data:`) is text.
 */
export function urlCellHref(value: string): string | null {
  const trimmed = value.trim();
  if (isSafeHref(trimmed)) return trimmed;
  if (/^mailto:[^\s]+$/i.test(trimmed) || /^tel:\+?[\d\s().-]+$/i.test(trimmed)) return trimmed;
  // Joined, not a template: the desktop's offline check reads a template web address in a bundle as a host it fetches.
  if (/^www\.[^\s/]+\.[^\s]+$/i.test(trimmed)) return 'https://'.concat(trimmed);
  return null;
}

/**
 * Type-aware cell renderers for the `tables` family (annex `data-grid`; list
 * keepers): money → mono end-aligned Intl currency, status/category enum →
 * pill/badge, FK → avatar chip firing `record-open`, boolean → ✓/✕ glyph,
 * timestamp → relative + absolute title, date → locale calendar day
 * (wire-instant decoded, ISO-day title), email/url → mono/link, PII → '•••'
 * with an unmask affordance when the caller may reveal.
 */

export interface CellContext {
  /** Host event sink — FK chips emit `record-open` through it. */
  onEvent?: ((event: WidgetEvent) => void) | undefined;
  /** Caller may reveal PII values received unmasked from the server. */
  canUnmask?: boolean | undefined;
  connectionId?: string | undefined;
  /** Per-widget format overrides (shared config `format`). */
  locale?: string | undefined;
  currency?: string | undefined;
  /** Unmask-toggle accessible labels (i18n). */
  revealLabel?: string | undefined;
  hideLabel?: string | undefined;
  /**
   * Resolved file references for this page of rows.
   *
   * The host batches one `POST /files/resolve` per fetched page and hands the
   * answers down as a map keyed by the STORED VALUE — so a grid of fifty rows
   * with a file column costs one request, not fifty. A value that is absent
   * from the map, or maps to `null`, renders as today's plain link: it is a
   * foreign URL, or a file this reader may not see, and both are the same
   * thing from here.
   */
  files?: ReadonlyMap<string, ResolvedFile | null> | undefined;
  /** Above this, an image column shows its chip instead of a preview. */
  thumbnailMaxBytes?: number | undefined;
  /**
   * The page's picture columns, in order (a `file` block that takes pictures
   * only): the avatar beside a value of this table's own shows the row's
   * picture from the first, or from the one the column names (`avatarFrom`).
   */
  pictureColumns?: readonly string[] | undefined;
}

/** What the host's resolve call hands back for one stored reference. */
export interface ResolvedFile {
  id: string;
  filename: string;
  mime: string;
  sizeBytes: number;
  /** Same-origin path. NEVER a destination's public URL — the CSP blocks it. */
  contentPath: string;
  /** That AI made it, and with what: shown as "Made with AI" beside it. Absent or null for every other file. */
  made?: FileMadeBy | null | undefined;
}

export const MASKED_PLACEHOLDER = '•••';

const EMPTY_CELL = <span className="text-fg-subtle">—</span>;

function MaskedCell({
  value,
  revealable,
  context,
}: {
  value: unknown;
  revealable: boolean;
  context: CellContext;
}) {
  const t = useMaybeT();
  const [revealed, setRevealed] = useState(false);
  if (!revealable) {
    return (
      <MonoText data-part="cell-masked" className="truncate text-fg-subtle">
        {MASKED_PLACEHOLDER}
      </MonoText>
    );
  }
  return (
    <span data-part="cell-masked" className="inline-flex min-w-0 items-center gap-1.5">
      <MonoText className={revealed ? 'truncate' : 'truncate text-fg-subtle'}>
        {revealed ? String(value) : MASKED_PLACEHOLDER}
      </MonoText>
      <button
        type="button"
        aria-label={
          revealed
            ? (context.hideLabel ?? t('ui:widgets.tables.hideLabel', 'Hide value'))
            : (context.revealLabel ?? t('ui:widgets.tables.revealLabel', 'Reveal value'))
        }
        aria-pressed={revealed}
        onClick={(event) => {
          event.stopPropagation();
          setRevealed((current) => !current);
        }}
        className="nb-ib inline-flex size-5 items-center justify-center rounded text-fg-subtle hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
      >
        {revealed ? <EyeOff className="size-3" aria-hidden="true" /> : <Eye className="size-3" aria-hidden="true" />}
      </button>
    </span>
  );
}

function FkChipCell({
  column,
  row,
  value,
  context,
}: {
  column: GridColumnSpec;
  row: GridRow;
  value: unknown;
  context: CellContext;
}) {
  const fk = column.fk as NonNullable<GridColumnSpec['fk']>;
  // The chip's monogram is ON unless the page turned it off — an absent flag
  // is what every stored page has, and those must look as they did.
  const avatar = column.avatar !== false;
  const displayRaw = fk.displayKey !== undefined ? row[fk.displayKey] : undefined;
  const display = displayRaw !== null && displayRaw !== undefined && String(displayRaw) !== ''
    ? String(displayRaw)
    : String(value);
  const open = () => {
    context.onEvent?.({
      type: 'record-open',
      connectionId: context.connectionId,
      table: fk.table,
      recordId: value as string | number,
    });
  };
  return (
    <button
      type="button"
      data-part="cell-fk-chip"
      onClick={(event) => {
        event.stopPropagation();
        open();
      }}
      // `ps-0.5` exists to hug the avatar's round edge. With no avatar that
      // start padding is a visible notch, so the chip pads evenly instead.
      className={`inline-flex h-6 max-w-full items-center gap-1.5 rounded-full border border-border bg-surface pe-2 text-caption font-semibold text-fg hover:border-border-strong hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent ${
        avatar ? 'ps-0.5' : 'ps-2'
      }`}
    >
      {avatar ? <Avatar name={display} size="xs" /> : null}
      <span className="truncate">{display}</span>
    </button>
  );
}

/** A person who signs in here: their name, and the id itself when nobody has it (or it is not known yet). */
function PersonCell({ id, avatar }: { id: string; avatar: boolean }) {
  const name = usePersonName(id);
  if (typeof name !== 'string') {
    return (
      <MonoText data-part="cell-person" className="truncate">
        {id}
      </MonoText>
    );
  }
  return (
    <span data-part="cell-person" className="inline-flex min-w-0 items-center gap-1.5" title={name}>
      {avatar ? <Avatar name={name} size="xs" /> : null}
      <span className="truncate">{name}</span>
    </span>
  );
}

function enumTone(column: GridColumnSpec, value: string): Tone | undefined {
  const tone = column.enumTones?.[value];
  return tone === undefined ? undefined : uiToneOf(tone);
}

/**
 * One cell: the type-aware content, optionally behind a monogram.
 *
 * The avatar is a WRAPPER rather than another branch of the dispatch below,
 * so it composes with whatever treatment the column already has — a name in
 * plain text, a linked lookup, a badge — instead of replacing it. The FK chip
 * is the one exception: it draws its own monogram inside the pill, where it
 * belongs, so wrapping it too would give it two.
 *
 * Nothing to monogram means no monogram: a null, an empty string, or a value
 * the reader is not being shown all render exactly as they did before, because
 * the initials would be either meaningless or a leak of a masked value's shape.
 */
/** Human byte size for a chip. Deliberately not `Intl.NumberFormat` units:
 * `notation: 'compact'` on bytes reads as "1.2K" where a person expects "1.2 KB",
 * and the unit table below is four lines against a formatter that needs a
 * locale-aware unit vocabulary this component does not have.
 */
function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${String(bytes)} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value < 10 ? value.toFixed(1) : String(Math.round(value))} ${units[unit] ?? 'TB'}`;
}

const THUMBNAIL_MIMES: ReadonlySet<string> = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);

/**
 * A resolved file in a grid cell: a thumbnail for a small raster image,
 * otherwise a chip with the name and size.
 *
 * THE IMAGE IS THE ORIGINAL, rendered small. There is no server-side resizing,
 * so the size cap is what stops a 40 px box from downloading twelve
 * megabytes — above it, the chip. And the `src` is always the SAME-ORIGIN
 * content path, never a destination's `publicBaseUrl`: the dashboard's CSP is
 * `default-src 'self'`, so a cross-origin `<img>` is blocked outright and
 * widening `img-src` per destination would mean a per-request CSP.
 */
function FileCell({
  column,
  file,
  context,
}: {
  column: GridColumnSpec;
  file: ResolvedFile;
  context: CellContext;
}): ReactNode {
  const t = useMaybeT();
  const cap = context.thumbnailMaxBytes ?? 2_097_152;
  const showsImage =
    column.file?.inline === true && THUMBNAIL_MIMES.has(file.mime) && file.sizeBytes <= cap;

  return (
    <a
      data-part="cell-file"
      href={file.contentPath}
      // Downloads and previews both leave this page; a row-open click must not
      // also fire, the same reason the FK chip and the unmask toggle stop it.
      onClick={(event) => event.stopPropagation()}
      target="_blank"
      rel="noreferrer"
      title={`${file.filename} · ${formatBytes(file.sizeBytes)}`}
      className="inline-flex min-w-0 items-center gap-1.5 font-medium text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent"
    >
      {showsImage ? (
        <img
          src={`${file.contentPath}?inline=1`}
          alt=""
          loading="lazy"
          className="size-10 shrink-0 rounded border border-border object-cover"
        />
      ) : (
        <Paperclip aria-hidden className="size-3.5 shrink-0 text-fg-muted" />
      )}
      <span className="truncate">{file.filename}</span>
      <span data-part="cell-file-size" className="shrink-0 text-xs text-fg-subtle">
        {formatBytes(file.sizeBytes)}
      </span>
      <MadeWithAiChip made={file.made} className="no-underline" />
      <span className="sr-only">{t?.('ui:widgets.tables.fileDownload', 'Download') ?? 'Download'}</span>
    </a>
  );
}

const countOf = (value: unknown): number | null => {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : Number.NaN;
  return Number.isFinite(n) ? n : null;
};

/**
 * A pool's counts as a desk reads them (`capacity-counts`): what is left,
 * and "taken of size" beside it. None left, or fewer than none (a pool made
 * smaller after it sold), reads in the danger tone. A pool with no size says
 * only what is taken.
 */
function CapacityLeftCell({ row, left }: { row: GridRow; left: unknown }): ReactNode {
  const t = useMaybeT();
  const remaining = countOf(left);
  const taken = countOf(row['taken']) ?? 0;
  const size = countOf(row['size']);
  return (
    <span data-part="cell-capacity-left" className="inline-flex min-w-0 items-baseline gap-2 whitespace-nowrap">
      {remaining === null ? null : (
        <MonoText data-part="capacity-left" data-empty={remaining <= 0 ? 'true' : undefined} className={remaining <= 0 ? 'font-semibold text-danger' : 'font-semibold'}>
          {t('ui:widgets.tables.capacityLeft.left', '{left} left', { left: String(remaining) })}
        </MonoText>
      )}
      <span data-part="capacity-taken" className="text-caption text-fg-muted">
        {size === null
          ? t('ui:widgets.tables.capacityLeft.takenOnly', '{taken} taken', { taken: String(taken) })
          : t('ui:widgets.tables.capacityLeft.taken', '{taken} of {size} taken', { taken: String(taken), size: String(size) })}
      </span>
    </span>
  );
}

/**
 * What a limit has taken from a row, as a bar (`capacity-bar`, a list's
 * `counts`): the places sold, then the places held by a checkout still
 * running (striped), out of the row's size, with "taken / size" beside it.
 * Read from the cell's `{ taken, held, size, left }`, else from the row's own
 * `taken` / `held` / `size` (a limit's counts listed). More taken than the
 * size (a pool made smaller after it sold) fills the bar in the danger tone;
 * no size draws no bar, only what is taken. The bar is an image named by its
 * figures, so a screen reader hears all of them.
 */
function CapacityBarCell({ row, value }: { row: GridRow; value: unknown }): ReactNode {
  const t = useMaybeT();
  const from = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : value === null ? null : row;
  if (from === null) return EMPTY_CELL;
  const taken = countOf(from['taken']) ?? 0;
  const held = Math.min(countOf(from['held']) ?? 0, taken);
  const size = countOf(from['size']);
  if (size === null || size <= 0) {
    return (
      <MonoText data-part="cell-capacity-bar" className="text-caption text-fg-muted">
        {t('ui:widgets.tables.capacityBar.takenOnly', '{taken} taken', { taken: String(taken) })}
      </MonoText>
    );
  }
  const left = countOf(from['left']) ?? size - taken;
  const share = (n: number) => `${String(Math.max(0, Math.min(100, (n / size) * 100)))}%`;
  const over = taken > size;
  const figures = { taken: String(taken), size: String(size), held: String(held), left: String(left), over: String(-left) };
  // More taken than there is says how many over, never a count below nothing left.
  const label =
    left < 0
      ? held > 0
        ? t('ui:widgets.tables.capacityBar.labelHeldOver', '{taken} of {size} taken, {held} held, {over} over', figures)
        : t('ui:widgets.tables.capacityBar.labelOver', '{taken} of {size} taken, {over} over', figures)
      : held > 0
        ? t('ui:widgets.tables.capacityBar.labelHeld', '{taken} of {size} taken, {held} held, {left} left', figures)
        : t('ui:widgets.tables.capacityBar.label', '{taken} of {size} taken, {left} left', figures);
  return (
    <span data-part="cell-capacity-bar" className="flex min-w-0 flex-1 items-center gap-2">
      <span role="img" aria-label={label} data-over={over ? 'true' : undefined} className="relative h-2 min-w-12 flex-1 overflow-hidden rounded-full bg-surface-2">
        <span
          data-part="capacity-bar-sold"
          className={`absolute inset-y-0 start-0 w-[var(--adm-sold)] ${over ? 'bg-danger' : 'bg-accent'}`}
          style={{ '--adm-sold': share(taken - held) }}
        />
        {held > 0 ? (
          <span
            data-part="capacity-bar-held"
            className="absolute inset-y-0 start-[var(--adm-sold)] w-[var(--adm-held)] bg-[repeating-linear-gradient(135deg,var(--accent)_0_3px,transparent_3px_6px)]"
            style={{ '--adm-sold': share(taken - held), '--adm-held': share(held) }}
          />
        ) : null}
      </span>
      <MonoText data-part="capacity-bar-ratio" aria-hidden="true" className={`shrink-0 text-caption ${over ? 'text-danger' : 'text-fg-muted'}`}>
        {t('ui:widgets.tables.capacityBar.ratio', '{taken} / {size}', { taken: String(taken), size: String(size) })}
      </MonoText>
    </span>
  );
}

export function CellValue({
  column,
  row,
  context = {},
}: {
  column: GridColumnSpec;
  row: GridRow;
  context?: CellContext | undefined;
}): ReactNode {
  const content = <CellContent column={column} row={row} context={context} />;
  // A person's cell draws its own: the monogram of their name, not of the id.
  if (column.avatar !== true || column.fk !== undefined || column.person === true) return content;

  const value = row[column.name];
  const masked = column.pii === true || maskedColumnsOf(row).includes(column.name);
  if (masked || value === null || value === undefined || String(value).trim() === '') {
    return content;
  }
  // The row's own picture, when the page has a picture column; its initials when it has none, or the picture fails.
  const src = rowPicture(column, row, context);
  return (
    <span data-part="cell-avatar" className="inline-flex min-w-0 items-center gap-1.5">
      <Avatar name={String(value)} size="xs" {...(src === undefined ? {} : { src })} />
      {content}
    </span>
  );
}

/** The same-origin picture a row's picture column names for an avatar beside one of its own values; undefined when there is none to draw. */
function rowPicture(column: GridColumnSpec, row: GridRow, context: CellContext): string | undefined {
  const from = column.avatarFrom ?? context.pictureColumns?.[0];
  if (from === undefined || from === column.name || (column.avatarFrom !== undefined && context.pictureColumns !== undefined && !context.pictureColumns.includes(from))) return undefined;
  const ref = parseRefList(row[from])[0];
  const file = ref === undefined ? undefined : context.files?.get(ref);
  return file === undefined || file === null || !file.mime.startsWith('image/') ? undefined : file.contentPath;
}

/**
 * Render one cell's content for a column spec. Pure dispatch on
 * `semantic`/`logicalType`; interactive treatments (FK chip, unmask toggle)
 * stop propagation so row-open clicks stay intact.
 */
function CellContent({
  column,
  row,
  context = {},
}: {
  column: GridColumnSpec;
  row: GridRow;
  context?: CellContext | undefined;
}): ReactNode {
  const t = useMaybeT();
  const custom = useCustomCellRenderer();
  const value = row[column.name];
  const maskedByServer = maskedColumnsOf(row).includes(column.name);

  if (maskedByServer) return <MaskedCell value={null} revealable={false} context={context} />;
  if (column.pii && value !== null && value !== undefined) {
    return <MaskedCell value={value} revealable={context.canUnmask === true} context={context} />;
  }
  /*
   * A host-drawn cell (`custom-cells.tsx`) comes after the masking, which a
   * host must not be able to skip, and before everything else: it may draw an
   * empty value too.
   */
  if (custom !== null) {
    const drawn = custom(column, row);
    if (drawn !== undefined) return drawn;
  }
  // What a limit has left for a pool, beside what it has taken of its size.
  if (column.semantic === 'capacity-left') return <CapacityLeftCell row={row} left={value} />;
  // What a limit has taken from the row, sold and held of its size.
  if (column.semantic === 'capacity-bar') return <CapacityBarCell row={row} value={value} />;
  if (value === null || value === undefined) return EMPTY_CELL;

  /*
   * An explicit `display` block wins over the semantic chain below, and it has
   * to be tested BEFORE it because a derived value has no useful `semantic` or
   * `logicalType` — a computed invoice total would otherwise fall all the way
   * through to the plain mono-string branch and render `1367.28` unformatted.
   *
   * Opt-in by construction: absent on every generated page, so a page that
   * does not carry one renders exactly what it rendered before.
   */
  if (column.display !== undefined) {
    return (
      <MonoText
        data-part="cell-display"
        className={column.display.kind === 'currency' ? 'truncate font-semibold' : 'truncate'}
      >
        {formatDisplayValue(value, column.display, {
          locale: context.locale,
          currency: cellCurrencyOf(column, row, context.currency),
        })}
      </MonoText>
    );
  }

  /* Every text-shaped cell truncates. The grid cell is a flex container, so its
     children are blockified and `truncate` bites — but only the plain-string and
     url branches ever set it, so a long email or uuid escaped its column and
     painted over the next one's pill (visible in any table with a mono column
     narrower than its values). The comp ellipsizes all of them. */
  if (column.semantic === 'money') {
    return (
      <MonoText data-part="cell-money" className="truncate font-semibold">
        {formatMoneyCell(column, row, { locale: context.locale, currency: context.currency })}
      </MonoText>
    );
  }

  if (column.fk !== undefined) {
    return <FkChipCell column={column} row={row} value={value} context={context} />;
  }
  if (column.person === true) return <PersonCell id={String(value)} avatar={column.avatar !== false} />;

  /* A chip is clipped inside its cell, as the FK chip is: a long word ("The
     Customiser design") ends in an ellipsis rather than painting over the next
     column, and the whole word is its title. */
  if (column.semantic === 'status-workflow') {
    const tone = enumTone(column, String(value));
    const label = column.enumLabels?.[String(value)] ?? String(value);
    return (
      <StatusPill status={String(value)} {...(tone === undefined ? {} : { tone })} className="max-w-full" title={label} data-part="cell-enum">
        <span className="truncate">{label}</span>
      </StatusPill>
    );
  }
  // A choice column: its word for the value, when it has one, in its tone.
  if (column.semantic === 'category-enum' || column.logicalType === 'enum' || column.enumLabels !== undefined) {
    const label = column.enumLabels?.[String(value)] ?? String(value);
    return (
      <Badge tone={enumTone(column, String(value)) ?? 'neutral'} className="max-w-full" title={label} data-part="cell-enum">
        <span className="truncate">{label}</span>
      </Badge>
    );
  }

  if (column.logicalType === 'boolean') {
    return value === true ? (
      <Check data-part="cell-bool-true" className="size-4 text-pos" aria-label={t('ui:widgets.tables.trueLabel', 'true')} role="img" />
    ) : (
      <X data-part="cell-bool-false" className="size-4 text-fg-subtle" aria-label={t('ui:widgets.tables.falseLabel', 'false')} role="img" />
    );
  }

  /*
   * A moment, told as how long ago — never a DATE. A date-only column that
   * carries a timestamp's meaning (`order_date`, tagged `event-timestamp`) is
   * still a calendar day: read as a moment it is that day's midnight, and an
   * order dated today read "17h ago" all afternoon. It falls to the date
   * branch below, which prints the day.
   */
  if (
    column.logicalType !== 'date' &&
    (column.semantic === 'created-at' ||
      column.semantic === 'updated-at' ||
      column.semantic === 'event-timestamp' ||
      column.logicalType === 'timestamp' ||
      column.logicalType === 'timestamptz')
  ) {
    return (
      <span data-part="cell-timestamp" title={formatAbsoluteTime(value, context.locale)} className="truncate whitespace-nowrap text-fg-muted">
        {formatRelativeTime(value, { locale: context.locale })}
      </span>
    );
  }

  if (column.logicalType === 'date') {
    // Calendar day, never the raw wire instant — pg DATE arrives as the
    // writer's local midnight in UTC, the wrong day for any viewer ahead of
    // the writer (dateOnlyValue in column-spec.ts holds the decode contract).
    return (
      <span data-part="cell-date" title={dateOnlyValue(value)} className="truncate whitespace-nowrap">
        {formatCalendarDate(value, context.locale)}
      </span>
    );
  }

  if (column.semantic === 'email') {
    return <MonoText data-part="cell-email" className="truncate">{String(value)}</MonoText>;
  }
  // A `file` block, and a value this page's resolve call recognised.
  // Everything else about this column keeps rendering exactly as it did — an
  // unresolved value falls through to the link branch below, which is what a
  // foreign URL in a file column should look like.
  if (column.file !== undefined && value !== null && value !== undefined && String(value).trim() !== '') {
    if (column.file.multiple === true) {
      /*
       * A LIST column: the first file's chip, plus a count of the
       * rest. A row is one line high, so showing every chip would either wrap
       * the row or truncate to the same thing this says explicitly.
       *
       * Falls through to the link branch when NOTHING in the list resolved,
       * which is the same rule the single-value branch follows: a column full
       * of foreign links renders as it did before the block existed.
       */
      const refs = parseRefList(value);
      const resolvedRefs = refs
        .map((ref) => context.files?.get(ref))
        .filter((file): file is ResolvedFile => file !== undefined && file !== null);
      const first = resolvedRefs[0];
      if (first !== undefined) {
        return (
          <span data-part="cell-file-list" className="inline-flex min-w-0 items-center gap-1.5">
            <FileCell column={column} file={first} context={context} />
            {refs.length > 1 ? (
              <span
                data-part="cell-file-more"
                className="shrink-0 rounded bg-surface-3 px-1.5 py-0.5 text-xs text-fg-muted"
                // The names of what the badge is counting, so the row does not
                // have to be opened to find out.
                title={resolvedRefs
                  .slice(1)
                  .map((file) => file.filename)
                  .join(', ')}
              >
                {`+${String(refs.length - 1)}`}
              </span>
            ) : null}
          </span>
        );
      }
    } else {
      const resolved = context.files?.get(String(value));
      if (resolved !== undefined && resolved !== null) {
        return <FileCell column={column} file={resolved} context={context} />;
      }
    }
  }

  if (column.semantic === 'url' || column.semantic === 'image-url') {
    // A link only to a web address, a path on this site, an e-mail address or a phone number: `javascript:`,
    // `data:` and any other scheme read as text.
    const href = urlCellHref(String(value));
    if (href === null) {
      return (
        <span data-part="cell-url-text" className="truncate">
          {String(value)}
        </span>
      );
    }
    // A web address opens beside the list, as before; an e-mail address or a phone number goes to the app that takes it.
    const away = !/^(?:mailto|tel):/i.test(href);
    return (
      <a
        data-part="cell-url"
        href={href}
        {...(away ? { target: '_blank', rel: 'noreferrer' } : {})}
        onClick={(event) => event.stopPropagation()}
        className="truncate font-medium text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent"
      >
        {String(value)}
      </a>
    );
  }

  if (column.semantic === 'percent') {
    const amount = typeof value === 'number' ? value : Number(value);
    return <MonoText data-part="cell-percent" className="truncate">{Number.isFinite(amount) ? `${String(amount)}%` : String(value)}</MonoText>;
  }

  // A place and an area read as what they are, not as the JSON that stores them.
  if (column.logicalType === 'json' || typeof value === 'object') {
    const place = placeValueOf(value);
    if (place !== null) {
      return (
        <span data-part="cell-place" className="flex min-w-0 items-center gap-1.5">
          <span className="truncate">{place.name ?? coordinateText(place)}</span>
          {place.by === 'town' && (
            <span data-part="cell-place-by-town" className="shrink-0 rounded-sm border border-dashed border-border px-1 text-caption text-fg-subtle">
              {t('ui:widgets.geo.mapBubble.byTown', 'by town')}
            </span>
          )}
        </span>
      );
    }
    const area = areaValueOf(value);
    if (area !== null) {
      return (
        <span data-part="cell-area" className="truncate">
          {t('ui:widgets.geo.area.points', 'Area · {count, plural, one {# point} other {# points}}', { count: pointCount(area) })}
        </span>
      );
    }
  }

  if (column.logicalType === 'json') {
    return <MonoText className="truncate text-caption text-fg-muted">{JSON.stringify(value)}</MonoText>;
  }

  if (column.mono || column.semantic === 'pk-id' || column.semantic === 'external-id' || column.logicalType === 'uuid' || isPlainNumber(column)) {
    return <MonoText className="truncate">{String(value)}</MonoText>;
  }

  // A text people are mentioned in reads as it was typed: `@Name`, not the stored form.
  return <span className="truncate">{mentionText(String(value))}</span>;
}

function isPlainNumber(column: GridColumnSpec): boolean {
  return (
    column.logicalType === 'integer' ||
    column.logicalType === 'bigint' ||
    column.logicalType === 'decimal' ||
    column.logicalType === 'float'
  );
}

/** Utility: the flex alignment class for a column (mono numbers end-align). */
export function cellAlignClass(column: GridColumnSpec): string {
  return columnAlign(column) === 'end' ? 'justify-end text-end' : 'justify-start text-start';
}
