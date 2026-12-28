// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';

import { JOB_BACKOFF_BASE_MS, JOB_LOCK_REFRESH_MS, JOB_STALE_LOCK_MS, jobWorkerName, jobsRepo } from '../src/index.js';
import { TEST_DIALECTS, migrateOnly, useMetaDb } from './helpers/db.js';

const T0 = 1_750_000_000_000;

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`jobsRepo [${dialect.name}]`, () => {
    const meta = useMetaDb(dialect, migrateOnly);


    it('enqueues with defaults and round-trips the payload', async () => {
      const jobs = jobsRepo(meta());
      const job = await jobs.enqueue({ kind: 'export.run', payload: { exportId: 'exp_1' } }, T0);
      expect(job).toMatchObject({
        kind: 'export.run',
        status: 'pending',
        priority: 0,
        attempts: 0,
        maxAttempts: 3,
        runAt: T0,
        payload: { exportId: 'exp_1' },
      });
      expect(await jobs.findById(job.id)).toMatchObject({ payload: { exportId: 'exp_1' } });
    });

    it('dedupes by dedupe_key while pending', async () => {
      const jobs = jobsRepo(meta());
      const a = await jobs.enqueue({ kind: 'retention.gc', payload: {}, dedupeKey: 'gc:sessions' }, T0);
      const b = await jobs.enqueue({ kind: 'retention.gc', payload: {}, dedupeKey: 'gc:sessions' }, T0 + 1);
      expect(b.id).toBe(a.id);

      // Completion clears the key so it can be reused.
      await jobs.claim('w1', T0 + 2);
      await jobs.complete(a.id, T0 + 3);
      const c = await jobs.enqueue({ kind: 'retention.gc', payload: {}, dedupeKey: 'gc:sessions' }, T0 + 4);
      expect(c.id).not.toBe(a.id);
    });

    it('takes a key of any length: the same key is one job, another is another, and it is given back when the job ends', async () => {
      const jobs = jobsRepo(meta());
      const long = `row:${'t'.repeat(128)}:${'k'.repeat(400)}`;
      const enqueue = (dedupeKey: string) => jobs.enqueue({ kind: 'x', payload: {}, dedupeKey }, T0);
      const a = await enqueue(long);
      expect(a.dedupeKey).toMatch(/^row:t{75}~[0-9a-f]{40}$/);
      expect((await enqueue(long)).id).toBe(a.id);
      expect((await jobs.active(long))?.id).toBe(a.id);
      expect(await jobs.anyDue([long], T0)).toBe(true);
      // One character away, past everything the column could show.
      const b = await enqueue(`${long.slice(0, -1)}j`);
      expect(b.id).not.toBe(a.id);
      expect(await jobs.active(`${long}k`)).toBeNull();
      expect(await jobs.anyDue([`${long}k`], T0)).toBe(false);
      // The widest that fits is kept as it is; so is one that ends in half of a wide character once it is cut.
      expect((await enqueue('w'.repeat(120))).dedupeKey).toBe('w'.repeat(120));
      const wide = `${'x'.repeat(78)}${'\u{1F600}'.repeat(60)}`;
      const w = await enqueue(wide);
      expect((await jobs.findById(w.id))?.dedupeKey).toBe(w.dedupeKey);
      expect((await enqueue(wide)).id).toBe(w.id);

      await jobs.cancel(a.id, T0);
      expect(await jobs.active(long)).toBeNull();
      expect((await enqueue(long)).id).not.toBe(a.id);
    });

    it.skipIf(dialect.name !== 'sqlite')('still knows a long key an earlier version queued whole', async () => {
      const jobs = jobsRepo(meta());
      const long = `row:${'k'.repeat(400)}`;
      const old = await jobs.enqueue({ kind: 'x', payload: {} }, T0);
      await meta().db.updateTable('adminium_jobs').set({ dedupeKey: long }).where('id', '=', old.id).execute();
      expect((await jobs.enqueue({ kind: 'x', payload: {}, dedupeKey: long }, T0)).id).toBe(old.id);
      expect((await jobs.active(long))?.id).toBe(old.id);
      expect(await jobs.anyDue([long], T0)).toBe(true);
    });

    it('keys that differ by capitals or accents alone are two, though MySQL compares them as one', async () => {
      const jobs = jobsRepo(meta());
      const enqueue = (dedupeKey: string) => jobs.enqueue({ kind: 'x', payload: {}, dedupeKey }, T0);
      const keys = ['row:SKU-a', 'row:SKU-A', 'row:SKU-ä'];
      const ids: string[] = [];
      for (const key of keys) {
        expect(await jobs.active(key), key).toBeNull();
        expect(await jobs.anyDue([key], T0), key).toBe(false);
        ids.push((await enqueue(key)).id);
      }
      expect(new Set(ids).size).toBe(3);
      for (const [at, key] of keys.entries()) {
        expect((await enqueue(key)).id, key).toBe(ids[at]);
        expect((await jobs.active(key))?.id, key).toBe(ids[at]);
      }
      // The first one ends; the others are still theirs.
      await jobs.cancel(ids[0]!, T0);
      expect(await jobs.active(keys[0]!)).toBeNull();
      expect((await enqueue(keys[1]!)).id).toBe(ids[1]);
    });

    it('a worker on a host with a long name claims, refreshes and is told from its neighbour', async () => {
      const jobs = jobsRepo(meta());
      const name = (pid: number) => `${'adminium-server-in-a-long-cluster'.padEnd(63, 'x')}:${String(pid)}`;
      const job = await jobs.enqueue({ kind: 'x', payload: {} }, T0);
      const claimed = await jobs.claim(name(1), T0);
      expect(claimed?.id).toBe(job.id);
      expect(claimed?.lockedBy).toBe(jobWorkerName(name(1)));
      expect(claimed!.lockedBy!.length).toBeLessThanOrEqual(60);
      expect(await jobs.refreshLock(job.id, name(2), T0 + 1)).toBe(false);
      expect(await jobs.refreshLock(job.id, name(1), T0 + 1)).toBe(true);
      expect(jobWorkerName('host:12')).toBe('host:12');
    });

    it('claims by priority desc, then run_at asc, then id asc', async () => {
      const jobs = jobsRepo(meta());
      await jobs.enqueue({ kind: 'low', payload: {}, priority: 0, runAt: T0 - 10 }, T0 - 10);
      const high = await jobs.enqueue({ kind: 'high', payload: {}, priority: 5, runAt: T0 - 5 }, T0 - 5);
      await jobs.enqueue({ kind: 'future', payload: {}, runAt: T0 + 60_000 }, T0);

      const claimed = await jobs.claim('worker-a', T0);
      expect(claimed?.id).toBe(high.id);
      expect(claimed?.status).toBe('running');
      expect(claimed?.attempts).toBe(1);
      expect(claimed?.lockedBy).toBe('worker-a');

      const second = await jobs.claim('worker-a', T0);
      expect(second?.kind).toBe('low');
      // The future job is not due.
      expect(await jobs.claim('worker-a', T0)).toBeNull();
    });

    it('claim is race-safe: two claimers, exactly one wins the single job', async () => {
      const jobs = jobsRepo(meta());
      await jobs.enqueue({ kind: 'once', payload: {} }, T0);

      // Both claimers run the full candidate-SELECT + UPDATE-guard flow
      // concurrently; the guard (`WHERE status='pending'`) lets exactly one in.
      const [a, b] = await Promise.all([jobs.claim('worker-a', T0 + 1), jobs.claim('worker-b', T0 + 1)]);
      const winners = [a, b].filter((j) => j !== null);
      expect(winners).toHaveLength(1);

      const row = await jobs.findById(winners[0]!.id);
      expect(row?.status).toBe('running');
      expect(['worker-a', 'worker-b']).toContain(row?.lockedBy);
      expect(row?.attempts).toBe(1);
    });

    it('reclaims stale running jobs (crashed worker) but not fresh locks', async () => {
      const jobs = jobsRepo(meta());
      const job = await jobs.enqueue({ kind: 'x', payload: {} }, T0);
      await jobs.claim('worker-a', T0);

      // Fresh lock: nothing to claim.
      expect(await jobs.claim('worker-b', T0 + 1_000)).toBeNull();

      // Past the stale threshold the lock is reclaimable.
      const reclaimed = await jobs.claim('worker-b', T0 + JOB_STALE_LOCK_MS + 1);
      expect(reclaimed?.id).toBe(job.id);
      expect(reclaimed?.lockedBy).toBe('worker-b');
      expect(reclaimed?.attempts).toBe(2);
    });

    it('a refreshed lock is not stale; only the holder refreshes, and only while running', async () => {
      const jobs = jobsRepo(meta());
      const job = await jobs.enqueue({ kind: 'x', payload: {} }, T0);
      expect(await jobs.refreshLock(job.id, 'worker-a', T0)).toBe(false); // pending: no lock to push
      await jobs.claim('worker-a', T0);

      const later = T0 + JOB_STALE_LOCK_MS - JOB_LOCK_REFRESH_MS;
      expect(await jobs.refreshLock(job.id, 'worker-b', later)).toBe(false);
      expect((await jobs.findById(job.id))?.lockedAt).toBe(T0);
      expect(await jobs.refreshLock(job.id, 'worker-a', later)).toBe(true);
      expect((await jobs.findById(job.id))?.lockedAt).toBe(later);

      // Past the window measured from the claim, inside it measured from the refresh.
      expect(await jobs.claim('worker-b', T0 + JOB_STALE_LOCK_MS + 1)).toBeNull();
      expect((await jobs.findById(job.id))).toMatchObject({ lockedBy: 'worker-a', attempts: 1 });

      // A holder that stops refreshing loses it, and cannot take it back by refreshing.
      const reclaimed = await jobs.claim('worker-b', later + JOB_STALE_LOCK_MS + 1);
      expect(reclaimed?.lockedBy).toBe('worker-b');
      expect(await jobs.refreshLock(job.id, 'worker-a', later + JOB_STALE_LOCK_MS + 2)).toBe(false);

      await jobs.complete(job.id, later + JOB_STALE_LOCK_MS + 3);
      expect(await jobs.refreshLock(job.id, 'worker-b', later + JOB_STALE_LOCK_MS + 4)).toBe(false);
    });

    it('fail retries with exponential backoff, then lands in failed', async () => {
      const jobs = jobsRepo(meta());
      const job = await jobs.enqueue({ kind: 'x', payload: {}, maxAttempts: 2 }, T0);

      await jobs.claim('w', T0); // attempt 1
      let after = await jobs.fail(job.id, 'boom', T0 + 10);
      expect(after?.status).toBe('pending');
      expect(after?.runAt).toBe(T0 + 10 + JOB_BACKOFF_BASE_MS);
      expect(after?.lastError).toBe('boom');
      expect(after?.lockedBy).toBeNull();

      await jobs.claim('w', after!.runAt); // attempt 2 = max
      after = await jobs.fail(job.id, 'boom again', after!.runAt + 5);
      expect(after?.status).toBe('failed');
      expect(after?.finishedAt).toBe(after!.runAt + 5);
      expect(after?.dedupeKey).toBeNull();
    });

    it('complete marks succeeded and only from running', async () => {
      const jobs = jobsRepo(meta());
      const job = await jobs.enqueue({ kind: 'x', payload: {} }, T0);
      expect(await jobs.complete(job.id, T0)).toBe(false); // not running yet
      await jobs.claim('w', T0);
      expect(await jobs.complete(job.id, T0 + 1)).toBe(true);
      expect((await jobs.findById(job.id))?.status).toBe('succeeded');
    });

    it('says whether a job that holds one of these keys is due or running', async () => {
      const jobs = jobsRepo(meta());
      const enqueue = (key: string, runAt = T0) => jobs.enqueue({ kind: 'x', payload: {}, dedupeKey: key, runAt }, T0);
      await enqueue('x:later', T0 + 60_000);
      await enqueue('x:other');
      const many = Array.from({ length: 600 }, (_, at) => `x:${String(at)}`);
      expect(await jobs.anyDue([], T0)).toBe(false);
      expect(await jobs.anyDue(['x:later', ...many], T0)).toBe(false);
      // Past the first few hundred keys too.
      const job = await enqueue('x:599');
      expect(await jobs.anyDue(many, T0)).toBe(true);
      await jobs.cancel((await jobs.active('x:other'))!.id, T0);
      expect((await jobs.claim('w', T0))?.id).toBe(job.id);
      expect(await jobs.anyDue(many, T0)).toBe(true);
      await jobs.complete(job.id, T0);
      expect(await jobs.anyDue(many, T0)).toBe(false);
    });

    it('cancel works on pending jobs only', async () => {
      const jobs = jobsRepo(meta());
      const job = await jobs.enqueue({ kind: 'x', payload: {} }, T0);
      expect(await jobs.cancel(job.id, T0)).toBe(true);
      expect(await jobs.cancel(job.id, T0)).toBe(false);
      expect((await jobs.findById(job.id))?.status).toBe('cancelled');
    });

    it('startAgain gives a failed job all of its tries again, and touches no other', async () => {
      const jobs = jobsRepo(meta());
      const job = await jobs.enqueue({ kind: 'x', payload: { kept: true }, maxAttempts: 1 }, T0);
      expect(await jobs.startAgain(job.id, T0)).toBe(false);
      await jobs.claim('w', T0);
      expect(await jobs.startAgain(job.id, T0)).toBe(false);
      await jobs.fail(job.id, 'boom', T0);
      expect(await jobs.startAgain(job.id, T0 + 5)).toBe(true);
      expect(await jobs.findById(job.id)).toMatchObject({ status: 'pending', attempts: 0, runAt: T0 + 5, finishedAt: null, lastError: null, payload: { kept: true } });
      expect(await jobs.startAgain(job.id, T0 + 5)).toBe(false);
      expect((await jobs.claim('w', T0 + 5))?.id).toBe(job.id);
    });

    it('gc keeps failed jobs twice as long as succeeded ones', async () => {
      const jobs = jobsRepo(meta());
      const ok = await jobs.enqueue({ kind: 'ok', payload: {} }, T0);
      await jobs.claim('w', T0);
      await jobs.complete(ok.id, T0);

      const bad = await jobs.enqueue({ kind: 'bad', payload: {}, maxAttempts: 1 }, T0);
      await jobs.claim('w', T0);
      await jobs.fail(bad.id, 'x', T0);

      const days = 86_400_000;
      // 31 days later: succeeded goes, failed (2× window) stays.
      expect(await jobs.gc(T0 + 31 * days, 30)).toBe(1);
      expect((await jobs.findById(ok.id))).toBeNull();
      expect((await jobs.findById(bad.id))?.status).toBe('failed');
      // 61 days later: failed goes too.
      expect(await jobs.gc(T0 + 61 * days, 30)).toBe(1);
      expect(await jobs.findById(bad.id)).toBeNull();
    });
  });
}
