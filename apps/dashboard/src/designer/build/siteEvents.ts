// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What a site session's events say to its page, without the canvas: the
 * Designer's changes to draw (`site-ops` with `ai`). The Build page reads
 * these for every session; the canvas itself loads only for a site's.
 */
import type { SiteOp } from '@adminium/site';

import type { AiChange } from '../canvas/site/SiteEditor.js';

/** The Designer's changes among the session's events: `site-ops` with `ai`, in order. */
export function siteOpsOf(events: readonly { seq: number; kind: string }[]): AiChange[] {
  return events.flatMap((event) => {
    const body = event as { seq: number; kind: string; ops?: unknown; rev?: unknown; ai?: unknown };
    // The person's own saves come back as events too: they are drawn already.
    if (body.kind !== 'site-ops' || body.ai !== true || !Array.isArray(body.ops)) return [];
    return [{ id: String(body.seq), ops: body.ops as SiteOp[], ...(typeof body.rev === 'number' ? { rev: body.rev } : {}) }];
  });
}
