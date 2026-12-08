// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Zod schemas for the templates list's lookup (`GET /api/v1/templates/catalog/:key/:version`).
 */
import { z } from 'zod';

export const templateLookupParams = z.object({
  key: z.string().min(1).max(80),
  version: z.string().min(1).max(40),
});

/** One template as the live list offers it: what a person is asked about before a remix, and nothing of its file. */
export const templateLookupReply = z.object({
  data: z.object({
    key: z.string(),
    version: z.string(),
    /** By language; English is always there. */
    name: z.record(z.string(), z.string()),
    tagline: z.record(z.string(), z.string()),
    /** The website account the template was submitted from, as the site verified it. */
    author: z.object({ name: z.string(), page: z.string().optional() }),
    /** Its page on adminium.dev. */
    page: z.string(),
  }),
});
export type TemplateLookupReply = z.infer<typeof templateLookupReply>;
