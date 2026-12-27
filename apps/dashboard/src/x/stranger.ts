// SPDX-License-Identifier: MIT
/**
 * How a public page's own calls travel: without cookies, so no staff session
 * rides along. On a demo they carry them, because the visitor's copy of the
 * demo is found by its cookie: without it a form would be written to a copy
 * nobody opens again, and a list would not show what the visitor changed.
 * A demo's pages are known by the mark the server puts on every one
 * (`apps/server/src/demo/mark.ts`).
 */
export const strangerCredentials = (): RequestCredentials => (document.querySelector('script[src^="/x/demo/mark.js"]') === null ? 'omit' : 'same-origin');
