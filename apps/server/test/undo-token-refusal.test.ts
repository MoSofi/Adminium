// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A REFUSED UNDO KEEPS ITS TOKEN, against the whole server on SQLite, Postgres
 * and MySQL, and once with the meta store on each engine:
 *
 *  - somebody else holding the token is refused, and the person who made the
 *    change can still undo it after;
 *  - the person who made it, having lost the permission, is refused and the
 *    token is still there when the permission comes back;
 *  - a token is still used once: a second undo, or two at the same moment,
 *    lets one through.
 */
import { rolesRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { LEGS, said, wholeServer, type Reply, type WholeServer } from './whole-server.helpers.js';

function notesApp(): Record<string, unknown> {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'notes',
    name: 'Notes',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'AGPL-3.0-only',
    description: { key: 'd', fallback: 'Notes.' },
    categories: ['crm'],
    compatibility: { minAdminiumVersion: '0.3.38', engines: ['postgres', 'mysql', 'sqlite'] },
    requiredSchema: {
      prefixed: true,
      tables: [{ ref: 'notes', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'title', type: 'text', maxLength: 80 }] }],
    },
    roles: [{ key: 'writer', name: 'Writer', permissions: ['table:@notes:read', 'table:@notes:create', 'table:@notes:update', 'table:@notes:delete'] }],
    pages: [{ ref: 'notes-list', template: 'page-crud', title: { key: 't', fallback: 'Notes' }, nav: { group: 'crm', icon: 'home', order: 1 }, bindings: { rows: 'notes' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
  };
}

const PEOPLE = { ann: ['writer'], bob: ['writer'], cat: ['writer'] } as const;

/** The checks, on whichever server: each a fresh row of its own. */
function undoChecks(server: () => WholeServer): void {
  let next = 0;
  const undo = (who: string, token: string): Promise<Reply> => server().send(who, 'POST', `/api/v1/data/undo/${token}`, {});
  const title = async (id: number): Promise<string> => String((await server().rows(`SELECT title FROM ${server().t('notes')} WHERE id = ${String(id)}`))[0]?.['title']);
  /** A note made by `who`, then renamed by them: the rename's token. */
  const renamed = async (who: string): Promise<{ id: number; token: string }> => {
    next += 1;
    const made = await server().make(who, 'notes', { id: next, title: 'First' });
    expect(made.statusCode, made.body).toBeLessThan(300);
    const changed = await server().change(who, 'notes', next, { title: 'Second' });
    expect(changed.statusCode, changed.body).toBe(200);
    return { id: next, token: (changed.json() as { undoToken: string }).undoToken };
  };

  it('refuses somebody else, and the person who made the change can still undo it', async () => {
    const { id, token } = await renamed('ann');
    expect(said(await undo('bob', token))).toBe('403 FORBIDDEN');
    expect(await title(id)).toBe('Second');
    expect(said(await undo('ann', token))).toBe('ok');
    expect(await title(id)).toBe('First');
    expect(said(await undo('ann', token))).toBe('404 NOT_FOUND');
  });

  it('refuses a person who lost the permission, and does not spend the token', async () => {
    const { id, token } = await renamed('cat');
    const roles = rolesRepo(server().meta);
    const writer = (await roles.findBySlug('notes-writer'))!;
    await roles.removeFromUser(server().ids['cat']!, writer.id);
    try {
      expect(said(await undo('cat', token))).toBe('403 TABLE_FORBIDDEN');
    } finally {
      await roles.assignToUser(server().ids['cat']!, writer.id);
    }
    expect(await title(id)).toBe('Second');
    expect(said(await undo('cat', token))).toBe('ok');
    expect(await title(id)).toBe('First');
  });

  it('lets one of two undos at the same moment through', async () => {
    const { id, token } = await renamed('ann');
    const both = await Promise.all([undo('ann', token), undo('ann', token)]);
    expect(both.map(said).sort()).toEqual(['404 NOT_FOUND', 'ok']);
    expect(await title(id)).toBe('First');
  });
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a refused undo keeps its token [${dialect}]`, () => {
    let s: WholeServer;
    beforeAll(async () => {
      s = await wholeServer(dialect, notesApp(), { people: PEOPLE });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });
    undoChecks(() => s);
  });
}

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`a refused undo keeps its token, meta store on ${engine.name}`, () => {
    let handle: MetaHandle;
    let s: WholeServer;
    beforeAll(async () => {
      handle = await engine.make();
      s = await wholeServer('sqlite', notesApp(), { meta: handle.meta, people: PEOPLE });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
      await handle?.destroy();
    });
    undoChecks(() => s);
  });
}
