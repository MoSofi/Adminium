// SPDX-License-Identifier: AGPL-3.0-only
/**
 * AN ADD-ON'S ROWS READ BY THE PERSON WHOSE OWN APP ROW LINKS THEM (LA54), on
 * every engine. An affiliate signs in to the app and reads their own lines of
 * an earnings add-on: the app's `publicReads` through its `affiliates` row,
 * whose `payee_id` links the add-on's payee; the add-on's `publicRead` lets
 * `lines` be read by that one link, and only some of its columns. Another
 * affiliate's lines, a payee id typed in, a write: nothing. A link moved by
 * the business moves what is read with it. The read rides the app's key only
 * while the add-on is here for the app and lets it be read.
 */
import { validateManifest } from '@adminium/manifest';
import { appTablesRepo, publicEndpointsRepo, publicKeysRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { addOnHarness, type Harness } from './app-add-ons.helpers.js';
import { LEGS } from './invoicing-install.helpers.js';
import { guest, mailReady } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.1' }));

type Doc = Record<string, unknown>;
const IDENTITY = { manifestVersion: 1, publisher: { id: 'adminium', name: 'Adminium' }, license: 'MIT', description: { key: 'd', fallback: 'd' } };
const pk = { ref: 'id', type: 'int', role: 'pk' } as const;

function affiliatesApp(read: Doc = {}, entry: Doc = {}): Doc {
  return {
    ...IDENTITY,
    kind: 'app',
    key: 'aff',
    name: 'Affiliates',
    version: '1.0.0',
    categories: ['commerce'],
    compatibility: { minAdminiumVersion: '0.4.1' },
    pages: [{ ref: 'aff-affiliates', template: 'page-crud', title: { key: 't', fallback: 'Affiliates' }, nav: { group: 'manage', icon: 'list', order: 1 }, bindings: { main: 'affiliates' } }],
    frontends: [{ side: 'staff', kind: 'none' }, { side: 'customer', kind: 'spa', entry: 'index.html' }],
    addOns: { suggests: [{ key: 'earn', range: '>=1.0.0', reason: { 'en-US': 'Earnings.' } }] },
    requiredSchema: {
      prefixed: true,
      tables: [
        {
          ref: 'affiliates',
          columns: [
            pk,
            { ref: 'name', type: 'text', maxLength: 80 },
            { ref: 'email', type: 'text', maxLength: 254, unique: true, rules: { normalize: 'email' } },
            { ref: 'payee_id', type: 'int', nullable: true, rules: { addOnLink: { addOn: 'earn', table: 'payees' } } },
          ],
        },
      ],
    },
    publicAccess: [{ table: 'affiliates', methods: ['GET'], select: ['name', 'email'], claim: { verify: 'email-link', email: 'email' }, humanCheck: true, ...entry }],
    publicReads: [{ addOn: 'earn', table: 'lines', select: ['id', 'label', 'amount'], through: { table: 'affiliates', link: 'payee_id', via: 'payee_id' }, ...read }],
  };
}

function earnings(opted: Doc | null = { via: 'payee_id', columns: ['id', 'label', 'amount'] }, version = '1.0.0'): Doc {
  return {
    ...IDENTITY,
    kind: 'add-on',
    key: 'earn',
    name: 'Earn',
    version,
    categories: ['data'],
    compatibility: { minAdminiumVersion: '0.4.1' },
    addOn: { attaches: [{ app: 'aff', range: '*' }], connect: { kind: 'none' } },
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'payees', columns: [pk, { ref: 'name', type: 'text', maxLength: 80 }] },
        { ref: 'rules', columns: [pk, { ref: 'note', type: 'text', maxLength: 80, nullable: true }] },
        {
          ref: 'lines',
          columns: [
            pk,
            { ref: 'payee_id', type: 'fk', references: 'payees' },
            { ref: 'rule_id', type: 'fk', references: 'rules', nullable: true },
            { ref: 'label', type: 'text', maxLength: 80 },
            { ref: 'amount', type: 'int' },
            { ref: 'why', type: 'text', maxLength: 200, nullable: true },
          ],
          ...(opted === null ? {} : { publicRead: opted }),
        },
      ],
    },
    pages: [{ ref: 'earn-lines', template: 'page-crud', title: { key: 't', fallback: 'Lines' }, nav: { group: 'manage', icon: 'list', order: 1 }, bindings: { main: 'lines' } }],
  };
}

const said = (doc: Doc): string[] => {
  const result = validateManifest(doc);
  return result.ok ? [] : result.issues.map((issue) => `${String(issue.path)}: ${issue.message}`);
};

