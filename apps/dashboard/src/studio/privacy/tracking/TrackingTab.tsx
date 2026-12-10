// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Studio › Privacy › Tracking (comp `Tracking and Asking.dc.html`, frames 1a–8 and 13a): what is counted about the
 * strangers who open this server's public places, and how they are asked.
 *
 *  - The part links (Presets, What is counted, Keeping, Places, Asking and regions, Leave out, Notice paragraph),
 *    each its own address (`?tab=tracking&part=`), and the summary strip, which is always what is saved: "Counting:
 *    Custom · 7 measures · asks first on 2 · kept up to 13 months", the region rules and places with their own
 *    values, and "Notice paragraph out of date" while it is.
 *  - One draft of the whole setting: every part edits it, each part's Save sends it whole. A lowered asking comes
 *    back from the server as sentences to type (the typed sentence dialog, one lowering at a time); the server
 *    checks them again. A measure beyond plain views needs the privacy notice first.
 *
 * The old "Visitor counting" tab's address (`?tab=counting`) opens here.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { ChartColumn, TriangleAlert } from 'lucide-react';
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { Alert, Button, Skeleton, Spinner, cn } from '@adminium/ui';

import { ApiError } from '../../../app/api.js';
import { bootstrapQuery, holdsSystemAction } from '../../../app/bootstrap.js';
import { t } from '../../../i18n/t.js';
import { useAppToasts } from '../../../pages/toasts.js';
import { NOTICE_QUERY_KEY, TRACKING_QUERY_KEY, loweringWarning, noticeQuery, putTracking, trackingQuery, type AnalyticsTracking, type LoweringView, type TrackingState } from '../../../tracking/trackingApi.js';
import { useTrackingMessages } from '../../../tracking/trackingMessages.js';
import { locale, PRESET_WORDS } from '../../../tracking/trackingWords.js';
import { WhatIsCounted } from '../../../tracking/WhatIsCounted.js';
import { KeepingPart } from './KeepingPart.js';
import { PresetsPart } from './PresetsPart.js';
import { SentenceDialog } from './SentenceDialog.js';
import { differs, partOf, summaryOf, TRACKING_PARTS, type PartProps, type TrackingPart } from './trackingModel.js';

const PART_WORDS: Readonly<Record<TrackingPart, () => string>> = {
  presets: () => t('tracking:part.presets', 'Presets'),
  what: () => t('tracking:part.what', 'What is counted'),
  places: () => t('tracking:part.places', 'Places'),
  asking: () => t('tracking:part.asking', 'Asking and regions'),
  leave: () => t('tracking:part.leave', 'Leave out'),
  keeping: () => t('tracking:part.keeping', 'Keeping'),
  notice: () => t('tracking:part.notice', 'Notice paragraph'),
};

// The second half of Tracking (places, regions, leave out, the paragraph) loads when one of its parts is opened.
const PlacesPart = lazy(async () => ({ default: (await import('./PlacesPart.js')).PlacesPart }));
const AskingPart = lazy(async () => ({ default: (await import('./AskingPart.js')).AskingPart }));
const LeaveOutPart = lazy(async () => ({ default: (await import('./LeaveOutPart.js')).LeaveOutPart }));
const NoticePart = lazy(async () => ({ default: (await import('./NoticePart.js')).NoticePart }));

export function TrackingTab(): ReactNode {
  return (
    <Suspense fallback={<Skeleton className="h-[420px] w-full" />}>
      <TrackingBody />
    </Suspense>
  );
}

function TrackingBody(): ReactNode {
  useTrackingMessages();
  const read = useQuery(trackingQuery());
  if (read.isError) return <Alert tone="danger" title={t('tracking:loadFailed', 'What is counted could not be loaded. Try again.')} />;
  if (read.data === undefined) return <Skeleton className="h-[420px] w-full" />;
  return <TrackingScreen state={read.data} />;
}

/** The parts' shared props: the saved state, the draft, and how to change and save it. */

