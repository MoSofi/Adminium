// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Studio › Privacy › Tracking, part by part, with the comp's sample (Marrow Lane): the strip, Presets after an update
 * and as Custom, What is counted editable and read-only, Places with one opened, Asking and regions with the EU line
 * and a checked visitor, Leave out, Keeping, the notice paragraph out of date, and the typed sentence. Each part is fed
 * its state, and the answers a part would ask a server for are put in its query cache first; nothing asks a server. Dark and right-to-left come from the Storybook globals and the VRT matrix; each has a narrow
 * story for a phone.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';

import { AppToastProvider } from '../../../pages/toasts.js';
import { noticeQuery, trackingYouQuery, type AnalyticsTracking, type NoticeState, type TrackingState } from '../../../tracking/trackingApi.js';
import { SAMPLE_NOW, sampleCustom, sampleUpdated } from '../../../tracking/trackingSamples.js';
import { WhatIsCounted } from '../../../tracking/WhatIsCounted.js';
import { PRIVACY_NOTICE_QUERY_KEY } from '../privacyApi.js';
import { AskingPart, checkQueryKey } from './AskingPart.js';
import { KeepingPart } from './KeepingPart.js';
import { LeaveOutPart } from './LeaveOutPart.js';
import { NOTICE_LOCALES, NoticePart } from './NoticePart.js';
import { PlacesPart } from './PlacesPart.js';
import { PresetsPart } from './PresetsPart.js';
import { SentenceDialog } from './SentenceDialog.js';
import { SummaryStrip } from './TrackingTab.js';
import { differs, type PartProps } from './trackingModel.js';

const WIDTH = { wide: 'w-[976px]', narrow: 'w-[360px]' } as const;

const PLACES = ['pages', 'forms', 'site:marrow-lane', 'app:shop'];

const PARAGRAPH = [
  'Marrow Lane counts visits to this site. Most of it is totals only: page views, source sites, campaign tags, country, and an estimate of different visitors that is forgotten at midnight.',
  '',
  '- Screen, time and scroll: in the EU, the EEA, the UK and Switzerland only after you say yes; elsewhere after we tell you, and you may say no.',
  '- Per visitor, across visits: only after you say yes. Kept up to 13 months.',
].join('\n');

const NOTICE: NoticeState = {
  awaitingLegalRead: false,
  locale: 'en-US',
  ready: true,
  paragraph: PARAGRAPH,
  version: 'v2',
  copied: { version: 'v1', at: SAMPLE_NOW - 6 * 86_400_000, by: 'u1', byName: 'Sam Whitlow' },
  outOfDate: true,
};

/** The answers the parts would ask a server for, put in the cache first. */
function seed(client: QueryClient): void {
  const state = sampleCustom();
  client.setQueryData(trackingYouQuery().queryKey, { address: '192.0.2.41/32', country: 'DE' });
  for (const tag of NOTICE_LOCALES) client.setQueryData(noticeQuery(tag).queryKey, { ...NOTICE, locale: tag });
  client.setQueryData(PRIVACY_NOTICE_QUERY_KEY, { businessName: 'Marrow Lane', noticeUrl: 'https://marrowlane.example/privacy', ready: true, shownName: 'Marrow Lane', dpoContact: null, peopleFound: [] });
  client.setQueryData(checkQueryKey(state.tracking, 'DE', PLACES), {
    country: 'DE',
    places: PLACES.map((door) => ({ door, leftOut: false, asked: ['measure', 'perVisitor'], told: [], counted: ['views', 'visitors', 'source', 'campaign', 'country'], groups: ['measure', 'remember'] })),
  });
}

function Frame({ children, width = 'wide' }: { children: ReactNode; width?: keyof typeof WIDTH }): ReactNode {
  const [client] = useState(() => {
    const made = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
    seed(made);
    return made;
  });
  return (
    <QueryClientProvider client={client}>
      {/* The notice paragraph's Copy says how it went in a toast, as AppShell's queue does in the app. */}
      <AppToastProvider>
        <div className={`flex flex-col gap-[18px] bg-bg p-5 leading-[normal] ${WIDTH[width]}`}>{children}</div>
      </AppToastProvider>
    </QueryClientProvider>
  );
}

/** A part with its own draft, as Tracking holds it. */
function Part({ state, render }: { state: TrackingState; render: (props: PartProps) => ReactNode }): ReactNode {
  const [draft, setDraft] = useState<AnalyticsTracking>(state.tracking);
  return render({ state, draft, setDraft, dirty: differs(draft, state.tracking), busy: false, save: () => undefined, cancel: () => setDraft(state.tracking), go: () => undefined });
}

function What({ state, readOnly = false }: { state: TrackingState; readOnly?: boolean }): ReactNode {
  const [draft, setDraft] = useState<AnalyticsTracking>(state.tracking);
  return (
    <WhatIsCounted
      state={state}
      tracking={draft}
      readOnly={readOnly}
      onChange={setDraft}
      dirty={differs(draft, state.tracking)}
      onSave={() => undefined}
      onCancel={() => setDraft(state.tracking)}
      onOpenPlaces={() => undefined}
      onOpenAudit={() => undefined}
      now={SAMPLE_NOW}
    />
  );
}

const EU_WARNING =
  'Your business is in the EU: the GDPR applies to your visitors anywhere. A rule that asks less outside the EU changes only the cookie and script rules for those visitors; you still need a reason under the GDPR.';

