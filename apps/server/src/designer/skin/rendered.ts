// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE LOOK CHECK, AS THE PERSON'S BROWSER SAW IT (K1b in the Designer).
 *
 * `check_skin` reads a skin's files on the server (`reviewSkin`); what only a
 * browser can tell (words hidden, covered, too faint on their ground; a
 * host the skin placed where it can't be read) is read in the Designer's
 * own preview frame, by the kit's DOM checks (`frame-script.ts`). The page
 * posts what they found to the Designer's window, which hands it here
 * (`PUT /designer/sessions/:id/skin/rendered`). The newest report of each
 * session is kept in this server's memory, with the mark of the files the
 * preview wore, so `check_skin` can tell a report of the skin as it is now
 * from one of an earlier version.
 */
import { createHash } from 'node:crypto';

/** One thing the browser found. */
export interface RenderedFinding {
  level: 'must-fix' | 'should-fix' | 'note';
  code: string;
  where: string;
  words: string;
}

export interface RenderedReport {
  /** When it came in. */
  at: number;
  /** The mark of the files the preview wore ({@link filesMark}). */
  mark: string;
  /** The page, from the shop's own root. */
  path: string;
  /** A rules screen: only the contract's rules slots draw there. */
  rules: boolean;
  theme: 'light' | 'dark';
  lang: string;
  findings: RenderedFinding[];
}

/** The most findings one report keeps. */
export const RENDERED_FINDINGS_KEPT = 60;
/** How many sessions' reports are kept at once; the oldest go first. */
const REPORTS_KEPT = 500;

/** A mark of a skin's files (path → base64), the same however they are ordered. */
export function filesMark(files: Readonly<Record<string, string>>): string {
  const hash = createHash('sha256');
  for (const path of Object.keys(files).sort()) hash.update(`${path}\0${files[path] ?? ''}\n`);
  return hash.digest('hex').slice(0, 32);
}

export interface RenderedReports {
  put(sessionId: string, report: RenderedReport): void;
  get(sessionId: string): RenderedReport | null;
  clear(): void;
}

export function createRenderedReports(): RenderedReports {
  const reports = new Map<string, RenderedReport>();
  return {
    put(sessionId, report) {
      reports.delete(sessionId);
      reports.set(sessionId, { ...report, findings: report.findings.slice(0, RENDERED_FINDINGS_KEPT) });
      while (reports.size > REPORTS_KEPT) {
        const first = reports.keys().next().value;
        if (first === undefined) break;
        reports.delete(first);
      }
    },
    get: (sessionId) => reports.get(sessionId) ?? null,
    clear: () => reports.clear(),
  };
}

/** This server's reports: one store for the route that takes them and the tool that reads them. */
export const skinRenderedReports: RenderedReports = createRenderedReports();

/**
 * What `check_skin` says of the browser's half: its findings when the report is of the skin as it is now, or why
 * there is none. `mark` is the files' mark now.
 */
export function renderedInWords(report: RenderedReport | null, mark: string): { words: string; must: number } {
  if (report === null) return { words: 'The look check in the browser has not run: it runs in the person’s preview, once the shop has been shown wearing the skin. Say so if they ask whether it passed.', must: 0 };
  if (report.mark !== mark) return { words: `The look check in the browser is of an earlier version (${report.path}): the preview reads the skin again once it has reloaded. Check again after a moment.`, must: 0 };
  const where = `${report.path} (${report.theme}${report.lang === '' ? '' : `, ${report.lang}`}${report.rules ? ', a rules screen' : ''})`;
  if (report.findings.length === 0) return { words: `The look check in the browser found nothing on ${where}.`, must: 0 };
  const must = report.findings.filter((finding) => finding.level === 'must-fix').length;
  const lines = report.findings.slice(0, 20).map((finding) => `- ${finding.level} [${finding.code}] ${finding.where}: ${finding.words}`);
  if (report.findings.length > 20) lines.push(`- … and ${String(report.findings.length - 20)} more.`);
  return { words: `The look check in the browser, on ${where}:\n${lines.join('\n')}`, must };
}
