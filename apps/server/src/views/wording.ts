// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A banner group's wording version as visitors answer it (plan 89 C3, C4): the
 * measures of the group on anywhere and the engine's revision (`groupVersion`),
 * with the version of the group's words as `@adminium/legal-kit` writes them
 * (`visitWordingDigest`): a change to those words asks that group's visitors
 * again, and only that group's. The ledger keeps each version with the words'
 * own (`showGroupWords`).
 *
 * The words await the owner's legal read (see `legal-kit/src/visit-notice.ts`).
 */
import { visitWordingDigest } from '@adminium/legal-kit';
import { groupVersion, type AnalyticsTracking, type ChoiceGroup } from '@adminium/meta';

/** One group's version under a setting. */
export function wordingVersion(tracking: AnalyticsTracking, group: ChoiceGroup): string {
  return groupVersion(tracking, group, visitWordingDigest(group));
}
