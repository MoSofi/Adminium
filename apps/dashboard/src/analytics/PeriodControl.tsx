// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The place's one period and its "Compare with": two buttons and a note, at the end of the tab band.
 *
 * - The period button names the choice and its dates ("7 days · 4–10 Dec") and opens the menu: Today, 7 days,
 *   30 days, This month, Last month, Custom…, each with its dates, and under them the zone "This month" is counted in.
 *   Custom… opens a small From / To picker over the same button.
 * - "Compare with:" opens Period before / Same period last year, each with its dates, and the rule for a figure with
 *   nothing to compare.
 * - "Applies to n of m figures" when some figures keep a window of their own (they say so with a chip).
 *
 * The dates are only read here, in the business's time zone; what a figure counts is always the server's.
 */
import { CalendarDays, ChevronDown, Lock } from 'lucide-react';
import { useId, useRef, useState, type ReactNode } from 'react';
import {
  Button,
  DateInput,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioDotItem,
  DropdownMenuRadioGroup,
  DropdownMenuTrigger,
  Popover,
  PopoverAnchor,
  PopoverContent,
  cn,
} from '@adminium/ui';

import { getI18nInstance, t } from '../i18n/t.js';
import {
  CUSTOM_DAYS_MAX,
  NAMED_PERIODS,
  compareSpanOf,
  customRangeOf,
  customRangeProblem,
  spanLabel,
  spanOf,
  todayIn,
  type Compare,
  type NamedPeriod,
} from './period.js';

/** The comp's control: 36 high, r10, 11 across, 12.5 px; open, an accent ring. */
export const CONTROL =
  'inline-flex h-9 items-center gap-[7px] rounded-[10px] border border-border-strong bg-surface px-[11px] text-[12.5px] leading-[normal] text-fg ' +
  'hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ' +
  'data-[state=open]:border-accent data-[state=open]:ring-[3px] data-[state=open]:ring-accent-soft [&_svg]:size-4 [&_svg]:shrink-0';

const MENU_NOTE = 'mt-1 border-t border-border px-2.5 pb-1 pt-2 text-[11.5px] leading-[1.45] text-fg-muted';

export interface FiguresApplied {
  /** Figures that follow the place's period. */
  n: number;
  /** Figures on the board. */
  m: number;
}

export interface PeriodControlProps {
  period: string;
  compare: Compare;
  /** The business's time zone. */
  zone: string;
  /** How many of the shown figures follow the period; null hides the note (nothing counted yet, or all follow). */
  applies?: FiguresApplied | null | undefined;
  onPeriod: (period: string) => void;
  onCompare: (compare: Compare) => void;
  /** Today in the business's zone, for tests and stories; read from the clock otherwise. */
  today?: string | undefined;
}

function locale(): string {
  return getI18nInstance()?.language ?? 'en-US';
}

export function periodName(period: NamedPeriod | 'custom'): string {
  switch (period) {
    case 'today':
      return t('analytics.period.today', 'Today');
    case '7d':
      return t('analytics.period.days7', '7 days');
    case '30d':
      return t('analytics.period.days30', '30 days');
    case 'month':
      return t('analytics.period.month', 'This month');
    case 'last-month':
      return t('analytics.period.lastMonth', 'Last month');
    default:
      return t('analytics.period.customShort', 'Custom');
  }
}

export function compareName(compare: Compare): string {
  return compare === 'year' ? t('analytics.compare.year', 'Same period last year') : t('analytics.compare.prior', 'Period before');
}

