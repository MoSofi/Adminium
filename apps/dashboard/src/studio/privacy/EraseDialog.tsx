// SPDX-License-Identifier: MIT
/**
 * "Erase everything about this person?" (comp 7b): what goes, what stays,
 * what is left as it is, and one thing typed again to confirm.
 *
 *  - Opening it asks the server what an erasure would do
 *    (`POST /privacy/erase/preview`): the lists are the server's, counted.
 *  - It is about the people ticked on the list, and names them. "Erase for
 *    good" stays off until the preview is in and what it asks for is typed
 *    (`confirm`): the name of the one ticked among several, else the address
 *    or the number they were found by.
 *  - The erasure (`POST /privacy/erase`) sends the typed text as `confirm`;
 *    the server checks it again and answers 409 without repeating it.
 *  - Focus starts in the confirm field, stays in the dialog, and Escape or
 *    Cancel closes it (not while the erasure runs).
 *
 * Nothing here logs or stores the address or number: it is the one typed
 * to find them, shown back under the title and nowhere else.
 */
import { useQuery } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { Alert, Button, Input, Modal, ModalBody, ModalFooter, ModalHeader, Skeleton } from '@adminium/ui';

import { ApiError } from '../../app/api.js';
import { getI18nInstance, t } from '../../i18n/t.js';
import { appNamesQuery, erasePeople, previewErasure, type Asked, type EraseResult, type StaysItem } from './privacyApi.js';
import { confirmMatches, deskLeftWords, elsewhereWords, goesWords, heldStayWords, isStaffAddress, listed, lockedWords, nameMatches, peopleChanged, peopleChangedWords, phoneConfirmMatches, staffAddressWords, staysWords } from './privacyWords.js';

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

/** What stays, a line each: how many packs and cards, and what may be theirs elsewhere, are one sentence each. */
export function StaysList({ stays: all }: { stays: StaysItem[] }): ReactNode {
  const held = heldStayWords(all);
  const names = useQuery(appNamesQuery()).data;
  const elsewhere = (['other-address', 'other-number'] as const).map((kind) => elsewhereWords(all, kind, names)).filter((one) => one !== null);
  const stays = all.filter((item) => item.kind !== 'other-address' && item.kind !== 'other-number' && (held === null || item.kind !== 'held-values'));
  return (
    <ul className="flex flex-col gap-1.5 text-body text-fg-muted">
      {elsewhere.map((line) => (
        <li key={line} data-testid="stays-elsewhere">
          <Numbered text={line} />
        </li>
      ))}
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
  );
}

/** Who is erased: the people ticked, and what they were found by. */
export interface EraseSubject {
  asked: Asked;
  people: string[];
}

/** Why the preview could not be had, in words of its own. */
function previewFailureWords(failure: unknown): string {
  if (failure instanceof ApiError && failure.status === 503) return lockedWords();
  if (isStaffAddress(failure)) return staffAddressWords();
  if (peopleChanged(failure)) return peopleChangedWords();
  return t('studio:privacy.erase.previewFailed', 'What an erasure would do could not be worked out. Close this and try again.');
}

/** What was typed is not what was asked for. */
function mismatchWords(by: 'name' | 'address' | 'phone'): string {
  if (by === 'phone') return t('studio:privacy.erase.phoneMismatch', 'That isn’t the same number. Type it again.');
  return by === 'name' ? t('studio:privacy.erase.nameMismatch', 'That isn’t the same name. Type it again.') : t('studio:privacy.erase.mismatch', 'That isn’t the same address. Type it again.');
}

