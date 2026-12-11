// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Tracking › Presets (frames 1a and 1b): six cards in one radio group, each saying what it turns on and what
 * visitors see. A preset sets every switch in What is counted; any other set of switches is Custom, whose card names
 * what differs from the preset it grew from, with a way back.
 *
 * An updated server keeps counting exactly what it counted before; until one of the new measures is turned on (or
 * the card is put away in this browser), a card above says "New measures are available — they stay off until you
 * turn them on" and lists them.
 */
import { Megaphone, Earth, Languages, MonitorSmartphone, Signpost, Sparkles, TriangleAlert, Undo2, Users, X, type LucideIcon } from 'lucide-react';
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Button, cn } from '@adminium/ui';

import { t } from '../../../i18n/t.js';
import { presetOf, withPreset, type MeasureId, type Preset } from '../../../tracking/trackingApi.js';
import { MEASURE_WORDS, PRESET_WORDS } from '../../../tracking/trackingWords.js';
import { SM } from '../../../tracking/WhatIsCounted.js';
import { customDiff, NEW_TOTALS, newMeasuresWaiting, type PartProps } from './trackingModel.js';

const ORDER: readonly Preset[] = ['off', 'countsAsBefore', 'counts', 'perVisitor', 'everything', 'custom'];

const NEW_ICONS: Readonly<Partial<Record<MeasureId, LucideIcon>>> = {
  visitors: Users,
  source: Signpost,
  campaign: Megaphone,
  country: Earth,
  device: MonitorSmartphone,
  language: Languages,
};

/** Where this browser keeps that the update card was put away. */
export const NEW_MEASURES_KEY = 'adm.tracking.newMeasures';

function dismissed(): boolean {
  try {
    return window.localStorage.getItem(NEW_MEASURES_KEY) === 'away';
  } catch {
    return false;
  }
}

