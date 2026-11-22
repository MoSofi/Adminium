// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The pure leave core: no zod, no I/O, and no import but its own files and
 * `../leave-shape.js`, so an app can vendor it and its demo can never disagree
 * with the engine.
 */
export * from '../leave-shape.js';
