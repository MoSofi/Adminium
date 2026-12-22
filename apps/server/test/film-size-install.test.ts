// SPDX-License-Identifier: MIT
/**
 * An app whose film column takes files of 2 GiB, installed by the real
 * installer on SQLite, Postgres and MySQL: what the manifest may say of a
 * file's size, the store of rules keeps too.
 */
import { FILE_COLUMN_MAX_BYTES, FILE_COLUMN_MEDIA_MAX_BYTES, MEDIA_LARGE_FLOOR, MEDIA_PLAY_KINDS } from '@adminium/manifest';
import { overridePatchSchema, overridesRepo } from '@adminium/meta';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.11' }));

const id = { ref: 'id', type: 'int', role: 'pk' };
const en = (text: string) => ({ 'en-US': text });

function films(): Record<string, unknown> {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'films',
    name: 'Films',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'MIT',
    description: { key: 'mft.films.desc', fallback: 'Films.' },
    categories: ['commerce'],
    compatibility: { minAdminiumVersion: MEDIA_LARGE_FLOOR, engines: ['postgres', 'mysql', 'sqlite'] },
    navGroups: [{ key: 'films', label: en('Films'), order: 1 }],
    requiredSchema: {
      prefixed: true,
      tables: [
        {
          ref: 'films',
          columns: [id, { ref: 'title', type: 'text', maxLength: 120 }, { ref: 'film', type: 'text', maxLength: 64, nullable: true, rules: { file: { accept: ['mp4', 'webm'], maxBytes: FILE_COLUMN_MEDIA_MAX_BYTES } } }],
        },
      ],
    },
    roles: [],
    pages: [{ ref: 'films-films', template: 'page-crud', title: { key: 't.films', fallback: 'Films' }, nav: { group: 'films', icon: 'list', order: 1 }, bindings: { rows: 'films' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  };
}

describe('the most a file column may take', () => {
  const kept = (maxBytes: number, upload?: number, accept: readonly string[] = ['mp4']) =>
    overridePatchSchema.safeParse({ op: 'column.file', value: { accept, maxBytes, ...(upload === undefined ? {} : { upload: { kinds: ['mp4'], maxBytes: upload } }) } }).success;

  it('is the same for the manifest and the store of rules', () => {
    expect([kept(FILE_COLUMN_MEDIA_MAX_BYTES), kept(FILE_COLUMN_MEDIA_MAX_BYTES + 1)]).toEqual([true, false]);
    // What a guest uploads stays within the smaller one.
    expect([kept(FILE_COLUMN_MEDIA_MAX_BYTES, FILE_COLUMN_MAX_BYTES), kept(FILE_COLUMN_MEDIA_MAX_BYTES, FILE_COLUMN_MAX_BYTES + 1)]).toEqual([true, false]);
  });

  it('is the smaller one in the store too, where the column takes anything but films and recordings', () => {
    for (const kind of MEDIA_PLAY_KINDS) expect(kept(FILE_COLUMN_MEDIA_MAX_BYTES, undefined, [kind]), kind).toBe(true);
    for (const accept of [['jpeg'], ['mp4', 'jpeg'], ['pdf'], ['mp4', 'vtt']]) {
      expect(kept(FILE_COLUMN_MAX_BYTES + 1, undefined, accept), accept.join()).toBe(false);
      expect(kept(FILE_COLUMN_MAX_BYTES, undefined, accept), accept.join()).toBe(true);
    }
  });
});

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`an app with a film column of 2 GiB, on ${dialect}`, () => {
    let s: WholeServer | undefined;
    afterEach(async () => {
      await s?.close();
      s = undefined;
    });

    it('is installed whole, its column’s size kept', async () => {
      s = await wholeServer(dialect, films(), {});
      expect(said(await s.make('owner', 'films', { id: 1, title: 'The first lesson' }))).toBe('ok');
      const file = (await overridesRepo(s.meta).listForConnection(s.connectionId, { status: 'active' })).find((rule) => rule.op === 'column.file');
      expect(file?.value).toMatchObject({ maxBytes: FILE_COLUMN_MEDIA_MAX_BYTES });
    }, 180_000);
  });
}
