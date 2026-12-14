// SPDX-License-Identifier: MIT
/**
 * Test helpers the apps share. Node only, and never imported by a shipped
 * source (the manifest tests below refuse one that does).
 *
 * The suites take the app's own `{ describe, it, expect }`, so they register
 * with the runner that loaded the app's test file. The validator and the
 * engine are the app's: passed in, or loaded by path from the checkout the
 * app names. An app keeps one thin file per suite, and the one for the page
 * check reads `process.env.ADMINIUM_REPO` itself, because the app's CI decides
 * whether to fetch the engine by finding that name in `src`.
 *
 * A harness's `boot` takes its ports through `fetchablePorts(base, count)`,
 * which refuses a range holding a port Node's `fetch` will not reach.
 */
export type { Assertion, ExpectApi, SuiteApi, SuiteBody, TestApi, TestBody, Vitest } from './vitest.js';
export { SLOW_TEST_MS } from './vitest.js';
export {
  importsTestOnly,
  manifestFloorTests,
  manifestTests,
  type ManifestFloorTestsOptions,
  type ManifestTestsOptions,
  type ManifestValidator,
} from './manifest.js';
export {
  engineEntry,
  manifestPagesTests,
  type ManifestPagesTestsOptions,
  type PageEngine,
  type PageIssue,
} from './manifest-pages.js';
export {
  FLAG_CONSTANTS,
  defineRuleFindings,
  defineRulesTests,
  definedFlags,
  describeFinding,
  shippedSources,
  type DefineFinding,
  type DefineRulesInput,
  type DefineRulesTestsOptions,
} from './define-rules.js';
export {
  BLOCK,
  bundle,
  filesUnder,
  integrityOf,
  rawTables,
  recordedRelease,
  solve,
  tarball,
  untar,
  until,
  type Bundle,
  type ContractEngine,
  type RawTable,
  type RawTablesOptions,
} from './harness.js';
export {
  engineRelease,
  engineReleasePreload,
  releaseAtLeast,
  serverRelease,
  type EngineRelease,
  type EngineReleaseOptions,
} from './release.js';
export { demoTypesMatch, shippedDemoTypes } from './demo-types.js';
export { FETCH_BAD_PORTS, fetchablePorts, isFetchBadPort } from './ports.js';
export { lexSource, lineAt, withoutComments, type LexOptions } from './source.js';
