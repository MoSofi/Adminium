// SPDX-License-Identifier: MIT
/**
 * The host API a dashboard publishes to an add-on's page bundle (51c).
 *
 * Two properties, and the second is the one that decays. First: the shims
 * refuse clearly when the host forgot to install a runtime, or installed one of
 * another version — because the alternative is a hook failing three frames deep
 * inside somebody else's bundle. Second: each shim exports EXACTLY the names
 * its list promises. A list is only an API if nothing can be exported past it,
 * and a name added to one side and not the other is either a symbol nobody can
 * import or a symbol nobody meant to publish.
 */
import type { ComponentType } from 'react';
import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest';

import type { AddOnAppNamespace, AddOnDocumentPaymentPanelProps, AddOnShownIn, AddOnShownInChipsProps, AddOnShownInFieldProps, AddOnShownInList } from '../src/runtime/app-types.js';

import {
  ADD_ON_APP_EXPORTS,
  ADD_ON_I18N_EXPORTS,
  ADD_ON_QUERY_EXPORTS,
  ADD_ON_ROUTER_EXPORTS,
  ADD_ON_DATA_EXPORTS,
  ADD_ON_UI_EXPORTS,
  DATA_KIT_VERSION,
  HOST_API_VERSION,
  clearAddOnRuntime,
  AddOnHostTooOld,
  HOST_TOO_OLD_MESSAGE,
  installAddOnRuntime,
  requireAddOnData,
  requireAddOnHost,
  type AddOnHostApi,
} from '../src/runtime/index.js';

const stub = (names: readonly string[]): Record<string, unknown> =>
  Object.fromEntries(names.map((name) => [name, () => name]));

function install(over: Partial<AddOnHostApi> = {}): void {
  installAddOnRuntime({
    react: {},
    jsx: { jsx: null, jsxs: null, Fragment: null },
    host: {
      version: HOST_API_VERSION,
      ui: stub(ADD_ON_UI_EXPORTS),
      router: stub(ADD_ON_ROUTER_EXPORTS),
      query: stub(ADD_ON_QUERY_EXPORTS),
      i18n: stub(ADD_ON_I18N_EXPORTS),
      app: stub(ADD_ON_APP_EXPORTS),
      ...over,
    },
  });
}

afterEach(() => {
  clearAddOnRuntime();
});

describe('requireAddOnHost', () => {
  it('names the call the host forgot, rather than returning undefined', () => {
    installAddOnRuntime({ react: {}, jsx: { jsx: null, jsxs: null, Fragment: null } });
    expect(() => requireAddOnHost()).toThrow(/installAddOnRuntime/);
  });

  it('refuses a host publishing a different API version, and says which is which', () => {
    install({ version: HOST_API_VERSION + 1 });
    expect(() => requireAddOnHost()).toThrow(new RegExp(`${HOST_API_VERSION}`));
    // The refusal is the whole point: mounting across a version gap is how a
    // page renders blank with nothing in the console.
    expect(() => requireAddOnHost()).toThrow(/blank/);
  });

  it('returns the five namespaces at the version this package defines', () => {
    install();
    const host = requireAddOnHost();
    expect(host.version).toBe(HOST_API_VERSION);
    expect(Object.keys(host).sort()).toEqual(['app', 'i18n', 'query', 'router', 'ui', 'version']);
  });
});

