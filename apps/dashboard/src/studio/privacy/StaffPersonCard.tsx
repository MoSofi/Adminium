// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Privacy → "A person's data": someone with a staff account, found by name or
 * sign-in name (comp `Record Keeping.dc.html`, "Erase a person…" and its
 * finder). Shown only to whoever manages privacy for the whole server; its
 * own chunk.
 *
 *  - Find (`GET /privacy/staff?q=`): each account found, with whether they
 *    can still sign in, their account is off, or they were erased.
 *  - "Download everything" queues the same .zip as for anybody, by their
 *    account; it shows under Downloads.
 *  - "Erase…" opens the staff erase dialog (`StaffEraseDialog.tsx`). Once it
 *    is done, the "Erased" line says the name they now read as, with the way
 *    to the audit log, and the account is listed as erased.
 *
 * What is typed goes to the server in the one request and is held in this
 * card's state alone: never the page's address, a query key or a log line.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { CircleCheckBig, Download, Search, Trash2, UserSearch } from 'lucide-react';
import { useId, useRef, useState, type ReactNode } from 'react';
import { Alert, Button, Card, Input } from '@adminium/ui';

import { ApiError } from '../../app/api.js';
import { bootstrapQuery, holdsSystemAction } from '../../app/bootstrap.js';
import { getI18nInstance, t } from '../../i18n/t.js';
import { useAppToasts } from '../../pages/toasts.js';
import { AuditLink } from './AuditLink.js';
import { findStaff, PRIVACY_EXPORTS_QUERY_KEY, requestStaffExport, type StaffFound } from './privacyApi.js';
import { isStaffAddress, lockedWords, staffAddressWords } from './privacyWords.js';
import { Pseudonymed, staffIdentifier, StaffEraseDialog } from './StaffEraseDialog.js';

/** Where a found account stands, in words. */
export function staffStatusWords(person: Pick<StaffFound, 'status' | 'erased'>): string {
  if (person.erased) return t('studio:privacy.staff.status.erased', 'Erased');
  switch (person.status) {
    case 'active':
      return t('studio:privacy.staff.status.active', 'Can still sign in');
    case 'invited':
      return t('studio:privacy.staff.status.invited', 'Invited, not signed in yet');
    case 'sample':
      return t('studio:privacy.staff.status.sample', 'A sample person');
    default:
      return t('studio:privacy.staff.status.off', 'Account off');
  }
}

function initialsOf(name: string): string {
  const language = getI18nInstance()?.language ?? 'en-US';
  const words = name.trim().split(/\s+/u).filter((word) => word !== '');
  if (words.length === 0) return '';
  const letters = words.length === 1 ? [...words[0]!].slice(0, 1) : [words[0]!, words.at(-1)!].map((word) => [...word][0] ?? '');
  return letters.join('').toLocaleUpperCase(language);
}

