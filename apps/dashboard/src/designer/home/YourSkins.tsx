// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "Your skins" on Designer Home: each app installed here
 * whose shop takes a skin, the skin sessions made for it, and "Make a skin".
 *
 * A skin starts from a blank (the app's own look as ground), a copy of a skin
 * installed here (whose it was is kept in its AUTHORS.txt), a copy of one of
 * the app's built-in looks (read off the preview wearing it: what such a copy
 * can't take is said before it is started), or, for the shop's own skin, its
 * next version. Nothing shows on a server where no app takes a skin.
 */
import { useId, useState, type ReactNode } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowRight, Palette } from 'lucide-react';

import { ApiError } from '../../app/api.js';
import { t } from '../../i18n/t.js';
import { useAppToasts } from '../../pages/toasts.js';
import { designerApi, designerKeys, type SkinApp } from '../api.js';
import type { PickedModel } from '../models/useModel.js';
import { editedWhen } from './YourApps.js';

export function YourSkins({ model }: { model: PickedModel | null }): ReactNode {
  const apps = useQuery({ queryKey: designerKeys.skinApps, queryFn: designerApi.skinApps });
  const list = apps.data?.apps ?? [];
  if (list.length === 0) return null;
  return (
    <section aria-labelledby="designer-your-skins" className="mt-10 w-full">
      <h2 id="designer-your-skins" className="m-0 mb-1 text-lg font-extrabold tracking-tight">
        {t('designer:skinHome.title', 'Skins for your shops')}
      </h2>
      <p className="m-0 mb-3.5 text-[13px] text-fg-muted">{t('designer:skinHome.lead', 'A skin is a shop’s own look: its colours, faces and words, and how its header, home and cards are laid out. The app stays as it is.')}</p>
      <ul className="m-0 list-none overflow-hidden rounded-[14px] border border-border bg-surface p-0 shadow-sm">
        {list.map((app) => (
          <SkinAppRow key={app.key} app={app} model={model} />
        ))}
      </ul>
    </section>
  );
}

