// SPDX-License-Identifier: MIT
/**
 * What error reports keep on this server's own disk, under
 * `<data>/error-reports/`:
 *
 *   crash-<time>.json     a crash's report, written as the process ends and sent after the restart
 *   sent.jsonl            every batch that was sent, as it was sent: what Settings → Error reports lists
 *   public-packages.json  packages found in the public catalogue (`catalogue.ts`)
 *
 * Only reports: a crash's message is dropped before anything is written.
 */
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { appendFile, mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { errorBatchSchema, errorReportSchema, type ErrorBatch, type ErrorReport } from './format.js';

export const ERROR_REPORTS_DIR = 'error-reports';

/** Crashes that wait at most: a server that dies at every start writes no more than this. */
export const CRASHES_KEPT = 20;
/** Sent batches are kept this long, for the settings page: at one every ten minutes, some 13,000 small lines. */
export const SENT_KEPT_MS = 90 * 24 * 3_600_000;
/** The list is cut back once in so many sends. */
const TRIM_EVERY = 50;

/** One whole line of the list. */
const SENT_LINE = /^\{"at":(\d{1,16}),"batch":\{.*\}\}$/;
const CRASH_FILE = /^crash-\d{1,16}\.json$/;

export interface SentBatch {
  at: number;
  batch: ErrorBatch;
}

export function errorReportFiles(dataDir: string) {
  const dir = join(dataDir, ERROR_REPORTS_DIR);
  const sentFile = join(dir, 'sent.jsonl');
  let sends = 0;

  /** The lines kept, oldest first, each with its day; the rest of a line is read only where it is shown. */
  async function lines(now: number): Promise<{ all: number; kept: { at: number; line: string }[] }> {
    const raw = await readFile(sentFile, 'utf8').catch(() => '');
    const all = raw.split('\n').filter((line) => line !== '');
    const kept = all.flatMap((line) => {
      // A line cut short by a full disk or a crash: the others still stand.
      const at = SENT_LINE.exec(line);
      return at === null || Number(at[1]) <= now - SENT_KEPT_MS ? [] : [{ at: Number(at[1]), line }];
    });
    return { all: all.length, kept };
  }

  /** Take off the list what is older than it is kept. */
  async function trim(now: number): Promise<void> {
    const { all, kept } = await lines(now);
    if (kept.length === all) return;
    await writeFile(`${sentFile}.partial`, kept.map((one) => `${one.line}\n`).join(''), { mode: 0o600 });
    await rename(`${sentFile}.partial`, sentFile);
  }

  return {
    dir,
    publicPackages: join(dir, 'public-packages.json'),

    /** Write a crash's report now, before the process ends: nothing here may wait or throw. */
    keepCrash(report: ErrorReport, at: number): void {
      try {
        mkdirSync(dir, { recursive: true, mode: 0o700 });
        if (readdirSync(dir).filter((name) => CRASH_FILE.test(name)).length >= CRASHES_KEPT) return;
        writeFileSync(join(dir, `crash-${String(at)}.json`), JSON.stringify(report), { mode: 0o600 });
      } catch {
        // The process is ending: a report that cannot be kept is not worth another error.
      }
    },

    /** The crashes that wait, and take them off the disk. */
    async takeCrashes(): Promise<ErrorReport[]> {
      const names = await readdir(dir).catch(() => [] as string[]);
      const reports: ErrorReport[] = [];
      for (const name of names.filter((one) => CRASH_FILE.test(one)).sort()) {
        try {
          const parsed = errorReportSchema.safeParse(JSON.parse(await readFile(join(dir, name), 'utf8')));
          if (parsed.success) reports.push(parsed.data);
        } catch {
          // Half written: nothing to send.
        }
        await rm(join(dir, name), { force: true });
      }
      return reports;
    },

    /** Note a batch that was taken by the receiver, word for word. */
    async keepSent(batch: ErrorBatch, at: number): Promise<void> {
      await mkdir(dir, { recursive: true, mode: 0o700 });
      await appendFile(sentFile, `${JSON.stringify({ at, batch })}\n`, { mode: 0o600 });
      sends += 1;
      if (sends % TRIM_EVERY !== 1) return;
      await trim(at);
    },

    trim,

    /**
     * The batches sent, newest first: `limit` of them, from the ones before
     * `before` on. `next` is where the following ones begin, null after the
     * last. Two sent in one millisecond are never parted, or the second would
     * be passed over.
     */
    async sent(limit: number, before: number | null, now: number): Promise<{ total: number; rows: SentBatch[]; next: number | null }> {
      const { kept } = await lines(now);
      const rest = kept.filter((one) => before === null || one.at < before).reverse();
      let count = Math.min(limit, rest.length);
      while (count > 0 && count < rest.length && rest[count]!.at === rest[count - 1]!.at) count += 1;
      const rows = rest.slice(0, count).flatMap(({ at, line }) => {
        try {
          const batch = errorBatchSchema.safeParse((JSON.parse(line) as { batch?: unknown }).batch);
          return batch.success ? [{ at, batch: batch.data }] : [];
        } catch {
          return [];
        }
      });
      return { total: kept.length, rows, next: count < rest.length ? rest[count - 1]!.at : null };
    },
  };
}

export type ErrorReportFiles = ReturnType<typeof errorReportFiles>;
