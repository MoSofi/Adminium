// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The pure desk core: working time, a ticket's clocks, and what a mail may do. No zod, no I/O, and
 * no import but its own files, so an app can vendor it and its sample can never
 * disagree with the engine. Flat on purpose: the app's sync copies `desk/*.ts`.
 */
export * from './zone.js';
export * from './calendar.js';
export * from './clock.js';
export * from './report.js';
export * from './mail.js';
export * from './route.js';
export * from './staff.js';
