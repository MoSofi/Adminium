// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "Use on this shop" (comp D1, D1–D4): before the skin goes on the shop, the
 * person is offered one more look and told exactly where it goes.
 *
 *  1. **Preview on your shop first**: the shop wearing the skin as this
 *     person's draft, in a tab of its own (on a server with a preview address,
 *     that address; otherwise the shop's own preview ticket). Visitors see
 *     nothing of it.
 *  2. **Where**: every customer page of the shop the session previews (the
 *     shop's own choice, owner ruling A of 2026-12-07: one surface is chosen on
 *     the surfaces page, never here), and "Also" each other shop of the app.
 *     While Studio › Skins puts one skin on every install, the shop's choice
 *     is kept and worn once that is turned off; the dialog says so.
 *
 * On a server whose operator checks packages first (`packageReview`), the
 * button sends it for that check instead (CD72). When the shop's package is
 * already here at the version its manifest says, the person is asked to save
 * it as the next version first (D4): a version can't change once it is live.
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, Modal, ModalBody, ModalFooter, ModalHeader } from '@adminium/ui';

import { ApiError } from '../../app/api.js';
import { systemInfoQuery } from '../../app/capabilities.js';
import { t } from '../../i18n/t.js';
import { skinsQuery } from '../../studio/add-ons/skinsApi.js';
import { designerApi, type DesignerSession, type SkinState } from '../api.js';
import { SKINS_PAGE } from '../parts/chat.js';

/** What the dialog hands back: the shops to use it on. */
export interface UseChoice {
  shops: string[];
}

/** The shop wearing the skin as this person's draft, in a new tab: the preview address when there is one. */
async function previewTab(session: DesignerSession, state: SkinState, address: string): Promise<void> {
  let url: string;
  try {
    url = (await designerApi.skinFrame(session.id)).url;
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 404) throw error;
    const draft = await designerApi.stageSkinDraft(address, 'main', state.files);
    url = (await designerApi.previewSkinDraft(address, 'main', draft.draftId)).url;
  }
  window.open(url, '_blank', 'noopener');
}

