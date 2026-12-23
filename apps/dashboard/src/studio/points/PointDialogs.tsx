// SPDX-License-Identifier: MIT
/**
 * The two dialogs of a point to check.
 *
 *  - Mark as checked: who checked it, on which day, and a note. It names the
 *    rev that was read; when an update changed the point meanwhile the page
 *    reads it again and the dialog says so.
 *  - Suggest it for everybody: the wording is typed here and shown as the
 *    public issue it becomes. The button is a plain link to GitHub, opened by
 *    the person's own browser: nothing is sent from here.
 */
import { useMutation } from '@tanstack/react-query';
import { ArrowUpRight, Globe } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Alert, Button, DateInput, FormDialog, FormDialogBody, FormDialogFooter, FormDialogHeader, FormField, Input, Select, Textarea, buttonVariants, cn } from '@adminium/ui';
import { LOCALES } from '@adminium/i18n';

import { t } from '../../i18n/t.js';
import { languageName } from '../legal/LegalEditor.js';
import { locale } from '../payments/paymentsWords.js';
import { markPoint, type InstallPoints, type PointView } from './pointsApi.js';
import { failureWords, isChanged } from './pointsWords.js';
import { SUGGESTION_URL_MAX, suggestionText, suggestionUrl } from './suggestion.js';

