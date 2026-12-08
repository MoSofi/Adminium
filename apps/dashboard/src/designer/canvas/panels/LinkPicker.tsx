// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHERE A BUTTON OR A LINK GOES: a page of this site, a row (inside data
 * only), a form, a web address, or an e-mail address or a phone number a
 * site setting holds. The kinds a document may hold are its profile's. A
 * choice is applied as it is made; a web address once it is a whole
 * `https://` one.
 */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { CircleX } from 'lucide-react';
import { isSiteHref, wordText, type SiteDocument, type SiteLink, type SiteLinkKind } from '@adminium/site';

import { t } from '../../../i18n/t.js';
import { FIELD, MONO } from './controls.js';
import { formsOf, insideData, LINK_KINDS, linkFor } from './styleModel.js';

/** The site's settings a link may take an e-mail address or a phone number from. */
export interface LinkSettings {
  mail: string[];
  tel: string[];
}

type Kind = (typeof LINK_KINDS)[number];

function kindName(kind: Kind): string {
  switch (kind) {
    case 'page':
      return t('designer:canvas.link.page', 'A page on this site');
    case 'row':
      return t('designer:canvas.link.row', 'A row');
    case 'form':
      return t('designer:canvas.link.form', 'A form');
    case 'url':
      return t('designer:canvas.link.url', 'A web address');
    case 'mail':
      return t('designer:canvas.link.mail', 'E-mail from a setting');
    case 'tel':
      return t('designer:canvas.link.tel', 'Phone number from a setting');
  }
}

function pageTitle(doc: SiteDocument, id: string, language: string): string {
  const page = doc.pages.find((one) => one.id === id);
  return page === undefined ? id : wordText(doc, page.title, language) || `/${page.address}`;
}

function formName(doc: SiteDocument, id: string | undefined): string {
  if (id === undefined) return t('designer:canvas.link.thisForm', 'The form on this page');
  return formsOf(doc).find((form) => form.id === id)?.name ?? id;
}

/** Where a link goes, in one line: "A page on this site: Book a table". */
export function linkSummary(doc: SiteDocument, link: SiteLink, language: string): string {
  switch (link.kind) {
    case 'page':
    case 'row':
      return `${kindName(link.kind)}: ${pageTitle(doc, link.page, language)}`;
    case 'form':
      return `${kindName('form')}: ${formName(doc, link.form)}`;
    case 'url':
      return `${kindName('url')}: ${link.href}`;
    case 'mail':
    case 'tel':
      return `${kindName(link.kind)}: ${link.setting}`;
    case 'route':
      return link.route;
  }
}

