// SPDX-License-Identifier: MIT
/**
 * Privacy → "A person's data" (comp boards 7a results, 7b the erase dialog,
 * 7c done, 7d nothing found, 7-phone).
 *
 *  - Find by an e-mail address: the server searches every people table the
 *    apps declare, their copies and mail, the consent log, the do-not-email
 *    list and what Adminium keeps itself (`POST /privacy/find`).
 *  - The result card: the person, then each place they are kept, grouped as
 *    what they gave, what they agreed to or asked, and what the business
 *    keeps about them, each with its count.
 *  - "Download everything" queues a .zip; this person's downloads are listed
 *    below with their expiry, each fetched by its id alone.
 *  - A person known only by phone gets the same .zip from their number
 *    (`POST /privacy/phone/exports`): the rows that hold it, its texts, its
 *    text consent and its do-not-text entry. "Erase…" beside it opens the
 *    same erase dialog by that number.
 *  - "Erase…" opens the erase dialog (`EraseDialog.tsx`); once it is done,
 *    the "Erased" line with the way to the audit log.
 *  - Someone with a staff account is found by name or sign-in name instead,
 *    and only by whoever manages privacy for the whole server
 *    (`StaffPersonCard.tsx`, its own chunk): the same download, and an erase
 *    by the account.
 *
 * The address (or number) typed is held in this tab's state alone: it goes to the
 * server in request bodies, never in the page's address, a query key or a
 * log line.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import {
  BadgeCheck,
  Banknote,
  Bell,
  CircleCheckBig,
  ClipboardList,
  Contact,
  Copy,
  CreditCard,
  Download,
  Eye,
  FileCheck2,
  FileText,
  ListChecks,
  Mail,
  MailCheck,
  MailWarning,
  MailX,
  MessageSquare,
  MessagesSquare,
  Paperclip,
  Receipt,
  Search,
  SearchX,
  Send,
  Trash2,
  UserPlus,
  UserSearch,
  Workflow,
  type LucideIcon,
  Package,
  Smartphone,
  Star,
} from 'lucide-react';
import { lazy, Suspense, useId, useRef, useState, type ReactNode } from 'react';
import { Alert, Button, Card, Input, Skeleton } from '@adminium/ui';

import { ApiError } from '../../app/api.js';
import { bootstrapQuery, holdsSystemAction } from '../../app/bootstrap.js';
import { getI18nInstance, t } from '../../i18n/t.js';
import { useAppToasts } from '../../pages/toasts.js';
import { AuditLink } from './AuditLink.js';
import { EraseDialog, type EraseSubject } from './EraseDialog.js';
import { isStaffAddress, listOf, lockedWords, nameOf, othersWords, staffAddressWords } from './privacyWords.js';
import { PRIVACY_EXPORTS_QUERY_KEY, exportDownloadHref, findPerson, finishErasure, privacyExportsQuery, requestChildExport, requestExport, requestPhoneExport, type FoundSource, type GuardedChild, type NamedPerson, type PersonFound, type PrivacyExport, type SourceKind } from './privacyApi.js';

const ICONS: Record<SourceKind, LucideIcon> = {
  people: Contact,
  copy: Copy,
  outbox: Mail,
  consent: BadgeCheck,
  'consent-confirmations': MailCheck,
  'stop-list': MailX,
  'campaign-mail': Send,
  'campaign-failures': MailWarning,
  documents: FileText,
  invoices: Receipt,
  payments: Banknote,
  'payment-events': CreditCard,
  'automation-runs': Workflow,
  notifications: Bell,
  files: Paperclip,
  'form-answers': ClipboardList,
  'form-invitations': MailCheck,
  'form-files': Paperclip,
  'chat-conversations': MessagesSquare,
  'chat-messages': MessageSquare,
  'chat-choices': ListChecks,
  'page-visits': Eye,
  'surface-invites': UserPlus,
  'found-people': UserSearch,
  'found-people-mail': MailCheck,
  'found-people-fields': FileCheck2,
  reviews: Star,
  'shipping-labels': Package,
};

/** What a source is called: an app table's own label (and its app), else Adminium's store by its kind. */
function sourceLabel(source: Pick<FoundSource, 'kind' | 'label' | 'app' | 'held'>): string {
  if (source.label !== null) {
    const label = source.held === 'row' ? t('studio:privacy.person.heldOf', '{label} (what they hold)', { label: source.label }) : source.held === 'trail' ? t('studio:privacy.person.trailOf', '{label} (what happened to what they hold)', { label: source.label }) : source.kind === 'copy' ? t('studio:privacy.person.copyOf', '{label} (copies of them)', { label: source.label }) : source.label;
    return source.app === null || source.app === '' ? label : t('studio:privacy.person.inApp', '{label} — {app}', { label, app: source.app });
  }
  switch (source.kind) {
    case 'consent':
      return t('studio:privacy.person.kind.consent', 'Consent history');
    case 'consent-confirmations':
      return t('studio:privacy.person.kind.consentConfirmations', 'Sign-ups confirmed by e-mail, or waiting for it');
    case 'stop-list':
      return t('studio:privacy.person.kind.stopList', 'Do-not-email list');
    case 'campaign-mail':
      return t('studio:privacy.person.kind.campaignMail', 'Campaign e-mails');
    case 'campaign-failures':
      return t('studio:privacy.person.kind.campaignFailures', 'Campaign sends that failed');
    case 'documents':
      return t('studio:privacy.person.kind.documents', 'Documents');
    case 'invoices':
      return t('studio:privacy.person.kind.invoices', 'Invoices');
    case 'payments':
      return t('studio:privacy.person.kind.payments', 'Payments');
    case 'payment-events':
      return t('studio:privacy.person.kind.paymentEvents', 'Messages from the payment services');
    case 'automation-runs':
      return t('studio:privacy.person.kind.automationRuns', 'Rule runs');
    case 'notifications':
      return t('studio:privacy.person.kind.notifications', 'Notifications to staff');
    case 'files':
      return t('studio:privacy.person.kind.files', 'Files on their rows');
    case 'shipping-labels':
      return t('studio:privacy.person.kind.shippingLabels', 'Parcels and labels');
    case 'form-answers':
      return t('studio:privacy.person.kind.answers', 'Form answers');
    case 'form-invitations':
      return t('studio:privacy.person.kind.invitations', 'Survey invitations');
    case 'form-files':
      return t('studio:privacy.person.kind.answerFiles', 'Files sent with form answers');
    case 'page-visits':
      return t('studio:privacy.sources.visits', 'Pages they saw');
    case 'reviews':
      return t('studio:privacy.person.kind.reviews', 'Reviews');
    case 'surface-invites':
      return t('studio:privacy.person.kind.surfaceInvites', 'Invitations to customer surfaces');
    // A chat's tables always come with their own label: their words here are a floor, never met.
    case 'people':
    case 'copy':
    case 'outbox':
    case 'chat-conversations':
    case 'chat-messages':
    case 'chat-choices':
    case 'found-people':
    case 'found-people-mail':
    case 'found-people-fields':
      return t('studio:privacy.person.kind.appRows', 'Rows in an app');
  }
}

