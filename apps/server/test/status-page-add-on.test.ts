// SPDX-License-Identifier: MIT
/**
 * AN ADD-ON'S STATUS PAGE, on SQLite, PostgreSQL and MySQL: Deliveries gives
 * each stop a page. Its rows are their driver's, so who may hand a link out
 * is asked of a driver, a planner and an app's courier, each held to rows of
 * their own; and the page goes with the add-on, not with the app it is
 * attached to.
 */
import { manifestsRepo, optionListsRepo, settingsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { STATUS_PAGES_FLOOR } from '@adminium/manifest';

import { deliveriesManifest, rowsWorld, type Person, type RowsWorld } from './add-on-rows.helpers.js';
import { LEGS } from './invoicing-install.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: STATUS_PAGES_FLOOR }));

type Doc = Record<string, unknown>;
const PUBLIC = 'https://road.example';
const words = (en: string, de: string) => ({ 'en-US': en, 'de-DE': de });

/** Deliveries with a page a stop: what was left there comes from a list the owner may change. */
function withStatusPage(): Doc {
  const doc = deliveriesManifest(
    {},
    {
      optionLists: { 'left-with': { label: 'Left with', values: [{ value: 'neighbour', label: words('A neighbour', 'Nachbarn') }, { value: 'porch', label: words('On the porch', 'Vor der Tür') }] } },
      statusPages: [
        {
          id: 'delivery',
          table: 'stops',
          title: words('Your delivery', 'Ihre Lieferung'),
          steps: { column: 'state', path: [{ in: ['planned'], label: words('Planned', 'Geplant') }, { in: ['out'], label: words('On its way', 'Unterwegs') }, { in: ['done'], label: words('Delivered', 'Zugestellt'), at: 'done_at' }] },
          show: [{ column: 'left_with', label: words('Left with', 'Abgegeben') }],
          lines: { table: 'proofs', via: 'stop_id', show: [{ column: 'note', label: words('Note', 'Notiz') }] },
          until: { after: 'done_at' },
        },
      ],
    },
  );
  const stops = (doc['requiredSchema'] as { tables: Doc[] }).tables.find((table) => table['ref'] === 'stops')!;
  (stops['columns'] as Doc[]).push({ ref: 'done_at', type: 'timestamptz', nullable: true }, { ref: 'left_with', type: 'text', maxLength: 40, nullable: true, rules: { options: { list: 'left-with' } } });
  return doc;
}

describe.each(LEGS)('an add-on\'s status page — %s', (dialect, available) => {
  let w: RowsWorld;
  const ask = async (who: Person | 'owner', stop: number, what = '') => w.call(who, 'POST', `status-links${what}`, { connection: w.h.connectionId, table: await w.id('stops'), row: String(stop) });
  const open = async (token: string, language?: string) =>
    w.served.composed.app.inject({ method: 'POST', url: '/x/status/api/open', headers: { host: 'road.example', origin: PUBLIC }, payload: { token, ...(language === undefined ? {} : { language }) } });
  const link = async (who: Person | 'owner', stop: number): Promise<string> => {
    const res = await ask(who, stop);
    expect(res.statusCode, res.body).toBe(200);
    return /#([A-Za-z0-9_-]{32})$/.exec((JSON.parse(res.body) as { data: { link: string } }).data.link)![1]!;
  };
  const install = async () => (await manifestsRepo(w.h.meta, { encrypt: (v: string) => v, decrypt: (v: string) => v } as never).listByKey('deliveries'))[0]!;

  beforeAll(async () => {
    if (!available) return;
    w = await rowsWorld(dialect, withStatusPage());
    await settingsRepo(w.h.meta).set('system.publicOrigin', PUBLIC, { updatedBy: null });
    await w.h.rows(`UPDATE deliveries_stops SET left_with = 'neighbour' WHERE id = 1`);
  }, 240_000);
  afterAll(async () => {
    if (available) await w?.close();
  });

  it.skipIf(!available)('is served like an app\'s, with a shared list\'s words in the reader\'s language', async () => {
    const token = await link('lena', 1);
    const read = await open(token, 'de-DE');
    expect(read.statusCode, read.body).toBe(200);
    expect(read.json().status).toMatchObject({
      title: 'Ihre Lieferung',
      steps: [{ label: 'Geplant', state: 'now' }, { label: 'Unterwegs', state: 'next' }, { label: 'Zugestellt', state: 'next' }],
      show: [{ label: 'Abgegeben', value: { kind: 'text', value: 'Nachbarn' } }],
      lines: { labels: ['Notiz'], rows: [[{ kind: 'text', value: 'Proof 1' }]] },
    });
    // Nothing of the row the page does not list: its driver, its margin, its run.
    for (const kept of ['margin', w.people.dana, 'run_id', 'Stop 1']) expect(read.body).not.toContain(kept);
  });

  it.skipIf(!available)('shows a word of a shared list the owner changed as they wrote it, in every language', async () => {
    const lists = optionListsRepo(w.h.meta);
    const list = (await lists.findByKey('deliveries-left-with'))!;
    await lists.update(list.key, { items: list.items.map((item) => (item.value === 'neighbour' ? { ...item, label: 'Next door' } : item)) });
    try {
      const read = await open(await link('lena', 1), 'de-DE');
      expect(read.json().status.show).toEqual([{ label: 'Abgegeben', value: { kind: 'text', value: 'Next door' } }]);
    } finally {
      await lists.update(list.key, { items: list.items });
    }
  });

  it.skipIf(!available)('hands a link out only to somebody who reads the stop, and every line under it', async () => {
    // Dana drives run 1: stop 1 is hers, stop 3 is Omar's.
    expect((await ask('dana', 1)).statusCode).toBe(200);
    expect((await ask('dana', 3)).statusCode).toBe(404);
    expect((await ask('dana', 3, '/renew')).statusCode).toBe(404);
    expect((await ask('dana', 3, '/end')).statusCode).toBe(404);
    // An app's own role on the add-on's tables is held alike.
    expect((await ask('kim', 5)).statusCode).toBe(200);
    expect((await ask('kim', 1)).statusCode).toBe(404);
    // The planner reads the team's stops, and no proofs: the page would show them more than they read.
    expect((await ask('mara', 1)).statusCode).toBe(403);
    expect(JSON.parse((await w.call('mara', 'GET', `status-links/pages?connection=${w.h.connectionId}&table=${encodeURIComponent(await w.id('stops'))}`)).body)).toEqual({ data: [] });
    // Nobody but whoever manages accounts sees or ends what a person was handed.
    expect((await w.call('dana', 'GET', `status-links/copied-by/${w.people.lena}`)).statusCode).toBe(403);
    expect((await w.call('dana', 'POST', `status-links/copied-by/${w.people.lena}/end`, {})).statusCode).toBe(403);
  });

  it.skipIf(!available)('goes with the add-on: off while it is switched off everywhere, and there while it stands on its own', async () => {
    const token = await link('lena', 2);
    const row = await install();
    const set = (at: number | null) => w.h.meta.db.updateTable('adminium_manifest_attachments').set({ disabledAt: at }).where('manifestId', '=', row.row.id).execute();
    await set(Date.now());
    expect((await open(token)).statusCode).toBe(404);
    expect((await ask('lena', 2)).statusCode).toBe(404);
    await set(null);
    expect((await open(token)).statusCode).toBe(200);
    // Installed for the dashboard alone, attached to no app.
    await w.h.meta.db.deleteFrom('adminium_manifest_attachments').where('manifestId', '=', row.row.id).execute();
    expect((await open(token)).statusCode).toBe(200);
    await w.h.meta.db.updateTable('adminium_manifests').set({ status: 'disabled' } as never).where('id', '=', row.row.id).execute();
    expect((await open(token)).statusCode).toBe(404);
  });
});