export function LinkPicker(props: {
  document: SiteDocument;
  nodeId: string;
  link: SiteLink;
  language: string;
  allowed: readonly SiteLinkKind[];
  settings: LinkSettings;
  onChange: (link: SiteLink) => void;
  onClose: () => void;
}): ReactNode {
  const { document } = props;
  const uid = useId();
  const box = useRef<HTMLDivElement>(null);
  const [kind, setKind] = useState<Kind>(props.link.kind === 'route' ? 'url' : props.link.kind);
  const [href, setHref] = useState(props.link.kind === 'url' ? props.link.href : '');
  const inData = insideData(document, props.nodeId);
  const pages = document.pages.map((page) => page.id);
  const forms = formsOf(document).map((form) => form.id);
  const settings = {
    mail: [...new Set([...props.settings.mail, ...(props.link.kind === 'mail' ? [props.link.setting] : [])])],
    tel: [...new Set([...props.settings.tel, ...(props.link.kind === 'tel' ? [props.link.setting] : [])])],
  };
  const choices = { pages, forms, ...settings };
  const kinds = LINK_KINDS.filter((one) => props.allowed.includes(one));

  useEffect(() => {
    box.current?.querySelector<HTMLInputElement>('input[type="radio"]:checked')?.focus();
  }, []);

  const choose = (next: Kind) => {
    setKind(next);
    const link = linkFor(next, props.link, choices);
    if (link !== null && JSON.stringify(link) !== JSON.stringify(props.link)) props.onChange(link);
  };
  const hrefBad = kind === 'url' && href.trim() !== '' && !isSiteHref(href.trim());
  const error = `${uid}-href-error`;

  return (
    <>
      <div aria-hidden="true" className="fixed inset-0 z-[20]" onClick={props.onClose} />
      <div
        ref={box}
        role="dialog"
        aria-label={t('designer:canvas.style.link', 'Link')}
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return;
          event.preventDefault();
          event.stopPropagation();
          props.onClose();
        }}
        className="absolute inset-x-0 top-[calc(100%+6px)] z-[21] flex flex-col gap-1 rounded-xl border border-border bg-surface p-2 shadow-[0_16px_40px_rgba(10,10,20,.18)]"
      >
        <div role="radiogroup" aria-label={t('designer:canvas.link.to', 'Link to')} className="flex flex-col gap-1">
          {kinds.map((one) => {
            const on = one === kind;
            const off = (one === 'row' && !inData) || ((one === 'mail' || one === 'tel') && settings[one].length === 0) || ((one === 'page' || one === 'row') && pages.length === 0);
            const control = `${uid}-${one}`;
            return (
              <div key={one} className={`flex flex-col gap-1.5 rounded-lg p-1.5 ${on ? 'bg-surface-2' : ''}`}>
                <label className={`flex items-center gap-2 text-[12.5px] font-bold ${off ? 'opacity-55' : 'cursor-pointer'}`}>
                  <input type="radio" name={`${uid}-kind`} checked={on} disabled={off} onChange={() => choose(one)} className="size-4 accent-[var(--accent)]" />
                  {kindName(one)}
                </label>
                {on ? (
                  <div className="ps-6">
                    {one === 'url' ? (
                      <>
                        <input
                          id={control}
                          aria-label={kindName('url')}
                          aria-invalid={hrefBad}
                          aria-describedby={hrefBad ? error : undefined}
                          dir="ltr"
                          spellCheck={false}
                          placeholder="https://"
                          className={`${FIELD} ${MONO} ${hrefBad ? 'border-danger' : ''}`}
                          value={href}
                          onChange={(event) => {
                            setHref(event.target.value);
                            const next = event.target.value.trim();
                            if (isSiteHref(next)) props.onChange({ kind: 'url', href: next });
                          }}
                        />
                        {hrefBad ? (
                          <p id={error} className="m-0 mt-1 flex items-center gap-1.5 text-[11.5px] font-semibold text-danger">
                            <CircleX aria-hidden="true" className="size-[13px] shrink-0" />
                            {t('designer:canvas.link.urlBad', 'Use a whole address that starts with https://')}
                          </p>
                        ) : null}
                      </>
                    ) : one === 'form' ? (
                      <select id={control} aria-label={kindName('form')} className={FIELD} value={props.link.kind === 'form' ? (props.link.form ?? '') : ''} onChange={(event) => props.onChange(event.target.value === '' ? { kind: 'form' } : { kind: 'form', form: event.target.value })}>
                        <option value="">{formName(document, undefined)}</option>
                        {forms.map((form) => (
                          <option key={form} value={form}>
                            {formName(document, form)}
                          </option>
                        ))}
                      </select>
                    ) : one === 'page' || one === 'row' ? (
                      <select id={control} aria-label={kindName(one)} className={FIELD} value={props.link.kind === one ? props.link.page : (pages[0] ?? '')} onChange={(event) => props.onChange({ kind: one, page: event.target.value })}>
                        {pages.map((page) => (
                          <option key={page} value={page}>
                            {pageTitle(document, page, props.language)}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <select id={control} aria-label={kindName(one)} className={`${FIELD} ${MONO}`} value={props.link.kind === one ? props.link.setting : (settings[one][0] ?? '')} onChange={(event) => props.onChange({ kind: one, setting: event.target.value })}>
                        {settings[one].map((setting) => (
                          <option key={setting} value={setting}>
                            {setting}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
