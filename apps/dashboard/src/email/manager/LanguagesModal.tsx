// SPDX-License-Identifier: MIT
/**
 * Email languages: which languages the templates are kept in. A new install
 * keeps one, the language chosen at setup; ticking another adds every built-in
 * template in the text Adminium ships, and unticking one takes away those
 * nobody edited. Nobody stops getting mail in their own language either way:
 * the server sends the shipped text where there is no template.
 */
import { useMutation, useQuery } from '@tanstack/react-query';
import { Languages } from 'lucide-react';
import { useState } from 'react';
import { localeEntry, type LocaleId } from '@adminium/i18n';
import { Button, CheckRow, Modal, ModalBody, ModalFooter, ModalHeader, Spinner } from '@adminium/ui';

import { t } from '../../i18n/t.js';
import { emailApi, type EmailTemplateLanguages } from '../api.js';
import { emailLanguagesQuery } from '../queries.js';

export interface LanguagesModalProps {
  onClose: () => void;
  onSaved: (reply: EmailTemplateLanguages) => void;
}

export function LanguagesModal({ onClose, onSaved }: LanguagesModalProps) {
  const { data, error } = useQuery(emailLanguagesQuery());
  /** The ticks once somebody changed one; until then, what the server keeps. */
  const [picked, setPicked] = useState<ReadonlySet<string> | null>(null);
  const languages = data?.languages ?? [];
  const kept = new Set(languages.filter((language) => language.kept).map((language) => language.locale));
  const ticked = picked ?? kept;
  const changed = ticked.size !== kept.size || [...ticked].some((locale) => !kept.has(locale));

  const save = useMutation({
    mutationFn: () => emailApi.setLanguages(languages.map((language) => language.locale).filter((locale) => ticked.has(locale))),
    onSuccess: (reply) => onSaved(reply),
  });
  const busy = save.isPending;
  const failure = save.error ?? error;

  const tick = (locale: string, on: boolean) => {
    const next = new Set(ticked);
    if (on) next.add(locale);
    else next.delete(locale);
    setPicked(next);
  };

  return (
    <Modal
      open
      size="sm"
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <ModalHeader
        icon={<Languages />}
        title={t('email:languages.title', 'Email languages')}
        subtitle={t('email:languages.subtitle', 'Choose the languages you keep email templates in.')}
        closeLabel={t('common.close', 'Close')}
      />
      <ModalBody className="flex flex-col gap-4">
        {data === undefined && error === null ? (
          <div className="flex justify-center py-10">
            <Spinner label={t('common.loading', 'Loading')} />
          </div>
        ) : null}
        {languages.length === 0 ? null : (
          <>
            <div className="flex justify-end">
              <Button
                variant="ghost"
                size="sm"
                disabled={busy || ticked.size === languages.length}
                onClick={() => setPicked(new Set(languages.map((language) => language.locale)))}
                data-testid="email-languages-all"
              >
                {t('email:languages.all', 'Select all')}
              </Button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2" data-testid="email-languages-list">
              {languages.map((language) => {
                const { native, english } = localeEntry(language.locale as LocaleId);
                const checked = ticked.has(language.locale);
                const detail =
                  !checked && language.edited > 0
                    ? t('email:languages.edited', 'Templates you edited in this language stay when you remove it.')
                    : language.locale === data?.defaultLocale
                      ? t('email:languages.default', 'Your server’s language')
                      : native === english
                        ? undefined
                        : english;
                return (
                  <CheckRow
                    key={language.locale}
                    label={native}
                    detail={detail}
                    checked={checked}
                    disabled={busy}
                    onCheckedChange={(on) => tick(language.locale, on)}
                    data-testid={`email-language-${language.locale}`}
                  />
                );
              })}
            </div>
            <p className="text-body-sm text-fg-muted">
              {t('email:languages.note', 'A person who reads another language still gets Adminium’s own text in that language, as long as the email is switched on.')}
            </p>
          </>
        )}
        {ticked.size === 0 && languages.length > 0 ? (
          <p role="alert" className="text-body-sm text-danger">
            {t('email:languages.one', 'Keep at least one language.')}
          </p>
        ) : null}
        {failure === null ? null : (
          <p role="alert" className="text-body-sm text-danger">
            {failure instanceof Error ? failure.message : t('email:languages.failed', 'Could not save the languages')}
          </p>
        )}
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose} disabled={busy}>
          {t('common.cancel', 'Cancel')}
        </Button>
        <Button onClick={() => save.mutate()} disabled={!changed || ticked.size === 0} loading={busy} data-testid="email-languages-save">
          {t('email:languages.save', 'Save languages')}
        </Button>
      </ModalFooter>
    </Modal>
  );
}
