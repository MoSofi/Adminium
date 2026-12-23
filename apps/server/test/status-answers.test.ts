// SPDX-License-Identifier: MIT
/**
 * AN ANSWER ON A STATUS PAGE, on SQLite, PostgreSQL and MySQL, through the
 * whole server: whoever holds the link says yes or no to an estimate, and
 * everything they could try instead. Each case asks as who it is about: a
 * stranger with a link, the desk, a mechanic, a greeter, never an admin but
 * where even an admin is refused.
 */
import { formMarksRepo, permissionsRepo, rolesRepo } from '@adminium/meta';
import { STATUS_PAGES_FLOOR } from '@adminium/manifest';
import { sql } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { NO_RECORD_HOOKS, type RecordHooks } from '../src/crud/write-service.js';
import { ANSWER_TOLD_JOB } from '../src/status/answer.js';
import { LEGS } from './invoicing-install.helpers.js';
import { settledWriter } from './invoicing-writes.helpers.js';
import { pictureFor, workshopVisits, type Card } from './status-answers.helpers.js';
import { PUBLIC, statusWorld, tokenIn, type Answer, type Staff, type StatusWorld } from './status-page.helpers.js';

// The queue stands still here but where a case runs it: what waits for it is `status-answers-rules.test.ts`.
vi.mock('../src/status/settled.js', () => ({ createFollowUp: () => () => Promise.resolve(true) }));
vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: STATUS_PAGES_FLOOR }));

const DAY = 86_400_000;
const day = (offset: number): string => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);
let presses = 0;
const press = (): string => `press-${String((presses += 1)).padStart(16, '0')}`;

