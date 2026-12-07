// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The topbar notification bell AS THE PRODUCT RENDERS IT (M7 T6 wave-2 fix):
 * the wave shipped the whole notifications stack — routes, meta tables, WS
 * channel, feed mapper — while the bell stayed a "arrives with M7" placeholder
 * and NOTHING surfaced the unread count or the feed (the compiles-green,
 * dead-in-the-app class). This renders the REAL `Topbar` and asserts the two
 * reachability claims: the bell shows the live unread count, and opening it
 * renders the `/me/notifications` rows, marks them read, and follows the
 * server-authored `actionUrl`.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { ThemeProvider, TooltipProvider } from '@adminium/ui';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { notificationsApi, type NotificationsPage } from '../api/notifications.js';
import { createQueryClient } from '../app/query.js';
import { jsonResponse, makeBootstrap } from '../test/fixtures.js';
import { ShortcutsProvider } from './ShortcutsProvider.js';
import { Topbar } from './Topbar.js';

const historyPush = vi.fn();

vi.mock('@tanstack/react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tanstack/react-router')>();
  return {
    ...actual,
    useRouter: () => ({ history: { push: historyPush } }),
    useNavigate: () => vi.fn(),
  };
});

const FEED: NotificationsPage = {
  items: [
    {
      id: 'ntf_1',
      kind: 'report.ready',
      actorLabel: 'Adminium',
      title: 'Report ready: Weekly customers',
      body: '3 rows · CSV data snapshot',
      entity: { exportId: 'exp_1' },
      actionUrl: '/exports',
      readAt: null,
      createdAt: Date.now() - 60_000,
    },
    {
      id: 'ntf_2',
      kind: 'report.failed',
      actorLabel: 'Adminium',
      title: 'Report failed: Ops digest',
      body: 'The report’s page no longer exists.',
      entity: null,
      actionUrl: '/reports',
      readAt: Date.now() - 3_000_000,
      createdAt: Date.now() - 3_600_000,
    },
  ],
  unreadCount: 1,
  nextCursor: null,
};

