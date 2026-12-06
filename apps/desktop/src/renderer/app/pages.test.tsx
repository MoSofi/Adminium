// SPDX-License-Identifier: AGPL-3.0-only
// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { I18nInstance } from '@adminium/i18n';
import { I18nProvider } from '@adminium/i18n/react';
import type { ReactNode } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AdminiumDesktopApi, DesktopOpenProjectResult, DesktopShareInfo, DesktopRecentProject, DesktopStartApi, DesktopStartState, DesktopUpdateEvent } from '../../preload/api.js';
import { App, SharedApp, screenFromHash } from './App.js';
import { desktopApi } from './bridge.js';
import { refusalWords, warningWords } from './new/NewProjectScreen.js';
import { installFailureKind, installFailureWords } from './shell/installFailure.js';
import { hiddenFilesWords } from './start/Opening.js';
import { openedWhen } from './start/StartScreen.js';
import { PAGE_LANGUAGES, initWords, loadWords, localeFor } from './words.js';

const recentProject = (over: Partial<DesktopRecentProject> = {}): DesktopRecentProject => ({
  path: '/Users/sam/Adminium/juniper-kitchen',
  displayPath: '~/Adminium/juniper-kitchen',
  name: 'Juniper Kitchen',
  lastOpened: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
  state: 'shared',
  missing: false,
  ...over,
});

const STATE: DesktopStartState = {
  firstLaunch: false,
  recent: [recentProject(), recentProject({ path: '/Users/sam/Documents/old-bakery', displayPath: '~/Documents/old-bakery', name: 'Old Bakery', state: 'building', missing: true })],
  proposedParent: '/Users/sam/Adminium',
  proposedParentDisplay: '~/Adminium',
  language: null,
  theme: 'light',
};

function fakeStart(over: Partial<DesktopStartApi> = {}): DesktopStartApi {
  return {
    state: vi.fn(() => Promise.resolve(STATE)),
    judgeNewFolder: vi.fn(({ parent, name }: { parent: string; name: string }) =>
      Promise.resolve(
        name.trim() === ''
          ? { ok: false as const, path: null, displayPath: null, refused: 'no-name' as const }
          : { ok: true as const, path: `${parent}/${name.toLowerCase().replace(/\s+/g, '-')}`, displayPath: `${parent.replace('/Users/sam', '~')}/${name.toLowerCase().replace(/\s+/g, '-')}`, warning: null },
      ),
    ),
    chooseParent: vi.fn(() => Promise.resolve<string | null>('/Users/sam/Documents')),
    createProject: vi.fn(() => Promise.resolve({ status: 'created' as const, path: '/Users/sam/Adminium/shop' })),
    makeProgress: vi.fn(() => Promise.resolve({ step: null, since: 0 })),
    getPackages: vi.fn(() => Promise.resolve({ status: 'ready' as const })),
    resolveKey: vi.fn(() => Promise.resolve({ status: 'done' as const })),
    updateProject: vi.fn(() => Promise.resolve({ status: 'updated' as const })),
    updateApp: vi.fn(() => Promise.resolve(true)),
    connect: vi.fn(() => Promise.resolve({ status: 'opened' as const, guests: [] })),
    guests: vi.fn(() => Promise.resolve([])),
    forgetGuest: vi.fn(() => Promise.resolve([])),
    chooseFolder: vi.fn(() => Promise.resolve<{ path: string; displayPath: string } | null>({ path: '/Users/sam/Downloads/shop', displayPath: '~/Downloads/shop' })),
    openProject: vi.fn(() => Promise.resolve({ status: 'opened' as const })),
    forgetProject: vi.fn(() => Promise.resolve([recentProject()])),
    locateProject: vi.fn(() => Promise.resolve({ status: 'cancelled' as const })),
    useClassic: vi.fn(() => Promise.resolve()),
    chooseExport: vi.fn(() => Promise.resolve<{ path: string; displayPath: string } | null>(null)),
    readExport: vi.fn(() => Promise.resolve({ status: 'missing' as const })),
    importExport: vi.fn(() => Promise.resolve({ status: 'refused' as const, refused: 'failed' as const, detail: '' })),
    ...over,
  };
}

let i18n: I18nInstance;
beforeAll(async () => {
  i18n = await initWords('en_US');
});
beforeEach(() => {
  window.location.hash = '';
});
afterEach(() => {
  cleanup();
  Reflect.deleteProperty(window, 'adminiumDesktop');
});

/** An update event as main pushes it to `onUpdateEvent`, sent by hand; and the restart the page asks main for. */
let pushUpdate: (event: DesktopUpdateEvent) => void = () => {};
let quitAndInstall = vi.fn(() => Promise.resolve());