/** The count as the comp writes it: rows for a table, entries for the consent history, "yes" on the list. */
function countOf(source: FoundSource): { pre: string; n: string; post: string } {
  // A word, not a number: in the page's own face (mono would break Arabic's joined letters).
  if (source.kind === 'stop-list') return { pre: t('studio:privacy.person.onList', 'yes'), n: '', post: '' };
  const words =
    source.kind === 'people' || source.kind === 'copy'
      ? t('studio:privacy.person.rows', '{count, plural, one {# row} other {# rows}}', { count: source.count })
      : source.kind === 'consent' || source.kind === 'consent-confirmations'
        ? t('studio:privacy.person.entries', '{count, plural, one {# entry} other {# entries}}', { count: source.count })
        : source.kind === 'form-answers'
          ? t('studio:privacy.person.answers', '{count, plural, one {# answer} other {# answers}}', { count: source.count })
          : source.kind === 'form-invitations'
            ? t('studio:privacy.person.invitations', '{count, plural, one {# invitation} other {# invitations}}', { count: source.count })
            : source.kind === 'form-files'
              ? t('studio:privacy.person.files', '{count, plural, one {# file} other {# files}}', { count: source.count })
              : source.kind === 'chat-conversations'
                ? t('studio:privacy.person.chats', '{count, plural, one {# conversation} other {# conversations}}', { count: source.count })
                : source.kind === 'chat-messages'
                  ? t('studio:privacy.person.chatMessages', '{count, plural, one {# message} other {# messages}}', { count: source.count })
                  : source.kind === 'reviews'
                    ? t('studio:privacy.person.reviews', '{count, plural, one {# review} other {# reviews}}', { count: source.count })
                  : source.kind === 'surface-invites'
                    ? t('studio:privacy.person.invitations', '{count, plural, one {# invitation} other {# invitations}}', { count: source.count })
                  : source.kind === 'page-visits'
                    ? t('studio:privacy.sources.visitsCount', '{count, plural, one {# page visit} other {# page visits}}', { count: source.count })
                    : new Intl.NumberFormat(locale()).format(source.count);
  // The number in mono (the comp's `n`), the words around it as they are.
  const digits = new Intl.NumberFormat(locale()).format(source.count);
  const at = words.indexOf(digits);
  return at < 0 ? { pre: '', n: words, post: '' } : { pre: words.slice(0, at), n: digits, post: words.slice(at + digits.length) };
}

