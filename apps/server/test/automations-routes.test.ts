// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `/automations` and `/automation-runs`.
 *
 * The two properties worth defending hardest:
 *
 *  - D2. A rule executes as the system principal, so the SAVE is the only
 *    place authority is checked. A user who cannot update a table must not be
 *    able to write a rule that updates it, and the 403 must name the table.
 *  - D12. A half-built rule saves; it just cannot be switched on. The 422
 *    names the first unfinished step, which is what the card toggle's snap
 *    back and its toast are built on.
 */

import type { AddOnInstalls } from '../src/apps/table-ref.js';
import BetterSqlite3 from 'better-sqlite3';
import type { LightMyRequestResponse } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  automationRunsRepo,
  automationsRepo,
  emailTemplatesRepo,
  type AutomationGraph,
  type AutomationTrace,
  type AutomationTrigger,
  type EnqueueJobInput,
  type Job,
  jobsRepo,
  permissionsRepo,
  overridesRepo,
  textTemplatesRepo,
  translationsRepo,
  workspacesRepo,
} from '@adminium/meta';

import { automationsRoutes } from '../src/routes/automations/index.js';
import { automationRunsRoutes } from '../src/routes/automations/runs.js';
import { PERMISSIONS } from '../src/rbac/permissions.js';
import { makeAutomationsRegistry, seedAutomationsSqlite } from './automations-fixture.js';
import {
  asUser,
  buildDataTestApp,
  createConnectionViaApi,
  introspectViaApi,
  type DataTestContext,
} from './connections-helpers.js';
import { TEST_SECRET } from './helpers.js';

const T0 = Date.UTC(2026, 8, 8, 12, 0, 0);

const TRIGGER = (connectionId: string): AutomationTrigger => ({
  kind: 'record',
  event: 'created',
  connectionId,
  table: 'main.users',
  watch: true,
});

/** Trigger + one CONFIGURED email step — the complete shape. */
function completeGraph(): AutomationGraph {
  return {
    version: 1,
    nodes: [
      { id: 'n1', kind: 'trigger', title: 'When a user signs up' },
      {
        id: 'n2',
        kind: 'action',
        title: 'Send welcome email',
        onError: false,
        action: { kind: 'email', templateKey: 'welcome', to: { kind: 'field', column: 'email' }, vars: {} },
      },
    ],
  };
}

const LOCALES = ['ar-EG', 'cs-CZ', 'da-DK', 'de-DE', 'en-US', 'fr-FR', 'zh-CN', 'zh-TW'];
const words = (text: string): Record<string, string> => Object.fromEntries(LOCALES.map((locale) => [locale, text]));

const NOTHING_INSTALLED: AddOnInstalls = { installed: () => null, tableOf: () => null, refOf: (_connectionId, tableId) => tableId, keys: () => [], tableOfRef: () => null, featureOn: () => false };

/** An add-on "Kit" installed on one database, giving one step that adds a row to the fixture's users. */
function kitInstalled(connectionId: string): AddOnInstalls {
  const manifest = {
    kind: 'add-on',
    key: 'kit',
    name: 'Kit',
    addOn: {
      steps: [
        {
          key: 'invite',
          name: words('Invite a friend'),
          does: words('Adds a person'),
          inputs: [
            { key: 'to', label: words('Send to'), kind: 'email', required: true },
            { key: 'name', label: words('Name'), kind: 'text' },
            { key: 'like', label: words('Like'), kind: 'record', table: 'people' },
          ],
          writes: { table: 'people', values: { email: { input: 'to' }, full_name: { input: 'name' }, notes: { input: 'like' }, status: { text: 'invited' } } },
        },
      ],
    },
  };
  const here = (id: string): boolean => id === connectionId;
  return {
    ...NOTHING_INSTALLED,
    installed: (id, key) => (here(id) && key === 'kit' ? { manifest: manifest as never, version: '1.0.0', status: 'installed', hosts: new Map() } : null),
    tableOf: (id, key, ref) => (here(id) && key === 'kit' && ref === 'people' ? 'main.users' : null),
    keys: (id) => (here(id) ? ['kit'] : []),
  };
}

/** What the New-rule modal actually creates: an action with nothing set. */
function draftGraph(): AutomationGraph {
  return {
    version: 1,
    nodes: [
      { id: 'n1', kind: 'trigger', title: 'When a user signs up' },
      {
        id: 'n2',
        kind: 'action',
        title: 'Send email',
        onError: false,
        action: { kind: 'email', templateKey: null, to: null, vars: {} },
      },
    ],
  };
}

