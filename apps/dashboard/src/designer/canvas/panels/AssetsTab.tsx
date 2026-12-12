// SPDX-License-Identifier: AGPL-3.0-only
/**
 * ASSETS: the site's pictures and fonts.
 *
 * Pictures are the site's spots, each with its credit and its licence; a new
 * one comes through the chat (drop it there) or Pictures › Apply, which work
 * on trials too. While the Site tab is choosing an icon or a logo, each
 * picture is a button that sets it. Fonts are the faces the theme carries,
 * each under its licence (the OFL for every family the site ships).
 */
import { useId, type ReactNode } from 'react';
import { ImagePlus } from 'lucide-react';
import { SITE_SYSTEM_FACES, type SiteDocument, type SitePicture } from '@adminium/site';

import { t } from '../../../i18n/t.js';

export interface AssetPicture {
  /** The spot's name, unique in the site. */
  id: string;
  /** What it shows, and its credit ("Pizza in the oven · Unsplash"). */
  label: string;
  /** Its licence ("Unsplash Licence", "CC0", "Your own"). */
  licence: string;
  /** The picture as the document stores it. */
  picture: SitePicture;
  /** The host draws it (it knows where the files are). */
  thumb?: ReactNode;
}

export interface AssetsTabProps {
  document: SiteDocument;
  pictures: readonly AssetPicture[];
  readOnly?: boolean;
  /** The icon or the logo is being chosen. */
  choosing?: 'icon' | 'logo' | 'page' | 'element' | null;
  onChoose?: (picture: AssetPicture) => void;
  onCancelChoose?: () => void;
  /** "Add a picture": the host opens the chat's attach or Pictures › Apply. */
  onAddPicture?: () => void;
}

const LABEL = 'm-0 text-[11.5px] font-extrabold text-fg-muted';

export function AssetsTab(props: AssetsTabProps): ReactNode {
  const faces = props.document.theme?.fonts.faces ?? [];
  const choosing = props.choosing ?? null;
  const note = useId();
  const what = choosing === 'icon' ? t('designer:canvas.site.icon', 'Icon') : t('designer:canvas.site.logo', 'Logo');
  return (
    <div className="flex flex-col gap-2.5 px-3.5 pt-3 pb-4">
      <h3 className={LABEL}>{t('designer:canvas.assets.pictures', 'Pictures')}</h3>
      {choosing !== null ? (
        <p role="status" className="m-0 flex items-center gap-2 rounded-lg bg-info-soft px-2.5 py-1.5 text-[12px] font-semibold text-fg">
          <span className="flex-1">{choosing === 'page' ? t('designer:canvas.assets.choosingPage', 'Choose the picture a shared link to this page shows.') : choosing === 'element' ? t('designer:canvas.assets.choosingElement', 'Choose the picture to show in its place. Its alt text stays.') : t('designer:canvas.assets.choosing', 'Choose a picture for the {what}.', { what })}</span>
          <button type="button" onClick={props.onCancelChoose} className="rounded-md px-1.5 text-[12px] font-bold text-accent hover:bg-surface">
            {t('designer:canvas.cancel', 'Cancel')}
          </button>
        </p>
      ) : null}
      {props.pictures.length === 0 ? <p className="m-0 text-[12px] text-fg-muted">{t('designer:canvas.assets.none', 'No pictures yet.')}</p> : null}
      <ul className="m-0 grid list-none grid-cols-2 gap-2.5 p-0">
        {props.pictures.map((one) => {
          const body = (
            <>
              <span className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-[9px] border border-border-strong bg-surface-2">{one.thumb ?? null}</span>
              <span className="text-[11px] font-semibold leading-[1.35] text-fg">{one.label}</span>
              <span className="self-start whitespace-nowrap rounded-full bg-surface-3 px-[7px] py-0.5 text-[10.5px] font-bold text-fg-muted">{one.licence}</span>
            </>
          );
          return (
            <li key={one.id} className="min-w-0">
              {choosing !== null && props.readOnly !== true ? (
                <button type="button" aria-label={choosing === 'icon' || choosing === 'logo' ? t('designer:canvas.assets.use', 'Use {picture} as the {what}', { picture: one.label, what }) : t('designer:canvas.assets.usePicture', 'Use {picture}', { picture: one.label })} onClick={() => props.onChoose?.(one)} className="flex w-full flex-col gap-[5px] rounded-[10px] p-0.5 text-start hover:bg-surface-2">
                  {body}
                </button>
              ) : (
                <div className="flex flex-col gap-[5px]">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
      {props.readOnly !== true ? (
        <>
          <button type="button" aria-describedby={note} disabled={props.onAddPicture === undefined} onClick={props.onAddPicture} className="inline-flex h-7 items-center gap-1.5 self-start rounded-lg border border-border-strong bg-surface px-2.5 text-[12px] font-bold text-fg hover:bg-surface-2 disabled:opacity-45">
            <ImagePlus aria-hidden="true" className="size-3.5" />
            {t('designer:canvas.assets.add', 'Add a picture')}
          </button>
          <p id={note} className="m-0 text-[11.5px] leading-normal text-fg-muted">
            {t('designer:canvas.assets.addNote', 'Drop a picture in the chat, or use Pictures › Apply.')}
          </p>
        </>
      ) : null}
      <div aria-hidden="true" className="my-1 h-px bg-border" />
      <h3 className={LABEL}>{t('designer:canvas.assets.fonts', 'Fonts')}</h3>
      {faces.length === 0 ? <p className="m-0 text-[12px] text-fg-muted">{t('designer:canvas.assets.noFonts', 'The visitor’s own system fonts.')}</p> : null}
      {faces.map((face) => {
        const system = (SITE_SYSTEM_FACES as readonly string[]).includes(face.family);
        return (
          <div key={face.family} className="flex items-center gap-2.5 rounded-[10px] border border-border bg-surface-2 px-2.5 py-2">
            <span aria-hidden="true" className="font-[family-name:var(--adm-font)] text-[20px] leading-none text-fg" style={{ '--adm-font': `'${face.family}', ${system ? 'system-ui' : 'serif'}` }}>
              Aa
            </span>
            <span className="text-[12px] font-bold">{system ? t('designer:canvas.assets.systemFont', '{family} · the visitor’s own', { family: face.family }) : t('designer:canvas.assets.oflFont', '{family} · SIL OFL 1.1', { family: face.family })}</span>
          </div>
        );
      })}
    </div>
  );
}
