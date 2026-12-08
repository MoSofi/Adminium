// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A SITE SESSION (`kind: 'site'`): the Designer working on an app whose
 * customer side is a site document the engine draws (`apps/<key>/site/`).
 *
 * It is an app session in all but three things:
 *
 *   - it writes only through typed tools, never `write_file` or `edit_file`: a
 *     path jail can't hold a file's contents to the site's rules, so the model
 *     is never handed a free file ({@link siteTools});
 *   - the page is not looked at, and no design or advice lines are said: those
 *     judge screens of the app's own, and a site has none ({@link siteAware});
 *   - the operator's dashboard-only scope lets it through: a site carries no
 *     code, and every apply of it meets the site allow-list
 *     (`templateManifestIssues`, in the app check).
 *
 * Everything else is the app's: the check, build and apply, its versions
 * (`apps/<key>` covers `site/`, but never the published copy in
 * `site/.published/`: only Publish changes what visitors get), its folder and
 * its own actions.
 */
import type { RunnerDeps } from '../runner.js';
import type { DesignerSession } from '../session-store.js';
import type { DesignerTool } from '../tool-types.js';

/** What a site session starts from: a new site by its name, or a site app already in the folder by its key (one of the two). */
export interface SiteStart {
  name?: string | undefined;
  appKey?: string | undefined;
}

/**
 * The app tools a site session keeps: reading, the check and the apply, rows from a file and its picture spots.
 * Never a tool that writes a free file, a screen, a side, a look, a package or code. Its own typed tools, `use_font`
 * among them, are added beside these (`site/tools.ts`).
 */
export const SITE_TOOL_NAMES: readonly string[] = [
  'list_files',
  'read_file',
  'read_reference',
  'read_attachment',
  'ask_person',
  'suggest_next',
  'check_app',
  'apply_app',
  'load_rows',
  'add_spots',
  'remove_spots',
  'fill_spot',
  'use_pictures',
  'make_pictures',
];

export const isSiteSession = (session: Pick<DesignerSession, 'kind'>): boolean => session.kind === 'site';

/**
 * A session's tools out of the app's: a site session keeps only those {@link SITE_TOOL_NAMES} names, each as gated as
 * it was, and takes its own (`site/tools.ts`), each standing in for an app tool of its name; any other session keeps
 * them all.
 */
export function siteTools(session: Pick<DesignerSession, 'kind'>, tools: readonly DesignerTool[], own: () => readonly DesignerTool[] = () => []): DesignerTool[] {
  if (!isSiteSession(session)) return [...tools];
  const mine = own();
  const replaced = new Set(mine.map((tool) => tool.name));
  return [...tools.filter((tool) => SITE_TOOL_NAMES.includes(tool.name) && !replaced.has(tool.name)), ...mine];
}

/** The runner's parts as a site session takes them: no sight, no design, no advice; the rest as an app's. */
export function siteAware(deps: RunnerDeps): RunnerDeps {
  const { advice, design, sight } = deps;
  return {
    ...deps,
    ...(advice === undefined ? {} : { advice: (session: DesignerSession) => (isSiteSession(session) ? [] : advice(session)) }),
    ...(design === undefined ? {} : { design: (session: DesignerSession) => (isSiteSession(session) ? [] : design(session)) }),
    ...(sight === undefined ? {} : { sight: (session: DesignerSession, opts: Parameters<NonNullable<RunnerDeps['sight']>>[1]) => (isSiteSession(session) ? Promise.resolve(null) : sight(session, opts)) }),
  };
}