/** Today where the person is, as a date field writes it. */
function today(): string {
  const now = new Date();
  return `${String(now.getFullYear())}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function MarkDialog({ install, point, onClose, onDone, onChanged }: { install: InstallPoints; point: PointView; onClose: () => void; onDone: () => Promise<void>; onChanged: () => Promise<void> }): ReactNode {
  const [name, setName] = useState('');
  const [day, setDay] = useState(today);
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const noName = name.trim() === '';
  const badDay = day === '' || day > today();
  const mark = useMutation({
    mutationFn: () => markPoint(install.installId, point.key, { rev: point.rev, checkedBy: name.trim(), checkedOn: day, ...(note.trim() === '' ? {} : { note: note.trim() }) }),
    onSuccess: onDone,
    onError: async (error) => {
      if (isChanged(error)) await onChanged();
    },
  });
  return (
    <FormDialog open onOpenChange={(open) => (open ? undefined : onClose())} width={440}>
      <form
        className="flex min-h-0 flex-col"
        data-testid="point-mark-dialog"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          setTried(true);
          if (!noName && !badDay && !mark.isPending) mark.mutate();
        }}
      >
        <FormDialogHeader title={t('studio:points.mark', 'Mark as checked')} subtitle={point.title} closeLabel={t('studio:points.close', 'Close')} />
        <FormDialogBody className="flex flex-col gap-3.5">
          <FormField label={t('studio:points.dialog.name', 'Checked by')} required helper={t('studio:points.dialog.nameHelp', 'The lawyer or tax adviser, or whoever looked into it.')} error={tried && noName ? t('studio:points.dialog.nameMissing', 'Say who checked it.') : undefined}>
            <Input value={name} maxLength={200} onChange={(event) => setName(event.target.value)} />
          </FormField>
          <FormField label={t('studio:points.dialog.day', 'On')} required error={tried && badDay ? t('studio:points.dialog.dayBad', 'Choose a day up to today.') : undefined}>
            <DateInput value={day} max={today()} onChange={(event) => setDay(event.target.value)} className="max-w-[220px]" />
          </FormField>
          <FormField label={t('studio:points.dialog.note', 'Note (optional)')} helper={t('studio:points.dialog.noteHelp', 'What they said, or where their answer is.')}>
            <Textarea value={note} maxLength={2000} rows={3} onChange={(event) => setNote(event.target.value)} />
          </FormField>
          {mark.isError ? <Alert tone="danger" role="alert" title={failureWords(mark.error)} /> : null}
        </FormDialogBody>
        <FormDialogFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('studio:points.cancel', 'Cancel')}
          </Button>
          <Button type="submit" loading={mark.isPending} data-testid="point-mark-submit">
            {t('studio:points.mark', 'Mark as checked')}
          </Button>
        </FormDialogFooter>
      </form>
    </FormDialog>
  );
}

export function SuggestDialog({ install, repository, point, onClose }: { install: InstallPoints; repository: string; point: PointView; onClose: () => void }): ReactNode {
  const [wording, setWording] = useState('');
  const [language, setLanguage] = useState(() => LOCALES.find((one) => one.tag === locale())?.tag ?? 'en-US');
  const said = { app: install.key, version: install.version, point: point.key, language, wording };
  const url = suggestionUrl(repository, said);
  const tooLong = url !== null && url.length > SUGGESTION_URL_MAX;
  const ready = url !== null && wording.trim() !== '' && !tooLong;
  return (
    <FormDialog open onOpenChange={(open) => (open ? undefined : onClose())} width={560}>
      <div className="flex min-h-0 flex-col" data-testid="point-suggest-dialog">
        <FormDialogHeader title={t('studio:points.suggest', 'Suggest it for everybody')} subtitle={point.title} closeLabel={t('studio:points.close', 'Close')} />
        <FormDialogBody className="flex flex-col gap-3.5">
          <p className="flex items-start gap-2 rounded-[10px] bg-info-soft px-3 py-2.5 text-[12.5px] leading-[1.5] text-fg">
            <Globe className="mt-0.5 size-[15px] shrink-0 text-info" aria-hidden="true" />
            <span>
              {t('studio:points.dialog.public', 'This opens a public issue on GitHub, which anybody can read. You need a GitHub account, and you send it there yourself. Leave out your business and your customers.')}{' '}
              <bdi className="font-mono text-[11.5px]">{repository.replace('https://', '')}</bdi>
            </span>
          </p>
          <FormField label={t('studio:points.dialog.wording', 'Your wording')} error={tooLong ? t('studio:points.dialog.tooLong', 'This is too long for a link. Shorten it, or finish it on GitHub.') : undefined}>
            <Textarea value={wording} rows={5} onChange={(event) => setWording(event.target.value)} />
          </FormField>
          <FormField label={t('studio:points.dialog.language', 'Its language')}>
            <Select value={language} onChange={(event) => setLanguage(event.target.value as typeof language)} wrapperClassName="max-w-[260px]">
              {LOCALES.map(({ tag }) => (
                <option key={tag} value={tag}>
                  {languageName(tag, locale())}
                </option>
              ))}
            </Select>
          </FormField>
          <div className="flex flex-col gap-1">
            <span id="point-suggest-text" className="text-[12px] font-bold text-fg">
              {t('studio:points.dialog.preview', 'What the issue will say')}
            </span>
            <pre aria-labelledby="point-suggest-text" dir="ltr" className="max-h-[180px] overflow-auto whitespace-pre-wrap break-words rounded-[10px] border border-border bg-surface-2 px-3 py-2.5 font-mono text-[11.5px] leading-[1.55] text-fg" data-testid="point-suggest-preview">
              {suggestionText(said)}
            </pre>
          </div>
        </FormDialogBody>
        <FormDialogFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('studio:points.cancel', 'Cancel')}
          </Button>
          {ready ? (
            <a href={url} target="_blank" rel="noopener noreferrer" className={cn(buttonVariants({ variant: 'primary' }), 'gap-[7px]')} onClick={onClose} data-testid="point-suggest-open">
              {t('studio:points.dialog.open', 'Open on GitHub')}
              <ArrowUpRight aria-hidden="true" className="size-[15px] rtl:-scale-x-100" />
            </a>
          ) : (
            <Button type="button" disabled data-testid="point-suggest-open">
              {t('studio:points.dialog.open', 'Open on GitHub')}
            </Button>
          )}
        </FormDialogFooter>
      </div>
    </FormDialog>
  );
}