function TrackingScreen({ state }: { state: TrackingState }): ReactNode {
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as { part?: unknown };
  const part = partOf(search.part);
  const toasts = useAppToasts();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<AnalyticsTracking>(state.tracking);
  const [busy, setBusy] = useState(false);
  const [needed, setNeeded] = useState<{ tracking: AnalyticsTracking; lowerings: LoweringView[]; warning: string | null } | null>(null);
  const [needsNotice, setNeedsNotice] = useState(false);
  const notice = useQuery({ ...noticeQuery(locale()), enabled: state.editable });
  const bootstrap = useQuery(bootstrapQuery());
  const readsAudit = bootstrap.data !== undefined && holdsSystemAction(bootstrap.data, 'audit.read');
  // A save elsewhere (another tab, the keeping page) moves what is saved: the draft follows it.
  useEffect(() => setDraft(state.tracking), [state.tracking]);
  const dirty = differs(draft, state.tracking);

  function go(next: TrackingPart): void {
    void navigate({ to: '/studio/privacy', search: { tab: 'tracking', part: next } as never, replace: true });
  }

  async function send(next: AnalyticsTracking, sentences?: Record<string, string>): Promise<void> {
    setBusy(true);
    setNeedsNotice(false);
    try {
      const saved = await putTracking(next, sentences);
      queryClient.setQueryData(TRACKING_QUERY_KEY, saved);
      void queryClient.invalidateQueries({ queryKey: NOTICE_QUERY_KEY });
      setNeeded(null);
      toasts.push({ variant: 'success', title: t('tracking:saved', 'Saved') });
    } catch (failure) {
      if (failure instanceof ApiError && failure.code === 'TRACKING_SENTENCE_NEEDED') {
        const details = failure.details as { needed?: LoweringView[]; warning?: string | null } | null | undefined;
        const lowerings = (details?.needed ?? []).map((one) => ({ ...one, changed: null }));
        // The warning as the refusal sent it, else as the read did.
        const warning = typeof details?.warning === 'string' && details.warning.trim() !== '' ? details.warning : loweringWarning(state);
        setNeeded({ tracking: next, lowerings, warning });
      } else if (failure instanceof ApiError && failure.code === 'TRACKING_NEEDS_NOTICE') {
        setNeedsNotice(true);
      } else {
        toasts.push({ variant: 'error', title: t('tracking:saveFailed', 'What is counted was not saved. Try again.') });
      }
    } finally {
      setBusy(false);
    }
  }

  const props: PartProps = {
    state,
    draft,
    setDraft,
    dirty,
    busy,
    save: (next) => void send(next ?? draft),
    cancel: () => setDraft(state.tracking),
    go,
  };

  return (
    <div className="flex flex-col gap-[18px]" data-testid="tracking-tab">
      <nav aria-label={t('tracking:partsLabel', 'Tracking')} className="flex flex-wrap gap-1.5">
        {TRACKING_PARTS.map((one) => (
          <a
            key={one}
            href={`/studio/privacy?tab=tracking&part=${one}`}
            aria-current={one === part ? 'true' : undefined}
            onClick={(event) => {
              event.preventDefault();
              go(one);
            }}
            className={cn(
              'inline-flex min-h-[34px] items-center rounded-full border px-3 py-1.5 text-body-sm font-bold',
              one === part ? 'border-fg bg-fg text-surface' : 'border-border-strong bg-surface text-fg-muted hover:bg-surface-2',
            )}
          >
            {PART_WORDS[one]()}
          </a>
        ))}
      </nav>
      <SummaryStrip state={state} stale={notice.data?.outOfDate === true && notice.data.awaitingLegalRead !== true} onStale={() => go('notice')} />
      {needsNotice ? (
        <Alert
          tone="warn"
          role="alert"
          title={t('tracking:needsNotice', 'Set your privacy notice first: visitors must be able to read what is counted.')}
          action={
            <Button variant="link" onClick={() => void navigate({ to: '/studio/privacy', search: { tab: 'notice' } as never, replace: true })}>
              {t('tracking:openNotice', 'Open the privacy notice')}
            </Button>
          }
        />
      ) : null}
      {part === 'presets' ? <PresetsPart {...props} /> : null}
      {part === 'what' ? (
        <WhatIsCounted
          state={state}
          tracking={draft}
          onChange={setDraft}
          dirty={dirty}
          busy={busy}
          onSave={() => void send(draft)}
          onCancel={() => setDraft(state.tracking)}
          onOpenPlaces={() => go('places')}
          onOpenAudit={readsAudit ? () => void navigate({ to: '/audit' }) : undefined}
        />
      ) : null}
      {part === 'places' || part === 'asking' || part === 'leave' || part === 'notice' ? (
        <Suspense
          fallback={
            <div className="flex justify-center p-10">
              <Spinner size="md" />
            </div>
          }
        >
          {part === 'places' ? <PlacesPart {...props} /> : part === 'asking' ? <AskingPart {...props} /> : part === 'leave' ? <LeaveOutPart {...props} /> : <NoticePart {...props} />}
        </Suspense>
      ) : null}
      {part === 'keeping' ? <KeepingPart {...props} /> : null}
      {needed !== null ? (
        <SentenceDialog
          saved={state.tracking}
          lowerings={needed.lowerings}
          warning={needed.warning}
          state={state}
          busy={busy}
          onCancel={() => setNeeded(null)}
          onConfirm={(sentences) => void send(needed.tracking, sentences)}
        />
      ) : null}
    </div>
  );
}