function stubFetch(feed: NotificationsPage) {
  const fetchMock = vi.fn().mockImplementation((input: unknown) => {
    const url = String(input);
    if (url.startsWith('/api/v1/me/notifications')) {
      return Promise.resolve(jsonResponse(200, { data: feed }));
    }
    if (url.startsWith('/api/v1/system/info')) {
      return Promise.resolve(
        jsonResponse(200, {
          version: '0.5.0',
          node: 'v22.0.0',
          dialect: 'sqlite',
          runtime: 'self-host',
          smtpConfigured: false,
          networkFeaturesAllowed: true,
        }),
      );
    }
    return Promise.resolve(
      jsonResponse(404, { error: { code: 'NOT_FOUND', message: 'nope', requestId: 'req_a' } }),
    );
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderTopbar() {
  const queryClient = createQueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <TooltipProvider>
          <ShortcutsProvider>
            <Topbar
              bootstrap={makeBootstrap()}
              title="Customers"
              onOpenPalette={() => {}}
              onToggleSidebar={() => {}}
              sidebarExpanded
              sidebarControls={null}
              onSignOut={() => {}}
              onOpenAccount={() => {}}
              onOpenPreferences={() => {}}
              onOpenStudio={() => {}}
              onOpenStudioSettings={() => {}}
              onOpenHelp={() => {}}
              onOpenChangelog={() => {}}
            />
          </ShortcutsProvider>
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  historyPush.mockClear();
});

describe('the notification bell in the real Topbar', () => {
  it('shows the live unread count on the bell, inside the topbar', async () => {
    stubFetch(FEED);
    renderTopbar();

    const badge = await screen.findByText('1');
    expect(badge.getAttribute('data-part')).toBe('topbar-unread-badge');
    expect(badge.closest('[data-part="topbar"]')).not.toBeNull();
  });

  it('opening the bell renders the feed rows and marks everything read', async () => {
    stubFetch(FEED);
    const markAll = vi
      .spyOn(notificationsApi, 'markAllRead')
      .mockResolvedValue({ updated: 1, unreadCount: 0 });
    renderTopbar();
    await screen.findByText('1');

    await userEvent.setup().click(screen.getByRole('button', { name: /^Notifications/ }));

    // The real /me/notifications rows — title + body — render in the popover.
    expect(await screen.findByText('Report ready: Weekly customers')).toBeDefined();
    expect(screen.getByText('3 rows · CSV data snapshot')).toBeDefined();
    expect(screen.getByText('Report failed: Ops digest')).toBeDefined();
    // Unread affordance: exactly the unread row carries the dot.
    expect(document.querySelectorAll('[data-part="notification-unread-dot"]')).toHaveLength(1);
    // Opening the feed IS seeing it — the badge's read-all fires.
    await waitFor(() => {
      expect(markAll).toHaveBeenCalledTimes(1);
    });
  });

  it('clicking a notification follows its server-authored actionUrl', async () => {
    stubFetch(FEED);
    vi.spyOn(notificationsApi, 'markAllRead').mockResolvedValue({ updated: 1, unreadCount: 0 });
    renderTopbar();
    await screen.findByText('1');

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /^Notifications/ }));
    await user.click(await screen.findByText('Report ready: Weekly customers'));

    expect(historyPush).toHaveBeenCalledWith('/exports');
  });

  it('a notice about a record that opens in its app is followed there as a document, and an address of another host never', async () => {
    const about = (id: string, title: string, actionUrl: string) => ({ ...FEED.items[0]!, id, title, actionUrl, kind: 'automation.notice' });
    stubFetch({
      ...FEED,
      items: [
        { ...about('ntf_a', 'Amount changed: Atrium', '/apps/crm/staff/deals/12'), opens: { appKey: 'crm', path: '/deals/12' } },
        about('ntf_b', 'Shown inside the dashboard', '/a/crm/deals/12'),
        about('ntf_c', 'Forged host', 'https://evil.example/deals/12'),
        about('ntf_d', 'Forged slashes', '//evil.example/deals/12'),
      ],
    });
    vi.spyOn(notificationsApi, 'markAllRead').mockResolvedValue({ updated: 1, unreadCount: 0 });
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    renderTopbar();
    await screen.findByText('1');
    const user = userEvent.setup();
    const follow = async (title: string): Promise<void> => {
      await user.click(screen.getByRole('button', { name: /^Notifications/ }));
      await user.click(await screen.findByText(title));
    };

    // The app's own address is not this bundle's to draw: a new document.
    await follow('Amount changed: Atrium');
    expect(open).toHaveBeenCalledExactlyOnceWith('/apps/crm/staff/deals/12', '_blank', 'noopener');
    expect(historyPush).not.toHaveBeenCalled();
    // A side shown inside the dashboard is followed in place.
    await follow('Shown inside the dashboard');
    expect(historyPush).toHaveBeenCalledExactlyOnceWith('/a/crm/deals/12');
    // Neither forged address is followed anywhere.
    await follow('Forged host');
    await follow('Forged slashes');
    expect(open).toHaveBeenCalledTimes(1);
    expect(historyPush).toHaveBeenCalledTimes(1);
  });

  it('an empty feed renders the all-caught-up copy, never the old placeholder', async () => {
    stubFetch({ items: [], unreadCount: 0, nextCursor: null });
    renderTopbar();

    await userEvent.setup().click(await screen.findByRole('button', { name: /^Notifications/ }));

    expect(await screen.findByText('You’re all caught up.')).toBeDefined();
    // The stale deferral copy, which named a milestone, is gone for good.
    expect(screen.queryByText(/notification center \(M7\)/)).toBeNull();
  });

  it('the feed’s last row opens the notification settings and closes the feed', async () => {
    stubFetch(FEED);
    renderTopbar();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /^Notifications/ }));

    await user.click(await screen.findByRole('button', { name: 'Notification settings' }));

    expect(historyPush).toHaveBeenCalledWith('/account/notifications');
    await waitFor(() => expect(screen.queryByText('Report ready: Weekly customers')).toBeNull());
  });

  it('reaches the feed only through a dynamic import, so the entry chunk does not carry it', () => {
    // The Topbar is in the entry chunk; a static import of the feed (or of the
    // widgets package whose formatter the feed uses) would pull both back in.
    const source = readFileSync(join(process.cwd(), 'src', 'shell', 'Topbar.tsx'), 'utf8');
    expect(source).not.toMatch(/^import[^;]*from '(?:\.\/NotificationFeed\.js|@adminium\/widgets)'/m);
    expect(source).toContain("import('./NotificationFeed.js')");
  });
});
