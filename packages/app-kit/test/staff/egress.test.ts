// SPDX-License-Identifier: MIT
/**
 * Where the staff module may send anything, and what it may read.
 *
 * Apps scan their own sources for every `fetch`; once the transport lives
 * here, this is the scan. Every request goes to a path on the page's own
 * origin, through the session; nothing reads a build-time value, the clock
 * for a date, or a remote address.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { createSessionTransport, isSameOriginPath, loadStaffConfig, withInstall } from '../../src/staff/index.js';

const SRC = fileURLToPath(new URL('../../src/staff/', import.meta.url));
const sources = readdirSync(SRC)
  .filter((f) => f.endsWith('.ts'))
  .map((f) => ({ file: f, text: readFileSync(join(SRC, f), 'utf8') }));
/** The code without its comments, so a comment naming a thing does not count as doing it. */
const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('the staff module, read as text', () => {
  it('sends only from the two files that talk to Adminium', () => {
    const senders = sources.filter(({ text }) => /\bfetch\s*\(|\bdoFetch\s*\(|\bsend\s*\(/.test(code(text))).map(({ file }) => file);
    expect(senders.sort()).toEqual(['config.ts', 'session.ts']);
  });

  it('names no remote address, reads no build-time value and takes no date from the clock', () => {
    for (const { file, text } of sources) {
      const body = code(text);
      // `same-origin.invalid` is the base the path check resolves against; `.invalid` never resolves (RFC 2606).
      expect(body.replaceAll('http://same-origin.invalid', ''), file).not.toMatch(/https?:\/\//);
      expect(body, file).not.toMatch(/import\.meta/);
      expect(body, file).not.toMatch(/new Date\(|Date\.now\(/);
      expect(body, file).not.toMatch(/\bwindow\.|\blocation\.|\bdocument\./);
      expect(body, file).not.toMatch(/from '@adminium\//);
      expect(text.startsWith('// SPDX-License-Identifier: MIT\n'), file).toBe(true);
    }
  });
});

describe('every request the staff module makes', () => {
  it('goes to a path on this origin, with the session cookie', async () => {
    const asked: { url: string; credentials: RequestCredentials | undefined }[] = [];
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      asked.push({ url: String(input), credentials: init?.credentials });
      const path = String(input).split('?')[0];
      const body =
        path === '/api/v1/bootstrap'
          ? { data: { csrfToken: 't', systemActions: [] } }
          : path === '/api/v1/connections'
            ? { connections: [{ id: 'c1', timezone: 'UTC' }] }
            : path === '/api/v1/connections/c1/schema'
              ? { model: { tables: [{ id: 'public.t', name: 't', columns: [{ name: 'id' }] }], relations: [] } }
              : { data: [] };
      return new Response(JSON.stringify(body), { status: 200 });
    }) as typeof fetch;

    await loadStaffConfig({ hosted: true, base: '/apps/x/staff/', pathname: '/apps/x/kiln/staff/', fetch: fetchImpl });
    const t = createSessionTransport({ tableOfRef: { t: 't' }, fetchImpl });
    await t.port.config();
    await t.port.assertRefs({ t: ['id'] });
    await t.port.list('t', { limit: 10, offset: 0 });
    await t.get('/api/v1/apps/x/rules');
    await t.mutate('/api/v1/data/c1/t', 'POST', {});
    await t.tableId('t');
    await t.refresh();
    await t.systemActions();
    await withInstall(fetchImpl, 'i1')('/api/v1/files');

    expect(asked.length).toBeGreaterThan(8);
    for (const { url } of asked) expect(isSameOriginPath(url), url).toBe(true);
    for (const { url, credentials } of asked) if (url.startsWith('/api/')) expect(credentials, url).toBe(url === '/api/v1/files' ? undefined : 'same-origin');
  });
});