describe.each(LEGS)('an answer on a status page — %s', (dialect, available) => {
  let w: StatusWorld;
  let next = 100;
  const app = () => w.served.composed.app;
  const door = (what: string, payload: Record<string, unknown>, headers: Record<string, string> = {}): Promise<Answer> => app().inject({ method: 'POST', url: `/x/status/api/${what}`, headers: { host: 'bikes.example', origin: PUBLIC, ...headers }, payload });
  const db = async () => (await w.h.manager.data(w.h.connectionId)).db;
  const rows = async (ref: string, where: Record<string, unknown> = {}): Promise<Record<string, unknown>[]> => {
    let query = (await db()).selectFrom((await w.id(ref)) as never).selectAll().orderBy('id' as never);
    for (const [column, value] of Object.entries(where)) query = query.where(column as never, '=', value as never);
    return (await query.execute()) as Record<string, unknown>[];
  };
  const jobs = async () => {
    while ((await w.served.composed.jobs.worker.runOnce()) > 0);
  };

  /** A job with an estimate the desk made and sent, as the desk does: the seal is made by its own save. */
  async function estimate(input: { job?: number; version?: number; validUntil?: string | null; lines?: Record<string, unknown>[]; jobValues?: Record<string, unknown>; send?: boolean } = {}): Promise<{ job: number; id: number; lines: number[] }> {
    next += 1;
    const job = input.job ?? next;
    if (input.job === undefined) await w.insert('jobs', { id: job, number: `J-${String(job)}`, customer_id: 1, state: 'waiting', bike: `Bike ${String(job)}`, mechanic_id: w.people.mike, ...input.jobValues });
    const made = await w.call('desk', 'POST', `data/${w.h.connectionId}/${await w.id('estimates')}`, { values: { job_id: job, version: input.version ?? 1, valid_until: input.validUntil === undefined ? day(7) : input.validUntil } });
    expect(made.statusCode, made.body).toBe(201);
    const id = Number(made.json().data.id);
    const lines: number[] = [];
    for (const [i, line] of (input.lines ?? [
      { kind: 'work', title: 'New chain', urgency: 'now', reason: 'Worn to the limit.', net: '40.00', tax: '7.60', gross: '47.60' },
      { kind: 'part', title: 'Brake pads', urgency: 'soon', net: '20.00', tax: '3.80', gross: '23.80' },
      { kind: 'note', title: 'The saddle has a small tear.', urgency: 'later' },
    ]).entries()) {
      const res = await w.call('desk', 'POST', `data/${w.h.connectionId}/${await w.id('estimate_lines')}`, { values: { estimate_id: id, position: i, ...line } });
      expect(res.statusCode, res.body).toBe(201);
      lines.push(Number(res.json().data.id));
    }
    if (input.send !== false) await move('desk', id, 'sent');
    return { job, id, lines };
  }
  const move = async (who: Staff, id: number, state: string, status = 200): Promise<Answer> => {
    const res = await w.call(who, 'PATCH', `data/${w.h.connectionId}/${await w.id('estimates')}/${String(id)}`, { values: { state } });
    expect(res.statusCode, res.body).toBe(status);
    return res;
  };
  const cards = async (token: string, language?: string): Promise<Card[]> => {
    const res = await w.open(token, language === undefined ? {} : { language });
    expect(res.statusCode, res.body).toBe(200);
    return res.json().asks.cards as Card[];
  };
  const open = async (token: string, language?: string): Promise<Card> => (await cards(token, language)).find((card) => card.state === 'open')!;
  const say = (token: string, card: Card, choices: boolean[], gross: string, more: Record<string, unknown> = {}) => door('answer', { token, language: 'en-US', proof: card.proof, choices, gross, key: press(), ...more });
  const why = (res: Answer): string | null => {
    expect(res.statusCode, res.body).toBe(200);
    return res.json().why as string | null;
  };

  beforeAll(async () => {
    if (!available) return;
    w = await statusWorld(dialect, workshopVisits());
    await w.h.meta.db.updateTable('adminium_connections').set({ currency: 'EUR' }).where('id', '=', w.h.connectionId).execute();
    await w.insert('settings', { id: 1, online_limit: '500.00', terms_url: 'https://bikes.example/terms' });
  }, 240_000);
  afterAll(async () => {
    if (available) await w?.close();
  });

  // The day's copies and questions of one case are not the next one's.
  beforeEach(async () => {
    if (available) await formMarksRepo(w.h.meta).prune(Date.now() + DAY);
  });

  it.skipIf(!available)('shows what is asked, each line with its price, and opening it changes nothing', async () => {
    const { job, id } = await estimate();
    const token = await w.copy(job);
    const before = JSON.stringify([await rows('estimates', { id }), await rows('answers', { job_id: job })]);
    const card = await open(token);
    expect(card).toMatchObject({ title: 'Your estimate', about: null, currency: 'EUR', taxed: true, before: null, upTo: '500.00', terms: 'https://bikes.example/terms', button: { pay: 'Place the order: I agree to pay', free: 'Approve' } });
    expect(card.lines!.map((line) => [line.title?.value, line.note?.value ?? null, line.marks.length, line.adds?.gross ?? null])).toEqual([
      ['New chain', 'Worn to the limit.', 1, '47.60'],
      ['Brake pads', null, 1, '23.80'],
      ['The saddle has a small tear.', null, 1, null],
    ]);
    expect((await open(token, 'de-DE')).button!.pay).toBe('Auftrag zahlungspflichtig erteilen');
    // A scanner that opens the address and runs the page has read, and nothing else.
    const page = await app().inject({ method: 'GET', url: '/x/status', headers: { host: 'bikes.example' } });
    expect(String(page.headers['content-security-policy'])).toContain("img-src 'self' blob:;");
    expect(JSON.stringify([await rows('estimates', { id }), await rows('answers', { job_id: job })])).toBe(before);
    // Nothing on the page names a key of the shop's.
    expect(JSON.stringify(card)).not.toMatch(/"(id|estimate_id|job_id|seal)"/);
  });

  it.skipIf(!available)('keeps a yes and a no with the very words, moves the row, and lets Adminium do what follows', async () => {
    const { job, id, lines } = await estimate();
    const token = await w.copy(job);
    const card = await open(token);
    const key = press();
    const res = await say(token, card, [true, false], '47.60', { key });
    expect(why(res)).toBeNull();
    const answered = (res.json().page.asks.cards as Card[]).find((one) => one.state === 'answered')!;
    expect(answered.said).toMatchObject({ channel: 'link', gross: '47.60', lines: [{ title: 'New chain', chosen: true, gross: '47.60' }, { title: 'Brake pads', chosen: false, gross: '23.80' }] });

    const [estimateRow] = await rows('estimates', { id });
    expect(estimateRow!['state']).toBe('answered');
    const [record, ...more] = await rows('answers', { job_id: job });
    expect(more).toEqual([]);
    expect(record).toMatchObject({ kind: 'answered', channel: 'link', version: 1, seal: estimateRow!['seal'], lines_yes: 1, lines_no: 1, button: 'Place the order: I agree to pay', language: 'en-US', question: null, noted_by: null, name: null, sent_to: null, copied_by: w.people.desk });
    expect([Number(record!['net']), Number(record!['tax']), Number(record!['gross'])]).toEqual([40, 7.6, 47.6]);
    const kept = await rows('answer_lines', { answer_id: record!['id'] });
    expect(kept.map((line) => [Number(line['line_id']), Boolean(line['chosen']), line['title'], Number(line['gross'])])).toEqual([[lines[0], true, 'New chain', 47.6], [lines[1], false, 'Brake pads', 23.8]]);
    // What was agreed to is added up on the job in the same save; the part is ordered afterwards, by Adminium.
    expect(Number((await rows('jobs', { id: job }))[0]!['agreed'])).toBe(47.6);
    expect(await rows('orders', { answer_line_id: kept[0]!['id'] })).toEqual([]);
    await jobs();
    expect((await rows('orders', { answer_line_id: kept[0]!['id'] })).map((one) => one['title'])).toEqual(['New chain']);
    expect(await rows('orders', { answer_line_id: kept[1]!['id'] })).toEqual([]);

    // The same press sent again is the same answer; another press finds it answered. The next estimate says what stands.
    expect(why(await say(token, card, [true, false], '47.60', { key }))).toBeNull();
    expect(why(await say(token, card, [true, true], '71.40'))).toBe('answered');
    expect(await rows('answers', { job_id: job })).toHaveLength(1);
    await estimate({ job, version: 2 });
    expect((await open(token)).before).toBe('47.60');
  });

  it.skipIf(!available)('keeps a no to everything: no contract, no words of one', async () => {
    const { job, id } = await estimate();
    const token = await w.copy(job);
    expect(why(await say(token, await open(token), [false, false], '0.00'))).toBeNull();
    const [record] = await rows('answers', { estimate_id: id });
    expect(record).toMatchObject({ lines_yes: 0, lines_no: 2, button: null });
    expect(Number(record!['gross'])).toBe(0);
  });

  it.skipIf(!available)('agrees to something free with plain words, in the language it was read in', async () => {
    const { job, id } = await estimate({ lines: [{ kind: 'work', title: 'Tighten the brakes', net: '0.00', tax: '0.00', gross: '0.00' }] });
    const token = await w.copy(job);
    const card = await open(token, 'de-DE');
    expect(why(await say(token, card, [true], '0.00', { language: 'de-DE' }))).toBeNull();
    expect((await rows('answers', { estimate_id: id }))[0]).toMatchObject({ button: 'Zustimmen', language: 'de-DE' });
  });

  it.skipIf(!available)('believes nothing the page sends: a total, a choice too many, a proof of anything else', async () => {
    const one = await estimate();
    const other = await estimate();
    const [token, foreign] = [await w.copy(one.job), await w.copy(other.job)];
    const [card, theirs] = [await open(token), await open(foreign)];
    expect(why(await say(token, card, [true, true], '1.00'))).toBe('changed');
    expect(why(await say(token, card, [true], '47.60'))).toBe('changed');
    expect(why(await say(token, card, [true, true, true], '71.40'))).toBe('changed');
    // Another estimate's proof, the right estimate's own ref with a made-up mac, and nonsense.
    expect(why(await say(token, theirs, [true, true], '71.40'))).toBe('gone');
    expect(why(await say(token, { ...card, proof: `${card.proof!.split('.')[0]!}.${theirs.proof!.split('.')[1]!}` }, [true, true], '71.40'))).toBe('changed');
    expect(why(await say(token, { ...card, proof: 'x' }, [true, true], '71.40'))).toBe('gone');
    // Read in one language, pressed as if in another: other words stood on the button.
    expect(why(await say(token, card, [true, true], '71.40', { language: 'de-DE' }))).toBe('changed');
    expect((await door('answer', { token, language: 'fr-FR', proof: card.proof, choices: [true, true], gross: '71.40', key: press() })).statusCode).toBe(404);
    expect(await rows('answers', { job_id: one.job })).toEqual([]);
    expect((await rows('estimates', { id: one.id }))[0]!['state']).toBe('sent');
  });

  it.skipIf(!available)('refuses a word changed at the same total, before and after the page was read', async () => {
    const { job, id, lines } = await estimate();
    const token = await w.copy(job);
    const card = await open(token);
    // The lock holds the desk; somebody with the database in their hands is held by the proof, and by the seal.
    expect((await w.call('desk', 'PATCH', `data/${w.h.connectionId}/${await w.id('estimate_lines')}/${String(lines[0])}`, { values: { title: 'Old chain' } })).statusCode).toBeGreaterThanOrEqual(400);
    await w.set('estimate_lines', lines[0]!, { title: 'Old chain' });
    expect(why(await say(token, card, [true, true], '71.40'))).toBe('changed');
    expect(why(await say(token, await open(token), [true, true], '71.40'))).toBe('changed');
    await w.set('estimate_lines', lines[0]!, { title: 'New chain' });
    expect(why(await say(token, card, [true, true], '71.40'))).toBeNull();
    expect((await rows('estimates', { id }))[0]!['state']).toBe('answered');
  });

  it.skipIf(!available)('says why when it is too late: a newer one, one taken back, one that ran out, a job that moved on', async () => {
    const newer = await estimate();
    const token = await w.copy(newer.job);
    const first = await open(token);
    await estimate({ job: newer.job, version: 2, lines: [{ kind: 'work', title: 'New chain', net: '50.00', tax: '9.50', gross: '59.50' }] });
    const res = await say(token, first, [true, true], '71.40');
    expect(why(res)).toBe('newer');
    // The fresh page comes with the refusal, with the one that counts, and it can be answered.
    const fresh = (res.json().page.asks.cards as Card[]).find((card) => card.state === 'open')!;
    expect(fresh.version!.value).toBe('2');
    expect(why(await say(token, fresh, [true], '59.50'))).toBeNull();

    const back = await estimate();
    const taken = await w.copy(back.job);
    const card = await open(taken);
    await move('desk', back.id, 'draft');
    expect(why(await say(taken, card, [true, true], '71.40'))).toBe('gone');
    expect(await cards(taken)).toEqual([]);

    const old = await estimate();
    const late = await w.copy(old.job);
    const still = await open(late);
    await w.set('estimates', old.id, { valid_until: day(-2) });
    expect(why(await say(late, still, [true, true], '71.40'))).toBe('expired');
    expect((await cards(late)).map((one) => one.state)).toEqual(['expired']);

    const gone = await estimate();
    const over = await w.copy(gone.job);
    const last = await open(over);
    await w.set('jobs', gone.job, { state: 'cancelled' });
    expect(why(await say(over, last, [true, true], '71.40'))).toBe('gone');
    expect(await cards(over)).toEqual([]);
    for (const { id } of [back, old, gone]) expect(await rows('answers', { estimate_id: id })).toEqual([]);
  });

  it.skipIf(!available)('lets one of two answers win, whoever presses at the same moment', async () => {
    const { job, id } = await estimate();
    const token = await w.copy(job);
    const card = await open(token);
    const [a, b] = await Promise.all([say(token, card, [true, true], '71.40'), say(token, card, [false, false], '0.00')]);
    expect([why(a), why(b)].sort()).toEqual(['answered', null].sort());
    const [record, ...more] = await rows('answers', { estimate_id: id });
    expect(more).toEqual([]);
    expect(await rows('answer_lines', { answer_id: record!['id'] })).toHaveLength(2);
    // One press, sent twice at once: both are told it is done, and it is done once.
    const twice = await estimate();
    const link = await w.copy(twice.job);
    const shown = await open(link);
    const key = press();
    expect((await Promise.all([say(link, shown, [true, true], '71.40', { key }), say(link, shown, [true, true], '71.40', { key })])).map(why)).toEqual([null, null]);
    expect(await rows('answers', { estimate_id: twice.id })).toHaveLength(1);
  });

  it.skipIf(!available)('never leaves an answer to an estimate that was replaced or taken back at the same moment', async () => {
    for (const what of ['replace', 'back'] as const) {
      const { job, id } = await estimate();
      const token = await w.copy(job);
      const card = await open(token);
      const estimates = await w.id('estimates');
      const [answer, other] = await Promise.all([
        say(token, card, [true, true], '71.40'),
        what === 'replace' ? w.call('desk', 'POST', `data/${w.h.connectionId}/${estimates}`, { values: { job_id: job, version: 2 } }) : w.call('desk', 'PATCH', `data/${w.h.connectionId}/${estimates}/${String(id)}`, { values: { state: 'draft' } }),
      ]);
      const state = String((await rows('estimates', { id }))[0]!['state']);
      const kept = await rows('answers', { estimate_id: id });
      const said = why(answer);
      expect(kept, `${what}: ${state}, ${String(said)}, ${String(other.statusCode)}`).toHaveLength(state === 'answered' ? 1 : 0);
      expect(said === null).toBe(state === 'answered');
    }
  });

  it.skipIf(!available)('sends a large sum to a conversation, which staff may note; the limit is for the link', async () => {
    const { job, id } = await estimate({ lines: [{ kind: 'work', title: 'New frame', net: '600.00', tax: '114.00', gross: '714.00' }, { kind: 'work', title: 'Wash', net: '10.00', tax: '1.90', gross: '11.90' }] });
    const token = await w.copy(job);
    expect(why(await say(token, await open(token), [true, true], '725.90'))).toBe('call');
    expect((await rows('estimates', { id }))[0]!['state']).toBe('sent');
    const { card, note } = await noting('desk', job);
    const res = await note({ proof: card.proof, choices: [true, true], gross: '725.90', channel: 'phone', name: 'Ana’s partner' });
    expect(res.statusCode, res.body).toBe(200);
    expect((await rows('answers', { estimate_id: id }))[0]).toMatchObject({ channel: 'phone', name: 'Ana’s partner', noted_by: w.people.desk, button: null, language: null, copied_by: null });
    expect((await cards(token))[0]!.said).toMatchObject({ channel: 'phone', gross: '725.90' });
  });

  /** The desk's side of a job's page. */
  async function noting(who: Staff, job: number) {
    const where = { connection: w.h.connectionId, table: await w.id('jobs'), row: String(job) };
    const res = await w.call(who, 'GET', `status-answers?${new URLSearchParams(where).toString()}`);
    const card = res.statusCode === 200 ? (res.json().data.cards as Card[]).find((one) => one.state === 'open')! : ({} as Card);
    return { res, card, note: (more: Record<string, unknown>) => w.call(who, 'POST', 'status-answers', { ...where, key: press(), ...more }) };
  }

  it.skipIf(!available)('is noted only by staff who hold the right to, for what stood on their own screen', async () => {
    const { job, id } = await estimate();
    const token = await w.copy(job);
    const desk = await noting('desk', job);
    expect(desk.res.json().data).toMatchObject({ mayNote: true, language: 'en-US' });
    const body = { proof: desk.card.proof, choices: [true, true], gross: '71.40', channel: 'counter' };
    // The mechanic reads the estimate of their own job and may not say yes for the customer; nor may a page's own proof be used by staff.
    const mike = await noting('mike', job);
    expect(mike.res.json().data).toMatchObject({ mayNote: false });
    expect((await mike.note(body)).statusCode).toBe(403);
    expect((await (await noting('nora', job)).note(body)).statusCode).toBeGreaterThanOrEqual(400);
    expect((await (await noting('gil', job)).note(body)).statusCode).toBe(403);
    expect((await desk.note({ ...body, proof: (await open(token)).proof })).statusCode).toBe(409);
    expect((await desk.note({ ...body, channel: 'link' })).statusCode).toBe(422);
    expect((await desk.note({ ...body, saidAt: new Date(Date.now() + DAY).toISOString() })).statusCode).toBeGreaterThanOrEqual(400);
    expect((await desk.note({ ...body, saidAt: new Date(Date.now() - 8 * DAY).toISOString() })).statusCode).toBeGreaterThanOrEqual(400);
    expect(await rows('answers', { estimate_id: id })).toEqual([]);
    expect(why(await say(token, { ...desk.card }, [true, true], '71.40'))).toBe('gone');
    expect((await desk.note(body)).statusCode).toBe(200);
    expect((await desk.note(body)).statusCode).toBe(409);
  });

  it.skipIf(!available)('is written by nobody else: not the desk, not the owner, by no door', async () => {
    const { job, id } = await estimate();
    const token = await w.copy(job);
    for (const who of ['desk', 'owner'] as const) await move(who, id, 'answered', 403);
    const answers = await w.id('answers');
    const forged = { job_id: job, estimate_id: id, kind: 'answered', channel: 'link', said_at: new Date().toISOString(), gross: '9.00', once: 'f'.repeat(64) };
    expect((await w.call('owner', 'POST', `data/${w.h.connectionId}/${answers}`, { values: forged })).json().error.code).toBe('ANSWER_DOOR_ONLY');
    expect((await w.call('owner', 'POST', `data/${w.h.connectionId}/${await w.id('estimates')}`, { values: { job_id: job, state: 'answered' } })).statusCode).toBeGreaterThanOrEqual(400);
    expect(why(await say(token, await open(token), [true, false], '47.60'))).toBeNull();
    const [record] = await rows('answers', { estimate_id: id });
    expect((await w.call('owner', 'PATCH', `data/${w.h.connectionId}/${answers}/${String(record!['id'])}`, { values: { gross: '1.00' } })).json().error.code).toBe('ANSWER_DOOR_ONLY');
    expect((await w.call('owner', 'DELETE', `data/${w.h.connectionId}/${answers}/${String(record!['id'])}`)).statusCode).toBeGreaterThanOrEqual(400);
    const [line] = await rows('answer_lines', { answer_id: record!['id'] });
    expect((await w.call('owner', 'DELETE', `data/${w.h.connectionId}/${await w.id('answer_lines')}/${String(line!['id'])}`)).json().error.code).toBe('ANSWER_DOOR_ONLY');
    expect((await w.call('owner', 'POST', `data/${w.h.connectionId}/${answers}/bulk`, { action: 'delete', ids: [String(record!['id'])] })).statusCode).toBeGreaterThanOrEqual(400);
    expect(await rows('answers', { estimate_id: id })).toHaveLength(1);
  });

  it.skipIf(!available)('is made by no hook either, and carries nothing of its right to what a hook writes', async () => {
    const { id } = await estimate();
    const name = (await w.id('estimates')).split('.').at(-1)!;
    const hooks: RecordHooks = { ...NO_RECORD_HOOKS, wants: async (timing) => timing === 'before', before: async (event) => void (event.values = { ...event.values, state: 'answered' }) };
    const writer = await settledWriter({ ...w.h, meta: w.h.meta, manager: w.h.manager, connectionId: w.h.connectionId, real: (ref: string) => name.replace('estimates', ref) } as never, { hooks });
    await expect(writer.update('estimates', id, { state: 'draft' })).rejects.toMatchObject({ code: 'ANSWER_DOOR_ONLY' });
    expect((await rows('estimates', { id }))[0]!['state']).toBe('sent');
  });

  it.skipIf(!available)('takes nothing off by itself, and counts what links agreed to before against the limit', async () => {
    const pair = await estimate({ lines: [{ kind: 'work', title: 'Frame', gross: '100.00' }, { kind: 'work', title: 'Wheel', gross: '50.00' }, { kind: 'work', title: 'Both together', gross: '-60.00' }] });
    const token = await w.copy(pair.job);
    expect(why(await say(token, await open(token), [true, false, true], '40.00'))).toBe('call');
    expect(why(await say(token, await open(token), [true, true, true], '90.00'))).toBeNull();
    // 90 by link so far: the limit of 500 leaves 410.
    await estimate({ job: pair.job, version: 2, lines: [{ kind: 'work', title: 'Motor', gross: '411.00' }] });
    const card = await open(token);
    expect(card).toMatchObject({ before: '90.00', upTo: '410.00' });
    expect(why(await say(token, card, [true], '411.00'))).toBe('call');
    // A no costs nothing, whatever the limit.
    expect(why(await say(token, card, [false], '0.00'))).toBeNull();
  });

  it.skipIf(!available)('is one press for one thing: its key brought along for another answers nothing', async () => {
    const one = await estimate();
    const token = await w.copy(one.job);
    const key = press();
    expect(why(await say(token, await open(token), [true, true], '71.40', { key }))).toBeNull();
    const two = await estimate({ job: one.job, version: 2 });
    expect(why(await say(token, await open(token), [true, true], '71.40', { key }))).toBe('changed');
    expect((await rows('estimates', { id: two.id }))[0]!['state']).toBe('sent');
    const about = (await w.open(token)).json().asks.about[0].ref as string;
    expect((await door('say', { token, language: 'en-US', about, kind: 'call', key })).statusCode).toBe(409);
    // The same question twice is one, and one of the day's five.
    const again = press();
    for (let i = 0; i < 7; i += 1) expect((await door('say', { token, language: 'en-US', about, kind: 'question', text: 'When?', key: again })).statusCode).toBe(200);
    expect(await rows('answers', { job_id: one.job, kind: 'question' })).toHaveLength(1);
  });

  it.skipIf(!available)('keeps the currency it was agreed in, whatever the business changes to', async () => {
    const { job } = await estimate();
    const token = await w.copy(job);
    expect(why(await say(token, await open(token), [true, false], '47.60'))).toBeNull();
    const set = (currency: string) => w.h.meta.db.updateTable('adminium_connections').set({ currency }).where('id', '=', w.h.connectionId).execute();
    await set('JPY');
    try {
      expect((await cards(token))[0]!.said).toMatchObject({ gross: '47.60', currency: 'EUR' });
    } finally {
      await set('EUR');
    }
  });

  it.skipIf(!available)('is noted for the day it was said, also when that was the last one', async () => {
    const { job } = await estimate({ validUntil: day(-2) });
    const { card, note } = await noting('desk', job);
    const body = { proof: card.proof, choices: [true, true], gross: '71.40', channel: 'phone' };
    expect((await note(body)).statusCode).toBe(409);
    expect((await note({ ...body, saidAt: new Date(Date.now() - 3 * DAY).toISOString() })).statusCode).toBe(200);
  });

  it.skipIf(!available)('is handed out only by somebody who reads what was agreed and what is due as well', async () => {
    const { job } = await estimate();
    const role = (await rolesRepo(w.h.meta).findBySlug('workshop-mechanic'))!;
    const grants = permissionsRepo(w.h.meta);
    for (const ref of ['invoices', 'answers', 'answer_lines']) {
      const table = `${w.h.connectionId}/${await w.id(ref)}`;
      const held = (await grants.find(role.id, 'table', table))!;
      await grants.revoke(role.id, 'table', table);
      expect((await w.ask('mike', '', job)).statusCode, ref).toBe(403);
      expect((await noting('mike', job)).res.statusCode, ref).toBe(403);
      await grants.grant(role.id, 'table', table, held.actions);
    }
    expect((await w.ask('mike', '', job)).statusCode).toBe(200);
  });

  it.skipIf(!available)('forgets the person with the rest of them, and keeps what was agreed', async () => {
    await w.insert('customers', { id: 77, name: 'Uma', email: 'uma@rider.dev' });
    const { job } = await estimate({ jobValues: { customer_id: 77 } });
    const { card, note } = await noting('desk', job);
    expect((await note({ proof: card.proof, choices: [true, true], gross: '71.40', channel: 'phone', name: 'Uma’s partner' })).statusCode).toBe(200);
    const token = await w.copy(job);
    const about = (await w.open(token)).json().asks.about[0].ref as string;
    expect((await door('say', { token, language: 'en-US', about, kind: 'question', text: 'Uma asks', key: press() })).statusCode).toBe(200);
    const gone = await w.call('owner', 'POST', 'privacy/erase', { address: 'uma@rider.dev', confirm: 'uma@rider.dev' });
    expect(gone.statusCode, gone.body).toBeLessThan(300);
    await jobs();
    expect((await rows('answers', { job_id: job })).map((one) => [one['name'], one['question'], one['sent_to'], one['gross'] === null ? null : Number(one['gross'])])).toEqual([[null, null, null, 71.4], [null, null, null, null]]);
  });

  it.skipIf(!available)('takes a call and a question, five a day, and moves nothing', async () => {
    const { job, id } = await estimate();
    const token = await w.copy(job);
    const page = (await w.open(token)).json().asks;
    expect(page.say).toEqual(['call', 'question']);
    const about = page.about[0].ref as string;
    const tell = (more: Record<string, unknown>) => door('say', { token, language: 'en-US', about, kind: 'call', key: press(), ...more });
    expect((await tell({})).statusCode).toBe(200);
    expect((await tell({ kind: 'question', text: 'Can it wait\na month? <b>x</b>' })).statusCode).toBe(200);
    expect((await tell({ kind: 'question' })).statusCode).toBe(422);
    expect((await tell({ kind: 'question', text: 'x'.repeat(501) })).statusCode).toBe(422);
    expect((await tell({ about: (await w.open(await w.copy((await estimate()).job))).json().asks.about[0].ref })).statusCode).toBe(404);
    expect((await rows('answers', { job_id: job })).map((one) => [one['kind'], one['question'], one['estimate_id'], one['gross']])).toEqual([
      ['call', null, null, null],
      ['question', 'Can it wait\na month? <b>x</b>', null, null],
    ]);
    expect((await rows('estimates', { id }))[0]!['state']).toBe('sent');
    for (let i = 0; i < 3; i += 1) expect((await tell({})).statusCode).toBe(200);
    expect((await tell({})).statusCode).toBe(429);
    expect(await rows('answers', { job_id: job })).toHaveLength(5);
  });

  it.skipIf(!available)('answers each of several estimates by itself, on the page of the visit they came with', async () => {
    await w.insert('visits', { id: next + 1, customer_id: 1 });
    const visit = (next += 1);
    const [red, blue] = [await estimate({ jobValues: { visit_id: visit } }), await estimate({ jobValues: { visit_id: visit } })];
    const stranger = await estimate();
    const res = await w.call('desk', 'POST', 'status-links', { connection: w.h.connectionId, table: await w.id('visits'), row: String(visit) });
    expect(res.statusCode, res.body).toBe(200);
    const token = tokenIn(res.json().data.link);
    const both = await cards(token);
    expect(both.map((card) => card.about?.value)).toEqual([`Bike ${String(red.job)}`, `Bike ${String(blue.job)}`]);
    expect(why(await say(token, both[1]!, [false, true], '23.80'))).toBeNull();
    // What is on another job's page is not on this one.
    expect(why(await say(token, await open(await w.copy(stranger.job)), [true, true], '71.40'))).toBe('gone');
    expect((await rows('estimates', { id: red.id }))[0]!['state']).toBe('sent');
    expect((await rows('estimates', { id: blue.id }))[0]!['state']).toBe('answered');
    expect((await rows('answers', { estimate_id: blue.id })).map((one) => Number(one['job_id']))).toEqual([blue.job]);
    // A mechanic who reads only one of the two jobs may not hand out a link that shows both.
    await w.set('jobs', blue.job, { mechanic_id: w.people.nora });
    expect((await w.call('mike', 'POST', 'status-links', { connection: w.h.connectionId, table: await w.id('visits'), row: String(visit) })).statusCode).toBeGreaterThanOrEqual(400);
  });

  it.skipIf(!available)('opens a picture by a handle of its own link, for what is asked now', async () => {
    const cookie = await w.cookie('desk');
    const [file, other] = [await pictureFor(w, cookie, 1), await pictureFor(w, cookie, 2)];
    const { job, id, lines } = await estimate({ lines: [{ title: 'New chain', net: '40.00', tax: '7.60', gross: '47.60', pictures: [file] }, { title: 'Brake pads', net: '20.00', tax: '3.80', gross: '23.80', pictures: [other] }] });
    const [token, foreign] = [await w.copy(job), await w.copy((await estimate()).job)];
    const [handle] = (await open(token)).lines![0]!.pictures;
    const picture = await door('file', { token, handle });
    expect(picture.statusCode, picture.body.slice(0, 200)).toBe(200);
    expect(picture.headers['content-type']).toBe('image/png');
    expect(String(picture.headers['content-security-policy'])).toContain('sandbox');
    expect(handle).not.toContain(file);
    // On another link, changed, for a file the line never named, and once it is taken back.
    expect((await door('file', { token: foreign, handle })).statusCode).toBe(404);
    expect((await door('file', { token, handle: `${handle!.slice(0, -2)}xx` })).statusCode).toBe(404);
    await w.set('estimate_lines', lines[0]!, { pictures: JSON.stringify([other]) });
    expect((await door('file', { token, handle })).statusCode).toBe(404);
    // A file of another row, named by this one, is no picture of this one.
    const [strange] = (await open(token)).lines![0]!.pictures;
    expect((await door('file', { token, handle: strange })).statusCode).toBe(404);
    await w.set('estimate_lines', lines[0]!, { pictures: JSON.stringify([file]) });
    await move('desk', id, 'draft');
    expect((await door('file', { token, handle })).statusCode).toBe(404);
  });

  it.skipIf(!available)('links no terms but an https page', async () => {
    const token = await w.copy((await estimate()).job);
    await w.set('settings', 1, { terms_url: 'javascript:alert(1)' });
    expect((await open(token)).terms).toBeNull();
    await w.set('settings', 1, { terms_url: 'https://bikes.example/terms' });
  });

  it.skipIf(!available)('says what is due once the shop takes payments, and starts none it cannot take', async () => {
    const { job } = await estimate();
    const token = await w.copy(job);
    await w.insert('invoices', { id: job, number: 'R-1', job_id: job, state: 'open', due: '71.40' });
    expect((await w.open(token)).json().pay).toEqual([]);
    await (w.h.meta.db as never as { updateTable: (t: string) => { set: (v: object) => { execute: () => Promise<unknown> } } }).updateTable('adminium_payable_profiles').set({ enabled: 1 }).execute();
    const [due] = (await w.open(token)).json().pay;
    expect(due).toMatchObject({ label: 'R-1', due: '71.40', online: false });
    expect((await door('pay', { token, ref: due.ref })).statusCode).toBe(409);
    expect((await door('pay', { token, ref: 'x' })).statusCode).toBe(409);
    await w.set('invoices', job, { state: 'paid' });
    expect((await w.open(token)).json().pay).toEqual([]);
  });

  it.skipIf(!available)('stops with the link, whatever is sent, and hears no other website', async () => {
    const { job, id } = await estimate();
    const token = await w.copy(job);
    const card = await open(token);
    const body = { token, language: 'en-US', proof: card.proof, choices: [true, true], gross: '71.40', key: press() };
    expect((await door('answer', body, { origin: 'https://evil.example' })).statusCode).toBe(404);
    expect((await door('answer', { ...body, token: 'A'.repeat(32) })).statusCode).toBe(404);
    expect((await w.ask('desk', '/renew', job)).statusCode).toBe(200);
    expect((await door('answer', body)).statusCode).toBe(404);
    expect(await rows('answers', { estimate_id: id })).toEqual([]);
    // No word of the token, of a proof or of a question in the log.
    expect(w.log()).not.toContain(token);
    expect(w.log()).not.toContain(card.proof!);
  });

  it.skipIf(!available)('is heard behind a proxy that passes a host name of its own, from the page alone', async () => {
    const { job, id } = await estimate();
    const token = await w.copy(job);
    const card = await open(token);
    const body = { token, language: 'en-US', proof: card.proof, choices: [true, true], gross: '71.40', key: press() };
    const behind = { host: '127.0.0.1:4600' };
    expect((await door('answer', body, { ...behind, origin: 'https://evil.example' })).statusCode).toBe(404);
    expect(await rows('answers', { estimate_id: id })).toEqual([]);
    const taken = await door('answer', body, behind);
    expect(taken.statusCode, taken.body).toBe(200);
    expect(await rows('answers', { estimate_id: id })).toHaveLength(1);
  });

  it.skipIf(!available)('says where the link was sent, and is told again when the server stopped before it was told', async () => {
    const { job, id } = await estimate();
    const token = await w.copy(job);
    await w.insert('messages', { id: job, kind: 'job_ready', status: 'sent', to: 'ana@rider.dev', customer_id: 1, job_id: job });
    // Everything that hears of saves is deaf for this one answer, as when the process is killed right after it is kept.
    const heard = vi.spyOn(app().issueRows, 'onRecordEvent').mockRejectedValue(new Error('killed'));
    expect(why(await say(token, await open(token), [true, true], '71.40'))).toBeNull();
    heard.mockRestore();
    const [record] = await rows('answers', { estimate_id: id });
    expect(String(record!['sent_to'])).toMatch(/^a[^@]*@/);
    expect(String(record!['sent_to'])).not.toBe('ana@rider.dev');
    const [line] = await rows('answer_lines', { answer_id: record!['id'] });
    await jobs();
    expect(await rows('orders', { answer_line_id: line!['id'] })).toEqual([]);
    await w.h.meta.db.updateTable('adminium_jobs').set({ runAt: 0 }).where('kind', '=', ANSWER_TOLD_JOB).where('status', '=', 'pending').execute();
    await jobs();
    expect(await rows('orders', { answer_line_id: line!['id'] })).toHaveLength(1);
  });

  it.skipIf(!available)('leaves no job behind once it is told', async () => {
    const left = await w.h.meta.db.selectFrom('adminium_jobs').select(['status', sql<string>`payload`.as('payload')]).where('kind', '=', ANSWER_TOLD_JOB).execute();
    expect(left.length).toBeGreaterThan(5);
    expect(left.filter((one) => one.status === 'pending')).toEqual([]);
  });

  it.skipIf(!available)('is a link one person copies twenty times a day at most', async () => {
    const { job } = await estimate();
    let refused = 0;
    for (let i = 0; i < 80 && refused === 0; i += 1) if ((await w.ask('mike', '', job)).statusCode === 429) refused = i;
    expect(refused).toBe(20);
  });
});
