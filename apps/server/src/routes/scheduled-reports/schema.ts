// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Zod schemas for the scheduled-reports resource (M7 reports track).
 * Schedule/recipients/format vocabularies come from meta's payload schemas —
 * one authority, no drift.
 */
import { z } from 'zod';
import { BOARD_EMAIL_RECIPIENTS_MAX, reportBoardOptionsSchema, reportFormatSchema, reportKindSchema, reportRecipientsSchema, reportScheduleSchema } from '@adminium/meta';

export const scheduledReportView = z.object({
  id: z.string(),
  pageId: z.string(),
  /** Denormalized for the list row; null when the page has vanished. */
  pageTitle: z.string().nullable(),
  pageSlug: z.string().nullable(),
  name: z.string(),
  schedule: reportScheduleSchema,
  recipients: reportRecipientsSchema,
  /** Stored INTENT (`pdf | png`); v1 delivers a CSV data snapshot. */
  format: reportFormatSchema,
  /** `table`: a data snapshot of the page's table; `board`: the board email, to staff user ids in `recipients`. */
  kind: reportKindSchema,
  boardOptions: reportBoardOptionsSchema.nullable(),
  enabled: z.boolean(),
  lastRunAt: z.number().nullable(),
  nextRunAt: z.number().nullable(),
  createdBy: z.string().nullable(),
  createdAt: z.number(),
  updatedAt: z.number(),
});
export type ScheduledReportView = z.infer<typeof scheduledReportView>;

export const scheduledReportsCreateBody = z.object({
  pageId: z.string().min(1),
  name: z.string().min(1).max(120),
  /** Required for a table report; a board email without one goes at 08:00 on Mondays in the business's zone. */
  schedule: reportScheduleSchema.optional(),
  recipients: reportRecipientsSchema.default([]),
  format: reportFormatSchema.default('pdf'),
  kind: reportKindSchema.default('table'),
  boardOptions: reportBoardOptionsSchema.nullish(),
  enabled: z.boolean().default(true),
});
export type ScheduledReportsCreateBody = z.infer<typeof scheduledReportsCreateBody>;

export const scheduledReportsPatchBody = z.object({
  pageId: z.string().min(1).optional(),
  name: z.string().min(1).max(120).optional(),
  schedule: reportScheduleSchema.optional(),
  recipients: reportRecipientsSchema.optional(),
  format: reportFormatSchema.optional(),
  boardOptions: reportBoardOptionsSchema.nullish(),
  enabled: z.boolean().optional(),
});
export type ScheduledReportsPatchBody = z.infer<typeof scheduledReportsPatchBody>;

export const scheduledReportIdParams = z.object({ id: z.string().min(1) });

export const scheduledReportsListQuery = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(100),
});

export const scheduledReportsListReply = z.object({ data: z.array(scheduledReportView) });
export const scheduledReportsItemReply = z.object({ data: scheduledReportView });
export const scheduledReportsDeleteReply = z.object({ data: z.object({ deleted: z.boolean() }) });

/** What a board email would carry to each of these people, before it is saved. */
export const boardEmailPreviewBody = z.object({
  pageId: z.string().min(1),
  recipients: z.array(z.string().min(1)).min(1).max(BOARD_EMAIL_RECIPIENTS_MAX),
  boardOptions: reportBoardOptionsSchema.nullish(),
});

const previewFigure = z.object({ id: z.string(), title: z.string() });

export const boardEmailPreviewReply = z.object({
  data: z.object({
    pageId: z.string(),
    /** The cards the email carries, in the board's order. */
    figures: z.array(previewFigure),
    /** The days the cards that follow the board's period cover, were it sent now, in the business's zone. */
    days: z.object({ from: z.string(), to: z.string() }),
    recipients: z.array(
      z.object({
        userId: z.string(),
        name: z.string().nullable(),
        /** `all` / `some` / `none` of the cards; `no-board`: may not open it (not sent); `gone`: no such person, or suspended (not sent). */
        state: z.enum(['all', 'some', 'none', 'no-board', 'gone']),
        /** The cards they will see. */
        shown: z.array(z.string()),
        /** The cards left out for them, named in their email. */
        leftOut: z.array(z.string()),
        /** The figures as they will read them: only in the asker's own row (another person's figures are theirs). */
        values: z.record(z.string(), z.object({ value: z.number().nullable(), deltaPct: z.number().nullable() })).optional(),
      }),
    ),
  }),
});
