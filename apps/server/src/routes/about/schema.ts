// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Zod schemas for the About resource (the AGPL source offer is satisfied by
 * linking the public repo from the instance's About screen).
 */
import { z } from 'zod';

import { metaDialect } from '../system/schema.js';

export const aboutReply = z.object({
  data: z.object({
    /** Running build, from apps/server/package.json. */
    version: z.string(),
    /** SPDX id — AGPL-3.0-only. */
    license: z.string(),
    /** The AGPL source offer: where this instance's source lives. */
    sourceUrl: z.string(),
    /** Full licence text (repo LICENSE). */
    licenseUrl: z.string(),
    /** Which engine backs the meta store. */
    metaEngine: metaDialect,
    /**
     * The newest applied meta-store migration (`adminium_migrations.name`),
     * or `null` when it cannot be read. It is one of the
     * desktop About screen's version fields; it is harmless on self-host and
     * the same fact `readMetaMigrationVersion` puts in a backup manifest.
     * Nullable rather than required because About must render even when the
     * migrations table is empty or unreadable — a version panel that 500s is
     * worse than one that says "unknown".
     */
    metaMigrationVersion: z.string().nullable(),
    node: z.string(),
    /** Current preferences, so About can explain (and link to) both switches. */
    telemetry: z.object({ enabled: z.boolean() }),
    updates: z.object({ checkEnabled: z.boolean() }),
    /**
     * The country table this server places visitors with (plan 89 S1), and
     * the credit its data's licence asks for where it is used; null when the
     * server has none, or one it could not read (every country is unknown).
     * Optional: an older server sends none.
     */
    countryTable: z
      .object({
        month: z.string(),
        credit: z.object({ text: z.string(), href: z.string(), licence: z.string() }),
      })
      .nullable()
      .optional(),
  }),
});
export type AboutReply = z.infer<typeof aboutReply>;

/**
 * `GET /about/update-check`. `disabled` is a first-class, un-alarming outcome:
 * the instance opted out and made no outbound call.
 */
export const aboutUpdateCheckReply = z.object({
  data: z.discriminatedUnion('status', [
    z.object({ status: z.literal('disabled') }),
    z.object({ status: z.literal('current'), current: z.string() }),
    z.object({ status: z.literal('unknown'), current: z.string() }),
    z.object({
      status: z.literal('update-available'),
      current: z.string(),
      latest: z.string(),
      url: z.string(),
    }),
  ]),
});
export type AboutUpdateCheckReply = z.infer<typeof aboutUpdateCheckReply>;
