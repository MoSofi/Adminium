// SPDX-License-Identifier: MIT
/**
 * What this server's environment lacks before the public API answers its own
 * pages: each line as it is typed, where it goes, and that it takes a
 * restart. The runtime switch turns on nothing the server did not start with,
 * so wherever that switch is, this is said beside it.
 */
import type { ReactNode } from 'react';

import { t } from '../../i18n/t.js';
import { CopyButton } from '../connect/CopyButton.js';
import type { PublicApiMissing } from './publicSurfaceApi.js';

function Line({ value }: { value: string }): ReactNode {
  return (
    <span className="flex flex-wrap items-center gap-2">
      <code dir="ltr" className="rounded-md bg-surface-3 px-2 py-1 font-mono text-[12px] text-fg [overflow-wrap:anywhere]">
        {value}
      </code>
      <CopyButton value={value} label={t('studio:publicApi.needs.copy', 'Copy')} />
    </span>
  );
}

export function PublicApiNeeds({ missing }: { missing: readonly PublicApiMissing[] }): ReactNode {
  if (missing.length === 0) return null;
  return (
    <div className="flex flex-col gap-2" data-testid="public-api-needs">
      <p>
        {t(
          'studio:publicApi.needs.where',
          'Set this in the server’s environment (in a project, the .env file in its folder), then restart Adminium:',
        )}
      </p>
      {missing.includes('origins') ? <Line value="ADMINIUM_PUBLIC_API_ORIGINS=self" /> : null}
      {missing.includes('self') ? (
        <p>
          {t(
            'studio:publicApi.needs.self',
            'Add self to the list in ADMINIUM_PUBLIC_API_ORIGINS, after a comma. It lets the pages this server serves itself call the API, and no other site.',
          )}
        </p>
      ) : null}
      {missing.includes('proxy') ? (
        <>
          <p>
            {t(
              'studio:publicApi.needs.proxy',
              'This server also accepts connections from other computers. If it is behind a reverse proxy, set the first of these; if only this computer uses it, set the second:',
            )}
          </p>
          <Line value="ADMINIUM_TRUST_PROXY=on" />
          <Line value="HOST=127.0.0.1" />
        </>
      ) : null}
    </div>
  );
}
