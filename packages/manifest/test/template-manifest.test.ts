// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What a site or a template may hold: an allow-list of the manifest's fields,
 * screens only "none", public entries only under `site` and `forms`, and rules
 * that only tell staff or change rows. A site that validates and keeps to it
 * passes whole; each refusal is one thing added to it.
 */
import { describe, expect, it } from 'vitest';

import { SITE_KEY_FLOOR, TEMPLATE_MANIFEST_FIELDS, templateManifestIssues, validateManifest, type TemplateIssue } from '../src/index.js';

type Doc = Record<string, unknown>;

const rule = (nodes: unknown[]): Doc => ({
  key: 'told',
  name: 'Told',
  enabled: true,
  trigger: { kind: 'record', table: 'messages', event: 'created' },
  graph: { version: 1, nodes: [{ id: 't', kind: 'trigger', title: 'When a message comes in' }, ...nodes] },
});
const action = (id: string, step: Doc): Doc => ({ id, kind: 'action', title: id, action: step });

/** A florist's site: its messages, their inbox, what the site shows of its bouquets, and a rule that tells staff. */
function florist(extra: Doc = {}): Doc {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'florist',
    name: 'Florist',
    version: '0.1.0',
    publisher: { id: 'local', name: 'Local' },
    license: 'MIT',
    description: { key: 'florist.description', fallback: 'A florist.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: SITE_KEY_FLOOR },
    frontends: [{ side: 'staff', kind: 'none' }],
    navGroups: [{ key: 'main', label: { 'en-US': 'Florist' }, order: 1 }],
    requiredSchema: {
      prefixed: true,
      tables: [
        {
          ref: 'messages',
          columns: [
            { ref: 'id', type: 'int', role: 'pk' },
            { ref: 'name', type: 'text', maxLength: 80 },
            { ref: 'message', type: 'text', maxLength: 1000 },
            { ref: 'staff_id', type: 'text', maxLength: 64, nullable: true },
          ],
        },
        {
          ref: 'bouquets',
          columns: [
            { ref: 'id', type: 'int', role: 'pk' },
            { ref: 'title', type: 'text', maxLength: 80, rules: { personal: false } },
          ],
        },
      ],
    },
    pages: [{ ref: 'florist-messages', template: 'page-crud', title: { key: 'florist.messages', fallback: 'Messages' }, nav: { group: 'main', icon: 'inbox', order: 1 }, bindings: { rows: 'messages' } }],
    publicAccess: [
      { table: 'bouquets', key: 'site', methods: ['GET'], select: ['id', 'title'] },
      { table: 'messages', key: 'forms', methods: ['POST'], writable: ['name', 'message'], anonymous: { perIpHour: 20, perValue: { columns: ['name'], n: 3 }, plainText: ['name', 'message'] } },
    ],
    automations: [rule([action('tell', { kind: 'notification', roles: ['admin'], title: { 'en-US': 'A message' } }), action('mail', { kind: 'email', templateKey: 'florist-new', to: { kind: 'staff', column: 'staff_id' } })])],
    ...extra,
  };
}

const said = (issues: TemplateIssue[]): string[] => issues.map((issue) => `${issue.code} ${issue.path.join('.')}: ${issue.message}`);

