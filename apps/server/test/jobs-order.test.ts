// SPDX-License-Identifier: MIT
/**
 * Money first, then what a person waits for on the screen, then the rest,
 * with some hundred mails waiting; and the mails still go out while the
 * others never stop coming.
 */
import { CLOCK_JOB_KINDS, jobPriorityOf, jobsRepo, MONEY_JOB_KINDS, SCREEN_JOB_KINDS } from '@adminium/meta';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { SAMPLE_ADD_KIND, SAMPLE_REMOVE_KIND } from '../src/apps/sample-data.js';
import { INTROSPECT_JOB_KIND } from '../src/connections/introspect.js';
import { EMAIL_SEND_JOB_KIND, enqueueRenderedEmail, SIGN_IN_CODE_TEMPLATE_KEY, SIGN_IN_LINK_TEMPLATE_KEY } from '../src/email/send.js';
import { ADD_ON_DOWNLOAD_KIND } from '../src/jobs/add-on-acquire.js';
import { APP_DOWNLOAD_KIND } from '../src/jobs/app-acquire.js';
import { ASSISTANT_TURN_KIND } from '../src/jobs/assistant-turn.js';
import { DOCUMENT_RENDER_KIND } from '../src/jobs/document-render.js';
import { EXPORT_RUN_KIND } from '../src/jobs/export-run.js';
import { IMPORT_RUN_KIND } from '../src/jobs/import-run.js';
import { LEAVE_REPORT_RUN_KIND } from '../src/jobs/leave-report-run.js';
import { LLM_RUN_KIND } from '../src/jobs/llm-run.js';
import { createJobRegistry } from '../src/jobs/registry.js';
import { JobWorker } from '../src/jobs/worker.js';
import { MEMBERSHIPS_PAUSE_FEE_JOB } from '../src/memberships/give-back.js';
import { MEMBERSHIPS_PERIOD_PAID_JOB, MEMBERSHIPS_SETTLE_JOB } from '../src/memberships/settle-job.js';
import { MEMBERSHIPS_STRAY_JOB } from '../src/memberships/stray.js';
import { PAYMENTS_APP_REFUND_JOB } from '../src/payments/app-refund-queue.js';
import { PAYMENTS_SETTLE_JOB } from '../src/payments/events.js';
import { PAYMENTS_READER_POLL_JOB, registerReaderPollHandler } from '../src/payments/reader-charges.js';
import { PAYMENTS_RECORD_JOB } from '../src/payments/record.js';
import { PAYMENTS_AUTO_REFUND_JOB, PAYMENTS_RECORDED_LATE_JOB } from '../src/payments/refund-moves.js';
import { PAYMENTS_REFUND_JOB } from '../src/payments/refunds.js';
import { PAYMENTS_ROW_LEFT_JOB } from '../src/payments/row-left.js';
import { PAYMENTS_OWED_AGAIN_JOB } from '../src/payments/still-owed.js';
import { PAYMENTS_SWEEP_JOB } from '../src/payments/sweep.js';
import { PAYMENTS_WITHDRAW_FAILED_JOB, PAYMENTS_WITHDRAW_FINISH_JOB, PAYMENTS_WITHDRAW_REFUND_JOB } from '../src/payments/withdrawals.js';
import { PEOPLE_IMPORT_RUN_JOB } from '../src/people-accounts/import-run.js';
import { PRIVACY_EXPORT_KIND } from '../src/privacy/export.js';
import { SIGN_IN_LINK_JOB_KIND } from '../src/public-api/sign-in-link.js';
import { RealtimeHub } from '../src/realtime/hub.js';
import { TIMED_MOVES_JOB_KIND } from '../src/states/timed-moves.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

const T0 = 1_750_000_000_000;
const BACKGROUND = 'translations.fill';

