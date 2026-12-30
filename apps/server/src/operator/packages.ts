// SPDX-License-Identifier: MIT
/**
 * What the operator endpoint answers about packages held for its check
 * (`add-ons/package-review.ts`):
 *
 *   GET  /api/v1/operator/packages                 the reviews, newest first (`?state=pending`)
 *   POST /api/v1/operator/packages/<id>/verdict    `pass` or `refuse`, bound to the sha512 it read
 *   POST /api/v1/operator/packages/<id>/preview    a one-use ticket to see a held skin as a visitor
 *
 * A preview opens on the preview's own address (`ADMINIUM_PREVIEW_ORIGIN`),
 * never on the install's own hosts, as a viewer with no role: the ticket is
 * spent at `/_package-preview/<ticket>`, which sets a cookie for that app's
 * customer side only and sends the renderer on to it.
 */
import type { PackageReview, PackageReviewState } from '@adminium/meta';

import { AppError, NotFoundError } from '../errors.js';
import { skinBlockOf } from '../skins/state.js';
import type { PackageReviews } from '../add-ons/package-review.js';

/** Where a preview ticket is spent, on the preview's address. */
export const PACKAGE_PREVIEW_PATH = '/_package-preview';

export interface OperatorPackagePreview {
  ticket: string;
  expiresAt: number;
  /** Open this first: it spends the ticket and goes on to the first page. */
  open: string;
  /** The customer pages that draw the held package. */
  pages: string[];
}

export interface OperatorPackages {
  list(state?: PackageReviewState): Promise<PackageReview[]>;
  verdict(id: string, input: { verdict: 'pass' | 'refuse'; sha512: string; reason: string | null }, request: { ip: string | null; requestId: string }): Promise<PackageReview>;
  preview(id: string): Promise<OperatorPackagePreview>;
}

export interface OperatorPackagesDeps {
  reviews: PackageReviews;
  list(state?: PackageReviewState): Promise<PackageReview[]>;
  get(id: string): Promise<PackageReview | null>;
  /** A staged add-on's manifest, read from the store. */
  manifestOf(key: string, version: string): Promise<unknown>;
  /** The customer mounts of an app's installs (`/apps/<key>/[<slug>/]customer/`). */
  customerMounts(appKey: string): Promise<readonly string[]>;
  /** `ADMINIUM_PREVIEW_ORIGIN`, or null without one. */
  previewOrigin: () => string | null;
}

export function operatorPackages(deps: OperatorPackagesDeps): OperatorPackages {
  return {
    list: (state) => deps.list(state),
    verdict: (id, input, request) => deps.reviews.verdict(id, input, request),
    async preview(id) {
      const review = await deps.get(id);
      if (review === null) throw new NotFoundError('No package review has this id.');
      if (review.state !== 'pending') throw new AppError(409, 'CONFLICT', `This package was ${review.state} already: only a package being checked has a preview.`, { reason: 'REVIEW_DECIDED', state: review.state });
      const previewOrigin = deps.previewOrigin();
      if (previewOrigin === null) {
        throw new AppError(409, 'CONFLICT', 'This server has no preview address (ADMINIUM_PREVIEW_ORIGIN), so a held package cannot be shown anywhere.', { reason: 'NO_PREVIEW_ORIGIN' });
      }
      const skin = review.kind === 'add-on' ? skinBlockOf(await deps.manifestOf(review.key, review.version).catch(() => null)) : null;
      const mounts = skin === null ? [] : await deps.customerMounts(skin.of.app);
      // Only a skin draws on a page a visitor opens; an app's customer side is read from its files.
      if (skin === null || mounts.length === 0) {
        throw new AppError(409, 'CONFLICT', 'This package draws no page a visitor opens on this server: read its files instead.', { reason: 'NOTHING_TO_PREVIEW' });
      }
      const { ticket, expiresAt } = deps.reviews.issueTicket(review, skin.of.app, mounts[0]!);
      const origin = previewOrigin.replace(/\/+$/, '');
      return { ticket, expiresAt, open: `${origin}${PACKAGE_PREVIEW_PATH}/${ticket}`, pages: mounts.map((mount) => `${origin}${mount}`) };
    },
  };
}
