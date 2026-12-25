// SPDX-License-Identifier: MIT
/** Zod schemas for the onboarding-state resource. */

import { z } from 'zod';

const onboardingStepView = z.object({
  key: z.string(),
  done: z.boolean(),
});

export const onboardingReply = z.object({
  data: z.object({
    checklist: z.object({
      steps: z.array(onboardingStepView),
      doneCount: z.number().int().min(0),
      totalCount: z.number().int().min(0),
      complete: z.boolean(),
    }),
    /** Per-user dismissal of the proactive surface (persisted in user prefs). */
    dismissed: z.boolean(),
    /** The databases whose time zone is only the server's own: nobody has set or confirmed it. */
    guessedTimeZones: z.array(z.object({ connectionId: z.string(), timeZone: z.string() })),
  }),
});
export type OnboardingReply = z.infer<typeof onboardingReply>;

export const onboardingDismissBody = z.object({
  dismissed: z.boolean().default(true),
});
export type OnboardingDismissBody = z.infer<typeof onboardingDismissBody>;