function show(start: DesktopStartApi, state: DesktopStartState = STATE): void {
  const listeners = new Set<(event: DesktopUpdateEvent) => void>();
  pushUpdate = (event) => {
    act(() => {
      for (const listener of listeners) listener(event);
    });
  };
  quitAndInstall = vi.fn(() => Promise.resolve());
  const onUpdateEvent = (listener: (event: DesktopUpdateEvent) => void): (() => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  Object.defineProperty(window, 'adminiumDesktop', { value: { platform: 'darwin', start, onUpdateEvent, quitAndInstall } as unknown as AdminiumDesktopApi, configurable: true });
  const wrap = (children: ReactNode): ReactNode => <I18nProvider i18n={i18n}>{children}</I18nProvider>;
  render(wrap(<App initial={state} />));
}

describe('the bridge as the pages see it', () => {
  it('says so when it is missing, rather than drawing dead buttons', () => {
    expect(() => desktopApi()).toThrow(/bridge is missing/);
  });
});

describe('the words', () => {
  it('are loaded for the eight languages, by a loader that names two namespaces and no more', async () => {
    expect([...PAGE_LANGUAGES].sort()).toEqual(['ar-EG', 'cs-CZ', 'da-DK', 'de-DE', 'en-US', 'fr-FR', 'zh-CN', 'zh-TW']);
    expect(await loadWords('de-DE', 'desktop')).not.toBeNull();
    expect(await loadWords('de-DE', 'ui')).not.toBeNull();
    // The dashboard's vocabulary is not this bundle's to carry.
    for (const namespace of ['common', 'studio', 'designer', 'errors']) expect(await loadWords('de-DE', namespace)).toBeNull();
  });

  it('follow the saved language, or the system’s when none was saved', () => {
    expect(localeFor('de-DE', 'en-US')).toBe('de_DE');
    expect(localeFor(null, 'fr-FR')).toBe('fr_FR');
    expect(localeFor(null, 'xx-YY')).toBe('en_US');
  });

  it('draw the page in another language when it is the app’s', async () => {
    const german = await initWords('de_DE');
    expect(german.t('desktop:start.heading')).toBe('Was möchten Sie tun?');
    expect(german.t('desktop:trust.title')).toBe('Diesen Ordner öffnen?');
  });
});

describe('which screen the address names', () => {
  it('is New app for #/new and Start for anything else', () => {
    expect(screenFromHash('#/new')).toBe('new');
    expect(screenFromHash('')).toBe('start');
    expect(screenFromHash('#/nowhere')).toBe('start');
  });
});

describe('how long ago a project was opened', () => {
  const now = new Date(2026, 9, 10, 9, 0, 0);
  it('is the system’s own words', () => {
    expect(openedWhen(new Date(2026, 9, 10, 1, 0, 0).toISOString(), now, 'en-US')).toBe('today');
    expect(openedWhen(new Date(2026, 9, 9, 23, 0, 0).toISOString(), now, 'en-US')).toBe('yesterday');
    expect(openedWhen(new Date(2026, 9, 7, 9, 0, 0).toISOString(), now, 'en-US')).toBe('3 days ago');
    expect(openedWhen(new Date(2026, 6, 10, 9, 0, 0).toISOString(), now, 'en-US')).toBe('3 months ago');
    expect(openedWhen(new Date(2024, 9, 10, 9, 0, 0).toISOString(), now, 'en-US')).toBe('2 years ago');
    expect(openedWhen(new Date(2026, 9, 9, 23, 0, 0).toISOString(), now, 'de-DE')).toBe('gestern');
  });
  it('never says a project was opened in the future because a clock moved', () => {
    expect(openedWhen(new Date(2026, 9, 12).toISOString(), now, 'en-US')).toBe('today');
  });
});

describe('Open a project, with an Export everything file', () => {
  const FILE = { path: '/Users/sam/Downloads/hollis-bakery-2026-11-10.zip', displayPath: '~/Downloads/hollis-bakery-2026-11-10.zip' };
  const FACTS = {
    ...FILE,
    name: 'Hollis Bakery',
    appVersion: '0.3.56',
    createdAt: 1_762_800_000_000,
    people: 3,
    pages: 4,
    connections: 2,
    files: 1,
    owners: [
      { id: 'usr_a', email: 'dana@hollisbakery.com', name: 'Dana Price' },
      { id: 'usr_b', email: 'sam@hollisbakery.com', name: 'Sam Lee' },
    ],
    passwordMinLength: 10,
  };

  it('opens on the file picked from the menu: what it holds, a name and folder, who signs in first and their new password', async () => {
    const user = userEvent.setup();
    const openProject = vi.fn(() => Promise.resolve<DesktopOpenProjectResult>({ status: 'opened' }));
    const importExport = vi.fn(() => Promise.resolve({ status: 'imported' as const, path: '/Users/sam/Adminium/hollis-bakery', owner: 'sam@hollisbakery.com', connections: 1, drafts: ['Warehouse'] }));
    show(fakeStart({ readExport: vi.fn(() => Promise.resolve({ status: 'ready' as const, facts: FACTS })), importExport, openProject }), { ...STATE, pendingExport: FILE });

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Open a project');
    expect(await screen.findByText('An Export everything file with 3 people, 4 pages and 1 uploaded file. It becomes a new project on this computer.')).toBeTruthy();
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Hollis Bakery');
    // Two Super Admins: the person picks one; the first made is picked to start with.
    const sam = screen.getByRole('radio', { name: /sam@hollisbakery\.com/ });
    expect((screen.getByRole('radio', { name: /dana@hollisbakery\.com/ }) as HTMLInputElement).checked).toBe(true);
    await user.click(sam);

    const open = screen.getByRole('button', { name: 'Open the project' }) as HTMLButtonElement;
    await user.type(screen.getByLabelText('New password'), 'short');
    expect(screen.getByText('At least 10 characters.').className).toContain('text-danger');
    await user.clear(screen.getByLabelText('New password'));
    await user.type(screen.getByLabelText('New password'), 'a-long-new-password');
    await user.type(screen.getByLabelText('The same password again'), 'a-long-new-passwordX');
    expect(screen.getByText('The two passwords are not the same.')).toBeTruthy();
    expect(open.disabled).toBe(true);
    await user.clear(screen.getByLabelText('The same password again'));
    await user.type(screen.getByLabelText('The same password again'), 'a-long-new-password');
    await waitFor(() => {
      expect(open.disabled).toBe(false);
    });
    await user.click(open);

    expect(importExport).toHaveBeenCalledWith({ path: FILE.path, parent: STATE.proposedParent, name: 'Hollis Bakery', owner: 'sam@hollisbakery.com', password: 'a-long-new-password' });
    // Made: opened as any folder, which asks about its code and its packages from here.
    await waitFor(() => {
      expect(openProject).toHaveBeenCalledWith({ path: '/Users/sam/Adminium/hollis-bakery' });
    });
    expect(await screen.findByText('Hollis Bakery was made. sam@hollisbakery.com signs in with the new password. Enter the connection string again for: Warehouse.')).toBeTruthy();
  });

  it('says a whole-server archive is restored on a server, and offers another file', async () => {
    const user = userEvent.setup();
    const chooseExport = vi.fn(() => Promise.resolve<{ path: string; displayPath: string } | null>(null));
    show(
      fakeStart({ readExport: vi.fn(() => Promise.resolve({ status: 'refused' as const, refused: 'full-archive' as const, detail: 'This file is a full archive, not an export.' })), chooseExport }),
      { ...STATE, pendingExport: FILE },
    );
    expect(await screen.findByText('This is a whole-server archive, not an Export everything file. Restore it on a server with adminium archive restore.')).toBeTruthy();
    expect(screen.queryByLabelText('New password')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Choose another file' }));
    expect(chooseExport).toHaveBeenCalledWith({ title: 'Open a project' });
  });

  it('shows the engine’s reason when the file did not pass its checks, and goes back to Start', async () => {
    const user = userEvent.setup();
    show(
      fakeStart({ readExport: vi.fn(() => Promise.resolve({ status: 'refused' as const, refused: 'refused' as const, detail: 'This archive was changed after it was made.' })) }),
      { ...STATE, pendingExport: FILE },
    );
    expect(await screen.findByText('This file did not pass the checks, so nothing was made from it.')).toBeTruthy();
    expect(screen.getByText('This archive was changed after it was made.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('What would you like to do?');
  });
});

describe('Start', () => {
  it('offers the four things, the first as the main one, and welcomes only a first launch', () => {
    show(fakeStart());
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('What would you like to do?');
    expect(screen.getAllByRole('button').filter((button) => button.hasAttribute('data-choice')).map((button) => button.getAttribute('data-choice'))).toEqual(['build', 'open', 'connect', 'db']);
    expect(screen.queryByText('Welcome to Adminium.')).toBeNull();
    // Its screen is built: the card can be chosen.
    expect((screen.getByText('Connect to another Adminium').closest('button') as HTMLButtonElement).disabled).toBe(false);
    cleanup();
    show(fakeStart(), { ...STATE, firstLaunch: true, recent: [] });
    expect(screen.getByText('Welcome to Adminium.')).toBeTruthy();
    expect(screen.queryByText('Recent projects')).toBeNull();
  });

  it('lists the recent projects: a path that reads left to right, when it was opened, and how it was last served', () => {
    show(fakeStart());
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Recent projects');
    const path = screen.getByText('~/Adminium/juniper-kitchen');
    expect(path.getAttribute('dir')).toBe('ltr');
    expect(screen.getByText('Opened yesterday')).toBeTruthy();
    expect(screen.getByText('Shared')).toBeTruthy();
    // A folder that is gone is not a button, and says so.
    expect(screen.queryByRole('button', { name: 'Open Old Bakery' })).toBeNull();
    expect(screen.getByText('This folder was moved or deleted')).toBeTruthy();
    expect(screen.getByText('~/Documents/old-bakery').className).toContain('line-through');
  });

  it('goes to New app, and back', async () => {
    show(fakeStart());
    fireEvent.click(screen.getByText('Build an app'));
    window.dispatchEvent(new Event('hashchange'));
    expect(await screen.findByLabelText('Name')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    window.dispatchEvent(new Event('hashchange'));
    expect(await screen.findByText('What would you like to do?')).toBeTruthy();
  });

  it('chooses the classic server', async () => {
    const start = fakeStart();
    show(start);
    fireEvent.click(screen.getByText('Use my own database'));
    await waitFor(() => {
      expect(start.useClassic).toHaveBeenCalledTimes(1);
    });
  });

  it('asks before a folder is opened, Cancel first; "Open" says the person agreed', async () => {
    const openProject = vi
      .fn<DesktopStartApi['openProject']>()
      .mockResolvedValueOnce({ status: 'trust-needed', path: '/Users/sam/Downloads/shop', displayPath: '~/Downloads/shop', changed: true })
      .mockResolvedValueOnce({ status: 'opened' });
    const start = fakeStart({ openProject });
    show(start);
    fireEvent.click(screen.getByText('Open a folder'));
    const dialog = await screen.findByRole('dialog');
    expect(start.chooseFolder).toHaveBeenCalledWith({ title: 'Open a folder' });
    expect(openProject).toHaveBeenLastCalledWith({ path: '/Users/sam/Downloads/shop' });
    expect(dialog.textContent).toContain('Open this folder?');
    expect(dialog.textContent).toContain('~/Downloads/shop');
    expect(dialog.textContent).toContain('This folder’s code changed since you last opened it.');
    const buttons = [...dialog.querySelectorAll('button')].map((button) => button.textContent);
    expect(buttons).toEqual(['Cancel', 'Open']);

    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    await waitFor(() => {
      expect(openProject).toHaveBeenLastCalledWith({ path: '/Users/sam/Downloads/shop', agreed: true });
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('opens a recent project from its whole row and its two buttons: the Designer, or its dashboard', async () => {
    const start = fakeStart();
    show(start);
    const row = document.querySelector('[data-recent]') as HTMLElement;
    const path = row.dataset.recent ?? '';
    fireEvent.click(row);
    fireEvent.click(screen.getByRole('button', { name: 'Open Juniper Kitchen in the Designer' }));
    await waitFor(() => {
      expect(start.openProject).toHaveBeenCalledTimes(2);
    });
    expect(start.openProject).toHaveBeenNthCalledWith(1, { path });
    expect(start.openProject).toHaveBeenNthCalledWith(2, { path });
    // One click, one opening: a button inside the row does not also open the row.
    fireEvent.click(screen.getByRole('button', { name: 'Open the dashboard of Juniper Kitchen' }));
    await waitFor(() => {
      expect(start.openProject).toHaveBeenCalledTimes(3);
    });
    expect(start.openProject).toHaveBeenLastCalledWith({ path, land: 'dashboard' });
  });

  it('keeps where it was to land across the question about the folder’s code', async () => {
    const openProject = vi.fn<DesktopStartApi['openProject']>().mockResolvedValue({ status: 'trust-needed', path: '/p', displayPath: '/p', changed: false });
    show(fakeStart({ openProject }));
    fireEvent.click(screen.getByRole('button', { name: 'Open the dashboard of Juniper Kitchen' }));
    await screen.findByRole('dialog');
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    await waitFor(() => {
      expect(openProject).toHaveBeenLastCalledWith({ path: '/p', agreed: true, land: 'dashboard' });
    });
  });

  it('opens nothing when the question is cancelled or no folder was picked', async () => {
    const openProject = vi.fn<DesktopStartApi['openProject']>().mockResolvedValue({ status: 'trust-needed', path: '/p', displayPath: '/p', changed: false });
    const start = fakeStart({ openProject });
    show(start);
    fireEvent.click(screen.getByRole('button', { name: 'Open Juniper Kitchen' }));
    await screen.findByRole('dialog');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(openProject).toHaveBeenCalledTimes(1);

    (start.chooseFolder as ReturnType<typeof vi.fn>).mockResolvedValueOnce(null);
    fireEvent.click(screen.getByText('Open a folder'));
    await waitFor(() => {
      expect(start.chooseFolder).toHaveBeenCalled();
    });
    expect(openProject).toHaveBeenCalledTimes(1);
  });

  it('offers to get the packages of a project that has none, waits with a clock, and says why when they did not come', async () => {
    let finish: (value: { status: 'failed'; detail: string } | { status: 'ready' }) => void = () => undefined;
    const getPackages = vi.fn<DesktopStartApi['getPackages']>(() => new Promise((done) => (finish = done)));
    const start = fakeStart({ openProject: vi.fn(() => Promise.resolve({ status: 'needs-packages' as const, path: '/p/shop', displayPath: '~/shop' })), getPackages });
    show(start, { ...STATE, recent: [recentProject()] });
    fireEvent.click(screen.getByRole('button', { name: 'Open the dashboard of Juniper Kitchen' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('Get this project’s packages?');
    expect(dialog.textContent).toContain('~/shop');
    // Asked, not done unasked.
    expect(getPackages).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Get them and open' }));
    expect(getPackages).toHaveBeenCalledWith({ path: '/p/shop', land: 'dashboard' });
    expect((await screen.findByRole('status')).textContent).toMatch(/Getting the packages\s*0:0\d/);
    expect((screen.getByRole('button', { name: 'Not now' }) as HTMLButtonElement).disabled).toBe(true);
    finish({ status: 'failed', detail: 'npm error code ENOTFOUND' });
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Could not reach the internet.');
    expect(alert.textContent).toContain('npm error code ENOTFOUND');
    // And it can be tried again, or left.
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(getPackages).toHaveBeenCalledTimes(2);
    // In place: nothing was started from there. The opening is asked for again and goes on (a missing key, the
    // accounts it came with), keeping what was already continued from.
    const asked = vi.mocked(start.openProject).mock.calls.length;
    finish({ status: 'ready' });
    await waitFor(() => {
      expect(vi.mocked(start.openProject).mock.calls.length).toBe(asked + 1);
    });
    expect(vi.mocked(start.openProject).mock.calls.at(-1)?.[0]).toMatchObject({ path: '/p/shop', land: 'dashboard' });
  });

  it('says in a notice why a folder was not opened', async () => {
    show(fakeStart({ openProject: vi.fn(() => Promise.resolve({ status: 'missing' as const })) }), { ...STATE, recent: [recentProject()] });
    fireEvent.click(screen.getByRole('button', { name: 'Open Juniper Kitchen' }));
    await waitFor(() => {
      expect(screen.getByRole('region', { name: 'Notices' }).textContent).toContain('This folder was moved or deleted');
    });
    cleanup();
    show(fakeStart({ openProject: vi.fn(() => Promise.reject(new Error('INTERNAL: the disk said no'))) }), { ...STATE, recent: [recentProject()] });
    fireEvent.click(screen.getByRole('button', { name: 'Open Juniper Kitchen' }));
    await waitFor(() => {
      expect(screen.getByRole('region', { name: 'Notices' }).textContent).toContain('the disk said no');
    });
  });

  it('removes a folder that is gone from the list, and locates one that moved', async () => {
    const start = fakeStart();
    show(start);
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    await waitFor(() => {
      expect(screen.queryByText('Old Bakery')).toBeNull();
    });
    expect(start.forgetProject).toHaveBeenCalledWith('/Users/sam/Documents/old-bakery');
    expect(screen.getByRole('region', { name: 'Notices' }).textContent).toContain('Removed from the recent projects');
  });

  it('says so when the folder picked for a moved project is not it', async () => {
    const located = recentProject({ path: '/Users/sam/new-bakery', displayPath: '~/new-bakery', name: 'Old Bakery' });
    const locateProject = vi
      .fn<DesktopStartApi['locateProject']>()
      .mockResolvedValueOnce({ status: 'not-a-project' })
      .mockResolvedValueOnce({ status: 'already-listed' })
      .mockResolvedValueOnce({ status: 'cancelled' })
      .mockResolvedValueOnce({ status: 'located', recent: [located] });
    show(fakeStart({ locateProject }));
    const notices = (): string => screen.getByRole('region', { name: 'Notices' }).textContent ?? '';
    fireEvent.click(screen.getByRole('button', { name: 'Locate…' }));
    await waitFor(() => {
      expect(notices()).toContain('That folder is not an Adminium project.');
    });
    expect(locateProject).toHaveBeenCalledWith({ path: '/Users/sam/Documents/old-bakery', title: 'Where is Old Bakery now?' });
    fireEvent.click(screen.getByRole('button', { name: 'Locate…' }));
    await waitFor(() => {
      expect(notices()).toContain('That folder is already in the list.');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Locate…' }));
    await waitFor(() => {
      expect(locateProject).toHaveBeenCalledTimes(3);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Locate…' }));
    expect(await screen.findByRole('button', { name: 'Open Old Bakery' })).toBeTruthy();
    expect(screen.getByText('~/new-bakery')).toBeTruthy();
  });
});

describe('New app', () => {
  const open = (start: DesktopStartApi): void => {
    window.location.hash = '#/new';
    show(start);
  };

  it('proposes a folder made from the name, and makes the project there', async () => {
    const start = fakeStart();
    open(start);
    const where = screen.getByRole('textbox', { name: 'Where to keep it' }) as HTMLInputElement;
    expect(where.readOnly).toBe(true);
    expect(where.getAttribute('dir')).toBe('ltr');
    await waitFor(() => {
      expect(where.value).toBe('~/Adminium');
    });
    const create = screen.getByRole('button', { name: 'Create' }) as HTMLButtonElement;
    expect(create.disabled).toBe(true);

    await userEvent.type(screen.getByLabelText('Name'), 'Juniper Kitchen');
    await waitFor(() => {
      expect(where.value).toBe('~/Adminium/juniper-kitchen');
    });
    expect(create.disabled).toBe(false);
    fireEvent.click(create);
    await waitFor(() => {
      expect(start.createProject).toHaveBeenCalledWith({ parent: '/Users/sam/Adminium', name: 'Juniper Kitchen' });
    });
  });

  it('"Change…" asks the system for a folder and the path follows it', async () => {
    const start = fakeStart();
    open(start);
    await userEvent.type(screen.getByLabelText('Name'), 'Shop');
    fireEvent.click(screen.getByRole('button', { name: 'Change…' }));
    await waitFor(() => {
      expect((screen.getByRole('textbox', { name: 'Where to keep it' }) as HTMLInputElement).value).toBe('~/Documents/shop');
    });
    expect(start.chooseParent).toHaveBeenCalledWith({ from: '/Users/sam/Adminium', title: 'Where to keep it' });
    // Nothing picked: the folder stays.
    (start.chooseParent as ReturnType<typeof vi.fn>).mockResolvedValueOnce(null);
    fireEvent.click(screen.getByRole('button', { name: 'Change…' }));
    await waitFor(() => {
      expect(start.chooseParent).toHaveBeenCalledTimes(2);
    });
    expect((screen.getByRole('textbox', { name: 'Where to keep it' }) as HTMLInputElement).value).toBe('~/Documents/shop');
  });

  it('warns about a synced folder and waits for the person’s choice, for that folder only', async () => {
    const judgeNewFolder = vi.fn<DesktopStartApi['judgeNewFolder']>(({ parent }) =>
      Promise.resolve({ ok: true, path: `${parent}/shop`, displayPath: `${parent}/shop`, warning: 'icloud' }),
    );
    const start = fakeStart({ judgeNewFolder });
    open(start);
    await userEvent.type(screen.getByLabelText('Name'), 'Shop');
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('This folder is synced by iCloud Drive.');
    const create = screen.getByRole('button', { name: 'Create' }) as HTMLButtonElement;
    expect(create.disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Use it anyway' }));
    await waitFor(() => {
      expect(screen.queryByRole('alert')).toBeNull();
    });
    expect(create.disabled).toBe(false);
    fireEvent.click(create);
    await waitFor(() => {
      expect(start.createProject).toHaveBeenCalledWith({ parent: '/Users/sam/Adminium', name: 'Shop', acceptWarning: true });
    });

    // Another folder is another question.
    fireEvent.click(screen.getByRole('button', { name: 'Change…' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Choose another folder' }));
    await waitFor(() => {
      expect(start.chooseParent).toHaveBeenCalledTimes(2);
    });
  });

  it('refuses a folder with the reason, and "Create" stays off', async () => {
    const start = fakeStart({ judgeNewFolder: vi.fn(() => Promise.resolve({ ok: false as const, path: '/Users/sam', displayPath: '~', refused: 'home-folder' as const })) });
    open(start);
    await userEvent.type(screen.getByLabelText('Name'), 'Shop');
    expect((await screen.findByRole('alert')).textContent).toBe('A project cannot be kept directly in your home folder. Choose or make a folder inside it.');
    expect((screen.getByRole('button', { name: 'Create' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows what main saw when it judged differently at "Create"', async () => {
    const judgeNewFolder = vi
      .fn<DesktopStartApi['judgeNewFolder']>()
      .mockResolvedValue({ ok: true, path: '/p/shop', displayPath: '/p/shop', warning: null });
    const start = fakeStart({ judgeNewFolder, createProject: vi.fn(() => Promise.resolve({ status: 'refused' as const, refused: 'exists-with-files' as const })) });
    open(start);
    await userEvent.type(screen.getByLabelText('Name'), 'Shop');
    const create = screen.getByRole('button', { name: 'Create' }) as HTMLButtonElement;
    await waitFor(() => {
      expect(create.disabled).toBe(false);
    });
    judgeNewFolder.mockResolvedValue({ ok: false, path: '/p/shop', displayPath: '/p/shop', refused: 'exists-with-files' });
    fireEvent.click(create);
    expect((await screen.findByRole('alert')).textContent).toContain('A folder with this name is already there and holds files.');
  });

  it('shows what is being done while the project is made, with the step in hand marked', async () => {
    let finish: (value: { status: 'failed'; detail: string }) => void = () => undefined;
    const start = fakeStart({
      createProject: vi.fn(() => new Promise<{ status: 'failed'; detail: string }>((done) => (finish = done))),
      makeProgress: vi.fn(() => Promise.resolve({ step: 'packages' as const, since: Date.now() - 65_000 })),
    });
    open(start);
    await userEvent.type(screen.getByLabelText('Name'), 'Shop');
    const create = screen.getByRole('button', { name: 'Create' }) as HTMLButtonElement;
    await waitFor(() => {
      expect(create.disabled).toBe(false);
    });
    fireEvent.click(create);
    const steps = await screen.findByRole('status', { name: 'What is being done' });
    const states = [...steps.querySelectorAll('li')].map((item) => `${item.dataset.step ?? ''}:${item.dataset.state ?? ''}`);
    expect(states).toEqual(['files:done', 'packages:active', 'database:waiting', 'opening:waiting']);
    expect(steps.textContent).toContain('Getting what your app is built with');
    expect(steps.textContent).toMatch(/1:0\d/);
    expect(screen.getByText(/This is the long step, the first time/)).toBeDefined();
    // It ended: the steps go with it.
    finish({ status: 'failed', detail: 'no' });
    await screen.findByRole('alert');
    expect(screen.queryByRole('status', { name: 'What is being done' })).toBeNull();
  });

  it('says why a project could not be made, in the maker’s own last lines', async () => {
    const start = fakeStart({ createProject: vi.fn(() => Promise.resolve({ status: 'failed' as const, detail: 'npm error code ENOTFOUND' })) });
    open(start);
    await userEvent.type(screen.getByLabelText('Name'), 'Shop');
    const create = screen.getByRole('button', { name: 'Create' }) as HTMLButtonElement;
    await waitFor(() => {
      expect(create.disabled).toBe(false);
    });
    fireEvent.click(create);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Could not reach the internet.');
    expect(alert.textContent).toContain('npm error code ENOTFOUND');
    // And it can be tried again.
    expect((screen.getByRole('button', { name: 'Create' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('says so in a notice when the bridge itself fails', async () => {
    const start = fakeStart({ createProject: vi.fn(() => Promise.reject(new Error('UNAVAILABLE: The first screens are not open.'))) });
    open(start);
    await userEvent.type(screen.getByLabelText('Name'), 'Shop');
    const create = screen.getByRole('button', { name: 'Create' }) as HTMLButtonElement;
    await waitFor(() => {
      expect(create.disabled).toBe(false);
    });
    fireEvent.click(create);
    await waitFor(() => {
      expect(screen.getByRole('region', { name: 'Notices' }).textContent).toContain('The first screens are not open.');
    });
  });

  it('has a sentence for every warning and every refusal main can give', () => {
    const t = (_key: string, fallback: string): string => fallback;
    const warnings = ['icloud', 'onedrive', 'dropbox', 'googledrive', 'no-links'] as const;
    expect(new Set(warnings.map((warning) => warningWords(t, warning))).size).toBe(warnings.length);
    const refusals = ['bad-name', 'home-folder', 'system-folder', 'inside-the-app', 'inside-a-project', 'exists-with-files', 'not-absolute'] as const;
    const sentences = refusals.map((refused) => refusalWords(t, refused));
    expect(new Set(sentences).size).toBe(refusals.length);
    for (const sentence of sentences) expect(sentence).not.toBeNull();
    // An empty name needs no box: the field says it.
    expect(refusalWords(t, 'no-name')).toBeNull();
  });
});

describe('the screens on the way into a folder', () => {
  const WHERE = { path: '/Users/sam/Downloads/shop', displayPath: '~/Downloads/shop' };
  /** Start with a folder picked, and `openProject` answering in the order given. */
  const pick = (answers: DesktopOpenProjectResult[], over: Partial<DesktopStartApi> = {}) => {
    const openProject = vi.fn<DesktopStartApi['openProject']>();
    for (const answer of answers) openProject.mockResolvedValueOnce(answer);
    openProject.mockResolvedValue({ status: 'opened' });
    const start = fakeStart({ openProject, ...over });
    show(start);
    fireEvent.click(screen.getByRole('button', { name: /Open a folder/ }));
    return { start, openProject };
  };

  it('a folder that is not a project says so on a screen of its own, with the two ways on', async () => {
    const { start } = pick([{ status: 'not-a-project' }]);
    expect(await screen.findByText('This folder is not an Adminium project.')).toBeTruthy();
    expect(screen.getByText('~/Downloads/shop')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'shop' })).toBeTruthy();
    // "Make a new project here": New app, with that folder as where to keep it.
    fireEvent.click(screen.getByRole('button', { name: 'Make a new project here' }));
    expect(await screen.findByRole('heading', { name: 'Build an app' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Bakery' } });
    await waitFor(() => {
      expect(start.judgeNewFolder).toHaveBeenLastCalledWith({ parent: '/Users/sam/Downloads/shop', name: 'Bakery' });
    });
  });

  it('a folder that holds a site template says the new project takes it along, and that the folder is left as it is', async () => {
    pick([{ status: 'not-a-project', template: true }]);
    expect(await screen.findByText('This folder holds a site template. The new project is made inside it, and the template is copied in. This folder’s own files are not changed.')).toBeTruthy();
  });

  it('a folder with no site template says nothing of one', async () => {
    pick([{ status: 'not-a-project' }]);
    expect(await screen.findByText('This folder is not an Adminium project.')).toBeTruthy();
    expect(screen.queryByText(/holds a site template/)).toBeNull();
  });

  it('"Choose another folder" opens the picker again', async () => {
    const { start } = pick([{ status: 'not-a-project' }]);
    fireEvent.click(await screen.findByRole('button', { name: 'Choose another folder' }));
    await waitFor(() => {
      expect(start.chooseFolder).toHaveBeenCalledTimes(2);
    });
  });

  it('shows what was found, then who it came with, and each "Continue" names the screen as seen', async () => {
    const { openProject } = pick([
      { status: 'found', ...WHERE, name: 'Shop', rows: ['data', 'key'] },
      { status: 'accounts', ...WHERE, accounts: { people: { count: 3, names: ['Rosa Pérez', 'Theo Lind'] }, apiKeys: { count: 1, names: ['Booking widget'] }, publicKeys: { count: 0, names: [] } } },
    ]);
    expect(await screen.findByRole('heading', { name: 'Shop' })).toBeTruthy();
    expect(screen.getByText('Found this project’s data.')).toBeTruthy();
    expect(screen.getByText('Found its key.')).toBeTruthy();
    // Nothing was made: nothing is said about rows.
    expect(screen.queryByText(/Rows that were in the old data/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    expect(await screen.findByRole('heading', { name: 'This project came with accounts' })).toBeTruthy();
    expect(openProject).toHaveBeenLastCalledWith({ path: WHERE.path, seen: ['found'] });
    expect(screen.getByText('3 people')).toBeTruthy();
    expect(screen.getByText('1 API key')).toBeTruthy();
    // A kind there is none of has no row.
    expect(screen.queryByText(/open to the public/)).toBeNull();
    const toggle = screen.getByRole('button', { name: 'Show them' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    expect(screen.getByText('Rosa Pérez, Theo Lind and 1 more')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Hide them' }).getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() => {
      expect(openProject).toHaveBeenLastCalledWith({ path: WHERE.path, seen: ['found', 'accounts'] });
    });
  });

  it('says what was made for a folder with no data, and what that cannot bring back', async () => {
    pick([{ status: 'found', ...WHERE, name: 'Shop', rows: ['no-data', 'made-key-and-database'] }]);
    expect(await screen.findByText('This folder has the project but no data.')).toBeTruthy();
    expect(screen.getByText('Adminium made a new key and an empty database.')).toBeTruthy();
    expect(screen.getByText('The apps’ own tables are made again. Rows that were in the old data are not here.')).toBeTruthy();
    cleanup();
    pick([{ status: 'found', ...WHERE, name: 'Shop', rows: ['no-data', 'made-database'] }]);
    expect(await screen.findByText('Adminium made an empty database.')).toBeTruthy();
  });

  it('asks about a missing key with three answers, none chosen for the person', async () => {
    const resolveKey = vi.fn<DesktopStartApi['resolveKey']>().mockResolvedValueOnce({ status: 'not-a-key-file' }).mockResolvedValueOnce({ status: 'cancelled' }).mockResolvedValueOnce({ status: 'failed', detail: '' }).mockResolvedValue({ status: 'done' });
    const { openProject } = pick([{ status: 'key-missing', ...WHERE, name: 'Shop', dataBefore: 'data.before-2026-10-10' }], { resolveKey });
    expect(await screen.findByRole('heading', { name: 'This project’s data is here, but its key is missing.' })).toBeTruthy();
    // The Mac's own words for showing hidden files (the page's platform here).
    expect(screen.getByText(/In Finder, press ⌘ ⇧ \. to show them\./)).toBeTruthy();
    expect(screen.getByText('data.before-2026-10-10')).toBeTruthy();
    const group = screen.getByRole('radiogroup');
    const radios = screen.getAllByRole('radio');
    expect(radios.map((radio) => radio.getAttribute('aria-checked'))).toEqual(['false', 'false', 'false']);
    const go = screen.getByRole('button', { name: 'Continue' });
    expect((go as HTMLButtonElement).disabled).toBe(true);

    // The arrow keys move the choice, round the ends.
    fireEvent.keyDown(group, { key: 'ArrowUp' });
    expect(screen.getByRole('radio', { name: /Go on with a new key/ }).getAttribute('aria-checked')).toBe('true');
    fireEvent.keyDown(group, { key: 'ArrowDown' });
    expect(screen.getByRole('radio', { name: /I have the \.env file/ }).getAttribute('aria-checked')).toBe('true');
    fireEvent.keyDown(group, { key: 'ArrowRight' });
    fireEvent.keyDown(group, { key: 'ArrowLeft' });
    expect(screen.getByRole('radio', { name: /I have the \.env file/ }).getAttribute('aria-checked')).toBe('true');
    fireEvent.keyDown(group, { key: 'Tab' });

    fireEvent.click(go);
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'That file holds no key. Choose the .env file that came with this project’s data.');
    expect(resolveKey).toHaveBeenLastCalledWith({ path: WHERE.path, answer: 'env', title: 'Choose the .env file of this project' });
    // Cancelled in the picker: nothing is said, nothing moves.
    fireEvent.click(go);
    await waitFor(() => {
      expect(screen.queryByRole('alert')).toBeNull();
    });
    fireEvent.click(screen.getByRole('radio', { name: /Start the data fresh/ }));
    fireEvent.click(go);
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'That could not be done.');
    fireEvent.click(screen.getByRole('radio', { name: /Go on with a new key/ }));
    fireEvent.click(go);
    await waitFor(() => {
      expect(resolveKey).toHaveBeenLastCalledWith({ path: WHERE.path, answer: 'new' });
      expect(openProject).toHaveBeenCalledTimes(2);
    });
  });

  it('"Close" on a question goes back to Start with nothing opened', async () => {
    const { openProject } = pick([{ status: 'key-missing', ...WHERE, name: 'Shop', dataBefore: 'data.before-2026-10-10' }]);
    fireEvent.click(await screen.findByRole('button', { name: 'Close' }));
    expect(screen.getByRole('heading', { name: 'What would you like to do?' })).toBeTruthy();
    expect(openProject).toHaveBeenCalledTimes(1);
  });

  it('says a project was made with another manager, once, and goes on', async () => {
    const { openProject } = pick([{ status: 'other-manager', ...WHERE, manager: 'pnpm' }]);
    expect(await screen.findByRole('heading', { name: 'This project uses pnpm.' })).toBeTruthy();
    expect(screen.getByText('Adminium installs with npm instead. Your pnpm file is left as it is.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() => {
      expect(openProject).toHaveBeenLastCalledWith({ path: WHERE.path, seen: ['manager'] });
    });
  });

  it('offers to update a project made with an older Adminium; "Not now" opens it as it is', async () => {
    let finish: (result: Awaited<ReturnType<DesktopStartApi['updateProject']>>) => void = () => undefined;
    const updateProject = vi.fn<DesktopStartApi['updateProject']>(() => new Promise((done) => (finish = done)));
    const { openProject } = pick([{ status: 'older-engine', ...WHERE, was: '0.3.16', here: '0.3.22' }, { status: 'older-engine', ...WHERE, was: '0.3.16', here: '0.3.22' }], { updateProject });
    expect((await screen.findByRole('heading', { name: /made with an older Adminium/ })).textContent).toBe('This project was made with an older Adminium (0.3.16).');
    fireEvent.click(screen.getByRole('button', { name: 'Update this project' }));
    expect(await screen.findByRole('status')).toHaveProperty('textContent', 'Updating this project…');
    expect((screen.getByRole('button', { name: 'Not now' }) as HTMLButtonElement).disabled).toBe(true);
    finish({ status: 'failed', detail: 'npm error code ENOTFOUND' });
    expect(await screen.findByText('This project could not be updated. It still opens as it is.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    await waitFor(() => {
      expect(openProject).toHaveBeenLastCalledWith({ path: WHERE.path, seen: ['engine'] });
    });
    // Updated: asked again from the start, with nothing taken as read.
    fireEvent.click(await screen.findByRole('button', { name: 'Update this project' }));
    finish({ status: 'updated' });
    await waitFor(() => {
      expect(openProject).toHaveBeenLastCalledWith({ path: WHERE.path });
    });
  });

  it('starts nothing of a folder a newer Adminium wrote: it offers the app’s own update, or Close', async () => {
    const updateApp = vi.fn<DesktopStartApi['updateApp']>().mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const { openProject } = pick([{ status: 'needs-newer', path: WHERE.path, last: '0.4.0', here: '0.3.22' }], { updateApp });
    expect(await screen.findByRole('heading', { name: 'This project needs a newer Adminium.' })).toBeTruthy();
    expect(screen.getByText(/It was last opened with Adminium/).textContent).toBe('It was last opened with Adminium 0.4.0. This computer has 0.3.22.');
    fireEvent.click(screen.getByRole('button', { name: 'Update Adminium' }));
    expect(await screen.findByText('Looking for a newer Adminium. The answer opens in a window of its own.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Update Adminium' }));
    expect(await screen.findByText('This copy of Adminium does not update itself. Get the newest one from adminium.dev.')).toBeTruthy();
    expect(openProject).toHaveBeenCalledTimes(1);
    cleanup();
    pick([{ status: 'needs-newer', path: WHERE.path, last: null, here: '0.3.22' }]);
    expect(await screen.findByText(/It was last opened with a newer Adminium/)).toBeTruthy();
  });

  it('follows a download "Update Adminium" started, from the first percent to "Restart now"', async () => {
    const updateApp = vi.fn<DesktopStartApi['updateApp']>().mockResolvedValue(true);
    pick([{ status: 'needs-newer', path: WHERE.path, last: '0.4.0', here: '0.3.22' }], { updateApp });
    fireEvent.click(await screen.findByRole('button', { name: 'Update Adminium' }));
    expect(await screen.findByText('Looking for a newer Adminium. The answer opens in a window of its own.')).toBeTruthy();
    // The dialog's Download was chosen: the notice behind it follows the download from the click, and a second update
    // cannot start.
    pushUpdate({ type: 'downloading', version: '0.4.0' });
    expect(screen.getByText('Downloading the newer Adminium… 0%')).toBeTruthy();
    pushUpdate({ type: 'progress', percent: 41.7 });
    expect(screen.getByText('Downloading the newer Adminium… 41%')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Update Adminium' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Close' }) as HTMLButtonElement).disabled).toBe(false);
    pushUpdate({ type: 'downloaded', version: '0.4.0' });
    expect(screen.getByText('The newer Adminium is downloaded. Restart to start using it.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Restart now' }));
    expect(quitAndInstall).toHaveBeenCalledOnce();
  });

  it('says so when the download fails, and "Update Adminium" tries again', async () => {
    const updateApp = vi.fn<DesktopStartApi['updateApp']>().mockResolvedValue(true);
    pick([{ status: 'needs-newer', path: WHERE.path, last: '0.4.0', here: '0.3.22' }], { updateApp });
    fireEvent.click(await screen.findByRole('button', { name: 'Update Adminium' }));
    pushUpdate({ type: 'progress', percent: 12 });
    pushUpdate({ type: 'error', message: 'net::ERR_INTERNET_DISCONNECTED' });
    expect(screen.getByText('The newer Adminium could not be downloaded. Try again, or get it from adminium.dev.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Update Adminium' }));
    expect(await screen.findByText('Looking for a newer Adminium. The answer opens in a window of its own.')).toBeTruthy();
    expect(updateApp).toHaveBeenCalledTimes(2);
  });

  it('a project a terminal has says where, and "Look again" asks anew', async () => {
    const { openProject } = pick([{ status: 'running', path: WHERE.path, port: 4712, by: 'cli' }, { status: 'running', path: WHERE.path, port: 4712, by: 'desktop' }]);
    expect(await screen.findByRole('heading', { name: 'This project is already running' })).toBeTruthy();
    expect(screen.getByText(/It is open in a terminal/).textContent).toBe('It is open in a terminal, on port 4712. Close it there first.');
    fireEvent.click(screen.getByRole('button', { name: 'Look again' }));
    expect(await screen.findByText(/It is open in another Adminium window/)).toBeTruthy();
    expect(openProject).toHaveBeenCalledTimes(2);
  });

  it('words the hidden-file sentence for the system it runs on', () => {
    const t = ((_key: string, fallback: string) => fallback) as never;
    expect(hiddenFilesWords(t, 'win32')).toBe('In File Explorer, choose View › Show › Hidden items.');
    expect(hiddenFilesWords(t, 'linux')).toBe('In your file manager, press Ctrl H.');
  });
});

describe('why an install failed', () => {
  const t = ((_key: string, fallback: string) => fallback) as never;
  it('tells the four causes a person can act on apart, from the installer’s own lines', () => {
    expect(installFailureKind('npm error code ENOTFOUND\nnpm error network request to https://registry.npmjs.org/react failed')).toBe('offline');
    expect(installFailureKind('npm error code ETIMEDOUT')).toBe('offline');
    expect(installFailureKind('npm error code E407\nnpm error 407 Proxy Authentication Required')).toBe('proxy');
    expect(installFailureKind('npm error code ENOSPC\nnpm error nospc ENOSPC: no space left on device')).toBe('disk');
    expect(installFailureKind('npm error code E503\nnpm error 503 Service Unavailable')).toBe('registry');
    expect(installFailureKind('npm error code E404')).toBe('registry');
    expect(installFailureKind('npm error code EJSONPARSE')).toBeNull();
    expect(installFailureKind('')).toBeNull();
  });
  it('has a sentence for each, and none for the rest', () => {
    for (const kind of ['offline', 'proxy', 'disk', 'registry'] as const) expect(installFailureWords(t, kind)).toMatch(/try again/i);
    expect(installFailureWords(t, null)).toBeNull();
  });
});

describe('a shared project’s addresses', () => {
  const INFO: DesktopShareInfo = {
    name: 'Juniper Kitchen',
    port: 4712,
    addresses: [
      { url: 'http://office-mac.local:4712', via: null, best: true },
      { url: 'http://192.168.1.20:4712', via: 'en0', best: false },
    ],
    changedFrom: null,
    language: null,
    theme: 'light',
  };
  const mount = (info: DesktopShareInfo, project: Record<string, unknown> = {}) => {
    const api = { shareInfo: vi.fn(() => Promise.resolve(info)), build: vi.fn(() => Promise.resolve(true)), openDashboard: vi.fn(() => Promise.resolve()), ...project };
    Object.defineProperty(window, 'adminiumDesktop', { value: { platform: 'darwin', project: api } as unknown as AdminiumDesktopApi, configurable: true });
    render(
      <I18nProvider i18n={i18n}>
        <SharedApp initial={info} />
      </I18nProvider>,
    );
    return api;
  };

  it('says the project is shared, lists the addresses with the one to give out, and draws its code', () => {
    mount(INFO);
    expect(screen.getByRole('heading', { name: 'Juniper Kitchen is shared' })).toBeTruthy();
    expect(screen.getByText('http://office-mac.local:4712').getAttribute('dir')).toBe('ltr');
    expect(screen.getByText('Best')).toBeTruthy();
    expect(screen.getByText('en0')).toBeTruthy();
    // The code is of the best address, drawn on the page: nothing is fetched for it.
    const code = screen.getByRole('img', { name: 'A code to scan for http://office-mac.local:4712' });
    expect(code.querySelectorAll('rect').length).toBeGreaterThan(100);
    expect(screen.getByText(/Traffic on your local network is not encrypted/)).toBeTruthy();
    expect(screen.getByText(/stays awake while the project is shared/)).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('says the address changed when the port it had was taken', () => {
    mount({ ...INFO, port: 4713, changedFrom: 4712 });
    expect(screen.getByRole('status').textContent).toBe('Port 4712 was taken, so the address changed to 4713.');
  });

  it('on no network it says so instead of an address nobody could reach', () => {
    mount({ ...INFO, addresses: [] });
    expect(screen.getByRole('alert').textContent).toContain('This computer is not on a network');
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('copies an address, and says so when it could not', async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('denied'));
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    mount(INFO);
    fireEvent.click(screen.getByRole('button', { name: 'Copy http://192.168.1.20:4712' }));
    expect(writeText).toHaveBeenCalledWith('http://192.168.1.20:4712');
    fireEvent.click(screen.getByRole('button', { name: 'Copy http://office-mac.local:4712' }));
    await waitFor(() => {
      expect(screen.getByRole('region', { name: 'Notices' }).textContent).toContain('The address could not be copied.');
    });
  });

  it('opens the project’s dashboard, and goes back to building only after a yes', async () => {
    const api = mount(INFO);
    fireEvent.click(screen.getByRole('button', { name: 'Open the dashboard' }));
    expect(api.openDashboard).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Go back to building' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('People using it on other devices will be disconnected.');
    fireEvent.click(screen.getByRole('button', { name: 'Keep sharing' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(api.build).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Go back to building' }));
    const again = await screen.findByRole('dialog');
    fireEvent.click(Array.from(again.querySelectorAll('button')).find((button) => button.textContent === 'Go back to building') as HTMLButtonElement);
    expect(api.build).toHaveBeenCalledTimes(1);
  });

  it('says why when going back failed, and stays where it is', async () => {
    mount(INFO, { build: vi.fn(() => Promise.reject(new Error('INTERNAL: could not start'))) });
    fireEvent.click(screen.getByRole('button', { name: 'Go back to building' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(Array.from(dialog.querySelectorAll('button')).find((button) => button.textContent === 'Go back to building') as HTMLButtonElement);
    await waitFor(() => {
      expect(screen.getByRole('region', { name: 'Notices' }).textContent).toContain('could not start');
    });
    expect(screen.getByRole('heading', { name: 'Juniper Kitchen is shared' })).toBeTruthy();
  });
});

describe('Connect to another Adminium', () => {
  const connecting = (over: Partial<DesktopStartApi> = {}) => {
    const start = fakeStart(over);
    show(start);
    fireEvent.click(screen.getByRole('button', { name: /Connect to another Adminium/ }));
    return start;
  };

  it('opens from its card, with the address field, and goes back', async () => {
    connecting();
    expect(await screen.findByRole('heading', { name: 'Connect to another Adminium' })).toBeTruthy();
    const field = screen.getByLabelText('Address');
    expect(field.getAttribute('dir')).toBe('ltr');
    expect((screen.getByRole('button', { name: 'Connect' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByRole('heading', { name: 'What would you like to do?' })).toBeTruthy();
  });

  it('says an address is not encrypted and waits for "Connect anyway"', async () => {
    const connect = vi.fn<DesktopStartApi['connect']>().mockResolvedValueOnce({ status: 'not-encrypted', address: 'http://office-pc.local:4600' }).mockResolvedValueOnce({ status: 'opened', guests: [{ address: 'http://office-pc.local:4600', version: '0.3.24' }] });
    connecting({ connect });
    fireEvent.change(await screen.findByLabelText('Address'), { target: { value: 'office-pc.local:4600' } });
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
    expect((await screen.findByRole('alert')).textContent).toContain('This address is not encrypted.');
    expect(connect).toHaveBeenLastCalledWith({ address: 'office-pc.local:4600' });
    fireEvent.click(screen.getByRole('button', { name: 'Connect anyway' }));
    await waitFor(() => {
      expect(connect).toHaveBeenLastCalledWith({ address: 'http://office-pc.local:4600', anyway: true });
    });
    // Opened in a window of its own: this screen stays, with the address now under Recent.
    expect(await screen.findByRole('heading', { name: 'Recent' })).toBeTruthy();
    expect(screen.getByText('Adminium 0.3.24')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each([
    ['not-an-address', 'That is not an address. Type one like office-pc.local:4600.'],
    ['not-private', 'Adminium connects without encryption only on your own network. Use an https address.'],
    ['no-answer', 'Nothing answered at that address. Check that the other computer is on and sharing.'],
    ['not-adminium', 'Nothing that looks like Adminium answered at that address.'],
  ] as const)('says why an address was not opened (%s), on the field, and clears it when the address changes', async (status, words) => {
    connecting({ connect: vi.fn(() => Promise.resolve({ status })) });
    const field = await screen.findByLabelText('Address');
    fireEvent.change(field, { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
    expect((await screen.findByRole('alert')).textContent).toBe(words);
    expect(field.getAttribute('aria-invalid')).toBe('true');
    fireEvent.change(field, { target: { value: 'xy' } });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('lists the addresses used before; one opens again, and "Forget" takes it away', async () => {
    const guests = [{ address: 'http://office-pc.local:4600', version: '0.3.24' }];
    const start = connecting({ guests: vi.fn(() => Promise.resolve(guests)), forgetGuest: vi.fn(() => Promise.resolve([])), connect: vi.fn(() => Promise.resolve({ status: 'opened' as const, guests })) });
    fireEvent.click(await screen.findByRole('button', { name: 'http://office-pc.local:4600' }));
    await waitFor(() => {
      // Known and chosen before: not asked about its encryption again.
      expect(start.connect).toHaveBeenCalledWith({ address: 'http://office-pc.local:4600', anyway: true });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Forget http://office-pc.local:4600' }));
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Recent' })).toBeNull();
    });
    expect(start.forgetGuest).toHaveBeenCalledWith('http://office-pc.local:4600');
  });

  it('says so in a notice when the bridge itself fails', async () => {
    connecting({ connect: vi.fn(() => Promise.reject(new Error('INTERNAL: no window'))) });
    fireEvent.change(await screen.findByLabelText('Address'), { target: { value: 'x.local' } });
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
    await waitFor(() => {
      expect(screen.getByRole('region', { name: 'Notices' }).textContent).toContain('no window');
    });
  });
});
