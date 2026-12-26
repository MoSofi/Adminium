// SPDX-License-Identifier: MIT
/**
 * TanStack Router tree — code-based,: a single dynamic `/p/$slug` route
 * resolves generated pages from the nav tree (the nav is data, the route is
 * code), auth screens are public, `/state/$stateId` addresses every system
 * state directly, and the catch-all renders the branded 404.
 * `hrefForPage`/`hrefForRecord` are the only way shell code builds links.
 */
import type { QueryClient } from '@tanstack/react-query';
import { useQuery } from '@tanstack/react-query';
import { Suspense, lazy, use, useMemo, useSyncExternalStore, type ComponentType, type ReactElement } from 'react';
import {
  Outlet,
  createRootRouteWithContext,
  createRoute,
  createRouter,
  redirect,
  type RouterHistory,
} from '@tanstack/react-router';
import { allLocales, getI18nRevision, subscribeI18nRevision } from '@adminium/i18n';

import { rememberInDesktopApp } from '../lib/desktop-runtime.js';
import { ThemeProvider, TooltipProvider, type ThemePrefs } from '@adminium/ui';
import { ChartDirectionBridge, WidgetRuntimeProvider } from '@adminium/widgets';
import { PeopleSourceProvider, type PeopleSource } from '@adminium/widgets/people-source';

import { dataIoRoutes } from '../data-io/routes.js';
import { assistantMessagesReady } from '../assistant/assistantMessages.js';
import { emailMessagesReady } from '../email/emailMessages.js';
import { filesMessagesReady } from '../files/filesMessages.js';
import { isLocalPath } from '../auth/nextTarget.js';
import { screensOpenUrl } from '../auth/screensLanding.js';
import { validateEmailTemplatesSearch } from '../email/search.js';
import { reportBuilderMessagesReady } from '../report-builder/reportBuilderMessages.js';
import { rolesMessagesReady } from '../team/rolesMessages.js';
import { validateReportBuilderSearch } from '../report-builder/search.js';
import { automationsMessagesReady } from '../automations/automationsMessages.js';
import {
  validateAutomationsSearch,
  validateWorkflowLogsSearch,
} from '../automations/search.js';
import { reportsRoutes } from '../reports/routes.js';
import { analyticsRoutes } from '../analytics/routes.js';
import { setupStateQuery } from '../setup/setupState.js';
import { HomePage } from '../pages/HomePage.js';
import { PageRenderer } from '../pages/PageRenderer.js';
import { preloadPageTemplates } from '../pages/templates.js';
import { LoginPage } from '../auth/LoginPage.js';
import { ShortcutsProvider } from '../shell/ShortcutsProvider.js';
import { useBrandedDocumentTitle } from '../shell/BrandMark.js';
import { AppShell } from '../shell/AppShell.js';
import { useLoadsAnew } from '../states/Outdated.js';
import { StatePage, SystemStateScreen } from '../states/StatePage.js';
import { pageQuery } from '../api/pages.js';
import { StudioGuard } from '../studio/StudioGuard.js';
import { studioRoutes } from '../studio/routes.js';
import { sampleBannerOwner, sampleDataQuery } from '../studio/apps/sampleDataStatus.js';
import { widgetRuntimeEnv } from '../lib/widget-runtime.js';
import { bootLocale } from '../i18n/setup.js';
import { api, ApiError } from './api.js';
import {
  addOnNavOf,
  appPagesOf,
  assistantAllowed,
  bootstrapQuery,
  defaultAddOnPage,
  defaultPageSlug,
  findPageBySlug,
  type BootstrapData,
  type ResolvedPrefs,
  type SystemAction,
} from './bootstrap.js';
import { isHostedPlanSurface } from './capabilities.js';
import { followLanguage } from './followLanguage.js';
import { beganKept, keptFor } from '../offline/mark.js';
import { requestIdForError, stateIdForError } from './query.js';

/** The people who sign in here whose name holds what was typed (who a mention may name), or who the given ids are. */
const peopleByName: PeopleSource = async (query, ids) =>
  (await api.get<{ people: { id: string; name: string }[] }>(`/api/v1/people?${ids === undefined ? `limit=8&q=${encodeURIComponent(query)}` : `ids=${ids.map(encodeURIComponent).join()}`}`)).people;

// --- lazy route components --------------------------------------------------
/**
 * Every route component below is behind a dynamic import, and the reason is the
 * gate: `check-entry-budget` measures the SYNCHRONOUSLY loaded set, and a route
 * component statically imported here is in it by definition — on every route,
 * for every user, including the ones who never open that screen.
 *
 * What is NOT lazy is deliberate: the sign-in form, `AppShell`, `HomePage`,
 * `PageRenderer` and `StatePage` are the first paint. Putting a
 * chunk fetch in front of those trades bytes for a blank frame, which is the
 * wrong trade at exactly the moment the app is being judged on speed.
 */
// Returns a FUNCTION component, not `ComponentType`. `ComponentType` is
// `ComponentClass | FunctionComponent`, and TanStack's `RouteComponent` accepts
// only the function half — so the wider return type failed `createRoute`'s
// `component` at eleven call sites. It only ever produces a function; saying so
// is the fix.
function lazyRoute(load: () => Promise<ComponentType>): () => ReactElement {
  const Lazy = lazy(async () => ({ default: await load() }));
  return function LazyRoute() {
    return (
      <Suspense fallback={null}>
        <Lazy />
      </Suspense>
    );
  };
}

