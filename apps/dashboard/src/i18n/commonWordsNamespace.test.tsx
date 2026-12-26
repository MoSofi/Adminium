// SPDX-License-Identifier: MIT
// @vitest-environment happy-dom
/**
 * Four screens' words, deferred.
 *
 * en-US ships the `builder`, `kb`, `about` and `team` groups of `common` as
 * their own chunk (`COMMON_DEFERRED_GROUPS`, @adminium/i18n): about 5.8 KiB gz
 * off every user's first load. What that buys, enforced:
 *
 * 1. every module that names one of their keys belongs to a screen that
 *    WAITS for the words (`useCommonWords`, ./commonWords.ts) before it
 *    renders, so its inline English never shows and then changes;
 * 2. every key named by a literal is in the catalogue;
 * 3. the server reads none of them;
 * 4. a screen that waits paints the catalogue's words — or an owner's
 *    rewording — on its first frame.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { COMMON_DEFERRED_GROUPS } from '@adminium/i18n';
import { EN_US_RESOURCES, type ResourceBundle } from '@adminium/i18n/resources';
import { act, render, screen } from '@testing-library/react';
import { Suspense, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

// vitest runs with cwd = apps/dashboard.
const SRC = join(process.cwd(), 'src');
const SERVER = join(process.cwd(), '..', 'server', 'src');
const GROUPS = COMMON_DEFERRED_GROUPS.join('|');
// A key is a quoted literal; a name in backticks is prose (a comment naming a reply's field).
const KEY = new RegExp(`['"](?:common:)?((?:${GROUPS})\\.[A-Za-z0-9_.]+)['"]`, 'g');

/** The screens that wait, and the modules each one draws: a part renders only inside its screen. */
const SCREENS: Readonly<Record<string, readonly string[]>> = {
  'about/AboutPage.tsx': ['about/DesktopAboutSections.tsx'],
  'kb/KnowledgeBasePage.tsx': ['kb/articles.ts'],
  'team/TeamPage.tsx': ['team/peopleRefusals.ts'],
  // The account and preferences screens: their group joined to make room for the rail's People and Teams.
  'pages/AccountPage.tsx': [],
  // The preference controls (`prefs`) are drawn by three screens that each wait: this one, the server defaults and the desktop wizard.
  'account/PreferencesPage.tsx': ['account/prefControls.tsx'],
  // Teams, a page of its own beside the People list: it waits for the same group's words.
  'team/TeamsPage.tsx': [],
  // The Figma card is drawn by the Security page alone, with its words.
  'account/SecurityPage.tsx': ['account/FigmaCard.tsx'],
  // The password form, on `/account` too: it waits for its own words wherever it is mounted.
  'account/PasswordCard.tsx': [],
  // Where the link mailed to a new sign-in address lands.
  'account/ConfirmEmailPage.tsx': [],
  'reports/ScheduledReportsPage.tsx': [],
  'changelog/ChangelogPage.tsx': [],
  'audit/AuditLogPage.tsx': [],
  // Fetched when the palette is first opened; its words come then too.
  'app/palette/CommandPaletteHost.tsx': [],
  'desktop/capabilities/CapabilitiesCard.tsx': ['desktop/capabilities/CapabilityConsentCard.tsx', 'desktop/capabilities/model.ts'],
  // The setup checklist, and its banner on the Studio's settings, which waits for its own words when it is drawn.
  'onboarding/OnboardingChecklist.tsx': ['onboarding/steps.ts', 'onboarding/TimeZoneStep.tsx'],
  'onboarding/OnboardingEntry.tsx': [],
  // A card of the notification settings that waits for its own words: the page around it is drawn without them.
  'account/QuietHoursCard.tsx': [],
  // The notification settings (`notifications`): the binding the page fetches with its template waits for its words.
  'pages/PageSettingsBinding.tsx': [],
  'desktop/updates.tsx': [],
  // The desktop first-run wizard (`onboarding.desktopSetup`): the host waits, and draws its steps and their rules.
  'desktop/setup/desktopSetupHost.tsx': [
    'desktop/setup/dataDirBridge.ts',
    'desktop/setup/desktopSetupState.ts',
    'desktop/setup/steps/AccountStep.tsx',
    'desktop/setup/steps/DataLocationStep.tsx',
    'desktop/setup/steps/GenerateStep.tsx',
    'desktop/setup/steps/SourceStep.tsx',
    'account/prefControls.tsx',
    'setup/accountValidation.ts',
  ],
  // The first-run wizard (`setup`): its account checks are worded by the group, and its consent card waits on its own.
  'setup/onboarding/OnboardingPage.tsx': ['setup/accountValidation.ts'],
  // "Connect Supabase" (`onboarding.connectProvider`): the card waits for its words itself, in each of the three connect front doors.
  'connect/ProviderConnect.tsx': [],
  'pages/builders/PageBuilderBinding.tsx': [],
  // Three page templates' words (`templates`): each binding is fetched with its page.
  'pages/PageDirectoryBinding.tsx': [],
  'pages/PageQueueInboxBinding.tsx': [],
  'pages/PageMasterDetailBinding.tsx': [],
  // A people table's e-mail consent on the record page: the panel, its words and the dashboard's dialogs for it.
  'consent/RecordConsentPanel.tsx': ['consent/ConsentPanel.tsx', 'consent/consentDialogs.tsx', 'consent/consentWords.ts'],
  // A record's status page (`statusLink`): the panel the record page fetches where a status page opens the table.
  'status-links/StatusLinkPanel.tsx': [],
  // A sign-out that would delete unsent saves (`signOutKept`): the shell fetches the question only then.
  'shell/SignOutKept.tsx': [],
  // "Shown in" (`shownIn`): each piece waits for its words wherever a lazy screen draws it (email, reports, rules, a workspace's delete).
  // "Set by the operator" (`operatorLock`, plan 75): the chip and the first-run consent each wait for their words.
  'settings/SetByOperator.tsx': [],
  'setup/TelemetryConsent.tsx': [],
  // "The operator switched this off" (`operatorSwitches`): its hook waits; so do the screens that name a key of it themselves.
  'settings/OffByOperator.tsx': [],
  'automations/rules/NewRuleModal.tsx': [],
  'studio/connect/steps/SourceStep.tsx': [],
  'studio/payments/PaymentsPage.tsx': [],
  // A trial's size cap (`operatorSwitches`, `trial`): the notice and the Read-only chip on a held database's pages wait for their words.
  'pages/sizeCapNotice.tsx': ['trial/ReadOnlyChip.tsx'],
  // Five page templates' words (`board`, `calendar`, `scheduler`, `chat`, `planning`): each binding is fetched with its page.
  'pages/PageBoardBinding.tsx': [],
  // The calendar's create dialog says a failed save in the notification settings' words (`settings`).
  'pages/PageCalendarBinding.tsx': ['pages/planning/PlanningCreateDialog.tsx'],
  // Studio › Translations (`settings`): the place waits, and draws the languages screen and the locked-word dialog.
  'studio/translations/TranslationsPlace.tsx': ['settings/LocaleManager.tsx', 'settings/LockedWordDialog.tsx', 'studio/translations/WordEditor.tsx'],
  'pages/PageChatBinding.tsx': [],
  'pages/PageSchedulerBinding.tsx': [],
  'pages/planning/PlanningRecordDrawer.tsx': [],
  // A trial's strips, its Upgrade and its read-only state (`trial`): fetched on a trial only, each strip waits.
  'trial/TrialStrips.tsx': [],
  'shown-in/ShownIn.tsx': [],
  'shown-in/ShownInField.tsx': [],
  // Workspaces (`workspaces`): the grouped rail and its menu, the link rule, the lists that follow them, Data connections and the defaults row.
  'shell/workspaces/WorkspaceRail.tsx': ['shell/workspaces/WorkspaceSwitcher.tsx'],
  'shell/workspaces/WorkspaceFollower.tsx': [],
  'shell/workspaces/listWorkspace.tsx': [],
  'studio/hub/ConnectionsHub.tsx': ['studio/hub/WorkspaceDialogs.tsx', 'studio/hub/WorkspacesCard.tsx'],
  'settings/GlobalDefaultsPage.tsx': ['account/prefControls.tsx'],
  // A public demo (`demo`): its accounts on the sign-in page and its locked setup, each fetched on a demo only.
  'demo/DemoAccounts.tsx': [],
  'demo/DemoLocked.tsx': [],
  // An app's own file and its copies (`appFiles`, `appCopies`): the Download dialog, the two lists that open it, and a retired address.
  'apps/DownloadAppDialog.tsx': [],
  'apps/RetiredAddress.tsx': [],
  'studio/apps/InstalledAppsCard.tsx': [],
  'designer/home/YourApps.tsx': [],
  // The desktop app's words (`desktop`): its settings page, its chip and its banner, none of them drawn in a browser.
  'desktop/DesktopSettingsPage.tsx': ['desktop/LanShareCard.tsx'],
  'desktop/ShareBanner.tsx': [],
  'shell/RuntimeChipHost.tsx': [],
  // The preference controls (`prefs`), each waiting for itself wherever one of three screens draws it.
  'account/prefControls.tsx': [],
  // Two sign-in screens (`slipCode`, `confirmPerson`), each a lazy route of its own.
  'auth/SlipCodePage.tsx': [],
  'auth/ConfirmPersonPage.tsx': [],
  // A page's saved views and project actions (`views`, `projectAction`): each binding, the switcher and the actions wait.
  'pages/PageCrudBinding.tsx': [],
  'pages/PageRecordBinding.tsx': [],
  'pages/projectActions.tsx': [],
  'pages/views/ViewSwitcher.tsx': [],
  // The Analytics place (`analytics`): the lazy place and everything it draws.
  'analytics/AnalyticsPlace.tsx': [
    'analytics/AddToBoard.tsx',
    'analytics/AlertMe.tsx',
    'analytics/BoardHistory.tsx',
    'analytics/BoardView.tsx',
    'analytics/Boards.tsx',
    'analytics/EmailWeekly.tsx',
    'analytics/Overview.tsx',
    'analytics/PeriodControl.tsx',
    'analytics/PlaceEmpty.tsx',
    'analytics/YourAlerts.tsx',
    'analytics/addToBoardMenu.tsx',
    'analytics/boardWords.ts',
    'analytics/figureMenu.tsx',
  ],
  // The Visitors tab's cards: each one's "Add to a board".
  'analytics/visitors/VisitorsView.tsx': ['analytics/addToBoardMenu.tsx'],
  // A board page outside the place: its figures' ⋯ menu and the Alert me it opens.
  'pages/PageDashboardBinding.tsx': ['analytics/figureMenu.tsx', 'analytics/AlertMe.tsx'],
  'pages/dashboard-builder/DashboardBuilder.tsx': [
    'pages/dashboard-builder/BuilderGrid.tsx',
    'pages/dashboard-builder/ConfigInspector.tsx',
    'pages/dashboard-builder/BindingEditor.tsx',
    'pages/dashboard-builder/CohortFunnelForms.tsx',
    'pages/dashboard-builder/WidgetPalette.tsx',
  ],
};

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(path));
    else if (/\.(ts|tsx)$/.test(entry.name) && !/\.(test|stories)\./.test(entry.name)) out.push(path);
  }
  return out;
}

