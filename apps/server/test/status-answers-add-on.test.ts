// SPDX-License-Identifier: MIT
/**
 * AN ANSWER ON AN ADD-ON'S STATUS PAGE, on SQLite, PostgreSQL and MySQL:
 * Deliveries asks about the extra work at a stop. A driver hands the link out
 * at their own stops alone; the record is the engine's in an add-on's tables
 * too; and as no role of an add-on gives the right to note an answer, only
 * the owner notes one.
 */
import { settingsRepo } from '@adminium/meta';
import { STATUS_PAGES_FLOOR } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { answerRecordTables, workshopWithAnswers, estimateAnswers, type Doc } from '../../../packages/manifest/test/status-pages-fixture.js';
import { deliveriesManifest, rowsWorld, ROLES, type Person, type RowsWorld } from './add-on-rows.helpers.js';
import { LEGS } from './invoicing-install.helpers.js';
import type { Card } from './status-answers.helpers.js';

// The queue stands still here but where a case runs it: what waits for it is `status-answers-rules.test.ts`.
vi.mock('../src/status/settled.js', () => ({ createFollowUp: () => () => Promise.resolve(true) }));
vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: STATUS_PAGES_FLOOR }));

const PUBLIC = 'https://road.example';
const words = (en: string, de: string) => ({ 'en-US': en, 'de-DE': de });

function withAnswers(): Doc {
  const reads = ['estimates', 'estimate_lines', 'answers', 'answer_lines'].map((ref) => `table:@${ref}:read`);
  const writes = ['estimates', 'estimate_lines'].flatMap((ref) => ['create', 'update'].map((action) => `table:@${ref}:${action}`));
  const roles = structuredClone(ROLES) as Doc[];
  for (const role of roles) role['permissions'].push(...reads, ...(role['key'] === 'office' ? writes : []));
  const { validUntil: _until, upTo: _upTo, terms: _terms, before: _before, ...word } = estimateAnswers();
  const answers = { ...word, via: 'stop_id', while: { column: 'state', in: ['planned', 'out'] }, record: { ...word['record'], row: 'stop_id' } };
  const doc = deliveriesManifest({}, {
    roles,
    statusPages: [{ id: 'delivery', table: 'stops', title: words('Your delivery', 'Ihre Lieferung'), steps: { column: 'state', path: [{ in: ['planned'], label: words('Planned', 'Geplant') }, { in: ['out'], label: words('On its way', 'Unterwegs') }, { in: ['done'], label: words('Delivered', 'Zugestellt') }] }, until: { after: 'done_at' }, answers }],
  }) as Doc;
  const { tables } = doc['requiredSchema'];
  tables.find((table: Doc) => table['ref'] === 'stops').columns.push({ ref: 'done_at', type: 'timestamptz', nullable: true });
  const from = workshopWithAnswers()['requiredSchema'].tables as Doc[];
  const estimates = structuredClone(from.find((table) => table['ref'] === 'estimates')!);
  estimates['columns'].find((column: Doc) => column['ref'] === 'job_id').ref = 'stop_id';
  estimates['columns'].find((column: Doc) => column['ref'] === 'stop_id').references = 'stops';
  estimates['states'].supersedes.by = 'stop_id';
  tables.push(estimates, structuredClone(from.find((table) => table['ref'] === 'estimate_lines')!), ...answerRecordTables('stop_id', 'stops'));
  return doc;
}

