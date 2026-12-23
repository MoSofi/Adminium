// SPDX-License-Identifier: MIT
/**
 * The keys the entry chunk may not name (`check-entry-budget.mjs`): those of
 * the deferred groups of `common`, every one `COMMON_DEFERRED_GROUPS` lists,
 * so a group made deferred later is guarded the day it is. A bare key
 * (`about.title`) reads `common`, so both spellings are refused. Left out:
 * `reports` and `audit`, whose names are also permissions the first paint may
 * well carry (`reports.manage`, `audit.read`), and `settings`
 * (`settings.manage`). A group whose name one permission shares stays guarded
 * but for that one name: `analytics.view`, which the rail and the bootstrap
 * read on the first paint.
 */
import { COMMON_DEFERRED_GROUPS, ERRORS_DEFERRED_GROUPS } from '@adminium/i18n/resources';

const PERMISSION_NAMES = new Set(['reports', 'audit', 'settings']);
const PERMISSION_KEYS = ['analytics.view'];

export const DEFERRED_COMMON_KEY = new RegExp(
  `['"\`](?:common:)?(?!(?:${PERMISSION_KEYS.map((key) => key.replace('.', '\\.')).join('|')})['"\`])(${COMMON_DEFERRED_GROUPS.filter((group) => !PERMISSION_NAMES.has(group)).join('|')})\\.[A-Za-z]`,
);

/** The same for the deferred groups of `errors`, which are always read with their namespace. */
export const DEFERRED_ERRORS_KEY = new RegExp(`['"\`]errors:(${ERRORS_DEFERRED_GROUPS.join('|')})\\.`);
