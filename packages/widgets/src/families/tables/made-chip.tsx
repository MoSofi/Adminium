// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "Made with AI", beside a stored file AI made (a picture Adminium Studio
 * made): in a grid's file cell, a form's file field and its picture field.
 * The EU AI Act (Art. 50) asks that people can tell; the picture itself
 * carries the same in a mark machines read, written as it is served. The
 * service and model are its title, for whoever wants to know which.
 */
import { Badge } from '@adminium/ui';
import { Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';

import { useMaybeT } from '../../lib/i18n.js';

/** That AI made a file, and with what, as the host's file reply says. */
export interface FileMadeBy {
  service: string;
  model: string;
}

/**
 * The chip; nothing for a file AI did not make. `compact`: the spark alone,
 * its words read out and shown on hover, for a tile too small for them.
 */
export function MadeWithAiChip({ made, className, compact = false }: { made: FileMadeBy | null | undefined; className?: string | undefined; compact?: boolean }): ReactNode {
  const t = useMaybeT();
  if (made === null || made === undefined) return null;
  const label = t?.('ui:widgets.files.madeWithAi', 'Made with AI') ?? 'Made with AI';
  const title =
    t?.('ui:widgets.files.madeWithAiBy', 'Made with AI ({service}, {model})', { service: made.service, model: made.model }) ??
    `Made with AI (${made.service}, ${made.model})`;
  return (
    <Badge tone="info" data-part="file-made" title={title} className={className === undefined ? 'shrink-0 gap-1' : `shrink-0 gap-1 ${className}`}>
      <Sparkles aria-hidden className="size-3" />
      {compact ? <span className="sr-only">{label}</span> : label}
    </Badge>
  );
}