const AboutPageLazy = lazyRoute(async () => (await import('../about/AboutPage.js')).AboutPage);
// Reached only from a link — "Forgot your password?" and the reset email — so
// every first paint was paying for two screens almost nobody opens.
const ForgotPageLazy = lazyRoute(async () => (await import('../auth/ForgotPage.js')).ForgotPage);
const ResetPageLazy = lazyRoute(async () => (await import('../auth/ResetPage.js')).ResetPage);
const SlipCodePageLazy = lazyRoute(async () => (await import('../auth/SlipCodePage.js')).SlipCodePage);
// Reached only from the mail that asks an existing account whether a staff record is theirs.
const ConfirmPersonPageLazy = lazyRoute(async () => (await import('../auth/ConfirmPersonPage.js')).ConfirmPersonPage);
// The second step of signing in, never the first paint: nobody arrives at it but from the
// sign-in form, which fetches this chunk before it sends them here (auth/LoginPage.tsx).
const OtpPageLazy = lazyRoute(async () => (await import('../auth/OtpPage.js')).OtpPage);
const AddOnPageHostLazy = lazyRoute(
  async () => (await import('../add-ons/AddOnPageHost.js')).AddOnPageHost,
);
const AddOnSettingsPageLazy = lazyRoute(
  async () => (await import('../studio/add-ons/AddOnSettingsPage.js')).AddOnSettingsPage,
);
const AppSurfacePageLazy = lazyRoute(
  async () => (await import('../apps/AppSurfacePage.js')).AppSurfacePage,
);
const ChangelogPageLazy = lazyRoute(async () => (await import('../changelog/ChangelogPage.js')).ChangelogPage);
const KnowledgeBasePageLazy = lazyRoute(async () => (await import('../kb/KnowledgeBasePage.js')).KnowledgeBasePage);
const AccountPageLazy = lazyRoute(async () => (await import('../pages/AccountPage.js')).AccountPage);
const ConfirmEmailPageLazy = lazyRoute(async () => (await import('../account/ConfirmEmailPage.js')).ConfirmEmailPage);
const NotificationSettingsPageLazy = lazyRoute(async () => (await import('../account/NotificationSettingsPage.js')).NotificationSettingsPage);
const PreferencesPageLazy = lazyRoute(async () => (await import('../account/PreferencesPage.js')).PreferencesPage);
const DesktopSettingsPageLazy = lazyRoute(async () => (await import('../desktop/DesktopSettingsPage.js')).DesktopSettingsPage);
const DesktopSetupHostLazy = lazyRoute(async () => (await import('../desktop/setup/desktopSetupHost.js')).DesktopSetupHost);
/*
 * `/setup` joins its desktop twin below in being lazy (2026-08-27).
 *
 * The self-host first-run wizard runs ONCE per instance, before anybody has an
 * account, and its route guard redirects to `/login` the moment a super admin
 * exists — so on a configured install nobody can reach it and everybody was
 * downloading it anyway, on every cold load, forever. It pulls the first-run wizard
 * and `TelemetryConsent` (7.0 KiB raw, attributed in the entry source map)
 * into the synchronously-loaded set to render a screen almost no session will
 * ever see: the same shape as the route bodies deferred on 2026-08-18/20/24.
 *
 * It is NOT one of the first-paint exceptions listed above. Those are the
 * screens a RETURNING user lands on; this is the one screen a returning user
 * provably cannot land on. And the guard already awaits `setupStateQuery()`
 * before the component renders, so the chunk fetch overlaps a round trip that
 * was happening regardless — on the one visit where it is fetched at all.
 */
const SetupPageLazy = lazyRoute(async () => (await import('../setup/SetupPage.js')).SetupPage);
const ApiDocsPageLazy = lazyRoute(async () => (await import('../api-docs/ApiDocsPage.js')).ApiDocsPage);
const GlobalDefaultsPageLazy = lazyRoute(async () => (await import('../settings/GlobalDefaultsPage.js')).GlobalDefaultsPage);
const OnboardingChecklistLazy = lazyRoute(async () => (await import('../onboarding/OnboardingChecklist.js')).OnboardingChecklist);

export interface RouterContext {
  queryClient: QueryClient;
}

// --- link helpers (the only way shell code builds links) --------------

export { hrefForPage, hrefForRecord } from './links.js';

// --- root: theming + keyboard providers around every surface ----------------

function toThemePrefs(prefs: ResolvedPrefs): Partial<ThemePrefs> {
  return { theme: prefs.theme, accent: prefs.accent, density: prefs.density, locale: prefs.locale };
}

/**
 * Direction for a locale `@adminium/ui` cannot know about. That package
 * has no dependency on `@adminium/i18n`, so the app injects the lookup;
 * `null` defers to the compiled table and the cached `dir` axis.
 */
function resolveLocaleDir(locale: string): 'ltr' | 'rtl' | null {
  const entry = allLocales().find((l) => l.id === locale);
  return entry?.dir ?? null;
}

