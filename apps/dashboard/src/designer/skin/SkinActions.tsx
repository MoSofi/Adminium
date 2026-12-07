// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What a person does with a skin:
 *
 *  - **Use on this shop**: after the dialog (`SkinUseDialog`: preview first,
 *    then where), the shop's own package (a `local-` key, its version moved on
 *    when that version is already here), uploaded and used on the shops
 *    chosen. On a server where the operator checks packages first, it waits
 *    for that check.
 *  - **Download package**: the same package, saved.
 *  - **Submit to the catalog**: the catalog package saved, then the
 *    site's submit page opened with the app and name filled; the person adds
 *    the file there (no site fills another site's file field). Only when the
 *    catalog's check has nothing that must be fixed.
 */
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { ApiError } from '../../app/api.js';
import { t } from '../../i18n/t.js';
import { designerApi, type DesignerSession, type SkinState } from '../api.js';
import { SkinUseDialog, type UseChoice } from './SkinUseDialog.js';

/** The site's submit page. */
export const SUBMIT_URL = 'https://adminium.dev/skins/submit/';

function save(fileName: string, base64: string): void {
  const bytes = Uint8Array.from(atob(base64), (ch) => ch.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/gzip' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function SkinActions({ session, state, catalog }: { session: DesignerSession; state: SkinState; catalog: boolean }) {
  const [busy, setBusy] = useState<'use' | 'download' | 'submit' | null>(null);
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const [choosing, setChoosing] = useState(false);
  const queries = useQueryClient();
  const must = (state.review?.findings ?? []).filter((finding) => finding.level === 'must-fix');
  const name = state.skin?.name ?? session.title;

  const act = async (which: 'use' | 'download' | 'submit', step: () => Promise<string>) => {
    setBusy(which);
    setSaid(null);
    try {
      setSaid({ ok: true, text: await step() });
    } catch (error) {
      setSaid({ ok: false, text: error instanceof ApiError || error instanceof Error ? error.message : String(error) });
    } finally {
      setBusy(null);
    }
  };

  const use = ({ shops }: UseChoice) => {
    setChoosing(false);
    return act('use', async () => {
      const packed = await designerApi.packSkin(session.id, 'private');
      const uploaded = await designerApi.uploadSkin(Uint8Array.from(atob(packed.tarball), (ch) => ch.charCodeAt(0)), packed.integrity);
      if (uploaded.held) return t('designer:skin.held', '{name} {version} is held until the server’s operator checks it. Once it passes, use it from Studio › Add-ons › Skins.', { name, version: packed.version });
      await designerApi.useSkin(packed.key, packed.version, shops);
      await queries.invalidateQueries({ queryKey: ['designer', 'session', session.id, 'skin'] });
      return t('designer:skin.used', '{name} {version} is on {shop} now.', { name, version: packed.version, shop: shops.join(', ') });
    });
  };
  const download = () =>
    act('download', async () => {
      const packed = await designerApi.packSkin(session.id, 'private');
      save(packed.fileName, packed.tarball);
      return t('designer:skin.downloaded', 'Saved {file}.', { file: packed.fileName });
    });
  const submit = () =>
    act('submit', async () => {
      const packed = await designerApi.packSkin(session.id, 'catalog');
      save(packed.fileName, packed.tarball);
      window.open(`${SUBMIT_URL}?${new URLSearchParams({ app: state.app, name }).toString()}`, '_blank', 'noopener');
      return t('designer:skin.submitted', 'Saved {file}. Add it on the page that opened, and the catalog’s check runs.', { file: packed.fileName });
    });

  const blocked = must.length > 0;
  const button = 'inline-flex h-[34px] items-center justify-center rounded-[10px] px-3 text-[13px] font-bold focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-45';
  return (
    <section className="flex flex-col gap-2 border-t border-border pt-4">
      <button type="button" onClick={() => setChoosing(true)} aria-haspopup="dialog" disabled={busy !== null || blocked} className={`${button} bg-accent text-accent-fg`}>
        {busy === 'use' ? t('designer:skin.using', 'Putting it on the shop…') : t('designer:skin.use', 'Use on this shop')}
      </button>
      <div className="flex gap-2">
        <button type="button" onClick={() => void download()} disabled={busy !== null || blocked} className={`${button} flex-1 border border-border-strong bg-surface text-fg hover:bg-surface-2`}>
          {t('designer:skin.download', 'Download package')}
        </button>
        <button type="button" onClick={() => void submit()} disabled={busy !== null || blocked || !catalog} className={`${button} flex-1 border border-border-strong bg-surface text-fg hover:bg-surface-2`}>
          {t('designer:skin.submit', 'Submit to the catalog')}
        </button>
      </div>
      {blocked ? (
        <p className="m-0 text-[12px] text-fg-muted">{t('designer:skin.fixFirst', 'Fix what must be fixed first: {words}', { words: must[0]?.words ?? '' })}</p>
      ) : !catalog ? (
        <p className="m-0 text-[12px] text-fg-muted">{t('designer:skin.catalogOff', 'To submit it, turn on “For the catalog” and fix what that check finds.')}</p>
      ) : null}
      {choosing ? <SkinUseDialog session={session} state={state} onClose={() => setChoosing(false)} onUse={(choice) => void use(choice)} /> : null}
      {said === null ? null : (
        <p role={said.ok ? 'status' : 'alert'} className={`m-0 text-[12.5px] ${said.ok ? 'text-fg' : 'text-danger'}`}>
          {said.text}
        </p>
      )}
    </section>
  );
}
