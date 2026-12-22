// SPDX-License-Identifier: MIT
/**
 * Whose a row of an add-on's table is: the add-on says it as an app does
 * (`belongs`, a staff column), its own roles are held by it, and an app's
 * role may ask for the person's own rows of it. The app's manifest cannot see
 * the add-on, so what the reach names is judged when the two meet
 * (`addOnRoleTableHold`): a grant whose limit cannot hold is left out whole.
 */
import { describe, expect, it } from 'vitest';

import { ADD_ON_ROWS_FLOOR, addOnReachWider, addOnRoleTableHold, installFloorWords, isAddOnManifest, validateManifest, WORD_FLOORS, type AddOnManifest, type RoleAddOnTable } from '../src/index.js';
import { deliveries } from './deliveries-fixture.js';

type Doc = Record<string, unknown>;

const messages = (doc: Doc): string[] => {
  const result = validateManifest(doc);
  return result.ok ? [] : result.issues.map((issue) => `${issue.path}: ${issue.message}`);
};
const parsed = (doc: Doc): AddOnManifest => {
  const result = validateManifest(doc);
  if (!result.ok || !isAddOnManifest(result.manifest)) throw new Error(JSON.stringify(result));
  return result.manifest;
};
const own = { reach: 'own' as const };
type Rows = NonNullable<NonNullable<RoleAddOnTable['limit']>['rows']>;
const grant = (table: string, rows: Rows, actions: RoleAddOnTable['actions'] = ['read']): RoleAddOnTable => ({ addOn: 'deliveries', table, actions, limit: { rows } });

describe('an add-on says whose its rows are', () => {
  it('with a staff column, a parent, a person’s row, and holds its own roles by it', () => {
    expect(messages(deliveries())).toEqual([]);
  });

  it('is a word of its own, found where it is written', () => {
    const words = installFloorWords(deliveries()).filter((found) => found.word === 'addOn.belongs').map((found) => found.path);
    expect(words).toContain('requiredSchema.tables.0.belongs');
    expect(words).toContain('requiredSchema.tables.0.columns.2.rules.staff');
    expect(WORD_FLOORS['addOn.belongs']).toBe(ADD_ON_ROWS_FLOOR);
    expect(messages(deliveries({}, { compatibility: { minAdminiumVersion: '0.4.9' } })).some((message) => message.includes('"addOn.belongs" is read by Adminium 0.4.10 and later'))).toBe(true);
    // An app that says it needs nothing new for it.
    expect(installFloorWords({ ...deliveries(), kind: 'app' }).some((found) => found.word === 'addOn.belongs')).toBe(false);
  });

  it('is told what is wrong with it as an app is', () => {
    expect(messages(deliveries({ stops: { belongs: [{ via: 'state' }] } })).length).toBeGreaterThan(0);
    expect(messages(deliveries({ runs: { belongs: [{ column: 'day' }] } }))).toContain('requiredSchema.tables.0.belongs.0.column: "runs.day" does not hold a staff member: mark it (rules.staff), or say which column of the row it links to does (person)');
    expect(messages(deliveries({ zones: { belongs: [{ via: 'run_id' }] } })).length).toBeGreaterThan(0);
  });

  it('may not hold a role to rows of a table that names nobody', () => {
    const role = { key: 'driver', name: 'Driver', permissions: ['table:@zones:read'], limits: { zones: { rows: { read: own } } } };
    expect(messages(deliveries({}, { roles: [role] }))).toContain('roles.0.limits.zones.rows.read.reach: "zones" does not say how people belong to its rows: give the table "belongs"');
  });

  it('still seals no table and logs no read of one', () => {
    const said = messages(deliveries({ runs: { private: true } }));
    expect(said).toContain('requiredSchema.tables.0.private: "private" is not read on an add-on\'s table yet');
  });
});

describe('an app’s role held to the person’s rows of an add-on’s table', () => {
  const app = (rows: unknown, actions = ['read'], floor = ADD_ON_ROWS_FLOOR): Doc => ({
    kind: 'app',
    manifestVersion: 1,
    key: 'shop',
    name: 'Shop',
    version: '1.0.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'd', fallback: 'A shop.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: floor },
    addOns: { suggests: [{ key: 'deliveries', range: '*', reason: { 'en-US': 'Brings orders.' } }] },
    requiredSchema: { tables: [{ ref: 'orders', columns: [{ ref: 'id', type: 'int', role: 'pk' }] }] },
    pages: [{ ref: 'shop-orders', template: 'page-crud', title: { key: 't', fallback: 'Orders' }, nav: { group: 'library', icon: 'list', order: 1 }, bindings: { rows: 'orders' } }],
    roles: [{ key: 'courier', name: 'Courier', permissions: ['table:@orders:read'], tables: [{ addOn: 'deliveries', table: 'stops', actions, limit: { rows } }] }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
  });

  it('takes own, team, unowned, by, notBy, and several at once', () => {
    expect(messages(app({ read: own }))).toEqual([]);
    expect(messages(app({ read: { reach: 'team', unowned: true } }))).toEqual([]);
    expect(messages(app({ read: [own, { reach: 'all', while: { column: 'state', in: ['done'] } }], update: { reach: 'own', by: 'driver_id', notBy: 'planned_by' } }, ['read', 'update']))).toEqual([]);
  });

  it('is a word of its own, and only where people are asked for', () => {
    const at = (doc: Doc) => installFloorWords(doc).filter((found) => found.word === 'roles.tables.own').map((found) => found.path);
    expect(at(app({ read: own }))).toEqual(['roles.0.tables.0.limit.rows.read']);
    expect(at(app({ update: { reach: 'all', notBy: 'planned_by' } }, ['update']))).toEqual(['roles.0.tables.0.limit.rows.update']);
    expect(at(app({ read: { reach: 'all', while: { column: 'state', in: ['done'] } } }))).toEqual([]);
    expect(at(app({ read: { reach: 'own', host: { table: 'orders', column: 'id' } } }))).toEqual([]);
    expect(messages(app({ read: own }, ['read'], '0.4.9')).some((message) => message.includes('"roles.tables.own" is read by Adminium 0.4.10'))).toBe(true);
  });

  it('names no link and no listing inside the add-on', () => {
    for (const [key, reach] of [
      ['via', { reach: 'own', via: 'run_id', by: 'driver_id' }],
      ['notThrough', { reach: 'own', notThrough: 'helpers' }],
      ['listedWhile', { reach: 'own', listedWhile: { table: 'helpers', column: 'kind', in: ['x'] } }],
    ] as const) {
      expect(messages(app({ update: reach }, ['update'])), key).toContain(`roles.0.tables.0.limit.rows.update.${key}: "${key}" names a link or a listing inside the add-on, which only the add-on's own roles are limited by: use "reach", "unowned", "while", "by" or "notBy", or reach the rows through the app's own ("host")`);
    }
    expect(messages(app({ read: { reach: 'own', notBy: 'planned_by' } }))).toContain('roles.0.tables.0.limit.rows.read.notBy: `notBy` holds a change (update or delete): a person still reads the rows that name them');
  });
});