export function SkinUseDialog({ session, state, onClose, onUse }: { session: DesignerSession; state: SkinState; onClose: () => void; onUse: (choice: UseChoice) => void }) {
  const address = session.skin?.address ?? session.skin?.app ?? session.appKey;
  const review = useQuery(systemInfoQuery()).data?.packageReview === true;
  // The app's other shops and the every-install switch, as Studio › Skins reads them (no catalog fetch).
  const list = useQuery({ ...skinsQuery(false), retry: false }).data;
  const others = (list?.installs?.[state.app] ?? []).filter((one) => one !== address);
  const everyInstall = list?.everyInstall?.[state.app] ?? null;
  const [also, setAlso] = useState<string[]>([]);
  const [failed, setFailed] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const [confirmNext, setConfirmNext] = useState(false);
  const local = state.local;
  const moves = local !== null && local.next !== local.version;

  const preview = async () => {
    setOpening(true);
    setFailed(null);
    try {
      await previewTab(session, state, address);
    } catch (error) {
      setFailed(error instanceof Error ? error.message : String(error));
    } finally {
      setOpening(false);
    }
  };
  const go = () => onUse({ shops: [address, ...others.filter((one) => also.includes(one))] });
  const step = 'flex size-6 shrink-0 items-center justify-center rounded-full bg-surface-3 text-[12px] font-extrabold text-fg';

  if (confirmNext && local !== null) {
    return (
      <Modal open onOpenChange={(open) => (open ? undefined : setConfirmNext(false))} role="alertdialog" size="sm" className="max-w-[460px]">
        <ModalHeader
          title={t('designer:skin.useNextTitle', 'Version {version} is live on {shop}. Save this as {next} and use it?', { version: local.version, shop: address, next: local.next })}
          subtitle={t('designer:skin.useNextBody', 'A version can’t change once it is live.')}
          closeLabel={t('designer:skin.useClose', 'Close')}
          hideClose
          className="px-6 pt-6"
        />
        <div className="flex justify-end gap-2.5 px-6 pb-6 pt-2">
          <Button variant="secondary" autoFocus onClick={() => setConfirmNext(false)}>
            {t('designer:skin.useCancel', 'Cancel')}
          </Button>
          <Button onClick={go}>{t('designer:skin.useSaveAs', 'Save as {next}', { next: local.next })}</Button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal open onOpenChange={(open) => (open ? undefined : onClose())} className="max-w-[580px]">
      <ModalHeader title={t('designer:skin.use', 'Use on this shop')} closeLabel={t('designer:skin.useClose', 'Close')} />
      <ModalBody>
        <ol className="m-0 flex list-none flex-col gap-5 p-0">
          <li className="flex items-start gap-3">
            <span aria-hidden="true" className={step}>
              1
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-2.5">
              <h3 className="m-0 mt-0.5 text-[13.5px] font-extrabold">{t('designer:skin.useStep1', 'Preview on your shop first')}</h3>
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="secondary" loading={opening} onClick={() => void preview()}>
                  {review ? t('designer:skin.usePreviewOnly', 'Preview (only you, on this server’s preview address)') : t('designer:skin.usePreviewOn', 'Preview on {shop}', { shop: address })}
                </Button>
                <span className="min-w-[200px] flex-1 text-[12.5px] leading-normal text-fg-muted">
                  {review ? t('designer:skin.useNothingOperator', 'Nothing changes for your visitors until the operator has checked it.') : t('designer:skin.useNothingYet', 'Nothing changes for your visitors until you press Make it live.')}
                </span>
              </div>
              {failed === null ? null : (
                <p role="alert" className="m-0 text-[12.5px] text-danger">
                  {failed}
                </p>
              )}
            </div>
          </li>
          <li className="flex items-start gap-3">
            <span aria-hidden="true" className={step}>
              2
            </span>
            <fieldset className="m-0 flex min-w-0 flex-1 flex-col gap-2 border-0 p-0">
              <legend className="m-0 mt-0.5 p-0 text-[13.5px] font-extrabold">{t('designer:skin.useWhere', 'Where')}</legend>
              <p className="m-0 mt-1 text-[13px] font-semibold text-fg">{t('designer:skin.useEvery', 'Every customer page of {shop}', { shop: address })}</p>
              <p className="m-0 text-[12.5px] leading-normal text-fg-muted">{t('designer:skin.useOwnPick', 'A page with a skin of its own keeps it: choose one page’s skin on the surfaces page.')}</p>
              {everyInstall !== null && everyInstall.key !== local?.key ? (
                <div className="flex flex-col gap-1 rounded-[10px] border border-border bg-surface-2 px-3 py-2.5 text-[12.5px] leading-normal">
                  <span>{t('designer:skin.useSwitchOn', 'Every install of {app} wears {skin}, set in Studio › Skins. {shop} keeps this as its own choice and wears it once that is turned off.', { app: state.app, skin: everyInstall.key, shop: address })}</span>
                  <a href={SKINS_PAGE} className="self-start font-bold text-accent underline-offset-2 hover:underline">
                    {t('designer:skin.useOpenSkins', 'Open Studio › Skins')}
                  </a>
                </div>
              ) : null}
              {others.length === 0 ? null : <div className="my-1 h-px bg-border" />}
              {others.map((one) => (
                <label key={one} className="flex min-h-[28px] cursor-pointer items-center gap-2.5 text-[13px] font-semibold">
                  <input type="checkbox" checked={also.includes(one)} onChange={(event) => setAlso(event.target.checked ? [...also, one] : also.filter((other) => other !== one))} />
                  {t('designer:skin.useAlso', 'Also {shop}', { shop: one })}
                </label>
              ))}
            </fieldset>
          </li>
        </ol>
      </ModalBody>
      <ModalFooter>
        {review ? <p className="m-0 me-auto max-w-[250px] text-[12.5px] leading-normal text-fg-muted">{t('designer:skin.useOperatorNote', 'This server’s operator checks every skin before it is worn. {shop} keeps its look until then.', { shop: address })}</p> : null}
        <Button variant="secondary" onClick={onClose}>
          {t('designer:skin.useCancel', 'Cancel')}
        </Button>
        <Button onClick={() => (moves ? setConfirmNext(true) : go())}>{review ? t('designer:skin.useSendCheck', 'Send for the operator’s check') : t('designer:skin.useLive', 'Make it live')}</Button>
      </ModalFooter>
    </Modal>
  );
}
