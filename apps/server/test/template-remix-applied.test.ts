// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A REMIX APPLIED, on SQLite, Postgres and MySQL: the copy written from a
 * template installs as any folder app does, its made-up sample rows are added
 * with its rules off (a rule that would fire on each new row fires for none of
 * them), and the app it became carries its credit and is nobody's update.
 */
import { appTablesRepo, automationsRepo } from '@adminium/meta';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import { readRemix, writeRemix } from '../src/templates/remix.js';
import { useSites } from '../src/sites/document.js';
import { META_ENGINES } from './meta-dialects.js';
import { applyProject, projectOn } from './site-apply.helpers.js';
import { catalogOf, json, pizzeriaTarball, TEMPLATE_KEY, TEMPLATE_VERSION } from './template-remix.helpers.js';

// A site's rows are served from 0.3.95 on: the server here is that release.
vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: '0.3.95' }));

const AT = `${TEMPLATE_KEY}@${TEMPLATE_VERSION}`;

/** A rule on the template: every new dish is written down in the kitchen's log. */
const withRule = (files: Map<string, Uint8Array>): void => {
  files.set('app/tables/kitchen_log.json', json({ ref: 'kitchen_log', label: { 'en-US': 'Kitchen note' }, labelPlural: { 'en-US': 'Kitchen notes' }, columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'text', type: 'text', maxLength: 120, nullable: true }] }));
  files.set(
    'app/automations.json',
    json([
      {
        key: 'log-new-dish',
        name: { 'en-US': 'A new dish: a note in the kitchen log' },
        enabled: true,
        trigger: { kind: 'record', event: 'created', table: 'dishes' },
        graph: {
          version: 1,
          nodes: [
            { id: 't', kind: 'trigger', title: 'When' },
            { id: 'note', kind: 'action', title: 'note', action: { kind: 'record.create', table: 'kitchen_log', values: { text: 'new dish {{record.name}}' } } },
          ],
        },
      },
    ]),
  );
};

describe.each(META_ENGINES)('a remix applied, on $name', (engine) => {
  it.skipIf(!engine.available)('installs, adds its sample rows with no rule firing, and keeps its credit', { timeout: 120_000 }, async () => {
    useSites(true);
    onTestFinished(() => {
      useSites(false);
    });
    const project = await projectOn(engine);
    onTestFinished(() => project.close());
    const packed = await pizzeriaTarball(withRule);
    const deps = { root: project.root, ...catalogOf({ [AT]: { name: 'Pizzeria', author: 'Halden Studio', tarball: packed.tarball, integrity: packed.integrity } }, []) };
    const prepared = await readRemix({ kind: 'catalog', key: TEMPLATE_KEY, version: TEMPLATE_VERSION }, deps);
    await writeRemix(prepared, { appKey: 'luigis', name: 'Luigi’s', addOns: [] }, deps);

    const installed = await applyProject(project, engine, 'luigis');
    expect(installed.status, installed.warnings.join('\n')).toBe('installed');
    const document = installed.document as { remix?: unknown; publisher?: { id: string }; automations?: unknown[]; compatibility?: { updatesFrom?: unknown } };
    expect(document.remix).toEqual({ from: { key: TEMPLATE_KEY, version: TEMPLATE_VERSION, name: 'Pizzeria', author: 'Halden Studio', reviewed: true } });
    expect(document.publisher?.id).toBe('local');
    expect(document.compatibility?.updatesFrom).toBeUndefined();
    expect(document.automations).toHaveLength(1);

    const main = await project.manager.connections.findByProjectKey('main');
    // The rule came with the copy, switched on.
    expect((await automationsRepo(project.meta).listManagedBy('luigis', main!.id)).map((rule) => rule.enabled)).toEqual([true]);
    const names = await appTablesRepo(project.meta).realNames(main!.id, 'luigis');
    const data = await project.manager.data(main!.id);
    const dishes = await data.db.selectFrom(names['dishes']!).select(['name']).orderBy('name').execute();
    expect(dishes.map((row) => row['name'])).toEqual(['Margherita', 'Marinara']);
    // Two new dishes, and the rule that notes every new dish noted neither: sample rows are written with rules off.
    expect(await data.db.selectFrom(names['kitchen_log']!).selectAll().execute()).toEqual([]);
    const runs = await project.meta.db.selectFrom('adminium_automation_runs').select('id').execute();
    expect(runs).toEqual([]);
  });
});
