// SPDX-License-Identifier: MIT
/**
 * Privacy → "A person's data" (comp boards 7a results, 7b the erase dialog,
 * 7c done, 7d nothing found, 7-phone).
 *
 *  - Find by an e-mail address or a phone number, in one field: the server
 *    searches every people table the apps declare, their copies and mail, the
 *    consent log, the do-not-email list and what Adminium keeps itself
 *    (`POST /privacy/find`).
 *  - ONE LIST OF PEOPLE answers it, whatever was typed: each with a tick box,
 *    their name, the lists they are on and what hangs on them with its count.
 *    Several who share an address, a child under a guardian's, somebody whose
 *    number is only written alike: all are lines of it, and none of them is
 *    taken unless ticked. The only one there is comes ticked.
 *  - "Download everything" queues a .zip for each of the ticked; this
 *    person's downloads are listed below with their expiry, each fetched by
 *    its id alone.
 *  - "Erase…" opens the erase dialog (`EraseDialog.tsx`) for the ticked; once
 *    it is done, the "Erased" line with what was kept and why, and the way to
 *    the audit log.
 *  - Someone with a staff account is found by name or sign-in name instead,
 *    and only by whoever manages privacy for the whole server
 *    (`StaffPersonCard.tsx`, its own chunk): the same download, and an erase
 *    by the account.
 *
 *  - Under it all, only while there is something to decide: the texts that may
 *    be left from people removed earlier (`TextsLeftCard.tsx`).
 *
 * The address or number typed is held in this tab's state alone: it goes to the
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
  Star,
} from 'lucide-react';
import { lazy, Suspense, useId, useRef, useState, type ReactNode } from 'react';
import { Alert, Badge, Button, Card, Checkbox, Input, Skeleton } from '@adminium/ui';

import { ApiError } from '../../app/api.js';
import { bootstrapQuery, holdsSystemAction } from '../../app/bootstrap.js';
import { getI18nInstance, t } from '../../i18n/t.js';
import { useAppToasts } from '../../pages/toasts.js';
import { AuditLink } from './AuditLink.js';
import { EraseDialog, StaysList, type EraseSubject } from './EraseDialog.js';
import { isStaffAddress, listed, listOf, lockedWords, noName, peopleChanged, peopleChangedWords, sourceLabel, staffAddressWords, type AppNames } from './privacyWords.js';
import { TextsLeftCard } from './TextsLeftCard.js';
import { appNamesQuery, PRIVACY_EXPORTS_QUERY_KEY, exportDownloadHref, findPeople, finishErasure, privacyExportsQuery, requestExport, type Asked, type EraseResult, type Hold, type PeopleFound, type PersonLine, type PrivacyExport, type SourceKind } from './privacyApi.js';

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

/** The count as the comp writes it: rows for a table, entries for the consent history, "yes" on the list. */
function countOf(source: Hold): { pre: string; n: string; post: string } {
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

/** Only a manager of the whole server's privacy ever sees it: its own chunk. */
const StaffPersonCardLazy = lazy(async () => {
  const mod = await import('./StaffPersonCard.js');
  return { default: mod.StaffPersonCard };
});

/** An address, or else a number. */
const askedBy = (typed: string): Asked => (typed.includes('@') ? { address: typed } : { phone: typed });

export function PersonDataTab(): ReactNode {
  const toasts = useAppToasts();
  const queryClient = useQueryClient();
  const bootstrap = useQuery(bootstrapQuery());
  const managesStaff = bootstrap.data !== undefined && holdsSystemAction(bootstrap.data, 'privacy.manage');
  const names = useQuery(appNamesQuery()).data;
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  /** What was found, and by what: the field may say something else by now. */
  const [found, setFound] = useState<{ asked: Asked; answer: PeopleFound } | null>(null);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [erasing, setErasing] = useState<EraseSubject | null>(null);
  const [done, setDone] = useState<EraseResult | null>(null);
  const [asking, setAsking] = useState(false);
  const doneRef = useRef<HTMLElement>(null);

  async function find(asked: Asked): Promise<void> {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const answer = await findPeople(asked);
      setFound({ asked, answer });
      setTicked(tickedAtFirst(answer.people));
    } catch (failure) {
      setFound(null);
      setError(
        failure instanceof ApiError && failure.status === 503
          ? lockedWords()
          : isStaffAddress(failure)
            ? staffAddressWords()
            : failure instanceof ApiError && failure.status === 422
              ? 'address' in asked
                ? t('studio:privacy.person.notAddress', 'That isn’t an e-mail address. Enter one like name@company.com.')
                : t('studio:privacy.phone.notNumber', 'That isn’t a phone number that can be read. Write it with its country code.')
              : t('studio:privacy.person.findFailed', 'The search did not finish. Try again.'),
      );
    } finally {
      setBusy(false);
    }
  }

  async function show(result: EraseResult): Promise<void> {
    setFound(null);
    setDone(result);
    // Their downloads went with them.
    await queryClient.invalidateQueries({ queryKey: PRIVACY_EXPORTS_QUERY_KEY });
    requestAnimationFrame(() => doneRef.current?.focus());
  }

  async function finish(asked: Asked): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      await show(await finishErasure(asked));
    } catch {
      setError(t('studio:privacy.erase.failedGoesOn', 'The erasure did not finish. Erase again to finish it: what was already done stays done, and Adminium goes on by itself within a quarter of an hour.'));
    } finally {
      setBusy(false);
    }
  }

  async function download(asked: Asked, people: readonly string[]): Promise<void> {
    setAsking(true);
    try {
      // One person to a file.
      for (const person of people) await requestExport(asked, person);
      toasts.push({ variant: 'success', title: t('studio:privacy.person.downloadQueued', 'The download is being made. It shows under Downloads when it’s ready.') });
    } catch (failure) {
      toasts.push({ variant: 'error', title: isStaffAddress(failure) ? staffAddressWords() : peopleChanged(failure) ? peopleChangedWords() : t('studio:privacy.person.downloadFailed', 'The download could not be asked for. Try again.') });
    } finally {
      setAsking(false);
      await queryClient.invalidateQueries({ queryKey: PRIVACY_EXPORTS_QUERY_KEY });
    }
  }

  const answer = found?.answer ?? null;
  const picked = answer === null ? [] : answer.people.filter((one) => ticked.has(one.id)).map((one) => one.id);

  return (
    <div className="flex flex-col gap-3.5">
      <Card>
        <form
          role="search"
          className="flex flex-col gap-1.5"
          onSubmit={(event) => {
            event.preventDefault();
            if (typed.trim() !== '') void find(askedBy(typed.trim()));
          }}
        >
          <label htmlFor="privacy-person-q" className="text-body-sm font-bold text-fg">
            {t('studio:privacy.person.who', 'E-mail address or phone number')}
          </label>
          <p id="privacy-person-sub" className="text-caption text-fg-subtle">
            {t('studio:privacy.person.whoSub', 'Write a number with its country code, such as +43 660 1234567.')}
          </p>
          <div className="flex flex-wrap gap-2">
            <Input
              id="privacy-person-q"
              type="text"
              aria-describedby="privacy-person-sub"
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
            {done.since.length === 0 ? null : (
              <p className="mt-0.5 text-body-sm text-fg-muted" data-testid="privacy-since">
                {t('studio:privacy.person.since', 'Came to this address since, and was not touched: {people}.', { people: listed(done.since.map((one) => (one.app === null || one.label === null ? (one.name ?? noName()) : `${one.name ?? noName()} (${listOf({ app: one.app, label: one.label }, names)})`))) })}
              </p>
            )}
            {done.kept.length === 0 ? null : (
              <div className="mt-2 flex flex-col gap-1" data-testid="privacy-kept">
                <span className="text-micro uppercase text-fg-subtle">{t('studio:privacy.erase.staysLabel', 'What stays')}</span>
                <StaysList stays={done.kept} />
              </div>
            )}
          </div>
          <AuditLink />
        </section>
      )}

      {found !== null && answer?.unfinished === true ? (
        <Alert
          tone="warn"
          data-testid="privacy-unfinished"
          title={answer.stuck ? t('studio:privacy.person.stuck', 'An erasure here could not be finished') : t('studio:privacy.person.unfinished', 'An erasure here was cut short')}
          body={answer.stuck ? t('studio:privacy.person.stuckSub', 'Some of what was kept is still here, and Adminium has stopped trying by itself. Try again now. If it stops again, check that the file storage can be reached.') : t('studio:privacy.person.unfinishedSub', 'Some of what was kept is still here. Adminium goes on with it within a quarter of an hour, or now.')}
          action={
            <Button variant="outline" size="sm" loading={busy} onClick={() => void finish(found.asked)} className="font-bold max-sm:min-h-11" data-testid="privacy-finish">
              {t('studio:privacy.person.finish', 'Finish it now')}
            </Button>
          }
        />
      ) : null}

      {found === null || answer === null ? null : answer.people.length > 0 ? (
        <PeopleCard
          answer={answer}
          ticked={ticked}
          onTick={(id, on) => setTicked(new Set(on ? [...ticked, id] : [...ticked].filter((one) => one !== id)))}
          picked={picked.length}
          asking={asking}
          onDownload={() => void download(found.asked, picked)}
          onErase={() => setErasing({ asked: found.asked, people: picked })}
        />
      ) : answer.unfinished ? null : (
        <section role="status" className="flex flex-col items-center gap-2.5 rounded-lg border border-border bg-surface px-[var(--card-pad)] py-10 text-center shadow-card" data-testid="privacy-none">
          <div className="flex size-14 items-center justify-center rounded-lg bg-surface-3 text-fg-muted">
            <SearchX aria-hidden className="size-[26px]" />
          </div>
          <h2 className="text-[14px] font-bold text-fg">{'address' in found.asked ? t('studio:privacy.person.none', 'Nothing here for that address.') : t('studio:privacy.people.noneNumber', 'Nothing here for that number.')}</h2>
          {answer.looked.length === 0 ? null : (
            <p className="max-w-[44ch] text-body leading-[1.55] text-fg-muted" data-testid="privacy-looked">
              {t('studio:privacy.people.looked', 'Looked for {forms}, however it was written.', { forms: listed(answer.looked.map((one) => `\u2066${one}\u2069`)) })}
            </p>
          )}
          <p className="max-w-[36ch] text-body leading-[1.55] text-fg-muted">{t('studio:privacy.person.noneSub', 'Check the spelling, or try another address this person used.')}</p>
        </section>
      )}

      {managesStaff ? (
        <Suspense fallback={<Skeleton className="h-[120px] w-full" />}>
          <StaffPersonCardLazy />
        </Suspense>
      ) : null}

      <Downloads />

      <TextsLeftCard />

      {erasing !== null ? (
        <EraseDialog
          subject={erasing}
          onClose={() => setErasing(null)}
          onErased={async (result) => {
            setErasing(null);
            await show(result);
          }}
        />
      ) : null}
    </div>
  );
}

