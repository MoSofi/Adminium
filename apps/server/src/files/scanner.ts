// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE SCANNER SEAM: where a file a stranger sent can be handed to a malware
 * scanner the owner runs, before it is kept.
 *
 * Adminium ships no scanner. A scanner holds its whole signature list in
 * memory, which is too heavy for a small server or the desktop app. What it
 * ships is the type check by content, pictures written again from their own
 * pixels, and everything else as a download. A scanner is an addition the
 * owner sets up; this is the shape it is called through.
 *
 * WHAT EACH ANSWER MEANS, and what a caller must do with it:
 *   - `clean`: the scanner looked and found nothing. Never "safe", only that.
 *   - `found`: it found something, named in its own words. The file is not
 *     kept, and the reason is.
 *   - `unavailable`: a scanner is set up and could not answer (down, too slow,
 *     refused the file). The file is kept, marked "not scanned", and is a
 *     download only. It is never shown as checked.
 * With no scanner set up, there is no answer at all ({@link NO_SCANNER}), and
 * a caller says so ("no scanner"), which is not the same as "not scanned".
 */

/** What a scanner said about one file. */
export type ScanVerdict = { verdict: 'clean' } | { verdict: 'found'; name: string } | { verdict: 'unavailable'; reason: string };

/**
 * One file to scan: its bytes, held whole (a mail's part) or read as they are
 * scanned (a kept upload, `open`), and what it is called, for the scanner's
 * own log.
 */
export type ScanInput = { bytes: Uint8Array; name: string } | { open: () => Promise<AsyncIterable<Uint8Array>>; name: string };

export interface FileScanner {
  /** Whether a scanner is set up at all. */
  configured(): Promise<boolean>;
  /** Scans one file. Never throws: a scanner that fails is `unavailable`. */
  scan(input: ScanInput): Promise<ScanVerdict>;
}

/** How a kept file stands, as its row says: scanned clean, no scanner, a scanner that could not answer, or found. */
export type ScanState = 'clean' | 'none' | 'not-scanned' | 'found';

/** The longest name of a finding kept. */
export const SCAN_NAME_MAX = 200;

/** No scanner: every file is `none`. */
export const NO_SCANNER: FileScanner = {
  configured: async () => false,
  scan: async () => ({ verdict: 'unavailable', reason: 'no-scanner' }),
};

/** One file through the scanner, as the state its row keeps. A scanner that throws counts as one that could not answer. */
export async function scanState(scanner: FileScanner, input: ScanInput): Promise<{ state: ScanState; name: string | null }> {
  let configured: boolean;
  try {
    configured = await scanner.configured();
  } catch {
    return { state: 'not-scanned', name: null };
  }
  if (!configured) return { state: 'none', name: null };
  let answer: ScanVerdict;
  try {
    answer = await scanner.scan(input);
  } catch {
    return { state: 'not-scanned', name: null };
  }
  if (answer.verdict === 'clean') return { state: 'clean', name: null };
  if (answer.verdict === 'found') {
    // eslint-disable-next-line no-control-regex -- a scanner's words, kept as plain text
    const name = answer.name.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, SCAN_NAME_MAX);
    return { state: 'found', name: name === '' ? null : name };
  }
  return { state: 'not-scanned', name: null };
}
