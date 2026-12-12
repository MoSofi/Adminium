// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "Copy to every install": an install's own words become every install's.
 *
 * It copies, never moves: the install keeps its own edits, and every other
 * install's own edits still win on its screens. The dialog asks the server
 * first what the copy would do (a preview writes nothing): how many words, in
 * which languages, and how many every-install edits they replace. The only way
 * back is resetting the every-install words in the editor.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CopyPlus, Info } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button, Modal, ModalBody, ModalFooter, ModalHeader, Spinner } from '@adminium/ui';

import { copyToEveryInstall } from '../../api/i18n.js';
import { t } from '../../i18n/t.js';
import { useAppToasts } from '../../pages/toasts.js';
import { num } from './atoms.js';

export function CopyToEveryInstallDialog(props: { scope: string; packageName: string; install: string; installName: string; locale?: string; word?: { part: string; key: string }; languageNames?: ReadonlyMap<string, string>; onClose: () => void }): ReactNode {
  const { scope, install, installName, locale, word } = props;
  const toasts = useAppToasts();
  const queryClient = useQueryClient();
  const body = { install, ...(locale === undefined ? {} : { locale }), ...(word === undefined ? {} : { word }) };
  const preview = useQuery({
    queryKey: ['i18n', 'packages', scope, 'copy-preview', install, locale ?? '', word?.part ?? '', word?.key ?? ''],
    queryFn: () => copyToEveryInstall(scope, body, true),
    staleTime: 0,
  });
  const copy = useMutation({
    mutationFn: () => copyToEveryInstall(scope, body, false),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ['i18n'] });
      toasts.push({ variant: 'success', title: t('studio:translations.copy.done', '{n, plural, one {# edit} other {# edits}} copied to every install', { n: result.copied }) });
      props.onClose();
    },
  });
  const data = preview.data;
  const name = (tag: string, fallback: string) => props.languageNames?.get(tag) ?? fallback;
  const term = 'text-[12.5px] font-bold text-fg-muted';
  return (
    <Modal open onOpenChange={(open) => (open || copy.isPending ? undefined : props.onClose())} size="md" className="leading-[normal]">
      <ModalHeader
        icon={<CopyPlus />}
        title={t('studio:translations.copy.title', 'Copy {install}’s words to every install?', { install: installName })}
        subtitle={
          data === undefined
            ? props.packageName
            : `${props.packageName} · ${t('studio:translations.copy.sub', '{n, plural, one {# edit} other {# edits}} in {languages, plural, one {# language} other {# languages}}', { n: data.copied, languages: data.languages.length })}`
        }
        closeLabel={t('studio:translations.cancel', 'Cancel')}
      />
      <ModalBody className="flex flex-col gap-3.5" data-testid="copy-every-dialog">
        {data === undefined ? (
          preview.isError ? (
            <p role="alert" className="text-[12.5px] font-semibold text-danger">
              {preview.error instanceof Error ? preview.error.message : t('studio:translations.failed', 'That didn’t work. Try again.')}
            </p>
          ) : (
            <div className="flex justify-center p-6">
              <Spinner size="md" />
            </div>
          )
        ) : (
          <>
            <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2.5 text-[13px] text-fg">
              <dt className={term}>{t('studio:translations.transfer.from', 'From')}</dt>
              <dd className="font-semibold">{installName}</dd>
              <dt className={term}>{t('studio:translations.transfer.to', 'To')}</dt>
              <dd className="font-semibold">{t('studio:translations.everyInstall', 'Every install')}</dd>
              <dt className={term}>{t('studio:translations.copy.words', 'Words')}</dt>
              <dd data-testid="copy-every-words">
                <b className="font-mono font-semibold">{num(data.copied)}</b>
                {data.languages.length === 0 ? null : ` · ${data.languages.map((one) => `${name(one.tag, one.tag)} ${num(one.words)}`).join(', ')}`}
              </dd>
              <dt className={term}>{t('studio:translations.copy.replaces', 'Replaces')}</dt>
              <dd className="font-semibold" data-testid="copy-every-replaces">
                {t('studio:translations.copy.replacesN', '{n, plural, =0 {No every-install edit} one {# every-install edit} other {# every-install edits}} for the same words', { n: data.replaced })}
              </dd>
            </dl>
            <div role="note" className="flex items-start gap-2.5 rounded-[12px] border border-info/25 bg-info-soft-solid px-3.5 py-3 text-[12.5px] leading-[1.5] text-fg">
              <Info aria-hidden="true" className="mt-px size-4 shrink-0 text-info" />
              <p>
                {t(
                  'studio:translations.copy.note',
                  'Every other install keeps its own edits; they still win there. {install} keeps its edits too, so nothing changes on its screens.',
                  { install: installName },
                )}
              </p>
            </div>
          </>
        )}
        {copy.isError ? (
          <p role="alert" className="text-[12.5px] font-semibold text-danger">
            {copy.error instanceof Error ? copy.error.message : t('studio:translations.failed', 'That didn’t work. Try again.')}
          </p>
        ) : null}
      </ModalBody>
      <ModalFooter className="flex flex-wrap items-center gap-2.5">
        <span className="min-w-[200px] flex-1 text-[12px] text-fg-muted">{t('studio:translations.copy.undo', 'Undo by resetting the every-install words in the editor.')}</span>
        <Button variant="secondary" disabled={copy.isPending} onClick={props.onClose}>
          {t('studio:translations.cancel', 'Cancel')}
        </Button>
        <Button disabled={data === undefined || data.copied === 0} loading={copy.isPending} onClick={() => copy.mutate()} data-testid="copy-every-run">
          {t('studio:translations.copy.run', 'Copy {n, plural, one {# edit} other {# edits}}', { n: data?.copied ?? 0 })}
        </Button>
      </ModalFooter>
    </Modal>
  );
}
