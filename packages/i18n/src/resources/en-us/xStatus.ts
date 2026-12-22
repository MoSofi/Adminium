// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/en-US/xStatus.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "steps": "Progress",
  "allSteps": "All steps",
  "state": {
    "done": "Done",
    "now": "Now",
    "next": "Still to come",
    "stopped": "Ended here"
  },
  "yes": "Yes",
  "no": "No",
  "more": "There are more than are shown here.",
  "zone": "Times are local to the business ({zone}).",
  "private": "Anyone who has this link can see this page.",
  "dead": {
    "title": "This link doesn’t work any more",
    "body": "It may have ended, or a newer one may have taken its place. Ask the business that sent it for a new link."
  },
  "busy": {
    "title": "This page can’t be shown right now",
    "body": "Your link still works. Wait a minute, then try again."
  }
} as const;
