// SPDX-License-Identifier: MIT
/**
 * A SITE'S LISTS THAT CAN'T BE OPENED, said by the checks before anyone
 * installs them (`siteAccessIssues`). Found on a template: its list was
 * ordered by a column its entry did not show. The check passed, the install
 * succeeded, and every list of the site answered "not available". The checks
 * now compile the lists with the very step the site door runs, so whatever
 * the door would refuse is said, with its table, its column and its place.
 */
import { SITE_KEY_FLOOR, type Manifest } from '@adminium/manifest';
import { describe, expect, it } from 'vitest';

import { compileSiteEntries, siteAccessIssues, siteFormsUnfit } from '../src/sites/scope.js';

const PROJECTS = { table: 'projects', key: 'site', methods: ['GET'], select: ['id', 'name', 'year'] };

/** An app opening its projects (and what else is given) to its site, as a manifest that was read. */
function app(publicAccess: unknown[], floor: string = SITE_KEY_FLOOR): Manifest {
  return {
    kind: 'app',
    key: 'studio',
    publisher: { id: 'local', name: 'Ana' },
    compatibility: { minAdminiumVersion: floor },
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'projects', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'name', type: 'text' }, { ref: 'year', type: 'int' }, { ref: 'rank', type: 'int' }] },
        { ref: 'notes', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'body', type: 'text' }] },
      ],
    },
    publicAccess,
  } as unknown as Manifest;
}

describe('the lists of a site, compiled by the checks', () => {
  it('names the table, the column and the place of an order by a column the list does not show', () => {
    const pages = { defaultLimit: 20, maxLimit: 50, order: 'rank.asc' };
    expect(siteAccessIssues(app([{ table: 'notes', key: 'site', methods: ['GET'], select: ['id', 'body'] }, { ...PROJECTS, pagination: pages }]))).toEqual([
      {
        path: ['publicAccess', 1, 'pagination', 'order'],
        message: 'the site could show none of its lists: table "projects", column "rank": ref "projects" orders by "rank", which it does not expose. Add "rank" to the entry\'s select, or take it out here.',
      },
    ]);
    expect(siteAccessIssues(app([{ ...PROJECTS, select: [...PROJECTS.select, 'rank'], pagination: pages }]))).toEqual([]);
  });

  it('says every other reason the compile step gives, each at its part of the entry', () => {
    const placesOf = (entry: Record<string, unknown>) => siteAccessIssues(app([{ ...PROJECTS, ...entry }])).map((issue) => issue.path.join('.'));
    expect(placesOf({ filterable: ['rank'] })).toEqual(['publicAccess.0.filterable']);
    expect(placesOf({ searchable: ['rank'] })).toEqual(['publicAccess.0.searchable']);
    expect(placesOf({ orderable: ['rank'] })).toEqual(['publicAccess.0.orderable']);
    expect(placesOf({ select: ['id', 'gone'] })).toEqual(['publicAccess.0.select']);
    expect(placesOf({ filters: [{ column: 'gone', op: 'eq', value: 1 }] })).toEqual(['publicAccess.0.filters']);
    expect(placesOf({ pagination: { defaultLimit: 60, maxLimit: 50 } })).toEqual(['publicAccess.0.pagination']);
    // A shape the scope does not take: said of the entry it is in.
    const shape = siteAccessIssues(app([PROJECTS, { table: 'notes', key: 'site', methods: ['GET'], select: ['id'], pagination: { defaultLimit: 1, maxLimit: 1_000_000 } }]));
    expect(shape.length).toBeGreaterThan(0);
    for (const issue of shape) {
      expect(issue.path).toEqual(['publicAccess', 1]);
      expect(issue.message).toContain('table "notes"');
    }
  });

  it('leaves alone what no site reads: other keys, a table not declared, an app of an older floor', () => {
    const bad = { ...PROJECTS, pagination: { defaultLimit: 20, maxLimit: 50, order: 'rank.asc' } };
    expect(siteAccessIssues(app([]))).toEqual([]);
    expect(siteAccessIssues(app([{ ...bad, key: 'customer' }]))).toEqual([]);
    expect(siteAccessIssues(app([{ ...bad, table: 'elsewhere' }]))).toEqual([]);
    expect(siteAccessIssues(app([bad], '0.3.94'))).toEqual([]);
  });

  it('is the step the site door runs: what it lets through compiles, on UTC when the connection has no zone', () => {
    const manifest = app([PROJECTS]);
    const opened = [{ entry: manifest.publicAccess![0]!, tableId: 'main.studio_projects', primaryKey: ['id'], resolved: null }];
    const columns = () => new Set(['id', 'name', 'year', 'rank']);
    expect(compileSiteEntries(manifest, opened, columns).timezone).toBe('UTC');
    const compiled = compileSiteEntries(manifest, opened, columns, { timezone: 'Europe/Rome' });
    expect(compiled.timezone).toBe('Europe/Rome');
    expect(compiled.byRef.get('projects')?.expose).toEqual(['id', 'name', 'year']);
  });
});

describe('the forms entries no site form may write through', () => {
  const FORM = { table: 'notes', key: 'forms', methods: ['POST'], writable: ['body'], anonymous: { perIpHour: 5, perValue: { columns: ['body'], n: 2 }, plainText: ['body'] } };
  it('are named with why', () => {
    expect(siteFormsUnfit(app([FORM]))).toEqual(new Map());
    expect(siteFormsUnfit(app([{ ...FORM, anonymous: { perValue: FORM.anonymous.perValue, plainText: ['body'] } }]))).toEqual(new Map([['notes', 'no anonymous.perIpHour']]));
    expect(siteFormsUnfit(app([{ ...FORM, anonymous: {} }], '0.3.94'))).toEqual(new Map());
  });
});