describe('the words, as a manifest says them', () => {
  it('an app reads an add-on table through its own row, by its own link into the add-on', () => {
    expect(said(affiliatesApp())).toEqual([]);
    expect(said(earnings())).toEqual([]);
  });

  it('refuses a link that is not the app\'s link into that add-on, and an add-on the app does not name', () => {
    const plain = affiliatesApp();
    (((plain['requiredSchema'] as Doc)['tables'] as Doc[])[0]!['columns'] as Doc[])[3] = { ref: 'payee_id', type: 'int', nullable: true };
    expect(said(plain)).toContain('publicReads.0.through.link: "affiliates.payee_id" is not a link to a table of "earn" (rules.addOnLink): a reader reaches the add-on\'s rows only by the app\'s own link into it');
    expect(said(affiliatesApp({ addOn: 'other' }))).toContain('publicReads.0.addOn: "other" is not an add-on this app names: add it to addOns.requires or addOns.suggests');
  });

  it('refuses a read through a row anyone reads, and a browser that may write the link', () => {
    expect(said(affiliatesApp({}, { claim: undefined, humanCheck: undefined }))).toContain(
      'publicReads.0.through.table: the entry that reads "affiliates" is open to anyone: an add-on\'s rows are read through a signed-in person\'s own row (claim, claimedBy or visibleWith)',
    );
    const writer = affiliatesApp({}, { methods: ['GET', 'PATCH'], writable: ['payee_id'], level: 'verified' });
    expect(said(writer)).toContain('publicAccess.0.writable: "affiliates.payee_id" is the link an add-on\'s rows are read by (publicReads 0), so no browser writes it');
  });

  it('an add-on lets a table be read by a link to another of its tables, of columns it has, never a secret', () => {
    expect(said(earnings({ via: 'label', columns: ['id'] }))).toContain('requiredSchema.tables.2.publicRead.via: "lines.label" is not a link to another of this add-on\'s tables: a reader reaches a row only by the row it names (a line\'s payee)');
    expect(said(earnings({ via: 'payee_id', columns: ['nope'] }))).toContain('requiredSchema.tables.2.publicRead.columns.0: "lines" has no column "nope"');
  });
});

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`an affiliate reads their own earnings lines [${dialect}]`, () => {
    let h: Harness;
    let served: Served;
    let g: ReturnType<typeof guest>;
    let keyId = '';
    let ref = '';
    const s: Record<string, string> = {};
    const real = async (key: string, table: string) => (await appTablesRepo(h.meta).realNames(h.connectionId, key))[table]!;
    const read = async (session: string | undefined, query = '') => g.request('GET', `/records/${ref}${query}`, session === undefined ? {} : { session });
    const labels = async (session: string, query = ''): Promise<string[] | number> => {
      const res = await read(session, query);
      if (res.statusCode !== 200) return res.statusCode;
      return (res.json() as { data: Doc[] }).data.map((row) => String(row['label'])).sort();
    };
    const held = async (): Promise<string[]> => {
      const key = (await publicKeysRepo(h.meta).findById(keyId))!;
      const refs = new Map((await publicEndpointsRepo(h.meta).listByConnection(h.connectionId)).map((endpoint) => [endpoint.id, endpoint.ref]));
      const access = (typeof key.access === 'string' ? JSON.parse(key.access) : key.access) as Record<string, string[]>;
      return Object.keys(access).map((id) => refs.get(id) ?? id).sort();
    };

    beforeAll(async () => {
      h = await addOnHarness(dialect, { unbuiltWords: {} });
      await mailReady(h.meta);
      await h.stageApp(affiliatesApp());
      const installed = await h.install('aff', '1.0.0');
      expect(installed.statusCode, installed.body).toBe(200);
      keyId = installed.json().publicAccess.keyId as string;
      await h.stageAddOn(earnings(), { bundled: true });
      const added = await h.inject({ method: 'POST', url: '/add-ons', payload: { key: 'earn', version: '1.0.0', attachTo: ['aff'], publicAccess: true } });
      expect(added.statusCode, added.body).toBe(200);
      const [affiliates, payees, lines] = [await real('aff', 'affiliates'), await real('earn', 'payees'), await real('earn', 'lines')];
      await h.rows(`INSERT INTO ${payees} (id, name) VALUES (1, 'Ana as payee'), (2, 'Bo as payee')`);
      await h.rows(`INSERT INTO ${affiliates} (id, name, email, payee_id) VALUES (1, 'Ana', 'ana@example.com', 1), (2, 'Bo', 'bo@example.com', 2)`);
      await h.rows(`INSERT INTO ${lines} (id, payee_id, label, amount, why) VALUES (1, 1, 'Ana: March', 100, 'internal'), (2, 1, 'Ana: April', 50, 'internal'), (3, 2, 'Bo: March', 70, 'internal')`);
      ref = (await publicEndpointsRepo(h.meta).listByConnection(h.connectionId)).find((endpoint) => endpoint.managedBy === 'aff' && endpoint.ref.endsWith('_read'))?.ref ?? '';
      expect(ref).not.toBe('');
      served = await servePublic(h as never, keyId);
      g = guest(served, h as never);
      s['ana'] = await g.signIn('ana@example.com');
      s['bo'] = await g.signIn('bo@example.com');
    }, 240_000);
    afterAll(async () => {
      await served?.close();
      await h?.close();
    });

    it('reads the signed-in affiliate\'s own lines, of the columns the add-on lets be read, and nobody else\'s', async () => {
      expect(await held()).toContain(ref);
      expect(await labels(s['ana']!)).toEqual(['Ana: April', 'Ana: March']);
      expect(await labels(s['bo']!)).toEqual(['Bo: March']);
      const row = ((await read(s['ana']!)).json() as { data: Doc[] }).data[0]!;
      expect(Object.keys(row).sort()).toEqual(['amount', 'id', 'label']);
      // Nobody signed in reads nothing.
      expect((await read(undefined)).statusCode).toBeGreaterThanOrEqual(400);
    });

    it('a payee id typed in, or a row asked for by its id, reaches no other affiliate\'s line', async () => {
      // Refused, or read within what Ana reaches: never Bo's line.
      const typed = await labels(s['ana']!, '?payee_id=eq.2');
      expect(typed === 400 || (Array.isArray(typed) && !typed.some((label) => label.startsWith('Bo')))).toBe(true);
      expect((await read(s['ana']!, '/3')).statusCode).toBe(404);
      expect((await read(s['ana']!, '/1')).statusCode).toBe(200);
    });

    it('takes no write', async () => {
      for (const method of ['POST', 'PATCH', 'DELETE'] as const) {
        const res = await g.request(method, method === 'POST' ? `/records/${ref}` : `/records/${ref}/1`, { session: s['ana']!, payload: { values: { label: 'mine now', payee_id: 1 } } });
        expect(res.statusCode, `${method} ${res.body}`).toBeGreaterThanOrEqual(400);
      }
      expect((await h.rows(`SELECT label FROM ${await real('earn', 'lines')} WHERE id = 3`))[0]!['label']).toBe('Bo: March');
    });

    it('follows the link as the business moves it after sign-in', async () => {
      await h.rows(`UPDATE ${await real('aff', 'affiliates')} SET payee_id = 2 WHERE id = 1`);
      expect(await labels(s['ana']!)).toEqual(['Bo: March']);
      await h.rows(`UPDATE ${await real('aff', 'affiliates')} SET payee_id = NULL WHERE id = 1`);
      expect(await labels(s['ana']!)).toEqual([]);
      await h.rows(`UPDATE ${await real('aff', 'affiliates')} SET payee_id = 1 WHERE id = 1`);
      expect(await labels(s['ana']!)).toEqual(['Ana: April', 'Ana: March']);
    });

    it('leaves the app\'s key while the add-on is switched off, and comes back when said', async () => {
      const off = await h.inject({ method: 'PATCH', url: '/add-ons/earn', payload: { attachedTo: 'aff', enabled: false } });
      expect(off.statusCode, off.body).toBe(200);
      expect(await held()).not.toContain(ref);
      const on = await h.inject({ method: 'PATCH', url: '/add-ons/earn', payload: { attachedTo: 'aff', enabled: true, publicAccess: true } });
      expect(on.statusCode, on.body).toBe(200);
      expect(await held()).toContain(ref);
      expect(await labels(s['ana']!)).toEqual(['Ana: April', 'Ana: March']);
    });

    it('leaves it when an update of the add-on stops letting the table be read', async () => {
      await h.stageAddOn(earnings(null, '1.0.1'), { bundled: true });
      const updated = await h.inject({ method: 'POST', url: '/add-ons/earn/update', payload: { to: '1.0.1' } });
      expect(updated.statusCode, updated.body).toBe(200);
      expect(await held()).not.toContain(ref);
      // A server of its own: what it answers is what the store says now, with nothing remembered.
      const fresh = await servePublic(h as never, keyId);
      try {
        const res = await guest(fresh, h as never).request('GET', `/records/${ref}`, { session: s['ana']! });
        expect(res.statusCode, res.body).toBeGreaterThanOrEqual(400);
      } finally {
        await fresh.close();
      }
    });
  });
}
