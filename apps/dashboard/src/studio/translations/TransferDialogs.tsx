// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Export, Import and Copy from…, in the place's one dialog anatomy: what it
 * reads, what it writes, the counts, Cancel and the deed.
 *
 * - Export writes one package's words in one language to a file (format 2),
 *   from the matrix (any package) or a package's own page;
 * - Import reads such a file into the core's words: a package's words go back
 *   to its author, and come back with its next version;
 * - Copy from… gives a language the core's words another language has and it
 *   has not, keeping an edit unless told to replace it.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Copy, Download, Upload } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { Button, Checkbox, Modal, ModalBody, ModalFooter, ModalHeader, Select } from '@adminium/ui';

import { copyWordsFrom, exportWords, importWords, type PackageLanguage, type PackagesMatrix, type WordsFile } from '../../api/i18n.js';
import { resyncOverrides } from '../../i18n/setup.js';
import { t } from '../../i18n/t.js';
import { useAppToasts } from '../../pages/toasts.js';
import { SOURCE_TAG } from './atoms.js';

const FIELD = 'flex flex-col gap-1.5 text-[12.5px] font-bold text-fg';
const NOTE = 'text-[12px] leading-[1.5] text-fg-muted';

/** Saves a reply as a file in the person's downloads. */
function saveFile(name: string, data: unknown): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

/** One package's words in one language, saved as a file. */
export async function exportToFile(language: PackageLanguage, scope: string, install?: string): Promise<void> {
  const file = await exportWords(language.locale, scope === 'workspace' ? undefined : scope, install);
  const key = file.package?.key ?? scope.replace(/[^a-z0-9-]+/gi, '-');
  saveFile(`${key}.${language.tag}.json`, file);
}

export function ExportDialog({ matrix, scope: fixed, onClose }: { matrix: PackagesMatrix; scope?: string; onClose: () => void }): ReactNode {
  const toasts = useAppToasts();
  const packages = matrix.groups.flatMap((group) => group.packages).filter((row) => row.status === 'ok' && row.scope !== null);
  const languages = matrix.languages.filter((one) => one.tag !== SOURCE_TAG);
  const [scope, setScope] = useState(fixed ?? packages[0]?.scope ?? 'workspace');
  const [tag, setTag] = useState(languages[0]?.tag ?? '');
  const packageId = useId();
  const languageId = useId();
  const language = languages.find((one) => one.tag === tag);
  const run = useMutation({
    mutationFn: () => (language === undefined ? Promise.resolve() : exportToFile(language, scope)),
    onSuccess: () => {
      toasts.push({ variant: 'success', title: t('studio:translations.transfer.exported', 'The file was saved') });
      onClose();
    },
  });
  return (
    <Modal open onOpenChange={(open) => (open || run.isPending ? undefined : onClose())} size="md" className="leading-[normal]">
      <ModalHeader
        icon={<Download />}
        title={t('studio:translations.transfer.exportTitle', 'Export words')}
        subtitle={t('studio:translations.transfer.exportSub', 'One package in one language, as a file a translator can work in.')}
        closeLabel={t('studio:translations.cancel', 'Cancel')}
      />
      <ModalBody className="flex flex-col gap-3.5" data-testid="translations-export-dialog">
        {fixed === undefined ? (
          <label htmlFor={packageId} className={FIELD}>
            {t('studio:translations.transfer.package', 'Package')}
            <Select id={packageId} value={scope} onChange={(event) => setScope(event.target.value)}>
              {packages.map((row) => (
                <option key={row.scope} value={row.scope ?? ''}>
                  {row.name}
                </option>
              ))}
            </Select>
          </label>
        ) : null}
        <label htmlFor={languageId} className={FIELD}>
          {t('studio:translations.transfer.language', 'Language')}
          <Select id={languageId} value={tag} onChange={(event) => setTag(event.target.value)}>
            {languages.map((one) => (
              <option key={one.tag} value={one.tag}>
                {one.name}
              </option>
            ))}
          </Select>
        </label>
        <p className={NOTE}>{t('studio:translations.transfer.exportNote', 'The file holds the words edited on this server, for every install. Nothing leaves this server until you send the file.')}</p>
        {run.isError ? (
          <p role="alert" className="text-[12.5px] font-semibold text-danger">
            {run.error instanceof Error ? run.error.message : t('studio:translations.failed', 'That didn’t work. Try again.')}
          </p>
        ) : null}
      </ModalBody>
      <ModalFooter className="flex flex-wrap justify-end gap-2.5">
        <Button variant="secondary" disabled={run.isPending} onClick={onClose}>
          {t('studio:translations.cancel', 'Cancel')}
        </Button>
        <Button disabled={language === undefined} loading={run.isPending} onClick={() => run.mutate()} data-testid="translations-export-save">
          {t('studio:translations.transfer.save', 'Save the file')}
        </Button>
      </ModalFooter>
    </Modal>
  );
}

