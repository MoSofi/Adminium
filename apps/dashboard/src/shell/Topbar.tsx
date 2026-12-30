// SPDX-License-Identifier: MIT
/**
 * Sticky translucent topbar (ia-mapping color-mix + blur keeper): the page
 * title over an optional subtitle line, the desktop runtime chip,
 * chord-pending indicator ("G…"), the page-actions slot pages publish into,
 * global search affordance (`/` focuses, click opens ⌘K), the notification
 * bell (live unread count + feed over `/me/notifications`, M7 T6 — the WS
 * `notifications:<userId>` channel keeps both fresh via the shared
 * `['notifications']` query prefix), and the avatar menu, which is also where
 * light/dark now lives.
 *
 * The theme control is a menu item rather than a header button because the
 * header's icon slots are finite and a preference that is toggled once a day
 * does not deserve one — ⌘⇧L (AppShell), the ⌘K palette and the signed-out
 * auth screen all still reach it.
 */
import { lazy, Suspense, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useRouter } from '@tanstack/react-router';
import {
  ArrowLeft,
  Banknote,
  Bell,
  CircleHelp,
  Database,
  Globe,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  Settings,
  SlidersHorizontal,
  Sun,
  User,
  Truck,
} from 'lucide-react';
import {
  Avatar,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  IconButton,
  Kbd,
  Popover,
  PopoverContent,
  PopoverTrigger,
  SearchInput,
  Spinner,
  useTheme,
  useThemePrefs,
} from '@adminium/ui';

import { notificationsApi, unreadCountQuery, type NotificationDto } from '../api/notifications.js';
import { holdsSystemAction, type BootstrapData } from '../app/bootstrap.js';
import { showsDeployLink, systemInfoQuery } from '../app/capabilities.js';
import { PUT_ONLINE_URL } from '../kb/docsLinks.js';
import { t } from '../i18n/t.js';
import { PageAssistantButton } from './PageAssistantButton.js';
import { openHref } from '../app/openHref.js';
import { hasStudioAccess } from '../studio/StudioGuard.js';
import {
  PageActionsSlot,
  PageTitleAdornmentSlot,
  usePageBackTo,
  usePageDocumentTitle,
  usePageSubtitle,
  usePageTitle,
} from './PageActionsProvider.js';
import { TrialMount } from '../trial/TrialMount.js';
import { useDocumentPageTitle } from './documentTitle.js';
import { useChordPending } from './ShortcutsProvider.js';

/* The bell's feed loads on first open: the popover is closed on every first
   paint, and the feed's row times come from the widgets' relative-time
   formatter, whose module the entry chunk would otherwise carry for every
   user on every route. */
const NotificationFeed = lazy(async () => ({
  default: (await import('./NotificationFeed.js')).NotificationFeed,
}));

/* The runtime chip draws only in the desktop app: elsewhere its module (the chip, its states and the
   connection-health poll) is never asked for. */
const RuntimeChipHost = lazy(async () => ({ default: (await import('./RuntimeChipHost.js')).RuntimeChipHost }));

/* Only on a server somebody operates, for its Super Admins. */
const AskForHelpItem = lazy(() => import('./AskForHelpItem.js'));

/** The spinner the bell shows while its feed, or the feed's module, loads. */
function NotificationFeedLoading() {
  return (
    <div className="flex items-center justify-center py-8">
      <Spinner label={t('topbar.notificationsLoading', 'Loading notifications')} />
    </div>
  );
}

