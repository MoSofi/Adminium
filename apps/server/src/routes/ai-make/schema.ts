// SPDX-License-Identifier: AGPL-3.0-only
/** Zod schemas for `routes/ai-make/`: an add-on page's own-key text and pictures. */
import { z } from 'zod';

/** The longest system text, prompt and reply asked for. */
export const MAKE_SYSTEM_MAX = 8_000;
export const MAKE_PROMPT_MAX = 32_000;
export const MAKE_MAX_TOKENS = 8_000;
export const MAKE_DEFAULT_TOKENS = 2_000;
/** The longest picture prompt: the picture makers' own (`@adminium/llm` `MAKE_WORDS_MAX`). */
export const MAKE_PICTURE_PROMPT_MAX = 600;
export const MAKE_PICTURES_MAX = 4;

export const makeTextBody = z
  .object({
    /** What the model is told it is and does; the page's own words. */
    system: z.string().max(MAKE_SYSTEM_MAX).optional(),
    prompt: z.string().min(1).max(MAKE_PROMPT_MAX),
    /** A JSON schema the reply must fit: its root an object, at most 16 KB (`ai-make/structured.ts`). */
    schema: z.record(z.string(), z.unknown()).optional(),
    maxTokens: z.number().int().min(1).max(MAKE_MAX_TOKENS).optional(),
  })
  .strict();
export type MakeTextBody = z.infer<typeof makeTextBody>;

export const makeTextReply = z.object({
  data: z.object({
    /** The reply as the model wrote it (the repaired one, when it was asked again). */
    text: z.string(),
    /** With a schema: the reply read as its object, checked against it. */
    json: z.record(z.string(), z.unknown()).optional(),
    /** Asked again once because the first reply did not fit the schema. */
    repaired: z.boolean(),
    /** The tokens this spent of the person's daily allowance. */
    tokens: z.number().int(),
    model: z.string(),
  }),
});

export const makePicturesBody = z
  .object({
    prompt: z.string().min(1).max(4_000),
    shape: z.enum(['square', 'wide', 'tall']).default('square'),
    count: z.number().int().min(1).max(MAKE_PICTURES_MAX).default(1),
    /** The database the pictures are kept for, so they can go into its columns. */
    connectionId: z.string().min(1).max(100).optional(),
  })
  .strict();
export type MakePicturesBody = z.infer<typeof makePicturesBody>;

export const makePicturesReply = z.object({
  data: z.object({
    /** Each kept as the person's own unattached upload, marked as made with AI. */
    pictures: z.array(z.object({ fileId: z.string(), mime: z.string(), width: z.number().int(), height: z.number().int(), contentPath: z.string(), made: z.object({ service: z.string(), model: z.string() }) })),
    asked: z.number().int(),
    /** Asked for and not made: the service's filter refused them, or they failed its checks. */
    refused: z.number().int(),
    failed: z.number().int(),
    /** What is left of the day's pictures, the person's and everybody's. */
    left: z.object({ mine: z.number().int(), all: z.number().int() }),
  }),
});
