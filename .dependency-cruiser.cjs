// SPDX-License-Identifier: AGPL-3.0-only
/**
 * dependency-cruiser rules enforcing the import matrix of
 * (task).
 *
 * Layering: tokens → (i18n, charts, ui) → widgets → apps,
 * and engine → (adapters, schema-import, llm, manifest, meta-consumers) → server.
 *
 * Rules match dependencies both in their resolved form (packages/<dir>/…,
 * pnpm workspace symlinks resolve to the real path) and in their raw
 * specifier form (@adminium/<name>[/subpath], which is what dependency-cruiser
 * reports when a workspace package has not been built/resolved yet). Sanctioned
 * subpath entry points are carved out via pathNot.
 */

/** A workspace package in resolved, symlinked, or unresolved-specifier form. */
const pkg = (dir, name = dir) =>
  `^(packages/${dir}|node_modules/@adminium/${name}|@adminium/${name})(/|$)`;

/** An app workspace in resolved or unresolved-specifier form. */
const app = (dir, name = dir) =>
  `^(apps/${dir}|node_modules/@adminium/${name}|@adminium/${name})(/|$)`;

// Sanctioned subpath entry points.
// Browser-safe pure-Zod engine leaf: `@adminium/engine/config`.
const ENGINE_CONFIG_LEAF =
  '^(packages/engine|node_modules/@adminium/engine)/(src|dist)/config(-schema)?(/|\\.)|^@adminium/engine/config$';
// Adapter interface entry: `@adminium/engine/adapter`.
const ENGINE_ADAPTER_LEAF =
  '^(packages/engine|node_modules/@adminium/engine)/(src|dist)/adapter(/|\\.)|^@adminium/engine/adapter$';
// Pure-Zod page-config leaf inside widgets: `@adminium/widgets/page-config`.
const WIDGETS_PAGE_CONFIG_LEAF =
  '^(packages/widgets|node_modules/@adminium/widgets)/(src|dist)/page-config(/|\\.)|^@adminium/widgets/page-config$';
// Pure generator leaf inside widgets: `@adminium/widgets/generate`.
//
// The auto-instantiation pipeline is split across the two packages on purpose:
// the Engine drives the composition hooks ("`composeTemplate(…)` →
// `PageConfig` rows written to `adminium_pages`") while the rules and manifests
// they run on live in the Registry ("the Registry owns what can be instantiated
// and why … so the catalog and its trigger logic never drift apart"). That
// requires one engine → widgets edge. It is NOT `page-config`: that leaf is the
// frozen config-body schema the server and `@adminium/engine/config` bundle, and
// must not grow generator logic. So the generator gets its own leaf under the
// identical purity contract — zod + the page-config leaf only, no React, no
// component code, no `node:` builtins — gated by
// `packages/widgets/src/generate/leaf-purity.test.ts`.
const WIDGETS_GENERATE_LEAF =
  '^(packages/widgets|node_modules/@adminium/widgets)/(src|dist)/generate(/|\\.)|^@adminium/widgets/generate$';

