// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Studio › Add-ons › Skins: the catalog's skins for the apps this server
 * runs, as the server judges them.
 *
 * Each card says who made it ("Published by …, reviewed and approved by
 * Adminium"), its languages, and whether it fits the app this server serves
 * (one build per app, so a fit is per app: a skin that doesn't fit shows its
 * line and nothing to press). One that fits can be installed and used on
 * every install of its app in one go, previewed on the shop first, and
 * chosen for every install (the switch), which wears it on each surface that
 * follows its install while a surface with its own pick keeps it. A
 * withdrawn skin says why; copies already installed keep working.
 *
 * The list is fetched again from the catalog when this view opens.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert, Badge, Button, Card, CardBody, EmptyState, Modal, ModalBody, ModalFooter, ModalHeader } from '@adminium/ui';
import { Palette } from 'lucide-react';
import { availableLocales } from '@adminium/i18n';

import { getI18nInstance, t } from '../../i18n/t.js';
import { downloadAddOn, getAddOnJob } from './addOnsApi.js';
import { localized, previewOnShop, setEveryInstall, SKINS_QUERY_KEY, skinsQuery, useSkinOn, type CatalogSkin, type EveryInstallReply } from './skinsApi.js';

const language = (): string => getI18nInstance()?.language ?? 'en';

/** The fit line a card shows. */
export function fitLine(skin: CatalogSkin): string {
  if (skin.fit.fits) return t('studio:addOns.skins.fits', 'Fits {app} on this server', { app: skin.app.key });
  if (skin.fit.why === 'NO_APP') return t('studio:addOns.skins.noApp', '{app} is not on this server', { app: skin.app.key });
  return t('studio:addOns.skins.needsUpdate', 'Needs a newer {app}: update the app first', { app: skin.app.key });
}

/** The languages shoppers can pick on this server, as tags (`de-DE`). */
const shopperLanguages = (): string[] => availableLocales().map((entry) => entry.tag);

/**
 * The languages shoppers can pick here that the skin has no words in, as tags; null when it has them all (or says
 * nothing about its languages). Those shoppers see the skin's default words until somebody writes theirs.
 */
export function languageGap(skin: CatalogSkin, shoppers: readonly string[] = shopperLanguages()): string[] | null {
  if (skin.languages.length === 0) return null;
  const missing = shoppers.filter((tag) => {
    const base = tag.split('-')[0] ?? tag;
    return !skin.languages.some((l) => l === tag || l === base);
  });
  return missing.length === 0 ? null : missing;
}

/** `a` is newer than `b`, by their numbers (`1.10.0` after `1.9.2`). */
export function newerVersion(a: string, b: string): boolean {
  const pa = a.split(/[.-]/).map((part) => Number(part));
  const pb = b.split(/[.-]/).map((part) => Number(part));
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) > (pb[i] ?? 0);
  return false;
}

/** What an update brings: the catalog's lines for each version newer than the newest one installed here. */
export function changesSince(skin: CatalogSkin): { version: string; line: Record<string, string> }[] {
  const newest = skin.installed.reduce<string | null>((top, version) => (top === null || newerVersion(version, top) ? version : top), null);
  return (skin.changes ?? []).filter((change) => newest === null || newerVersion(change.version, newest));
}

