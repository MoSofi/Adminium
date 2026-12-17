// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A published course's outline, read by anyone (plan 92 LA24), over the
 * public API of an app installed by the real installer, on every engine:
 * the modules and lesson titles of a course the course list shows, two steps
 * down, with no session; a draft course's none; a preview lesson's body
 * beside them; and nothing changed through them.
 */
import { WORD_FLOORS } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { installInvoicing, invoicingManifest, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';

// The words install here as they will once the release runs them.
vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.17' }));

const id = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, nullable = false) => ({ ref, type: 'text', maxLength: 200, nullable, rules: { personal: false } });

function manifest(): Record<string, unknown> {
  const doc = invoicingManifest([
    { ref: 'courses', columns: [id, text('title'), { ref: 'state', type: 'enum', enum: ['draft', 'published'], default: 'draft' }] },
    { ref: 'modules', columns: [id, { ref: 'course_id', type: 'fk', references: 'courses' }, text('title')] },
    { ref: 'lessons', columns: [id, { ref: 'module_id', type: 'fk', references: 'modules' }, text('title'), { ref: 'preview', type: 'bool', default: false }, text('body', true)] },
  ]);
  doc['compatibility'] = { minAdminiumVersion: WORD_FLOORS['publicAccess.visibleWith.open'] };
  (doc['pages'] as { bindings: Record<string, string> }[])[0]!.bindings = { rows: 'courses' };
  doc['frontends'] = [
    { side: 'staff', kind: 'spa', entry: 'index.html' },
    { side: 'customer', kind: 'spa', entry: 'index.html' },
  ];
  doc['publicAccess'] = [
    { table: 'courses', methods: ['GET'], select: ['id', 'title'], filters: [{ column: 'state', op: 'eq', value: 'published' }] },
    { table: 'modules', methods: ['GET'], select: ['id', 'course_id', 'title'], visibleWith: { table: 'courses', via: 'course_id' } },
    { table: 'lessons', methods: ['GET'], select: ['id', 'module_id', 'title'], visibleWith: { table: 'modules', via: 'module_id' } },
    { table: 'lessons', methods: ['GET'], select: ['id', 'title', 'body'], filters: [{ column: 'preview', op: 'eq', value: true }], visibleWith: { table: 'modules', via: 'module_id' } },
  ];
  return doc;
}

describe.each(LEGS)("a published course's outline, read by anyone — %s", (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  const read = async (ref: string): Promise<Record<string, unknown>[] | number> => {
    const res = await shop.get(`/records/${ref}`);
    if (res.statusCode !== 200) return res.statusCode;
    return (res.json() as { data: Record<string, unknown>[] }).data;
  };
  const titles = async (ref: string) => {
    const rows = await read(ref);
    return typeof rows === 'number' ? rows : rows.map((row) => String(row['title'])).sort();
  };

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, manifest());
    const yes = dialect === 'postgres' ? 'true' : '1';
    const no = dialect === 'postgres' ? 'false' : '0';
    await h.rows(`insert into ${h.real('courses')} (id, title, state) values (1, 'Spanish', 'published'), (2, 'Draft French', 'draft')`);
    await h.rows(`insert into ${h.real('modules')} (id, course_id, title) values (1, 1, 'Greetings'), (2, 2, 'Bonjour module')`);
    await h.rows(
      `insert into ${h.real('lessons')} (id, module_id, title, preview, body) values (1, 1, 'Hola', ${yes}, 'Say hola.'), (2, 1, 'Adios', ${no}, 'Paid body'), (3, 2, 'Salut', ${yes}, 'Draft body')`,
    );
    shop = await servePublic(h, (h.reply['publicAccess'] as { keyId: string }).keyId);
  }, 180_000);
  afterAll(async () => {
    if (!available) return;
    await shop.close();
    await h.close();
  });

  it.skipIf(!available)('reads the outline of a published course with no session, and a draft course\'s none', async () => {
    expect(await titles(h.real('courses'))).toEqual(['Spanish']);
    expect(await titles(h.real('modules'))).toEqual(['Greetings']);
    expect(await titles(h.real('lessons'))).toEqual(['Adios', 'Hola']);
    // A preview lesson's body, of a published course only.
    expect(await read(`${h.real('lessons')}_2`)).toEqual([{ id: 1, title: 'Hola', body: 'Say hola.' }]);
    // Published later: its outline is read at once.
    await h.rows(`update ${h.real('courses')} set state = 'published' where id = 2`);
    expect(await titles(h.real('lessons'))).toEqual(['Adios', 'Hola', 'Salut']);
    await h.rows(`update ${h.real('courses')} set state = 'draft' where id = 2`);
    expect(await titles(h.real('modules'))).toEqual(['Greetings']);
  });

  it.skipIf(!available)('changes nothing through it', async () => {
    const res = await shop.composed.app.inject({ method: 'PATCH', url: `/api/v1/public/records/${h.real('modules')}/1`, headers: shop.headers(), payload: { values: { title: 'Hacked' } } });
    expect(res.statusCode).toBeGreaterThanOrEqual(400);
    expect((await h.rows(`select title from ${h.real('modules')} where id = 1`))[0]!['title']).toBe('Greetings');
  });
});
