// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The page loads a staff preview of a coming-soon address let through
 * (`coming-soon.ts`), each with its bar already written in the reader's
 * language: what `plugins/surface-index.ts` adds to the app's page. Its own
 * module so the page's door and the gate need not import each other.
 */
import type { FastifyRequest } from 'fastify';

import { SKIN_FRAME_SCRIPT } from '../skins/drafts.js';

const previewing = new WeakMap<FastifyRequest, string>();

export function markPreviewing(request: FastifyRequest, barHtml: string): void {
  previewing.set(request, barHtml);
}

/** The preview bar to draw on this page, or null when the request is no preview's page load. */
export function previewBarOf(request: FastifyRequest): string | null {
  return previewing.get(request) ?? null;
}

/** An attribute value, escaped. */
const attr = (value: string): string => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * A page of the Designer's framed skin preview: the helper as the first thing in its head, so it runs before the
 * shop's own code (a module script waits; this one doesn't), told the one origin it reports to. Null when the page
 * has no head to put it in.
 */
export function withSkinFrameScript(html: string, parentOrigin: string): string | null {
  const at = /<head(\s[^>]*)?>/i.exec(html);
  if (at === null) return null;
  const end = at.index + at[0].length;
  return `${html.slice(0, end)}<script src="${SKIN_FRAME_SCRIPT}" data-parent="${attr(parentOrigin)}"></script>${html.slice(end)}`;
}
