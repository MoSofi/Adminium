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

export const BUNDLED_TEMPLATE_PINS: readonly TemplatePin[] = [
  { key: 'template-comb-clover', version: '1.0.0', integrity: 'sha512-/eh79vFw2Z6QceQNec3RbbATAJT30x0zc5KbeO9w1EUlcWThENZ4ZFpUTrEXBWhMJ9mD6dzZzxjIOgs+zBv/jw==' },
  { key: 'template-crumb-kettle', version: '1.0.0', integrity: 'sha512-Y0FbC+3D1qTN1+kgAa3/N1GO7WbnAL9VOOBvlRRwNH0mm5Gr3VHvL55uxav8W6rwiGU/gNyxcftOLFxvXpjQRA==' },
  { key: 'template-pizzeria-ventolina', version: '1.0.0', integrity: 'sha512-zWjoY30hrMrtkzqL+4NmgkzVFWro36YMV0ifFqlJjxSAARN3RK7Qcas4vMK5y1Xfd30d0CxuNyXfsga96o5xeg==' },
];
