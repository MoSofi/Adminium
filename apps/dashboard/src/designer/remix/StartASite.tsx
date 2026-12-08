// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "Make a site" on the Designer's home, only where the server makes sites:
 * start blank (one page, a theme, and a Messages table its contact form writes
 * to), or start from a template the list publishes.
 *
 * A template is picked from the list (searched by its name, its author and its
 * line), then remixed: the server reads and reviews it and opens a site
 * session that waits on its Remix card, which says what the site will do
 * before anything is written (`RemixCardSheet`).
 */
import { useId, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { CopyPlus, FilePlus2, LayoutTemplate, LoaderCircle, Search } from 'lucide-react';
import { Input, Sheet, SheetBody, SheetFooter, SheetHeader } from '@adminium/ui';

import { t } from '../../i18n/t.js';
import { designerApi, designerKeys, type SiteTemplate } from '../api.js';

const PRIMARY = 'inline-flex items-center gap-1.5 rounded-[10px] bg-accent px-3.5 py-2 text-[13px] font-bold text-accent-fg hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50';
const SECONDARY = 'inline-flex items-center gap-1.5 rounded-[10px] border border-border-strong bg-surface px-3.5 py-2 text-[13px] font-bold text-fg hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-50';

export const templatesQuery = () => ({ queryKey: designerKeys.templates, queryFn: () => designerApi.templates(), staleTime: 60_000 });

/** The model a new session runs on: the home's choice, or none yet. */
export interface SiteModel {
  connectionId: string;
  model: string;
}

/** Templates whose name, author or line holds every word searched for. */
export function matchingTemplates(templates: readonly SiteTemplate[], search: string): SiteTemplate[] {
  const words = search.toLowerCase().split(/\s+/).filter((word) => word !== '');
  return templates.filter((one) => {
    const text = `${one.name} ${one.author} ${one.line}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

function TemplatePicker({ templates, model, onClose }: { templates: readonly SiteTemplate[]; model: SiteModel | null; onClose: () => void }): ReactNode {
  const navigate = useNavigate();
  const searchId = useId();
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const shown = useMemo(() => matchingTemplates(templates, search), [templates, search]);
  const chosen = templates.find((one) => `${one.key}@${one.version}` === picked) ?? null;

  const remix = async (): Promise<void> => {
    if (chosen === null) return;
    setBusy(true);
    setRefused(null);
    try {
      const started = await designerApi.startRemix({ template: { key: chosen.key, version: chosen.version }, ...(model === null ? {} : model) });
      await navigate({ to: '/design/$sessionId', params: { sessionId: started.session.id } });
    } catch (error) {
      setRefused(error instanceof Error ? error.message : String(error));
      setBusy(false);
    }
  };

  return (
    <Sheet
      open
      maxWidth={560}
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <SheetHeader icon={<LayoutTemplate />} title={t('designer:site.templatesTitle', 'Start from a template')} subtitle={t('designer:site.templatesLine', 'A whole site to make your own: you see what it does before anything is made.')} closeLabel={t('designer:sheet.close', 'Close')} />
      <SheetBody className="flex flex-col gap-3 p-5">
        <label htmlFor={searchId} className="sr-only">
          {t('designer:site.search', 'Search templates')}
        </label>
        <div className="relative">
          <Search aria-hidden="true" className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" />
          <Input id={searchId} value={search} placeholder={t('designer:site.search', 'Search templates')} className="ps-9" onChange={(event) => setSearch(event.target.value)} />
        </div>
        {shown.length === 0 ? (
          <p className="m-0 text-[12.5px] text-fg-muted">{t('designer:site.noMatch', 'No template matches that.')}</p>
        ) : (
          <div role="radiogroup" aria-label={t('designer:site.templatesTitle', 'Start from a template')} className="flex flex-col gap-2">
            {shown.map((one) => {
              const id = `${one.key}@${one.version}`;
              const selected = picked === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setPicked(id)}
                  className={`flex flex-col items-start gap-0.5 rounded-xl border px-4 py-3 text-start ${selected ? 'border-accent bg-accent-soft' : 'border-border bg-surface hover:bg-surface-2'}`}
                >
                  <span className="text-[13.5px] font-bold text-fg">{one.name}</span>
                  {one.author === '' ? null : <span className="text-[12px] text-fg-subtle">{t('designer:remix.by', 'by {author}', { author: one.author })}</span>}
                  {one.line === '' ? null : <span className="text-[12.5px] leading-normal text-fg-muted">{one.line}</span>}
                </button>
              );
            })}
          </div>
        )}
        {model === null ? <p className="m-0 text-xs font-semibold text-danger">{t('designer:sheet.needsModel', 'Add a model first: the Designer opens on your copy.')}</p> : null}
        {refused === null ? null : (
          <p role="alert" className="m-0 text-xs font-semibold text-danger">
            {refused}
          </p>
        )}
      </SheetBody>
      <SheetFooter className="flex items-center justify-end gap-2.5">
        <button type="button" disabled={busy} onClick={onClose} className={SECONDARY}>
          {t('designer:remix.cancel', 'Cancel')}
        </button>
        <button type="button" disabled={busy || chosen === null || model === null} onClick={() => void remix()} className={PRIMARY}>
          {busy ? <LoaderCircle aria-hidden="true" className="size-[15px] animate-spin motion-reduce:animate-none" /> : <CopyPlus aria-hidden="true" className="size-[15px]" />}
          {t('designer:remix.remix', 'Remix')}
        </button>
      </SheetFooter>
    </Sheet>
  );
}

/** The home's "Make a site": nothing where the server makes no sites. */
export function StartASite({ model }: { model: SiteModel | null }): ReactNode {
  const navigate = useNavigate();
  const nameId = useId();
  const listed = useQuery(templatesQuery());
  const [picking, setPicking] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  if (listed.data?.sites !== true) return null;
  const templates = listed.data.templates;

  const startBlank = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (model === null || name.trim() === '') return;
    setBusy(true);
    setRefused(null);
    try {
      const created = await designerApi.createSiteSession({ ...model, site: { name: name.trim() } });
      await navigate({ to: '/design/$sessionId', params: { sessionId: created.session.id } });
    } catch (error) {
      setRefused(error instanceof Error ? error.message : String(error));
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby={`${nameId}-title`} className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4">
      <h2 id={`${nameId}-title`} className="m-0 text-[14px] font-bold text-fg">
        {t('designer:site.title', 'Make a site')}
      </h2>
      <form onSubmit={(event) => void startBlank(event)} className="flex flex-wrap items-end gap-2">
        <div className="flex min-w-[12rem] flex-1 flex-col gap-1.5">
          <label htmlFor={nameId} className="text-[12.5px] font-bold text-fg">
            {t('designer:site.blank', 'Start blank')}
          </label>
          <Input id={nameId} value={name} maxLength={80} placeholder={t('designer:site.namePlaceholder', 'Your site’s name')} onChange={(event) => setName(event.target.value)} />
          <span className="text-[11.5px] leading-normal text-fg-subtle">{t('designer:site.blankLine', 'One page, a theme, and a Messages table your contact form writes to.')}</span>
        </div>
        <button type="submit" disabled={busy || model === null || name.trim() === ''} className={SECONDARY}>
          {busy ? <LoaderCircle aria-hidden="true" className="size-[15px] animate-spin motion-reduce:animate-none" /> : <FilePlus2 aria-hidden="true" className="size-[15px]" />}
          {t('designer:site.startBlank', 'Start')}
        </button>
        {templates.length === 0 ? null : (
          <button type="button" onClick={() => setPicking(true)} className={PRIMARY}>
            <LayoutTemplate aria-hidden="true" className="size-[15px]" />
            {t('designer:site.fromTemplate', 'Start from a template')}
          </button>
        )}
      </form>
      {refused === null ? null : (
        <p role="alert" className="m-0 text-xs font-semibold text-danger">
          {refused}
        </p>
      )}
      {picking ? <TemplatePicker templates={templates} model={model} onClose={() => setPicking(false)} /> : null}
    </section>
  );
}