export interface TopbarProps {
  bootstrap: BootstrapData;
  /** Current page title for the breadcrumb slot. */
  title: string;
  onOpenPalette: () => void;
  /**
   * The menu button: the rail beside a wide page, or the drawer over a narrow
   * one (shell/sidebarToggle.tsx). It is the only way back to the navigation
   * on a narrow window, where the rail is not drawn at all.
   */
  onToggleSidebar: () => void;
  sidebarExpanded: boolean;
  /** The id the button controls; null while that element is not in the page. */
  sidebarControls: string | null;
  onSignOut: () => void;
  onOpenAccount: () => void;
  /**
   * `/account/preferences`. Separate from {@link onOpenAccount} because both
   * menu items used to call that one handler, so "Preferences" landed on the
   * account page and the preferences screen was reachable only by URL.
   */
  onOpenPreferences: () => void;
  /**
   * Studio entry points ("a Studio section appears in the user menu").
   * Rendered only for role ≥ Admin — `StudioGuard` and the server both
   * re-enforce, so this gates discovery, not access.
   */
  onOpenStudio: () => void;
  onOpenStudioSettings: () => void;
  /**
   * `/studio/payments`, for someone who holds a payments key but is not an
   * Admin (a bookkeeper's custom role). An Admin reaches it from Workspace
   * settings, one door per destination; without this a payments-only role
   * finds Payments by its address alone.
   */
  onOpenPayments?: () => void;
  /** `/studio/shipping`, for someone who holds `shipping.manage` but is not an admin. */
  onOpenShipping?: () => void;
  /**
   * `/help` and `/changelog`. Both shipped with a route, a built page and NO
   * entry point anywhere — not the rail, not this menu, not the palette. They
   * are here rather than in the sidebar because the router's own comment makes
   * the split: these two are for EVERYONE (a viewer hitting a wall needs the
   * docs more than an admin does), while the rail's platform tail is workspace
   * administration.
   */
  onOpenHelp: () => void;
  onOpenChangelog: () => void;
}

/**
 * The topbar bell (M7 T6 notification center): a live unread-count dot fed by
 * `unreadCountQuery` and a popover feed over `notificationsQuery` — opening
 * marks everything read (`read-all`), and the WS `notifications:<userId>`
 * events invalidate the shared `['notifications']` prefix so count + feed
 * stay honest across tabs. Item clicks follow the server-authored internal
 * `actionUrl` (e.g. `/exports`).
 */
