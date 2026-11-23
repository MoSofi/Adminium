// SPDX-License-Identifier: AGPL-3.0-only
/**
 * NO WAY ROUND THE READ LOG. Every route that can read without the row test
 * says why a logged row does not leave it, and only the named files may open
 * the wall. Then the doors a person would try, on the real server: each answers
 * nothing of a logged table. SQLite: the rule is the same on every engine, and
 * the wall itself is proved on all three in `read-log-wall.test.ts`.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { overridesRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { READ_LOG_COVERAGE, READ_LOG_DOOR_FILES } from '../src/rbac/read-log-coverage.js';
import { ROW_COVERAGE } from '../src/rbac/row-coverage-table.js';
import { world, type World } from './row-limit-world.js';

const SRC = fileURLToPath(new URL('../src', import.meta.url));
const canSkipTheTest = (mark: (typeof ROW_COVERAGE)[string]): boolean => mark.kind === 'rows' && mark.rules.some((rule) => rule === 'system' || rule === 'all' || rule === 'own');

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sources(path) : path.endsWith('.ts') ? [path] : [];
  });
}

describe('the read log\'s coverage', () => {
  const needed = Object.entries(ROW_COVERAGE).filter(([, mark]) => canSkipTheTest(mark)).map(([key]) => key);

  it('has a line for every route that can read without the row test', () => {
    expect(needed.length).toBeGreaterThan(100);
    expect(needed.filter((key) => READ_LOG_COVERAGE[key] === undefined)).toEqual([]);
  });

  it('names no route that is gone, or that the row test already binds', () => {
    expect(Object.keys(READ_LOG_COVERAGE).filter((key) => !needed.includes(key))).toEqual([]);
  });

  it('gives a reason for every line', () => {
    expect(Object.entries(READ_LOG_COVERAGE).filter(([, mark]) => mark.why.trim().length < 12).map(([key]) => key)).toEqual([]);
  });

  it('lets only the named files open the wall', () => {
    const callers = sources(SRC)
      .filter((path) => /\bthroughLoggedDoor\(/.test(readFileSync(path, 'utf8')))
      .map((path) => relative(SRC, path).replaceAll('\\', '/'))
      .sort();
    expect(callers).toEqual([...READ_LOG_DOOR_FILES].sort());
  });
});

describe('the doors a person would try', () => {
  let w: World;
  let cookie: string;
  const get = (url: string) => w.app.inject({ method: 'GET', url: `/api/v1/${url}`, headers: { cookie } });
  const table = (): string => encodeURIComponent(w.id('followups'));

  beforeAll(async () => {
    w = await world('sqlite');
    const overrides = overridesRepo(w.meta);
    await overrides.create({ connectionId: w.connectionId, op: 'table.access', tableName: w.id('followups'), value: { access: 'named' }, origin: 'user' });
    await overrides.create({ connectionId: w.connectionId, op: 'table.readLog', tableName: w.id('followups'), value: { subject: 'deal_id' }, origin: 'user' });
    await w.run(`UPDATE followups SET note = 'SECRET-NOTE' WHERE id = 1`);
    await w.role('keeper', { followups: { actions: ['read', 'update'] }, deals: { actions: ['read'] } });
    await w.page('followups', ['keeper']);
    await w.give('dana', 'keeper');
    cookie = (await w.signIn('dana')).cookie;
  }, 120_000);
  afterAll(async () => {
    await w?.close();
  });

  it('shows nothing in search', async () => {
    const res = await get(`search?q=SECRET-NOTE&connectionId=${w.connectionId}`);
    expect(res.body).not.toContain('SECRET-NOTE');
  });

  it('shows no history of a row', async () => {
    expect((await get(`data/${w.connectionId}/${table()}/1/history`)).statusCode).toBe(404);
  });

  it('shows no references from a row', async () => {
    expect((await get(`data/${w.connectionId}/${table()}/1/references`)).statusCode).toBe(404);
  });

  it('counts none of its rows on the row they link to', async () => {
    const res = await get(`data/${w.connectionId}/${encodeURIComponent(w.id('deals'))}/1/references`);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.body).not.toContain('SECRET-NOTE');
    const counted = (JSON.parse(res.body) as { data?: { table?: string; count?: number }[] }).data ?? [];
    expect(counted.filter((one) => one.table === w.id('followups') && (one.count ?? 0) > 0)).toEqual([]);
  });

  it('refuses a calendar over it', async () => {
    const res = await get(`data/${w.connectionId}/${table()}/availability?column=note&from=2026-01-01&to=2026-01-02`);
    expect([403, 422]).toContain(res.statusCode);
    expect(res.body).not.toContain('SECRET-NOTE');
  });
});