function RootComponent() {
  // Cache subscription only — pre-auth surfaces render from the localStorage
  // pre-paint baseline; once bootstrap lands, server-resolved axes win
  // (ThemeProvider resolution order).
  const boot = useQuery({ ...bootstrapQuery(), enabled: false });
  const authed = boot.data !== undefined;

  // Branding is fetched here rather than in the shell: `/branding` is public,
  // and the surfaces that need it most (sign-in, 404, the error heroes) are
  // the ones the shell never wraps.
  useBrandedDocumentTitle();

  // Re-render the root's own providers when the words change. It does not
  // reach the routes below — TanStack memoises every `Outlet` — so each route
  // subscribes for itself (`followLanguage`, below the route tree). This is a
  // RE-RENDER, never a keyed remount: keying this subtree would remount
  // ThemeProvider — the owner of the locale axis and of the optimistic
  // `setPref` layer — which silently reverts a locale the user just chose and
  // destroys the Translations editor's own unsaved buffer on every save.
  useSyncExternalStore(subscribeI18nRevision, getI18nRevision, getI18nRevision);

  // Where maps come from is the session's answer: no server until it is known.
  // A new object only when the session is read again: this is context.
  const maps = boot.data?.maps;
  const runtimeEnv = useMemo(() => (maps === undefined ? widgetRuntimeEnv : { ...widgetRuntimeEnv, maps }), [maps]);

  return (
    <ThemeProvider
      resolveDir={resolveLocaleDir}
      {...(boot.data === undefined
        ? // Signed out: the language the strings booted in, so `lang` and `dir` agree with them.
          { globalDefaults: { locale: bootLocale() } }
        : { userPrefs: toThemePrefs(boot.data.prefs) })}
      onPrefChange={(key, value) => {
        // In the desktop app the two the app's own screens share are kept by the app as well, so its first screen
        // opens in the language and theme picked here. A pick only: nothing is written at boot.
        rememberInDesktopApp(key, value);
        // Persist per-user axes once signed in (ThemeProvider wiring).
        if (!authed) return;
        api.patch('/api/v1/me/prefs', { [key]: value }).catch(() => {
          // Non-fatal: the axis still applied locally; next boot re-resolves.
        });
      }}
    >
      <TooltipProvider>
        <ShortcutsProvider>
          {/* Bridge i18n dir → charts so chart chrome mirrors in RTL. */}
          <ChartDirectionBridge>
            {/* The offline asset policy. It belongs HERE, on
                the root route, rather than deeper: every widget in the product
                mounts through a WidgetHost under this Outlet — generated pages,
                the dashboard builder's canvas, the palette's previews — and each
                one reads this context to decide whether a `map-*` id may load a
                map engine, and from which map server (the session says). One
                provider below any of them is a page that can still pull the
                map engine in the desktop shell. */}
            <WidgetRuntimeProvider env={runtimeEnv}>
              {/* Who a text box that takes mentions may name: asked for as the writer types after an @. */}
              <PeopleSourceProvider value={peopleByName}>
                <Outlet />
              </PeopleSourceProvider>
            </WidgetRuntimeProvider>
          </ChartDirectionBridge>
        </ShortcutsProvider>
      </TooltipProvider>
    </ThemeProvider>
  );
}

const rootRoute = createRootRouteWithContext<RouterContext>()({
  component: RootComponent,
  // `SystemStateScreen`, not `NotFoundPage`: identical pixels (it resolves to
  // the same 404), and it is what names the browser tab on a route that has no
  // shell above it to do so.
  notFoundComponent: () => <SystemStateScreen stateId="not-found" />,
});

// --- public: auth group + direct-address system states ----------------------

/** Authed users bounce off auth screens back into the app (guard). */
function redirectIfAuthed(queryClient: QueryClient): void {
  if (queryClient.getQueryData(bootstrapQuery().queryKey) !== undefined) {
    throw redirect({ to: '/' });
  }
}

/**
 * First-run gate. A never-bootstrapped instance has no user to sign in as, so
 * every pre-auth surface routes to the wizard instead of showing a sign-in
 * form nobody can satisfy. `setupStateQuery` is `staleTime: Infinity` and
 * setup state is a one-way door, so this costs one request per session.
 *
 * Never fatal: if the probe itself fails (offline, 503 META_NOT_CONFIGURED),
 * fall through to the normal screen rather than trapping the user on a wizard
 * we cannot confirm they need.
 */
async function redirectIfSetupRequired(queryClient: QueryClient, hash: string): Promise<void> {
  let required: boolean;
  try {
    required = (await queryClient.ensureQueryData(setupStateQuery())).required;
  } catch {
    return;
  }
  // A welcome link opened on another path (`/#setup-token=…`, `/login#setup-token=…`) keeps the token
  // it carries: the wizard reads it from the fragment (`takeFragmentSetupToken`). Nothing else is carried.
  if (required) throw redirect({ to: '/setup', ...(/(?:^|&)setup-token=/.test(hash) ? { hash } : {}) });
}

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  /*
   * Two return channels, deliberately distinct: `returnTo` is the
   * dashboard's own — a client-side push after login. `next` is what the
   * SURFACE gate appends — the target may be a hosted app path this SPA
   * cannot render (on a mapped staff domain, EVERY non-reserved path is
   * surface-owned), so honoring it must be a DOCUMENT navigation, which
   * only LoginPage/OtpPage can perform. Both accept paths only — `//host`,
   * `/\host` and absolute URLs are dropped, never followed — and `next` is
   * followed only into an app's own screens (auth/nextTarget.ts).
   */
  validateSearch: (search: Record<string, unknown>): { returnTo?: string; next?: string; passwordSet?: '1'; why?: 'idle' | 'kept' } => ({
    ...(isLocalPath(search.returnTo) ? { returnTo: search.returnTo } : {}),
    ...(isLocalPath(search.next) ? { next: search.next } : {}),
    // Set by the reset/invite page once a password is saved: the screen says so, not "Welcome back".
    ...(search.passwordSet === '1' || search.passwordSet === 1 ? { passwordSet: '1' as const } : {}),
    // Set by an app's screens that signed a person out for being idle: the screen says why they are here.
    ...(search.why === 'idle' ? { why: 'idle' as const } : {}),
    // Set at a sign-out that could not delete what a page kept on this device.
    ...(search.why === 'kept' ? { why: 'kept' as const } : {}),
  }),
  beforeLoad: async ({ context, location }) => {
    redirectIfAuthed(context.queryClient);
    await redirectIfSetupRequired(context.queryClient, location.hash);
  },
  component: LoginPage,
});

/**
 * `/setup` — the first-run wizard. Reachable ONLY while setup is required: once
 * the super admin exists this redirects to `/login`, so the wizard cannot be
 * re-opened on a configured instance. (The server's 409 is the actual
 * guarantee; this is the UX that keeps users away from a dead end.)
 */
const setupRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/setup',
  beforeLoad: async ({ context }) => {
    const state = await context.queryClient.ensureQueryData(setupStateQuery());
    if (!state.required) throw redirect({ to: '/login' });
  },
  component: SetupPageLazy,
});

/**
 * `/desktop/setup` — the DESKTOP first-run wizard.
 *
 * NOT `/setup`, and the two are not variants of each other. `/setup` above is
 * the self-host bootstrap: an admin account and the consent answers, on a
 * server someone has already configured. This one also picks the data
 * directory, seeds the first database from one of four source cards, and
 * writes `config.json` — none of which exists off the desktop shell.
 *
 * ─── THIS ROUTE IS THE SHELL'S FRONT DOOR ────────────────────────────────────
 *
 * `main/index.ts`'s `appUrl` navigates the window here on EVERY launch with no
 * `config.json`, and only this wizard writes one. The route missing is
 * therefore not a dead link, it is an unusable product: the shipped tree
 * navigated here, TanStack fell through to `notFoundComponent`, and a brand-new
 * user's first and only screen was the branded 404 — with no account, no
 * database, and no way forward on this or any subsequent launch.
 *
 * ─── WHY THERE IS NO `beforeLoad` GUARD ──────────────────────────────────────
 *
 * `/setup` guards on `setupStateQuery().required` and bounces to `/login` when
 * setup is done. This one deliberately does not, because the checks that would
 * matter here cannot be made from a route guard:
 *
 * - "is this the desktop app?" is a BRIDGE question (`window.adminiumDesktop`), and
 *  `settingsDesktopRoute` below already establishes the house answer — the
 *  component owns that check, not the guard.
 *  - "is this a first run?" is a question about `config.json`, which the SERVER
 * cannot see (main owns that file) — so no server probe can answer it.
 *
 * The component is what degrades: off-desktop, or on a configured install, it
 * renders through and the server's own 409 on `POST /setup/super-admin` is the
 * real guarantee — the same division of labour `/setup`'s header states ("The
 * server's 409 is the actual guarantee; this is the UX").
 */
const desktopSetupRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/desktop/setup',
  component: DesktopSetupHostLazy,
});

/**
 * `/api-docs` — the public API explorer. A child of ROOT: it is drawn for
 * anyone, with no session and no shell, like `/setup`. There is no guard
 * because there is nothing to guard: the catalogue route answers 404 while
 * the page is switched off, and the page renders the not-found screen for
 * that answer.
 *
 * `?resource=&endpoint=` addresses one card. Anything else is dropped.
 */
const apiDocsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/api-docs',
  validateSearch: (search: Record<string, unknown>): { resource?: string; endpoint?: string } => ({
    ...(typeof search.resource === 'string' && /^[a-z][A-Za-z0-9_]{0,63}$/.test(search.resource)
      ? { resource: search.resource }
      : {}),
    ...(typeof search.endpoint === 'string' && /^(list|one|create|update|replace|delete|batch)$/.test(search.endpoint)
      ? { endpoint: search.endpoint }
      : {}),
  }),
  component: ApiDocsPageLazy,
});

/**
 * `/design` and `/design/$sessionId` — Adminium Designer. Children of ROOT,
 * outside the app shell like `/setup`: the Designer is a page of its own.
 *
 * Absent (not found) on a server that does not run the Designer. With no
 * session it is not a redirect to the login form: the server signs its owner
 * in with the one-use link `adminium design` opened, so a page with no session
 * here was reached by a spent link, and says so. A server whose owner has a
 * password sends the person to sign in.
 */
const DesignerRouteLazy = lazy(async () => ({ default: (await import('../designer/DesignerRoute.js')).DesignerRoute }));

const designRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/design',
  // The check lives in the Designer's own chunk: a dashboard that never opens /design never downloads it.
  beforeLoad: async (match) => (await import('../designer/gate.js')).designerGate(match),
  component: () => (
    <Suspense fallback={null}>
      <DesignerRouteLazy />
    </Suspense>
  ),
});

const designSessionRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/design/$sessionId',
  // The check lives in the Designer's own chunk: a dashboard that never opens /design never downloads it.
  beforeLoad: async (match) => (await import('../designer/gate.js')).designerGate(match),
  component: function DesignSession() {
    const { sessionId } = designSessionRoute.useParams();
    return (
      <Suspense fallback={null}>
        <DesignerRouteLazy sessionId={sessionId} />
      </Suspense>
    );
  },
});

const forgotRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/forgot',
  beforeLoad: ({ context }) => redirectIfAuthed(context.queryClient),
  component: ForgotPageLazy,
});

const resetRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/reset/$token',
  component: ResetPageLazy,
});

/** The code on a printed slip. Under `/login`, so a staff address serves it and a customer's refuses it. */
const slipCodeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login/code',
  validateSearch: (search: Record<string, unknown>): { failed?: '1' } => (search.failed === '1' ? { failed: '1' } : {}),
  component: SlipCodePageLazy,
});

/** Outside the shell, as the reset link is: whoever answers may only ever open their app's screens. */
const confirmPersonRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/account/confirm-person/$token',
  component: ConfirmPersonPageLazy,
});

const otpRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/otp',
  beforeLoad: ({ context }) => redirectIfAuthed(context.queryClient),
  component: OtpPageLazy,
});

/**
 * `/state/$stateId` addresses every system state directly — including
 * `suspended`, the 402 workspace-suspended screen (administrative copy since the
 * free-launch pivot). Hosted-plan surfaces are
 * "not rendered at all" outside Cloud, and on self-host/desktop its primary
 * action already goes nowhere (`StatePage`'s `suspended: () => undefined`), so
 * this is the one hosted-plan surface the SPA can actually reach. The 404 is the
 * honest answer: on a build with no billing, a billing page does not exist.
 */