const ANY_WORKSPACE = '^(packages|apps)/|^node_modules/@adminium/|^@adminium/';

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      comment: 'Circular dependencies are forbidden everywhere.',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      name: 'tokens-imports-nothing',
      comment: '@adminium/tokens is the leaf of the layering — it imports no workspace package.',
      severity: 'error',
      from: { path: '^packages/tokens/' },
      to: { path: ANY_WORKSPACE, pathNot: ['^packages/tokens/'] },
    },
    {
      name: 'legal-kit-imports-nothing',
      comment:
        '@adminium/legal-kit is MIT, for apps and skin authors to build on: its shipped code imports no workspace package (its tests may read the manifest validator).',
      severity: 'error',
      from: { path: '^packages/legal-kit/src/' },
      to: { path: ANY_WORKSPACE, pathNot: ['^packages/legal-kit/'] },
    },
    {
      name: 'app-kit-imports-nothing',
      comment:
        '@adminium/app-kit is MIT, for every app to build on, closed-source apps included: its shipped code imports no workspace package, so an app never takes the AGPL engine or a second copy of the validator through it (the app passes the validator in).',
      severity: 'error',
      from: { path: '^packages/app-kit/src/' },
      to: { path: ANY_WORKSPACE, pathNot: ['^packages/app-kit/'] },
    },
    {
      name: 'site-imports-nothing',
      comment:
        '@adminium/site is MIT, for apps, skins and templates to build on: its shipped code imports no workspace package, so the AGPL engine and the MIT kit can both read one format.',
      severity: 'error',
      from: { path: '^packages/site/src/' },
      to: { path: ANY_WORKSPACE, pathNot: ['^packages/site/'] },
    },
    {
      name: 'skin-kit-imports-only-site',
      comment:
        '@adminium/skin-kit is MIT, for apps and skin authors to build on: its shipped code imports no workspace package but the MIT site format.',
      severity: 'error',
      from: { path: '^packages/skin-kit/src/' },
      to: { path: ANY_WORKSPACE, pathNot: ['^packages/skin-kit/', '^packages/site/'] },
    },
    {
      name: 'i18n-no-ui-server',
      comment: '@adminium/i18n must never import ui or server.',
      severity: 'error',
      from: { path: '^packages/i18n/' },
      to: { path: [pkg('ui'), app('server')].join('|') },
    },
    {
      name: 'charts-only-tokens',
      comment: '@adminium/charts may import only @adminium/tokens from the workspace.',
      severity: 'error',
      from: { path: '^packages/charts/' },
      to: { path: ANY_WORKSPACE, pathNot: ['^packages/charts/', pkg('tokens')] },
    },
    {
      name: 'docs-only-tokens',
      comment:
        '@adminium/docs may import only @adminium/tokens from the workspace ' +
        'by the dependency matrix. The docs site is ' +
        'static prose + a token remap: it must never import product runtime code, ' +
        'or the published site would ship the app it documents. The two GENERATED ' +
        'JSON contracts below are exempt: they are data, not code — the docs site ' +
        'serves them verbatim at /openapi.json and /schemas/ir-v1.json via `?raw`, ' +
        'and both had been published as URLs with nothing behind them. A copy under ' +
        'apps/docs would satisfy this rule and reintroduce exactly the drift these ' +
        'endpoints exist to remove.',
      severity: 'error',
      from: { path: '^apps/docs/' },
      to: {
        path: ANY_WORKSPACE,
        pathNot: [
          '^apps/docs/',
          pkg('tokens'),
          '^apps/server/openapi\\.json$',
          '^packages/engine/ir-v1\\.schema\\.json$',
        ],
      },
    },
    {
      name: 'ui-no-charts-widgets-engine',
      comment: '@adminium/ui must never import charts, widgets, or engine.',
      severity: 'error',
      from: { path: '^packages/ui/' },
      to: { path: [pkg('charts'), pkg('widgets'), pkg('engine')].join('|') },
    },
    {
      name: 'widgets-no-full-engine',
      comment:
        '@adminium/widgets may import only the browser-safe @adminium/engine/config leaf, never the full engine.',
      severity: 'error',
      from: { path: '^packages/widgets/' },
      to: { path: pkg('engine'), pathNot: [ENGINE_CONFIG_LEAF] },
    },
    {
      name: 'widgets-no-meta-adapters-server',
      comment: '@adminium/widgets must never import meta, adapters, or server.',
      severity: 'error',
      from: { path: '^packages/widgets/' },
      to: { path: [pkg('meta'), pkg('adapter-[^/]+', 'adapter-[^/]+'), app('server')].join('|') },
    },
    {
      name: 'engine-no-meta-adapters',
      comment:
        '@adminium/engine defines the Adapter interface but never imports adapter packages (registration happens in the server); it must never import meta.',
      severity: 'error',
      from: { path: '^packages/engine/' },
      to: { path: [pkg('meta'), pkg('adapter-[^/]+', 'adapter-[^/]+')].join('|') },
    },
    {
      name: 'engine-no-full-widgets',
      comment:
        '@adminium/engine may import only the pure @adminium/widgets/page-config and @adminium/widgets/generate leaves, never widget component code.',
      severity: 'error',
      from: { path: '^packages/engine/' },
      to: { path: pkg('widgets'), pathNot: [WIDGETS_PAGE_CONFIG_LEAF, WIDGETS_GENERATE_LEAF] },
    },
    {
      name: 'adapters-only-engine-adapter',
      comment:
        'adapter-* packages may import only @adminium/engine/adapter (interface + SchemaModel types) from the workspace.',
      severity: 'error',
      from: { path: '^packages/(adapter-[^/]+)/' },
      to: { path: ANY_WORKSPACE, pathNot: ['^packages/$1/', ENGINE_ADAPTER_LEAF] },
    },
    {
      name: 'meta-no-engine-adapters-server',
      comment:
        '@adminium/meta is standalone (kysely + zod only) — it must never import engine, adapters, or server.',
      severity: 'error',
      from: { path: '^packages/meta/' },
      to: {
        path: [pkg('engine'), pkg('adapter-[^/]+', 'adapter-[^/]+'), app('server')].join('|'),
      },
    },
    {
      name: 'manifest-no-server-ui',
      comment: '@adminium/manifest must never import server or ui.',
      severity: 'error',
      from: { path: '^packages/manifest/' },
      to: { path: [app('server'), pkg('ui')].join('|') },
    },
    {
      name: 'schema-import-no-adapters-server',
      comment: '@adminium/schema-import must never import adapters or server.',
      severity: 'error',
      from: { path: '^packages/schema-import/' },
      to: { path: [pkg('adapter-[^/]+', 'adapter-[^/]+'), app('server')].join('|') },
    },
    {
      name: 'llm-no-server-ui',
      comment: '@adminium/llm must never import server or ui.',
      severity: 'error',
      from: { path: '^packages/llm/' },
      to: { path: [app('server'), pkg('ui')].join('|') },
    },
    {
      name: 'server-no-ui-widgets-charts',
      comment:
        '@adminium/server must never import ui, widgets, charts, or dashboard runtime code.',
      severity: 'error',
      from: { path: '^apps/server/' },
      to: { path: [pkg('ui'), pkg('widgets'), pkg('charts'), app('dashboard')].join('|') },
    },
    {
      name: 'dashboard-no-full-engine',
      comment:
        '@adminium/dashboard may import only the browser-safe @adminium/engine/config leaf, never the full (Node-only) engine.',
      severity: 'error',
      from: { path: '^apps/dashboard/' },
      to: { path: pkg('engine'), pathNot: [ENGINE_CONFIG_LEAF] },
    },
    {
      name: 'dashboard-no-meta-adapters-llm',
      comment: '@adminium/dashboard must never import meta, adapters, or llm.',
      severity: 'error',
      from: { path: '^apps/dashboard/' },
      to: { path: [pkg('meta'), pkg('adapter-[^/]+', 'adapter-[^/]+'), pkg('llm')].join('|') },
    },
    {
      name: 'dashboard-desktop-api-leaf-only',
      comment:
        'The ONE thing @adminium/dashboard may name from the Electron app is the ' +
        '`@adminium/desktop/api` types leaf: the typed contract lives in ' +
        'apps/desktop/src/preload/api.d.ts and is re-exported to the dashboard as ' +
        '@adminium/desktop/api (types only) so @adminium/dashboard compiles without Electron ' +
        'installed. Everything else in apps/desktop is main-process code — Electron, zod, ' +
        '`node:fs`, better-sqlite3 — and this is a browser bundle.\n' +
        'The rule is about the SPELLING, because that is what can go wrong. The specifier ' +
        'resolves through a tsconfig `paths` mapping (apps/dashboard/tsconfig.json), NOT a ' +
        'package dependency — @adminium/desktop#build already dependsOn @adminium/dashboard#build ' +
        '(turbo.json), so a package edge in this direction, of either kind, closes a task cycle. ' +
        'The cost of `paths` is that a relative reach into ../desktop/src would work just as ' +
        'well and would be a real app -> app source edge; this rule is what makes the one ' +
        'sanctioned specifier the only way in.\n' +
        'It stays TYPES-ONLY without needing a rule: api.d.ts is a declaration file, and ' +
        "apps/desktop/package.json exports './api' under the `types` condition alone, so a " +
        'runtime import has nothing to resolve to.',
      severity: 'error',
      from: { path: '^apps/dashboard/' },
      to: {
        // The SPECIFIER, and only the specifier. Not the file it maps to: the
        // `paths` mapping is invisible to dependency-cruiser (it reports the
        // unresolved `@adminium/desktop/api`), so a carve-out for
        // `apps/desktop/src/preload/api.d.ts` would whitelist nothing except a
        // relative `../../desktop/src/preload/api.js` — the one bypass this rule
        // is here to catch.
        path: '^(apps/desktop|node_modules/@adminium/desktop|@adminium/desktop)(/|$)',
        pathNot: ['^@adminium/desktop/api$'],
      },
    },
    {
      name: 'dashboard-server-ui-types-only',
      comment:
        'The ONE thing @adminium/dashboard may name from the server is `@adminium/server/ui`, ' +
        'the project UI kit\'s public types: the published ' +
        '`@adminiumjs/adminium/ui` declares what the dashboard\'s kit (src/project/kit/) must ' +
        'provide, and the compiler holds the two together. Like the desktop API leaf above, it ' +
        'resolves through a tsconfig `paths` mapping, not a package edge (the server package ' +
        'bundles the dashboard\'s build, so a package edge would close a cycle), and every ' +
        'importer uses `import type`. The rule is about the spelling: a relative reach into ' +
        'apps/server would be a real app -> app source edge.',
      severity: 'error',
      from: { path: '^apps/dashboard/' },
      to: {
        path: '^(apps/server|node_modules/@adminium/server|@adminium/server)(/|$)',
        pathNot: ['^@adminium/server/ui$'],
      },
    },
    {
      name: 'desktop-shell-only',
      comment:
        '@adminium/desktop may import ONLY @adminium/server from the workspace: the ' +
        'server (spawned) and the dashboard build output (static files), never a ' +
        'package\'s internals. The Electron shell contains zero business logic ' +
        '— anything feature-shaped belongs in the server or ' +
        'the dashboard, gated by runtime flag, not reached into from here.\n' +
        'The two absences are the point. @adminium/dashboard is consumed as BUILD OUTPUT: ' +
        'electron.vite.config.ts copies its dist/ and the server serves it, so an IMPORT of ' +
        'it would mean the shell had started rendering product UI itself. @adminium/meta is ' +
        'banned because the server is the only data owner — the main ' +
        'process never opens the meta-store, it asks the server. @adminium/tokens is absent ' +
        'too: the boot/crash splash pages get their CSS COPIED next to them at ' +
        'build time, which is a file, not an import edge.',
      severity: 'error',
      from: { path: '^apps/desktop/' },
      to: { path: ANY_WORKSPACE, pathNot: ['^apps/desktop/', app('server')] },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    // Tooling config files (eslint/vitest configs, build scripts) import @adminium/config
    // by design — they are dev-time wiring, not part of the runtime import graph the
    // dependency matrix governs.
    // `.storybook/` is the same category and is excluded for the same reason:
    // packages/ui/.storybook/preview.tsx loads `../../charts/src/styles.css` so the
    // chart stories in its glob render with their hand-written `.adm-chart-*` CSS
    // instead of unstyled SVG. That is a story-time asset, not a package edge —
    // packages/ui/package.json still declares only @adminium/tokens, and
    // `ui-no-charts-widgets-engine` still governs everything under packages/ui/src/.
    // `out/` joins `dist/` for the same reason: it is BUILD OUTPUT, not source.
    // apps/desktop emits there (electron-vite's convention),
    // and it also receives a copy of the dashboard's bundle. Cruising it reports
    // rollup's chunk graph — 47 `no-circular` errors about hashed asset chunks
    // that no human wrote and no rule governs.
    // `apps/server/dashboard/` is the third of these and was long missing: it is
    // gitignored, written only by apps/server/scripts/bundle-dashboard.mjs
    // (`prepack` / `bundle:dashboard` / the release script) and never by
    // `turbo run build`, so it exists locally after a pack and not in CI. Cruising
    // it reported 33 phantom `no-circular` errors over the SPA's hashed chunks,
    // which made a local `pnpm check-deps` disagree with the CI job.
    exclude: {
      path: '(^|/)(eslint|vitest|prettier|playwright|electron\\.vite)\\.config\\.(js|ts|mjs|cjs)$|(^|/)scripts/|(^|/)\\.storybook/|(^|/)storybook-static/|(^|/)vrt/|(^|/)dist/|(^|/)out/|^apps/server/dashboard/|(^|/)playwright-report/|(^|/)test-results/',
    },
    moduleSystems: ['es6', 'cjs'],
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      mainFields: ['module', 'main', 'types'],
      extensions: ['.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx', '.d.ts'],
    },
    reporterOptions: {
      text: { highlightFocused: true },
    },
  },
};