export function EraseDialog({ subject, onClose, onErased }: { subject: EraseSubject; onClose: () => void; onErased: (result: EraseResult) => Promise<void> }): ReactNode {
  const confirmId = useId();
  const previewKey = useId();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { asked, people } = subject;
  const shown = 'address' in asked ? asked.address : asked.phone;
  // Not cached: each opening asks again (an erasure in another tab changes the answer).
  const preview = useQuery({ queryKey: ['privacy', 'erase-preview', previewKey], queryFn: () => previewErasure(asked, people), gcTime: 0, retry: false });
  const by = preview.data?.confirm ?? ('address' in asked ? 'address' : 'phone');
  const names = preview.data?.names ?? [];
  const ready = preview.data !== undefined && (by === 'name' ? nameMatches(typed, names[0] ?? '') : by === 'phone' ? phoneConfirmMatches(typed, shown) : confirmMatches(typed, shown));

  async function erase(): Promise<void> {
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      await onErased(await erasePeople(asked, people, typed));
    } catch (failure) {
      setBusy(false);
      setError(
        peopleChanged(failure)
          ? peopleChangedWords()
          : failure instanceof ApiError && failure.status === 409
            ? mismatchWords(by)
            : failure instanceof ApiError && failure.status === 503
              ? lockedWords()
              : t('studio:privacy.erase.failedGoesOn', 'The erasure did not finish. Erase again to finish it: what was already done stays done, and Adminium goes on by itself within a quarter of an hour.'),
      );
    }
  }

  const goes = preview.data?.goes ?? [];
  const left = preview.data?.left ?? [];
  const running = preview.data?.running ?? [];
  const desk = deskLeftWords(preview.data?.desk);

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
        title={people.length > 1 ? t('studio:privacy.erase.titleMany', '{count, plural, one {Erase everything about # person?} other {Erase everything about these # people?}}', { count: people.length }) : t('studio:privacy.erase.title', 'Erase everything about this person?')}
        subtitle={
          <>
            {names.length === 0 ? null : <bdi className="block text-body-sm font-semibold text-fg [overflow-wrap:anywhere]">{listed(names)}</bdi>}
            <span dir="ltr" className="font-mono text-[12px] text-fg-muted [overflow-wrap:anywhere]">
              {shown}
            </span>
          </>
        }
        closeLabel={t('studio:privacy.erase.cancel', 'Cancel')}
        className="border-b border-border"
      />
      <ModalBody className="flex flex-col gap-3.5 py-5">
        {preview.isError ? (
          <Alert tone="danger" title={previewFailureWords(preview.error)} data-testid="erase-preview-failed" />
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
            </div>
            <div className="flex flex-col gap-1" data-testid="erase-stays">
              <span className={`${MICRO} text-fg-subtle`}>{t('studio:privacy.erase.staysLabel', 'What stays')}</span>
              <StaysList stays={preview.data.stays} />
            </div>
            {(preview.data.sharedNumbers ?? []).length === 0 ? null : (
              <Alert
                tone="warn"
                data-testid="erase-shared-numbers"
                title={t('studio:privacy.erase.sharedTitle', 'A number of theirs is also on someone else’s row')}
                body={t('studio:privacy.erase.sharedBody', '{numbers}: a shared or passed-on line. Only their own text records go. The texts and conversations of the number with the other person stay.', { numbers: (preview.data.sharedNumbers ?? []).join(', ') })}
              />
            )}
            {running.length === 0 ? null : (
              <Alert
                tone="warn"
                data-testid="erase-running"
                title={t('studio:privacy.erase.runningTitle', 'Something of theirs still runs')}
                body={t('studio:privacy.erase.runningBody', '{list}. An erasure ends none of it: it goes on without a name. End it in the app first.', {
                  list: listed(running.map((one) => t('studio:privacy.erase.runningItem', '{label} ({count})', { label: one.label, count: one.count }))),
                })}
              />
            )}
            {desk.length === 0 ? null : (
              <Alert tone="warn" data-testid="erase-desk" title={t('studio:privacy.erase.desk.title', 'Look at the help desk first')}>
                <ul className="flex list-disc flex-col gap-1 ps-4">
                  {desk.map((line) => (
                    <li key={line} className="[overflow-wrap:anywhere]">
                      {line}
                    </li>
                  ))}
                </ul>
              </Alert>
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
            {by === 'phone' ? t('studio:privacy.erase.confirmPhone', 'Type the number to confirm') : by === 'name' ? t('studio:privacy.erase.confirmPersonName', 'Type the name to confirm') : t('studio:privacy.erase.confirm', 'Type the address to confirm')}
          </label>
          <Input
            id={confirmId}
            autoFocus
            type={by === 'phone' ? 'tel' : 'text'}
            inputMode={by === 'phone' ? 'tel' : undefined}
            dir={by === 'name' ? 'auto' : 'ltr'}
            mono={by !== 'name'}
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
