// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Visitors tab of the Analytics place: what visitors did over the place's period, held against "Compare with".
 *
 * A placeholder until the tab itself lands here; the place mounts it lazily from this path.
 */
import type { ReactNode } from 'react';

import { t } from '../../i18n/t.js';

export default function VisitorsTab({ period, compare }: { period: string; compare: 'prior' | 'year' | 'none' }): ReactNode {
  return (
    <p className="px-6 py-8 text-[13px] text-fg-muted" data-period={period} data-compare={compare}>
      {t('common.loading', 'Loading…')}
    </p>
  );
}
