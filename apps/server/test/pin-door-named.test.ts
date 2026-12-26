// SPDX-License-Identifier: MIT
/**
 * THE TAPS READ ONLY BY A ROLE THAT NAMES THEM, on SQLite, PostgreSQL and
 * MySQL: a tablet makes a row of such a table and shows nothing of it, so
 * when somebody came and went stays closed to a role given every table.
 */
import { PIN_DOORS_FLOOR } from '@adminium/manifest';
import { rolesRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { LEGS } from './invoicing-install.helpers.js';
import { permissionsOf, pinWorld, rota, rotaTable, type PinWorld } from './pin-door.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: PIN_DOORS_FLOOR }));
vi.setConfig({ testTimeout: 120_000 });

describe.each(LEGS)('a PIN door that writes into a closed table — %s', (dialect, available) => {
  let w: PinWorld;
  const test = it.skipIf(!available);

  beforeAll(async () => {
    if (!available) return;
    w = await pinWorld(
      dialect,
      rota((doc) => {
        doc['requiredSchema'].tables.find((table: { ref: string }) => table.ref === 'taps').access = 'named';
      }),
    );
    const roles = rolesRepo(w.h.meta);
    const every = await roles.create({ slug: 'every-table', name: 'Every table' });
    await permissionsOf(w.h).grant(every.id, 'table', '*/*', { read: true, create: false, update: false, delete: false, export: false, import: false });
    await roles.assignToUser(w.people.will, every.id);
  }, 240_000);
  afterAll(async () => {
    if (available) await w?.close();
  });

  test('takes a press, once', async () => {
    const { token } = await w.tablet('Door');
    await w.pinFor(token, 1, '2580');
    expect(await w.press(token, 1, '2580', 'in')).toMatchObject({ state: 'done' });
    expect((await w.taps()).map((tap) => [Number(tap['member_id']), tap['kind'], tap['device']])).toEqual([[1, 'in', 'Door']]);
  });

  test('is read by the role that names it, and by none that was given every table', async () => {
    const rows = async (who: 'boss' | 'will', ref: string) => (await w.staff(who, 'GET', `data/${w.h.connectionId}/${await rotaTable(w.h, ref)}`)).statusCode;
    expect([await rows('will', 'shifts'), await rows('will', 'taps'), await rows('boss', 'taps')]).toEqual([200, 403, 200]);
  });
});
