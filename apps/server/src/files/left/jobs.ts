// SPDX-License-Identifier: MIT
/**
 * The two jobs behind "Files left behind" on the Record keeping page: a look
 * for files nothing names (once a week, and whenever a Super Admin asks), and
 * the deletion a Super Admin confirmed. Neither runs because the page opened,
 * and nothing is ever deleted unasked.
 *
 * THE DELETION ASKS AGAIN, with the file already in the bin: from then on
 * nothing new can name it, so what is found then still holds a moment later.
 * One something names after all comes back out of the bin, and one somebody
 * took out of it meanwhile stays. A deletion that stops half way goes on with
 * exactly the files it had in the bin, and whatever becomes of it, the
 * activity log says how many went.
 */
import { auditRepo, filesRepo, leftFilesRepo, type EnqueueJobInput, type StoredFile } from '@adminium/meta';
import { z } from 'zod';

import type { JobRegistry } from '../../jobs/registry.js';
import { purgeRowFiles } from '../../privacy/erase-meta.js';
import type { FileStore } from '../store.js';
import { filesLeft, type LeftFilesDeps, type LeftFilesFound } from './look.js';

export const LEFT_FILES_LOOK_JOB = 'files-left-look';
export const LEFT_FILES_DELETE_JOB = 'files-left-delete';
export const LEFT_FILES_SCHEDULE = 'files-left-look';
/** Sunday, before the morning. */
export const LEFT_FILES_CRON = '20 4 * * 0';
/** A look or a deletion that has not ended by then has stopped: another may begin. */
const STOPPED_AFTER_MS = 6 * 3_600_000;
const ATTEMPTS = 3;
/** Files one round has in the bin while it asks: each round reads every place once, so not few. */
const ROUND = 2_000;

export interface LeftFilesJobDeps extends LeftFilesDeps {
  storage: FileStore;
  now?: () => number;
}

type Enqueue = (job: EnqueueJobInput) => Promise<unknown>;

/** Begins a look. False while one, or a deletion, still runs. */
export async function askForLook(deps: Pick<LeftFilesDeps, 'meta'>, enqueue: Enqueue, at: number): Promise<boolean> {
  const repo = leftFilesRepo(deps.meta);
  const last = await repo.latest();
  if (last !== null && (last.state === 'looking' || last.state === 'deleting') && at - Math.max(last.startedAt, last.goneAt ?? 0) < STOPPED_AFTER_MS) return false;
  const lookId = await repo.begin(at);
  try {
    await enqueue({ kind: LEFT_FILES_LOOK_JOB, payload: { lookId }, maxAttempts: ATTEMPTS });
  } catch (error) {
    await repo.failed(lookId, at);
    throw error;
  }
  return true;
}

/** Deletes what a look found. False when it is not the one that stands, or something runs. */
export async function askForDeletion(deps: Pick<LeftFilesDeps, 'meta'>, enqueue: Enqueue, lookId: string, by: { id: string; label: string }, at: number): Promise<boolean> {
  if (!(await leftFilesRepo(deps.meta).ask(lookId, by, at))) return false;
  try {
    await enqueue({ kind: LEFT_FILES_DELETE_JOB, payload: { lookId }, maxAttempts: ATTEMPTS });
  } catch (error) {
    await leftFilesRepo(deps.meta).rest(lookId);
    throw error;
  }
  return true;
}

const payload = z.object({ lookId: z.string().min(1) });

export function registerLeftFilesJobs(registry: JobRegistry, deps: LeftFilesJobDeps): void {
  const now = deps.now ?? Date.now;
  const repo = leftFilesRepo(deps.meta);
  const files = filesRepo(deps.meta);

  registry.registerJobHandler(
    LEFT_FILES_LOOK_JOB,
    payload,
    async ({ lookId }, ctx) => {
      try {
        // A deletion that never came back: its line is written, and what it had in the bin is looked at anew.
        for (const id of await repo.stopped(now() - STOPPED_AFTER_MS)) await end(id);
        for (const id of await repo.taken()) await files.restore(id);
        const found = await filesLeft(deps, { now: now(), signal: ctx.signal });
        await repo.found(lookId, found.files, found.unread, now());
        return { files: found.files.length };
      } catch (error) {
        if (ctx.attempt >= ctx.maxAttempts || ctx.signal.aborted) await repo.failed(lookId, now());
        throw error;
      }
    },
    { internal: true },
  );

  registry.registerJobHandler(
    LEFT_FILES_DELETE_JOB,
    payload,
    async ({ lookId }, ctx) => {
      if ((await repo.find(lookId))?.state !== 'deleting') return { files: 0 };
      try {
        while (await round(lookId, ctx.signal));
      } catch (error) {
        if (ctx.attempt >= ctx.maxAttempts || ctx.signal.aborted) await end(lookId);
        throw error;
      }
      return end(lookId);
    },
    { internal: true },
  );

  /** The next files of the list, asked about once more and deleted. False when there are none, or when nothing can be told. */
  async function round(lookId: string, signal: AbortSignal): Promise<boolean> {
    signal.throwIfAborted();
    const { ids, again } = await repo.take(lookId, ROUND, now());
    if (ids.length === 0) return false;
    const theirs: StoredFile[] = [];
    // Those a round that stopped had deleted already.
    let before = 0;
    for (const id of ids) {
      const file = await files.findById(id);
      if (file === null) before += again ? 1 : 0;
      // One somebody put in the bin meanwhile is the bin's.
      else if (again || file.deletedAt === null) {
        await files.markDeleted(id, now());
        theirs.push(file);
      }
    }
    let found: LeftFilesFound | null = null;
    let failure: unknown;
    try {
      found = await filesLeft(deps, { now: now(), among: theirs.map((file) => file.id), signal });
      const free = new Set(found.files);
      for (const { id } of theirs) {
        // Still in the bin? Somebody may have taken it out while the rest was asked about.
        if (free.has(id) && ((await files.findById(id))?.deletedAt ?? null) !== null) await purgeRowFiles(deps.meta, deps.storage, [id], now());
      }
    } catch (error) {
      failure = error;
    }
    // Named after all, bytes that would not go, or a round that stopped: out of the bin.
    const kept = new Set<string>();
    for (const file of theirs) if ((await files.restore(file.id)) !== null) kept.add(file.id);
    const gone = theirs.filter((file) => !kept.has(file.id));
    const went = { files: before + gone.length, bytes: gone.reduce((sum, file) => sum + file.sizeBytes, 0) };
    if (found === null || failure !== undefined) {
      // What went is counted now; the rest is asked about again.
      await repo.settle(lookId, ids.filter((id) => !kept.has(id)), { ...went, kept: 0 });
      throw failure;
    }
    if (found.stopped) {
      await repo.settle(lookId, ids.filter((id) => !kept.has(id)), { ...went, kept: 0 });
      await repo.inTheWay(lookId, found.unread);
      return false;
    }
    await repo.settle(lookId, ids, { ...went, kept: kept.size });
    return true;
  }

  /** One line in the activity log for the whole of it, by whoever asked. */
  async function end(lookId: string): Promise<{ files: number }> {
    const look = await repo.find(lookId);
    if (look?.state !== 'deleting') return { files: 0 };
    await auditRepo(deps.meta).append({ actorKind: 'user', actorId: look.askedBy, actorLabel: look.askedLabel ?? '', category: 'data', action: 'privacy.files-left.delete', changes: { after: { files: look.goneFiles, bytes: look.goneBytes, kept: look.keptFiles } } }, now());
    await repo.rest(lookId);
    return { files: look.goneFiles };
  }
}