describe('42 — the automations routes', () => {
  let sqlite: BetterSqlite3.Database;
  let t: DataTestContext;
  let connectionId: string;
  let now: number;
  let rebuilds = 0;
  /** What is installed, as the routes are told it; a test puts an add-on with a step there, or takes it away. */
  let installed: AddOnInstalls = NOTHING_INSTALLED;

  async function enqueue(input: EnqueueJobInput): Promise<Job> {
    return jobsRepo(t.meta).enqueue({ ...input, kind: 'noop-progress' }, now);
  }

  beforeEach(async () => {
    now = T0;
    rebuilds = 0;
    installed = NOTHING_INSTALLED;
    sqlite = seedAutomationsSqlite();
    t = await buildDataTestApp({
      registry: makeAutomationsRegistry(sqlite),
      now: () => now,
      extraRoutes: async (api, ctx) => {
        await api.register(
          automationsRoutes({
            meta: ctx.meta,
            manager: ctx.manager,
            secret: TEST_SECRET,
            enqueue,
            now: () => now,
            onRulesChanged: () => {
              rebuilds += 1;
            },
            installs: async () => installed,
          }) as never,
        );
        await api.register(automationRunsRoutes({ meta: ctx.meta, now: () => now }) as never);
      },
    });
    connectionId = await createConnectionViaApi(t, 'sqlite:/tmp/fixture.db', 'fixture', 'sqlite');
    await introspectViaApi(t, connectionId);

    // The admin authors rules; the editor may read users but not update them.
    await t.grantTable(t.roles.admin, connectionId, 'main.users', {
      read: true,
      create: true,
      update: true,
      delete: true,
    });
    await t.grantTable(t.roles.editor, connectionId, 'main.users', { read: true });
    for (const role of [t.roles.admin, t.roles.editor]) {
      await grantSystem(role.id, PERMISSIONS.automationsManage);
    }
    await emailTemplatesRepo(t.meta).upsert('welcome', 'en_US', {
      name: 'Welcome',
      subject: 'Welcome',
      enabled: true,
      blocks: [{ id: 'b1', block: 'email.text', data: { text: 'Hi {{ first_name }}, {{record.full_name}}.' } }],
      footer: 'Sent by {{appName}} · {{first_name}}',
    } as never);

    sqlite
      .prepare('INSERT INTO users (id, email, full_name, created_at) VALUES (?, ?, ?, ?)')
      .run(7, 'jordan@acme.io', 'Jordan Ellis', new Date(T0).toISOString());
  });

  /** `system:automations:manage` → the `automations.manage` system grant. */
  async function grantSystem(roleId: string, permission: string): Promise<void> {
    const [, area, verb] = permission.split(':');
    await permissionsRepo(t.meta).grant(roleId, 'system', `${String(area)}.${String(verb)}`, {
      allowed: true,
    });
  }

  afterEach(async () => {
    await t.app.close();
    sqlite.close();
  });

  const asAdmin = () => asUser(t.users.admin);

  async function post(
    url: string,
    payload: Record<string, unknown>,
    headers = asAdmin(),
  ): Promise<LightMyRequestResponse> {
    return t.app.inject({ method: 'POST', url: `/api/v1${url}`, headers, payload });
  }
  async function get(url: string, headers = asAdmin()): Promise<LightMyRequestResponse> {
    return t.app.inject({ method: 'GET', url: `/api/v1${url}`, headers });
  }
  async function patch(
    url: string,
    payload: Record<string, unknown>,
    headers = asAdmin(),
  ): Promise<LightMyRequestResponse> {
    return t.app.inject({ method: 'PATCH', url: `/api/v1${url}`, headers, payload });
  }

  it('refuses every route without system:automations:manage', async () => {
    const res = await get('/automations', asUser(t.users.viewer));
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ error: { code: 'FORBIDDEN' } });
  });

  it('creates a complete rule enabled, and an incomplete one PAUSED', async () => {
    const live = await post('/automations', {
      name: 'Welcome new signups',
      connectionId,
      trigger: TRIGGER(connectionId),
      graph: completeGraph(),
      enabled: true,
    });
    expect(live.statusCode).toBe(201);
    expect(live.json()).toMatchObject({ enabled: true, valid: true, incompleteNodeId: null });

    const draft = await post('/automations', {
      name: 'Half built',
      connectionId,
      trigger: TRIGGER(connectionId),
      graph: draftGraph(),
      // "Enable immediately" was on, and the reply tells the truth instead.
      enabled: true,
    });
    expect(draft.statusCode).toBe(201);
    expect(draft.json()).toMatchObject({ enabled: false, valid: false, incompleteNodeId: 'n2' });
    // Every rule write rebuilds the matcher's index.
    expect(rebuilds).toBe(2);
  });

  it('saves the modal\u2019s schedule + Update-field pair PAUSED, not 422', async () => {
    // The New-rule modal offers "Update field" beside "On a schedule" and
    // builds `values: {}`. That combination used to be refused outright — a
    // dead end in the create flow — because the "no record" check ran before
    // the unfinished one.
    const res = await post('/automations', {
      name: 'Nightly touch-up',
      connectionId,
      trigger: { kind: 'schedule', connectionId, schedule: { kind: 'interval', everyMinutes: '15' } },
      graph: {
        version: 1,
        nodes: [
          { id: 'n1', kind: 'trigger', title: 'On a schedule' },
          {
            id: 'n2',
            kind: 'action',
            title: 'Update field',
            onError: false,
            action: { kind: 'record.update', values: {} },
          },
        ],
      },
      enabled: true,
    });
    expect(res.statusCode).toBe(201);
    // Saved, paused, and honest about which step is unfinished.
    expect(res.json()).toMatchObject({ enabled: false, valid: false, incompleteNodeId: 'n2' });
  });

  it('refuses to switch an incomplete rule on, naming the step', async () => {
    const created = await post('/automations', {
      name: 'Half built',
      connectionId,
      trigger: TRIGGER(connectionId),
      graph: draftGraph(),
      enabled: false,
    });
    const id = (created.json() as { id: string }).id;

    const res = await patch(`/automations/${id}`, { enabled: true });
    expect(res.statusCode).toBe(422);
    expect(res.json()).toMatchObject({
      error: { code: 'AUTOMATION_INCOMPLETE', details: { nodeId: 'n2', nodeTitle: 'Send email' } },
    });
    expect((await automationsRepo(t.meta).findById(id))?.enabled).toBe(false);
  });

  it('refuses a save whose author cannot write the table it writes', async () => {
    const graph: AutomationGraph = {
      version: 1,
      nodes: [
        { id: 'n1', kind: 'trigger', title: 'Trigger' },
        {
          id: 'n2',
          kind: 'action',
          title: 'Mark them welcomed',
          onError: false,
          action: { kind: 'record.update', values: { status: 'welcomed' } },
        },
      ],
    };
    const res = await post(
      '/automations',
      { name: 'Editor rule', connectionId, trigger: TRIGGER(connectionId), graph, enabled: false },
      asUser(t.users.editor),
    );
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({
      error: { code: 'TABLE_FORBIDDEN', details: { table: 'main.users' } },
    });
    // The admin, who holds update, saves the same rule fine.
    expect(
      (
        await post('/automations', {
          name: 'Admin rule',
          connectionId,
          trigger: TRIGGER(connectionId),
          graph,
          enabled: false,
        })
      ).statusCode,
    ).toBe(201);
  });

  it('refuses the shapes that need a schema', async () => {
    const record = TRIGGER(connectionId) as Extract<AutomationTrigger, { kind: 'record' }>;
    const cases: { graph?: AutomationGraph; trigger?: AutomationTrigger; expect: string }[] = [
      {
        trigger: { ...record, table: 'main.nope' },
        expect: 'does not exist',
      },
      {
        trigger: { ...record, when: [{ left: { field: 'no_such_column' }, op: 'is', right: 'x' }] },
        expect: 'has no column',
      },
      {
        trigger: {
          ...record,
          when: [
            { left: { field: 'full_name' }, op: 'within_next', right: { amount: 2, unit: 'hours' } },
          ],
        },
        expect: 'not a date column',
      },
      {
        graph: {
          version: 1,
          nodes: [
            { id: 'n1', kind: 'trigger', title: 'Trigger' },
            {
              id: 'n2',
              kind: 'action',
              title: 'Send email',
              onError: false,
              action: { kind: 'email', templateKey: 'ghost', to: { kind: 'field', column: 'email' }, vars: {} },
            },
          ],
        },
        expect: 'no live email template',
      },
      {
        graph: {
          version: 1,
          nodes: [
            { id: 'n1', kind: 'trigger', title: 'Trigger' },
            {
              id: 'n2',
              kind: 'action',
              title: 'Write a secret',
              onError: false,
              action: { kind: 'record.update', values: { email: 'x@y.z' } },
            },
          ],
        },
        expect: 'protected column',
      },
      {
        // …and the same for an update, once it actually names a column.
        trigger: { kind: 'schedule', connectionId, schedule: { kind: 'interval', everyMinutes: '15' } },
        graph: {
          version: 1,
          nodes: [
            { id: 'n1', kind: 'trigger', title: 'Trigger' },
            {
              id: 'n2',
              kind: 'action',
              title: 'Mark them welcomed',
              onError: false,
              action: { kind: 'record.update', values: { status: 'welcomed' } },
            },
          ],
        },
        expect: 'no record to update',
      },
      {
        // A bare schedule tick has no record, so it has no connection handle
        // to write through: the step would fail on every tick.
        trigger: { kind: 'schedule', connectionId, schedule: { kind: 'interval', everyMinutes: '15' } },
        graph: {
          version: 1,
          nodes: [
            { id: 'n1', kind: 'trigger', title: 'Trigger' },
            {
              id: 'n2',
              kind: 'action',
              title: 'Log a row',
              onError: false,
              action: { kind: 'record.create', table: 'main.users', values: { status: 'x' } },
            },
          ],
        },
        expect: 'no connection to write through',
      },
      {
        graph: {
          version: 1,
          nodes: [
            { id: 'n1', kind: 'trigger', title: 'Trigger' },
            {
              id: 'n2',
              kind: 'action',
              title: 'Slack',
              onError: false,
              action: {
                kind: 'webhook',
                url: 'https://example.test/hook',
                method: 'POST',
                bodyKind: 'slack',
                body: 'hi',
                headerName: null,
                headerValueEncrypted: null,
              },
            },
          ],
        },
        expect: 'hooks.slack.com',
      },
    ];
    for (const testCase of cases) {
      const res = await post('/automations', {
        name: 'Refused',
        connectionId,
        trigger: testCase.trigger ?? TRIGGER(connectionId),
        graph: testCase.graph ?? completeGraph(),
        enabled: false,
      });
      expect(res.statusCode, testCase.expect).toBe(422);
      expect(res.json()).toMatchObject({ error: { message: expect.stringContaining(testCase.expect) } });
    }
  });

  it('duplicates paused, deletes with its runs, and renames', async () => {
    const created = await post('/automations', {
      name: 'Welcome new signups',
      connectionId,
      trigger: TRIGGER(connectionId),
      graph: completeGraph(),
      enabled: true,
    });
    const id = (created.json() as { id: string }).id;

    const copy = await post(`/automations/${id}/duplicate`, {});
    expect(copy.statusCode).toBe(201);
    expect(copy.json()).toMatchObject({ name: 'Welcome new signups (copy)', enabled: false });

    expect((await patch(`/automations/${id}`, { name: 'Renamed' })).json()).toMatchObject({
      name: 'Renamed',
    });

    const runs = automationRunsRepo(t.meta);
    const run = await runs.begin(
      {
        automationId: id,
        dedupeKey: 'k',
        origin: 'watch',
        triggerEvent: {
          event: 'record.created',
          origin: 'watch',
          hops: 0,
          record: { connectionId, table: 'main.users', pk: { id: 7 }, label: '7' },
          snapshot: null,
          occurredAt: T0,
        },
      },
      T0,
    );
    const res = await t.app.inject({
      method: 'DELETE',
      url: `/api/v1/automations/${id}`,
      headers: asAdmin(),
    });
    expect(res.statusCode).toBe(200);
    expect(await runs.findById(run?.id ?? '')).toBeNull();
  });

  it('the dry run executes nothing and reports the path it took', async () => {
    const created = await post('/automations', {
      name: 'Welcome new signups',
      connectionId,
      trigger: TRIGGER(connectionId),
      graph: completeGraph(),
      enabled: true,
    });
    const id = (created.json() as { id: string }).id;

    const res = await post(`/automations/${id}/test`, {
      trigger: TRIGGER(connectionId),
      graph: completeGraph(),
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { trace: AutomationTrace; sample: { pk: Record<string, unknown> } };
    expect(body.sample.pk).toEqual({ id: 7 });
    // The welcome template reads {{first_name}} and the step fills nothing: a test stops there, by name.
    expect(body.trace.steps[1]).toMatchObject({ status: 'fail', log: 'Nothing fills {{first_name}}. Fill it in this step, or give it a backup in the template. A real run would send it as written.' });
    const filled = completeGraph();
    (filled.nodes[1] as { action: { vars: Record<string, string> } }).action.vars = { first_name: '{{record.full_name}}' };
    const again = await post(`/automations/${id}/test`, { trigger: TRIGGER(connectionId), graph: filled });
    expect((again.json() as { trace: AutomationTrace }).trace.steps[1]?.log).toContain('Would send');
    // The dry run creates no run row: Test is not an execution.
    expect(await automationRunsRepo(t.meta).list({ since: T0 - 1000 })).toHaveLength(0);
  });

  describe('a step an add-on gives', () => {
    const stepGraph = (inputs: Record<string, string>): AutomationGraph =>
      ({ version: 1, nodes: [{ id: 'n1', kind: 'trigger', title: 'When a user signs up' }, { id: 'n2', kind: 'action', title: 'Invite a friend', onError: false, action: { kind: 'add-on.step', addOn: 'kit', step: 'invite', addOnName: 'Kit', inputs } }] }) as unknown as AutomationGraph;
    const rule = (inputs: Record<string, string>, enabled = true, headers = asAdmin()) =>
      post('/automations', { name: 'Invite', connectionId, trigger: TRIGGER(connectionId), graph: stepGraph(inputs), enabled }, headers);

    it('is offered to the builder with its inputs, and says whether the person may use it', async () => {
      installed = kitInstalled(connectionId);
      const steps = (await get('/automations/sources')).json().connections[0].steps as Record<string, unknown>[];
      expect(steps).toHaveLength(1);
      expect(steps[0]).toMatchObject({ addOn: 'kit', addOnName: 'Kit', key: 'invite', table: 'main.users', canCreate: true, name: { 'en-US': 'Invite a friend' }, does: { 'en-US': 'Adds a person' } });
      expect(steps[0]!['inputs']).toEqual([
        { key: 'to', label: words('Send to'), kind: 'email', required: true },
        { key: 'name', label: words('Name'), kind: 'text', required: false },
        // A record input's rows are listed by the table's own label column.
        { key: 'like', label: words('Like'), kind: 'record', required: false, table: 'main.users', tableKey: 'id', tableLabel: expect.any(String) },
      ]);
      // The editor reads users and may not add one: the step is shown as not theirs to use.
      const asEditor = (await get('/automations/sources', asUser(t.users.editor))).json().connections[0].steps as Record<string, unknown>[];
      expect(asEditor[0]).toMatchObject({ key: 'invite', canCreate: false });
      // A step reworded here reads as it was reworded, in the reader's language only.
      await translationsRepo(t.meta).upsertMany([
        { scope: 'addon:kit', locale: 'en_US', namespace: 'manifest', key: 'Invite a friend', value: 'Invite a guest' },
        { scope: 'addon:kit', locale: 'en_US', namespace: 'manifest', key: 'Send to', value: 'Their e-mail' },
      ]);
      const reworded = (await get('/automations/sources')).json().connections[0].steps as { name: Record<string, string>; inputs: { label: Record<string, string> }[] }[];
      expect(reworded[0]!.name).toEqual({ ...words('Invite a friend'), 'en-US': 'Invite a guest' });
      expect(reworded[0]!.inputs[0]!.label).toEqual({ ...words('Send to'), 'en-US': 'Their e-mail' });
      expect(reworded[0]!.inputs[1]!.label).toEqual(words('Name'));
      // With no add-on that gives one, there is none.
      installed = NOTHING_INSTALLED;
      expect((await get('/automations/sources')).json().connections[0].steps).toEqual([]);
    });

    it('is saved unfinished and switched off while a needed input is empty, and switched on once it is filled', async () => {
      installed = kitInstalled(connectionId);
      const draft = await rule({ name: '{{record.full_name}}' });
      expect(draft.statusCode, draft.body).toBe(201);
      expect(draft.json()).toMatchObject({ enabled: false, valid: false, incompleteNodeId: 'n2' });
      const id = (draft.json() as { id: string }).id;
      const on = await patch(`/automations/${id}`, { enabled: true });
      expect(on.statusCode).toBe(422);
      expect(on.json()).toMatchObject({ error: { code: 'AUTOMATION_INCOMPLETE', message: 'Finish “Invite a friend” before switching this rule on.' } });
      const filled = await patch(`/automations/${id}`, { graph: stepGraph({ to: '{{record.email}}', name: '{{record.full_name}}' }), enabled: true });
      expect(filled.statusCode, filled.body).toBe(200);
      expect(filled.json()).toMatchObject({ enabled: true, valid: true });
      // What the step does not take is a refusal, not an unfinished step.
      const odd = await rule({ to: 'not an address' });
      expect(odd.statusCode).toBe(422);
      expect(odd.json().error.message).toContain('“not an address” is not an email address (Send to).');
    });

    it('needs its author to be allowed to add the row it adds', async () => {
      installed = kitInstalled(connectionId);
      const refused = await rule({ to: '{{record.email}}' }, true, asUser(t.users.editor));
      expect(refused.statusCode).toBe(403);
      expect(refused.json()).toMatchObject({ error: { code: 'TABLE_FORBIDDEN', details: { table: 'main.users' } } });
    });

    it('a test run fills the inputs from the sample record and writes nothing', async () => {
      installed = kitInstalled(connectionId);
      const made = await rule({ to: '{{record.email}}', name: 'Friend of {{record.full_name}}' });
      const id = (made.json() as { id: string }).id;
      const res = await post(`/automations/${id}/test`, { trigger: TRIGGER(connectionId), graph: stepGraph({ to: '{{record.email}}', name: 'Friend of {{record.full_name}}' }) });
      expect(res.statusCode, res.body).toBe(200);
      const log = (res.json() as { trace: AutomationTrace }).trace.steps[1]?.log ?? '';
      expect(log).toContain('Would run “Invite a friend” with');
      // A person's address and name go into columns the table keeps personal: the run says they are filled, and does not show them.
      expect(log).toContain('Send to = filled in (kept private), Name = filled in (kept private)');
      expect(log).not.toContain('Jordan');
      expect(sqlite.prepare('SELECT COUNT(*) AS n FROM users').get()).toEqual({ n: 1 });
    });

    it('a rule saved while its add-on was away is judged when it is switched on, as whoever switches it on', async () => {
      // With no add-on there is no step to judge: the editor's rule is kept, switched off.
      const kept = await rule({ to: '{{record.email}}' }, false, asUser(t.users.editor));
      expect(kept.statusCode, kept.body).toBe(201);
      const id = (kept.json() as { id: string }).id;
      installed = kitInstalled(connectionId);
      // The step adds a user, which the editor may not: switching it on is refused like saving it would be.
      const on = await patch(`/automations/${id}`, { enabled: true }, asUser(t.users.editor));
      expect(on.statusCode, on.body).toBe(403);
      expect(on.json()).toMatchObject({ error: { code: 'TABLE_FORBIDDEN', details: { table: 'main.users' } } });
      const byAdmin = await patch(`/automations/${id}`, { enabled: true });
      expect(byAdmin.statusCode, byAdmin.body).toBe(200);
    });

    it('once its add-on is gone the rule is kept, reads as unfinished, cannot be switched on, and its test run says which add-on it lost', async () => {
      installed = kitInstalled(connectionId);
      const made = await rule({ to: '{{record.email}}' });
      expect(made.json()).toMatchObject({ enabled: true, valid: true });
      const id = (made.json() as { id: string }).id;
      installed = NOTHING_INSTALLED;
      const list = (await get('/automations')).json() as { rules?: { id: string; valid: boolean; incompleteNodeId: string | null }[]; data?: { id: string; valid: boolean; incompleteNodeId: string | null }[] };
      expect((list.rules ?? list.data ?? []).find((one) => one.id === id)).toMatchObject({ valid: false, incompleteNodeId: 'n2' });
      // Its settings are kept: saving it again (a new name) is not refused.
      const renamed = await patch(`/automations/${id}`, { name: 'Invite, later', graph: stepGraph({ to: '{{record.email}}' }) });
      expect(renamed.statusCode, renamed.body).toBe(200);
      await patch(`/automations/${id}`, { enabled: false });
      const on = await patch(`/automations/${id}`, { enabled: true });
      expect(on.statusCode).toBe(422);
      expect(on.json()).toMatchObject({ error: { code: 'AUTOMATION_INCOMPLETE' } });
      const res = await post(`/automations/${id}/test`, { trigger: TRIGGER(connectionId), graph: stepGraph({ to: '{{record.email}}' }) });
      expect(res.statusCode, res.body).toBe(200);
      expect((res.json() as { trace: AutomationTrace }).trace.steps[1]).toMatchObject({ status: 'fail', log: 'The add-on Kit is no longer installed.' });
    });
  });

  it('the dry run refuses when the trigger table is empty', async () => {
    sqlite.prepare('DELETE FROM users').run();
    const created = await post('/automations', {
      name: 'Welcome new signups',
      connectionId,
      trigger: TRIGGER(connectionId),
      graph: completeGraph(),
      enabled: false,
    });
    const id = (created.json() as { id: string }).id;
    const res = await post(`/automations/${id}/test`, {
      trigger: TRIGGER(connectionId),
      graph: completeGraph(),
    });
    expect(res.statusCode).toBe(422);
    expect(res.json()).toMatchObject({ error: { code: 'NO_SAMPLE_RECORD' } });
  });

  it('offers sources with the watch columns and the caller’s own grants', async () => {
    const res = await get('/automations/sources');
    expect(res.statusCode).toBe(200);
    const body = res.json() as {
      connections: {
        tables: {
          id: string;
          canUpdate: boolean;
          watch: { created: string | null; updated: string | null };
          columns: { name: string; pii: boolean; dateLike: boolean }[];
        }[];
      }[];
      templates: { key: string; placeholders: string[]; ownedByApp: boolean }[];
    };
    const users = body.connections[0]?.tables.find((table) => table.id === 'main.users');
    expect(users?.watch).toEqual({ created: 'created_at', updated: 'updated_at' });
    expect(users?.canUpdate).toBe(true);
    expect(users?.columns.find((c) => c.name === 'email')?.pii).toBe(true);
    expect(users?.columns.find((c) => c.name === 'created_at')?.dateLike).toBe(true);
    expect(body.templates.map((row) => row.key)).toContain('welcome');
    // Each placeholder once, in reading order, so the step can say which it fills.
    expect(body.templates.find((row) => row.key === 'welcome')).toMatchObject({
      placeholders: ['first_name', 'record.full_name', 'appName'],
      ownedByApp: false,
    });

    // The editor sees the same tables with `canUpdate` false — the select can
    // grey the option rather than letting a save 403 later.
    const asEditor = await get('/automations/sources', asUser(t.users.editor));
    const editorUsers = (asEditor.json() as typeof body).connections[0]?.tables.find(
      (table) => table.id === 'main.users',
    );
    expect(editorUsers?.canUpdate).toBe(false);
  });

  it('offers a Send text step every text template with a language switched on, by its US English words', async () => {
    const texts = textTemplatesRepo(t.meta);
    await texts.upsert('hotel-ready', 'en_US', { name: 'Your room is ready', body: '{{hotel}}: {{name}}, your room is ready.', enabled: true });
    await texts.upsert('hotel-ready', 'de_DE', { name: 'Zimmer fertig', body: '{{hotel}}: {{name}}, Ihr Zimmer ist fertig.', enabled: true });
    await texts.upsert('hotel-off', 'en_US', { name: 'Off', body: 'Off.', enabled: false });
    const body = (await get('/automations/sources')).json() as { textTemplates: unknown[]; textsConnected?: boolean };
    expect(body.textTemplates).toEqual([{ key: 'hotel-ready', name: 'Your room is ready', body: '{{hotel}}: {{name}}, your room is ready.' }]);
    // These routes were built with no provider to ask: they say nothing about one.
    expect(body.textsConnected).toBeUndefined();
  });

  it('offers in one workspace only the templates shown there, and a rule naming a hidden one still saves', async () => {
    const here = await workspacesRepo(t.meta).create({ name: 'Here', connectionIds: [connectionId] });
    const elsewhere = await workspacesRepo(t.meta).create({ name: 'Elsewhere' });
    const welcome = await emailTemplatesRepo(t.meta).findByKeyLocale('welcome', 'en_US');
    await workspacesRepo(t.meta).setShownIn('email-template', welcome!.id, [elsewhere.id]);
    type Sources = { templates: { key: string; shownIn: unknown }[]; hiddenTemplates: { key: string; shownIn: unknown }[] };

    const whole = (await get('/automations/sources')).json() as Sources;
    expect(whole.templates.find((row) => row.key === 'welcome')?.shownIn).toEqual({ mode: 'chosen', workspaceIds: [elsewhere.id] });
    expect(whole.hiddenTemplates).toEqual([]);
    const narrowed = await get(`/automations/sources?workspaceId=${here.id}`);
    expect(narrowed.statusCode, narrowed.body).toBe(200);
    const body = narrowed.json() as Sources;
    // ⊆, and the hidden key is named so a step that holds it reads it as hidden here.
    for (const row of body.templates) expect(whole.templates.map((one) => one.key)).toContain(row.key);
    expect(body.templates.map((row) => row.key)).not.toContain('welcome');
    expect(body.hiddenTemplates).toEqual([expect.objectContaining({ key: 'welcome', shownIn: { mode: 'chosen', workspaceIds: [elsewhere.id] } })]);
    expect(((await get(`/automations/sources?workspaceId=${elsewhere.id}`)).json() as Sources).templates.map((row) => row.key)).toContain('welcome');
    expect((await get('/automations/sources?workspaceId=wsp_absent')).statusCode).toBe(404);

    // Sending is never narrowed: the rule is saved, whole and live.
    const saved = await post('/automations', { name: 'Welcome', connectionId, trigger: TRIGGER(connectionId), graph: completeGraph(), enabled: true });
    expect(saved.statusCode, saved.body).toBe(201);
    expect(saved.json()).toMatchObject({ enabled: true, valid: true });
  });

  it('still offers sources when a table is hidden — an installed app’s sample ledger is', async () => {
    /*
     * Every app installed with sample data leaves one EXCLUDED table behind
     * (its ledger). The view does not index an excluded table, so resolving
     * each model table by name threw `UNKNOWN_IDENTIFIER` and the whole reply
     * was a 422 — the step inspector then drew an email step with no template
     * and no column to choose.
     */
    await overridesRepo(t.meta).create({
      connectionId,
      op: 'table.exclude',
      tableName: 'main.offer_claims',
      value: { excluded: true },
      origin: 'app',
    });
    const res = await get('/automations/sources');
    expect(res.statusCode).toBe(200);
    const body = res.json() as { connections: { tables: { id: string }[] }[]; templates: { key: string }[] };
    const ids = body.connections[0]?.tables.map((table) => table.id) ?? [];
    expect(ids).toContain('main.users');
    // A hidden table is not offered: a rule could not address it anyway.
    expect(ids).not.toContain('main.offer_claims');
    expect(body.templates.map((row) => row.key)).toContain('welcome');
  });

  it('names the child tables a document mapping could read, and only joinable ones', async () => {
    /*
     * The filter is the PIPELINE's join rule, applied here because this is the
     * side that has the whole relation: `readSource` reads a collection with
     * `where <fk> = row[primaryKey[0]]`, so a composite key, or one
     * referencing a column that is not that key, cannot be expressed by the
     * single `fkColumn` a mapping stores.
     */
    const res = await get('/automations/sources');
    const body = res.json() as {
      connections: {
        tables: { id: string; children: { table: string; column: string; lineItems: boolean }[] }[];
      }[];
    };
    const users = body.connections[0]?.tables.find((table) => table.id === 'main.users');
    expect(users?.children).toEqual([
      { table: 'main.offer_claims', column: 'user_id', lineItems: false },
    ]);

    // The two that were left out, named so a reader knows this is a filter and
    // not an empty model: `appointments` points at `users` twice — once with a
    // composite key and once at `email` rather than the primary key.
    expect((users?.children ?? []).map((child) => child.table)).not.toContain('main.appointments');

    // A table nothing points at says so with an empty list rather than by
    // omitting the field, so the editor has one shape to read.
    const claims = body.connections[0]?.tables.find((table) => table.id === 'main.offer_claims');
    expect(claims?.children).toEqual([]);
  });

  it('lists runs newest-first in a seven-day window with the three filter counts', async () => {
    const rule = await automationsRepo(t.meta).create(
      {
        connectionId,
        name: 'Welcome new signups',
        enabled: true,
        trigger: TRIGGER(connectionId),
        graph: completeGraph(),
      },
      T0,
    );
    const runs = automationRunsRepo(t.meta);
    const trace: AutomationTrace = { version: 1, steps: [], resume: null };
    const event = {
      event: 'record.created' as const,
      origin: 'watch' as const,
      hops: 0,
      record: { connectionId, table: 'main.users', pk: { id: 7 }, label: '7' },
      snapshot: null,
      occurredAt: T0,
    };
    const add = async (key: string, ageMs: number, status: 'succeeded' | 'failed' | null) => {
      const run = await runs.begin(
        { automationId: rule.id, dedupeKey: key, origin: 'watch', triggerEvent: event },
        T0 - ageMs,
      );
      if (run === null) throw new Error('expected a run');
      if (status !== null) {
        await runs.start(run.id);
        await runs.finish(run.id, { status, trace, durationMs: 20 }, T0 - ageMs + 5);
      }
      return run.id;
    };
    const ok = await add('a', 1000, 'succeeded');
    const bad = await add('b', 2000, 'failed');
    const pending = await add('c', 500, null);
    // Outside the seven-day window: never listed, never counted.
    await add('d', 8 * 86_400_000, 'succeeded');

    const res = await get('/automation-runs');
    expect(res.statusCode).toBe(200);
    const body = res.json() as {
      runs: { id: string; ruleName: string; trigger: string }[];
      counts: { all: number; success: number; failed: number; running: number };
      cursor: { next: string | null };
    };
    expect(body.runs.map((run) => run.id)).toEqual([pending, ok, bad]);
    expect(body.runs[0]?.ruleName).toBe('Welcome new signups');
    expect(body.runs[0]?.trigger).toBe('record created');
    expect(body.counts).toEqual({ all: 3, success: 1, failed: 1, running: 1 });
    expect(body.cursor.next).toBeNull();

    const failed = await get('/automation-runs?status=failed');
    expect((failed.json() as typeof body).runs.map((run) => run.id)).toEqual([bad]);

    const detail = await get(`/automation-runs/${bad}`);
    expect(detail.json()).toMatchObject({ run: { id: bad, status: 'failed', durationMs: 20 } });

    const stats = await get('/automation-runs/stats?tz=UTC');
    expect(stats.json()).toMatchObject({ runsToday: 3, failedToday: 1, avgDurationMsToday: 20 });
  });
});
