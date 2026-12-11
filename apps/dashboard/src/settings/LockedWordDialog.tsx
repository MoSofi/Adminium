// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Legal words: the legal kit's words in one of this server's languages.
 *
 * In a language the kit ships (its eight), every word is locked: the banner
 * says so and no row takes input. In another language, each word may be written
 * once, for every app that uses it: the dialog shows the kit's English as the
 * model and one checked language beside it, says why the word is locked, and
 * keeps Save off until the person types the server's sentence (case, spaces and
 * a last full stop aside). The server compares it again and keeps it in the
 * audit log. Fill with AI never writes these, and Export for Adminium never
 * offers them.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Lock, Scale, ShieldCheck } from 'lucide-react';
import { useId, useMemo, useState, type ReactNode } from 'react';
import { Badge, Button, Card, CardBody, CardHeader, IconTile, Input, Modal, ModalBody, ModalFooter, ModalHeader, Select, Textarea, cn } from '@adminium/ui';

import { fetchLockedWords, KIT_LEGAL_SCOPE, putLockedWord, type LocaleManifestEntry, type LockedWord, type LockedWords } from '../api/i18n.js';
import { t } from '../i18n/t.js';
import { useAppToasts } from '../pages/toasts.js';
import { sentenceMatches } from '../studio/privacy/tracking/trackingModel.js';

const SHOWN = 25;
/** A word longer than this is written in a box of several lines. */
const LONG_WORD = 80;

/** The words a row is searched by: its id, the English and the word in the language. */
function matches(word: LockedWord, q: string): boolean {
  const needle = q.trim().toLowerCase();
  if (needle === '') return true;
  return [word.key, word.english, word.value ?? ''].some((text) => text.toLowerCase().includes(needle));
}