function StateRouteComponent() {
  const { stateId } = stateRoute.useParams();
  if (isHostedPlanSurface(stateId)) return <SystemStateScreen stateId="not-found" />;
  return <SystemStateScreen stateId={stateId} />;
}

const stateRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/state/$stateId',
  component: StateRouteComponent,
});

// --- authed layout: session guard + error → system-state mapping ------------

function AppErrorComponent({ error }: { error: unknown }) {
  const away = useLoadsAnew(error);
  // Replaces `AppShell`, so there is no topbar to name the tab from.
  return <SystemStateScreen stateId={away ? 'offline' : stateIdForError(error)} requestId={requestIdForError(error)} />;
}

/** The shell, or what stands in for it for as long as a page that opened without a signal is open. */
const KeptShellLazy = lazyRoute(async () => (await import('../offline/KeptShell.js')).KeptShell);
const AppFrame = () => (beganKept() ? <KeptShellLazy /> : <AppShell />);

const appRoute = createRoute({
  id: 'app',
  getParentRoute: () => rootRoute,
  beforeLoad: async ({ context, location }): Promise<{ bootstrap: BootstrapData }> => {
    try {
      // Only a phone that keeps an add-on's page fetches what opens one without a signal.
      const kept = keptFor() === null ? null : await import('../offline/open.js').catch(() => null);
      const bootstrap = await (kept === null ? context.queryClient.ensureQueryData(bootstrapQuery()) : kept.openBootstrap(context.queryClient, location.pathname));
      return { bootstrap };
    } catch (error) {
      // 401 → login with returnTo (failure branches); everything else falls
      // through to the errorComponent's system-state mapping.
      if (error instanceof ApiError && error.status === 401) {
        // ...unless nobody has bootstrapped this instance yet, in which case
        // there is no account to return to — send them to the wizard.
        await redirectIfSetupRequired(context.queryClient, location.hash);
        throw redirect({ to: '/login', search: { returnTo: location.href } });
      }
      // Someone who opens only an app's own screens goes there, not to a
      // dashboard they cannot use.
      if (error instanceof ApiError && error.code === 'APP_SCREENS_ONLY') {
        const openUrl = screensOpenUrl((error.details as { openUrl?: unknown } | null)?.openUrl);
        if (openUrl !== null) {
          window.location.assign(openUrl);
          // The page is leaving; drawing "no access" on the way out would flash.
          return new Promise<never>(() => undefined);
        }
      }
      throw error;
    }
  },
  errorComponent: AppErrorComponent,
  component: AppFrame,
});

const indexRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/',
  beforeLoad: ({ context }) => {
    // `/` → the first Workspace nav item; empty nav renders the
    // empty-no-sources home.
    const slug = defaultPageSlug(context.bootstrap.nav, appPagesOf(context.bootstrap));
    if (slug !== null) throw redirect({ to: '/p/$slug', params: { slug } });
    // Nothing but an add-on's own screens: the first of them.
    const addOnPage = defaultAddOnPage(addOnNavOf(context.bootstrap));
    if (addOnPage !== null) throw redirect({ to: '/add-ons/$key/$', params: { key: addOnPage.key, _splat: addOnPage.ref } });
  },
  component: HomePage,
});

/**
 * Loader contract: resolve the slug against the bootstrap nav tree
 * (unknown slug → 404 in-component, NO server round trip) and prime
 * `['page', pageId]` via ensureQueryData. Loader failures (403/404/5xx from
 * the pages API) render the matching system state inside the content outlet.
 */
async function loadPageDocument(
  queryClient: QueryClient,
  bootstrap: BootstrapData,
  slug: string,
): Promise<void> {
  // Hidden pages resolve too (30 follow-up) — hidden is a sidebar fact, not
  // an existence fact; deep links and record cross-links land here.
  const item = findPageBySlug(bootstrap, slug);
  if (item === null) return; // PageRenderer renders the branded 404.
  // The templates' loaders arrive with the page document, not after it.
  void preloadPageTemplates().catch(() => undefined);
  // Whether the app's sample data is loaded, asked beside the page document
  // and waited for with it: known before the template draws, its banner is
  // in place above the cards from the start rather than pushing them down
  // when it arrives. Only for whoever is shown the banner; a failed read is
  // never the page's failure (prefetchQuery swallows it).
  const sampleOwner = sampleBannerOwner(bootstrap, item);
  await Promise.all([
    queryClient.ensureQueryData(pageQuery(item.pageId)),
    sampleOwner === null ? undefined : queryClient.prefetchQuery(sampleDataQuery(sampleOwner.key, sampleOwner.kind)),
  ]);
}

/** Page-scoped failure: system state inside the outlet — shell stays usable. */
function PageRouteErrorComponent({ error }: { error: unknown }) {
  const away = useLoadsAnew(error);
  return (
    <StatePage stateId={away ? 'offline' : stateIdForError(error)} requestId={requestIdForError(error)} fullPage={false} />
  );
}

const pageRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/p/$slug',
  // `?f.<column>=<op>:<value>` (a link that opens the list filtered) is read
  // by `pages/linkFilters.ts`, in the template's own chunk — see `PageSearch`.
  loader: ({ context, params }) => loadPageDocument(context.queryClient, context.bootstrap, params.slug),
  errorComponent: PageRouteErrorComponent,
  component: PageRenderer,
});

/** Record detail child route: template-dependent rendering. */
const pageRecordRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/p/$slug/r/$recordId',
  loader: ({ context, params }) => loadPageDocument(context.queryClient, context.bootstrap, params.slug),
  errorComponent: PageRouteErrorComponent,
  component: PageRenderer,
});

