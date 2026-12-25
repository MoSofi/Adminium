// SPDX-License-Identifier: MIT
/**
 * "Erase everything about this person?" (comp 7b): what goes, what stays,
 * what is left as it is, and the address typed again to confirm.
 *
 *  - Opening it asks the server what an erasure would do
 *    (`POST /privacy/erase/preview`): the lists are the server's, counted.
 *  - "Erase for good" stays off until the preview is in and the typed
 *    address is the person's (any case, spaces around it or not).
 *  - The erasure (`POST /privacy/erase`) sends the typed text as `confirm`;
 *    the server checks it again and answers 409 without repeating it.
 *  - A person known only by phone goes the same way, by their number
 *    (`POST /privacy/phone/erase/preview`, `POST /privacy/phone/erase`): the
 *    same lists, the shared-line warning, and the number typed again.
 *  - Focus starts in the confirm field, stays in the dialog, and Escape or
 *    Cancel closes it (not while the erasure runs).
 *
 * Nothing here logs or stores the address or number: it is the one the
 * person typed to find them, shown back under the title and nowhere else.
 */
import { useQuery } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { Alert, Button, Input, Modal, ModalBody, ModalFooter, ModalHeader, Skeleton } from '@adminium/ui';

import { ApiError } from '../../app/api.js';
import { getI18nInstance, t } from '../../i18n/t.js';
import { eraseChild, erasePerson, erasePhonePerson, previewChildErasure, previewErasure, previewPhoneErasure, type EraseResult, type GuardedChild, type NamedPerson } from './privacyApi.js';
import { confirmMatches, goesWords, heldStayWords, isStaffAddress, lockedWords, nameOf, othersWords, phoneConfirmMatches, staffAddressWords, staysWords } from './privacyWords.js';

/** Digits in mono, the words around them as they are (the comp's counts). */
function Numbered({ text }: { text: string }): ReactNode {
  const parts = text.split(/(\p{Nd}[\p{Nd},.\u066b\u066c\s]*)/u);
  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <span key={index} className="font-mono font-semibold">
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </>
  );
}

/** The comp's one-line list ("1 contact, 3 form answers, …"), joined as the reader's language joins a list. */
function JoinedList({ items }: { items: string[] }): ReactNode {
  const language = getI18nInstance()?.language ?? 'en-US';
  const parts = new Intl.ListFormat(language, { style: 'long', type: 'unit' }).formatToParts(items.map((_, index) => `\ue000${String(index)}\ue000`));
  return (
    <>
      {parts.map((part, index) => {
        const at = /^\ue000(\d+)\ue000$/.exec(part.value);
        return at === null ? <span key={index}>{part.value}</span> : <Numbered key={index} text={items[Number(at[1])]!} />;
      })}
    </>
  );
}

const MICRO = 'text-micro uppercase';

/** Who is erased: the person found by their address, someone known only by a phone number, a child found under their guardian's address, or one of several who share an address. */
export type EraseSubject = { kind: 'address'; address: string; itself?: boolean; others?: NamedPerson[] } | { kind: 'phone'; phone: string } | { kind: 'child'; address: string; child: GuardedChild } | { kind: 'sharing'; address: string; child: NamedPerson };

/** Why the preview could not be had, in words of its own. */
function previewFailureWords(failure: unknown, byPhone: boolean): string {
  if (failure instanceof ApiError && failure.status === 503) return lockedWords();
  if (isStaffAddress(failure)) return staffAddressWords();
  if (byPhone && failure instanceof ApiError && failure.status === 422) return t('studio:privacy.phone.notNumber', 'That isn’t a phone number that can be read. Write it with its country code.');
  if (byPhone && failure instanceof ApiError && failure.status === 404) return t('studio:privacy.phone.eraseUnavailable', 'Erasing by phone number isn’t available on this server.');
  return t('studio:privacy.erase.previewFailed', 'What an erasure would do could not be worked out. Close this and try again.');
}

