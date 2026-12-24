// SPDX-License-Identifier: MIT
/**
 * ONE ADD-ON PAGE KEPT ON THIS PHONE, for as long as it is open: its worker
 * asked for the newest files, its frame and its rows written, and asked again
 * when the signal is back, when somebody looks at the page again, and every
 * quarter of an hour.
 *
 * While any add-on's page still has saves to send, a newer version of the
 * files waits (`held`): they share one worker, and the page that made a save
 * is the one that says how it ended.
 */
import { openOfflinePage, type OfflineAnswer, type OfflinePage } from '@adminium/app-kit/offline';
import type { QueryClient } from '@tanstack/react-query';

import { addOnKitQuery } from '../add-ons/data-kit/resolve.js';
import { unsentSaves } from '../add-ons/deviceSaves.js';
import { api } from '../app/api.js';
import { addOnNavOf, bootstrapQuery, type AddOnNavPage, type BootstrapData } from '../app/bootstrap.js';
import type { AddOnDto } from '../studio/add-ons/addOnsApi.js';
import { markKept } from './mark.js';
import { bundleOf, FOLDER, onSignal, pageFrame, refused, signalNow } from './open.js';

const AGAIN = 15 * 60_000;

export interface AddOnPageKept {
  readonly offline: OfflinePage;
  /** The tables whose rows may be kept, by the add-on's own names. */
  readonly reads: readonly string[];
  readonly rows: number;
  /** Asks the worker now: the last save has gone, or the page was just opened. */
  look(): Promise<void>;
  /** Hears the signal and the clock until the answer is called. */
  watch(): () => void;
}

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
    owner: { scope: FOLDER, page: `${address}/${page.ref}`, connection: kit?.connectionId ?? page.connectionId ?? '', person },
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

  const look = async (): Promise<void> => {
    // Without a word from the server there is nothing to renew: the page has just opened from what is here.
    if (signalNow() === 'away' || signalNow() === 'refused' || session()?.user.id !== person) return;
    waiting = (await unsentSaves(person).catch(() => 0)) > 0;
    const list = await api.get<{ addOns: AddOnDto[] }>('/api/v1/add-ons').catch(() => null);
    const row = list?.addOns.find((one) => one.key === page.addOnKey && (install === null || one.installId === undefined || one.installId === install) && bundleOf(one, page) !== undefined);
    if (row !== undefined) newest = row;
    const answer: OfflineAnswer = await offline.renew();
    if (answer.state === 'kept' || answer.state === 'held') markKept(person);
    else if (answer.state === 'refused' && answer.status !== undefined) await refused(answer);
  };

  return {
    offline,
    reads: limits.reads,
    rows: limits.rows,
    look,
    watch: () => {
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
