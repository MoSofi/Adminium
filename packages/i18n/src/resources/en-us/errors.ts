// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/en-US/errors.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "UNAUTHENTICATED": "You need to sign in to continue.",
  "SESSION_EXPIRED": "Your session expired. Sign in again to continue.",
  "FORBIDDEN": "You don’t have permission to do that.",
  "PAGE_FORBIDDEN": "You don’t have permission to edit this page.",
  "NOT_FOUND": "That resource doesn’t exist or was removed.",
  "CONFLICT": "That change conflicts with the current state. Refresh and try again.",
  "ONE_ROW_TABLE": "This table holds the app’s settings: it has one row. Edit that row.",
  "UNIQUE_VIOLATION": "That value is already in use.",
  "VALIDATION_FAILED": "Some fields need attention before this can be saved.",
  "RATE_LIMITED": "Too many requests — wait a moment and try again.",
  "PAYLOAD_TOO_LARGE": "That request is too large.",
  "META_NOT_CONFIGURED": "No meta store is configured yet.",
  "CONNECTION_FAILED": "Adminium couldn’t reach the database.",
  "INTERNAL": "Something went wrong. Share the request id with support.",
  "OFFLINE": "You appear to be offline. Reconnect to continue.",
  "LLM_JSON_PARSE": "The AI response wasn’t valid JSON.",
  "LLM_TRUNCATED": "The AI response was cut off before it finished.",
  "LLM_VERSION_MISMATCH": "This response was made for an unsupported version. Regenerate the prompt in Settings → AI.",
  "LLM_MODEL_DECLINED": "The AI declined to produce suggestions for this schema.",
  "LLM_SCHEMA_INVALID": "The AI response didn’t match the expected shape.",
  "LLM_LOCALE_KEYS": "A translated value is missing one of the requested languages.",
  "LLM_UNKNOWN_TABLE": "The AI referenced a table that isn’t in this schema; the suggestion was discarded.",
  "LLM_UNKNOWN_COLUMN": "The AI referenced a column that isn’t in this schema; the suggestion was discarded.",
  "LLM_BAD_DISPLAY_COLUMN": "The suggested display column is an id, not a human-readable value.",
  "LLM_NOT_AN_ENUM": "The AI treated a column as a status list when it isn’t one.",
  "LLM_ENUM_VALUES": "The suggested status values don’t match the column’s actual values.",
  "LLM_UNKNOWN_RELATION": "The AI confirmed a relationship that isn’t declared in this schema.",
  "LLM_RELATION_INVALID": "The suggested relationship is invalid or duplicates an existing one.",
  "LLM_UNKNOWN_TEMPLATE": "The AI recommended a page template that isn’t allowed.",
  "LLM_UNKNOWN_WIDGET": "The AI recommended a dashboard widget that isn’t allowed.",
  "LLM_WIDGET_BINDING": "A suggested widget is bound to columns that don’t fit; it was dropped.",
  "LLM_GROUP_INVALID": "A navigation group is invalid — a table appears in more than one group.",
  "LLM_UNKNOWN_ICON": "The suggested icon isn’t available; a default icon was used instead.",
  "LLM_LABEL_COLLISION": "Two suggestions share a name; both would appear under the same title.",
  "LLM_RUN_MISMATCH": "This response looks like it was generated from a different prompt.",
  "POSTING_REFUSED": "This could not be saved: the add-on that keeps its records refused it.",
  "ADJUST_REFUSED": "This could not be applied to the price.",
  "CHECK_REFUSED": "This design cannot be ordered as it is.",
  "landing": {
    "unparsable": "This page can’t be published: its published copy isn’t a page Adminium can draw.",
    "marked": "This page can’t be published while a section still carries Milo’s mark. Look at each one first.",
    "slug": "This page can’t be published at that address. Use lower-case letters, digits and dashes, and not a word the addresses use.",
    "slugTaken": "Another page already has this address.",
    "assistant": "Milo can write a page’s draft, but never publish it or change whether it’s live.",
    "draftFailed": "Milo couldn’t write a page from that. Try again, or describe the page in other words."
  },
  "VIDEO_HOURS_USED_UP": "This school has used its video hours for this month. Add hours on the Billing page, or wait for the new month.",
  "VIDEO_UNAVAILABLE": "The video service could not be reached. Try again in a minute.",
  "VIDEO_UNREACHABLE": "The video service cannot reach this file. Keep files in a bucket, or give this server a public address."
} as const;
