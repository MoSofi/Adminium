// SPDX-License-Identifier: MIT
/**
 * `@adminiumjs/skin-kit`: a shop's own skin, as data.
 *
 * A skin package (an Adminium add-on with a `skin` block) carries a
 * `skin.json`: tokens, a block tree per slot of the app it skins, CSS per
 * slot, fonts and pictures. No script and no input field. This entry is the
 * pure part both sides run: the vocabulary, the checks against an app's
 * contract, the token grammars and the AA arithmetic, and (kit 1.1) the page
 * vocabulary an app's pages and a skin's own pages are written in. It also
 * holds what every app's theme layer shares: the owner's theme held to AA
 * (`holdOwnerTheme`), the look data helpers, the shared prop types, the
 * owner-link check (`checkTarget`), the screens that fail closed, and the
 * names of what no skin reaches (the locked faces, the contract button). The
 * browser loader is `@adminiumjs/skin-kit/loader`, the renderer
 * `@adminiumjs/skin-kit/react`, an app's skin start-up
 * `@adminiumjs/skin-kit/boot`, the Look preview handshake
 * `@adminiumjs/skin-kit/preview`, and the conformance harness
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
export * from './site-page.js';
export * from './hold.js';
export * from './look.js';
export * from './props.js';
export * from './target.js';
export * from './screens.js';
export * from './locks.js';
