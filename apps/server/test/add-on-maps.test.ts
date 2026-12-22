// SPDX-License-Identifier: MIT
/**
 * AN ADD-ON WHOSE PAGES SHOW MAPS ASKS FOR THEM at its install, as an app
 * does: once for the whole server, by the first package that shows maps. A
 * server that holds only an add-on would otherwise never be asked.
 */
import { settingsRepo } from '@adminium/meta';
import { ADD_ON_ROWS_FLOOR, addOnManifestSchema } from '@adminium/manifest';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { addOnHarness, addOnManifest, appManifest, type Harness } from './app-add-ons.helpers.js';
import { stockKitManifest } from './fixtures/stock-kit/index.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: ADD_ON_ROWS_FLOOR }));

const FLOOR = { compatibility: { minAdminiumVersion: ADD_ON_ROWS_FLOOR, requires: [] } };
const plain = (key: string, over: Record<string, unknown> = {}) => addOnManifest(key, { ...FLOOR, maps: true, ...over });
const withTables = () => ({ ...stockKitManifest(), ...FLOOR, maps: true });

let h: Harness;
const answer = () => settingsRepo(h.meta).get('maps.enabled');
const planOf = async (key: string): Promise<Record<string, unknown>> => {
  const reply = await h.inject({ method: 'POST', url: '/add-ons/plan', payload: { key, attachTo: [] } });
  expect(reply.statusCode, reply.body).toBe(200);
  return reply.json().plan as Record<string, unknown>;
};
const install = async (key: string, more: Record<string, unknown> = {}) => {
  const reply = await h.inject({ method: 'POST', url: '/add-ons', payload: { key, version: '1.0.0', attachTo: [], ...more } });
  expect(reply.statusCode, reply.body).toBe(200);
};
afterEach(async () => h?.close());

describe('an add-on that shows maps', () => {
  it('needs a release that asks', () => {
    const old = addOnManifestSchema.safeParse({ ...plain('rounds'), compatibility: { minAdminiumVersion: '0.4.9', requires: [] } });
    expect(old.success).toBe(false);
    expect(JSON.stringify(old.error?.issues)).toContain(`"addOn.maps\\" is read by Adminium ${ADD_ON_ROWS_FLOOR} and later`);
    expect(addOnManifestSchema.safeParse(plain('rounds')).success).toBe(true);
    expect(addOnManifestSchema.safeParse(plain('rounds', { maps: false })).success).toBe(false);
  });

  it.each([
    ['one with no tables', () => plain('rounds'), 'rounds'],
    ['one that keeps tables of its own', withTables, 'stock-kit'],
  ])('asks at its check, and the no is kept: %s', async (_what, manifest, key) => {
    h = await addOnHarness('sqlite', { unbuiltWords: {} });
    await h.stageAddOn(manifest());
    expect((await planOf(key))['maps']).toBe(true);
    expect(await answer()).toBeNull();
    await install(key, { maps: false });
    expect(await answer()).toBe(false);
    // Answered: the next one asks nothing, and cannot turn them on by saying so.
    await h.stageAddOn(plain('tours'));
    expect(await planOf('tours')).not.toHaveProperty('maps');
    await install('tours', { maps: true });
    expect(await answer()).toBe(false);
  });

  it('an install that says nothing leaves them shown, and an add-on without maps answers nothing', async () => {
    h = await addOnHarness('sqlite', { unbuiltWords: {} });
    await h.stageAddOn(addOnManifest('plain'));
    expect(await planOf('plain')).not.toHaveProperty('maps');
    await install('plain', { maps: false });
    expect(await answer()).toBeNull();
    await h.stageAddOn(plain('rounds'));
    await install('rounds');
    expect(await answer()).toBe(true);
  });

  it('coming with an app that shows none: the app\'s check carries the question, and its install the answer', async () => {
    h = await addOnHarness('sqlite', { unbuiltWords: {} });
    await h.stageAddOn(plain('rounds'), { bundled: true });
    const planned = await h.plan(appManifest('desk', { addOns: { requires: [{ key: 'rounds', range: '>=1.0.0', reason: { 'en-US': 'Rounds.' } }] } }));
    expect(planned.statusCode, planned.body).toBe(200);
    const { plan } = planned.json() as { plan: { maps?: boolean; addOns: { key: string; plan: { maps?: true } }[] } };
    expect(plan.maps).toBeUndefined();
    expect(plan.addOns.map((row) => [row.key, row.plan.maps])).toEqual([['rounds', true]]);
    const done = await h.install('desk', '0.2.0', { maps: false });
    expect(done.statusCode, done.body).toBe(200);
    expect(await answer()).toBe(false);
  });
});
