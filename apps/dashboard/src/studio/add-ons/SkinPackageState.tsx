// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A SHOP'S OWN SKIN PACKAGE, on its row in Studio (plan 83 C2; comp map CD17,
 * CD26, CD27): for each shop it is attached to, whether that shop wears it,
 * and when it doesn't, why, with the place in the package and the reason the
 * server gave. The shop's own look is always the fallback, so "not worn"
 * never means "broken shop".
 */
import { useQuery } from '@tanstack/react-query';
import { CircleCheck, CircleSlash, TriangleAlert } from 'lucide-react';
import { t } from '../../i18n/t.js';

import { skinStateQuery, type SkinState } from './addOnsApi.js';

/** How many reasons are listed before "and N more". */
const SHOWN = 5;

export function SkinPackageState({ addOnKey }: { addOnKey: string }) {
  const { data, isError } = useQuery(skinStateQuery(addOnKey));
  if (isError) return <p className="text-xs text-fg-muted">{t('studio:addOns.skin.unknown', 'Couldn’t read how this skin is doing. Reload to try again.')}</p>;
  if (data === undefined) return null;
  if (data.shops.length === 0) {
    return <p className="text-xs text-fg-muted" data-part="skin-state">{t('studio:addOns.skin.unattached', 'Not attached to a shop yet: attach it to the shop it dresses.')}</p>;
  }
  return (
    <ul className="flex flex-col gap-2" data-part="skin-state">
      {data.shops.map((shop) => (
        <ShopLine key={`${shop.app}:${shop.hostInstall}`} shop={shop} />
      ))}
    </ul>
  );
}

function ShopLine({ shop }: { shop: SkinState['shops'][number] }) {
  const where = shop.slug === '' ? shop.app : `${shop.app} (${shop.slug})`;
  if (shop.wears) {
    return (
      <li className="flex items-start gap-2 text-xs text-fg" data-state="worn">
        <CircleCheck className="mt-0.5 size-3.5 shrink-0 text-pos" aria-hidden="true" />
        {t('studio:addOns.skin.worn', '{shop} wears this skin.', { shop: where })}
      </li>
    );
  }
  if (!shop.enabled) {
    return (
      <li className="flex items-start gap-2 text-xs text-fg-muted" data-state="off">
        <CircleSlash className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        {t('studio:addOns.skin.off', 'Switched off for {shop}: it shows the shop’s own look.', { shop: where })}
      </li>
    );
  }
  const more = shop.problems.length - SHOWN;
  return (
    <li className="flex flex-col gap-1 text-xs text-fg" data-state="refused">
      <span className="flex items-start gap-2">
        <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-warn" aria-hidden="true" />
        {t('studio:addOns.skin.refused', 'Not shown on {shop}: it shows the shop’s own look until the skin is fixed and uploaded again.', { shop: where })}
      </span>
      <ul className="ms-5 flex list-disc flex-col gap-0.5 text-fg-muted">
        {shop.problems.slice(0, SHOWN).map((problem, i) => (
          <li key={i}>
            <span className="font-mono">{problem.path}</span>: {problem.message}
          </li>
        ))}
        {more > 0 && <li>{t('studio:addOns.skin.more', 'and {n} more', { n: more })}</li>}
      </ul>
    </li>
  );
}
