// SPDX-License-Identifier: MIT
/**
 * WHAT A STATUS PAGE SHOWS RIGHT AFTER AN ANSWER, on SQLite, PostgreSQL and
 * MySQL: a part is ordered for each yes, and the app's own rules move the job
 * on once one is, each as a job of its own. The page that comes back with the answer
 * already stands where they left it, for whoever answered and for whoever
 * comes too late. The queue runs here as it does in a server that
 * is up, but in the case about one that stands still.
 */
import { STATUS_PAGES_FLOOR } from '@adminium/manifest';
import { automationRunsRepo, automationsRepo, jobsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { Doc } from '../../../packages/manifest/test/status-pages-fixture.js';
import { ISSUES_MAKE_JOB } from '../src/issues/watch.js';
import { LEGS } from './invoicing-install.helpers.js';
import { workshopVisits, type Card } from './status-answers.helpers.js';
import { PUBLIC, statusWorld, type Answer, type StatusWorld } from './status-page.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: STATUS_PAGES_FLOOR }));

const rule = (key: string, column: string, is: unknown, values: Record<string, unknown>): Doc => ({
  key,
  name: key,
  enabled: true,
  trigger: { kind: 'record', event: 'updated', table: 'jobs', changedColumn: column, when: [{ left: { field: column }, op: 'is', right: is }] },
  graph: { version: 1, nodes: [{ id: 't', kind: 'trigger', title: key }, { id: 'a', kind: 'action', title: key, action: { kind: 'record.update', values } }] },
});

/** A yes orders the part, a job with a part ordered goes on the stand by one rule, and gets its price by another that hears the first. */
function workshopThatGoesOn(): Doc {
  const doc = workshopVisits();
  const [jobs, orders] = ['jobs', 'orders'].map((ref) => doc['requiredSchema'].tables.find((table: Doc) => table['ref'] === ref));
  orders.columns.push({ ref: 'job_id', type: 'fk', references: 'jobs', nullable: true });
  doc['issues'][0].values.job_id = { from: 'answer_id.job_id' };
  jobs.columns.push({ ref: 'ordered', type: 'int', default: 0, rules: { rollup: { from: 'orders', via: 'job_id', count: true } } });
  jobs.columns.push({ ref: 'go', type: 'int', default: 0, rules: { announce: true, formula: { if: [{ and: [{ eq: ['state', 'waiting'] }, { gt: ['ordered', 0] }] }, 1, 0] } } });
  doc['automations'] = [rule('goes-on', 'go', 1, { state: 'working' }), rule('priced', 'state', 'working', { total: '99.00' })];
  return doc;
}

let presses = 0;

describe.each(LEGS)('a status page after its answer — %s', (dialect, available) => {
  let w: StatusWorld;
  let next = 100;
  const say = (token: string, card: Card, choices: boolean[], gross: string): Promise<Answer> =>
    w.served.composed.app.inject({ method: 'POST', url: '/x/status/api/answer', headers: { host: 'bikes.example', origin: PUBLIC }, payload: { token, language: 'en-US', proof: card.proof, choices, gross, key: `press-${String((presses += 1)).padStart(16, '0')}` } });
  const table = async (ref: string) => `data/${w.h.connectionId}/${await w.id(ref)}`;

  /** A job whose estimate waits for its answer, and its page as it is opened. */
  async function asked(): Promise<{ token: string; card: Card; job: number }> {
    const job = (next += 1);
    await w.insert('jobs', { id: job, number: `J-${String(job)}`, customer_id: 1, state: 'waiting', bike: 'Red tourer', go: 0 });
    const made = await w.call('desk', 'POST', await table('estimates'), { values: { job_id: job, version: 1 } });
    expect(made.statusCode, made.body).toBe(201);
    const id = Number(made.json().data.id);
    const line = await w.call('desk', 'POST', await table('estimate_lines'), { values: { estimate_id: id, position: 0, kind: 'work', title: 'New chain', urgency: 'now', net: '40.00', tax: '7.60', gross: '47.60' } });
    expect(line.statusCode, line.body).toBe(201);
    const sent = await w.call('desk', 'PATCH', `${await table('estimates')}/${String(id)}`, { values: { state: 'sent' } });
    expect(sent.statusCode, sent.body).toBe(200);
    const token = await w.copy(job);
    const page = (await w.open(token)).json();
    expect(at(page)).toBe('Booked in');
    return { token, job, card: (page.asks.cards as Card[]).find((one) => one.state === 'open')! };
  }
  /** The step a page stands at, and the price on it. */
  const at = (page: { status: { steps: { label: string; state: string }[] } }): string | undefined => page.status.steps.find((step) => step.state === 'now')?.label;
  const price = (page: { status: { show: { label: string; value: { value: string } }[] } }): string | undefined => page.status.show.find((entry) => entry.label === 'Price')?.value.value;

  /** With the queue running, as in a server that is up. */
  async function beside<T>(what: () => Promise<T>): Promise<T> {
    const { worker } = w.served.composed.jobs;
    worker.start();
    try {
      return await what();
    } finally {
      await worker.stop();
    }
  }

  beforeAll(async () => {
    if (!available) return;
    w = await statusWorld(dialect, workshopThatGoesOn());
    await w.h.meta.db.updateTable('adminium_connections').set({ currency: 'EUR' }).where('id', '=', w.h.connectionId).execute();
    await w.insert('settings', { id: 1, online_limit: '500.00', terms_url: 'https://bikes.example/terms' });
  }, 240_000);
  afterAll(async () => {
    if (available) await w?.close();
  });

  it.skipIf(!available)('stands where the app\'s rules moved it, for whoever answered and for whoever comes too late', async () => {
    const { token, card } = await asked();
    const first = (await beside(() => say(token, card, [true], '47.60'))).json();
    expect(first).toMatchObject({ ok: true, why: null, settled: true });
    expect([at(first.page), Number(price(first.page))]).toEqual(['On the stand', 99]);
    expect((first.page.asks.cards as Card[]).map((one) => one.state)).toEqual(['answered']);

    // Somebody else had the same page open since before, and says no: refused, with what was answered.
    const late = (await beside(() => say(token, card, [false], '0.00'))).json();
    expect(late).toMatchObject({ ok: false, why: 'answered', settled: true });
    expect(late.page.asks.cards).toMatchObject([{ state: 'answered', said: { gross: '47.60', lines: [{ title: 'New chain', chosen: true }] } }]);
    expect(at(late.page)).toBe('On the stand');
  });

  it.skipIf(!available)('shows both of two who press at once the same page', async () => {
    const { token, card } = await asked();
    const both = (await beside(() => Promise.all([say(token, card, [true], '47.60'), say(token, card, [true], '47.60')]))).map((res) => res.json());
    expect(both.map((one) => one.why as string | null).sort()).toEqual(['answered', null].sort());
    for (const one of both) expect([one.settled, at(one.page), Number(price(one.page))]).toEqual([true, 'On the stand', 99]);
  });

  it.skipIf(!available)('waits for nobody else: another customer\'s rule still at work and their rows still to be issued hold no answer', async () => {
    const other = await asked();
    const { token, card, job } = await asked();
    const { meta } = w.h;
    const [some] = await automationsRepo(meta).list();
    const runs = automationRunsRepo(meta);
    const record = { connectionId: w.h.connectionId, table: await w.id('jobs'), pk: { id: other.job }, label: 'theirs' };
    const begin = async (key: string, of: typeof record) => (await runs.begin({ automationId: some!.id, dedupeKey: key, origin: 'public', triggerEvent: { event: 'record.updated', origin: 'public', hops: 0, record: of, snapshot: null, occurredAt: Date.now() } }))!;
    const theirs = await begin(`theirs-${String(job)}`, record);
    await runs.start(theirs.id);
    const queued = await jobsRepo(meta).enqueue({ kind: ISSUES_MAKE_JOB, payload: { installId: 'theirs', key: 'order-part', connectionId: w.h.connectionId, rowKey: '999999' }, dedupeKey: `${ISSUES_MAKE_JOB}:theirs:order-part:${String(job)}` });
    await jobsRepo(meta).claim('elsewhere');
    const res = (await beside(() => say(token, card, [true], '47.60'))).json();
    expect([res.settled, at(res.page)]).toEqual([true, 'On the stand']);

    // The same run on this page's own row is waited for.
    const ours = await begin(`ours-${String(job)}`, { ...record, pk: { id: job } });
    await runs.start(ours.id);
    expect((await beside(() => say(token, card, [false], '0.00'))).json()).toMatchObject({ why: 'answered', settled: false });
    for (const run of [ours, theirs]) await runs.finish(run.id, { status: 'cancelled', trace: { version: 1, steps: [], resume: null }, durationMs: 1 });
    await jobsRepo(meta).complete(queued.id);
  });

  it.skipIf(!available)('answers with the page when the wait itself fails: the answer is saved, and the page reads again', async () => {
    const { token, card } = await asked();
    // A run nobody can read, as a hand or an older server may have left it.
    const [some] = await automationsRepo(w.h.meta).list();
    const broken = (await automationRunsRepo(w.h.meta).begin({ automationId: some!.id, dedupeKey: `broken-${dialect}`, origin: 'public', triggerEvent: { event: 'record.updated', origin: 'public', hops: 0, record: null, snapshot: null, occurredAt: Date.now() } }))!;
    await w.h.meta.db.updateTable('adminium_automation_runs').set({ triggerEvent: '{"event":"nothing"}' } as never).where('id', '=', broken.id).execute();
    const res = await beside(() => say(token, card, [true], '47.60'));
    await w.h.meta.db.deleteFrom('adminium_automation_runs').where('id', '=', broken.id).execute();
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toMatchObject({ ok: true, why: null, settled: false });
    expect((res.json().page.asks.cards as Card[]).map((one) => one.state)).toEqual(['answered']);
    expect(w.log()).toContain('could not be waited for');
  });

  it.skipIf(!available)('waits a moment only: a queue that stands still is told, and the answer counts', async () => {
    const { token, card } = await asked();
    const began = Date.now();
    const res = (await say(token, card, [true], '47.60')).json();
    expect(Date.now() - began).toBeLessThan(15_000);
    expect(res).toMatchObject({ ok: true, why: null, settled: false });
    expect(at(res.page)).toBe('Booked in');
    expect((res.page.asks.cards as Card[]).map((one) => one.state)).toEqual(['answered']);
    while ((await w.served.composed.jobs.worker.runOnce()) > 0);
    expect(at((await w.open(token)).json())).toBe('On the stand');
  });
});
