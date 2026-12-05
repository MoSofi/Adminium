// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The page loads a staff preview of a coming-soon address let through
 * (`coming-soon.ts`), each with its bar already written in the reader's
 * language: what `plugins/surface-index.ts` adds to the app's page. Its own
 * module so the page's door and the gate need not import each other.
 */
import type { FastifyRequest } from 'fastify';

const previewing = new WeakMap<FastifyRequest, string>();

export function markPreviewing(request: FastifyRequest, barHtml: string): void {
  previewing.set(request, barHtml);
}

/** The preview bar to draw on this page, or null when the request is no preview's page load. */
export function previewBarOf(request: FastifyRequest): string | null {
  return previewing.get(request) ?? null;
}