function SkinAppRow({ app, model }: { app: SkinApp; model: PickedModel | null }): ReactNode {
  const navigate = useNavigate();
  const toasts = useAppToasts();
  const [making, setMaking] = useState(false);
  const [name, setName] = useState('');
  const [from, setFrom] = useState('blank');
  const nameId = useId();
  const fromId = useId();
  const lookNoteId = useId();
  const start = useMutation({
    mutationFn: async () => {
      if (model === null) throw new Error(t('designer:home.noModel', 'Adminium Designer uses your own AI model. Add one to begin.'));
      const [kind, key, version] = from.split('|');
      const origin: Parameters<typeof designerApi.createSkinSession>[0]['skin']['from'] | null =
        (kind === 'installed' || kind === 'own') && key !== undefined && version !== undefined ? { kind, key, version } : kind === 'look' && key !== undefined ? { kind: 'look', id: key } : null;
      const created = await designerApi.createSkinSession({
        connectionId: model.connectionId,
        model: model.model,
        skin: { app: app.key, name: name.trim(), ...(origin === null ? {} : { from: origin }) },
      });
      return created.session.id;
    },
    onSuccess: async (sessionId) => {
      await navigate({ to: '/design/$sessionId', params: { sessionId } });
    },
    onError: (error) => {
      toasts.push({ variant: 'error', title: t('designer:home.failed', 'The Designer could not start'), description: error instanceof ApiError || error instanceof Error ? error.message : String(error) });
    },
  });
  return (
    <li className="flex flex-col gap-3 border-t border-border px-[18px] py-3.5 first:border-t-0">
      <div className="flex flex-wrap items-center gap-3">
        <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-accent-soft text-accent">
          <Palette className="size-[17px]" />
        </span>
        <span className="truncate text-sm font-bold">{app.name}</span>
        <span className="rounded-md bg-surface-3 px-[7px] py-0.5 font-mono text-[11.5px] font-semibold text-fg-muted">{app.key}</span>
        <span className="flex-1" />
        <button
          type="button"
          aria-expanded={making}
          onClick={() => setMaking((open) => !open)}
          disabled={model === null}
          className="inline-flex items-center gap-1.5 rounded-[9px] border border-border bg-surface px-3 py-2 text-[12.5px] font-bold text-fg hover:border-border-strong disabled:cursor-not-allowed disabled:opacity-50"
        >
          {t('designer:skinHome.make', 'Make a skin')}
        </button>
      </div>
      {app.sessions.length === 0 ? null : (
        <ul className="m-0 flex list-none flex-col gap-1 p-0 ps-12">
          {app.sessions.map((session) => (
            <li key={session.id} className="flex items-center gap-2 text-[12.5px]">
              <span className="font-bold text-fg">{session.title}</span>
              <span className="text-fg-muted">{editedWhen(session.updatedAt)}</span>
              <button
                type="button"
                onClick={() => void navigate({ to: '/design/$sessionId', params: { sessionId: session.id } })}
                aria-label={t('designer:skinHome.continueSkin', 'Continue {name}', { name: session.title })}
                className="inline-flex items-center gap-1 rounded-[8px] px-2 py-1 font-bold text-fg-muted hover:bg-surface-2 hover:text-fg"
              >
                {t('designer:apps.continue', 'Continue')}
                <ArrowRight aria-hidden="true" className="size-3.5 rtl:-scale-x-100" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {!making ? null : (
        <form
          className="flex flex-wrap items-end gap-3 ps-12"
          onSubmit={(event) => {
            event.preventDefault();
            if (name.trim() !== '') start.mutate();
          }}
        >
          <label htmlFor={nameId} className="flex flex-col gap-1 text-[12px] font-bold text-fg-muted">
            {t('designer:skinHome.name', 'Its name')}
            <input id={nameId} value={name} maxLength={60} onChange={(event) => setName(event.target.value)} className="h-[34px] w-[220px] rounded-[9px] border border-border-strong bg-surface px-2.5 text-[13px] font-normal text-fg" />
          </label>
          <label htmlFor={fromId} className="flex flex-col gap-1 text-[12px] font-bold text-fg-muted">
            {t('designer:skinHome.from', 'Start from')}
            <select id={fromId} value={from} onChange={(event) => setFrom(event.target.value)} aria-describedby={from.startsWith('look|') ? lookNoteId : undefined} className="h-[34px] w-[260px] rounded-[9px] border border-border-strong bg-surface px-2 text-[13px] font-normal text-fg">
              <option value="blank">{t('designer:skinHome.blank', 'A blank, on the app’s own look')}</option>
              {(app.looks ?? []).map((look) => (
                <option key={`look|${look.id}`} value={`look|${look.id}`}>
                  {t('designer:skinHome.copyOfLook', 'A copy of {name} (built in)', { name: look.name })}
                </option>
              ))}
              {app.installed.map((skin) => (
                <option key={`installed|${skin.key}|${skin.version}`} value={`installed|${skin.key}|${skin.version}`}>
                  {t('designer:skinHome.copyOf', 'A copy of {name} by {author}', { name: skin.name, author: skin.author })}
                </option>
              ))}
              {app.installed
                .filter((skin) => skin.own)
                .map((skin) => (
                  <option key={`own|${skin.key}|${skin.version}`} value={`own|${skin.key}|${skin.version}`}>
                    {t('designer:skinHome.nextVersion', 'The next version of {name} ({version})', { name: skin.name, version: skin.version })}
                  </option>
                ))}
            </select>
          </label>
          <button type="submit" disabled={start.isPending || name.trim() === ''} className="inline-flex h-[34px] items-center rounded-[10px] bg-accent px-3 text-[13px] font-bold text-accent-fg disabled:cursor-not-allowed disabled:opacity-50">
            {t('designer:skinHome.start', 'Start')}
          </button>
          {from.startsWith('look|') ? (
            <p id={lookNoteId} className="m-0 w-full max-w-[560px] text-pretty text-[12.5px] text-fg-muted">
              {t(
                'designer:skinHome.lookNote',
                'A copy takes the look’s colours and faces. Its drawings (its layout, the decorations on the shop’s own parts) are code in the app and stay behind: every part starts as the app draws it, in the copied colours and faces. The preview reads the look when the skin opens.',
              )}
            </p>
          ) : null}
        </form>
      )}
    </li>
  );
}