describe('what the grant comes to against the add-on', () => {
  const addOn = parsed(deliveries());
  const out = (skipped: string, actions = ['read']) => ({ actions: [], narrowed: { actions }, skipped });

  it('is written with its reach where the table says whose its rows are', () => {
    expect(addOnRoleTableHold(grant('stops', { read: own }), addOn)).toEqual({ actions: ['read'], limit: { rows: { read: own } } });
    expect(addOnRoleTableHold(grant('runs', { read: { reach: 'team', by: 'driver_id' } }), addOn)).toMatchObject({ actions: ['read'], limit: { rows: { read: { reach: 'team', by: 'driver_id' } } } });
    // The person of the row one of its links names.
    expect(addOnRoleTableHold(grant('stops', { update: { reach: 'own', notBy: 'run_id.planned_by' } }, ['update']), addOn)).toMatchObject({ actions: ['update'] });
  });

  it('is left out whole where the table names nobody, or the column holds no person: never given without its limit', () => {
    expect(addOnRoleTableHold(grant('zones', { read: own }), addOn)).toEqual(out('no-people'));
    expect(addOnRoleTableHold(grant('zones', { read: [{ reach: 'all', while: { column: 'name', in: ['North'] } }, own] }), addOn)).toEqual(out('no-people'));
    expect(addOnRoleTableHold(grant('runs', { read: { reach: 'own', by: 'day' } }), addOn)).toEqual(out('no-people'));
    expect(addOnRoleTableHold(grant('runs', { read: { reach: 'own', by: 'owner_id' } }), addOn)).toEqual(out('unknown-column'));
    expect(addOnRoleTableHold(grant('stops', { update: { reach: 'own', notBy: 'run_id.day' } }, ['update']), addOn)).toEqual(out('no-people', ['update']));
    // One action's reach that cannot hold leaves out the others too: the entry is one thing.
    expect(addOnRoleTableHold(grant('zones', { update: own }, ['read', 'update']), addOn)).toEqual(out('no-people', ['read', 'update']));
  });

  it('is left out where a person’s column it names is kept from apps', () => {
    const grants = (readable: string[]) => parsed(deliveries({ runs: { appGrants: { actions: ['read'], readable } } }));
    const asked = grant('runs', { read: { reach: 'own', by: 'planned_by' } });
    expect(addOnRoleTableHold(asked, grants(['id', 'day']))).toEqual(out('ceiling'));
    expect(addOnRoleTableHold(asked, grants(['id', 'day', 'planned_by']))).toMatchObject({ actions: ['read'] });
    // Whose a row is, is the add-on's to say, whatever columns it shows.
    expect(addOnRoleTableHold(grant('runs', { read: own }), grants(['id', 'day']))).toMatchObject({ actions: ['read'], limit: { readable: ['id', 'day'], rows: { read: own } } });
  });
});

describe('a new version of the add-on', () => {
  const before = parsed(deliveries());
  const helpers = { columns: [...(deliveries()['requiredSchema'] as { tables: { columns: Doc[] }[] }).tables[0]!.columns, { ref: 'helper_id', type: 'text', maxLength: 36, nullable: true, rules: { staff: true } }] };
  const after = parsed(deliveries({ runs: { ...helpers, belongs: [{ column: 'driver_id' }, { column: 'helper_id' }] } }));

  it('reaches more rows when it names more people, on the table or on one it hangs off', () => {
    expect(addOnReachWider(grant('runs', { read: own }), before, after)).toBe(true);
    expect(addOnReachWider(grant('proofs', { read: own }), before, after)).toBe(true);
    // Fewer people, or the same.
    expect(addOnReachWider(grant('runs', { read: own }), after, before)).toBe(false);
    expect(addOnReachWider(grant('runs', { read: own }), before, before)).toBe(false);
    // A table that names other people, and a grant that asks for none.
    expect(addOnReachWider(grant('shifts', { read: own }), before, after)).toBe(false);
    expect(addOnReachWider(grant('runs', { read: { reach: 'all', while: { column: 'day', in: ['2026-01-01'] } } }), before, after)).toBe(false);
  });
});
