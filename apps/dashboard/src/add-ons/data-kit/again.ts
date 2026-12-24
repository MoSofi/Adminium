// SPDX-License-Identifier: MIT
/**
 * "WORK IT OUT AGAIN" FROM AN ADD-ON'S PAGE: a row whose posting into the
 * add-on's ledger produced nothing, asked for once more by whoever may put
 * such rows right. The server judges the right the add-on names (`again` of
 * the action) and works a row out at most once, however often it is asked.
 */
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import type { DataError, UseWorkOutAgainResult, WorkOutAgainAsk, WorkedOutAgain } from '@adminium/add-on-contracts/runtime';

import { api } from '../../app/api.js';
import { dataError } from './hooks.js';
import { resolveTable, useKit } from './resolve.js';

export function useWorkOutAgain(ledger: string): UseWorkOutAgainResult {
  const kit = useKit();
  const client = useQueryClient();
  const [asking, setAsking] = useState(0);
  const [error, setError] = useState<DataError | null>(null);
  const ask = useCallback(
    async ({ table, key, posting }: WorkOutAgainAsk): Promise<WorkedOutAgain> => {
      const { connectionId, id } = resolveTable(kit, table);
      setAsking((count) => count + 1);
      setError(null);
      try {
        const answer = await api.post<WorkedOutAgain>(`/api/v1/ledgers/${encodeURIComponent(kit.addOnKey)}/${encodeURIComponent(ledger)}/again`, { connectionId, table: id, row: String(key), posting });
        // Which of the add-on's tables its code wrote is not told: every list of theirs on the page is read again.
        if (answer.state !== 'refused') await client.invalidateQueries({ queryKey: ['data', connectionId] });
        return answer;
      } catch (caught) {
        setError(dataError(caught));
        throw caught;
      } finally {
        setAsking((count) => count - 1);
      }
    },
    [kit, ledger, client],
  );
  return { ask, asking: asking > 0, error };
}
