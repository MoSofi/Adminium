// SPDX-License-Identifier: MIT
/**
 * The two jobs behind "Files left behind" on the Record keeping page: a look
 * for files nothing names (once a week, and whenever a Super Admin asks), and
 * the deletion a Super Admin confirmed. Neither runs because the page opened,
 * and nothing is ever deleted unasked.
 *
 * THE DELETION ASKS AGAIN, with the file already in the bin: from then on
 * nothing new can name it, so what is found then still holds a moment later.
 * One something names after all comes back out of the bin. A deletion that
 * stops half way goes on with exactly the files it had in the bin.
 */
import { auditRepo, filesRepo, leftFilesRepo, type EnqueueJobInput, type StoredFile } from '@adminium/meta';
import { z } from 'zod';

import type { JobRegistry } from '../../jobs/registry.js';
import { purgeRowFiles } from '../../privacy/erase-meta.js';
import type { FileStore } from '../store.js';
import { filesLeft, type LeftFilesDeps } from './look.js';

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
  await enqueue({ kind: LEFT_FILES_LOOK_JOB, payload: { lookId }, maxAttempts: ATTEMPTS });
  return true;
}

/** Deletes what a look found. False when it is not the one that stands, or something runs. */
export async function askForDeletion(deps: Pick<LeftFilesDeps, 'meta'>, enqueue: Enqueue, lookId: string, by: { id: string; label: string }, at: number): Promise<boolean> {
  if (!(await leftFilesRepo(deps.meta).ask(lookId, by, at))) return false;
  await enqueue({ kind: LEFT_FILES_DELETE_JOB, payload: { lookId }, maxAttempts: ATTEMPTS });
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
        // A deletion that never came back: what it had in the bin is looked at anew.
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
      for (;;) {
        ctx.signal.throwIfAborted();
        const { ids, again } = await repo.take(lookId, ROUND, now());
        if (ids.length === 0) break;
        const theirs: StoredFile[] = [];
        for (const id of ids) {
          const file = await files.findById(id);
          // One somebody put in the bin meanwhile is the bin's.
          if (file === null || (!again && file.deletedAt !== null)) continue;
          await files.markDeleted(id, now());
          theirs.push(file);
        }
        try {
          const free = new Set((await filesLeft(deps, { now: now(), among: theirs.map((file) => file.id), signal: ctx.signal })).files);
          await purgeRowFiles(deps.meta, deps.storage, theirs.filter((file) => free.has(file.id)).map((file) => file.id), now());
        } catch (error) {
          for (const file of theirs) await files.restore(file.id);
          if (ctx.attempt >= ctx.maxAttempts || ctx.signal.aborted) await end(lookId);
          throw error;
        }
        // Named after all, or bytes that would not go: out of the bin, and off this list.
        const kept: string[] = [];
        for (const file of theirs) if ((await files.restore(file.id)) !== null) kept.push(file.id);
        const gone = theirs.filter((file) => !kept.includes(file.id));
        await repo.settle(lookId, ids, { files: gone.length, bytes: gone.reduce((sum, file) => sum + file.sizeBytes, 0), kept: kept.length });
      }
      return end(lookId);
    },
    { internal: true },
  );

  /** One line in the activity log for the whole of it, by whoever asked. */
  async function end(lookId: string): Promise<{ files: number }> {
    const look = await repo.latest();
    await repo.rest(lookId);
    if (look === null || look.id !== lookId) return { files: 0 };
    await auditRepo(deps.meta).append({ actorKind: 'user', actorId: look.askedBy, actorLabel: look.askedLabel ?? '', category: 'data', action: 'privacy.files-left.delete', changes: { after: { files: look.goneFiles, bytes: look.goneBytes, kept: look.keptFiles } } }, now());
    return { files: look.goneFiles };
  }
}
