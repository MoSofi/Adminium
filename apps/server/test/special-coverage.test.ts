// SPDX-License-Identifier: MIT
/** Every route and file that hands a read-logged row over says what it does with a special one, and only the named files touch special rows beside the wall. */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { READ_LOG_COVERAGE, READ_LOG_DOOR_FILES } from '../src/rbac/read-log-coverage.js';
import { SPECIAL_AT_DOOR_FILES, SPECIAL_AT_LOGGED_ROUTES, SPECIAL_ROW_FILES } from '../src/special/coverage.js';

const SRC = fileURLToPath(new URL('../src', import.meta.url));
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sources(path) : path.endsWith('.ts') ? [path] : [];
  });
}

describe('special rows at the logged doors', () => {
  it('have a line for every route that hands logged rows over, and for no other', () => {
    const logs = Object.entries(READ_LOG_COVERAGE).filter(([, mark]) => mark.kind === 'writes-the-log').map(([key]) => key).sort();
    expect(logs.length).toBeGreaterThan(8);
    expect(Object.keys(SPECIAL_AT_LOGGED_ROUTES).sort()).toEqual(logs);
  });

  it('have a line for every file that may open the wall', () => {
    expect(Object.keys(SPECIAL_AT_DOOR_FILES).sort()).toEqual([...READ_LOG_DOOR_FILES].sort());
    for (const why of [...Object.values(SPECIAL_AT_DOOR_FILES), ...Object.values(SPECIAL_AT_LOGGED_ROUTES)]) expect(why.length).toBeGreaterThan(20);
  });

  it('are touched beside the wall by the named files alone', () => {
    const touching = sources(SRC)
      .filter((path) => /\b(onSpecialRows|insertSpecial|removeSpecialRows|specialRowsWhere|emptySpecialTables)\(/.test(readFileSync(path, 'utf8')))
      .map((path) => relative(SRC, path).replaceAll('\\', '/'))
      .filter((path) => path !== 'archive/create.ts')
      .sort();
    expect(touching).toEqual([...SPECIAL_ROW_FILES].sort());
  });

  it('are asked about by every file that signs an address for a file or hands a film to another service', () => {
    const sending = sources(SRC)
      .map((path) => ({ name: relative(SRC, path).replaceAll('\\', '/'), text: readFileSync(path, 'utf8') }))
      // The store and its drivers make the address; whoever asks them for one is the one to know whose file it is.
      .filter(({ name }) => !name.startsWith('files/') && !name.startsWith('video/'))
      .filter(({ text }) => /\.presign\(|\bvideo\.(createUpload|createFromUrl|playback)\(|\breadVideoPull\(/.test(text.replace(/\s+\.presign/g, '.presign')));
    expect(sending.map(({ name }) => name)).toContain('routes/public/media.ts');
    for (const { name, text } of sending) expect(/\b(staysHere|refuseToSendOut)\(/.test(text), name).toBe(true);
  });
});