const STALE = 'inline-flex items-center gap-[5px] whitespace-nowrap rounded-full bg-warn-soft px-2 py-0.5 text-[11px] font-bold text-warn';

export function SummaryStrip({ state, stale, onStale }: { state: TrackingState; stale: boolean; onStale?: (() => void) | undefined }): ReactNode {
  const summary = summaryOf(state.tracking, state.lowerings);
  const rest = [
    t('tracking:strip.measures', '{count, plural, one {# measure} other {# measures}}', { count: summary.measures }),
    t('tracking:strip.asksFirst', 'asks first on {count}', { count: summary.asksFirst }),
    ...(summary.measures === 0 ? [] : [t('tracking:strip.kept', 'kept up to {count, plural, one {# month} other {# months}}', { count: summary.keptUpTo })]),
  ].join(' · ');
  const side = [
    summary.regions === 0 ? t('tracking:strip.regionsNone', 'Region rules: none') : t('tracking:strip.regions', 'Region rules: {count}', { count: summary.regions }),
    summary.ownPlaces === 0 ? t('tracking:strip.placesNone', 'Places with their own values: none') : t('tracking:strip.places', 'Places with their own values: {count}', { count: summary.ownPlaces }),
  ].join(' · ');
  return (
    <section
      aria-label={t('tracking:strip.label', 'What is counted right now')}
      className="flex flex-wrap items-center gap-x-4 gap-y-2.5 rounded-[14px] border border-border bg-surface px-4 py-[13px] shadow-card"
      data-testid="tracking-strip"
    >
      <div className="flex min-w-0 flex-[1_1_420px] items-center gap-2.5 text-[13.5px] font-bold text-fg">
        <span className="grid size-[34px] shrink-0 place-items-center rounded-[10px] bg-accent-soft text-accent">
          <ChartColumn aria-hidden className="size-[18px]" />
        </span>
        <span>
          {t('tracking:strip.counting', 'Counting: {preset}', { preset: PRESET_WORDS[summary.preset]().name })} <span className="font-semibold text-fg-muted">· {rest}</span>
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-body-sm font-semibold text-fg-muted">
        <span>{side}</span>
        {stale ? (
          onStale === undefined ? (
            <span className={STALE}>
              <TriangleAlert aria-hidden className="size-3" />
              {t('tracking:strip.stale', 'Notice paragraph out of date')}
            </span>
          ) : (
            <button type="button" onClick={onStale} className={`${STALE} hover:underline`}>
              <TriangleAlert aria-hidden className="size-3" />
              {t('tracking:strip.stale', 'Notice paragraph out of date')}
            </button>
          )
        ) : null}
      </div>
    </section>
  );
}
