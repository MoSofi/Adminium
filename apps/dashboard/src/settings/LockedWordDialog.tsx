// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The locked-word dialog: a locked word written in a language its package does
 * not ship it in.
 *
 * In a language the legal kit ships (its eight), every word is locked and
 * nobody writes it. In another language, each word may be written once, for
 * every app that uses it: the dialog shows the kit's English as the model and
 * one checked language beside it, says why the word is locked, and keeps Save
 * off until the person types the server's sentence (case, spaces and a last
 * full stop aside). The server compares it again and keeps it in the audit
 * log. Fill with AI never writes these, and Export for Adminium never offers
 * them. Studio › Translations opens it from a locked word's "Write it…".
 */
import { useMutation } from '@tanstack/react-query';
import { Check, Copy, Scale, ShieldCheck } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { Button, Input, Modal, ModalBody, ModalFooter, ModalHeader, Textarea, cn } from '@adminium/ui';

import { KIT_LEGAL_SCOPE, putLockedWord, type LockedWord, type LockedWords } from '../api/i18n.js';
import { t } from '../i18n/t.js';
import { useAppToasts } from '../pages/toasts.js';
import { sentenceMatches } from '../studio/privacy/tracking/trackingModel.js';

/** A word longer than this is written in a box of several lines. */
const LONG_WORD = 80;

/** The language a locked word is written in. */
export interface LockedLanguage {
  /** The store's id: `pl_PL`. */
  locale: string;
  /** For the field's `lang`. */
  intlTag: string;
  dir: 'ltr' | 'rtl';
}