export function PresetsPart({ state, draft, setDraft, dirty, busy, save, cancel, go }: PartProps): ReactNode {
  const headingId = useId();
  const [away, setAway] = useState(dismissed);
  const cards = useRef<(HTMLDivElement | null)[]>([]);
  const chosen = presetOf(draft.signals);
  const update = !away && newMeasuresWaiting(state.tracking);
  const savedPreset = presetOf(state.tracking.signals);

  function putAway(): void {
    try {
      window.localStorage.setItem(NEW_MEASURES_KEY, 'away');
    } catch {
      // Put away for this page only.
    }
    setAway(true);
  }

  function choose(preset: Preset): void {
    if (state.editable && preset !== 'custom') setDraft(withPreset(draft, preset, Date.now()));
  }

  function onKey(event: KeyboardEvent<HTMLDivElement>, index: number): void {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      choose(ORDER[index]!);
      return;
    }
    if (step === 0) return;
    event.preventDefault();
    const rtl = getComputedStyle(event.currentTarget).direction === 'rtl' && (event.key === 'ArrowLeft' || event.key === 'ArrowRight');
    let next = index;
    // Custom is never chosen by a key: it is what the switches make.
    do next = (next + (rtl ? -step : step) + ORDER.length) % ORDER.length;
    while (ORDER[next] === 'custom');
    choose(ORDER[next]!);
    cards.current[next]?.focus();
  }

  const diff = customDiff(draft);
  const loweredIds = new Set(state.lowerings.map((one) => one.signal));
  return (
    <div className="flex flex-col gap-[18px]">
      {update ? (
        <div role="status" className="flex items-start gap-[11px] rounded-[12px] border border-accent/25 bg-accent-soft px-[15px] py-[13px] text-body-sm text-fg" data-testid="tracking-new-measures">
          <Sparkles aria-hidden className="size-[18px] shrink-0 text-accent" />
          <div className="min-w-0 flex-1">
            <div className="text-[13.5px] font-bold">{t('tracking:update.title', 'New measures are available — they stay off until you turn them on')}</div>
            <p className="mt-[3px]">{t('tracking:update.before', 'This server still counts exactly what it counted before.')}</p>
            <ul className="my-2 grid grid-cols-3 gap-x-3.5 gap-y-1.5 max-sm:grid-cols-1">
              {NEW_TOTALS.map((id) => {
                const Icon = NEW_ICONS[id] ?? Users;
                return (
                  <li key={id} className="flex items-center gap-[7px] text-body-sm font-bold text-fg">
                    <Icon aria-hidden className="size-[15px] text-accent" />
                    {MEASURE_WORDS[id]().name}
                  </li>
                );
              })}
            </ul>
            <p className="text-[12px] leading-normal text-fg-muted">
              {t(
                'tracking:update.help',
                'These six just count: no cookie and no banner. Your privacy notice must name them; Tracking writes the paragraph for you. Also new, and off: the full referring address, the small script’s measures, clicks, app screens and a signed-in customer’s views.',
              )}
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
              <Button className={SM} onClick={() => go('what')}>
                {t('tracking:update.choose', 'Choose what to turn on')}
              </Button>
              <Button variant="ghost" className={SM} onClick={putAway}>
                {t('tracking:update.notNow', 'Not now')}
              </Button>
            </div>
          </div>
          <button type="button" aria-label={t('tracking:update.dismiss', 'Dismiss this card')} onClick={putAway} className="grid size-[34px] shrink-0 place-items-center rounded-[9px] border border-border-strong bg-surface text-fg-muted">
            <X aria-hidden className="size-[15px]" />
          </button>
        </div>
      ) : null}
      <section aria-labelledby={headingId} className="overflow-hidden rounded-[14px] border border-border bg-surface shadow-card">
        <div className="border-b border-border px-5 py-[18px]">
          <h2 id={headingId} className="text-section text-fg">
            {t('tracking:presets.heading', 'Presets')}
          </h2>
          <p className="mt-[3px] text-body-sm text-fg-muted">
            {t('tracking:presets.sub', 'A preset sets every switch in What is counted. Change one switch and the preset becomes Custom, which names what differs.')}
          </p>
        </div>
        <div role="radiogroup" aria-labelledby={headingId} aria-readonly={state.editable ? undefined : true} className="grid grid-cols-3 gap-3 px-5 py-[18px] max-lg:grid-cols-2 max-sm:grid-cols-1">
          {ORDER.map((preset, index) => {
            const words = PRESET_WORDS[preset]();
            const on = preset === chosen;
            const chip =
              update && preset === savedPreset
                ? { text: t('tracking:presets.kept', 'Kept from before the update'), tone: 'bg-accent-soft-solid text-accent' }
                : preset === 'countsAsBefore'
                  ? { text: t('tracking:presets.oldName', 'What 0.3.95 called Counts only'), tone: 'bg-surface-3 text-fg-muted' }
                  : preset === 'counts'
                    ? { text: t('tracking:presets.freshStart', 'New servers start here'), tone: 'bg-surface-3 text-fg-muted' }
                    : null;
            const custom = preset === 'custom';
            const showDiff = custom && chosen === 'custom';
            const plusNames = diff.plus.map((id) => (loweredIds.has(id) ? t('tracking:presets.asksLess', '{name} (asks less outside the EU)', { name: MEASURE_WORDS[id]().name }) : MEASURE_WORDS[id]().name));
            // The card holds the radio and, beside it, Custom's "Back to …" button: a button may not sit inside a radio.
            // The radio's ::after spans the whole card, so a press anywhere on it still chooses, and draws its focus ring.
            return (
              <div
                key={preset}
                className={cn('relative flex min-w-0 flex-col gap-[9px] rounded-[14px] border-[1.5px] p-4 text-start text-fg', on ? 'border-accent bg-accent-soft' : 'border-border-strong bg-surface')}
                data-testid={`preset-card-${preset}`}
              >
                <div
                  ref={(node) => {
                    cards.current[index] = node;
                  }}
                  role="radio"
                  aria-checked={on}
                  aria-disabled={custom || !state.editable ? true : undefined}
                  tabIndex={on ? 0 : -1}
                  onClick={() => choose(preset)}
                  onKeyDown={(event) => onKey(event, index)}
                  className={cn(
                    'flex min-w-0 flex-col gap-[9px] outline-none after:absolute after:-inset-[1.5px] after:rounded-[14px] focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-accent',
                    custom || !state.editable ? 'cursor-default' : 'cursor-pointer',
                  )}
                  data-testid={`preset-${preset}`}
                >
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className={cn('grid size-[18px] shrink-0 place-items-center rounded-full border-2', on ? 'border-accent' : 'border-[var(--color-fg-subtle)]')}>
                      {on ? <span className="size-2 rounded-full bg-accent" /> : null}
                    </span>
                    <h3 className="text-[14px] font-extrabold">{words.name}</h3>
                    {chip === null ? null : <span className={cn('ms-auto inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold', chip.tone)}>{chip.text}</span>}
                  </div>
                  <div>
                    <div className="text-micro uppercase text-fg-subtle">{t('tracking:presets.turnsOn', 'Turns on')}</div>
                    <p className="text-body-sm leading-normal text-fg">
                      {showDiff
                        ? t('tracking:presets.customOn', '{preset}, plus {count, plural, one {# more measure} other {# more measures}}.', { preset: PRESET_WORDS[diff.base]().name, count: diff.plus.length })
                        : custom && update
                          ? t('tracking:presets.customUnused', 'Not in use. Change any switch and this card names what differs.')
                          : words.on}
                    </p>
                  </div>
                  <div>
                    <div className="text-micro uppercase text-fg-subtle">{t('tracking:presets.sees', 'Visitors see')}</div>
                    <p className="text-body-sm leading-normal text-fg">{words.sees}</p>
                  </div>
                  {preset === 'everything' ? (
                    <p className="flex items-start gap-1.5 text-[12px] font-semibold leading-[1.45] text-fg-muted">
                      <TriangleAlert aria-hidden className="mt-px size-3.5 shrink-0 text-warn" />
                      <span>{t('tracking:presets.everythingCaution', 'Needs your privacy notice first. Asks first for the script, remembering and customers.')}</span>
                    </p>
                  ) : null}
                </div>
                {showDiff && diff.plus.length > 0 ? (
                  <div className="flex flex-col gap-2 rounded-[10px] border border-dashed border-[var(--color-fg-subtle)] bg-surface px-3 py-2.5 text-body-sm leading-normal">
                    <span>
                      <span className="font-extrabold">{t('tracking:presets.plusLead', '{preset}, plus:', { preset: PRESET_WORDS[diff.base]().name })}</span> {plusNames.join(', ')}.
                    </span>
                    {state.editable ? (
                      <button
                        type="button"
                        className="relative z-[1] inline-flex min-h-6 items-center gap-[5px] self-start text-body-sm font-bold text-accent hover:underline"
                        onClick={() => choose(diff.base)}
                      >
                        <Undo2 aria-hidden className="size-[13px]" />
                        {t('tracking:presets.back', 'Back to {preset}', { preset: PRESET_WORDS[diff.base]().name })}
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
        {state.editable && dirty ? (
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-border bg-surface-2 px-5 py-3">
            <span className="flex-1 text-[12px] text-fg-muted">{t('tracking:presets.saveNote', 'Nothing changes until you save.')}</span>
            <Button variant="secondary" className={SM} disabled={busy} onClick={cancel}>
              {t('tracking:common.cancel', 'Cancel')}
            </Button>
            <Button className={SM} loading={busy} onClick={() => save()} data-testid="presets-save">
              {t('tracking:common.save', 'Save')}
            </Button>
          </div>
        ) : null}
      </section>
    </div>
  );
}