describe.each(LEGS)('an answer on an add-on\'s status page — %s', (dialect, available) => {
  let w: RowsWorld;
  const values = async (who: Person | 'owner', method: 'POST' | 'PATCH', path: string, given: Doc): Promise<Doc> => {
    const res = await w.data(who, method, path, { values: given });
    expect(res.statusCode, res.body).toBe(method === 'POST' ? 201 : 200);
    return (JSON.parse(res.body) as { data: Doc }).data;
  };
  const estimate = async (stop: number): Promise<number> => {
    const { id } = await values('lena', 'POST', 'estimates', { stop_id: stop });
    await values('lena', 'POST', 'estimate_lines', { estimate_id: id, title: 'Carry it upstairs', urgency: 'now', net: '10.00', tax: '1.90', gross: '11.90' });
    await values('lena', 'PATCH', `estimates/${String(id)}`, { state: 'sent' });
    return Number(id);
  };
  const about = async (stop: number) => ({ connection: w.h.connectionId, table: await w.id('stops'), row: String(stop) });
  const asked = async (who: Person | 'owner', stop: number) => w.call(who, 'GET', `status-answers?${new URLSearchParams(await about(stop)).toString()}`);
  const note = async (who: Person | 'owner', stop: number, proof: string, key: string) => w.call(who, 'POST', 'status-answers', { ...(await about(stop)), proof, choices: [true], gross: '11.90', channel: 'counter', key });
  const door = (what: string, payload: Doc) => w.served.composed.app.inject({ method: 'POST', url: `/x/status/api/${what}`, headers: { host: 'road.example', origin: PUBLIC }, payload });

  beforeAll(async () => {
    if (!available) return;
    w = await rowsWorld(dialect, withAnswers());
    await settingsRepo(w.h.meta).set('system.publicOrigin', PUBLIC, { updatedBy: null });
    await w.h.meta.db.updateTable('adminium_connections').set({ currency: 'EUR' }).where('id', '=', w.h.connectionId).execute();
  }, 240_000);
  afterAll(async () => {
    if (available) await w?.close();
  });

  it.skipIf(!available)('is taken from the holder of the link, and kept where nobody else writes', async () => {
    const id = await estimate(1);
    const res = await w.call('dana', 'POST', 'status-links', await about(1));
    expect(res.statusCode, res.body).toBe(200);
    const token = /#([A-Za-z0-9_-]{32})/.exec(res.body)![1]!;
    const card = (await door('open', { token })).json().asks.cards[0] as Card;
    expect(card.lines!.map((line) => line.adds?.gross)).toEqual(['11.90']);
    const answer = await door('answer', { token, language: 'en-US', proof: card.proof, choices: [true], gross: '11.90', key: 'a'.repeat(24) });
    expect(answer.json(), answer.body).toMatchObject({ ok: true, why: null });
    const kept = (JSON.parse((await w.data('lena', 'GET', 'answers')).body) as { data: Doc[] }).data;
    expect(kept).toHaveLength(1);
    expect(kept[0]).toMatchObject({ kind: 'answered', channel: 'link', estimate_id: id, lines_yes: 1 });
    const changed = await w.data('owner', 'PATCH', `answers/${String(kept[0]!['id'])}`, { values: { channel: 'phone' } });
    expect(changed.statusCode, changed.body).toBe(403);
    expect(changed.body).toContain('ANSWER_DOOR_ONLY');
  });

  it.skipIf(!available)('is asked for by whoever may read the stop, and noted by the owner alone', async () => {
    await estimate(3);
    // Stop 3 is another driver's: no link of it, and no card.
    expect((await w.call('dana', 'POST', 'status-links', await about(3))).statusCode).toBe(404);
    for (const who of ['dana', 'mara'] as const) expect([403, 404]).toContain((await asked(who, 3)).statusCode);
    // The office reads all of it: it sees the card, and may not note.
    const read = await asked('lena', 3);
    expect(JSON.parse(read.body), read.body).toMatchObject({ data: { mayNote: false } });
    for (const who of ['dana', 'mara', 'lena'] as const) expect([403, 404]).toContain((await note(who, 3, /"proof":"([^"]+)"/.exec(read.body)![1]!, 'b'.repeat(24))).statusCode);
    const mine = await asked('owner', 3);
    expect(mine.statusCode, mine.body).toBe(200);
    const noted = await note('owner', 3, /"proof":"([^"]+)"/.exec(mine.body)![1]!, 'e'.repeat(24));
    expect(noted.statusCode, noted.body).toBe(200);
    const kept = (JSON.parse((await w.data('lena', 'GET', 'answers')).body) as { data: Doc[] }).data.filter((row) => row['stop_id'] === 3);
    expect(kept).toHaveLength(1);
    expect(kept[0]).toMatchObject({ channel: 'counter', kind: 'answered' });
  });
});