it('the kinds that go first are kinds there are', () => {
  expect([...MONEY_JOB_KINDS].sort()).toEqual([
    PAYMENTS_REFUND_JOB, PAYMENTS_APP_REFUND_JOB, PAYMENTS_AUTO_REFUND_JOB, PAYMENTS_WITHDRAW_REFUND_JOB, PAYMENTS_WITHDRAW_FINISH_JOB, PAYMENTS_WITHDRAW_FAILED_JOB,
    PAYMENTS_OWED_AGAIN_JOB, PAYMENTS_RECORD_JOB, PAYMENTS_RECORDED_LATE_JOB, PAYMENTS_SETTLE_JOB, PAYMENTS_READER_POLL_JOB, PAYMENTS_ROW_LEFT_JOB, PAYMENTS_SWEEP_JOB,
    MEMBERSHIPS_SETTLE_JOB, MEMBERSHIPS_STRAY_JOB, MEMBERSHIPS_PERIOD_PAID_JOB, MEMBERSHIPS_PAUSE_FEE_JOB,
  ].sort());
  expect([...SCREEN_JOB_KINDS].sort()).toEqual([
    IMPORT_RUN_KIND, PEOPLE_IMPORT_RUN_JOB, EXPORT_RUN_KIND, LEAVE_REPORT_RUN_KIND, PRIVACY_EXPORT_KIND, DOCUMENT_RENDER_KIND, INTROSPECT_JOB_KIND,
    APP_DOWNLOAD_KIND, ADD_ON_DOWNLOAD_KIND, SAMPLE_ADD_KIND, SAMPLE_REMOVE_KIND, ASSISTANT_TURN_KIND, LLM_RUN_KIND, SIGN_IN_LINK_JOB_KIND,
  ].sort());
  expect(CLOCK_JOB_KINDS).toEqual([TIMED_MOVES_JOB_KIND]);
  expect([PAYMENTS_REFUND_JOB, IMPORT_RUN_KIND, TIMED_MOVES_JOB_KIND, EMAIL_SEND_JOB_KIND].map(jobPriorityOf)).toEqual([3, 2, 1, 0]);
});