export function StaffPersonCard(): ReactNode {
  const ids = useId();
  const toasts = useAppToasts();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const bootstrap = useQuery(bootstrapQuery());
  const mayTurnOff = bootstrap.data !== undefined && holdsSystemAction(bootstrap.data, 'users.manage');
  const opensHolds = bootstrap.data !== undefined && (holdsSystemAction(bootstrap.data, 'privacy.manage') || holdsSystemAction(bootstrap.data, 'privacy.records'));
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<StaffFound[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [erasing, setErasing] = useState<StaffFound | null>(null);
  const [done, setDone] = useState<{ name: string; pseudonym: string; filesFailed: number } | null>(null);
  const doneRef = useRef<HTMLElement>(null);

  async function find(): Promise<void> {
    if (typed.trim() === '') return;
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      setFound(await findStaff(typed.trim()));
    } catch (failure) {
      setFound(null);
      setError(
        failure instanceof ApiError && failure.status === 503
          ? lockedWords()
          : isStaffAddress(failure)
            ? staffAddressWords()
            : t('studio:privacy.person.findFailed', 'The search did not finish. Try again.'),
      );
    } finally {
      setBusy(false);
    }
  }

  async function download(person: StaffFound): Promise<void> {
    setAsking(person.id);
    try {
      await requestStaffExport(person.id);
      await queryClient.invalidateQueries({ queryKey: PRIVACY_EXPORTS_QUERY_KEY });
      toasts.push({ variant: 'success', title: t('studio:privacy.person.downloadQueued', 'The download is being made. It shows under Downloads when it’s ready.') });
    } catch (failure) {
      toasts.push({ variant: 'error', title: isStaffAddress(failure) ? staffAddressWords() : t('studio:privacy.person.downloadFailed', 'The download could not be asked for. Try again.') });
    } finally {
      setAsking(null);
    }
  }

  return (
    <Card data-testid="privacy-staff">
      <section aria-labelledby={`${ids}-h`} className="flex flex-col gap-3">
        <form
          role="search"
          className="flex flex-col gap-1.5"
          onSubmit={(event) => {
            event.preventDefault();
            void find();
          }}
        >
          <label id={`${ids}-h`} htmlFor={`${ids}-q`} className="flex items-center gap-2 text-body-sm font-bold text-fg">
            <UserSearch aria-hidden className="size-4 shrink-0 text-fg-muted" />
            {t('studio:privacy.staff.q', 'Someone with a staff account')}
          </label>
          <p id={`${ids}-sub`} className="text-caption text-fg-subtle">
            {t('studio:privacy.staff.sub', 'Find them by name or sign-in name. Their account must be off before they can be erased; what the law keeps stays until its period ends.')}
          </p>
          <div className="flex flex-wrap gap-2">
            <Input
              id={`${ids}-q`}
              autoComplete="off"
              spellCheck={false}
              value={typed}
              aria-describedby={`${ids}-sub`}
              onChange={(event) => setTyped(event.target.value)}
              className="min-w-[200px] flex-1 bg-surface-2 text-[12.5px] max-sm:min-h-11"
              data-testid="privacy-staff-q"
            />
            <Button type="submit" iconLeft={<Search />} loading={busy} disabled={typed.trim() === ''} className="max-sm:min-h-11" data-testid="privacy-staff-find">
              {t('studio:privacy.person.find', 'Find')}
            </Button>
          </div>
        </form>

        {error === null ? null : <Alert tone="danger" title={error} />}

        {done === null ? null : (
          <section ref={doneRef} tabIndex={-1} role="status" className="flex flex-wrap items-center gap-3 rounded-lg border border-pos/30 bg-pos-soft px-4 py-3.5 outline-none" data-testid="privacy-staff-erased">
            <CircleCheckBig aria-hidden className="size-[18px] shrink-0 text-pos" />
            <div className="min-w-[200px] flex-1">
              <p className="text-body font-bold text-fg">{t('studio:privacy.person.done', 'Erased. Saved in the audit log.')}</p>
              <p className="mt-0.5 text-body-sm text-fg-muted">
                <Pseudonymed text={t('studio:privacy.staff.nowReads', '{name} now reads as {pseudonym} in the activity log.', { name: done.name, pseudonym: done.pseudonym })} pseudonym={done.pseudonym} />
              </p>
              {done.filesFailed > 0 ? (
                <p className="mt-0.5 text-body-sm text-fg-muted">
                  {t('studio:privacy.person.filesFailed', '{count, plural, one {# file could not be deleted from storage. Erase again to try it once more.} other {# files could not be deleted from storage. Erase again to try them once more.}}', { count: done.filesFailed })}
                </p>
              ) : null}
            </div>
            <AuditLink />
          </section>
        )}

        {found === null ? null : found.length === 0 ? (
          <p role="status" className="text-body-sm text-fg-muted" data-testid="privacy-staff-none">
            {t('studio:privacy.staff.none', 'Nobody with a staff account matches that. Try their sign-in name.')}
          </p>
        ) : (
          <ul aria-label={t('studio:privacy.staff.list', 'Staff accounts found')} className="flex flex-col gap-1">
            {found.map((person) => {
              const identifier = staffIdentifier(person);
              return (
                <li key={person.id} className="flex flex-wrap items-center gap-2.5 rounded-[10px] border border-border px-2.5 py-2" data-testid="privacy-staff-row">
                  <span aria-hidden className="flex size-[30px] shrink-0 items-center justify-center rounded-lg bg-surface-3 text-[11px] font-bold">
                    {initialsOf(person.name)}
                  </span>
                  <span className="min-w-[140px] flex-1">
                    <span className="block text-[13px] font-bold [overflow-wrap:anywhere]">{person.name}</span>
                    <span className="block text-[11.5px] text-fg-subtle">
                      {identifier === '' ? null : (
                        <>
                          <bdi dir="ltr" className="font-mono">
                            {identifier}
                          </bdi>
                          {' · '}
                        </>
                      )}
                      <span data-testid="privacy-staff-status">{staffStatusWords(person)}</span>
                    </span>
                  </span>
                  {person.erased ? null : (
                    <>
                      <Button
                        variant="secondary"
                        size="sm"
                        iconLeft={<Download />}
                        loading={asking === person.id}
                        onClick={() => void download(person)}
                        aria-label={t('studio:privacy.staff.downloadLabel', 'Download everything of {name}', { name: person.name })}
                        className="font-bold max-sm:min-h-11"
                        data-testid="privacy-staff-download"
                      >
                        {t('studio:privacy.person.download', 'Download everything')}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        iconLeft={<Trash2 />}
                        onClick={() => setErasing(person)}
                        aria-label={t('studio:privacy.staff.eraseLabel', 'Erase {name}…', { name: person.name })}
                        className="border-danger font-bold text-danger hover:bg-danger-soft max-sm:min-h-11"
                        data-testid="privacy-staff-erase"
                      >
                        {t('studio:privacy.person.erase', 'Erase…')}
                      </Button>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {erasing === null ? null : (
        <StaffEraseDialog
          person={erasing}
          mayTurnOff={mayTurnOff}
          opensHolds={opensHolds}
          onClose={() => setErasing(null)}
          onHolds={() => void navigate({ to: '/studio/privacy/records', search: { tab: 'holds' } as never })}
          onErased={async (result) => {
            const person = erasing;
            setErasing(null);
            setDone({ name: person.name, pseudonym: result.pseudonym, filesFailed: result.filesFailed });
            setFound((list) => list?.map((one) => (one.id === person.id ? { ...one, name: result.pseudonym, signInName: null, email: null, status: 'suspended', erased: true } : one)) ?? null);
            // Their downloads went with them.
            await queryClient.invalidateQueries({ queryKey: PRIVACY_EXPORTS_QUERY_KEY });
            requestAnimationFrame(() => doneRef.current?.focus());
          }}
        />
      )}
    </Card>
  );
}
