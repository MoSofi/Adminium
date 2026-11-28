// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Zod schemas for the `me` resource: profile view and patch plus per-user
 * preference axes (`null` = "use workspace default").
 */
import { z } from 'zod';
import {
  accentSchema,
  densitySchema,
  dirSchema,
  localeSchema,
  themeSchema,
} from '@adminium/meta';

import { authUserView } from '../auth/schema.js';

export const meReply = z.object({ data: z.object({ user: authUserView }) });
export type MeReply = z.infer<typeof meReply>;

/**
 * `GET /me`: the profile, and `signInIssued` while a way in that somebody at
 * work made was spent and the person has not dismissed it (`at` is when it was
 * made). The screens say "HR issued a sign-in for you on {date}".
 */
export const meGetReply = z.object({ data: z.object({ user: authUserView, signInIssued: z.object({ at: z.number() }).nullable() }) });
export type MeGetReply = z.infer<typeof meGetReply>;

/** A saved profile; `emailChange` when a link went to a new address, which is not in force until it is opened. */
export const mePatchReply = z.object({
  data: z.object({
    user: authUserView,
    emailChange: z.object({ pendingEmail: z.string(), expiresAt: z.number() }).optional(),
  }),
});
export type MePatchReply = z.infer<typeof mePatchReply>;

export const meEmailConfirmBody = z.object({ token: z.string().min(1).max(200) });
export type MeEmailConfirmBody = z.infer<typeof meEmailConfirmBody>;

export const mePatchBody = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    email: z.string().trim().min(3).max(320).optional(),
    /** Required when `email` changes. A new address takes effect only once the link mailed to it is opened. */
    password: z.string().min(1).max(200).optional(),
  })
  .refine((body) => body.email === undefined || body.password !== undefined, {
    message: 'password is required to change email',
    path: ['password'],
  });
export type MePatchBody = z.infer<typeof mePatchBody>;

/** Raw per-user row: `null` = inherit the workspace/system default. */
export const mePrefsView = z.object({
  theme: themeSchema.nullable(),
  accent: accentSchema.nullable(),
  density: densitySchema.nullable(),
  locale: localeSchema.nullable(),
  dir: dirSchema.nullable(),
  /** The workspace the person last chose: where a new tab starts. Never a filter. */
  workspaceId: z.string().nullable(),
});

const prefSource = z.enum(['system', 'global', 'user']);

/** Resolved axes + per-axis provenance for the settings UI. */
export const mePrefsResolvedView = z.object({
  theme: themeSchema,
  accent: accentSchema,
  density: densitySchema,
  locale: localeSchema,
  dir: dirSchema,
  source: z.object({
    theme: prefSource,
    accent: prefSource,
    density: prefSource,
    locale: prefSource,
    dir: prefSource,
  }),
});

export const mePrefsReply = z.object({
  data: z.object({
    prefs: mePrefsView,
    resolved: mePrefsResolvedView,
  }),
});
export type MePrefsReply = z.infer<typeof mePrefsReply>;

/** Absent = unchanged; `null` = clear back to inherit. */
export const mePrefsPatchBody = z.object({
  theme: themeSchema.nullable().optional(),
  accent: accentSchema.nullable().optional(),
  density: densitySchema.nullable().optional(),
  locale: localeSchema.nullable().optional(),
  dir: dirSchema.nullable().optional(),
  /** The workspace chosen now (null: none); one the person cannot see is refused. */
  workspaceId: z.string().max(36).nullable().optional(),
});
export type MePrefsPatchBody = z.infer<typeof mePrefsPatchBody>;