const keysIn = (file: string): string[] => [...readFileSync(file, 'utf8').matchAll(KEY)].map((match) => match[1] as string);

function catalogued(key: string): unknown {
  let node: ResourceBundle[string] | undefined = EN_US_RESOURCES.common;
  for (const part of key.split('.')) {
    if (node === undefined || typeof node === 'string') return undefined;
    node = node[part];
  }
  return node;
}

/**
 * The kit's own: an app's screen draws a part only once its words are in
 * (`kit-host/root.tsx` loads them before the first render), and those words
 * are the kit's own files, held to the catalogues by `kit-host/words.test.ts`.
 * So the kit is not a reader of the dashboard's deferred words, and a part a
 * kit part draws (the consent panel) may be imported by it.
 */
const KIT = 'kit-host/';

/** Readers that draw nothing, so they cannot suspend: each waits with `commonWordsReady()` before it reads. */
const WAITS_WITHOUT_DRAWING = ['desktop/menuLabels.ts', 'app/refusalWords.ts'] as const;

describe('the modules that read a deferred group of common', () => {
  const readers = sourceFiles(SRC)
    .filter((file) => !relative(SRC, file).split('\\').join('/').startsWith(KIT))
    // A reader names a key the catalogue HAS: `audit.read` in the router is a permission's name, as on the server below.
    .filter((file) => keysIn(file).some((key) => catalogued(key) !== undefined))
    .map((file) => relative(SRC, file).split('\\').join('/'))
    .sort();

  it('each belong to a screen that waits for the words', () => {
    const covered = [...Object.entries(SCREENS).flatMap(([root, parts]) => [root, ...parts]), ...WAITS_WITHOUT_DRAWING];
    for (const file of WAITS_WITHOUT_DRAWING) expect(readFileSync(join(SRC, file), 'utf8'), file).toContain('commonWordsReady()');
    expect(readers.filter((file) => !covered.includes(file))).toEqual([]);
    // A screen dropped from the list above would otherwise pass unseen.
    expect(readers.length).toBeGreaterThanOrEqual(12);
    // Every part listed reads the words; a screen does, or waits for the parts it draws (the consent panel's).
    const stale = Object.entries(SCREENS).flatMap(([root, parts]) => [
      ...parts.filter((part) => !readers.includes(part)),
      ...(readers.includes(root) || parts.some((part) => readers.includes(part)) ? [] : [root]),
    ]);
    expect(stale).toEqual([]);
    for (const root of Object.keys(SCREENS)) {
      const text = readFileSync(join(SRC, root), 'utf8');
      expect(text.includes("import { useCommonWords } from '"), root).toBe(true);
      expect(/\n {2}useCommonWords\(\);\n/.test(text), root).toBe(true);
    }
  });

  it('a part is drawn by its screen and nothing else', () => {
    // A part several screens draw is listed under each of them, and may be imported from any of their families.
    const screensOf = (part: string): string[] => Object.entries(SCREENS).flatMap(([root, parts]) => (parts.includes(part) ? [root] : []));
    for (const [root, parts] of Object.entries(SCREENS)) {
      for (const part of parts) {
        const name = (part.split('/').pop() as string).replace(/\.tsx?$/, '');
        // By the file an import leads to, not by its name alone: `model.js` is the name of more than one module here.
        // A type-only import draws nothing, so it is no importer.
        const leadsHere = (file: string): boolean =>
          [...readFileSync(file, 'utf8').matchAll(new RegExp(`(?:import|export) (?!type )[^;]*?from '([^']*/${name})\\.js'`, 'g'))].some(
            (found) => relative(SRC, join(file, '..', found[1] as string)).split('\\').join('/') === part.replace(/\.tsx?$/, ''),
          );
        const importers = sourceFiles(SRC)
          .filter(leadsHere)
          .map((file) => relative(SRC, file).split('\\').join('/'));
        const family = screensOf(part).flatMap((screen) => [screen, ...(SCREENS[screen] ?? [])]);
        // Every importer is the screen, one of its parts, or a module of the same folder that the screen draws.
        const strangers = importers.filter(
          (file) => !file.startsWith(`${KIT}parts/`) && !family.includes(file) && !family.some((member) => member.split('/').slice(0, -1).join('/') === file.split('/').slice(0, -1).join('/')),
        );
        expect(strangers, `${part} is imported outside ${root}`).toEqual([]);
      }
    }
  });

  it('name only keys the catalogue has', () => {
    // `audit.read` is spelled like a key of the `audit` group and is a permission's name (the router, the sidebar);
    // `chat.budget`, `chat.waiting`, `chat.paused`, `pin.tablet`, `pin.new-code` and `desktop.backup.completed` are notification kinds (the notification settings' labels).
    // `settings.manage` is a permission's name; `settings.defaults.updated` and `settings.branding.updated` are realtime events.
    // `analytics.view` is a permission's name (the rail, the bootstrap, the place's own gate).
    const notWords = new Set(['audit.read', 'chat.budget', 'chat.waiting', 'chat.paused', 'desktop.backup.completed', 'pin.tablet', 'pin.new-code', 'settings.manage', 'settings.defaults.updated', 'settings.branding.updated', 'analytics.view']);
    const missing = sourceFiles(SRC).flatMap((file) => keysIn(file).filter((key) => !notWords.has(key) && catalogued(key) === undefined).map((key) => `${relative(SRC, file)}: ${key}`));
    expect(missing).toEqual([]);
  });

  it('are never the server\'s', () => {
    expect(sourceFiles(SERVER).filter((file) => keysIn(file).some((key) => catalogued(key) !== undefined)).map((file) => relative(SERVER, file))).toEqual([]);
  });
});

