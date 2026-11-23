// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE LINES OF A LEAVE RUN, worked out with nothing written. A line's hash is
 * of its result and the rules behind it, and of nothing else: somebody booking
 * March while HR reads a close preview changes no line.
 */

/** What a line's hash is taken over. */
export interface RunLineHash {
  kind: string;
  person: string;
  type: string | null;
  year: number | null;
  policyVersion: string | number | null;
  termVersion: string | null;
  noticeId: string | null;
  carry: number;
  lapse: number;
  held: number;
  /** Each source lot and what it had left. */
  sources: readonly { id: string; left: number }[];
  /** What else this kind of run decides by, in a fixed order. */
  extra?: readonly (string | number | null)[] | undefined;
}

/** One spelling of a line, whatever order its sources were read in. The server hashes it. */
export function lineHashText(line: RunLineHash): string {
  const sources = [...line.sources].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).map((one) => [one.id, one.left]);
  return JSON.stringify([line.kind, line.person, line.type, line.year, line.policyVersion === null ? null : String(line.policyVersion), line.termVersion, line.noticeId, line.carry, line.lapse, line.held, sources, line.extra ?? []]);
}