export function SkinsView({ jobPollMs = 800 }: { jobPollMs?: number }) {
  const queryClient = useQueryClient();
  const list = useQuery(skinsQuery(true));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ skin: CatalogSkin; on: boolean } | null>(null);
  const [changed, setChanged] = useState<EveryInstallReply | null>(null);
  /** "Use on…": the skin being installed (or updated), and the shops ticked. */
  const [useOn, setUseOn] = useState<{ skin: CatalogSkin; update: boolean; shops: string[] } | null>(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: SKINS_QUERY_KEY });
  const act = async (key: string, work: () => Promise<void>) => {
    setBusy(key);
    setError(null);
    setDone(null);
    try {
      await work();
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(null);
    }
  };
  const download = async (skin: CatalogSkin) => {
    const { jobId } = await downloadAddOn(skin.key, skin.version);
    for (;;) {
      const job = await getAddOnJob(jobId);
      if (job.status === 'succeeded') return;
      if (job.status === 'failed' || job.status === 'cancelled') throw new Error(job.lastError ?? t('studio:addOns.job.failed', 'The download did not finish. Nothing was installed.'));
      await new Promise((resolve) => setTimeout(resolve, jobPollMs));
    }
  };

  if (list.isPending) return <p className="text-sm text-fg-muted">{t('studio:addOns.skins.loading', 'Looking for skins…')}</p>;
  if (list.isError) return <Alert tone="danger" title={t('studio:addOns.skins.unreachable', 'The skins list could not be read')}>{list.error.message}</Alert>;
  const data = list.data;

  return (
    <div className="flex flex-col gap-4">
      {!data.online && (
        <Alert tone="info" title={t('studio:addOns.skins.offline', 'The online catalog is off')}>
          {t('studio:addOns.skins.offlineBody', 'Switch the online catalog on under Browse to see the skins made for your apps.')}
        </Alert>
      )}
      {data.refusal !== null && (
        <Alert tone="warn" title={t('studio:addOns.skins.stale', 'The catalog could not be reached')}>
          {t('studio:addOns.skins.staleBody', 'These are the skins it listed last time.')}
        </Alert>
      )}
      {error !== null && <Alert tone="danger" title={t('studio:addOns.error', 'Something went wrong')}>{error}</Alert>}
      {done !== null && <Alert tone="pos" title={done} />}
      {changed !== null && (
        <Alert tone="info" title={t('studio:addOns.skins.switchDone', 'Every install of {app} now follows this choice', { app: changed.appKey })}>
          <ul className="list-disc ps-5">
            {changed.installs.map((install) => (
              <li key={install.address}>
                {install.keeps.length === 0
                  ? t('studio:addOns.skins.switchAll', '{shop}: every surface', { shop: install.address })
                  : t('studio:addOns.skins.switchKeeps', '{shop}: {kept} keep their own choice', { shop: install.address, kept: install.keeps.map((k) => k.id).join(', ') })}
              </li>
            ))}
          </ul>
        </Alert>
      )}

      {data.skins.length === 0 && data.withdrawn.length === 0 ? (
        <EmptyState icon={<Palette aria-hidden />} title={t('studio:addOns.skins.empty', 'No skins for your apps yet')} body={t('studio:addOns.skins.emptyBody', 'Skins made for the apps on this server will show here.')} />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2" aria-label={t('studio:addOns.skins.listLabel', 'Skins')}>
          {data.skins.map((skin) => {
            const name = localized(skin.name, language());
            const chosen = data.everyInstall[skin.app.key];
            const isChosen = chosen?.key === skin.key;
            const installed = skin.installed.includes(skin.version);
            const update = !installed && skin.installed.length > 0;
            return (
              <li key={skin.key}>
                <Card>
                  <CardBody className="flex flex-col gap-2">
                    {skin.shots[0] !== undefined && <img src={skin.shots[0].thumb ?? skin.shots[0].src} alt="" className="aspect-video w-full rounded-xl object-cover" loading="lazy" />}
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-base font-semibold">{name}</h3>
                      <Badge tone={skin.fit.fits ? 'pos' : 'neutral'}>{skin.fit.fits ? t('studio:addOns.skins.fitsChip', 'Fits') : t('studio:addOns.skins.noFitChip', 'Does not fit')}</Badge>
                    </div>
                    <p className="text-sm text-fg-muted">{localized(skin.tagline, language())}</p>
                    <p className="text-sm">{t('studio:addOns.skins.publishedBy', 'Published by {author}, reviewed and approved by Adminium', { author: skin.author.name })}</p>
                    {skin.languages.length > 0 && <p className="text-xs text-fg-subtle">{t('studio:addOns.skins.languages', 'In full: {languages}', { languages: skin.languages.join(', ') })}</p>}
                    {languageGap(skin) !== null && (
                      <p role="note" className="text-xs text-warn">
                        {t('studio:addOns.skins.languageGap', 'Not in {language}: shoppers reading it see the skin’s {fallback} words.', { language: (languageGap(skin) ?? []).join(', '), fallback: skin.languages.find((l) => l === 'en' || l.startsWith('en-')) ?? skin.languages[0] ?? '' })}
                      </p>
                    )}
                    <p className="text-xs text-fg-subtle">{fitLine(skin)}</p>
                    <details className="text-xs">
                      <summary className="cursor-pointer text-fg-muted">{t('studio:addOns.skins.details', 'Details')}</summary>
                      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                        <dt className="text-fg-subtle">{t('studio:addOns.skins.version', 'Version')}</dt>
                        <dd>{skin.version}</dd>
                        <dt className="text-fg-subtle">{t('studio:addOns.skins.license', 'Licence')}</dt>
                        <dd>{skin.license}</dd>
                        {skin.fonts.length > 0 && (
                          <>
                            <dt className="text-fg-subtle">{t('studio:addOns.skins.fonts', 'Fonts')}</dt>
                            <dd>{skin.fonts.map((f) => `${f.family} (${f.license})`).join(', ')}</dd>
                          </>
                        )}
                        {skin.size !== null && (
                          <>
                            <dt className="text-fg-subtle">{t('studio:addOns.skins.size', 'Size')}</dt>
                            <dd>{`${String(Math.max(1, Math.round(skin.size / 1024)))} KB`}</dd>
                          </>
                        )}
                      </dl>
                      {skin.shots.length > 1 && (
                        <ul className="mt-2 grid grid-cols-3 gap-2" aria-label={t('studio:addOns.skins.shots', 'Pictures of the skin')}>
                          {skin.shots.slice(1, 7).map((shot) => (
                            <li key={shot.src}>
                              <img src={shot.thumb ?? shot.src} alt={shot.label === undefined ? '' : localized(shot.label, language())} className="aspect-video w-full rounded-xl object-cover" loading="lazy" />
                            </li>
                          ))}
                        </ul>
                      )}
                      {skin.page !== '' && (
                        <a className="mt-2 inline-block underline" href={skin.page} target="_blank" rel="noopener noreferrer">
                          {t('studio:addOns.skins.page', 'Its page in the catalog')}
                        </a>
                      )}
                    </details>
                    {skin.fit.fits && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {!installed && (
                          <Button size="sm" disabled={busy !== null} onClick={() => setUseOn({ skin, update, shops: update && skin.shops.length > 0 ? skin.shops : (data.installs[skin.app.key] ?? []) })}>
                            {update ? t('studio:addOns.skins.update', 'Update to {version}', { version: skin.version }) : t('studio:addOns.skins.install', 'Install')}
                          </Button>
                        )}
                        {installed && (
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={busy !== null}
                            onClick={() =>
                              void act(skin.key, async () => {
                                const { url } = await previewOnShop(skin.app.key, `${skin.key}@${skin.version}`);
                                window.open(url, '_blank', 'noopener');
                              })
                            }
                          >
                            {t('studio:addOns.skins.preview', 'Preview on my shop')}
                          </Button>
                        )}
                        {installed && (
                          <Button size="sm" variant="secondary" disabled={busy !== null} onClick={() => setConfirm({ skin, on: !isChosen })}>
                            {isChosen ? t('studio:addOns.skins.switchOff', 'Stop using it on every install') : t('studio:addOns.skins.switchOn', 'Use on every install of {app}', { app: skin.app.key })}
                          </Button>
                        )}
                      </div>
                    )}
                  </CardBody>
                </Card>
              </li>
            );
          })}
          {data.withdrawn.map((gone) => (
            <li key={gone.key}>
              <Card>
                <CardBody className="flex flex-col gap-1">
                  <h3 className="text-base font-semibold">{gone.key}</h3>
                  <p className="text-sm">{t('studio:addOns.skins.withdrawn', 'Withdrawn from the catalog: {reason}', { reason: gone.reason })}</p>
                  <p className="text-xs text-fg-subtle">{t('studio:addOns.skins.withdrawnKeeps', 'Shops that wear it keep it; it can no longer be installed.')}</p>
                </CardBody>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {useOn !== null && (
        <Modal open onOpenChange={(open) => (open ? undefined : setUseOn(null))}>
          <ModalHeader
            title={
              useOn.update
                ? t('studio:addOns.skins.updateTitle', 'Update {name} to {version}?', { name: localized(useOn.skin.name, language()), version: useOn.skin.version })
                : t('studio:addOns.skins.useOnTitle', 'Use {name} on…', { name: localized(useOn.skin.name, language()) })
            }
            closeLabel={t('studio:addOns.confirm.close', 'Close')}
          />
          <ModalBody>
            {useOn.update ? (
              <div className="flex flex-col gap-3 text-sm">
                {changesSince(useOn.skin).length > 0 && (
                  <div>
                    <p className="font-semibold">{t('studio:addOns.skins.whatChanged', 'What changed')}</p>
                    <ul className="list-disc ps-5">
                      {changesSince(useOn.skin).map((change) => (
                        <li key={change.version}>{`${change.version}: ${localized(change.line, language())}`}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <p>{t('studio:addOns.skins.updateShops', 'It changes how these shops look: {shops}', { shops: useOn.shops.join(', ') || useOn.skin.app.key })}</p>
              </div>
            ) : (
              <fieldset className="flex flex-col gap-2 text-sm">
                <legend className="mb-1">{t('studio:addOns.skins.useOnLegend', 'The shops that wear it. A page with a skin of its own keeps it.')}</legend>
                {(data.installs[useOn.skin.app.key] ?? []).map((address) => (
                  <label key={address} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={useOn.shops.includes(address)}
                      onChange={(event) => setUseOn({ ...useOn, shops: event.target.checked ? [...useOn.shops, address] : useOn.shops.filter((one) => one !== address) })}
                    />
                    {address}
                  </label>
                ))}
              </fieldset>
            )}
          </ModalBody>
          <ModalFooter>
            <Button variant="secondary" onClick={() => setUseOn(null)}>
              {t('studio:addOns.skins.cancel', 'Cancel')}
            </Button>
            <Button
              disabled={useOn.shops.length === 0}
              onClick={() => {
                const { skin, update, shops } = useOn;
                const name = localized(skin.name, language());
                setUseOn(null);
                void act(skin.key, async () => {
                  await download(skin);
                  await useSkinOn(skin.key, skin.version, shops);
                  setDone(update ? t('studio:addOns.skins.updated', '{name} {version} is installed', { name, version: skin.version }) : t('studio:addOns.skins.usedOn', '{name} is on {shops}', { name, shops: shops.join(', ') }));
                });
              }}
            >
              {useOn.update ? t('studio:addOns.skins.updateConfirm', 'Update') : t('studio:addOns.skins.useOnConfirm', 'Install and use')}
            </Button>
          </ModalFooter>
        </Modal>
      )}

      {confirm !== null && (
        <Modal open onOpenChange={(open) => (open ? undefined : setConfirm(null))}>
          <ModalHeader
            title={confirm.on ? t('studio:addOns.skins.confirmOnTitle', 'Use {name} on every install of {app}?', { name: localized(confirm.skin.name, language()), app: confirm.skin.app.key }) : t('studio:addOns.skins.confirmOffTitle', 'Stop using it on every install?')}
            closeLabel={t('studio:addOns.confirm.close', 'Close')}
          />
          <ModalBody>
            {confirm.on
              ? t('studio:addOns.skins.confirmOnBody', 'Every shop of this app wears it on each page that follows its shop’s choice. A page with a skin of its own keeps it. Nothing is lost: switching it off brings back each shop’s own choice.')
              : t('studio:addOns.skins.confirmOffBody', 'Each shop goes back to its own choice.')}
          </ModalBody>
          <ModalFooter>
            <Button variant="secondary" onClick={() => setConfirm(null)}>
              {t('studio:addOns.skins.cancel', 'Cancel')}
            </Button>
            <Button
              onClick={() => {
                const { skin, on } = confirm;
                setConfirm(null);
                void act(skin.key, async () => {
                  setChanged(await setEveryInstall(skin.app.key, on ? { key: skin.key, version: skin.version } : null));
                });
              }}
            >
              {confirm.on ? t('studio:addOns.skins.confirmOn', 'Use on every install') : t('studio:addOns.skins.confirmOff', 'Stop')}
            </Button>
          </ModalFooter>
        </Modal>
      )}
    </div>
  );
}