it('the look at a card reader has places of its own', () => {
  const registry = createJobRegistry();
  registerReaderPollHandler(registry, {} as never);
  expect(registry.besideKinds()).toEqual([PAYMENTS_READER_POLL_JOB]);
});

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`the order of the queue on ${engine.name}`, () => {
    let handle: MetaHandle;
    beforeEach(async () => {
      handle = await engine.make();
    });
    afterEach(async () => {
      await handle.destroy();
    });

    /** A server of its own on the store: what it ran, in order. */
    function server(meta = handle.meta, opts: { name?: string; concurrency?: number; clock?: () => number; run?: (kind: string) => void | Promise<void> } = {}) {
      const ran: { kind: string; n: number }[] = [];
      const registry = createJobRegistry();
      for (const kind of [PAYMENTS_REFUND_JOB, IMPORT_RUN_KIND, TIMED_MOVES_JOB_KIND, EMAIL_SEND_JOB_KIND, BACKGROUND]) {
        registry.registerJobHandler(kind, z.object({ n: z.number() }), async ({ n }) => {
          ran.push({ kind, n });
          await opts.run?.(kind);
        });
      }
      const worker = new JobWorker({ meta, registry, hub: new RealtimeHub(), now: opts.clock ?? (() => T0 + 1_000_000), workerId: opts.name ?? 'one:1', concurrency: opts.concurrency ?? 1 });
      return { ran, worker };
    }
    const queue = (kind: string, n: number, at: number, priority?: number) => jobsRepo(handle.meta).enqueue({ kind, payload: { n }, ...(priority === undefined ? {} : { priority }) }, at);
    const mails = async (count: number) => {
      for (let n = 0; n < count; n += 1) await queue(EMAIL_SEND_JOB_KIND, n, T0 + n);
    };

    it('a refund and an import asked for behind 300 mails go before them', async () => {
      await mails(300);
      await queue(IMPORT_RUN_KIND, 1, T0 + 5_000);
      await queue(PAYMENTS_REFUND_JOB, 2, T0 + 5_001);
      const { ran, worker } = server();
      for (let i = 0; i < 4; i += 1) await worker.runOnce();
      expect(ran).toEqual([{ kind: PAYMENTS_REFUND_JOB, n: 2 }, { kind: IMPORT_RUN_KIND, n: 1 }, { kind: EMAIL_SEND_JOB_KIND, n: 0 }, { kind: EMAIL_SEND_JOB_KIND, n: 1 }]);
    }, 60_000);

    it('rows whose time has come are moved within two minutes behind 5,000 mails that take half a second each', async () => {
      const first = await queue(EMAIL_SEND_JOB_KIND, 0, T0);
      const row = await handle.meta.db.selectFrom('adminium_jobs').selectAll().where('id', '=', first!.id).executeTakeFirstOrThrow();
      for (let from = 1; from < 5_000; from += 250) {
        const wave = Array.from({ length: Math.min(250, 5_000 - from) }, (_, i) => ({ ...row, id: `job_wave_${String(from + i).padStart(5, '0')}`, payload: JSON.stringify({ n: from + i }) }));
        await handle.meta.db.insertInto('adminium_jobs').values(wave as never).execute();
      }
      const at = { now: T0 + 1_000 };
      const moved: number[] = [];
      const run = (kind: string): void => {
        if (kind === TIMED_MOVES_JOB_KIND) moved.push(at.now);
        else at.now += 500;
      };
      const { worker } = server(handle.meta, { clock: () => at.now, run });
      for (let i = 0; i < 20; i += 1) await worker.runOnce();
      const due = at.now;
      await queue(TIMED_MOVES_JOB_KIND, 1, due);
      for (let i = 0; i < 300 && moved.length === 0; i += 1) await worker.runOnce();
      expect(moved).toHaveLength(1);
      expect(moved[0]! - due).toBeLessThanOrEqual(120_000);
    }, 120_000);

    it('a sign-in link and a code go before the mails, and wait behind no import asked for later', async () => {
      const mail = (templateKey: string) => enqueueRenderedEmail({ meta: handle.meta, secret: 's'.repeat(32) }, { to: 'mia@example.com', templateKey, locale: 'en_US', rendered: { subject: 'x', html: '<p>x</p>', text: 'x', inline: [] } });
      const said = [];
      for (const key of [SIGN_IN_LINK_TEMPLATE_KEY, SIGN_IN_CODE_TEMPLATE_KEY, 'notification']) said.push((await mail(key))?.priority);
      expect(said).toEqual([2, 2, 0]);
    });

    it('the mails go out, the oldest first, while refunds and imports never stop coming', async () => {
      await mails(300);
      await queue(BACKGROUND, 0, T0 - 1, -10);
      const { ran, worker } = server();
      let at = T0 + 5_000;
      for (let i = 0; i < 40; i += 1) {
        await queue(PAYMENTS_REFUND_JOB, i, (at += 1));
        await queue(IMPORT_RUN_KIND, i, (at += 1));
        await worker.runOnce();
      }
      const of = (kind: string) => ran.filter((one) => one.kind === kind).map((one) => one.n);
      // Every fourth. What may wait for everything gets no turn, however long it has waited.
      expect(of(EMAIL_SEND_JOB_KIND)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
      expect(ran.findIndex((one) => one.kind === EMAIL_SEND_JOB_KIND)).toBe(3);
      expect(of(PAYMENTS_REFUND_JOB)).toEqual(Array.from({ length: 30 }, (_, n) => n));
      expect(of(BACKGROUND)).toEqual([]);
    }, 60_000);

    it('an import waits for its turn as a mail does, where the refunds never stop', async () => {
      await queue(IMPORT_RUN_KIND, 0, T0 + 10);
      await mails(5);
      const { ran, worker } = server();
      for (let i = 0; i < 28; i += 1) {
        await queue(PAYMENTS_REFUND_JOB, i, T0 + 5_000 + i);
        await worker.runOnce();
      }
      expect(ran.filter((one) => one.kind !== PAYMENTS_REFUND_JOB).map((one) => one.kind)).toEqual([...Array.from({ length: 5 }, () => EMAIL_SEND_JOB_KIND), IMPORT_RUN_KIND]);
    }, 60_000);

    it('charges on card readers, however many, keep nothing else waiting, and each is asked again and again', async () => {
      const at = { now: T0 + 1_000_000 };
      const ran: string[] = [];
      const registry = createJobRegistry();
      const again = (reader: string, tick: number) => jobsRepo(handle.meta).enqueue({ kind: PAYMENTS_READER_POLL_JOB, payload: { reader, tick }, runAt: at.now + 1_000 }, at.now);
      registry.registerJobHandler(PAYMENTS_READER_POLL_JOB, z.object({ reader: z.string(), tick: z.number() }), async ({ reader, tick }) => {
        ran.push(reader);
        await again(reader, tick + 1);
      }, { internal: true, beside: true });
      for (const kind of [PAYMENTS_REFUND_JOB, EMAIL_SEND_JOB_KIND, BACKGROUND]) registry.registerJobHandler(kind, z.object({ n: z.number() }), async () => void ran.push(kind));
      const worker = new JobWorker({ meta: handle.meta, registry, hub: new RealtimeHub(), now: () => at.now, workerId: 'one:1', concurrency: 2 });
      const readers = Array.from({ length: 10 }, (_, i) => `reader-${String(i)}`);
      for (const reader of readers) await again(reader, 0);
      at.now += 60_000;
      // Work of the lowest rank (the books, a calendar, mail that comes in) waits, and then a mail and a refund come.
      await queue(BACKGROUND, 0, at.now - 3, -10);
      await queue(EMAIL_SEND_JOB_KIND, 0, at.now - 2);
      await queue(PAYMENTS_REFUND_JOB, 0, at.now - 1);
      for (let i = 0; i < 5; i += 1) {
        await worker.runOnce();
        at.now += 1_000;
      }
      expect(ran.filter((one) => !one.startsWith('reader-'))).toEqual([PAYMENTS_REFUND_JOB, EMAIL_SEND_JOB_KIND, BACKGROUND]);
      // At least eight at a time, each in its turn: 40 looks for the ten in five rounds.
      expect(Math.min(...readers.map((reader) => ran.filter((one) => one === reader).length))).toBeGreaterThanOrEqual(4);
    }, 60_000);

    it('a reader that does not answer keeps the others and the queue going', async () => {
      const ran: string[] = [];
      let answer = (): void => undefined;
      const registry = createJobRegistry();
      registry.registerJobHandler(PAYMENTS_READER_POLL_JOB, z.object({ n: z.number() }), async ({ n }) => {
        if (n < 2) await new Promise<void>((resolve) => { const before = answer; answer = () => { before(); resolve(); }; });
        ran.push(`reader-${String(n)}`);
      }, { internal: true, beside: true });
      registry.registerJobHandler(BACKGROUND, z.object({ n: z.number() }), async () => void ran.push(BACKGROUND));
      const worker = new JobWorker({ meta: handle.meta, registry, hub: new RealtimeHub(), now: () => T0 + 1_000_000, workerId: 'one:1', concurrency: 2 });
      for (let n = 0; n < 3; n += 1) await queue(PAYMENTS_READER_POLL_JOB, n, T0 + n);
      await queue(BACKGROUND, 0, T0 + 10, -10);
      const round = worker.runOnce();
      await vi.waitFor(() => expect([...ran].sort()).toEqual(['reader-2', BACKGROUND].sort()), 10_000);
      answer();
      expect(await round).toBe(4);
    }, 60_000);

    it('two servers on one queue run each job once, the refunds first', async () => {
      await mails(200);
      for (let n = 0; n < 6; n += 1) await queue(PAYMENTS_REFUND_JOB, n, T0 + 5_000 + n);
      const other = await handle.again();
      try {
        const first = server(handle.meta, { concurrency: 2 });
        const second = server(other.meta, { name: 'two:2', concurrency: 2 });
        // One look takes jobs for as long as there are any.
        for (let i = 0; i < 80 && first.ran.length + second.ran.length < 206; i += 1) await Promise.all([first.worker.runOnce(), second.worker.runOnce()]);
        const all = [...first.ran, ...second.ran].map((one) => `${one.kind}:${String(one.n)}`);
        expect(all).toHaveLength(206);
        expect(new Set(all).size).toBe(206);
        // Each server gives every fourth turn to the mail: the six refunds are among the first few of whoever took them.
        for (const { ran } of [first, second]) expect(ran.slice(0, 8).filter((one) => one.kind === PAYMENTS_REFUND_JOB)).toHaveLength(ran.filter((one) => one.kind === PAYMENTS_REFUND_JOB).length);
        const rows = await handle.meta.db.selectFrom('adminium_jobs').select(['status', 'attempts']).execute();
        expect(rows.every((row) => row.status === 'succeeded' && Number(row.attempts) === 1)).toBe(true);
      } finally {
        await other.close();
      }
    }, 90_000);

    it('a refund that fails is tried as often as before and as late, and keeps its place', async () => {
      await mails(20);
      await queue(PAYMENTS_REFUND_JOB, 0, T0 + 5_000);
      let clock = T0 + 10_000;
      const { ran, worker } = server(handle.meta, {
        clock: () => clock,
        run: (kind) => {
          if (kind === PAYMENTS_REFUND_JOB) throw new Error('the service is away');
        },
      });
      await worker.runOnce();
      await worker.runOnce();
      const refund = async () => (await handle.meta.db.selectFrom('adminium_jobs').selectAll().where('kind', '=', PAYMENTS_REFUND_JOB).executeTakeFirstOrThrow());
      expect(ran.map((one) => one.kind)).toEqual([PAYMENTS_REFUND_JOB, EMAIL_SEND_JOB_KIND]);
      expect(await refund()).toMatchObject({ status: 'pending', attempts: 1, maxAttempts: 3, priority: 3 });
      expect(Number((await refund()).runAt)).toBe(clock + 30_000);
      for (const wait of [30_000, 60_000]) {
        clock += wait;
        await worker.runOnce();
        expect(ran.at(-1)?.kind).toBe(PAYMENTS_REFUND_JOB);
      }
      expect(await refund()).toMatchObject({ status: 'failed', attempts: 3 });
    }, 60_000);
  });
}