export function LockedWordDialog(props: { word: LockedWord; data: LockedWords; entry: LockedLanguage; scope?: string; onClose: () => void; onSaved: () => void }): ReactNode {
  const { word, data, entry } = props;
  const scope = props.scope ?? KIT_LEGAL_SCOPE;
  const toasts = useAppToasts();
  const [value, setValue] = useState(word.value ?? '');
  const [typed, setTyped] = useState('');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fieldId = useId();
  const sentenceId = useId();
  const statusId = useId();
  const sentence = data.sentence ?? '';
  const said = sentenceMatches(typed, sentence);
  const name = data.language.name;

  const save = useMutation({
    mutationFn: () => putLockedWord({ scope, locale: entry.locale, key: word.key, value: value.trim(), sentence: typed }),
    onSuccess: () => {
      toasts.push({ variant: 'success', title: t('settings.translations.legal.saved', 'Locked word saved') });
      props.onSaved();
    },
    // The server's message is written for the person: shown as it is.
    onError: (err: unknown) => setError(err instanceof Error ? err.message : String(err)),
  });

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(sentence);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  const Field = word.english.length > LONG_WORD ? Textarea : Input;
  const term = 'text-micro uppercase text-fg-subtle';
  return (
    <Modal open onOpenChange={(open) => (open || save.isPending ? undefined : props.onClose())} size="md" className="leading-[normal]">
      <ModalHeader
        icon={<Scale />}
        tone="warn"
        title={t('settings.translations.legal.writeTitle', 'Write a locked word in {language}', { language: name })}
        subtitle={`${t('settings.translations.legal.wording', 'Legal wording')} · ${word.key}`}
        closeLabel={t('settings.translations.legal.cancel', 'Cancel')}
      />
      <ModalBody className="flex flex-col gap-3.5" data-testid="locked-word-dialog">
        <p className="text-body-sm text-fg">
          {t(
            'settings.translations.legal.why',
            'This is the law’s wording. The legal kit ships it checked in 8 languages; {language} isn’t one of them, so you write it once and say you answer for it.',
            { language: name },
          )}
        </p>
        <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-2 rounded-[12px] border border-border bg-surface-2 px-4 py-3 text-body-sm">
          <dt className={term}>{t('settings.translations.legal.english', 'English')}</dt>
          <dd lang="en" dir="ltr" className="text-fg">
            {word.english} <span className="font-semibold text-fg-muted">· {t('settings.translations.legal.model', 'the model to follow')}</span>
          </dd>
          {word.checked === null ? null : (
            <>
              <dt className={term}>{word.checked.name}</dt>
              <dd lang={word.checked.tag} className="text-fg">
                {word.checked.value} <span className="font-semibold text-fg-muted">· {t('settings.translations.legal.checked', 'checked')}</span>
              </dd>
            </>
          )}
          <dt className={term}>{t('settings.translations.legal.whyLocked', 'Why locked')}</dt>
          <dd className="text-fg">{t('settings.translations.legal.whyLockedText', 'What a business must tell its customers, in words checked against the law.')}</dd>
        </dl>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={fieldId} className="text-body-sm font-bold text-fg">
            {name}
          </label>
          <Field id={fieldId} lang={entry.intlTag} dir={entry.dir} value={value} onChange={(event: { target: { value: string } }) => setValue(event.target.value)} data-testid="locked-word-value" />
        </div>
        <div role="note" className="flex items-start gap-2.5 rounded-[12px] border border-border bg-surface-2 px-3.5 py-3 text-body-sm text-fg">
          <ShieldCheck aria-hidden className="mt-px size-4 shrink-0 text-fg-muted" />
          <p>{t('settings.translations.legal.never', 'Fill with AI never writes locked words, and Export for Adminium never offers them.')}</p>
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor={sentenceId} className="text-body-sm font-bold text-fg">
            {t('settings.translations.legal.type', 'Type this sentence to confirm')}
          </label>
          <div className="flex items-start gap-2 rounded-[10px] border border-dashed border-border-strong bg-surface-2 px-3 py-2.5">
            <p className="min-w-0 flex-1 select-all text-body-sm font-semibold leading-normal text-fg" data-testid="locked-word-sentence">
              {sentence}
            </p>
            <button
              type="button"
              onClick={() => void copy()}
              aria-label={t('settings.translations.legal.copy', 'Copy the sentence')}
              className="grid size-[34px] shrink-0 place-items-center rounded-[9px] border border-border-strong bg-surface text-fg-muted"
            >
              {copied ? <Check aria-hidden className="size-[15px] text-pos" /> : <Copy aria-hidden className="size-[15px]" />}
            </button>
          </div>
          <Input id={sentenceId} value={typed} autoComplete="off" spellCheck={false} aria-describedby={statusId} onChange={(event) => setTyped(event.target.value)} data-testid="locked-word-typed" />
          <p id={statusId} aria-live="polite" className={cn('flex items-center gap-1.5 text-[12px] font-semibold', said ? 'text-pos' : 'text-fg-muted')}>
            {said ? <Check aria-hidden className="size-3.5" /> : null}
            {said ? t('settings.translations.legal.matches', 'Matches. Save is on.') : t('settings.translations.legal.notYet', 'Not matching yet. Save stays off until it does.')}
          </p>
        </div>
        {error === null ? null : (
          <p role="alert" className="text-body-sm text-danger">
            {error}
          </p>
        )}
      </ModalBody>
      <ModalFooter className="flex flex-wrap items-center gap-2.5">
        <span className="min-w-[200px] flex-1 text-[12px] text-fg-muted">
          {t('settings.translations.legal.audit', 'Saved in the audit log with your name, the time, the sentence and the words.')}
        </span>
        <Button variant="secondary" size="sm" disabled={save.isPending} onClick={props.onClose}>
          {t('settings.translations.legal.cancel', 'Cancel')}
        </Button>
        <Button size="sm" disabled={!said || value.trim() === ''} loading={save.isPending} onClick={() => save.mutate()} data-testid="locked-word-save">
          {t('settings.translations.legal.save', 'Save the locked word')}
        </Button>
      </ModalFooter>
    </Modal>
  );
}