/**
 * Ticked to begin with: the only one there is, when they are certain. What
 * carries no name is nobody's to tick for them while anybody else is listed.
 */
function tickedAtFirst(people: readonly PersonLine[]): ReadonlySet<string> {
  const named = people.filter((one) => one.by !== 'child' && !isNameless(one));
  const [only] = named.length > 0 ? named : people.length === 1 ? people : [];
  return new Set(only !== undefined && named.length < 2 && !only.maybe ? [only.id] : []);
}

/** A line of what carries nobody's name. */
const isNameless = (person: PersonLine): boolean => person.by === 'address' || person.by === 'number';

/** What is said under somebody's name: how they are here, and the lists they are on. */
function subOf(person: PersonLine, names: AppNames | undefined): string {
  const lists = person.places.map((one) => listOf(one, names));
  switch (person.by) {
    case 'letters':
      return [t('studio:privacy.sharing.letters', 'Gets letters at this address'), ...lists].join(' · ');
    case 'child':
      return [t('studio:privacy.people.child', 'A child with no address'), linkWords(person.link), ...lists].join(' · ');
    case 'address':
    case 'number':
      return [
        t('studio:privacy.people.nobody', 'It may be anyone’s here'),
        ...(person.phoneEnds.length === 0 ? [] : [t('studio:privacy.people.phoneEnds', '{count, plural, one {Phone number ending in {ends}} other {Phone numbers ending in {ends}}}', { count: person.phoneEnds.length, ends: listed(person.phoneEnds.map((one) => `\u2066${one}\u2069`)) })]),
        ...lists,
      ].join(' · ');
    case 'own':
      return lists.join(' · ');
  }
}