describe('the data kit', () => {
  it('is these names and no others, each once: adding one is adding public API', () => {
    expect([...ADD_ON_DATA_EXPORTS]).toEqual([
      'Card', 'Grid', 'Stack', 'Sheet', 'SheetHeader', 'SheetBody', 'SheetFooter', 'StickyBar', 'Divider', 'Skeleton',
      'DataTable', 'Stat', 'KeyValueList', 'StatusPill', 'ProgressBar', 'Pagination', 'MonoText',
      'Field', 'Input', 'NumberInput', 'Textarea', 'DateInput', 'Select', 'Combobox', 'Switch', 'Checkbox', 'RadioGroup', 'RadioCard', 'ToggleChip', 'InputGroup', 'Menu', 'MenuItem', 'ConfirmModal',
      'MapView', 'SignaturePad', 'PhotoInput', 'OfflineBar',
      'Link',
      'useRecords', 'useRecord', 'useRead', 'useWrite', 'useTreeWrite', 'useStateMove', 'useAccess', 'useLookUp', 'useWords', 'useDocument', 'useExport', 'useFormSummary', 'useFormTables', 'useUpload', 'useLiveTable', 'useQueueSession', 'useWorkOutAgain', 'useKept', 'openAssistant', 'studio', 'ai',
    ]);
    expect(new Set(ADD_ON_DATA_EXPORTS).size).toBe(ADD_ON_DATA_EXPORTS.length);
    // None of them is a name the UI namespace already publishes: a page imports each from one place.
    expect(ADD_ON_DATA_EXPORTS.filter((name) => (ADD_ON_UI_EXPORTS as readonly string[]).includes(name))).toEqual([]);
  });

  it('has a version of its own, and leaves the host\'s at 1', () => {
    expect(DATA_KIT_VERSION).toBe(1);
    expect(HOST_API_VERSION).toBe(1);
    install({ data: { version: DATA_KIT_VERSION, ...stub(ADD_ON_DATA_EXPORTS) } });
    const host = requireAddOnHost();
    expect(host.version).toBe(1);
    expect(host.data?.version).toBe(1);
    expect(Object.keys(host.data ?? {}).filter((name) => name !== 'version').sort()).toEqual([...ADD_ON_DATA_EXPORTS].sort());
  });

  it('a host without it still serves every page built before it', () => {
    install();
    expect(requireAddOnHost().data).toBeUndefined();
  });

  it('a kit page on a host without it, or with an older one, is told it needs a newer Adminium', async () => {
    install();
    expect(() => requireAddOnData()).toThrow(AddOnHostTooOld);
    expect(() => requireAddOnData()).toThrow('This page needs a newer Adminium.');
    install({ data: { version: 0, ...stub(ADD_ON_DATA_EXPORTS) } });
    try {
      requireAddOnData();
      expect.unreachable('an older kit was taken');
    } catch (error) {
      expect(error).toMatchObject({ name: 'AddOnHostTooOld', needs: DATA_KIT_VERSION, has: 0, message: HOST_TOO_OLD_MESSAGE });
    }
    // The shim itself throws as it loads: a page never reaches a hook that is not there.
    vi.resetModules();
    install();
    await expect(import('../src/runtime/data.js')).rejects.toMatchObject({ name: 'AddOnHostTooOld', has: null });
    // A module that threw as it loaded stays thrown: the next test loads it afresh.
    vi.resetModules();
  });

  it('a newer kit serves a page built against this one, and the host API\'s own check still comes first', () => {
    install({ data: { version: DATA_KIT_VERSION + 3, ...stub(ADD_ON_DATA_EXPORTS) } });
    expect(requireAddOnData().version).toBe(DATA_KIT_VERSION + 3);
    install({ version: 2, data: { version: DATA_KIT_VERSION, ...stub(ADD_ON_DATA_EXPORTS) } });
    expect(() => requireAddOnData()).toThrow(/built against host API 1/);
  });
});

