// SPDX-License-Identifier: MIT
/**
 * The Studio section of the avatar menu (Studio "shares the shell; a
 * 'Studio' section appears in the user menu and via `G` then `S`").
 *
 * Until this landed, every `/studio/*` and `/settings/*` route was reachable
 * only by typing the URL: the sidebar's `PLATFORM_NAV` never listed them, the
 * avatar menu's "Preferences" pointed at the personal account page, and the
 * onboarding banner — the one surface that linked to Studio — returns `null`
 * once the checklist completes. So this asserts REACHABILITY, not markup: an
 * admin can get to the connections hub and workspace settings from the shell,
 * and a viewer is not shown doors that `StudioGuard` would only 403 on.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { ThemeProvider, TooltipProvider } from '@adminium/ui';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createQueryClient } from '../app/query.js';
import { jsonResponse, makeBootstrap } from '../test/fixtures.js';
import { ShortcutsProvider } from './ShortcutsProvider.js';
import { Topbar } from './Topbar.js';

vi.mock('@tanstack/react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tanstack/react-router')>();
  return { ...actual, useRouter: () => ({ history: { push: vi.fn() } }), useNavigate: () => vi.fn() };
});

/** `deployLink` in `/system/info`: undefined is a server older than the link. */
let deployLink: boolean | undefined;

function stubFetch() {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation((input: unknown) => {
      const url = String(input);
      if (url.startsWith('/api/v1/me/notifications')) {
        return Promise.resolve(jsonResponse(200, { data: { items: [], unreadCount: 0, nextCursor: null } }));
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
            ...(deployLink === undefined ? {} : { deployLink }),
          }),
        );
      }
      return Promise.resolve(
        jsonResponse(404, { error: { code: 'NOT_FOUND', message: 'nope', requestId: 'req_a' } }),
      );
    }),
  );
}