describe('templateManifestIssues', () => {
  it('passes a site that keeps to the list, and the fixture is a manifest that validates', () => {
    expect(templateManifestIssues(florist())).toEqual([]);
    const valid = validateManifest(florist({ automations: undefined }), { allowLocalPublisher: true });
    expect(valid.ok ? [] : valid.issues).toEqual([]);
  });

  it('refuses anything that is not a manifest', () => {
    expect(said(templateManifestIssues(null))).toEqual(['part : is not a manifest']);
    expect(said(templateManifestIssues([florist()]))).toEqual(['part : is not a manifest']);
  });

  it('refuses each field outside the list, saying which file holds it', () => {
    const issues = templateManifestIssues(florist({ roles: [], capabilities: ['x'], instance: {}, outbox: {}, textTemplates: [], publicKeys: {}, payments: {}, staffAccounts: {}, provenance: {} }));
    expect(issues.every((issue) => issue.code === 'part')).toBe(true);
    expect(said(issues)).toEqual([
      'part roles: "roles" (roles.json) is not part of a site: take it out',
      'part capabilities: "capabilities" (app.json) is not part of a site: take it out',
      'part instance: "instance" (instance.json) is not part of a site: take it out',
      'part outbox: "outbox" (emails.json) is not part of a site: take it out',
      'part textTemplates: "textTemplates" (emails.json) is not part of a site: take it out',
      'part publicKeys: "publicKeys" (access.json) is not part of a site: take it out',
      'part payments: "payments" (saved.json) is not part of a site: take it out',
      'part staffAccounts: "staffAccounts" (staff-accounts.json) is not part of a site: take it out',
      'part provenance: "provenance" (app.json) is not part of a site: take it out',
    ]);
    // A field no part names is said against app.json.
    expect(said(templateManifestIssues(florist({ stranger: 1 })))).toEqual(['part stranger: "stranger" (app.json) is not part of a site: take it out']);
  });

  it('keeps its list of fields to what a template may carry', () => {
    for (const refused of ['publicKeys', 'capabilities', 'modules', 'maps', 'widgets', 'navLinks', 'apps', 'roles', 'documents', 'people', 'outbox', 'textReplies']) {
      expect(TEMPLATE_MANIFEST_FIELDS).not.toContain(refused);
    }
  });

  it('is an add-on or anything else not an app: refused', () => {
    expect(said(templateManifestIssues(florist({ kind: 'add-on' })))).toEqual(['part kind: a site is an app']);
    expect(templateManifestIssues({ key: 'loose' })).toEqual([]);
  });

  it('refuses screens of its own: a staff or customer side, a phone app', () => {
    const issues = templateManifestIssues(florist({ frontends: [{ side: 'staff', kind: 'none' }, { side: 'customer', kind: 'spa' }, { side: 'staff', kind: 'spa' }, { side: 'customer', kind: 'none' }] }));
    expect(issues.map((issue) => [issue.code, issue.path])).toEqual([
      ['frontends', ['frontends', 1]],
      ['frontends', ['frontends', 2]],
      ['frontends', ['frontends', 3]],
    ]);
  });

  it('opens tables only under site and forms, never to a browser key or the customer side', () => {
    const entries = [
      { table: 'bouquets', methods: ['GET'], select: ['id'] },
      { table: 'bouquets', key: 'shop', methods: ['GET'], select: ['id'] },
      { table: 'messages', key: 'chat', methods: ['POST'], writable: ['message'] },
      { table: 'messages', key: 'forms', methods: ['POST'], writable: ['message'], textConsent: [{ column: 'phone' }] },
    ];
    expect(said(templateManifestIssues(florist({ publicAccess: entries })))).toEqual([
      'access publicAccess.0.key: a site opens a table only to what it shows ("site") and to its forms ("forms"): this entry names no key',
      'access publicAccess.1.key: a site opens a table only to what it shows ("site") and to its forms ("forms"): "shop" is neither',
      'access publicAccess.2.key: a site opens a table only to what it shows ("site") and to its forms ("forms"): "chat" is neither',
      'access publicAccess.3.textConsent: a site sends no text messages: its forms ask for no box for texts',
    ]);
  });

  it('lets its rules tell staff and make or change rows, in a branch too', () => {
    const branch = {
      id: 'b',
      kind: 'branch',
      title: 'Which',
      condition: { kind: 'always' },
      branches: [
        { id: 'y', label: 'Yes', nodes: [action('make', { kind: 'record.create', table: 'bouquets', values: {} })] },
        { id: 'n', label: 'No', nodes: [action('change', { kind: 'record.update', values: {} }), action('list', { kind: 'email', templateKey: 'florist-new', to: { kind: 'listed', table: 'messages' } })] },
      ],
    };
    expect(templateManifestIssues(florist({ automations: [rule([branch, { id: 's', kind: 'stop', title: 'Stop' }])] }))).toEqual([]);
  });

  it('refuses every step that reaches outside: mail to a row, a text, a webhook, an add-on, a document, a digest', () => {
    const steps = [
      action('a', { kind: 'email', templateKey: 'florist-new', to: { kind: 'field', column: 'email' } }),
      action('b', { kind: 'email', templateKey: 'florist-new', to: { kind: 'fixed' } }),
      action('c', { kind: 'email', templateKey: 'florist-new' }),
      action('d', { kind: 'text', templateKey: 'x', to: { kind: 'field', column: 'phone' } }),
      action('e', { kind: 'webhook', url: 'https://example.com' }),
      action('f', { kind: 'add-on.step' }),
      action('g', { kind: 'document.render' }),
      action('h', { kind: 'digest' }),
      action('i', { kind: 7 }),
    ];
    const branch = { id: 'b', kind: 'branch', title: 'Which', branches: [{ id: 'y', label: 'Yes', nodes: [action('j', { kind: 'webhook' })] }, { id: 'n', label: 'No' }] };
    const issues = templateManifestIssues(florist({ automations: [rule([...steps, branch]), { key: 'loose', graph: null }, { key: 'loose-2' }] }));
    expect(issues.every((issue) => issue.code === 'automation')).toBe(true);
    expect(issues.map((issue) => issue.path.join('.'))).toEqual([
      'automations.0.graph.nodes.1.action.to',
      'automations.0.graph.nodes.2.action.to',
      'automations.0.graph.nodes.3.action.to',
      'automations.0.graph.nodes.4.action.kind',
      'automations.0.graph.nodes.5.action.kind',
      'automations.0.graph.nodes.6.action.kind',
      'automations.0.graph.nodes.7.action.kind',
      'automations.0.graph.nodes.8.action.kind',
      'automations.0.graph.nodes.9.action.kind',
      'automations.0.graph.nodes.10.branches.0.nodes.0.action.kind',
    ]);
    expect(issues[0]?.message).toBe("a site's rules mail only staff: a staff column of the row, or the people a table lists against it");
    expect(issues[3]?.message).toBe('a site\'s rules tell staff and make or change rows: a "text" step reaches outside it');
    expect(issues[8]?.message).toBe('a site\'s rules tell staff and make or change rows: a "" step reaches outside it');
  });
});