/**
 * Hosted app surfaces, blended into the shell.
 *
 * TWO routes for one screen because TanStack's splat does not match the empty
 * remainder: `/a/clients` alone would fall through to `notFoundComponent`
 * while `/a/clients/home` matched, which is the shape of bug that only shows up
 * when someone types the section root by hand. The bare form redirects into the
 * splat form so exactly one URL shape reaches the component.
 *
 * `/a/` rather than a bare `/<appKey>/` is deliberate, and acceptance criterion 7 pins
 * it: a bare app key stays a 404 forever, so an installed app can never shadow
 * a dashboard route and a new dashboard route can never shadow an app.
 */
const appSurfaceRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/a/$appKey/$',
  component: AppSurfacePageLazy,
});

const appSurfaceRootRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/a/$appKey',
  beforeLoad: ({ params }) => {
    throw redirect({ to: '/a/$appKey/$', params: { appKey: params.appKey, _splat: '' } });
  },
});

/**
 * A page an ADD-ON owns (51b). One route for every add-on page there will ever
 * be: what is installed is not knowable when this tree is built, and the splat
 * carries the page's own sub-paths so an add-on can have a detail screen
 * without the router being told about it.
 *
 * `/add-ons/` is the same defence `/a/` is for apps: an add-on key can never
 * shadow a dashboard route, and a dashboard route added later can never shadow
 * an add-on.
 */
const addOnPageRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/add-ons/$key/$',
  component: AddOnPageHostLazy,
});

const addOnPageRootRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/add-ons/$key',
  beforeLoad: ({ params }) => {
    throw redirect({ to: '/add-ons/$key/$', params: { key: params.key, _splat: '' } });
  },
});

/**
 * One add-on's settings, for whoever keeps them without managing add-ons (an
 * app's role holding `addOn:<key>:settings`). Its own prefix, so no add-on
 * page's address (`/add-ons/<key>/<ref>`) can ever be this screen.
 */
const addOnSettingsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/add-on-settings/$key',
  component: AddOnSettingsPageLazy,
});

const accountRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/account',
  component: AccountPageLazy,
});

/** The link mailed to a new sign-in address. Inside the signed-in shell: only the account that asked can use it. */
const confirmEmailRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/account/confirm-email/$token',
  component: ConfirmEmailPageLazy,
});

/** First-run onboarding surface; admin-gated in-component. */
const welcomeRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/welcome',
  component: OnboardingChecklistLazy,
});

// --- Preference surfaces ------------------- APPEND-ONLY additions
// coordinated with the concurrent /studio/* route work: this block adds exactly
// two routes and their two imports below.

const accountPreferencesRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/account/preferences',
  component: PreferencesPageLazy,
});

/**
 * Notification settings — the `page-settings` binding on a static route
 * until the Engine seeds the utility page (see
 * account/NotificationSettingsPage.tsx). Per-user surface, no role guard:
 * `/me/notification-prefs` is session-scoped on the server.
 */
const accountNotificationsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/account/notifications',
  component: NotificationSettingsPageLazy,
});

/**
 * Email templates manager. No client role guard: GET list/detail are
 * session-scoped on the server — the manager is read-useful to non-admins —
 * and PUT is guarded by `system:settings:manage`, whose 403 flows through
 * the standard route error mapping. The NAV entry (SidebarNav) is what
 * gates discovery to admins.
 */
/**
 * LAZY: the manager and the editor are one admin screen's worth of code the
 * rest of the app never needs, and the editor pulls the block registry behind
 * it. The split predates 39 — the old page reached `@adminium/widgets`' whole
 * registry through `page-builder`, 336 KiB minified in every user's entry
 * chunk — and stays for the same reason.
 */
const EmailTemplatesPageLazy = lazy(async () => {
  const mod = await import('../email/EmailTemplatesPage.js');
  return { default: mod.EmailTemplatesPage };
});

const EmailEditorPageLazy = lazy(async () => {
  const mod = await import('../email/EmailEditorPage.js');
  return { default: mod.EmailEditorPage };
});

/**
 * The `email` message namespace is deferred like `studio`'s: the route
 * bodies wait for it under the same Suspense boundary that waits for
 * their chunk, so a translated locale never paints the editor in English.
 */
/**
 * The assistant's namespace, waited on beside a host page's own so its *Ask
 * …* button never paints English and corrects itself a frame later.
 *
 * ONLY FOR A SESSION THAT COULD OPEN IT. On a stock install the grant is
 * seeded to Super Admin and Admin, so for most people this chunk is text no
 * button will ever render — and a fetch on every visit to a page that has no
 * button is a cost with nothing on the other side of it.
 */
function AssistantMessages({ children }: { children: ReactElement }) {
  const boot = useQuery({ ...bootstrapQuery(), enabled: false });
  if (boot.data !== undefined && assistantAllowed(boot.data)) use(assistantMessagesReady());
  return children;
}

function EmailMessages({ children }: { children: ReactElement }) {
  use(emailMessagesReady());
  return children;
}

function EmailTemplatesRouteComponent() {
  return (
    <Suspense fallback={null}>
      <EmailMessages>
        <AssistantMessages>
          <EmailTemplatesPageLazy />
        </AssistantMessages>
      </EmailMessages>
    </Suspense>
  );
}

function EmailEditorRouteComponent() {
  return (
    <Suspense fallback={null}>
      <EmailMessages>
        <AssistantMessages>
          <EmailEditorPageLazy />
        </AssistantMessages>
      </EmailMessages>
    </Suspense>
  );
}

const emailTemplatesRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/email-templates',
  validateSearch: validateEmailTemplatesSearch,
  component: EmailTemplatesRouteComponent,
});

const emailEditorRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/email-templates/$id',
  component: EmailEditorRouteComponent,
});

