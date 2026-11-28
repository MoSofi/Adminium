// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The pure leave core: no zod, no I/O, and no import but its own files and
 * `../leave-shape.js`, so an app can vendor it and its demo can never disagree
 * with the engine. Flat on purpose: the app's sync copies `leave/*.ts`.
 */
export * from '../leave-shape.js';
export * from './units.js';
export * from './civil.js';
export * from './count.js';
export * from './entitlement.js';
export { englandWales, englandWalesWith, ENGLAND_WALES_DEFAULT_DAYS, ENGLAND_WALES_LIMITS } from './preset-england-wales.js';
export { germany, germanyWith, germanEntitlement, GERMANY_DEFAULT_DAYS, GERMANY_LIMITS, holdLimitDay } from './preset-germany.js';
export * from './floors.js';
export { france, franceWith, FRANCE_DEFAULT_DAYS, FRANCE_LIMITS } from './preset-france.js';
export { denmark, denmarkWith, DENMARK_DEFAULT_DAYS, DENMARK_LIMITS } from './preset-denmark.js';
export { czechia, czechiaWith, CZECHIA_DEFAULT_DAYS, CZECHIA_LIMITS } from './preset-czechia.js';
export { earningYear, earningYearLots, type EarningYearRule } from './earning-year.js';
export { unitedStates, US_DEFAULT_DAYS, US_LIMITS } from './preset-us.js';
export * from './replay.js';
export * from './state.js';
export * from './deciders.js';
export * from './told.js';
export * from './away.js';
export * from './notice-gate.js';
export * from './close-line.js';
