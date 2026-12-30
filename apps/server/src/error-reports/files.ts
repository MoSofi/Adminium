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
/** Sent batches are kept this long, for the settings page... */
export const SENT_KEPT_MS = 90 * 24 * 3_600_000;
/** ...and never more of them than this. */
export const SENT_KEPT = 2_000;
/** The list is cut back once in so many sends. */
const TRIM_EVERY = 50;

const CRASH_FILE = /^crash-\d{1,16}\.json$/;

export interface SentBatch {
  at: number;
  batch: ErrorBatch;
}

export function errorReportFiles(dataDir: string) {
  const dir = join(dataDir, ERROR_REPORTS_DIR);
  const sentFile = join(dir, 'sent.jsonl');
  let sends = 0;

  async function sent(): Promise<SentBatch[]> {
    let raw: string;
    try {
      raw = await readFile(sentFile, 'utf8');
    } catch {
      return [];
    }
    const rows: SentBatch[] = [];
    for (const line of raw.split('\n')) {
      if (line === '') continue;
      try {
        const row = JSON.parse(line) as { at?: unknown; batch?: unknown };
        const batch = errorBatchSchema.safeParse(row.batch);
        if (typeof row.at === 'number' && batch.success) rows.push({ at: row.at, batch: batch.data });
      } catch {
        // A line cut short by a full disk or a crash: the others still stand.
      }
    }
    return rows;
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
      const rows = await sent();
      const kept = rows.filter((row) => row.at > at - SENT_KEPT_MS).slice(-SENT_KEPT);
      if (kept.length === rows.length) return;
      await writeFile(`${sentFile}.partial`, kept.map((row) => `${JSON.stringify(row)}\n`).join(''), { mode: 0o600 });
      await rename(`${sentFile}.partial`, sentFile);
    },

    /** The batches sent, newest first. */
    async sent(limit: number): Promise<{ total: number; rows: SentBatch[] }> {
      const rows = await sent();
      return { total: rows.length, rows: rows.reverse().slice(0, limit) };
    },
  };
}

export type ErrorReportFiles = ReturnType<typeof errorReportFiles>;
