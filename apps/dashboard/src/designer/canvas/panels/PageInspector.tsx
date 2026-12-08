// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE PAGE, when nothing is selected: its title and description (words, in
 * the language being edited; a shared link shows them), its address, the
 * picture a shared link shows, and whether the site's header and footer
 * show on it.
 */
import { useId, useState, type ReactNode } from 'react';
import { File, ImagePlus } from 'lucide-react';
import { wordText, type SiteOp, type SitePicture } from '@adminium/site';

import { t } from '../../../i18n/t.js';
import type { CanvasDoc } from '../model.js';
import type { CanvasView } from '../useCanvasView.js';
import { Check, FIELD, MONO, Prop, SEC_BUTTON } from './controls.js';
import { addressProblem, DESCRIPTION_MAX } from './styleModel.js';

export interface PageInspectorProps {
  doc: CanvasDoc;
  view: CanvasView;
  page: string;
  language: string;
  readOnly?: boolean;
  /** "Choose a picture" for the page's shared link: the host opens Assets. */
  onChoosePicture?: () => void;
  drawPicture?: (picture: SitePicture) => ReactNode;
}

export function PageInspector(props: PageInspectorProps): ReactNode {
  const { doc, view } = props;
  const document = doc.document;
  const page = document.pages.find((one) => one.id === props.page);
  const uid = useId();
  const [drafts, setDrafts] = useState<{ title?: string; description?: string; address?: string }>({});
  if (page === undefined) return null;
  const dis = props.readOnly === true;
  const first = props.language === document.defaultLanguage;
  const run = (ops: SiteOp[], group?: string) => {
    const outcome = doc.apply(ops, group);
    if (!outcome.ok) view.toast('warn', t('designer:canvas.couldNot', 'Couldn’t change that: {reason}', { reason: outcome.message }));
  };
  const own = (key: string) => {
    const word = document.words[props.language]?.[key];
    return typeof word === 'string' ? word : '';
  };
  const word = (field: 'title' | 'description', text: string) => {
    setDrafts((now) => ({ ...now, [field]: text }));
    // The first language's title and description can't be empty: an emptied field waits for the next letter.
    if (text.trim() === '' && first) return;
    run([{ op: 'word', language: props.language, key: page[field], value: text.trim() === '' ? null : text }], `page-${field}-${page.id}`);
  };
  const blur = (field: 'title' | 'description' | 'address') => () => setDrafts(({ [field]: _gone, ...rest }) => rest);
  const title = wordText(document, page.title, props.language) || `/${page.address}`;
  const description = drafts.description ?? own(page.description);
  const address = drafts.address ?? page.address;
  const problem = drafts.address === undefined ? null : addressProblem(document, page.id, address);
  const count = `${uid}-count`;
  const hint = `${uid}-hint`;
  const flag = (key: 'hideHeader' | 'hideFooter', on: boolean) => run([on ? { op: 'set', target: { page: page.id }, key, value: true } : { op: 'set', target: { page: page.id }, key }]);

  return (
    <div>
      <div className="flex items-center gap-2 border-b border-border px-3.5 py-3">
        <File aria-hidden="true" className="size-[15px] text-fg-muted" />
        <h2 className="m-0 truncate text-[14px] font-extrabold">{title}</h2>
      </div>
      <div className="flex flex-col gap-3.5 px-3.5 py-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${uid}-title`} className="text-[12px] font-bold text-fg-muted">
            {t('designer:canvas.page.title', 'Title')}
          </label>
          <input id={`${uid}-title`} className={FIELD} readOnly={dis} maxLength={70} value={drafts.title ?? own(page.title)} placeholder={wordText(document, page.title, props.language)} onChange={(event) => word('title', event.target.value)} onBlur={blur('title')} />
        </div>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center">
            <label htmlFor={`${uid}-description`} className="text-[12px] font-bold text-fg-muted">
              {t('designer:canvas.page.description', 'Description')}
            </label>
            <span id={count} dir="ltr" className={`ms-auto text-[11px] text-fg-muted ${MONO}`}>
              {`${String(description.length)}/${String(DESCRIPTION_MAX)}`}
            </span>
          </div>
          <textarea
            id={`${uid}-description`}
            rows={3}
            readOnly={dis}
            maxLength={DESCRIPTION_MAX}
            aria-describedby={count}
            value={description}
            placeholder={wordText(document, page.description, props.language)}
            onChange={(event) => word('description', event.target.value)}
            onBlur={blur('description')}
            className="w-full rounded-[9px] border border-fg-subtle bg-surface-2 px-2.5 py-2 text-[12.5px] leading-[1.45] text-fg"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${uid}-address`} className="text-[12px] font-bold text-fg-muted">
            {t('designer:canvas.page.address', 'Address')}
          </label>
          <input
            id={`${uid}-address`}
            dir="ltr"
            spellCheck={false}
            readOnly={dis}
            aria-invalid={problem !== null}
            aria-describedby={hint}
            className={`${FIELD} ${MONO} ${problem === null ? '' : 'border-danger'}`}
            value={address}
            onChange={(event) => {
              const next = event.target.value.trim().toLowerCase();
              setDrafts((now) => ({ ...now, address: next }));
              if (next !== page.address && addressProblem(document, page.id, next) === null) run([{ op: 'set', target: { page: page.id }, key: 'address', value: next }], `page-address-${page.id}`);
            }}
            onBlur={blur('address')}
          />
          <p id={hint} className={`m-0 text-[11.5px] leading-[1.45] ${problem === null ? 'text-fg-muted' : 'font-semibold text-danger'}`}>
            {problem === 'reserved'
              ? t('designer:canvas.page.addressReserved', 'That address belongs to the server. Choose another.')
              : problem === 'taken'
                ? t('designer:canvas.page.addressTaken', 'Another page has that address.')
                : t('designer:canvas.page.addressHint', 'Addresses use lower-case letters, digits and dashes.')}
          </p>
        </div>
        <Prop label={t('designer:canvas.page.picture', 'Social picture')}>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={dis || props.onChoosePicture === undefined}
              aria-label={page.picture === undefined ? t('designer:canvas.page.pictureNone', 'Social picture: none. Choose a picture') : t('designer:canvas.page.pictureChange', 'Social picture: chosen. Change it')}
              onClick={props.onChoosePicture}
              className="flex h-[72px] w-[128px] items-center justify-center overflow-hidden rounded-[10px] border-[1.5px] border-dashed border-fg-subtle bg-surface-2 text-fg-muted hover:bg-surface-3 disabled:cursor-not-allowed"
            >
              {page.picture !== undefined && props.drawPicture !== undefined ? props.drawPicture(page.picture) : <ImagePlus aria-hidden="true" className="size-5" />}
            </button>
            {page.picture === undefined ? null : (
              <button type="button" disabled={dis} onClick={() => run([{ op: 'set', target: { page: page.id }, key: 'picture' }])} className={SEC_BUTTON}>
                {t('designer:canvas.page.pictureRemove', 'Take it off')}
              </button>
            )}
          </div>
        </Prop>
        <div className="flex flex-col">
          <Check label={t('designer:canvas.page.hideHeader', 'Hide the header on this page')} disabled={dis} checked={page.hideHeader === true} onChange={(on) => flag('hideHeader', on)} />
          <Check label={t('designer:canvas.page.hideFooter', 'Hide the footer on this page')} disabled={dis} checked={page.hideFooter === true} onChange={(on) => flag('hideFooter', on)} />
        </div>
      </div>
    </div>
  );
}