function renderTopbar(roles: string[], systemActions?: string[], title = 'Customers', operated?: { helpUrl: string | null }) {
  stubFetch();
  const onOpenPayments = vi.fn();
  const onOpenStudio = vi.fn();
  const onOpenStudioSettings = vi.fn();
  const onOpenHelp = vi.fn();
  const onOpenChangelog = vi.fn();
  render(
    <QueryClientProvider client={createQueryClient()}>
      <ThemeProvider>
        <TooltipProvider>
          <ShortcutsProvider>
            <Topbar
              bootstrap={makeBootstrap({ roles, ...(systemActions === undefined ? {} : { systemActions }), ...(operated === undefined ? {} : { operated }) })}
              title={title}
              onOpenPalette={() => {}}
              onToggleSidebar={() => {}}
              sidebarExpanded
              sidebarControls={null}
              onSignOut={() => {}}
              onOpenAccount={() => {}}
              onOpenPreferences={() => {}}
              onOpenStudio={onOpenStudio}
              onOpenStudioSettings={onOpenStudioSettings}
              onOpenPayments={onOpenPayments}
              onOpenHelp={onOpenHelp}
              onOpenChangelog={onOpenChangelog}
            />
          </ShortcutsProvider>
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
  return { onOpenStudio, onOpenStudioSettings, onOpenPayments, onOpenHelp, onOpenChangelog };
}

afterEach(() => {
  vi.unstubAllGlobals();
  deployLink = undefined;
});

describe('the page title', () => {
  it('carries its whole name, so a name cut short with an ellipsis can still be read', () => {
    const long = 'Spring open day at the Leeds showroom, with the new booths and every desk to try';
    renderTopbar(['admin'], undefined, long);
    const heading = screen.getByRole('heading', { level: 1 });
    expect(heading.textContent).toBe(long);
    expect(heading.getAttribute('title')).toBe(long);
  });
});

describe('avatar menu Studio section', () => {
  it('gives an admin a way into the connections hub and workspace settings', async () => {
    const user = userEvent.setup();
    const { onOpenStudio, onOpenStudioSettings } = renderTopbar(['admin']);

    await user.click(screen.getByRole('button', { name: 'Account menu' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Data connections' }));
    expect(onOpenStudio).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Account menu' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Server settings' }));
    expect(onOpenStudioSettings).toHaveBeenCalledTimes(1);
  });

  it('leaves Pages out of the menu — Server settings owns that entry point', async () => {
    const user = userEvent.setup();
    renderTopbar(['admin']);

    await user.click(screen.getByRole('button', { name: 'Account menu' }));
    expect(await screen.findByRole('menuitem', { name: 'Server settings' })).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: 'Pages' })).toBeNull();
  });

  it('gives a payments-only role its way into Payments', async () => {
    const user = userEvent.setup();
    const { onOpenPayments } = renderTopbar(['bookkeeper'], ['payments.view']);
    await user.click(screen.getByRole('button', { name: 'Account menu' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Payments' }));
    expect(onOpenPayments).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menuitem', { name: 'Server settings' })).toBeNull();
  });

  it('keeps Payments out of an admin menu — Server settings owns that door', async () => {
    const user = userEvent.setup();
    renderTopbar(['admin'], ['connections.manage', 'settings.manage', 'payments.manage']);
    await user.click(screen.getByRole('button', { name: 'Account menu' }));
    expect(await screen.findByRole('menuitem', { name: 'Server settings' })).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: 'Payments' })).toBeNull();
  });

  it('offers no Payments to a role without a payments key', async () => {
    const user = userEvent.setup();
    renderTopbar(['viewer'], []);
    await user.click(screen.getByRole('button', { name: 'Account menu' }));
    expect(await screen.findByRole('menuitem', { name: 'Profile' })).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: 'Payments' })).toBeNull();
  });

  it('hides the section from roles StudioGuard would reject', async () => {
    const user = userEvent.setup();
    renderTopbar(['viewer']);

    await user.click(screen.getByRole('button', { name: 'Account menu' }));
    // The personal-account items still render — this gates Studio, not the menu.
    expect(await screen.findByRole('menuitem', { name: 'Profile' })).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: 'Data connections' })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: 'Server settings' })).toBeNull();
  });

  /**
   * `/help` and `/changelog` shipped with routes, built pages and no entry
   * point at all — absent from `PLATFORM_NAV`, from this menu and from the
   * command palette. The router's own comment says they are for EVERYONE, so
   * the viewer case is the one that matters: it is the role most likely to
   * need the docs and least likely to guess a URL.
   */
  it('gives every role the help centre and release notes', async () => {
    const user = userEvent.setup();
    const { onOpenHelp, onOpenChangelog } = renderTopbar(['viewer']);

    await user.click(screen.getByRole('button', { name: 'Account menu' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Help centre' }));
    expect(onOpenHelp).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Account menu' }));
    await user.click(await screen.findByRole('menuitem', { name: 'What’s new' }));
    expect(onOpenChangelog).toHaveBeenCalledTimes(1);
  });
});

/**
 * "Put this online…": one group after Studio and before Help
 * centre, for every role, opening adminium.dev/deploy outside the app; gone
 * when the operator sets ADMINIUM_DEPLOY_LINK=off, and on an older server.
 */
describe('avatar menu "Put this online…"', () => {
  it('sits between the Studio group and Help centre, and opens adminium.dev/deploy in a new tab', async () => {
    const user = userEvent.setup();
    deployLink = true;
    const open = vi.fn();
    vi.stubGlobal('open', open);
    renderTopbar(['admin']);
    await user.click(screen.getByRole('button', { name: 'Account menu' }));
    const item = await screen.findByRole('menuitem', { name: 'Put this online…' });
    const items = screen.getAllByRole('menuitem').map((entry) => entry.textContent ?? '');
    const at = items.findIndex((label) => label.includes('Put this online…'));
    expect(items[at - 1]).toContain('Server settings');
    expect(items[at + 1]).toContain('Help centre');
    await user.click(item);
    expect(open).toHaveBeenCalledWith('https://adminium.dev/deploy', '_blank', 'noopener');
  });

  it('shows to a viewer too', async () => {
    const user = userEvent.setup();
    deployLink = true;
    renderTopbar(['viewer']);
    await user.click(screen.getByRole('button', { name: 'Account menu' }));
    expect(await screen.findByRole('menuitem', { name: 'Put this online…' })).toBeTruthy();
  });

  it.each([false, undefined])('is hidden when the server says deployLink: %s', async (value) => {
    const user = userEvent.setup();
    deployLink = value;
    renderTopbar(['admin']);
    await user.click(screen.getByRole('button', { name: 'Account menu' }));
    expect(await screen.findByRole('menuitem', { name: 'Help centre' })).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: 'Put this online…' })).toBeNull();
  });
});

/**
 * The light/dark control moved out of the header and into this menu. Both
 * halves matter: the first asserts the preference is still REACHABLE by mouse
 * (⌘⇧L, the ⌘K palette and the auth screen keep their own paths), the second
 * is what stops the header button quietly reappearing beside the bell.
 */
describe('avatar menu theme item', () => {
  it('toggles the theme from the menu, with no theme button left in the header', async () => {
    const user = userEvent.setup();
    renderTopbar(['viewer']);

    expect(screen.queryByRole('button', { name: /(Light|Dark) mode/ })).toBeNull();

    const before = document.documentElement.getAttribute('data-theme');
    await user.click(screen.getByRole('button', { name: 'Account menu' }));
    await user.click(await screen.findByRole('menuitem', { name: /(Light|Dark) mode/ }));

    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-theme')).not.toBe(before);
    });
  });
});

describe('"Ask for help", on a server somebody operates', () => {
  it('leads to the operator’s own page, and is there only when the server names one', async () => {
    const opened = vi.spyOn(window, 'open').mockReturnValue(null);
    const user = userEvent.setup();
    renderTopbar(['super-admin'], undefined, 'Customers', { helpUrl: 'https://operator.example/support?d=42' });
    await user.click(screen.getByRole('button', { name: 'Account menu' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Ask for help' }));
    expect(opened).toHaveBeenCalledWith('https://operator.example/support?d=42', '_blank', 'noopener');
    opened.mockRestore();
  });

  it.each([[undefined], [{ helpUrl: null }]])('is not there otherwise (%j)', async (operated) => {
    renderTopbar(['admin'], undefined, 'Customers', operated);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Account menu' }));
    expect(await screen.findByRole('menuitem', { name: 'Help centre' })).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: 'Ask for help' })).toBeNull();
  });
});