describe('the shims export exactly what their lists promise', () => {
  const cases: ReadonlyArray<[string, readonly string[], () => Promise<Record<string, unknown>>]> = [
    ['ui', ADD_ON_UI_EXPORTS, () => import('../src/runtime/ui.js')],
    ['router', ADD_ON_ROUTER_EXPORTS, () => import('../src/runtime/router.js')],
    ['query', ADD_ON_QUERY_EXPORTS, () => import('../src/runtime/query.js')],
    ['i18n', ADD_ON_I18N_EXPORTS, () => import('../src/runtime/i18n.js')],
    ['app', ADD_ON_APP_EXPORTS, () => import('../src/runtime/app.js')],
    ['data', ADD_ON_DATA_EXPORTS, () => import('../src/runtime/data.js')],
  ];

  for (const [name, list, load] of cases) {
    it(`${name}: every name, nothing more`, async () => {
      // The data shim reads a kit the host publishes beside its five namespaces.
      install(name === 'data' ? { data: { version: DATA_KIT_VERSION, ...stub(ADD_ON_DATA_EXPORTS) } } : {});
      const mod = await load();
      const exported = Object.keys(mod)
        .filter((key) => key !== 'default')
        .sort();
      expect(exported).toEqual([...list].sort());
      // And each one is the host's value, not a copy of its own.
      for (const key of list) expect(typeof mod[key]).toBe('function');
    });
  }

  it('the UI list is the census of what a real page imports', () => {
    // Counted off `apps/dashboard/src/invoices/**`, the first page to move.
    // Moving the number is a deliberate act — every name here is public API the
    // day a published add-on imports it.
    expect(ADD_ON_UI_EXPORTS).toHaveLength(22);
    expect(ADD_ON_UI_EXPORTS).toContain('Modal');
    expect(ADD_ON_UI_EXPORTS).not.toContain('Tone');
  });

  it('publishes the host itself, not a copy of it', () => {
    // The fifth namespace is the one an add-on could not fake: `t` reads the
    // running catalogue, `api` carries the session's CSRF token, `useAppToasts`
    // pushes into the tree the user is looking at. 254 import sites in the
    // invoice surface alone depend on these being the host's own.
    expect(ADD_ON_APP_EXPORTS).toContain('t');
    expect(ADD_ON_APP_EXPORTS).toContain('api');
    expect(ADD_ON_APP_EXPORTS).toContain('useAppToasts');
    // And the host's own Payment panel for a designer invoice, the twelfth.
    expect(ADD_ON_APP_EXPORTS).toContain('DocumentPaymentPanel');
    // "Shown in": seven parts and three hooks, drawn by the host over the workspaces the person sees.
    for (const name of ['CurrentWorkspaceChip', 'HiddenHereNote', 'ShownInChips', 'ShownInControl', 'ShownInField', 'ShownInHeader', 'WorkspaceFilter', 'useShownInList', 'useShownInPicker', 'useShownInScope']) expect(ADD_ON_APP_EXPORTS).toContain(name);
    // The landing canvas, drawn by the host for the Landing pages add-on.
    expect(ADD_ON_APP_EXPORTS).toContain('LandingCanvas');
    expect(ADD_ON_APP_EXPORTS).toHaveLength(23);
    // An older host has none: its type says so, so a page cannot render it unchecked.
    expectTypeOf<AddOnAppNamespace['DocumentPaymentPanel']>().toEqualTypeOf<ComponentType<AddOnDocumentPaymentPanelProps> | undefined>();
  });

  it('"Shown in" is drawn by the host from what the add-on stores', () => {
    // The value an add-on keeps on its rows and sends back on a PATCH.
    expectTypeOf<AddOnShownIn>().toEqualTypeOf<{ mode: 'all' | 'chosen'; workspaceIds: string[] }>();
    expectTypeOf<AddOnAppNamespace['ShownInChips']>().toEqualTypeOf<ComponentType<AddOnShownInChipsProps>>();
    // The editor's control saves each change itself, through the add-on's own PATCH.
    expectTypeOf<AddOnShownInFieldProps['save']>().toEqualTypeOf<(next: AddOnShownIn) => Promise<unknown>>();
    // A list sends the cut's workspace to its own route, and keeps what the cut keeps.
    expectTypeOf<ReturnType<AddOnAppNamespace['useShownInList']>>().toEqualTypeOf<AddOnShownInList>();
    expectTypeOf<AddOnShownInList['workspaceId']>().toEqualTypeOf<string | undefined>();
  });

  it('publishes no way to build a route or a second query client', () => {
    // A page lives under ONE host-registered route, and gets the host's cache
    // through `useQueryClient` — never a `new QueryClient()` of its own.
    expect(ADD_ON_ROUTER_EXPORTS).not.toContain('createRoute');
    expect(ADD_ON_ROUTER_EXPORTS).not.toContain('Link');
    expect(ADD_ON_QUERY_EXPORTS).toContain('useQueryClient');
  });
});