/** The sentence the server writes for the sample's lowering, in Arabic: an admin whose Adminium speaks Arabic types it. */
const ARABIC_SENTENCE = 'خارج الاتحاد الأوروبي والمنطقة الاقتصادية الأوروبية والمملكة المتحدة وسويسرا، احسب حجم الشاشة والوقت على الصفحة والتمرير بعد إخبار الزوار، الذين يمكنهم الرفض. أنا المتحكم في البيانات وهذا قراري.';

function Sentence({ arabic = false }: { arabic?: boolean }): ReactNode {
  const sample = sampleCustom();
  const state = { ...sample, business: { country: 'DE', inStrictRegion: true, warning: EU_WARNING } };
  const lowerings = arabic ? state.lowerings.map((one) => ({ ...one, sentence: ARABIC_SENTENCE })) : state.lowerings;
  return <SentenceDialog saved={state.tracking} lowerings={lowerings} warning={EU_WARNING} state={state} busy={false} onCancel={() => undefined} onConfirm={() => undefined} />;
}

/** Leave out as the comp draws it: two ranges, staff, one place, two query parameters. */
function leaveOutSample(): TrackingState {
  const state = sampleCustom();
  state.tracking.leaveOut = { ranges: ['203.0.113.0/24', '2001:db8:4f2::/48'], staff: true, doors: ['forms'], queryParams: ['preview', 'internal'], honourGpc: true };
  return state;
}

// Plain CSF objects: Storybook needs no types, and the dashboard does not depend on Storybook.
const meta = { title: 'Studio/Privacy/Tracking' };
export default meta;

export const Strip = { tags: ['vrt'], render: () => <Frame><SummaryStrip state={sampleCustom()} stale /></Frame> };
export const StripNarrow = { tags: ['vrt'], render: () => <Frame width="narrow"><SummaryStrip state={sampleCustom()} stale /></Frame> };
export const PresetsAfterAnUpdate = { tags: ['vrt'], render: () => <Frame><Part state={sampleUpdated()} render={(props) => <PresetsPart {...props} />} /></Frame> };
export const PresetsCustom = { tags: ['vrt'], render: () => <Frame><Part state={sampleCustom()} render={(props) => <PresetsPart {...props} />} /></Frame> };
export const PresetsNarrow = { tags: ['vrt'], render: () => <Frame width="narrow"><Part state={sampleUpdated()} render={(props) => <PresetsPart {...props} />} /></Frame> };
export const WhatIsCountedEditable = { tags: ['vrt'], render: () => <Frame><What state={sampleCustom()} /></Frame> };
export const WhatIsCountedNarrow = { tags: ['vrt'], render: () => <Frame width="narrow"><What state={sampleCustom()} /></Frame> };
export const WhatIsCountedReadOnly = { tags: ['vrt'], render: () => <Frame><What state={{ ...sampleCustom(), editable: false }} readOnly /></Frame> };
export const Places = { tags: ['vrt'], render: () => <Frame><Part state={sampleCustom()} render={(props) => <PlacesPart {...props} opened="site:marrow-lane" />} /></Frame> };
export const PlacesNarrow = { tags: ['vrt'], render: () => <Frame width="narrow"><Part state={sampleCustom()} render={(props) => <PlacesPart {...props} opened="site:marrow-lane" />} /></Frame> };
export const AskingAndRegions = { tags: ['vrt'], render: () => <Frame><Part state={{ ...sampleCustom(), business: { country: 'DE', inStrictRegion: true, warning: EU_WARNING } }} render={(props) => <AskingPart {...props} />} /></Frame> };
export const AskingAndRegionsNarrow = { tags: ['vrt'], render: () => <Frame width="narrow"><Part state={{ ...sampleCustom(), business: { country: 'DE', inStrictRegion: true, warning: EU_WARNING } }} render={(props) => <AskingPart {...props} />} /></Frame> };
export const LeaveOut = { tags: ['vrt'], render: () => <Frame><Part state={leaveOutSample()} render={(props) => <LeaveOutPart {...props} />} /></Frame> };
export const LeaveOutNarrow = { tags: ['vrt'], render: () => <Frame width="narrow"><Part state={leaveOutSample()} render={(props) => <LeaveOutPart {...props} />} /></Frame> };
export const NoticeParagraph = { tags: ['vrt'], render: () => <Frame><Part state={sampleCustom()} render={(props) => <NoticePart {...props} />} /></Frame> };
export const NoticeParagraphNarrow = { tags: ['vrt'], render: () => <Frame width="narrow"><Part state={sampleCustom()} render={(props) => <NoticePart {...props} />} /></Frame> };
export const Keeping = { tags: ['vrt'], render: () => <Frame><Part state={sampleCustom()} render={(props) => <KeepingPart {...props} />} /></Frame> };
export const KeepingNarrow = { tags: ['vrt'], render: () => <Frame width="narrow"><Part state={sampleCustom()} render={(props) => <KeepingPart {...props} />} /></Frame> };
export const TypedSentence = { tags: ['vrt'], render: () => <Frame><Sentence /></Frame> };
/** The server's sentence in Arabic, as an admin reading Adminium in Arabic types it; the matrix's rtl profiles draw it right to left. */
export const TypedSentenceArabic = { tags: ['vrt'], render: () => <Frame><Sentence arabic /></Frame> };