/** How a child stands to the one who follows them, in a few words. */
function linkWords(link: PersonLine['link']): string {
  if (link === 'active') return t('studio:privacy.children.active', 'Linked now');
  return link === 'ended' ? t('studio:privacy.children.ended', 'No longer linked') : t('studio:privacy.children.waiting', 'Not confirmed yet');
}

const nameOf = (person: PersonLine): string => person.name ?? (person.by === 'address' ? t('studio:privacy.sharing.itself', 'No name on it') : person.by === 'number' ? t('studio:privacy.people.number', 'The number itself') : noName());

interface PeopleCardProps {
  answer: PeopleFound;
  ticked: ReadonlySet<string>;
  onTick: (id: string, on: boolean) => void;
  picked: number;
  asking: boolean;
  onDownload: () => void;
  onErase: () => void;
}

/** Everybody the address or the number may mean, each with a tick box, and what is done with the ticked. */
function PeopleCard({ answer, ticked, onTick, picked, asking, onDownload, onErase }: PeopleCardProps): ReactNode {
  return (
    <Card padded={false} className="overflow-hidden" data-testid="privacy-result">
      <section aria-labelledby="privacy-person-h">
        <div className="border-b border-border p-[var(--card-pad)]">
          <h2 id="privacy-person-h" className="text-section text-fg">
            {t('studio:privacy.people.heading', 'Who is meant?')}
          </h2>
          <p className="mt-0.5">
            <span dir="ltr" className="font-mono text-[12px] text-fg-muted [overflow-wrap:anywhere]">
              {answer.address}
            </span>
          </p>
          <p className="mt-1.5 text-body-sm text-fg-muted">{t('studio:privacy.people.sub', 'A download or an erasure takes the ticked ones alone. Everybody else stays as they are.')}</p>
        </div>
        <ul>
          {answer.people.map((person) => (
            <PersonRow key={person.id} person={person} ticked={ticked.has(person.id)} onTick={(on) => onTick(person.id, on)} />
          ))}
        </ul>
        {answer.more === 0 ? null : (
          <p className="border-b border-border px-[var(--card-pad)] py-2.5 text-body-sm text-fg-muted" data-testid="privacy-more">
            {t('studio:privacy.people.more', '{count, plural, one {# more is not shown.} other {# more are not shown.}} Search by the address of the one you mean.', { count: answer.more })}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3 p-[var(--card-pad)]">
          <Button variant="secondary" iconLeft={<Download />} loading={asking} disabled={picked === 0} onClick={onDownload} className="font-bold max-sm:min-h-11" data-testid="privacy-download">
            {t('studio:privacy.person.download', 'Download everything')}
          </Button>
          <span className="min-w-[140px] flex-1 text-caption text-fg-subtle" role="status">
            {picked === 0
              ? t('studio:privacy.people.tick', 'Tick who is meant first.')
              : picked === 1
                ? t('studio:privacy.person.downloadSub', 'A .zip of JSON and CSV files.')
                : t('studio:privacy.people.files', '{count, plural, one {# .zip file} other {# .zip files, one for each person}}', { count: picked })}
          </span>
          <Button variant="outline" iconLeft={<Trash2 />} disabled={picked === 0} onClick={onErase} className="border-danger font-bold text-danger hover:bg-danger-soft max-sm:min-h-11" data-testid="privacy-erase">
            {t('studio:privacy.person.erase', 'Erase…')}
          </Button>
        </div>
      </section>
    </Card>
  );
}

function PersonRow({ person, ticked, onTick }: { person: PersonLine; ticked: boolean; onTick: (on: boolean) => void }): ReactNode {
  const navigate = useNavigate();
  const ids = useId();
  // The do-not-email list is the e-mail screens' (`settings.manage`): no "Open" for a reader it would refuse.
  const bootstrap = useQuery(bootstrapQuery());
  const opensList = bootstrap.data !== undefined && holdsSystemAction(bootstrap.data, 'settings.manage');
  const names = useQuery(appNamesQuery()).data;
  const sub = subOf(person, names);
  return (
    <li className="border-b border-border" data-testid="privacy-person">
      <div className="flex items-start gap-3 px-[var(--card-pad)] py-[var(--row-py,13px)]">
        <Checkbox id={`${ids}-tick`} checked={ticked} onCheckedChange={(on) => onTick(on === true)} aria-describedby={`${ids}-sub`} className="relative mt-0.5 after:absolute after:-inset-[13px]" data-testid="privacy-person-tick" />
        <div className="min-w-0 flex-1">
          <label htmlFor={`${ids}-tick`} className="flex cursor-pointer flex-wrap items-center gap-x-2 gap-y-1 text-[length:var(--cell-fs,13px)] font-bold text-fg">
            <bdi className="[overflow-wrap:anywhere]">{nameOf(person)}</bdi>
            {person.maybe ? <Badge tone="warn">{t('studio:privacy.people.maybe', 'Maybe')}</Badge> : null}
          </label>
          <p id={`${ids}-sub`} className="text-caption text-fg-subtle [overflow-wrap:anywhere]">
            {person.maybe ? [t('studio:privacy.people.maybeSub', 'The number is written without its country: it may be another one'), sub].filter((one) => one !== '').join(' · ') : sub}
          </p>
          {person.holds === null ? (
            <p className="mt-1 text-caption text-fg-subtle">{t('studio:privacy.people.notCounted', 'Tick them and press Erase… to see what hangs on them. Nothing goes before you confirm it.')}</p>
          ) : (
            <ul className="mt-1.5">
              {person.holds.map((source, index) => {
                // A newer server's kind has no picture here.
                const Icon = (ICONS as Partial<Record<string, LucideIcon>>)[source.kind] ?? Contact;
                const label = sourceLabel(source, names);
                const count = countOf(source);
                return (
                  <li key={`${source.kind}-${String(index)}`} className="flex items-center gap-2.5 py-1 text-[length:var(--cell-fs,13px)]" data-testid="privacy-source">
                    <Icon aria-hidden className="size-4 shrink-0 text-fg-muted" />
                    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                      {label}
                      {source.unsure === true ? (
                        <span className="block text-caption text-fg-subtle" data-testid="privacy-source-unsure">
                          {t('studio:privacy.person.unsure', 'May be somebody else’s: look at them. They are in no download.')}
                          {(source.names ?? []).length === 0 ? null : ` ${listed((source.names ?? []).map((one) => `\u2068${one}\u2069`))}`}
                        </span>
                      ) : null}
                    </span>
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
          )}
        </div>
      </div>
    </li>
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