function readFile(file: File): Promise<WordsFile> {
  return file.text().then((text) => JSON.parse(text) as WordsFile);
}

export function ImportDialog({ languages, locale: fixed, onClose }: { languages: readonly PackageLanguage[]; locale?: string; onClose: () => void }): ReactNode {
  const toasts = useAppToasts();
  const queryClient = useQueryClient();
  const [locale, setLocale] = useState(fixed ?? languages[0]?.locale ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [sensitive, setSensitive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const languageId = useId();
  const fileId = useId();
  const sensitiveId = useId();
  const run = useMutation({
    mutationFn: async () => {
      if (file === null) throw new Error(t('studio:translations.transfer.noFile', 'Choose a file first.'));
      let words: WordsFile;
      try {
        words = await readFile(file);
      } catch {
        throw new Error(t('studio:translations.transfer.badFile', 'That file isn’t a words file.'));
      }
      return importWords(locale, words, sensitive);
    },
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ['i18n'] });
      void resyncOverrides();
      toasts.push({
        variant: 'success',
        title: t('studio:translations.transfer.imported', '{n, plural, one {# word} other {# words}} imported', { n: result.written }),
        ...(result.rejected.length === 0
          ? {}
          : { description: t('studio:translations.transfer.rejected', '{n, plural, one {# word was} other {# words were}} left out: they didn’t pass the checks an edit gets.', { n: result.rejected.length }) }),
      });
      onClose();
    },
    onError: (err: unknown) => setError(err instanceof Error ? err.message : String(err)),
  });
  return (
    <Modal open onOpenChange={(open) => (open || run.isPending ? undefined : onClose())} size="md" className="leading-[normal]">
      <ModalHeader
        icon={<Upload />}
        title={t('studio:translations.transfer.importTitle', 'Import the core’s words')}
        subtitle={t('studio:translations.transfer.importSub', 'From a file exported here or written by a translator.')}
        closeLabel={t('studio:translations.cancel', 'Cancel')}
      />
      <ModalBody className="flex flex-col gap-3.5" data-testid="translations-import-dialog">
        {fixed === undefined ? (
          <label htmlFor={languageId} className={FIELD}>
            {t('studio:translations.transfer.into', 'Into')}
            <Select id={languageId} value={locale} onChange={(event) => setLocale(event.target.value)}>
              {languages.map((one) => (
                <option key={one.locale} value={one.locale}>
                  {one.name}
                </option>
              ))}
            </Select>
          </label>
        ) : null}
        <label htmlFor={fileId} className={FIELD}>
          {t('studio:translations.transfer.file', 'File')}
          <input
            id={fileId}
            type="file"
            accept="application/json,.json"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            className="text-[12.5px] font-semibold text-fg file:me-3 file:rounded-[9px] file:border file:border-border-strong file:bg-surface file:px-3 file:py-1.5 file:text-[12.5px] file:font-bold file:text-fg"
            data-testid="translations-import-file"
          />
        </label>
        <div className="flex items-start gap-2.5">
          <Checkbox id={sensitiveId} checked={sensitive} onCheckedChange={(value) => setSensitive(value === true)} />
          <label htmlFor={sensitiveId} className="text-[12.5px] font-semibold leading-[1.45] text-fg">
            {t('studio:translations.transfer.sensitive', 'Also change error messages and sign-in words. People read these when something goes wrong.')}
          </label>
        </div>
        <p className={NOTE}>{t('studio:translations.transfer.importNote', 'A package’s words go back to its author instead: they come back with its next version.')}</p>
        {error === null ? null : (
          <p role="alert" className="text-[12.5px] font-semibold text-danger">
            {error}
          </p>
        )}
      </ModalBody>
      <ModalFooter className="flex flex-wrap justify-end gap-2.5">
        <Button variant="secondary" disabled={run.isPending} onClick={onClose}>
          {t('studio:translations.cancel', 'Cancel')}
        </Button>
        <Button disabled={file === null || locale === ''} loading={run.isPending} onClick={() => run.mutate()} data-testid="translations-import-run">
          {t('studio:translations.import', 'Import')}
        </Button>
      </ModalFooter>
    </Modal>
  );
}

