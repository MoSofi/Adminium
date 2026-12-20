// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Zod schemas for `routes/ai-studio/`. What Studio answers is passed on as it
 * came (`studio-api@1`), so the replies are open objects: the fields named here
 * are the ones this server reads or writes itself.
 */
import { z } from 'zod';

/** One input of a run: a value the person typed, or a file of theirs (a picture) by its id. */
export const studioInputValue = z.union([z.string().max(20_000), z.number(), z.boolean(), z.null(), z.object({ fileId: z.string().min(1).max(100) }).strict()]);

export const studioRunBody = z.object({
  /** The preset's id, as `GET /ai/studio/presets` lists it (`ecommerce-shop/product-texts`). */
  preset: z.string().min(1).max(200),
  /** By the preset's input ids. Inputs the preset does not ask for are not sent. */
  inputs: z
    .record(z.string().regex(/^[A-Za-z0-9_.-]{1,64}$/), studioInputValue)
    .refine((inputs) => Object.keys(inputs).length <= 32, 'At most 32 inputs.')
    .default({}),
  /** The record the preset reads: only the columns its `reads` name leave the server. */
  record: z
    .object({
      connectionId: z.string().min(1).max(100),
      table: z.string().min(1).max(200),
      id: z.union([z.string().min(1).max(200), z.number()]),
    })
    .optional(),
  /** The database the pictures it makes are kept for, when no record is named (they can then go into its columns). */
  connectionId: z.string().min(1).max(100).optional(),
});
export type StudioRunBody = z.infer<typeof studioRunBody>;

/** A run's id as Studio made it (a UUID): kept here under it, so at most what the meta table holds. */
export const studioRunParams = z.object({ id: z.string().min(1).max(191) });

/** A picture Studio made, kept as the person's own unattached upload: its file id in place of its bytes. */
export const studioPictureResult = z.object({
  field: z.string(),
  kind: z.literal('picture'),
  fileId: z.string(),
  mime: z.string(),
  contentPath: z.string(),
  made: z.object({ service: z.string(), model: z.string() }),
});

/** A file Studio made that is no picture (a print PDF, an MP4 video), kept as a picture is. */
export const studioFileResult = studioPictureResult.extend({ kind: z.literal('file'), name: z.string(), sizeBytes: z.number().int() });

/**
 * Studio's answer, passed on. A run's `results` carry file ids for pictures and files (above); texts, numbers
 * and lists as they came; new rows (`rows`) with their tables as this database names them and the
 * pictures and files they take by file id; `notes` beside Studio's, a file not kept.
 */
export const studioAnswer = z.object({}).passthrough();

/** By each app and add-on installed here, its short table names (`products`) to the tables as this database names them (`ecommerce_shop_products`). */
export const studioTableNames = z.record(z.string(), z.record(z.string(), z.string()));
export type StudioTableNames = z.infer<typeof studioTableNames>;

/** Studio's presets, passed on, and beside them this server's `tables`: what an add-on page saves into and picks records from. */
export const studioPresetsAnswer = z.object({ tables: studioTableNames }).passthrough();
