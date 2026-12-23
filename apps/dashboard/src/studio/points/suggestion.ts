// SPDX-License-Identifier: MIT
/**
 * "Suggest it for everybody": the address of a new issue in the publisher's
 * public repository, filled in. It is a plain link the person follows in
 * their own browser; this server is never asked and sends nothing.
 *
 * It holds five things and nothing else: the app, its version, the point, the
 * language and the wording typed for it. Not the server's address, not the
 * business, not who checked the point. The words around them are English, for
 * whoever reads the issue.
 */

/** The longest address GitHub still opens; past it, it answers "URI too long". */
export const SUGGESTION_URL_MAX = 8000;

export interface Suggestion {
  app: string;
  version: string;
  point: string;
  /** The wording's language, as a tag (`de-DE`). */
  language: string;
  wording: string;
}

/** A repository on GitHub and nothing more: no other host, no deeper path, no query. */
function isRepository(address: string): boolean {
  if (!URL.canParse(address)) return false;
  const url = new URL(address);
  return url.href === address && url.protocol === 'https:' && url.host === 'github.com' && /^\/[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(address.slice(url.origin.length));
}

/** What the issue will say, shown to the person before they open it. */
export function suggestionText(one: Suggestion): string {
  return [`App: ${one.app}`, `Version: ${one.version}`, `Point: ${one.point}`, `Language: ${one.language}`, '', 'Suggested wording:', '', one.wording.trim()].join('\n');
}

/** The new issue's address; null for a repository that is not a plain GitHub one. */
export function suggestionUrl(repository: string, one: Suggestion): string | null {
  if (!isRepository(repository)) return null;
  const query = new URLSearchParams({ title: `Point to check: ${one.point} (${one.language})`, body: suggestionText(one) });
  return `${repository}/issues/new?${query.toString()}`;
}
