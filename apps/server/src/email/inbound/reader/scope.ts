// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHAT IS OURS, for the scrub (`scrub.ts`): every host our links are built on
 * and every address our mail goes out from or comes in at, read fresh for each
 * mail, because any of them can change in settings at any time.
 *
 *   hosts      the public address (`system.publicOrigin`), every app domain
 *              (`surfaces.domains`) and every pages host (`surfaces.pageHosts`)
 *   addresses  the sending From (`email.smtp`), every other From a mail may
 *              choose (`email.senders`), and each mailbox mail is read from
 */
import { settingsRepo, type MetaDb } from '@adminium/meta';

import { bareAddress } from '../../document.js';
import type { ScrubScope } from './scrub.js';

function hostOf(origin: unknown): string | null {
  if (typeof origin !== 'string' || origin === '') return null;
  try {
    return new URL(origin).hostname.toLowerCase();
  } catch {
    return null;
  }
}

export async function mailScrubScope(meta: MetaDb, mailboxes: () => Promise<readonly string[]>): Promise<ScrubScope> {
  const settings = settingsRepo(meta);
  const [origin, domains, pageHosts, smtp, senders, received] = await Promise.all([
    settings.get('system.publicOrigin'),
    settings.get('surfaces.domains'),
    settings.get('surfaces.pageHosts'),
    settings.get('email.smtp'),
    settings.get('email.senders'),
    mailboxes(),
  ]);
  const hosts = new Set<string>();
  const add = (host: string | null): void => {
    if (host !== null && host !== '') hosts.add(host.toLowerCase().replace(/:\d+$/u, ''));
  };
  add(hostOf(origin));
  for (const host of Object.keys(domains ?? {})) add(host);
  for (const host of Object.keys(pageHosts ?? {})) add(host);
  const addresses = new Set<string>();
  if (smtp !== null && typeof smtp.from === 'string' && smtp.from.includes('@')) addresses.add(bareAddress(smtp.from));
  for (const sender of senders ?? []) addresses.add(bareAddress(sender.address));
  for (const address of received) if (address.includes('@')) addresses.add(bareAddress(address));
  return { hosts: [...hosts], addresses: [...addresses] };
}
