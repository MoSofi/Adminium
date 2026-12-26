// SPDX-License-Identifier: MIT
/**
 * ROWS THAT ARE SHOWN AGAIN WITHOUT A SIGNAL (`host.data.useKept`): a list as
 * `useRecords` reads it, whose last answer is kept on this phone for the
 * person signed in (`@adminium/app-kit/offline`).
 *
 * Only the tables the page's `offline.reads` names are kept, all of the
 * page's questions together never more than its `rows`, and none longer than
 * its `hours`. On a page without the word, and where nothing may be kept, it
 * is a plain list.
 *
 * The query sits under the `['data', connection, table]` keys like every
 * other list, so a save anywhere reads it again.
 */
import type { DataRow, UseKeptOptions, UseKeptResult } from '@adminium/add-on-contracts/runtime';
import type { KeptAnswer } from '@adminium/app-kit/offline';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect } from 'react';

import { createCrudApi } from '../../api/crud.js';
import { ApiError } from '../../app/api.js';
import { isNetworkFailure } from '../../app/query.js';
import { t } from '../../i18n/t.js';
import { actingOptions, onSignal } from '../../offline/open.js';
import { useAddOnKept } from './context.js';
import { dataError, listParams, refreshOnRefusal } from './hooks.js';
import { resolveTable, useKit } from './resolve.js';

/** The most rows one question reads. */
const ROWS_MAX = 500;
/** One request's ceiling on the data routes. */
const AT_ONCE = 200;
/** How often a kept answer is asked for again while it is shown: its own time may be over meanwhile, too. */
const AGAIN = 60_000;

export function useKept(name: string, options: UseKeptOptions): UseKeptResult {
  const kit = useKit();
  const client = useQueryClient();
  const page = useAddOnKept();
  const at = resolveTable(kit, options.table);
  const { table, limit, until, ...list } = options;
  const most = Math.min(Math.max(Math.trunc(limit ?? page?.rows ?? ROWS_MAX), 1), page?.rows ?? ROWS_MAX, ROWS_MAX);
  const { params } = listParams({ ...list, pageSize: 1 });
  const keeps = page !== null && page.reads.includes(table);
  // The question as it was asked: this tour's stops never stand in for another's.
  const question = JSON.stringify([name, at.id, most, { ...params, limit: undefined, offset: undefined }]);
  const queryKey = ['data', at.connectionId, at.id, 'kit-kept', question] as const;

  const load = async (): Promise<DataRow[]> => {
    const rows: DataRow[] = [];
    // Rows that are kept are asked for as the person they are kept for.
    const read = keeps ? actingOptions(page.person, kit.install, at.connectionId) : undefined;
    try {
      while (rows.length < most) {
        const asked = Math.min(AT_ONCE, most - rows.length);
        const { data } = await createCrudApi(at.connectionId, at.id, { read }).list({ ...params, limit: asked, offset: rows.length });
        rows.push(...(data as DataRow[]));
        if (data.length < asked) break;
      }
    } catch (caught) {
      refreshOnRefusal(client, kit, caught);
      throw caught;
    }
    return rows;
  };

  const result = useQuery<KeptAnswer<DataRow>>({
    queryKey,
    enabled: options.enabled !== false,
    // Asked with no signal too: what is kept answers then.
    networkMode: 'always',
    retry: false,
    refetchInterval: (query) => (query.state.data?.live === false || query.state.error !== null ? AGAIN : false),
    queryFn: async () => {
      if (!keeps) return { rows: await load(), live: true, asOf: new Date(), cut: false };
      return page.offline.kept.ask<DataRow>(question, load, {
        ...(until === undefined ? {} : { until }),
        late: (answer) => client.setQueryData(queryKey, answer),
      });
    },
  });
  const { refetch } = result;
  const again = useCallback(() => void refetch(), [refetch]);
  // Heard from the server again: a question that failed meanwhile is asked anew.
  useEffect(() => onSignal(again), [again]);

  const failed = result.error;
  // A kept answer whose time is over, or that the server took back, is not shown on; one the server gave to this open page is, over a lost line.
  const shown = failed === null || (result.data?.live === true && (isNetworkFailure(failed) || (failed instanceof ApiError && failed.status >= 500))) ? result.data : undefined;
  return {
    rows: shown?.rows ?? [],
    loading: options.enabled !== false && result.isPending,
    error: failed === null || shown !== undefined ? null : isNetworkFailure(failed) ? { code: 'NO_ANSWER', message: t('addOns:kept.noAnswer', 'There is no signal, and nothing is kept for this on your phone.') } : dataError(failed),
    live: failed === null && shown?.live === true,
    asOf: shown?.asOf ?? null,
    cut: shown?.cut === true,
    refetch: again,
  };
}
