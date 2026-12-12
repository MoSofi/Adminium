// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `/studio/privacy` — Privacy & public pages (comp `Privacy And Public
 * Pages.dc.html`, boards 2, 4a/4b, 7a-7d and 8).
 *
 * This release's five tabs, each with its own address (`?tab=`):
 *
 *  - Privacy notice: the business's name and its privacy notice's address
 *    (https only, checked as typed and again by the server on save).
 *  - Your websites: the sites that may show a form in a frame, and the
 *    loader line to put on them (`WebsitesTab.tsx`).
 *  - Tracking: what is counted about visitors, how they are asked, and how
 *    long it is kept (`tracking/TrackingTab.tsx`). The old `?tab=counting`
 *    address opens it.
 *  - A person's data: find everything kept about one address, download it,
 *    erase it (`PersonDataTab.tsx`).
 *  - How long we keep things: the fixed rows, the add-ons' own, and the
 *    counting rows (view counts, the pages a visitor saw), which point to
 *    Tracking › Keeping, the one place they are set.
 *
 * The first two open on "Can visitors reach your public pages?"
 * (`PublicReach.tsx`).
 *
 * Only a holder of `privacy.manage` reaches this page (the Super Admin,
 * unless granted on purpose): the route's guard says so, and so does every
 * route behind it.
 */
import { useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { Clock, Lock, Scale, TriangleAlert } from 'lucide-react';
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { Alert, Button, Card, FormField, Input, Skeleton, Spinner, Tabs, TabsContent, TabsList, TabsTrigger } from '@adminium/ui';

import { ApiError } from '../../app/api.js';
import { bootstrapQuery, holdsSystemAction } from '../../app/bootstrap.js';
import { t } from '../../i18n/t.js';
import { useAppToasts } from '../../pages/toasts.js';
import { PageActions } from '../../shell/PageActionsProvider.js';
import { PageSurface } from '../../shell/PageSurface.js';
import { PRIVACY_NOTICE_QUERY_KEY, keepingQuery, privacyNoticeQuery, putPrivacyNotice, type KeepingRow, type PeopleFoundNotice as PeopleFoundNoticeItem } from './privacyApi.js';
import { noticeUrlError } from './privacyWords.js';
import { PublicReach } from './PublicReach.js';

// The person tab (find, download, erase and its dialog) loads when it is first opened.
const PersonDataTabLazy = lazy(async () => {
  const mod = await import('./PersonDataTab.js');
  return { default: mod.PersonDataTab };
});

// The websites tab (the list, its checks and the loader line) loads when it is first opened, too.
const WebsitesTabLazy = lazy(async () => {
  const mod = await import('./WebsitesTab.js');
  return { default: mod.WebsitesTab };
});

// Tracking (what is counted, asking, keeping) loads when it is first opened.
const TrackingTabLazy = lazy(async () => {
  const mod = await import('./tracking/TrackingTab.js');
  return { default: mod.TrackingTab };
});

const PRIVACY_TABS = ['notice', 'websites', 'tracking', 'person', 'keeping'] as const;
type PrivacyTab = (typeof PRIVACY_TABS)[number];

function tabOf(value: unknown): PrivacyTab {
  // A bookmark from before Tracking was named.
  if (value === 'counting') return 'tracking';
  return PRIVACY_TABS.includes(value as PrivacyTab) ? (value as PrivacyTab) : 'notice';
}

/** The comp's tab: 13/700, 10×14, accent when on; 44 high on a phone. */
const TAB = 'whitespace-nowrap px-3.5 pb-2.5 pt-2.5 font-bold data-[state=active]:text-accent max-sm:min-h-11 max-sm:px-3';

export function PrivacyPage(): ReactNode {
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as { tab?: unknown };
  const { data: bootstrap } = useSuspenseQuery(bootstrapQuery());
  /*
   * A person's data alone (`privacy.people`, as a shop's owner holds it through their app's role): that one tab, opened at
   * once, and nothing of the notice, the websites or the keeping, whose routes would refuse them.
   */
  const whole = holdsSystemAction(bootstrap, 'privacy.manage');
  const tab = whole ? tabOf(search.tab) : 'person';
  const notice = useQuery({ ...privacyNoticeQuery(), enabled: whole });
  // The old address is rewritten, so the bar and a new bookmark say Tracking.
  useEffect(() => {
    if (whole && search.tab === 'counting') void navigate({ to: '/studio/privacy', search: { tab: 'tracking' } as never, replace: true });
  }, [whole, search.tab, navigate]);

  return (
    <>
      <PageActions title={t('studio:privacy.title', 'Privacy & public pages')} backTo={whole ? '/studio/settings' : '/'} {...(notice.data === undefined || notice.data.shownName === '' ? {} : { subtitle: notice.data.shownName })} />
      <PageSurface width="full" className="mx-auto flex w-full max-w-[976px] flex-col gap-3.5 leading-[normal]" testId="privacy-page">
        <Tabs value={tab} onValueChange={(next) => void navigate({ to: '/studio/privacy', search: { tab: next } as never, replace: true })}>
          <TabsList aria-label={t('studio:privacy.title', 'Privacy & public pages')} className="gap-1 overflow-x-auto overflow-y-hidden max-sm:-mx-4 max-sm:gap-0.5 max-sm:px-2">
            {whole ? (
              <TabsTrigger value="notice" className={TAB}>
                {t('studio:privacy.tab.notice', 'Privacy notice')}
              </TabsTrigger>
            ) : null}
            {whole ? (
              <TabsTrigger value="websites" className={TAB}>
                {t('studio:privacy.websites.tab', 'Your websites')}
              </TabsTrigger>
            ) : null}
            {whole ? (
              <TabsTrigger value="tracking" className={TAB}>
                {t('studio:privacy.tracking.tab', 'Tracking')}
              </TabsTrigger>
            ) : null}
            <TabsTrigger value="person" className={TAB}>
              {t('studio:privacy.tab.person', 'A person’s data')}
            </TabsTrigger>
            {whole ? (
              <TabsTrigger value="keeping" className={TAB}>
                {t('studio:privacy.tab.keeping', 'How long we keep things')}
              </TabsTrigger>
            ) : null}
          </TabsList>
          {whole ? (
            <TabsContent value="notice" className="pt-3.5">
              <NoticeTab />
            </TabsContent>
          ) : null}
          <TabsContent value="websites" className="pt-3.5">
            <Suspense
              fallback={
                <div className="flex justify-center p-10">
                  <Spinner size="md" />
                </div>
              }
            >
              <WebsitesTabLazy />
            </Suspense>
          </TabsContent>
          {whole ? (
            <TabsContent value="tracking" className="pt-3.5">
              <Suspense
                fallback={
                  <div className="flex justify-center p-10">
                    <Spinner size="md" />
                  </div>
                }
              >
                <TrackingTabLazy />
              </Suspense>
            </TabsContent>
          ) : null}
          <TabsContent value="person" className="pt-3.5">
            <Suspense
              fallback={
                <div className="flex justify-center p-10">
                  <Spinner size="md" />
                </div>
              }
            >
              <PersonDataTabLazy />
            </Suspense>
          </TabsContent>
          {whole ? (
            <TabsContent value="keeping" className="pt-3.5">
              <KeepingTab />
            </TabsContent>
          ) : null}
        </Tabs>
      </PageSurface>
    </>
  );
}

// --- Privacy notice (comp 4a set, 4b empty) -------------------------------------

function NoticeTab(): ReactNode {
  const notice = useQuery(privacyNoticeQuery());
  return (
    <div className="flex flex-col gap-3.5">
      <PublicReach />
      {notice.isError ? (
        <Alert tone="danger" title={t('studio:privacy.notice.loadFailed', 'The privacy settings could not be loaded. Try again.')} />
      ) : notice.data === undefined ? (
        <Skeleton className="h-[220px] w-full" />
      ) : (
        <>
          <NoticeForm name={notice.data.businessName ?? ''} url={notice.data.noticeUrl ?? ''} dpo={notice.data.dpoContact ?? ''} />
          <LegalTextsNote />
          {notice.data.peopleFound.length > 0 ? <PeopleFoundNotice items={notice.data.peopleFound} /> : null}
        </>
      )}
    </div>
  );
}

function NoticeForm({ name: savedName, url: savedUrl, dpo: savedDpo }: { name: string; url: string; dpo: string }): ReactNode {
  const toasts = useAppToasts();
  const queryClient = useQueryClient();
  const [name, setName] = useState(savedName);
  const [url, setUrl] = useState(savedUrl);
  const [dpo, setDpo] = useState(savedDpo);
  const [serverError, setServerError] = useState<string | null>(null);
  const [dpoError, setDpoError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => setServerError(null), [url]);
  useEffect(() => setDpoError(null), [dpo]);

  const urlError = noticeUrlError(url) ?? serverError;
  const blank = name.trim() === '' || url.trim() === '';
  const changed = name.trim() !== savedName || url.trim() !== savedUrl || dpo.trim() !== savedDpo;
  // As the comp: Save is off while either field is blank, and while the address is not https. The DPO contact is optional.
  const canSave = !blank && urlError === null && dpoError === null && changed && !busy;

  async function save(): Promise<void> {
    setBusy(true);
    try {
      const next = await putPrivacyNotice({ businessName: name.trim(), noticeUrl: url.trim(), dpoContact: dpo.trim() === '' ? null : dpo.trim() });
      queryClient.setQueryData(PRIVACY_NOTICE_QUERY_KEY, next);
      toasts.push({ variant: 'success', title: t('studio:privacy.notice.saved', 'Saved') });
    } catch (error) {
      const field = error instanceof ApiError ? (error.details as { field?: unknown } | null | undefined)?.field : undefined;
      if (error instanceof ApiError && error.status === 422 && field === 'dpoContact') setDpoError(t('studio:privacy.notice.dpoError', 'Use one e-mail address, such as privacy@example.com.'));
      else if (error instanceof ApiError && error.status === 422) setServerError(t('studio:privacy.notice.httpsOnly', 'Use an address that starts with https, such as https://www.example.com/privacy.'));
      else toasts.push({ variant: 'error', title: t('studio:privacy.notice.saveFailed', 'The privacy notice was not saved. Try again.') });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3.5">
      {savedName === '' || savedUrl === '' ? (
        <div role="status" className="flex items-start gap-3 rounded-lg border border-warn/30 bg-warn-soft px-4 py-3.5" data-testid="privacy-notice-unset">
          <TriangleAlert aria-hidden className="mt-px size-[18px] shrink-0 text-warn" />
          <p className="text-body font-bold text-fg">
            {t('studio:privacy.notice.unset', 'Set both: they’re shown on every form, the chat and the cookie banner once they arrive.')}
          </p>
        </div>
      ) : null}
      <Card padded={false}>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (canSave) void save();
          }}
        >
          <div className="border-b border-border p-[var(--card-pad)]">
            <h2 className="text-section text-fg">{t('studio:privacy.notice.heading', 'Privacy notice')}</h2>
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-4 px-[var(--card-pad)] pb-2 pt-[var(--card-pad)]">
            <FormField label={t('studio:privacy.notice.serverName', 'This server’s business name')}>
              <Input
                value={name}
                maxLength={120}
                placeholder={t('studio:privacy.notice.namePlaceholder', 'Your company’s legal name')}
                onChange={(event) => setName(event.target.value)}
                className="bg-surface-2"
                aria-describedby="privacy-notice-help"
                data-testid="privacy-notice-name"
              />
            </FormField>
            <FormField label={t('studio:privacy.notice.url', 'Privacy notice address')} error={urlError ?? undefined}>
              <Input
                value={url}
                maxLength={500}
                dir="ltr"
                mono
                type="url"
                inputMode="url"
                placeholder="https://"
                onChange={(event) => setUrl(event.target.value)}
                className="bg-surface-2 text-[12.5px]"
                data-testid="privacy-notice-url"
              />
            </FormField>
            <FormField label={t('studio:privacy.notice.dpo', 'Data privacy contact (optional)')} error={dpoError ?? undefined}>
              <Input
                value={dpo}
                maxLength={254}
                dir="ltr"
                mono
                inputMode="email"
                autoComplete="email"
                placeholder={t('studio:privacy.notice.dpoPlaceholder', 'privacy@your-company.com')}
                onChange={(event) => setDpo(event.target.value)}
                className="bg-surface-2 text-[12.5px]"
                aria-describedby="privacy-notice-dpo-help"
                data-testid="privacy-notice-dpo"
              />
            </FormField>
          </div>
          <p id="privacy-notice-dpo-help" className="px-[var(--card-pad)] text-caption text-fg-subtle">
            {t('studio:privacy.notice.dpoHelp', 'Whom people write to about their details, such as your data privacy officer. Named in the mail that tells a found person where their details came from.')}
          </p>
          <p id="privacy-notice-help" className="px-[var(--card-pad)] pb-[var(--card-pad)] text-caption text-fg-subtle">
            {t('studio:privacy.notice.help', 'Shown on every form, the chat and the cookie banner.')}
          </p>
          <div className="flex justify-end rounded-b-lg border-t border-border bg-surface-2 px-[var(--card-pad)] py-3">
            <Button type="submit" disabled={!canSave} loading={busy} data-testid="privacy-notice-save">
              {t('studio:privacy.notice.save', 'Save')}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

/**
 * The privacy notice an app's customers read is that app's own text, written
 * and published in Legal texts beside its other legal texts (or this
 * server's, when the app uses it): said here, with the way there.
 */
function LegalTextsNote(): ReactNode {
  return (
    <div role="note" className="flex flex-wrap items-start gap-3 rounded-lg border border-border bg-surface-2 px-4 py-3.5" data-testid="privacy-legal-texts">
      <Scale aria-hidden className="mt-px size-[18px] shrink-0 text-accent" />
      <p className="min-w-0 flex-1 text-body text-fg">
        {t('studio:privacy.notice.legalTexts', 'The privacy notice each app’s customers read is written in Legal texts, with the app’s other legal texts and the business it names.')}
      </p>
      <Button asChild variant="secondary" size="sm">
        <Link to="/studio/legal">{t('studio:legal.hub.cta', 'Open legal texts')}</Link>
      </Button>
    </div>
  );
}

/** While an add-on keeps the people its sources find: what the owner's own privacy notice must name. */
function PeopleFoundNotice({ items }: { items: readonly PeopleFoundNoticeItem[] }): ReactNode {
  return (
    <Card data-testid="privacy-people-found">
      <h2 className="text-section text-fg">{t('studio:privacy.notice.peopleFoundHeading', 'Your privacy notice must also name')}</h2>
      {items.map((item) => (
        <div key={item.addOn.key} className="mt-3 flex flex-col gap-1.5">
          <p className="text-body text-fg">
            {t('studio:privacy.notice.peopleFoundSources', '{addOn} keeps people’s work details. Say where they come from:', { addOn: item.addOn.name })}
          </p>
          <ul className="flex list-disc flex-col gap-1 ps-5 text-body text-fg-muted">
            {item.sources.map((source) => (
              <li key={source.id}>{source.website ? t('studio:privacy.notice.peopleFoundWebsite', 'The company’s own website') : <bdi>{source.name}</bdi>}</li>
            ))}
          </ul>
          {item.recipients.length > 0 ? (
            <p className="text-caption text-fg-subtle">
              {t('studio:privacy.notice.peopleFoundRecipients', 'And who receives what is searched: {hosts}', { hosts: item.recipients.join(', ') })}
            </p>
          ) : null}
        </div>
      ))}
    </Card>
  );
}

// --- How long we keep things (comp 8; this release: the two fixed rows) ---------

const KEEPING_WORDS: Record<string, () => { what: string; kept: string; why: string }> = {
  'consent-history': () => ({
    what: t('studio:privacy.keeping.consentHistory', 'Consent history'),
    kept: t('studio:privacy.keeping.untilErased', 'Kept until the person is erased'),
    why: t('studio:privacy.keeping.consentWhy', 'Kept, because it proves what a person agreed to or asked'),
  }),
  'do-not-email': () => ({
    what: t('studio:privacy.keeping.doNotEmail', 'Do-not-email list'),
    kept: t('studio:privacy.keeping.forGood', 'Kept for good'),
    why: t('studio:privacy.keeping.doNotEmailWhy', 'Kept as a code once the person is erased, so they’re never e-mailed again'),
  }),
  'shipping-labels': () => ({
    what: t('studio:privacy.keeping.shippingLabels', 'Shipping label files'),
    kept: t('studio:privacy.keeping.shippingLabelsKept', 'Deleted 90 days after delivery'),
    why: t('studio:privacy.keeping.shippingLabelsWhy', 'A parcel never delivered: 90 days after its last tracking event, its refund or its purchase. The booking and tracking number stay.'),
  }),
  'received-mail': () => ({
    what: t('studio:privacy.keeping.receivedMail', 'Received e-mail, before it is read'),
    kept: t('studio:privacy.keeping.receivedMailKept', 'Deleted once it is read'),
    why: t(
      'studio:privacy.keeping.receivedMailWhy',
      'Kept sealed until it is read into the app. Then only a mark that it arrived stays, for 35 days, so it is never brought in twice. A mail that could not be read keeps its content 90 days for a retry, or 7 days when it names no sender.',
    ),
  }),
};

/** A forms add-on's answers: how long its own settings keep them, worded for its row. */
function answersWords(row: KeepingRow): { what: string; kept: string; why: string } {
  const addOn = row.addOn?.name ?? '';
  return {
    what: t('studio:privacy.keeping.answers', 'Form answers — {addOn}', { addOn }),
    kept:
      typeof row.keptFor === 'number'
        ? t('studio:privacy.keeping.answersMonths', '{count, plural, one {Kept for # month} other {Kept for # months}}', { count: row.keptFor })
        : t('studio:privacy.keeping.answersUntilRemoved', 'Kept until someone removes them'),
    why: t('studio:privacy.keeping.answersWhy', 'Set in {addOn}’s settings. Older answers are deleted each night.', { addOn }),
  };
}

/** A chat add-on's conversations: how long its own settings keep them, worded for its row. */
function chatWords(row: KeepingRow): { what: string; kept: string; why: string } {
  const addOn = row.addOn?.name ?? '';
  return {
    what: t('studio:privacy.keeping.chatConversations', 'Chat conversations — {addOn}', { addOn }),
    kept:
      typeof row.keptFor === 'number'
        ? t('studio:privacy.keeping.chatMonths', '{count, plural, one {Kept for # month} other {Kept for # months}}', { count: row.keptFor })
        : t('studio:privacy.keeping.chatUntilRemoved', 'Kept until someone removes them'),
    why: t('studio:privacy.keeping.chatWhy', 'Set in {addOn}’s settings. Older conversations are deleted each night, with their messages.', { addOn }),
  };
}

/** The people an add-on's sources found: how many years its own settings keep them, worded for its row. */
function foundPeopleWords(row: KeepingRow): { what: string; kept: string; why: string } {
  const addOn = row.addOn?.name ?? '';
  const years = typeof row.keptFor === 'number' ? Math.round(row.keptFor / 12) : 3;
  return {
    what: t('studio:privacy.keeping.foundPeople', 'People found — {addOn}', { addOn }),
    kept: t('studio:privacy.keeping.foundPeopleYears', '{count, plural, one {Kept for # year} other {Kept for # years}}', { count: years }),
    why: t(
      'studio:privacy.keeping.foundPeopleWhy',
      'Set in {addOn}’s settings, from when they were found or the last time they wrote. Anyone not told where their details came from by their tell-by day is deleted then.',
      { addOn },
    ),
  };
}

/** The rows an add-on keeps, each worded by its own settings. */
const ADD_ON_KEEPING: Readonly<Record<string, (row: KeepingRow) => { what: string; kept: string; why: string }>> = {
  'form-answers': answersWords,
  'chat-conversations': chatWords,
  'found-people': foundPeopleWords,
};

/** Visitor counting's two rows: set per measure in Tracking › Keeping, so here a line pointing there. */
const TRACKING_ROWS: Record<string, () => string> = {
  'visitor-pages': () => t('studio:privacy.keeping.visits', 'Pages a visitor saw'),
  'view-counts': () => t('studio:privacy.keeping.views', 'View counts'),
};

function KeepingTab(): ReactNode {
  const keeping = useQuery(keepingQuery());
  if (keeping.isError) return <Alert tone="danger" title={t('studio:privacy.keeping.loadFailed', 'How long things are kept could not be loaded. Try again.')} />;
  if (keeping.data === undefined) return <Skeleton className="h-[180px] w-full" />;
  return <KeepingTable rows={keeping.data} />;
}

function KeepingTable({ rows: all }: { rows: KeepingRow[] }): ReactNode {
  const navigate = useNavigate();
  // Only the rows this screen knows how to word: a later server's new row waits for a later screen.
  const rows = all.filter((row) => (row.fixed ? KEEPING_WORDS[row.key] !== undefined || ADD_ON_KEEPING[row.key] !== undefined : TRACKING_ROWS[row.key] !== undefined));
  const cell = 'border-b border-border px-[var(--card-pad)] py-[var(--row-py,13px)] text-start align-top';
  return (
    <Card padded={false} className="overflow-hidden">
      <div className="border-b border-border p-[var(--card-pad)]">
        <h2 className="text-section text-fg">{t('studio:privacy.keeping.heading', 'How long we keep things')}</h2>
        <p className="mt-0.5 text-body-sm text-fg-muted">
          <Link to="/studio/privacy/records" className="font-bold text-accent">
            {t('studio:privacy.records.keepingLink', 'Apps’ records are on Record keeping')}
          </Link>
        </p>
        <p className="mt-0.5 text-body-sm text-fg-muted">{t('studio:privacy.keeping.sub', 'After this, each item is erased.')}</p>
      </div>
      <table className="w-full border-collapse text-[length:var(--cell-fs,13px)]" data-testid="privacy-keeping">
        <thead>
          <tr className="bg-surface-2">
            <th scope="col" className="border-b border-border px-[var(--card-pad)] py-[9px] text-start text-micro uppercase text-fg-subtle">
              {t('studio:privacy.keeping.what', 'What')}
            </th>
            <th scope="col" className="border-b border-border px-[var(--card-pad)] py-[9px] text-start text-micro uppercase text-fg-subtle">
              {t('studio:privacy.keeping.keptFor', 'Kept for')}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const counting = TRACKING_ROWS[row.key];
            if (!row.fixed && counting !== undefined) {
              return (
                <tr key={row.key}>
                  <th scope="row" className={`${cell} font-semibold`}>
                    {counting()}
                  </th>
                  <td className={cell}>
                    <div className="font-semibold text-fg-muted">{t('studio:privacy.keeping.inTracking', 'Set per measure in Tracking › Keeping')}</div>
                    <a
                      href="/studio/privacy?tab=tracking&part=keeping"
                      className="mt-0.5 inline-block text-caption font-bold text-accent hover:underline"
                      onClick={(event) => {
                        event.preventDefault();
                        void navigate({ to: '/studio/privacy', search: { tab: 'tracking', part: 'keeping' } as never, replace: true });
                      }}
                      data-testid={`privacy-keeping-${row.key}`}
                    >
                      {t('studio:privacy.keeping.openTracking', 'Open Tracking › Keeping')}
                    </a>
                  </td>
                </tr>
              );
            }
            const byAddOn = ADD_ON_KEEPING[row.key];
            const answers = byAddOn !== undefined;
            const words = byAddOn !== undefined ? byAddOn(row) : KEEPING_WORDS[row.key]!();
            return (
              <tr key={answers ? `${row.key}:${row.addOn?.key ?? ''}` : row.key}>
                <th scope="row" className={`${cell} font-semibold`}>
                  {words.what}
                </th>
                <td className={cell}>
                  <div className="flex items-center gap-[7px] font-semibold">
                    {answers ? <Clock aria-hidden className="size-[13px] shrink-0 text-fg-subtle" /> : <Lock aria-hidden className="size-[13px] shrink-0 text-fg-subtle" />}
                    {words.kept}
                  </div>
                  <div className="mt-0.5 text-caption text-fg-subtle">{words.why}</div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}