export function EraseDialog({ subject, onClose, onErased }: { subject: EraseSubject; onClose: () => void; onErased: (result: EraseResult) => Promise<void> }): ReactNode {
  const confirmId = useId();
  const previewKey = useId();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const byPhone = subject.kind === 'phone';
  const byName = subject.kind === 'child' || subject.kind === 'sharing';
  // A child, or one of several, is typed by name; one with none on file by the key the server knows them by.
  const shown = subject.kind === 'phone' ? subject.phone : subject.kind === 'address' ? subject.address : (subject.child.name ?? subject.child.key);
  // Not cached: each opening asks again (an erasure in another tab changes the answer).
  const preview = useQuery({
    queryKey: ['privacy', 'erase-preview', previewKey],
    queryFn: () => (subject.kind === 'phone' ? previewPhoneErasure(subject.phone) : subject.kind === 'address' ? previewErasure(subject.address, subject.itself) : previewChildErasure(subject.address, subject.child)),
    gcTime: 0,
    retry: false,
  });
  // By phone, the preview gives back only the mask: the number is matched against the one typed to open this.
  const ready = preview.data !== undefined && (subject.kind === 'phone' ? phoneConfirmMatches(typed, subject.phone) : confirmMatches(typed, byName ? shown : preview.data.address));

  async function erase(): Promise<void> {
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      await onErased(subject.kind === 'phone' ? await erasePhonePerson(subject.phone, typed) : subject.kind === 'address' ? await erasePerson(subject.address, typed, subject.itself) : await eraseChild(subject.address, subject.child, typed));
    } catch (failure) {
      setBusy(false);
      setError(
        failure instanceof ApiError && failure.status === 409
          ? byPhone
            ? t('studio:privacy.erase.phoneMismatch', 'That isn’t the same number. Type it again.')
            : byName
              ? t('studio:privacy.erase.nameMismatch', 'That isn’t the same name. Type it again.')
              : t('studio:privacy.erase.mismatch', 'That isn’t the same address. Type it again.')
          : failure instanceof ApiError && failure.status === 503
            ? lockedWords()
            : t('studio:privacy.erase.failedGoesOn', 'The erasure did not finish. Erase again to finish it: what was already done stays done, and Adminium goes on by itself within a quarter of an hour.'),
      );
    }
  }

  const goes = preview.data?.goes ?? [];
  const held = heldStayWords(preview.data?.stays ?? []);
  const stays = (preview.data?.stays ?? []).filter((item) => held === null || item.kind !== 'held-values');
  const others = subject.kind === 'address' ? (subject.others ?? []) : [];
  // Nobody can type a name that isn’t there: the record's number, and the label says so.
  const unnamed = (subject.kind === 'child' || subject.kind === 'sharing') && subject.child.name === null;
  const left = preview.data?.left ?? [];

  return (
    <Modal
      open
      size="md"
      className="max-w-[480px] rounded-xl"
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <ModalHeader
        tone="danger"
        icon={<Trash2 />}
        title={t('studio:privacy.erase.title', 'Erase everything about this person?')}
        subtitle={
          byName ? (
            <bdi className="text-body-sm font-semibold text-fg [overflow-wrap:anywhere]">{subject.kind === 'child' || subject.kind === 'sharing' ? nameOf(subject.child) : shown}</bdi>
          ) : (
            <span dir="ltr" className="font-mono text-[12px] text-fg-muted [overflow-wrap:anywhere]">
              {shown}
            </span>
          )
        }
        closeLabel={t('studio:privacy.erase.cancel', 'Cancel')}
        className="border-b border-border"
      />
      <ModalBody className="flex flex-col gap-3.5 py-5">
        {preview.isError ? (
          <Alert tone="danger" title={previewFailureWords(preview.error, byPhone)} data-testid="erase-preview-failed" />
        ) : preview.data === undefined ? (
          <div className="flex flex-col gap-2" aria-busy="true">
            <span className="sr-only">{t('studio:privacy.erase.loading', 'Working out what goes…')}</span>
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-1" data-testid="erase-goes">
              <span className={`${MICRO} text-danger`}>{t('studio:privacy.erase.goesLabel', 'What goes')}</span>
              <p className="text-body">
                {goes.length === 0 ? t('studio:privacy.erase.nothingGoes', 'Nothing in the apps’ tables or the mail: only what is listed under What stays.') : <JoinedList items={goes.map(goesWords)} />}
              </p>
              {preview.data.signsInAs === undefined ? null : (
                <p className="text-body-sm text-fg-muted" data-testid="erase-signs-in-as">
                  {t('studio:privacy.person.signsInAs', 'They sign in as {address}. What is kept under that address is included.', { address: `\u2068${preview.data.signsInAs}\u2069` })}
                </p>
              )}
            </div>
            <div className="flex flex-col gap-1" data-testid="erase-stays">
              <span className={`${MICRO} text-fg-subtle`}>{t('studio:privacy.erase.staysLabel', 'What stays')}</span>
              <ul className="flex flex-col gap-1.5 text-body text-fg-muted">
                {others.length === 0 ? null : <li data-testid="erase-others">{othersWords(others)}</li>}
                {held === null ? null : (
                  <li>
                    <Numbered text={held.line} />
                    <span className="text-fg-subtle"> {held.kept}</span>
                  </li>
                )}
                {stays.map((item, index) => {
                  const words = staysWords(item);
                  return (
                    <li key={`${item.kind}-${item.table ?? ''}-${String(index)}`}>
                      <Numbered text={words.line} />
                      {words.kept === null ? null : <span className="text-fg-subtle"> {words.kept}</span>}
                    </li>
                  );
                })}
              </ul>
            </div>
            {(preview.data.sharedNumbers ?? []).length === 0 ? null : (
              <Alert
                tone="warn"
                data-testid="erase-shared-numbers"
                title={t('studio:privacy.erase.sharedTitle', 'A number of theirs is also on someone else’s row')}
                body={t('studio:privacy.erase.sharedBody', '{numbers}: a shared or passed-on line. Only their own text records go. The texts and conversations of the number with the other person stay.', { numbers: (preview.data.sharedNumbers ?? []).join(', ') })}
              />
            )}
            {left.length === 0 ? null : (
              <div className="flex flex-col gap-1" data-testid="erase-left">
                <span className={`${MICRO} text-warn`}>{t('studio:privacy.erase.leftLabel', 'Left as it is')}</span>
                <p className="text-body-sm text-fg-muted">{t('studio:privacy.erase.leftSub', 'These columns can’t be emptied, so what they hold stays:')}</p>
                <ul className="flex flex-col gap-1 text-body-sm">
                  {left.map((one) => (
                    <li key={`${one.connectionId}-${one.table}-${one.column}`}>
                      <span dir="ltr" className="font-mono text-[12px]">
                        {one.table}.{one.column}
                      </span>{' '}
                      <span className="text-fg-muted">
                        <Numbered text={t('studio:privacy.erase.leftRows', '{count, plural, one {# row} other {# rows}}', { count: one.rows })} />
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
        <div className="flex flex-col gap-1.5">
          <label htmlFor={confirmId} className="text-body-sm font-bold text-fg">
            {byPhone ? t('studio:privacy.erase.confirmPhone', 'Type the number to confirm') : unnamed ? t('studio:privacy.erase.confirmRecord', 'Type {key} to confirm: the number of their record', { key: shown }) : subject.kind === 'sharing' ? t('studio:privacy.erase.confirmPersonName', 'Type the name to confirm') : byName ? t('studio:privacy.erase.confirmName', 'Type the child’s name to confirm') : t('studio:privacy.erase.confirm', 'Type the address to confirm')}
          </label>
          <Input
            id={confirmId}
            autoFocus
            type={byPhone ? 'tel' : 'text'}
            inputMode={byPhone ? 'tel' : undefined}
            dir={byName ? 'auto' : 'ltr'}
            mono={!byName}
            autoComplete="off"
            spellCheck={false}
            value={typed}
            disabled={busy}
            onChange={(event) => setTyped(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                void erase();
              }
            }}
            className="bg-surface-2 text-[12.5px] max-sm:min-h-11"
            data-testid="erase-confirm"
          />
        </div>
        {error === null ? null : <Alert tone="danger" title={error} />}
      </ModalBody>
      <ModalFooter className="flex-wrap gap-2.5">
        <Button variant="secondary" onClick={onClose} disabled={busy} className="max-sm:min-h-11">
          {t('studio:privacy.erase.cancel', 'Cancel')}
        </Button>
        <Button variant="destructive" disabled={!ready} loading={busy} onClick={() => void erase()} className="max-sm:min-h-11" data-testid="erase-for-good">
          {t('studio:privacy.erase.eraseForGood', 'Erase for good')}
        </Button>
      </ModalFooter>
    </Modal>
  );
}
