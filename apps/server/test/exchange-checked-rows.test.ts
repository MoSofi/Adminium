// SPDX-License-Identifier: MIT
/**
 * A value handed over by another row's move, where an add-on checks what the
 * row holds: the add-on cannot be asked inside another row's write, so the
 * move is refused and neither row changes. A value the add-on does not check
 * is handed over as ever. On every engine.
 */
import { parseDatabaseModel } from '@adminium/engine';
import { permissionsRepo, rolesRepo, snapshotsRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.17' }));

import { matrixRowsFromGrants } from '../src/rbac/permissions.js';
import { addOnHarness, type Harness } from './app-add-ons.helpers.js';
import { ADMIN_PASSWORD, adminPasswordHash, sessionCookie } from './auth-helpers.js';
import { DESIGN_KIT, DESIGN_KIT_FILES, designKitManifest, designShopManifest } from './fixtures/design-kit/index.js';
import { LEGS } from './invoicing-install.helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';

type Doc = Record<string, unknown>;

function shop(): Doc {
  const made = designShopManifest('printing', {}, { check: true });
  const schema = made['requiredSchema'] as { tables: Doc[] };
  const features = schema.tables.find((table) => table['ref'] === 'line_features')!;
  features['columns'] = [...(features['columns'] as Doc[]), { ref: 'packed_by', type: 'text', maxLength: 40, nullable: true }];
  const ask = (ref: string, column: string) => ({
    ref,
    columns: [
      { ref: 'id', type: 'int', role: 'pk' },
      { ref: 'row_id', type: 'fk', references: 'line_features' },
      { ref: 'was', type: 'text', maxLength: 40, nullable: true },
      { ref: 'wants', type: 'text', maxLength: 40, nullable: true },
      { ref: 'state', type: 'enum', enum: ['asked', 'approved'], default: 'asked' },
    ],
    states: { column: 'state', initial: 'asked', moves: { asked: ['approved'] }, effects: [{ on: { to: 'approved' }, hand: { via: 'row_id', column, holds: 'was', gives: 'wants' } }] },
  });
  return { ...made, compatibility: { ...(made['compatibility'] as Doc), minAdminiumVersion: '0.4.17' }, requiredSchema: { ...schema, tables: [...schema.tables, ask('feature_asks', 'feature'), ask('packer_asks', 'packed_by')] } };
}

describe.each(LEGS)('a value handed over on a row an add-on checks — %s', (dialect, available) => {
  let h: Harness;
  let served: Served;
  beforeAll(async () => {
    if (!available) return;
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    await h.stageAddOn(designKitManifest({}, { checker: true }), { files: DESIGN_KIT_FILES });
    await h.stageApp(shop());
    const installed = await h.install('printing', '1.0.0', { addOns: [{ key: DESIGN_KIT, version: '1.0.0' }], publicAccess: true });
    expect(installed.statusCode, installed.body).toBe(200);
    served = await servePublic(h as never, (installed.json() as { publicAccess: { keyId: string } }).publicAccess.keyId, { ADMINIUM_DATA_DIR: h.dataDir });
    await h.rows(`INSERT INTO printing_orders (id, name) VALUES (1, 'Ben')`);
    await h.rows(`INSERT INTO printing_order_lines (id, order_id, qty) VALUES (1, 1, 1)`);
    await h.rows(`INSERT INTO printing_line_features (id, line_id, feature, packed_by) VALUES (1, 1, 'plain', 'Ida')`);
    await h.rows(`INSERT INTO printing_feature_asks (id, row_id, was, wants, state) VALUES (1, 1, 'plain', 'logo', 'asked')`);
    await h.rows(`INSERT INTO printing_packer_asks (id, row_id, was, wants, state) VALUES (1, 1, 'Ida', 'Tom', 'asked')`);
  }, 240_000);
  afterAll(async () => {
    await served?.close();
    await h?.close();
  });

  it.skipIf(!available)('is refused for the value the add-on checks, and goes through for another', async () => {
    const approve = await approver();
    const refused = await approve('printing_feature_asks');
    expect(refused.statusCode, refused.body).toBe(409);
    expect(refused.body).toContain('an add-on checks what it is given');
    expect((await h.rows('SELECT state FROM printing_feature_asks'))[0]).toEqual({ state: 'asked' });
    const done = await approve('printing_packer_asks');
    expect(done.statusCode, done.body).toBe(200);
    expect((await h.rows('SELECT feature, packed_by FROM printing_line_features'))[0]).toEqual({ feature: 'plain', packed_by: 'Tom' });
  });

  /** The desk that approves: it may change every table this moves. */
  async function approver() {
    const model = parseDatabaseModel((await snapshotsRepo(h.meta).latest(h.connectionId))!.schema);
    const idOf = (name: string) => model.tables.find((table) => table.name === name)!.id;
    const user = await usersRepo(h.meta).create({ email: 'desk@shop.test', name: 'desk', passwordHash: await adminPasswordHash() });
    const role = await rolesRepo(h.meta).create({ slug: 'desk-own', name: 'Desk' });
    const grants = ['printing_feature_asks', 'printing_packer_asks', 'printing_line_features'].flatMap((name) => ['read', 'update'].map((action) => `table:${h.connectionId}:${idOf(name)}:${action}`));
    for (const row of matrixRowsFromGrants(grants).rows) await permissionsRepo(h.meta).grant(role.id, row.resourceKind, row.resourceRef, row.actions as never);
    await rolesRepo(h.meta).assignToUser(user.id, role.id);
    const { app } = served.composed;
    const login = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'desk@shop.test', password: ADMIN_PASSWORD } });
    const cookie = sessionCookie(login.headers['set-cookie']);
    return (name: string) => app.inject({ method: 'PATCH', url: `/api/v1/data/${h.connectionId}/${idOf(name)}/1`, headers: { cookie }, payload: { values: { state: 'approved' } } });
  }
});
