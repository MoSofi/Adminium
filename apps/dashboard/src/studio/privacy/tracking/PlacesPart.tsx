// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Tracking › Places (frame 4): where visitors arrive (landing pages, forms, each app's site and customer side). Each
 * place follows the server unless it is given values of its own; a site or app added later follows the server.
 *
 * An open place lists each measure: a value of its own (its switch and asking, with "Same as the server" to drop it),
 * or the server's, greyed and marked "from the server". "Give a measure its own value" adds one; "All back to the
 * server" drops them all. A place left out under Leave out says so.
 */
import { ChevronDown, ChevronUp, ClipboardList, Globe, LayoutTemplate, ShoppingBasket, type LucideIcon } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { Button, Select, Switch, cn } from '@adminium/ui';

import { t } from '../../../i18n/t.js';
import { ASKINGS, MEASURE_IDS, type AnalyticsTracking, type Asking, type DoorKey, type DoorMeasureSetting, type MeasureId, type TrackingPlace } from '../../../tracking/trackingApi.js';
import { ASKING_WORDS, MEASURE_WORDS, placeName } from '../../../tracking/trackingWords.js';
import { SM } from '../../../tracking/WhatIsCounted.js';
import type { PartProps } from './trackingModel.js';

const KIND_ICONS: Readonly<Record<TrackingPlace['kind'], LucideIcon>> = { pages: LayoutTemplate, forms: ClipboardList, site: Globe, app: ShoppingBasket };

const KIND_WORDS: Readonly<Record<TrackingPlace['kind'], () => string>> = {
  pages: () => t('tracking:places.kindPages', 'Pages made in Adminium'),
  forms: () => t('tracking:places.kindForms', 'Forms and surveys'),
  site: () => t('tracking:places.kindSite', 'A site made in Adminium'),
  app: () => t('tracking:places.kindApp', 'An app’s customer side'),
};

/** A value as the screen says it: "On · just counts", "Off". */
export function valueWords(on: boolean, asking: Asking, customer: boolean): string {
  if (!on) return t('tracking:what.off', 'Off');
  return t('tracking:places.onWith', 'On · {asking}', { asking: (customer ? ASKING_WORDS.yes() : ASKING_WORDS[asking]()).toLowerCase() });
}

/** The setting with one place's values changed; a place with none left is dropped. */
function withDoor(tracking: AnalyticsTracking, door: DoorKey, values: Partial<Record<MeasureId, DoorMeasureSetting>> | undefined): AnalyticsTracking {
  const doors = { ...tracking.doors };
  if (values === undefined || Object.keys(values).length === 0) delete doors[door];
  else doors[door] = values;
  return { ...tracking, doors };
}

export function PlacesPart({ state, draft, setDraft, dirty, busy, save, cancel, opened = null }: PartProps & { opened?: DoorKey | null }): ReactNode {
  const headingId = useId();
  const [open, setOpen] = useState<DoorKey | null>(opened);
  return (
    <section aria-labelledby={headingId} className="overflow-hidden rounded-[14px] border border-border bg-surface shadow-card" data-testid="tracking-places">
      <div className="border-b border-border px-5 py-[18px]">
        <h2 id={headingId} className="text-section text-fg">
          {t('tracking:part.places', 'Places')}
        </h2>
        <p className="mt-[3px] text-body-sm text-fg-muted">
          {t('tracking:places.sub', 'Where visitors arrive. Each place follows the server unless you give it its own values. A site or app added later follows the server.')}
        </p>
      </div>
      <ul>
        {state.places.map((place) => (
          <PlaceRow
            key={place.door}
            place={place}
            state={state}
            draft={draft}
            setDraft={setDraft}
            open={open === place.door}
            onToggle={() => setOpen(open === place.door ? null : place.door)}
          />
        ))}
      </ul>
      {state.editable ? (
        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-border bg-surface-2 px-5 py-3">
          {dirty ? (
            <Button variant="secondary" className={SM} disabled={busy} onClick={cancel}>
              {t('tracking:common.cancel', 'Cancel')}
            </Button>
          ) : null}
          <Button className={SM} disabled={!dirty} loading={busy} onClick={() => save()} data-testid="tracking-places-save">
            {t('tracking:common.save', 'Save')}
          </Button>
        </div>
      ) : null}
    </section>
  );
}

interface PlaceRowProps {
  place: TrackingPlace;
  state: PartProps['state'];
  draft: AnalyticsTracking;
  setDraft: (next: AnalyticsTracking) => void;
  open: boolean;
  onToggle: () => void;
}

