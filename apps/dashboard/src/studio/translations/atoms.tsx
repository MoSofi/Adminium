// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The place's small parts, drawn as the comp draws them: the chip, the
 * written bar with its hatched AI share, a cell's counts as icon + number, the
 * package tile, the empty and refused states, and the number and date
 * formatters every screen of the place shares.
 */
import { getFormatters } from '@adminium/i18n';
import { CircleDashed, Globe, Hexagon, History, Lock, Palette, Puzzle, Scale, Sparkles, Store, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@adminium/ui';

import type { LanguageCounts, PackageKind } from '../../api/i18n.js';
import { getI18nInstance, t } from '../../i18n/t.js';

export function fmt() {
  return getFormatters(getI18nInstance()?.language ?? 'en-US');
}

/** A whole number in a mono data cell: Latin digits, grouped. */
export function num(n: number): string {
  return fmt().number(n, { ctx: 'data' });
}

/** "8 Dec": a chip's date. */
export function shortDate(at: number): string {
  try {
    return new Intl.DateTimeFormat(getI18nInstance()?.language ?? 'en-US', { day: 'numeric', month: 'short' }).format(new Date(at));
  } catch {
    return new Date(at).toISOString().slice(0, 10);
  }
}

/** "6 Mar 2027": a date a person acts by. */
export function longDate(at: number): string {
  return fmt().date(at, 'medium');
}

/** Kilobytes: one decimal under ten ("2.1"), whole above ("1,079"). */
export function kb(bytes: number): string {
  const n = bytes / 1024;
  const digits = n === 0 || n >= 10 ? 0 : 1;
  return fmt().number(n, { ctx: 'data', minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export type ChipTone = 'muted' | 'info' | 'pos' | 'warn' | 'line' | 'accent';

const CHIP_TONE: Record<ChipTone, string> = {
  muted: 'bg-surface-3 text-fg-muted',
  info: 'bg-info-soft-solid text-info',
  pos: 'bg-pos-soft-solid text-pos',
  warn: 'bg-warn-soft-solid text-warn',
  line: 'border border-border-strong bg-surface text-fg-muted',
  accent: 'bg-accent-soft-solid text-accent',
};

/** `p7-chip`: 11/700, lh 1.5, r20. */
export function Chip({ tone = 'muted', icon: Icon, children, testId }: { tone?: ChipTone; icon?: LucideIcon; children: ReactNode; testId?: string }): ReactNode {
  return (
    <span data-testid={testId} className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-[20px] px-2 py-px text-[11px] font-bold leading-[1.5]', CHIP_TONE[tone])}>
      {Icon === undefined ? null : <Icon aria-hidden="true" className="size-3 shrink-0" />}
      {children}
    </span>
  );
}

/** `lc-bar`: 5 px tall, written in accent and the AI share hatched after it. */
export function WrittenBar({ percent, aiPercent, wide = false }: { percent: number; aiPercent: number; wide?: boolean }): ReactNode {
  const ai = Math.max(0, Math.min(aiPercent, percent));
  return (
    <span aria-hidden="true" className={cn('flex h-[5px] w-full overflow-hidden rounded-full bg-surface-3', wide ? 'flex-1' : 'max-w-[72px]')}>
      <i className="block w-[var(--done)] bg-accent" style={{ '--done': `${percent - ai}%` }} />
      <b className="block w-[var(--ai)] bg-[repeating-linear-gradient(135deg,var(--color-info)_0_2px,transparent_2px_4px)] opacity-90" style={{ '--ai': `${ai}%` }} />
    </span>
  );
}

export const COUNT_ICON = { untranslated: CircleDashed, englishChanged: History, aiDraft: Sparkles, locked: Lock } as const;
const COUNT_TONE = { untranslated: 'text-fg-muted', englishChanged: 'text-warn', aiDraft: 'text-info', locked: 'text-fg-subtle' } as const;

/** `lc-n`: up to four counts as icon + number, zeros hidden. Read aloud through the cell's own label. */
export function CellCounts({ counts }: { counts: Pick<LanguageCounts, 'untranslated' | 'englishChanged' | 'aiDraft' | 'locked'> }): ReactNode {
  const shown = (['untranslated', 'englishChanged', 'aiDraft', 'locked'] as const).filter((key) => counts[key] > 0);
  if (shown.length === 0) return null;
  return (
    <span aria-hidden="true" className="flex flex-wrap gap-x-[7px] gap-y-0.5 font-mono text-[10.5px] font-semibold">
      {shown.map((key) => {
        const Icon = COUNT_ICON[key];
        return (
          <span key={key} className={cn('inline-flex items-center gap-0.5', COUNT_TONE[key])} data-count={key}>
            <Icon className="size-[11px]" />
            {num(counts[key])}
          </span>
        );
      })}
    </span>
  );
}

/** A cell's counts in words, for its `aria-label`. */
export function cellLabel(language: string, counts: LanguageCounts): string {
  return t(
    'studio:translations.cell.label',
    '{language}: {percent}% written; {untranslated} untranslated, {changed} English changed, {ai} AI draft, {locked} locked',
    { language, percent: counts.percent, untranslated: counts.untranslated, changed: counts.englishChanged, ai: counts.aiDraft, locked: counts.locked },
  );
}

export const KIND_ICON: Record<PackageKind, LucideIcon> = { core: Hexagon, kit: Scale, app: Store, addon: Puzzle, skin: Palette, site: Globe };

/** `pk-tile`: 44 px, r12, the accent's tint. */
export function PackageTile({ kind }: { kind: PackageKind }): ReactNode {
  const Icon = KIND_ICON[kind];
  return (
    <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-[12px] bg-accent-soft-solid text-accent">
      <Icon className="size-5" />
    </span>
  );
}

/** `es`: icon 52 px r14, h2 16.5/800, p 13 lh 1.55; at most one or two ways on. */
export function EmptyState({ icon: Icon, title, body, children, testId }: { icon: LucideIcon; title: string; body: ReactNode; children?: ReactNode; testId?: string }): ReactNode {
  return (
    <div className="flex flex-col items-center gap-2.5 px-6 py-14 text-center" data-testid={testId}>
      <span aria-hidden="true" className="grid size-[52px] place-items-center rounded-[14px] bg-surface-3 text-fg-muted">
        <Icon className="size-6" />
      </span>
      <h2 className="text-[16.5px] font-extrabold tracking-[-0.01em] text-fg">{title}</h2>
      <div className="flex max-w-[56ch] flex-col gap-2 text-[13px] leading-[1.55] text-fg-muted">{body}</div>
      {children === undefined ? null : <div className="mt-1.5 flex flex-wrap justify-center gap-2.5">{children}</div>}
    </div>
  );
}

/** `p7-card`: r14, the surface, one border. */
export const CARD = 'overflow-hidden rounded-[14px] border border-border bg-surface shadow-[var(--shadow)]';

/** `tb-tr` heads: 10.5/700 upper. */
export const HEAD_CELL = 'text-[10.5px] font-bold uppercase tracking-[0.05em] text-fg-subtle';

/** The comp's tab: 13.5/700 links, a 2px accent rule under the one on show (the Analytics place's). */
export const TAB =
  'inline-flex items-center border-b-2 border-transparent px-0.5 pb-3 pt-3.5 text-[13.5px] font-bold text-fg-muted hover:text-fg ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent aria-[current=page]:border-accent aria-[current=page]:text-fg';

/** `p7-link`: 12.5/700. */
export const LINK = 'inline-flex items-center gap-1 rounded-[4px] text-[12.5px] font-bold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

/** A part's name, as the editor's rows and the package head say it. */
export function partName(part: string): string {
  switch (part) {
    case 'staff':
      return t('studio:translations.part.staff', 'Staff screens');
    case 'customer':
      return t('studio:translations.part.customer', 'Customer screens');
    case 'shared':
      return t('studio:translations.part.shared', 'Shared');
    case 'manifest':
      return t('studio:translations.part.manifest', 'Labels');
    case 'legal':
      return t('studio:translations.part.legal', 'Legal');
    default:
      return part;
  }
}

/** A part's short tag on a row: STAFF, CUSTOMER, LABEL… */
export function partTag(part: string): string {
  switch (part) {
    case 'staff':
      return t('studio:translations.partTag.staff', 'Staff');
    case 'customer':
      return t('studio:translations.partTag.customer', 'Customer');
    case 'shared':
      return t('studio:translations.partTag.shared', 'Shared');
    case 'manifest':
      return t('studio:translations.partTag.manifest', 'Label');
    case 'legal':
      return t('studio:translations.partTag.legal', 'Legal');
    default:
      return part;
  }
}

/** Where the place's pages live. A site has no scope: its address is `site:<key>`. */
export const PLACE = '/studio/translations';
export const packageAddress = (scope: string): string => `${PLACE}/${encodeURIComponent(scope)}`;
export const editorAddress = (scope: string, tag: string): string => `${PLACE}/${encodeURIComponent(scope)}/${encodeURIComponent(tag)}`;
export const siteScope = (key: string): string => `site:${key}`;

/** The language every package is written in: not a column, it is the source. */
export const SOURCE_TAG = 'en-US';
