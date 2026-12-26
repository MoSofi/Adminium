// SPDX-License-Identifier: MIT
/**
 * AppShell: sidebar + sticky topbar + routed outlet, plus the app-wide
 * surfaces — ⌘K palette, shortcuts panel, offline banner — and the global
 * keyboard registrations: `/`, `?`, `⌘⇧L`, `⌘B`, Esc (display), ⌘K (bound
 * here by useCommandK) and the data-driven G-chords derived from the nav
 * tree.
 *
 * Also owns the realtime subscription: WS `config-changed` invalidates
 * `['bootstrap']` + `['page', *]` so nav edits and regeneration propagate
 * live without reload.
 */
import { useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { Outlet, useNavigate, useRouter, useRouterState } from '@tanstack/react-router';
import { WifiOff } from 'lucide-react';
import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { useCommandK, useTheme, useThemePrefs } from '@adminium/ui';

import { assistantAllowed, bootstrapQuery, findPageBySlug, flattenNav, holdsSystemAction } from '../app/bootstrap.js';
import { systemInfoQuery } from '../app/capabilities.js';
import { TrialMount } from '../trial/TrialMount.js';
import { openHref } from '../app/openHref.js';
import { pushRecent } from '../app/palette/recent.js';
import { gChordTargets } from '../app/shortcuts.js';
import type { RealtimeClient } from '../app/ws.js';
import { logout } from '../auth/authApi.js';
import { resyncOverrides } from '../i18n/setup.js';
import { t, useWordsRevision } from '../i18n/t.js';
import { getDesktopApi } from '../lib/desktop-runtime.js';
import { AppToastProvider } from '../pages/toasts.js';
import { hasStudioAccess } from '../studio/StudioGuard.js';
import { PageActionsProvider } from './PageActionsProvider.js';
import { initDock, setDockAvailable } from '../assistant/dock/dockStore.js';
import { setStudioAvailable } from '../add-ons/studioAvailable.js';
/* Lazy: a `?`-triggered help modal is never on the first-paint path, and the
   entry-chunk ratchet (scripts/check-entry-budget.mjs) is the right place to
   pay for that. Rendered only once opened, so no Suspense fallback is needed —
   there is nothing on screen to replace while the chunk loads. */
const DesignBanners = lazy(async () => ({ default: (await import('../designer/DesignBanners.js')).DesignBanners }));
const ShareBanner = lazy(async () => ({ default: (await import('../desktop/ShareBanner.js')).ShareBanner }));
// Only while the server's operator has hidden the public pages: Studio's strip saying so.
const OperatorHiddenStrip = lazy(() => import('../studio/OperatorHiddenStrip.js'));
const ShortcutsPanel = lazy(async () => ({
  default: (await import('./ShortcutsPanel.js')).ShortcutsPanel,
}));
/* Lazy for the same reason, and it is the larger of the two: the palette is a
   modal that is CLOSED on every first paint, on every route, for every user,
   so the entry chunk was carrying its body, ui's CommandPalette and the Radix
   Dialog family behind it purely so a dialog could render nothing. ⌘K is bound
   in AppShell (below) rather than inside the host, so the shortcut still works
   before the chunk exists — mounting is what the keypress triggers. Mounted on
   first open and kept mounted, so reopening never refetches. */
const CommandPaletteHost = lazy(async () => ({
  default: (await import('../app/palette/CommandPaletteHost.js')).CommandPaletteHost,
}));
import { useShortcut, useShortcutManager } from './ShortcutsProvider.js';
import { SidebarNav } from './SidebarNav.js';
import { SIDEBAR_DRAWER_ID, SIDEBAR_ID, useSidebarToggle } from './sidebarToggle.js';
/* Lazy for the palette's reason: the drawer is Radix Dialog, and it opens only
   on a narrow window, only when asked. Mounted while open; it has no exit
   animation to wait for. */
const SidebarDrawer = lazy(async () => ({
  default: (await import('./SidebarDrawer.js')).SidebarDrawer,
}));
import { Topbar } from './Topbar.js';
import { OTHER_DATABASES, ShownInScopeProvider } from '../shown-in/scope.js';
import { useCurrentGroup } from './workspaces/current.js';
import { OTHER_GROUP } from './workspaces/groups.js';
import { workspacesShown } from './workspaces/shown.js';
/* Lazy: asked for only where the person may use the assistant, and drawn a moment after the page. */
const AssistantBubble = lazy(async () => ({ default: (await import('./AssistantBubble.js')).AssistantBubble }));
/* Lazy: only a server whose menu groups by workspace follows links between them. */
const WorkspaceFollower = lazy(async () => ({ default: (await import('./workspaces/WorkspaceFollower.js')).WorkspaceFollower }));
/* Asked only when a sign-out would throw away saves that were never sent. */
const SignOutKept = lazy(() => import('./SignOutKept.js'));

/* Only where the operator switched presence on (`ADMINIUM_PRESENCE`): elsewhere its file is never asked for. */
const Presence = lazy(() => import('../app/presence.js'));

/** Desktop only: the update toaster's module is loaded only where the desktop bridge is. */
const DesktopUpdateToaster = lazy(async () => ({ default: (await import('../desktop/updates.js')).DesktopUpdateToaster }));

export function AppShell() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const router = useRouter();
  const { data: bootstrap } = useSuspenseQuery(bootstrapQuery());
  // The tab's workspace, for every "Shown in" list and picker. The menu calls "Other databases" `other`; "Shown in" calls it `~other`.
  const tabGroup = useCurrentGroup(bootstrap);
  // Whether an add-on's page may offer Adminium Studio (`host.data.studio.available`), said before its chunk loads.
  const studioAllowed = bootstrap.studio?.allowed === true;
  useEffect(() => {
    setStudioAvailable(studioAllowed);
  }, [studioAllowed]);
  // Said here and not by the bubble, whose code comes later: the header's Ask button and an add-on's page may ask before it is in.
  const assistant = assistantAllowed(bootstrap);
  const userId = bootstrap.user.id;
  useEffect(() => {
    setDockAvailable(assistant);
    if (assistant) initDock(userId);
  }, [assistant, userId]);
  const shownInWorkspace = tabGroup.current === null ? null : tabGroup.current.id === OTHER_GROUP ? OTHER_DATABASES : tabGroup.current.id;
  // A cached read the capabilities provider already made: no second request.
  const systemInfo = useQuery(systemInfoQuery()).data;
  const designMode = systemInfo?.designer?.mode === 'local';
  const presence = systemInfo?.presence === true;
  const resolved = useTheme();
  const { setPref } = useThemePrefs();
  const manager = useShortcutManager();

  const [paletteOpen, setPaletteOpen] = useState(false);
  // Latches on the first open from ANY source so the deferred chunk is
  // requested exactly once and never unmounted (see the effect below).
  const [paletteMounted, setPaletteMounted] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [offline, setOffline] = useState(false);

  const pathname = useRouterState({ select: (state) => state.location.pathname });
  // The rail beside a wide page, or a drawer over a narrow one: one switch for
  // both, behind the topbar's menu button and ⌘B.
  const sidebar = useSidebarToggle(pathname);
  // Recomputed when the words change: what it bakes in is translated text.
  const words = useWordsRevision();
  const title = useMemo(() => {
    const slugMatch = /^\/p\/([^/]+)/.exec(pathname);
    if (slugMatch !== null) {
      // Hidden pages title their tab like any other (30 follow-up).
      const item = findPageBySlug(bootstrap, slugMatch[1] ?? '');
      if (item !== null) return t(item.labelKey, item.fallback);
    }
    if (pathname.startsWith('/account')) return t('nav.account', 'Account');
    return t('nav.home', 'Home');
  }, [pathname, bootstrap, words]);

  // --- ⌘K Recent tracking: every page navigation / record open ----
  // lands in localStorage['adminium-recent:<userId>'] (app/palette/recent.ts),
  // so the palette's Recent group reflects real visits, not only palette use.
  useEffect(() => {
    const record = /^\/p\/([^/]+)\/r\/([^/]+)$/.exec(pathname);
    const match = record ?? /^\/p\/([^/]+)$/.exec(pathname);
    if (match === null) return;
    const slug = decodeURIComponent(match[1] as string);
    const item = findPageBySlug(bootstrap, slug);
    const pageLabel = item === null ? slug : t(item.labelKey, item.fallback);
    if (record !== null) {
      const recordId = decodeURIComponent(record[2] as string);
      pushRecent(bootstrap.user.id, {
        type: 'record',
        label: `${pageLabel} · ${recordId}`,
        href: pathname,
      });
    } else {
      pushRecent(bootstrap.user.id, { type: 'page', label: pageLabel, href: pathname });
    }
  }, [pathname, bootstrap.nav, bootstrap.user.id]);

  /** How many saves an add-on's page still holds on this device, while a sign-out waits for an answer about them. */
  const [kept, setKept] = useState<number | null>(null);
  const leave = () => {
    setKept(null);
    logout()
      .catch(() => undefined)
      .then(async () => (await import('../add-ons/deviceSaves.js')).clearSaves(bootstrap.user.id))
      .catch(() => 0)
      .then((left) => {
        queryClient.clear();
        // A store another tab does not let go of is still on this device: the sign-in page says how it goes.
        void navigate({ to: '/login', ...(left > 0 ? { search: { why: 'kept' as const } } : {}) });
      });
  };
  const signOut = () => {
    // What a page kept without a signal goes with the sign-out: asked first, while any of it was never sent.
    import('../add-ons/deviceSaves.js')
      .then(async (device) => device.unsentSaves(bootstrap.user.id))
      .catch(() => 0)
      .then((count) => (count > 0 ? setKept(count) : leave()));
  };

  // --- realtime: config-changed → invalidate; offline banner signal --------
  useEffect(() => {
    /*
     * The socket and what it invalidates load after the first paint: nothing
     * on screen is drawn from them before an event comes, and the resync on
     * connect (below) covers anything published while they loaded.
     */
    let stopped = false;
    let client: RealtimeClient | null = null;
    void Promise.all([import('../app/ws.js'), import('../api/realtime.js')]).then(
      ([{ createRealtimeClient }, { invalidateForRealtimeEvent, resyncConfigOnConnect }]) => {
        if (stopped) return;
        client = createRealtimeClient({
          // notifications:<userId> feeds the sidebar unread badge + feeds (M7 T6).
          channels: ['config-changed', `notifications:${bootstrap.user.id}`],
          // config-changed → bootstrap + page invalidation; table/widget-data
          // publications → data-list + widget-data invalidation; notifications:*
          // → the ['notifications'] prefix (src/api/realtime.ts).
          onEvent: (event) => {
            invalidateForRealtimeEvent(queryClient, event);
            // A translation edit changes no query — it changes what every key
            // resolves to — so it needs its own reaction.
            if (event.type === 'i18n.changed') void resyncOverrides();
          },
          onStatusChange: (connected) => {
            setOffline(!connected);
            // The at-least-once floor: the hub is in-process with no
            // cross-node fan-out, and a socket that dropped during the backoff
            // window silently missed every event published in it. Comparing the
            // version on reconnect is what stops a tab serving stale strings
            // forever.
            if (!connected) return;
            void resyncOverrides();
            // The same floor for everything `config-changed` feeds, and it is
            // needed on the FIRST open too, not only after a drop: this fires
            // once the socket is up, which is strictly after the page fetched
            // its bootstrap, so a build that landed in between published to
            // nobody. `['bootstrap']` never goes stale on its own, so without
            // this the page holds that payload for its whole life — which is how
            // `/p/<slug>` could sit on "This page is not in the running build"
            // until a reload. One read, and it widens only if a stamp moved.
            void resyncConfigOnConnect(queryClient);
          },
        });
        client.start();
      },
    );
    const onOnline = () => setOffline(false);
    const onOffline = () => setOffline(true);
    // Same floor for a tab that was simply in the background while an admin
    // edited copy — `visibilitychange` is the cheapest honest trigger.
    const onVisible = () => {
      if (document.visibilityState === 'visible') void resyncOverrides();
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      client?.stop();
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVisible);
    };
    // No locale dep: `resyncOverrides` reads the live instance itself, so this
    // effect no longer closes over one. Keeping it here would also tear the
    // socket down and reconnect it on every locale switch, which the switch has
    // no reason to do.
  }, [queryClient, bootstrap.user.id]);

  useCommandK(() => setPaletteOpen((open) => !open));
  // Keyed on `paletteOpen` rather than set at each trigger, because three paths
  // open the palette — ⌘K here, the `/` shortcut below, and the Topbar's search
  // button — and a latch wired to only one of them leaves the others opening a
  // host that was never mounted.
  useEffect(() => {
    if (paletteOpen) setPaletteMounted(true);
  }, [paletteOpen]);

  // --- global shortcut registrations --------------------------------
  useShortcut({
    id: 'palette',
    group: 'General',
    label: t('shortcuts.palette', 'Open command palette'),
    keys: ['⌘', 'K'],
    // Bound by the useCommandK call above — display-only here.
  });
  useShortcut({
    id: 'focus-search',
    group: 'General',
    label: t('shortcuts.search', 'Focus search'),
    keys: ['/'],
    handler: () => setPaletteOpen(true),
  });
  useShortcut({
    id: 'shortcuts-panel',
    group: 'General',
    label: t('shortcuts.panel', 'Show shortcuts panel'),
    keys: ['?'],
    handler: () => setShortcutsOpen((open) => !open),
  });
  useShortcut({
    id: 'toggle-theme',
    group: 'General',
    label: t('shortcuts.theme', 'Toggle light / dark'),
    keys: ['⌘', '⇧', 'L'],
    handler: () => setPref('theme', resolved.theme === 'dark' ? 'light' : 'dark'),
  });
  useShortcut({
    id: 'dismiss',
    group: 'General',
    label: t('shortcuts.dismiss', 'Close or dismiss'),
    keys: ['Esc'],
    // Bound by Radix overlays — display-only.
  });
  useShortcut({
    id: 'toggle-sidebar',
    group: 'View',
    label: t('shortcuts.sidebar', 'Toggle sidebar'),
    keys: ['⌘', 'B'],
    handler: sidebar.toggle,
  });

  // Data-driven G-chords: first ≤8 nav items with unique letters, plus
  // the static `G S` → Studio chord ("via G then S"). Registered here
  // rather than via `useShortcut` so both stay gated on role — a viewer never
  // sees a Studio entry in the shortcuts panel it would only 403 on — and so
  // `s` is reserved from the nav letters in the same pass.
  // `G S` lands on `/studio`, the connections hub, whose list needs
  // `connections.manage` — the role alone would register a chord that opens
  // the forbidden state for a custom role without it.
  const studioAccess =
    hasStudioAccess(bootstrap.roles) && holdsSystemAction(bootstrap, 'connections.manage');
  useEffect(() => {
    const targets = gChordTargets(flattenNav(bootstrap.nav), studioAccess ? ['s'] : []);
    const unregister = targets.map(({ item, letter }) =>
      manager.register({
        id: `go-${item.slug}`,
        group: 'Navigation',
        /* i18n-dynamic-key: `item.slug` is a tenant page slug the Engine derives from the
           customer's own database tables, so the value set does not exist at build time and
           cannot be enumerated into a map — no `shortcuts.go.*` key can ship for it. */
        label: t(`shortcuts.go.${item.slug}`, `Go to ${item.fallback}`),
        keys: ['G', 'then', letter.toUpperCase()],
        handler: () => void navigate({ to: '/p/$slug', params: { slug: item.slug } }),
      }),
    );
    if (studioAccess) {
      unregister.push(
        manager.register({
          id: 'go-studio',
          group: 'Navigation',
          label: t('shortcuts.studio', 'Go to Admin'),
          keys: ['G', 'then', 'S'],
          handler: () => void navigate({ to: '/studio' }),
        }),
      );
    }
    return () => {
      for (const fn of unregister) fn();
    };
  }, [manager, bootstrap.nav, navigate, studioAccess]);

  return (
    <AppToastProvider>
    <ShownInScopeProvider currentWorkspaceId={shownInWorkspace} view={tabGroup.view}>
    {/* A link to a page of another workspace's database moves the tab there. */}
    {workspacesShown(bootstrap) ? (
      <Suspense fallback={null}>
        <WorkspaceFollower bootstrap={bootstrap} />
      </Suspense>
    ) : null}
    <div className="flex min-h-dvh bg-bg text-fg">
      {offline ? (
        <div
          role="status"
          className="fixed inset-x-0 top-0 z-50 flex items-center justify-center gap-2 bg-warn px-3 py-2 text-[12.5px] font-bold text-accent-fg animate-[nb-slide_.3s_ease]"
        >
          <WifiOff className="size-[15px]" aria-hidden="true" />
          {t('states.offline.banner', "You're offline — trying to reconnect…")}
        </div>
      ) : null}

      <SidebarNav
        id={SIDEBAR_ID}
        bootstrap={bootstrap}
        onSignOut={signOut}
        className={sidebar.railOpen ? 'hidden lg:flex' : 'hidden'}
      />
      {sidebar.drawerOpen ? (
        <Suspense fallback={null}>
          <SidebarDrawer open onOpenChange={sidebar.setDrawerOpen}>
            {/* `static h-full`: inside the drawer the rail fills the panel rather
                than sticking to a viewport it no longer scrolls against. */}
            <SidebarNav id={SIDEBAR_DRAWER_ID} bootstrap={bootstrap} className="static h-full" />
          </SidebarDrawer>
        </Suspense>
      ) : null}

      {/* The provider has to span BOTH children: the topbar holds the slot, the
          outlet holds the pages that publish into it. */}
      <PageActionsProvider>
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar
            bootstrap={bootstrap}
            title={title}
            onOpenPalette={() => setPaletteOpen(true)}
            sidebarExpanded={sidebar.expanded}
            sidebarControls={sidebar.controls}
            onToggleSidebar={sidebar.toggle}
            onSignOut={signOut}
            onOpenAccount={() => void navigate({ to: '/account' })}
            onOpenPreferences={() => void navigate({ to: '/account/preferences' })}
            onOpenStudio={() => void navigate({ to: '/studio' })}
            onOpenStudioSettings={() => void navigate({ to: '/studio/settings' })}
            onOpenPayments={() => void navigate({ to: '/studio/payments' })}
            onOpenShipping={() => void navigate({ to: '/studio/shipping' })}
            onOpenHelp={() => void navigate({ to: '/help' })}
            onOpenChangelog={() => void navigate({ to: '/changelog' })}
          />
          {/* Inside the desktop app only (the bridge says so): a project shared on the network says it is. */}
          {getDesktopApi()?.project?.shareInfo === undefined ? null : (
            <Suspense fallback={null}>
              <ShareBanner />
            </Suspense>
          )}
          {/* Trial mode's strips, and its read-only state once it has ended: fetched on a trial only. */}
          <TrialMount shell />
          {/* Only a server run by `adminium design` says these: the file is asked for there and nowhere else. */}
          {designMode ? (
            <Suspense fallback={null}>
              <DesignBanners email={bootstrap.user.email} roles={bootstrap.roles} />
            </Suspense>
          ) : null}
          {bootstrap.publicPagesHidden && (
            <Suspense fallback={null}>
              <OperatorHiddenStrip />
            </Suspense>
          )}
          <main className="min-h-0 flex-1">
            {/* A page that waits (for its words, its code, its data) waits HERE: with no boundary of its own
                its wait would climb past the shell and take the rail and the top bar off the screen with it. */}
            <Suspense fallback={null}>
              <Outlet />
            </Suspense>
          </main>
        </div>
        {/* After the page column, inside the provider: the panel reads the page from the same
            channel the top bar's Ask button does. Docked, it is this row's third column. */}
        {assistant ? (
          <Suspense fallback={null}>
            <AssistantBubble bootstrap={bootstrap} />
          </Suspense>
        ) : null}
      </PageActionsProvider>

      {paletteMounted ? (
        <Suspense fallback={null}>
          <CommandPaletteHost
            open={paletteOpen}
            onOpenChange={setPaletteOpen}
            bootstrap={bootstrap}
            onNavigate={(slug) => void navigate({ to: '/p/$slug', params: { slug } })}
            onNavigateRecord={(slug, recordId) =>
              void navigate({ to: '/p/$slug/r/$recordId', params: { slug, recordId } })
            }
            onSignOut={signOut}
            onShowShortcuts={() => setShortcutsOpen(true)}
            onOpenHref={(href) => openHref(href, (path) => router.history.push(path))}
            onOpenApp={(target) => {
              if ('url' in target) window.open(target.url, '_blank', 'noopener');
              else void navigate({ to: '/a/$appKey/$', params: { appKey: target.appKey, _splat: target.path } });
            }}
          />
        </Suspense>
      ) : null}
      {kept !== null ? (
        <Suspense fallback={null}>
          <SignOutKept count={kept} onStay={() => setKept(null)} onSignOut={leave} />
        </Suspense>
      ) : null}
      {shortcutsOpen ? (
        <Suspense fallback={null}>
          <ShortcutsPanel open onOpenChange={setShortcutsOpen} />
        </Suspense>
      ) : null}
      {/* The app-global surface for `notify`-mode update availability — a
          desktop-only, guarded no-op elsewhere. Without a subscriber here the
          main process's broadcast update events fall off the end (green-but-
          broken); with it, a new version is heard app-wide, not only on /about. */}
      {presence ? (
        <Suspense fallback={null}>
          <Presence />
        </Suspense>
      ) : null}
      {getDesktopApi() === null ? null : (
        <Suspense fallback={null}>
          <DesktopUpdateToaster />
        </Suspense>
      )}
    </div>
    </ShownInScopeProvider>
    </AppToastProvider>
  );
}