function PlaceRow({ place, state, draft, setDraft, open, onToggle }: PlaceRowProps): ReactNode {
  const bodyId = useId();
  const [adding, setAdding] = useState<MeasureId | ''>('');
  const Icon = KIND_ICONS[place.kind];
  const own = draft.doors[place.door] ?? {};
  const differences = Object.keys(own).length;
  const leftOut = draft.leaveOut.doors.includes(place.door);
  const name = placeName(place.door, state.places);
  const editable = state.editable;
  // The measures worth a line: on at the server, or with a value of their own here.
  const shown = MEASURE_IDS.filter((id) => draft.signals[id].on || own[id] !== undefined);
  const addable = MEASURE_IDS.filter((id) => own[id] === undefined);

  function setOwn(id: MeasureId, value: DoorMeasureSetting | undefined): void {
    const next = { ...own };
    if (value === undefined) delete next[id];
    else next[id] = value;
    setDraft(withDoor(draft, place.door, next));
  }

  return (
    <li className="border-b border-border last:border-b-0" data-testid={`place-${place.door}`}>
      <div className="flex flex-wrap items-center gap-3 px-5 py-3.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-surface-3 text-fg-muted">
          <Icon aria-hidden className="size-[18px]" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[14px] font-extrabold text-fg">{name}</h3>
          <div className="text-[12px] leading-normal text-fg-muted">{leftOut ? t('tracking:places.leftOut', 'Left out in Leave out: nothing is counted here.') : KIND_WORDS[place.kind]()}</div>
        </div>
        <span className={cn('inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold', differences > 0 ? 'bg-accent-soft-solid text-accent' : 'bg-surface-3 text-fg-muted')}>
          {differences > 0
            ? t('tracking:places.own', '{count, plural, one {Its own values · # difference} other {Its own values · # differences}}', { count: differences })
            : t('tracking:places.same', 'Same as the server')}
        </span>
        <Button variant="secondary" className={SM} aria-expanded={open} aria-controls={bodyId} onClick={onToggle}>
          {open ? <ChevronUp aria-hidden /> : <ChevronDown aria-hidden />}
          {open ? t('tracking:places.close', 'Close') : differences > 0 || !editable ? t('tracking:places.open', 'Open') : t('tracking:places.give', 'Give it its own values')}
        </Button>
      </div>
      {open ? (
        <div id={bodyId} className="border-t border-dashed border-border bg-surface-2 px-5 py-3">
          <ul className="flex flex-col">
            {shown.map((id) => {
              const mine = own[id];
              const measure = MEASURE_WORDS[id]().name;
              const on = mine?.on ?? draft.signals[id].on;
              const asking = mine?.consent ?? draft.signals[id].consent;
              const customer = id === 'customer';
              return (
                <li key={id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_auto] items-center gap-3 border-b border-border py-2 last:border-b-0 max-sm:grid-cols-1" data-testid={`place-line-${id}`}>
                  <span className={cn('text-body-sm font-bold', mine === undefined ? 'text-fg-muted' : 'text-fg')}>{measure}</span>
                  {mine !== undefined && editable ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <Switch checked={on} aria-label={t('tracking:places.switchFor', '{measure} at {place}', { measure, place: name })} onCheckedChange={(next) => setOwn(id, { ...mine, on: next })} />
                      {customer ? (
                        <span className="text-body-sm font-semibold text-fg-muted">{ASKING_WORDS.yes()}</span>
                      ) : (
                        <Select
                          wrapperClassName="w-auto min-w-[200px]"
                          className="min-h-9 text-body-sm"
                          value={asking}
                          aria-label={t('tracking:places.askingFor', 'Asking for {measure} at {place}', { measure, place: name })}
                          onChange={(event) => setOwn(id, { ...mine, consent: event.target.value as Asking })}
                        >
                          {ASKINGS.map((mode) => (
                            <option key={mode} value={mode}>
                              {ASKING_WORDS[mode]()}
                            </option>
                          ))}
                        </Select>
                      )}
                    </div>
                  ) : (
                    <span className={cn('text-body-sm', mine === undefined ? 'text-fg-subtle' : 'font-semibold text-fg')}>{valueWords(on, asking, customer)}</span>
                  )}
                  {mine === undefined ? (
                    <span className="text-[12px] font-semibold italic text-fg-subtle">{t('tracking:places.fromServer', 'from the server')}</span>
                  ) : (
                    <span className="flex items-center gap-2 text-[12px]">
                      <span className="rounded-full bg-accent-soft-solid px-2 py-0.5 font-bold text-accent">{t('tracking:places.itsOwn', 'Its own')}</span>
                      {editable ? (
                        <button type="button" className="font-bold text-accent hover:underline" onClick={() => setOwn(id, undefined)}>
                          {t('tracking:places.sameAsServer', 'Same as the server')}
                        </button>
                      ) : null}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          {editable ? (
            <div className="mt-3 flex flex-wrap items-center gap-2.5">
              <Select
                wrapperClassName="w-auto min-w-[220px]"
                className="min-h-[34px] text-body-sm"
                value={adding}
                aria-label={t('tracking:places.pick', 'Measure to give its own value')}
                onChange={(event) => setAdding(event.target.value as MeasureId | '')}
              >
                <option value="">{t('tracking:places.pickOne', 'Choose a measure…')}</option>
                {addable.map((id) => (
                  <option key={id} value={id}>
                    {MEASURE_WORDS[id]().name}
                  </option>
                ))}
              </Select>
              <Button
                variant="secondary"
                className={SM}
                disabled={adding === ''}
                onClick={() => {
                  if (adding === '') return;
                  setOwn(adding, { on: !draft.signals[adding].on, consent: draft.signals[adding].consent });
                  setAdding('');
                }}
              >
                {t('tracking:places.giveOne', 'Give a measure its own value')}
              </Button>
              {differences > 0 ? (
                <Button variant="ghost" className={SM} onClick={() => setDraft(withDoor(draft, place.door, undefined))}>
                  {t('tracking:places.allBack', 'All back to the server')}
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