function locale(): string {
  return getI18nInstance()?.language ?? 'en-US';
}

function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/u).filter((word) => word !== '');
  const letters = words.length === 1 ? [...words[0]!].slice(0, 1) : [words[0]!, words.at(-1)!].map((word) => [...word][0] ?? '');
  return letters.join('').toLocaleUpperCase(locale());
}

/** Only a manager of the whole server's privacy ever sees it: its own chunk. */
const StaffPersonCardLazy = lazy(async () => {
  const mod = await import('./StaffPersonCard.js');
  return { default: mod.StaffPersonCard };
});

const GROUPS = ['gave', 'agreed', 'held'] as const;

function groupWords(group: (typeof GROUPS)[number]): string {
  switch (group) {
    case 'gave':
      return t('studio:privacy.person.group.gave', 'What they gave you');
    case 'agreed':
      return t('studio:privacy.person.group.agreed', 'What they agreed to or asked');
    case 'held':
      return t('studio:privacy.person.group.held', 'What the business keeps about them');
  }
}

export function PersonDataTab(): ReactNode {
  const toasts = useAppToasts();
  const queryClient = useQueryClient();
  const bootstrap = useQuery(bootstrapQuery());
  const managesStaff = bootstrap.data !== undefined && holdsSystemAction(bootstrap.data, 'privacy.manage');
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<PersonFound | null>(null);
  /** Picked among several: the person whose own address it is. */
  const [itself, setItself] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [erasing, setErasing] = useState<EraseSubject | null>(null);
  const [phone, setPhone] = useState('');
  const [done, setDone] = useState<{ filesFailed: number; done: boolean } | null>(null);
  const [asking, setAsking] = useState(false);
  const doneRef = useRef<HTMLElement>(null);

  async function find(address: string, picked = false): Promise<void> {
    if (address === '') return;
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      setFound(await findPerson(address, picked));
      setItself(picked);
    } catch (failure) {
      setFound(null);
      setError(
        failure instanceof ApiError && failure.status === 503
          ? lockedWords()
          : isStaffAddress(failure)
            ? staffAddressWords()
            : failure instanceof ApiError && failure.status === 422
            ? t('studio:privacy.person.notAddress', 'That isn’t an e-mail address. Enter one like name@company.com.')
            : t('studio:privacy.person.findFailed', 'The search did not finish. Try again.'),
      );
    } finally {
      setBusy(false);
    }
  }

  async function finish(address: string): Promise<void> {
    setBusy(true);
    try {
      const { filesFailed, done: whole } = await finishErasure(address);
      setFound(null);
      setDone({ filesFailed, done: whole });
      await queryClient.invalidateQueries({ queryKey: PRIVACY_EXPORTS_QUERY_KEY });
      requestAnimationFrame(() => doneRef.current?.focus());
    } catch {
      setError(t('studio:privacy.erase.failedGoesOn', 'The erasure did not finish. Erase again to finish it: what was already done stays done, and Adminium goes on by itself within a quarter of an hour.'));
    } finally {
      setBusy(false);
    }
  }

  async function download(address: string, child?: NamedPerson): Promise<void> {
    setAsking(true);
    try {
      await (child === undefined ? requestExport(address, itself) : requestChildExport(address, child));
      await queryClient.invalidateQueries({ queryKey: PRIVACY_EXPORTS_QUERY_KEY });
      toasts.push({ variant: 'success', title: t('studio:privacy.person.downloadQueued', 'The download is being made. It shows under Downloads when it’s ready.') });
    } catch (failure) {
      toasts.push({ variant: 'error', title: isStaffAddress(failure) ? staffAddressWords() : t('studio:privacy.person.downloadFailed', 'The download could not be asked for. Try again.') });
    } finally {
      setAsking(false);
    }
  }

  return (
    <div className="flex flex-col gap-3.5">
      <Card>
        <form
          role="search"
          className="flex flex-col gap-1.5"
          onSubmit={(event) => {
            event.preventDefault();
            void find(typed.trim());
          }}
        >
          <label htmlFor="privacy-person-q" className="text-body-sm font-bold text-fg">
            {t('studio:privacy.person.q', 'E-mail address')}
          </label>
          <div className="flex flex-wrap gap-2">
            <Input
              id="privacy-person-q"
              type="email"
              dir="ltr"
              mono
              autoComplete="off"
              spellCheck={false}
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              className="min-w-[200px] flex-1 bg-surface-2 text-[12.5px] max-sm:min-h-11"
              data-testid="privacy-person-q"
            />
            <Button type="submit" iconLeft={<Search />} loading={busy} disabled={typed.trim() === ''} className="max-sm:min-h-11" data-testid="privacy-person-find">
              {t('studio:privacy.person.find', 'Find')}
            </Button>
          </div>
        </form>
      </Card>

      {error === null ? null : <Alert tone="danger" title={error} />}

      {done === null ? null : (
        <section ref={doneRef} tabIndex={-1} role="status" className="flex flex-wrap items-center gap-3 rounded-lg border border-pos/30 bg-pos-soft px-4 py-3.5 outline-none" data-testid="privacy-erased">
          <CircleCheckBig aria-hidden className="size-[18px] shrink-0 text-pos" />
          <div className="min-w-[200px] flex-1">
            <p className="text-body font-bold text-fg">{done.done ? t('studio:privacy.person.done', 'Erased. Saved in the audit log.') : t('studio:privacy.person.notDone', 'Erased, but for a little that is still left. Adminium goes on with it within a quarter of an hour.')}</p>
            {done.filesFailed > 0 ? (
              <p className="mt-0.5 text-body-sm text-fg-muted">
                {t('studio:privacy.person.filesFailed', '{count, plural, one {# file could not be deleted from storage. Erase again to try it once more.} other {# files could not be deleted from storage. Erase again to try them once more.}}', { count: done.filesFailed })}
              </p>
            ) : null}
          </div>
          <AuditLink />
        </section>
      )}

      {found?.unfinished === true && done === null ? (
        <Alert
          tone="warn"
          data-testid="privacy-unfinished"
          title={t('studio:privacy.person.unfinished', 'An erasure of this address was cut short')}
          body={t('studio:privacy.person.unfinishedSub', 'Some of what was kept is still here. Adminium goes on with it within a quarter of an hour, or now.')}
          action={
            <Button variant="outline" size="sm" loading={busy} onClick={() => void finish(found.address)} className="font-bold max-sm:min-h-11" data-testid="privacy-finish">
              {t('studio:privacy.person.finish', 'Finish it now')}
            </Button>
          }
        />
      ) : null}

      {found === null || done !== null ? null : (found.sharing ?? []).length > 0 ? (
        <SharingCard found={found} busy={busy} onOpen={() => void find(found.address, true)} asking={asking} onDownload={(person) => void download(found.address, person)} onErase={(child) => setErasing({ kind: 'sharing', address: found.address, child })} onChildErase={(child) => setErasing({ kind: 'child', address: found.address, child })} />
      ) : found.found ? (
        <ResultCard found={found} asking={asking} onDownload={() => void download(found.address)} onErase={() => setErasing({ kind: 'address', address: found.address, itself, others: found.others ?? [] })} onChildDownload={(child) => void download(found.address, child)} onChildErase={(child) => setErasing({ kind: 'child', address: found.address, child })} />
      ) : found.unfinished === true ? null : (
        <section role="status" className="flex flex-col items-center gap-2.5 rounded-lg border border-border bg-surface px-[var(--card-pad)] py-10 text-center shadow-card" data-testid="privacy-none">
          <div className="flex size-14 items-center justify-center rounded-lg bg-surface-3 text-fg-muted">
            <SearchX aria-hidden className="size-[26px]" />
          </div>
          <h2 className="text-[14px] font-bold text-fg">{t('studio:privacy.person.none', 'Nothing here for that address.')}</h2>
          <p className="max-w-[36ch] text-body leading-[1.55] text-fg-muted">{t('studio:privacy.person.noneSub', 'Check the spelling, or try another address this person used.')}</p>
        </section>
      )}

      <PhoneCard phone={phone} onPhone={setPhone} onErase={() => setErasing({ kind: 'phone', phone: phone.trim() })} />

      {managesStaff ? (
        <Suspense fallback={<Skeleton className="h-[120px] w-full" />}>
          <StaffPersonCardLazy />
        </Suspense>
      ) : null}

      <Downloads />

      {erasing !== null ? (
        <EraseDialog
          subject={erasing}
          onClose={() => setErasing(null)}
          onErased={async (result) => {
            if (erasing.kind === 'phone') setPhone('');
            setErasing(null);
            setFound(null);
            setDone({ filesFailed: result.filesFailed, done: result.done });
            // Their downloads went with them.
            await queryClient.invalidateQueries({ queryKey: PRIVACY_EXPORTS_QUERY_KEY });
            requestAnimationFrame(() => doneRef.current?.focus());
          }}
        />
      ) : null}
    </div>
  );
}

