// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Designer's start template: the catalog template a new instance was made
 * to remix (adminium.app's "Remix online"), offered once, at the end of the
 * first-run wizard.
 *
 * `ADMINIUM_DESIGNER_START_TEMPLATE` names it (`template-<name>`, or with
 * `@x.y.z`), checked when the environment is read (`config/env.ts`). It goes
 * the way every catalog template goes, never a way of its own: the remix's
 * site session asks the live list for it, downloads it against the list's
 * fingerprint and reviews the package (`designer.startRemix`), and its Remix
 * card is shown. Nothing is written before the owner's yes; a no ends it.
 *
 * A meta tally (`adminium_operator_tallies`) is taken before the session is
 * made, so it is offered once for the instance's life: not again after a
 * restart, not twice for two tabs. An offer that could not start (the list
 * did not answer, it no longer lists the template) gives the tally back.
 * Without a version, the one the list offers now is taken.
 */
import { operatorTalliesRepo, type MetaDb } from '@adminium/meta';

import { ConflictError, NotFoundError } from '../errors.js';
import { sitesEnabled } from '../sites/document.js';
import type { Designer } from './service.js';
import type { Actor } from './tool-types.js';

/** The tally that says the start template was offered. */
export const START_TEMPLATE_TALLY = 'designer-start-template';

export interface StartTemplate {
  key: string;
  /** null: the version the list offers now. */
  version: string | null;
}

export interface StartTemplateDeps {
  meta: MetaDb;
  /** The template as the environment gave it; null when none was given. */
  template: StartTemplate | null;
  /** The version the templates list offers now for a key, or null when it offers none. */
  listedVersion: (key: string) => Promise<string | null>;
  /** Whether this server makes sites: the server's switch when omitted. */
  sitesOn?: (() => boolean) | undefined;
}

/** Whether this instance has a start template that was not offered yet, and can be: sites are on. */
export async function startTemplateWaiting(deps: Pick<StartTemplateDeps, 'meta' | 'template' | 'sitesOn'>): Promise<boolean> {
  if (deps.template === null || !(deps.sitesOn ?? sitesEnabled)()) return false;
  return (await operatorTalliesRepo(deps.meta).get(START_TEMPLATE_TALLY)) === null;
}

/**
 * Offer the start template: a site session that waits on its Remix card, as a remix from the start step's list does.
 * 404 without a template or without sites; 409 once it was offered; a refusal of the remix (not listed, its package
 * not the one listed, its review failed) as the remix says it, with the tally given back.
 */
export async function runStartTemplate(deps: StartTemplateDeps, designer: Pick<Designer, 'startRemix'>, by: Actor): Promise<{ sessionId: string; appKey: string }> {
  const template = deps.template;
  if (template === null) throw new NotFoundError('This server has no start template.', { reason: 'NO_START_TEMPLATE' });
  if (!(deps.sitesOn ?? sitesEnabled)()) throw new NotFoundError('This server does not make sites.', { reason: 'SITES_OFF' });
  const tallies = operatorTalliesRepo(deps.meta);
  if (!(await tallies.claim(START_TEMPLATE_TALLY))) throw new ConflictError('The start template was already offered.', 'CONFLICT', { reason: 'START_TEMPLATE_RAN' });
  try {
    const version = template.version ?? (await deps.listedVersion(template.key));
    if (version === null) throw new NotFoundError(`The templates list does not offer "${template.key}" now.`, { reason: 'NOT_LISTED' });
    const session = await designer.startRemix({ template: { key: template.key, version } }, by);
    return { sessionId: session.id, appKey: session.appKey };
  } catch (error) {
    // It was not offered: the next try may be.
    await tallies.release(START_TEMPLATE_TALLY);
    throw error;
  }
}