/**
 * The report builder — the authored surface: the same manager+editor
 * machine as the invoice surface, in the
 * same shape — lazy chunks, a deferred `reportBuilder` message namespace
 * gated under the Suspense boundary that waits for the chunk, and the nav
 * entry gating discovery.
 *
 * `/report-builder`, NOT `/reports`: that path is Scheduled Reports'
 * (`reports/routes.tsx`), a different feature that shares the English
 * word.
 */
const ReportBuilderPageLazy = lazy(async () => {
  const mod = await import('../report-builder/ReportBuilderPage.js');
  return { default: mod.ReportBuilderPage };
});

const ReportEditorPageLazy = lazy(async () => {
  const mod = await import('../report-builder/ReportEditorPage.js');
  return { default: mod.ReportEditorPage };
});

function ReportBuilderMessages({ children }: { children: ReactElement }) {
  use(reportBuilderMessagesReady());
  return children;
}

function ReportBuilderRouteComponent() {
  return (
    <Suspense fallback={null}>
      <ReportBuilderMessages>
        <AssistantMessages>
          <ReportBuilderPageLazy />
        </AssistantMessages>
      </ReportBuilderMessages>
    </Suspense>
  );
}

function ReportEditorRouteComponent() {
  return (
    <Suspense fallback={null}>
      <ReportBuilderMessages>
        <AssistantMessages>
          <ReportEditorPageLazy />
        </AssistantMessages>
      </ReportBuilderMessages>
    </Suspense>
  );
}

const reportBuilderRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/report-builder',
  validateSearch: validateReportBuilderSearch,
  component: ReportBuilderRouteComponent,
});

const reportEditorRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/report-builder/$id',
  component: ReportEditorRouteComponent,
});

/**
 * Automations: two admin routes in the same shape as the email and invoice
 * surfaces — lazy chunks,
 * the deferred `automations` message namespace gated under the Suspense
 * boundary that waits for the chunk, and the two `PLATFORM_NAV` rows gating
 * discovery. `system:automations:manage` is enforced on every route the
 * pages call; the rail entry is what keeps them out of everybody else's way.
 */
const AutomationRulesPageLazy = lazy(async () => {
  const mod = await import('../automations/AutomationRulesPage.js');
  return { default: mod.AutomationRulesPage };
});

const WorkflowLogsPageLazy = lazy(async () => {
  const mod = await import('../automations/WorkflowLogsPage.js');
  return { default: mod.WorkflowLogsPage };
});

function AutomationsMessages({ children }: { children: ReactElement }) {
  use(automationsMessagesReady());
  return children;
}

function AutomationRulesRouteComponent() {
  return (
    <StudioGuard requires="automations.manage">
      <Suspense fallback={null}>
        <AutomationsMessages>
          <AssistantMessages>
            <AutomationRulesPageLazy />
          </AssistantMessages>
        </AutomationsMessages>
      </Suspense>
    </StudioGuard>
  );
}

function WorkflowLogsRouteComponent() {
  return (
    <StudioGuard requires="automations.manage">
      <Suspense fallback={null}>
        <AutomationsMessages>
          <WorkflowLogsPageLazy />
        </AutomationsMessages>
      </Suspense>
    </StudioGuard>
  );
}

const automationsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/automations',
  validateSearch: validateAutomationsSearch,
  component: AutomationRulesRouteComponent,
});

const workflowLogsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/workflow-logs',
  validateSearch: validateWorkflowLogsSearch,
  component: WorkflowLogsRouteComponent,
});

const settingsDefaultsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/settings/defaults',
  component: GlobalDefaultsPageLazy,
});

/** Languages & translations moved to Studio › Translations: an old link lands there. */
const settingsTranslationsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/settings/translations',
  beforeLoad: () => {
    throw redirect({ to: '/studio/translations' });
  },
});

const accountSplatRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/account/$',
  component: AccountPageLazy,
});

/**
 * The desktop settings panel — this device's own settings, not the
 * workspace's. Renders the 404 state outside the Electron
 * shell; the component owns that check, because "is this the desktop app?" is a
 * bridge question and not something a route guard can ask the server.
 */
const settingsDesktopRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/settings/desktop',
  component: DesktopSettingsPageLazy,
});

/** About / version / licence + the self-host update notice. */
const aboutRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/about',
  component: AboutPageLazy,
});

// --- in-app product comms ------------------------------------------- For
// EVERYONE: help and release notes are things any signed-in user needs (a
// viewer hitting a wall needs the docs more than an admin does). The third
// surface that once sat here, the role-bound `/api-keys` page, was deleted;
// its keys are minted through `/api/v1/api-keys`.

const knowledgeBaseRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/help',
  component: KnowledgeBasePageLazy,
});

const changelogRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/changelog',
  component: ChangelogPageLazy,
});

// --- people & accountability ------------------------ All four are LAZY for
// the same reason Studio › Translations is: they are admin surfaces opened
// occasionally, and the entry chunk is already ~664 KiB gz against a 350 KiB
// v1.0 target. Statically importing a permission matrix, an audit table and a
// session list would spend the ratchet's remaining headroom on screens most
// sessions never open.
//
// Team/roles/audit sit behind `StudioGuard`, each narrowed
// to the key its routes check (`users.manage`, `roles.manage`, `audit.read`) —
// the built-in Admin holds the first and last but not Roles. That gate is UX;
// the server independently enforces all three. Account security is NOT
// guarded: it acts on the caller's own account, so every signed-in user needs
// it (a viewer changing their own password is the common case).

/** A screen behind `StudioGuard`, its code fetched when it is first opened: `lazyRoute`, guarded. */
function guardedRoute(requires: SystemAction, load: () => Promise<ComponentType>): () => ReactElement {
  const Screen = lazyRoute(load);
  return function GuardedRoute() {
    return (
      <StudioGuard requires={requires}>
        <Screen />
      </StudioGuard>
    );
  };
}