function NotificationBell() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const unread = useQuery(unreadCountQuery());
  const unreadCount = unread.data ?? 0;

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (next && unreadCount > 0) {
      // Mark-read on open: the badge is a "you have unseen items" signal, and
      // opening the feed is seeing them. Failures are silent — the next WS
      // event or poll re-syncs the count.
      void notificationsApi
        .markAllRead()
        .then(() => queryClient.invalidateQueries({ queryKey: ['notifications'] }))
        .catch(() => undefined);
    }
  };

  const openItem = (item: NotificationDto) => {
    setOpen(false);
    // Server-authored addresses only: the dashboard's own ('/exports', '/reports', …) in place,
    // a record's own screen in its app as a document (app/openHref.ts).
    // A notice's link is always a path of this server, never another host's.
    if (item.actionUrl !== null && item.actionUrl.startsWith('/')) openHref(item.actionUrl, (path) => router.history.push(path));
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        {/* `border-border` overrides the `bordered` variant's `border-border-strong`:
            the comp's header controls sit on the same hairline as the bar itself. */}
        <IconButton
          size="xl"
          variant="bordered"
          // The badge's number is visible text, so the name carries it too (Label in Name, WCAG 2.5.3).
          label={
            unreadCount > 0
              ? t('topbar.notificationsUnread', 'Notifications, {count} unread', { count: unreadCount > 99 ? '99+' : String(unreadCount) })
              : t('topbar.notifications', 'Notifications')
          }
          className="relative border-border"
        >
          <Bell className="size-[17px]" />
          {unreadCount > 0 && (
            <span
              data-part="topbar-unread-badge"
              aria-hidden="true"
              className="pointer-events-none absolute -end-0.5 -top-0.5 min-w-4 rounded-full bg-accent px-1 font-mono text-[10px] font-bold leading-4 text-accent-fg tabular-nums"
            >
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </IconButton>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[340px] p-0" data-part="topbar-notifications">
        <div className="border-b border-border px-3.5 py-2.5 text-body-sm font-bold text-fg">
          {t('topbar.notifications', 'Notifications')}
        </div>
        {/* The popover mounts its content only while open, so the feed loads once it opens. */}
        <Suspense fallback={<NotificationFeedLoading />}>
          <NotificationFeed
            loading={<NotificationFeedLoading />}
            onOpenItem={openItem}
            onOpenSettings={() => {
              setOpen(false);
              router.history.push('/account/notifications');
            }}
          />
        </Suspense>
      </PopoverContent>
    </Popover>
  );
}

export function Topbar({
  bootstrap,
  title,
  onOpenPalette,
  onToggleSidebar,
  sidebarExpanded,
  sidebarControls,
  onSignOut,
  onOpenAccount,
  onOpenPreferences,
  onOpenStudio,
  onOpenStudioSettings,
  onOpenPayments,
  onOpenShipping,
  onOpenHelp,
  onOpenChangelog,
}: TopbarProps) {
  const resolved = useTheme();
  const { setPref } = useThemePrefs();
  const dark = resolved.theme === 'dark';
  const pending = useChordPending();
  const subtitle = usePageSubtitle();
  // A routed sub-screen names itself; the shell's path derivation only knows
  // `/p/$slug` and `/account`, and answers "Home" for everything else.
  const publishedTitle = usePageTitle();
  const backTo = usePageBackTo();

  /*
   * The browser tab, for every screen inside the shell — and the reason it is
   * named HERE rather than in each page: this component is the one place that
   * already knows what the current screen is called, and a tab named from any
   * other source is a second answer to that question, free to disagree with
   * the heading. The tab used to read "Adminium" everywhere, so a strip of six
   * open tabs was six identical labels.
   *
   * Everything below the shell publishes through the same channel, so there is
   * exactly one writer per screen; `documentTitle.ts` composes it with the
   * workspace name. `documentTitle` overrides the h1 for the screens whose
   * heading does not identify them (a record page's h1 is the record).
   */
  const publishedDocumentTitle = usePageDocumentTitle();
  useDocumentPageTitle(publishedDocumentTitle ?? publishedTitle ?? title);
  const { user } = bootstrap;
  const admin = hasStudioAccess(bootstrap.roles);
  const info = useQuery(systemInfoQuery()).data;
  const deployLink = showsDeployLink(info);

  return (
    <header
      data-part="topbar"
      /* The translucent base mixes --surface, not --bg: the sidebar beside it is
         --surface, so mixing page grey drew a visible seam along the shared edge.
         Height comes from padding rather than `h-14` — the title block is two
         lines whenever a page publishes a subtitle. Below `sm` the padding and
         gaps tighten: at 390 px the menu button, a page's actions and the avatar
         ran 19 px past the window, and the whole shell scrolled sideways. */
      className="sticky top-0 z-30 flex shrink-0 items-center gap-2 border-b border-border bg-[color-mix(in_srgb,var(--surface)_82%,transparent)] px-4 py-4 backdrop-blur-[8px] sm:gap-4 sm:px-7"
    >
      {/* First in the bar at every width: the rail's own edge, whichever side
          reading order puts it on. A stable name plus `aria-expanded` rather
          than a label that flips between "show" and "hide". */}
      <IconButton
        variant="ghost"
        size="lg"
        label={t('topbar.toggleSidebar', 'Toggle sidebar')}
        tooltip
        data-part="topbar-sidebar-toggle"
        aria-expanded={sidebarExpanded}
        {...(sidebarControls === null ? {} : { 'aria-controls': sidebarControls })}
        onClick={onToggleSidebar}
      >
        <Menu />
      </IconButton>

      {backTo === null ? null : (
        <IconButton
          variant="ghost"
          size="lg"
          label={t('nav.back', 'Back')}
          data-part="topbar-back"
          asChild
        >
          {/* Before the title, not inside the page body: a screen reached from
              a list needs its way out where the eye already is — beside the
              heading that tells you where you are. `rtl:-scale-x-100` because
              "back" is a direction, and the glyph has to follow the reading
              order the way the sign-out arrow already does. */}
          <Link to={backTo}>
            <ArrowLeft className="rtl:-scale-x-100" />
          </Link>
        </IconButton>
      )}

      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-2.5">
          {/* A long name is cut with an ellipsis: the whole name rides along, read on hover and by the page that set it. */}
          <h1 data-part="topbar-title" className="min-w-0 truncate text-topbar-title leading-[1.2] text-fg" title={publishedTitle ?? title}>
            {publishedTitle ?? title}
          </h1>
          <PageTitleAdornmentSlot />
        </div>
        {subtitle === null ? null : (
          <div data-part="topbar-subtitle" className="mt-0.5 truncate text-body-sm text-fg-muted">
            {subtitle}
          </div>
        )}
      </div>

      {/* "The topbar … gains a runtime chip next to the
          environment area, desktop only." There is no environment chip in the
          shell yet (03's app-shell reserves the slot), so the chip takes the
          slot beside the title — the same position, and the one place a fact
          about WHICH Adminium this is belongs. Loaded on the desktop runtime only. */}
      {info?.runtime === 'desktop' ? (
        <Suspense fallback={null}>
          <RuntimeChipHost />
        </Suspense>
      ) : null}

      {pending === null ? null : (
        <span data-part="chord-pending" className="text-caption font-bold text-fg-subtle">
          {pending.toUpperCase()}…
        </span>
      )}

      <div className="ms-auto flex items-center gap-2.5">
        {/* Page-owned controls lead the cluster, so the shell's own affordances
            keep a fixed position at the end of the bar as pages change. */}
        <PageActionsSlot />
        {/* After the page's own controls: its Ask button, when the page said what it is. */}
        <PageAssistantButton bootstrap={bootstrap} />

        {/* Read-only affordance: clicking (or `/`) opens the ⌘K palette.
            OUT OF THE TAB ORDER, and that is the fix for a keyboard trap
            `apps/e2e/tests/keyboard.spec.ts` caught on its first run. This is a
            decoy that blurs itself on focus and opens a MODAL, so tabbing into
            it threw the user into the palette — and Escape returns focus here,
            where the next Tab did it again. The bell and the account menu after
            it were unreachable by keyboard. The keyboard equivalent of this
            control is ⌘K, which is printed on its own face; the input is a
            mouse affordance and belongs where mouse affordances go. */}
        <SearchInput
          kbd="⌘K"
          placeholder={t('topbar.search', 'Search…')}
          readOnly
          tabIndex={-1}
          aria-hidden="true"
          data-part="topbar-search"
          className="hidden w-[220px] cursor-pointer sm:flex"
          inputClassName="cursor-pointer"
          onClick={onOpenPalette}
        />

        <NotificationBell />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            {/* Named by hidden text, not an aria-label: the avatar's initials are visible text, and an
                aria-label without them fails Label in Name (WCAG 2.5.3). The avatar is hidden from a
                screen reader, which hears "Account menu" as before. */}
            <button
              type="button"
              className="ms-1 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <span className="sr-only">{t('topbar.userMenu', 'Account menu')}</span>
              <Avatar name={user.name} size="md" aria-hidden="true" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-[220px]">
            <DropdownMenuLabel>
              <div className="truncate text-[13px] font-bold text-fg">{user.name}</div>
              <div className="truncate text-caption font-normal text-fg-subtle">{user.email}</div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem icon={<User />} onSelect={onOpenAccount}>
              {t('topbar.profile', 'Profile')}
            </DropdownMenuItem>
            <DropdownMenuItem icon={<Settings />} onSelect={onOpenPreferences}>
              {t('topbar.preferences', 'Preferences')}
            </DropdownMenuItem>
            {/* Verb label, not a checkbox item: the icon and the wording already
                say which way the switch goes, and a checked state would have to
                pick a side ("dark is on") that half the users read backwards.
                Closes on select (Radix default) — the theme flip is visible
                behind the closing menu either way, and staying open would leave
                a stale label under the cursor. Placed before the Studio
                separator so that separator still opens the admin-only section. */}
            <DropdownMenuItem
              icon={dark ? <Sun /> : <Moon />}
              trailing={<Kbd>⌘⇧L</Kbd>}
              onSelect={() => setPref('theme', dark ? 'light' : 'dark')}
            >
              {dark ? t('theme.toLight', 'Light mode') : t('theme.toDark', 'Dark mode')}
            </DropdownMenuItem>
            {admin ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>{t('topbar.studio', 'Admin')}</DropdownMenuLabel>
                {/* `/studio` lists connections, which needs `connections.manage`. */}
                {holdsSystemAction(bootstrap, 'connections.manage') ? (
                  <DropdownMenuItem icon={<Database />} onSelect={onOpenStudio}>
                    {t('topbar.dataConnections', 'Data connections')}
                  </DropdownMenuItem>
                ) : null}
                {/* Pages is deliberately absent: Server settings owns the
                    entry point ("Manage pages"), so the menu lists one door per
                    destination instead of two paths to the same surface. */}
                <DropdownMenuItem icon={<SlidersHorizontal />} onSelect={onOpenStudioSettings}>
                  {t('topbar.workspaceSettings', 'Server settings')}
                </DropdownMenuItem>
              </>
            ) : null}
            {!admin && onOpenPayments !== undefined && (holdsSystemAction(bootstrap, 'payments.manage') || holdsSystemAction(bootstrap, 'payments.view')) ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem icon={<Banknote />} onSelect={onOpenPayments} data-testid="topbar-payments">
                  {t('topbar.payments', 'Payments')}
                </DropdownMenuItem>
              </>
            ) : null}
            {!admin && onOpenShipping !== undefined && holdsSystemAction(bootstrap, 'shipping.manage') ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem icon={<Truck />} onSelect={onOpenShipping} data-testid="topbar-shipping">
                  {t('topbar.shipping', 'Shipping')}
                </DropdownMenuItem>
              </>
            ) : null}
            {/* One group after Studio and before Help centre, for everyone
                signed in: trial mode's Upgrade (same tab, with the operator's
                address set; `TrialMount`), then "Put this online…" (unless
                the operator set ADMINIUM_DEPLOY_LINK=off; the system browser
                on the desktop). */}
            {deployLink ? <DropdownMenuSeparator /> : null}
            <TrialMount menu />
            {deployLink ? (
              <DropdownMenuItem icon={<Globe />} onSelect={() => window.open(PUT_ONLINE_URL, '_blank', 'noopener')} data-testid="topbar-put-online">
                {t('topbar.putOnline', 'Put this online…')}
              </DropdownMenuItem>
            ) : null}
            {/* Product comms, below Studio because they are read occasionally
                and not gated: a viewer sees Profile/Preferences/theme, then
                these two, then Sign out. */}
            <DropdownMenuSeparator />
            {/* A Super Admin of a server somebody operates asks them, on their own site. */}
            {bootstrap.operated?.helpUrl == null ? null : (
              <Suspense fallback={null}>
                <AskForHelpItem url={bootstrap.operated.helpUrl} />
              </Suspense>
            )}
            <DropdownMenuItem icon={<CircleHelp />} onSelect={onOpenHelp}>
              {t('topbar.help', 'Help centre')}
            </DropdownMenuItem>
            <DropdownMenuItem icon={<Megaphone />} onSelect={onOpenChangelog}>
              {t('topbar.changelog', 'What’s new')}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem icon={<LogOut className="rtl:-scale-x-100" />} onSelect={onSignOut}>
              {t('topbar.signOut', 'Sign out')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
