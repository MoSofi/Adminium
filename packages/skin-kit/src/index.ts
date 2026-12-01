// SPDX-License-Identifier: MIT
/**
 * `@adminiumjs/skin-kit`: a shop's own skin, as data.
 *
 * A skin package (an Adminium add-on with a `skin` block) carries a
 * `skin.json`: tokens, a block tree per slot of the app it skins, CSS per
 * slot, fonts and pictures. No script and no input field. This entry is the
 * pure part both sides run: the vocabulary, the checks against an app's
 * contract, the token grammars and the AA arithmetic, and (kit 1.1) the page
 * vocabulary an app's pages and a skin's own pages are written in. The
 * browser loader is `@adminiumjs/skin-kit/loader`, the renderer
 * `@adminiumjs/skin-kit/react`, and the conformance harness
 * `@adminiumjs/skin-kit/testing`.
 *
 * MIT: build skins on it freely.
 */
export * from './version.js';
export * from './tokens.js';
export * from './contract.js';
export * from './validate.js';
export * from './diff.js';
export * from './page.js';