export function PeriodControl({ period, compare, zone, applies, onPeriod, onCompare, today: todayProp }: PeriodControlProps): ReactNode {
  const today = todayProp ?? todayIn(zone);
  const lang = locale();
  const named = (NAMED_PERIODS as readonly string[]).includes(period) ? (period as NamedPeriod) : null;
  const span = spanOf(period, today);
  const [customOpen, setCustomOpen] = useState(false);
  // "Custom…" opens the picker once the menu has closed: opened while it closes, the menu's focus going back to
  // the button would land outside the picker and shut it at once.
  const customNext = useRef(false);
  const label = (one: string) => {
    const days = spanOf(one, today);
    return days === null ? '' : spanLabel(days, lang, today);
  };
  const compareLabel = (one: Compare) => {
    const days = compareSpanOf(period, one, today);
    return days === null ? '' : spanLabel(days, lang, today);
  };
  return (
    <div className="flex flex-wrap items-center gap-2 py-2" data-part="period-control">
      {/* Both menus are non-modal: a modal menu hides the page from assistive technology while its controls stay
          focusable, and a short list of choices has no need to shut the page off. */}
      <Popover open={customOpen} onOpenChange={setCustomOpen}>
        <DropdownMenu modal={false}>
          <PopoverAnchor asChild>
            <DropdownMenuTrigger className={cn(CONTROL, customOpen && 'border-accent ring-[3px] ring-accent-soft')} data-part="period-button">
              <CalendarDays aria-hidden="true" />
              <b className="font-bold">{periodName(named ?? 'custom')}</b>
              {span === null ? null : <span className="font-mono text-[11.5px] tabular-nums text-fg-muted">{spanLabel(span, lang, today)}</span>}
              <ChevronDown aria-hidden="true" />
            </DropdownMenuTrigger>
          </PopoverAnchor>
          <DropdownMenuContent
            align="end"
            className="w-[248px] rounded-[12px] p-1.5"
            onCloseAutoFocus={(event) => {
              if (!customNext.current) return;
              customNext.current = false;
              event.preventDefault();
              setCustomOpen(true);
            }}
          >
            <DropdownMenuLabel>{t('analytics.period.menu', 'Period')}</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={named ?? 'custom'} onValueChange={(value) => (value === 'custom' ? undefined : onPeriod(value))}>
              {NAMED_PERIODS.map((one) => (
                <DropdownMenuRadioDotItem key={one} value={one} trailing={<span className="font-mono tabular-nums">{label(one)}</span>}>
                  {periodName(one)}
                </DropdownMenuRadioDotItem>
              ))}
              <DropdownMenuRadioDotItem
                value="custom"
                onSelect={() => {
                  customNext.current = true;
                }}
                trailing={named === null && span !== null ? <span className="font-mono tabular-nums">{spanLabel(span, lang, today)}</span> : undefined}>
                {t('analytics.period.custom', 'Custom…')}
              </DropdownMenuRadioDotItem>
            </DropdownMenuRadioGroup>
            <p className={MENU_NOTE}>{t('analytics.period.zoneNote', '“This month” is counted in the business’s time zone ({zone}).', { zone })}</p>
          </DropdownMenuContent>
        </DropdownMenu>
        <PopoverContent align="start" className="w-[330px] p-3.5 leading-[normal]" aria-label={t('analytics.custom.title', 'Custom period')}>
          {customOpen ? (
            <CustomPeriod
              today={today}
              initial={customRangeOf(period) ?? span ?? { from: today, to: today }}
              onCancel={() => setCustomOpen(false)}
              onApply={(from, to) => {
                setCustomOpen(false);
                onPeriod(`${from}..${to}`);
              }}
            />
          ) : null}
        </PopoverContent>
      </Popover>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger className={CONTROL} data-part="compare-button">
          <span className="font-semibold text-fg-muted">{t('analytics.compare.label', 'Compare with:')}</span>
          <b className="font-bold">{compareName(compare)}</b>
          <ChevronDown aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-[270px] rounded-[12px] p-1.5">
          <DropdownMenuLabel>{t('analytics.compare.menu', 'Compare with')}</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={compare} onValueChange={(value) => onCompare(value === 'year' ? 'year' : 'prior')}>
            {(['prior', 'year'] as const).map((one) => (
              <DropdownMenuRadioDotItem key={one} value={one} trailing={<span className="font-mono tabular-nums">{compareLabel(one)}</span>}>
                {compareName(one)}
              </DropdownMenuRadioDotItem>
            ))}
          </DropdownMenuRadioGroup>
          <p className={MENU_NOTE}>{t('analytics.compare.note', 'A figure with no data for the compared period shows no change rather than +100%.')}</p>
        </DropdownMenuContent>
      </DropdownMenu>
      {applies === null || applies === undefined ? null : (
        <span className="inline-flex items-center gap-[5px] ps-1 text-[12px] font-semibold text-fg-muted" data-part="period-applies">
          <Lock aria-hidden="true" className="size-[13px]" />
          {t('analytics.period.applies', 'Applies to {n} of {m} figures', { n: String(applies.n), m: String(applies.m) })}
        </span>
      )}
    </div>
  );
}

/** From / To, both days in, none to come, at most 400 days; Apply is the only way out that changes anything. */
function CustomPeriod({ today, initial, onCancel, onApply }: { today: string; initial: { from: string; to: string }; onCancel: () => void; onApply: (from: string, to: string) => void }) {
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const fromId = useId();
  const toId = useId();
  const problemId = useId();
  const filled = from !== '' && to !== '';
  const problem = filled ? customRangeProblem({ from, to }, today) : null;
  const words = {
    order: t('analytics.custom.order', 'The first day comes before the last.'),
    future: t('analytics.custom.future', 'Pick days up to today.'),
    long: t('analytics.custom.long', 'Pick at most {n} days.', { n: String(CUSTOM_DAYS_MAX) }),
  };
  return (
    <form
      className="flex flex-col gap-2.5"
      onSubmit={(event) => {
        event.preventDefault();
        if (filled && problem === null) onApply(from, to);
      }}
    >
      <p className="text-[10.5px] font-extrabold uppercase tracking-[.06em] text-fg-subtle">{t('analytics.custom.title', 'Custom period')}</p>
      <div className="grid grid-cols-2 gap-3">
        <label htmlFor={fromId} className="flex flex-col gap-1.5 text-[12px] font-bold text-fg-muted">
          {t('analytics.custom.from', 'From')}
          <DateInput id={fromId} value={from} max={today} onChange={(event) => setFrom(event.target.value)} aria-describedby={problem === null ? undefined : problemId} />
        </label>
        <label htmlFor={toId} className="flex flex-col gap-1.5 text-[12px] font-bold text-fg-muted">
          {t('analytics.custom.to', 'To')}
          <DateInput id={toId} value={to} max={today} onChange={(event) => setTo(event.target.value)} aria-describedby={problem === null ? undefined : problemId} />
        </label>
      </div>
      {problem === null ? (
        <p className="text-[12px] text-fg-muted">{t('analytics.custom.note', 'Up to {n} days.', { n: String(CUSTOM_DAYS_MAX) })}</p>
      ) : (
        <p id={problemId} role="alert" className="text-[12px] font-semibold text-danger">
          {words[problem]}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          {t('common.cancel', 'Cancel')}
        </Button>
        <Button type="submit" variant="primary" size="sm" disabled={!filled || problem !== null}>
          {t('analytics.custom.apply', 'Apply')}
        </Button>
      </div>
    </form>
  );
}