export function CopyFromDialog({ languages, onClose }: { languages: readonly PackageLanguage[]; onClose: () => void }): ReactNode {
  const toasts = useAppToasts();
  const queryClient = useQueryClient();
  const [to, setTo] = useState(languages[languages.length - 1]?.locale ?? '');
  const [from, setFrom] = useState(languages[0]?.locale ?? '');
  const [overwrite, setOverwrite] = useState(false);
  const toId = useId();
  const fromId = useId();
  const overwriteId = useId();
  const run = useMutation({
    mutationFn: () => copyWordsFrom(to, { from, overwrite }),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ['i18n'] });
      void resyncOverrides();
      toasts.push({
        variant: 'success',
        title: t('studio:translations.transfer.copied', '{n, plural, one {# word} other {# words}} copied', { n: result.written }),
        description: t('studio:translations.transfer.skipped', '{n, plural, one {# word was} other {# words were}} left as they were.', { n: result.skipped }),
      });
      onClose();
    },
  });
  return (
    <Modal open onOpenChange={(open) => (open || run.isPending ? undefined : onClose())} size="md" className="leading-[normal]">
      <ModalHeader
        icon={<Copy />}
        title={t('studio:translations.transfer.copyTitle', 'Copy the core’s words from another language')}
        subtitle={t('studio:translations.transfer.copySub', 'A start for a language close to one you have, such as Austrian German from Deutsch.')}
        closeLabel={t('studio:translations.cancel', 'Cancel')}
      />
      <ModalBody className="flex flex-col gap-3.5" data-testid="translations-copy-dialog">
        <label htmlFor={fromId} className={FIELD}>
          {t('studio:translations.transfer.from', 'From')}
          <Select id={fromId} value={from} onChange={(event) => setFrom(event.target.value)}>
            {languages.map((one) => (
              <option key={one.locale} value={one.locale}>
                {one.name}
              </option>
            ))}
          </Select>
        </label>
        <label htmlFor={toId} className={FIELD}>
          {t('studio:translations.transfer.to', 'To')}
          <Select id={toId} value={to} onChange={(event) => setTo(event.target.value)}>
            {languages.map((one) => (
              <option key={one.locale} value={one.locale}>
                {one.name}
              </option>
            ))}
          </Select>
        </label>
        <div className="flex items-start gap-2.5">
          <Checkbox id={overwriteId} checked={overwrite} onCheckedChange={(value) => setOverwrite(value === true)} />
          <label htmlFor={overwriteId} className="text-[12.5px] font-semibold leading-[1.45] text-fg">
            {t('studio:translations.transfer.overwrite', 'Also replace words someone already edited in this language')}
          </label>
        </div>
        <p className={NOTE}>{t('studio:translations.transfer.copyNote', 'Each word gets the checks an edit gets; one that fails is left out.')}</p>
        {run.isError ? (
          <p role="alert" className="text-[12.5px] font-semibold text-danger">
            {run.error instanceof Error ? run.error.message : t('studio:translations.failed', 'That didn’t work. Try again.')}
          </p>
        ) : null}
      </ModalBody>
      <ModalFooter className="flex flex-wrap justify-end gap-2.5">
        <Button variant="secondary" disabled={run.isPending} onClick={onClose}>
          {t('studio:translations.cancel', 'Cancel')}
        </Button>
        <Button disabled={from === to || to === ''} loading={run.isPending} onClick={() => run.mutate()} data-testid="translations-copy-run">
          {t('studio:translations.transfer.copy', 'Copy')}
        </Button>
      </ModalFooter>
    </Modal>
  );
}
