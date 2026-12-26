// SPDX-License-Identifier: MIT
/**
 * The checklist's question about the time zone, drawn as one of its steps and
 * counted as none: it goes once it is answered. The answer is saved on the
 * connection, where Data connections › Regional settings keeps it.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState, type ReactNode } from 'react';
import { Button, Combobox, Icon, IconTile, type ComboboxOption } from '@adminium/ui';

import { t } from '../i18n/t.js';
import { studioApi } from '../studio/api.js';
import type { TimeZoneQuestion } from './timeZoneQuestion.js';
import { ONBOARDING_QUERY_KEY } from './useOnboarding.js';

/** Every zone this browser knows, the two of the question first: one it does not list (`Asia/Calcutta`, `UTC`) is still there to pick. */
function zones(mine: string, server: string): ComboboxOption[] {
  let known: string[] = [];
  try {
    known = Intl.supportedValuesOf('timeZone');
  } catch {
    // A browser without the list still offers the two.
  }
  return [...new Set([mine, server, ...known])].map((zone) => ({ value: zone, label: zone }));
}

export function TimeZoneStep({ question }: { question: TimeZoneQuestion }): ReactNode {
  const queryClient = useQueryClient();
  const [zone, setZone] = useState(question.mine);
  const options = useMemo(() => zones(question.mine, question.server), [question.mine, question.server]);
  const save = useMutation({
    mutationFn: async () => {
      for (const id of question.connectionIds) await studioApi.patchConnection(id, { timezone: zone });
    },
    // Also after a refusal: a database saved before it is answered.
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ONBOARDING_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: ['studio', 'connections'] }),
      ]),
  });

  return (
    <li
      data-part="onboarding-step"
      data-step="time-zone"
      data-done={false}
      className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface p-3.5"
    >
      <IconTile tone="accent" size="md" icon={<Icon name="Clock" aria-hidden />} />
      <div className="min-w-48 flex-1">
        <p className="text-body font-semibold text-fg">
          {t('onboarding.timeZone.question', 'Your server’s clock says {zone}. Which time do your customers read?', { zone: question.server })}
        </p>
        <p className="text-body-sm text-fg-muted">
          {t('onboarding.timeZone.desc', 'Emails and reminders write their times in this time zone.')}
        </p>
        {save.isError ? (
          <p role="alert" className="text-body-sm text-danger">
            {t('onboarding.timeZone.failed', 'The time zone could not be saved. Try again.')}
          </p>
        ) : null}
      </div>
      <div className="flex items-center gap-3">
        <Combobox
          className="w-52"
          options={options}
          value={zone}
          onValueChange={(next) => {
            if (next !== null) setZone(next);
          }}
          emptyText={t('onboarding.timeZone.noMatch', 'No matching time zone')}
          aria-label={t('onboarding.timeZone.label', 'Time zone')}
          mono
        />
        <Button size="sm" variant="secondary" loading={save.isPending} onClick={() => save.mutate()}>
          {t('onboarding.timeZone.save', 'Save')}
        </Button>
      </div>
    </li>
  );
}
