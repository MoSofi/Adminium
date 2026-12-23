// SPDX-License-Identifier: MIT
/**
 * AN APP'S ROLE HELD TO THE PERSON'S ROWS OF AN ADD-ON: how the grant is
 * settled. The app and the add-on come in either order; the add-on goes and
 * returns; a release of it says whose its rows are in one more way, or stops
 * saying it. A role is never left with the whole table for want of an answer.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/version.js', async (load) => ({ ...(await load<typeof import('../src/version.js')>()), APP_VERSION: '0.4.14' }));

import { addAddOn, ADD_ON, addShop, deliveriesManifest, heldOf } from './add-on-rows.helpers.js';
import { addOnHarness, type Harness } from './app-add-ons.helpers.js';
import { LEGS } from './invoicing-install.helpers.js';

type Doc = Record<string, unknown>;
const own = { reach: 'own' };

/** The add-on, a release later, with a table's words changed: `null` takes a word away. */
const release = (version: string, over: Record<string, Record<string, unknown>>): Doc => {
  const doc = deliveriesManifest({}, { version });
  for (const table of (doc['requiredSchema'] as { tables: Doc[] }).tables) {
    for (const [word, value] of Object.entries(over[String(table['ref'])] ?? {})) {
      if (value === null) delete table[word];
      else table[word] = value;
    }
  }
  // The add-on's own roles are not what is asked here.
  return { ...doc, roles: [] };
};

describe.each(LEGS)('an app\'s role and the rows of an add-on — %s', (dialect, available) => {
  let h: Harness;
  afterEach(async () => {
    if (available) await h?.close();
  });
  const stops = { read: true, create: true, update: true, delete: true, rowLimit: { read: own, update: own, delete: own } };
  const update = (body: Doc = {}) => h.inject({ method: 'POST', url: `/add-ons/${ADD_ON}/update`, payload: body });

  it.skipIf(!available)('the app first, or the add-on first: the same grant, for the role and its copy', async () => {
    h = await addOnHarness(dialect);
    await addShop(h);
    await addAddOn(h, release('1.0.0', {}));
    expect(await heldOf(h, 'shop-courier', 'stops')).toEqual(stops);
    expect(await heldOf(h, 'shop-night', 'stops')).toEqual(stops);
    expect(await heldOf(h, 'shop-courier', 'shifts')).toMatchObject({ read: true, update: true, rowLimit: { read: { reach: 'own', unowned: true }, update: [{ reach: 'own' }, { reach: 'own', unowned: true, while: { column: 'state', in: ['open'] } }] } });
    // Switched off, nothing is held; on again, what was held, limit and all.
    expect((await h.inject({ method: 'PATCH', url: `/add-ons/${ADD_ON}`, payload: { attachedTo: 'shop', enabled: false } })).statusCode).toBeLessThan(300);
    expect(await heldOf(h, 'shop-courier', 'stops')).toBeNull();
    expect((await h.inject({ method: 'PATCH', url: `/add-ons/${ADD_ON}`, payload: { attachedTo: 'shop', enabled: true } })).statusCode).toBeLessThan(300);
    expect(await heldOf(h, 'shop-courier', 'stops')).toEqual(stops);
    await h.close();

    h = await addOnHarness(dialect);
    await addAddOn(h, release('1.0.0', {}), []);
    await addShop(h);
    expect((await h.inject({ method: 'POST', url: `/add-ons/${ADD_ON}/attachments`, payload: { app: 'shop' } })).statusCode).toBeLessThan(300);
    expect(await heldOf(h, 'shop-courier', 'stops')).toEqual(stops);
    expect(await heldOf(h, 'shop-night', 'stops')).toEqual(stops);
  });

  it.skipIf(!available)('an add-on that does not say whose the rows are gives none, and says why; once it says so, more is asked for', async () => {
    h = await addOnHarness(dialect);
    await addShop(h);
    const mute = release('1.0.0', { stops: { belongs: null }, proofs: { belongs: null } });
    await h.stageAddOn(mute);
    const added = await h.inject({ method: 'POST', url: '/add-ons', payload: { key: ADD_ON, version: '1.0.0', attachTo: ['shop'] } });
    expect(added.statusCode, added.body).toBe(200);
    const said = (added.json() as { publicAccessByApp: { shop: { roleTables: Doc[] } } }).publicAccessByApp.shop.roleTables;
    expect(said.find((entry) => entry['role'] === 'courier' && entry['table'] === 'stops')).toMatchObject({ actions: [], skipped: 'no-people' });
    expect(await heldOf(h, 'shop-courier', 'stops')).toBeNull();
    expect(await heldOf(h, 'shop-courier', 'runs')).toEqual({ read: true, rowLimit: { read: own } });

    await h.stageAddOn(release('1.0.1', {}));
    const refused = await update();
    expect(refused.statusCode, refused.body).toBe(422);
    expect(refused.json()).toMatchObject({ error: { details: { reason: 'ROLE_TABLES_WIDER' } } });
    expect(await heldOf(h, 'shop-courier', 'stops')).toBeNull();
    const allowed = await update({ roleTables: true });
    expect(allowed.statusCode, allowed.body).toBe(200);
    expect(await heldOf(h, 'shop-courier', 'stops')).toEqual(stops);

    // A release that stops saying it takes the grant away: never the whole table instead.
    await h.stageAddOn(release('1.0.2', { stops: { belongs: null }, proofs: { belongs: null } }));
    const dropped = await update();
    expect(dropped.statusCode, dropped.body).toBe(200);
    expect(await heldOf(h, 'shop-courier', 'stops')).toBeNull();
  });

  it.skipIf(!available)('a release that names more people to a row asks first, though no action and no column is new', async () => {
    h = await addOnHarness(dialect);
    await addShop(h);
    await addAddOn(h, release('1.0.0', {}));
    await h.stageAddOn(release('1.0.1', { runs: { belongs: [{ column: 'driver_id' }, { column: 'planned_by' }] } }));
    const refused = await update();
    expect(refused.statusCode, refused.body).toBe(422);
    const { details } = (refused.json() as { error: { details: { reason: string; roleTables: { table: string; wider: Doc }[] } } }).error;
    expect(details.reason).toBe('ROLE_TABLES_WIDER');
    expect(details.roleTables.map((entry) => entry.table)).toContain('runs');
    for (const entry of details.roleTables) expect(entry.wider).toEqual({ actions: [], columns: ['(rows)'] });
    const allowed = await update({ roleTables: true });
    expect(allowed.statusCode, allowed.body).toBe(200);
  });

  it.skipIf(!available)('where a row says which app it is of, the role is held to that and to whose it is', async () => {
    h = await addOnHarness(dialect);
    await addShop(h);
    const doc = release('1.0.0', { stops: { appGrants: { actions: ['read', 'update'], writable: ['state'], appColumn: 'app' } } });
    const stopsTable = (doc['requiredSchema'] as { tables: { ref?: string; columns: Doc[] }[] }).tables.find((table) => table.ref === 'stops')!;
    stopsTable.columns.push({ ref: 'app', type: 'text', maxLength: 64, default: '' });
    await addAddOn(h, doc);
    const held = await heldOf(h, 'shop-courier', 'stops');
    const limit = { reach: 'own', while: { column: 'app', in: ['shop'] } };
    expect(held).toMatchObject({ read: true, update: true, rowLimit: { read: limit, update: limit } });
    expect(held).not.toHaveProperty('delete');
  });
});
