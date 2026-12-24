// SPDX-License-Identifier: MIT
/**
 * ONE ADD-ON PAGE KEPT ON THIS PHONE, for as long as it is open: its worker
 * asked for the newest files, its frame and its rows written, and asked again
 * when the signal is back, when somebody looks at the page again, and every
 * quarter of an hour.
 *
 * While any add-on's page still has saves to send, a newer version of the
 * files waits (`held`): they share one worker, and the page that made a save
 * is the one that says how it ended. A save the server refused holds nothing
 * back: it may stay for days until somebody looks at it. Nor does one whose
 * add-on is gone, or was installed anew: no page sends it any more, and the
 * person is told so once.
 */
import { openOfflinePage, type OfflineAnswer } from '@adminium/app-kit/offline';
import type { QueryClient } from '@tanstack/react-query';

import type { AddOnPageKept } from '../add-ons/data-kit/context.js';
import { addOnKitQuery } from '../add-ons/data-kit/resolve.js';
import { notYetTold, waitingSaves } from '../add-ons/deviceSaves.js';
import { api } from '../app/api.js';
import { addOnNavOf, bootstrapQuery, readBootstrap, type AddOnNavPage, type BootstrapData } from '../app/bootstrap.js';
import type { AddOnDto } from '../studio/add-ons/addOnsApi.js';
import { markKept } from './mark.js';
import { bundleOf, FOLDER, onSignal, pageFrame, refused, signalNow } from './open.js';

const AGAIN = 15 * 60_000;

export interface AddOnPageAsked {
  page: AddOnNavPage;
  address: string;
  install: string | null;
  addOn: AddOnDto;
}

/** Null when the page's own tables can't be read: then nothing of it is kept, and the page says why itself. */
export async function keepAddOnPage(client: QueryClient, asked: AddOnPageAsked): Promise<AddOnPageKept | null> {
  const { page, address, install } = asked;
  const limits = page.offline;
  const session = (): BootstrapData | undefined => client.getQueryData<BootstrapData>(bootstrapQuery().queryKey);
  const person = session()?.user.id;
  if (limits === undefined || person === undefined) return null;
  const kitQuery = addOnKitQuery(page.addOnKey, install);
  const kit = asked.addOn.hostApi === 2 ? await client.ensureQueryData(kitQuery).catch(() => undefined) : null;
  if (kit === undefined) return null;

  /** The add-on as the server lists it now: what a newer version's frame must name. */
  let newest = asked.addOn;
  let waiting = false;
  const offline = openOfflinePage({
    owner: { scope: FOLDER, page: `${address}/${page.ref}`, connection: kit?.connectionId ?? page.connectionId ?? '', install: install ?? '', person },
    limits: { hours: limits.hours, rows: limits.rows },
    frame: () => {
      const now = session()!;
      const row = addOnNavOf(now).pages.find((one) => one.addOnKey === page.addOnKey && one.ref === page.ref && (one.address === undefined || one.address === address)) ?? page;
      return pageFrame({ bootstrap: now, page: row, address, addOn: newest, install, kit: client.getQueryData(kitQuery.queryKey) ?? kit });
    },
    now: () => new Date(),
    held: () => waiting,
    fromPhone: signalNow() !== 'live',
  });

  let tell: ((saves: number) => void) | undefined;
  /** Whether a save still waits that a page of the menu will send. */
  const savesWait = async (): Promise<boolean> => {
    const found = await waitingSaves(person, addOnNavOf(session()!).pages);
    if (found.waiting > 0 || found.stranded.length === 0) return found.waiting > 0;
    // The menu here may be older than an add-on another tab has just opened: asked anew before anything is given up.
    const now = await readBootstrap(undefined, person).catch(() => null);
    if (now?.user.id !== person) return true;
    const { waiting: still, stranded } = await waitingSaves(person, addOnNavOf(now).pages);
    const saves = tell === undefined ? 0 : notYetTold(stranded);
    if (saves > 0) tell?.(saves);
    return still > 0;
  };

  const look = async (): Promise<void> => {
    // Without a word from the server there is nothing to renew: the page has just opened from what is here.
    if (signalNow() === 'away' || signalNow() === 'refused' || session()?.user.id !== person) return;
    waiting = await savesWait().catch(() => false);
    const list = await api.get<{ addOns: AddOnDto[] }>('/api/v1/add-ons').catch(() => null);
    const row = list?.addOns.find((one) => one.key === page.addOnKey && (install === null || one.installId === undefined || one.installId === install) && bundleOf(one, page) !== undefined);
    if (row !== undefined) newest = row;
    const answer: OfflineAnswer = await offline.renew();
    if (answer.state === 'kept' || answer.state === 'held') markKept(person);
    else if (answer.state === 'refused' && answer.status !== undefined) await refused(answer, person);
  };

  return {
    offline,
    reads: limits.reads,
    rows: limits.rows,
    person,
    look,
    watch: (told) => {
      tell = told;
      const again = () => void look();
      const seen = () => {
        if (document.visibilityState === 'visible') again();
      };
      again();
      const timer = setInterval(again, AGAIN);
      const off = onSignal(again);
      window.addEventListener('online', again);
      document.addEventListener('visibilitychange', seen);
      return () => {
        clearInterval(timer);
        off();
        window.removeEventListener('online', again);
        document.removeEventListener('visibilitychange', seen);
      };
    },
  };
}