/** Why a download by phone could not be asked for, in words of its own. */
function phoneFailureWords(failure: unknown): string {
  if (failure instanceof ApiError && failure.status === 503) return lockedWords();
  if (failure instanceof ApiError && failure.status === 422) return t('studio:privacy.phone.notNumber', 'That isn’t a phone number that can be read. Write it with its country code.');
  if (failure instanceof ApiError && failure.status === 404) return t('studio:privacy.phone.unavailable', 'Downloads by phone number aren’t available on this server.');
  return t('studio:privacy.person.downloadFailed', 'The download could not be asked for. Try again.');
}

/**
 * Someone known only by phone, beside the search by address: "Download
 * everything" (same .zip, same Downloads list) and "Erase…" (the same erase
 * dialog, by the number). The number is held in the tab's state alone.
 */
function PhoneCard({ phone, onPhone, onErase }: { phone: string; onPhone: (next: string) => void; onErase: () => void }): ReactNode {
  const toasts = useAppToasts();
  const queryClient = useQueryClient();
  const ids = useId();
  const setPhone = onPhone;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function ask(): Promise<void> {
    if (phone.trim() === '') return;
    setBusy(true);
    setError(null);
    try {
      await requestPhoneExport(phone.trim());
      setPhone('');
      await queryClient.invalidateQueries({ queryKey: PRIVACY_EXPORTS_QUERY_KEY });
      toasts.push({ variant: 'success', title: t('studio:privacy.person.downloadQueued', 'The download is being made. It shows under Downloads when it’s ready.') });
    } catch (failure) {
      setError(phoneFailureWords(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card data-testid="privacy-phone">
      <form
        className="flex flex-col gap-1.5"
        onSubmit={(event) => {
          event.preventDefault();
          void ask();
        }}
      >
        <label htmlFor={`${ids}-phone`} className="flex items-center gap-2 text-body-sm font-bold text-fg">
          <Smartphone aria-hidden className="size-4 shrink-0 text-fg-muted" />
          {t('studio:privacy.phone.q', 'Phone number')}
        </label>
        <p id={`${ids}-sub`} className="text-caption text-fg-subtle">
          {t('studio:privacy.phone.sub', 'For someone known only by phone: download or erase everything kept with their number, its texts and their text consent. Write it with its country code.')}
        </p>
        <div className="flex flex-wrap gap-2">
          <Input
            id={`${ids}-phone`}
            type="tel"
            inputMode="tel"
            dir="ltr"
            mono
            autoComplete="off"
            spellCheck={false}
            value={phone}
            aria-describedby={error === null ? `${ids}-sub` : `${ids}-sub ${ids}-error`}
            aria-invalid={error === null ? undefined : true}
            onChange={(event) => {
              setPhone(event.target.value);
              setError(null);
            }}
            className="min-w-[200px] flex-1 bg-surface-2 text-[12.5px] max-sm:min-h-11"
            data-testid="privacy-phone-q"
          />
          <Button
            type="submit"
            variant="secondary"
            iconLeft={<Download />}
            loading={busy}
            disabled={phone.trim() === ''}
            aria-label={t('studio:privacy.phone.downloadLabel', 'Download everything kept with this number')}
            className="font-bold max-sm:min-h-11"
            data-testid="privacy-phone-download"
          >
            {t('studio:privacy.person.download', 'Download everything')}
          </Button>
          <Button
            variant="outline"
            iconLeft={<Trash2 />}
            disabled={phone.trim() === ''}
            onClick={onErase}
            aria-label={t('studio:privacy.phone.eraseLabel', 'Erase… everything kept with this number')}
            className="border-danger font-bold text-danger hover:bg-danger-soft max-sm:min-h-11"
            data-testid="privacy-phone-erase"
          >
            {t('studio:privacy.person.erase', 'Erase…')}
          </Button>
        </div>
        {error === null ? null : (
          <p id={`${ids}-error`} role="alert" className="text-body-sm text-danger" data-testid="privacy-phone-error">
            {error}
          </p>
        )}
      </form>
    </Card>
  );
}

/** How a child stands to the person found, in a few words. */
function linkWords(link: GuardedChild['link']): string {
  if (link === 'active') return t('studio:privacy.children.active', 'Linked now');
  return link === 'ended' ? t('studio:privacy.children.ended', 'No longer linked') : t('studio:privacy.children.waiting', 'Not confirmed yet');
}

/** People chosen by name, each downloaded and erased by themself: the children found through an address, or those who share one. */
function PeopleRows<Person extends NamedPerson>({ people, sub, testId, asking, onDownload, onErase }: { people: Person[]; sub?: (person: Person) => string; testId: string; asking: boolean; onDownload: (person: Person) => void; onErase: (person: Person) => void }): ReactNode {
  return (
    <ul>
      {people.map((person) => {
        const name = nameOf(person);
        return (
          <li key={`${person.connectionId}-${person.table}-${person.key}`} className="flex min-h-[var(--hit,34px)] flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-[var(--card-pad)] py-[var(--row-py,13px)] text-[length:var(--cell-fs,13px)] last:border-b-0" data-testid={testId}>
            <Contact aria-hidden className="size-4 shrink-0 text-fg-muted" />
            <span className="min-w-[140px] flex-1">
              <bdi className="font-semibold [overflow-wrap:anywhere]">{name}</bdi>
              {sub === undefined ? null : <span className="block text-caption text-fg-subtle">{sub(person)}</span>}
            </span>
            <Button variant="secondary" size="sm" iconLeft={<Download />} disabled={asking} onClick={() => onDownload(person)} aria-label={t('studio:privacy.children.downloadLabel', 'Download everything about {name}', { name })} className="font-bold max-sm:min-h-11" data-testid={`${testId}-download`}>
              {t('studio:privacy.children.download', 'Download')}
            </Button>
            <Button variant="outline" size="sm" iconLeft={<Trash2 />} onClick={() => onErase(person)} aria-label={t('studio:privacy.children.eraseLabel', 'Erase… everything about {name}', { name })} className="border-danger font-bold text-danger hover:bg-danger-soft max-sm:min-h-11" data-testid={`${testId}-erase`}>
              {t('studio:privacy.person.erase', 'Erase…')}
            </Button>
          </li>
        );
      })}
    </ul>
  );
}

interface ChildrenProps {
  found: PersonFound;
  asking: boolean;
  onDownload: (child: GuardedChild) => void;
  onErase: (child: GuardedChild) => void;
}

function Children({ found, asking, onDownload, onErase }: ChildrenProps): ReactNode {
  const children = found.children ?? [];
  if (children.length === 0) return null;
  return (
    <div className="border-b border-border last:border-b-0" data-testid="privacy-children">
      <div className="border-b border-border bg-surface-2 px-[var(--card-pad)] pb-1.5 pt-2.5">
        <h3 className="text-micro uppercase text-fg-subtle">{t('studio:privacy.children.heading', 'Children with no address of their own')}</h3>
        <p className="text-caption text-fg-subtle">{t('studio:privacy.children.sub', 'Each is downloaded and erased separately. Erasing this person leaves them.')}</p>
      </div>
      <PeopleRows people={children} sub={(child) => `${listOf(child)} · ${linkWords(child.link)}`} testId="privacy-child" asking={asking} onDownload={onDownload} onErase={onErase} />
    </div>
  );
}

/** An address that stands for several people: whose data is asked for is chosen here, never guessed. */
function SharingCard({ found, busy, onOpen, asking, onDownload, onErase, onChildErase }: Omit<ChildrenProps, 'onDownload' | 'onErase'> & { busy: boolean; onOpen: () => void; onDownload: (person: NamedPerson) => void; onErase: (person: NamedPerson) => void; onChildErase: (child: GuardedChild) => void }): ReactNode {
  const sharing = found.sharing ?? [];
  const own = sharing.find((person) => person.itself === true);
  const others = sharing.flatMap((person): NamedPerson[] => (person.itself === true || person.row === null ? [] : [{ ...person.row, app: person.app ?? '', label: person.label ?? person.row.table, name: person.name }]));
  const lists = own === undefined ? [] : [...(own.app === null || own.label === null ? [] : [{ app: own.app, label: own.label }]), ...(own.also ?? [])].map(listOf);
  return (
    <Card padded={false} className="overflow-hidden" data-testid="privacy-sharing">
      <section aria-labelledby="privacy-sharing-h">
        <div className="border-b border-border p-[var(--card-pad)]">
          <h2 id="privacy-sharing-h" className="text-section text-fg">
            {t('studio:privacy.sharing.heading', 'This address stands for several people')}
          </h2>
          <p className="mt-0.5">
            <span dir="ltr" className="font-mono text-[12px] text-fg-muted [overflow-wrap:anywhere]">
              {found.address}
            </span>
          </p>
          <p className="mt-1.5 text-body-sm text-fg-muted">{t('studio:privacy.sharing.sub', 'Whose data do you need? Each person is downloaded and erased separately, and the others stay as they are.')}</p>
        </div>
        {own === undefined ? null : (
          <div className="flex min-h-[var(--hit,34px)] flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-[var(--card-pad)] py-[var(--row-py,13px)] text-[length:var(--cell-fs,13px)]" data-testid="privacy-sharing-itself">
            <Mail aria-hidden className="size-4 shrink-0 text-fg-muted" />
            <span className="min-w-[140px] flex-1">
              <span className="font-semibold [overflow-wrap:anywhere]">{own.name === null ? t('studio:privacy.sharing.itself', 'The address itself') : <bdi>{own.name}</bdi>}</span>
              <span className="block text-caption text-fg-subtle">{[t('studio:privacy.sharing.itselfSub', 'Whose address it is, with what is kept under it'), ...lists].join(' · ')}</span>
            </span>
            <Button variant="secondary" size="sm" loading={busy} onClick={onOpen} className="font-bold max-sm:min-h-11" data-testid="privacy-sharing-itself-open">
              {t('studio:privacy.sharing.show', 'Show')}
            </Button>
          </div>
        )}
        <PeopleRows people={others} sub={(person) => `${t('studio:privacy.sharing.letters', 'Gets letters at this address')} · ${listOf(person)}`} testId="privacy-sharing-person" asking={asking} onDownload={onDownload} onErase={onErase} />
        <Children found={found} asking={asking} onDownload={onDownload} onErase={onChildErase} />
      </section>
    </Card>
  );
}

interface ResultCardProps {
  found: PersonFound;
  asking: boolean;
  onDownload: () => void;
  onErase: () => void;
  onChildDownload: (child: GuardedChild) => void;
  onChildErase: (child: GuardedChild) => void;
}

function ResultCard({ found, asking, onDownload, onErase, onChildDownload, onChildErase }: ResultCardProps): ReactNode {
  const navigate = useNavigate();
  // The do-not-email list is the e-mail screens' (`settings.manage`): no "Open" for a reader it would refuse.
  const bootstrap = useQuery(bootstrapQuery());
  const opensList = bootstrap.data !== undefined && holdsSystemAction(bootstrap.data, 'settings.manage');
  const name = found.person?.name ?? null;
  const company = found.person?.company ?? null;
  const heading = name === null ? found.address : company === null ? name : t('studio:privacy.person.nameAt', '{name} · {company}', { name, company });
  return (
    <Card padded={false} className="overflow-hidden" data-testid="privacy-result">
      <section aria-labelledby="privacy-person-h">
        <div className="flex flex-wrap items-center gap-3 border-b border-border p-[var(--card-pad)]">
          <div aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-[13px] font-extrabold text-accent">
            {name === null ? <Contact className="size-[18px]" /> : initialsOf(name)}
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="privacy-person-h" className="text-section text-fg [overflow-wrap:anywhere]">
              {name === null ? <bdi dir="ltr">{heading}</bdi> : heading}
            </h2>
            {name === null ? null : (
              <p className="mt-0.5">
                <span dir="ltr" className="font-mono text-[12px] text-fg-muted [overflow-wrap:anywhere]">
                  {found.address}
                </span>
              </p>
            )}
          </div>
        </div>
        {found.signsInAs === undefined ? null : (
          <p className="border-b border-border px-[var(--card-pad)] py-2.5 text-body-sm text-fg-muted" data-testid="privacy-signs-in-as">
            {t('studio:privacy.person.signsInAs', 'They sign in as {address}. What is kept under that address is included.', { address: `\u2068${found.signsInAs}\u2069` })}
          </p>
        )}
        {(found.others ?? []).length === 0 ? null : (
          <p className="border-b border-border px-[var(--card-pad)] py-2.5 text-body-sm text-fg-muted" data-testid="privacy-others">
            {othersWords(found.others ?? [])}
          </p>
        )}
        {GROUPS.map((group) => {
          const items = found.sources.filter((one) => one.group === group);
          if (items.length === 0) return null;
          return (
            <div key={group}>
              <div className="border-b border-border bg-surface-2 px-[var(--card-pad)] pb-1.5 pt-2.5 text-micro uppercase text-fg-subtle">{groupWords(group)}</div>
              <ul>
                {items.map((source) => {
                  const Icon = ICONS[source.kind];
                  const label = sourceLabel(source);
                  const count = countOf(source);
                  return (
                    <li key={source.id} className="flex min-h-[var(--hit,34px)] items-center gap-3 border-b border-border px-[var(--card-pad)] py-[var(--row-py,13px)] text-[length:var(--cell-fs,13px)]" data-testid="privacy-source">
                      <Icon aria-hidden className="size-4 shrink-0 text-fg-muted" />
                      <span className="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">{label}</span>
                      <span className="whitespace-nowrap text-fg" data-testid="privacy-source-count">
                        {count.pre}
                        {count.n === '' ? null : <span className="font-mono font-semibold">{count.n}</span>}
                        {count.post}
                      </span>
                      {source.kind === 'stop-list' && opensList ? (
                        <Button variant="link" className="min-h-[34px] text-body-sm font-bold" aria-label={t('studio:privacy.person.openLabel', 'Open {what}', { what: label })} onClick={() => void navigate({ to: '/email-templates/do-not-email' })}>
                          {t('studio:privacy.person.open', 'Open')}
                        </Button>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
        <Children found={found} asking={asking} onDownload={onChildDownload} onErase={onChildErase} />
        <div className="flex flex-wrap items-center gap-3 p-[var(--card-pad)]">
          <Button variant="secondary" iconLeft={<Download />} loading={asking} onClick={onDownload} className="font-bold max-sm:min-h-11" data-testid="privacy-download">
            {t('studio:privacy.person.download', 'Download everything')}
          </Button>
          <span className="min-w-[140px] flex-1 text-caption text-fg-subtle">{t('studio:privacy.person.downloadSub', 'A .zip of JSON and CSV files.')}</span>
          <Button variant="outline" iconLeft={<Trash2 />} onClick={onErase} className="border-danger font-bold text-danger hover:bg-danger-soft max-sm:min-h-11" data-testid="privacy-erase">
            {t('studio:privacy.person.erase', 'Erase…')}
          </Button>
        </div>
      </section>
    </Card>
  );
}

function statusWords(row: PrivacyExport): string {
  switch (row.status) {
    case 'processing':
      return t('studio:privacy.downloads.processing', 'Being made…');
    case 'ready':
      return t('studio:privacy.downloads.ready', 'Ready');
    case 'failed':
      return t('studio:privacy.downloads.failed', 'Failed');
    case 'expired':
      return t('studio:privacy.downloads.expired', 'Expired');
  }
}

/** This person's downloads, newest first, each with when it was asked and how long it stays. */
function Downloads(): ReactNode {
  const list = useQuery(privacyExportsQuery());
  if (list.isError) return null;
  if (list.data === undefined) return <Skeleton className="h-[64px] w-full" />;
  if (list.data.length === 0) return null;
  const when = new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const now = Date.now();
  return (
    <Card padded={false} className="overflow-hidden">
      <section aria-labelledby="privacy-downloads-h">
        <div className="border-b border-border px-[var(--card-pad)] py-3">
          <h2 id="privacy-downloads-h" className="text-section text-fg">
            {t('studio:privacy.downloads.heading', 'Downloads')}
          </h2>
          <p className="mt-0.5 text-caption text-fg-subtle">{t('studio:privacy.downloads.sub', 'Only you can download these. Each is deleted when it expires.')}</p>
        </div>
        <ul>
          {list.data.map((row) => {
            const expired = row.status === 'expired' || (row.expiresAt !== null && row.expiresAt < now);
            const asked = when.format(new Date(row.createdAt));
            return (
              <li key={row.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border px-[var(--card-pad)] py-[var(--row-py,13px)] text-[length:var(--cell-fs,13px)] last:border-b-0" data-testid="privacy-download-row">
                <Download aria-hidden className="size-4 shrink-0 text-fg-muted" />
                <span className="min-w-0 flex-1 font-semibold">{t('studio:privacy.downloads.asked', 'Asked {when}', { when: asked })}</span>
                <span className={expired || row.status === 'failed' ? 'text-fg-subtle' : row.status === 'ready' ? 'font-semibold text-pos' : 'text-fg-muted'} data-testid="privacy-download-status">
                  {expired ? statusWords({ ...row, status: 'expired' }) : statusWords(row)}
                </span>
                {row.status === 'ready' && !expired && row.expiresAt !== null ? (
                  <span className="text-caption text-fg-subtle">{t('studio:privacy.downloads.until', 'Until {when}', { when: when.format(new Date(row.expiresAt)) })}</span>
                ) : null}
                {row.status === 'ready' && !expired ? (
                  <Button asChild variant="secondary" size="sm" className="font-bold max-sm:min-h-11">
                    <a href={exportDownloadHref(row.id)} download aria-label={t('studio:privacy.downloads.getLabel', 'Download the file asked {when}', { when: asked })} data-testid="privacy-download-get">
                      {t('studio:privacy.downloads.get', 'Download')}
                    </a>
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>
    </Card>
  );
}
