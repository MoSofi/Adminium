// SPDX-License-Identifier: MIT
/** A rule an update switched off because it could never start before: its page says so, with what it matched, and no other rule's does. */
import { screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { installTestI18n } from '../i18n/testing.js';
import { AppToastProvider } from '../pages/toasts.js';
import { WS_DB, renderListPage, workspacesBootstrap } from '../test/workspaceLists.js';
import type { RuleView } from './api.js';
import { AutomationRulesPage } from './AutomationRulesPage.js';

const rule = (id: string, name: string, over: Partial<RuleView> = {}): RuleView => ({
  id,
  connectionId: WS_DB.fernhill,
  name,
  description: null,
  enabled: false,
  trigger: { kind: 'record', event: 'updated', connectionId: WS_DB.fernhill, table: 'public.items', watch: false },
  graph: { version: 1, nodes: [{ id: 't', kind: 'trigger', title: 'When an item changes' }] },
  timeSavedMinutes: null,
  nextRunAt: null,
  valid: true,
  incompleteNodeId: null,
  stats: { runs30d: 0, successRate30d: null, lastRunAt: null },
  managed: null,
  createdAt: 1,
  updatedAt: 1,
  ...over,
}) as RuleView;

let restoreI18n: () => void;
beforeAll(() => {
  restoreI18n = installTestI18n();
});
afterAll(() => {
  restoreI18n();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('a rule switched off once by an update', () => {
  it('says why, and how many records matched, on its own page only', async () => {
    const user = userEvent.setup();
    const rules = [rule('held', 'Transfer reminder', { heldBack: { matches: 3, at: 5 } }), rule('one', 'Half price', { heldBack: { matches: 1, at: 5 } }), rule('off', 'Switched off by hand', { heldBack: null }), rule('old', 'From an older server')];
    renderListPage(<AppToastProvider><AutomationRulesPage /></AppToastProvider>, workspacesBootstrap(null), [['/api/v1/automations', { rules }]]);
    const note = () => document.querySelector('[data-part="rule-held-back"]');
    await user.click(await screen.findByTestId('rule-card-held'));
    expect(note()!.textContent).toContain('An update switched this rule off. It never worked before');
    expect(note()!.textContent).toContain('3 records matched');
    await user.click(screen.getByTestId('rule-card-one'));
    expect(note()!.textContent).toContain('1 record matched');
    for (const id of ['off', 'old']) {
      await user.click(screen.getByTestId(`rule-card-${id}`));
      expect(note(), id).toBeNull();
    }
  });
});
