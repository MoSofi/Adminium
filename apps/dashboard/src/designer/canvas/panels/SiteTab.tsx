// SPDX-License-Identifier: AGPL-3.0-only
/**
 * SITE: what belongs to the whole site.
 *
 * Its name (a word, in the language being edited); its languages (the first
 * is the one every other falls back to, and can't be taken off; "Add a
 * language" offers the eight Adminium speaks; a language missing words says
 * how many, since visitors see the first language's there); its icon and logo
 * (chosen from Assets); its home and not-found pages; its header and footer
 * (Edit selects them on the canvas); and its Theme (Edit opens the Theme
 * panel on the right). Every change is one operation.
 */
import { useId, useRef, useState, type ReactNode } from 'react';
import { Plus, TriangleAlert } from 'lucide-react';
import { wordText, type SiteDocument, type SiteOp, type SitePicture } from '@adminium/site';

import { t } from '../../../i18n/t.js';
import type { CanvasDoc } from '../model.js';
import type { CanvasView } from '../useCanvasView.js';

/** The languages a site may add: the eight Adminium itself speaks. */
export const SITE_LANGUAGES = ['en', 'de', 'fr', 'ar', 'cs', 'da', 'zh-Hans', 'zh-Hant'] as const;

/** A language's name in itself ("Deutsch", "العربية"). */
export function nativeName(code: string): string {
  try {
    return new Intl.DisplayNames([code], { type: 'language' }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** How many of the first language's words each other language lacks. */
export function missingWords(doc: SiteDocument): { language: string; count: number }[] {
  const first = Object.keys(doc.words[doc.defaultLanguage] ?? {});
  return doc.languages
    .filter((language) => language !== doc.defaultLanguage)
    .map((language) => ({ language, count: first.filter((key) => !Object.hasOwn(doc.words[language] ?? {}, key)).length }))
    .filter((one) => one.count > 0);
}

export function languageOps(doc: SiteDocument, language: string, on: boolean): SiteOp[] | null {
  if (language === doc.defaultLanguage) return null;
  const has = doc.languages.includes(language);
  if (has === on) return null;
  return [{ op: 'set', target: { site: true }, key: 'languages', value: on ? [...doc.languages, language] : doc.languages.filter((one) => one !== language) }];
}

/** The site's name in one language: a new key when the site has none yet. */
export function nameOps(doc: SiteDocument, language: string, name: string): SiteOp[] {
  const key = doc.name ?? 'site.name';
  const ops: SiteOp[] = doc.name === undefined ? [{ op: 'set', target: { site: true }, key: 'name', value: key }] : [];
  ops.push({ op: 'word', language, key, value: name === '' ? null : name });
  return ops;
}

export interface SiteTabProps {
  doc: CanvasDoc;
  view: CanvasView;
  language: string;
  /** Pressing a language's chip edits in that language: the canvas draws it, and its text fields write it. */
  onLanguage?: (language: string) => void;
  readOnly?: boolean;
  /** "Change" on the icon or the logo: the host opens Assets to choose one. */
  onChoosePicture?: (spot: 'icon' | 'logo') => void;
  /** Draws a picture of the site's (the host knows where its files are). */
  drawPicture?: (picture: SitePicture) => ReactNode;
  /** "Edit" on the Theme row. */
  onTheme?: () => void;
}

const BOX = 'flex flex-col gap-2 border-b border-border px-3.5 py-3';
const LABEL = 'm-0 text-[11.5px] font-extrabold text-fg-muted';
const SEC = 'inline-flex h-7 items-center gap-1 rounded-lg border border-border-strong bg-surface px-2.5 text-[12px] font-bold text-fg hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-45';
const FIELD = 'h-9 w-full rounded-[10px] border border-border-strong bg-surface px-2.5 text-[13px] text-fg read-only:bg-surface-2';

export function SiteTab(props: SiteTabProps): ReactNode {
  const { doc, view } = props;
  const document = doc.document;
  const editable = props.readOnly !== true;
  const [addOpen, setAddOpen] = useState(false);
  const uid = useId();
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const run = (ops: SiteOp[] | null, said?: string, group?: string) => {
    if (ops === null) return;
    const outcome = doc.apply(ops, group);
    if (!outcome.ok) view.toast('warn', t('designer:canvas.couldNot', 'Couldn’t change that: {reason}', { reason: outcome.message }));
    else if (said !== undefined) view.say(said);
  };
  const pageName = (id: string) => {
    const page = document.pages.find((one) => one.id === id);
    return page === undefined ? id : wordText(document, page.title, props.language) || page.address;
  };
  const colors = document.theme?.colors.light;
  const own = document.name === undefined ? undefined : document.words[props.language]?.[document.name];
  const ownName = typeof own === 'string' ? own : '';
  const first = nativeName(document.defaultLanguage);

  return (
    <div>
      <div className={BOX}>
        <label htmlFor={`${uid}-name`} className={LABEL}>
          {t('designer:canvas.site.name', 'Name')}
        </label>
        <input
          id={`${uid}-name`}
          className={FIELD}
          readOnly={!editable}
          value={nameDraft ?? ownName}
          placeholder={wordText(document, document.name, props.language)}
          onChange={(event) => {
            // The first language's name can't be empty: an emptied field waits for the next letter.
            setNameDraft(event.target.value);
            if (event.target.value.trim() !== '' || props.language !== document.defaultLanguage) run(nameOps(document, props.language, event.target.value), undefined, 'site-name');
          }}
          onBlur={() => setNameDraft(null)}
        />
      </div>

      <div className={BOX}>
        <h3 className={LABEL}>{t('designer:canvas.site.languages', 'Languages')}</h3>
        <div className="relative flex flex-wrap items-center gap-[5px]">
          {document.languages.map((language) => {
            const named = <bdi>{language === document.defaultLanguage ? t('designer:canvas.site.firstLanguage', '{language} (first)', { language: nativeName(language) }) : nativeName(language)}</bdi>;
            const chip = 'inline-flex h-[26px] items-center whitespace-nowrap rounded-full px-2.5 text-[12px] font-bold';
            // With more than one language, each chip is the way to edit in it: the one being edited is pressed.
            return props.onLanguage === undefined || document.languages.length < 2 ? (
              <span key={language} lang={language} className={`${chip} bg-surface-3 text-fg`}>
                {named}
              </span>
            ) : (
              <button
                key={language}
                type="button"
                lang={language}
                aria-pressed={language === props.language}
                // Named by what it shows (a name that holds the words seen); pressed while it is the one edited.
                title={t('designer:canvas.site.editIn', 'Edit in {language}', { language: nativeName(language) })}
                onClick={() => props.onLanguage?.(language)}
                className={`${chip} ${language === props.language ? 'bg-accent-soft text-fg shadow-[inset_0_0_0_1.5px_var(--accent)]' : 'bg-surface-3 text-fg hover:bg-surface-2'}`}
              >
                {named}
              </button>
            );
          })}
          {editable ? (
            <button ref={addButton} type="button" aria-haspopup="menu" aria-expanded={addOpen} onClick={() => setAddOpen((open) => !open)} className="inline-flex h-7 items-center gap-1 rounded-lg px-1.5 text-[12.5px] font-bold text-accent hover:bg-surface-2">
              <Plus aria-hidden="true" className="size-3.5" />
              {t('designer:canvas.site.addLanguage', 'Add a language')}
            </button>
          ) : null}
          {addOpen ? (
            <LanguageMenu
              doc={document}
              onToggle={(language, on) => run(languageOps(document, language, on), on ? t('designer:canvas.site.added', '{language} added.', { language: nativeName(language) }) : t('designer:canvas.site.removed', '{language} taken off.', { language: nativeName(language) }))}
              onClose={() => {
                setAddOpen(false);
                addButton.current?.focus();
              }}
            />
          ) : null}
        </div>
        {missingWords(document).map((one) => (
          <p key={one.language} className="m-0 flex items-start gap-[7px] text-[12px] leading-normal text-fg">
            <TriangleAlert aria-hidden="true" className="mt-0.5 size-[13px] shrink-0 text-warn" />
            {t('designer:canvas.site.missing', '{language} is missing {count, plural, one {# word} other {# words}}: visitors see the {first} ones.', { language: nativeName(one.language), count: one.count, first })}
          </p>
        ))}
      </div>

      <div className={BOX}>
        <h3 className={LABEL}>{t('designer:canvas.site.iconLogo', 'Icon and Logo')}</h3>
        <div className="flex gap-2.5">
          {(['icon', 'logo'] as const).map((spot) => {
            const label = spot === 'icon' ? t('designer:canvas.site.icon', 'Icon') : t('designer:canvas.site.logo', 'Logo');
            const picture = document[spot];
            return (
              <div key={spot} className="flex min-w-0 flex-1 items-center gap-2.5">
                <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-[10px] border-[1.5px] border-dashed border-fg-subtle bg-surface-2">{picture !== undefined && props.drawPicture !== undefined ? props.drawPicture(picture) : null}</span>
                <span className="flex min-w-0 flex-col gap-[3px]">
                  <span className="text-[12px] font-bold">{label}</span>
                  <button type="button" disabled={!editable || props.onChoosePicture === undefined} aria-label={t('designer:canvas.site.change', 'Change {what}', { what: label })} onClick={() => props.onChoosePicture?.(spot)} className={`${SEC} h-[26px] px-2`}>
                    {t('designer:canvas.site.changeShort', 'Change')}
                  </button>
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className={BOX}>
        {(['home', 'notFound'] as const).map((key) => (
          <div key={key} className="flex flex-col gap-2">
            <label htmlFor={`${uid}-${key}`} className={LABEL}>
              {key === 'home' ? t('designer:canvas.site.home', 'Home page') : t('designer:canvas.site.notFound', 'Not-found page')}
            </label>
            <select
              id={`${uid}-${key}`}
              className={FIELD}
              disabled={!editable}
              value={document[key] ?? (key === 'home' ? (document.pages[0]?.id ?? '') : '')}
              onChange={(event) => run([event.target.value === '' ? { op: 'set', target: { site: true }, key } : { op: 'set', target: { site: true }, key, value: event.target.value }])}
            >
              {key === 'notFound' ? <option value="">{t('designer:canvas.site.noNotFound', 'None: the server’s own page')}</option> : null}
              {document.pages.map((page) => (
                <option key={page.id} value={page.id}>
                  {pageName(page.id)}
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>

      <div className={BOX}>
        <h3 className={LABEL}>{t('designer:canvas.site.headerFooter', 'Header and footer')}</h3>
        {(['header', 'footer'] as const).map((part) => {
          const section = document[part];
          const text = part === 'header' ? t('designer:canvas.site.headerRow', 'Header · shown on every page') : t('designer:canvas.site.footerRow', 'Footer · shown on every page');
          return (
            <div key={part} className="flex min-h-8 items-center gap-2">
              <span className="flex-1 text-[12.5px] font-semibold">{section === undefined ? (part === 'header' ? t('designer:canvas.site.noHeader', 'No header') : t('designer:canvas.site.noFooter', 'No footer')) : text}</span>
              {section !== undefined ? (
                <button type="button" aria-label={t('designer:canvas.site.edit', 'Edit: {what}', { what: text })} onClick={() => view.select(section.id)} className={SEC}>
                  {t('designer:canvas.site.editShort', 'Edit')}
                </button>
              ) : null}
            </div>
          );
        })}
      </div>

      <div className={BOX}>
        <div className="flex min-h-8 items-center gap-2">
          <span className="text-[12.5px] font-bold">{t('designer:canvas.site.theme', 'Theme')}</span>
          <span aria-hidden="true" className="me-auto inline-flex overflow-hidden rounded-md border border-border-strong">
            {colors === undefined
              ? null
              : (['bg', 'surface', 'fg', 'accent', 'border'] as const).map((token) => <span key={token} className="size-3.5 bg-[var(--adm-swatch)]" style={{ '--adm-swatch': colors[token] }} />)}
          </span>
          <button type="button" disabled={props.onTheme === undefined} aria-label={t('designer:canvas.site.edit', 'Edit: {what}', { what: t('designer:canvas.site.theme', 'Theme') })} onClick={props.onTheme} className={SEC}>
            {t('designer:canvas.site.editShort', 'Edit')}
          </button>
        </div>
      </div>
    </div>
  );
}

function LanguageMenu(props: { doc: SiteDocument; onToggle: (language: string, on: boolean) => void; onClose: () => void }): ReactNode {
  const box = useRef<HTMLDivElement | null>(null);
  return (
    <>
      <div aria-hidden="true" className="fixed inset-0 z-[5]" onClick={props.onClose} />
      <div
        ref={(element) => {
          box.current = element;
          if (element !== null && !element.contains(globalThis.document.activeElement)) element.querySelector<HTMLElement>('[role="menuitemcheckbox"]:not([disabled])')?.focus();
        }}
        role="menu"
        aria-label={t('designer:canvas.site.addLanguage', 'Add a language')}
        onKeyDown={(event) => {
          const list = Array.from(box.current?.querySelectorAll<HTMLElement>('[role="menuitemcheckbox"]:not([disabled])') ?? []);
          const at = list.indexOf(globalThis.document.activeElement as HTMLElement);
          if (event.key === 'Escape' || event.key === 'Tab') props.onClose();
          else if (event.key === 'ArrowDown') list[(at + 1) % list.length]?.focus();
          else if (event.key === 'ArrowUp') list[(at - 1 + list.length) % list.length]?.focus();
          else return;
          event.preventDefault();
        }}
        className="absolute end-0 top-[calc(100%+6px)] z-[6] flex w-[210px] flex-col rounded-[11px] border border-border-strong bg-surface p-1 shadow-[0_10px_26px_-8px_rgba(10,10,20,.35)]"
      >
        {SITE_LANGUAGES.map((language) => {
          const on = props.doc.languages.includes(language);
          return (
            <button
              key={language}
              type="button"
              role="menuitemcheckbox"
              aria-checked={on}
              disabled={language === props.doc.defaultLanguage}
              tabIndex={-1}
              lang={language}
              onClick={() => props.onToggle(language, !on)}
              className="flex min-h-8 items-center gap-2 rounded-md px-2 text-start text-[12.5px] font-semibold text-fg hover:bg-surface-2 focus-visible:bg-surface-2 disabled:opacity-45"
            >
              <span aria-hidden="true" className="w-3.5 text-accent">
                {on ? '✓' : ''}
              </span>
              <bdi>{nativeName(language)}</bdi>
            </button>
          );
        })}
      </div>
    </>
  );
}