function WriteDialog(props: { word: LockedWord; data: LockedWords; entry: LocaleManifestEntry; onClose: () => void; onSaved: () => void }): ReactNode {
  const { word, data, entry } = props;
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
    mutationFn: () => putLockedWord({ scope: KIT_LEGAL_SCOPE, locale: entry.locale, key: word.key, value: value.trim(), sentence: typed }),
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
    <Modal open onOpenChange={(open) => (open || save.isPending ? undefined : props.onClose())} size="md">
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

function WordRow({ word, entry, onWrite }: { word: LockedWord; entry: LocaleManifestEntry; onWrite: (() => void) | null }): ReactNode {
  return (
    <li className="flex flex-col gap-1.5 border-t border-border py-3" data-testid="locked-word-row">
      <div className="flex flex-wrap items-center gap-2">
        <code className="text-body-sm text-fg-muted">{word.key}</code>
        <Badge tone="neutral">
          <Lock aria-hidden className="size-3" />
          {t('settings.translations.legal.lockedChip', 'Locked · legal kit')}
        </Badge>
      </div>
      <p lang="en" dir="ltr" className="text-body-sm text-fg-muted">
        {word.english}
      </p>
      {word.value === null ? (
        <p className="text-body-sm italic text-fg-muted">{t('settings.translations.legal.unwritten', 'Not written yet: customers read the English.')}</p>
      ) : (
        <p lang={entry.intlTag} dir={entry.dir} className="text-body-sm text-fg">
          {word.value}
        </p>
      )}
      {onWrite === null ? null : (
        <div>
          <Button size="sm" variant="secondary" onClick={onWrite}>
            {word.value === null ? t('settings.translations.legal.write', 'Write it…') : t('settings.translations.legal.change', 'Change it…')}
          </Button>
        </div>
      )}
    </li>
  );
}

export function LegalWords({ locales }: { locales: LocaleManifestEntry[] }): ReactNode {
  const queryClient = useQueryClient();
  const offered = locales.filter((entry) => entry.tag !== 'en-US');
  const [locale, setLocale] = useState<string>(offered.find((entry) => !entry.builtin)?.locale ?? offered[0]?.locale ?? '');
  const [q, setQ] = useState('');
  const [shown, setShown] = useState(SHOWN);
  const [writing, setWriting] = useState<string | null>(null);
  const entry = offered.find((one) => one.locale === locale);

  const words = useQuery({
    queryKey: ['i18n', 'locked', KIT_LEGAL_SCOPE, locale],
    queryFn: () => fetchLockedWords(KIT_LEGAL_SCOPE, locale),
    enabled: entry !== undefined,
  });
  const data = words.data;
  const found = useMemo(() => (data?.words ?? []).filter((word) => matches(word, q)), [data, q]);
  if (entry === undefined) return null;
  const locked = data !== undefined && data.sentence === null;
  const word = writing === null ? undefined : data?.words.find((one) => one.key === writing);

  return (
    <Card data-testid="legal-words">
      <CardHeader className="flex items-center gap-3">
        <IconTile tone="warn" size="md" icon={<Scale />} />
        <div className="flex flex-col">
          <h3 className="text-section text-fg">{t('settings.translations.legal.heading', 'Legal words')}</h3>
          <p className="text-body-sm text-fg-muted">{t('settings.translations.legal.help', 'The legal kit’s words, locked in its 8 languages. In another language, written once for every app.')}</p>
        </div>
      </CardHeader>
      <CardBody className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-body-sm text-fg">
            {t('settings.translations.localeLabel', 'Language')}
            <Select
              value={locale}
              onChange={(event) => {
                setLocale(event.target.value);
                setShown(SHOWN);
              }}
            >
              {offered.map((one) => (
                <option key={one.locale} value={one.locale}>
                  {one.native}
                </option>
              ))}
            </Select>
          </label>
          <label className="flex min-w-[220px] flex-1 flex-col gap-1 text-body-sm text-fg">
            {t('settings.translations.searchLabel', 'Search')}
            <Input value={q} onChange={(event) => setQ(event.target.value)} placeholder={t('settings.translations.legal.searchPlaceholder', 'English, the word, or its id')} />
          </label>
        </div>
        {locked ? (
          <div role="note" className="flex items-start gap-2.5 rounded-[12px] border border-info/25 bg-info-soft px-3.5 py-3 text-body-sm text-fg" data-testid="legal-words-locked">
            <Lock aria-hidden className="mt-px size-4 shrink-0 text-info" />
            <p>
              <strong>{t('settings.translations.legal.lockedIn', 'Locked in {language}.', { language: data.language.name })}</strong>{' '}
              {t('settings.translations.legal.lockedWhy', 'These are the legal kit’s words, checked for each of its 8 languages. They can’t be changed here; a legal-kit release changes them, and the apps read them from the kit.')}
            </p>
          </div>
        ) : null}
        {words.isLoading ? <p className="text-body-sm text-fg-muted">{t('settings.translations.loading', 'Loading strings…')}</p> : null}
        <p className="text-body-sm text-fg-muted">{t('settings.translations.legal.count', '{n, plural, one {# word} other {# words}}', { n: found.length })}</p>
        <ul aria-label={t('settings.translations.legal.listLabel', 'Legal words in {language}', { language: entry.native })}>
          {found.slice(0, shown).map((one) => (
            <WordRow key={one.key} word={one} entry={entry} onWrite={one.shipped ? null : () => setWriting(one.key)} />
          ))}
        </ul>
        {found.length > shown ? (
          <div>
            <Button size="sm" variant="ghost" onClick={() => setShown(shown + SHOWN)}>
              {t('settings.translations.legal.more', 'Show more')}
            </Button>
          </div>
        ) : null}
      </CardBody>
      {word !== undefined && data !== undefined ? (
        <WriteDialog
          word={word}
          data={data}
          entry={entry}
          onClose={() => setWriting(null)}
          onSaved={() => {
            setWriting(null);
            void queryClient.invalidateQueries({ queryKey: ['i18n', 'locked'] });
          }}
        />
      ) : null}
    </Card>
  );
}
