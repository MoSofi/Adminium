// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The site templates this build bundles, by key, version and the hash of each
 * package: a copy of the pins of `scripts/release/templates-bundle.json`,
 * written with it by `scripts/release/update-templates-pins.mjs` and held
 * equal to it by a test (`templates-bundle-script.test.ts`). A bundled package
 * whose bytes are not listed here is never read.
 *
 * It is a module, not a read of that file, because the server that runs is
 * built and packed without the repository's `scripts/` folder.
 */
/** A bundled template's pin: its key, version and the sha512 of its package. */
export interface TemplatePin {
  key: string;
  version: string;
  integrity: string;
}

export const BUNDLED_TEMPLATE_PINS: readonly TemplatePin[] = [];
