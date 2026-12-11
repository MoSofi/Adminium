// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The server's languages: which are offered in every language picker, and
 * adding one of your own. Studio › Translations › Languages opens it ("Add a
 * language"); it shows to a holder of `settings.manage`, since which languages
 * are offered is a settings change. The server checks every write regardless.
 *
 * Its words are the `settings` group of `common`, deferred: the place that
 * draws it waits for them (`useCommonWords`).
 */
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Globe2 } from 'lucide-react';
import { Badge, Button, Card, CardBody, CardHeader, IconTile, Input, Select, cn } from '@adminium/ui';

import { createLocale, deleteLocale, patchLocale, type LocaleManifestEntry } from '../api/i18n.js';
import { t } from '../i18n/t.js';
import { useAppToasts } from '../pages/toasts.js';

// --- locale manager ----------------------------------------------------------

function AddLocaleForm({ onDone, startOpen = false }: { onDone: () => void; startOpen?: boolean }): ReactNode {
  const toasts = useAppToasts();
  const [open, setOpen] = useState(startOpen);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    locale: '',
    english: '',
    native: '',
    dir: 'ltr' as 'ltr' | 'rtl',
    fontHint: 'latin' as 'latin' | 'arabic' | 'cjk',
    intlTag: '',
  });

  const create = useMutation({
    mutationFn: () => createLocale(form),
    onSuccess: () => {
      setError(null);
      setOpen(false);
      toasts.push({
        variant: 'success',
        title: t('settings.translations.locale.added', 'Language added'),
      });
      onDone();
    },
    onError: (err: unknown) => setError(err instanceof Error ? err.message : String(err)),
  });

  if (!open) {
    return (
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
        {t('settings.translations.locale.add', 'Add a language')}
      </Button>
    );
  }

  return (
    <div className="flex flex-col gap-3 rounded-md border border-border p-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1">
          <span className="text-body-sm text-fg-muted">
            {t('settings.translations.locale.id', 'Language code')}
          </span>
          <Input
            value={form.locale}
            placeholder="sw_KE"
            onChange={(event) => setForm({ ...form, locale: event.target.value })}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-body-sm text-fg-muted">
            {t('settings.translations.locale.intlTag', 'Formatting rules from')}
          </span>
          <Input
            value={form.intlTag}
            placeholder="sw-KE"
            onChange={(event) => setForm({ ...form, intlTag: event.target.value })}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-body-sm text-fg-muted">
            {t('settings.translations.locale.native', 'Name in the language itself')}
          </span>
          <Input
            value={form.native}
            onChange={(event) => setForm({ ...form, native: event.target.value })}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-body-sm text-fg-muted">
            {t('settings.translations.locale.english', 'Name in English')}
          </span>
          <Input
            value={form.english}
            onChange={(event) => setForm({ ...form, english: event.target.value })}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-body-sm text-fg-muted">
            {t('settings.translations.locale.dir', 'Text direction')}
          </span>
          <Select
            value={form.dir}
            onChange={(event) => setForm({ ...form, dir: event.target.value as 'ltr' | 'rtl' })}
          >
            <option value="ltr">{t('settings.translations.locale.ltr', 'Left to right')}</option>
            <option value="rtl">{t('settings.translations.locale.rtl', 'Right to left')}</option>
          </Select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-body-sm text-fg-muted">
            {t('settings.translations.locale.font', 'Script')}
          </span>
          <Select
            value={form.fontHint}
            onChange={(event) =>
              setForm({ ...form, fontHint: event.target.value as 'latin' | 'arabic' | 'cjk' })
            }
          >
            <option value="latin">{t('settings.translations.locale.latin', 'Latin')}</option>
            <option value="arabic">{t('settings.translations.locale.arabic', 'Arabic')}</option>
            <option value="cjk">{t('settings.translations.locale.cjk', 'Chinese / Japanese / Korean')}</option>
          </Select>
        </label>
      </div>

      <p className="text-body-sm text-fg-muted">
        {t(
          'settings.translations.locale.intlHelp',
          'Formatting rules decide how numbers, dates and plurals behave. Pick the closest language that already has them — it does not have to match your language code.',
        )}
      </p>

      {error !== null ? (
        <p className="text-body-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}

      <div className="flex items-center gap-2">
        <Button size="sm" disabled={create.isPending} onClick={() => create.mutate()}>
          {t('settings.translations.locale.create', 'Add language')}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
          {t('common.cancel', 'Cancel')}
        </Button>
      </div>
    </div>
  );
}

export function LocaleManager({ locales, onChanged, adding = false }: { locales: LocaleManifestEntry[]; onChanged: () => void; adding?: boolean }): ReactNode {
  const toasts = useAppToasts();

  const toggle = useMutation({
    mutationFn: (input: { locale: string; enabled: boolean }) =>
      patchLocale(input.locale, { enabled: input.enabled }),
    onSuccess: onChanged,
  });

  const remove = useMutation({
    mutationFn: (locale: string) => deleteLocale(locale, 'inherit'),
    onSuccess: (result) => {
      toasts.push({
        variant: 'success',
        title: t('settings.translations.locale.deleted', 'Language removed'),
        description: t(
          'settings.translations.locale.deletedDetail',
          '{users, plural, one {# person} other {# people}} moved back to the server default; {strings, plural, one {# translation} other {# translations}} deleted.',
          { users: result.reassignedUsers, strings: result.deletedOverrides },
        ),
      });
      onChanged();
    },
    onError: (err: unknown) =>
      toasts.push({
        variant: 'error',
        title: t('settings.translations.locale.deleteFailed', 'Could not remove that language'),
        description: err instanceof Error ? err.message : String(err),
      }),
  });

  return (
    <Card>
      <CardHeader className="flex items-center gap-3">
        <IconTile tone="accent" size="md" icon={<Globe2 />} />
        <h3 className="text-section text-fg">
          {t('settings.translations.locales.heading', 'Available languages')}
        </h3>
      </CardHeader>
      <CardBody className="flex flex-col gap-3">
        <p className="text-body-sm text-fg-muted">
          {t(
            'settings.translations.locales.help',
            'Turn a language off to remove it from every language picker. Anyone already using it keeps it until they choose another.',
          )}
        </p>

        <div className="flex flex-col">
          {locales.map((entry) => (
            <div
              key={entry.locale}
              className="flex flex-wrap items-center gap-2 border-t border-border py-2"
            >
              <span className="min-w-40 text-body text-fg">{entry.native}</span>
              <span className="min-w-32 text-body-sm text-fg-muted">{entry.english}</span>
              <code className="text-body-sm text-fg-muted">{entry.locale}</code>
              {entry.builtin ? (
                <Badge tone="neutral">{t('settings.translations.locale.builtin', 'Built in')}</Badge>
              ) : (
                <Badge tone="accent">{t('settings.translations.locale.custom', 'Custom')}</Badge>
              )}
              {entry.dir === 'rtl' ? <Badge tone="info">RTL</Badge> : null}
              <span className="text-body-sm text-fg-muted">
                {t(
                  'settings.translations.locale.overrides',
                  '{count, plural, =0 {no custom text} one {# custom string} other {# custom strings}}',
                  { count: entry.overrideCount },
                )}
              </span>

              <div className={cn('ms-auto flex items-center gap-2')}>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={toggle.isPending}
                  onClick={() => toggle.mutate({ locale: entry.locale, enabled: !entry.enabled })}
                >
                  {entry.enabled
                    ? t('settings.translations.locale.disable', 'Turn off')
                    : t('settings.translations.locale.enable', 'Turn on')}
                </Button>
                {entry.builtin ? null : (
                  <Button
                    size="sm"
                    variant="destructiveSoft"
                    disabled={remove.isPending}
                    onClick={() => remove.mutate(entry.locale)}
                  >
                    {t('settings.translations.locale.delete', 'Delete')}
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>

        <AddLocaleForm onDone={onChanged} startOpen={adding} />
      </CardBody>
    </Card>
  );
}
