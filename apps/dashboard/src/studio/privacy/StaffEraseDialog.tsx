// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "Erase Noa Lindqvist?" for a person with a staff account (comp
 * `Record Keeping.dc.html`, the erase and refusal dialogs), by their account.
 *
 *  - Opening it asks the server what the erasure would do
 *    (`POST /privacy/staff/erase/preview`). The lists are the server's.
 *  - While they can still sign in, the server refuses, and the dialog says
 *    their account must be off first: "Turn off account" for whoever may
 *    manage people here (`users.manage`), else who can. Once it is off, the
 *    dialog asks again.
 *  - Every other refusal is its own dialog, in plain words, with nothing
 *    erased: open work, a Super Admin, the asker themself, and a hold (the
 *    neutral sentence, never the hold's reason).
 *  - "Erase {name}" stays off until the preview is in and their sign-in name
 *    or address is typed again (never the name shown: two people can share
 *    one). The server checks it again.
 *  - Focus starts on the first thing to do, stays in the dialog, and Escape
 *    or Cancel closes it (not while the erasure runs).
 */
import { useQuery } from '@tanstack/react-query';
import { Archive, Ban, CircleCheck, Fingerprint, UserRoundCog, UserX } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { Alert, Button, Input, Modal, ModalBody, ModalFooter, ModalHeader, Skeleton } from '@adminium/ui';

import { ApiError } from '../../app/api.js';
import { t } from '../../i18n/t.js';
import { eraseStaffPerson, previewStaffErasure, turnOffStaffAccount, type StaffEraseResult, type StaffFound } from './privacyApi.js';
import { goesWords, isStaffAddress, lockedWords, staffAddressWords, staysWords } from './privacyWords.js';

/** Why the server would not erase them, as it says it (`details.reason`). */
export type StaffRefusal = 'STILL_ACTIVE' | 'OPEN_WORK' | 'RECORD_KEPT' | 'SUPER_ADMIN' | 'SELF';

const REFUSALS: readonly string[] = ['STILL_ACTIVE', 'OPEN_WORK', 'RECORD_KEPT', 'SUPER_ADMIN', 'SELF'];

/** The refusal a failure carries, if it is one of the erasure's own. */
export function staffRefusalOf(failure: unknown): StaffRefusal | null {
  if (!(failure instanceof ApiError) || (failure.status !== 409 && failure.status !== 403)) return null;
  const reason = (failure.details as { reason?: unknown } | null | undefined)?.reason;
  return typeof reason === 'string' && REFUSALS.includes(reason) ? (reason as StaffRefusal) : null;
}

/** Their sign-in name, else their address: what is typed to confirm. */
export function staffIdentifier(person: Pick<StaffFound, 'signInName' | 'email'>): string {
  return person.signInName ?? person.email ?? '';
}

/** The typed confirmation: their sign-in name or address, in any case, spaces around it or not. */
export function staffConfirmMatches(typed: string, person: Pick<StaffFound, 'signInName' | 'email'>): boolean {
  const want = staffIdentifier(person).trim().toLowerCase();
  return want !== '' && typed.trim().toLowerCase() === want;
}

/** The refusal's title and words. A hold says only the neutral sentence. */
export function refusalWords(reason: Exclude<StaffRefusal, 'STILL_ACTIVE'>, name: string): { title: string; body: string } {
  switch (reason) {
    case 'OPEN_WORK':
      return {
        title: t('studio:privacy.staff.refuse.openTitle', 'Can’t erase {name} yet', { name }),
        body: t('studio:privacy.staff.refuse.open', 'Something open still names them: leave waiting for a decision, leave still to come, or a cover that hasn’t ended. Close or end it, then try again.'),
      };
    case 'RECORD_KEPT':
      return { title: t('studio:privacy.staff.refuse.title', 'Can’t erase {name}', { name }), body: t('studio:privacy.staff.refuse.kept', 'This record can’t be deleted right now.') };
    case 'SUPER_ADMIN':
      return { title: t('studio:privacy.staff.refuse.title', 'Can’t erase {name}', { name }), body: t('studio:privacy.staff.refuse.superAdmin', 'A Super Admin is never erased. Take the role away first, on Roles.') };
    case 'SELF':
      return { title: t('studio:privacy.staff.refuse.selfTitle', 'You can’t erase yourself'), body: t('studio:privacy.staff.refuse.self', 'Ask someone else who manages privacy here to do it.') };
  }
}

/** Why the preview could not be had, when it is no refusal of the erasure's own. */
function previewFailureWords(failure: unknown): string {
  if (failure instanceof ApiError && failure.status === 503) return lockedWords();
  if (isStaffAddress(failure)) return staffAddressWords();
  if (failure instanceof ApiError && failure.status === 404) return t('studio:privacy.staff.gone', 'That account isn’t here any more.');
  return t('studio:privacy.erase.previewFailed', 'What an erasure would do could not be worked out. Close this and try again.');
}

/** A sentence with the pseudonym in it, the pseudonym set in mono and read left to right. */
export function Pseudonymed({ text, pseudonym }: { text: string; pseudonym: string }): ReactNode {
  const parts = text.split(pseudonym);
  return (
    <>
      {parts.map((part, index) => (
        <span key={index}>
          {part}
          {index < parts.length - 1 ? (
            <bdi dir="ltr" className="font-mono font-semibold">
              {pseudonym}
            </bdi>
          ) : null}
        </span>
      ))}
    </>
  );
}

const H3 = 'text-[13px] font-extrabold text-fg';
const LIST = 'flex flex-col overflow-hidden rounded-[12px] border border-border';
const ROW = 'flex items-center gap-2.5 border-b border-border px-3 py-[9px] text-[12.5px] last:border-b-0';

export function StaffEraseDialog({
  person,
  mayTurnOff,
  opensHolds,
  onClose,
  onErased,
  onHolds,
}: {
  person: StaffFound;
  /** They may turn an account off (`users.manage`). */
  mayTurnOff: boolean;
  /** They may open Record keeping's holds. */
  opensHolds: boolean;
  onClose: () => void;
  onErased: (result: StaffEraseResult) => Promise<void>;
  onHolds: () => void;
}): ReactNode {
  const confirmId = useId();
  const whyId = useId();
  const previewKey = useId();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [turningOff, setTurningOff] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Not cached: each opening asks again (an erasure or a hold in another tab changes the answer).
  const preview = useQuery({ queryKey: ['privacy', 'staff-erase-preview', previewKey], queryFn: () => previewStaffErasure(person.id), gcTime: 0, retry: false });
  const refusal = preview.isError ? staffRefusalOf(preview.error) : null;
  const name = person.name;
  const close = (): void => {
    if (!busy) onClose();
  };

  async function turnOff(): Promise<void> {
    setTurningOff(true);
    setError(null);
    try {
      await turnOffStaffAccount(person.id);
      await preview.refetch();
    } catch {
      setError(t('studio:privacy.staff.turnOffFailed', 'Their account could not be turned off. Try again.'));
    } finally {
      setTurningOff(false);
    }
  }

  // A refusal other than the account: its own dialog, nothing erased.
  if (refusal !== null && refusal !== 'STILL_ACTIVE') {
    const words = refusalWords(refusal, name);
    return (
      <Modal open size="md" role="alertdialog" className="max-w-[480px] rounded-xl" onOpenChange={(open) => !open && close()}>
        <ModalHeader tone="neutral" icon={<Ban />} title={words.title} subtitle={words.body} closeLabel={t('studio:privacy.erase.cancel', 'Cancel')} />
        <ModalBody className="py-3" data-testid="staff-refused" data-reason={refusal}>
          <p className="text-[12.5px] leading-[1.5] text-fg-muted">
            {refusal === 'RECORD_KEPT' ? t('studio:privacy.staff.refuse.liftFirst', 'Lift the hold first, if the advice allows it. Nothing has been erased.') : t('studio:privacy.staff.refuse.nothing', 'Nothing has been erased.')}
          </p>
        </ModalBody>
        <ModalFooter className="flex-wrap gap-2">
          {refusal === 'RECORD_KEPT' && opensHolds ? (
            <Button variant="secondary" onClick={onHolds} className="max-sm:min-h-11" data-testid="staff-go-holds">
              {t('studio:privacy.staff.goHolds', 'Go to holds')}
            </Button>
          ) : null}
          <Button autoFocus onClick={onClose} className="max-sm:min-h-11">
            {t('studio:privacy.staff.close', 'Close')}
          </Button>
        </ModalFooter>
      </Modal>
    );
  }

  const off = preview.data !== undefined;
  const accountOn = refusal === 'STILL_ACTIVE';
  const ready = off && staffConfirmMatches(typed, person);
  const identifier = staffIdentifier(person);
  const why = accountOn
    ? t('studio:privacy.staff.offFirst', 'Turn their account off first.')
    : person.signInName !== null
      ? t('studio:privacy.staff.typeSignIn', 'Type their sign-in name to confirm.')
      : t('studio:privacy.staff.typeAddress', 'Type their address to confirm.');

  async function erase(): Promise<void> {
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      await onErased(await eraseStaffPerson(person.id, typed));
    } catch (failure) {
      setBusy(false);
      const again = staffRefusalOf(failure);
      setError(
        failure instanceof ApiError && failure.status === 409 && again === null
          ? t('studio:privacy.staff.mismatch', 'That isn’t their sign-in name or address. Type it again.')
          : again !== null && again !== 'STILL_ACTIVE'
            ? refusalWords(again, name).body
            : failure instanceof ApiError && failure.status === 503
              ? lockedWords()
              : t('studio:privacy.erase.failed', 'The erasure did not finish. Erase again to finish it: what was already done stays done.'),
      );
    }
  }

  const goes = preview.data?.goes ?? [];
  const stays = preview.data?.stays ?? [];
  const left = preview.data?.left ?? [];

  return (
    <Modal open size="lg" className="max-w-[580px] rounded-xl" onOpenChange={(open) => !open && close()}>
      <ModalHeader
        tone="danger"
        icon={<UserX />}
        title={t('studio:privacy.staff.title', 'Erase {name}?', { name })}
        subtitle={
          <>
            {identifier === '' ? null : (
              <>
                <span dir="ltr" className="font-mono text-[12px] [overflow-wrap:anywhere]">
                  {identifier}
                </span>
                {' · '}
              </>
            )}
            {t('studio:privacy.staff.undone', 'This can’t be undone.')}
          </>
        }
        closeLabel={t('studio:privacy.erase.cancel', 'Cancel')}
        className="border-b border-border"
      />
      <ModalBody className="flex flex-col gap-[18px] py-4">
        {preview.isError && refusal === null ? <Alert tone="danger" title={previewFailureWords(preview.error)} data-testid="staff-preview-failed" /> : null}

        {accountOn || off ? (
          <div className={`flex flex-wrap items-start gap-2.5 rounded-[12px] px-3.5 py-3 ${accountOn ? 'bg-warn-soft' : 'bg-pos-soft'}`} data-testid="staff-account">
            {accountOn ? <UserRoundCog aria-hidden className="mt-px size-[17px] shrink-0 text-warn" /> : <CircleCheck aria-hidden className="mt-px size-[17px] shrink-0 text-pos" />}
            <div className="min-w-[220px] flex-1">
              <p className="text-[13px] font-bold text-fg">{accountOn ? t('studio:privacy.staff.accountOn', '{name} still has a staff account', { name }) : t('studio:privacy.staff.accountOff', 'Staff account is off')}</p>
              <p className="mt-0.5 text-[12px] leading-[1.5] text-fg-muted">
                {accountOn
                  ? mayTurnOff
                    ? t('studio:privacy.staff.accountOnBody', 'It must be off before we can erase them.')
                    : t('studio:privacy.staff.accountOnAsk', 'It must be off before we can erase them. Whoever manages people here can turn it off.')
                  : t('studio:privacy.staff.accountOffBody', 'They can’t sign in. The account is emptied with the rest; the activity log keeps its entries under the new name.')}
              </p>
            </div>
            {accountOn && mayTurnOff ? (
              <Button variant="secondary" autoFocus loading={turningOff} onClick={() => void turnOff()} className="whitespace-nowrap max-sm:min-h-11" data-testid="staff-turn-off">
                {t('studio:privacy.staff.turnOff', 'Turn off account')}
              </Button>
            ) : null}
          </div>
        ) : null}

        {preview.isPending ? (
          <div className="flex flex-col gap-2" aria-busy="true">
            <span className="sr-only">{t('studio:privacy.erase.loading', 'Working out what goes…')}</span>
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : null}

        {preview.data === undefined ? null : (
          <>
            <section aria-labelledby={`${previewKey}-a`} className="flex flex-col gap-2" data-testid="staff-goes">
              <h3 id={`${previewKey}-a`} className={H3}>
                {t('studio:privacy.staff.willEmpty', 'What will be emptied')}
              </h3>
              <ul className={LIST}>
                {goes.map((item, index) => (
                  <li key={`${item.kind}-${item.table ?? ''}-${String(index)}`} className={ROW}>
                    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{goesWords(item)}</span>
                    <span className="shrink-0 text-[11.5px] text-fg-subtle">{t('studio:privacy.staff.emptied', 'Emptied')}</span>
                  </li>
                ))}
                <li className={ROW}>
                  <span className="min-w-0 flex-1">{t('studio:privacy.staff.accountRow', 'Their staff account: password, two-step sign-in, sessions, settings and notifications')}</span>
                  <span className="shrink-0 text-[11.5px] text-fg-subtle">{t('studio:privacy.staff.emptied', 'Emptied')}</span>
                </li>
              </ul>
            </section>
            <section aria-labelledby={`${previewKey}-b`} className="flex flex-col gap-2" data-testid="staff-stays">
              <h3 id={`${previewKey}-b`} className={H3}>
                {t('studio:privacy.staff.whatStays', 'What stays because the law keeps it')}
              </h3>
              {stays.length === 0 ? (
                <p className="text-[12.5px] text-fg-muted">{t('studio:privacy.staff.nothingStays', 'Nothing of theirs is kept by law.')}</p>
              ) : (
                <ul className={LIST}>
                  {stays.map((item, index) => {
                    const words = staysWords(item);
                    return (
                      <li key={`${item.kind}-${item.table ?? ''}-${String(index)}`} className={`${ROW} flex-wrap items-start`}>
                        <Archive aria-hidden className="mt-0.5 size-3.5 shrink-0 text-fg-muted" />
                        <span className="min-w-[160px] flex-1 font-bold">{words.line}</span>
                        {words.kept === null ? null : <span className="text-[12px] text-fg-muted">{words.kept}</span>}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
            {left.length === 0 ? null : (
              <div className="flex flex-col gap-1" data-testid="staff-left">
                <span className="text-micro uppercase text-warn">{t('studio:privacy.erase.leftLabel', 'Left as it is')}</span>
                <p className="text-body-sm text-fg-muted">{t('studio:privacy.erase.leftSub', 'These columns can’t be emptied, so what they hold stays:')}</p>
                <ul className="flex flex-col gap-1 text-body-sm">
                  {left.map((one) => (
                    <li key={`${one.connectionId}-${one.table}-${one.column}`}>
                      <span dir="ltr" className="font-mono text-[12px]">
                        {one.table}.{one.column}
                      </span>{' '}
                      <span className="text-fg-muted">{t('studio:privacy.erase.leftRows', '{count, plural, one {# row} other {# rows}}', { count: one.rows })}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex items-start gap-2.5 rounded-[12px] border border-border bg-surface-2 px-3.5 py-3" data-testid="staff-pseudonym">
              <Fingerprint aria-hidden className="mt-px size-[17px] shrink-0 text-fg-muted" />
              <p className="text-[12.5px] leading-[1.55] [text-wrap:pretty]">
                <Pseudonymed text={t('studio:privacy.staff.pseudonym', 'In the activity log, {name}’s name becomes {pseudonym}. It is the same in every entry, so the history still adds up.', { name, pseudonym: preview.data.pseudonym })} pseudonym={preview.data.pseudonym} />
              </p>
            </div>
          </>
        )}

        <div className="flex flex-col gap-1.5">
          <label htmlFor={confirmId} className="text-[12.5px] font-bold text-fg">
            {person.signInName !== null ? t('studio:privacy.staff.confirmSignIn', 'Type their sign-in name to confirm') : t('studio:privacy.staff.confirmAddress', 'Type their address to confirm')}
            {identifier === '' ? null : (
              <>
                {' '}
                <span dir="ltr" className="font-mono font-semibold text-danger">
                  {identifier}
                </span>
              </>
            )}
          </label>
          <Input
            id={confirmId}
            autoFocus={!accountOn}
            dir="ltr"
            mono
            autoComplete="off"
            spellCheck={false}
            value={typed}
            disabled={busy || !off}
            aria-describedby={ready ? undefined : whyId}
            onChange={(event) => setTyped(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                void erase();
              }
            }}
            className="bg-surface-2 text-[13px] max-sm:min-h-11"
            data-testid="staff-confirm"
          />
        </div>
        {error === null ? null : <Alert tone="danger" title={error} data-testid="staff-erase-error" />}
      </ModalBody>
      <ModalFooter className="flex-wrap items-center gap-2">
        {ready ? null : (
          <p id={whyId} className="me-auto text-[12px] text-fg-muted" data-testid="staff-why">
            {why}
          </p>
        )}
        <Button variant="secondary" onClick={onClose} disabled={busy} className="max-sm:min-h-11">
          {t('studio:privacy.erase.cancel', 'Cancel')}
        </Button>
        <Button variant="destructive" iconLeft={<UserX />} disabled={!ready} loading={busy} aria-describedby={ready ? undefined : whyId} onClick={() => void erase()} className="max-sm:min-h-11" data-testid="staff-erase">
          {t('studio:privacy.staff.erase', 'Erase {name}', { name })}
        </Button>
      </ModalFooter>
    </Modal>
  );
}
