// SPDX-License-Identifier: AGPL-3.0-only
/**
 * INSERT A SECTION: the "+" and its dialog. Two tabs: the Library (the
 * built-in sections and a template's) and "From this site" (the site's own
 * sections on other pages, and the ones saved). A section goes after the
 * selected one, else at the end of the page.
 */
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Plus } from 'lucide-react';

import { t } from '../../../i18n/t.js';
import type { LibrarySection } from './sectionLibrary.js';

function Mini(props: { look: LibrarySection['look'] }): ReactNode {
  const bar = (w: string, accent = false) => <span className={`block h-1 rounded-full ${w} ${accent ? 'bg-accent' : 'bg-fg-subtle'}`} />;
  const inner =
    props.look === 'hero' ? (
      <span className="flex w-full flex-col items-center gap-1">
        {bar('w-3/4')}
        {bar('w-1/2')}
        {bar('w-1/4', true)}
      </span>
    ) : props.look === 'columns' ? (
      <span className="flex w-full gap-1">
        {[0, 1, 2].map((n) => (
          <span key={n} className="flex flex-1 flex-col gap-1">
            {bar('w-full')}
            {bar('w-2/3')}
          </span>
        ))}
      </span>
    ) : props.look === 'faq' ? (
      <span className="flex w-full flex-col gap-1">
        {bar('w-4/5')}
        {bar('w-3/5')}
        {bar('w-4/5')}
      </span>
    ) : props.look === 'cta' ? (
      <span className="flex w-full flex-col items-center gap-1 rounded bg-accent-soft py-1">
        {bar('w-1/2')}
        {bar('w-1/4', true)}
      </span>
    ) : (
      <span className="flex w-full flex-col gap-1">
        {bar('w-1/2')}
        {bar('w-full')}
        {bar('w-3/4')}
      </span>
    );
  return (
    <span aria-hidden="true" className="flex h-10 w-16 shrink-0 items-center rounded-md border border-border bg-surface-2 px-1.5">
      {inner}
    </span>
  );
}

export function InsertSection(props: { library: readonly LibrarySection[]; fromSite: readonly LibrarySection[]; disabled?: boolean; onInsert: (entry: LibrarySection) => void }): ReactNode {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'lib' | 'site'>('lib');
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const shown = tab === 'lib' ? props.library : props.fromSite;
  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  const onListKey = (event: KeyboardEvent<HTMLUListElement>) => {
    const items = Array.from(list.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? []);
    const at = items.indexOf(globalThis.document.activeElement as HTMLElement);
    if (event.key === 'ArrowDown') items[Math.min(at + 1, items.length - 1)]?.focus();
    else if (event.key === 'ArrowUp') items[Math.max(at - 1, 0)]?.focus();
    else if (event.key === 'Enter' || event.key === ' ') {
      const entry = shown[at];
      if (entry === undefined) return;
      props.onInsert(entry);
      close();
    } else return;
    event.preventDefault();
  };
  const tabButton = (key: 'lib' | 'site', label: string) => (
    <button
      type="button"
      role="tab"
      id={`${id}-tab-${key}`}
      aria-selected={tab === key}
      tabIndex={tab === key ? 0 : -1}
      onClick={() => setTab(key)}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        const next = key === 'lib' ? 'site' : 'lib';
        setTab(next);
        globalThis.document.getElementById(`${id}-tab-${next}`)?.focus();
      }}
      className={`h-7 flex-1 rounded-lg text-[12px] font-bold ${tab === key ? 'bg-surface text-fg shadow-[0_1px_2px_rgba(20,20,35,.1),0_0_0_1px_var(--border)]' : 'text-fg-muted'}`}
    >
      {label}
    </button>
  );

  return (
    <div className="relative">
      <button
        ref={trigger}
        type="button"
        aria-label={t('designer:canvas.insert.title', 'Insert a section')}
        title={t('designer:canvas.insert.title', 'Insert a section')}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={props.disabled}
        onClick={() => setOpen((now) => !now)}
        className="flex size-9 items-center justify-center rounded-full border border-border-strong bg-surface text-accent shadow-[0_4px_12px_-4px_rgba(10,10,20,.3)] hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-45"
      >
        <Plus aria-hidden="true" className="size-4" />
      </button>
      {open ? (
        <>
          <div aria-hidden="true" className="fixed inset-0 z-[20]" onClick={close} />
          <div
            role="dialog"
            aria-label={t('designer:canvas.insert.title', 'Insert a section')}
            onKeyDown={(event) => {
              if (event.key !== 'Escape') return;
              event.preventDefault();
              close();
            }}
            ref={(element) => {
              if (element !== null && !element.contains(globalThis.document.activeElement)) element.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus();
            }}
            className="absolute bottom-[calc(100%+8px)] start-0 z-[21] flex w-[316px] flex-col gap-2 rounded-[14px] border border-border bg-surface p-2 shadow-[0_16px_40px_rgba(10,10,20,.18)]"
          >
            <div role="tablist" aria-label={t('designer:canvas.insert.title', 'Insert a section')} className="flex gap-0.5 rounded-[10px] bg-surface-3 p-0.5">
              {tabButton('lib', t('designer:canvas.insert.library', 'Library'))}
              {tabButton('site', t('designer:canvas.insert.fromSite', 'From this site'))}
            </div>
            {shown.length === 0 ? (
              <p className="m-0 px-2 py-3 text-[12.5px] text-fg-muted">{t('designer:canvas.insert.none', 'This site has no other sections yet.')}</p>
            ) : (
              <ul ref={list} role="listbox" aria-labelledby={`${id}-tab-${tab}`} onKeyDown={onListKey} className="m-0 flex max-h-72 list-none flex-col gap-0.5 overflow-y-auto p-0">
                {shown.map((entry, index) => (
                  <li
                    key={entry.id}
                    role="option"
                    aria-selected="false"
                    tabIndex={index === 0 ? 0 : -1}
                    onClick={() => {
                      props.onInsert(entry);
                      close();
                    }}
                    className="flex min-h-12 cursor-pointer items-center gap-2.5 rounded-lg px-1.5 text-[12.5px] font-bold hover:bg-surface-2 focus-visible:bg-surface-2"
                  >
                    <Mini look={entry.look} />
                    <span>{entry.name}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
