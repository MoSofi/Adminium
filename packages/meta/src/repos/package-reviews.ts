// SPDX-License-Identifier: AGPL-3.0-only
/**
 * packageReviewsRepo — adminium_package_reviews (0155): a package's bytes as
 * told to the server's operator, and the verdict on them.
 *
 * Written by the upload doors (a new row, `pending`), the start-up sweep (an
 * installed package with no verdict for its bytes) and the operator endpoint
 * (the verdict). Nothing else writes it, and no archive carries it.
 */
import type { MetaDb } from '../connect.js';
import { newId } from '../ids.js';
import {
  PACKAGE_REVIEW_KEY_WIDTH,
  PACKAGE_REVIEW_REASON_MAX,
  PACKAGE_REVIEW_SHA_WIDTH,
  PACKAGE_REVIEW_VERSION_WIDTH,
} from '../migrations/0155_package_reviews.js';
import { affected } from './util.js';

export { PACKAGE_REVIEW_KEY_WIDTH, PACKAGE_REVIEW_REASON_MAX, PACKAGE_REVIEW_SHA_WIDTH, PACKAGE_REVIEW_VERSION_WIDTH };

export const PACKAGE_REVIEW_KINDS = ['add-on', 'app'] as const;
export type PackageReviewKind = (typeof PACKAGE_REVIEW_KINDS)[number];
export const PACKAGE_REVIEW_STATES = ['pending', 'passed', 'refused'] as const;
export type PackageReviewState = (typeof PACKAGE_REVIEW_STATES)[number];
/** `upload`: a person's upload. `installed`: found installed with no verdict, or a kept copy of passed bytes. `catalogue`: bytes the catalogue publishes for that release. */
export type PackageReviewSource = 'upload' | 'installed' | 'catalogue';

export interface PackageReview {
  id: string;
  kind: PackageReviewKind;
  key: string;
  version: string;
  sha512: string;
  state: PackageReviewState;
  source: PackageReviewSource;
  reason: string | null;
  uploadedBy: string | null;
  createdAt: number;
  decidedAt: number | null;
}

type Row = {
  id: string;
  kind: string;
  packageKey: string;
  version: string;
  sha512: string;
  state: string;
  source: string;
  reason: string | null;
  uploadedBy: string | null;
  createdAt: number | string | bigint;
  decidedAt: number | string | bigint | null;
};

function toReview(row: Row): PackageReview {
  return {
    id: row.id,
    kind: row.kind === 'app' ? 'app' : 'add-on',
    key: row.packageKey,
    version: row.version,
    sha512: row.sha512,
    state: row.state === 'passed' ? 'passed' : row.state === 'refused' ? 'refused' : 'pending',
    source: row.source === 'installed' ? 'installed' : row.source === 'catalogue' ? 'catalogue' : 'upload',
    reason: row.reason ?? null,
    uploadedBy: row.uploadedBy ?? null,
    createdAt: Number(row.createdAt),
    decidedAt: row.decidedAt === null || row.decidedAt === undefined ? null : Number(row.decidedAt),
  };
}

export interface NewPackageReview {
  kind: PackageReviewKind;
  key: string;
  version: string;
  sha512: string;
  source: PackageReviewSource;
  uploadedBy?: string | null;
  /** `passed` for bytes already vouched for by a verdict or the catalogue; `pending` otherwise. */
  state?: 'pending' | 'passed';
}

export function packageReviewsRepo(meta: MetaDb) {
  const { db } = meta;
  return {
    /** A new row: `pending`, or `passed` (decided as it is made) when `state` says so. */
    async create(input: NewPackageReview, at: number = Date.now()): Promise<PackageReview> {
      if (input.key.length > PACKAGE_REVIEW_KEY_WIDTH || input.version.length > PACKAGE_REVIEW_VERSION_WIDTH || input.sha512.length > PACKAGE_REVIEW_SHA_WIDTH) {
        throw new Error('A package review value is longer than its column.');
      }
      const row = {
        id: newId('pkr'),
        kind: input.kind,
        packageKey: input.key,
        version: input.version,
        sha512: input.sha512,
        state: input.state ?? 'pending',
        source: input.source,
        reason: null,
        uploadedBy: input.uploadedBy ?? null,
        createdAt: at,
        decidedAt: input.state === 'passed' ? at : null,
      };
      await db.insertInto('adminium_package_reviews').values(row).execute();
      return toReview(row);
    },

    async get(id: string): Promise<PackageReview | null> {
      const row = await db.selectFrom('adminium_package_reviews').selectAll().where('id', '=', id).executeTakeFirst();
      return row === undefined ? null : toReview(row);
    },

    /** Every row of one package version, newest first. */
    async ofVersion(kind: PackageReviewKind, key: string, version: string): Promise<PackageReview[]> {
      const rows = await db
        .selectFrom('adminium_package_reviews')
        .selectAll()
        .where('kind', '=', kind)
        .where('packageKey', '=', key)
        .where('version', '=', version)
        .orderBy('createdAt', 'desc')
        .orderBy('id', 'desc')
        .execute();
      return rows.map(toReview);
    },

    /** Rows, newest first; with `state`, only those. */
    async list(options: { state?: PackageReviewState; limit?: number } = {}): Promise<PackageReview[]> {
      let query = db.selectFrom('adminium_package_reviews').selectAll();
      if (options.state !== undefined) query = query.where('state', '=', options.state);
      const rows = await query.orderBy('createdAt', 'desc').orderBy('id', 'desc').limit(options.limit ?? 200).execute();
      return rows.map(toReview);
    },

    /** Rows from an upload made at or after `since`: what a day's cap counts. */
    async uploadsSince(since: number): Promise<{ count: number; oldest: number | null }> {
      const row = await db
        .selectFrom('adminium_package_reviews')
        .select((eb) => [eb.fn.countAll().as('count'), eb.fn.min('createdAt').as('oldest')])
        .where('source', '=', 'upload')
        .where('createdAt', '>=', since)
        .executeTakeFirst();
      const oldest = row?.oldest ?? null;
      return { count: Number(row?.count ?? 0), oldest: oldest === null ? null : Number(oldest) };
    },

    /**
     * The verdict, only on a row still `pending`, or `refused` over a
     * `passed` one (the operator may take a pass back). True when it was
     * written.
     */
    async decide(id: string, verdict: { state: 'passed' | 'refused'; reason: string | null }, at: number = Date.now()): Promise<boolean> {
      if (verdict.reason !== null && verdict.reason.length > PACKAGE_REVIEW_REASON_MAX) throw new Error('A package review reason is longer than allowed.');
      const from = verdict.state === 'refused' ? ['pending', 'passed'] : ['pending'];
      const result = await db
        .updateTable('adminium_package_reviews')
        .set({ state: verdict.state, reason: verdict.reason, decidedAt: at })
        .where('id', '=', id)
        .where('state', 'in', from)
        .executeTakeFirst();
      return affected(result.numUpdatedRows) > 0;
    },
  };
}

export type PackageReviewsRepo = ReturnType<typeof packageReviewsRepo>;
