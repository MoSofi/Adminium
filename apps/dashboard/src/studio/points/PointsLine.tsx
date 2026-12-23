// SPDX-License-Identifier: MIT
/**
 * "3 points to check", on an install's card in Studio › Apps: information,
 * never a warning, and nothing at all once every point is checked.
 */
import { Link } from '@tanstack/react-router';
import { ListChecks } from 'lucide-react';
import type { ReactNode } from 'react';

import { t } from '../../i18n/t.js';
import type { OpenPoints } from './pointsApi.js';

export function PointsLine({ points }: { points: OpenPoints | undefined }): ReactNode {
  if (points === undefined || points.open === 0) return null;
  return (
    <p className="mt-2 flex items-center gap-1.5 text-[12.5px] text-fg-muted" data-testid="points-line">
      <ListChecks aria-hidden className="size-3.5 shrink-0 text-info" />
      <Link to="/studio/points" search={{ app: points.address } as never} className="font-bold text-accent underline-offset-2 hover:underline">
        {t('studio:points.line', '{count, plural, one {# point to check} other {# points to check}}', { count: points.open })}
      </Link>
    </p>
  );
}