describe('a screen that waits', () => {
  afterEach(() => vi.resetModules());

  const SAMPLES = [
    ['about.title', 'About Adminium'],
    ['kb.title', 'Knowledge Base'],
    ['builder.view', 'View'],
  ] as const;

  async function mount(prepare?: (i18n: { addResources(tag: string, ns: string, flat: Record<string, string>): unknown }) => void) {
    vi.resetModules();
    const { createI18n, hasWords } = await import('@adminium/i18n');
    const { setI18nInstance, t } = await import('./t.js');
    const { useCommonWords, commonWordsReady } = await import('./commonWords.js');
    const i18n = await createI18n({ locale: 'en_US' });
    prepare?.(i18n);
    setI18nInstance(i18n);
    expect(hasWords(i18n, 'common')).toBe(false);
    const painted: string[] = [];
    function Screen(): ReactNode {
      useCommonWords();
      const texts = SAMPLES.map(([key]) => t(key, `inline ${key}`));
      painted.push(...texts);
      return <p data-testid="screen">{texts.join(' | ')}</p>;
    }
    await act(async () => {
      render(
        <Suspense fallback={<p data-testid="waiting" />}>
          <Screen />
        </Suspense>,
      );
    });
    const text = (await screen.findByTestId('screen')).textContent;
    await commonWordsReady();
    setI18nInstance(null);
    return { text, painted };
  }

  it('paints the catalogue\'s words on its first frame, never its inline English', async () => {
    const { text, painted } = await mount();
    expect(text).toBe(SAMPLES.map(([, words]) => words).join(' | '));
    expect(painted.some((words) => words.startsWith('inline '))).toBe(false);
  });

  it('paints an owner\'s rewording, applied before the words were read', async () => {
    const { text, painted } = await mount((i18n) => i18n.addResources('en-US', 'common', { 'about.title': 'About this desk' }));
    expect(text).toBe('About this desk | Knowledge Base | View');
    expect(painted.some((words) => words.startsWith('inline '))).toBe(false);
  });

  it('with no instance at all there is nothing to wait for', async () => {
    vi.resetModules();
    const { useCommonWords, commonWordsReady } = await import('./commonWords.js');
    await expect(commonWordsReady()).resolves.toBeUndefined();
    function Screen(): ReactNode {
      useCommonWords();
      return <p data-testid="bare">ready</p>;
    }
    render(<Screen />);
    expect(screen.getByTestId('bare').textContent).toBe('ready');
  });
});
