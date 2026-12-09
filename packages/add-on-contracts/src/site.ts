// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The site format, for an add-on that writes landing pages in it
 * (`addOn.landing.format: 2`): the engine's own parser, profiles, operations
 * and helpers (`@adminium/site`), so the add-on checks a page in its tests
 * exactly as the engine's seal and pages door read it.
 *
 *   import { parseSite, siteFromV1 } from '@adminiumjs/add-on-contracts/site';
 *   parseSite(page, { profile: 'landing', mode: 'write' });
 */
export * from '@adminium/site';