const TeamRouteComponent = guardedRoute('users.manage', async () => (await import('../team/TeamPage.js')).TeamPage);
/** Teams: every team route asks for "manage users", reading included. */
const TeamsRouteComponent = guardedRoute('users.manage', async () => (await import('../team/TeamsPage.js')).TeamsPage);
const AuditRouteComponent = guardedRoute('audit.read', async () => (await import('../audit/AuditLogPage.js')).AuditLogPage);

const RolesPageLazy = lazy(async () => {
  const mod = await import('../team/RolesPage.js');
  return { default: mod.RolesPage };
});

const FilesPageLazy = lazy(async () => {
  const mod = await import('../files/FilesPage.js');
  return { default: mod.FilesPage };
});

const SecurityPageLazy = lazy(async () => {
  const mod = await import('../account/SecurityPage.js');
  return { default: mod.SecurityPage };
});

/** Same choreography as `EmailMessages` — see the note above it. */
function RolesMessages({ children }: { children: ReactElement }) {
  use(rolesMessagesReady());
  return children;
}

function RolesRouteComponent() {
  return (
    <StudioGuard requires="roles.manage">
      <Suspense fallback={null}>
        <RolesMessages>
          <RolesPageLazy />
        </RolesMessages>
      </Suspense>
    </StudioGuard>
  );
}

/**
 * `/files` — a SYSTEM page like the audit log, not a generated one and not
 * the `page-files` template (which browses a
 * file-shaped table in the customer's own database).
 *
 * Behind `StudioGuard` for the same reason the audit log is: the server's real
 * boundary is `files.manage`, and without it the list is mine-only rather than
 * forbidden — so an admin who does not hold the grant still gets a working
 * page showing their own uploads, which is the honest degradation.
 */
/** Same choreography as `EmailMessages` — see the note above it. */
function FilesMessages({ children }: { children: ReactElement }) {
  use(filesMessagesReady());
  return children;
}

function FilesRouteComponent() {
  return (
    <StudioGuard>
      <Suspense fallback={null}>
        <FilesMessages>
          <FilesPageLazy />
        </FilesMessages>
      </Suspense>
    </StudioGuard>
  );
}

function AccountSecurityRouteComponent() {
  return (
    <Suspense fallback={null}>
      <SecurityPageLazy />
    </Suspense>
  );
}

const settingsTeamRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/settings/team',
  component: TeamRouteComponent,
});

const settingsTeamsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/settings/teams',
  component: TeamsRouteComponent,
});

const settingsRolesRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/settings/roles',
  component: RolesRouteComponent,
});

const auditRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/audit',
  component: AuditRouteComponent,
});

const filesRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/files',
  component: FilesRouteComponent,
});

const accountSecurityRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/account/security',
  component: AccountSecurityRouteComponent,
});

// --- assembly ----------------------------------------------------------------

const routeTree = rootRoute.addChildren([
  loginRoute,
  forgotRoute,
  resetRoute,
  slipCodeRoute,
  confirmPersonRoute,
  otpRoute,
  stateRoute,
  setupRoute,
  apiDocsRoute,
  designRoute,
  designSessionRoute,
  // The wizard. A CHILD OF ROOT, not of `appRoute`: `appRoute`'s beforeLoad
  // demands a bootstrap, and at first run there is no user to bootstrap as — it
  // would redirect the wizard to `/login`, which is the screen nobody can
  // satisfy on an install with zero accounts.
  desktopSetupRoute,
  appRoute.addChildren([
    indexRoute,
    pageRoute,
    pageRecordRoute,
    appSurfaceRoute,
    addOnPageRoute,
    addOnPageRootRoute,
    addOnSettingsRoute,
    appSurfaceRootRoute,
    accountRoute,
    confirmEmailRoute,
    welcomeRoute,
    accountPreferencesRoute,
    accountNotificationsRoute,
    // BEFORE `accountSplatRoute`: `/account/$` would otherwise swallow
    // `/account/security` and render the generic account page instead.
    accountSecurityRoute,
    accountSplatRoute,
    aboutRoute,
    settingsDefaultsRoute,
    settingsTranslationsRoute,
    settingsDesktopRoute,
    knowledgeBaseRoute,
    changelogRoute,
    settingsTeamRoute,
    settingsTeamsRoute,
    settingsRolesRoute,
    auditRoute,
    filesRoute,
    emailTemplatesRoute,
    emailEditorRoute,
    reportBuilderRoute,
    reportEditorRoute,
    automationsRoute,
    workflowLogsRoute,
    // Studio: connect wizard + remap route contract, role ≥ Admin.
    ...studioRoutes(appRoute),
    // More SPA surfaces (data-io, scheduled reports): same factory
    // pattern as studioRoutes — the modules define the surfaces, the router
    // only wires them. Server-side grants are the security boundary.
    ...dataIoRoutes(appRoute),
    ...reportsRoutes(appRoute),
    // The Analytics place: Overview, Boards and Visitors, one period for all three.
    ...analyticsRoutes(appRoute),
  ]),
]);

// Each route's screens re-render on a language switch or an override change: the root's re-render stops at the first `Outlet`.
followLanguage(routeTree);

export function createAppRouter(
  queryClient: QueryClient,
  options: { history?: RouterHistory | undefined } = {},
) {
  return createRouter({
    routeTree,
    context: { queryClient },
    defaultPreload: 'intent',
    defaultPreloadStaleTime: 0,
    ...(options.history === undefined ? {} : { history: options.history }),
  });
}

export type AppRouter = ReturnType<typeof createAppRouter>;

declare module '@tanstack/react-router' {
  interface Register {
    router: AppRouter;
  }
}
